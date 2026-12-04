# filesink v2 — Full Design & System Features Guide

> **Architecture Constraint:** 100% Cloudflare (Cloudflare Pages + Pages Functions + Cloudflare KV). **Zero Node.js backend / Express server** (`server.js` and `.signaling-sessions.json` will be removed).

---

## 1. Product Vision & Reference Inspiration

Inspired by [`salimkt/web-share`](https://github.com/salimkt/web-share) and modern web design trends, **filesink v2** is a full-fledged, zero-install web application for **ultra-fast local file & text sharing over the same Wi-Fi or mobile hotspot**.

### What We Take from `salimkt/web-share` (Adapted for Cloudflare)
| Feature | `salimkt/web-share` Approach | `filesink v2` (Cloudflare-Native) Approach |
| --- | --- | --- |
| **Pairing UX** | Room code + QR code | 6-char room code (e.g. `A7K-92P`), scannable QR code, and one-click share link (`/share?code=...`) |
| **Online Signaling** | Public MQTT brokers (`wss://`) | **Cloudflare Pages Functions** (`/api/room/*`) + **Cloudflare KV** (`SIGNALING_SESSIONS`) with 5-min TTL |
| **Signaling Privacy** | AES-GCM encrypted handshake | Web Crypto **AES-GCM** encryption of SDP payloads derived from the room code (KV never sees plaintext SDP) |
| **Offline Hotspot Mode** | Offline QR-to-QR SDP exchange | Built-in **Offline QR Mode** toggle for zero-internet hotspots (compressed SDP in QR codes) |
| **Offline App Loading** | PWA Service Worker | **PWA** (`manifest.webmanifest` + Service Worker) so devices can open `/share` even without internet |

---

## 2. Information Architecture & Routing

The application is split into **two distinct experiences** using client-side routing (`react-router-dom`) with a Cloudflare Pages SPA fallback (`public/_redirects` -> `/* /index.html 200`):

1. **`/` — Homepage (Marketing & Product Landing Page)**
   - Dedicated editorial landing page showcasing speed, privacy, and how local Wi-Fi/hotspot transfers work.
   - **No file-sharing widget on the homepage.** Clear CTAs route directly to `/share`.
2. **`/share` (and `/share?code=XXXXXX`) — Dedicated Share Workspace**
   - Distraction-free app interface for creating a room, joining via code/QR, and transferring files or text snippets.

---

## 3. Visual Design & Interactive Motion System

### Aesthetic Direction
- **Modern Neo-Editorial Tech**: Crisp, high-contrast surfaces, subtle architectural dot-grid backgrounds, hairline borders, and tactile glassmorphic elevation.
- **Typography**: Clean geometric display headings (tight tracking, bold hierarchy) paired with monospace accents for room codes, transfer speeds (`MB/s`), and file sizes.
- **Color Palette**: Clean light/dark-ready palette anchored by deep obsidian ink (`#09090B`), pure alabaster surfaces (`#FFFFFF` / `#F8FAFC`), and an electric cobalt/indigo accent (`#4F46E5` -> `#06B6D4` gradient highlights) for active network states and live transfer beams.

### Interactive Motion Language (`framer-motion` + CSS)
- **Hero Network Pulse Visualization**: An interactive animated diagram on the homepage showing a Laptop and Smartphone connected over a local Wi-Fi wave, with glowing data packets streaming directly peer-to-peer (and a subtle "0 bytes to cloud" indicator).
- **Scroll-Triggered Staggered Reveals**: Bento cards, feature steps, and architecture comparisons smoothly fade and lift into view (`viewport={{ once: true }}`).
- **Tactile Micro-Interactions**:
  - Magnetic hover borders and subtle tilt/glow on Bento feature cards.
  - Spring-physics tab indicator (`layoutId`) when switching between **Create Room** and **Join Room**.
  - Animated drag-and-drop zone that expands and pulses when dragging files over the window.
  - Smooth animated progress bars with live speed (`MB/s`) and ETA, plus a subtle completion checkmark burst when a file finishes.

---

## 4. Page-by-Page Breakdown

### A. Homepage (`/`)
1. **Sticky Glassmorphic Navbar**
   - Brand mark (`filesink`), anchor links (`Features`, `How It Works`, `Privacy`), GitHub link, and primary CTA button: **`Start Sharing ->`** (`/share`).
2. **Hero Section**
   - Eyebrow pill: `Direct LAN & Hotspot Transfer • Zero Cloud Storage`
   - Headline: *"Share files at Wi-Fi speed. Directly between devices."*
   - Subheadline: Explain instant browser-to-browser transfers over the same Wi-Fi or mobile hotspot with no sign-up and no file size caps.
   - CTAs: **`Launch Share Room`** (`/share`) and **`See How It Works`** (`#how-it-works`).
   - Interactive animated P2P transfer graphic (Laptop <-> Phone).
3. **Interactive Bento Feature Grid (`#features`)**
   - **Full Wi-Fi & Hotspot Speed** (direct local subnet transfer)
   - **QR & 6-Digit Room Codes** (instant phone-to-laptop pairing)
   - **Zero Cloud Storage** (files never touch any server)
   - **End-to-End Encrypted** (WebRTC DTLS + encrypted signaling)
   - **Files & Instant Text** (send photos, videos, ZIPs, or clipboard snippets)
   - **Offline Hotspot Ready** (PWA + optional Offline QR handshake)
4. **Animated "How It Works" 3-Step Flow (`#how-it-works`)**
   - Step 1: Open `/share` on Device A -> generates QR code & 6-character code.
   - Step 2: Scan QR or enter code on Device B (same Wi-Fi or hotspot).
   - Step 3: Drop files or paste text -> transfers directly at LAN speed.
5. **Privacy & Architecture Comparison (`#privacy`)**
   - Side-by-side visual: *Traditional Cloud Share* (Upload -> Server -> Download) vs. *filesink* (Device A ===Direct LAN===> Device B).
6. **FAQ Accordion & Footer**
   - Answers common Wi-Fi/hotspot questions (AP isolation, mobile hotspot usage, browser support, privacy).
   - Clean footer with brand, links, and attribution.

### B. Dedicated Share Page (`/share`)
1. **Top Workspace Bar**
   - Back to Home (`/`), live connection status pill (`Idle` / `Waiting for Peer` / `Connected over LAN`), and `Disconnect` button when active.
2. **State 1: Pairing View (Not Connected)**
   - **Mode Switcher:** `Send / Host` | `Join Room`
   - **Host Mode:**
     - Automatically creates a room on load (or on click) and displays:
       - Large scannable **QR Code** (encodes `https://<domain>/share?code=XXXXXX`)
       - Bold **6-character Room Code** (`XXX-XXX`) with one-click copy
       - **Copy Share Link** button
       - **Offline QR Mode** toggle (for zero-internet hotspots)
   - **Join Mode:**
     - Segmented 6-character code input (`XXX-XXX`) with auto-advance & paste support
     - **Scan QR Code** button (uses device camera via Web APIs)
     - **Offline QR Mode** option
3. **State 2: Connected Transfer Workspace**
   - **Drag-and-Drop File Zone**: Click or drop multiple files anywhere in the zone.
   - **Quick Text / Link Share Bar**: Paste a URL or text note and send it instantly to the other device with one-click copy on the receiver's side.
   - **Live Transfer Telemetry**:
     - Active file name, percentage, **real-time speed (`MB/s`)**, and **ETA**.
     - Cancel active transfer button.
   - **Two-Column Workspace**:
     - **Outgoing Queue**: Queued & sent files with status badges.
     - **Received Items**: Received files (with file type icons, sizes, and one-click **Download** / **Download All**) + received text snippets (with one-click **Copy**).

---

## 5. System Design (100% Cloudflare + Direct Wi-Fi/Hotspot)

### 1. Signaling Plane (Cloudflare Pages Functions + KV)
All signaling lives in `functions/api/[[route]].js` backed by `wrangler.toml`'s `SIGNALING_SESSIONS` KV namespace. **No Node.js server is used.**

- **Room Code Generation:** 6-character unambiguous alphanumeric code (e.g., `A7K92P`, excluding `0/O/1/I/L`).
- **Encrypted Signaling (Zero-Knowledge KV):**
  - The host derives an AES-GCM key from the room code using Web Crypto (`PBKDF2` / `SHA-256`).
  - The SDP Offer and Answer are encrypted client-side before being sent to Cloudflare KV.
  - Cloudflare KV stores `{ encryptedOffer, encryptedAnswer, status, createdAt }` with `expirationTtl: 300` (5 minutes).
- **API Endpoints:**
  - `POST /api/room` — Creates a room with `{ code, encryptedOffer }`.
  - `GET /api/room/:code` — Peer fetches `{ encryptedOffer }`, transitions status to `joined`.
  - `POST /api/room/:code/answer` — Peer posts `{ encryptedAnswer }`, transitions status to `answered`.
  - `GET /api/room/:code/answer` — Host polls (every `500ms`) until `200 OK` with `{ encryptedAnswer }`.

### 2. Data Plane (WebRTC over Wi-Fi & Hotspot)
- **LAN-First ICE:** `new RTCPeerConnection()` with host candidates only (fast `1200ms` ICE gather timeout) so traffic stays strictly on the local Wi-Fi or mobile hotspot subnet.
- **High-Throughput Chunking:**
  - Upgrade chunk size from `16 KB` to **`64 KB`** (`65536` bytes) for significantly higher Wi-Fi/hotspot throughput.
  - Backpressure control: `BUFFER_LIMIT = 2 MB`, `bufferedAmountLowThreshold = 512 KB`.
- **Framing Protocol:**
  - `text-message`: `{ type: 'text-message', id, text, timestamp }`
  - `file-meta`: `{ type: 'file-meta', transferId, name, size, mime }`
  - Binary `ArrayBuffer` chunks (`64 KB`)
  - `file-end`: `{ type: 'file-end', transferId }`
  - `file-cancel`: `{ type: 'file-cancel', transferId }`
- **Diagnostics:** If ICE fails, surface a clear, helpful tip (e.g., *"Make sure both devices are on the same Wi-Fi or mobile hotspot, and that public Wi-Fi AP/client isolation isn't enabled."*).

### 3. Dependencies to Add (Frontend Only)
- `react-router-dom` — Clean routing between `/` (Homepage) and `/share` (App).
- `framer-motion` — Smooth modern web animations and interactive micro-motions.
- `qrcode.react` — Crisp, lightweight SVG QR code generation for room pairing.
- *(Remove `express` and `cors` from `package.json`, and remove `server.js` and `.signaling-sessions.json`.)*

---

## 6. Implementation Roadmap

1. **Cleanup & Routing Setup:** Remove `server.js`, `.signaling-sessions.json`, `express`, and `cors`. Install `react-router-dom`, `framer-motion`, and `qrcode.react`. Add `public/_redirects` for Cloudflare Pages SPA routing.
2. **Cloudflare Signaling Upgrade:** Update `signaling/handler.js` for 6-char room codes + encrypted payload storage in Cloudflare KV.
3. **WebRTC Engine Upgrade:** Upgrade `useSecureP2PLink.js` with AES-GCM signaling encryption, `64 KB` chunking, live `MB/s` speed & ETA calculation, text snippet sharing, and transfer cancellation.
4. **Homepage (`/`):** Build the full landing page with animated Hero P2P visual, Bento feature grid, 3-step animated flow, privacy comparison, and FAQ.
5. **Dedicated Share Page (`/share`):** Build the pairing view (QR code + 6-char code + share link) and connected workspace (drag-and-drop, text share, telemetry, downloads).
6. **Build & Deploy:** Verify with `pnpm run build` and deploy to Cloudflare Pages via `wrangler pages deploy dist`.
