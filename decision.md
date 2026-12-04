# filesink — Architectural Decision Record (`decision.md`)

## 1. Problems with the Previous Design

The previous signaling and WebRTC lifecycle was built as a **one-shot handshake**:
- **Guest reload broke the room:** Once the guest posted an answer, the room status became `answered`/`connected`. Reloading the guest tab hit `GET /api/room/:code` and received `409 Already paired`, leaving both devices stranded.
- **Host reload abandoned the room:** The host's URL stayed `/share` (without `?code=XXXXXX`). Reloading generated a brand-new room code, permanently stranding the guest.
- **Global room code namespace:** KV stored rooms under `room:<CODE>`. Two unrelated pairs on different Wi-Fi networks could collide on the same code.
- **Stale rooms lingered:** If a connection dropped and neither side clicked Disconnect, the room stayed in KV until the full 5-minute TTL expired.

Patching these one by one with flags and retries would create fragile spaghetti. Instead, we are replacing the one-shot model with a **Symmetric, Network-Scoped, Epoch-Based Room Architecture**.

---

## 2. New Architectural Decisions

### Decision A: Network-Scoped KV Namespace (`room:<netId>:<CODE>`)
- Every signaling request derives a short network identifier `<netId>` from the client's public IP (`CF-Connecting-IP`, falling back to `X-Forwarded-For`, or `local` in local `wrangler pages dev`).
- Because devices on the **same Wi-Fi router or mobile hotspot** share the same public NAT IP, they automatically land in the same `<netId>` namespace.
- Devices on **different networks** can independently use the exact same 6-character room code with zero collision.

### Decision B: Symmetric URLs (`/share?code=XXXXXX`) on Both Sides
- Both **Host** and **Guest** keep `/share?code=XXXXXX` in the browser address bar as soon as a room is active.
- Each tab stores its lightweight role (`host` or `guest`) in `sessionStorage` keyed by the room code (`filesink_role_<CODE>`).
- Reloading either tab preserves the room code from the URL and the role from `sessionStorage`, allowing automatic seamless reconnection.

### Decision C: Epoch-Based Reconnection (No One-Shot `409` Deadlocks)
Instead of locking a room permanently after one handshake, each room in KV tracks a monotonic `epoch`:
```json
{
  "epoch": 2,
  "encryptedOffer": "...",
  "encryptedAnswer": "...",
  "answerEpoch": 2,
  "updatedAt": 1733300000000
}
```
- **When Guest reloads:**
  1. Host detects DataChannel close / `peer-disconnect` -> immediately generates a fresh WebRTC offer (`epoch + 1`), sends `PUT /api/room/:code/offer`, and polls for `answerEpoch === epoch + 1`.
  2. Guest reloads `/share?code=XXXXXX` -> fetches `GET /api/room/:code`, receives the fresh offer, posts its new answer for `epoch + 1` -> **both reconnect automatically**.
- **When Host reloads:**
  1. Guest detects disconnect -> stays on `/share?code=XXXXXX` and polls `GET /api/room/:code?afterEpoch=<oldEpoch>` (up to 30s).
  2. Host reloads `/share?code=XXXXXX` -> `sessionStorage` identifies it as `host` -> generates a fresh offer (`epoch + 1`), sends `PUT /api/room/:code/offer`, and polls for answer.
  3. Guest's poll receives the new `epoch + 1` offer, posts its answer -> **both reconnect automatically**.

### Decision D: Automatic Stale Session Cleanup
- **Active Disconnect:** Clicking **Disconnect** sends `peer-disconnect`, deletes the room from KV (`DELETE /api/room/:code`), clears `sessionStorage`, and strips `?code=` from the URL.
- **Long Connection Loss:** If reconnection does not succeed within **30 seconds** (`RECONNECT_TIMEOUT_MS = 30000`), the client stops retrying, deletes the stale room from KV, and shows a clean `Session Ended` state.
- **KV TTL:** Every KV write sets `expirationTtl: 180` (3 minutes) so abandoned rooms (e.g., both tabs force-closed) are always purged automatically.

---

## 3. API Surface (`signaling/handler.js`)

| Endpoint | Purpose |
| --- | --- |
| `POST /api/room` | Create a new room `{ code, encryptedOffer }` at `epoch: 1` scoped to `<netId>`. |
| `PUT /api/room/:code/offer` | Host publishes a fresh offer for `epoch + 1` (used on reload or peer disconnect). |
| `GET /api/room/:code` | Guest fetches the latest offer. Optional `?afterEpoch=N` returns `202` until `room.epoch > N`. |
| `POST /api/room/:code/answer` | Guest posts `{ encryptedAnswer, epoch }` matching the current offer epoch. |
| `GET /api/room/:code/answer?epoch=N` | Host polls until `room.answerEpoch === N` and `encryptedAnswer` is present (`202` while waiting). |
| `DELETE /api/room/:code` | Cleanly removes the room from KV on Disconnect or long timeout. |
| `GET /api/health` | Health check returning `{ status: 'ok', storage }`. |
