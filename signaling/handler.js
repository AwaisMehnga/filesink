const memoryRooms = new Map();
const MAX_ROOM_AGE_MS = 3 * 60 * 1000; // 3 minutes TTL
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

const getKvStore = (env) => env?.SIGNALING_SESSIONS || null;

const getNetworkId = async (request) => {
  const cfIp = request.headers.get('CF-Connecting-IP');
  const forwarded = request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim();
  const rawIp = cfIp || forwarded || 'local';

  // Local loopback addresses share a single local namespace
  if (rawIp === '127.0.0.1' || rawIp === '::1' || rawIp === 'local') {
    return 'local';
  }

  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`filesink-net:${rawIp}`),
  );
  return Array.from(new Uint8Array(digest).subarray(0, 6), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
};

const getRoomKey = (netId, code) => `room:${netId}:${code}`;

const saveRoom = async (roomKey, room, env) => {
  const kv = getKvStore(env);
  if (kv) {
    await kv.put(roomKey, JSON.stringify(room), {
      expirationTtl: Math.ceil(MAX_ROOM_AGE_MS / 1000),
    });
    return;
  }
  memoryRooms.set(roomKey, room);
};

const loadRoom = async (roomKey, env) => {
  const kv = getKvStore(env);
  if (kv) {
    const raw = await kv.get(roomKey);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  cleanupMemoryRooms();
  return memoryRooms.get(roomKey) || null;
};

const deleteRoom = async (roomKey, env) => {
  const kv = getKvStore(env);
  if (kv) {
    await kv.delete(roomKey);
    return;
  }
  memoryRooms.delete(roomKey);
};

const normalizeCode = (raw) => String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

export const handleSignalingRequest = async (request, env = {}) => {
  const url = new URL(request.url);

  if (request.method === 'OPTIONS') {
    return json({}, 204);
  }

  if (!getKvStore(env)) {
    cleanupMemoryRooms();
  }

  const parts = url.pathname.split('/').filter(Boolean);

  if (url.pathname === '/api/health' || url.pathname === '/health') {
    return json({
      status: 'ok',
      storage: getKvStore(env) ? 'cloudflare-kv' : 'memory',
    });
  }

  const netId = await getNetworkId(request);

  // POST /api/room -> Create a new room at epoch 1 scoped to this network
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

    const roomKey = getRoomKey(netId, code);
    const existing = await loadRoom(roomKey, env);
    if (existing && now() - existing.updatedAt <= MAX_ROOM_AGE_MS) {
      return json({ error: 'Room code already in use on this network.' }, 409);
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

    await saveRoom(roomKey, room, env);

    return json({
      code,
      epoch: room.epoch,
      expiresInMs: MAX_ROOM_AGE_MS,
    });
  }

  // /api/room/:code[/offer|/answer]
  if (parts[0] === 'api' && parts[1] === 'room' && parts[2]) {
    const code = normalizeCode(parts[2]);
    if (!CODE_PATTERN.test(code)) {
      return json({ error: 'Invalid room code.' }, 400);
    }

    const roomKey = getRoomKey(netId, code);

    // DELETE /api/room/:code -> Explicit session cleanup
    if (request.method === 'DELETE' && parts.length === 3) {
      await deleteRoom(roomKey, env);
      return json({ ok: true });
    }

    // PUT /api/room/:code/offer -> Host publishes a fresh offer (epoch + 1) for reconnection
    if (request.method === 'PUT' && parts[3] === 'offer') {
      const payload = await request.json().catch(() => null);
      const encryptedOffer = payload?.encryptedOffer;

      if (typeof encryptedOffer !== 'string' || encryptedOffer.length < 16) {
        return json({ error: 'Missing encrypted offer payload.' }, 400);
      }

      const existing = await loadRoom(roomKey, env);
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

      await saveRoom(roomKey, room, env);

      return json({
        code,
        epoch: room.epoch,
        expiresInMs: MAX_ROOM_AGE_MS,
      });
    }

    const room = await loadRoom(roomKey, env);
    if (!room || now() - room.updatedAt > MAX_ROOM_AGE_MS) {
      if (room) {
        await deleteRoom(roomKey, env);
      }
      return json({ error: 'Room not found or expired on this network.' }, 404);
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
      await saveRoom(roomKey, room, env);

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
      await saveRoom(roomKey, room, env);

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
};
