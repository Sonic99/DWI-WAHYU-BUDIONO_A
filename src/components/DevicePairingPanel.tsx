import React, { useEffect, useState, useCallback, useRef } from 'react';
import QRCode from 'qrcode';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  Smartphone,
  Laptop,
  QrCode,
  Copy,
  Check,
  RefreshCw,
  Trash2,
  Download,
  Upload,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Clock,
  LogIn,
  X,
  ArrowRightLeft,
  Link2
} from 'lucide-react';
import { db } from '../firebase';
import {
  ActivePairingSessionInfo,
  PairingPreviewInfo,
  claimAndApplyPairingSession,
  createDevicePairingSession,
  detectCurrentDevice,
  fetchPairingSessionPreview,
  formatBytesReadable,
  formatPairingCodeDisplay,
  normalizePairingCode,
  revokeAndCleanupPairingSession
} from '../services/devicePairingService';

interface DevicePairingPanelProps {
  cloudConnected: boolean;
  cloudUserEmail?: string | null;
  onSignInGoogle?: () => Promise<void>;
  onDataReceived: () => void;
  initialIncomingCode?: string | null;
  onInitialCodeConsumed?: () => void;
  compact?: boolean;
}

const formatCountdown = (expiresAtMs: number, nowMs: number): string => {
  const diffSec = Math.max(0, Math.floor((expiresAtMs - nowMs) / 1000));
  const mm = String(Math.floor(diffSec / 60)).padStart(2, '0');
  const ss = String(diffSec % 60).padStart(2, '0');
  return `${mm}:${ss}`;
};

