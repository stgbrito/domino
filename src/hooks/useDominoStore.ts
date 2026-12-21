import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  chooseNewerEnvelope,
  deleteLocalRoomSync,
  fetchRemoteEnvelope,
  generateRoomId,
  getNextTableLabel,
  hasMeaningfulData,
  idbDeleteEnvelope,
  idbReadEnvelope,
  idbReadRegistry,
  idbWriteEnvelope,
  idbWriteRegistry,
  MAX_TABLES,
  pushRemoteEnvelope,
  readLocalEnvelopeSync,
  resolveInitialTableRegistry,
  syncRoomUrl,
  writeLocalEnvelopeSync,
  writeTableRegistrySync,
  type StoredSessionEnvelope,
  type SyncStatus,
} from '../lib/persistence';
import {
  computeScores,
  createParticipants,
  formatTableSummary,
  reconcileVictoryState,
} from '../lib/scoring';
import type {
  BonusType,
  DominoState,
  GameMode,
  GameSettings,
  TableMeta,
  TableRegistry,
  ThemeMode,
} from '../types/domino';

export const STORAGE_KEY = 'domino-apunto-v1';

const SYNC_DEBOUNCE_MS = 350;

export function createInitialState(): DominoState {
  const settings: GameSettings = {
    mode: 'pairs',
    playerCount: 2,
    targetScore: 200,
    bonusesEnabled: true,
    bonusPoints: 30,
    keepAwake: false,
    theme: 'dark',
  };
  return {
    settings,
    participants: createParticipants('pairs', 2),
    rounds: [],
    matchHistory: [],
    activeMatchId: null,
    victoryDismissed: false,
  };
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeEmptyEnvelope(
  roomId: string,
  shared?: { theme?: ThemeMode; keepAwake?: boolean },
): StoredSessionEnvelope {
  const base = createInitialState();
  return {
    version: 1,
    roomId,
    updatedAt: 0,
    revision: 0,
    state: {
      ...base,
      settings: {
        ...base.settings,
        ...(shared?.theme ? { theme: shared.theme } : {}),
        ...(typeof shared?.keepAwake === 'boolean'
          ? { keepAwake: shared.keepAwake }
          : {}),
      },
    },
  };
}

interface InitialBootData {
  registry: TableRegistry;
  envelopesByRoom: Record<string, StoredSessionEnvelope>;
}

function loadInitialBootData(): InitialBootData {
  const { registry, addedFromUrl } = resolveInitialTableRegistry();
  const envelopesByRoom: Record<string, StoredSessionEnvelope> = {};
  const allowLegacyMigration = !addedFromUrl && registry.tables.length === 1;

  for (const table of registry.tables) {
    const canMigrate =
      allowLegacyMigration && table.roomId === registry.activeRoomId;
    const local = readLocalEnvelopeSync(table.roomId, canMigrate);
    envelopesByRoom[table.roomId] = local ?? makeEmptyEnvelope(table.roomId);
  }

  const activeEnv = envelopesByRoom[registry.activeRoomId];
  if (activeEnv) {
    writeLocalEnvelopeSync(activeEnv);
  }

  return { registry, envelopesByRoom };
}

export type DominoAction =
  | {
      type: 'ADD_ROUND';
      participantId: string;
      points: number;
      bonus?: BonusType;
    }
  | {
      type: 'EDIT_ROUND';
      roundId: string;
      points: number;
    }
  | { type: 'DELETE_ROUND'; roundId: string }
  | { type: 'UNDO_LAST_ROUND' }
  | { type: 'RENAME_PARTICIPANT'; participantId: string; name: string }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<GameSettings> }
  | { type: 'SET_MODE'; mode: GameMode; playerCount?: 2 | 3 | 4 }
  | { type: 'START_NEW_MATCH' }
  | { type: 'RESET_SERIES' }
  | { type: 'SET_THEME'; theme: ThemeMode }
  | { type: 'DISMISS_VICTORY' };

