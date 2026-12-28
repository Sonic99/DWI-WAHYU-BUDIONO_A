import React, { useState, useRef, useEffect } from 'react';
import { SchoolProfile, User, BackupRecord } from '../types';
import { 
  downloadLocalBackup, 
  sendBackupToEmail, 
  restoreDatabaseFromJson, 
  exportToCSV, 
  resetToInitialDemoData,
  getDatabaseDummyInventory,
  purgeBuiltInDummyDataOnly,
  clearDatabaseModules,
  PurgableDatabaseModule
} from '../services/storageService';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import {
  repositorySyncEngine,
  type CloudActivityLogItem,
  type CloudModuleSummaryItem,
  type CloudPresensiArchiveSummaryItem,
  type CloudVaultCounts,
  type ModuleGroupType,
  type RepositorySyncStatus
} from '../services/repositorySyncService';
import { DevicePairingPanel } from './DevicePairingPanel';
import { 
  Database, 
  HardDriveDownload, 
  Mail, 
  UploadCloud, 
  FileCheck, 
  AlertTriangle, 
  Clock, 
  RefreshCw, 
  ShieldCheck, 
  CheckCircle2,
  FileSpreadsheet,
  Send,
  HelpCircle,
  Trash2,
  Eraser,
  X,
  Save,
  Cloud,
  LogIn,
  LogOut,
  HardDrive
} from 'lucide-react';

interface BackupRestoreViewProps {
  schoolProfile: SchoolProfile;
  currentUser: User;
  backupHistory: BackupRecord[];
  onRefreshData: () => void;
  onUpdateSchoolProfile: (profile: SchoolProfile) => void;
  repoStatus?: RepositorySyncStatus;
  repoScrollTrigger?: number;
  onSaveAllToRepository?: () => Promise<{
    checksum: string;
    totalRecords: number;
    cloudSynced: boolean;
    backupUpdated: boolean;
    savedAt: string;
  }>;
  onPullFromCloud?: () => Promise<{
    restoredModules: number;
    totalRecords: number;
    isClearedZero: boolean;
  }>;
  onClearAllDataToZero?: () => Promise<{
    clearedCount: number;
    cloudCleared: boolean;
  }>;
  onSignInGoogle?: () => Promise<void>;
  onSignOutGoogle?: () => Promise<void>;
  onOpenReviewCleanup?: () => void;
}