export const DevicePairingPanel: React.FC<DevicePairingPanelProps> = ({
  cloudConnected,
  cloudUserEmail,
  onSignInGoogle,
  onDataReceived,
  initialIncomingCode,
  onInitialCodeConsumed,
  compact = false
}) => {
  const [mode, setMode] = useState<'send' | 'receive'>(initialIncomingCode ? 'receive' : 'send');
  const [activeSession, setActiveSession] = useState<ActivePairingSessionInfo | null>(null);
  const [sessionStatus, setSessionStatus] = useState<'ready' | 'claimed' | 'revoked'>('ready');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [isCreating, setIsCreating] = useState(false);
  const [isRevoking, setIsRevoking] = useState(false);
  const [progressMsg, setProgressMsg] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<'code' | 'link' | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  // Receive state
  const [inputCode, setInputCode] = useState<string>(
    initialIncomingCode ? formatPairingCodeDisplay(initialIncomingCode) : ''
  );
  const [isCheckingCode, setIsCheckingCode] = useState(false);
  const [preview, setPreview] = useState<PairingPreviewInfo | null>(null);
  const [isClaiming, setIsClaiming] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const autoCheckedRef = useRef<string | null>(null);
  const currentDevice = detectCurrentDevice();

  // Handle pre-filled code from QR link (?pair=XXXX-XXXX)
  useEffect(() => {
    if (initialIncomingCode) {
      const formatted = formatPairingCodeDisplay(initialIncomingCode);
      setMode('receive');
      setInputCode(formatted);
      onInitialCodeConsumed?.();
    }
  }, [initialIncomingCode, onInitialCodeConsumed]);

  // Live countdown tick for active pairing session
  useEffect(() => {
    if (!activeSession || sessionStatus !== 'ready') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeSession, sessionStatus]);

  // Real-time listener on sender session so PC sees immediately when HP claims it
  useEffect(() => {
    if (!activeSession || !cloudConnected) return;
    const ref = doc(db, 'pairingSessions', activeSession.pairId);
    const unsub = onSnapshot(
      ref,
      snap => {
        if (!snap.exists()) return;
        const st = snap.data()?.status;
        if (st === 'claimed') {
          setSessionStatus('claimed');
          setSuccessMsg(
            'Transfer berhasil! Perangkat tujuan telah menerima seluruh data Anda dan kode otomatis dinonaktifkan.'
          );
        } else if (st === 'revoked') {
          setSessionStatus('revoked');
        }
      },
      () => {
        // Silent fallback if listener closes on logout
      }
    );
    return () => unsub();
  }, [activeSession, cloudConnected]);

  // Generate QR code image locally whenever activeSession changes
  useEffect(() => {
    if (!activeSession?.pairingUrl) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(activeSession.pairingUrl, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' }
    })
      .then(url => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [activeSession]);

  const copyText = useCallback(async (text: string, which: 'code' | 'link') => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const el = document.createElement('textarea');
        el.value = text;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopiedKey(which);
      window.setTimeout(() => setCopiedKey(prev => (prev === which ? null : prev)), 2200);
    } catch {
      setErrorMsg('Gagal menyalin otomatis. Silakan salin manual.');
    }
  }, []);

  const handleSignIn = async () => {
    if (!onSignInGoogle) return;
    setIsSigningIn(true);
    setErrorMsg('');
    try {
      await onSignInGoogle();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal masuk dengan akun Google.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleCreateCode = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setIsCreating(true);
    setProgressMsg('Menyiapkan kode penyandingan...');
    try {
      const session = await createDevicePairingSession(msg => setProgressMsg(msg));
      setActiveSession(session);
      setSessionStatus('ready');
      setNowMs(Date.now());
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal membuat kode penyandingan.');
    } finally {
      setIsCreating(false);
      setProgressMsg('');
    }
  };

  const handleRevokeSession = async () => {
    if (!activeSession) return;
    setIsRevoking(true);
    setErrorMsg('');
    try {
      await revokeAndCleanupPairingSession(activeSession);
      setActiveSession(null);
      setQrDataUrl('');
      setSessionStatus('ready');
      setSuccessMsg('Kode penyandingan dibatalkan dan paket sementara telah dihapus.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal membatalkan kode penyandingan.');
    } finally {
      setIsRevoking(false);
    }
  };

  const handleCheckCode = useCallback(async (rawInput?: string) => {
    const codeToCheck = rawInput ?? inputCode;
    const clean = normalizePairingCode(codeToCheck);
    if (clean.length !== 8) {
      setErrorMsg('Masukkan 8 huruf/angka kode penyandingan (contoh: S9K4-7M2P).');
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setPreview(null);
    setIsCheckingCode(true);
    try {
      const info = await fetchPairingSessionPreview(codeToCheck);
      setPreview(info);
      if (info.status === 'claimed') {
        setErrorMsg('Kode ini sudah pernah digunakan. Minta perangkat pengirim membuat kode baru.');
      } else if (info.status === 'revoked') {
        setErrorMsg('Kode ini sudah dibatalkan oleh perangkat pengirim.');
      } else if (info.isExpired) {
        setErrorMsg('Kode ini sudah kedaluwarsa (lebih dari 30 menit). Buat kode baru.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memeriksa kode penyandingan.');
    } finally {
      setIsCheckingCode(false);
    }
  }, [inputCode]);

  // If user arrives via QR link and is already signed in, auto-check once
  useEffect(() => {
    const clean = normalizePairingCode(inputCode);
    if (
      mode === 'receive' &&
      cloudConnected &&
      clean.length === 8 &&
      autoCheckedRef.current !== clean &&
      !preview &&
      !isCheckingCode
    ) {
      if (initialIncomingCode) {
        autoCheckedRef.current = clean;
        void handleCheckCode(clean);
      }
    }
  }, [mode, cloudConnected, inputCode, initialIncomingCode, preview, isCheckingCode, handleCheckCode]);

  const handleClaim = async () => {
    if (!preview) return;
    setErrorMsg('');
    setSuccessMsg('');
    setIsClaiming(true);
    setProgressMsg('Mengunduh data terenkripsi...');
    try {
      const res = await claimAndApplyPairingSession(preview, msg => setProgressMsg(msg));
      setSuccessMsg(
        `Transfer selesai! ${res.totalRecords} entri dari ${res.moduleCount} modul (${res.deviceLabel} · ${formatBytesReadable(res.bytesTransferred)}) berhasil dipindahkan ke perangkat ini.`
      );
      setPreview(null);
      setInputCode('');
      onDataReceived();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menerima paket data.');
    } finally {
      setIsClaiming(false);
      setProgressMsg('');
    }
  };

  const isExpiredActive = activeSession ? nowMs > activeSession.expiresAtMs : false;

  return (
    <div
      className={`bg-white border border-slate-200 rounded-xl shadow-xs ${
        compact ? 'p-4' : 'p-5'
      } space-y-4`}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
            <ArrowRightLeft className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Kode Penyandingan (HP ↔ Laptop / Komputer)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Pindahkan seluruh data sekolah dengan aman lewat kode 8 karakter atau scan QR (terenkripsi AES-256, satu kali pakai, berlaku 30 menit).
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-lg shrink-0">
          {currentDevice.deviceType === 'mobile' ? (
            <Smartphone className="w-3.5 h-3.5 text-blue-600" />
          ) : (
            <Laptop className="w-3.5 h-3.5 text-blue-600" />
          )}
          <span>Perangkat ini: {currentDevice.deviceLabel}</span>
        </div>
      </div>

      {/* Auth Gate Notice */}
      {!cloudConnected && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          <div className="flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Masuk Google diperlukan untuk keamanan transfer lintas perangkat</p>
              <p className="text-amber-800 mt-0.5">
                Cukup klik tombol di samping di laptop maupun HP Anda agar kode penyandingan terenkripsi dapat terhubung lintas jaringan (Wi-Fi / 4G / 5G).
              </p>
            </div>
          </div>
          {onSignInGoogle && (
            <button
              type="button"
              onClick={handleSignIn}
              disabled={isSigningIn}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold rounded-lg flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              {isSigningIn ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <LogIn className="w-3.5 h-3.5 text-amber-400" />
              )}
              <span>Masuk Google</span>
            </button>
          )}
        </div>
      )}

      {/* Alerts */}
      {errorMsg && (
        <div className="flex items-start justify-between gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            className="text-rose-500 hover:text-rose-800 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start justify-between gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg('')}
            className="text-emerald-600 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl border border-slate-200">
        <button
          type="button"
          onClick={() => {
            setMode('send');
            setErrorMsg('');
          }}
          className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            mode === 'send'
              ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Kirim Data (Buat Kode)</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('receive');
            setErrorMsg('');
          }}
          className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            mode === 'receive'
              ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Download className="w-3.5 h-3.5" />
          <span>Terima Data (Masukkan Kode)</span>
        </button>
      </div>

      {/* SEND TAB */}
      {mode === 'send' && (
        <div className="space-y-4">
          {!activeSession ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-5 text-center space-y-3">
              <div className="flex items-center justify-center gap-3 text-slate-700">
                <div className="p-2.5 rounded-xl bg-white border border-slate-200 shadow-2xs">
                  <Laptop className="w-5 h-5 text-slate-800" />
                </div>
                <ArrowRightLeft className="w-4 h-4 text-slate-400" />
                <div className="p-2.5 rounded-xl bg-white border border-slate-200 shadow-2xs">
                  <Smartphone className="w-5 h-5 text-slate-800" />
                </div>
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <p className="text-sm font-bold text-slate-900">
                  Siap mengirim seluruh data dari {currentDevice.deviceLabel}
                </p>
                <p className="text-xs text-slate-600">
                  Mencakup data Siswa, Guru, Tendik, Surat Masuk/Keluar, Suket PIP, Rekomendasi, Perjanjian, SKP, Cuti/SK, Kontrak PKWT, Pensiun/SKPP, Presensi, Gaji/KGB &amp; Profil Sekolah.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCreateCode}
                disabled={isCreating || !cloudConnected}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-xl transition-colors cursor-pointer"
              >
                {isCreating ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
                    <span>{progressMsg || 'Membuat Kode...'}</span>
                  </>
                ) : (
                  <>
                    <QrCode className="w-4 h-4 text-amber-400" />
                    <span>Buat Kode Penyandingan Baru</span>
                  </>
                )}
              </button>
              {cloudConnected && cloudUserEmail && (
                <p className="text-[11px] text-slate-500">
                  Tersambung sebagai <span className="font-medium text-slate-700">{cloudUserEmail}</span>
                </p>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center p-4 rounded-xl bg-slate-50 border border-slate-200">
              {/* QR Code */}
              <div className="md:col-span-4 flex flex-col items-center justify-center gap-2">
                <div className="bg-white p-3 rounded-xl border border-slate-300 shadow-2xs">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="QR Kode Penyandingan"
                      className="w-44 h-44 object-contain"
                    />
                  ) : (
                    <div className="w-44 h-44 flex items-center justify-center text-xs text-slate-400">
                      Membuat QR...
                    </div>
                  )}
                </div>
                <span className="text-[11px] text-slate-600 text-center">
                  Scan dengan kamera HP untuk langsung membuka halaman terima data
                </span>
              </div>

              {/* Pairing Code & Controls */}
              <div className="md:col-span-8 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Kode Penyandingan Anda
                  </span>
                  {sessionStatus === 'claimed' ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200">
                      <CheckCircle2 className="w-3 h-3" />
                      Sudah Diterima
                    </span>
                  ) : isExpiredActive ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-md bg-rose-100 text-rose-800 border border-rose-200">
                      <AlertTriangle className="w-3 h-3" />
                      Kedaluwarsa
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-md bg-amber-100 text-amber-900 border border-amber-300 font-mono tabular-nums">
                      <Clock className="w-3 h-3" />
                      Berlaku {formatCountdown(activeSession.expiresAtMs, nowMs)}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="px-4 py-3 bg-white border-2 border-slate-900 rounded-xl font-mono text-2xl sm:text-3xl font-black tracking-[0.18em] text-slate-900 select-all">
                    {activeSession.code}
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText(activeSession.code, 'code')}
                    className="px-3.5 py-2.5 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedKey === 'code' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-amber-400" />
                        <span>Salin Kode</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyText(activeSession.pairingUrl, 'link')}
                    className="px-3 py-2.5 text-xs font-semibold bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedKey === 'link' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Link Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Link2 className="w-3.5 h-3.5 text-blue-600" />
                        <span>Salin Link</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                    <span className="text-slate-500 block">Total Entri</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {activeSession.totalRecords.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                    <span className="text-slate-500 block">Modul Aktif</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {activeSession.moduleCount} modul
                    </span>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                    <span className="text-slate-500 block">Ukuran Paket</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {formatBytesReadable(activeSession.payloadBytes)}
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-600 leading-relaxed">
                  <strong>Langkah di HP / Laptop lain:</strong> Buka aplikasi ini → pilih menu{' '}
                  <strong>Kode Penyandingan</strong> → tab <strong>Terima Data</strong> → masukkan kode{' '}
                  <span className="font-mono font-bold text-slate-900">{activeSession.code}</span>.
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCreateCode}
                    disabled={isCreating}
                    className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isCreating ? 'animate-spin' : ''}`} />
                    <span>Buat Kode Baru</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRevokeSession}
                    disabled={isRevoking}
                    className="px-3 py-1.5 text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isRevoking ? 'Menghapus...' : 'Batalkan & Hapus Kode'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* RECEIVE TAB */}
      {mode === 'receive' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <label className="block text-xs font-bold text-slate-800">
              Masukkan 8 Karakter Kode Penyandingan dari Perangkat Pengirim
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={inputCode}
                onChange={e => {
                  setInputCode(formatPairingCodeDisplay(e.target.value));
                  setPreview(null);
                  setErrorMsg('');
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter' && cloudConnected && !isCheckingCode) {
                    void handleCheckCode();
                  }
                }}
                placeholder="S9K4-7M2P"
                maxLength={9}
                autoCapitalize="characters"
                spellCheck={false}
                className="flex-1 px-4 py-2.5 bg-white border-2 border-slate-300 focus:border-slate-900 focus:outline-none rounded-xl font-mono text-xl font-black tracking-[0.2em] text-center text-slate-900 uppercase"
              />
              <button
                type="button"
                onClick={() => void handleCheckCode()}
                disabled={isCheckingCode || !cloudConnected || normalizePairingCode(inputCode).length !== 8}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                {isCheckingCode ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
                    <span>Mencari...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 text-amber-400" />
                    <span>Cek Kode</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Kode tidak peka huruf besar/kecil dan otomatis diberi tanda strip (<span className="font-mono">XXXX-XXXX</span>).
            </p>
          </div>

          {preview && preview.status === 'ready' && !preview.isExpired && (
            <div className="p-4 rounded-xl border-2 border-emerald-300 bg-emerald-50/50 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {preview.deviceType === 'mobile' ? (
                    <Smartphone className="w-5 h-5 text-emerald-700" />
                  ) : (
                    <Laptop className="w-5 h-5 text-emerald-700" />
                  )}
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      Paket Ditemukan — {preview.schoolName}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Dikirim dari <strong>{preview.deviceLabel}</strong> · Kode{' '}
                      <span className="font-mono font-bold">{preview.code}</span>
                    </p>
                  </div>
                </div>
                <span className="px-2 py-0.5 text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-md">
                  Siap Diterima
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="bg-white border border-emerald-200 rounded-lg p-2">
                  <span className="text-[11px] text-slate-500 block">Total Entri</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {preview.totalRecords.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="bg-white border border-emerald-200 rounded-lg p-2">
                  <span className="text-[11px] text-slate-500 block">Modul</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {preview.moduleCount} modul
                  </span>
                </div>
                <div className="bg-white border border-emerald-200 rounded-lg p-2">
                  <span className="text-[11px] text-slate-500 block">Ukuran</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatBytesReadable(preview.payloadBytes)}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                <p className="text-[11px] text-amber-900">
                  Data di perangkat ini akan disamakan dengan paket pengirim lalu disimpan otomatis ke repositori.
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreview(null)}
                    disabled={isClaiming}
                    className="px-3 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleClaim}
                    disabled={isClaiming}
                    className="px-4 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    {isClaiming ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>{progressMsg || 'Mentransfer...'}</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-3.5 h-3.5" />
                        <span>Terima &amp; Terapkan Data</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface DevicePairingModalProps extends DevicePairingPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DevicePairingModal: React.FC<DevicePairingModalProps> = ({
  isOpen,
  onClose,
  ...panelProps
}) => {
  if (!isOpen) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl shadow-2xl relative"
        onClick={e => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          title="Tutup"
          className="absolute top-3 right-3 z-10 p-1.5 rounded-lg bg-white/90 hover:bg-slate-100 border border-slate-200 text-slate-600 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
        <DevicePairingPanel {...panelProps} compact />
      </div>
    </div>
  );
};