export function dominoReducer(
  state: DominoState,
  action: DominoAction,
): DominoState {
  switch (action.type) {
    case 'ADD_ROUND': {
      if (action.points <= 0) return state;
      const exists = state.participants.some(
        (p) => p.id === action.participantId,
      );
      if (!exists) return state;
      const next: DominoState = {
        ...state,
        rounds: [
          ...state.rounds,
          {
            id: makeId('round'),
            participantId: action.participantId,
            points: Math.round(action.points),
            ...(action.bonus ? { bonus: action.bonus } : {}),
            timestamp: Date.now(),
          },
        ],
      };
      return reconcileVictoryState(next);
    }

    case 'EDIT_ROUND': {
      if (action.points <= 0) return state;
      const next: DominoState = {
        ...state,
        rounds: state.rounds.map((r) =>
          r.id === action.roundId
            ? { ...r, points: Math.round(action.points) }
            : r,
        ),
      };
      return reconcileVictoryState(next);
    }

    case 'DELETE_ROUND': {
      const next: DominoState = {
        ...state,
        rounds: state.rounds.filter((r) => r.id !== action.roundId),
      };
      return reconcileVictoryState(next);
    }

    case 'UNDO_LAST_ROUND': {
      if (state.rounds.length === 0) return state;
      const next: DominoState = {
        ...state,
        rounds: state.rounds.slice(0, -1),
      };
      return reconcileVictoryState(next);
    }

    case 'RENAME_PARTICIPANT': {
      const trimmed = action.name.trim();
      if (!trimmed) return state;
      const safeName = trimmed.slice(0, 18);
      const nextParticipants = state.participants.map((p) =>
        p.id === action.participantId ? { ...p, name: safeName } : p,
      );
      const nextHistory =
        state.activeMatchId !== null
          ? state.matchHistory.map((m) =>
              m.id === state.activeMatchId
                ? {
                    ...m,
                    winnerName:
                      m.winnerId === action.participantId
                        ? safeName
                        : m.winnerName,
                    scores: m.scores.map((s) =>
                      s.participantId === action.participantId
                        ? { ...s, name: safeName }
                        : s,
                    ),
                  }
                : m,
            )
          : state.matchHistory;

      return {
        ...state,
        participants: nextParticipants,
        matchHistory: nextHistory,
      };
    }

    case 'UPDATE_SETTINGS': {
      const nextSettings: GameSettings = {
        ...state.settings,
        ...action.patch,
      };
      const next: DominoState = {
        ...state,
        settings: nextSettings,
      };
      if ('targetScore' in action.patch) {
        return reconcileVictoryState(next);
      }
      return next;
    }

    case 'SET_MODE': {
      const nextMode = action.mode;
      const nextCount: 2 | 3 | 4 =
        nextMode === 'pairs'
          ? 2
          : action.playerCount ??
            (state.settings.mode === 'individual'
              ? state.settings.playerCount
              : 4);

      return {
        ...state,
        settings: {
          ...state.settings,
          mode: nextMode,
          playerCount: nextCount,
        },
        participants: createParticipants(nextMode, nextCount),
        rounds: [],
        activeMatchId: null,
        victoryDismissed: false,
      };
    }

    case 'START_NEW_MATCH': {
      return {
        ...state,
        rounds: [],
        activeMatchId: null,
        victoryDismissed: false,
      };
    }

    case 'RESET_SERIES': {
      return {
        ...state,
        participants: state.participants.map((p) => ({ ...p, seriesWins: 0 })),
        matchHistory: [],
        activeMatchId: null,
        victoryDismissed: false,
      };
    }

    case 'SET_THEME': {
      return {
        ...state,
        settings: {
          ...state.settings,
          theme: action.theme,
        },
      };
    }

    case 'DISMISS_VICTORY': {
      return {
        ...state,
        victoryDismissed: true,
      };
    }

    default:
      return state;
  }
}

