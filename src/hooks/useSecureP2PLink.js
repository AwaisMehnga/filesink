import { useCallback, useEffect, useRef, useState } from 'react';
import {
  decryptSignalingPayload,
  encryptSignalingPayload,
  generateRoomCode,
  normalizeRoomCode,
} from '../utils/crypto';

const CHUNK_SIZE = 64 * 1024; // 64 KB chunks for fast Wi-Fi/hotspot throughput
const BUFFER_LIMIT = 2 * 1024 * 1024; // 2 MB high-water mark
const BUFFER_LOW_THRESHOLD = 512 * 1024; // 512 KB low-water mark
const MAX_ICE_GATHER_WAIT_MS = 2500; // Allow both LAN host + STUN srflx candidates to gather
const POLL_FAST_MS = 1500;
const POLL_SLOW_MS = 3500;
const ROOM_TTL_MS = 3 * 60 * 1000; // Matches Cloudflare KV 3-minute TTL
const CONNECT_TIMEOUT_MS = 15000;
const RECONNECT_GRACE_MS = 30000; // 30s grace window before purging stale session

// Direct LAN/hotspot first (iceTransportPolicy: 'all'), with Cloudflare Calls TURN fallback
const DEFAULT_RTC_CONFIG = {
  iceTransportPolicy: 'all',
  iceServers: [
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: 'stun:stun.l.google.com:19302' },
  ],
};

let cachedRtcConfig = null;
const fetchRtcConfig = async () => {
  if (cachedRtcConfig) return cachedRtcConfig;
  try {
    const res = await fetch('/api/ice-servers', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.iceServers) && data.iceServers.length > 0) {
        cachedRtcConfig = {
          iceTransportPolicy: 'all',
          iceServers: data.iceServers,
        };
        return cachedRtcConfig;
      }
    }
  } catch {
    // Fall back to default STUN config.
  }
  return DEFAULT_RTC_CONFIG;
};

const ROLE_STORAGE_PREFIX = 'filesink_role_';

const saveRoomRole = (code, peerRole) => {
  try {
    sessionStorage.setItem(`${ROLE_STORAGE_PREFIX}${code}`, peerRole);
  } catch {
    // Ignore storage errors in restricted contexts.
  }
};

export const getSavedRoomRole = (code) => {
  try {
    return sessionStorage.getItem(`${ROLE_STORAGE_PREFIX}${code}`) || '';
  } catch {
    return '';
  }
};

const clearRoomRole = (code) => {
  if (!code) return;
  try {
    sessionStorage.removeItem(`${ROLE_STORAGE_PREFIX}${code}`);
  } catch {
    // Ignore storage errors.
  }
};

const syncUrlCode = (code) => {
  const target = code ? `/share?code=${code}` : '/share';
  if (`${window.location.pathname}${window.location.search}` !== target) {
    window.history.replaceState({}, '', target);
  }
};

const waitForIceGatheringComplete = (pc) =>
  new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') {
      resolve();
      return;
    }

    let onChange = null;
    const timeout = setTimeout(() => {
      if (onChange) {
        pc.removeEventListener('icegatheringstatechange', onChange);
      }
      resolve();
    }, MAX_ICE_GATHER_WAIT_MS);

    onChange = () => {
      if (pc.iceGatheringState === 'complete') {
        clearTimeout(timeout);
        pc.removeEventListener('icegatheringstatechange', onChange);
        resolve();
      }
    };

    pc.addEventListener('icegatheringstatechange', onChange);
  });

const requestJson = async (url, options = {}, timeoutMs = 8000) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const err = new Error(data.error || `Request failed (${response.status})`);
      err.status = response.status;
      throw err;
    }

    return data;
  } finally {
    clearTimeout(timeout);
  }
};

const waitForChannelCapacity = (channel) =>
  new Promise((resolve) => {
    if (channel.bufferedAmount <= BUFFER_LIMIT || channel.readyState !== 'open') {
      resolve();
      return;
    }

    const onLow = () => {
      channel.removeEventListener('bufferedamountlow', onLow);
      resolve();
    };

    channel.bufferedAmountLowThreshold = BUFFER_LOW_THRESHOLD;
    channel.addEventListener('bufferedamountlow', onLow);
  });

