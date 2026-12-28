import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Guru, SchoolProfile, Tendik, User } from '../types';
import { appendAuditLog } from '../services/storageService';
import { compressGtkPhotoFileToDataUrl } from '../services/gtkPhotoStorage';
import { OfficialKopSurat } from './OfficialKopSurat';
import {
  KepalaSekolahSignatureSvg,
  PemprovJatimLogo,
  SchoolStampSvg,
  Sman9SurabayaLogoSvg
} from './OfficialStamps';
import { ExamCardBarcode, resolveDirectImageUrl } from './ExamCardBarcode';
import {
  GtkFuturisticVectorBackdrop,
  KepalaSekolahExclusiveBackdrop,
  SmartCardChipSvg
} from './CardVectorOrnaments';
import { PresensiGtkScanPortal } from './PresensiGtkScanPortal';
import {
  buildGtkPresensiValue,
  buildGtkQrisPayload,
  formatRupiah,
  getStoredKartuPelajarSettings
} from '../utils/kartuPelajarBridge';
import { PrintTypographyBar } from './PrintTypographyBar';
import {
  PrintTypographySettings,
  getPrintTypographyStyleVars,
  getScopedPrintTypographyCss,
  getStoredPrintTypography,
  saveStoredPrintTypography
} from '../utils/printTypography';
import {
  BadgeCheck,
  Briefcase,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Contact2,
  Crown,
  FileText,
  FlipHorizontal2,
  Grid2X2,
  IdCard,
  Image as ImageIcon,
  Layers,
  Link2,
  Mail,
  MapPin,
  Phone,
  Printer,
  QrCode,
  ScanLine,
  Scissors,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X
} from 'lucide-react';

interface KartuMasterGtkViewProps {
  profile: SchoolProfile;
  currentUser: User;
  guruList: Guru[];
  tendikList: Tendik[];
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
  initialSelectedGtkId?: string | null;
  onUpdateGuru: (list: Guru[]) => void;
  onUpdateTendik: (list: Tendik[]) => void;
  onSelectForLetter?: (payload: { type: 'guru' | 'tendik'; data: Guru | Tendik }) => void;
}

type UnifiedGtkItem = {
  id: string;
  entityType: 'guru' | 'tendik';
  raw: Guru | Tendik;
  displayName: string;
  nip: string;
  nuptk: string;
  nik: string;
  statusPegawai: string;
  statusBucket: 'PNS' | 'PPPK' | 'HONORER';
  pangkatGolongan: string;
  jabatan: string;
  tugasUtama: string;
  tugasTambahan: string;
  jenisKelamin: 'L' | 'P';
  tempatLahir: string;
  tanggalLahir: string;
  agama: string;
  alamatLengkap: string;
  hp: string;
  telepon: string;
  email: string;
  fotoUrl: string;
  isKepalaSekolah?: boolean;
  isSyntheticKs?: boolean;
  roleLabel: 'Kepala Sekolah' | 'Guru' | 'Tendik';
};

type CardLayoutMode = 'profil_individu' | 'kartu_id';
type CardSideMode = 'both' | 'front' | 'back';
type ScreenBrowseMode = 'fokus' | 'galeri' | 'lembar';
type CategoryFilter = 'all' | 'kepala_sekolah' | 'guru' | 'tendik';
type StatusFilter = 'all' | 'PNS' | 'PPPK' | 'HONORER';
type PhotoFilter = 'all' | 'has_photo' | 'no_photo';
type PaperSizeOption = 'A4' | 'F4';
type CutGuideMode = 'dashed_crop' | 'crop_only' | 'solid_thin' | 'none';
type SheetRowsOption = 'auto' | '4' | '5';

// Standar internasional ISO/IEC 7810 ID-1 (CR80 / Kartu ATM / KTP / ID Card)
const CR80_WIDTH_MM = 85.6;
const CR80_HEIGHT_MM = 53.98;
const CR80_RADIUS_MM = 3.18;

const PAPER_SPECS: Record<
  PaperSizeOption,
  { widthMm: number; heightMm: number; label: string; shortLabel: string; cssSize: string; defaultRows: number }
> = {
  A4: {
    widthMm: 210,
    heightMm: 297,
    label: 'A4 (210 × 297 mm)',
    shortLabel: 'A4 (210×297 mm)',
    cssSize: '210mm 297mm',
    defaultRows: 4
  },
  F4: {
    widthMm: 215,
    heightMm: 330,
    label: 'F4 / Folio (215 × 330 mm)',
    shortLabel: 'F4 (215×330 mm)',
    cssSize: '215mm 330mm',
    defaultRows: 5
  }
};

const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember'
];

const formatTanggalIndo = (rawDate?: string): string => {
  const clean = (rawDate || '').trim();
  if (!clean) return '-';
  const isoMatch = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${d} ${BULAN_ID[m - 1]} ${y}`;
    }
  }
  const slashMatch = clean.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (slashMatch) {
    const d = Number(slashMatch[1]);
    const m = Number(slashMatch[2]);
    const y = Number(slashMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${d} ${BULAN_ID[m - 1]} ${y}`;
    }
  }
  return clean;
};

const formatDisplayName = (g: Guru): string => {
  const base = (g.nama || '').trim();
  const gelar = (g.gelar || '').trim();
  if (!gelar || base.toLowerCase().includes(gelar.toLowerCase())) {
    return base || 'Tanpa Nama';
  }
  return `${base}, ${gelar}`;
};

