# filesink — Project Guide & System Design

## Overview

**filesink** is a minimal, privacy-focused peer-to-peer (P2P) file transfer web application designed for devices on the **same local network** (Wi-Fi or mobile hotspot). Files are transferred directly between browsers over a **WebRTC DataChannel**—no file data is ever uploaded to or relayed through a server.

### Tech Stack
- **Frontend:** React 19, Vite 8, Tailwind CSS 4, Lucide React
- **P2P Transport:** WebRTC (`RTCPeerConnection` + ordered `RTCDataChannel`)
- **Signaling (Production):** Cloudflare Pages Functions (`functions/api/[[route]].js`) + Cloudflare KV (`SIGNALING_SESSIONS`)
- **Signaling (Local Dev / Offline LAN):** Node.js + Express (`server.js`) with JSON file persistence (`.signaling-sessions.json`)

---

## Features

1. **One-Click Share Link Generation**
   - The host generates a session URL containing an authenticated `offer` token (`<sessionId>.<48-char-hex-key>`).
   - In local development (`localhost`), the URL automatically appends `&sig=http://<localIP>:3000` so peers on the same Wi-Fi/hotspot can reach the host's signaling server.
2. **Automatic Peer Join**
   - Opening the share link on another device automatically parses `?offer=...` (and optional `?sig=...`), fetches the WebRTC offer, posts the answer, and establishes the P2P link.
3. **Direct, Server-Free File Transfer**
   - Once connected, files flow directly between browsers over an encrypted WebRTC DataChannel (DTLS/SCTP).
4. **Multi-File Queueing & Sequential Transfer**
   - Users can select multiple files at once; files are sent sequentially with per-file metadata (`file-meta`), binary chunks, and completion markers (`file-end`).
5. **Chunked Streaming with Backpressure Control**
   - Files are sliced into **16 KB** (`16 * 1024` bytes) `ArrayBuffer` chunks.
   - Flow control pauses sending when `channel.bufferedAmount > 1 MB` (`CHUNK_SIZE * 64`) and resumes on `bufferedamountlow` (`256 KB` / `CHUNK_SIZE * 16`).
6. **Bidirectional Sharing & Real-Time Progress**
   - Both host and peer can send and receive files simultaneously on the same live workspace, with live percentage progress indicators.
7. **Instant Browser Downloads & Memory Cleanup**
   - Received chunks are assembled into a `Blob` and exposed via `URL.createObjectURL()`. Clicking a received file downloads it immediately; clearing files or disconnecting revokes all object URLs.
8. **Ephemeral, Authenticated Signaling Sessions**
   - Sessions expire automatically after **5 minutes** (`MAX_SESSION_AGE_MS = 300000`).
   - Session keys are verified with constant-time comparison (`timingSafeEqual`).

---

## System Design: Sharing Files Over Wi-Fi and Hotspot

filesink separates networking into two distinct planes:

1. **Signaling Plane (Control):** Lightweight HTTP JSON API used *only* to exchange WebRTC SDP offers/answers and ICE candidates during connection setup.
2. **Data Plane (Transfer):** Direct peer-to-peer WebRTC `RTCDataChannel` carrying file metadata and binary chunks directly over the local Wi-Fi or hotspot network.

### Architecture Diagram

```text
+-------------------+        1. POST /api/session (SDP Offer)        +---------------------------+
|                   | ---------------------------------------------> |    Signaling Backend      |
|   Host Browser    | <--------------------------------------------- |  (Cloudflare Pages + KV   |
| (Wi-Fi / Hotspot) |        2. offerToken (sessionId.key)           |   OR local server.js)     |
|                   |                                                +---------------------------+
|                   |        5. Poll GET /api/session/:id/answer            ^             |
|                   | <----------------------------------------------------/              |
+-------------------+                                                                     |
          |                                         3. GET /api/session/:id (Offer)       |
          |                                         4. POST /api/session/:id/answer       v
          |                                                                     +-------------------+
          |               6. Direct WebRTC DataChannel (DTLS/SCTP)              |                   |
          +====================================================================>|   Peer Browser    |
                   File bytes travel directly over local Wi-Fi / Hotspot        | (Wi-Fi / Hotspot) |
                   (No server relay, LAN speed)                                 +-------------------+
```

### How Wi-Fi & Hotspot Connectivity Works

- **Host-Only ICE Candidates (LAN-First):**
  - `setupPeer()` instantiates `new RTCPeerConnection()` with no external STUN or TURN servers.
  - Both peers gather local **host ICE candidates** (their local subnet IPv4/mDNS addresses on the Wi-Fi router or mobile hotspot) and wait up to `1200ms` (`MAX_ICE_GATHER_WAIT_MS`) for ICE gathering to complete before sending the SDP.
  - Because both devices are on the same Wi-Fi LAN or connected to the same mobile hotspot, they can route UDP packets directly to each other without traversing the public internet.
- **Mobile Hotspot Behavior:**
  - When Device A enables a mobile hotspot and Device B connects to it, Device A acts as the local router/gateway. Both devices share a private subnet (e.g., `192.168.x.x`), allowing WebRTC to form a direct local connection at full Wi-Fi speed.
