import { describe, expect, it } from 'vitest';
import {
  chooseNewerEnvelope,
  generateRoomId,
  getNextTableLabel,
  isValidRoomId,
  parseSessionEnvelope,
  parseTableRegistry,
  reconcileRegistryWithUrl,
  TTL_SECONDS,
  type StoredSessionEnvelope,
} from './persistence';
import { createInitialState } from '../hooks/useDominoStore';
import {
  onRequestGet,
  onRequestPut,
} from '../../functions/api/match/[id]';

function makeEnvelope(
  roomId: string,
  overrides: Partial<StoredSessionEnvelope> = {},
): StoredSessionEnvelope {
  return {
    version: 1,
    roomId,
    updatedAt: 1000,
    revision: 1,
    state: createInitialState(),
    ...overrides,
  };
}

class MemoryKV {
  store = new Map<string, string>();
  ttls = new Map<string, number | undefined>();

  async get(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async put(
    key: string,
    value: string,
    options?: { expirationTtl?: number },
  ): Promise<void> {
    this.store.set(key, value);
    this.ttls.set(key, options?.expirationTtl);
  }
}

describe('persistence helpers', () => {
  it('validates and generates room IDs', () => {
    const generated = generateRoomId();
    expect(isValidRoomId(generated)).toBe(true);
    expect(isValidRoomId('abc123')).toBe(true);
    expect(isValidRoomId('ab12')).toBe(false);
    expect(isValidRoomId('BAD_ID!')).toBe(false);
    expect(isValidRoomId('a'.repeat(20))).toBe(false);
  });

  it('parses valid envelopes and rejects malformed data', () => {
    const valid = makeEnvelope('k7m9p2');
    expect(parseSessionEnvelope(valid)?.roomId).toBe('k7m9p2');
    expect(parseSessionEnvelope({ version: 2, roomId: 'k7m9p2' })).toBeNull();
    expect(
      parseSessionEnvelope({ ...valid, roomId: 'BAD' }),
    ).toBeNull();
    expect(
      parseSessionEnvelope({
        ...valid,
        state: { ...valid.state, participants: [valid.state.participants[0]] },
      }),
    ).toBeNull();
  });

  it('chooses the newer envelope cleanly across all conflict cases', () => {
    const baseState = createInitialState();
    const withRound = {
      ...baseState,
      rounds: [
        { id: 'r1', participantId: 'team-1', points: 45, timestamp: 10 },
      ],
    };

    // Fresh empty local opening a shared URL with remote data -> remote wins
    const freshLocal = makeEnvelope('a4k9p2', {
      updatedAt: 0,
      revision: 0,
      state: baseState,
    });
    const remotePopulated = makeEnvelope('a4k9p2', {
      updatedAt: 500,
      revision: 2,
      state: withRound,
    });
    expect(chooseNewerEnvelope(freshLocal, remotePopulated)).toEqual({
      winner: remotePopulated,
      source: 'remote',
      shouldPushLocal: false,
    });

    // Offline local newer than remote -> local wins & shouldPushLocal
    const localNewer = makeEnvelope('a4k9p2', {
      updatedAt: 900,
      revision: 3,
      state: withRound,
    });
    expect(chooseNewerEnvelope(localNewer, remotePopulated)).toEqual({
      winner: localNewer,
      source: 'local',
      shouldPushLocal: true,
    });

    // Equal timestamp -> higher revision wins
    const sameTimeHigherRev = makeEnvelope('a4k9p2', {
      updatedAt: 500,
      revision: 5,
      state: withRound,
    });
    expect(chooseNewerEnvelope(remotePopulated, sameTimeHigherRev)).toEqual({
      winner: sameTimeHigherRev,
      source: 'remote',
      shouldPushLocal: false,
    });
  });
});

describe('Pages Function /api/match/[id]', () => {
  it('handles GET 404, PUT with 7-day TTL, GET 200, and stale-write protection', async () => {
    const kv = new MemoryKV();

    // GET missing -> 404
    const getMissing = await onRequestGet({
      request: new Request('https://domino.alonsobrito.xyz/api/match/abc123'),
      env: { DOMINO_KV: kv },
      params: { id: 'abc123' },
    });
    expect(getMissing.status).toBe(404);
    expect(getMissing.headers.get('Cache-Control')).toBe('no-store');

    // PUT valid -> 200 with 7-day TTL
    const newer = makeEnvelope('abc123', { updatedAt: 2000, revision: 2 });
    const putOk = await onRequestPut({
      request: new Request('https://domino.alonsobrito.xyz/api/match/abc123', {
        method: 'PUT',
        body: JSON.stringify(newer),
      }),
      env: { DOMINO_KV: kv },
      params: { id: 'abc123' },
    });
    expect(putOk.status).toBe(200);
    expect(kv.ttls.get('match:abc123')).toBe(TTL_SECONDS);

    // GET existing -> 200 with exact data
    const getOk = await onRequestGet({
      request: new Request('https://domino.alonsobrito.xyz/api/match/abc123'),
      env: { DOMINO_KV: kv },
      params: { id: 'abc123' },
    });
    expect(getOk.status).toBe(200);
    const getBody = (await getOk.json()) as {
      ok: boolean;
      data: StoredSessionEnvelope;
    };
    expect(getBody.ok).toBe(true);
    expect(getBody.data.revision).toBe(2);

    // PUT stale -> 200 stale: true, does not overwrite KV
    const older = makeEnvelope('abc123', { updatedAt: 1000, revision: 1 });
    const putStale = await onRequestPut({
      request: new Request('https://domino.alonsobrito.xyz/api/match/abc123', {
        method: 'PUT',
        body: JSON.stringify(older),
      }),
      env: { DOMINO_KV: kv },
      params: { id: 'abc123' },
    });
    expect(putStale.status).toBe(200);
    const staleBody = (await putStale.json()) as {
      ok: boolean;
      stale: boolean;
      data: StoredSessionEnvelope;
    };
    expect(staleBody.stale).toBe(true);
    expect(staleBody.data.revision).toBe(2);
    expect(JSON.parse(kv.store.get('match:abc123')!).revision).toBe(2);
  });

  it('rejects invalid room ID, oversized payload, and missing KV binding', async () => {
    const kv = new MemoryKV();

    const badId = await onRequestGet({
      request: new Request('https://domino.alonsobrito.xyz/api/match/!bad'),
      env: { DOMINO_KV: kv },
      params: { id: '!bad' },
    });
    expect(badId.status).toBe(400);

    const noKv = await onRequestGet({
      request: new Request('https://domino.alonsobrito.xyz/api/match/abc123'),
      env: {},
      params: { id: 'abc123' },
    });
    expect(noKv.status).toBe(503);

    const huge = await onRequestPut({
      request: new Request('https://domino.alonsobrito.xyz/api/match/abc123', {
        method: 'PUT',
        body: 'x'.repeat(40000),
      }),
      env: { DOMINO_KV: kv },
      params: { id: 'abc123' },
    });
    expect(huge.status).toBe(413);
  });
});

describe('multi-table registry helpers', () => {
  it('generates sequential table labels and reuses deleted gaps', () => {
    expect(getNextTableLabel([])).toBe('Mesa 1');
    expect(
      getNextTableLabel([
        { roomId: 'aaa111', label: 'Mesa 1', createdAt: 1 },
        { roomId: 'bbb222', label: 'Mesa 3', createdAt: 2 },
      ]),
    ).toBe('Mesa 2');
    expect(
      getNextTableLabel([
        { roomId: 'aaa111', label: 'Mesa 1', createdAt: 1 },
        { roomId: 'bbb222', label: 'Mesa 2', createdAt: 2 },
      ]),
    ).toBe('Mesa 3');
  });

  it('parses valid registries, deduplicates IDs, and repairs activeRoomId', () => {
    expect(parseTableRegistry(null)).toBeNull();
    expect(parseTableRegistry({ version: 1, tables: [] })).toBeNull();

    const parsed = parseTableRegistry({
      version: 1,
      activeRoomId: 'missing',
      tables: [
        { roomId: 'aaa111', label: 'Mesa 1', createdAt: 10 },
        { roomId: 'aaa111', label: 'Dup', createdAt: 11 },
        { roomId: 'bbb222', label: 'Patio', createdAt: 12 },
      ],
    });
    expect(parsed).toEqual({
      version: 1,
      activeRoomId: 'aaa111',
      tables: [
        { roomId: 'aaa111', label: 'Mesa 1', createdAt: 10 },
        { roomId: 'bbb222', label: 'Patio', createdAt: 12 },
      ],
    });
  });

  it('reconciles URL room IDs without overwriting existing tables', () => {
    const initial = reconcileRegistryWithUrl(null, null, 'aaa111', 100);
    expect(initial.registry.activeRoomId).toBe('aaa111');
    expect(initial.registry.tables).toHaveLength(1);
    expect(initial.addedFromUrl).toBe(false);

    // Existing room in URL -> activates it without duplicating
    const switchExisting = reconcileRegistryWithUrl(
      initial.registry,
      'aaa111',
      'zzz999',
      200,
    );
    expect(switchExisting.registry.tables).toHaveLength(1);
    expect(switchExisting.addedFromUrl).toBe(false);

    // External shared room in URL -> appends as Mesa 2 and activates it
    const appended = reconcileRegistryWithUrl(
      initial.registry,
      'bbb222',
      'zzz999',
      300,
    );
    expect(appended.registry.tables.map((t) => [t.roomId, t.label])).toEqual([
      ['aaa111', 'Mesa 1'],
      ['bbb222', 'Mesa 2'],
    ]);
    expect(appended.registry.activeRoomId).toBe('bbb222');
    expect(appended.addedFromUrl).toBe(true);
  });
});