const getInitials = (name: string): string => {
  const tokens = name
    .replace(/,.*$/, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return 'GTK';
  if (tokens.length === 1) return tokens[0].slice(0, 2).toUpperCase();
  return `${tokens[0][0] || ''}${tokens[1][0] || ''}`.toUpperCase();
};

const classifyStatusBucket = (rawStatus?: string): 'PNS' | 'PPPK' | 'HONORER' => {
  const upper = (rawStatus || '').toUpperCase();
  if (upper.includes('PNS') || upper.includes('CPNS')) return 'PNS';
  if (upper.includes('PPPK') || upper.includes('P3K')) return 'PPPK';
  return 'HONORER';
};

const buildAlamatLengkap = (g: Guru): string => {
  const parts: string[] = [];
  if (g.alamatJalan) parts.push(g.alamatJalan.trim());
  const rt = (g.rt || '').trim();
  const rw = (g.rw || '').trim();
  if (rt || rw) {
    parts.push(`RT ${rt || '00'}/RW ${rw || '00'}`);
  }
  if (g.namaDusun && g.namaDusun.trim() && g.namaDusun.trim() !== '-') {
    parts.push(`Dsn. ${g.namaDusun.trim()}`);
  }
  if (g.desaKelurahan) parts.push(`Kel. ${g.desaKelurahan.trim()}`);
  if (g.kecamatan) parts.push(g.kecamatan.trim());
  if (g.kodePos) parts.push(g.kodePos.trim());
  return parts.length > 0 ? parts.join(', ') : '-';
};

const buildUnifiedItem = (g: Guru | Tendik, entityType: 'guru' | 'tendik'): UnifiedGtkItem => {
  const statusPegawai = (g.statusKepegawaian || g.status || (entityType === 'tendik' ? 'Tenaga Honor Sekolah' : 'PNS')).trim();
  const tendikExtra = entityType === 'tendik' ? (g as Tendik).tugasUtama : '';
  const tugasUtama =
    (tendikExtra || g.mataPelajaran || g.mapel || (entityType === 'tendik' ? g.jabatan : 'Guru Mata Pelajaran') || '-').trim();
  return {
    id: g.id,
    entityType,
    raw: g,
    displayName: formatDisplayName(g),
    nip: (g.nip || '').trim() || '-',
    nuptk: (g.nuptk || '').trim() || '-',
    nik: (g.nik || '').trim() || '-',
    statusPegawai,
    statusBucket: classifyStatusBucket(statusPegawai),
    pangkatGolongan: (g.pangkatGolongan || '').trim() || '-',
    jabatan: (g.jenisPtk || g.jabatan || (entityType === 'tendik' ? 'Tenaga Kependidikan' : 'Guru')).trim(),
    tugasUtama,
    tugasTambahan: (g.tugasTambahan || '').trim() || '-',
    jenisKelamin: g.jenisKelamin === 'P' ? 'P' : 'L',
    tempatLahir: (g.tempatLahir || '').trim() || '-',
    tanggalLahir: formatTanggalIndo(g.tanggalLahir),
    agama: (g.agama || 'Islam').trim(),
    alamatLengkap: buildAlamatLengkap(g),
    hp: (g.hp || g.noHp || '').trim() || '-',
    telepon: (g.telepon || '').trim() || '-',
    email: (g.email || '').trim() || '-',
    fotoUrl: resolveDirectImageUrl(g.fotoUrl),
    isKepalaSekolah: false,
    roleLabel: entityType === 'guru' ? 'Guru' : 'Tendik'
  };
};

const detectIsKepalaSekolah = (g: Guru, profile: SchoolProfile): boolean => {
  const jab = `${g.jenisPtk || ''} ${g.jabatan || ''} ${g.tugasTambahan || ''}`.toLowerCase();
  if (jab.includes('kepala sekolah')) return true;
  const cleanNip = (g.nip || '').replace(/\s+/g, '');
  const ksNip = (profile.nipKepalaSekolah || '').replace(/\s+/g, '');
  if (cleanNip && ksNip && cleanNip === ksNip) return true;
  return false;
};

export const KartuMasterGtkView: React.FC<KartuMasterGtkViewProps> = ({
  profile,
  currentUser,
  guruList,
  tendikList,
  fallbackTtdKsUrl,
  fallbackStempelUrl,
  initialSelectedGtkId,
  onUpdateGuru,
  onUpdateTendik,
  onSelectForLetter
}) => {
  const canEdit = ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek'].includes(currentUser.role);

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [photoFilter, setPhotoFilter] = useState<PhotoFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const [cardMode, setCardMode] = useState<CardLayoutMode>('kartu_id');
  const [sideMode, setSideMode] = useState<CardSideMode>('both');
  const [showGtkScanPanel, setShowGtkScanPanel] = useState<boolean>(false);
  const [browseMode, setBrowseMode] = useState<ScreenBrowseMode>('fokus');
  const [paperSize, setPaperSize] = useState<PaperSizeOption>('A4');
  const [cutGuideMode, setCutGuideMode] = useState<CutGuideMode>('dashed_crop');
  const [sheetRowsOption, setSheetRowsOption] = useState<SheetRowsOption>('auto');
  const [showSheetHeader, setShowSheetHeader] = useState<boolean>(true);
  const [mirrorBackColumns, setMirrorBackColumns] = useState<boolean>(false);
  const [sheetPreviewZoomPct, setSheetPreviewZoomPct] = useState<number>(65);
  const integrationSettings = useMemo(() => getStoredKartuPelajarSettings(), []);

  const [showKop, setShowKop] = useState(true);
  const [showQrCode, setShowQrCode] = useState(true);
  const [showKepegawaian, setShowKepegawaian] = useState(true);
  const [showSensitive, setShowSensitive] = useState(false);
  const [showSignatureStamp, setShowSignatureStamp] = useState(true);
  const [printDateText, setPrintDateText] = useState<string>(() => {
    const now = new Date();
    return `${now.getDate()} ${BULAN_ID[now.getMonth()]} ${now.getFullYear()}`;
  });

  const [printTypography, setPrintTypography] = useState<PrintTypographySettings>(() =>
    getStoredPrintTypography('kartu-gtk', {
      fontFamily: 'jakarta',
      lineSpacing: 'nyaman',
      fontScalePct: 100
    })
  );
  const [previewZoomPct, setPreviewZoomPct] = useState<number>(100);

  const [selectedId, setSelectedId] = useState<string>('');
  const [printScope, setPrintScope] = useState<'single' | 'batch'>('single');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // URL Photo Modal state
  const [urlModalTarget, setUrlModalTarget] = useState<UnifiedGtkItem | null>(null);
  const [urlInputValue, setUrlInputValue] = useState('');

  // Hidden file input ref keyed by active upload target
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingUploadTargetRef = useRef<UnifiedGtkItem | null>(null);

  const unifiedList = useMemo<UnifiedGtkItem[]>(() => {
    let foundKs = false;
    const gurus = guruList
      .filter(g => !g.statusAktif || g.statusAktif === 'Aktif')
      .map(g => {
        const ks = detectIsKepalaSekolah(g, profile);
        if (ks) foundKs = true;
        const item = buildUnifiedItem(g, 'guru');
        return {
          ...item,
          isKepalaSekolah: ks,
          roleLabel: ks ? ('Kepala Sekolah' as const) : ('Guru' as const)
        };
      });
    const tendiks = tendikList
      .filter(t => !t.statusAktif || t.statusAktif === 'Aktif')
      .map(t => buildUnifiedItem(t, 'tendik'));
    const result = [...gurus, ...tendiks];

    if (!foundKs && (profile.kepalaSekolah || '').trim()) {
      const synthKs: Guru = {
        id: 'kepsek_profile',
        nama: profile.kepalaSekolah,
        nip: profile.nipKepalaSekolah || '',
        jabatan: 'Kepala Sekolah',
        jenisPtk: 'Kepala Sekolah',
        mataPelajaran: 'Pimpinan Satuan Pendidikan',
        pangkatGolongan: profile.pangkatKepsek || 'Pembina Tk. I / IV b',
        statusKepegawaian: 'PNS',
        jenisKelamin: 'L',
        statusAktif: 'Aktif'
      };
      result.unshift({
        ...buildUnifiedItem(synthKs, 'guru'),
        isKepalaSekolah: true,
        isSyntheticKs: true,
        roleLabel: 'Kepala Sekolah',
        jabatan: 'Kepala Sekolah',
        tugasUtama: profile.pangkatKepsek || 'Pimpinan Satuan Pendidikan',
        email: (profile.email || '').trim() || '-',
        telepon: (profile.telepon || '').trim() || '-'
      });
    } else {
      // Pin KS to top of list for immediate visibility
      result.sort((a, b) => Number(Boolean(b.isKepalaSekolah)) - Number(Boolean(a.isKepalaSekolah)));
    }
    return result;
  }, [guruList, tendikList, profile]);

  useEffect(() => {
    if (initialSelectedGtkId && unifiedList.some(item => item.id === initialSelectedGtkId)) {
      setSelectedId(initialSelectedGtkId);
      setBrowseMode('fokus');
    }
  }, [initialSelectedGtkId, unifiedList]);

  const filteredList = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return unifiedList.filter(item => {
      if (categoryFilter === 'kepala_sekolah' && !item.isKepalaSekolah) return false;
      if (categoryFilter === 'guru' && (item.entityType !== 'guru' || item.isKepalaSekolah)) return false;
      if (categoryFilter === 'tendik' && item.entityType !== 'tendik') return false;
      if (statusFilter !== 'all' && item.statusBucket !== statusFilter) return false;
      if (photoFilter === 'has_photo' && !item.fotoUrl) return false;
      if (photoFilter === 'no_photo' && !!item.fotoUrl) return false;
      if (!q) return true;
      return (
        (item.displayName || '').toLowerCase().includes(q) ||
        (item.nip || '').toLowerCase().includes(q) ||
        (item.nuptk || '').toLowerCase().includes(q) ||
        (item.jabatan || '').toLowerCase().includes(q) ||
        (item.tugasUtama || '').toLowerCase().includes(q) ||
        (item.pangkatGolongan || '').toLowerCase().includes(q)
      );
    });
  }, [unifiedList, categoryFilter, statusFilter, photoFilter, searchTerm]);

  const selectedItem = useMemo<UnifiedGtkItem | null>(() => {
    if (filteredList.length === 0) return null;
    return filteredList.find(item => item.id === selectedId) || filteredList[0];
  }, [filteredList, selectedId]);

  useEffect(() => {
    if (selectedItem && selectedItem.id !== selectedId) {
      setSelectedId(selectedItem.id);
    }
  }, [selectedItem, selectedId]);

  const stats = useMemo(() => {
    const total = unifiedList.length;
    const guruCount = unifiedList.filter(i => i.entityType === 'guru').length;
    const tendikCount = unifiedList.filter(i => i.entityType === 'tendik').length;
    const photoCount = unifiedList.filter(i => !!i.fotoUrl).length;
    return { total, guruCount, tendikCount, photoCount };
  }, [unifiedList]);

  const handleUpdateTypography = (next: PrintTypographySettings) => {
    setPrintTypography(next);
    saveStoredPrintTypography('kartu-gtk', next);
  };

  const applyPhotoToGtk = (target: UnifiedGtkItem, nextFotoUrl: string, auditLabel: string) => {
    if (target.isSyntheticKs) {
      setFeedback({
        type: 'error',
        message: 'Tambahkan data Kepala Sekolah di menu Master Data Guru agar pas foto tersimpan permanen.'
      });
      return;
    }
    const trimmed = nextFotoUrl.trim();
    if (target.entityType === 'guru') {
      const updated = guruList.map(g => (g.id === target.id ? { ...g, fotoUrl: trimmed } : g));
      onUpdateGuru(updated);
    } else {
      const updated = tendikList.map(t => (t.id === target.id ? { ...t, fotoUrl: trimmed } : t));
      onUpdateTendik(updated);
    }
    appendAuditLog(
      auditLabel,
      trimmed
        ? `Memperbarui pas foto profil ${target.displayName} (${target.entityType.toUpperCase()}).`
        : `Menghapus pas foto profil ${target.displayName} (${target.entityType.toUpperCase()}).`
    );
  };

  const triggerPhotoUploadFor = (target: UnifiedGtkItem) => {
    pendingUploadTargetRef.current = target;
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handlePhotoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = pendingUploadTargetRef.current;
    if (!file || !target) return;

    if (!file.type.startsWith('image/')) {
      setFeedback({ type: 'error', message: 'File harus berupa gambar (JPG, PNG, WEBP).' });
      return;
    }

    try {
      const compressed = await compressGtkPhotoFileToDataUrl(file);
      applyPhotoToGtk(target, compressed, 'UPDATE_FOTO_GTK');
      setFeedback({
        type: 'success',
        message: `Pas foto ${target.displayName} berhasil disimpan ke profil master GTK.`
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal memproses berkas foto.'
      });
    } finally {
      pendingUploadTargetRef.current = null;
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleOpenUrlModal = (target: UnifiedGtkItem) => {
    setUrlModalTarget(target);
    setUrlInputValue(target.raw.fotoUrl && !target.raw.fotoUrl.startsWith('data:image/') ? target.raw.fotoUrl : '');
  };

  const handleSavePhotoUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlModalTarget) return;
    const clean = urlInputValue.trim();
    if (!clean) {
      setFeedback({ type: 'error', message: 'Masukkan URL foto atau tautan Google Drive yang valid.' });
      return;
    }
    applyPhotoToGtk(urlModalTarget, clean, 'UPDATE_FOTO_GTK_URL');
    setFeedback({
      type: 'success',
      message: `Tautan pas foto ${urlModalTarget.displayName} berhasil diperbarui.`
    });
    setUrlModalTarget(null);
    setUrlInputValue('');
  };

  const handleRemovePhoto = (target: UnifiedGtkItem) => {
    applyPhotoToGtk(target, '', 'HAPUS_FOTO_GTK');
    setFeedback({
      type: 'success',
      message: `Pas foto ${target.displayName} telah dihapus.`
    });
  };

  const handlePrintSingle = () => {
    if (!selectedItem) return;
    setPrintScope('single');
    setTimeout(() => window.print(), 80);
  };

  const handlePrintBatch = () => {
    if (filteredList.length === 0) return;
    setPrintScope('batch');
    setTimeout(() => window.print(), 80);
  };

  const selectedIndex = selectedItem ? filteredList.findIndex(i => i.id === selectedItem.id) : -1;
  const goPrev = () => {
    if (selectedIndex > 0) setSelectedId(filteredList[selectedIndex - 1].id);
  };
  const goNext = () => {
    if (selectedIndex >= 0 && selectedIndex < filteredList.length - 1) {
      setSelectedId(filteredList[selectedIndex + 1].id);
    }
  };

  const resolvedTtdSrc = resolveDirectImageUrl(fallbackTtdKsUrl);
  const resolvedStempelSrc = resolveDirectImageUrl(fallbackStempelUrl);
  const resolvedSchoolLogo = resolveDirectImageUrl(profile.sekolahLogoUrl || profile.logoUrl);

  const printItems = printScope === 'single' && selectedItem ? [selectedItem] : filteredList;
  const paperSpec = PAPER_SPECS[paperSize];
  const pageCssSize = paperSpec.cssSize;

  // Hitung grid A4/F4 yang seimbang kiri-kanan & atas-bawah untuk kartu standar ATM (85.6 × 53.98 mm)
  const sheetLayout = useMemo(() => {
    const rowsPerPage =
      sheetRowsOption === 'auto' ? paperSpec.defaultRows : Number(sheetRowsOption);
    const cols = 2;
    const colGapMm = 8; // Jarak aman antar kolom kiri & kanan untuk tanda potong + gunting/cutter
    const rowGapMm =
      paperSize === 'A4'
        ? rowsPerPage >= 5
          ? 3.0 // 5 baris di A4: tinggi konten 281.9 mm (margin atas/bawah 7.55 mm seimbang)
          : 8.0 // 4 baris di A4: tinggi konten 239.92 mm (margin atas/bawah 28.54 mm lega & aman)
        : rowsPerPage >= 5
        ? 8.0 // 5 baris di F4: tinggi konten 301.9 mm (margin atas/bawah 14.05 mm seimbang)
        : 14.0; // 4 baris di F4: tinggi konten 257.92 mm

    const gridWidthMm = cols * CR80_WIDTH_MM + colGapMm;
    const gridHeightMm = rowsPerPage * CR80_HEIGHT_MM + (rowsPerPage - 1) * rowGapMm;
    const marginXMm = (paperSpec.widthMm - gridWidthMm) / 2;
    const marginYMm = (paperSpec.heightMm - gridHeightMm) / 2;
    const itemsPerSheet = sideMode === 'both' ? rowsPerPage : rowsPerPage * cols;

    return {
      rowsPerPage,
      cols,
      colGapMm,
      rowGapMm,
      gridWidthMm,
      gridHeightMm,
      marginXMm,
      marginYMm,
      itemsPerSheet
    };
  }, [paperSize, paperSpec, sheetRowsOption, sideMode]);

  const buildSheetPages = (items: UnifiedGtkItem[]) => {
    const pages: Array<
      Array<Array<{ item: UnifiedGtkItem; side: 'front' | 'back' } | null>>
    > = [];
    const { rowsPerPage, cols } = sheetLayout;

    if (sideMode === 'both') {
      // 1 baris = 1 pegawai (kiri Depan, kanan Belakang) -> mudah dilipat/laminasi & dipotong
      for (let i = 0; i < items.length; i += rowsPerPage) {
        const chunk = items.slice(i, i + rowsPerPage);
        const rows = chunk.map(item => [
          { item, side: 'front' as const },
          { item, side: 'back' as const }
        ]);
        pages.push(rows);
      }
    } else {
      // 1 baris = 2 pegawai (kiri & kanan), 8 kartu/hal (4 baris) atau 10 kartu/hal (5 baris)
      const perPage = rowsPerPage * cols;
      for (let i = 0; i < items.length; i += perPage) {
        const chunk = items.slice(i, i + perPage);
        const rows: Array<Array<{ item: UnifiedGtkItem; side: 'front' | 'back' } | null>> = [];
        for (let r = 0; r < chunk.length; r += cols) {
          const left = chunk[r] ? { item: chunk[r], side: sideMode } : null;
          const right = chunk[r + 1] ? { item: chunk[r + 1], side: sideMode } : null;
          // Mirror kolom saat cetak belakang bolak-balik (flip long edge) agar sejajar dengan sisi depan
          rows.push(sideMode === 'back' && mirrorBackColumns ? [right, left] : [left, right]);
        }
        pages.push(rows);
      }
    }
    return pages;
  };

  const batchPreviewPages = useMemo(
    () => buildSheetPages(filteredList),
    [filteredList, sheetLayout, sideMode, mirrorBackColumns]
  );

  const printSheetPages = useMemo(
    () => buildSheetPages(printItems),
    [printItems, sheetLayout, sideMode, mirrorBackColumns]
  );

  const renderPhotoBox = (
    item: UnifiedGtkItem,
    sizeClass: string,
    interactive: boolean
  ) => (
    <div
      className={`relative ${sizeClass} shrink-0 rounded-md overflow-hidden border border-slate-300 bg-slate-100 flex items-center justify-center group`}
    >
      {item.fotoUrl ? (
        <img
          src={item.fotoUrl}
          alt={`Pas Foto ${item.displayName}`}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-500 p-2 text-center">
          <span className="text-lg font-bold tracking-tight text-slate-700">
            {getInitials(item.displayName)}
          </span>
          <span className="text-[9px] uppercase tracking-wider text-slate-400 mt-1">
            Pas Foto 3×4
          </span>
        </div>
      )}

      {interactive && canEdit && (
        <div className="no-print absolute inset-x-0 bottom-0 p-1.5 bg-slate-900/75 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center justify-center gap-1">
          <button
            type="button"
            onClick={() => triggerPhotoUploadFor(item)}
            className="px-2 py-1 rounded bg-white text-slate-900 hover:bg-blue-50 text-[10px] font-semibold flex items-center gap-1"
            title="Upload Pas Foto dari Perangkat"
          >
            <Upload className="w-3 h-3 text-blue-600" />
            <span>Upload</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenUrlModal(item)}
            className="p-1 rounded bg-slate-800 text-white hover:bg-slate-700"
            title="Tempel URL / Link Google Drive Foto"
          >
            <Link2 className="w-3 h-3" />
          </button>
          {item.fotoUrl && (
            <button
              type="button"
              onClick={() => handleRemovePhoto(item)}
              className="p-1 rounded bg-rose-600 text-white hover:bg-rose-700"
              title="Hapus Foto"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      )}
    </div>
  );

  // Full A4/F4 Individual Dossier Sheet Card
  const renderProfilIndividuCard = (item: UnifiedGtkItem, interactive: boolean) => {
    const raw = item.raw;
    const isGuru = item.entityType === 'guru';
    const qrPayload = `GTK|${item.entityType.toUpperCase()}|${item.displayName}|NIP:${item.nip}|NUPTK:${item.nuptk}|${profile.namaSekolah}`;

    return (
      <article
        key={item.id}
        className="bg-white border border-slate-300 rounded-md p-6 text-slate-900 shadow-xs print:shadow-none print:border-slate-400 print:rounded-none print:p-4"
        style={getPrintTypographyStyleVars(printTypography)}
      >
        {showKop && <OfficialKopSurat profile={profile} compact />}

        {/* Judul Lembar Profil */}
        <div className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-2.5 mb-4">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-600">
              {isGuru
                ? 'Kartu Master Data Pendidik (GTK Guru)'
                : 'Kartu Master Data Tenaga Kependidikan (GTK Tendik)'}
            </div>
            <h3 className="text-base font-extrabold uppercase tracking-tight text-slate-950 mt-0.5">
              Kartu Profil Biodata Individu Pegawai
            </h3>
          </div>
          <div className="text-right font-mono tabular-nums text-[11px] text-slate-700 shrink-0">
            <div className="font-bold text-slate-900">
              {item.nip !== '-' ? `NIP. ${item.nip}` : `NUPTK. ${item.nuptk}`}
            </div>
            <div className="text-[10px] text-slate-500">
              Status: {item.statusPegawai} · {item.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan'}
            </div>
          </div>
        </div>

        {/* Hero Identitas + Pas Foto 3:4 + QR */}
        <div className="flex flex-col sm:flex-row gap-5 items-start pb-4 mb-4 border-b border-slate-200">
          {renderPhotoBox(item, 'w-28 h-36 sm:w-30 sm:h-40', interactive)}

          <div className="flex-1 min-w-0 space-y-2.5">
            <div>
              <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-500">
                Nama Lengkap & Gelar
              </div>
              <div className="text-lg font-extrabold text-slate-950 leading-snug">
                {item.displayName}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
              <div>
                <span className="text-[10px] uppercase tracking-wide text-slate-500 block">
                  NIP / NI PPPK
                </span>
                <span className="font-mono font-bold tabular-nums text-slate-900">
                  {item.nip}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wide text-slate-500 block">
                  NUPTK
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  {item.nuptk}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wide text-slate-500 block">
                  Jenis PTK / Jabatan Pokok
                </span>
                <span className="font-semibold text-slate-900">{item.jabatan}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wide text-slate-500 block">
                  Pangkat / Golongan Ruang
                </span>
                <span className="font-semibold text-slate-900">{item.pangkatGolongan}</span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-[10px] uppercase tracking-wide text-slate-500 block">
                  {isGuru ? 'Mata Pelajaran Diampu' : 'Bidang Tugas Utama'}
                </span>
                <span className="font-semibold text-slate-900">
                  {item.tugasUtama}
                  {item.tugasTambahan !== '-' ? ` · Tugas Tambahan: ${item.tugasTambahan}` : ''}
                </span>
              </div>
            </div>
          </div>

          {showQrCode && (
            <div className="shrink-0 flex flex-col items-center gap-1 border border-slate-200 rounded p-1.5 bg-slate-50/50">
              <ExamCardBarcode value={qrPayload} mode="qr_link" size={62} />
              <span className="text-[9px] font-mono text-slate-500 uppercase">Verifikasi GTK</span>
            </div>
          )}
        </div>

        {/* Section A: Data Pribadi & Domisili */}
        <div className="space-y-4 text-xs">
          <section>
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-1 mb-2">
              A. Identitas Pribadi & Kontak Resmi
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5">
              <div className="flex justify-between gap-3 py-0.5 border-b border-slate-100">
                <span className="text-slate-500">Tempat, Tgl Lahir</span>
                <span className="font-medium text-slate-900 text-right tabular-nums">
                  {item.tempatLahir}, {item.tanggalLahir}
                </span>
              </div>
              <div className="flex justify-between gap-3 py-0.5 border-b border-slate-100">
                <span className="text-slate-500">Agama / Kewarganegaraan</span>
                <span className="font-medium text-slate-900 text-right">
                  {item.agama} / {raw.kewarganegaraan || 'Indonesia (ID)'}
                </span>
              </div>
              <div className="flex justify-between gap-3 py-0.5 border-b border-slate-100">
                <span className="text-slate-500">No. Handphone / WA</span>
                <span className="font-mono font-semibold text-slate-900 text-right tabular-nums">
                  {item.hp}
                </span>
              </div>
              <div className="flex justify-between gap-3 py-0.5 border-b border-slate-100">
                <span className="text-slate-500">Pos-el / Email</span>
                <span className="font-mono text-slate-900 text-right truncate max-w-[230px]">
                  {item.email}
                </span>
              </div>
              <div className="sm:col-span-2 flex justify-between gap-4 py-0.5 border-b border-slate-100">
                <span className="text-slate-500 shrink-0">Alamat Domisili</span>
                <span className="font-medium text-slate-900 text-right">{item.alamatLengkap}</span>
              </div>
            </div>
          </section>

          {/* Section B: Riwayat SK & Kepegawaian */}
          {showKepegawaian && (
            <section>
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-1 mb-2">
                B. Data Kepegawaian & Riwayat SK Kedinasan
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5">
                <div className="flex justify-between gap-3 py-0.5 border-b border-slate-100">
                  <span className="text-slate-500">Status Kepegawaian</span>
                  <span className="font-semibold text-slate-900 text-right">{item.statusPegawai}</span>
                </div>
                <div className="flex justify-between gap-3 py-0.5 border-b border-slate-100">
                  <span className="text-slate-500">Lembaga Pengangkat</span>
                  <span className="font-medium text-slate-900 text-right">
                    {raw.lembagaPengangkatan || 'Pemerintah Provinsi Jawa Timur'}
                  </span>
                </div>
                <div className="flex justify-between gap-3 py-0.5 border-b border-slate-100">
                  <span className="text-slate-500">SK Pengangkatan</span>
                  <span className="font-mono text-slate-900 text-right tabular-nums">
                    {raw.skPengangkatan || '-'}
                  </span>
                </div>
                <div className="flex justify-between gap-3 py-0.5 border-b border-slate-100">
                  <span className="text-slate-500">TMT Pengangkatan</span>
                  <span className="font-mono text-slate-900 text-right tabular-nums">
                    {formatTanggalIndo(raw.tmtPengangkatan)}
                  </span>
                </div>
                <div className="flex justify-between gap-3 py-0.5 border-b border-slate-100">
                  <span className="text-slate-500">SK CPNS / TMT PNS</span>
                  <span className="font-mono text-slate-900 text-right tabular-nums">
                    {raw.skCpns || '-'} / {formatTanggalIndo(raw.tmtPns)}
                  </span>
                </div>
                <div className="flex justify-between gap-3 py-0.5 border-b border-slate-100">
                  <span className="text-slate-500">Sumber Gaji / Karpeg</span>
                  <span className="font-medium text-slate-900 text-right">
                    {raw.sumberGaji || 'APBD Provinsi'} · {raw.karpeg || '-'}
                  </span>
                </div>
              </div>
            </section>
          )}

          {/* Section C: Data Keluarga, Pajak & Bank (Opsional Sensitif) */}
          {showSensitive && (
            <section>
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-1 mb-2">
                C. Administrasi Kependudukan, Keluarga & Perbankan
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5">
                <div className="flex justify-between gap-3 py-0.5 border-b border-slate-100">
                  <span className="text-slate-500">NIK (KTP) / No. KK</span>
                  <span className="font-mono text-slate-900 text-right tabular-nums">
                    {item.nik} / {raw.noKk || '-'}
                  </span>
                </div>
                <div className="flex justify-between gap-3 py-0.5 border-b border-slate-100">
                  <span className="text-slate-500">NPWP</span>
                  <span className="font-mono text-slate-900 text-right tabular-nums">
                    {raw.npwp || '-'}
                  </span>
                </div>
                <div className="flex justify-between gap-3 py-0.5 border-b border-slate-100">
                  <span className="text-slate-500">Ibu Kandung</span>
                  <span className="font-medium text-slate-900 text-right">
                    {raw.namaIbuKandung || '-'}
                  </span>
                </div>
                <div className="flex justify-between gap-3 py-0.5 border-b border-slate-100">
                  <span className="text-slate-500">Status & Pasangan</span>
                  <span className="font-medium text-slate-900 text-right">
                    {raw.statusPerkawinan || '-'} ({raw.namaSuamiIstri || '-'})
                  </span>
                </div>
                <div className="sm:col-span-2 flex justify-between gap-3 py-0.5 border-b border-slate-100">
                  <span className="text-slate-500">Rekening Penggajian</span>
                  <span className="font-mono text-slate-900 text-right tabular-nums">
                    {raw.bank || 'Bank Jatim'} · {raw.nomorRekeningBank || '-'} (a.n. {raw.rekeningAtasNama || item.displayName})
                  </span>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Pengesahan Kepala Sekolah */}
        {showSignatureStamp && (
          <div className="mt-6 pt-3 flex items-end justify-between gap-4 text-xs">
            <div className="text-[10px] text-slate-500 space-y-0.5 max-w-xs">
              <div>Dokumen ini bersumber dari Database Induk GTK {profile.namaSekolah}.</div>
              <div className="font-mono">
                ID Pegawai: {item.id} · Dicetak: {printDateText}
              </div>
            </div>

            <div className="relative w-64 text-left pl-4">
              <div className="text-[11px] text-slate-800">
                {profile.kota || 'Surabaya'}, {printDateText}
              </div>
              <div className="text-[11px] font-semibold text-slate-900">
                Kepala Sekolah,
              </div>
              <div className="relative h-16 my-0.5 flex items-center">
                {resolvedStempelSrc ? (
                  <img
                    src={resolvedStempelSrc}
                    alt="Stempel Sekolah"
                    className="absolute -left-5 top-0 w-16 h-16 object-contain opacity-85 pointer-events-none"
                  />
                ) : (
                  <SchoolStampSvg
                    schoolName={profile.namaSekolah}
                    className="absolute -left-5 top-0 w-16 h-16 opacity-80 pointer-events-none"
                  />
                )}
                {resolvedTtdSrc ? (
                  <img
                    src={resolvedTtdSrc}
                    alt="Tanda Tangan Kepala Sekolah"
                    className="relative z-10 h-13 w-auto object-contain ml-2"
                  />
                ) : (
                  <KepalaSekolahSignatureSvg className="relative z-10 w-28 h-12 ml-2" />
                )}
              </div>
              <div className="font-bold underline text-slate-950 text-[11px]">
                {profile.kepalaSekolah || 'Kepala Sekolah'}
              </div>
              <div className="font-mono text-[10px] text-slate-700 tabular-nums">
                NIP. {profile.nipKepalaSekolah || '-'}
              </div>
            </div>
          </div>
        )}
      </article>
    );
  };

  // Compact ID Card:
  // - Kepala Sekolah: Exclusive Royal Obsidian & 24K Champagne Gold Executive Card
  // - Guru: Futuristic Cyber-Indigo & Luminous Cyan Glass-Mesh Card
  // - Tendik: Futuristic Obsidian-Teal & Aurora Mint Matrix Card
  // Supports Front (Identity + QR Absen Masuk/Pulang) & Back (QRIS Pembayaran + Pengesahan)
  const renderCompactIdCard = (
    item: UnifiedGtkItem,
    interactive: boolean,
    sideOverride?: 'front' | 'back'
  ) => {
    const isKs = Boolean(item.isKepalaSekolah);
    const isGuru = item.entityType === 'guru';
    const presensiUrl = buildGtkPresensiValue(integrationSettings, {
      id: item.id,
      nama: item.displayName,
      nip: item.nip,
      roleLabel: item.roleLabel
    });
    const qrisInfo = buildGtkQrisPayload(
      integrationSettings,
      {
        id: item.id,
        nama: item.displayName,
        nip: item.nip,
        roleLabel: item.roleLabel
      },
      profile.namaSekolah
    );

    const cardFrontBg = isKs
      ? 'linear-gradient(145deg, #171412 0%, #241e19 48%, #0d0b0a 100%)'
      : isGuru
      ? 'linear-gradient(140deg, #0b1224 0%, #112240 55%, #0c2b48 100%)'
      : 'linear-gradient(140deg, #061b1a 0%, #0b2f2d 55%, #0f3f3a 100%)';

    const accentBorder = isKs
      ? '#d4af37'
      : isGuru
      ? 'rgba(56, 189, 248, 0.55)'
      : 'rgba(45, 212, 191, 0.55)';

    const accentText = isKs ? 'text-amber-300' : isGuru ? 'text-cyan-300' : 'text-emerald-300';
    const accentBadge = isKs
      ? 'bg-amber-400/15 border-amber-300/60 text-amber-200'
      : isGuru
      ? 'bg-cyan-400/15 border-cyan-300/45 text-cyan-100'
      : 'bg-emerald-400/15 border-emerald-300/45 text-emerald-100';
    const photoBorder = isKs ? '#eab308' : isGuru ? '#38bdf8' : '#2dd4bf';
    const forPrint = !interactive;

    const renderFront = () => (
      <article
        className={`relative overflow-hidden text-white select-none flex flex-col justify-between ${
          forPrint
            ? 'box-border shrink-0'
            : 'rounded-[12px] w-full max-w-[430px] min-h-[214px] sm:min-h-[268px]'
        }`}
        style={{
          background: cardFrontBg,
          border: `${isKs ? '1.5px' : '1px'} solid ${accentBorder}`,
          width: forPrint ? `${CR80_WIDTH_MM}mm` : undefined,
          height: forPrint ? `${CR80_HEIGHT_MM}mm` : undefined,
          borderRadius: forPrint ? `${CR80_RADIUS_MM}mm` : undefined,
          boxSizing: 'border-box',
          boxShadow: forPrint
            ? 'none'
            : isKs
            ? '0 14px 32px -12px rgba(212, 175, 55, 0.35)'
            : '0 12px 28px -14px rgba(15, 23, 42, 0.45)'
        }}
      >
        {isKs ? (
          <KepalaSekolahExclusiveBackdrop />
        ) : (
          <GtkFuturisticVectorBackdrop variant={isGuru ? 'guru' : 'tendik'} />
        )}

        {/* Header */}
        <div
          className={`relative z-10 flex items-center justify-between gap-2 ${
            forPrint ? 'px-[3.5mm] pt-[2.8mm] pb-[1.2mm]' : 'px-3 sm:px-4 pt-2.5 sm:pt-3 pb-1 sm:pb-1.5'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`rounded-full bg-white/95 shrink-0 flex items-center justify-center overflow-hidden border ${
                forPrint ? 'w-[7mm] h-[7mm] p-[0.4mm]' : 'w-7 h-7 sm:w-9 sm:h-9 p-0.5'
              }`}
              style={{ borderColor: accentBorder }}
            >
              {resolvedSchoolLogo ? (
                <img
                  src={resolvedSchoolLogo}
                  alt={profile.namaSekolah}
                  className="w-full h-full object-contain"
                />
              ) : profile.logoType === 'default' || profile.logoType === 'default_vector' ? (
                <Sman9SurabayaLogoSvg className="w-full h-full" />
              ) : (
                <PemprovJatimLogo className="w-full h-full" />
              )}
            </div>
            <div className="min-w-0 leading-tight">
              <div
                className={`uppercase tracking-[0.16em] font-bold truncate flex items-center gap-1 ${accentText} ${
                  forPrint ? 'text-[4.6pt]' : 'text-[8px]'
                }`}
              >
                {isKs && <Crown className={forPrint ? 'w-[2.2mm] h-[2.2mm]' : 'w-3 h-3'} />}
                <span>
                  {isKs
                    ? 'Executive Leadership ID'
                    : isGuru
                    ? 'Kartu Digital Pendidik'
                    : 'Kartu Digital Tendik'}
                </span>
              </div>
              <div
                className={`font-black uppercase tracking-tight truncate text-white ${
                  forPrint ? 'text-[7.2pt]' : 'text-[12px]'
                }`}
                style={isKs ? { fontFamily: "'Cinzel', 'Playfair Display', Georgia, serif" } : undefined}
              >
                {profile.namaSekolah}
              </div>
            </div>
          </div>

          <div className="flex flex-col items-end gap-0.5 shrink-0">
            <SmartCardChipSvg
              tone={isKs ? 'gold' : isGuru ? 'cyan' : 'emerald'}
              className={forPrint ? 'w-[6.5mm] h-[4.6mm]' : 'w-7 h-5'}
            />
            <span
              className={`rounded font-mono font-bold border uppercase ${accentBadge} ${
                forPrint ? 'px-[1.2mm] py-[0.2mm] text-[4pt]' : 'px-1.5 py-0 text-[7.5px]'
              }`}
            >
              {isKs ? 'KEPALA SEKOLAH' : item.statusBucket}
            </span>
          </div>
        </div>

        {/* Body */}
        <div
          className={`relative z-10 flex items-center flex-1 ${
            forPrint ? 'px-[3.5mm] py-[1.2mm] gap-[2.8mm]' : 'px-3 sm:px-4 py-1.5 sm:py-2 gap-2.5 sm:gap-3.5'
          }`}
        >
          {/* Portrait */}
          <div
            className={`relative rounded-[7px] bg-slate-900/60 overflow-hidden shrink-0 flex items-center justify-center group ${
              forPrint ? 'w-[17.5mm] h-[23mm]' : 'w-[58px] h-[76px] sm:w-[70px] sm:h-[90px]'
            }`}
            style={{
              border: `2px solid ${photoBorder}`,
              boxShadow: isKs && !forPrint ? '0 0 0 2px rgba(212,175,55,0.28)' : undefined
            }}
          >
            {item.fotoUrl ? (
              <img
                src={item.fotoUrl}
                alt={item.displayName}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <span className={`font-extrabold ${accentText} ${forPrint ? 'text-[9pt]' : 'text-lg'}`}>
                {getInitials(item.displayName)}
              </span>
            )}
            {interactive && canEdit && !item.isSyntheticKs && (
              <button
                type="button"
                onClick={() => triggerPhotoUploadFor(item)}
                className="absolute inset-0 bg-slate-950/70 text-white opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-[9px] font-semibold cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Foto</span>
              </button>
            )}
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0 leading-snug">
            <div
              className={`font-extrabold leading-tight line-clamp-2 ${
                isKs ? 'text-amber-50' : 'text-white'
              } ${forPrint ? 'text-[7.6pt] mb-[0.6mm]' : 'text-[11.5px] sm:text-[13px] mb-0.5 sm:mb-1'}`}
              style={isKs ? { fontFamily: "'Playfair Display', Georgia, serif" } : undefined}
            >
              {item.displayName}
            </div>
            <div
              className={`font-semibold truncate ${accentText} ${
                forPrint ? 'text-[5.2pt] mb-[1mm]' : 'text-[8.5px] sm:text-[9.5px] mb-1 sm:mb-1.5'
              }`}
            >
              {isKs ? item.pangkatGolongan : `${item.jabatan} · ${item.tugasUtama}`}
            </div>

            <div
              className={`grid text-slate-200 ${
                forPrint
                  ? 'grid-cols-[10mm_1fr] gap-y-[0.4mm] text-[4.8pt]'
                  : 'grid-cols-[38px_1fr] sm:grid-cols-[44px_1fr] gap-y-0.5 text-[8.5px] sm:text-[9.5px]'
              }`}
            >
              <span className="opacity-70">NIP</span>
              <span className="font-mono font-bold tabular-nums truncate">: {item.nip}</span>

              <span className="opacity-70">{isKs ? 'NPSN' : 'NUPTK'}</span>
              <span className="font-mono tabular-nums truncate">
                : {isKs ? profile.npsn || '-' : item.nuptk}
              </span>

              <span className="opacity-70">Gol.</span>
              <span className="truncate">: {item.pangkatGolongan}</span>

              <span className="opacity-70">ID</span>
              <span className={`font-mono font-bold truncate ${accentText}`}>
                : {qrisInfo.pairingCode}
              </span>
            </div>
          </div>
        </div>

        {/* Footer with QR Absen Masuk/Pulang */}
        <div
          className={`relative z-10 flex items-end justify-between gap-2 ${
            forPrint ? 'px-[3.5mm] pb-[2.4mm]' : 'px-3 sm:px-4 pb-2.5 sm:pb-3 pt-1'
          }`}
        >
          <div className="min-w-0 leading-tight pb-0.5">
            <div
              className={`font-semibold truncate ${accentText} ${
                forPrint ? 'text-[4.6pt]' : 'text-[7.5px] sm:text-[8.5px]'
              }`}
            >
              Absen Masuk / Pulang · Pembayaran QRIS
            </div>
            <div
              className={`text-slate-300/80 font-mono truncate ${
                forPrint ? 'text-[4.2pt]' : 'text-[7px] sm:text-[8px]'
              }`}
            >
              {(profile.website?.replace(/^https?:\/\//i, '').replace(/sman9surabaya\.sch\.id/gi, 'sman9sby.sch.id') || 'sman9sby.sch.id')} · {item.hp}
            </div>
          </div>

          {showQrCode && (
            <div className="flex flex-col items-center shrink-0">
              <div
                className={`bg-white rounded p-[2px] border flex items-center justify-center ${
                  forPrint ? 'w-[8mm] h-[8mm]' : 'w-10 h-10 sm:w-12 sm:h-12'
                }`}
                style={{ borderColor: accentBorder }}
              >
                <ExamCardBarcode
                  value={presensiUrl}
                  mode="qr_link"
                  size={forPrint ? 26 : 42}
                  bare
                  fluid
                />
              </div>
              <span
                className={`uppercase font-extrabold tracking-wider mt-[2px] leading-none ${accentText} ${
                  forPrint ? 'text-[3.6pt]' : 'text-[6px] sm:text-[6.5px]'
                }`}
              >
                QR Absen
              </span>
            </div>
          )}
        </div>
      </article>
    );

    const renderBack = () => (
      <article
        className={`relative overflow-hidden text-white select-none flex flex-col justify-between ${
          forPrint
            ? 'box-border shrink-0'
            : 'rounded-[12px] w-full max-w-[430px] min-h-[214px] sm:min-h-[268px]'
        }`}
        style={{
          background: cardFrontBg,
          border: `${isKs ? '1.5px' : '1px'} solid ${accentBorder}`,
          width: forPrint ? `${CR80_WIDTH_MM}mm` : undefined,
          height: forPrint ? `${CR80_HEIGHT_MM}mm` : undefined,
          borderRadius: forPrint ? `${CR80_RADIUS_MM}mm` : undefined,
          boxSizing: 'border-box',
          boxShadow: forPrint ? 'none' : '0 12px 28px -14px rgba(15, 23, 42, 0.45)'
        }}
      >
        {isKs ? (
          <KepalaSekolahExclusiveBackdrop />
        ) : (
          <GtkFuturisticVectorBackdrop variant={isGuru ? 'guru' : 'tendik'} />
        )}

        <div
          className={`relative z-10 flex items-center justify-between gap-2 border-b ${
            forPrint ? 'px-[3.5mm] pt-[2.8mm] pb-[1.2mm]' : 'px-3 sm:px-4 pt-2.5 sm:pt-3 pb-1 sm:pb-1.5'
          }`}
          style={{ borderColor: isKs ? 'rgba(212,175,55,0.35)' : 'rgba(148,163,184,0.28)' }}
        >
          <span
            className={`font-extrabold uppercase tracking-wider truncate ${accentText} ${
              forPrint ? 'text-[5.4pt]' : 'text-[8.5px] sm:text-[9.5px]'
            }`}
          >
            {isKs ? 'Executive QRIS & Pengesahan' : 'Kartu Absen & Penyandingan QRIS'}
          </span>
          <span className={`font-mono font-bold shrink-0 ${accentText} ${forPrint ? 'text-[4.6pt]' : 'text-[7.5px] sm:text-[8.5px]'}`}>
            {qrisInfo.pairingCode}
          </span>
        </div>

        <div
          className={`relative z-10 flex flex-1 items-center gap-2.5 sm:gap-3 ${
            forPrint ? 'px-[3.5mm] py-[1.6mm]' : 'px-3 sm:px-4 py-1.5 sm:py-2.5'
          }`}
        >
          <div className="flex-1 min-w-0 space-y-1.5">
            <ol
              className={`list-decimal list-inside space-y-0.5 text-slate-200 ${
                forPrint ? 'text-[4.4pt] leading-tight' : 'text-[8.2px] leading-snug'
              }`}
            >
              <li>Pindai QR sisi depan untuk Absen Masuk &amp; Pulang.</li>
              <li>Pindai QRIS ini untuk transaksi koperasi/kantin sekolah.</li>
              <li>Identitas resmi {item.roleLabel} {profile.namaSekolah}.</li>
            </ol>

            <div
              className={`pt-1.5 border-t border-white/15 ${
                forPrint ? 'text-[4.2pt]' : 'text-[7.8px]'
              }`}
            >
              <div className={`font-bold truncate ${accentText}`}>
                {integrationSettings.qrisMerchantName || `Koperasi / Kantin ${profile.namaSekolah}`}
              </div>
              <div className="font-mono text-slate-300 truncate">
                NMID: {integrationSettings.qrisNmid || 'Atur di Kartu Pelajar › QRIS'}
              </div>
              <div className="text-slate-400 truncate">
                Limit {formatRupiah(integrationSettings.qrisDailyLimit)}/hr · {integrationSettings.qrisPeruntukan || 'Multi-fungsi'}
              </div>
            </div>
          </div>

          <div
            className={`bg-white rounded-lg shrink-0 flex flex-col items-center shadow-sm ${
              forPrint ? 'p-[1.2mm] w-[24mm]' : 'p-1.5 sm:p-2 w-[88px] sm:w-[108px]'
            }`}
            style={{ border: `1.5px solid ${accentBorder}` }}
          >
            <div className="w-full flex items-center justify-between mb-0.5">
              <span className={`font-black text-slate-950 ${forPrint ? 'text-[5pt]' : 'text-[8.5px] sm:text-[9.5px]'}`}>
                QRIS
              </span>
              <span className={`font-bold text-slate-500 ${forPrint ? 'text-[3.4pt]' : 'text-[6px] sm:text-[6.5px]'}`}>
                GPN
              </span>
            </div>
            <div
              className={
                forPrint
                  ? 'w-[18mm] h-[18mm] flex items-center justify-center'
                  : 'w-[68px] h-[68px] sm:w-[80px] sm:h-[80px] flex items-center justify-center'
              }
            >
              {integrationSettings.qrisMode === 'uploaded_image' &&
              integrationSettings.qrisUploadedImageUrl ? (
                <img
                  src={integrationSettings.qrisUploadedImageUrl}
                  alt="QRIS"
                  className="w-full h-full object-contain"
                />
              ) : (
                <ExamCardBarcode
                  value={qrisInfo.payload}
                  mode="qr_link"
                  size={forPrint ? 48 : 76}
                  bare
                  fluid
                />
              )}
            </div>
            <span className={`font-mono font-bold text-slate-700 mt-0.5 truncate max-w-full ${forPrint ? 'text-[3.3pt]' : 'text-[6px] sm:text-[6.5px]'}`}>
              {qrisInfo.isOfficialEmvco ? 'CRC16 VALID' : qrisInfo.pairingCode}
            </span>
          </div>
        </div>

        <div
          className={`relative z-10 flex items-end justify-between gap-2 ${
            forPrint ? 'px-[3.5mm] pb-[2.2mm]' : 'px-3 sm:px-4 pb-2.5 sm:pb-3 pt-1'
          }`}
        >
          <div className={`min-w-0 leading-tight text-slate-300/80 ${forPrint ? 'text-[4pt]' : 'text-[6.8px] sm:text-[7.5px]'}`}>
            <div className="font-semibold text-white truncate">{profile.namaSekolah}</div>
            <div className="truncate">{profile.alamat || '-'}</div>
          </div>
          {showSignatureStamp && (
            <div className={`text-right shrink-0 leading-tight max-w-[46%] ${forPrint ? 'text-[4pt]' : 'text-[6.8px] sm:text-[7.5px]'}`}>
              <div className="text-slate-400 truncate">Ditetapkan di {profile.kota || 'Surabaya'}</div>
              <div className={`font-bold underline mt-0.5 truncate ${accentText}`}>
                {profile.kepalaSekolah || 'Kepala Sekolah'}
              </div>
            </div>
          )}
        </div>
      </article>
    );

    if (sideOverride === 'front') {
      return (
        <div style={getPrintTypographyStyleVars(printTypography)} className="print-card-avoid">
          {renderFront()}
        </div>
      );
    }
    if (sideOverride === 'back') {
      return (
        <div style={getPrintTypographyStyleVars(printTypography)} className="print-card-avoid">
          {renderBack()}
        </div>
      );
    }

    return (
      <div
        key={item.id}
        className={`print-card-avoid flex flex-wrap items-center justify-center ${
          forPrint ? 'gap-[4mm]' : 'gap-4'
        }`}
        style={getPrintTypographyStyleVars(printTypography)}
      >
        {(sideMode === 'both' || sideMode === 'front') && renderFront()}
        {(sideMode === 'both' || sideMode === 'back') && renderBack()}
      </div>
    );
  };

  // Grid & tanda potong presisi (crop marks + garis putus-putus tepat pada batas 85.6 × 53.98 mm)
  const renderCutCell = (
    slot: { item: UnifiedGtkItem; side: 'front' | 'back' } | null,
    key: string
  ) => {
    const showDashed = cutGuideMode === 'dashed_crop';
    const showSolid = cutGuideMode === 'solid_thin';
    const showCrop = cutGuideMode === 'dashed_crop' || cutGuideMode === 'crop_only';
    const cropLen = '3mm';
    const cropOff = '0.9mm';
    const cropColor = '#1e293b';

    return (
      <div
        key={key}
        className="relative shrink-0"
        style={{
          width: `${CR80_WIDTH_MM}mm`,
          height: `${CR80_HEIGHT_MM}mm`,
          boxSizing: 'border-box'
        }}
      >
        {slot ? (
          renderCompactIdCard(slot.item, false, slot.side)
        ) : (
          <div
            style={{
              width: `${CR80_WIDTH_MM}mm`,
              height: `${CR80_HEIGHT_MM}mm`,
              borderRadius: `${CR80_RADIUS_MM}mm`,
              boxSizing: 'border-box'
            }}
            className="flex items-center justify-center bg-slate-50/50 text-[6pt] font-mono text-slate-300"
          >
            {cutGuideMode !== 'none' ? 'Slot Kosong' : ''}
          </div>
        )}

        {/* Garis potong tepat di keliling kartu ATM/CR80 (85.6 × 53.98 mm) */}
        {(showDashed || showSolid) && (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              boxSizing: 'border-box',
              pointerEvents: 'none',
              border: showDashed ? '0.25mm dashed #475569' : '0.25mm solid #64748b'
            }}
          />
        )}

        {/* Tanda siku sudut (Crop Marks) untuk potong akurat dengan penggaris / cutter */}
        {showCrop && (
          <>
            {/* Sudut Kiri Atas */}
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: 0,
                left: `calc(-${cropOff} - ${cropLen})`,
                width: cropLen,
                height: '0.28mm',
                backgroundColor: cropColor
              }}
            />
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: 0,
                top: `calc(-${cropOff} - ${cropLen})`,
                width: '0.28mm',
                height: cropLen,
                backgroundColor: cropColor
              }}
            />
            {/* Sudut Kanan Atas */}
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: 0,
                right: `calc(-${cropOff} - ${cropLen})`,
                width: cropLen,
                height: '0.28mm',
                backgroundColor: cropColor
              }}
            />
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                right: 0,
                top: `calc(-${cropOff} - ${cropLen})`,
                width: '0.28mm',
                height: cropLen,
                backgroundColor: cropColor
              }}
            />
            {/* Sudut Kiri Bawah */}
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                bottom: 0,
                left: `calc(-${cropOff} - ${cropLen})`,
                width: cropLen,
                height: '0.28mm',
                backgroundColor: cropColor
              }}
            />
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: 0,
                bottom: `calc(-${cropOff} - ${cropLen})`,
                width: '0.28mm',
                height: cropLen,
                backgroundColor: cropColor
              }}
            />
            {/* Sudut Kanan Bawah */}
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                bottom: 0,
                right: `calc(-${cropOff} - ${cropLen})`,
                width: cropLen,
                height: '0.28mm',
                backgroundColor: cropColor
              }}
            />
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                right: 0,
                bottom: `calc(-${cropOff} - ${cropLen})`,
                width: '0.28mm',
                height: cropLen,
                backgroundColor: cropColor
              }}
            />
          </>
        )}
      </div>
    );
  };

  // Render lembar A4 / F4 seimbang dengan grid pemotongan kartu & penomoran halaman
  const renderMassPrintSheets = (
    pages: Array<Array<Array<{ item: UnifiedGtkItem; side: 'front' | 'back' } | null>>>,
    isPreview: boolean
  ) => {
    const isTight = sheetLayout.marginYMm < 11;
    const totalPages = pages.length;
    const showFullRulerLines = cutGuideMode === 'dashed_crop';

    return pages.map((rows, pageIdx) => (
      <section
        key={`${isPreview ? 'preview' : 'print'}-sheet-${pageIdx}`}
        className={`relative bg-white overflow-hidden box-border ${
          isPreview
            ? 'shadow-lg border border-slate-300 mx-auto'
            : 'gtk-print-sheet kartu-gtk-page-break'
        }`}
        style={{
          width: `${paperSpec.widthMm}mm`,
          height: `${paperSpec.heightMm}mm`,
          boxSizing: 'border-box',
          paddingTop: `${sheetLayout.marginYMm}mm`,
          paddingBottom: `${sheetLayout.marginYMm}mm`,
          paddingLeft: `${sheetLayout.marginXMm}mm`,
          paddingRight: `${sheetLayout.marginXMm}mm`
        }}
      >
        {/* Garis pandu penggaris tipis melintasi tepi kertas untuk potong massal dengan cutter/guillotine */}
        {showFullRulerLines && (
          <div aria-hidden="true" className="pointer-events-none">
            {[0, 1].map(colIdx => {
              const xLeft =
                sheetLayout.marginXMm + colIdx * (CR80_WIDTH_MM + sheetLayout.colGapMm);
              const xRight = xLeft + CR80_WIDTH_MM;
              return (
                <React.Fragment key={`vguide-${colIdx}`}>
                  <span
                    style={{
                      position: 'absolute',
                      top: 0,
                      bottom: 0,
                      left: `${xLeft}mm`,
                      borderLeft: '0.18mm dotted rgba(100,116,139,0.42)'
                    }}
                  />
                  <span
                    style={{
                      position: 'absolute',
                      top: 0,
                      bottom: 0,
                      left: `${xRight}mm`,
                      borderLeft: '0.18mm dotted rgba(100,116,139,0.42)'
                    }}
                  />
                </React.Fragment>
              );
            })}
            {Array.from({ length: sheetLayout.rowsPerPage }).map((_, rIdx) => {
              const yTop =
                sheetLayout.marginYMm + rIdx * (CR80_HEIGHT_MM + sheetLayout.rowGapMm);
              const yBottom = yTop + CR80_HEIGHT_MM;
              return (
                <React.Fragment key={`hguide-${rIdx}`}>
                  <span
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      top: `${yTop}mm`,
                      borderTop: '0.18mm dotted rgba(100,116,139,0.42)'
                    }}
                  />
                  <span
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      top: `${yBottom}mm`,
                      borderTop: '0.18mm dotted rgba(100,116,139,0.42)'
                    }}
                  />
                </React.Fragment>
              );
            })}
          </div>
        )}

        {/* Header margin tipis (di luar area kartu agar tidak mengganggu ukuran ATM) */}
        {showSheetHeader && (
          <div
            style={{
              position: 'absolute',
              top: isTight ? '1.8mm' : '4mm',
              left: `${sheetLayout.marginXMm}mm`,
              right: `${sheetLayout.marginXMm}mm`,
              fontSize: isTight ? '5.5pt' : '6.8pt',
              lineHeight: 1.2
            }}
            className="flex items-center justify-between text-slate-500 font-medium select-none"
          >
            <span className="truncate max-w-[58%]">
              Kartu Digital Presensi GTK &bull; {profile.namaSekolah}
              {sideMode === 'back' && mirrorBackColumns ? ' (Belakang Mirror Bolak-Balik)' : ''}
            </span>
            <span className="font-mono font-semibold text-slate-600 shrink-0">
              {paperSpec.shortLabel} &bull; CR80 (85,6&times;53,98 mm) &bull; Hal. {pageIdx + 1}/{totalPages}
            </span>
          </div>
        )}

        {/* Grid Kartu Seimbang */}
        <div
          className="relative z-10 flex flex-col"
          style={{
            gap: `${sheetLayout.rowGapMm}mm`,
            width: `${sheetLayout.gridWidthMm}mm`
          }}
        >
          {rows.map((row, rowIdx) => (
            <div
              key={`sheet-${pageIdx}-row-${rowIdx}`}
              className="flex items-start"
              style={{
                gap: `${sheetLayout.colGapMm}mm`
              }}
            >
              {row.map((slot, colIdx) =>
                renderCutCell(slot, `sheet-${pageIdx}-r${rowIdx}-c${colIdx}`)
              )}
            </div>
          ))}
        </div>

        {/* Footer margin panduan potong */}
        {showSheetHeader && (
          <div
            style={{
              position: 'absolute',
              bottom: isTight ? '1.8mm' : '4mm',
              left: `${sheetLayout.marginXMm}mm`,
              right: `${sheetLayout.marginXMm}mm`,
              fontSize: isTight ? '5.2pt' : '6.4pt',
              lineHeight: 1.2
            }}
            className="flex items-center justify-between text-slate-400 select-none"
          >
            <span>
              &#9986; Potong tepat pada{' '}
              {cutGuideMode === 'crop_only'
                ? 'tanda siku sudut (crop mark)'
                : cutGuideMode === 'solid_thin'
                ? 'garis potong tipis'
                : cutGuideMode === 'none'
                ? 'tepi bingkai kartu'
                : 'garis putus-putus & tanda siku sudut'}{' '}
              (Skala cetak 100% / Actual Size)
            </span>
            <span className="font-mono shrink-0">
              {sheetLayout.rowsPerPage} baris &times; 2 kolom ({sideMode === 'both' ? `${sheetLayout.rowsPerPage} GTK` : `${sheetLayout.rowsPerPage * 2} kartu`}/hal)
            </span>
          </div>
        )}
      </section>
    ));
  };

  return (
    <div className="space-y-4">
      <style>{`
        ${getScopedPrintTypographyCss('.kartu-gtk-print-scope')}
        @media print {
          @page {
            size: ${pageCssSize};
            margin: ${cardMode === 'kartu_id' ? '0' : '10mm 12mm'};
          }
          html, body {
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body * {
            visibility: hidden !important;
          }
          #printable-kartu-gtk-sheet,
          #printable-kartu-gtk-sheet * {
            visibility: visible !important;
          }
          #printable-kartu-gtk-sheet {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: ${cardMode === 'kartu_id' ? `${paperSpec.widthMm}mm` : '100%'} !important;
            display: block !important;
            background: #ffffff !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .gtk-print-sheet {
            margin: 0 !important;
            box-shadow: none !important;
            border: none !important;
            page-break-inside: avoid;
            break-inside: avoid;
          }
          .kartu-gtk-page-break {
            break-after: page;
            page-break-after: always;
          }
          .kartu-gtk-page-break:last-child {
            break-after: auto;
            page-break-after: auto;
          }
        }
      `}</style>

      {/* Hidden File Input shared across individual photo upload buttons */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/jpg"
        onChange={handlePhotoFileSelected}
        className="hidden"
      />

      {/* Top Workspace Control Card (No Print) */}
      <div className="no-print bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Contact2 className="w-5 h-5 text-blue-700 shrink-0" />
              <h2 className="text-base font-bold text-slate-900">
                Kartu Master Data & Profil Guru dan Tendik
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Data diambil langsung secara otomatis dari Database Induk Guru & Tendik, dilengkapi unggah pas foto individu serta siap cetak per pegawai maupun massal.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-0.5 bg-slate-100 rounded-lg border border-slate-200 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setBrowseMode('fokus')}
                className={`px-2.5 py-1.5 rounded-md flex items-center gap-1.5 transition-colors ${
                  browseMode === 'fokus'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <IdCard className="w-3.5 h-3.5" />
                <span>Fokus Individu</span>
              </button>
              <button
                type="button"
                onClick={() => setBrowseMode('galeri')}
                className={`px-2.5 py-1.5 rounded-md flex items-center gap-1.5 transition-colors ${
                  browseMode === 'galeri'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Grid2X2 className="w-3.5 h-3.5" />
                <span>Galeri Kartu</span>
              </button>
              {cardMode === 'kartu_id' && (
                <button
                  type="button"
                  onClick={() => setBrowseMode('lembar')}
                  className={`px-2.5 py-1.5 rounded-md flex items-center gap-1.5 transition-colors ${
                    browseMode === 'lembar'
                      ? 'bg-white text-indigo-800 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Lembar Cetak ({batchPreviewPages.length})</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGtkScanPanel(prev => !prev)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border cursor-pointer ${
                showGtkScanPanel
                  ? 'bg-cyan-700 text-white border-cyan-700'
                  : 'bg-cyan-50 hover:bg-cyan-100 text-cyan-900 border-cyan-300'
              }`}
            >
              <ScanLine className="w-3.5 h-3.5" />
              <span>{showGtkScanPanel ? 'Tutup Scan Absen' : 'Scan Absen Masuk/Pulang'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrintSingle}
              disabled={!selectedItem}
              className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40"
            >
              <Printer className="w-3.5 h-3.5 text-blue-700" />
              <span>Cetak Individu Ini</span>
            </button>

            <button
              type="button"
              onClick={handlePrintBatch}
              disabled={filteredList.length === 0}
              className="px-3.5 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs disabled:opacity-40"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Massal ({filteredList.length})</span>
            </button>
          </div>
        </div>

        {/* Inline Feedback Toast */}
        {feedback && (
          <div
            className={`flex items-center justify-between gap-2 px-3.5 py-2 rounded-md border text-xs ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-slate-500 hover:text-slate-800"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Compact Summary Strip (Tabular Numerals) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="border border-slate-200 rounded-md px-3 py-2 bg-slate-50/70">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Total GTK Terdaftar
            </div>
            <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
              {stats.total} <span className="text-xs font-medium text-slate-500">pegawai</span>
            </div>
          </div>
          <div className="border border-slate-200 rounded-md px-3 py-2 bg-slate-50/70">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Tenaga Pendidik (Guru)
            </div>
            <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
              {stats.guruCount}
            </div>
          </div>
          <div className="border border-slate-200 rounded-md px-3 py-2 bg-slate-50/70">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Tenaga Kependidikan
            </div>
            <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
              {stats.tendikCount}
            </div>
          </div>
          <div className="border border-slate-200 rounded-md px-3 py-2 bg-slate-50/70">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Pas Foto Terpasang
            </div>
            <div className="text-lg font-extrabold text-emerald-700 tabular-nums mt-0.5">
              {stats.photoCount}
              <span className="text-xs font-medium text-slate-500"> / {stats.total}</span>
            </div>
          </div>
        </div>

        {/* Filter & Format Controls */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100 text-xs">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Cari nama, NIP, NUPTK, mapel, atau jabatan..."
              className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={e => setCategoryFilter(e.target.value as CategoryFilter)}
            className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white font-medium text-slate-800"
            aria-label="Filter Kategori GTK"
          >
            <option value="all">Semua GTK &amp; KS ({unifiedList.length})</option>
            <option value="kepala_sekolah">Kepala Sekolah (Eksklusif)</option>
            <option value="guru">Guru / Pendidik (Futuristis)</option>
            <option value="tendik">Tendik / Karyawan (Futuristis)</option>
          </select>

          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as StatusFilter)}
            className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white font-medium text-slate-800"
            aria-label="Filter Status Kepegawaian"
          >
            <option value="all">Semua Status ASN/Non-ASN</option>
            <option value="PNS">PNS</option>
            <option value="PPPK">PPPK</option>
            <option value="HONORER">GTT / PTT / Honorer</option>
          </select>

          <select
            value={photoFilter}
            onChange={e => setPhotoFilter(e.target.value as PhotoFilter)}
            className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white font-medium text-slate-800"
            aria-label="Filter Status Foto"
          >
            <option value="all">Semua Status Foto</option>
            <option value="has_photo">Sudah Ada Foto</option>
            <option value="no_photo">Belum Ada Foto</option>
          </select>

          <select
            value={cardMode}
            onChange={e => setCardMode(e.target.value as CardLayoutMode)}
            className="px-2.5 py-1.5 border border-blue-300 rounded-md bg-blue-50 font-semibold text-blue-900"
            aria-label="Format Kartu"
          >
            <option value="kartu_id">Kartu ID Futuristis &amp; Eksklusif (CR80)</option>
            <option value="profil_individu">Profil Biodata Lengkap (1/Hal)</option>
          </select>

          {cardMode === 'kartu_id' && (
            <select
              value={sideMode}
              onChange={e => setSideMode(e.target.value as CardSideMode)}
              className="px-2.5 py-1.5 border border-cyan-300 rounded-md bg-cyan-50 font-semibold text-cyan-900"
              aria-label="Sisi Kartu"
            >
              <option value="both">Depan &amp; Belakang (QRIS)</option>
              <option value="front">Depan (Absen QR)</option>
              <option value="back">Belakang (QRIS)</option>
            </select>
          )}

          <select
            value={paperSize}
            onChange={e => setPaperSize(e.target.value as PaperSizeOption)}
            className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white font-medium text-slate-800"
            aria-label="Ukuran Kertas"
          >
            <option value="A4">Kertas A4</option>
            <option value="F4">Kertas F4 / Folio</option>
          </select>
        </div>

        {/* Toggle Visibility & Typography Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-[11px]">
          <div className="flex flex-wrap items-center gap-3 text-slate-700">
            {cardMode === 'profil_individu' && (
              <>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showKop}
                    onChange={e => setShowKop(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Kop Surat Resmi</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showKepegawaian}
                    onChange={e => setShowKepegawaian(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Riwayat SK & TMT</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showSensitive}
                    onChange={e => setShowSensitive(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Data NIK, NPWP, Keluarga & Bank</span>
                </label>
              </>
            )}
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showQrCode}
                onChange={e => setShowQrCode(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>QR Verifikasi</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showSignatureStamp}
                onChange={e => setShowSignatureStamp(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>TTD & Stempel Kepala Sekolah</span>
            </label>
            {showSignatureStamp && cardMode === 'profil_individu' && (
              <input
                type="text"
                value={printDateText}
                onChange={e => setPrintDateText(e.target.value)}
                className="px-2 py-0.5 border border-slate-300 rounded text-[11px] font-medium w-36"
                title="Tanggal Pengesahan Kartu"
              />
            )}
          </div>

          <PrintTypographyBar
            value={printTypography}
            onChange={handleUpdateTypography}
            previewZoomPct={browseMode === 'fokus' ? previewZoomPct : undefined}
            onPreviewZoomChange={browseMode === 'fokus' ? setPreviewZoomPct : undefined}
            zoomPresets={[75, 85, 100]}
            compact
          />
        </div>

        {/* Pengaturan Cetak Massal Standar ATM / CR80 (A4 / F4 & Grid Pemotongan) */}
        {cardMode === 'kartu_id' && (
          <div className="pt-2.5 border-t border-indigo-100 bg-indigo-50/55 -mx-5 -mb-5 px-5 py-3 rounded-b-lg space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-indigo-950">
                  <Scissors className="w-3.5 h-3.5 text-indigo-700" />
                  <span>Cetak Massal CR80 (Standar ATM/ID):</span>
                </span>

                <select
                  value={paperSize}
                  onChange={e => setPaperSize(e.target.value as PaperSizeOption)}
                  className="px-2.5 py-1 border border-indigo-300 rounded-md bg-white font-semibold text-indigo-950 text-[11px]"
                  aria-label="Ukuran Kertas Cetak Massal"
                >
                  <option value="A4">Kertas A4 (210 &times; 297 mm)</option>
                  <option value="F4">Kertas F4 / Folio (215 &times; 330 mm)</option>
                </select>

                <select
                  value={sheetRowsOption}
                  onChange={e => setSheetRowsOption(e.target.value as SheetRowsOption)}
                  className="px-2.5 py-1 border border-indigo-300 rounded-md bg-white font-medium text-slate-800 text-[11px]"
                  aria-label="Jumlah Baris per Lembar"
                >
                  <option value="auto">
                    Otomatis Seimbang ({paperSpec.defaultRows} baris &bull;{' '}
                    {sideMode === 'both'
                      ? `${paperSpec.defaultRows} GTK/hal`
                      : `${paperSpec.defaultRows * 2} kartu/hal`}
                    )
                  </option>
                  <option value="4">
                    4 Baris Lega ({sideMode === 'both' ? '4 GTK / 8 sisi per hal' : '8 kartu / hal'})
                  </option>
                  <option value="5">
                    5 Baris Padat ({sideMode === 'both' ? '5 GTK / 10 sisi per hal' : '10 kartu / hal'})
                  </option>
                </select>

                <select
                  value={cutGuideMode}
                  onChange={e => setCutGuideMode(e.target.value as CutGuideMode)}
                  className="px-2.5 py-1 border border-indigo-300 rounded-md bg-white font-medium text-slate-800 text-[11px]"
                  aria-label="Gaya Grid Pemotongan"
                >
                  <option value="dashed_crop">Grid Putus-Putus + Tanda Siku Sudut</option>
                  <option value="crop_only">Tanda Siku Sudut Saja (Crop Mark)</option>
                  <option value="solid_thin">Garis Potong Tipis Penuh</option>
                  <option value="none">Tanpa Grid Pemotongan</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-700">
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showSheetHeader}
                    onChange={e => setShowSheetHeader(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span>Info Halaman &amp; Panduan Potong</span>
                </label>

                {sideMode === 'back' && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-medium text-indigo-900">
                    <input
                      type="checkbox"
                      checked={mirrorBackColumns}
                      onChange={e => setMirrorBackColumns(e.target.checked)}
                      className="rounded border-indigo-400 text-indigo-600"
                    />
                    <FlipHorizontal2 className="w-3.5 h-3.5 text-indigo-700" />
                    <span>Mirror Kolom (Bolak-Balik)</span>
                  </label>
                )}

                <button
                  type="button"
                  onClick={() => setBrowseMode(browseMode === 'lembar' ? 'fokus' : 'lembar')}
                  className={`px-2.5 py-1 rounded-md border font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    browseMode === 'lembar'
                      ? 'bg-indigo-700 text-white border-indigo-700'
                      : 'bg-white hover:bg-indigo-100 text-indigo-900 border-indigo-300'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{browseMode === 'lembar' ? 'Tutup Pratinjau Lembar' : 'Pratinjau Lembar Cetak'}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-indigo-900/90 border-t border-indigo-100/80 pt-2">
              <div className="font-mono font-semibold tabular-nums">
                Ukuran kartu presisi: 85,6 &times; 53,98 mm (ISO CR80/ATM) &bull; Margin{' '}
                {sheetLayout.marginXMm.toFixed(1)} mm kiri/kanan, {sheetLayout.marginYMm.toFixed(1)} mm atas/bawah &bull; Total{' '}
                {batchPreviewPages.length} lembar ({filteredList.length} GTK)
              </div>
              <div className="text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-0.5 font-medium">
                Tips printer: pilih Skala <strong>100% / Ukuran Asli</strong> &amp; Margin <strong>Tidak Ada (None)</strong> agar ukuran sesuai kartu ATM.
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Optional Embedded GTK Scan Absen Masuk & Pulang Portal */}
      {showGtkScanPanel && (
        <div className="no-print">
          <PresensiGtkScanPortal
            profile={profile}
            guruList={guruList}
            tendikList={tendikList}
            settings={integrationSettings}
          />
        </div>
      )}

      {/* Main Content Area (No Print - Screen Workspace) */}
      <div className="no-print">
        {filteredList.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-xs text-slate-500">
            Tidak ada data guru atau tendik yang cocok dengan pencarian/filter saat ini.
          </div>
        ) : browseMode === 'fokus' && selectedItem ? (
          <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-4 items-start">
            {/* Left Directory Roster */}
            <aside className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs">
              <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs font-bold text-slate-800">
                <span>Daftar GTK ({filteredList.length})</span>
                <span className="text-[10px] font-mono text-slate-500">
                  Klik nama untuk lihat kartu
                </span>
              </div>
              <div className="max-h-[720px] overflow-y-auto divide-y divide-slate-100">
                {filteredList.map(item => {
                  const active = item.id === selectedItem.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`w-full text-left px-3 py-2.5 flex items-center gap-3 transition-colors ${
                        active ? 'bg-blue-50/90' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="w-9 h-11 rounded overflow-hidden border border-slate-200 bg-slate-100 shrink-0 flex items-center justify-center">
                        {item.fotoUrl ? (
                          <img
                            src={item.fotoUrl}
                            alt={item.displayName}
                            className="w-full h-full object-cover object-top"
                          />
                        ) : (
                          <span className="text-[10px] font-bold text-slate-500">
                            {getInitials(item.displayName)}
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div
                          className={`text-xs font-bold truncate ${
                            active ? 'text-blue-950' : 'text-slate-900'
                          }`}
                        >
                          {item.displayName}
                        </div>
                        <div className="text-[10.5px] text-slate-500 truncate">
                          {item.entityType === 'guru' ? 'Guru' : 'Tendik'} · {item.tugasUtama}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 truncate tabular-nums">
                          {item.nip !== '-' ? item.nip : `NUPTK ${item.nuptk}`}
                        </div>
                      </div>
                      {item.fotoUrl ? (
                        <ImageIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <Camera className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Right Active Individual Card Workspace */}
            <div className="space-y-3">
              {/* Individual Action Bar */}
              <div className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-xs text-xs">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={goPrev}
                    disabled={selectedIndex <= 0}
                    className="p-1.5 border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-40"
                    title="Pegawai Sebelumnya"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-mono text-[11px] text-slate-600 tabular-nums px-1.5">
                    {selectedIndex + 1} / {filteredList.length}
                  </span>
                  <button
                    type="button"
                    onClick={goNext}
                    disabled={selectedIndex < 0 || selectedIndex >= filteredList.length - 1}
                    className="p-1.5 border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-40"
                    title="Pegawai Berikutnya"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() => triggerPhotoUploadFor(selectedItem)}
                        className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-semibold flex items-center gap-1.5"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{selectedItem.fotoUrl ? 'Ganti Pas Foto' : 'Upload Pas Foto'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenUrlModal(selectedItem)}
                        className="px-2.5 py-1.5 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded font-medium flex items-center gap-1.5"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Link URL Foto</span>
                      </button>
                      {selectedItem.fotoUrl && (
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(selectedItem)}
                          className="px-2.5 py-1.5 border border-rose-200 hover:bg-rose-50 text-rose-700 rounded font-medium flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus Foto</span>
                        </button>
                      )}
                    </>
                  )}
                  {onSelectForLetter && (
                    <button
                      type="button"
                      onClick={() =>
                        onSelectForLetter({ type: selectedItem.entityType, data: selectedItem.raw })
                      }
                      className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded font-semibold flex items-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Buat SPT</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Card Preview Surface */}
              <div
                className="kartu-gtk-print-scope origin-top transition-transform"
                style={{
                  transform: previewZoomPct !== 100 ? `scale(${previewZoomPct / 100})` : undefined
                }}
              >
                {cardMode === 'profil_individu' ? (
                  renderProfilIndividuCard(selectedItem, true)
                ) : (
                  <div className="bg-white border border-slate-200 rounded-lg p-6 shadow-xs">
                    {renderCompactIdCard(selectedItem, true)}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : browseMode === 'lembar' && cardMode === 'kartu_id' ? (
          /* Sheet Layout Preview Mode: Pratinjau Lembar Cetak A4/F4 Lengkap dengan Grid Potong */
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-slate-700">
                <Layers className="w-4 h-4 text-indigo-700" />
                <span className="font-bold text-slate-900">
                  Pratinjau Lembar {paperSpec.label}
                </span>
                <span className="text-slate-500">
                  &bull; {batchPreviewPages.length} lembar &bull;{' '}
                  {sideMode === 'both'
                    ? `${sheetLayout.rowsPerPage} GTK (depan + belakang)/lembar`
                    : `${sheetLayout.rowsPerPage * 2} kartu/lembar`}{' '}
                  &bull; Grid 2&times;{sheetLayout.rowsPerPage}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-500">Zoom:</span>
                {[45, 65, 85, 100].map(pct => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setSheetPreviewZoomPct(pct)}
                    className={`px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                      sheetPreviewZoomPct === pct
                        ? 'bg-indigo-700 text-white border-indigo-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handlePrintBatch}
                  disabled={filteredList.length === 0}
                  className="ml-1 px-3 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded-md text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Sekarang</span>
                </button>
              </div>
            </div>

            <div className="bg-slate-200/75 border border-slate-300 rounded-lg p-5 overflow-auto max-h-[820px]">
              <div
                className="flex flex-col items-center gap-6 origin-top mx-auto"
                style={{
                  transform:
                    sheetPreviewZoomPct !== 100
                      ? `scale(${sheetPreviewZoomPct / 100})`
                      : undefined,
                  marginBottom:
                    sheetPreviewZoomPct < 100
                      ? `-${Math.round((100 - sheetPreviewZoomPct) * 0.55)}%`
                      : undefined
                }}
              >
                {renderMassPrintSheets(batchPreviewPages, true)}
              </div>
            </div>
          </div>
        ) : (
          /* Gallery Mode: Grid of Individual Cards */
          <div
            className={`kartu-gtk-print-scope grid gap-4 ${
              cardMode === 'kartu_id'
                ? 'grid-cols-1 md:grid-cols-2'
                : 'grid-cols-1 xl:grid-cols-2'
            }`}
          >
            {filteredList.map(item => (
              <div key={item.id} className="space-y-1.5">
                <div className="flex items-center justify-between px-1 text-[11px] text-slate-600">
                  <span className="font-semibold text-slate-800 truncate">{item.displayName}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => triggerPhotoUploadFor(item)}
                        className="px-2 py-0.5 border border-slate-300 bg-white hover:bg-slate-50 rounded font-medium flex items-center gap-1"
                      >
                        <Camera className="w-3 h-3 text-blue-600" />
                        <span>{item.fotoUrl ? 'Ganti Foto' : 'Upload Foto'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(item.id);
                        setPrintScope('single');
                        setTimeout(() => window.print(), 80);
                      }}
                      className="px-2 py-0.5 bg-slate-800 hover:bg-slate-900 text-white rounded font-medium flex items-center gap-1"
                    >
                      <Printer className="w-3 h-3" />
                      <span>Cetak</span>
                    </button>
                  </div>
                </div>
                {cardMode === 'profil_individu'
                  ? renderProfilIndividuCard(item, true)
                  : renderCompactIdCard(item, true)}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Dedicated Hidden-on-Screen Printable Sheet */}
      <div id="printable-kartu-gtk-sheet" className="hidden print:block kartu-gtk-print-scope">
        {cardMode === 'profil_individu' ? (
          <div>
            {printItems.map(item => (
              <div key={`print-prof-${item.id}`} className="kartu-gtk-page-break">
                {renderProfilIndividuCard(item, false)}
              </div>
            ))}
          </div>
        ) : (
          <div>{renderMassPrintSheets(printSheetPages, false)}</div>
        )}
      </div>

      {/* URL Photo Input Modal */}
      {urlModalTarget && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 max-w-md w-full p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div>
                <h3 className="font-bold text-sm text-slate-900">Tautan Foto Profil GTK</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">{urlModalTarget.displayName}</p>
              </div>
              <button
                type="button"
                onClick={() => setUrlModalTarget(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSavePhotoUrl} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  URL Gambar / Tautan Berbagi Google Drive:
                </label>
                <input
                  type="url"
                  required
                  value={urlInputValue}
                  onChange={e => setUrlInputValue(e.target.value)}
                  placeholder="https://drive.google.com/file/d/.../view"
                  className="w-full px-3 py-2 border border-slate-300 rounded font-mono text-xs"
                />
                <p className="text-[10.5px] text-slate-500 mt-1">
                  Tautan Google Drive yang dibagikan publik otomatis dikonversi menjadi pratinjau pas foto.
                </p>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setUrlModalTarget(null)}
                  className="px-3.5 py-1.5 border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded font-semibold"
                >
                  Simpan Foto URL
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
