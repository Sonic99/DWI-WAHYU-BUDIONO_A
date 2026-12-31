import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import type { EmailSecurityAuditResult, RegisteredEmailAccount, UserRole } from '../types';
import {
  auditEmailSecurity,
  claimAdminEmailPassword,
  loginWithEmailPassword,
  loginWithGoogleVerified,
  loginWithQrCode,
  registerEmailAccount,
  requestPasswordResetEmail
} from '../services/emailAuthService';
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  MessageCircle,
  QrCode,
  RefreshCw,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Upload,
  UserPlus
} from 'lucide-react';

interface EmailAuthGateProps {
  schoolName: string;
  logoUrl?: string;
  onAuthenticated: (
    token: string,
    account: RegisteredEmailAccount,
    method: 'password' | 'firebase' | 'qr'
  ) => void;
}

type AuthTab = 'login' | 'qr' | 'register' | 'reset';

export const EmailAuthGate: React.FC<EmailAuthGateProps> = ({
  schoolName,
  logoUrl,
  onAuthenticated
}) => {
  const [activeTab, setActiveTab] = useState<AuthTab>('login');

  // Shared status notice
  const [notice, setNotice] = useState<{
    type: 'success' | 'error' | 'warning' | 'info';
    text: string;
    extra?: 'admin_recovery' | 'firebase_enable_hint';
  } | null>(null);

  // Login tab state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [adminSetupMode, setAdminSetupMode] = useState(false);
  const [adminSetupPass, setAdminSetupPass] = useState('');
  const [adminSetupConfirm, setAdminSetupConfirm] = useState('');

  // QR Scan tab state
  const [cameraActive, setCameraActive] = useState(false);
  const [qrStatus, setQrStatus] = useState<string>('');
  const [qrProcessing, setQrProcessing] = useState(false);
  const [manualQrInput, setManualQrInput] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const qrSubmittedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Register tab state
  const [regName, setRegName] = useState('');
  const [regNip, setRegNip] = useState('');
  const [regJabatan, setRegJabatan] = useState('Guru / Tenaga Kependidikan');
  const [regRole, setRegRole] = useState<Exclude<UserRole, 'admin_tu'>>('guru_staf');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPasswordConfirm, setRegPasswordConfirm] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditResult, setAuditResult] = useState<EmailSecurityAuditResult | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);
  const [registerSuccessInfo, setRegisterSuccessInfo] = useState<{
    email: string;
    audit: EmailSecurityAuditResult;
    firebaseVerificationSent: boolean;
    firebaseProviderDisabled: boolean;
  } | null>(null);

  // Reset tab state
  const [resetEmail, setResetEmail] = useState('');
  const [isSendingReset, setIsSendingReset] = useState(false);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const submitQrCode = useCallback(
    async (rawCode: string) => {
      if (!rawCode.trim() || qrSubmittedRef.current) return;
      qrSubmittedRef.current = true;
      setQrProcessing(true);
      setQrStatus('Memverifikasi Kode QR resmi di server...');
      setNotice(null);
      stopCamera();

      const res = await loginWithQrCode(rawCode);
      setQrProcessing(false);

      if (res.ok && res.token && res.account) {
        onAuthenticated(res.token, res.account, 'qr');
        return;
      }

      qrSubmittedRef.current = false;
      setQrStatus('');
      setNotice({
        type: 'error',
        text: res.message || 'Kode QR tidak valid atau telah dicabut oleh Admin.'
      });
    },
    [onAuthenticated, stopCamera]
  );

  // Auto-process ?qrlogin=... URL param when user scans QR with phone camera
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const qrParam = params.get('qrlogin');
    if (qrParam && qrParam.trim()) {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('qrlogin');
      window.history.replaceState({}, '', cleanUrl.toString());
      setActiveTab('qr');
      void submitQrCode(qrParam.trim());
    }
  }, [submitQrCode]);

  // Stop camera when leaving QR tab or unmounting
  useEffect(() => {
    if (activeTab !== 'qr') {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [activeTab, stopCamera]);

  const startCameraScan = async () => {
    setNotice(null);
    qrSubmittedRef.current = false;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setNotice({
        type: 'warning',
        text: 'Browser/perangkat ini tidak mendukung akses kamera langsung. Gunakan tombol Unggah Gambar QR.'
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      });
      streamRef.current = stream;
      setCameraActive(true);
      setQrStatus('Arahkan kamera ke Kartu Kode QR Masuk Anda...');

      window.requestAnimationFrame(() => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        void video.play().catch(() => {});

        const scanFrame = () => {
          if (!streamRef.current || !videoRef.current || !canvasRef.current) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0 && v.videoHeight > 0) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              const imgData = ctx.getImageData(0, 0, c.width, c.height);
              const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'dontInvert'
              });
              if (decoded && decoded.data) {
                void submitQrCode(decoded.data);
                return;
              }
            }
          }
          rafRef.current = window.requestAnimationFrame(scanFrame);
        };
        rafRef.current = window.requestAnimationFrame(scanFrame);
      });
    } catch {
      stopCamera();
      setNotice({
        type: 'warning',
        text: 'Izin kamera tidak diberikan atau kamera tidak tersedia. Anda dapat mengunggah gambar PNG Kartu QR Anda di bawah.'
      });
    }
  };

  const handleUploadQrImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setNotice(null);
    setQrStatus('Membaca Kode QR dari gambar...');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setQrStatus('');
          setNotice({ type: 'error', text: 'Gagal membaca file gambar QR.' });
          return;
        }
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(data.data, data.width, data.height, {
          inversionAttempts: 'attemptBoth'
        });
        if (decoded && decoded.data) {
          qrSubmittedRef.current = false;
          void submitQrCode(decoded.data);
        } else {
          setQrStatus('');
          setNotice({
            type: 'error',
            text: 'Kode QR tidak terdeteksi pada gambar tersebut. Pastikan gambar Kartu QR jelas dan tidak terpotong.'
          });
        }
      };
      img.onerror = () => {
        setQrStatus('');
        setNotice({ type: 'error', text: 'File gambar tidak dapat dibuka.' });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (!loginEmail.trim() || !loginPassword) {
      setNotice({ type: 'error', text: 'Masukkan alamat email dan kata sandi Anda.' });
      return;
    }
    setIsLoggingIn(true);
    const res = await loginWithEmailPassword(loginEmail, loginPassword);
    setIsLoggingIn(false);

    if (res.ok && res.token && res.account) {
      onAuthenticated(res.token, res.account, res.loginMethod || 'password');
      return;
    }

    if (res.adminSetupRequired && res.isAdminEmail) {
      setAdminSetupMode(true);
      setNotice({
        type: 'info',
        text: res.message || 'Email Admin terdeteksi. Tetapkan kata sandi Admin pertama kali atau masuk dengan Google Admin.'
      });
      return;
    }

    if (res.isAdminEmail) {
      setNotice({
        type: 'error',
        text: res.message || 'Kata sandi Admin tidak sesuai.',
        extra: 'admin_recovery'
      });
      return;
    }

    if (res.approvalStatus === 'pending') {
      setNotice({
        type: 'warning',
        text: res.message || 'Akun Anda masih menunggu persetujuan Admin.'
      });
      return;
    }

    setNotice({
      type: 'error',
      text: res.message || 'Gagal masuk. Periksa kembali email dan kata sandi Anda.'
    });
  };

  const handleAdminClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (adminSetupPass.length < 8) {
      setNotice({ type: 'error', text: 'Kata sandi Admin minimal 8 karakter.' });
      return;
    }
    if (adminSetupPass !== adminSetupConfirm) {
      setNotice({ type: 'error', text: 'Konfirmasi kata sandi tidak cocok.' });
      return;
    }
    setIsLoggingIn(true);
    const res = await claimAdminEmailPassword(loginEmail, adminSetupPass);
    setIsLoggingIn(false);
    if (res.ok && res.token && res.account) {
      setAdminSetupMode(false);
      onAuthenticated(res.token, res.account, 'password');
      return;
    }
    setNotice({
      type: 'error',
      text: res.message || 'Gagal mengaktivasi kata sandi Admin.'
    });
  };

  const handleGoogleSignIn = async () => {
    setNotice(null);
    setIsLoggingIn(true);
    const res = await loginWithGoogleVerified();
    setIsLoggingIn(false);
    if (res.ok && res.token && res.account) {
      onAuthenticated(res.token, res.account, 'firebase');
      return;
    }
    setNotice({
      type: res.approvalStatus === 'pending' ? 'warning' : 'error',
      text: res.message || 'Login Google gagal.'
    });
  };

  const handleRunEmailAudit = async () => {
    if (!regEmail.trim()) {
      setNotice({ type: 'error', text: 'Masukkan email terlebih dahulu untuk diaudit.' });
      return;
    }
    setNotice(null);
    setIsAuditing(true);
    const res = await auditEmailSecurity(regEmail);
    setIsAuditing(false);
    if (res.ok && res.audit) {
      setAuditResult(res.audit);
    } else {
      setNotice({ type: 'error', text: res.message || 'Gagal mengaudit email.' });
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setRegisterSuccessInfo(null);

    if (!regName.trim() || !regEmail.trim()) {
      setNotice({ type: 'error', text: 'Nama lengkap dan email aktif wajib diisi.' });
      return;
    }
    if (regPassword.length < 8) {
      setNotice({ type: 'error', text: 'Kata sandi minimal 8 karakter.' });
      return;
    }
    if (regPassword !== regPasswordConfirm) {
      setNotice({ type: 'error', text: 'Konfirmasi kata sandi tidak cocok.' });
      return;
    }

    setIsRegistering(true);
    const res = await registerEmailAccount({
      name: regName,
      nip: regNip,
      jabatan: regJabatan,
      role: regRole,
      email: regEmail,
      password: regPassword
    });
    setIsRegistering(false);

    if (res.audit) {
      setAuditResult(res.audit);
    }

    if (!res.ok) {
      setNotice({
        type: 'error',
        text: res.message || 'Pendaftaran belum berhasil.'
      });
      return;
    }

    setRegisterSuccessInfo({
      email: regEmail.trim().toLowerCase(),
      audit: res.audit!,
      firebaseVerificationSent: Boolean(res.firebaseVerificationSent),
      firebaseProviderDisabled: Boolean(res.firebaseProviderDisabled)
    });
    setRegPassword('');
    setRegPasswordConfirm('');
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (!resetEmail.trim()) {
      setNotice({ type: 'error', text: 'Masukkan alamat email terdaftar Anda.' });
      return;
    }
    setIsSendingReset(true);
    const res = await requestPasswordResetEmail(resetEmail);
    setIsSendingReset(false);
    setNotice({
      type: res.ok ? 'success' : 'error',
      text: res.firebaseEmailSent
        ? `Notifikasi & tautan reset kata sandi telah dikirim ke ${resetEmail.trim()}. Periksa kotak masuk atau folder spam.`
        : res.message,
      extra: res.firebaseProviderDisabled ? 'firebase_enable_hint' : undefined
    });
  };

  const riskBadgeClass = (risk: EmailSecurityAuditResult['riskLevel']) =>
    risk === 'SAFE'
      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
      : risk === 'REVIEW'
      ? 'bg-amber-100 text-amber-800 border-amber-300'
      : 'bg-rose-100 text-rose-800 border-rose-300';

  const riskLabel = (risk: EmailSecurityAuditResult['riskLevel']) =>
    risk === 'SAFE' ? 'AMAN' : risk === 'REVIEW' ? 'PERLU TINJAUAN' : 'DITOLAK';

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-sky-950 to-slate-900 flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-4">
        {/* School Brand Header */}
        <div className="text-center space-y-2">
          <div className="w-16 h-16 rounded-2xl bg-white/95 p-2 shadow-xl mx-auto flex items-center justify-center border border-amber-400/50">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={`Logo ${schoolName}`}
                className="w-full h-full object-contain"
              />
            ) : (
              <ShieldCheck className="w-9 h-9 text-slate-900" />
            )}
          </div>
          <div>
            <div className="text-[11px] font-bold tracking-[0.18em] uppercase text-amber-300">
              SIP TU Digital Terpadu
            </div>
            <h1 className="text-xl font-bold text-white mt-0.5">{schoolName}</h1>
            <p className="text-xs text-slate-300 mt-1">
              Autentikasi Email Terverifikasi, Audit Anti-Phishing & Akses Kode QR Resmi
            </p>
          </div>
        </div>

        {/* Auth Card */}
        <div className="bg-white rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden">
          {/* Navigation Tabs */}
          <div className="grid grid-cols-4 bg-slate-100 p-1 gap-1 border-b border-slate-200">
            {(
              [
                { id: 'login', label: 'Masuk', icon: Lock },
                { id: 'qr', label: 'Scan QR', icon: QrCode },
                { id: 'register', label: 'Daftar', icon: UserPlus },
                { id: 'reset', label: 'Reset', icon: KeyRound }
              ] as const
            ).map(tab => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setNotice(null);
                    setAdminSetupMode(false);
                  }}
                  className={`py-2 px-1 rounded-xl text-[11px] font-bold flex flex-col items-center gap-0.5 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 text-amber-300 shadow-xs'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            {/* Shared Notice */}
            {notice && (
              <div
                className={`p-3 rounded-xl border text-xs space-y-2 ${
                  notice.type === 'error'
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : notice.type === 'warning'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : notice.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-sky-50 border-sky-200 text-sky-900'
                }`}
              >
                <div className="flex items-start gap-2">
                  {notice.type === 'error' ? (
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : notice.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span className="leading-relaxed">{notice.text}</span>
                </div>

                {notice.extra === 'admin_recovery' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleGoogleSignIn()}
                      className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      Masuk dengan Google (Admin)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(loginEmail);
                        setActiveTab('reset');
                        setNotice(null);
                      }}
                      className="px-2.5 py-1.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      Reset Kata Sandi ke Email
                    </button>
                  </div>
                )}

                {notice.extra === 'firebase_enable_hint' && (
                  <div className="text-[11px] bg-white/80 rounded-lg p-2 border border-amber-200 text-slate-700 leading-relaxed">
                    Permintaan reset sudah tercatat di sistem. Untuk pengiriman email otomatis ke kotak masuk pengguna, pastikan Admin mengaktifkan provider <strong>Email/Password</strong> di Firebase Console (<em>Authentication → Sign-in method → Email/Password → Enable</em>).
                  </div>
                )}
              </div>
            )}

            {/* TAB 1: MASUK */}
            {activeTab === 'login' && !adminSetupMode && (
              <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Alamat Email Terdaftar
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={loginEmail}
                      onChange={e => setLoginEmail(e.target.value)}
                      placeholder="nama@sman9surabaya.sch.id"
                      className="w-full pl-9 pr-3 py-2.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-700">Kata Sandi</label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(loginEmail);
                        setActiveTab('reset');
                        setNotice(null);
                      }}
                      className="text-[11px] font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
                    >
                      Lupa kata sandi?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showLoginPass ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={e => setLoginPassword(e.target.value)}
                      placeholder="Masukkan kata sandi"
                      className="w-full pl-9 pr-10 py-2.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPass(v => !v)}
                      className="p-1 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                      aria-label={showLoginPass ? 'Sembunyikan sandi' : 'Lihat sandi'}
                    >
                      {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoggingIn}
                  className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-sm disabled:opacity-60 cursor-pointer"
                >
                  {isLoggingIn ? (
                    <RefreshCw className="w-4 h-4 animate-spin text-amber-300" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-amber-300" />
                  )}
                  <span>{isLoggingIn ? 'Memverifikasi...' : 'Masuk Aplikasi'}</span>
                </button>

                <div className="relative py-1">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-200" />
                  </div>
                  <div className="relative flex justify-center">
                    <span className="bg-white px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      atau masuk cepat
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isLoggingIn}
                    onClick={() => void handleGoogleSignIn()}
                    className="py-2 px-3 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Mail className="w-3.5 h-3.5 text-rose-500" />
                    <span>Google Admin / Akun</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('qr');
                      setNotice(null);
                    }}
                    className="py-2 px-3 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl text-xs font-semibold text-sky-900 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5 text-sky-600" />
                    <span>Scan QR Masuk</span>
                  </button>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 leading-relaxed">
                  <strong>Info Akses:</strong> Email Administrator resmi (
                  <span className="font-mono text-slate-800">smanixsurabaya@gmail.com</span>) sudah terverifikasi otomatis. Pengguna lain wajib mendaftar, lolos audit keamanan email, dan disetujui Admin — setelah disetujui, Anda langsung memperoleh <strong>Kode QR Masuk</strong> pribadi.
                </div>
              </form>
            )}

            {/* FIRST-RUN ADMIN PASSWORD ACTIVATION */}
            {activeTab === 'login' && adminSetupMode && (
              <form onSubmit={handleAdminClaimSubmit} className="space-y-3.5">
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-amber-600" />
                    <span>Aktivasi Kata Sandi Admin Pertama Kali</span>
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    Email <strong className="font-mono">{loginEmail}</strong> dikenali sebagai Administrator resmi. Tetapkan kata sandi lokal Anda (minimal 8 karakter), atau gunakan tombol <strong>Google Admin</strong>.
                  </p>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Kata Sandi Admin Baru</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={adminSetupPass}
                    onChange={e => setAdminSetupPass(e.target.value)}
                    placeholder="Minimal 8 karakter"
                    className="w-full px-3 py-2.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Konfirmasi Kata Sandi</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={adminSetupConfirm}
                    onChange={e => setAdminSetupConfirm(e.target.value)}
                    placeholder="Ulangi kata sandi Admin"
                    className="w-full px-3 py-2.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none"
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setAdminSetupMode(false)}
                    className="px-4 py-2.5 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isLoggingIn}
                    className="flex-1 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {isLoggingIn ? 'Menyimpan...' : 'Aktifkan & Masuk Admin'}
                  </button>
                </div>
              </form>
            )}

            {/* TAB 2: SCAN QR MASUK */}
            {activeTab === 'qr' && (
              <div className="space-y-3.5">
                <div className="text-xs text-slate-600 leading-relaxed">
                  Gunakan <strong>Kartu Kode QR Masuk</strong> yang diterbitkan Admin setelah akun Anda disetujui untuk langsung masuk tanpa mengetik email & kata sandi.
                </div>

                <div className="rounded-xl overflow-hidden border-2 border-dashed border-slate-300 bg-slate-950 relative aspect-square max-h-64 w-full mx-auto flex items-center justify-center">
                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                  />
                  <canvas ref={canvasRef} className="hidden" />

                  {!cameraActive && !qrProcessing && (
                    <div className="text-center p-5 space-y-2.5 text-slate-300">
                      <QrCode className="w-12 h-12 mx-auto text-amber-300/90" />
                      <p className="text-xs font-semibold text-white">
                        Siap Memindai Kode QR Masuk
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Nyalakan kamera atau unggah gambar PNG Kartu QR Anda
                      </p>
                    </div>
                  )}

                  {qrProcessing && (
                    <div className="absolute inset-0 bg-slate-950/85 flex flex-col items-center justify-center gap-2 text-white text-xs">
                      <RefreshCw className="w-7 h-7 animate-spin text-amber-300" />
                      <span>{qrStatus || 'Memverifikasi QR...'}</span>
                    </div>
                  )}

                  {cameraActive && (
                    <div className="pointer-events-none absolute inset-8 border-2 border-amber-400/90 rounded-2xl shadow-[0_0_0_999px_rgba(2,6,23,0.45)]" />
                  )}
                </div>

                {qrStatus && !qrProcessing && (
                  <p className="text-[11px] text-center font-medium text-sky-700">{qrStatus}</p>
                )}

                <div className="grid grid-cols-2 gap-2">
                  {cameraActive ? (
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="py-2.5 px-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <CameraOff className="w-4 h-4" />
                      <span>Matikan Kamera</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={qrProcessing}
                      onClick={() => void startCameraScan()}
                      className="py-2.5 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Camera className="w-4 h-4 text-amber-300" />
                      <span>Buka Kamera QR</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={qrProcessing}
                    onClick={() => fileInputRef.current?.click()}
                    className="py-2.5 px-3 bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Upload className="w-4 h-4 text-sky-600" />
                    <span>Unggah Gambar QR</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadQrImage}
                    className="hidden"
                  />
                </div>

                <form
                  onSubmit={e => {
                    e.preventDefault();
                    qrSubmittedRef.current = false;
                    void submitQrCode(manualQrInput);
                  }}
                  className="pt-2 border-t border-slate-200 space-y-1.5"
                >
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Atau tempel tautan / kode QR Masuk:
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={manualQrInput}
                      onChange={e => setManualQrInput(e.target.value)}
                      placeholder="SIPTUQR1.... atau tautan ?qrlogin=..."
                      className="flex-1 px-3 py-2 text-[11px] font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 outline-none"
                    />
                    <button
                      type="submit"
                      disabled={qrProcessing || !manualQrInput.trim()}
                      className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                    >
                      Masuk
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* TAB 3: DAFTAR AKUN (AUDIT KEAMANAN OTOMATIS) */}
            {activeTab === 'register' && (
              <>
                {registerSuccessInfo ? (
                  <div className="space-y-3 text-xs">
                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2 text-emerald-900">
                      <div className="font-bold flex items-center gap-2 text-sm">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                        <span>Pendaftaran Diterima & Diaudit Sistem</span>
                      </div>
                      <p className="leading-relaxed">
                        Email <strong className="font-mono">{registerSuccessInfo.email}</strong> lolos pemeriksaan awal dengan skor keamanan{' '}
                        <strong>{registerSuccessInfo.audit.score}/100</strong> ({riskLabel(registerSuccessInfo.audit.riskLevel)}).
                      </p>
                      <p className="leading-relaxed">
                        Saat ini akun Anda <strong>menunggu persetujuan Admin</strong>. Setelah disetujui, Anda dapat masuk menggunakan email/kata sandi <strong>atau langsung scan Kode QR Masuk</strong> yang diterbitkan Admin.
                      </p>
                      {registerSuccessInfo.firebaseVerificationSent && (
                        <p className="text-[11px] bg-white/80 rounded-lg p-2 border border-emerald-200">
                          Tautan verifikasi email telah dikirim ke kotak masuk Anda. Silakan buka email untuk mengonfirmasi alamat aktif.
                        </p>
                      )}
                      {registerSuccessInfo.firebaseProviderDisabled && (
                        <p className="text-[11px] bg-amber-50 rounded-lg p-2 border border-amber-200 text-amber-900">
                          Catatan Admin: Untuk pengiriman email verifikasi otomatis, aktifkan provider <strong>Email/Password</strong> di Firebase Console.
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRegisterSuccessInfo(null);
                        setLoginEmail(registerSuccessInfo.email);
                        setActiveTab('login');
                      }}
                      className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Kembali ke Halaman Masuk
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleRegisterSubmit} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Nama Lengkap & Gelar *
                        </label>
                        <input
                          type="text"
                          required
                          value={regName}
                          onChange={e => setRegName(e.target.value)}
                          placeholder="Nama sesuai SK"
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          NIP / Identitas
                        </label>
                        <input
                          type="text"
                          value={regNip}
                          onChange={e => setRegNip(e.target.value)}
                          placeholder="Opsional"
                          className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Jabatan
                        </label>
                        <input
                          type="text"
                          value={regJabatan}
                          onChange={e => setRegJabatan(e.target.value)}
                          placeholder="Guru Mapel / Staf TU"
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Peran yang Diajukan
                        </label>
                        <select
                          value={regRole}
                          onChange={e => setRegRole(e.target.value as Exclude<UserRole, 'admin_tu'>)}
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-sky-500 outline-none"
                        >
                          <option value="guru_staf">Guru / Staf Pegawai</option>
                          <option value="staf_agenda">Staf Agenda TU</option>
                          <option value="wakasek">Wakil Kepala Sekolah</option>
                          <option value="kepala_sekolah">Kepala Sekolah</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Email Aktif (Diaudit Anti-Phishing Otomatis) *
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="email"
                          required
                          value={regEmail}
                          onChange={e => {
                            setRegEmail(e.target.value);
                            setAuditResult(null);
                          }}
                          placeholder="nama@gmail.com / @sman9surabaya.sch.id"
                          className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none"
                        />
                        <button
                          type="button"
                          disabled={isAuditing || !regEmail.trim()}
                          onClick={() => void handleRunEmailAudit()}
                          className="px-3 py-2 bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 rounded-xl text-[11px] font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
                        >
                          {isAuditing ? 'Audit...' : 'Cek Email'}
                        </button>
                      </div>
                    </div>

                    {/* Inline Security Audit Result Card */}
                    {auditResult && (
                      <div className={`p-3 rounded-xl border text-[11px] space-y-1.5 ${riskBadgeClass(auditResult.riskLevel)}`}>
                        <div className="flex items-center justify-between gap-2 font-bold">
                          <span className="flex items-center gap-1.5">
                            {auditResult.riskLevel === 'SAFE' ? (
                              <ShieldCheck className="w-4 h-4" />
                            ) : (
                              <ShieldAlert className="w-4 h-4" />
                            )}
                            Audit Keamanan: {riskLabel(auditResult.riskLevel)}
                          </span>
                          <span className="font-mono">Skor {auditResult.score}/100</span>
                        </div>
                        <ul className="space-y-0.5 list-disc pl-4 opacity-90">
                          {auditResult.findings.map((f, i) => (
                            <li key={i}>{f}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Kata Sandi (min. 8) *
                        </label>
                        <div className="relative">
                          <input
                            type={showRegPass ? 'text' : 'password'}
                            required
                            minLength={8}
                            value={regPassword}
                            onChange={e => setRegPassword(e.target.value)}
                            placeholder="Minimal 8 karakter"
                            className="w-full px-3 pr-9 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowRegPass(v => !v)}
                            className="p-1 text-slate-400 hover:text-slate-700 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                            aria-label="Lihat sandi"
                          >
                            {showRegPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Konfirmasi Kata Sandi *
                        </label>
                        <input
                          type={showRegPass ? 'text' : 'password'}
                          required
                          minLength={8}
                          value={regPasswordConfirm}
                          onChange={e => setRegPasswordConfirm(e.target.value)}
                          placeholder="Ulangi kata sandi"
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isRegistering}
                      className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      {isRegistering ? (
                        <RefreshCw className="w-4 h-4 animate-spin text-amber-300" />
                      ) : (
                        <UserPlus className="w-4 h-4 text-amber-300" />
                      )}
                      <span>{isRegistering ? 'Mengaudit & Mendaftar...' : 'Ajukan Pendaftaran Akun'}</span>
                    </button>
                  </form>
                )}
              </>
            )}

            {/* TAB 4: RESET KATA SANDI */}
            {activeTab === 'reset' && (
              <form onSubmit={handleResetSubmit} className="space-y-3.5">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Masukkan alamat email yang terdaftar. Sistem akan mengirim notifikasi & tautan pemulihan kata sandi ke kotak masuk email Anda.
                </p>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Email Terdaftar
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={e => setResetEmail(e.target.value)}
                      placeholder="nama@sman9surabaya.sch.id"
                      className="w-full pl-9 pr-3 py-2.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isSendingReset}
                  className="w-full py-2.5 px-4 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isSendingReset ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <KeyRound className="w-4 h-4" />
                  )}
                  <span>{isSendingReset ? 'Mengirim...' : 'Kirim Notifikasi Reset ke Email'}</span>
                </button>
              </form>
            )}
          </div>
        </div>

        <div className="bg-white/10 backdrop-blur-sm border border-white/15 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-white">
          <div className="text-left">
            <div className="text-xs font-extrabold flex items-center gap-1.5">
              <MessageCircle className="w-4 h-4 text-emerald-300" />
              Butuh Surat / Lacak Tiket / Chat TU?
            </div>
            <div className="text-[11px] text-slate-300">
              Siswa, orang tua, alumni &amp; tamu dapat mengajukan surat, cetak tiket QR, dan chat langsung tanpa login.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  const url = new URL(window.location.href);
                  url.search = '?portal=layanan-surat';
                  window.location.href = url.toString();
                }
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer transition"
            >
              <Mail className="w-3.5 h-3.5" />
              Portal Surat
            </button>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  const url = new URL(window.location.href);
                  url.search = '?portal=survei-tu';
                  window.location.href = url.toString();
                }
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer transition"
            >
              <QrCode className="w-3.5 h-3.5" />
              Survei TU
            </button>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  const url = new URL(window.location.href);
                  url.search = '?portal=scanner';
                  window.location.href = url.toString();
                }
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-extrabold cursor-pointer transition"
            >
              <ScanLine className="w-3.5 h-3.5" />
              Scanner HD
            </button>
          </div>
        </div>

        <p className="text-center text-[11px] text-slate-400">
          Sistem dilindungi verifikasi server, audit anti-phishing otomatis, dan persetujuan Admin.
        </p>
      </div>
    </div>
  );
};
