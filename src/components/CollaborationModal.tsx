import React, { useEffect, useState } from 'react';
import {
  Users,
  X,
  RefreshCw,
  GitMerge,
  Copy,
  Check,
  UserPlus,
  Trash2,
  ShieldCheck,
  LogIn,
  Layers,
  Laptop,
  ArrowRightLeft,
  AlertCircle,
  CheckCircle2,
  Cloud
} from 'lucide-react';
import {
  repositorySyncEngine,
  type RepositorySyncStatus
} from '../services/repositorySyncService';

interface CollaborationModalProps {
  isOpen: boolean;
  onClose: () => void;
  repoStatus: RepositorySyncStatus;
  onSignInGoogle: () => void;
  onDataMerged: () => void;
  schoolNameDefault?: string;
}

const TAB_LABELS: Record<string, string> = {
  dashboard: 'Dashboard Utama',
  'surat-masuk': 'Surat Masuk',
  'surat-keluar': 'Surat Keluar',
  'buku-agenda': 'Buku Agenda',
  'pelayanan-surat': 'Pelayanan & Tiket Surat',
  'survei-layanan-tu': 'Survei & Saran TU',
  'scanner-dokumen-hd': 'Scanner Dokumen HD (AI)',
  'google-drive': 'Google Drive Cloud',
  siswa: 'Data Siswa',
  guru: 'Data Guru',
  tendik: 'Data Tendik',
  'kehadiran-pegawai': 'Presensi GTK',
  'kehadiran-siswa': 'Presensi & BK Siswa',
  'presensi-realtime-geo': 'E-Presensi Realtime',
  'program-kerja-tu': 'Program Kerja TU',
  'kalender-terpadu': 'Kalender Terpadu',
  'skp-pegawai': 'SKP Pegawai',
  'pkb-guru': 'PKB Guru',
  'administrasi-rapat': 'Administrasi Rapat',
  'rekaman-analisa-ai': 'Rekaman & Analisa AI',
  'cuti-sk': 'Cuti & SK',
  'kontrak-kerja': 'Kontrak Kerja',
  'pensiun-skpp': 'Pensiun & SKPP',
  'backup-restore': 'Repositori & Cadangan',
  'audit-logs': 'Log Aktivitas'
};

const formatRelative = (lastSeenMs: number): string => {
  const diffSec = Math.max(0, Math.floor((Date.now() - lastSeenMs) / 1000));
  if (diffSec < 15) return 'Baru saja';
  if (diffSec < 60) return `${diffSec} dtk lalu`;
  const diffMin = Math.floor(diffSec / 60);
  return `${diffMin} mnt lalu`;
};

