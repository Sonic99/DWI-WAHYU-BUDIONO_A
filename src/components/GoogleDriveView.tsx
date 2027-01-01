import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronRight,
  CloudUpload,
  Copy,
  Database,
  Download,
  ExternalLink,
  File,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  LogOut,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  Trash2,
  X
} from 'lucide-react';
import type { SchoolProfile } from '../types';
import {
  clearDriveAccessToken,
  connectGoogleDriveAccount,
  getDriveAccessToken,
  getDriveSessionInfo
} from '../firebase';
import {
  APP_DRIVE_FOLDER_NAME,
  DRIVE_FOLDER_MIME,
  DriveAboutInfo,
  DriveActivityEntry,
  DriveApiError,
  DriveFileItem,
  createDriveFolder,
  deleteDriveFilePermanently,
  downloadDriveFile,
  formatBytes,
  getDriveAbout,
  getDriveActivity,
  getFriendlyMimeLabel,
  getOrCreateAppFolder,
  listDriveFiles,
  moveDriveFileToTrash,
  renameDriveFile,
  restoreDriveFileFromTrash,
  setDriveFileStarred,
  uploadDriveFile
} from '../services/googleDriveService';

interface GoogleDriveViewProps {
  profile: SchoolProfile;
  onExportBackupJson?: () => { fileName: string; content: string };
}

type DriveCategory = 'all' | 'folders' | 'docs' | 'images' | 'starred' | 'trash' | 'activity';

interface BreadcrumbItem {
  id: string;
  name: string;
}

interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
}

