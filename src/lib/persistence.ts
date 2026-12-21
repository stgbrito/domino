import type {
  DominoState,
  GameMode,
  Participant,
  TableMeta,
  TableRegistry,
  ThemeMode,
} from '../types/domino';

export const LEGACY_STORAGE_KEY = 'domino-apunto-v1';
export const ROOM_ID_KEY = 'domino-apunto-active-room';
export const ROOM_PREFIX = 'domino-apunto-room:';
export const TABLES_REGISTRY_KEY = 'domino-apunto-tables-v1';
export const IDB_REGISTRY_KEY = '__registry__';
export const MAX_TABLES = 8;
export const TTL_SECONDS = 604800; // 7 days

const IDB_NAME = 'domino-apunto-db';
const IDB_STORE = 'sessions';
const ROOM_ID_REGEX = /^[a-z0-9]{6,16}$/;
const ROOM_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export type SyncStatus = 'idle' | 'saving' | 'synced' | 'offline';

export interface StoredSessionEnvelope {
  version: 1;
  roomId: string;
  updatedAt: number;
  revision: number;
  state: DominoState;
}

export function isValidRoomId(value: string): boolean {
  return ROOM_ID_REGEX.test(value);
}

export function generateRoomId(length: number = 6): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && 'getRandomValues' in crypto) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let result = '';
  for (let i = 0; i < length; i += 1) {
    result += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
  }
  return result;
}

function isValidParticipant(value: unknown): value is Participant {
  if (!value || typeof value !== 'object') return false;
  const p = value as Partial<Participant>;
  return (
    typeof p.id === 'string' &&
    p.id.length > 0 &&
    typeof p.name === 'string' &&
    (p.colorKey === 'sapphire' ||
      p.colorKey === 'champagne' ||
      p.colorKey === 'jade' ||
      p.colorKey === 'rose') &&
    typeof p.seriesWins === 'number' &&
    Number.isFinite(p.seriesWins) &&
    p.seriesWins >= 0
  );
}

export function validateDominoState(raw: unknown): DominoState | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = raw as Partial<DominoState>;
  if (
    !parsed.settings ||
    typeof parsed.settings !== 'object' ||
    !Array.isArray(parsed.participants) ||
    parsed.participants.length < 2 ||
    parsed.participants.length > 4 ||
    !parsed.participants.every(isValidParticipant)
  ) {
    return null;
  }

  const mode: GameMode =
    parsed.settings.mode === 'individual' ? 'individual' : 'pairs';
  const playerCount =
    parsed.settings.playerCount === 3 || parsed.settings.playerCount === 4
      ? parsed.settings.playerCount
      : 2;
  const theme: ThemeMode =
    parsed.settings.theme === 'light' ? 'light' : 'dark';
  const targetScore =
    parsed.settings.targetScore === null ||
    (typeof parsed.settings.targetScore === 'number' &&
      Number.isFinite(parsed.settings.targetScore) &&
      parsed.settings.targetScore > 0)
      ? parsed.settings.targetScore
      : 200;

  return {
    settings: {
      mode,
      playerCount,
      targetScore,
      bonusesEnabled: Boolean(parsed.settings.bonusesEnabled ?? true),
      bonusPoints:
        typeof parsed.settings.bonusPoints === 'number' &&
        Number.isFinite(parsed.settings.bonusPoints) &&
        parsed.settings.bonusPoints > 0
          ? parsed.settings.bonusPoints
          : 30,
      keepAwake: Boolean(parsed.settings.keepAwake ?? false),
      theme,
    },
    participants: parsed.participants,
    rounds: Array.isArray(parsed.rounds) ? parsed.rounds : [],
    matchHistory: Array.isArray(parsed.matchHistory)
      ? parsed.matchHistory
      : [],
    activeMatchId:
      typeof parsed.activeMatchId === 'string' ? parsed.activeMatchId : null,
    victoryDismissed: Boolean(parsed.victoryDismissed ?? false),
  };
}

export function parseSessionEnvelope(
  raw: unknown,
): StoredSessionEnvelope | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<StoredSessionEnvelope>;
  if (
    obj.version !== 1 ||
    typeof obj.roomId !== 'string' ||
    !isValidRoomId(obj.roomId) ||
    typeof obj.updatedAt !== 'number' ||
    !Number.isFinite(obj.updatedAt) ||
    typeof obj.revision !== 'number' ||
    !Number.isFinite(obj.revision) ||
    obj.revision < 0
  ) {
    return null;
  }
  const state = validateDominoState(obj.state);
  if (!state) return null;
  return {
    version: 1,
    roomId: obj.roomId,
    updatedAt: obj.updatedAt,
    revision: obj.revision,
    state,
  };
}

