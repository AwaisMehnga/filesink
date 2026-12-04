const memoryRooms = new Map();
const MAX_ROOM_AGE_MS = 3 * 60 * 1000; // 3 minutes TTL
const MAX_ROOM_AGE_SEC = Math.ceil(MAX_ROOM_AGE_MS / 1000);
const CODE_PATTERN = /^[A-Z2-9]{6}$/;

const now = () => Date.now();

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });

const cleanupMemoryRooms = () => {
  const currentTime = now();
  for (const [key, room] of memoryRooms.entries()) {
    if (currentTime - room.updatedAt > MAX_ROOM_AGE_MS) {
      memoryRooms.delete(key);
    }
  }
};

// Use Cloudflare Edge Cache API (unlimited free writes, zero KV daily limit) + in-memory fallback
const getEdgeCache = () => {
  try {
    return typeof caches !== 'undefined' && caches.default ? caches.default : null;
  } catch {
    return null;
  }
};

const getCacheRequest = (roomKey) => new Request(`https://filesink-signaling.internal/${roomKey}`);

const FALLBACK_STUN_SERVERS = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
];

const getIceServers = async (env) => {
  const tokenId = env?.TURN_TOKEN_ID || env?.CF_TURN_TOKEN_ID;
  const apiToken = env?.TURN_API_KEY || env?.CF_TURN_API_TOKEN;

  if (tokenId && apiToken) {
    try {
      const res = await fetch(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${tokenId}/credentials/generate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ ttl: 3600 }),
        },
      );
      if (res.ok) {
        const data = await res.json();
        if (data?.iceServers) {
          const turnList = Array.isArray(data.iceServers) ? data.iceServers : [data.iceServers];
          return {
            iceServers: [...FALLBACK_STUN_SERVERS, ...turnList],
            provider: 'cloudflare-turn',
          };
        }
      }
    } catch {
      // Fall back to STUN only if Cloudflare TURN API is unreachable.
    }
  }

  return { iceServers: FALLBACK_STUN_SERVERS, provider: 'stun-only' };
};

const saveRoom = async (roomKey, room) => {
  memoryRooms.set(roomKey, room);
  const cache = getEdgeCache();
  if (!cache) return;
  try {
    await cache.put(
      getCacheRequest(roomKey),
      new Response(JSON.stringify(room), {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': `public, max-age=${MAX_ROOM_AGE_SEC}`,
        },
      }),
    );
  } catch {
    // Keep in-memory copy if Edge Cache write fails.
  }
};

const loadRoom = async (roomKey) => {
  cleanupMemoryRooms();
  const cache = getEdgeCache();
  if (cache) {
    try {
      const cached = await cache.match(getCacheRequest(roomKey));
      if (cached) {
        const parsed = await cached.json();
        if (parsed && now() - parsed.updatedAt <= MAX_ROOM_AGE_MS) {
          memoryRooms.set(roomKey, parsed);
          return parsed;
        }
      }
    } catch {
      // Fall back to in-memory store.
    }
  }
  return memoryRooms.get(roomKey) || null;
};

const deleteRoom = async (roomKey) => {
  memoryRooms.delete(roomKey);
  const cache = getEdgeCache();
  if (!cache) return;
  try {
    await cache.delete(getCacheRequest(roomKey));
  } catch {
    // Ignore cache delete errors.
  }
};

const normalizeCode = (raw) => String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