export interface TableSummary {
  table: TableMeta;
  state: DominoState;
  scores: Record<string, number>;
  summary: string;
  handsCount: number;
  hasSeriesData: boolean;
}

export function useDominoStore() {
  const [boot] = useState<InitialBootData>(loadInitialBootData);
  const [registry, setRegistry] = useState<TableRegistry>(boot.registry);
  const [envelopesByRoom, setEnvelopesByRoom] = useState<
    Record<string, StoredSessionEnvelope>
  >(boot.envelopesByRoom);
  const [syncStatusByRoom, setSyncStatusByRoom] = useState<
    Record<string, SyncStatus>
  >({});

  const registryRef = useRef<TableRegistry>(registry);
  registryRef.current = registry;

  const envelopesRef =
    useRef<Record<string, StoredSessionEnvelope>>(envelopesByRoom);
  envelopesRef.current = envelopesByRoom;

  const dirtyRoomsRef = useRef<Set<string>>(new Set());
  const debounceTimersRef = useRef<Map<string, number>>(new Map());
  const mountedRef = useRef(true);

  const clearRoomDebounce = useCallback((targetRoomId: string) => {
    const existing = debounceTimersRef.current.get(targetRoomId);
    if (existing !== undefined) {
      window.clearTimeout(existing);
      debounceTimersRef.current.delete(targetRoomId);
    }
  }, []);

  const setRoomSyncStatus = useCallback(
    (targetRoomId: string, status: SyncStatus) => {
      if (!mountedRef.current) return;
      setSyncStatusByRoom((prev) =>
        prev[targetRoomId] === status
          ? prev
          : { ...prev, [targetRoomId]: status },
      );
    },
    [],
  );

  const applySharedPrefs = useCallback(
    (
      env: StoredSessionEnvelope,
      shared?: { theme?: ThemeMode; keepAwake?: boolean },
    ): StoredSessionEnvelope => {
      if (!shared) return env;
      const nextTheme = shared.theme ?? env.state.settings.theme;
      const nextKeepAwake = shared.keepAwake ?? env.state.settings.keepAwake;
      if (
        nextTheme === env.state.settings.theme &&
        nextKeepAwake === env.state.settings.keepAwake
      ) {
        return env;
      }
      return {
        ...env,
        state: {
          ...env.state,
          settings: {
            ...env.state.settings,
            theme: nextTheme,
            keepAwake: nextKeepAwake,
          },
        },
      };
    },
    [],
  );

  const pushRoomNow = useCallback(
    async (
      targetRoomId: string,
      target: StoredSessionEnvelope,
      opts?: { keepalive?: boolean },
    ) => {
      if (target.revision === 0 && !hasMeaningfulData(target.state)) {
        return;
      }
      setRoomSyncStatus(targetRoomId, 'saving');
      try {
        const res = await pushRemoteEnvelope(target, opts);
        if (!mountedRef.current) return;

        if (res.stale && res.data) {
          const currentLocal = envelopesRef.current[targetRoomId] ?? null;
          const reconciled = chooseNewerEnvelope(currentLocal, res.data);
          if (reconciled.source === 'remote' && reconciled.winner) {
            const activeSettings =
              envelopesRef.current[registryRef.current.activeRoomId]?.state
                .settings;
            const merged = applySharedPrefs(
              reconciled.winner,
              activeSettings
                ? {
                    theme: activeSettings.theme,
                    keepAwake: activeSettings.keepAwake,
                  }
                : undefined,
            );
            envelopesRef.current = {
              ...envelopesRef.current,
              [targetRoomId]: merged,
            };
            if (registryRef.current.activeRoomId === targetRoomId) {
              writeLocalEnvelopeSync(merged);
            }
            void idbWriteEnvelope(merged);
            setEnvelopesByRoom((prev) => ({ ...prev, [targetRoomId]: merged }));
          }
          dirtyRoomsRef.current.delete(targetRoomId);
          setRoomSyncStatus(targetRoomId, 'synced');
          return;
        }

        const latest = envelopesRef.current[targetRoomId];
        if (latest && latest.revision === target.revision) {
          dirtyRoomsRef.current.delete(targetRoomId);
        }
        setRoomSyncStatus(targetRoomId, res.ok ? 'synced' : 'offline');
      } catch {
        setRoomSyncStatus(targetRoomId, 'offline');
      }
    },
    [applySharedPrefs, setRoomSyncStatus],
  );

  const flushRoom = useCallback(
    (targetRoomId: string, opts?: { keepalive?: boolean }) => {
      const env = envelopesRef.current[targetRoomId];
      if (!env) return;
      if (!dirtyRoomsRef.current.has(targetRoomId)) return;
      clearRoomDebounce(targetRoomId);
      void pushRoomNow(targetRoomId, env, opts);
    },
    [clearRoomDebounce, pushRoomNow],
  );

  const scheduleRoomPush = useCallback(
    (targetRoomId: string, target: StoredSessionEnvelope) => {
      clearRoomDebounce(targetRoomId);
      dirtyRoomsRef.current.add(targetRoomId);
      setRoomSyncStatus(targetRoomId, 'saving');
      const timerId = window.setTimeout(() => {
        debounceTimersRef.current.delete(targetRoomId);
        void pushRoomNow(targetRoomId, target);
      }, SYNC_DEBOUNCE_MS);
      debounceTimersRef.current.set(targetRoomId, timerId);
    },
    [clearRoomDebounce, pushRoomNow, setRoomSyncStatus],
  );

  const hydrateRoom = useCallback(
    async (targetRoomId: string, signal?: AbortSignal) => {
      const currentLocal =
        envelopesRef.current[targetRoomId] ??
        readLocalEnvelopeSync(targetRoomId, false) ??
        makeEmptyEnvelope(targetRoomId);

      const [idbEnv, remoteResult] = await Promise.all([
        idbReadEnvelope(targetRoomId),
        fetchRemoteEnvelope(targetRoomId, signal)
          .then((data) => ({ ok: true as const, data }))
          .catch(() => ({ ok: false as const, data: null })),
      ]);

      if (!mountedRef.current) return;
      if (!registryRef.current.tables.some((t) => t.roomId === targetRoomId)) {
        return;
      }

      const activeSettings =
        envelopesRef.current[registryRef.current.activeRoomId]?.state.settings;
      const sharedPrefs = activeSettings
        ? { theme: activeSettings.theme, keepAwake: activeSettings.keepAwake }
        : undefined;

      const localBest =
        chooseNewerEnvelope(currentLocal, idbEnv).winner ?? currentLocal;

      if (!remoteResult.ok) {
        const merged = applySharedPrefs(localBest, sharedPrefs);
        envelopesRef.current = {
          ...envelopesRef.current,
          [targetRoomId]: merged,
        };
        if (registryRef.current.activeRoomId === targetRoomId) {
          writeLocalEnvelopeSync(merged);
        }
        setEnvelopesByRoom((prev) => ({ ...prev, [targetRoomId]: merged }));
        if (merged.revision > 0 || hasMeaningfulData(merged.state)) {
          dirtyRoomsRef.current.add(targetRoomId);
        }
        setRoomSyncStatus(targetRoomId, 'offline');
        return;
      }

      const decision = chooseNewerEnvelope(localBest, remoteResult.data);
      if (decision.source === 'remote' && decision.winner) {
        const merged = applySharedPrefs(decision.winner, sharedPrefs);
        envelopesRef.current = {
          ...envelopesRef.current,
          [targetRoomId]: merged,
        };
        if (registryRef.current.activeRoomId === targetRoomId) {
          writeLocalEnvelopeSync(merged);
        }
        void idbWriteEnvelope(merged);
        setEnvelopesByRoom((prev) => ({ ...prev, [targetRoomId]: merged }));
        dirtyRoomsRef.current.delete(targetRoomId);
        setRoomSyncStatus(targetRoomId, 'synced');
      } else if (decision.shouldPushLocal && decision.winner) {
        const merged = applySharedPrefs(decision.winner, sharedPrefs);
        envelopesRef.current = {
          ...envelopesRef.current,
          [targetRoomId]: merged,
        };
        if (registryRef.current.activeRoomId === targetRoomId) {
          writeLocalEnvelopeSync(merged);
        }
        void idbWriteEnvelope(merged);
        setEnvelopesByRoom((prev) => ({ ...prev, [targetRoomId]: merged }));
        await pushRoomNow(targetRoomId, merged);
      } else if (remoteResult.data) {
        dirtyRoomsRef.current.delete(targetRoomId);
        setRoomSyncStatus(targetRoomId, 'synced');
      } else {
        setRoomSyncStatus(targetRoomId, 'idle');
      }
    },
    [applySharedPrefs, pushRoomNow, setRoomSyncStatus],
  );

  const dispatch = useCallback(
    (action: DominoAction) => {
      const activeRoomId = registryRef.current.activeRoomId;
      const current =
        envelopesRef.current[activeRoomId] ?? makeEmptyEnvelope(activeRoomId);
      const nextState = dominoReducer(current.state, action);
      if (nextState === current.state) return;

      const nextEnvelope: StoredSessionEnvelope = {
        version: 1,
        roomId: activeRoomId,
        updatedAt: Date.now(),
        revision: current.revision + 1,
        state: nextState,
      };

      const isSharedPrefChange =
        action.type === 'SET_THEME' ||
        (action.type === 'UPDATE_SETTINGS' &&
          ('theme' in action.patch || 'keepAwake' in action.patch));

      const nextMap: Record<string, StoredSessionEnvelope> = {
        ...envelopesRef.current,
        [activeRoomId]: nextEnvelope,
      };

      if (isSharedPrefChange) {
        const shared = {
          theme: nextState.settings.theme,
          keepAwake: nextState.settings.keepAwake,
        };
        for (const [rid, env] of Object.entries(nextMap)) {
          if (rid === activeRoomId) continue;
          const updated = applySharedPrefs(env, shared);
          nextMap[rid] = updated;
        }
      }

      envelopesRef.current = nextMap;
      writeLocalEnvelopeSync(nextEnvelope);
      setEnvelopesByRoom(nextMap);
      void idbWriteEnvelope(nextEnvelope);
      scheduleRoomPush(activeRoomId, nextEnvelope);
    },
    [applySharedPrefs, scheduleRoomPush],
  );

  const addTable = useCallback(
    (customLabel?: string) => {
      const currentReg = registryRef.current;
      if (currentReg.tables.length >= MAX_TABLES) return;

      // Flush outgoing active table cleanly before switching
      flushRoom(currentReg.activeRoomId);

      const currentActive = envelopesRef.current[currentReg.activeRoomId];
      const freshRoomId = generateRoomId();
      const label =
        customLabel?.trim().slice(0, 18) ||
        getNextTableLabel(currentReg.tables);

      const freshMeta: TableMeta = {
        roomId: freshRoomId,
        label,
        createdAt: Date.now(),
      };
      const nextRegistry: TableRegistry = {
        version: 1,
        activeRoomId: freshRoomId,
        tables: [...currentReg.tables, freshMeta],
      };

      const freshEnvelope = makeEmptyEnvelope(freshRoomId, {
        theme: currentActive?.state.settings.theme ?? 'dark',
        keepAwake: currentActive?.state.settings.keepAwake ?? false,
      });

      registryRef.current = nextRegistry;
      envelopesRef.current = {
        ...envelopesRef.current,
        [freshRoomId]: freshEnvelope,
      };

      writeTableRegistrySync(nextRegistry);
      writeLocalEnvelopeSync(freshEnvelope);
      syncRoomUrl(freshRoomId);
      void idbWriteRegistry(nextRegistry);
      void idbWriteEnvelope(freshEnvelope);

      setRegistry(nextRegistry);
      setEnvelopesByRoom({ ...envelopesRef.current });
      setRoomSyncStatus(freshRoomId, 'idle');
    },
    [flushRoom, setRoomSyncStatus],
  );

  const switchTable = useCallback(
    (targetRoomId: string) => {
      const currentReg = registryRef.current;
      if (currentReg.activeRoomId === targetRoomId) return;
      if (!currentReg.tables.some((t) => t.roomId === targetRoomId)) return;

      // Flush outgoing room so zero edits are dropped
      flushRoom(currentReg.activeRoomId);

      const currentActive = envelopesRef.current[currentReg.activeRoomId];
      const shared = currentActive
        ? {
            theme: currentActive.state.settings.theme,
            keepAwake: currentActive.state.settings.keepAwake,
          }
        : undefined;

      const nextRegistry: TableRegistry = {
        ...currentReg,
        activeRoomId: targetRoomId,
      };

      const existingTarget =
        envelopesRef.current[targetRoomId] ??
        readLocalEnvelopeSync(targetRoomId, false) ??
        makeEmptyEnvelope(targetRoomId, shared);
      const mergedTarget = applySharedPrefs(existingTarget, shared);

      registryRef.current = nextRegistry;
      envelopesRef.current = {
        ...envelopesRef.current,
        [targetRoomId]: mergedTarget,
      };

      writeTableRegistrySync(nextRegistry);
      writeLocalEnvelopeSync(mergedTarget);
      syncRoomUrl(targetRoomId);
      void idbWriteRegistry(nextRegistry);

      setRegistry(nextRegistry);
      setEnvelopesByRoom({ ...envelopesRef.current });
      void hydrateRoom(targetRoomId);
    },
    [applySharedPrefs, flushRoom, hydrateRoom],
  );

  const renameTable = useCallback((targetRoomId: string, label: string) => {
    const trimmed = label.trim().slice(0, 18);
    if (!trimmed) return;
    const currentReg = registryRef.current;
    const exists = currentReg.tables.some((t) => t.roomId === targetRoomId);
    if (!exists) return;

    const nextRegistry: TableRegistry = {
      ...currentReg,
      tables: currentReg.tables.map((t) =>
        t.roomId === targetRoomId ? { ...t, label: trimmed } : t,
      ),
    };

    registryRef.current = nextRegistry;
    writeTableRegistrySync(nextRegistry);
    void idbWriteRegistry(nextRegistry);
    setRegistry(nextRegistry);
  }, []);

  const removeTable = useCallback(
    (targetRoomId: string) => {
      const currentReg = registryRef.current;
      if (currentReg.tables.length <= 1) return;

      const idx = currentReg.tables.findIndex(
        (t) => t.roomId === targetRoomId,
      );
      if (idx === -1) return;

      clearRoomDebounce(targetRoomId);
      dirtyRoomsRef.current.delete(targetRoomId);
      deleteLocalRoomSync(targetRoomId);
      void idbDeleteEnvelope(targetRoomId);

      const nextTables = currentReg.tables.filter(
        (t) => t.roomId !== targetRoomId,
      );
      const wasActive = currentReg.activeRoomId === targetRoomId;
      const nextActiveId = wasActive
        ? nextTables[Math.min(idx, nextTables.length - 1)].roomId
        : currentReg.activeRoomId;

      const nextRegistry: TableRegistry = {
        version: 1,
        activeRoomId: nextActiveId,
        tables: nextTables,
      };

      const nextEnvelopes = { ...envelopesRef.current };
      delete nextEnvelopes[targetRoomId];

      registryRef.current = nextRegistry;
      envelopesRef.current = nextEnvelopes;

      writeTableRegistrySync(nextRegistry);
      void idbWriteRegistry(nextRegistry);
      setRegistry(nextRegistry);
      setEnvelopesByRoom(nextEnvelopes);
      setSyncStatusByRoom((prev) => {
        const copy = { ...prev };
        delete copy[targetRoomId];
        return copy;
      });

      if (wasActive) {
        const nextActiveEnv = nextEnvelopes[nextActiveId];
        if (nextActiveEnv) {
          writeLocalEnvelopeSync(nextActiveEnv);
        }
        syncRoomUrl(nextActiveId);
        void hydrateRoom(nextActiveId);
      }
    },
    [clearRoomDebounce, hydrateRoom],
  );

  // Initial mount hydration (registry IDB fallback + active room KV/IDB sync)
  useEffect(() => {
    mountedRef.current = true;
    const controller = new AbortController();

    const bootHydrate = async () => {
      const activeId = registryRef.current.activeRoomId;
      const idbReg = await idbReadRegistry();
      if (
        idbReg &&
        registryRef.current.tables.length === 1 &&
        idbReg.tables.length > 1 &&
        idbReg.tables.some((t) => t.roomId === activeId)
      ) {
        const restored: TableRegistry = { ...idbReg, activeRoomId: activeId };
        const nextMap = { ...envelopesRef.current };
        for (const t of restored.tables) {
          if (!nextMap[t.roomId]) {
            nextMap[t.roomId] =
              readLocalEnvelopeSync(t.roomId, false) ??
              makeEmptyEnvelope(t.roomId);
          }
        }
        registryRef.current = restored;
        envelopesRef.current = nextMap;
        writeTableRegistrySync(restored);
        setRegistry(restored);
        setEnvelopesByRoom(nextMap);
      } else {
        void idbWriteRegistry(registryRef.current);
      }

      await hydrateRoom(activeId, controller.signal);
    };

    void bootHydrate();

    return () => {
      mountedRef.current = false;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Flush on exit / tab hidden & reconnect
  useEffect(() => {
    const flushAllOnExit = () => {
      writeTableRegistrySync(registryRef.current);
      const activeEnv = envelopesRef.current[registryRef.current.activeRoomId];
      if (activeEnv) {
        writeLocalEnvelopeSync(activeEnv);
      }
      for (const dirtyId of Array.from(dirtyRoomsRef.current)) {
        flushRoom(dirtyId, { keepalive: true });
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushAllOnExit();
      }
    };

    const handleOnline = () => {
      for (const dirtyId of Array.from(dirtyRoomsRef.current)) {
        const env = envelopesRef.current[dirtyId];
        if (env) void pushRoomNow(dirtyId, env);
      }
    };

    window.addEventListener('pagehide', flushAllOnExit);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);

    return () => {
      for (const timer of debounceTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
      debounceTimersRef.current.clear();
      window.removeEventListener('pagehide', flushAllOnExit);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
    };
  }, [flushRoom, pushRoomNow]);

  const activeRoomId = registry.activeRoomId;
  const activeEnvelope =
    envelopesByRoom[activeRoomId] ?? makeEmptyEnvelope(activeRoomId);
  const activeTable =
    registry.tables.find((t) => t.roomId === activeRoomId) ?? registry.tables[0];

  const tableSummaries = useMemo<TableSummary[]>(
    () =>
      registry.tables.map((table) => {
        const env = envelopesByRoom[table.roomId];
        const s = env?.state ?? createInitialState();
        const scores = computeScores(s.participants, s.rounds);
        return {
          table,
          state: s,
          scores,
          summary: formatTableSummary(
            s.participants,
            scores,
            s.rounds.length > 0,
          ),
          handsCount: s.rounds.length,
          hasSeriesData:
            s.matchHistory.length > 0 ||
            s.participants.some((p) => p.seriesWins > 0),
        };
      }),
    [registry.tables, envelopesByRoom],
  );

  return {
    state: activeEnvelope.state,
    dispatch,
    roomId: activeRoomId,
    activeTable,
    tables: registry.tables,
    tableSummaries,
    canAddTable: registry.tables.length < MAX_TABLES,
    syncStatus: syncStatusByRoom[activeRoomId] ?? 'idle',
    addTable,
    switchTable,
    renameTable,
    removeTable,
  };
}
