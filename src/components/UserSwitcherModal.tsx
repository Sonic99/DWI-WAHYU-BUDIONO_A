import React, { useEffect, useState } from 'react';
import { User } from '../types';
import {
  fetchRoleAuthStatus,
  RoleAuthStatus,
  submitInitialAdminSetup,
  verifyAdminRolePasscode
} from '../services/roleAuthService';
import { ShieldCheck, X, Check, Lock, KeyRound, UserCheck, AlertCircle, Eye, EyeOff, HelpCircle } from 'lucide-react';

interface UserSwitcherModalProps {
  users: User[];
  currentUser: User;
  focusAdmin?: boolean;
  adminRoleToken?: string | null;
  onSelectUser: (user: User, roleToken?: string | null) => void;
  onAdminUsernameSynced?: (username: string) => void;
  onClose: () => void;
}

export const UserSwitcherModal: React.FC<UserSwitcherModalProps> = ({
  users,
  currentUser,
  focusAdmin = false,
  adminRoleToken = null,
  onSelectUser,
  onAdminUsernameSynced,
  onClose
}) => {
  const initialSelection =
    focusAdmin
      ? users.find(u => u.role === 'admin_tu') || currentUser
      : currentUser;

  const [selectedUser, setSelectedUser] = useState<User>(initialSelection);
  const [enteredPasscode, setEnteredPasscode] = useState('');
  const [setupUsername, setSetupUsername] = useState(
    initialSelection.role === 'admin_tu' ? initialSelection.username || 'admin' : 'admin'
  );
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPasscode, setShowPasscode] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);

  const [roleStatus, setRoleStatus] = useState<RoleAuthStatus>({
    roleAccessEnabled: true,
    configured: true,
    source: 'claimed',
    adminUsername: 'admin'
  });
  const [isLoadingStatus, setIsLoadingStatus] = useState(true);

  useEffect(() => {
    let active = true;
    void fetchRoleAuthStatus().then(st => {
      if (!active) return;
      setRoleStatus(st);
      setSetupUsername(st.adminUsername || 'admin');
      setIsLoadingStatus(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const isSelectedAdmin = selectedUser.role === 'admin_tu';
  const needsAdminSetup = isSelectedAdmin && !isLoadingStatus && !roleStatus.configured;
  const needsAdminVerify =
    isSelectedAdmin &&
    !isLoadingStatus &&
    roleStatus.configured &&
    (selectedUser.id !== currentUser.id || !adminRoleToken);

  const handleConfirm = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);

    if (!selectedUser.isActive) {
      setErrorMsg('Akun ini sedang dinonaktifkan oleh Admin.');
      return;
    }

    // Same user & already verified (or non-admin)
    if (
      selectedUser.id === currentUser.id &&
      (!isSelectedAdmin || Boolean(adminRoleToken)) &&
      !focusAdmin
    ) {
      onClose();
      return;
    }

    // Admin role: server-side verification / one-time initial claim setup
    if (isSelectedAdmin) {
      if (needsAdminSetup) {
        const cleanUser = setupUsername.trim() || 'admin';
        if (enteredPasscode.length < 6) {
          setErrorMsg('Kata sandi Admin minimal 6 karakter.');
          return;
        }
        if (enteredPasscode !== confirmPasscode) {
          setErrorMsg('Konfirmasi kata sandi Admin tidak cocok.');
          return;
        }
        setIsSubmitting(true);
        const res = await submitInitialAdminSetup({
          username: cleanUser,
          passcode: enteredPasscode
        });
        setIsSubmitting(false);
        if (!res.ok || !res.token) {
          setErrorMsg(res.message || 'Gagal menyimpan pengaturan awal Admin.');
          return;
        }
        if (res.adminUsername) {
          onAdminUsernameSynced?.(res.adminUsername);
        }
        const updatedAdmin: User = res.adminUsername
          ? { ...selectedUser, username: res.adminUsername }
          : selectedUser;
        onSelectUser(updatedAdmin, res.token);
        onClose();
        return;
      }

      if (!enteredPasscode) {
        setErrorMsg('Masukkan kata sandi Admin untuk membuka akses penuh.');
        return;
      }
      setIsSubmitting(true);
      const res = await verifyAdminRolePasscode({
        userId: selectedUser.id,
        username: selectedUser.username,
        role: selectedUser.role,
        passcode: enteredPasscode
      });
      setIsSubmitting(false);
      if (!res.ok || !res.token) {
        if (res.setupRequired) {
          setRoleStatus(prev => ({ ...prev, configured: false, source: 'unset' }));
        }
        setErrorMsg(res.message || 'Kata sandi Admin tidak sesuai.');
        return;
      }
      const updatedAdmin: User =
        res.adminUsername && res.adminUsername !== selectedUser.username
          ? { ...selectedUser, username: res.adminUsername }
          : selectedUser;
      onSelectUser(updatedAdmin, res.token);
      onClose();
      return;
    }

    // Non-admin role switch: require matching user PIN (no universal bypass)
    const cleanPin = enteredPasscode.trim();
    if (!cleanPin || cleanPin !== selectedUser.pin) {
      setErrorMsg('PIN pengguna tidak sesuai.');
      return;
    }

    onSelectUser(selectedUser, null);
    onClose();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
    >
      <div
        onClick={e => e.stopPropagation()}
        className="bg-white rounded-lg border border-slate-200 shadow-xl max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden"
      >
        <div className="shrink-0 flex items-center justify-between px-5 py-3.5 bg-slate-900 text-white">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold">
              {focusAdmin ? 'Verifikasi Akses Admin (RBAC Aktif)' : 'Beralih Hak Akses Pengguna'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={e => void handleConfirm(e)}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4 text-xs"
        >
          <p className="text-slate-600">
            Kontrol hak akses (role) aktif. Pilih akun pegawai dan lakukan verifikasi untuk mengakses fitur sesuai kewenangan SMAN 9 Surabaya:
          </p>

          <div className="space-y-2">
            {users.map(u => {
              const isSelected = selectedUser.id === u.id;
              return (
                <button
                  type="button"
                  key={u.id}
                  onClick={() => {
                    setSelectedUser(u);
                    setErrorMsg(null);
                    setEnteredPasscode('');
                    setConfirmPasscode('');
                  }}
                  className={`w-full text-left p-3 border rounded-lg cursor-pointer transition-colors flex items-center justify-between ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50/60'
                      : 'border-slate-200 hover:bg-slate-50'
                  } ${!u.isActive ? 'opacity-60' : ''}`}
                >
                  <div>
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <span>{u.name}</span>
                      {u.role === 'admin_tu' && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 font-bold">
                          ADMIN
                        </span>
                      )}
                      {!u.isActive && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-semibold">
                          Nonaktif
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500">{u.jabatan}</div>
                    <div className="text-[10px] font-mono text-blue-700 font-semibold mt-0.5">
                      User: {u.username} · Peran: {u.role.toUpperCase()}
                      {u.nip ? ` · NIP. ${u.nip}` : ''}
                    </div>
                  </div>
                  {isSelected && (
                    <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {needsAdminSetup && (
            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-300 space-y-3">
              <div className="flex items-start gap-2 text-amber-950">
                <KeyRound className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <div>
                  <div className="font-bold">Pengaturan Awal Akses Admin (Sekali Saja)</div>
                  <p className="text-[11px] text-amber-900/90 mt-0.5">
                    Tetapkan username dan kata sandi Admin untuk mengunci akses peran Administrator. Kredensial disimpan dalam bentuk hash terenkripsi di server.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Username Admin:
                </label>
                <div className="relative">
                  <UserCheck className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    autoComplete="username"
                    value={setupUsername}
                    onChange={e => setSetupUsername(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 border border-amber-300 bg-white rounded font-mono text-xs focus:ring-1 focus:ring-amber-600"
                    placeholder="admin"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Kata Sandi Admin Baru (min. 6 karakter):
                </label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={enteredPasscode}
                    onChange={e => {
                      setEnteredPasscode(e.target.value);
                      setErrorMsg(null);
                    }}
                    className="w-full pl-8 pr-3 py-1.5 border border-amber-300 bg-white rounded font-mono text-xs focus:ring-1 focus:ring-amber-600"
                    placeholder="Masukkan kata sandi Admin"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Konfirmasi Kata Sandi Admin:
                </label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={confirmPasscode}
                    onChange={e => {
                      setConfirmPasscode(e.target.value);
                      setErrorMsg(null);
                    }}
                    className="w-full pl-8 pr-3 py-1.5 border border-amber-300 bg-white rounded font-mono text-xs focus:ring-1 focus:ring-amber-600"
                    placeholder="Ulangi kata sandi Admin"
                  />
                </div>
              </div>
            </div>
          )}

          {needsAdminVerify && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-slate-700 font-semibold">
                  Kata Sandi Admin ({roleStatus.adminUsername}):
                </label>
                <button
                  type="button"
                  onClick={() => setShowForgotHelp(v => !v)}
                  className="text-[11px] font-semibold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Lupa kata sandi?</span>
                </button>
              </div>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type={showPasscode ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={enteredPasscode}
                  onChange={e => {
                    setEnteredPasscode(e.target.value);
                    setErrorMsg(null);
                  }}
                  className="w-full pl-8 pr-9 py-1.5 border border-slate-300 rounded font-mono text-xs focus:ring-1 focus:ring-blue-500"
                  placeholder="Masukkan kata sandi Admin"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode(v => !v)}
                  className="p-1 text-slate-500 hover:text-slate-800 absolute right-2 top-1.5 rounded cursor-pointer"
                  aria-label={showPasscode ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  title={showPasscode ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                >
                  {showPasscode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>

              {showForgotHelp && (
                <div className="p-3 rounded-lg bg-sky-50 border border-sky-200 text-[11px] text-slate-700 space-y-1.5 leading-relaxed">
                  <div className="font-bold text-sky-950 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                    <span>Cara Mengatur Ulang Kata Sandi Admin</span>
                  </div>
                  <p>
                    Username Admin aktif saat ini:{' '}
                    <span className="font-mono font-bold text-sky-900 bg-white px-1.5 py-0.5 rounded border border-sky-200">
                      {roleStatus.adminUsername}
                    </span>
                  </p>
                  {roleStatus.source === 'env' ? (
                    <ol className="list-decimal list-inside space-y-1 text-slate-700">
                      <li>
                        Buka menu <strong>Settings → Secrets</strong> di panel proyek Anda.
                      </li>
                      <li>
                        Ubah nilai secret <code className="font-mono bg-white px-1 rounded border border-sky-200">ADMIN_ACCESS_PASSCODE</code> ke kata sandi baru (minimal 6 karakter).
                      </li>
                      <li>
                        Muat ulang aplikasi, lalu masuk kembali menggunakan kata sandi baru tersebut.
                      </li>
                    </ol>
                  ) : (
                    <p>
                      Kata sandi disimpan terenkripsi di server. Untuk mengatur ulang, pemilik server dapat menghapus berkas konfigurasi kredensial lokal (<code className="font-mono bg-white px-1 rounded border border-sky-200">.admin_role_auth.json</code>) lalu memulai ulang server agar formulir pengaturan awal Admin muncul kembali.
                    </p>
                  )}
                  <p className="text-[10.5px] text-slate-500">
                    Tips: Pastikan tidak ada spasi berlebih dan perhatikan huruf besar/kecil (gunakan ikon mata untuk memeriksa ketikan).
                  </p>
                </div>
              )}
            </div>
          )}

          {!isSelectedAdmin && selectedUser.id !== currentUser.id && (
            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                PIN Pengguna ({selectedUser.username}):
              </label>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="password"
                  autoComplete="off"
                  maxLength={12}
                  value={enteredPasscode}
                  onChange={e => {
                    setEnteredPasscode(e.target.value);
                    setErrorMsg(null);
                  }}
                  className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded text-center tracking-widest font-mono text-xs focus:ring-1 focus:ring-blue-500"
                  placeholder="Masukkan PIN akun"
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-medium flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isLoadingStatus}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white rounded font-bold shadow-xs cursor-pointer"
            >
              {isSubmitting
                ? 'Memverifikasi...'
                : needsAdminSetup
                  ? 'Aktifkan & Masuk Admin'
                  : `Masuk Sesi ${selectedUser.name.split(' ')[0]}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