export function hasMeaningfulData(state: DominoState): boolean {
  if (state.rounds.length > 0) return true;
  if (state.matchHistory.length > 0) return true;
  if (state.participants.some((p) => p.seriesWins > 0)) return true;
  if (state.settings.mode !== 'pairs') return true;
  if (state.settings.targetScore !== 200) return true;
  if (state.settings.bonusesEnabled !== true) return true;
  if (state.settings.bonusPoints !== 30) return true;
  const defaultNames = ['Nosotros', 'Ellos'];
  if (
    state.participants.some(
      (p, idx) => idx < defaultNames.length && p.name !== defaultNames[idx],
    )
  ) {
    return true;
  }
  return false;
}

export function chooseNewerEnvelope(
  local: StoredSessionEnvelope | null,
  remote: StoredSessionEnvelope | null,
): {
  winner: StoredSessionEnvelope | null;
  source: 'local' | 'remote' | 'none';
  shouldPushLocal: boolean;
} {
  if (!local && !remote) {
    return { winner: null, source: 'none', shouldPushLocal: false };
  }
  if (local && !remote) {
    return {
      winner: local,
      source: 'local',
      shouldPushLocal: local.revision > 0 || hasMeaningfulData(local.state),
    };
  }
  if (!local && remote) {
    return { winner: remote, source: 'remote', shouldPushLocal: false };
  }

  // Both exist
  const l = local!;
  const r = remote!;

  const localIsFreshEmpty = l.revision === 0 && !hasMeaningfulData(l.state);
  const remoteHasState = r.revision > 0 || hasMeaningfulData(r.state);
  if (localIsFreshEmpty && remoteHasState) {
    return { winner: r, source: 'remote', shouldPushLocal: false };
  }

  if (r.updatedAt > l.updatedAt) {
    return { winner: r, source: 'remote', shouldPushLocal: false };
  }
  if (r.updatedAt === l.updatedAt && r.revision > l.revision) {
    return { winner: r, source: 'remote', shouldPushLocal: false };
  }
  if (l.updatedAt > r.updatedAt || l.revision > r.revision) {
    return { winner: l, source: 'local', shouldPushLocal: true };
  }

  return { winner: l, source: 'local', shouldPushLocal: false };
}

export function getNextTableLabel(tables: TableMeta[]): string {
  const existing = new Set(tables.map((t) => t.label.trim().toLowerCase()));
  let index = 1;
  while (existing.has(`mesa ${index}`)) {
    index += 1;
  }
  return `Mesa ${index}`;
}

export function parseTableRegistry(raw: unknown): TableRegistry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<TableRegistry>;
  if (obj.version !== 1 || !Array.isArray(obj.tables) || obj.tables.length === 0) {
    return null;
  }

  const seen = new Set<string>();
  const tables: TableMeta[] = [];
  for (const item of obj.tables) {
    if (!item || typeof item !== 'object') continue;
    const t = item as Partial<TableMeta>;
    if (typeof t.roomId !== 'string' || !isValidRoomId(t.roomId)) continue;
    if (seen.has(t.roomId)) continue;
    seen.add(t.roomId);
    const label =
      typeof t.label === 'string' && t.label.trim().length > 0
        ? t.label.trim().slice(0, 18)
        : getNextTableLabel(tables);
    const createdAt =
      typeof t.createdAt === 'number' && Number.isFinite(t.createdAt)
        ? t.createdAt
        : Date.now();
    tables.push({ roomId: t.roomId, label, createdAt });
  }

  if (tables.length === 0) return null;
  const activeRoomId =
    typeof obj.activeRoomId === 'string' &&
    tables.some((t) => t.roomId === obj.activeRoomId)
      ? obj.activeRoomId
      : tables[0].roomId;

  return {
    version: 1,
    activeRoomId,
    tables,
  };
}

