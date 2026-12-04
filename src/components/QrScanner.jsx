import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, X } from 'lucide-react';
import { normalizeRoomCode } from '../utils/crypto';

const extractCodeFromQr = (rawText) => {
  const value = String(rawText || '').trim();
  if (!value) return '';

  // Try parsing as a share URL (?code=XXXXXX)
  try {
    const parsed = new URL(value);
    const param = parsed.searchParams.get('code');
    if (param) {
      const clean = normalizeRoomCode(param);
      if (clean.length === 6) return clean;
    }
  } catch {
    // Not a URL, fall through to raw code check.
  }

  const clean = normalizeRoomCode(value);
  return clean.length === 6 ? clean : '';
};

export default function QrScanner({ onDetected, onClose }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [cameraError, setCameraError] = useState('');
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let stream = null;
    let rafId = null;
    let stopped = false;

    const stopStream = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
        stream = null;
      }
    };

    const scanFrame = () => {
      if (stopped) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
        const w = video.videoWidth;
        const h = video.videoHeight;
        if (w > 0 && h > 0) {
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, w, h);
            const imageData = ctx.getImageData(0, 0, w, h);
            const decoded = jsQR(imageData.data, w, h, { inversionAttempts: 'dontInvert' });
            if (decoded?.data) {
              const code = extractCodeFromQr(decoded.data);
              if (code) {
                stopped = true;
                stopStream();
                onDetected(code);
                return;
              }
            }
          }
        }
      }

      rafId = requestAnimationFrame(scanFrame);
    };

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera scanning is not supported in this browser. Please type the code.');
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (stopped) {
          stopStream();
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setIsReady(true);
          rafId = requestAnimationFrame(scanFrame);
        }
      } catch {
        setCameraError(
          'Camera access was denied or unavailable. You can still type the 6-character code.',
        );
      }
    };

    startCamera();

    return () => {
      stopped = true;
      stopStream();
    };
  }, [onDetected]);

  return (
    <div className="mt-5 w-full max-w-sm border-2 border-black bg-black text-white box-shadow-hard-sm">
      <div className="flex items-center justify-between border-b border-white/20 px-3.5 py-2.5 text-xs font-semibold">
        <span className="inline-flex items-center gap-2">
          <Camera size={14} />
          <span>Point camera at QR code</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          className="border border-white/40 p-1 text-white transition-colors hover:bg-white hover:text-black"
          aria-label="Close scanner"
        >
          <X size={13} />
        </button>
      </div>

      {cameraError ? (
        <div className="p-5 text-center text-xs leading-6 text-zinc-300">{cameraError}</div>
      ) : (
        <div className="relative aspect-square w-full overflow-hidden bg-zinc-950">
          <video
            ref={videoRef}
            playsInline
            muted
            className="h-full w-full object-cover"
          />
          <canvas ref={canvasRef} className="hidden" />

          {/* Crisp boxy viewfinder corners */}
          <div className="pointer-events-none absolute inset-8 border border-white/60" />

          {!isReady && (
            <div className="absolute inset-0 grid place-items-center bg-black/70 text-xs font-medium text-zinc-300">
              Starting camera...
            </div>
          )}
        </div>
      )}
    </div>
  );
}