export const formatSize = (bytes) => {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;
  return `${value.toFixed(value >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
};

export const formatSpeed = (bytesPerSec) => {
  if (!bytesPerSec || bytesPerSec <= 0) return '0 KB/s';
  if (bytesPerSec >= 1024 * 1024) {
    return `${(bytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`;
  }
  return `${Math.max(1, Math.round(bytesPerSec / 1024))} KB/s`;
};

export const formatEta = (seconds) => {
  if (!Number.isFinite(seconds) || seconds <= 0) return '< 1s';
  if (seconds < 60) return `${Math.ceil(seconds)}s`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.ceil(seconds % 60);
  return `${mins}m ${secs}s`;
};

export function useSecureP2PLink() {
  const [connectionStatus, setConnectionStatus] = useState('Idle');
  const [connectionPath, setConnectionPath] = useState('');
  const [connectionDetail, setConnectionDetail] = useState(
    'Share the QR code or 6-character code with your other device to start.',
  );
  const [roomCode, setRoomCode] = useState('');
  const [shareUrl, setShareUrl] = useState('');
  const [role, setRole] = useState('host');
  const [error, setError] = useState('');

  // File & text transfer state
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [sentFiles, setSentFiles] = useState([]);
  const [isSending, setIsSending] = useState(false);
  const [sendProgress, setSendProgress] = useState(0);
  const [sendSpeedBps, setSendSpeedBps] = useState(0);
  const [sendEtaSeconds, setSendEtaSeconds] = useState(0);
  const [currentSendName, setCurrentSendName] = useState('');

  const [receiveProgress, setReceiveProgress] = useState(0);
  const [receiveSpeedBps, setReceiveSpeedBps] = useState(0);
  const [receiveEtaSeconds, setReceiveEtaSeconds] = useState(0);
  const [currentReceiveName, setCurrentReceiveName] = useState('');
  const [receivedFiles, setReceivedFiles] = useState([]);
  const [messages, setMessages] = useState([]);

  const peerRef = useRef(null);
  const channelRef = useRef(null);
  const pollRef = useRef(null);
  const candidatePollRef = useRef(null);
  const candidateFlushRef = useRef(null);
  const pendingLocalCandidatesRef = useRef([]);
  const remoteCandidateCursorRef = useRef(0);
  const candidateStatsRef = useRef({ host: 0, srflx: 0, relay: 0 });
  const connectTimeoutRef = useRef(null);
  const reconnectDeadlineRef = useRef(null);
  const incomingFileRef = useRef(null);
  const cancelSendRef = useRef(false);

  const activeRoomCodeRef = useRef('');
  const roleRef = useRef('host');
  const epochRef = useRef(0);
  const intentionalCloseRef = useRef(false);
  const wasConnectedRef = useRef(false);
  const reconnectFnRef = useRef(null);

  const clearTimers = useCallback(() => {
    if (pollRef.current) {
      clearTimeout(pollRef.current);
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    if (candidatePollRef.current) {
      clearInterval(candidatePollRef.current);
      candidatePollRef.current = null;
    }
    if (candidateFlushRef.current) {
      clearTimeout(candidateFlushRef.current);
      candidateFlushRef.current = null;
    }
    if (connectTimeoutRef.current) {
      clearTimeout(connectTimeoutRef.current);
      connectTimeoutRef.current = null;
    }
    if (reconnectDeadlineRef.current) {
      clearTimeout(reconnectDeadlineRef.current);
      reconnectDeadlineRef.current = null;
    }
  }, []);

  const resetTransferProgress = useCallback(() => {
    cancelSendRef.current = true;
    incomingFileRef.current = null;
    setIsSending(false);
    setCurrentSendName('');
    setSendProgress(0);
    setSendSpeedBps(0);
    setSendEtaSeconds(0);
    setCurrentReceiveName('');
    setReceiveProgress(0);
    setReceiveSpeedBps(0);
    setReceiveEtaSeconds(0);
  }, []);

  const deleteRoomFromKv = useCallback((codeToDelete) => {
    const code = codeToDelete || activeRoomCodeRef.current;
    if (code) {
      fetch(`/api/room/${code}`, { method: 'DELETE', keepalive: true }).catch(() => {});
    }
  }, []);

  const cleanupPeerOnly = useCallback(
    (notifyType = '') => {
      clearTimers();
      resetTransferProgress();

      if (channelRef.current) {
        if (notifyType && channelRef.current.readyState === 'open') {
          try {
            channelRef.current.send(JSON.stringify({ type: notifyType }));
          } catch {
            // Ignore send failure during teardown.
          }
        }
        channelRef.current.onopen = null;
        channelRef.current.onclose = null;
        channelRef.current.onmessage = null;
        channelRef.current.onerror = null;
        try {
          channelRef.current.close();
        } catch {
          // Ignore close error.
        }
        channelRef.current = null;
      }

      if (peerRef.current) {
        peerRef.current.onconnectionstatechange = null;
        peerRef.current.ondatachannel = null;
        try {
          peerRef.current.close();
        } catch {
          // Ignore close error.
        }
        peerRef.current = null;
      }
    },
    [clearTimers, resetTransferProgress],
  );

  const revokeReceivedFileUrls = useCallback(() => {
    setReceivedFiles((prev) => {
      prev.forEach((file) => {
        try {
          URL.revokeObjectURL(file.url);
        } catch {
          // Ignore URL cleanup errors.
        }
      });
      return [];
    });
  }, []);

  const handleIntentionalRemoteDisconnect = useCallback(() => {
    intentionalCloseRef.current = true;
    cleanupPeerOnly('');
    clearRoomRole(activeRoomCodeRef.current);
    setConnectionStatus('Disconnected');
    setConnectionDetail('The other device ended the session. Create a new room or join another code.');
  }, [cleanupPeerOnly]);

  const setSecureChannelHandlers = useCallback(() => {
    if (!channelRef.current) return;

    channelRef.current.binaryType = 'arraybuffer';

    channelRef.current.onopen = () => {
      clearTimers();
      intentionalCloseRef.current = false;
      wasConnectedRef.current = true;
      setError('');
      setConnectionStatus('Connected');
      setConnectionDetail('Direct encrypted LAN tunnel active.');
    };

    channelRef.current.onclose = () => {
      if (intentionalCloseRef.current || !wasConnectedRef.current) return;
      reconnectFnRef.current?.();
    };

    channelRef.current.onmessage = async (event) => {
      if (typeof event.data === 'string') {
        try {
          const message = JSON.parse(event.data);

          if (message?.type === 'peer-disconnect') {
            handleIntentionalRemoteDisconnect();
            return;
          }

          if (message?.type === 'peer-reloading') {
            if (!intentionalCloseRef.current) {
              reconnectFnRef.current?.();
            }
            return;
          }

          if (message?.type === 'text-message') {
            setMessages((prev) => [
              {
                id: message.id || `${Date.now()}`,
                text: message.text,
                timestamp: message.timestamp || Date.now(),
                direction: 'received',
              },
              ...prev,
            ]);
            return;
          }

          if (message?.type === 'file-meta') {
            incomingFileRef.current = {
              transferId: message.transferId,
              name: message.name,
              size: message.size,
              mime: message.mime || 'application/octet-stream',
              chunks: [],
              received: 0,
              startedAt: performance.now(),
            };
            setCurrentReceiveName(message.name);
            setReceiveProgress(0);
            setReceiveSpeedBps(0);
            setReceiveEtaSeconds(0);
            return;
          }

          if (message?.type === 'file-cancel') {
            if (incomingFileRef.current?.transferId === message.transferId) {
              incomingFileRef.current = null;
              setCurrentReceiveName('');
              setReceiveProgress(0);
              setReceiveSpeedBps(0);
              setReceiveEtaSeconds(0);
            }
            return;
          }

          if (message?.type === 'file-end' && incomingFileRef.current?.transferId === message.transferId) {
            const transfer = incomingFileRef.current;
            const blob = new Blob(transfer.chunks, { type: transfer.mime });
            const url = URL.createObjectURL(blob);

            setReceivedFiles((prev) => [
              {
                id: transfer.transferId,
                name: transfer.name,
                size: transfer.size,
                mime: transfer.mime,
                url,
                receivedAt: Date.now(),
              },
              ...prev,
            ]);

            incomingFileRef.current = null;
            setCurrentReceiveName('');
            setReceiveProgress(0);
            setReceiveSpeedBps(0);
            setReceiveEtaSeconds(0);
          }
        } catch {
          // Ignore malformed control frames.
        }
        return;
      }

      if (!incomingFileRef.current) return;

      let bytes = event.data;
      if (event.data instanceof Blob) {
        bytes = await event.data.arrayBuffer();
      }
      if (!(bytes instanceof ArrayBuffer)) return;

      const transfer = incomingFileRef.current;
      transfer.chunks.push(bytes);
      transfer.received += bytes.byteLength;

      const elapsedSec = Math.max((performance.now() - transfer.startedAt) / 1000, 0.05);
      const speed = transfer.received / elapsedSec;
      const remaining = Math.max(transfer.size - transfer.received, 0);

      setReceiveProgress(
        transfer.size > 0 ? Math.min(100, Math.floor((transfer.received / transfer.size) * 100)) : 100,
      );
      setReceiveSpeedBps(speed);
      setReceiveEtaSeconds(speed > 0 ? remaining / speed : 0);
    };
  }, [clearTimers, handleIntentionalRemoteDisconnect]);

  const flushLocalCandidates = useCallback(async () => {
    const code = activeRoomCodeRef.current;
    const epoch = epochRef.current;
    const batch = pendingLocalCandidatesRef.current.splice(0);
    if (!code || !epoch || !batch.length) return;

    try {
      const encrypted = await Promise.all(
        batch.map((c) => encryptSignalingPayload(code, c)),
      );
      await fetch(`/api/room/${code}/candidates`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: roleRef.current,
          epoch,
          candidates: encrypted,
        }),
      });
    } catch {
      // Ignore transient candidate flush errors.
    }
  }, []);

  const startCandidatePolling = useCallback((code, expectedEpoch, remoteRole) => {
    if (candidatePollRef.current) clearInterval(candidatePollRef.current);
    remoteCandidateCursorRef.current = 0;

    const pollCandidates = async () => {
      const pc = peerRef.current;
      if (!pc || pc.connectionState === 'connected' || pc.connectionState === 'closed') {
        if (candidatePollRef.current) {
          clearInterval(candidatePollRef.current);
          candidatePollRef.current = null;
        }
        return;
      }

      try {
        const res = await fetch(
          `/api/room/${code}/candidates?from=${remoteRole}&epoch=${expectedEpoch}&since=${remoteCandidateCursorRef.current}`,
          { cache: 'no-store' },
        );
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        const list = Array.isArray(data.candidates) ? data.candidates : [];
        if (list.length) {
          remoteCandidateCursorRef.current = data.total || remoteCandidateCursorRef.current + list.length;
          for (const enc of list) {
            try {
              const cand = await decryptSignalingPayload(code, enc);
              if (cand && pc.remoteDescription) {
                await pc.addIceCandidate(new RTCIceCandidate(cand));
              }
            } catch {
              // Ignore invalid or duplicate remote candidate.
            }
          }
        }
      } catch {
        // Ignore transient candidate polling errors.
      }
    };

    pollCandidates();
    candidatePollRef.current = setInterval(pollCandidates, 1000);
  }, []);

  const detectConnectionPath = useCallback(async () => {
    const pc = peerRef.current;
    if (!pc?.getStats) return;
    try {
      const stats = await pc.getStats();
      let activePair = null;
      stats.forEach((report) => {
        if (report.type === 'candidate-pair' && (report.nominated || report.state === 'succeeded')) {
          activePair = report;
        }
      });
      if (!activePair) return;
      const localCand = stats.get(activePair.localCandidateId);
      const remoteCand = stats.get(activePair.remoteCandidateId);
      const localType = localCand?.candidateType || '';
      const remoteType = remoteCand?.candidateType || '';
      if (localType === 'relay' || remoteType === 'relay') {
        setConnectionPath('Relay');
      } else if (localType === 'host' && remoteType === 'host') {
        setConnectionPath('Local Wi-Fi');
      } else {
        setConnectionPath('Direct');
      }
    } catch {
      // Ignore stats errors.
    }
  }, []);

  const setupPeer = useCallback(
    (peerRole, rtcConfig = DEFAULT_RTC_CONFIG) => {
      const pc = new RTCPeerConnection(rtcConfig);
      pendingLocalCandidatesRef.current = [];
      candidateStatsRef.current = { host: 0, srflx: 0, relay: 0 };

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        const candStr = event.candidate.candidate || '';
        if (candStr.includes(' typ host')) candidateStatsRef.current.host += 1;
        else if (candStr.includes(' typ srflx')) candidateStatsRef.current.srflx += 1;
        else if (candStr.includes(' typ relay')) candidateStatsRef.current.relay += 1;

        pendingLocalCandidatesRef.current.push(event.candidate.toJSON());
        if (!candidateFlushRef.current) {
          candidateFlushRef.current = setTimeout(() => {
            candidateFlushRef.current = null;
            flushLocalCandidates();
          }, 300);
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === 'connected') {
          clearTimers();
          wasConnectedRef.current = true;
          setError('');
          setConnectionStatus('Connected');
          setConnectionDetail('Your devices are connected and ready to share.');
          detectConnectionPath();
        } else if (state === 'connecting') {
          setConnectionStatus('Connecting');
          setConnectionDetail('Connecting your devices...');
        } else if (state === 'failed') {
          if (!intentionalCloseRef.current && wasConnectedRef.current && activeRoomCodeRef.current) {
            reconnectFnRef.current?.();
          } else {
            clearTimers();
            setConnectionStatus('Failed');
            setConnectionDetail(
              'Could not connect right now. Make sure both devices are online and try again.',
            );
            setError('Could not connect your devices. Please try generating a new code.');
          }
        } else if (state === 'disconnected' || state === 'closed') {
          if (!intentionalCloseRef.current && wasConnectedRef.current && activeRoomCodeRef.current) {
            reconnectFnRef.current?.();
          }
        }
      };

      if (peerRole === 'guest') {
        pc.ondatachannel = (event) => {
          channelRef.current = event.channel;
          setSecureChannelHandlers();
        };
      }

      peerRef.current = pc;
      return pc;
    },
    [clearTimers, setSecureChannelHandlers],
  );

  const startConnectTimeout = useCallback(() => {
    if (connectTimeoutRef.current) clearTimeout(connectTimeoutRef.current);
    connectTimeoutRef.current = setTimeout(() => {
      if (channelRef.current?.readyState !== 'open') {
        setConnectionStatus('Failed');
        setConnectionDetail('Connection timed out. Please try again with a fresh code.');
        setError('Connection timed out. Please try again.');
      }
    }, CONNECT_TIMEOUT_MS);
  }, []);

  const beginHostAnswerPolling = useCallback(
    (code, expectedEpoch, withGraceDeadline = false) => {
      clearTimers();

      const startedAt = Date.now();
      const maxDurationMs = withGraceDeadline ? RECONNECT_GRACE_MS : ROOM_TTL_MS;

      const scheduleNext = () => {
        const elapsed = Date.now() - startedAt;
        if (elapsed >= maxDurationMs) {
          intentionalCloseRef.current = true;
          deleteRoomFromKv(code);
          clearRoomRole(code);
          cleanupPeerOnly('');
          setConnectionStatus(withGraceDeadline ? 'Disconnected' : 'Expired');
          setConnectionDetail(
            withGraceDeadline
              ? 'Connection was lost. Create a new room to reconnect.'
              : 'This code expired. Generate a new code to continue.',
          );
          return;
        }

        const delay = elapsed < 25000 ? POLL_FAST_MS : POLL_SLOW_MS;
        pollRef.current = setTimeout(pollAnswer, delay);
      };

      const pollAnswer = async () => {
        if (!peerRef.current || activeRoomCodeRef.current !== code) return;

        // Pause polling while browser tab is hidden to avoid background spam
        if (document.hidden) {
          scheduleNext();
          return;
        }

        try {
          const response = await fetch(`/api/room/${code}/answer?epoch=${expectedEpoch}`, {
            cache: 'no-store',
          });
          if (response.status === 202) {
            scheduleNext();
            return;
          }

          const data = await response.json().catch(() => ({}));
          if (!response.ok) {
            if (response.status === 404) {
              clearTimers();
              setConnectionStatus('Expired');
              setConnectionDetail('Room expired. Generate a fresh room code.');
              return;
            }
            scheduleNext();
            return;
          }

          if (data.encryptedAnswer && peerRef.current.signalingState !== 'closed') {
            clearTimers();
            const answer = await decryptSignalingPayload(code, data.encryptedAnswer);
            await peerRef.current.setRemoteDescription(answer);
            setConnectionStatus('Connecting');
            setConnectionDetail('Peer joined! Completing direct LAN handshake...');
            flushLocalCandidates();
            startCandidatePolling(code, expectedEpoch, 'guest');
            startConnectTimeout();
            return;
          }
        } catch {
          // Ignore transient polling errors.
        }

        scheduleNext();
      };

      pollRef.current = setTimeout(pollAnswer, POLL_FAST_MS);
    },
    [cleanupPeerOnly, clearTimers, deleteRoomFromKv, flushLocalCandidates, startCandidatePolling, startConnectTimeout],
  );

  // Publish a fresh offer for an existing room code (used on host reload or guest reload)
  const publishHostOffer = useCallback(
    async (code, isReconnect = false) => {
      try {
        intentionalCloseRef.current = false;
        cleanupPeerOnly('');
        setError('');
        setRole('host');
        roleRef.current = 'host';
        activeRoomCodeRef.current = code;
        saveRoomRole(code, 'host');
        syncUrlCode(code);
        setRoomCode(code);
        setShareUrl(`${window.location.origin}/share?code=${code}`);
        setConnectionStatus(isReconnect ? 'Reconnecting' : 'Awaiting Peer');
        setConnectionDetail(
          isReconnect
            ? 'The other device refreshed. Reconnecting automatically...'
            : 'Scan the QR code or enter this code on your other device.',
        );

        const rtcConfig = await fetchRtcConfig();
        const pc = setupPeer('host', rtcConfig);
        const channel = pc.createDataChannel('filesink-data', { ordered: true });
        channelRef.current = channel;
        setSecureChannelHandlers();

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await waitForIceGatheringComplete(pc);

        const encryptedOffer = await encryptSignalingPayload(code, pc.localDescription);
        const res = await requestJson(`/api/room/${code}/offer`, {
          method: 'PUT',
          body: JSON.stringify({ encryptedOffer }),
        });

        epochRef.current = res.epoch || 1;
        beginHostAnswerPolling(code, epochRef.current, isReconnect);
      } catch (err) {
        setError(err.message || 'Failed to publish room offer.');
        setConnectionStatus('Idle');
      }
    },
    [beginHostAnswerPolling, cleanupPeerOnly, setSecureChannelHandlers, setupPeer],
  );

  const createRoom = useCallback(async () => {
    try {
      const oldCode = activeRoomCodeRef.current;
      if (oldCode && roleRef.current === 'host') {
        deleteRoomFromKv(oldCode);
        clearRoomRole(oldCode);
      }

      intentionalCloseRef.current = false;
      wasConnectedRef.current = false;
      cleanupPeerOnly('');
      setError('');
      setRole('host');
      roleRef.current = 'host';
      setRoomCode('');
      setShareUrl('');
      setConnectionStatus('Creating Room');
      setConnectionDetail('Preparing encrypted local room...');

      const pc = setupPeer('host');
      const channel = pc.createDataChannel('filesink-data', { ordered: true });
      channelRef.current = channel;
      setSecureChannelHandlers();

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIceGatheringComplete(pc);

      let createdCode = '';
      let createdEpoch = 1;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const candidateCode = generateRoomCode();
        const encryptedOffer = await encryptSignalingPayload(candidateCode, pc.localDescription);

        try {
          const res = await requestJson('/api/room', {
            method: 'POST',
            body: JSON.stringify({ code: candidateCode, encryptedOffer }),
          });
          createdCode = candidateCode;
          createdEpoch = res.epoch || 1;
          break;
        } catch (err) {
          if (err.status !== 409 || attempt === 2) {
            throw err;
          }
        }
      }

      activeRoomCodeRef.current = createdCode;
      epochRef.current = createdEpoch;
      saveRoomRole(createdCode, 'host');
      syncUrlCode(createdCode);
      setRoomCode(createdCode);
      setShareUrl(`${window.location.origin}/share?code=${createdCode}`);
      setConnectionStatus('Awaiting Peer');
      setConnectionDetail(
        'Scan the QR code or enter this code on another device on the same Wi-Fi or hotspot.',
      );

      beginHostAnswerPolling(createdCode, createdEpoch, false);
      return createdCode;
    } catch (err) {
      setError(err.message || 'Failed to create room.');
      setConnectionStatus('Idle');
      setConnectionDetail('Unable to create room. Check your connection and try again.');
      return '';
    }
  }, [beginHostAnswerPolling, cleanupPeerOnly, deleteRoomFromKv, setSecureChannelHandlers, setupPeer]);

  const answerOfferForRoom = useCallback(
    async (code, roomData) => {
      const offer = await decryptSignalingPayload(code, roomData.encryptedOffer);
      const rtcConfig = await fetchRtcConfig();
      const pc = setupPeer('guest', rtcConfig);
      await pc.setRemoteDescription(offer);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitForIceGatheringComplete(pc);

      const encryptedAnswer = await encryptSignalingPayload(code, pc.localDescription);
      await requestJson(`/api/room/${code}/answer`, {
        method: 'POST',
        body: JSON.stringify({ encryptedAnswer, epoch: roomData.epoch }),
      });

      epochRef.current = roomData.epoch;
      setConnectionStatus('Connecting');
      setConnectionDetail('Handshake sent. Opening direct Wi-Fi / hotspot tunnel...');
      flushLocalCandidates();
      startCandidatePolling(code, roomData.epoch, 'host');
      startConnectTimeout();
    },
    [flushLocalCandidates, setupPeer, startCandidatePolling, startConnectTimeout],
  );

  const joinRoom = useCallback(
    async (rawCode, afterEpoch = 0) => {
      const code = normalizeRoomCode(rawCode);
      if (code.length !== 6) {
        setError('Please enter a valid 6-character room code.');
        return;
      }

      try {
        if (activeRoomCodeRef.current && activeRoomCodeRef.current !== code && roleRef.current === 'host') {
          deleteRoomFromKv(activeRoomCodeRef.current);
          clearRoomRole(activeRoomCodeRef.current);
        }

        intentionalCloseRef.current = false;
        cleanupPeerOnly('');
        setError('');
        setRole('guest');
        roleRef.current = 'guest';
        activeRoomCodeRef.current = code;
        saveRoomRole(code, 'guest');
        syncUrlCode(code);
        setRoomCode(code);
        setShareUrl(`${window.location.origin}/share?code=${code}`);
        setConnectionStatus(afterEpoch > 0 ? 'Reconnecting' : 'Joining');
        setConnectionDetail(
          afterEpoch > 0
            ? 'Host reloaded or dropped. Waiting for fresh handshake...'
            : `Connecting to room ${code.slice(0, 3)}-${code.slice(3)}...`,
        );

        const query = afterEpoch > 0 ? `?afterEpoch=${afterEpoch}` : '';
        const response = await fetch(`/api/room/${code}${query}`, { cache: 'no-store' });

        if (response.status === 202) {
          // Host hasn't published the new epoch yet — poll cleanly up to RECONNECT_GRACE_MS
          if (pollRef.current) clearInterval(pollRef.current);
          pollRef.current = setInterval(async () => {
            if (activeRoomCodeRef.current !== code) return;
            try {
              const r = await fetch(`/api/room/${code}?afterEpoch=${afterEpoch}`, {
                cache: 'no-store',
              });
              if (r.status === 202) return;
              const d = await r.json().catch(() => ({}));
              if (!r.ok) {
                clearTimers();
                setConnectionStatus('Disconnected');
                setConnectionDetail(d.error || 'Room ended or expired.');
                return;
              }
              clearInterval(pollRef.current);
              pollRef.current = null;
              await answerOfferForRoom(code, d);
            } catch {
              // Retry on next poll tick.
            }
          }, POLL_FAST_MS);

          if (reconnectDeadlineRef.current) clearTimeout(reconnectDeadlineRef.current);
          reconnectDeadlineRef.current = setTimeout(() => {
            if (channelRef.current?.readyState !== 'open') {
              intentionalCloseRef.current = true;
              deleteRoomFromKv(code);
              clearRoomRole(code);
              cleanupPeerOnly('');
              setConnectionStatus('Disconnected');
              setConnectionDetail('Host did not return in time. Old session removed.');
            }
          }, RECONNECT_GRACE_MS);
          return;
        }

        const roomData = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error('Room code not found or expired. Please check the code and try again.');
        }

        await answerOfferForRoom(code, roomData);
      } catch (err) {
        setError(err.message || 'Failed to join room.');
        setConnectionStatus('Idle');
        setConnectionDetail('Double-check the room code or ask the host to generate a fresh room.');
      }
    },
    [answerOfferForRoom, cleanupPeerOnly, clearTimers, deleteRoomFromKv],
  );

  // Wire automatic reconnection handler whenever peer/channel drops unexpectedly
  useEffect(() => {
    reconnectFnRef.current = () => {
      const code = activeRoomCodeRef.current;
      if (!code || intentionalCloseRef.current) return;

      if (roleRef.current === 'host') {
        publishHostOffer(code, true);
      } else {
        joinRoom(code, epochRef.current);
      }
    };
  }, [joinRoom, publishHostOffer]);

  const resumeHostRoom = useCallback(
    (code) => publishHostOffer(normalizeRoomCode(code), false),
    [publishHostOffer],
  );

  const cancelSend = useCallback(() => {
    cancelSendRef.current = true;
  }, []);

  const sendFiles = useCallback(
    async (filesToSend) => {
      const batch = filesToSend || selectedFiles;
      if (!channelRef.current || channelRef.current.readyState !== 'open') {
        setError('Not connected to a peer.');
        return;
      }
      if (!batch.length) return;

      setError('');
      setIsSending(true);
      cancelSendRef.current = false;

      try {
        for (const file of batch) {
          if (cancelSendRef.current || channelRef.current?.readyState !== 'open') {
            break;
          }

          const transferId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
          const total = file.size;
          const startedAt = performance.now();
          let sent = 0;

          setCurrentSendName(file.name);
          setSendProgress(0);
          setSendSpeedBps(0);
          setSendEtaSeconds(0);

          channelRef.current.send(
            JSON.stringify({
              type: 'file-meta',
              transferId,
              name: file.name,
              size: file.size,
              mime: file.type || 'application/octet-stream',
            }),
          );

          let wasCancelled = false;
          while (sent < total) {
            if (cancelSendRef.current || channelRef.current?.readyState !== 'open') {
              wasCancelled = true;
              if (channelRef.current?.readyState === 'open') {
                channelRef.current.send(JSON.stringify({ type: 'file-cancel', transferId }));
              }
              break;
            }

            const chunk = file.slice(sent, sent + CHUNK_SIZE);
            const bytes = await chunk.arrayBuffer();
            channelRef.current.send(bytes);

            sent += bytes.byteLength;
            const elapsedSec = Math.max((performance.now() - startedAt) / 1000, 0.05);
            const speed = sent / elapsedSec;
            const remaining = Math.max(total - sent, 0);

            setSendProgress(total > 0 ? Math.min(100, Math.floor((sent / total) * 100)) : 100);
            setSendSpeedBps(speed);
            setSendEtaSeconds(speed > 0 ? remaining / speed : 0);

            if (channelRef.current.bufferedAmount > BUFFER_LIMIT) {
              await waitForChannelCapacity(channelRef.current);
            }
          }

          if (wasCancelled) {
            setSentFiles((prev) => [
              { id: transferId, name: file.name, size: file.size, status: 'cancelled', sentAt: Date.now() },
              ...prev,
            ]);
            break;
          }

          channelRef.current.send(JSON.stringify({ type: 'file-end', transferId }));
          setSentFiles((prev) => [
            { id: transferId, name: file.name, size: file.size, status: 'sent', sentAt: Date.now() },
            ...prev,
          ]);
        }

        if (!filesToSend) {
          setSelectedFiles([]);
        }
        setCurrentSendName('');
        setSendProgress(0);
        setSendSpeedBps(0);
        setSendEtaSeconds(0);
      } catch (err) {
        setError(err.message || 'File transfer failed.');
      } finally {
        setIsSending(false);
        cancelSendRef.current = false;
      }
    },
    [selectedFiles],
  );

  const sendTextMessage = useCallback((rawText) => {
    const text = String(rawText || '').trim();
    if (!text) return false;
    if (!channelRef.current || channelRef.current.readyState !== 'open') {
      setError('Not connected to a peer.');
      return false;
    }

    const id = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
    const timestamp = Date.now();

    channelRef.current.send(
      JSON.stringify({
        type: 'text-message',
        id,
        text,
        timestamp,
      }),
    );

    setMessages((prev) => [{ id, text, timestamp, direction: 'sent' }, ...prev]);
    return true;
  }, []);

  const addSelectedFiles = useCallback((fileList) => {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    setSelectedFiles((prev) => [...prev, ...incoming]);
  }, []);

  const removeSelectedFile = useCallback((index) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const clearAllFiles = useCallback(() => {
    setSelectedFiles([]);
    setSentFiles([]);
    setMessages([]);
    resetTransferProgress();
    revokeReceivedFileUrls();
  }, [resetTransferProgress, revokeReceivedFileUrls]);

  const disconnect = useCallback(() => {
    intentionalCloseRef.current = true;
    wasConnectedRef.current = false;
    const code = activeRoomCodeRef.current;
    cleanupPeerOnly('peer-disconnect');
    if (code) {
      deleteRoomFromKv(code);
      clearRoomRole(code);
    }
    clearAllFiles();
    activeRoomCodeRef.current = '';
    epochRef.current = 0;
    setRoomCode('');
    setShareUrl('');
    setRole('host');
    roleRef.current = 'host';
    setError('');
    setConnectionStatus('Idle');
    setConnectionDetail(
      'Create a room or enter a 6-character code from another device on the same Wi-Fi or hotspot.',
    );
    syncUrlCode('');
  }, [cleanupPeerOnly, clearAllFiles, deleteRoomFromKv]);

  // On page reload/close, signal `peer-reloading` (NOT `peer-disconnect`) so the other peer auto-reconnects!
  useEffect(() => {
    const onBeforeUnload = () => {
      if (channelRef.current?.readyState === 'open') {
        try {
          channelRef.current.send(JSON.stringify({ type: 'peer-reloading' }));
        } catch {
          // Ignore unload send errors.
        }
      }
    };

    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      intentionalCloseRef.current = true;
      cleanupPeerOnly('peer-reloading');
      revokeReceivedFileUrls();
    };
  }, [cleanupPeerOnly, revokeReceivedFileUrls]);

  return {
    connectionStatus,
    connectionPath,
    connectionDetail,
    roomCode,
    shareUrl,
    role,
    error,
    selectedFiles,
    sentFiles,
    isSending,
    sendProgress,
    sendSpeedBps,
    sendEtaSeconds,
    currentSendName,
    receiveProgress,
    receiveSpeedBps,
    receiveEtaSeconds,
    currentReceiveName,
    receivedFiles,
    messages,
    isConnected: connectionStatus === 'Connected',
    createRoom,
    resumeHostRoom,
    joinRoom,
    addSelectedFiles,
    removeSelectedFile,
    sendFiles,
    cancelSend,
    sendTextMessage,
    clearAllFiles,
    disconnect,
    setError,
  };
}