export const BackupRestoreView: React.FC<BackupRestoreViewProps> = ({
  schoolProfile,
  currentUser,
  backupHistory,
  onRefreshData,
  onUpdateSchoolProfile,
  repoStatus: externalRepoStatus,
  repoScrollTrigger = 0,
  onSaveAllToRepository,
  onPullFromCloud,
  onClearAllDataToZero,
  onSignInGoogle,
  onSignOutGoogle,
  onOpenReviewCleanup
}) => {
  const [fallbackRepoStatus, setFallbackRepoStatus] = useState<RepositorySyncStatus>(() =>
    repositorySyncEngine.getStatus()
  );
  useEffect(() => {
    if (externalRepoStatus) return;
    return repositorySyncEngine.subscribe(setFallbackRepoStatus);
  }, [externalRepoStatus]);

  const repoStatus = externalRepoStatus || fallbackRepoStatus;
  const repoSectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (repoScrollTrigger > 0) {
      repoSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [repoScrollTrigger]);

  const [isSavingRepo, setIsSavingRepo] = useState(false);
  const [isPullingCloud, setIsPullingCloud] = useState(false);
  const [isClearingZero, setIsClearingZero] = useState(false);
  const [confirmClearZero, setConfirmClearZero] = useState(false);
  const [repoActionMessage, setRepoActionMessage] = useState<{
    text: string;
    isError?: boolean;
  } | null>(null);

  // On-demand Paginated Cloud Inspector State (avoids unnecessary upfront Firestore reads)
  const [isCloudInspectorOpen, setIsCloudInspectorOpen] = useState(false);
  const [cloudCounts, setCloudCounts] = useState<CloudVaultCounts | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'archives' | 'logs' | 'modules'>('archives');
  const [archiveYearFilter, setArchiveYearFilter] = useState<number | 'ALL'>('ALL');
  const [moduleGroupFilter, setModuleGroupFilter] = useState<ModuleGroupType | 'ALL'>('ALL');
  const [cloudArchives, setCloudArchives] = useState<CloudPresensiArchiveSummaryItem[]>([]);
  const [archiveCursor, setArchiveCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [archiveHasMore, setArchiveHasMore] = useState(false);
  const [cloudLogs, setCloudLogs] = useState<CloudActivityLogItem[]>([]);
  const [logCursor, setLogCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [logHasMore, setLogHasMore] = useState(false);
  const [cloudModules, setCloudModules] = useState<CloudModuleSummaryItem[]>([]);
  const [moduleCursor, setModuleCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [moduleHasMore, setModuleHasMore] = useState(false);
  const [isLoadingCloudPage, setIsLoadingCloudPage] = useState(false);
  const [confirmRestorePending, setConfirmRestorePending] = useState(false);
  const [emailTarget, setEmailTarget] = useState(schoolProfile.emailBackupDefault || 'smanixsurabaya@gmail.com');
  const [backupNote, setBackupNote] = useState('');
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [emailStatusMessage, setEmailStatusMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  // Restore State
  const [restoreMode, setRestoreMode] = useState<'replace' | 'merge'>('merge');
  const [selectedJsonFile, setSelectedJsonFile] = useState<File | null>(null);
  const [restorePreview, setRestorePreview] = useState<{ masuk: number; keluar: number; valid: boolean } | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreStatusMessage, setRestoreStatusMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  // Database Originality: Kosongkan Data & Hapus Data Dummy
  const [inventoryRev, setInventoryRev] = useState(0);
  const [selectedCleanModules, setSelectedCleanModules] = useState<PurgableDatabaseModule[]>([
    'siswa',
    'guru',
    'tendik',
    'surat_masuk',
    'surat_keluar',
    'presensi',
    'skp',
    'panitia',
    'backup',
    'audit'
  ]);
  const [confirmDatabaseAction, setConfirmDatabaseAction] = useState<
    'purge_dummy' | 'empty_selected' | 'reset_demo' | null
  >(null);
  const [cleanStatusMessage, setCleanStatusMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cleanSectionRef = useRef<HTMLDivElement>(null);

  const dummyInventory = React.useMemo(
    () => getDatabaseDummyInventory(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [inventoryRev, backupHistory.length]
  );

  const moduleRows: {
    key: PurgableDatabaseModule;
    label: string;
    total: number;
    dummy: number;
    hint: string;
  }[] = [
    { key: 'siswa', label: 'Master Data Siswa', total: dummyInventory.siswaTotal, dummy: dummyInventory.siswaDummy, hint: 'Data peserta didik Dapodik' },
    { key: 'guru', label: 'Master Data Guru', total: dummyInventory.guruTotal, dummy: dummyInventory.guruDummy, hint: 'Data GTK pendidik' },
    { key: 'tendik', label: 'Master Data Tendik', total: dummyInventory.tendikTotal, dummy: dummyInventory.tendikDummy, hint: 'Data tenaga kependidikan' },
    { key: 'surat_masuk', label: 'Surat Masuk & Disposisi', total: dummyInventory.suratMasukTotal, dummy: dummyInventory.suratMasukDummy, hint: 'Agenda surat masuk' },
    { key: 'surat_keluar', label: 'Surat Keluar & Draf', total: dummyInventory.suratKeluarTotal, dummy: dummyInventory.suratKeluarDummy, hint: 'Agenda surat keluar' },
    { key: 'presensi', label: 'Presensi Guru & Tendik', total: dummyInventory.presensiDatesTotal, dummy: dummyInventory.presensiDatesTotal, hint: `${dummyInventory.presensiEmployeesTotal} GTK aktif (Arsip bulanan tetap aman)` },
    { key: 'skp', label: 'SKP & Bukti Dukung', total: dummyInventory.skpTotal, dummy: dummyInventory.skpDummy, hint: 'Dokumen SKP pegawai' },
    { key: 'panitia', label: 'Panitia & Pengawas Ujian', total: dummyInventory.panitiaTotal, dummy: dummyInventory.panitiaDummy, hint: 'Daftar panitia & pengawas' },
    { key: 'backup', label: 'Riwayat Log Backup', total: dummyInventory.backupTotal, dummy: dummyInventory.backupDummy, hint: 'Daftar riwayat cadangan awal' },
    { key: 'audit', label: 'Log Audit Aktivitas', total: dummyInventory.auditTotal, dummy: dummyInventory.auditDummy, hint: 'Catatan aktivitas contoh awal' }
  ];

  const totalDummyDetected =
    dummyInventory.siswaDummy +
    dummyInventory.guruDummy +
    dummyInventory.tendikDummy +
    dummyInventory.suratMasukDummy +
    dummyInventory.suratKeluarDummy +
    dummyInventory.skpDummy +
    dummyInventory.panitiaDummy +
    dummyInventory.backupDummy +
    dummyInventory.auditDummy;

  const toggleCleanModule = (mod: PurgableDatabaseModule) => {
    setSelectedCleanModules(prev =>
      prev.includes(mod) ? prev.filter(m => m !== mod) : [...prev, mod]
    );
  };

  const handleRepoSaveAllNow = async () => {
    setIsSavingRepo(true);
    setRepoActionMessage(null);
    try {
      const res = onSaveAllToRepository
        ? await onSaveAllToRepository()
        : await repositorySyncEngine.saveAllToRepositoryNow();
      setInventoryRev(v => v + 1);
      setRepoActionMessage({
        text: res.backupUpdated
          ? `Seluruh data (${res.totalRecords} entri) tersimpan ke repositori internal (1× backup penuh diperbarui)${res.cloudSynced ? ' & tersinkron ke Cloud PC/HP.' : '.'}`
          : `Seluruh data (${res.totalRecords} entri) sudah identik di repositori internal — tidak membuat duplikasi backup${res.cloudSynced ? ' & sinkron ke Cloud PC/HP.' : '.'}`,
        isError: false
      });
    } catch (err: any) {
      setRepoActionMessage({
        text: err?.message || 'Gagal menyimpan data keseluruhan ke repositori.',
        isError: true
      });
    } finally {
      setIsSavingRepo(false);
    }
  };

  const handleRepoPullCloudNow = async () => {
    setIsPullingCloud(true);
    setRepoActionMessage(null);
    try {
      const res = onPullFromCloud
        ? await onPullFromCloud()
        : await repositorySyncEngine.pullFromCloudNow();
      setInventoryRev(v => v + 1);
      onRefreshData();
      setRepoActionMessage({
        text: res.isClearedZero
          ? 'Data dari repositori Cloud berada dalam kondisi kosong (0 entri).'
          : `Berhasil memulihkan ${res.restoredModules} modul (${res.totalRecords} entri) dari repositori Cloud ke perangkat ini.`,
        isError: false
      });
    } catch (err: any) {
      setRepoActionMessage({
        text: err?.message || 'Gagal menarik data dari repositori Cloud.',
        isError: true
      });
    } finally {
      setIsPullingCloud(false);
    }
  };

  const handleRepoClearZeroNow = async () => {
    setIsClearingZero(true);
    setRepoActionMessage(null);
    try {
      const res = onClearAllDataToZero
        ? await onClearAllDataToZero()
        : await repositorySyncEngine.clearAllDataToZeroEverywhere();
      setConfirmClearZero(false);
      setInventoryRev(v => v + 1);
      onRefreshData();
      setRepoActionMessage({
        text: `Seluruh data operasional (${res.clearedCount} entri) dikosongkan menjadi 0 secara lokal, repositori internal${res.cloudCleared ? ', dan repositori Cloud PC/HP' : ''}.`,
        isError: false
      });
    } catch (err: any) {
      setRepoActionMessage({
        text: err?.message || 'Gagal mengosongkan database ke angka nol.',
        isError: true
      });
    } finally {
      setIsClearingZero(false);
    }
  };

  const loadCloudCountsAndPage = async (
    tab: 'archives' | 'logs' | 'modules',
    append = false,
    yearOverride?: number | 'ALL',
    groupOverride?: ModuleGroupType | 'ALL'
  ) => {
    setIsLoadingCloudPage(true);
    try {
      if (!append) {
        const counts = await repositorySyncEngine.fetchCloudVaultCounts();
        setCloudCounts(counts);
      }
      if (tab === 'archives') {
        const res = await repositorySyncEngine.fetchCloudPresensiArchivesPage({
          year: yearOverride !== undefined ? yearOverride : archiveYearFilter,
          pageSize: 6,
          cursor: append ? archiveCursor : null
        });
        setCloudArchives(prev => (append ? [...prev, ...res.items] : res.items));
        setArchiveCursor(res.cursor);
        setArchiveHasMore(res.hasMore);
      } else if (tab === 'logs') {
        const res = await repositorySyncEngine.fetchCloudActivityLogsPage({
          pageSize: 10,
          cursor: append ? logCursor : null
        });
        setCloudLogs(prev => (append ? [...prev, ...res.items] : res.items));
        setLogCursor(res.cursor);
        setLogHasMore(res.hasMore);
      } else {
        const res = await repositorySyncEngine.fetchCloudModulesPage({
          moduleGroup: groupOverride !== undefined ? groupOverride : moduleGroupFilter,
          pageSize: 8,
          cursor: append ? moduleCursor : null
        });
        setCloudModules(prev => (append ? [...prev, ...res.items] : res.items));
        setModuleCursor(res.cursor);
        setModuleHasMore(res.hasMore);
      }
    } catch (err: any) {
      setRepoActionMessage({
        text: err?.message || 'Gagal memuat halaman data cloud.',
        isError: true
      });
    } finally {
      setIsLoadingCloudPage(false);
    }
  };

  const executeCleanDatabaseAction = async () => {
    if (!confirmDatabaseAction) return;
    if (confirmDatabaseAction === 'purge_dummy') {
      const res = purgeBuiltInDummyDataOnly(selectedCleanModules);
      setCleanStatusMessage({
        text:
          res.totalRemoved > 0
            ? `Berhasil menghapus ${res.totalRemoved} entri data dummy bawaan pada ${selectedCleanModules.length} modul terpilih. Seluruh data asli/impor sekolah tetap terjaga.`
            : 'Tidak ada data dummy bawaan tersisa pada modul terpilih. Seluruh database Anda sudah bersih dan original.',
        isError: false
      });
    } else if (confirmDatabaseAction === 'empty_selected') {
      const res = clearDatabaseModules(selectedCleanModules);
      setCleanStatusMessage({
        text: `Berhasil mengosongkan ${selectedCleanModules.length} modul database (${res.totalCleared} entri dihapus). Profil sekolah dan akun login tetap aman untuk memulai database murni.`,
        isError: false
      });
    } else if (confirmDatabaseAction === 'reset_demo') {
      resetToInitialDemoData();
      setCleanStatusMessage({
        text: 'Sistem berhasil dikembalikan ke data bawaan contoh/demo SMAN 9 Surabaya.',
        isError: false
      });
    }
    setConfirmDatabaseAction(null);
    setInventoryRev(v => v + 1);
    onRefreshData();
    try {
      if (onSaveAllToRepository) {
        await onSaveAllToRepository();
      } else {
        await repositorySyncEngine.saveAllToRepositoryNow();
      }
    } catch {
      // background 0.25s autosave handles fallback cleanly
    }
  };

  // Handle Local Backup Download
  const handleDownloadLocal = () => {
    try {
      const res = downloadLocalBackup();
      setEmailStatusMessage({
        text: `Berkas cadangan lokal berhasil diunduh: ${res.fileName} (${res.size}). Simpan berkas ini di penyimpanan aman/hard drive TU.`,
        isError: false
      });
      onRefreshData();
    } catch (e: any) {
      setEmailStatusMessage({ text: `Gagal mengunduh backup: ${e.message}`, isError: true });
    }
  };

  // Handle Send Backup to Email
  const handleSendEmailBackup = async () => {
    if (!emailTarget.trim()) {
      setEmailStatusMessage({
        text: 'Masukkan alamat email tujuan backup terlebih dahulu.',
        isError: true
      });
      return;
    }

    setIsSendingEmail(true);
    setEmailStatusMessage(null);

    try {
      const result = await sendBackupToEmail(emailTarget.trim(), backupNote.trim());
      if (result.success) {
        setEmailStatusMessage({
          text: `Pencadangan database berhasil dikirimkan ke surel ${emailTarget}. Salinan arsip terenkripsi tercatat dalam riwayat backup.`,
          isError: false
        });
        setBackupNote('');
        onRefreshData();
      }
    } catch (error: any) {
      setEmailStatusMessage({
        text: `Gagal mengirim cadangan ke email: ${error.message || 'Terjadi kesalahan transmisi.'}`,
        isError: true
      });
    } finally {
      setIsSendingEmail(false);
    }
  };

  // Handle File Selection for Restore
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedJsonFile(file);
    setRestoreStatusMessage(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);
        if (parsed.suratMasuk && parsed.suratKeluar) {
          setRestorePreview({
            masuk: parsed.suratMasuk.length,
            keluar: parsed.suratKeluar.length,
            valid: true
          });
        } else {
          setRestorePreview({ masuk: 0, keluar: 0, valid: false });
          setRestoreStatusMessage({
            text: 'Berkas JSON tidak memiliki struktur database SIP-TU yang valid.',
            isError: true
          });
        }
      } catch (err) {
        setRestorePreview({ masuk: 0, keluar: 0, valid: false });
        setRestoreStatusMessage({
          text: 'Format berkas JSON tidak dapat diuraikan / korup.',
          isError: true
        });
      }
    };
    reader.readAsText(file);
  };

  // Execute Restore (with inline confirmation, no native window.confirm)
  const handleExecuteRestore = () => {
    if (!selectedJsonFile) return;

    setIsRestoring(true);
    setConfirmRestorePending(false);
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const res = restoreDatabaseFromJson(content, restoreMode);
        if (res.success) {
          setRestoreStatusMessage({ text: res.message, isError: false });
          setSelectedJsonFile(null);
          setRestorePreview(null);
          if (fileInputRef.current) fileInputRef.current.value = '';
          onRefreshData();
          void (onSaveAllToRepository ? onSaveAllToRepository() : repositorySyncEngine.saveAllToRepositoryNow());
        } else {
          setRestoreStatusMessage({ text: res.message, isError: true });
        }
      } catch (err: any) {
        setRestoreStatusMessage({ text: `Kesalahan saat pemulihan: ${err.message}`, isError: true });
      } finally {
        setIsRestoring(false);
      }
    };
    reader.readAsText(selectedJsonFile);
  };

  const formattedSavedTime = repoStatus.lastSavedAt
    ? new Date(repoStatus.lastSavedAt).toLocaleString('id-ID', {
        dateStyle: 'medium',
        timeStyle: 'medium'
      })
    : 'Belum ada penyimpanan';

  return (
    <div className="space-y-6">
      {/* Section Top 0: Kode Penyandingan Lintas Perangkat (HP <-> Laptop/Komputer) */}
      <DevicePairingPanel
        cloudConnected={repoStatus.cloudConnected}
        cloudUserEmail={repoStatus.cloudUserEmail}
        onSignInGoogle={onSignInGoogle}
        onDataReceived={onRefreshData}
      />

      {/* Section Top: Repositori Penyimpanan Data Keseluruhan (0,25 detik + 1× Internal Backup + Cloud PC/HP) */}
      <div
        ref={repoSectionRef}
        className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-start gap-2.5">
            <HardDrive className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Repositori Penyimpanan Data Keseluruhan
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Setiap perubahan otomatis tersimpan cepat (0,25 detik) dan diperiksa ulang secara otomatis <strong>setiap 2 menit sekali tanpa klik</strong> dengan 1× cadangan terpadu, agar data yang sudah dikerjakan tidak berubah-rubah atau hilang.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenReviewCleanup && (
              <button
                type="button"
                onClick={onOpenReviewCleanup}
                className="px-3.5 py-2 text-xs font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-300 rounded flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <FileCheck className="w-3.5 h-3.5" />
                <span>Tinjau &amp; Hapus Data</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleRepoSaveAllNow}
              disabled={isSavingRepo}
              className="px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {isSavingRepo ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Simpan Data Keseluruhan</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmClearZero(true)}
              disabled={isClearingZero}
              className="px-3.5 py-2 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-300 rounded flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Kosongkan Data (Kembali Nol)</span>
            </button>
          </div>
        </div>

        {/* 4 Summary Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1">
            <div className="text-[11px] font-semibold text-slate-500">Simpan Otomatis Tanpa Klik</div>
            <div className="text-sm font-bold text-slate-900 tabular-nums">
              Setiap 2 Menit (+ 0,25 dtk)
            </div>
            <div className="text-[11px] text-emerald-700 font-medium">
              {repoStatus.phase === 'saving'
                ? 'Sedang menyimpan...'
                : repoStatus.phase === 'pending'
                ? 'Menyimpan perubahan terbaru...'
                : repoStatus.phase === 'syncing_cloud'
                ? 'Menyinkronkan ke Cloud...'
                : repoStatus.isClearedZero
                ? 'Status: Data Nol (0)'
                : 'Status: Tersimpan Otomatis'}
            </div>
          </div>

          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1">
            <div className="text-[11px] font-semibold text-slate-500">Backup Internal Tunggal</div>
            <div className="text-sm font-bold text-slate-900 tabular-nums">
              {repoStatus.singleBackupCount}× Tersimpan Penuh
            </div>
            <div className="text-[11px] text-slate-600 truncate" title={formattedSavedTime}>
              Hanya sekali per perubahan · {formattedSavedTime}
            </div>
          </div>

          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1">
            <div className="text-[11px] font-semibold text-slate-500">Total Entri Repositori</div>
            <div className="text-sm font-bold text-slate-900 tabular-nums">
              {repoStatus.isClearedZero ? '0 entri (Nol)' : `${repoStatus.totalOperationalRecords} entri aktif`}
            </div>
            <div className="text-[11px] font-mono text-slate-500 truncate">
              Checksum: {repoStatus.lastChecksum ? repoStatus.lastChecksum.slice(0, 16) : '-'}
            </div>
          </div>

          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1">
            <div className="text-[11px] font-semibold text-slate-500">Sinkronisasi Antar Perangkat (PC &amp; HP)</div>
            <div className="text-sm font-bold text-slate-900 truncate">
              {repoStatus.cloudConnected ? 'Terhubung ke Cloud Google' : 'Mode Internal Perangkat'}
            </div>
            <div className="text-[11px] text-slate-600 truncate">
              {repoStatus.cloudConnected
                ? repoStatus.cloudUserEmail || 'Akun terverifikasi'
                : 'Masuk Google agar aman pindah PC/HP'}
            </div>
          </div>
        </div>

        {/* Cloud Account & Sync Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
          <div className="flex items-center gap-2 text-slate-700 min-w-0">
            <Cloud className={`w-4 h-4 shrink-0 ${repoStatus.cloudConnected ? 'text-emerald-600' : 'text-slate-400'}`} />
            <span className="truncate">
              {repoStatus.cloudConnected
                ? `Sinkronisasi Cloud Aktif (${repoStatus.cloudUserEmail}) — data otomatis tersedia saat membuka dari komputer atau HP lain.`
                : 'Hubungkan akun Google Anda untuk mencadangkan dan memindahkan seluruh data ke komputer atau HP lain secara otomatis.'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {repoStatus.cloudConnected ? (
              <>
                <button
                  type="button"
                  onClick={handleRepoPullCloudNow}
                  disabled={isPullingCloud}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-blue-600 ${isPullingCloud ? 'animate-spin' : ''}`} />
                  <span>Tarik Data Terbaru Cloud</span>
                </button>
                {onSignOutGoogle && (
                  <button
                    type="button"
                    onClick={() => void onSignOutGoogle()}
                    className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Keluar Google</span>
                  </button>
                )}
              </>
            ) : (
              onSignInGoogle && (
                <button
                  type="button"
                  onClick={() => void onSignInGoogle()}
                  className="px-3.5 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Masuk Akun Google (Simpan PC &amp; HP)</span>
                </button>
              )
            )}
          </div>
        </div>

        {/* Inline Confirmation for Clear All to Zero */}
        {confirmClearZero && (
          <div className="p-3.5 rounded-lg border border-rose-300 bg-rose-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2 text-rose-950">
              <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">
                  Konfirmasi Kosongkan Seluruh Data ke Nol (0)?
                </div>
                <div className="text-[11px] text-rose-900 mt-0.5">
                  Semua data siswa, guru, tendik, surat masuk/keluar, presensi bulanan, SKP, panitia, berita acara, dan log akan direset ke 0 baik di browser ini, repositori internal, maupun cloud antar perangkat. Profil sekolah &amp; akun pengguna tetap aman.
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmClearZero(false)}
                className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isClearingZero}
                onClick={handleRepoClearZeroNow}
                className="px-3.5 py-1.5 bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white rounded font-bold cursor-pointer"
              >
                {isClearingZero ? 'Mengosongkan...' : 'Ya, Kosongkan ke Nol'}
              </button>
            </div>
          </div>
        )}

        {(repoActionMessage || repoStatus.cloudError) && (
          <div
            className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-2 ${
              repoActionMessage?.isError || (!repoActionMessage && repoStatus.cloudError)
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {repoActionMessage?.isError || (!repoActionMessage && repoStatus.cloudError) ? (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              )}
              <span className="font-medium">
                {repoActionMessage?.text || repoStatus.cloudError}
              </span>
            </div>
            {repoActionMessage && (
              <button
                type="button"
                onClick={() => setRepoActionMessage(null)}
                className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {repoStatus.cloudConnected && (
          <div className="pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = !isCloudInspectorOpen;
                  setIsCloudInspectorOpen(next);
                  if (next && !cloudCounts) {
                    void loadCloudCountsAndPage(inspectorTab, false);
                  }
                }}
                className="text-xs font-semibold text-slate-700 hover:text-slate-950 flex items-center gap-1.5 cursor-pointer"
              >
                <Database className="w-3.5 h-3.5 text-emerald-700" />
                <span>
                  {isCloudInspectorOpen
                    ? 'Tutup Penjelajah Data Cloud Terpaginasi'
                    : 'Buka Penjelajah Arsip & Log Cloud (Muat Per Halaman)'}
                </span>
              </button>
              {cloudCounts && (
                <div className="text-[11px] text-slate-600 tabular-nums">
                  Server Cloud: <strong>{cloudCounts.modulesCount}</strong> modul ·{' '}
                  <strong>{cloudCounts.presensiArchivesCount}</strong> arsip presensi ·{' '}
                  <strong>{cloudCounts.activityLogsCount}</strong> log aktivitas
                </div>
              )}
            </div>

            {isCloudInspectorOpen && (
              <div className="mt-3 p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'archives', label: 'Arsip Presensi Bulanan' },
                        { id: 'logs', label: 'Log Aktivitas Cloud' },
                        { id: 'modules', label: 'Modul Cloud' }
                      ] as const
                    ).map(t => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setInspectorTab(t.id);
                          void loadCloudCountsAndPage(t.id, false);
                        }}
                        className={`px-2.5 py-1 rounded border text-xs font-semibold cursor-pointer ${
                          inspectorTab === t.id
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    {inspectorTab === 'archives' && (
                      <select
                        value={archiveYearFilter}
                        onChange={e => {
                          const v = e.target.value === 'ALL' ? 'ALL' : Number(e.target.value);
                          setArchiveYearFilter(v);
                          void loadCloudCountsAndPage('archives', false, v);
                        }}
                        className="border border-slate-300 rounded px-2 py-1 text-xs bg-white"
                      >
                        <option value="ALL">Semua Tahun</option>
                        <option value={2025}>2025</option>
                        <option value={2026}>2026</option>
                        <option value={2027}>2027</option>
                      </select>
                    )}
                    {inspectorTab === 'modules' && (
                      <select
                        value={moduleGroupFilter}
                        onChange={e => {
                          const v = e.target.value as ModuleGroupType | 'ALL';
                          setModuleGroupFilter(v);
                          void loadCloudCountsAndPage('modules', false, undefined, v);
                        }}
                        className="border border-slate-300 rounded px-2 py-1 text-xs bg-white"
                      >
                        <option value="ALL">Semua Kelompok</option>
                        <option value="core">Inti &amp; Persuratan</option>
                        <option value="akademik">Akademik &amp; Ujian</option>
                        <option value="kepegawaian">GTK &amp; SKP</option>
                        <option value="presensi">Presensi BKD</option>
                        <option value="arsip">Arsip &amp; Log</option>
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={() => void loadCloudCountsAndPage(inspectorTab, false)}
                      disabled={isLoadingCloudPage}
                      className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-100 rounded font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
                    >
                      Segarkan Halaman
                    </button>
                  </div>
                </div>

                {inspectorTab === 'archives' && (
                  <div className="space-y-2">
                    {cloudArchives.length === 0 ? (
                      <div className="text-[11px] text-slate-500 py-2">
                        {isLoadingCloudPage
                          ? 'Memuat arsip presensi dari cloud...'
                          : 'Belum ada arsip presensi pada filter ini di cloud.'}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {cloudArchives.map(a => (
                          <div
                            key={a.archiveId}
                            className="p-2.5 rounded border border-slate-200 bg-white"
                          >
                            <div className="font-bold text-slate-900 truncate">{a.label}</div>
                            <div className="text-[11px] text-slate-600 tabular-nums mt-0.5">
                              {a.month}/{a.year} · {a.employeeCount} GTK · {a.recordedDayCount} entri
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {archiveHasMore && (
                      <button
                        type="button"
                        disabled={isLoadingCloudPage}
                        onClick={() => void loadCloudCountsAndPage('archives', true)}
                        className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-slate-800 cursor-pointer disabled:opacity-50"
                      >
                        {isLoadingCloudPage ? 'Memuat...' : 'Muat Arsip Berikutnya'}
                      </button>
                    )}
                  </div>
                )}

                {inspectorTab === 'logs' && (
                  <div className="space-y-2">
                    {cloudLogs.length === 0 ? (
                      <div className="text-[11px] text-slate-500 py-2">
                        {isLoadingCloudPage
                          ? 'Memuat log aktivitas dari cloud...'
                          : 'Belum ada log aktivitas di cloud.'}
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200 border border-slate-200 rounded bg-white">
                        {cloudLogs.map(l => (
                          <div key={l.logId} className="px-3 py-2 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900">
                                {l.action} · <span className="font-medium text-slate-600">{l.actor}</span>
                              </div>
                              <div className="text-[11px] text-slate-600 truncate">{l.detail}</div>
                            </div>
                            <div className="text-[10px] font-mono text-slate-500 tabular-nums shrink-0">
                              {l.timestampIso ? l.timestampIso.slice(0, 19).replace('T', ' ') : '-'}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {logHasMore && (
                      <button
                        type="button"
                        disabled={isLoadingCloudPage}
                        onClick={() => void loadCloudCountsAndPage('logs', true)}
                        className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-slate-800 cursor-pointer disabled:opacity-50"
                      >
                        {isLoadingCloudPage ? 'Memuat...' : 'Muat Log Berikutnya'}
                      </button>
                    )}
                  </div>
                )}

                {inspectorTab === 'modules' && (
                  <div className="space-y-2">
                    {cloudModules.length === 0 ? (
                      <div className="text-[11px] text-slate-500 py-2">
                        {isLoadingCloudPage
                          ? 'Memuat modul cloud...'
                          : 'Belum ada modul aktif pada kelompok ini.'}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                        {cloudModules.map(m => (
                          <div key={m.moduleKey} className="p-2.5 rounded border border-slate-200 bg-white">
                            <div className="font-bold text-slate-900 truncate">{m.moduleKey}</div>
                            <div className="text-[11px] text-slate-600 tabular-nums mt-0.5">
                              {m.moduleGroup} · {m.recordCount} entri
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {moduleHasMore && (
                      <button
                        type="button"
                        disabled={isLoadingCloudPage}
                        onClick={() => void loadCloudCountsAndPage('modules', true)}
                        className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-slate-800 cursor-pointer disabled:opacity-50"
                      >
                        {isLoadingCloudPage ? 'Memuat...' : 'Muat Modul Berikutnya'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Sistem Pencadangan, Export-Import & Sinkronisasi Email TU
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Jaminan keamanan dokumen persuratan dengan save lokal, pencadangan surel otomatis, dan pemulihan database.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              cleanSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="px-3 py-1.5 text-xs font-bold text-white bg-rose-700 hover:bg-rose-800 border border-rose-800 rounded flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>Kosongkan Data &amp; Hapus Dummy</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmDatabaseAction('reset_demo')}
            className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 bg-slate-100 hover:bg-red-50 border border-slate-300 rounded flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reset Data Demo</span>
          </button>
        </div>
      </div>

      {/* Section 0: Penjaga Originalitas Database — Kosongkan Data & Hapus Data Dummy */}
      <div
        ref={cleanSectionRef}
        className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Menu Kosongkan Data &amp; Hapus Data Dummy (Originalitas Database)
              </h3>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Bersihkan data contoh bawaan agar tidak bercampur dengan data Dapodik/BKD asli sekolah, atau kosongkan modul tertentu sebelum mengimpor data murni. Profil sekolah &amp; akun pengguna tetap aman.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs tabular-nums shrink-0">
            <span className="text-slate-500">Dummy bawaan terdeteksi:</span>
            <span className="font-bold text-slate-900">{totalDummyDetected} entri</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedCleanModules(moduleRows.map(m => m.key))}
              className="px-2.5 py-1 border border-slate-300 rounded bg-slate-50 hover:bg-slate-100 font-semibold text-slate-700 cursor-pointer"
            >
              Pilih Semua Modul
            </button>
            <button
              type="button"
              onClick={() =>
                setSelectedCleanModules(
                  moduleRows.filter(m => m.dummy > 0).map(m => m.key)
                )
              }
              className="px-2.5 py-1 border border-amber-300 rounded bg-amber-50 hover:bg-amber-100 font-semibold text-amber-900 cursor-pointer"
            >
              Pilih Yang Berisi Dummy Saja
            </button>
            <button
              type="button"
              onClick={() => setSelectedCleanModules([])}
              className="px-2.5 py-1 border border-slate-300 rounded bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            >
              Lepas Pilihan
            </button>
          </div>
          <span className="text-[11px] text-slate-500 tabular-nums">
            {selectedCleanModules.length} dari {moduleRows.length} modul dipilih
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
          {moduleRows.map(mod => {
            const checked = selectedCleanModules.includes(mod.key);
            return (
              <label
                key={mod.key}
                className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                  checked
                    ? 'border-emerald-400 bg-emerald-50/40'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleCleanModule(mod.key)}
                  className="mt-0.5"
                />
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-slate-900 truncate">{mod.label}</div>
                  <div className="text-[11px] text-slate-600 tabular-nums mt-0.5">
                    Total: <strong>{mod.total}</strong> · Dummy:{' '}
                    <strong className={mod.dummy > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                      {mod.dummy}
                    </strong>
                  </div>
                  <div className="text-[10px] text-slate-500 truncate mt-0.5">{mod.hint}</div>
                </div>
              </label>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={selectedCleanModules.length === 0}
            onClick={() => setConfirmDatabaseAction('purge_dummy')}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white rounded font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>Hapus Data Dummy Saja (Pertahankan Data Asli)</span>
          </button>
          <button
            type="button"
            disabled={selectedCleanModules.length === 0}
            onClick={() => setConfirmDatabaseAction('empty_selected')}
            className="px-4 py-2 bg-rose-700 hover:bg-rose-800 disabled:opacity-40 text-white rounded font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Kosongkan Data Modul Terpilih (0% Dummy)</span>
          </button>
        </div>

        {confirmDatabaseAction && (
          <div className="p-3.5 rounded-lg border border-amber-300 bg-amber-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2 text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">
                  {confirmDatabaseAction === 'purge_dummy'
                    ? `Konfirmasi Hapus Data Dummy pada ${selectedCleanModules.length} modul terpilih?`
                    : confirmDatabaseAction === 'empty_selected'
                    ? `Konfirmasi Kosongkan Total ${selectedCleanModules.length} modul database terpilih?`
                    : 'Konfirmasi Reset Database ke Data Demo Awal?'}
                </div>
                <div className="text-[11px] text-amber-900 mt-0.5">
                  {confirmDatabaseAction === 'purge_dummy'
                    ? 'Hanya data contoh/demo bawaan yang dihapus. Seluruh data hasil import Dapodik/Excel dan input manual tetap disimpan.'
                    : confirmDatabaseAction === 'empty_selected'
                    ? 'Seluruh entri pada modul yang dicentang akan menjadi 0 baris agar Anda dapat mengunggah data asli sekolah. Profil sekolah & akun tetap aman.'
                    : 'Seluruh data transaksi & master akan dikembalikan ke data contoh demo awal.'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDatabaseAction(null)}
                className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={executeCleanDatabaseAction}
                className={`px-3.5 py-1.5 text-white rounded font-bold cursor-pointer ${
                  confirmDatabaseAction === 'empty_selected' || confirmDatabaseAction === 'reset_demo'
                    ? 'bg-rose-700 hover:bg-rose-800'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                Ya, Jalankan Sekarang
              </button>
            </div>
          </div>
        )}

        {cleanStatusMessage && (
          <div
            className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-2 ${
              cleanStatusMessage.isError
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-medium">{cleanStatusMessage.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setCleanStatusMessage(null)}
              className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Grid 2 Columns: Save Lokal vs Save Email */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Box 1: Save & Backup Lokal */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <HardDriveDownload className="w-5 h-5 text-blue-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Save & Backup Database Lokal
                </h3>
                <p className="text-[11px] text-slate-500">
                  Unduh arsip lengkap dalam format JSON terstruktur atau Spreadsheet CSV.
                </p>
              </div>
            </div>

            <div className="text-xs text-slate-600 space-y-2">
              <p>
                Pencadangan lokal mencakup seluruh data: <strong>Surat Masuk</strong>, <strong>Surat Keluar</strong>, <strong>Lembar Disposisi</strong>, <strong>Profil Sekolah</strong>, <strong>Hak Akses Akun</strong>, dan <strong>Log Audit</strong>.
              </p>
              <div className="p-3 bg-blue-50 border border-blue-100 rounded text-blue-900 text-[11px]">
                <p className="font-semibold mb-0.5">Rekomendasi Kearsipan SMAN 9 Surabaya:</p>
                <p>Lakukan backup lokal minimal 1 kali seminggu dan simpan di Google Drive / External Storage sekolah.</p>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <button
                onClick={handleDownloadLocal}
                className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-colors"
              >
                <HardDriveDownload className="w-4 h-4" />
                <span>Unduh Backup Database (.json)</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => exportToCSV('masuk')}
                  className="py-2 px-3 border border-slate-300 hover:bg-slate-50 rounded text-slate-700 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Ekspor CSV Masuk</span>
                </button>
                <button
                  onClick={() => exportToCSV('keluar')}
                  className="py-2 px-3 border border-slate-300 hover:bg-slate-50 rounded text-slate-700 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-amber-600" />
                  <span>Ekspor CSV Keluar</span>
                </button>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 mt-4 flex items-center justify-between">
            <span>Enkripsi integritas data SHA-256</span>
            <span className="font-mono">Versi 2.5.0-SMAN9</span>
          </div>
        </div>

        {/* Box 2: Save & Backup ke Email */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Mail className="w-5 h-5 text-purple-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Save & Backup Database ke Email
                </h3>
                <p className="text-[11px] text-slate-500">
                  Pengiriman otomatis snapshot database langsung ke surel resmi tata usaha.
                </p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Alamat Surel Penerima Backup (Default TU):
                </label>
                <div className="flex gap-2">
                  <input
                    type="email"
                    value={emailTarget}
                    onChange={e => setEmailTarget(e.target.value)}
                    placeholder="smanixsurabaya@gmail.com"
                    className="flex-1 px-3 py-1.5 border border-slate-300 rounded text-xs font-mono focus:ring-1 focus:ring-purple-500"
                  />
                  <button
                    onClick={() => {
                      const updated = { ...schoolProfile, emailBackupDefault: emailTarget };
                      onUpdateSchoolProfile(updated);
                      setEmailStatusMessage({
                        text: `Surel default backup diperbarui menjadi: ${emailTarget}`,
                        isError: false
                      });
                    }}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded font-medium text-xs whitespace-nowrap"
                  >
                    Simpan Default
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Catatan Pengiriman (Opsional):
                </label>
                <input
                  type="text"
                  value={backupNote}
                  onChange={e => setBackupNote(e.target.value)}
                  placeholder="Contoh: Backup akhir pekan penutupan buku Oktober 2026..."
                  className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-purple-500"
                />
              </div>

              <div className="p-3 bg-purple-50 border border-purple-100 rounded text-purple-900 text-[11px]">
                <p className="font-semibold mb-0.5">Surel Resmi Tata Usaha:</p>
                <p className="font-mono">{schoolProfile.emailBackupDefault || 'smanixsurabaya@gmail.com'}</p>
                <p className="text-slate-600 text-[10px] mt-1">
                  Berkas backup dikompresi dengan format JSON snapshot ber-tanda verifikasi waktu kedinasan.
                </p>
              </div>

              <button
                onClick={handleSendEmailBackup}
                disabled={isSendingEmail}
                className="w-full py-2.5 px-4 bg-purple-600 hover:bg-purple-700 text-white rounded font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-colors disabled:opacity-50"
              >
                {isSendingEmail ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Mengirimkan Berkas Backup ke Surel...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Kirim Cadangan ke Email Sekarang</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 mt-4 flex items-center justify-between">
            <span>Penerima Terverifikasi: smanixsurabaya@gmail.com</span>
            <span className="text-emerald-700 font-semibold">Terkoneksi</span>
          </div>
        </div>
      </div>

      {/* Status Messages */}
      {emailStatusMessage && (
        <div className={`p-4 rounded-lg border text-xs flex items-start gap-2.5 ${
          emailStatusMessage.isError 
            ? 'bg-red-50 border-red-200 text-red-900' 
            : 'bg-emerald-50 border-emerald-200 text-emerald-900'
        }`}>
          {emailStatusMessage.isError ? (
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
          )}
          <div className="flex-1 font-medium">{emailStatusMessage.text}</div>
        </div>
      )}

      {/* Section 2: Importir Database (Restore) */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100 mb-4">
          <UploadCloud className="w-5 h-5 text-amber-600" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Sistem Importir & Pemulihan Database (Restore)
            </h3>
            <p className="text-[11px] text-slate-500">
              Pulihkan data persuratan dari berkas cadangan JSON resmi SIP-TU SMAN 9 Surabaya.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
          {/* File Picker */}
          <div className="space-y-3">
            <label className="block text-slate-700 font-semibold">
              1. Pilih Berkas Backup (.json):
            </label>
            <input
              type="file"
              ref={fileInputRef}
              accept=".json"
              onChange={handleFileChange}
              className="block w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-slate-900 file:text-white hover:file:bg-slate-800 cursor-pointer"
            />
            {selectedJsonFile && (
              <p className="text-[11px] text-slate-600 font-mono">
                Terpilih: {selectedJsonFile.name} ({(selectedJsonFile.size / 1024).toFixed(1)} KB)
              </p>
            )}
          </div>

          {/* Mode Pemulihan */}
          <div className="space-y-3">
            <label className="block text-slate-700 font-semibold">
              2. Tentukan Mode Pemulihan:
            </label>
            <div className="space-y-2">
              <label className="flex items-start gap-2 p-2.5 border rounded cursor-pointer hover:bg-slate-50">
                <input
                  type="radio"
                  name="restoreMode"
                  value="merge"
                  checked={restoreMode === 'merge'}
                  onChange={() => setRestoreMode('merge')}
                  className="mt-0.5"
                />
                <div>
                  <span className="font-semibold text-slate-900 block">Gabungkan Data (Merge)</span>
                  <span className="text-[11px] text-slate-500">
                    Menambahkan entri baru tanpa menghapus data persuratan yang sudah ada di sistem.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-2 p-2.5 border rounded cursor-pointer hover:bg-slate-50">
                <input
                  type="radio"
                  name="restoreMode"
                  value="replace"
                  checked={restoreMode === 'replace'}
                  onChange={() => setRestoreMode('replace')}
                  className="mt-0.5"
                />
                <div>
                  <span className="font-semibold text-red-900 block">Timpa Penuh (Replace)</span>
                  <span className="text-[11px] text-slate-500">
                    Menggantikan seluruh database persuratan saat ini dengan data dari berkas backup.
                  </span>
                </div>
              </label>
            </div>
          </div>

          {/* Eksekusi Pemulihan */}
          <div className="space-y-3 flex flex-col justify-between">
            <div>
              <label className="block text-slate-700 font-semibold mb-2">
                3. Verifikasi & Eksekusi:
              </label>
              {restorePreview ? (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded space-y-1">
                  <div className="font-semibold text-slate-900">Ringkasan Berkas:</div>
                  <div className="text-[11px] text-slate-600 font-mono">
                    · Surat Masuk: {restorePreview.masuk} data<br />
                    · Surat Keluar: {restorePreview.keluar} data<br />
                    · Integritas: Valid SIP-TU Format
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded text-slate-500 text-[11px]">
                  Silakan unggah berkas .json terlebih dahulu untuk melihat pratinjau data.
                </div>
              )}
            </div>

            {confirmRestorePending ? (
              <div className="p-3 rounded border border-amber-300 bg-amber-50 space-y-2">
                <p className="text-[11px] font-semibold text-amber-950">
                  {restoreMode === 'replace'
                    ? 'PERINGATAN: Mode Timpa Penuh akan mengganti seluruh database saat ini. Lanjutkan?'
                    : 'Mode Gabungkan akan menyatukan berkas backup ke database aktif. Lanjutkan?'}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmRestorePending(false)}
                    className="flex-1 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded font-semibold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleExecuteRestore}
                    className="flex-1 py-1.5 bg-amber-700 hover:bg-amber-800 text-white rounded font-bold cursor-pointer"
                  >
                    Ya, Pulihkan
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setConfirmRestorePending(true)}
                disabled={!selectedJsonFile || !restorePreview?.valid || isRestoring}
                className="w-full py-2.5 px-4 bg-amber-600 hover:bg-amber-700 text-white rounded font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-colors disabled:opacity-40 cursor-pointer"
              >
                {isRestoring ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Memulihkan Database...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-4 h-4" />
                    <span>Jalankan Pemulihan Database</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {restoreStatusMessage && (
          <div className={`mt-4 p-3.5 rounded-lg border text-xs flex items-center gap-2 ${
            restoreStatusMessage.isError 
              ? 'bg-red-50 border-red-200 text-red-900' 
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}>
            {restoreStatusMessage.isError ? (
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            )}
            <span className="font-medium">{restoreStatusMessage.text}</span>
          </div>
        )}
      </div>

      {/* Section 3: Riwayat Log Backup (Lokal & Email) */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-3 flex items-center justify-between">
          <span>Riwayat Pencadangan Arsip (Lokal & Surel)</span>
          <span className="text-[11px] font-normal text-slate-500">Mencatat bukti kepatuhan kearsipan baku</span>
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 border-b border-slate-200 text-slate-700 font-semibold">
              <tr>
                <th className="py-2.5 px-3 whitespace-nowrap">Waktu Backup</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Media Cadangan</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Nama Berkas</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Ukuran</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Tujuan / Catatan</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Operator TU</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {backupHistory.map(b => (
                <tr key={b.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-mono text-slate-800 whitespace-nowrap">{b.timestamp}</td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    {b.type === 'email' ? (
                      <span className="font-semibold text-purple-700 flex items-center gap-1">
                        <Mail className="w-3.5 h-3.5" />
                        <span>Surel (Email)</span>
                      </span>
                    ) : (
                      <span className="font-semibold text-blue-700 flex items-center gap-1">
                        <HardDriveDownload className="w-3.5 h-3.5" />
                        <span>Lokal (JSON)</span>
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">{b.fileName}</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">{b.size}</td>
                  <td className="py-2.5 px-3 text-slate-700 max-w-[200px] truncate" title={b.note || b.targetEmail}>
                    {b.targetEmail ? `Kirim ke: ${b.targetEmail}` : b.note || '-'}
                  </td>
                  <td className="py-2.5 px-3 text-slate-800 whitespace-nowrap">{b.operator}</td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <span className="font-bold text-emerald-700 text-[11px]">{b.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
