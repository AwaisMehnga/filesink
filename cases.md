# filesink — Real-World Failure & Behavior Scenarios

## Pairing & Joining Scenarios
- Host opens `/share`, guest scans QR or enters code -> both connect over LAN.
- Host opens `/share`, leaves tab idle for > 5 minutes -> room expires in Cloudflare KV -> guest scans old QR -> gets 404 expired error.
- Host generates a room, clicks **New Code** while guest is typing the old code -> old room is deleted -> guest gets 404.
- Host generates a room, guest joins -> a 3rd device scans the same QR code -> gets 409 "already paired" error.
- Guest opens `/share?code=XXXXXX` with a typo or expired code -> auto-join fails and shows error.
- Host creates a room, then switches to **Join Room** tab to join someone else -> old hosted room is abandoned/deleted.
- Host and guest are on different networks (e.g., laptop on Wi-Fi, phone on 4G/5G) -> signaling succeeds via Cloudflare, but WebRTC ICE fails after timeout.
- Host and guest are on public cafe/hotel/office Wi-Fi with AP/Client Isolation -> signaling succeeds, WebRTC ICE hangs and fails after 15s.
- Internet drops right during the 2-second Cloudflare KV handshake -> offer/answer request fails or times out.
- Cloudflare KV eventual consistency lags by 1–2s after guest posts answer -> host keeps polling `202` until answer propagates.

## Reload, Back Button & Tab Close Scenarios
- Host and guest are connected -> **host reloads page** -> old WebRTC connection dies, host gets a brand-new room code, guest gets disconnected.
- Host and guest are connected -> **guest reloads page** -> old WebRTC connection dies, guest's URL still has `?code=XXXXXX` which is already used -> guest hits 409/404 instead of reconnecting.
- Host is waiting for guest -> **host reloads page** -> old room code is gone and replaced with a new one -> anyone scanning the old QR fails.
- Host or guest clicks **Home** in navbar or browser **Back** button while connected -> component unmounts, WebRTC closes, other device gets disconnected.
- Host or guest closes the browser tab or force-quits the browser without clicking Disconnect -> `beforeunload` may not fire on mobile/crash -> other device sits until WebRTC ICE detects disconnect (5–15s delay).

## Mid-Transfer Interruption Scenarios
- File is 50% sent and **sender reloads page** -> transfer dies, receiver's progress bar could get stuck if `peer-disconnect` isn't handled cleanly, partial chunks must be discarded.
- File is 50% sent and **receiver reloads page** -> sender's DataChannel closes mid-loop -> send loop aborts and throws/stops cleanly.
- File is 50% sent and **Wi-Fi drops on sender or receiver** -> DataChannel stalls/freezes until ICE transitions to `disconnected`/`failed`.
- File is 50% sent and **mobile hotspot is turned off** -> local subnet disappears, both devices lose connection immediately.
- File is 50% sent and **sender clicks Cancel** -> receiver must clear partial chunks and reset progress bar, sender marks file as Cancelled.
- File is 50% sent and **either side clicks Disconnect** -> transfer aborts, partial chunks cleared, Blob URLs revoked.
- Phone screen locks or user switches apps on iOS/Android mid-transfer -> mobile OS suspends background tab, WebRTC freezes or drops, transfer stalls.

## File & Memory Scenarios
- User drops a very large file (e.g., 2 GB video) on a low-RAM phone -> receiver holds all chunks in RAM before building Blob -> browser tab can crash / OOM.
- User sends a 0-byte empty file -> division by zero could show `NaN%` progress if not guarded.
- Both host and guest send files at the exact same time -> bidirectional DataChannel carries interleaved chunks; send and receive progress must stay independent.
- User queues 10 files and clicks Send -> if file #4 fails or is cancelled, remaining queued files should not get stuck in `Sending...` state.
- User selects the exact same file twice in a row -> `<input type="file">` won't fire `onChange` unless input value is reset after selection.
- User receives 5 files and clicks **Disconnect** or **Clear All** before saving them -> Blob URLs are revoked and unsaved files are gone.
- User clicks **Download All** with multiple received files -> some mobile browsers (like iOS Safari) may block multiple rapid programmatic downloads.
- File has special characters, spaces, or emojis in the filename -> download attribute and UI truncation must not break.

## Text & Clipboard Scenarios
- User sends text/URL while a large file is currently transferring -> text message arrives over the same DataChannel without corrupting the binary file stream.
- User clicks **Copy** on a room code, share link, or received text on a browser/context where Clipboard API is restricted -> must not crash.

## Browser & Device Scenarios
- User opens two tabs on the same device to test -> both connect over loopback/LAN, reloading one tab disconnects the other.
- User switches Wi-Fi networks (e.g., 2.4 GHz to 5 GHz or Wi-Fi to hotspot) mid-session -> IP changes, WebRTC connection drops.
- Browser has WebRTC local IP obfuscation (mDNS `.local` candidates) enabled -> works on same LAN if both OSes resolve mDNS, otherwise can fail on restricted Windows/corporate setups.
- Older device or browser with WebGL disabled opens homepage -> 3D particle section must not crash the rest of the page.