export const handleSignalingRequest = async (request, env = {}) => {
  try {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return json({}, 204);
    }

    cleanupMemoryRooms();

    const parts = url.pathname.split('/').filter(Boolean);

    if (url.pathname === '/api/health' || url.pathname === '/health') {
      return json({
        status: 'ok',
        storage: getEdgeCache() ? 'cloudflare-edge-cache' : 'memory',
      });
    }

    if (url.pathname === '/api/ice-servers' && request.method === 'GET') {
      const iceConfig = await getIceServers(env);
      return json(iceConfig);
    }

    // POST /api/room -> Create a new room at epoch 1
    if (parts[0] === 'api' && parts[1] === 'room' && parts.length === 2 && request.method === 'POST') {
      const payload = await request.json().catch(() => null);
      const code = normalizeCode(payload?.code);
      const encryptedOffer = payload?.encryptedOffer;

      if (!CODE_PATTERN.test(code)) {
        return json({ error: 'Invalid room code format.' }, 400);
      }

      if (typeof encryptedOffer !== 'string' || encryptedOffer.length < 16) {
        return json({ error: 'Missing encrypted offer payload.' }, 400);
      }

      const roomKey = `room-${code}`;
      const existing = await loadRoom(roomKey);
      if (existing && now() - existing.updatedAt <= MAX_ROOM_AGE_MS) {
        return json({ error: 'Room code already in use.' }, 409);
      }

      const room = {
        epoch: 1,
        encryptedOffer,
        encryptedAnswer: null,
        answerEpoch: 0,
        hostCandidates: [],
        guestCandidates: [],
        updatedAt: now(),
      };

      await saveRoom(roomKey, room);

      return json({
        code,
        epoch: room.epoch,
        expiresInMs: MAX_ROOM_AGE_MS,
      });
    }

    // /api/room/:code[/offer|/answer|/candidates]
    if (parts[0] === 'api' && parts[1] === 'room' && parts[2]) {
      const code = normalizeCode(parts[2]);
      if (!CODE_PATTERN.test(code)) {
        return json({ error: 'Invalid room code.' }, 400);
      }

      const roomKey = `room-${code}`;

      if (request.method === 'DELETE' && parts.length === 3) {
        await deleteRoom(roomKey);
        return json({ ok: true });
      }

      // PUT /api/room/:code/offer -> Host publishes a fresh offer (epoch + 1)
      if (request.method === 'PUT' && parts[3] === 'offer') {
        const payload = await request.json().catch(() => null);
        const encryptedOffer = payload?.encryptedOffer;

        if (typeof encryptedOffer !== 'string' || encryptedOffer.length < 16) {
          return json({ error: 'Missing encrypted offer payload.' }, 400);
        }

        const existing = await loadRoom(roomKey);
        const nextEpoch = existing ? existing.epoch + 1 : 1;

        const room = {
          epoch: nextEpoch,
          encryptedOffer,
          encryptedAnswer: null,
          answerEpoch: 0,
          hostCandidates: [],
          guestCandidates: [],
          updatedAt: now(),
        };

        await saveRoom(roomKey, room);

        return json({
          code,
          epoch: room.epoch,
          expiresInMs: MAX_ROOM_AGE_MS,
        });
      }

      const room = await loadRoom(roomKey);
      if (!room || now() - room.updatedAt > MAX_ROOM_AGE_MS) {
        if (room) {
          await deleteRoom(roomKey);
        }
        return json({ error: 'Room not found or expired.' }, 404);
      }

      // GET /api/room/:code[?afterEpoch=N] -> Guest fetches latest offer
      if (request.method === 'GET' && parts.length === 3) {
        const afterEpoch = Number(url.searchParams.get('afterEpoch') || 0);
        if (afterEpoch > 0 && room.epoch <= afterEpoch) {
          return json({ status: 'waiting-reoffer', epoch: room.epoch }, 202);
        }

        return json({
          code,
          epoch: room.epoch,
          encryptedOffer: room.encryptedOffer,
        });
      }

      // POST /api/room/:code/answer -> Guest posts encrypted answer for current epoch
      if (request.method === 'POST' && parts[3] === 'answer') {
        const payload = await request.json().catch(() => null);
        const encryptedAnswer = payload?.encryptedAnswer;
        const answerEpoch = Number(payload?.epoch || room.epoch);

        if (typeof encryptedAnswer !== 'string' || encryptedAnswer.length < 16) {
          return json({ error: 'Missing encrypted answer payload.' }, 400);
        }

        if (answerEpoch !== room.epoch) {
          return json({ error: 'Stale offer epoch. Refreshing offer.' }, 409);
        }

        room.encryptedAnswer = encryptedAnswer;
        room.answerEpoch = answerEpoch;
        room.updatedAt = now();
        await saveRoom(roomKey, room);

        return json({ ok: true, epoch: room.epoch });
      }

      // GET /api/room/:code/answer?epoch=N -> Host polls for matching epoch answer
      if (request.method === 'GET' && parts[3] === 'answer') {
        const expectedEpoch = Number(url.searchParams.get('epoch') || room.epoch);
        if (!room.encryptedAnswer || room.answerEpoch !== expectedEpoch) {
          return json({ status: 'waiting-answer', epoch: room.epoch }, 202);
        }

        return json({
          encryptedAnswer: room.encryptedAnswer,
          epoch: room.answerEpoch,
        });
      }

      // POST /api/room/:code/candidates -> Trickle ICE candidate batch
      if (request.method === 'POST' && parts[3] === 'candidates') {
        const payload = await request.json().catch(() => null);
        const senderRole = payload?.role === 'host' ? 'host' : 'guest';
        const candidateEpoch = Number(payload?.epoch || room.epoch);
        const list = Array.isArray(payload?.candidates) ? payload.candidates : [];

        if (candidateEpoch !== room.epoch || !list.length) {
          return json({ ok: true, count: 0 });
        }

        const targetKey = senderRole === 'host' ? 'hostCandidates' : 'guestCandidates';
        if (!Array.isArray(room[targetKey])) room[targetKey] = [];
        room[targetKey].push(...list.slice(0, 32));
        room.updatedAt = now();
        await saveRoom(roomKey, room);

        return json({ ok: true, count: room[targetKey].length });
      }

      // GET /api/room/:code/candidates?from=host|guest&epoch=N&since=K -> Fetch remote trickle candidates
      if (request.method === 'GET' && parts[3] === 'candidates') {
        const fromRole = url.searchParams.get('from') === 'host' ? 'host' : 'guest';
        const expectedEpoch = Number(url.searchParams.get('epoch') || room.epoch);
        const since = Math.max(0, Number(url.searchParams.get('since') || 0));

        if (expectedEpoch !== room.epoch) {
          return json({ candidates: [], total: 0 });
        }

        const sourceKey = fromRole === 'host' ? 'hostCandidates' : 'guestCandidates';
        const all = Array.isArray(room[sourceKey]) ? room[sourceKey] : [];
        return json({
          candidates: all.slice(since),
          total: all.length,
        });
      }
    }

    return json({ error: 'Not found' }, 404);
  } catch (err) {
    return json({ error: err?.message || 'Signaling error.' }, 500);
  }
};