export function reconcileRegistryWithUrl(
  existing: TableRegistry | null,
  urlRoomId: string | null,
  fallbackRoomId: string,
  now: number = Date.now(),
): {
  registry: TableRegistry;
  activeFromUrl: boolean;
  addedFromUrl: boolean;
} {
  const validUrlRoom =
    urlRoomId && isValidRoomId(urlRoomId) ? urlRoomId : null;

  if (!existing) {
    const initialRoom = validUrlRoom ?? fallbackRoomId;
    return {
      registry: {
        version: 1,
        activeRoomId: initialRoom,
        tables: [{ roomId: initialRoom, label: 'Mesa 1', createdAt: now }],
      },
      activeFromUrl: validUrlRoom !== null,
      addedFromUrl: validUrlRoom !== null,
    };
  }

  if (!validUrlRoom) {
    return {
      registry: existing,
      activeFromUrl: false,
      addedFromUrl: false,
    };
  }

  if (existing.tables.some((t) => t.roomId === validUrlRoom)) {
    return {
      registry: {
        ...existing,
        activeRoomId: validUrlRoom,
      },
      activeFromUrl: true,
      addedFromUrl: false,
    };
  }

  const nextMeta: TableMeta = {
    roomId: validUrlRoom,
    label: getNextTableLabel(existing.tables),
    createdAt: now,
  };
  const nextTables =
    existing.tables.length < MAX_TABLES
      ? [...existing.tables, nextMeta]
      : [...existing.tables.slice(1), nextMeta];

  return {
    registry: {
      version: 1,
      activeRoomId: validUrlRoom,
      tables: nextTables,
    },
    activeFromUrl: true,
    addedFromUrl: true,
  };
}

export function readTableRegistrySync(): TableRegistry | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TABLES_REGISTRY_KEY);
    if (!raw) return null;
    return parseTableRegistry(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeTableRegistrySync(registry: TableRegistry): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TABLES_REGISTRY_KEY, JSON.stringify(registry));
    window.localStorage.setItem(ROOM_ID_KEY, registry.activeRoomId);
  } catch {
    // Ignore storage errors
  }
}

export function deleteLocalRoomSync(roomId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ROOM_PREFIX + roomId);
  } catch {
    // Ignore storage errors
  }
}

export function resolveInitialTableRegistry(): {
  registry: TableRegistry;
  activeFromUrl: boolean;
  addedFromUrl: boolean;
} {
  if (typeof window === 'undefined') {
    const fresh = generateRoomId();
    return {
      registry: {
        version: 1,
        activeRoomId: fresh,
        tables: [{ roomId: fresh, label: 'Mesa 1', createdAt: Date.now() }],
      },
      activeFromUrl: false,
      addedFromUrl: false,
    };
  }

  let urlRoom: string | null = null;
  try {
    const params = new URLSearchParams(window.location.search);
    const candidate = params.get('m')?.trim().toLowerCase() ?? '';
    if (isValidRoomId(candidate)) {
      urlRoom = candidate;
    }
  } catch {
    // Ignore URL errors
  }

  const existing = readTableRegistrySync();
  let legacyRoomId: string | null = null;
  try {
    const saved = window.localStorage.getItem(ROOM_ID_KEY)?.trim().toLowerCase();
    if (saved && isValidRoomId(saved)) {
      legacyRoomId = saved;
    }
  } catch {
    // Ignore storage errors
  }

  const fallbackRoomId = legacyRoomId ?? generateRoomId();
  const result = reconcileRegistryWithUrl(existing, urlRoom, fallbackRoomId);
  writeTableRegistrySync(result.registry);
  syncRoomUrl(result.registry.activeRoomId);
  return result;
}

export function syncRoomUrl(roomId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get('m') === roomId) return;
    url.searchParams.set('m', roomId);
    window.history.replaceState(null, '', url.toString());
  } catch {
    // Ignore history API restrictions
  }
}

export function resolveInitialRoomId(): { roomId: string; fromUrl: boolean } {
  if (typeof window === 'undefined') {
    return { roomId: generateRoomId(), fromUrl: false };
  }

  try {
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get('m')?.trim().toLowerCase() ?? '';
    if (isValidRoomId(urlRoom)) {
      try {
        window.localStorage.setItem(ROOM_ID_KEY, urlRoom);
      } catch {
        // Ignore storage errors
      }
      return { roomId: urlRoom, fromUrl: true };
    }
  } catch {
    // Ignore URL parsing errors
  }

  try {
    const saved = window.localStorage.getItem(ROOM_ID_KEY)?.trim().toLowerCase();
    if (saved && isValidRoomId(saved)) {
      syncRoomUrl(saved);
      return { roomId: saved, fromUrl: false };
    }
  } catch {
    // Ignore storage errors
  }

  const fresh = generateRoomId();
  try {
    window.localStorage.setItem(ROOM_ID_KEY, fresh);
  } catch {
    // Ignore storage errors
  }
  syncRoomUrl(fresh);
  return { roomId: fresh, fromUrl: false };
}

