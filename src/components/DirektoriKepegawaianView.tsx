import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  FolderArchive,
  FolderPlus,
  FolderOpen,
  Upload,
  Search,
  FileText,
  FileSpreadsheet,
  FileImage,
  File as FileIcon,
  Download,
  Eye,
  Trash2,
  Edit3,
  Copy,
  Check,
  X,
  Plus,
  Users,
  Wallet,
  HardDrive,
  Shield,
  ShieldAlert,
  Lock,
  Printer,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Calendar,
  Building2,
  Save,
  UploadCloud,
  Database,
  Link as LinkIcon,
  Clock,
  Calculator
} from 'lucide-react';
import {
  BerkasKategoriId,
  BerkasKerahasiaan,
  BerkasVaultItem,
  DirektoriFolderItem,
  DirektoriKepegawaianBundle,
  GajiPegawaiRecord,
  GajiStatus,
  Guru,
  KgbPegawaiRecord,
  SchoolProfile,
  Tendik,
  User
} from '../types';
import {
  getStoredDirektoriKepegawaian,
  saveStoredDirektoriKepegawaian,
  appendAuditLog
} from '../services/storageService';
import {
  saveBerkasVaultFile,
  getBerkasVaultFile,
  deleteBerkasVaultFile,
  getBerkasVaultStorageStats,
  formatFileSizeBytes
} from '../services/berkasVaultStorage';
import {
  BERKAS_KATEGORI_META,
  JENIS_DOKUMEN_PRESETS,
  MANDATORY_DOSSIER_CHECKLIST,
  BULAN_NAMES_ID,
  formatRupiah,
  computeGajiTotals,
  createInitialDirektoriBundle,
  buildGajiRecordFromGtk
} from '../utils/direktoriBerkasPresets';
import { calculateKgbSchedule, formatMkgLabel } from '../utils/kgbCalculator';
import { formatNamaGelarTu } from '../utils/programKerjaTuPresets';
import { formatTanggalIndoPanjang } from '../utils/cutiSkPresets';
import { OfficialKopSurat } from './OfficialKopSurat';
import { resolveDirectImageUrl } from './ExamCardBarcode';
import { KgbCalculatorPanel } from './KgbCalculatorPanel';

interface DirektoriKepegawaianViewProps {
  profile: SchoolProfile;
  currentUser: User;
  guruList: Guru[];
  tendikList: Tendik[];
  initialFolderId?: string | null;
  onInitialFolderConsumed?: () => void;
}

type ActiveTabId = 'berkas' | 'kepegawaian' | 'gaji' | 'kgb' | 'backup';

type PrintModeState =
  | { type: 'slip'; record: GajiPegawaiRecord }
  | { type: 'rekap'; tahun: number; bulan: number; records: GajiPegawaiRecord[] }
  | { type: 'kgb_rekap'; rows: { rec: KgbPegawaiRecord; calc: ReturnType<typeof calculateKgbSchedule> }[] }
  | null;

interface UnifiedPegawai {
  id: string;
  kategori: 'guru' | 'tendik';
  namaLengkap: string;
  nip: string;
  nuptk: string;
  jabatan: string;
  pangkatGolongan: string;
  statusKepegawaian: string;
  statusAktif: string;
  noHp: string;
  email: string;
  fotoUrl: string;
  raw: Guru | Tendik;
}

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

const KATEGORI_ORDER: BerkasKategoriId[] = [
  'kepegawaian',
  'gaji',
  'berkas_penting',
  'pribadi_gtk',
  'arsip_laporan',
  'kustom'
];

const KERAHASIAAN_META: Record<
  BerkasKerahasiaan,
  { label: string; badgeCls: string; icon: React.ComponentType<{ className?: string }> }
> = {
  Umum: {
    label: 'Umum',
    badgeCls: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: Shield
  },
  'Terbatas TU': {
    label: 'Terbatas TU',
    badgeCls: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: ShieldAlert
  },
  Rahasia: {
    label: 'Rahasia',
    badgeCls: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: Lock
  }
};

const GAJI_STATUS_META: Record<GajiStatus, string> = {
  Draf: 'bg-slate-100 text-slate-700 border-slate-200',
  Proses: 'bg-amber-50 text-amber-800 border-amber-200',
  Dibayar: 'bg-emerald-50 text-emerald-700 border-emerald-200'
};