- **Two Signaling Modes:**
  1. **Cloudflare Pages Mode (Deployed):**
     - Both devices use the same-origin `/api/session` endpoints hosted on Cloudflare Pages (`functions/api/[[route]].js`), backed by Cloudflare KV (`SIGNALING_SESSIONS`).
     - Devices only need brief internet access for the small SDP handshake. Once the DataChannel opens, **all file transfers happen locally over Wi-Fi/hotspot** without using internet bandwidth.
  2. **Local LAN Mode (`server.js`):**
     - `server.js` binds to `0.0.0.0:3000`, detects the host's non-internal IPv4 address via `os.networkInterfaces()`, and returns `localIP`.
     - The generated share link includes `?sig=http://<localIP>:3000`.
     - This mode works even on a completely **offline** Wi-Fi network or hotspot with no internet access.

---

## Connection & Signaling Lifecycle

1. **Host Creates Offer:**
   - Creates `RTCPeerConnection` and an ordered data channel named `secure-link` (`binaryType = 'arraybuffer'`).
   - Generates SDP offer, sets local description, waits for ICE gathering (max `1.2s`).
   - Sends `POST /api/session` with `{ offer }`.
   - Backend generates `sessionId` (UUID) + `key` (24 random bytes hex), stores session with status `waiting` (5-minute TTL), and returns `offerToken = "<sessionId>.<key>"`.
   - Host begins polling `GET /api/session/:sessionId/answer?key=...` every `500ms`.
2. **Peer Joins via Share Link:**
   - Peer opens `/?offer=<sessionId>.<key>` (plus optional `&sig=...`).
   - Fetches `GET /api/session/:sessionId?key=...` (session status transitions `waiting` -> `joined`).
   - Sets remote description (host's offer), creates SDP answer, sets local description, waits for ICE gathering.
   - Posts `POST /api/session/:sessionId/answer?key=...` (status transitions to `answered`).
3. **Connection Established:**
   - Host's poll receives the answer (status transitions to `connected`) and calls `setRemoteDescription(answer)`.
   - WebRTC completes ICE connectivity checks over the local Wi-Fi/hotspot and opens the `secure-link` DataChannel.
   - UI transitions from `ConnectionScreen` to `FileShareScreen`.

---

## File Transfer Protocol (Data Plane)

Over the open `RTCDataChannel`:

1. **Start Frame (JSON string):**
   ```json
   {
     "type": "file-meta",
     "transferId": "<uuid>",
     "name": "example.pdf",
     "size": 1048576,
     "mime": "application/pdf"
   }
   ```
2. **Data Frames (Binary `ArrayBuffer`):**
   - Sender slices `file.slice(offset, offset + 16384)` and sends each `ArrayBuffer`.
   - If `bufferedAmount > 1 MB`, sender awaits `bufferedamountlow` (`256 KB`) before continuing.
   - Receiver appends each chunk to an in-memory array and updates `receiveProgress`.
3. **End Frame (JSON string):**
   ```json
   {
     "type": "file-end",
     "transferId": "<uuid>"
   }
   ```
   - Receiver builds `new Blob(chunks, { type: mime })`, creates an object URL, and adds it to the downloadable `receivedFiles` list.

---

## Project Structure

| Path | Responsibility |
| --- | --- |
| `src/hooks/useSecureP2PLink.js` | Core WebRTC peer connection, signaling client, answer polling, chunked file transfer, and state management. |
| `src/App.jsx` | Root layout; switches between `ConnectionScreen` and `FileShareScreen` based on `isConnected`. |
| `src/components/ConnectionScreen.jsx` | Session link generation, copy-to-clipboard, connection status, and peer join UI. |
| `src/components/FileShareScreen.jsx` | File picker, queued files list, send/receive progress, and received file downloads. |
| `signaling/handler.js` | Platform-agnostic Fetch API signaling handler supporting Cloudflare KV with in-memory fallback. |
| `functions/api/[[route]].js` | Cloudflare Pages Functions catch-all entry point forwarding `/api/*` to `signaling/handler.js`. |
| `server.js` | Local Express signaling server (`0.0.0.0:3000`) with LAN IP detection and `.signaling-sessions.json` persistence. |
| `wrangler.toml` | Cloudflare Pages configuration (`dist` output dir) and `SIGNALING_SESSIONS` KV namespace bindings. |

---

## Known Limitations & Constraints

- **Same-Network Only:** No STUN/TURN servers are configured yet, so peers on different networks or behind strict NATs cannot connect.
- **AP / Client Isolation:** Public Wi-Fi networks (e.g., cafes, hotels, campuses) often block device-to-device traffic on the same Wi-Fi, which will cause WebRTC ICE to fail. Home Wi-Fi and mobile hotspots typically allow peer-to-peer traffic.
- **In-Memory File Assembly:** Received chunks are held in RAM until `file-end` builds a `Blob`, so very large files (multi-GB) are constrained by browser memory.
