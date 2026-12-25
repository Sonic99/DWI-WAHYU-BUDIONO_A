import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, CameraOff, RefreshCw, ShieldCheck } from 'lucide-react';

interface QrCameraScannerCardProps {
  onScanValue: (value: string) => void;
  title?: string;
  autoStart?: boolean;
}

export const QrCameraScannerCard: React.FC<QrCameraScannerCardProps> = ({
  onScanValue,
  title = 'Pemindai Kamera QR Kartu Digital',
  autoStart = false
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScannedRef = useRef<{ value: string; ts: number }>({ value: '', ts: 0 });
  const onScanRef = useRef(onScanValue);
  onScanRef.current = onScanValue;

  const [active, setActive] = useState(Boolean(autoStart));
  const [retryNonce, setRetryNonce] = useState(0);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [errorMsg, setErrorMsg] = useState('');
  const [permissionState, setPermissionState] = useState<'granted' | 'prompt' | 'denied' | 'unknown'>('unknown');
  const [flashHighlight, setFlashHighlight] = useState(false);

  const stopCamera = () => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    let mounted = true;
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'camera' as PermissionName })
        .then(status => {
          if (!mounted) return;
          setPermissionState(status.state);
          status.onchange = () => {
            if (mounted) setPermissionState(status.state);
          };
        })
        .catch(() => {
          if (mounted) setPermissionState('unknown');
        });
    }
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!active) {
      stopCamera();
      return;
    }

    let cancelled = false;
    setErrorMsg('');

    const acquireMediaStream = async (): Promise<MediaStream> => {
      try {
        return await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          },
          audio: false
        });
      } catch (err: any) {
        const name = err?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          throw err;
        }
        // Fallback to any available video device (helpful on laptops/webcams)
        return navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false
        });
      }
    };

    const startCamera = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setErrorMsg(
          'Kamera tidak tersedia pada peramban ini atau halaman belum memakai koneksi aman (HTTPS). Gunakan input scanner USB atau ketik kode kartu.'
        );
        setActive(false);
        return;
      }

      try {
        const stream = await acquireMediaStream();
        if (cancelled) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }
        setPermissionState('granted');
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.setAttribute('playsinline', 'true');
          await videoRef.current.play();
        }

        const tick = () => {
          if (cancelled) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
            const w = video.videoWidth || 480;
            const h = video.videoHeight || 480;
            if (canvas.width !== w || canvas.height !== h) {
              canvas.width = w;
              canvas.height = h;
            }
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, w, h);
              const imgData = ctx.getImageData(0, 0, w, h);
              const code = jsQR(imgData.data, w, h, { inversionAttempts: 'dontInvert' });
              if (code?.data) {
                const now = Date.now();
                const cleanVal = code.data.trim();
                const isRepeat =
                  cleanVal === lastScannedRef.current.value &&
                  now - lastScannedRef.current.ts < 2800;
                if (!isRepeat && cleanVal) {
                  lastScannedRef.current = { value: cleanVal, ts: now };
                  setFlashHighlight(true);
                  window.setTimeout(() => setFlashHighlight(false), 650);
                  onScanRef.current(cleanVal);
                }
              }
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
      } catch (err: any) {
        if (!cancelled) {
          const errName = err?.name || '';
          if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
            setPermissionState('denied');
            setErrorMsg(
              'Izin kamera masih diblokir peramban. Klik ikon gembok/kamera di bilah alamat browser → pilih Izinkan Kamera, lalu klik "Izinkan & Aktifkan Kamera".'
            );
          } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
            setErrorMsg(
              'Perangkat kamera tidak ditemukan pada HP/Laptop ini. Gunakan scanner USB atau input kode kartu.'
            );
          } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
            setErrorMsg(
              'Kamera sedang dipakai oleh aplikasi lain. Tutup aplikasi kamera lain lalu coba aktifkan kembali.'
            );
          } else {
            setErrorMsg(
              'Tidak dapat mengaktifkan kamera saat ini. Pastikan izin kamera aktif atau gunakan scanner barcode USB.'
            );
          }
          setActive(false);
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [active, facingMode, retryNonce]);

  const handleActivateClick = () => {
    setErrorMsg('');
    if (active) {
      setActive(false);
    } else {
      setRetryNonce(n => n + 1);
      setActive(true);
    }
  };

  return (
    <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Camera className="w-4 h-4 text-cyan-400" />
          <span className="text-xs font-bold">{title}</span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
              permissionState === 'granted' || active
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : permissionState === 'denied'
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                  : 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
            }`}
          >
            <ShieldCheck className="w-3 h-3" />
            <span>
              {active
                ? 'Kamera Aktif'
                : permissionState === 'granted'
                  ? 'Izin Kamera Aktif'
                  : permissionState === 'denied'
                    ? 'Izin Diblokir'
                    : 'Kamera Diizinkan'}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {active && (
            <button
              type="button"
              onClick={() =>
                setFacingMode(prev => (prev === 'environment' ? 'user' : 'environment'))
              }
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>{facingMode === 'environment' ? 'Kamera Belakang' : 'Kamera Depan'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleActivateClick}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              active
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'bg-cyan-600 hover:bg-cyan-500 text-white'
            }`}
          >
            {active ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
            <span>
              {active
                ? 'Matikan Kamera'
                : errorMsg
                  ? 'Izinkan & Aktifkan Kamera'
                  : 'Aktifkan Kamera QR'}
            </span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-2.5 rounded-lg bg-rose-950/70 border border-rose-700 text-rose-200 text-[11px] leading-relaxed">
          {errorMsg}
        </div>
      )}

      {active ? (
        <div className="relative rounded-xl overflow-hidden bg-black aspect-video max-h-[260px] mx-auto border border-slate-700 flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="w-full h-full object-cover"
          />
          <canvas ref={canvasRef} className="hidden" />
          <div
            className={`absolute inset-0 pointer-events-none flex items-center justify-center transition-colors ${
              flashHighlight ? 'bg-emerald-500/25' : ''
            }`}
          >
            <div
              className={`w-44 h-44 rounded-2xl border-2 transition-colors ${
                flashHighlight ? 'border-emerald-400 scale-105' : 'border-cyan-400/80'
              }`}
            />
          </div>
          <div className="absolute bottom-2 inset-x-0 text-center text-[10.5px] font-semibold text-white/90 drop-shadow">
            Arahkan QR Code Kartu Digital Guru / KS / Tendik / Siswa ke kotak bidik
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 py-5 px-4 text-center text-[11px] text-slate-400">
          Klik <strong className="text-cyan-300">Aktifkan Kamera QR</strong> untuk memindai langsung QR Code pada Kartu Digital Guru, Kepala Sekolah, Tendik, atau Kartu Pelajar.
        </div>
      )}
    </div>
  );
};