const formatModifiedDate = (iso?: string): string => {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const renderFileIcon = (mimeType: string) => {
  if (mimeType === DRIVE_FOLDER_MIME) {
    return <Folder className="w-5 h-5 text-amber-500 fill-amber-100 shrink-0" />;
  }
  if (mimeType.startsWith('image/')) {
    return <ImageIcon className="w-5 h-5 text-emerald-600 shrink-0" />;
  }
  if (mimeType === 'application/pdf') {
    return <FileText className="w-5 h-5 text-rose-600 shrink-0" />;
  }
  if (
    mimeType === 'application/vnd.google-apps.spreadsheet' ||
    mimeType.includes('sheet') ||
    mimeType.includes('excel') ||
    mimeType.includes('csv')
  ) {
    return <FileSpreadsheet className="w-5 h-5 text-green-600 shrink-0" />;
  }
  if (
    mimeType === 'application/vnd.google-apps.document' ||
    mimeType.includes('word') ||
    mimeType.includes('document')
  ) {
    return <FileText className="w-5 h-5 text-blue-600 shrink-0" />;
  }
  return <File className="w-5 h-5 text-slate-500 shrink-0" />;
};

const GoogleLogoSvg = () => (
  <svg
    version="1.1"
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 48 48"
    className="w-5 h-5 shrink-0 block"
    aria-hidden="true"
  >
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
    <path fill="none" d="M0 0h48v48H0z" />
  </svg>
);

export const GoogleDriveView: React.FC<GoogleDriveViewProps> = ({
  profile,
  onExportBackupJson
}) => {
  const [accessToken, setAccessToken] = useState<string | null>(() => getDriveAccessToken());
  const [sessionInfo, setSessionInfo] = useState(() => getDriveSessionInfo());
  const [isConnecting, setIsConnecting] = useState(false);

  const [about, setAbout] = useState<DriveAboutInfo | null>(null);
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>(undefined);
  const [activities, setActivities] = useState<DriveActivityEntry[]>([]);
  const [activityError, setActivityError] = useState<string | null>(null);

  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbItem[]>([
    { id: 'root', name: 'Drive Saya' }
  ]);
  const [category, setCategory] = useState<DriveCategory>('all');
  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');

  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modals
  const [showNewFolderModal, setShowNewFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renameTarget, setRenameTarget] = useState<DriveFileItem | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const currentFolder = breadcrumbs[breadcrumbs.length - 1] || { id: 'root', name: 'Drive Saya' };

  const handleAuthExpired = useCallback((err: unknown) => {
    if (err instanceof DriveApiError && err.status === 401) {
      clearDriveAccessToken();
      setAccessToken(null);
      setAbout(null);
      setFiles([]);
      setActivities([]);
      setNotice({
        type: 'err',
        text: 'Sesi Google Drive berakhir. Silakan klik "Sign in with Google" untuk menghubungkan ulang.'
      });
      return true;
    }
    return false;
  }, []);

  const loadFiles = useCallback(
    async (opts?: { tokenOverride?: string; append?: boolean; pageToken?: string }) => {
      const token = opts?.tokenOverride || accessToken;
      if (!token) return;
      if (category === 'activity') {
        setLoading(true);
        setActivityError(null);
        try {
          const items = await getDriveActivity(token, 25);
          setActivities(items);
        } catch (err: any) {
          if (!handleAuthExpired(err)) {
            setActivityError(
              err?.message || 'Tidak dapat memuat riwayat aktivitas Google Drive saat ini.'
            );
          }
        } finally {
          setLoading(false);
        }
        return;
      }

      if (opts?.append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      try {
        const res = await listDriveFiles({
          accessToken: token,
          folderId: currentFolder.id,
          search: activeSearch,
          category,
          pageToken: opts?.append ? opts?.pageToken : undefined,
          pageSize: 30
        });
        setFiles(prev => (opts?.append ? [...prev, ...(res.files || [])] : res.files || []));
        setNextPageToken(res.nextPageToken);
      } catch (err: any) {
        if (!handleAuthExpired(err)) {
          setNotice({
            type: 'err',
            text: err?.message || 'Gagal memuat daftar berkas Google Drive.'
          });
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [accessToken, category, currentFolder.id, activeSearch, handleAuthExpired]
  );

  const loadAbout = useCallback(
    async (token: string) => {
      try {
        const info = await getDriveAbout(token);
        setAbout(info);
      } catch (err) {
        handleAuthExpired(err);
      }
    },
    [handleAuthExpired]
  );

  useEffect(() => {
    if (!accessToken) return;
    void loadAbout(accessToken);
  }, [accessToken, loadAbout]);

  useEffect(() => {
    if (!accessToken) return;
    void loadFiles();
  }, [accessToken, loadFiles]);

  const handleConnect = async () => {
    setIsConnecting(true);
    setNotice(null);
    try {
      const result = await connectGoogleDriveAccount();
      setAccessToken(result.accessToken);
      setSessionInfo(getDriveSessionInfo());
      setBreadcrumbs([{ id: 'root', name: 'Drive Saya' }]);
      setCategory('all');
      setNotice({
        type: 'ok',
        text: `Berhasil terhubung ke Google Drive (${result.user.email || 'akun Google'}).`
      });
    } catch (err: any) {
      setNotice({
        type: 'err',
        text:
          err?.message ||
          'Koneksi Google Drive dibatalkan atau pop-up diblokir. Izinkan pop-up lalu coba kembali.'
      });
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = () => {
    clearDriveAccessToken();
    setAccessToken(null);
    setAbout(null);
    setFiles([]);
    setActivities([]);
    setNextPageToken(undefined);
    setBreadcrumbs([{ id: 'root', name: 'Drive Saya' }]);
    setNotice({ type: 'info', text: 'Akses Google Drive di sesi ini telah diputuskan.' });
  };

  const handleOpenFolder = (folder: DriveFileItem) => {
    setCategory('all');
    setSearchInput('');
    setActiveSearch('');
    setBreadcrumbs(prev => {
      if (prev.some(b => b.id === folder.id)) {
        const idx = prev.findIndex(b => b.id === folder.id);
        return prev.slice(0, idx + 1);
      }
      return [...prev, { id: folder.id, name: folder.name }];
    });
  };

  const handleOpenAppFolder = async () => {
    if (!accessToken) return;
    setBusyMessage(`Menyiapkan folder "${APP_DRIVE_FOLDER_NAME}"...`);
    setNotice(null);
    try {
      const folder = await getOrCreateAppFolder(accessToken, APP_DRIVE_FOLDER_NAME);
      setCategory('all');
      setSearchInput('');
      setActiveSearch('');
      setBreadcrumbs([
        { id: 'root', name: 'Drive Saya' },
        { id: folder.id, name: folder.name }
      ]);
      setNotice({ type: 'ok', text: `Folder "${folder.name}" siap digunakan.` });
    } catch (err: any) {
      if (!handleAuthExpired(err)) {
        setNotice({ type: 'err', text: err?.message || 'Gagal membuka folder SIP-TU.' });
      }
    } finally {
      setBusyMessage(null);
    }
  };

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !accessToken) return;
    const selected = Array.from(fileList);
    setUploading(true);
    setNotice(null);
    let successCount = 0;
    try {
      for (const f of selected) {
        setBusyMessage(`Mengunggah ${f.name}...`);
        await uploadDriveFile(
          accessToken,
          f,
          f.name,
          f.type || 'application/octet-stream',
          category === 'all' || category === 'folders' ? currentFolder.id : 'root'
        );
        successCount += 1;
      }
      setNotice({
        type: 'ok',
        text: `${successCount} berkas berhasil diunggah ke ${currentFolder.name}.`
      });
      await loadFiles();
      await loadAbout(accessToken);
    } catch (err: any) {
      if (!handleAuthExpired(err)) {
        setNotice({
          type: 'err',
          text: err?.message || 'Sebagian atau seluruh berkas gagal diunggah.'
        });
      }
    } finally {
      setUploading(false);
      setBusyMessage(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleUploadBackupJson = () => {
    if (!accessToken || !onExportBackupJson) return;
    const payload = onExportBackupJson();
    setConfirmDialog({
      title: 'Unggah Cadangan Data ke Google Drive?',
      description: `Aplikasi akan membuat folder "${APP_DRIVE_FOLDER_NAME}" (jika belum ada) dan mengunggah berkas cadangan "${payload.fileName}" ke akun Google Drive Anda.`,
      confirmLabel: 'Unggah Cadangan',
      onConfirm: async () => {
        const folder = await getOrCreateAppFolder(accessToken, APP_DRIVE_FOLDER_NAME);
        const blob = new Blob([payload.content], { type: 'application/json' });
        await uploadDriveFile(accessToken, blob, payload.fileName, 'application/json', folder.id);
        setNotice({
          type: 'ok',
          text: `Cadangan "${payload.fileName}" tersimpan di folder "${folder.name}".`
        });
        setCategory('all');
        setBreadcrumbs([
          { id: 'root', name: 'Drive Saya' },
          { id: folder.id, name: folder.name }
        ]);
        await loadAbout(accessToken);
      }
    });
  };

  const handleCreateFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed || !accessToken) return;
    setBusyMessage('Membuat folder baru...');
    setNotice(null);
    try {
      await createDriveFolder(accessToken, trimmed, currentFolder.id);
      setShowNewFolderModal(false);
      setNewFolderName('');
      setNotice({ type: 'ok', text: `Folder "${trimmed}" berhasil dibuat.` });
      await loadFiles();
    } catch (err: any) {
      if (!handleAuthExpired(err)) {
        setNotice({ type: 'err', text: err?.message || 'Gagal membuat folder baru.' });
      }
    } finally {
      setBusyMessage(null);
    }
  };

  const handleDownload = async (file: DriveFileItem) => {
    if (!accessToken) return;
    setBusyMessage(`Mengunduh ${file.name}...`);
    try {
      await downloadDriveFile(accessToken, file);
      setNotice({ type: 'ok', text: `Berhasil mengunduh "${file.name}".` });
    } catch (err: any) {
      if (!handleAuthExpired(err)) {
        setNotice({ type: 'err', text: err?.message || 'Gagal mengunduh berkas.' });
      }
    } finally {
      setBusyMessage(null);
    }
  };

  const handleToggleStar = async (file: DriveFileItem) => {
    if (!accessToken) return;
    const targetState = !file.starred;
    try {
      await setDriveFileStarred(accessToken, file.id, targetState);
      setFiles(prev => prev.map(f => (f.id === file.id ? { ...f, starred: targetState } : f)));
      setNotice({
        type: 'ok',
        text: targetState ? `"${file.name}" ditandai bintang.` : `Bintang pada "${file.name}" dilepas.`
      });
    } catch (err: any) {
      if (!handleAuthExpired(err)) {
        setNotice({ type: 'err', text: err?.message || 'Gagal memperbarui status bintang.' });
      }
    }
  };

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !accessToken) return;
    const trimmed = renameValue.trim();
    if (!trimmed || trimmed === renameTarget.name) {
      setRenameTarget(null);
      return;
    }
    const target = renameTarget;
    setRenameTarget(null);
    setConfirmDialog({
      title: 'Ubah Nama Berkas / Folder?',
      description: `Ubah nama "${target.name}" menjadi "${trimmed}" di Google Drive Anda?`,
      confirmLabel: 'Ubah Nama',
      onConfirm: async () => {
        await renameDriveFile(accessToken, target.id, trimmed);
        setNotice({ type: 'ok', text: `Nama berhasil diubah menjadi "${trimmed}".` });
        await loadFiles();
      }
    });
  };

  const handleRequestTrash = (file: DriveFileItem) => {
    if (!accessToken) return;
    setConfirmDialog({
      title: 'Pindahkan ke Sampah Google Drive?',
      description: `"${file.name}" akan dipindahkan ke folder Sampah Google Drive. Anda masih dapat memulihkannya nanti.`,
      confirmLabel: 'Pindahkan ke Sampah',
      danger: true,
      onConfirm: async () => {
        await moveDriveFileToTrash(accessToken, file.id);
        setNotice({ type: 'ok', text: `"${file.name}" dipindahkan ke Sampah.` });
        await loadFiles();
      }
    });
  };

  const handleRequestRestore = (file: DriveFileItem) => {
    if (!accessToken) return;
    setConfirmDialog({
      title: 'Pulihkan dari Sampah?',
      description: `Pulihkan "${file.name}" kembali ke lokasi semula di Google Drive?`,
      confirmLabel: 'Pulihkan',
      onConfirm: async () => {
        await restoreDriveFileFromTrash(accessToken, file.id);
        setNotice({ type: 'ok', text: `"${file.name}" berhasil dipulihkan.` });
        await loadFiles();
      }
    });
  };

  const handleRequestDeletePermanent = (file: DriveFileItem) => {
    if (!accessToken) return;
    setConfirmDialog({
      title: 'Hapus Permanen dari Google Drive?',
      description: `"${file.name}" akan dihapus permanen dan tidak dapat dipulihkan kembali.`,
      confirmLabel: 'Hapus Permanen',
      danger: true,
      onConfirm: async () => {
        await deleteDriveFilePermanently(accessToken, file.id);
        setNotice({ type: 'ok', text: `"${file.name}" telah dihapus permanen.` });
        await loadFiles();
        await loadAbout(accessToken);
      }
    });
  };

  const handleCopyLink = (file: DriveFileItem) => {
    const url = file.webViewLink || `https://drive.google.com/file/d/${file.id}/view`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedId(file.id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const executeConfirmDialog = async () => {
    if (!confirmDialog) return;
    setConfirmBusy(true);
    try {
      await confirmDialog.onConfirm();
      setConfirmDialog(null);
    } catch (err: any) {
      if (!handleAuthExpired(err)) {
        setNotice({ type: 'err', text: err?.message || 'Operasi Google Drive gagal.' });
      }
      setConfirmDialog(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const quotaStats = useMemo(() => {
    const usage = Number(about?.storageQuota?.usage || 0);
    const limit = Number(about?.storageQuota?.limit || 0);
    const percent = limit > 0 ? Math.min(100, Math.round((usage / limit) * 100)) : 0;
    return { usage, limit, percent };
  }, [about]);

  // Signed-out connect screen (real UX, zero fake/seeded data)
  if (!accessToken) {
    return (
      <div className="max-w-3xl mx-auto py-8 px-4">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="bg-gradient-to-r from-sky-900 via-blue-900 to-cyan-800 px-6 py-7 text-white">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                <HardDrive className="w-6 h-6 text-amber-300" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight">
                  Integrasi Google Drive — {profile.namaSekolah || 'SMAN 9 Surabaya'}
                </h1>
                <p className="text-xs text-sky-100 mt-0.5">
                  Kelola berkas sekolah, folder arsip, dan cadangan SIP-TU langsung dari akun Google Drive Anda.
                </p>
              </div>
            </div>
          </div>

          <div className="p-6 space-y-5">
            {notice && (
              <div
                className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                  notice.type === 'err'
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : notice.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-sky-50 border-sky-200 text-sky-800'
                }`}
              >
                {notice.type === 'err' ? (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{notice.text}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <FolderOpen className="w-4 h-4 text-amber-600 mb-1.5" />
                <div className="font-bold text-slate-900">Jelajahi &amp; Cari Berkas</div>
                <p className="text-slate-600 mt-0.5">
                  Buka folder, cari dokumen surat, PDF, spreadsheet, atau gambar langsung dari Drive.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <CloudUpload className="w-4 h-4 text-sky-700 mb-1.5" />
                <div className="font-bold text-slate-900">Unggah &amp; Backup Otomatis</div>
                <p className="text-slate-600 mt-0.5">
                  Unggah hasil scan, arsip surat, atau cadangan JSON SIP-TU ke folder khusus sekolah.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <Activity className="w-4 h-4 text-emerald-600 mb-1.5" />
                <div className="font-bold text-slate-900">Kelola &amp; Pantau Aktivitas</div>
                <p className="text-slate-600 mt-0.5">
                  Ubah nama, unduh, pulihkan dari sampah, dan pantau aktivitas Drive dengan aman.
                </p>
              </div>
            </div>

            <div className="pt-2 flex flex-col items-center gap-3 text-center">
              <button
                type="button"
                onClick={() => void handleConnect()}
                disabled={isConnecting}
                className="inline-flex items-center gap-3 px-5 py-2.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 shadow-xs text-sm font-semibold text-slate-800 transition cursor-pointer disabled:opacity-60"
              >
                <GoogleLogoSvg />
                <span>{isConnecting ? 'Menghubungkan...' : 'Sign in with Google'}</span>
              </button>
              <p className="text-[11px] text-slate-500 max-w-md">
                Akses Google Drive hanya digunakan dengan izin Anda selama sesi ini dan tidak disimpan ke penyimpanan lokal peramban.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-sky-900 text-amber-300 flex items-center justify-center shrink-0">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Google Drive</h1>
              <p className="text-xs text-slate-600">
                Terhubung sebagai{' '}
                <strong className="text-slate-900">
                  {about?.user?.emailAddress || sessionInfo.email || 'Akun Google'}
                </strong>
                {quotaStats.limit > 0 && (
                  <>
                    {' '}
                    · Penyimpanan {formatBytes(quotaStats.usage)} dari {formatBytes(quotaStats.limit)}{' '}
                    ({quotaStats.percent}%)
                  </>
                )}
              </p>
              {quotaStats.limit > 0 && (
                <div className="mt-1.5 w-60 max-w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      quotaStats.percent > 85 ? 'bg-rose-500' : 'bg-sky-600'
                    }`}
                    style={{ width: `${quotaStats.percent}%` }}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              onChange={e => void handleUploadFiles(e.target.files)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="px-3 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>{uploading ? 'Mengunggah...' : 'Unggah Berkas'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setNewFolderName('');
                setShowNewFolderModal(true);
              }}
              className="px-3 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5 text-amber-600" />
              <span>Folder Baru</span>
            </button>
            <button
              type="button"
              onClick={() => void handleOpenAppFolder()}
              className="px-3 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Folder SIP-TU</span>
            </button>
            {onExportBackupJson && (
              <button
                type="button"
                onClick={handleUploadBackupJson}
                className="px-3 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Database className="w-3.5 h-3.5" />
                <span>Backup Data ke Drive</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadFiles()}
              title="Muat ulang daftar Drive"
              className="p-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleDisconnect}
              title="Putuskan koneksi Google Drive sesi ini"
              className="px-2.5 py-2 rounded-lg bg-white hover:bg-rose-50 border border-slate-300 hover:border-rose-300 text-slate-700 hover:text-rose-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Putuskan</span>
            </button>
          </div>
        </div>

        {/* Notice banner */}
        {notice && (
          <div
            className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${
              notice.type === 'err'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : notice.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-sky-50 border-sky-200 text-sky-800'
            }`}
          >
            <div className="flex items-center gap-2">
              {notice.type === 'err' ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{notice.text}</span>
            </div>
            <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {busyMessage && (
          <div className="px-3 py-2 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 text-xs flex items-center gap-2">
            <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span>{busyMessage}</span>
          </div>
        )}

        {/* Filter Tabs + Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'folders', label: 'Folder' },
                { id: 'docs', label: 'PDF & Dokumen' },
                { id: 'images', label: 'Gambar' },
                { id: 'starred', label: 'Berbintang' },
                { id: 'trash', label: 'Sampah' },
                { id: 'activity', label: 'Aktivitas' }
              ] as Array<{ id: DriveCategory; label: string }>
            ).map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setCategory(tab.id);
                  if (tab.id !== 'all' && tab.id !== 'folders') {
                    setActiveSearch('');
                    setSearchInput('');
                  }
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  category === tab.id
                    ? 'bg-sky-800 text-white border-sky-800'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {category !== 'activity' && (
            <form
              onSubmit={e => {
                e.preventDefault();
                setActiveSearch(searchInput.trim());
              }}
              className="flex items-center gap-1.5"
            >
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={e => setSearchInput(e.target.value)}
                  placeholder="Cari nama berkas di Drive..."
                  className="pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 outline-none w-56 max-w-full"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      setActiveSearch('');
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold cursor-pointer"
              >
                Cari
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Main Content Card */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        {category !== 'activity' && !activeSearch && category !== 'trash' && category !== 'starred' && (
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center flex-wrap gap-1 text-xs">
            {breadcrumbs.map((bc, idx) => (
              <React.Fragment key={bc.id}>
                {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                <button
                  type="button"
                  onClick={() => setBreadcrumbs(prev => prev.slice(0, idx + 1))}
                  className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                    idx === breadcrumbs.length - 1
                      ? 'text-sky-900 bg-sky-100'
                      : 'text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {bc.name}
                </button>
              </React.Fragment>
            ))}
          </div>
        )}

        {category === 'activity' ? (
          <div className="p-4">
            {loading ? (
              <div className="space-y-2.5">
                {[1, 2, 3, 4].map(i => (
                  <div key={i} className="h-14 rounded-xl bg-slate-100 animate-pulse" />
                ))}
              </div>
            ) : activityError ? (
              <div className="p-6 text-center space-y-2">
                <AlertCircle className="w-7 h-7 text-amber-500 mx-auto" />
                <div className="text-sm font-bold text-slate-800">
                  Riwayat aktivitas belum dapat ditampilkan
                </div>
                <p className="text-xs text-slate-600 max-w-md mx-auto">{activityError}</p>
                <button
                  type="button"
                  onClick={() => void loadFiles()}
                  className="px-3.5 py-1.5 rounded-lg bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Coba Lagi
                </button>
              </div>
            ) : activities.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                Belum ada riwayat aktivitas Google Drive yang tercatat.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {activities.map(act => (
                  <div key={act.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {act.targetName}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        {act.actorLabel} · {act.actionLabel}
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-500 shrink-0">
                      {formatModifiedDate(act.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : loading ? (
          <div className="p-4 space-y-2.5">
            {[1, 2, 3, 4, 5].map(i => (
              <div key={i} className="h-12 rounded-xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : files.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <FolderOpen className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-bold text-slate-700">
              {activeSearch
                ? `Tidak ada berkas yang cocok dengan "${activeSearch}"`
                : category === 'trash'
                  ? 'Folder Sampah Google Drive kosong'
                  : 'Belum ada berkas di lokasi ini'}
            </div>
            <p className="text-xs text-slate-500">
              Unggah berkas baru atau buat folder untuk mulai mengorganisasi arsip sekolah.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  <th className="px-4 py-2.5">Nama</th>
                  <th className="px-3 py-2.5 hidden sm:table-cell">Tipe</th>
                  <th className="px-3 py-2.5 hidden md:table-cell">Ukuran</th>
                  <th className="px-3 py-2.5 hidden lg:table-cell">Diubah</th>
                  <th className="px-4 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {files.map(file => {
                  const isFolder = file.mimeType === DRIVE_FOLDER_MIME;
                  return (
                    <tr key={file.id} className="hover:bg-sky-50/40 transition-colors">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {renderFileIcon(file.mimeType)}
                          {isFolder && category !== 'trash' ? (
                            <button
                              type="button"
                              onClick={() => handleOpenFolder(file)}
                              className="font-semibold text-slate-900 hover:text-sky-700 hover:underline truncate text-left cursor-pointer"
                            >
                              {file.name}
                            </button>
                          ) : (
                            <span className="font-semibold text-slate-900 truncate">
                              {file.name}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 hidden sm:table-cell whitespace-nowrap">
                        {getFriendlyMimeLabel(file.mimeType)}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 hidden md:table-cell whitespace-nowrap font-mono">
                        {isFolder ? '-' : formatBytes(file.size)}
                      </td>
                      <td className="px-3 py-2.5 text-slate-500 hidden lg:table-cell whitespace-nowrap">
                        {formatModifiedDate(file.modifiedTime)}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          {category !== 'trash' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleToggleStar(file)}
                                title={file.starred ? 'Lepas bintang' : 'Tandai bintang'}
                                className="p-1.5 rounded-lg hover:bg-amber-50 text-slate-500 hover:text-amber-500 cursor-pointer"
                              >
                                <Star
                                  className={`w-3.5 h-3.5 ${
                                    file.starred ? 'fill-amber-400 text-amber-500' : ''
                                  }`}
                                />
                              </button>
                              {file.webViewLink && (
                                <a
                                  href={file.webViewLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Buka di Google Drive"
                                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-sky-700"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => handleCopyLink(file)}
                                title="Salin tautan Drive"
                                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-sky-700 cursor-pointer"
                              >
                                {copiedId === file.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                              {!isFolder && (
                                <button
                                  type="button"
                                  onClick={() => void handleDownload(file)}
                                  title="Unduh / Export"
                                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-emerald-700 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setRenameTarget(file);
                                  setRenameValue(file.name);
                                }}
                                title="Ganti nama"
                                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-blue-700 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRequestTrash(file)}
                                title="Pindahkan ke Sampah"
                                className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-500 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleRequestRestore(file)}
                                title="Pulihkan dari Sampah"
                                className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Pulihkan</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRequestDeletePermanent(file)}
                                title="Hapus permanen"
                                className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Hapus</span>
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {nextPageToken && (
              <div className="p-3 border-t border-slate-100 text-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => void loadFiles({ append: true, pageToken: nextPageToken })}
                  className="px-4 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {loadingMore ? 'Memuat...' : 'Muat Lebih Banyak'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal: Folder Baru */}
      {showNewFolderModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={e => void handleCreateFolderSubmit(e)}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Buat Folder Baru</h3>
              <button
                type="button"
                onClick={() => setShowNewFolderModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Folder (di dalam "{currentFolder.name}")
              </label>
              <input
                type="text"
                required
                autoFocus
                value={newFolderName}
                onChange={e => setNewFolderName(e.target.value)}
                placeholder="Contoh: Arsip Surat 2026"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewFolderModal(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-3.5 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer"
              >
                Buat Folder
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Rename */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={handleRenameSubmit}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Ganti Nama Berkas / Folder</h3>
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Baru</label>
              <input
                type="text"
                required
                autoFocus
                value={renameValue}
                onChange={e => setRenameValue(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-3.5 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer"
              >
                Lanjutkan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Explicit Confirmation Modal for all mutating/destructive operations */}
      {confirmDialog && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  confirmDialog.danger
                    ? 'bg-rose-100 text-rose-600'
                    : 'bg-sky-100 text-sky-700'
                }`}
              >
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">{confirmDialog.title}</h3>
                <p className="text-xs text-slate-600 mt-1">{confirmDialog.description}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmDialog(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void executeConfirmDialog()}
                className={`px-3.5 py-2 rounded-lg text-white text-xs font-bold cursor-pointer disabled:opacity-60 ${
                  confirmDialog.danger
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-sky-700 hover:bg-sky-800'
                }`}
              >
                {confirmBusy ? 'Memproses...' : confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