export function readLocalEnvelopeSync(
  roomId: string,
  allowLegacyMigration: boolean,
): StoredSessionEnvelope | null {
  if (typeof window === 'undefined') return null;

  try {
    const raw = window.localStorage.getItem(ROOM_PREFIX + roomId);
    if (raw) {
      const parsed = parseSessionEnvelope(JSON.parse(raw));
      if (parsed && parsed.roomId === roomId) {
        return parsed;
      }
    }
  } catch {
    // Ignore malformed room payload
  }

  if (allowLegacyMigration) {
    try {
      const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        const parsedJson: unknown = JSON.parse(legacyRaw);
        const maybeEnvelope = parseSessionEnvelope(parsedJson);
        if (maybeEnvelope && maybeEnvelope.roomId === roomId) {
          return maybeEnvelope;
        }
        const legacyState = validateDominoState(parsedJson);
        if (legacyState) {
          return {
            version: 1,
            roomId,
            updatedAt: Date.now(),
            revision: hasMeaningfulData(legacyState) ? 1 : 0,
            state: legacyState,
          };
        }
      }
    } catch {
      // Ignore legacy parse error
    }
  }

  return null;
}

export function writeLocalEnvelopeSync(envelope: StoredSessionEnvelope): void {
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(envelope);
    window.localStorage.setItem(ROOM_PREFIX + envelope.roomId, serialized);
    window.localStorage.setItem(ROOM_ID_KEY, envelope.roomId);
    window.localStorage.setItem(LEGACY_STORAGE_KEY, serialized);
  } catch {
    // Ignore quota/privacy mode errors
  }
}

function openSessionsDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      resolve(null);
      return;
    }
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'roomId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbReadEnvelope(
  roomId: string,
): Promise<StoredSessionEnvelope | null> {
  const db = await openSessionsDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(roomId);
      req.onsuccess = () => {
        resolve(parseSessionEnvelope(req.result));
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function idbWriteEnvelope(
  envelope: StoredSessionEnvelope,
): Promise<void> {
  const db = await openSessionsDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(envelope);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function idbDeleteEnvelope(roomId: string): Promise<void> {
  const db = await openSessionsDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.delete(roomId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function idbReadRegistry(): Promise<TableRegistry | null> {
  const db = await openSessionsDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_REGISTRY_KEY);
      req.onsuccess = () => {
        const record = req.result as
          | { roomId?: string; registry?: unknown }
          | undefined;
        resolve(parseTableRegistry(record?.registry));
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function idbWriteRegistry(registry: TableRegistry): Promise<void> {
  const db = await openSessionsDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put({ roomId: IDB_REGISTRY_KEY, registry });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function fetchRemoteEnvelope(
  roomId: string,
  signal?: AbortSignal,
): Promise<StoredSessionEnvelope | null> {
  const res = await fetch(`/api/match/${encodeURIComponent(roomId)}`, {
    method: 'GET',
    cache: 'no-store',
    signal,
    headers: { Accept: 'application/json' },
  });

  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    throw new Error(`KV fetch failed with status ${res.status}`);
  }

  const payload = (await res.json()) as {
    ok?: boolean;
    data?: unknown;
  };
  return parseSessionEnvelope(payload.data);
}

export async function pushRemoteEnvelope(
  envelope: StoredSessionEnvelope,
  opts?: { keepalive?: boolean },
): Promise<{
  ok: boolean;
  stale?: boolean;
  data?: StoredSessionEnvelope | null;
}> {
  const res = await fetch(
    `/api/match/${encodeURIComponent(envelope.roomId)}`,
    {
      method: 'PUT',
      keepalive: Boolean(opts?.keepalive),
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(envelope),
    },
  );

  if (!res.ok) {
    throw new Error(`KV push failed with status ${res.status}`);
  }

  const payload = (await res.json()) as {
    ok?: boolean;
    stale?: boolean;
    data?: unknown;
  };

  return {
    ok: Boolean(payload.ok),
    stale: Boolean(payload.stale),
    data: payload.data ? parseSessionEnvelope(payload.data) : null,
  };
}