const getInitials = (name: string): string => {
  const parts = (name || 'P').replace(/[^A-Za-z\s]/g, '').trim().split(/\s+/);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

const getFileIconInfo = (mimeType?: string, fileName?: string) => {
  const mime = (mimeType || '').toLowerCase();
  const ext = (fileName || '').split('.').pop()?.toLowerCase() || '';
  if (mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) {
    return { Icon: FileImage, cls: 'text-purple-600 bg-purple-50' };
  }
  if (
    mime.includes('spreadsheet') ||
    mime.includes('excel') ||
    ['xls', 'xlsx', 'csv'].includes(ext)
  ) {
    return { Icon: FileSpreadsheet, cls: 'text-emerald-600 bg-emerald-50' };
  }
  if (mime.includes('pdf') || ext === 'pdf' || ['doc', 'docx', 'txt'].includes(ext)) {
    return { Icon: FileText, cls: 'text-rose-600 bg-rose-50' };
  }
  return { Icon: FileIcon, cls: 'text-blue-600 bg-blue-50' };
};

const getExpiryStatus = (isoDate?: string): { state: 'expired' | 'soon' | 'ok'; label: string } | null => {
  if (!isoDate) return null;
  const target = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { state: 'expired', label: `Kedaluwarsa (${isoDate})` };
  if (diffDays <= 30) return { state: 'soon', label: `Berakhir ${diffDays} hr lagi` };
  return { state: 'ok', label: `s.d. ${isoDate}` };
};

const checkDossierMatch = (
  items: BerkasVaultItem[],
  matchTokens: string[]
): BerkasVaultItem | undefined => {
  return items.find(b => {
    const hay = `${b.jenisDokumen} ${b.judul} ${(b.tags || []).join(' ')}`.toLowerCase();
    return matchTokens.some(tok => hay.includes(tok));
  });
};

const isSafeHttpUrl = (raw?: string): boolean => {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
};

export const DirektoriKepegawaianView: React.FC<DirektoriKepegawaianViewProps> = ({
  profile,
  currentUser,
  guruList,
  tendikList,
  initialFolderId,
  onInitialFolderConsumed
}) => {
  const [bundle, setBundle] = useState<DirektoriKepegawaianBundle>(getStoredDirektoriKepegawaian);
  const [activeTab, setActiveTab] = useState<ActiveTabId>('berkas');
  const [vaultStats, setVaultStats] = useState<{ fileCount: number; totalBytes: number }>({
    fileCount: 0,
    totalBytes: 0
  });
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' | 'info' } | null>(
    null
  );

  // Berkas Tab state
  const [selectedFolderId, setSelectedFolderId] = useState<string>('ALL');
  const [berkasSearch, setBerkasSearch] = useState('');
  const [filterTahun, setFilterTahun] = useState<string>('ALL');
  const [filterKerahasiaan, setFilterKerahasiaan] = useState<string>('ALL');
  const [filterPegawaiId, setFilterPegawaiId] = useState<string>('ALL');
  const [confirmDeleteBerkasId, setConfirmDeleteBerkasId] = useState<string | null>(null);
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Folder Create Modal
  const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderKategori, setNewFolderKategori] = useState<BerkasKategoriId>('kustom');
  const [newFolderDesc, setNewFolderDesc] = useState('');

  // Upload / Edit Berkas Modal
  const [isBerkasModalOpen, setIsBerkasModalOpen] = useState(false);
  const [editingBerkasId, setEditingBerkasId] = useState<string | null>(null);
  const [selectedUploadFile, setSelectedUploadFile] = useState<File | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isSavingBerkas, setIsSavingBerkas] = useState(false);
  const [berkasForm, setBerkasForm] = useState<{
    judul: string;
    folderId: string;
    kategori: BerkasKategoriId;
    jenisDokumen: string;
    nomorDokumen: string;
    tanggalDokumen: string;
    tahun: number;
    bulan: string;
    masaBerlakuSampai: string;
    pegawaiKey: string; // "" or "guru:<id>" or "tendik:<id>"
    kerahasiaan: BerkasKerahasiaan;
    externalUrl: string;
    catatan: string;
  }>({
    judul: '',
    folderId: 'fld-kepeg-sk',
    kategori: 'kepegawaian',
    jenisDokumen: JENIS_DOKUMEN_PRESETS.kepegawaian[0],
    nomorDokumen: '',
    tanggalDokumen: new Date().toISOString().slice(0, 10),
    tahun: new Date().getFullYear(),
    bulan: String(new Date().getMonth() + 1),
    masaBerlakuSampai: '',
    pegawaiKey: '',
    kerahasiaan: 'Terbatas TU',
    externalUrl: '',
    catatan: ''
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const jsonImportRef = useRef<HTMLInputElement | null>(null);

  // Preview Modal
  const [previewState, setPreviewState] = useState<{
    item: BerkasVaultItem;
    blobUrl: string | null;
    textContent: string | null;
    loading: boolean;
    error: string | null;
  } | null>(null);

  // Kepegawaian Tab state
  const [gtkSearch, setGtkSearch] = useState('');
  const [gtkKategoriFilter, setGtkKategoriFilter] = useState<'ALL' | 'guru' | 'tendik'>('ALL');
  const [gtkStatusFolder, setGtkStatusFolder] = useState<'AKTIF' | 'NONAKTIF'>('AKTIF');
  const [selectedPegawaiKey, setSelectedPegawaiKey] = useState<string | null>(null);

  // Gaji Tab state
  const nowDate = new Date();
  const [gajiTahun, setGajiTahun] = useState<number>(nowDate.getFullYear());
  const [gajiBulan, setGajiBulan] = useState<number>(nowDate.getMonth() + 1);
  const [gajiSearch, setGajiSearch] = useState('');
  const [gajiStatusFilter, setGajiStatusFilter] = useState<string>('ALL');
  const [confirmDeleteGajiId, setConfirmDeleteGajiId] = useState<string | null>(null);
  const [isGajiModalOpen, setIsGajiModalOpen] = useState(false);
  const [editingGaji, setEditingGaji] = useState<GajiPegawaiRecord | null>(null);

  // Print View state
  const [printMode, setPrintMode] = useState<PrintModeState>(null);

  const showToast = useCallback(
    (text: string, tone: 'success' | 'error' | 'info' = 'success') => {
      setToast({ text, tone });
      window.setTimeout(() => {
        setToast(prev => (prev?.text === text ? null : prev));
      }, 4200);
    },
    []
  );

  const refreshVaultStats = useCallback(async () => {
    const stats = await getBerkasVaultStorageStats();
    setVaultStats(stats);
  }, []);

  useEffect(() => {
    void refreshVaultStats();
  }, [refreshVaultStats]);

  useEffect(() => {
    if (initialFolderId) {
      setActiveTab('berkas');
      setSelectedFolderId(initialFolderId);
      onInitialFolderConsumed?.();
    }
  }, [initialFolderId, onInitialFolderConsumed]);

  // Cleanup blob URL when preview closes or unmounts
  useEffect(() => {
    return () => {
      if (previewState?.blobUrl) {
        URL.revokeObjectURL(previewState.blobUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewState?.blobUrl]);

  // Persist helper
  const commitBundle = useCallback((next: DirektoriKepegawaianBundle) => {
    const stamped: DirektoriKepegawaianBundle = {
      ...next,
      updatedAt: new Date().toISOString()
    };
    setBundle(stamped);
    saveStoredDirektoriKepegawaian(stamped);
  }, []);

  // Unified GTK Roster (ALL UPPERCASE names)
  const unifiedGtkList: UnifiedPegawai[] = useMemo(() => {
    const fromGuru: UnifiedPegawai[] = guruList.map(g => ({
      id: g.id,
      kategori: 'guru',
      namaLengkap: formatNamaGelarTu(g.nama, g.gelar),
      nip: g.nip || '',
      nuptk: g.nuptk || '',
      jabatan: g.jabatan || g.mapel || g.mataPelajaran || 'Guru',
      pangkatGolongan: g.pangkatGolongan || '-',
      statusKepegawaian: g.statusKepegawaian || g.status || '-',
      statusAktif: g.statusAktif || 'Aktif',
      noHp: g.noHp || '',
      email: g.email || '',
      fotoUrl: g.fotoUrl || '',
      raw: g
    }));
    const fromTendik: UnifiedPegawai[] = tendikList.map(t => ({
      id: t.id,
      kategori: 'tendik',
      namaLengkap: formatNamaGelarTu(t.nama, t.gelar),
      nip: t.nip || '',
      nuptk: t.nuptk || '',
      jabatan: t.jabatan || t.tugasUtama || 'Tenaga Kependidikan',
      pangkatGolongan: t.pangkatGolongan || '-',
      statusKepegawaian: t.statusKepegawaian || t.status || '-',
      statusAktif: t.statusAktif || 'Aktif',
      noHp: t.noHp || '',
      email: t.email || '',
      fotoUrl: t.fotoUrl || '',
      raw: t
    }));
    return [...fromGuru, ...fromTendik].sort((a, b) =>
      a.namaLengkap.localeCompare(b.namaLengkap, 'id')
    );
  }, [guruList, tendikList]);

  // Select default pegawai in Kepegawaian tab
  useEffect(() => {
    if (!selectedPegawaiKey && unifiedGtkList.length > 0) {
      setSelectedPegawaiKey(`${unifiedGtkList[0].kategori}:${unifiedGtkList[0].id}`);
    }
  }, [selectedPegawaiKey, unifiedGtkList]);

  const folderMap = useMemo(() => {
    const map = new Map<string, DirektoriFolderItem>();
    bundle.folders.forEach(f => map.set(f.id, f));
    return map;
  }, [bundle.folders]);

  const folderCounts = useMemo(() => {
    const map = new Map<string, number>();
    bundle.berkasList.forEach(b => {
      map.set(b.folderId, (map.get(b.folderId) || 0) + 1);
    });
    return map;
  }, [bundle.berkasList]);

  const availableYears = useMemo(() => {
    const set = new Set<number>([nowDate.getFullYear()]);
    bundle.berkasList.forEach(b => {
      if (b.tahun) set.add(b.tahun);
    });
    bundle.gajiList.forEach(g => {
      if (g.tahun) set.add(g.tahun);
    });
    return Array.from(set).sort((a, b) => b - a);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bundle.berkasList, bundle.gajiList]);

  // Filtered Berkas list
  const filteredBerkas = useMemo(() => {
    const q = berkasSearch.trim().toLowerCase();
    return bundle.berkasList
      .filter(b => {
        if (selectedFolderId !== 'ALL' && b.folderId !== selectedFolderId) return false;
        if (filterTahun !== 'ALL' && String(b.tahun) !== filterTahun) return false;
        if (filterKerahasiaan !== 'ALL' && b.kerahasiaan !== filterKerahasiaan) return false;
        if (filterPegawaiId !== 'ALL' && `${b.pegawaiKategori}:${b.pegawaiId}` !== filterPegawaiId) {
          return false;
        }
        if (q) {
          const hay = [
            b.judul,
            b.jenisDokumen,
            b.nomorDokumen,
            b.pegawaiNama,
            b.pegawaiNip,
            b.fileName,
            b.catatan
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }, [
    bundle.berkasList,
    selectedFolderId,
    filterTahun,
    filterKerahasiaan,
    filterPegawaiId,
    berkasSearch
  ]);

  // Open Upload Berkas modal (optionally prefilled)
  const openUploadModal = (opts?: {
    folderId?: string;
    kategori?: BerkasKategoriId;
    jenisDokumen?: string;
    pegawai?: UnifiedPegawai;
  }) => {
    const fallbackFolder =
      (opts?.folderId && folderMap.get(opts.folderId)) ||
      (selectedFolderId !== 'ALL' ? folderMap.get(selectedFolderId) : undefined) ||
      bundle.folders[0];
    const kategori: BerkasKategoriId =
      opts?.kategori || fallbackFolder?.kategori || 'kepegawaian';
    const presets = JENIS_DOKUMEN_PRESETS[kategori] || JENIS_DOKUMEN_PRESETS.kustom;
    setEditingBerkasId(null);
    setSelectedUploadFile(null);
    setBerkasForm({
      judul: opts?.pegawai && opts?.jenisDokumen
        ? `${opts.jenisDokumen} - ${opts.pegawai.namaLengkap}`
        : '',
      folderId: fallbackFolder?.id || 'fld-kepeg-sk',
      kategori,
      jenisDokumen: opts?.jenisDokumen || presets[0],
      nomorDokumen: '',
      tanggalDokumen: new Date().toISOString().slice(0, 10),
      tahun: new Date().getFullYear(),
      bulan: String(new Date().getMonth() + 1),
      masaBerlakuSampai: '',
      pegawaiKey: opts?.pegawai ? `${opts.pegawai.kategori}:${opts.pegawai.id}` : '',
      kerahasiaan: kategori === 'gaji' || kategori === 'pribadi_gtk' ? 'Rahasia' : 'Terbatas TU',
      externalUrl: '',
      catatan: ''
    });
    setIsBerkasModalOpen(true);
  };

  const openEditBerkasModal = (item: BerkasVaultItem) => {
    setEditingBerkasId(item.id);
    setSelectedUploadFile(null);
    setBerkasForm({
      judul: item.judul,
      folderId: item.folderId,
      kategori: item.kategori,
      jenisDokumen: item.jenisDokumen,
      nomorDokumen: item.nomorDokumen || '',
      tanggalDokumen: item.tanggalDokumen || '',
      tahun: item.tahun,
      bulan: item.bulan ? String(item.bulan) : '',
      masaBerlakuSampai: item.masaBerlakuSampai || '',
      pegawaiKey:
        item.pegawaiId && item.pegawaiKategori
          ? `${item.pegawaiKategori}:${item.pegawaiId}`
          : '',
      kerahasiaan: item.kerahasiaan,
      externalUrl: item.externalUrl || '',
      catatan: item.catatan || ''
    });
    setIsBerkasModalOpen(true);
  };

  const handlePickedFile = (file: File | null) => {
    if (!file) return;
    if (file.size > MAX_FILE_SIZE_BYTES) {
      showToast(
        `Ukuran file terlalu besar (${formatFileSizeBytes(file.size)}). Batas brankas lokal adalah 15 MB.`,
        'error'
      );
      return;
    }
    setSelectedUploadFile(file);
    if (!berkasForm.judul.trim()) {
      const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      setBerkasForm(prev => ({ ...prev, judul: baseName }));
    }
  };

  const handleSaveBerkas = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!berkasForm.judul.trim()) {
      showToast('Judul dokumen wajib diisi.', 'error');
      return;
    }
    if (berkasForm.externalUrl.trim() && !isSafeHttpUrl(berkasForm.externalUrl.trim())) {
      showToast('Tautan cloud harus diawali https:// atau http://.', 'error');
      return;
    }

    setIsSavingBerkas(true);
    try {
      const nowIso = new Date().toISOString();
      const targetId = editingBerkasId || `brk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const existing = editingBerkasId
        ? bundle.berkasList.find(b => b.id === editingBerkasId)
        : undefined;

      let fileMeta: Pick<
        BerkasVaultItem,
        'fileName' | 'mimeType' | 'sizeBytes' | 'hasLocalBinary'
      > = {
        fileName: existing?.fileName,
        mimeType: existing?.mimeType,
        sizeBytes: existing?.sizeBytes,
        hasLocalBinary: existing?.hasLocalBinary
      };

      if (selectedUploadFile) {
        const saved = await saveBerkasVaultFile(targetId, selectedUploadFile);
        fileMeta = {
          fileName: saved.fileName,
          mimeType: saved.mimeType,
          sizeBytes: saved.sizeBytes,
          hasLocalBinary: saved.storedInIdb
        };
        if (!saved.storedInIdb) {
          showToast(
            'Metadata tersimpan, namun browser membatasi penyimpanan file biner lokal (IndexedDB). Gunakan tautan cloud sebagai cadangan.',
            'info'
          );
        }
      }

      const [pegKat, pegId] = berkasForm.pegawaiKey
        ? (berkasForm.pegawaiKey.split(':') as ['guru' | 'tendik', string])
        : [undefined, undefined];
      const matchedPegawai =
        pegKat && pegId
          ? unifiedGtkList.find(p => p.kategori === pegKat && p.id === pegId)
          : undefined;

      const selectedFolder = folderMap.get(berkasForm.folderId);
      const nextItem: BerkasVaultItem = {
        id: targetId,
        judul: berkasForm.judul.trim(),
        folderId: berkasForm.folderId,
        kategori: selectedFolder?.kategori || berkasForm.kategori,
        jenisDokumen: berkasForm.jenisDokumen.trim() || 'Dokumen Umum',
        nomorDokumen: berkasForm.nomorDokumen.trim() || undefined,
        tanggalDokumen: berkasForm.tanggalDokumen || undefined,
        tahun: Number(berkasForm.tahun) || nowDate.getFullYear(),
        bulan: berkasForm.bulan ? Number(berkasForm.bulan) : undefined,
        masaBerlakuSampai: berkasForm.masaBerlakuSampai || undefined,
        pegawaiId: matchedPegawai?.id,
        pegawaiKategori: matchedPegawai?.kategori,
        pegawaiNama: matchedPegawai?.namaLengkap,
        pegawaiNip: matchedPegawai?.nip || undefined,
        kerahasiaan: berkasForm.kerahasiaan,
        ...fileMeta,
        externalUrl: berkasForm.externalUrl.trim() || undefined,
        catatan: berkasForm.catatan.trim() || undefined,
        uploadedBy: existing?.uploadedBy || currentUser.name,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso
      };

      const nextList = existing
        ? bundle.berkasList.map(b => (b.id === targetId ? nextItem : b))
        : [nextItem, ...bundle.berkasList];

      commitBundle({ ...bundle, berkasList: nextList });
      appendAuditLog(
        existing ? 'EDIT_BERKAS_DIREKTORI' : 'UNGGAH_BERKAS_DIREKTORI',
        `${existing ? 'Memperbarui' : 'Menyimpan'} berkas "${nextItem.judul}" pada folder ${
          selectedFolder?.nama || '-'
        }.`
      );
      await refreshVaultStats();
      setIsBerkasModalOpen(false);
      setSelectedUploadFile(null);
      showToast(existing ? 'Metadata berkas diperbarui.' : 'Berkas berhasil disimpan ke direktori.');
    } finally {
      setIsSavingBerkas(false);
    }
  };

  const handleDeleteBerkas = async (item: BerkasVaultItem) => {
    await deleteBerkasVaultFile(item.id);
    const nextList = bundle.berkasList.filter(b => b.id !== item.id);
    commitBundle({ ...bundle, berkasList: nextList });
    appendAuditLog('HAPUS_BERKAS_DIREKTORI', `Menghapus berkas "${item.judul}".`);
    setConfirmDeleteBerkasId(null);
    await refreshVaultStats();
    showToast('Berkas berhasil dihapus dari repositori.');
  };

  const handleDownloadBerkas = async (item: BerkasVaultItem) => {
    if (!item.hasLocalBinary) {
      showToast('File fisik tidak tersimpan di perangkat ini. Gunakan tautan cloud jika tersedia.', 'info');
      return;
    }
    const rec = await getBerkasVaultFile(item.id);
    if (!rec) {
      showToast('File biner tidak ditemukan pada penyimpanan browser ini.', 'error');
      return;
    }
    const blob = new Blob([rec.buffer], { type: rec.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = rec.fileName || item.fileName || item.judul;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handlePreviewBerkas = async (item: BerkasVaultItem) => {
    if (previewState?.blobUrl) {
      URL.revokeObjectURL(previewState.blobUrl);
    }
    setPreviewState({ item, blobUrl: null, textContent: null, loading: true, error: null });

    if (!item.hasLocalBinary) {
      setPreviewState({
        item,
        blobUrl: null,
        textContent: null,
        loading: false,
        error: item.externalUrl
          ? 'Berkas ini ditautkan ke penyimpanan cloud eksternal.'
          : 'Tidak ada lampiran file fisik pada entri metadata ini.'
      });
      return;
    }

    const rec = await getBerkasVaultFile(item.id);
    if (!rec) {
      setPreviewState({
        item,
        blobUrl: null,
        textContent: null,
        loading: false,
        error: 'File fisik tidak ditemukan pada browser ini (mungkin berasal dari perangkat lain).'
      });
      return;
    }

    const mime = (rec.mimeType || '').toLowerCase();
    const ext = (rec.fileName || '').split('.').pop()?.toLowerCase() || '';
    if (mime.startsWith('text/') || ['txt', 'csv', 'json', 'log'].includes(ext)) {
      const text = new TextDecoder('utf-8').decode(rec.buffer);
      setPreviewState({
        item,
        blobUrl: null,
        textContent: text.slice(0, 25000),
        loading: false,
        error: null
      });
      return;
    }

    const blob = new Blob([rec.buffer], { type: rec.mimeType });
    const blobUrl = URL.createObjectURL(blob);
    setPreviewState({ item, blobUrl, textContent: null, loading: false, error: null });
  };

  const closePreview = () => {
    if (previewState?.blobUrl) {
      URL.revokeObjectURL(previewState.blobUrl);
    }
    setPreviewState(null);
  };

  const handleCopyUrl = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      showToast('Tautan cloud disalin ke papan klip.');
      window.setTimeout(() => setCopiedId(prev => (prev === id ? null : prev)), 2000);
    } catch {
      showToast('Gagal menyalin tautan secara otomatis.', 'error');
    }
  };

  // Folder CRUD
  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newFolderName.trim();
    if (!name) return;
    const newFolder: DirektoriFolderItem = {
      id: `fld-kustom-${Date.now()}`,
      nama: name,
      kategori: newFolderKategori,
      deskripsi: newFolderDesc.trim() || undefined,
      isDefault: false
    };
    commitBundle({ ...bundle, folders: [...bundle.folders, newFolder] });
    setSelectedFolderId(newFolder.id);
    setNewFolderName('');
    setNewFolderDesc('');
    setIsFolderModalOpen(false);
    showToast(`Folder "${name}" berhasil ditambahkan.`);
  };

  const handleDeleteFolder = (folder: DirektoriFolderItem) => {
    if (folder.isDefault) return;
    const countInside = bundle.berkasList.filter(b => b.folderId === folder.id).length;
    if (countInside > 0) {
      showToast('Folder tidak dapat dihapus karena masih berisi berkas.', 'error');
      setConfirmDeleteFolderId(null);
      return;
    }
    commitBundle({
      ...bundle,
      folders: bundle.folders.filter(f => f.id !== folder.id)
    });
    if (selectedFolderId === folder.id) setSelectedFolderId('ALL');
    setConfirmDeleteFolderId(null);
    showToast(`Folder "${folder.nama}" dihapus.`);
  };

  // Kepegawaian Tab derived data
  const gtkFolderCounts = useMemo(() => {
    const aktif = unifiedGtkList.filter(p => !p.statusAktif || p.statusAktif === 'Aktif');
    const nonaktif = unifiedGtkList.filter(p => p.statusAktif && p.statusAktif !== 'Aktif');
    return {
      aktifAll: aktif.length,
      aktifGuru: aktif.filter(p => p.kategori === 'guru').length,
      aktifTendik: aktif.filter(p => p.kategori === 'tendik').length,
      nonaktifAll: nonaktif.length,
      nonaktifGuru: nonaktif.filter(p => p.kategori === 'guru').length,
      nonaktifTendik: nonaktif.filter(p => p.kategori === 'tendik').length
    };
  }, [unifiedGtkList]);

  const filteredGtk = useMemo(() => {
    const q = gtkSearch.trim().toLowerCase();
    return unifiedGtkList.filter(p => {
      const isNonaktif = Boolean(p.statusAktif && p.statusAktif !== 'Aktif');
      if (gtkStatusFolder === 'AKTIF' && isNonaktif) return false;
      if (gtkStatusFolder === 'NONAKTIF' && !isNonaktif) return false;
      if (gtkKategoriFilter !== 'ALL' && p.kategori !== gtkKategoriFilter) return false;
      if (q) {
        const hay = `${p.namaLengkap} ${p.nip} ${p.jabatan} ${p.statusKepegawaian} ${p.statusAktif}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [unifiedGtkList, gtkSearch, gtkKategoriFilter, gtkStatusFolder]);

  const activePegawai = useMemo(() => {
    if (!selectedPegawaiKey) return null;
    return (
      unifiedGtkList.find(p => `${p.kategori}:${p.id}` === selectedPegawaiKey) || null
    );
  }, [selectedPegawaiKey, unifiedGtkList]);

  const activePegawaiBerkas = useMemo(() => {
    if (!activePegawai) return [];
    return bundle.berkasList
      .filter(b => b.pegawaiId === activePegawai.id && b.pegawaiKategori === activePegawai.kategori)
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }, [bundle.berkasList, activePegawai]);

  const activePegawaiGaji = useMemo(() => {
    if (!activePegawai) return [];
    return bundle.gajiList
      .filter(g => g.pegawaiId === activePegawai.id && g.pegawaiKategori === activePegawai.kategori)
      .sort((a, b) => b.tahun * 100 + b.bulan - (a.tahun * 100 + a.bulan));
  }, [bundle.gajiList, activePegawai]);

  // Gaji Tab derived data
  const periodGajiList = useMemo(() => {
    const q = gajiSearch.trim().toLowerCase();
    return bundle.gajiList
      .filter(g => g.tahun === gajiTahun && g.bulan === gajiBulan)
      .filter(g => {
        if (gajiStatusFilter !== 'ALL' && g.status !== gajiStatusFilter) return false;
        if (q) {
          const hay = `${g.pegawaiNama} ${g.pegawaiNip || ''} ${g.jabatan} ${g.statusKepegawaian}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.pegawaiNama.localeCompare(b.pegawaiNama, 'id'));
  }, [bundle.gajiList, gajiTahun, gajiBulan, gajiSearch, gajiStatusFilter]);

  const periodGajiTotals = useMemo(() => {
    const list = bundle.gajiList.filter(g => g.tahun === gajiTahun && g.bulan === gajiBulan);
    return list.reduce(
      (acc, g) => ({
        count: acc.count + 1,
        kotor: acc.kotor + (Number(g.totalKotor) || 0),
        potongan: acc.potongan + (Number(g.totalPotongan) || 0),
        bersih: acc.bersih + (Number(g.gajiBersih) || 0),
        dibayar: acc.dibayar + (g.status === 'Dibayar' ? 1 : 0)
      }),
      { count: 0, kotor: 0, potongan: 0, bersih: 0, dibayar: 0 }
    );
  }, [bundle.gajiList, gajiTahun, gajiBulan]);

  const handleSyncGajiFromGtk = () => {
    if (unifiedGtkList.length === 0) {
      showToast('Data Master Guru & Tendik masih kosong.', 'error');
      return;
    }
    const existingKeys = new Set(
      bundle.gajiList
        .filter(g => g.tahun === gajiTahun && g.bulan === gajiBulan && g.pegawaiId)
        .map(g => `${g.pegawaiKategori}:${g.pegawaiId}`)
    );
    const additions: GajiPegawaiRecord[] = [];
    unifiedGtkList.forEach(p => {
      if (p.statusAktif && p.statusAktif !== 'Aktif') return;
      const key = `${p.kategori}:${p.id}`;
      if (!existingKeys.has(key)) {
        additions.push(buildGajiRecordFromGtk(p.raw, p.kategori, gajiTahun, gajiBulan));
      }
    });
    if (additions.length === 0) {
      showToast(`Seluruh pegawai aktif sudah tercatat untuk ${BULAN_NAMES_ID[gajiBulan - 1]} ${gajiTahun}.`, 'info');
      return;
    }
    commitBundle({ ...bundle, gajiList: [...bundle.gajiList, ...additions] });
    appendAuditLog(
      'SINKRON_DAFTAR_GAJI',
      `Menambahkan ${additions.length} pegawai dari Master GTK ke daftar gaji ${BULAN_NAMES_ID[gajiBulan - 1]} ${gajiTahun}.`
    );
    showToast(`${additions.length} pegawai ditambahkan ke periode ${BULAN_NAMES_ID[gajiBulan - 1]} ${gajiTahun}.`);
  };

  const openAddGajiModal = () => {
    setEditingGaji({
      id: `gaji-${gajiTahun}-${String(gajiBulan).padStart(2, '0')}-manual-${Date.now()}`,
      tahun: gajiTahun,
      bulan: gajiBulan,
      pegawaiNama: '',
      pegawaiNip: '',
      jabatan: '',
      statusKepegawaian: 'PNS',
      pangkatGolongan: '-',
      nomorRekening: '',
      gajiPokok: 0,
      tunjanganKeluarga: 0,
      tunjanganJabatan: 0,
      tunjanganLain: 0,
      potonganWajib: 0,
      potonganPajak: 0,
      potonganLain: 0,
      totalKotor: 0,
      totalPotongan: 0,
      gajiBersih: 0,
      status: 'Draf',
      updatedAt: new Date().toISOString()
    });
    setIsGajiModalOpen(true);
  };

  const openEditGajiModal = (rec: GajiPegawaiRecord) => {
    setEditingGaji({ ...rec });
    setIsGajiModalOpen(true);
  };

  const handleSaveGaji = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGaji || !editingGaji.pegawaiNama.trim()) {
      showToast('Nama pegawai wajib diisi.', 'error');
      return;
    }
    const totals = computeGajiTotals(editingGaji);
    const finalized: GajiPegawaiRecord = {
      ...editingGaji,
      pegawaiNama: editingGaji.pegawaiNama.trim().toUpperCase(),
      ...totals,
      updatedAt: new Date().toISOString()
    };
    const exists = bundle.gajiList.some(g => g.id === finalized.id);
    const nextList = exists
      ? bundle.gajiList.map(g => (g.id === finalized.id ? finalized : g))
      : [finalized, ...bundle.gajiList];
    commitBundle({ ...bundle, gajiList: nextList });
    appendAuditLog(
      exists ? 'EDIT_DATA_GAJI' : 'TAMBAH_DATA_GAJI',
      `Menyimpan data gaji ${finalized.pegawaiNama} periode ${BULAN_NAMES_ID[finalized.bulan - 1]} ${finalized.tahun}.`
    );
    setIsGajiModalOpen(false);
    setEditingGaji(null);
    showToast('Data gaji berhasil disimpan.');
  };

  const handleDeleteGaji = (id: string) => {
    commitBundle({
      ...bundle,
      gajiList: bundle.gajiList.filter(g => g.id !== id)
    });
    setConfirmDeleteGajiId(null);
    showToast('Data gaji berhasil dihapus.');
  };

  // Exports
  const handleExportIndeksBerkasExcel = () => {
    const rows = bundle.berkasList.map((b, i) => ({
      No: i + 1,
      Judul: b.judul,
      Folder: folderMap.get(b.folderId)?.nama || b.folderId,
      Kategori: BERKAS_KATEGORI_META[b.kategori]?.label || b.kategori,
      'Jenis Dokumen': b.jenisDokumen,
      'Nomor Dokumen': b.nomorDokumen || '',
      Tanggal: b.tanggalDokumen || '',
      Tahun: b.tahun,
      Bulan: b.bulan ? BULAN_NAMES_ID[b.bulan - 1] : '',
      'Masa Berlaku': b.masaBerlakuSampai || '',
      Pegawai: b.pegawaiNama || '',
      NIP: b.pegawaiNip || '',
      Kerahasiaan: b.kerahasiaan,
      'Nama File': b.fileName || '',
      Ukuran: formatFileSizeBytes(b.sizeBytes),
      'Tautan Cloud': b.externalUrl || '',
      Catatan: b.catatan || '',
      Diunggah: b.uploadedBy || ''
    }));
    const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ Keterangan: 'Belum ada berkas tercatat' }]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Indeks Berkas');
    XLSX.writeFile(wb, `Indeks_Direktori_SMAN9_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast('Indeks berkas berhasil diekspor ke Excel.');
  };

  const handleExportGajiExcel = () => {
    const rows = periodGajiList.map((g, i) => ({
      No: i + 1,
      Periode: `${BULAN_NAMES_ID[g.bulan - 1]} ${g.tahun}`,
      'Nama Pegawai': g.pegawaiNama,
      NIP: g.pegawaiNip || '',
      Jabatan: g.jabatan,
      Status: g.statusKepegawaian,
      'Pangkat/Gol': g.pangkatGolongan || '',
      'No. Rekening': g.nomorRekening || '',
      'Gaji Pokok': g.gajiPokok,
      'Tunj. Keluarga': g.tunjanganKeluarga,
      'Tunj. Jabatan/TPG': g.tunjanganJabatan,
      'Tunj. Lainnya': g.tunjanganLain,
      'Total Kotor': g.totalKotor,
      'Pot. Wajib/BPJS': g.potonganWajib,
      'Pot. Pajak PPh 21': g.potonganPajak,
      'Pot. Lainnya': g.potonganLain,
      'Total Potongan': g.totalPotongan,
      'Gaji Bersih': g.gajiBersih,
      'Status Bayar': g.status,
      'Tgl Bayar': g.tanggalBayar || '',
      Catatan: g.catatan || ''
    }));
    const ws = XLSX.utils.json_to_sheet(
      rows.length > 0 ? rows : [{ Keterangan: `Belum ada data gaji ${BULAN_NAMES_ID[gajiBulan - 1]} ${gajiTahun}` }]
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Gaji ${BULAN_NAMES_ID[gajiBulan - 1]}`);
    XLSX.writeFile(
      wb,
      `Rekap_Gaji_SMAN9_${gajiTahun}_${String(gajiBulan).padStart(2, '0')}.xlsx`
    );
    showToast('Rekap gaji bulanan berhasil diekspor ke Excel.');
  };

  const handleExportJsonBackup = () => {
    const payload = {
      app: 'SIP-TU SMAN 9 Surabaya',
      module: 'direktori_kepegawaian',
      exportedAt: new Date().toISOString(),
      exportedBy: currentUser.name,
      data: bundle
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Backup_Direktori_Gaji_SMAN9_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Backup JSON metadata & gaji berhasil diunduh.');
  };

  const handleImportJsonBackup = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const source = parsed?.data || parsed;
      if (!source || !Array.isArray(source.folders) || !Array.isArray(source.berkasList)) {
        showToast('Format file JSON backup tidak valid.', 'error');
        return;
      }
      const next: DirektoriKepegawaianBundle = {
        folders: source.folders.length > 0 ? source.folders : createInitialDirektoriBundle().folders,
        berkasList: Array.isArray(source.berkasList) ? source.berkasList : [],
        gajiList: Array.isArray(source.gajiList) ? source.gajiList : [],
        kgbRecords: Array.isArray(source.kgbRecords) ? source.kgbRecords : [],
        updatedAt: new Date().toISOString()
      };
      commitBundle(next);
      appendAuditLog(
        'PULIHKAN_DIREKTORI',
        `Memulihkan ${next.berkasList.length} indeks berkas & ${next.gajiList.length} data gaji dari JSON.`
      );
      showToast(
        `Berhasil memulihkan ${next.berkasList.length} berkas dan ${next.gajiList.length} entri gaji.`
      );
    } catch {
      showToast('Gagal membaca file JSON backup.', 'error');
    }
  };

  const triggerPrint = (mode: PrintModeState) => {
    setPrintMode(mode);
    window.setTimeout(() => {
      window.print();
    }, 150);
  };

  const editingGajiTotals = editingGaji ? computeGajiTotals(editingGaji) : null;

  return (
    <div className="space-y-4">
      {/* MAIN INTERACTIVE UI (hidden when printing official slip/recap) */}
      <div className={printMode ? 'print:hidden space-y-4' : 'space-y-4'}>
        {/* Toast notification */}
        {toast && (
          <div
            className={`p-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 shadow-sm ${
              toast.tone === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : toast.tone === 'info'
                  ? 'bg-blue-50 border-blue-200 text-blue-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.tone === 'error' ? (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              ) : (
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 ${
                    toast.tone === 'info' ? 'text-blue-600' : 'text-emerald-600'
                  }`}
                />
              )}
              <span>{toast.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="p-0.5 text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Header Banner */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center shrink-0 shadow-sm">
                <FolderArchive className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                  Direktori Kepegawaian, Gaji &amp; Berkas Penting
                </h1>
                <p className="text-xs text-slate-600 mt-0.5">
                  Sistem repositori digital {profile.namaSekolah} untuk arsip SK, dokumen pribadi GTK, daftar/slip gaji, dan berkas penting sekolah.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openUploadModal()}
                className="px-3.5 py-2 text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white rounded-lg flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Unggah Berkas</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  commitBundle({ ...bundle });
                  showToast('Indeks direktori & data gaji disimpan ke repositori.');
                }}
                className="px-3 py-2 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-emerald-700" />
                <span>Simpan Repositori</span>
              </button>
              <button
                type="button"
                onClick={handleExportIndeksBerkasExcel}
                className="px-3 py-2 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>Ekspor Excel</span>
              </button>
            </div>
          </div>

          {/* Live Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-100">
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/70">
              <div className="text-[11px] text-slate-500 font-medium">Total Berkas Tercatat</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                {bundle.berkasList.length}
                <span className="text-xs font-normal text-slate-500 ml-1.5">
                  di {bundle.folders.length} folder
                </span>
              </div>
            </div>
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/70">
              <div className="text-[11px] text-slate-500 font-medium">Brankas File Fisik (Lokal)</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                {vaultStats.fileCount}
                <span className="text-xs font-normal text-slate-500 ml-1.5">
                  file · {formatFileSizeBytes(vaultStats.totalBytes)}
                </span>
              </div>
            </div>
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/70">
              <div className="text-[11px] text-slate-500 font-medium">Pegawai di Direktori GTK</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                {unifiedGtkList.length}
                <span className="text-xs font-normal text-slate-500 ml-1.5">
                  ({guruList.length} Guru · {tendikList.length} Tendik)
                </span>
              </div>
            </div>
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/70">
              <div className="text-[11px] text-slate-500 font-medium">Arsip Slip / Data Gaji</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                {bundle.gajiList.length}
                <span className="text-xs font-normal text-slate-500 ml-1.5">entri tersimpan</span>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200 shadow-xs">
          {(
            [
              { id: 'berkas', label: '1. Folder & Berkas Penting', icon: FolderOpen },
              { id: 'kepegawaian', label: '2. Direktori Kepegawaian (GTK)', icon: Users },
              { id: 'gaji', label: '3. Repositori Gaji & Slip', icon: Wallet },
              { id: 'kgb', label: '4. Masa Kerja & Gaji Berkala (PNS/P3K)', icon: Calculator },
              { id: 'backup', label: '5. Penyimpanan & Backup', icon: HardDrive }
            ] as const
          ).map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-amber-400' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* ================= TAB 1: FOLDER & BERKAS PENTING ================= */}
        {activeTab === 'berkas' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left Folder Tree */}
            <aside className="lg:col-span-4 xl:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-xs p-3.5 space-y-3">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Struktur Folder
                </h2>
                <button
                  type="button"
                  onClick={() => setIsFolderModalOpen(true)}
                  className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 px-2 py-1 rounded-md flex items-center gap-1 cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>Folder Baru</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setSelectedFolderId('ALL')}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  selectedFolderId === 'ALL'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2">
                  <FolderArchive className="w-3.5 h-3.5" />
                  <span>Semua Berkas</span>
                </span>
                <span
                  className={`text-[10.5px] font-mono tabular-nums px-1.5 py-0.5 rounded ${
                    selectedFolderId === 'ALL' ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                  }`}
                >
                  {bundle.berkasList.length}
                </span>
              </button>

              <div className="space-y-3 max-h-[540px] overflow-y-auto pr-0.5">
                {KATEGORI_ORDER.map(catId => {
                  const folders = bundle.folders.filter(f => f.kategori === catId);
                  if (folders.length === 0) return null;
                  const meta = BERKAS_KATEGORI_META[catId];
                  return (
                    <div key={catId} className="space-y-1">
                      <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {meta.label}
                      </div>
                      {folders.map(folder => {
                        const isSelected = selectedFolderId === folder.id;
                        const count = folderCounts.get(folder.id) || 0;
                        return (
                          <div key={folder.id} className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setSelectedFolderId(folder.id)}
                              className={`flex-1 min-w-0 flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-blue-50 text-blue-900 font-semibold border border-blue-200'
                                  : 'text-slate-700 hover:bg-slate-50 border border-transparent'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <FolderOpen
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    isSelected ? 'text-blue-600' : 'text-amber-500'
                                  }`}
                                />
                                <span className="truncate text-left">{folder.nama}</span>
                              </span>
                              <span className="text-[10.5px] font-mono text-slate-500 tabular-nums ml-1.5">
                                {count}
                              </span>
                            </button>
                            {!folder.isDefault && (
                              confirmDeleteFolderId === folder.id ? (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteFolder(folder)}
                                  className="px-1.5 py-1 text-[10px] font-bold bg-rose-600 text-white rounded cursor-pointer"
                                  title="Konfirmasi hapus folder"
                                >
                                  Hapus
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteFolderId(folder.id)}
                                  className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                                  title="Hapus folder kustom"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </aside>

            {/* Right File List */}
            <section className="lg:col-span-8 xl:col-span-9 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-100 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      {selectedFolderId === 'ALL'
                        ? 'Seluruh Berkas Repositori'
                        : folderMap.get(selectedFolderId)?.nama || 'Folder'}
                    </h2>
                    {selectedFolderId !== 'ALL' && folderMap.get(selectedFolderId)?.deskripsi && (
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {folderMap.get(selectedFolderId)?.deskripsi}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openUploadModal()}
                    className="px-3 py-1.5 text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Unggah di Folder Ini</span>
                  </button>
                </div>

                {/* Filters */}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={berkasSearch}
                      onChange={e => setBerkasSearch(e.target.value)}
                      placeholder="Cari judul, nomor, NIP, nama..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <select
                    value={filterPegawaiId}
                    onChange={e => setFilterPegawaiId(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="ALL">Semua Pegawai / Umum</option>
                    {unifiedGtkList.map(p => (
                      <option key={`${p.kategori}:${p.id}`} value={`${p.kategori}:${p.id}`}>
                        {p.namaLengkap} ({p.kategori === 'guru' ? 'Guru' : 'Tendik'})
                      </option>
                    ))}
                  </select>
                  <select
                    value={filterTahun}
                    onChange={e => setFilterTahun(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="ALL">Semua Tahun</option>
                    {availableYears.map(yr => (
                      <option key={yr} value={String(yr)}>
                        Tahun {yr}
                      </option>
                    ))}
                  </select>
                  <select
                    value={filterKerahasiaan}
                    onChange={e => setFilterKerahasiaan(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="ALL">Semua Kerahasiaan</option>
                    <option value="Umum">Umum</option>
                    <option value="Terbatas TU">Terbatas TU</option>
                    <option value="Rahasia">Rahasia</option>
                  </select>
                </div>
              </div>

              {filteredBerkas.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                    <UploadCloud className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-800">
                      {bundle.berkasList.length === 0
                        ? 'Belum ada berkas di direktori ini'
                        : 'Tidak ada berkas sesuai filter pencarian'}
                    </p>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Unggah file PDF, foto scan (JPG/PNG), Excel, Word, atau simpan tautan cloud untuk arsip kepegawaian, gaji, dan dokumen penting sekolah.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openUploadModal()}
                    className="px-4 py-2 text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Unggah Berkas Pertama</span>
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-500 uppercase text-[10.5px] tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Berkas &amp; Jenis Dokumen</th>
                        <th className="py-2.5 px-3 font-semibold">Pegawai / Pemilik</th>
                        <th className="py-2.5 px-3 font-semibold">Periode &amp; Status</th>
                        <th className="py-2.5 px-3 font-semibold">Keamanan</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredBerkas.map(item => {
                        const { Icon, cls } = getFileIconInfo(item.mimeType, item.fileName);
                        const sec = KERAHASIAAN_META[item.kerahasiaan];
                        const SecIcon = sec.icon;
                        const expiry = getExpiryStatus(item.masaBerlakuSampai);
                        const folderName = folderMap.get(item.folderId)?.nama || item.kategori;

                        return (
                          <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3 px-4">
                              <div className="flex items-start gap-2.5">
                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${cls}`}>
                                  <Icon className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-900 leading-snug">
                                    {item.judul}
                                  </div>
                                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                                    <span>{item.jenisDokumen}</span>
                                    {item.nomorDokumen && (
                                      <span className="font-mono text-slate-600">
                                        No: {item.nomorDokumen}
                                      </span>
                                    )}
                                    <span className="text-slate-400">· {folderName}</span>
                                  </div>
                                  <div className="text-[10.5px] text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                                    {item.fileName ? (
                                      <span className="text-slate-600">
                                        {item.fileName} ({formatFileSizeBytes(item.sizeBytes)})
                                      </span>
                                    ) : (
                                      <span>Metadata saja</span>
                                    )}
                                    {item.externalUrl && (
                                      <span className="inline-flex items-center gap-1 text-blue-600 font-medium">
                                        <LinkIcon className="w-3 h-3" />
                                        Tautan Cloud
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              {item.pegawaiNama ? (
                                <div>
                                  <div className="font-semibold text-slate-800">{item.pegawaiNama}</div>
                                  {item.pegawaiNip && (
                                    <div className="text-[10.5px] font-mono text-slate-500">
                                      NIP. {item.pegawaiNip}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-400 italic">Dokumen Sekolah / Umum</span>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              <div className="text-slate-800 font-medium tabular-nums">
                                {item.bulan ? `${BULAN_NAMES_ID[item.bulan - 1]} ` : ''}
                                {item.tahun}
                              </div>
                              {item.tanggalDokumen && (
                                <div className="text-[10.5px] text-slate-500 tabular-nums">
                                  {item.tanggalDokumen}
                                </div>
                              )}
                              {expiry && (
                                <span
                                  className={`inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                    expiry.state === 'expired'
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : expiry.state === 'soon'
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : 'bg-slate-50 text-slate-600 border-slate-200'
                                  }`}
                                >
                                  <Clock className="w-2.5 h-2.5" />
                                  {expiry.label}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${sec.badgeCls}`}
                              >
                                <SecIcon className="w-3 h-3" />
                                {sec.label}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => void handlePreviewBerkas(item)}
                                  title="Pratinjau berkas"
                                  className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                {item.hasLocalBinary && (
                                  <button
                                    type="button"
                                    onClick={() => void handleDownloadBerkas(item)}
                                    title="Unduh file fisik"
                                    className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-md cursor-pointer"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {item.externalUrl && isSafeHttpUrl(item.externalUrl) && (
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyUrl(item.id, item.externalUrl!)}
                                    title="Salin tautan cloud"
                                    className="p-1.5 text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 rounded-md cursor-pointer"
                                  >
                                    {copiedId === item.id ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openEditBerkasModal(item)}
                                  title="Edit metadata"
                                  className="p-1.5 text-slate-600 hover:text-amber-700 hover:bg-amber-50 rounded-md cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                {confirmDeleteBerkasId === item.id ? (
                                  <div className="flex items-center gap-1 ml-1">
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteBerkas(item)}
                                      className="px-2 py-1 text-[10px] font-bold bg-rose-600 text-white rounded cursor-pointer"
                                    >
                                      Ya, Hapus
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteBerkasId(null)}
                                      className="px-1.5 py-1 text-[10px] text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                                    >
                                      Batal
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteBerkasId(item.id)}
                                    title="Hapus berkas"
                                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* ================= TAB 2: DIREKTORI KEPEGAWAIAN (GTK) ================= */}
        {activeTab === 'kepegawaian' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Employee Roster */}
            <aside className="lg:col-span-5 xl:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-3.5 border-b border-slate-100 space-y-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={gtkSearch}
                    onChange={e => setGtkSearch(e.target.value)}
                    placeholder="Cari nama pegawai, NIP, jabatan..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setGtkStatusFolder('AKTIF')}
                    className={`px-2 py-1.5 rounded-md text-[11px] font-bold border cursor-pointer transition-colors ${
                      gtkStatusFolder === 'AKTIF'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Folder Aktif ({gtkFolderCounts.aktifAll})
                  </button>
                  <button
                    type="button"
                    onClick={() => setGtkStatusFolder('NONAKTIF')}
                    className={`px-2 py-1.5 rounded-md text-[11px] font-bold border cursor-pointer transition-colors ${
                      gtkStatusFolder === 'NONAKTIF'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Folder Nonaktif ({gtkFolderCounts.nonaktifAll})
                  </button>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(
                    [
                      {
                        id: 'ALL',
                        label: `Semua (${gtkStatusFolder === 'NONAKTIF' ? gtkFolderCounts.nonaktifAll : gtkFolderCounts.aktifAll})`
                      },
                      {
                        id: 'guru',
                        label: `Guru (${gtkStatusFolder === 'NONAKTIF' ? gtkFolderCounts.nonaktifGuru : gtkFolderCounts.aktifGuru})`
                      },
                      {
                        id: 'tendik',
                        label: `Tendik (${gtkStatusFolder === 'NONAKTIF' ? gtkFolderCounts.nonaktifTendik : gtkFolderCounts.aktifTendik})`
                      }
                    ] as const
                  ).map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setGtkKategoriFilter(opt.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        gtkKategoriFilter === opt.id
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-slate-100 max-h-[580px] overflow-y-auto">
                {filteredGtk.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Tidak ada pegawai ditemukan di Master Data GTK.
                  </div>
                ) : (
                  filteredGtk.map(p => {
                    const key = `${p.kategori}:${p.id}`;
                    const isSelected = selectedPegawaiKey === key;
                    const linked = bundle.berkasList.filter(
                      b => b.pegawaiId === p.id && b.pegawaiKategori === p.kategori
                    );
                    const doneCount = MANDATORY_DOSSIER_CHECKLIST.filter(chk =>
                      Boolean(checkDossierMatch(linked, chk.matchTokens))
                    ).length;
                    const fotoSrc = resolveDirectImageUrl(p.fotoUrl);

                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSelectedPegawaiKey(key)}
                        className={`w-full text-left p-3 flex items-center gap-3 transition-colors cursor-pointer ${
                          isSelected ? 'bg-blue-50/90 border-l-4 border-l-blue-600' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="w-10 h-10 rounded-full bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden border border-slate-300">
                          {fotoSrc ? (
                            <img
                              src={fotoSrc}
                              alt={p.namaLengkap}
                              className="w-full h-full object-cover"
                              onError={e => {
                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          ) : (
                            getInitials(p.namaLengkap)
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate flex items-center gap-1.5">
                            <span className="truncate">{p.namaLengkap}</span>
                            {p.statusAktif && p.statusAktif !== 'Aktif' && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-100 text-amber-900 border border-amber-200 shrink-0">
                                {p.statusAktif}
                              </span>
                            )}
                          </div>
                          <div className="text-[10.5px] text-slate-500 truncate">
                            {p.nip ? `NIP. ${p.nip}` : p.statusKepegawaian} · {p.jabatan}
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-emerald-600 rounded-full transition-all"
                                style={{
                                  width: `${Math.round(
                                    (doneCount / MANDATORY_DOSSIER_CHECKLIST.length) * 100
                                  )}%`
                                }}
                              />
                            </div>
                            <span className="text-[10px] font-mono text-slate-500 tabular-nums shrink-0">
                              {doneCount}/{MANDATORY_DOSSIER_CHECKLIST.length}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Digital Dossier Detail */}
            <section className="lg:col-span-7 xl:col-span-8 space-y-4">
              {!activePegawai ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
                  Pilih salah satu Guru atau Tendik untuk membuka Map Digital Kepegawaian.
                </div>
              ) : (
                <>
                  {/* Identity Header Card */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div className="w-16 h-16 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0 text-lg font-bold text-slate-600">
                          {resolveDirectImageUrl(activePegawai.fotoUrl) ? (
                            <img
                              src={resolveDirectImageUrl(activePegawai.fotoUrl)}
                              alt={activePegawai.namaLengkap}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            getInitials(activePegawai.namaLengkap)
                          )}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-base font-bold text-slate-900">
                              {activePegawai.namaLengkap}
                            </h2>
                            <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-blue-50 text-blue-700 border border-blue-200">
                              {activePegawai.kategori === 'guru' ? 'Guru' : 'Tendik'} ·{' '}
                              {activePegawai.statusKepegawaian}
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 mt-1 space-y-0.5">
                            <div>
                              NIP: <span className="font-mono font-medium">{activePegawai.nip || '-'}</span>
                              {activePegawai.nuptk && (
                                <span className="ml-3">
                                  NUPTK: <span className="font-mono">{activePegawai.nuptk}</span>
                                </span>
                              )}
                            </div>
                            <div>
                              {activePegawai.jabatan} · Pangkat/Gol: {activePegawai.pangkatGolongan}
                            </div>
                            {(activePegawai.noHp || activePegawai.email) && (
                              <div className="text-[11px] text-slate-500">
                                {activePegawai.noHp && `HP: ${activePegawai.noHp}`}
                                {activePegawai.noHp && activePegawai.email && ' · '}
                                {activePegawai.email}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          openUploadModal({
                            pegawai: activePegawai,
                            kategori: 'pribadi_gtk',
                            folderId: 'fld-pribadi-identitas'
                          })
                        }
                        className="px-3.5 py-2 text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white rounded-lg flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Unggah Berkas Pegawai</span>
                      </button>
                    </div>
                  </div>

                  {/* Checklist Kelengkapan Berkas Wajib */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          Checklist Kelengkapan Berkas Wajib
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Terdeteksi otomatis dari jenis dokumen dan judul berkas yang terhubung ke pegawai ini.
                        </p>
                      </div>
                      <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg tabular-nums">
                        {
                          MANDATORY_DOSSIER_CHECKLIST.filter(chk =>
                            Boolean(checkDossierMatch(activePegawaiBerkas, chk.matchTokens))
                          ).length
                        }{' '}
                        / {MANDATORY_DOSSIER_CHECKLIST.length} Lengkap
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      {MANDATORY_DOSSIER_CHECKLIST.map(chk => {
                        const matched = checkDossierMatch(activePegawaiBerkas, chk.matchTokens);
                        return (
                          <div
                            key={chk.key}
                            className={`p-2.5 rounded-xl border text-xs flex flex-col justify-between gap-2 ${
                              matched
                                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                                : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-1.5">
                              <span className="font-semibold leading-snug">{chk.label}</span>
                              {matched ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              ) : (
                                <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                              )}
                            </div>
                            {matched ? (
                              <button
                                type="button"
                                onClick={() => void handlePreviewBerkas(matched)}
                                className="text-[10.5px] font-semibold text-emerald-700 hover:underline text-left truncate cursor-pointer"
                              >
                                Lihat: {matched.judul}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  openUploadModal({
                                    pegawai: activePegawai,
                                    kategori: chk.key === 'SK' || chk.key === 'SKP'
                                      ? 'kepegawaian'
                                      : chk.key === 'GAJI'
                                        ? 'gaji'
                                        : 'pribadi_gtk',
                                    folderId:
                                      chk.key === 'SK' || chk.key === 'SKP'
                                        ? 'fld-kepeg-sk'
                                        : chk.key === 'GAJI'
                                          ? 'fld-gaji-slip'
                                          : chk.key === 'IJAZAH'
                                            ? 'fld-pribadi-ijazah'
                                            : 'fld-pribadi-identitas',
                                    jenisDokumen: chk.label
                                  })
                                }
                                className="text-[10.5px] font-semibold text-blue-700 hover:underline text-left cursor-pointer"
                              >
                                + Unggah {chk.label}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Berkas Tertaut & Riwayat Gaji */}
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Berkas Digital Tertaut ({activePegawaiBerkas.length})
                      </h3>
                      {activePegawaiBerkas.length === 0 ? (
                        <p className="text-xs text-slate-400 italic py-4 text-center">
                          Belum ada berkas yang diunggah untuk pegawai ini.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                          {activePegawaiBerkas.map(item => (
                            <div
                              key={item.id}
                              className="py-2 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-800 truncate">
                                  {item.judul}
                                </div>
                                <div className="text-[10.5px] text-slate-500">
                                  {item.jenisDokumen} · {item.tahun}
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void handlePreviewBerkas(item)}
                                  className="p-1 text-slate-500 hover:text-blue-700 rounded cursor-pointer"
                                  title="Pratinjau"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                {item.hasLocalBinary && (
                                  <button
                                    type="button"
                                    onClick={() => void handleDownloadBerkas(item)}
                                    className="p-1 text-slate-500 hover:text-emerald-700 rounded cursor-pointer"
                                    title="Unduh"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Riwayat Slip Gaji ({activePegawaiGaji.length})
                      </h3>
                      {activePegawaiGaji.length === 0 ? (
                        <p className="text-xs text-slate-400 italic py-4 text-center">
                          Belum ada catatan gaji untuk pegawai ini.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                          {activePegawaiGaji.map(g => (
                            <div
                              key={g.id}
                              className="py-2 flex items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <div className="font-semibold text-slate-800">
                                  {BULAN_NAMES_ID[g.bulan - 1]} {g.tahun}
                                </div>
                                <div className="text-[10.5px] font-mono text-emerald-700 font-semibold">
                                  {formatRupiah(g.gajiBersih)}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                    GAJI_STATUS_META[g.status]
                                  }`}
                                >
                                  {g.status}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => triggerPrint({ type: 'slip', record: g })}
                                  className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                                  title="Cetak Slip Gaji"
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </section>
          </div>
        )}

        {/* ================= TAB 3: REPOSITORI GAJI & SLIP ================= */}
        {activeTab === 'gaji' && (
          <div className="space-y-4">
            {/* Period Toolbar */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Calendar className="w-4 h-4 text-blue-600" />
                  <span>Periode:</span>
                </div>
                <select
                  value={gajiBulan}
                  onChange={e => setGajiBulan(Number(e.target.value))}
                  className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                >
                  {BULAN_NAMES_ID.map((nm, idx) => (
                    <option key={nm} value={idx + 1}>
                      {nm}
                    </option>
                  ))}
                </select>
                <select
                  value={gajiTahun}
                  onChange={e => setGajiTahun(Number(e.target.value))}
                  className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                >
                  {[nowDate.getFullYear() + 1, nowDate.getFullYear(), nowDate.getFullYear() - 1, nowDate.getFullYear() - 2].map(yr => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
                <select
                  value={gajiStatusFilter}
                  onChange={e => setGajiStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="Draf">Draf</option>
                  <option value="Proses">Proses</option>
                  <option value="Dibayar">Dibayar</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFolderId('fld-gaji-berkala');
                    setActiveTab('berkas');
                  }}
                  className="px-3 py-1.5 text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-amber-700" />
                  <span>Folder Gaji Berkala</span>
                </button>
                <button
                  type="button"
                  onClick={handleSyncGajiFromGtk}
                  className="px-3 py-1.5 text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Sinkron Daftar dari Master GTK</span>
                </button>
                <button
                  type="button"
                  onClick={openAddGajiModal}
                  className="px-3 py-1.5 text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Manual</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportGajiExcel}
                  className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerPrint({
                      type: 'rekap',
                      tahun: gajiTahun,
                      bulan: gajiBulan,
                      records: periodGajiList
                    })
                  }
                  disabled={periodGajiList.length === 0}
                  className="px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-amber-400" />
                  <span>Cetak Rekap</span>
                </button>
              </div>
            </div>

            {/* KPI Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white rounded-xl border border-slate-200 p-4">
                <div className="text-[11px] font-medium text-slate-500">Pegawai Tercatat</div>
                <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                  {periodGajiTotals.count}
                  <span className="text-xs font-normal text-emerald-700 ml-2">
                    ({periodGajiTotals.dibayar} dibayar)
                  </span>
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4">
                <div className="text-[11px] font-medium text-slate-500">Total Gaji Kotor</div>
                <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                  {formatRupiah(periodGajiTotals.kotor)}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4">
                <div className="text-[11px] font-medium text-slate-500">Total Potongan</div>
                <div className="text-xl font-bold text-rose-700 tabular-nums mt-1">
                  {formatRupiah(periodGajiTotals.potongan)}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-emerald-200 p-4 bg-emerald-50/40">
                <div className="text-[11px] font-semibold text-emerald-800">Total Gaji Bersih (THP)</div>
                <div className="text-xl font-bold text-emerald-900 tabular-nums mt-1">
                  {formatRupiah(periodGajiTotals.bersih)}
                </div>
              </div>
            </div>

            {/* Payroll Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  Daftar Gaji — {BULAN_NAMES_ID[gajiBulan - 1]} {gajiTahun}
                </h2>
                <div className="relative w-64 max-w-full">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={gajiSearch}
                    onChange={e => setGajiSearch(e.target.value)}
                    placeholder="Cari pegawai..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {periodGajiList.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <Wallet className="w-8 h-8 text-slate-300 mx-auto" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-800">
                      Belum ada data gaji untuk {BULAN_NAMES_ID[gajiBulan - 1]} {gajiTahun}
                    </p>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Klik tombol sinkronisasi untuk memuat daftar pegawai aktif dari Master Guru &amp; Tendik, lalu lengkapi nominal gaji masing-masing pegawai.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSyncGajiFromGtk}
                    className="px-4 py-2 text-xs font-bold bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Sinkron Daftar dari Master GTK</span>
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-500 uppercase text-[10.5px] tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Nama Pegawai &amp; Jabatan</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Gaji Pokok</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Tunjangan</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Potongan</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Gaji Bersih</th>
                        <th className="py-2.5 px-3 font-semibold text-center">Status</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {periodGajiList.map(g => {
                        const totalTunj =
                          (Number(g.tunjanganKeluarga) || 0) +
                          (Number(g.tunjanganJabatan) || 0) +
                          (Number(g.tunjanganLain) || 0);
                        return (
                          <tr key={g.id} className="hover:bg-slate-50/80">
                            <td className="py-2.5 px-4">
                              <div className="font-semibold text-slate-900">{g.pegawaiNama}</div>
                              <div className="text-[10.5px] text-slate-500">
                                {g.pegawaiNip ? `NIP. ${g.pegawaiNip} · ` : ''}
                                {g.jabatan} ({g.statusKepegawaian})
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                              {formatRupiah(g.gajiPokok)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                              {formatRupiah(totalTunj)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-700">
                              {formatRupiah(g.totalPotongan)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-emerald-800">
                              {formatRupiah(g.gajiBersih)}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${
                                  GAJI_STATUS_META[g.status]
                                }`}
                              >
                                {g.status}
                              </span>
                            </td>
                            <td className="py-2.5 px-4">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => triggerPrint({ type: 'slip', record: g })}
                                  title="Cetak Slip Gaji A4"
                                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditGajiModal(g)}
                                  title="Edit rincian gaji"
                                  className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                {confirmDeleteGajiId === g.id ? (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteGaji(g.id)}
                                    className="px-2 py-1 text-[10px] font-bold bg-rose-600 text-white rounded cursor-pointer"
                                  >
                                    Hapus
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteGajiId(g.id)}
                                    title="Hapus data gaji"
                                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= TAB 4: MASA KERJA & GAJI BERKALA (PNS/P3K) ================= */}
        {activeTab === 'kgb' && (
          <KgbCalculatorPanel
            profile={profile}
            guruList={guruList}
            tendikList={tendikList}
            kgbRecords={bundle.kgbRecords || []}
            onSaveRecords={next => commitBundle({ ...bundle, kgbRecords: next })}
            onOpenGajiBerkalaFolder={() => {
              setSelectedFolderId('fld-gaji-berkala');
              setActiveTab('berkas');
            }}
            onUploadSkKgbForEmployee={(pegId, pegKat) =>
              openUploadModal({
                folderId: 'fld-gaji-berkala',
                kategori: 'gaji',
                jenisDokumen: 'SK Kenaikan Gaji Berkala (KGB)',
                pegawai:
                  pegId && pegKat
                    ? unifiedGtkList.find(p => p.id === pegId && p.kategori === pegKat)
                    : undefined
              })
            }
            onTriggerPrintRekap={rows => triggerPrint({ type: 'kgb_rekap', rows })}
            showToast={showToast}
          />
        )}

        {/* ================= TAB 5: PENYIMPANAN & BACKUP ================= */}
        {activeTab === 'backup' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Arsitektur Penyimpanan Hibrida
                  </h2>
                  <p className="text-xs text-slate-500">
                    Indeks tersinkron ke repositori utama; lampiran file fisik disimpan di brankas lokal browser (IndexedDB).
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-800">Indeks Berkas &amp; Folder (Cloud &amp; Lokal)</div>
                    <div className="text-[11px] text-slate-500">
                      Tersinkron otomatis melalui repositori utama aplikasi
                    </div>
                  </div>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {bundle.berkasList.length} item · {bundle.folders.length} folder
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-800">Data Rekap &amp; Slip Gaji (Cloud &amp; Lokal)</div>
                    <div className="text-[11px] text-slate-500">
                      Riwayat gaji bulanan dan rincian komponen penghasilan
                    </div>
                  </div>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {bundle.gajiList.length} entri
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-emerald-900">Brankas File Fisik (IndexedDB Lokal)</div>
                    <div className="text-[11px] text-emerald-700">
                      Menyimpan file PDF, gambar, Word, Excel hingga 15 MB per file
                    </div>
                  </div>
                  <span className="font-mono font-bold text-emerald-900 tabular-nums">
                    {vaultStats.fileCount} file · {formatFileSizeBytes(vaultStats.totalBytes)}
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                Catatan: Untuk dokumen sangat penting yang perlu dibuka lintas perangkat (PC &amp; HP lain), disarankan mencantumkan tautan cadangan Google Drive / OneDrive pada kolom Tautan Cloud di setiap berkas.
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <HardDrive className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Ekspor, Cadangan &amp; Pemulihan Data
                  </h2>
                  <p className="text-xs text-slate-500">
                    Unduh arsip indeks Excel atau cadangan JSON metadata direktori &amp; gaji.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleExportIndeksBerkasExcel}
                  className="p-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-left space-y-1 transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  <div className="text-xs font-bold text-slate-900">Ekspor Indeks (Excel)</div>
                  <div className="text-[11px] text-slate-500">Daftar seluruh berkas &amp; tautan</div>
                </button>
                <button
                  type="button"
                  onClick={handleExportJsonBackup}
                  className="p-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-left space-y-1 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4 text-blue-600" />
                  <div className="text-xs font-bold text-slate-900">Unduh Backup JSON</div>
                  <div className="text-[11px] text-slate-500">Metadata, folder &amp; data gaji</div>
                </button>
                <button
                  type="button"
                  onClick={() => jsonImportRef.current?.click()}
                  className="p-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-left space-y-1 transition-colors cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-amber-600" />
                  <div className="text-xs font-bold text-slate-900">Impor / Pulihkan JSON</div>
                  <div className="text-[11px] text-slate-500">Pulihkan indeks dari cadangan</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    commitBundle({ ...bundle });
                    showToast('Berhasil menyimpan ke repositori utama.');
                  }}
                  className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-left space-y-1 transition-colors cursor-pointer"
                >
                  <Save className="w-4 h-4 text-emerald-700" />
                  <div className="text-xs font-bold text-emerald-900">Simpan ke Repositori</div>
                  <div className="text-[11px] text-emerald-700">
                    Pembaruan terakhir: {new Date(bundle.updatedAt).toLocaleString('id-ID')}
                  </div>
                </button>
              </div>
              <input
                ref={jsonImportRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={e => {
                  void handleImportJsonBackup(e.target.files?.[0] || null);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* ================= MODAL: TAMBAH FOLDER BARU ================= */}
      {isFolderModalOpen && (
        <div className="print:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateFolder}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <FolderPlus className="w-4 h-4 text-blue-600" />
                Buat Folder Direktori Baru
              </h3>
              <button
                type="button"
                onClick={() => setIsFolderModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Folder</label>
                <input
                  type="text"
                  required
                  value={newFolderName}
                  onChange={e => setNewFolderName(e.target.value)}
                  placeholder="Contoh: Arsip BOS Reguler 2026"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kelompok Kategori</label>
                <select
                  value={newFolderKategori}
                  onChange={e => setNewFolderKategori(e.target.value as BerkasKategoriId)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {KATEGORI_ORDER.map(catId => (
                    <option key={catId} value={catId}>
                      {BERKAS_KATEGORI_META[catId].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Deskripsi (Opsional)</label>
                <input
                  type="text"
                  value={newFolderDesc}
                  onChange={e => setNewFolderDesc(e.target.value)}
                  placeholder="Keterangan isi folder..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsFolderModalOpen(false)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white rounded-lg cursor-pointer"
              >
                Simpan Folder
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= MODAL: UNGGAH / EDIT BERKAS ================= */}
      {isBerkasModalOpen && (
        <div className="print:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={e => void handleSaveBerkas(e)}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Upload className="w-4 h-4 text-blue-600" />
                {editingBerkasId ? 'Edit Metadata Berkas' : 'Unggah Berkas ke Repositori'}
              </h3>
              <button
                type="button"
                onClick={() => setIsBerkasModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto text-xs">
              {/* Drag & Drop File Zone */}
              <div
                onDragOver={e => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={e => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  handlePickedFile(e.dataTransfer.files?.[0] || null);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-colors ${
                  isDraggingFile
                    ? 'border-blue-500 bg-blue-50'
                    : selectedUploadFile
                      ? 'border-emerald-400 bg-emerald-50/50'
                      : 'border-slate-300 hover:border-blue-400 bg-slate-50/70'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt,.json"
                  onChange={e => handlePickedFile(e.target.files?.[0] || null)}
                />
                {selectedUploadFile ? (
                  <div className="space-y-1">
                    <div className="font-bold text-emerald-800">{selectedUploadFile.name}</div>
                    <div className="text-[11px] text-emerald-700">
                      Ukuran: {formatFileSizeBytes(selectedUploadFile.size)} · Klik untuk mengganti file
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <UploadCloud className="w-6 h-6 text-slate-400 mx-auto" />
                    <div className="font-semibold text-slate-700">
                      {editingBerkasId
                        ? 'Klik atau tarik file baru untuk mengganti lampiran (opsional)'
                        : 'Klik atau tarik file ke sini (PDF, JPG, PNG, DOCX, XLSX, CSV, TXT — maks. 15 MB)'}
                    </div>
                    <div className="text-[10.5px] text-slate-500">
                      Atau biarkan kosong jika hanya ingin mencatat metadata / tautan Google Drive
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Judul Berkas *
                  </label>
                  <input
                    type="text"
                    required
                    value={berkasForm.judul}
                    onChange={e => setBerkasForm(p => ({ ...p, judul: e.target.value }))}
                    placeholder="Contoh: SK Kenaikan Pangkat Periode April 2026"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Folder Penyimpanan</label>
                  <select
                    value={berkasForm.folderId}
                    onChange={e => {
                      const nextFolder = folderMap.get(e.target.value);
                      const nextCat = nextFolder?.kategori || berkasForm.kategori;
                      setBerkasForm(p => ({
                        ...p,
                        folderId: e.target.value,
                        kategori: nextCat
                      }));
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {bundle.folders.map(f => (
                      <option key={f.id} value={f.id}>
                        {BERKAS_KATEGORI_META[f.kategori]?.shortLabel} — {f.nama}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jenis Dokumen</label>
                  <input
                    type="text"
                    list="jenis-dokumen-options"
                    value={berkasForm.jenisDokumen}
                    onChange={e => setBerkasForm(p => ({ ...p, jenisDokumen: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                  <datalist id="jenis-dokumen-options">
                    {(JENIS_DOKUMEN_PRESETS[berkasForm.kategori] || []).map(j => (
                      <option key={j} value={j} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tautkan ke Pegawai (Opsional)</label>
                  <select
                    value={berkasForm.pegawaiKey}
                    onChange={e => setBerkasForm(p => ({ ...p, pegawaiKey: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">— Dokumen Umum Sekolah —</option>
                    {unifiedGtkList.map(p => (
                      <option key={`${p.kategori}:${p.id}`} value={`${p.kategori}:${p.id}`}>
                        {p.namaLengkap} ({p.kategori === 'guru' ? 'Guru' : 'Tendik'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tingkat Kerahasiaan</label>
                  <select
                    value={berkasForm.kerahasiaan}
                    onChange={e =>
                      setBerkasForm(p => ({ ...p, kerahasiaan: e.target.value as BerkasKerahasiaan }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Umum">Umum</option>
                    <option value="Terbatas TU">Terbatas TU</option>
                    <option value="Rahasia">Rahasia</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nomor Dokumen / SK</label>
                  <input
                    type="text"
                    value={berkasForm.nomorDokumen}
                    onChange={e => setBerkasForm(p => ({ ...p, nomorDokumen: e.target.value }))}
                    placeholder="Contoh: 800/123/101.8.1.9/2026"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tanggal Dokumen</label>
                  <input
                    type="date"
                    value={berkasForm.tanggalDokumen}
                    onChange={e => {
                      const val = e.target.value;
                      setBerkasForm(p => ({
                        ...p,
                        tanggalDokumen: val,
                        tahun: val ? Number(val.slice(0, 4)) || p.tahun : p.tahun
                      }));
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tahun &amp; Bulan Arsip</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      value={berkasForm.tahun}
                      onChange={e =>
                        setBerkasForm(p => ({ ...p, tahun: Number(e.target.value) || nowDate.getFullYear() }))
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                    <select
                      value={berkasForm.bulan}
                      onChange={e => setBerkasForm(p => ({ ...p, bulan: e.target.value }))}
                      className="w-full px-2 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">Tahunan</option>
                      {BULAN_NAMES_ID.map((nm, idx) => (
                        <option key={nm} value={String(idx + 1)}>
                          {nm}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Masa Berlaku Sampai (Opsional)
                  </label>
                  <input
                    type="date"
                    value={berkasForm.masaBerlakuSampai}
                    onChange={e => setBerkasForm(p => ({ ...p, masaBerlakuSampai: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tautan Cloud Cadangan (Google Drive / OneDrive, Opsional)
                  </label>
                  <input
                    type="url"
                    value={berkasForm.externalUrl}
                    onChange={e => setBerkasForm(p => ({ ...p, externalUrl: e.target.value }))}
                    placeholder="https://drive.google.com/..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Catatan / Keterangan</label>
                  <textarea
                    rows={2}
                    value={berkasForm.catatan}
                    onChange={e => setBerkasForm(p => ({ ...p, catatan: e.target.value }))}
                    placeholder="Catatan fisik map/lemari arsip atau keterangan tambahan..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsBerkasModalOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSavingBerkas}
                className="px-4 py-2 text-xs font-bold bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSavingBerkas ? 'Menyimpan...' : 'Simpan Berkas'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= MODAL: PRATINJAU BERKAS ================= */}
      {previewState && (
        <div className="print:hidden fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  {previewState.item.judul}
                </h3>
                <p className="text-[11px] text-slate-500 truncate">
                  {previewState.item.jenisDokumen}
                  {previewState.item.fileName ? ` · ${previewState.item.fileName}` : ''}
                  {previewState.item.sizeBytes
                    ? ` (${formatFileSizeBytes(previewState.item.sizeBytes)})`
                    : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {previewState.item.hasLocalBinary && (
                  <button
                    type="button"
                    onClick={() => void handleDownloadBerkas(previewState.item)}
                    className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh</span>
                  </button>
                )}
                {previewState.item.externalUrl && isSafeHttpUrl(previewState.item.externalUrl) && (
                  <a
                    href={previewState.item.externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Buka Cloud</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={closePreview}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-auto bg-slate-100 p-4 flex items-center justify-center">
              {previewState.loading ? (
                <div className="text-xs text-slate-600 py-12">Memuat berkas...</div>
              ) : previewState.error ? (
                <div className="bg-white p-6 rounded-xl border border-slate-200 text-center max-w-md space-y-2">
                  <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-xs text-slate-700">{previewState.error}</p>
                  {previewState.item.catatan && (
                    <p className="text-[11px] text-slate-500 italic">{previewState.item.catatan}</p>
                  )}
                </div>
              ) : previewState.textContent !== null ? (
                <pre className="w-full h-full bg-white border border-slate-200 rounded-xl p-4 text-[11px] font-mono text-slate-800 whitespace-pre-wrap overflow-auto">
                  {previewState.textContent}
                </pre>
              ) : previewState.blobUrl &&
                (previewState.item.mimeType || '').toLowerCase().startsWith('image/') ? (
                <img
                  src={previewState.blobUrl}
                  alt={previewState.item.judul}
                  className="max-w-full max-h-[70vh] object-contain rounded-lg shadow-sm bg-white"
                />
              ) : previewState.blobUrl &&
                (previewState.item.mimeType || '').toLowerCase().includes('pdf') ? (
                <iframe
                  src={previewState.blobUrl}
                  title={previewState.item.judul}
                  className="w-full h-[72vh] rounded-lg border border-slate-200 bg-white"
                />
              ) : (
                <div className="bg-white p-6 rounded-xl border border-slate-200 text-center max-w-md space-y-3">
                  <FileIcon className="w-10 h-10 text-blue-600 mx-auto" />
                  <p className="text-xs text-slate-700">
                    Pratinjau langsung tidak tersedia untuk jenis file ini. Silakan klik tombol Unduh untuk membukanya.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: TAMBAH / EDIT GAJI ================= */}
      {isGajiModalOpen && editingGaji && editingGajiTotals && (
        <div className="print:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveGaji}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-emerald-600" />
                Input / Edit Gaji — {BULAN_NAMES_ID[editingGaji.bulan - 1]} {editingGaji.tahun}
              </h3>
              <button
                type="button"
                onClick={() => setIsGajiModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nama Pegawai *</label>
                  <input
                    type="text"
                    required
                    value={editingGaji.pegawaiNama}
                    onChange={e =>
                      setEditingGaji(p => (p ? { ...p, pegawaiNama: e.target.value } : p))
                    }
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg uppercase"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NIP</label>
                  <input
                    type="text"
                    value={editingGaji.pegawaiNip || ''}
                    onChange={e =>
                      setEditingGaji(p => (p ? { ...p, pegawaiNip: e.target.value } : p))
                    }
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jabatan</label>
                  <input
                    type="text"
                    value={editingGaji.jabatan}
                    onChange={e =>
                      setEditingGaji(p => (p ? { ...p, jabatan: e.target.value } : p))
                    }
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Status Kepegawaian &amp; No. Rekening
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={editingGaji.statusKepegawaian}
                      onChange={e =>
                        setEditingGaji(p => (p ? { ...p, statusKepegawaian: e.target.value } : p))
                      }
                      placeholder="PNS / PPPK / GTT"
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                    />
                    <input
                      type="text"
                      value={editingGaji.nomorRekening || ''}
                      onChange={e =>
                        setEditingGaji(p => (p ? { ...p, nomorRekening: e.target.value } : p))
                      }
                      placeholder="No. Rekening"
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div className="space-y-2.5">
                  <h4 className="font-bold text-slate-800 uppercase text-[10.5px] tracking-wider">
                    Komponen Penghasilan (Rp)
                  </h4>
                  {(
                    [
                      ['gajiPokok', 'Gaji Pokok / Honorarium'],
                      ['tunjanganKeluarga', 'Tunjangan Keluarga'],
                      ['tunjanganJabatan', 'Tunjangan Jabatan / TPG / TPP'],
                      ['tunjanganLain', 'Tunjangan Lainnya']
                    ] as const
                  ).map(([field, label]) => (
                    <div key={field} className="flex items-center justify-between gap-2">
                      <label className="text-slate-600">{label}</label>
                      <input
                        type="number"
                        min={0}
                        value={editingGaji[field] || 0}
                        onChange={e =>
                          setEditingGaji(p =>
                            p ? { ...p, [field]: Number(e.target.value) || 0 } : p
                          )
                        }
                        className="w-36 px-2.5 py-1 border border-slate-300 rounded-lg text-right font-mono tabular-nums"
                      />
                    </div>
                  ))}
                </div>

                <div className="space-y-2.5">
                  <h4 className="font-bold text-rose-700 uppercase text-[10.5px] tracking-wider">
                    Komponen Potongan (Rp)
                  </h4>
                  {(
                    [
                      ['potonganWajib', 'Iuran Wajib / BPJS / Taspen'],
                      ['potonganPajak', 'Potongan Pajak (PPh 21)'],
                      ['potonganLain', 'Potongan Lainnya']
                    ] as const
                  ).map(([field, label]) => (
                    <div key={field} className="flex items-center justify-between gap-2">
                      <label className="text-slate-600">{label}</label>
                      <input
                        type="number"
                        min={0}
                        value={editingGaji[field] || 0}
                        onChange={e =>
                          setEditingGaji(p =>
                            p ? { ...p, [field]: Number(e.target.value) || 0 } : p
                          )
                        }
                        className="w-36 px-2.5 py-1 border border-slate-300 rounded-lg text-right font-mono tabular-nums"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Live Totals */}
              <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
                <div>
                  <div className="text-[10.5px] text-slate-500">Total Kotor</div>
                  <div className="font-mono font-bold text-slate-900">
                    {formatRupiah(editingGajiTotals.totalKotor)}
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] text-slate-500">Total Potongan</div>
                  <div className="font-mono font-bold text-rose-700">
                    {formatRupiah(editingGajiTotals.totalPotongan)}
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] text-emerald-700 font-semibold">Gaji Bersih</div>
                  <div className="font-mono font-bold text-emerald-900">
                    {formatRupiah(editingGajiTotals.gajiBersih)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status Pembayaran</label>
                  <select
                    value={editingGaji.status}
                    onChange={e =>
                      setEditingGaji(p =>
                        p ? { ...p, status: e.target.value as GajiStatus } : p
                      )
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Draf">Draf</option>
                    <option value="Proses">Proses</option>
                    <option value="Dibayar">Dibayar</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tanggal Bayar</label>
                  <input
                    type="date"
                    value={editingGaji.tanggalBayar || ''}
                    onChange={e =>
                      setEditingGaji(p => (p ? { ...p, tanggalBayar: e.target.value } : p))
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Lampiran Bukti (Opsional)</label>
                  <select
                    value={editingGaji.berkasLampiranId || ''}
                    onChange={e =>
                      setEditingGaji(p =>
                        p ? { ...p, berkasLampiranId: e.target.value || undefined } : p
                      )
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">— Tanpa Lampiran —</option>
                    {bundle.berkasList.map(b => (
                      <option key={b.id} value={b.id}>
                        {b.judul}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Catatan</label>
                <input
                  type="text"
                  value={editingGaji.catatan || ''}
                  onChange={e =>
                    setEditingGaji(p => (p ? { ...p, catatan: e.target.value } : p))
                  }
                  placeholder="Catatan tambahan pembayaran..."
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsGajiModalOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg cursor-pointer"
              >
                Simpan Data Gaji
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= PRINTABLE OFFICIAL A4 VIEW ================= */}
      {printMode && (
        <div className="space-y-4">
          <div className="print:hidden bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-amber-900">
              Pratinjau Cetak{' '}
              {printMode.type === 'slip'
                ? 'Slip Gaji Pegawai'
                : printMode.type === 'kgb_rekap'
                  ? 'Rekap Jadwal Kenaikan Gaji Berkala (PNS & PPPK)'
                  : 'Rekapitulasi Gaji Bulanan'}{' '}
              (A4 Resmi)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-1.5 bg-slate-900 text-white font-bold rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-amber-400" />
                <span>Cetak / Simpan PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setPrintMode(null)}
                className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 font-semibold rounded-lg cursor-pointer"
              >
                Tutup Pratinjau
              </button>
            </div>
          </div>

          <div className="bg-white p-8 print:p-0 text-black font-serif max-w-[210mm] mx-auto shadow-md print:shadow-none">
            <OfficialKopSurat profile={profile} compact />

            {printMode.type === 'slip' ? (
              <div className="space-y-4 text-[12px]">
                <div className="text-center">
                  <h2 className="text-base font-bold uppercase underline">
                    SLIP GAJI / DAFTAR PENERIMAAN PENGHASILAN
                  </h2>
                  <p className="text-xs mt-0.5">
                    Periode: {BULAN_NAMES_ID[printMode.record.bulan - 1]} {printMode.record.tahun}
                  </p>
                </div>

                <table className="w-full text-xs">
                  <tbody>
                    <tr>
                      <td className="w-40 py-0.5">Nama Pegawai</td>
                      <td className="w-3">:</td>
                      <td className="font-bold">{printMode.record.pegawaiNama}</td>
                      <td className="w-32 py-0.5">Status / Gol.</td>
                      <td className="w-3">:</td>
                      <td>
                        {printMode.record.statusKepegawaian} / {printMode.record.pangkatGolongan || '-'}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-0.5">NIP</td>
                      <td>:</td>
                      <td className="font-mono">{printMode.record.pegawaiNip || '-'}</td>
                      <td className="py-0.5">No. Rekening</td>
                      <td>:</td>
                      <td className="font-mono">{printMode.record.nomorRekening || '-'}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5">Jabatan</td>
                      <td>:</td>
                      <td>{printMode.record.jabatan}</td>
                      <td className="py-0.5">Status Bayar</td>
                      <td>:</td>
                      <td className="font-semibold">{printMode.record.status}</td>
                    </tr>
                  </tbody>
                </table>

                <div className="grid grid-cols-2 gap-6 pt-2">
                  <div>
                    <div className="font-bold uppercase border-b border-black pb-1 mb-1.5 text-[11px]">
                      I. Penghasilan
                    </div>
                    <table className="w-full text-xs">
                      <tbody>
                        <tr>
                          <td className="py-0.5">Gaji Pokok / Honorarium</td>
                          <td className="text-right font-mono">{formatRupiah(printMode.record.gajiPokok)}</td>
                        </tr>
                        <tr>
                          <td className="py-0.5">Tunjangan Keluarga</td>
                          <td className="text-right font-mono">{formatRupiah(printMode.record.tunjanganKeluarga)}</td>
                        </tr>
                        <tr>
                          <td className="py-0.5">Tunjangan Jabatan / TPG / TPP</td>
                          <td className="text-right font-mono">{formatRupiah(printMode.record.tunjanganJabatan)}</td>
                        </tr>
                        <tr>
                          <td className="py-0.5">Tunjangan Lainnya</td>
                          <td className="text-right font-mono">{formatRupiah(printMode.record.tunjanganLain)}</td>
                        </tr>
                        <tr className="border-t border-black font-bold">
                          <td className="pt-1.5">Total Penghasilan Kotor</td>
                          <td className="pt-1.5 text-right font-mono">{formatRupiah(printMode.record.totalKotor)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <div>
                    <div className="font-bold uppercase border-b border-black pb-1 mb-1.5 text-[11px]">
                      II. Potongan
                    </div>
                    <table className="w-full text-xs">
                      <tbody>
                        <tr>
                          <td className="py-0.5">Iuran Wajib / BPJS / Taspen</td>
                          <td className="text-right font-mono">{formatRupiah(printMode.record.potonganWajib)}</td>
                        </tr>
                        <tr>
                          <td className="py-0.5">Pajak Penghasilan (PPh 21)</td>
                          <td className="text-right font-mono">{formatRupiah(printMode.record.potonganPajak)}</td>
                        </tr>
                        <tr>
                          <td className="py-0.5">Potongan Lainnya</td>
                          <td className="text-right font-mono">{formatRupiah(printMode.record.potonganLain)}</td>
                        </tr>
                        <tr className="border-t border-black font-bold">
                          <td className="pt-1.5">Total Potongan</td>
                          <td className="pt-1.5 text-right font-mono">{formatRupiah(printMode.record.totalPotongan)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="border-2 border-black px-4 py-2.5 flex items-center justify-between bg-slate-50 print:bg-transparent">
                  <span className="font-bold uppercase text-xs">Jumlah Gaji Bersih Diterima</span>
                  <span className="font-mono font-bold text-base">
                    {formatRupiah(printMode.record.gajiBersih)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-8 pt-6 text-xs">
                  <div className="text-center">
                    <p>Mengetahui,</p>
                    <p>Kepala {profile.namaSekolah}</p>
                    <div className="h-16" />
                    <p className="font-bold underline">{profile.kepalaSekolah}</p>
                    <p className="font-mono text-[11px]">NIP. {profile.nipKepalaSekolah}</p>
                  </div>
                  <div className="text-center">
                    <p>
                      {profile.kota}, {formatTanggalIndoPanjang(printMode.record.tanggalBayar || new Date().toISOString().slice(0, 10))}
                    </p>
                    <p>Bendahara / Koordinator Tata Usaha</p>
                    <div className="h-16" />
                    <p className="font-bold underline">{profile.kepalaTU}</p>
                    <p className="font-mono text-[11px]">NIP. {profile.nipKepalaTU}</p>
                  </div>
                </div>
              </div>
            ) : printMode.type === 'kgb_rekap' ? (
              <div className="space-y-4 text-[10.5px]">
                <div className="text-center">
                  <h2 className="text-sm font-bold uppercase underline">
                    REKAPITULASI JADWAL KENAIKAN GAJI BERKALA (KGB) 2 TAHUNAN
                  </h2>
                  <p className="text-xs mt-0.5">
                    Khusus Pegawai ASN (PNS &amp; PPPK / P3K) — {profile.namaSekolah}
                  </p>
                </div>

                <table className="w-full border-collapse border border-black text-[9.5px]">
                  <thead>
                    <tr className="bg-slate-100 print:bg-transparent">
                      <th className="border border-black px-1 py-1 text-center">No</th>
                      <th className="border border-black px-1.5 py-1 text-left">Nama Pegawai / NIP</th>
                      <th className="border border-black px-1 py-1 text-center">Status / Gol.</th>
                      <th className="border border-black px-1.5 py-1 text-center">TMT KGB Lalu</th>
                      <th className="border border-black px-1.5 py-1 text-center">MKG Lalu</th>
                      <th className="border border-black px-1.5 py-1 text-right">Gapok Lalu</th>
                      <th className="border border-black px-1.5 py-1 text-center">TMT KGB Berikut</th>
                      <th className="border border-black px-1.5 py-1 text-center">MKG Berikut</th>
                      <th className="border border-black px-1.5 py-1 text-right">Est. Gapok Baru</th>
                    </tr>
                  </thead>
                  <tbody>
                    {printMode.rows.map(({ rec, calc }, idx) => (
                      <tr key={rec.id}>
                        <td className="border border-black px-1 py-1 text-center">{idx + 1}</td>
                        <td className="border border-black px-1.5 py-1">
                          <div className="font-semibold">{rec.pegawaiNama}</div>
                          {rec.pegawaiNip && <div className="text-[8.5px]">NIP. {rec.pegawaiNip}</div>}
                        </td>
                        <td className="border border-black px-1 py-1 text-center">
                          {rec.statusAsn} / {rec.golongan}
                        </td>
                        <td className="border border-black px-1.5 py-1 text-center font-mono">
                          {rec.tmtKgbSebelumnya || '-'}
                        </td>
                        <td className="border border-black px-1.5 py-1 text-center">
                          {formatMkgLabel(rec.mkgSebelumnyaTahun, rec.mkgSebelumnyaBulan)}
                        </td>
                        <td className="border border-black px-1.5 py-1 text-right font-mono">
                          {formatRupiah(rec.gajiPokokSebelumnya)}
                        </td>
                        <td className="border border-black px-1.5 py-1 text-center font-mono font-bold">
                          {calc.tmtKgbBerikutnya || '-'}
                        </td>
                        <td className="border border-black px-1.5 py-1 text-center font-semibold">
                          {formatMkgLabel(calc.mkgBerikutnya.tahun, calc.mkgBerikutnya.bulan)}
                        </td>
                        <td className="border border-black px-1.5 py-1 text-right font-mono font-bold">
                          {formatRupiah(calc.gajiBaruFinal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <p className="text-[9px] italic text-slate-700">
                  Catatan: Estimasi gaji pokok berdasarkan PP No. 5 Tahun 2024 (PNS) dan Perpres No. 11 Tahun 2024 (PPPK/P3K). Nilai final mengacu pada SK Kenaikan Gaji Berkala yang diterbitkan pejabat berwenang.
                </p>

                <div className="grid grid-cols-2 gap-8 pt-6 text-xs">
                  <div className="text-center">
                    <p>Mengetahui,</p>
                    <p>Kepala {profile.namaSekolah}</p>
                    <div className="h-14" />
                    <p className="font-bold underline">{profile.kepalaSekolah}</p>
                    <p className="font-mono text-[10.5px]">NIP. {profile.nipKepalaSekolah}</p>
                  </div>
                  <div className="text-center">
                    <p>
                      {profile.kota}, {formatTanggalIndoPanjang(new Date().toISOString().slice(0, 10))}
                    </p>
                    <p>Koordinator Tata Usaha</p>
                    <div className="h-14" />
                    <p className="font-bold underline">{profile.kepalaTU}</p>
                    <p className="font-mono text-[10.5px]">NIP. {profile.nipKepalaTU}</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4 text-[11px]">
                <div className="text-center">
                  <h2 className="text-sm font-bold uppercase underline">
                    REKAPITULASI DAFTAR GAJI PEGAWAI
                  </h2>
                  <p className="text-xs mt-0.5">
                    Periode: {BULAN_NAMES_ID[printMode.bulan - 1]} {printMode.tahun}
                  </p>
                </div>

                <table className="w-full border-collapse border border-black text-[10.5px]">
                  <thead>
                    <tr className="bg-slate-100 print:bg-transparent">
                      <th className="border border-black px-1.5 py-1 text-center">No</th>
                      <th className="border border-black px-2 py-1 text-left">Nama Pegawai / NIP</th>
                      <th className="border border-black px-1.5 py-1 text-center">Status</th>
                      <th className="border border-black px-2 py-1 text-right">Gaji Pokok</th>
                      <th className="border border-black px-2 py-1 text-right">Tunjangan</th>
                      <th className="border border-black px-2 py-1 text-right">Potongan</th>
                      <th className="border border-black px-2 py-1 text-right">Gaji Bersih</th>
                    </tr>
                  </thead>
                  <tbody>
                    {printMode.records.map((g, idx) => {
                      const tunj =
                        (Number(g.tunjanganKeluarga) || 0) +
                        (Number(g.tunjanganJabatan) || 0) +
                        (Number(g.tunjanganLain) || 0);
                      return (
                        <tr key={g.id}>
                          <td className="border border-black px-1.5 py-1 text-center">{idx + 1}</td>
                          <td className="border border-black px-2 py-1">
                            <div className="font-semibold">{g.pegawaiNama}</div>
                            {g.pegawaiNip && <div className="text-[9.5px]">NIP. {g.pegawaiNip}</div>}
                          </td>
                          <td className="border border-black px-1.5 py-1 text-center">
                            {g.statusKepegawaian}
                          </td>
                          <td className="border border-black px-2 py-1 text-right font-mono">
                            {formatRupiah(g.gajiPokok)}
                          </td>
                          <td className="border border-black px-2 py-1 text-right font-mono">
                            {formatRupiah(tunj)}
                          </td>
                          <td className="border border-black px-2 py-1 text-right font-mono">
                            {formatRupiah(g.totalPotongan)}
                          </td>
                          <td className="border border-black px-2 py-1 text-right font-mono font-bold">
                            {formatRupiah(g.gajiBersih)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <div className="grid grid-cols-2 gap-8 pt-6 text-xs">
                  <div className="text-center">
                    <p>Mengetahui,</p>
                    <p>Kepala {profile.namaSekolah}</p>
                    <div className="h-14" />
                    <p className="font-bold underline">{profile.kepalaSekolah}</p>
                    <p className="font-mono text-[10.5px]">NIP. {profile.nipKepalaSekolah}</p>
                  </div>
                  <div className="text-center">
                    <p>
                      {profile.kota}, {formatTanggalIndoPanjang(new Date().toISOString().slice(0, 10))}
                    </p>
                    <p>Koordinator Tata Usaha</p>
                    <div className="h-14" />
                    <p className="font-bold underline">{profile.kepalaTU}</p>
                    <p className="font-mono text-[10.5px]">NIP. {profile.nipKepalaTU}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