const getInitials = (name: string): string => {
  const parts = String(name || 'OP')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'OP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

export const CollaborationModal: React.FC<CollaborationModalProps> = ({
  isOpen,
  onClose,
  repoStatus,
  onSignInGoogle,
  onDataMerged,
  schoolNameDefault = 'SMA Negeri 9 Surabaya'
}) => {
  const [activeTab, setActiveTab] = useState<'active' | 'workspace'>('active');
  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Create Workspace form
  const [newWsName, setNewWsName] = useState(schoolNameDefault);
  const [newWsMaxMembers, setNewWsMaxMembers] = useState(10);

  // Join Workspace form
  const [joinCode, setJoinCode] = useState('');

  // Invite form
  const [inviteEmail, setInviteEmail] = useState('');

  useEffect(() => {
    if (isOpen && repoStatus.cloudConnected && repoStatus.collaborationMode === 'workspace') {
      void repositorySyncEngine.loadWorkspaceDetails();
    }
    if (isOpen) {
      setFeedback(null);
    }
  }, [isOpen, repoStatus.cloudConnected, repoStatus.collaborationMode]);

  if (!isOpen) return null;

  const isWorkspace = repoStatus.collaborationMode === 'workspace' && Boolean(repoStatus.activeWorkspaceId);
  const isOwner = repoStatus.activeWorkspaceRole === 'owner';

  const handleSyncMergeNow = async () => {
    setIsBusy(true);
    setFeedback(null);
    try {
      await repositorySyncEngine.saveAllToRepositoryNow();
      const pullRes = await repositorySyncEngine.pullFromCloudNow();
      onDataMerged();
      setFeedback({
        text: `Sinkronisasi 3-Way Merge selesai (${pullRes.totalRecords} data terpadu${
          pullRes.conflictsMerged ? `, ${pullRes.conflictsMerged} konflik digabung otomatis` : ''
        }).`
      });
    } catch (err: any) {
      setFeedback({
        text: err?.message || 'Gagal menjalankan sinkronisasi paralel.',
        isError: true
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await repositorySyncEngine.createSharedWorkspace(newWsName, newWsMaxMembers);
      onDataMerged();
      setFeedback({
        text: `Ruang kerja "${res.schoolName}" siap dipakai! Bagikan kode ${res.workspaceId} ke rekan tim setelah mengundang email Google mereka.`
      });
    } catch (err: any) {
      setFeedback({
        text: err?.message || 'Gagal membuat ruang kerja bersama.',
        isError: true
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleJoinWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await repositorySyncEngine.joinWorkspaceByCode(joinCode);
      setJoinCode('');
      onDataMerged();
      setFeedback({
        text: `Berhasil bergabung ke ruang kerja "${res.schoolName}". Seluruh data kini terpadu secara paralel!`
      });
    } catch (err: any) {
      setFeedback({
        text: err?.message || 'Gagal bergabung ke ruang kerja.',
        isError: true
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await repositorySyncEngine.inviteWorkspaceMember(inviteEmail);
      setInviteEmail('');
      setFeedback({
        text: `Undangan terkirim untuk ${res.email}. Berikan Kode Ruang Kerja "${repoStatus.activeWorkspaceId}" kepada rekan tersebut.`
      });
    } catch (err: any) {
      setFeedback({
        text: err?.message || 'Gagal mengirim undangan.',
        isError: true
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleRemoveMember = async (memberUid: string) => {
    setIsBusy(true);
    setFeedback(null);
    try {
      await repositorySyncEngine.removeWorkspaceMember(memberUid);
      setFeedback({ text: 'Anggota berhasil dihapus dari ruang kerja.' });
    } catch (err: any) {
      setFeedback({ text: err?.message || 'Gagal menghapus anggota.', isError: true });
    } finally {
      setIsBusy(false);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    setIsBusy(true);
    setFeedback(null);
    try {
      await repositorySyncEngine.revokeWorkspaceInvite(inviteId);
      setFeedback({ text: 'Undangan dibatalkan.' });
    } catch (err: any) {
      setFeedback({ text: err?.message || 'Gagal membatalkan undangan.', isError: true });
    } finally {
      setIsBusy(false);
    }
  };

  const handleSwitchPersonal = async () => {
    setIsBusy(true);
    setFeedback(null);
    try {
      await repositorySyncEngine.switchToPersonalRepository();
      onDataMerged();
      setFeedback({
        text: 'Kembali ke mode Akun Google Pribadi (tetap mendukung hingga 10 perangkat paralel).'
      });
    } catch (err: any) {
      setFeedback({ text: err?.message || 'Gagal beralih mode.', isError: true });
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopyCode = async () => {
    if (!repoStatus.activeWorkspaceId) return;
    try {
      await navigator.clipboard.writeText(repoStatus.activeWorkspaceId);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-3 md:p-4 no-print print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Kolaborasi Paralel Multi-Pengguna"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-gradient-to-br from-white/95 via-sky-50/95 to-cyan-50/90 border border-sky-200/80 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-sky-600 via-cyan-600 to-teal-600 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base md:text-lg font-bold tracking-tight truncate">
                Kolaborasi Terpadu 10+ Pengguna
              </h2>
              <p className="text-[11px] text-sky-100 truncate">
                Sinkronisasi paralel anti-timpa (3-Way Merge + Transaksi Cloud)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors shrink-0 cursor-pointer"
            aria-label="Tutup panel kolaborasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 pt-3 pb-2 bg-sky-50/80 border-b border-sky-200/70 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('active')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'active'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'bg-white text-slate-700 border border-sky-200 hover:bg-sky-100'
            }`}
          >
            <GitMerge className="w-3.5 h-3.5" />
            <span>Tim Aktif ({repoStatus.activeCollaborators.length || (repoStatus.cloudConnected ? 1 : 0)})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('workspace')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'workspace'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'bg-white text-slate-700 border border-sky-200 hover:bg-teal-50'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Ruang Kerja Bersama</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-sm text-slate-800">
          {!repoStatus.cloudConnected && (
            <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Cloud className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-amber-900">Masuk Google untuk Mode Paralel</p>
                  <p className="text-xs text-amber-800 mt-0.5">
                    Sinkronisasi antar tab di browser ini sudah aktif. Masuk akun Google agar 10 komputer/HP bekerja bersama secara real-time tanpa saling menimpa.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onSignInGoogle}
                className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Masuk Google</span>
              </button>
            </div>
          )}

          {feedback && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-start gap-2 border ${
                feedback.isError
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              {feedback.isError ? (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {activeTab === 'active' && (
            <div className="space-y-4">
              {/* Parallel Status Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl bg-white/90 border border-sky-200/80 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Mode Aktif
                  </div>
                  <div className="text-xs font-bold text-sky-800 mt-1 truncate">
                    {isWorkspace ? 'Ruang Bersama' : 'Akun Kolektif'}
                  </div>
                </div>
                <div className="rounded-xl bg-white/90 border border-sky-200/80 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Revisi Cloud
                  </div>
                  <div className="text-sm font-bold text-teal-700 mt-0.5 font-mono">
                    r#{repoStatus.cloudRevision}
                  </div>
                </div>
                <div className="rounded-xl bg-white/90 border border-sky-200/80 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Auto-Merge
                  </div>
                  <div className="text-sm font-bold text-emerald-700 mt-0.5 font-mono">
                    {repoStatus.totalAutoMergedRecords}
                  </div>
                </div>
                <div className="rounded-xl bg-white/90 border border-sky-200/80 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Total Data
                  </div>
                  <div className="text-sm font-bold text-slate-800 mt-0.5 font-mono">
                    {repoStatus.totalOperationalRecords}
                  </div>
                </div>
              </div>

              {repoStatus.lastMergeNotice && (
                <div className="rounded-xl bg-cyan-50/90 border border-cyan-200 px-3.5 py-2 text-xs text-cyan-900 flex items-center gap-2">
                  <GitMerge className="w-3.5 h-3.5 text-cyan-700 shrink-0" />
                  <span>{repoStatus.lastMergeNotice}</span>
                </div>
              )}

              {/* Sync Action */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/90 border border-sky-200/80 p-3.5">
                <div className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-800 block">
                    Perlindungan Anti-Timpa Aktif
                  </span>
                  Setiap perubahan dikirim melalui transaksi atomik & digabung per baris data.
                </div>
                <button
                  type="button"
                  disabled={!repoStatus.cloudConnected || isBusy}
                  onClick={() => void handleSyncMergeNow()}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                  <span>Sinkron & Gabungkan</span>
                </button>
              </div>

              {/* Active Collaborators List */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                  Operator & Perangkat Sedang Aktif
                </h3>
                {repoStatus.activeCollaborators.length === 0 ? (
                  <div className="rounded-xl bg-white/80 border border-dashed border-sky-200 p-4 text-center text-xs text-slate-500">
                    {repoStatus.cloudConnected
                      ? 'Menunggu sinyal kehadiran aktif dari perangkat lain...'
                      : 'Masuk Google untuk memantau daftar 10 operator yang sedang online.'}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {repoStatus.activeCollaborators.map(col => (
                      <div
                        key={col.sessionId}
                        className="rounded-xl bg-white/95 border border-sky-200/80 px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-sky-500 to-teal-500 text-white text-xs font-bold flex items-center justify-center shrink-0">
                            {getInitials(col.appUserName)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-bold text-slate-900 truncate">
                                {col.appUserName}
                              </span>
                              {col.isCurrentSession && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                                  Anda
                                </span>
                              )}
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-100 text-sky-800">
                                {col.appRole}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5 truncate">
                              <span className="flex items-center gap-1">
                                <Laptop className="w-3 h-3" />
                                {col.deviceLabel}
                              </span>
                              <span>•</span>
                              <span className="truncate">
                                {TAB_LABELS[col.activeTab] || col.activeTab}
                              </span>
                            </div>
                          </div>
                        </div>
                        <span className="text-[10px] font-medium text-emerald-700 shrink-0">
                          {formatRelative(col.lastSeenMs)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-sky-50 border border-sky-200 p-3 text-xs text-sky-900 leading-relaxed">
                <strong>Info Praktis:</strong> Bila 10 komputer/HP login memakai{' '}
                <strong>1 akun Google sekolah yang sama</strong>, seluruh perangkat sudah otomatis
                saling terhubung &amp; anti-timpa. Jika staf memakai{' '}
                <strong>10 akun Google pribadi berbeda</strong>, gunakan tab{' '}
                <strong>Ruang Kerja Bersama</strong> untuk menyatukan akses.
              </div>
            </div>
          )}

          {activeTab === 'workspace' && (
            <div className="space-y-4">
              {!isWorkspace ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Create Collective Workspace */}
                  <form
                    onSubmit={e => void handleCreateWorkspace(e)}
                    className="rounded-xl bg-white/95 border border-teal-200 p-4 space-y-3"
                  >
                    <div className="flex items-center gap-2 text-teal-800 font-bold text-sm">
                      <Layers className="w-4 h-4" />
                      <span>Buat Ruang Kerja Bersama</span>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Untuk menyatukan 10+ akun Google berbeda ke satu database sekolah terpadu.
                    </p>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Nama Ruang Kerja / Sekolah
                      </label>
                      <input
                        type="text"
                        value={newWsName}
                        onChange={e => setNewWsName(e.target.value)}
                        required
                        className="w-full px-3 py-2 rounded-lg text-xs border border-sky-200 bg-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                        placeholder="SMA Negeri 9 Surabaya"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Kuota Akun Paralel
                      </label>
                      <select
                        value={newWsMaxMembers}
                        onChange={e => setNewWsMaxMembers(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg text-xs border border-sky-200 bg-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                      >
                        <option value={10}>10 Akun Google (Standar Tim TU)</option>
                        <option value={20}>20 Akun Google</option>
                        <option value={50}>50 Akun Google</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={!repoStatus.cloudConnected || isBusy}
                      className="w-full py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      Aktifkan Ruang Kerja Bersama
                    </button>
                  </form>

                  {/* Join Collective Workspace */}
                  <form
                    onSubmit={e => void handleJoinWorkspace(e)}
                    className="rounded-xl bg-white/95 border border-sky-200 p-4 space-y-3"
                  >
                    <div className="flex items-center gap-2 text-sky-800 font-bold text-sm">
                      <UserPlus className="w-4 h-4" />
                      <span>Gabung via Kode Ruang Kerja</span>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Jika Admin telah mengundang email Google Anda, masukkan Kode Ruang Kerja di bawah ini.
                    </p>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Kode Ruang Kerja
                      </label>
                      <input
                        type="text"
                        value={joinCode}
                        onChange={e => setJoinCode(e.target.value)}
                        required
                        className="w-full px-3 py-2 rounded-lg text-xs font-mono border border-sky-200 bg-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                        placeholder="contoh: sman9-a1b2c3d4"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={!repoStatus.cloudConnected || isBusy}
                      className="w-full py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      Gabung ke Database Bersama
                    </button>
                  </form>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Active Workspace Info */}
                  <div className="rounded-xl bg-gradient-to-r from-teal-50 to-sky-50 border border-teal-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-teal-700">
                        Ruang Kerja Kolektif Aktif ({repoStatus.workspaceMembers.length}/{repoStatus.activeWorkspaceMaxMembers} akun)
                      </div>
                      <div className="text-base font-bold text-slate-900 mt-0.5">
                        {repoStatus.activeWorkspaceName || schoolNameDefault}
                      </div>
                      <div className="flex items-center gap-2 mt-1.5">
                        <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-white border border-teal-300 text-teal-800">
                          {repoStatus.activeWorkspaceId}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyCode()}
                          className="px-2.5 py-1 rounded-lg bg-white hover:bg-teal-100 border border-teal-200 text-teal-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          {copiedCode ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span>Tersalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Salin Kode</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSwitchPersonal()}
                      className="px-3 py-2 rounded-xl bg-white hover:bg-amber-50 border border-amber-300 text-amber-800 text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      <span>Kembali ke Pribadi</span>
                    </button>
                  </div>

                  {/* Invite Member (Owner Only) */}
                  {isOwner && (
                    <form
                      onSubmit={e => void handleInviteMember(e)}
                      className="rounded-xl bg-white/95 border border-sky-200 p-4 space-y-2.5"
                    >
                      <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <UserPlus className="w-4 h-4 text-sky-600" />
                        <span>Undang Akun Google Rekan Tim</span>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="email"
                          value={inviteEmail}
                          onChange={e => setInviteEmail(e.target.value)}
                          required
                          placeholder="nama.staf@gmail.com"
                          className="flex-1 px-3 py-2 rounded-lg text-xs border border-sky-200 bg-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                        />
                        <button
                          type="submit"
                          disabled={isBusy}
                          className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shrink-0"
                        >
                          Kirim Undangan
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Members List */}
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                      Daftar Anggota Ruang Kerja
                    </h4>
                    <div className="space-y-2">
                      {repoStatus.workspaceMembers.map(member => (
                        <div
                          key={member.uid}
                          className="rounded-xl bg-white/95 border border-sky-200/80 px-3.5 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-teal-100 text-teal-800 text-xs font-bold flex items-center justify-center shrink-0">
                              {getInitials(member.displayName)}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 truncate">
                                {member.displayName}
                              </div>
                              <div className="text-[10px] text-slate-500 flex items-center gap-1">
                                <ShieldCheck className="w-3 h-3 text-teal-600" />
                                <span>{member.role === 'owner' ? 'Pemilik' : 'Editor Kolektif'}</span>
                              </div>
                            </div>
                          </div>
                          {isOwner && member.role !== 'owner' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleRemoveMember(member.uid)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Hapus anggota"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Invites List (Owner Only) */}
                  {isOwner && repoStatus.pendingInvites.length > 0 && (
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                        Status Undangan Email
                      </h4>
                      <div className="space-y-1.5">
                        {repoStatus.pendingInvites.map(inv => (
                          <div
                            key={inv.inviteId}
                            className="rounded-lg bg-white/90 border border-slate-200 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="truncate font-medium text-slate-800">
                              {inv.invitedEmail}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                                  inv.status === 'pending'
                                    ? 'bg-amber-100 text-amber-800'
                                    : inv.status === 'accepted'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-slate-200 text-slate-600'
                                }`}
                              >
                                {inv.status === 'pending'
                                  ? 'Menunggu'
                                  : inv.status === 'accepted'
                                  ? 'Bergabung'
                                  : 'Dibatalkan'}
                              </span>
                              {inv.status === 'pending' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleRevokeInvite(inv.inviteId)}
                                  className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                                >
                                  Batal
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
