interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number },
  ): Promise<void>;
}

interface Env {
  DOMINO_KV?: KVNamespaceLike;
}

interface PagesContext {
  request: Request;
  env: Env;
  params: { id?: string | string[] };
}

interface SessionEnvelopeShape {
  version: number;
  roomId: string;
  updatedAt: number;
  revision: number;
  state: {
    settings: Record<string, unknown>;
    participants: unknown[];
    rounds: unknown[];
    matchHistory: unknown[];
  };
}

const ROOM_ID_REGEX = /^[a-z0-9]{6,16}$/;
const MAX_BODY_BYTES = 32768;
const TTL_SECONDS = 604800; // 7 days

const BASE_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: BASE_HEADERS,
  });
}

function getNormalizedRoomId(params: PagesContext['params']): string | null {
  const raw = Array.isArray(params.id) ? params.id[0] : params.id;
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase();
  return ROOM_ID_REGEX.test(normalized) ? normalized : null;
}

function isValidEnvelope(
  raw: unknown,
  expectedRoomId: string,
): raw is SessionEnvelopeShape {
  if (!raw || typeof raw !== 'object') return false;
  const env = raw as Partial<SessionEnvelopeShape>;
  if (
    env.version !== 1 ||
    env.roomId !== expectedRoomId ||
    typeof env.updatedAt !== 'number' ||
    !Number.isFinite(env.updatedAt) ||
    typeof env.revision !== 'number' ||
    !Number.isFinite(env.revision) ||
    env.revision < 0 ||
    !env.state ||
    typeof env.state !== 'object'
  ) {
    return false;
  }

  const s = env.state as Partial<SessionEnvelopeShape['state']>;
  return (
    Boolean(s.settings) &&
    typeof s.settings === 'object' &&
    Array.isArray(s.participants) &&
    s.participants.length >= 2 &&
    s.participants.length <= 4 &&
    Array.isArray(s.rounds) &&
    Array.isArray(s.matchHistory)
  );
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const id = getNormalizedRoomId(context.params);
  if (!id) {
    return jsonResponse({ ok: false, error: 'invalid_room_id' }, 400);
  }
  if (!context.env.DOMINO_KV) {
    return jsonResponse({ ok: false, error: 'kv_unavailable' }, 503);
  }

  const raw = await context.env.DOMINO_KV.get(`match:${id}`);
  if (!raw) {
    return jsonResponse({ ok: false, error: 'not_found' }, 404);
  }

  try {
    const data: unknown = JSON.parse(raw);
    return jsonResponse({ ok: true, data }, 200);
  } catch {
    return jsonResponse({ ok: false, error: 'corrupt_record' }, 500);
  }
}

export async function onRequestPut(context: PagesContext): Promise<Response> {
  const id = getNormalizedRoomId(context.params);
  if (!id) {
    return jsonResponse({ ok: false, error: 'invalid_room_id' }, 400);
  }
  if (!context.env.DOMINO_KV) {
    return jsonResponse({ ok: false, error: 'kv_unavailable' }, 503);
  }

  const bodyText = await context.request.text();
  if (bodyText.length > MAX_BODY_BYTES) {
    return jsonResponse({ ok: false, error: 'payload_too_large' }, 413);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    return jsonResponse({ ok: false, error: 'invalid_json' }, 400);
  }

  if (!isValidEnvelope(parsed, id)) {
    return jsonResponse({ ok: false, error: 'invalid_payload' }, 400);
  }

  const key = `match:${id}`;
  const existingRaw = await context.env.DOMINO_KV.get(key);
  if (existingRaw) {
    try {
      const existing = JSON.parse(existingRaw) as Partial<SessionEnvelopeShape>;
      const existingUpdated =
        typeof existing.updatedAt === 'number' ? existing.updatedAt : 0;
      const existingRev =
        typeof existing.revision === 'number' ? existing.revision : 0;

      if (
        existingUpdated > parsed.updatedAt ||
        (existingUpdated === parsed.updatedAt && existingRev > parsed.revision)
      ) {
        return jsonResponse({ ok: true, stale: true, data: existing }, 200);
      }
    } catch {
      // Overwrite corrupt existing record
    }
  }

  await context.env.DOMINO_KV.put(key, JSON.stringify(parsed), {
    expirationTtl: TTL_SECONDS,
  });

  return jsonResponse(
    {
      ok: true,
      stale: false,
      ttlSeconds: TTL_SECONDS,
      updatedAt: parsed.updatedAt,
    },
    200,
  );
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: {
      ...BASE_HEADERS,
      Allow: 'GET, PUT, OPTIONS',
    },
  });
}

export async function onRequest(): Promise<Response> {
  return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405);
}
