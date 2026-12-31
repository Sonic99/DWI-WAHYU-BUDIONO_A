import React, { useCallback, useMemo, useState } from 'react';
import {
  FileText,
  Plus,
  Printer,
  Save,
  Send,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  X,
  Eraser,
  Archive,
  Edit3,
  Type,
  Users,
  ExternalLink,
  Copy,
  Link2,
  BookOpenCheck,
  UserCheck,
  Landmark,
  ListChecks,
  FolderArchive,
  ArchiveRestore,
  FilePlus2,
  Search,
  Download,
  CopyPlus,
  AlertCircle
} from 'lucide-react';
import {
  SchoolProfile,
  Siswa,
  SuketPipRecord,
  SuketPipRowItem,
  SuratKeluar,
  User
} from '../types';
import {
  getStoredSuketPipRecords,
  saveStoredSuketPipRecords,
  appendAuditLog
} from '../services/storageService';
import {
  DEFAULT_SUKET_PIP_WPS_URL,
  SuketArchiveSortMode,
  cleanNomorUrutRaw,
  computeSequenceSummary,
  exportSuketPipArchiveExcel,
  formatFullNomorSurat,
  formatTanggalDashIndo,
  generateNewSuketId,
  getNomorSequenceKey,
  getSuketStudentName,
  parseNomorUrutNumber,
  pushSuketRevisionVault,
  sortSuketArchive
} from '../services/suketPipArchiveService';
import { PemprovJatimLogo } from './OfficialStamps';
import { resolveDirectImageUrl } from './ExamCardBarcode';
import { KodeKlasifikasiModal } from './KodeKlasifikasiModal';
import { KeperluanSuratModal } from './KeperluanSuratModal';
import { SuketPipRecoveryModal } from './SuketPipRecoveryModal';

interface SuketPipViewProps {
  profile: SchoolProfile;
  currentUser: User;
  siswaList: Siswa[];
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
  onSaveToSuratKeluar?: (surat: SuratKeluar, isNew: boolean) => void;
  onOpenPiagamPipFolder?: () => void;
}

const toSafeHttpUrl = (raw?: string): string => {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '';
  } catch {
    return '';
  }
};

const createSampleRow = (): SuketPipRowItem => ({
  id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
  provinsi: 'JATIM',
  kabKota: 'SURABAYA',
  namaSekolah: 'SMAN 9',
  namaSiswa: 'MOHAMMAD RAFKA SYAPUTRA',
  dana: '1.800.000',
  pipId: 'G2182053226300021',
  noTabungan: '2149682138',
  pip: '-'
});

const createBlankRow = (): SuketPipRowItem => ({
  id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
  provinsi: 'JATIM',
  kabKota: 'SURABAYA',
  namaSekolah: 'SMAN 9',
  namaSiswa: '',
  dana: '',
  pipId: '',
  noTabungan: '',
  pip: ''
});

const createDefaultRecord = (
  profile: SchoolProfile,
  blankMode = false,
  mode: 'pip_bank' | 'siswa_aktif' = 'pip_bank'
): SuketPipRecord => {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const year = today.slice(0, 4);
  const isSiswaAktif = mode === 'siswa_aktif';
  const namaSekolah = profile.namaSekolah || 'SMA Negeri 9 Surabaya';
  return {
    id: `suket-${mode}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    mode,
    nomorKodeDepan: isSiswaAktif ? '400.3.8' : '400.3.8.8',
    nomorUrut: '',
    nomorKodeSatuan: '101.8.1.9',
    nomorTahun: year,
    judulSurat: 'SURAT KETERANGAN',
    pejabatNama: (profile.kepalaSekolah || 'TRI KURNIAWATI, M.Pd.').toUpperCase(),
    pejabatNip: profile.nipKepalaSekolah || '197203251997032003',
    pejabatJabatan: `Kepala ${namaSekolah}`,
    pejabatInstansi: namaSekolah,
    pejabatPangkat: isSiswaAktif ? 'Pembina Utama Muda (IV/c)' : 'Pembina Utama Muda / IV.c',
    namaSekolahIsi: namaSekolah,
    tahunPelajaran: isSiswaAktif ? `${year} – ${Number(year) + 1}` : `${year} - ${Number(year) + 1}`,
    kelas: blankMode ? '' : isSiswaAktif ? 'XII-C4' : 'XI-C2',
    nisn: blankMode ? '' : isSiswaAktif ? '0089207841' : '0091963700',
    siswaNama: blankMode ? '' : 'ALDINO PAMUNGKAS',
    siswaNis: blankMode ? '' : '19066',
    siswaTempatLahir: blankMode ? '' : 'SURABAYA',
    siswaTanggalLahir: blankMode ? '' : '05-Juli-2008',
    siswaProgram: blankMode ? '' : '( UMUM ) KUR. MERDEKA',
    siswaAlamat: blankMode ? '' : 'PLOSO 8 B / 9 SURABAYA',
    siswaNamaOrtu: blankMode ? '' : 'ESA TRISNAYANTI',
    siswaPekerjaanOrtu: blankMode ? '' : 'Tidak bekerja',
    pengajuTipe: 'siswa',
    alumniTahunPelajaran: '',
    namaPemohonTerkait: '',
    hubunganPemohon: 'Orang Tua',
    keperluanKhusus: blankMode
      ? ''
      : 'Mengurus Buku Tabungan BNI ( Beasiswa PIP ) yang hilang',
    jenisLayanan: 'Pembuatan buku tabungan',
    namaBank: 'Bank BNI / Aktivasi Bank',
    keperluan: 'Pendidikan',
    keteranganSkPip: 'SK Pemberian PIP Lewat Usulan Sekolah',
    nomorSkPip: blankMode ? '' : `840/PLPP.1.3/BP/SK.218/${year}`,
    kalimatPenutup: 'Demikian surat keterangan ini dibuat untuk dipergunakan sebagaimana mestinya.',
    kotaSurat: profile.kota || 'Surabaya',
    tanggalSurat: today,
    useCustomTanggalText: true,
    tanggalSuratText: formatTanggalDashIndo(today),
    npsn: profile.npsn || '20532263',
    rows: blankMode ? [createBlankRow()] : [createSampleRow()],
    showDotsWhenEmpty: true,
    useDigitalTtd: false,
    wpsDocUrl: DEFAULT_SUKET_PIP_WPS_URL,
    updatedAt: nowIso
  };
};

export const SuketPipView: React.FC<SuketPipViewProps> = ({
  profile,
  currentUser,
  siswaList,
  fallbackTtdKsUrl,
  fallbackStempelUrl,
  onSaveToSuratKeluar,
  onOpenPiagamPipFolder
}) => {
  const [archive, setArchive] = useState<SuketPipRecord[]>(getStoredSuketPipRecords);
  // Start with a fresh draft (never preload existing[0] with its old ID) to prevent accidental overwrites.
  const [draft, setDraft] = useState<SuketPipRecord>(() =>
    createDefaultRecord(profile, false, 'pip_bank')
  );
  const [editingArchiveId, setEditingArchiveId] = useState<string | null>(null);
  const [sideTab, setSideTab] = useState<'form' | 'arsip'>('form');
  const [fontSizePt, setFontSizePt] = useState<number>(11);
  const [spacingMode, setSpacingMode] = useState<'rapat' | 'ideal' | 'lega'>('ideal');
  const [siswaSearch, setSiswaSearch] = useState('');
  const [archiveSearch, setArchiveSearch] = useState('');
  const [archiveModeFilter, setArchiveModeFilter] = useState<'ALL' | 'pip_bank' | 'siswa_aktif'>('ALL');
  const [archiveYearFilter, setArchiveYearFilter] = useState<string>('ALL');
  const [archiveSort, setArchiveSort] = useState<SuketArchiveSortMode>('nomor_desc');
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' | 'info' } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showKodeModal, setShowKodeModal] = useState(false);
  const [showKeperluanModal, setShowKeperluanModal] = useState(false);
  const [showRecoveryModal, setShowRecoveryModal] = useState(false);

  const activeMode: 'pip_bank' | 'siswa_aktif' =
    draft.mode === 'siswa_aktif' ? 'siswa_aktif' : 'pip_bank';

  const showToast = useCallback(
    (text: string, tone: 'success' | 'error' | 'info' = 'success') => {
      setToast({ text, tone });
      window.setTimeout(() => {
        setToast(prev => (prev?.text === text ? null : prev));
      }, 4000);
    },
    []
  );

  const rawWpsUrl = draft.wpsDocUrl !== undefined ? draft.wpsDocUrl : DEFAULT_SUKET_PIP_WPS_URL;
  const activeWpsUrl = toSafeHttpUrl(rawWpsUrl) || DEFAULT_SUKET_PIP_WPS_URL;

  const handleCopyWpsUrl = useCallback(async () => {
    const urlToCopy = activeWpsUrl;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(urlToCopy);
      } else {
        const temp = document.createElement('textarea');
        temp.value = urlToCopy;
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      }
      showToast('Link dokumen WPS berhasil disalin.');
    } catch {
      showToast('Gagal menyalin otomatis. Silakan salin dari kolom link.', 'error');
    }
  }, [activeWpsUrl, showToast]);

  const cleanWebsite = (profile.website || 'www.sman9sby.sch.id')
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  const fullWebsite = cleanWebsite.startsWith('www.') ? cleanWebsite : `www.${cleanWebsite}`;
  const cleanEmail = profile.email || 'smanixsurabaya@gmail.com';
  const cleanTelp = profile.telepon || '031 – 5342608';
  const cleanFax = profile.faksimili || '031 – 5477817';
  const cleanAlamat = profile.alamat || 'Jalan Wijayakusuma No. 48';
  const cleanKota = profile.kota || 'Surabaya';
  const cleanKodePos = profile.kodePos || '60272';

  const ttdSrc = resolveDirectImageUrl(fallbackTtdKsUrl);
  const stempelSrc = resolveDirectImageUrl(fallbackStempelUrl);

  const filteredSiswa = useMemo(() => {
    const q = siswaSearch.trim().toLowerCase();
    const base = siswaList.slice(0, 60);
    if (!q) return base;
    return siswaList
      .filter(s => `${s.nama} ${s.nisn || ''} ${s.kelas || ''}`.toLowerCase().includes(q))
      .slice(0, 40);
  }, [siswaList, siswaSearch]);

  const renderField = (val: string | undefined, dotLen = 18, bold = false) => {
    const trimmed = (val || '').trim();
    if (trimmed) {
      return <span className={bold ? 'font-bold' : ''}>{trimmed}</span>;
    }
    if (draft.showDotsWhenEmpty) {
      return (
        <span
          className="inline-block border-b border-dotted border-black align-baseline"
          style={{ minWidth: `${dotLen * 4}px` }}
        >
          &nbsp;
        </span>
      );
    }
    return <span className="inline-block" style={{ minWidth: `${dotLen * 3.5}px` }}>&nbsp;</span>;
  };

  const fullNomorSurat = formatFullNomorSurat(
    { ...draft, mode: activeMode },
    draft.showDotsWhenEmpty
  );

  const archiveYears = useMemo(() => {
    const years = new Set<string>();
    archive.forEach(item => {
      const y = (item.nomorTahun || '').trim();
      if (y) years.add(y);
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [archive]);

  const sequenceSummary = useMemo(
    () => computeSequenceSummary(archive, archiveYearFilter === 'ALL' ? draft.nomorTahun : archiveYearFilter),
    [archive, archiveYearFilter, draft.nomorTahun]
  );

  const archiveSeqSummaryView = useMemo(
    () => computeSequenceSummary(archive, archiveYearFilter),
    [archive, archiveYearFilter]
  );

  const duplicateNomorMatch = useMemo(() => {
    const key = getNomorSequenceKey({ ...draft, mode: activeMode });
    if (!key) return null;
    return (
      archive.find(
        item =>
          item.id !== editingArchiveId &&
          getNomorSequenceKey(item) === key
      ) || null
    );
  }, [archive, draft, activeMode, editingArchiveId]);

  const duplicateKeySet = useMemo(
    () => new Set(archiveSeqSummaryView.duplicateNomorKeys),
    [archiveSeqSummaryView.duplicateNomorKeys]
  );

  const filteredSortedArchive = useMemo(() => {
    const q = archiveSearch.trim().toLowerCase();
    const filtered = archive.filter(item => {
      const itemMode = item.mode === 'siswa_aktif' ? 'siswa_aktif' : 'pip_bank';
      if (archiveModeFilter !== 'ALL' && itemMode !== archiveModeFilter) return false;
      if (archiveYearFilter !== 'ALL' && (item.nomorTahun || '').trim() !== archiveYearFilter) return false;
      if (!q) return true;
      const hay = [
        getSuketStudentName(item),
        formatFullNomorSurat(item, false),
        item.nomorUrut || '',
        item.kelas || '',
        item.nisn || '',
        item.siswaNis || '',
        item.keperluanKhusus || '',
        item.namaBank || '',
        item.nomorSkPip || '',
        item.tanggalSuratText || item.tanggalSurat || '',
        item.recoveryNote || ''
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
    return sortSuketArchive(filtered, archiveSort);
  }, [archive, archiveModeFilter, archiveYearFilter, archiveSearch, archiveSort]);

  const editingRecord = useMemo(
    () => (editingArchiveId ? archive.find(a => a.id === editingArchiveId) || null : null),
    [archive, editingArchiveId]
  );

  const displayTanggal = draft.useCustomTanggalText && draft.tanggalSuratText?.trim()
    ? draft.tanggalSuratText.trim()
    : formatTanggalDashIndo(draft.tanggalSurat) || '...............';

  const pengajuTipe: 'siswa' | 'alumni' | 'orang_tua' = draft.pengajuTipe || 'siswa';
  const isNonSiswaKelasKosong = pengajuTipe === 'alumni' || pengajuTipe === 'orang_tua';
  const ALUMNI_TAHUN_PRESETS = [
    '2025/2026',
    '2024/2025',
    '2023/2024',
    '2022/2023',
    '2021/2022',
    '2020/2021'
  ];

  const handlePatch = (patch: Partial<SuketPipRecord>) => {
    setDraft(prev => {
      const next = { ...prev, ...patch };
      if (next.pengajuTipe === 'alumni' || next.pengajuTipe === 'orang_tua') {
        next.kelas = '';
      }
      return next;
    });
  };

  const handleSelectPengajuTipe = (nextType: 'siswa' | 'alumni' | 'orang_tua') => {
    setDraft(prev => {
      const isNonSiswa = nextType === 'alumni' || nextType === 'orang_tua';
      return {
        ...prev,
        pengajuTipe: nextType,
        kelas: isNonSiswa ? '' : prev.kelas,
        hubunganPemohon:
          nextType === 'orang_tua' ? prev.hubunganPemohon || 'Orang Tua' : prev.hubunganPemohon || '',
        namaPemohonTerkait:
          nextType === 'alumni'
            ? prev.namaPemohonTerkait || prev.siswaNama || ''
            : nextType === 'orang_tua'
              ? prev.namaPemohonTerkait || prev.siswaNamaOrtu || ''
              : prev.namaPemohonTerkait || ''
      };
    });
  };

  const handleRowPatch = (rowId: string, field: keyof SuketPipRowItem, val: string) => {
    setDraft(prev => ({
      ...prev,
      rows: prev.rows.map(r => (r.id === rowId ? { ...r, [field]: val } : r))
    }));
  };

  const handleAddRow = () => {
    setDraft(prev => ({
      ...prev,
      rows: [...prev.rows, createBlankRow()]
    }));
  };

  const handleRemoveRow = (rowId: string) => {
    setDraft(prev => ({
      ...prev,
      rows: prev.rows.length > 1 ? prev.rows.filter(r => r.id !== rowId) : prev.rows
    }));
  };

  const handleSwitchMode = (target: 'pip_bank' | 'siswa_aktif') => {
    if (target === activeMode) return;
    // Always open a fresh draft when switching mode so existing archives are never accidentally overwritten
    const nextDraft = createDefaultRecord(profile, false, target);
    const seq = computeSequenceSummary(archive, nextDraft.nomorTahun);
    if (seq.numberedCount > 0) {
      nextDraft.nomorUrut = seq.nextSuggestedNomorUrut;
    }
    setEditingArchiveId(null);
    setDraft(nextDraft);
    showToast(
      `Beralih ke draf baru ${target === 'siswa_aktif' ? 'Suket Siswa Aktif / Kehilangan Tabungan' : 'Suket Aktivasi Bank (PIP)'}.`,
      'info'
    );
  };

  const handlePickSiswa = (siswaId: string) => {
    const s = siswaList.find(x => x.id === siswaId);
    if (!s) return;

    if (activeMode === 'siswa_aktif') {
      let tempat = s.tempatLahir || '';
      let tgl = s.tanggalLahir ? formatTanggalDashIndo(s.tanggalLahir) || s.tanggalLahir : '';
      if ((!tempat || !tgl) && s.tempatTanggalLahir) {
        const parts = s.tempatTanggalLahir.split(',').map(p => p.trim());
        if (!tempat && parts[0]) tempat = parts[0];
        if (!tgl && parts[1]) tgl = parts.slice(1).join(', ');
      }
      setDraft(prev => {
        const prevTipe = prev.pengajuTipe || 'siswa';
        const autoClearKelas = prevTipe === 'alumni' || prevTipe === 'orang_tua';
        return {
          ...prev,
          siswaNama: (s.nama || '').toUpperCase(),
          siswaNis: s.nis || '',
          nisn: s.nisn || prev.nisn,
          siswaTempatLahir: tempat.toUpperCase(),
          siswaTanggalLahir: tgl,
          kelas: autoClearKelas ? '' : s.kelas || prev.kelas,
          siswaProgram: s.jurusan ? `( ${s.jurusan.toUpperCase()} ) KUR. MERDEKA` : prev.siswaProgram,
          siswaAlamat: (s.alamat || '').toUpperCase(),
          siswaNamaOrtu: (s.namaOrtu || '').toUpperCase(),
          namaPemohonTerkait:
            prevTipe === 'alumni'
              ? (s.nama || '').toUpperCase()
              : prevTipe === 'orang_tua'
                ? prev.namaPemohonTerkait || (s.namaOrtu || '').toUpperCase()
                : prev.namaPemohonTerkait
        };
      });
      showToast(`Data siswa ${(s.nama || '').toUpperCase()} dimuat ke Surat Keterangan.`);
      return;
    }

    setDraft(prev => {
      const prevTipe = prev.pengajuTipe || 'siswa';
      const autoClearKelas = prevTipe === 'alumni' || prevTipe === 'orang_tua';
      const nextRows = [...prev.rows];
      if (nextRows.length > 0 && !nextRows[0].namaSiswa.trim()) {
        nextRows[0] = {
          ...nextRows[0],
          namaSiswa: (s.nama || '').toUpperCase()
        };
      } else {
        nextRows.push({
          ...createBlankRow(),
          namaSiswa: (s.nama || '').toUpperCase()
        });
      }
      return {
        ...prev,
        kelas: autoClearKelas ? '' : s.kelas || prev.kelas,
        nisn: s.nisn || prev.nisn,
        namaPemohonTerkait:
          prevTipe === 'alumni'
            ? (s.nama || '').toUpperCase()
            : prevTipe === 'orang_tua'
              ? prev.namaPemohonTerkait || (s.namaOrtu || '').toUpperCase()
              : prev.namaPemohonTerkait,
        rows: nextRows
      };
    });
    showToast(`Data siswa ${s.nama.toUpperCase()} dimuat ke surat.`);
  };

  // ALWAYS append a brand-new archive entry — NEVER overwrite an existing record
  const handleSaveToArchive = () => {
    const nowIso = new Date().toISOString();
    const newId = generateNewSuketId(activeMode);
    const nomorClean = cleanNomorUrutRaw(draft.nomorUrut);
    const newRecord: SuketPipRecord = {
      ...draft,
      mode: activeMode,
      id: newId,
      nomorUrut: nomorClean,
      nomorUrutNumeric: parseNomorUrutNumber(nomorClean) ?? undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
      statusArsip: 'Aktif',
      recoveredFrom: undefined,
      recoveryNote: undefined
    };
    const next = [newRecord, ...archive];
    setArchive(next);
    saveStoredSuketPipRecords(next);
    // Keep editor in "new draft" state with a fresh ID so subsequent saves also append
    setEditingArchiveId(null);
    setDraft(prev => ({
      ...prev,
      id: generateNewSuketId(activeMode),
      statusArsip: 'Aktif'
    }));
    const savedNomor = formatFullNomorSurat(newRecord, false);
    const labelName = getSuketStudentName(newRecord) || 'Blanko';
    appendAuditLog(
      'SIMPAN_SUKET_PIP',
      activeMode === 'siswa_aktif'
        ? `Menyimpan Suket Siswa Aktif (${labelName}) Nomor: ${savedNomor}.`
        : `Menyimpan Suket Aktivasi Bank/PIP (${labelName}) Nomor: ${savedNomor}.`
    );
    showToast(
      `Tersimpan sebagai arsip baru (#${next.length}) — Nomor: ${savedNomor}. Arsip lama aman dan tidak tertimpa.`
    );
  };

  // Explicit update ONLY when user intentionally loaded an existing archive record;
  // automatically saves the previous version to the immutable revision vault first.
  const handleUpdateEditingArchive = () => {
    if (!editingArchiveId) return;
    const oldRecord = archive.find(a => a.id === editingArchiveId);
    if (!oldRecord) {
      handleSaveToArchive();
      return;
    }
    pushSuketRevisionVault(oldRecord, 'revisi');
    const nowIso = new Date().toISOString();
    const nomorClean = cleanNomorUrutRaw(draft.nomorUrut);
    const updatedRecord: SuketPipRecord = {
      ...draft,
      mode: activeMode,
      id: oldRecord.id,
      nomorUrut: nomorClean,
      nomorUrutNumeric: parseNomorUrutNumber(nomorClean) ?? undefined,
      createdAt: oldRecord.createdAt || oldRecord.updatedAt || nowIso,
      updatedAt: nowIso,
      statusArsip: 'Direvisi'
    };
    const next = archive.map(a => (a.id === oldRecord.id ? updatedRecord : a));
    setArchive(next);
    saveStoredSuketPipRecords(next);
    setDraft(updatedRecord);
    const savedNomor = formatFullNomorSurat(updatedRecord, false);
    const labelName = getSuketStudentName(updatedRecord) || 'Blanko';
    appendAuditLog(
      'SIMPAN_SUKET_PIP',
      activeMode === 'siswa_aktif'
        ? `Menyimpan Suket Siswa Aktif (${labelName}) Nomor: ${savedNomor}.`
        : `Menyimpan Suket Aktivasi Bank/PIP (${labelName}) Nomor: ${savedNomor}.`
    );
    showToast(
      'Arsip diperbarui. Versi sebelumnya otomatis diamankan ke Riwayat Revisi (dapat dipulihkan).',
      'info'
    );
  };

  const handleStartNewDraft = (blankMode = false) => {
    const nextDraft = createDefaultRecord(profile, blankMode, activeMode);
    if (!blankMode) {
      const seq = computeSequenceSummary(archive, nextDraft.nomorTahun);
      if (seq.numberedCount > 0) {
        nextDraft.nomorUrut = seq.nextSuggestedNomorUrut;
      }
    }
    setEditingArchiveId(null);
    setDraft(nextDraft);
    setSideTab('form');
    showToast(
      blankMode
        ? 'Mode blanko titik-titik (.....) baru diaktifkan.'
        : `Draf surat baru siap dibuat${nextDraft.nomorUrut ? ` (Saran No. Urut: ${nextDraft.nomorUrut})` : ''}.`,
      'info'
    );
  };

  const handleDuplicateArchive = (item: SuketPipRecord) => {
    const mode = item.mode === 'siswa_aktif' ? 'siswa_aktif' : 'pip_bank';
    const seq = computeSequenceSummary(archive, item.nomorTahun);
    const copied: SuketPipRecord = {
      ...createDefaultRecord(profile, false, mode),
      ...item,
      id: generateNewSuketId(mode),
      nomorUrut: seq.numberedCount > 0 ? seq.nextSuggestedNomorUrut : '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      statusArsip: 'Aktif',
      recoveredFrom: undefined,
      recoveryNote: undefined
    };
    setEditingArchiveId(null);
    setDraft(copied);
    setSideTab('form');
    showToast('Salinan arsip baru dibuat (tidak menimpa arsip lama).', 'info');
  };

  const handleRestoreRecovered = (records: SuketPipRecord[]) => {
    if (records.length === 0) return;
    const existingIds = new Set(archive.map(a => a.id));
    const prepared = records.map(r => {
      const mode: 'pip_bank' | 'siswa_aktif' = r.mode === 'siswa_aktif' ? 'siswa_aktif' : 'pip_bank';
      const safeId = existingIds.has(r.id) ? generateNewSuketId(mode) : r.id;
      existingIds.add(safeId);
      return {
        ...r,
        id: safeId,
        nomorUrutNumeric: parseNomorUrutNumber(r.nomorUrut) ?? undefined,
        statusArsip: 'Dipulihkan' as const
      };
    });
    const next = [...prepared, ...archive];
    setArchive(next);
    saveStoredSuketPipRecords(next);
    setArchiveSort('nomor_asc');
    setSideTab('arsip');
    appendAuditLog(
      'PULIHKAN_SUKET_PIP',
      `Memulihkan ${prepared.length} arsip Suket PIP yang tertimpa/hilang.`
    );
    showToast(`Berhasil memulihkan ${prepared.length} arsip Suket PIP ke daftar arsip!`);
  };

  const handleCreateBlank = () => {
    handleStartNewDraft(true);
  };

  const handleSaveToSuratKeluar = () => {
    if (!onSaveToSuratKeluar) return;
    const isAktif = activeMode === 'siswa_aktif';
    const studentNames = isAktif
      ? draft.siswaNama || 'Peserta Didik'
      : draft.rows
          .map(r => r.namaSiswa.trim())
          .filter(Boolean)
          .join(', ');
    const record: SuratKeluar = {
      id: `skl-pip-${Date.now()}`,
      nomorAgenda: `SKL-SKT-${Date.now().toString().slice(-4)}`,
      nomorSurat: fullNomorSurat.replace(/\.{5,}/g, '...'),
      tanggalSurat: draft.tanggalSurat || new Date().toISOString().slice(0, 10),
      tujuan: isAktif
        ? draft.keperluanKhusus || 'Bank BNI / Instansi Tujuan'
        : `${draft.namaBank} (a.n. ${studentNames || 'Peserta Didik'})`,
      perihal: isAktif
        ? `${draft.judulSurat} - ${draft.keperluanKhusus || 'Siswa Aktif'} (${studentNames})`
        : `${draft.judulSurat} - ${draft.jenisLayanan} ${draft.namaBank} (${studentNames || draft.kelas || 'PIP'})`,
      isiRingkas: isAktif
        ? pengajuTipe === 'alumni'
          ? `Suket Alumni (TP ${draft.alumniTahunPelajaran || '-'}) a.n. ${draft.namaPemohonTerkait || studentNames} (NIS/NISN: ${draft.siswaNis || '-'}/${draft.nisn || '-'}, Kelas: -) untuk keperluan: ${draft.keperluanKhusus || '-'}`
          : pengajuTipe === 'orang_tua'
            ? `Suket Pengaju ${draft.hubunganPemohon || 'Orang Tua'} a.n. ${draft.namaPemohonTerkait || draft.siswaNamaOrtu || '-'} (Siswa terkait: ${studentNames}, Kelas: -) untuk keperluan: ${draft.keperluanKhusus || '-'}`
            : `Suket siswa aktif a.n. ${studentNames} (NIS/NISN: ${draft.siswaNis || '-'}/${draft.nisn || '-'}, Kelas ${draft.kelas || '-'}) untuk keperluan: ${draft.keperluanKhusus || '-'}`
        : `${draft.keteranganSkPip} No. SK: ${draft.nomorSkPip || '-'} | Status: ${pengajuTipe === 'alumni' ? `Alumni TP ${draft.alumniTahunPelajaran || '-'}` : pengajuTipe === 'orang_tua' ? `Orang Tua/Wali (${draft.namaPemohonTerkait || '-'})` : 'Siswa Aktif'} | Kelas: ${isNonSiswaKelasKosong ? '-' : draft.kelas || '-'} | NISN: ${draft.nisn || '-'}`,
      kodeKlasifikasi: draft.nomorKodeDepan || (isAktif ? '400.3.8' : '400.3.8.8'),
      namaKlasifikasi: isAktif ? 'Surat Keterangan Siswa Aktif' : 'Surat Keterangan PIP / Bank',
      penandatangan: draft.pejabatNama || profile.kepalaSekolah,
      nipPenandatangan: draft.pejabatNip || profile.nipKepalaSekolah,
      status: 'Disetujui Kepsek',
      sifat: 'Biasa',
      lampiran: [],
      tembusan: ['Arsip Sekolah'],
      lokasiFisikArsip: 'Ordner Surat Keterangan Siswa / PIP',
      createdBy: currentUser.name,
      createdAt: new Date().toISOString()
    };
    onSaveToSuratKeluar(record, true);
    showToast('Tercatat ke daftar Surat Keluar & Buku Agenda.');
  };

  const handleDeleteArchive = (id: string) => {
    const target = archive.find(a => a.id === id);
    if (target) {
      pushSuketRevisionVault(target, 'hapus');
    }
    const next = archive.filter(a => a.id !== id);
    setArchive(next);
    saveStoredSuketPipRecords(next);
    if (editingArchiveId === id) {
      setEditingArchiveId(null);
    }
    setConfirmDeleteId(null);
    showToast('Arsip dipindahkan dari daftar utama (salinan aman di Riwayat Hapus / Pulihkan Arsip).');
  };

  // Spaced city label for header (e.g. "S U R A B A Y A")
  const spacedKota = cleanKota.toUpperCase().split('').join(' ');

  return (
    <div className="space-y-4">
      {/* Toolbar (hidden on print) */}
      <div className="print:hidden bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-3">
        {toast && (
          <div
            className={`p-2.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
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
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              )}
              <span>{toast.text}</span>
            </div>
            <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                Surat Keterangan (Suket) Aktivasi Bank / PIP
              </h1>
              <p className="text-xs text-slate-600">
                Format resmi SMAN 9 Surabaya sesuai contoh dengan kolom isian fleksibel (otomatis titik-titik <span className="font-mono font-bold">.....</span> jika dikosongkan) dan siap cetak A4 presisi.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 rounded-lg border border-slate-200 text-xs">
              <Type className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-slate-600 font-medium">Font:</span>
              <input
                type="range"
                min={9.5}
                max={12.5}
                step={0.5}
                value={fontSizePt}
                onChange={e => setFontSizePt(Number(e.target.value))}
                className="w-16 accent-blue-700 cursor-pointer"
              />
              <span className="font-mono font-bold text-slate-800 w-9 text-right">{fontSizePt}pt</span>
            </div>
            <select
              value={spacingMode}
              onChange={e => setSpacingMode(e.target.value as 'rapat' | 'ideal' | 'lega')}
              title="Pengaturan jarak spasi vertikal"
              className="px-2.5 py-1.5 text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200 rounded-lg cursor-pointer"
            >
              <option value="rapat">Spasi: Rapat</option>
              <option value="ideal">Spasi: Ideal A4</option>
              <option value="lega">Spasi: Lega</option>
            </select>
            <button
              type="button"
              onClick={() => handleStartNewDraft(false)}
              title="Buat draf surat baru dengan saran nomor urut berikutnya"
              className="px-3 py-1.5 text-xs font-semibold bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5 text-sky-700" />
              <span>Surat Baru</span>
            </button>
            <button
              type="button"
              onClick={handleCreateBlank}
              className="px-3 py-1.5 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5 text-amber-700" />
              <span>Blanko (.....)</span>
            </button>
            <button
              type="button"
              onClick={handleSaveToArchive}
              title="Selalu menyimpan sebagai arsip baru tanpa menimpa arsip sebelumnya"
              className="px-3 py-1.5 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Arsip Baru</span>
            </button>
            <button
              type="button"
              onClick={() => setShowRecoveryModal(true)}
              title="Pindai dan pulihkan arsip Suket PIP yang tertimpa dari Log Audit, Surat Keluar, dan Backup"
              className="px-3 py-1.5 text-xs font-semibold bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <ArchiveRestore className="w-3.5 h-3.5 text-purple-700" />
              <span>Pulihkan Arsip</span>
            </button>
            {onSaveToSuratKeluar && (
              <button
                type="button"
                onClick={handleSaveToSuratKeluar}
                className="px-3 py-1.5 text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Ke Surat Keluar</span>
              </button>
            )}
            <a
              href={activeWpsUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Buka dokumen Suket PIP di WPS Docs"
              className="px-3 py-1.5 text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-indigo-600" />
              <span>Dokumen WPS</span>
            </a>
            {onOpenPiagamPipFolder && (
              <button
                type="button"
                onClick={onOpenPiagamPipFolder}
                title="Buka repositori Arsip Berkas Piagam & PIP di Direktori & Berkas"
                className="px-3 py-1.5 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <FolderArchive className="w-3.5 h-3.5 text-amber-700" />
                <span>Arsip Piagam PIP</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-1.5 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-amber-400" />
              <span>Cetak A4</span>
            </button>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => handleSwitchMode('pip_bank')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border transition-colors cursor-pointer ${
              activeMode === 'pip_bank'
                ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Landmark
              className={`w-4 h-4 ${activeMode === 'pip_bank' ? 'text-amber-400' : 'text-slate-500'}`}
            />
            <span>Aktivasi Bank / PIP (Tabel — 400.3.8.8)</span>
          </button>
          <button
            type="button"
            onClick={() => handleSwitchMode('siswa_aktif')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border transition-colors cursor-pointer ${
              activeMode === 'siswa_aktif'
                ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <UserCheck
              className={`w-4 h-4 ${activeMode === 'siswa_aktif' ? 'text-amber-400' : 'text-slate-500'}`}
            />
            <span>Siswa Aktif / Kehilangan Tabungan PIP (400.3.8)</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT: EDITABLE FORM (hidden on print) */}
        <aside className="print:hidden xl:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="flex border-b border-slate-200 bg-slate-50">
            <button
              type="button"
              onClick={() => setSideTab('form')}
              className={`flex-1 py-2.5 px-3 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer border-b-2 transition-colors ${
                sideTab === 'form'
                  ? 'border-blue-600 text-blue-700 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Kolom Isian Surat</span>
            </button>
            <button
              type="button"
              onClick={() => setSideTab('arsip')}
              className={`flex-1 py-2.5 px-3 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer border-b-2 transition-colors ${
                sideTab === 'arsip'
                  ? 'border-blue-600 text-blue-700 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Arsip Tersimpan ({archive.length})</span>
            </button>
          </div>

          {sideTab === 'form' ? (
            <div className="p-4 space-y-4 max-h-[82vh] overflow-y-auto text-xs">
              {/* Banner when editing an existing archive record */}
              {editingRecord && (
                <div className="p-3 rounded-xl bg-sky-50 border border-sky-300 text-sky-950 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[11px]">
                        Membuka Arsip: {getSuketStudentName(editingRecord) || '(Blanko)'}
                      </div>
                      <div className="text-[10.5px] font-mono text-sky-800">
                        {formatFullNomorSurat(editingRecord, false)}
                      </div>
                      <p className="text-[10.5px] text-sky-900 mt-1">
                        Tombol hijau <strong>Simpan Arsip Baru</strong> akan membuat arsip terpisah (tidak menimpa). Gunakan <strong>Perbarui Arsip Ini</strong> hanya jika ingin merevisi surat yang sama (versi lama otomatis tersimpan di Riwayat Revisi).
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleUpdateEditingArchive}
                      className="px-2.5 py-1 text-[10.5px] font-bold bg-sky-700 hover:bg-sky-800 text-white rounded-lg cursor-pointer"
                    >
                      Perbarui Arsip Ini (Simpan Versi Lama)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartNewDraft(false)}
                      className="px-2.5 py-1 text-[10.5px] font-semibold bg-white hover:bg-sky-100 text-sky-900 border border-sky-300 rounded-lg cursor-pointer"
                    >
                      Batal / Buat Draf Baru
                    </button>
                  </div>
                </div>
              )}

              {/* Toggle Dots & TTD */}
              <div className="flex flex-wrap items-center gap-3 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200">
                <label className="flex items-center gap-2 font-semibold text-amber-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.showDotsWhenEmpty}
                    onChange={e => handlePatch({ showDotsWhenEmpty: e.target.checked })}
                    className="w-4 h-4 accent-amber-600"
                  />
                  <span>Tampilkan garis titik-titik (.....) pada kolom kosong</span>
                </label>
                {(ttdSrc || stempelSrc) && (
                  <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.useDigitalTtd)}
                      onChange={e => handlePatch({ useDigitalTtd: e.target.checked })}
                      className="w-4 h-4 accent-blue-600"
                    />
                    <span>Sertakan TTD &amp; Stempel Digital</span>
                  </label>
                )}
              </div>

              {/* Link Dokumen WPS Acuan */}
              <div className="p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-[11px] text-indigo-950 flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Link Dokumen WPS (Suket Aktivasi Bank PIP)</span>
                  </div>
                  {rawWpsUrl !== DEFAULT_SUKET_PIP_WPS_URL && (
                    <button
                      type="button"
                      onClick={() => handlePatch({ wpsDocUrl: DEFAULT_SUKET_PIP_WPS_URL })}
                      className="text-[10px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                    >
                      Reset Default
                    </button>
                  )}
                </div>
                <input
                  type="url"
                  value={rawWpsUrl}
                  onChange={e => handlePatch({ wpsDocUrl: e.target.value })}
                  placeholder={DEFAULT_SUKET_PIP_WPS_URL}
                  className="w-full px-2.5 py-1.5 bg-white border border-indigo-200 rounded-md font-mono text-[10.5px] text-slate-700"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={activeWpsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 text-[11px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Buka Dokumen WPS</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyWpsUrl}
                    className="px-2.5 py-1 text-[11px] font-semibold bg-white hover:bg-indigo-50 text-indigo-800 border border-indigo-200 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Salin Link</span>
                  </button>
                </div>
              </div>

              {/* Nomor Surat */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-[11px] uppercase tracking-wider text-slate-500">
                    1. Judul &amp; Nomor Surat
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowKodeModal(true)}
                    className="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <BookOpenCheck className="w-3 h-3" />
                    <span>Acuan Kode</span>
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">Kode</label>
                    <input
                      type="text"
                      value={draft.nomorKodeDepan}
                      onChange={e => handlePatch({ nomorKodeDepan: e.target.value })}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-blue-700 mb-0.5">No. Urut</label>
                    <input
                      type="text"
                      value={draft.nomorUrut}
                      onChange={e => handlePatch({ nomorUrut: e.target.value })}
                      placeholder="....."
                      className="w-full px-2 py-1.5 border border-blue-300 bg-blue-50/40 rounded-md font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">Kode Unit</label>
                    <input
                      type="text"
                      value={draft.nomorKodeSatuan}
                      onChange={e => handlePatch({ nomorKodeSatuan: e.target.value })}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">Tahun</label>
                    <input
                      type="text"
                      value={draft.nomorTahun}
                      onChange={e => handlePatch({ nomorTahun: e.target.value })}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                  <button
                    type="button"
                    onClick={() => handlePatch({ nomorUrut: sequenceSummary.nextSuggestedNomorUrut })}
                    className="px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold cursor-pointer"
                  >
                    Pakai No. Berikutnya: {sequenceSummary.nextSuggestedNomorUrut}
                  </button>
                  {sequenceSummary.lastNomorUrut && (
                    <span className="text-slate-500 font-mono">
                      Terakhir tercatat: <strong>{sequenceSummary.lastNomorUrut}</strong>
                    </span>
                  )}
                </div>
                {duplicateNomorMatch && (
                  <div className="p-2 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-[10.5px] flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      No. Urut <strong>{cleanNomorUrutRaw(draft.nomorUrut)}</strong> sudah dipakai oleh arsip{' '}
                      <strong>{getSuketStudentName(duplicateNomorMatch) || '(Blanko)'}</strong>. Gunakan nomor berikutnya{' '}
                      <button
                        type="button"
                        onClick={() => handlePatch({ nomorUrut: sequenceSummary.nextSuggestedNomorUrut })}
                        className="underline font-bold cursor-pointer"
                      >
                        {sequenceSummary.nextSuggestedNomorUrut}
                      </button>{' '}
                      agar urutan surat rapi.
                    </span>
                  </div>
                )}
              </div>

              {/* Penandatangan */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="font-bold text-[11px] uppercase tracking-wider text-slate-500">
                  2. Pejabat Penandatangan
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="sm:col-span-2">
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">Nama</label>
                    <input
                      type="text"
                      value={draft.pejabatNama}
                      onChange={e => handlePatch({ pejabatNama: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">NIP</label>
                    <input
                      type="text"
                      value={draft.pejabatNip}
                      onChange={e => handlePatch({ pejabatNip: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">Pangkat / Golongan</label>
                    <input
                      type="text"
                      value={draft.pejabatPangkat}
                      onChange={e => handlePatch({ pejabatPangkat: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">Jabatan</label>
                    <input
                      type="text"
                      value={draft.pejabatJabatan}
                      onChange={e => handlePatch({ pejabatJabatan: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">Instansi</label>
                    <input
                      type="text"
                      value={draft.pejabatInstansi}
                      onChange={e => handlePatch({ pejabatInstansi: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                    />
                  </div>
                </div>
              </div>

              {/* Tarik Data Master Siswa */}
              {siswaList.length > 0 && (
                <div className="space-y-1.5 p-2.5 rounded-xl bg-blue-50/70 border border-blue-200">
                  <div className="font-bold text-[11px] text-blue-900 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>Tarik Cepat dari Master Siswa</span>
                  </div>
                  <input
                    type="text"
                    value={siswaSearch}
                    onChange={e => setSiswaSearch(e.target.value)}
                    placeholder="Ketik nama / NISN / kelas..."
                    className="w-full px-2.5 py-1 bg-white border border-blue-200 rounded-md text-[11px]"
                  />
                  <select
                    defaultValue=""
                    onChange={e => {
                      if (e.target.value) handlePickSiswa(e.target.value);
                      e.target.value = '';
                    }}
                    className="w-full px-2 py-1.5 bg-white border border-blue-200 rounded-md text-[11px]"
                  >
                    <option value="">— Pilih siswa untuk mengisi otomatis —</option>
                    {filteredSiswa.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.nama.toUpperCase()} ({s.kelas || '-'}) — NISN: {s.nisn || '-'}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Pilihan Status Pengaju: Siswa Aktif / Alumni / Orang Tua Siswa */}
              <div className="space-y-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[11px] uppercase tracking-wider text-slate-700">
                    Template Status Pengaju Surat
                  </span>
                  {isNonSiswaKelasKosong && (
                    <span className="text-[10px] font-bold text-amber-800 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-full">
                      Kelas Otomatis Kosong
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSelectPengajuTipe('siswa')}
                    className={`px-2 py-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      pengajuTipe === 'siswa'
                        ? 'bg-blue-700 text-white border-blue-700 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-blue-50'
                    }`}
                  >
                    Siswa Aktif
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectPengajuTipe('alumni')}
                    className={`px-2 py-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      pengajuTipe === 'alumni'
                        ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-50'
                    }`}
                  >
                    Alumni
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectPengajuTipe('orang_tua')}
                    className={`px-2 py-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      pengajuTipe === 'orang_tua'
                        ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-emerald-50'
                    }`}
                  >
                    Orang Tua Siswa
                  </button>
                </div>

                {pengajuTipe === 'alumni' && (
                  <div className="space-y-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200">
                    <div className="text-[11px] font-bold text-amber-900">
                      Template Alumni (Kelas otomatis dikosongkan)
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold text-amber-900 mb-0.5">
                        Nama Alumni (ybs)
                      </label>
                      <input
                        type="text"
                        value={draft.namaPemohonTerkait || draft.siswaNama || ''}
                        onChange={e => {
                          const val = e.target.value.toUpperCase();
                          handlePatch({
                            namaPemohonTerkait: val,
                            ...(activeMode === 'siswa_aktif' ? { siswaNama: val } : {})
                          });
                        }}
                        placeholder="Masukkan nama lengkap alumni ybs..."
                        className="w-full px-2.5 py-1.5 bg-white border border-amber-300 rounded-md font-bold uppercase text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold text-amber-900 mb-0.5">
                        Alumni Tahun Pelajaran
                      </label>
                      <input
                        type="text"
                        value={draft.alumniTahunPelajaran || ''}
                        onChange={e => handlePatch({ alumniTahunPelajaran: e.target.value })}
                        placeholder="Contoh: 2024/2025"
                        className="w-full px-2.5 py-1.5 bg-white border border-amber-300 rounded-md font-semibold text-slate-900"
                      />
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {ALUMNI_TAHUN_PRESETS.map(tp => (
                          <button
                            key={tp}
                            type="button"
                            onClick={() => handlePatch({ alumniTahunPelajaran: tp })}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer transition ${
                              draft.alumniTahunPelajaran === tp
                                ? 'bg-amber-600 text-white border-amber-600'
                                : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-100'
                            }`}
                          >
                            {tp}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {pengajuTipe === 'orang_tua' && (
                  <div className="space-y-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                    <div className="text-[11px] font-bold text-emerald-900">
                      Template Orang Tua / Wali Siswa (Kelas otomatis dikosongkan)
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold text-emerald-900 mb-0.5">
                        Nama Orang Tua / Wali (Pengaju ybs)
                      </label>
                      <input
                        type="text"
                        value={draft.namaPemohonTerkait || draft.siswaNamaOrtu || ''}
                        onChange={e => {
                          const val = e.target.value.toUpperCase();
                          handlePatch({
                            namaPemohonTerkait: val,
                            siswaNamaOrtu: val
                          });
                        }}
                        placeholder="Masukkan nama lengkap orang tua / wali ybs..."
                        className="w-full px-2.5 py-1.5 bg-white border border-emerald-300 rounded-md font-bold uppercase text-slate-900"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10.5px] font-semibold text-emerald-900 mb-0.5">
                          Hubungan
                        </label>
                        <select
                          value={draft.hubunganPemohon || 'Orang Tua'}
                          onChange={e => handlePatch({ hubunganPemohon: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-white border border-emerald-300 rounded-md font-semibold text-slate-900"
                        >
                          <option value="Orang Tua">Orang Tua</option>
                          <option value="Ayah">Ayah</option>
                          <option value="Ibu">Ibu</option>
                          <option value="Wali">Wali</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-emerald-900 mb-0.5">
                          Pekerjaan Orang Tua / Wali
                        </label>
                        <input
                          type="text"
                          value={draft.siswaPekerjaanOrtu || ''}
                          onChange={e => handlePatch({ siswaPekerjaanOrtu: e.target.value })}
                          placeholder="Contoh: Wiraswasta / PNS"
                          className="w-full px-2.5 py-1.5 bg-white border border-emerald-300 rounded-md text-slate-900"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {activeMode === 'siswa_aktif' ? (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="font-bold text-[11px] uppercase tracking-wider text-slate-500">
                    3. {pengajuTipe === 'alumni' ? 'Identitas Alumni & Keperluan' : pengajuTipe === 'orang_tua' ? 'Data Siswa Terkait & Keperluan' : 'Identitas Peserta Didik & Keperluan'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="sm:col-span-2">
                      <label className="block text-[10.5px] font-semibold text-blue-700 mb-0.5">
                        Nama Lengkap Siswa
                      </label>
                      <input
                        type="text"
                        value={draft.siswaNama || ''}
                        onChange={e =>
                          handlePatch({ siswaNama: e.target.value.toUpperCase() })
                        }
                        placeholder="..... (mis: ALDINO PAMUNGKAS)"
                        className="w-full px-2.5 py-1.5 border border-blue-300 bg-blue-50/30 rounded-md font-bold uppercase"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                        No. Induk (NIS)
                      </label>
                      <input
                        type="text"
                        value={draft.siswaNis || ''}
                        onChange={e => handlePatch({ siswaNis: e.target.value })}
                        placeholder="....."
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                        NISN
                      </label>
                      <input
                        type="text"
                        value={draft.nisn}
                        onChange={e => handlePatch({ nisn: e.target.value })}
                        placeholder="....."
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                        Tempat Lahir
                      </label>
                      <input
                        type="text"
                        value={draft.siswaTempatLahir || ''}
                        onChange={e =>
                          handlePatch({ siswaTempatLahir: e.target.value })
                        }
                        placeholder="SURABAYA"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                        Tanggal Lahir
                      </label>
                      <input
                        type="text"
                        value={draft.siswaTanggalLahir || ''}
                        onChange={e =>
                          handlePatch({ siswaTanggalLahir: e.target.value })
                        }
                        placeholder="05-Juli-2008"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                        Kelas{' '}
                        {isNonSiswaKelasKosong && (
                          <span className="text-amber-700 font-normal">(otomatis kosong)</span>
                        )}
                      </label>
                      <input
                        type="text"
                        disabled={isNonSiswaKelasKosong}
                        value={isNonSiswaKelasKosong ? '' : draft.kelas}
                        onChange={e => handlePatch({ kelas: e.target.value })}
                        placeholder={
                          isNonSiswaKelasKosong ? 'Otomatis kosong (Alumni / Orang Tua)' : 'XII-C4'
                        }
                        className={`w-full px-2.5 py-1.5 border rounded-md font-semibold ${
                          isNonSiswaKelasKosong
                            ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                            : 'border-slate-300'
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                        Program / Kurikulum
                      </label>
                      <input
                        type="text"
                        value={draft.siswaProgram || ''}
                        onChange={e =>
                          handlePatch({ siswaProgram: e.target.value })
                        }
                        placeholder="( UMUM ) KUR. MERDEKA"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                        Alamat
                      </label>
                      <input
                        type="text"
                        value={draft.siswaAlamat || ''}
                        onChange={e =>
                          handlePatch({ siswaAlamat: e.target.value })
                        }
                        placeholder="....."
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                        Nama Orang Tua / Wali
                      </label>
                      <input
                        type="text"
                        value={draft.siswaNamaOrtu || ''}
                        onChange={e =>
                          handlePatch({ siswaNamaOrtu: e.target.value })
                        }
                        placeholder="....."
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                        Pekerjaan Orang Tua / Wali
                      </label>
                      <input
                        type="text"
                        value={draft.siswaPekerjaanOrtu || ''}
                        onChange={e =>
                          handlePatch({ siswaPekerjaanOrtu: e.target.value })
                        }
                        placeholder="Tidak bekerja"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                        Tahun Pelajaran
                      </label>
                      <input
                        type="text"
                        value={draft.tahunPelajaran}
                        onChange={e =>
                          handlePatch({ tahunPelajaran: e.target.value })
                        }
                        placeholder="2026 – 2027"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <label className="block text-[10.5px] font-semibold text-blue-700">
                          Keperluan Keterangan (dalam tanda kutip)
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowKeperluanModal(true)}
                          className="px-2 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ListChecks className="w-3 h-3" />
                          <span>Pilih List Keperluan</span>
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={draft.keperluanKhusus || ''}
                        onChange={e =>
                          handlePatch({ keperluanKhusus: e.target.value })
                        }
                        placeholder="Mengurus Buku Tabungan BNI ( Beasiswa PIP ) yang hilang"
                        className="w-full px-2.5 py-1.5 border border-blue-300 bg-blue-50/30 rounded-md font-semibold"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <>
              {/* Isi Keterangan */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="font-bold text-[11px] uppercase tracking-wider text-slate-500">
                  3. Keterangan Peserta Didik &amp; SK PIP
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">Tahun Pelajaran</label>
                    <input
                      type="text"
                      value={draft.tahunPelajaran}
                      onChange={e => handlePatch({ tahunPelajaran: e.target.value })}
                      placeholder="2026 - 2027"
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">NPSN</label>
                    <input
                      type="text"
                      value={draft.npsn}
                      onChange={e => handlePatch({ npsn: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-blue-700 mb-0.5">
                      Kelas{' '}
                      {isNonSiswaKelasKosong && (
                        <span className="text-amber-700 font-normal">(otomatis kosong)</span>
                      )}
                    </label>
                    <input
                      type="text"
                      disabled={isNonSiswaKelasKosong}
                      value={isNonSiswaKelasKosong ? '' : draft.kelas}
                      onChange={e => handlePatch({ kelas: e.target.value })}
                      placeholder={
                        isNonSiswaKelasKosong
                          ? 'Otomatis kosong (Alumni / Orang Tua)'
                          : '..... (mis: XI-C2)'
                      }
                      className={`w-full px-2.5 py-1.5 border rounded-md font-semibold ${
                        isNonSiswaKelasKosong
                          ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                          : 'border-blue-300 bg-blue-50/30'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-blue-700 mb-0.5">NISN</label>
                    <input
                      type="text"
                      value={draft.nisn}
                      onChange={e => handlePatch({ nisn: e.target.value })}
                      placeholder="..... (10 digit)"
                      className="w-full px-2.5 py-1.5 border border-blue-300 bg-blue-50/30 rounded-md font-mono font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">Jenis Layanan</label>
                    <input
                      type="text"
                      value={draft.jenisLayanan}
                      onChange={e => handlePatch({ jenisLayanan: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">Nama Bank / Aktivasi</label>
                    <input
                      type="text"
                      value={draft.namaBank}
                      onChange={e => handlePatch({ namaBank: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-semibold"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">Keperluan</label>
                    <input
                      type="text"
                      value={draft.keperluan}
                      onChange={e => handlePatch({ keperluan: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">Uraian SK Pemberian PIP</label>
                    <input
                      type="text"
                      value={draft.keteranganSkPip}
                      onChange={e => handlePatch({ keteranganSkPip: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10.5px] font-semibold text-blue-700 mb-0.5">Nomor SK PIP Lengkap</label>
                    <input
                      type="text"
                      value={draft.nomorSkPip}
                      onChange={e => handlePatch({ nomorSkPip: e.target.value })}
                      placeholder="..... (mis: 840/PLPP.1.3/BP/SK.218/2026)"
                      className="w-full px-2.5 py-1.5 border border-blue-300 bg-blue-50/30 rounded-md font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Tabel Baris Siswa PIP */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-[11px] uppercase tracking-wider text-slate-500">
                    4. Tabel Penerima PIP ({draft.rows.length} baris)
                  </div>
                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="px-2 py-1 text-[10.5px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 rounded flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Tambah Baris</span>
                  </button>
                </div>

                {draft.rows.map((row, idx) => (
                  <div key={row.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] font-bold text-slate-700">Baris #{idx + 1}</span>
                      {draft.rows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(row.id)}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      <input
                        type="text"
                        value={row.provinsi}
                        onChange={e => handleRowPatch(row.id, 'provinsi', e.target.value)}
                        placeholder="Provinsi"
                        className="px-2 py-1 bg-white border border-slate-300 rounded text-[11px]"
                      />
                      <input
                        type="text"
                        value={row.kabKota}
                        onChange={e => handleRowPatch(row.id, 'kabKota', e.target.value)}
                        placeholder="Kab / Kota"
                        className="px-2 py-1 bg-white border border-slate-300 rounded text-[11px]"
                      />
                      <input
                        type="text"
                        value={row.namaSekolah}
                        onChange={e => handleRowPatch(row.id, 'namaSekolah', e.target.value)}
                        placeholder="Sekolah"
                        className="px-2 py-1 bg-white border border-slate-300 rounded text-[11px]"
                      />
                      <input
                        type="text"
                        value={row.namaSiswa}
                        onChange={e => handleRowPatch(row.id, 'namaSiswa', e.target.value.toUpperCase())}
                        placeholder="Nama Siswa (.....)"
                        className="col-span-2 sm:col-span-3 px-2 py-1 bg-white border border-blue-300 rounded text-[11px] font-bold"
                      />
                      <input
                        type="text"
                        value={row.dana}
                        onChange={e => handleRowPatch(row.id, 'dana', e.target.value)}
                        placeholder="DANA (1.800.000)"
                        className="px-2 py-1 bg-white border border-slate-300 rounded text-[11px] font-mono"
                      />
                      <input
                        type="text"
                        value={row.pipId}
                        onChange={e => handleRowPatch(row.id, 'pipId', e.target.value)}
                        placeholder="PIP ID"
                        className="col-span-1 sm:col-span-2 px-2 py-1 bg-white border border-slate-300 rounded text-[11px] font-mono"
                      />
                      <input
                        type="text"
                        value={row.noTabungan}
                        onChange={e => handleRowPatch(row.id, 'noTabungan', e.target.value)}
                        placeholder="NO. TABUNGAN"
                        className="col-span-1 sm:col-span-2 px-2 py-1 bg-white border border-slate-300 rounded text-[11px] font-mono"
                      />
                      <input
                        type="text"
                        value={row.pip}
                        onChange={e => handleRowPatch(row.id, 'pip', e.target.value)}
                        placeholder="PIP (-)"
                        className="px-2 py-1 bg-white border border-slate-300 rounded text-[11px]"
                      />
                    </div>
                  </div>
                ))}
              </div>
                </>
              )}

              {/* Penutup & Tanggal */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="font-bold text-[11px] uppercase tracking-wider text-slate-500">
                  5. Penutup &amp; Tanggal Surat
                </div>
                <textarea
                  rows={2}
                  value={draft.kalimatPenutup}
                  onChange={e => handlePatch({ kalimatPenutup: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">Kota</label>
                    <input
                      type="text"
                      value={draft.kotaSurat}
                      onChange={e => handlePatch({ kotaSurat: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">Teks Tanggal (Cetak)</label>
                    <input
                      type="text"
                      value={draft.tanggalSuratText || ''}
                      onChange={e => handlePatch({ tanggalSuratText: e.target.value, useCustomTanggalText: true })}
                      placeholder="22-Desember-2026"
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col max-h-[82vh] text-xs">
              {/* Sequence Tracking Header */}
              <div className="p-3 bg-slate-50 border-b border-slate-200 space-y-2.5">
                <div className="grid grid-cols-3 gap-2">
                  <div className="p-2 rounded-lg bg-white border border-slate-200">
                    <div className="text-[9.5px] font-bold uppercase text-slate-500">Total Arsip</div>
                    <div className="text-sm font-black text-slate-900">{archiveSeqSummaryView.totalCount}</div>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-slate-200">
                    <div className="text-[9.5px] font-bold uppercase text-slate-500">No. Terakhir</div>
                    <div className="text-sm font-black text-blue-700 font-mono">
                      {archiveSeqSummaryView.lastNomorUrut || '-'}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-emerald-200">
                    <div className="text-[9.5px] font-bold uppercase text-emerald-700">Berikutnya</div>
                    <div className="text-sm font-black text-emerald-800 font-mono">
                      {archiveSeqSummaryView.nextSuggestedNomorUrut}
                    </div>
                  </div>
                </div>

                {archiveSeqSummaryView.missingNumbers.length > 0 && (
                  <div className="p-2 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 text-[10.5px] space-y-1">
                    <div className="flex items-center gap-1.5 font-bold">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>
                        Terdeteksi {archiveSeqSummaryView.missingNumbers.length} celah urutan nomor surat:
                      </span>
                    </div>
                    <div className="font-mono text-[10px] text-amber-900 break-words">
                      {archiveSeqSummaryView.missingNumbers.slice(0, 20).join(', ')}
                      {archiveSeqSummaryView.missingNumbers.length > 20 ? ' ...' : ''}
                    </div>
                  </div>
                )}

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={archiveSearch}
                    onChange={e => setArchiveSearch(e.target.value)}
                    placeholder="Cari nama siswa, no. surat, NISN, kelas, keperluan..."
                    className="w-full pl-8 pr-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px]"
                  />
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <select
                    value={archiveModeFilter}
                    onChange={e => setArchiveModeFilter(e.target.value as 'ALL' | 'pip_bank' | 'siswa_aktif')}
                    className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-[10.5px] font-semibold cursor-pointer"
                  >
                    <option value="ALL">Semua Jenis</option>
                    <option value="pip_bank">PIP / Bank</option>
                    <option value="siswa_aktif">Siswa Aktif</option>
                  </select>
                  <select
                    value={archiveYearFilter}
                    onChange={e => setArchiveYearFilter(e.target.value)}
                    className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-[10.5px] font-semibold cursor-pointer"
                  >
                    <option value="ALL">Semua Tahun</option>
                    {archiveYears.map(y => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                  <select
                    value={archiveSort}
                    onChange={e => setArchiveSort(e.target.value as SuketArchiveSortMode)}
                    className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-[10.5px] font-semibold cursor-pointer"
                  >
                    <option value="nomor_asc">No. Urut ↑</option>
                    <option value="nomor_desc">No. Urut ↓</option>
                    <option value="terbaru">Terbaru</option>
                    <option value="terlama">Terlama</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowRecoveryModal(true)}
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-[10.5px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <ArchiveRestore className="w-3 h-3" />
                    <span>Pulihkan Arsip Tertimpa</span>
                  </button>
                  <button
                    type="button"
                    disabled={archive.length === 0}
                    onClick={() => {
                      exportSuketPipArchiveExcel(archive);
                      showToast('Buku Register Arsip Suket PIP berhasil diekspor ke Excel.');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-emerald-50 disabled:opacity-50 text-emerald-800 border border-emerald-300 text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Excel</span>
                  </button>
                </div>
              </div>

              {/* Archive List */}
              <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
                {filteredSortedArchive.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 space-y-2">
                    <Archive className="w-7 h-7 text-slate-300 mx-auto" />
                    <p>
                      {archive.length === 0
                        ? 'Belum ada arsip Suket PIP tersimpan.'
                        : 'Tidak ada arsip yang cocok dengan filter pencarian.'}
                    </p>
                  </div>
                ) : (
                  filteredSortedArchive.map(item => {
                    const isOpen = editingArchiveId === item.id;
                    const seqKey = getNomorSequenceKey(item);
                    const isDup = Boolean(seqKey) && duplicateKeySet.has(seqKey);
                    const studentLabel = getSuketStudentName(item) || '(Blanko Kosong)';
                    return (
                      <div
                        key={item.id}
                        className={`p-3 space-y-1.5 transition-colors ${
                          isOpen ? 'bg-sky-50/80' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingArchiveId(item.id);
                              setDraft({
                                ...createDefaultRecord(profile, false, item.mode || 'pip_bank'),
                                ...item
                              });
                              setSideTab('form');
                              showToast('Arsip dimuat. Klik Simpan Arsip Baru untuk salinan baru atau Perbarui untuk revisi.', 'info');
                            }}
                            className="text-left min-w-0 flex-1 cursor-pointer space-y-0.5"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded uppercase shrink-0 ${
                                  item.mode === 'siswa_aktif'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-blue-100 text-blue-800'
                                }`}
                              >
                                {item.mode === 'siswa_aktif' ? 'Aktif' : 'PIP'}
                              </span>
                              {item.statusArsip === 'Dipulihkan' && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 uppercase shrink-0">
                                  Pulihan
                                </span>
                              )}
                              {item.statusArsip === 'Direvisi' && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 uppercase shrink-0">
                                  Direvisi
                                </span>
                              )}
                              {isDup && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 uppercase shrink-0">
                                  No. Ganda
                                </span>
                              )}
                              <span className="font-bold text-slate-900 truncate">
                                {studentLabel}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono font-bold text-blue-800 truncate">
                              {formatFullNomorSurat(item, false)}
                            </div>
                            <div className="text-[10.5px] text-slate-600 truncate">
                              Kelas {item.kelas || '-'} · NISN {item.nisn || '-'} · {item.tanggalSuratText || item.tanggalSurat}
                            </div>
                            {item.recoveryNote && (
                              <div className="text-[9.5px] text-purple-700 truncate">
                                {item.recoveryNote}
                              </div>
                            )}
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleDuplicateArchive(item)}
                              title="Duplikat menjadi arsip surat baru dengan nomor berikutnya"
                              className="p-1 text-slate-400 hover:text-emerald-700 cursor-pointer"
                            >
                              <CopyPlus className="w-3.5 h-3.5" />
                            </button>
                            {confirmDeleteId === item.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteArchive(item.id)}
                                  className="px-2 py-0.5 text-[10px] font-bold bg-rose-600 text-white rounded cursor-pointer"
                                >
                                  Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-1.5 py-0.5 text-[10px] font-semibold bg-slate-200 text-slate-700 rounded cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                title="Hapus dari daftar (tetap tersimpan di Riwayat Hapus)"
                                className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </aside>

        {/* RIGHT: EXACT OFFICIAL A4 PREVIEW & PRINT SHEET */}
        <section className="xl:col-span-7 print:col-span-12 suket-a4-print-wrap">
          <div className="bg-slate-200/75 print:bg-transparent p-3 sm:p-5 print:p-0 rounded-2xl overflow-x-auto">
            {(() => {
              const gapPreset =
                spacingMode === 'rapat'
                  ? {
                      lineHeight: 1.28,
                      titleCls: 'mt-2.5 mb-3.5',
                      sectionCls: 'mt-3 space-y-1.5',
                      rowPy: 'py-[2px]',
                      tableWrapCls: 'mt-3 mb-3',
                      cellPy: 'py-1.5',
                      signMt: 'mt-4',
                      signH: 'h-16',
                      footerPt: 'pt-4'
                    }
                  : spacingMode === 'lega'
                    ? {
                        lineHeight: 1.5,
                        titleCls: 'mt-5 mb-6',
                        sectionCls: 'mt-6 space-y-2.5',
                        rowPy: 'py-1.5',
                        tableWrapCls: 'mt-6 mb-6',
                        cellPy: 'py-2.5',
                        signMt: 'mt-9',
                        signH: 'h-24',
                        footerPt: 'pt-8'
                      }
                    : {
                        lineHeight: 1.38,
                        titleCls: 'mt-4 mb-4.5',
                        sectionCls: 'mt-4.5 space-y-2',
                        rowPy: 'py-[3.5px]',
                        tableWrapCls: 'mt-4.5 mb-4.5',
                        cellPy: 'py-2',
                        signMt: 'mt-6',
                        signH: 'h-20',
                        footerPt: 'pt-6'
                      };

              return (
                <div
                  className="suket-a4-sheet bg-white text-black mx-auto shadow-lg flex flex-col justify-between"
                  style={{
                    fontFamily: '"Bookman Old Style", "Times New Roman", Georgia, serif',
                    fontSize: `${fontSizePt}pt`,
                    lineHeight: gapPreset.lineHeight
                  }}
                >
                  <div>
                    {/* KOP SURAT RESMI SIMETRIS DI TENGAH A4 */}
                    <div className="pb-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="w-[68px] h-[78px] shrink-0 flex items-center justify-center">
                          <PemprovJatimLogo customUrl={profile.pemprovLogoUrl} className="w-[64px] h-[74px]" />
                        </div>
                        <div className="flex-1 text-center text-black leading-[1.2]">
                          <div className="text-[12.5pt] tracking-wide uppercase font-normal">
                            PEMERINTAH PROVINSI JAWA TIMUR
                          </div>
                          <div className="text-[12.5pt] tracking-wide uppercase font-normal">
                            DINAS PENDIDIKAN
                          </div>
                          <div className="text-[14.5pt] font-black tracking-wide uppercase mt-0.5">
                            SEKOLAH MENENGAH ATAS NEGERI 9
                          </div>
                          <div className="text-[13.5pt] font-black tracking-[0.14em] uppercase">
                            {cleanKota.toUpperCase()}
                          </div>
                          <div className="text-[8.8pt] mt-0.5">
                            {cleanAlamat} {cleanKota}, Telepon : {cleanTelp}, Faksimili : {cleanFax}
                          </div>
                          <div className="text-[8.8pt]">
                            Laman : {fullWebsite}, Surel : {cleanEmail}
                          </div>
                          <div className="text-[9.3pt] mt-0.5">
                            <span className="underline">{spacedKota}</span>{' '}
                            <span className="font-normal">{cleanKodePos},</span>{' '}
                            <span className="underline">NPSN : {draft.npsn || '20532263'}</span>
                          </div>
                        </div>
                        {/* Penyeimbang kanan agar judul benar-benar simetris di tengah */}
                        <div className="w-[68px] shrink-0" aria-hidden="true" />
                      </div>
                      <div className="mt-2 border-b-[2.5px] border-black" />
                      <div className="mt-[2px] border-b border-black" />
                    </div>

                    {/* JUDUL & NOMOR SURAT */}
                    <div className={`text-center ${gapPreset.titleCls}`}>
                      <h2 className="text-[13.5pt] font-black underline tracking-wider uppercase leading-tight">
                        {draft.judulSurat || 'SURAT KETERANGAN'}
                      </h2>
                      <p className="font-bold mt-1" style={{ fontSize: `${Math.max(10, fontSizePt - 0.5)}pt` }}>
                        Nomor : {draft.nomorKodeDepan || (activeMode === 'siswa_aktif' ? '400.3.8' : '400.3.8.8')} /{' '}
                        {renderField(draft.nomorUrut, 14, true)} / {draft.nomorKodeSatuan || '101.8.1.9'} /{' '}
                        {draft.nomorTahun || '2026'}
                      </p>
                    </div>

                    {/* BLOK PEJABAT PENANDATANGAN */}
                    <div className="space-y-1.5 px-1">
                      <p>Yang bertanda tangan di bawah ini :</p>
                      <table className="w-full" style={{ fontSize: `${fontSizePt}pt` }}>
                        <tbody>
                          <tr>
                            <td className={`${activeMode === 'siswa_aktif' ? 'w-[195px]' : 'w-32'} ${gapPreset.rowPy} pl-4 align-top`}>Nama</td>
                            <td className={`w-4 ${gapPreset.rowPy} align-top font-bold`}>:</td>
                            <td className={`${gapPreset.rowPy} align-top font-bold`}>{renderField(draft.pejabatNama, 26, true)}</td>
                          </tr>
                          <tr>
                            <td className={`${gapPreset.rowPy} pl-4 align-top`}>NIP</td>
                            <td className={`${gapPreset.rowPy} align-top font-bold`}>:</td>
                            <td className={`${gapPreset.rowPy} align-top font-bold`}>{renderField(draft.pejabatNip, 24, true)}</td>
                          </tr>
                          <tr>
                            <td className={`${gapPreset.rowPy} pl-4 align-top`}>Jabatan</td>
                            <td className={`${gapPreset.rowPy} align-top font-bold`}>:</td>
                            <td className={`${gapPreset.rowPy} align-top font-bold`}>{renderField(draft.pejabatJabatan, 26, true)}</td>
                          </tr>
                          <tr>
                            <td className={`${gapPreset.rowPy} pl-4 align-top`}>
                              {activeMode === 'siswa_aktif' ? 'Instansi / Alamat Instansi' : 'Instansi'}
                            </td>
                            <td className={`${gapPreset.rowPy} align-top font-bold`}>:</td>
                            <td className={`${gapPreset.rowPy} align-top font-bold`}>{renderField(draft.pejabatInstansi, 26, true)}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    {activeMode === 'siswa_aktif' ? (
                      /* =========== FORMAT SUKET SISWA AKTIF / ALUMNI / ORANG TUA =========== */
                      <div className={`${gapPreset.sectionCls} px-1`}>
                        <p>Menerangkan bahwa yang tersebut di bawah ini :</p>
                        <table className="w-full" style={{ fontSize: `${fontSizePt}pt` }}>
                          <tbody>
                            {pengajuTipe === 'orang_tua' && (
                              <>
                                <tr>
                                  <td className={`w-[195px] ${gapPreset.rowPy} pl-4 align-top`}>
                                    Nama Orang Tua / Wali
                                  </td>
                                  <td className={`w-4 ${gapPreset.rowPy} align-top font-bold`}>:</td>
                                  <td className={`${gapPreset.rowPy} align-top font-bold uppercase`}>
                                    {renderField(draft.namaPemohonTerkait || draft.siswaNamaOrtu, 26, true)}
                                  </td>
                                </tr>
                                <tr>
                                  <td className={`${gapPreset.rowPy} pl-4 align-top`}>Status / Hubungan</td>
                                  <td className={`${gapPreset.rowPy} align-top font-bold`}>:</td>
                                  <td className={`${gapPreset.rowPy} align-top font-bold`}>
                                    {draft.hubunganPemohon || 'Orang Tua'} dari peserta didik di bawah ini
                                  </td>
                                </tr>
                                <tr>
                                  <td className={`${gapPreset.rowPy} pl-4 align-top`}>
                                    Pekerjaan Orang Tua / Wali
                                  </td>
                                  <td className={`${gapPreset.rowPy} align-top font-bold`}>:</td>
                                  <td className={`${gapPreset.rowPy} align-top font-bold`}>
                                    {renderField(draft.siswaPekerjaanOrtu, 20, true)}
                                  </td>
                                </tr>
                              </>
                            )}
                            <tr>
                              <td className={`w-[195px] ${gapPreset.rowPy} pl-4 align-top`}>
                                {pengajuTipe === 'alumni'
                                  ? 'Nama Alumni'
                                  : pengajuTipe === 'orang_tua'
                                    ? 'Nama Siswa / Putra-Putri'
                                    : 'Nama'}
                              </td>
                              <td className={`w-4 ${gapPreset.rowPy} align-top font-bold`}>:</td>
                              <td className={`${gapPreset.rowPy} align-top font-bold uppercase`}>
                                {renderField(
                                  pengajuTipe === 'alumni'
                                    ? draft.namaPemohonTerkait || draft.siswaNama
                                    : draft.siswaNama,
                                  26,
                                  true
                                )}
                              </td>
                            </tr>
                            {pengajuTipe === 'alumni' && (
                              <tr>
                                <td className={`${gapPreset.rowPy} pl-4 align-top`}>
                                  Alumni Tahun Pelajaran
                                </td>
                                <td className={`${gapPreset.rowPy} align-top font-bold`}>:</td>
                                <td className={`${gapPreset.rowPy} align-top font-bold`}>
                                  {renderField(draft.alumniTahunPelajaran, 16, true)}
                                </td>
                              </tr>
                            )}
                            <tr>
                              <td className={`${gapPreset.rowPy} pl-4 align-top`}>No. Induk / NISN</td>
                              <td className={`${gapPreset.rowPy} align-top font-bold`}>:</td>
                              <td className={`${gapPreset.rowPy} align-top font-bold`}>
                                {renderField(draft.siswaNis, 8, true)} / {renderField(draft.nisn, 14, true)}
                              </td>
                            </tr>
                            <tr>
                              <td className={`${gapPreset.rowPy} pl-4 align-top`}>Tempat / Tgl. Lahir</td>
                              <td className={`${gapPreset.rowPy} align-top font-bold`}>:</td>
                              <td className={`${gapPreset.rowPy} align-top font-bold`}>
                                {renderField(draft.siswaTempatLahir, 16, true)} / {renderField(draft.siswaTanggalLahir, 14, true)}
                              </td>
                            </tr>
                            <tr>
                              <td className={`${gapPreset.rowPy} pl-4 align-top`}>Kelas / Program</td>
                              <td className={`${gapPreset.rowPy} align-top font-bold`}>:</td>
                              <td className={`${gapPreset.rowPy} align-top font-bold`}>
                                {isNonSiswaKelasKosong ? (
                                  <span></span>
                                ) : (
                                  <>
                                    {renderField(draft.kelas, 10, true)} / {renderField(draft.siswaProgram, 20, true)}
                                  </>
                                )}
                              </td>
                            </tr>
                            <tr>
                              <td className={`${gapPreset.rowPy} pl-4 align-top`}>Alamat</td>
                              <td className={`${gapPreset.rowPy} align-top font-bold`}>:</td>
                              <td className={`${gapPreset.rowPy} align-top font-bold uppercase`}>
                                {renderField(draft.siswaAlamat, 28, true)}
                              </td>
                            </tr>
                            {pengajuTipe !== 'orang_tua' && (
                              <>
                                <tr>
                                  <td className={`${gapPreset.rowPy} pl-4 align-top`}>Nama Orang Tua / Wali</td>
                                  <td className={`${gapPreset.rowPy} align-top font-bold`}>:</td>
                                  <td className={`${gapPreset.rowPy} align-top font-bold uppercase`}>
                                    {renderField(draft.siswaNamaOrtu, 24, true)}
                                  </td>
                                </tr>
                                <tr>
                                  <td className={`${gapPreset.rowPy} pl-4 align-top`}>Pekerjaan Orang Tua / Wali</td>
                                  <td className={`${gapPreset.rowPy} align-top font-bold`}>:</td>
                                  <td className={`${gapPreset.rowPy} align-top font-bold`}>
                                    {renderField(draft.siswaPekerjaanOrtu, 20, true)}
                                  </td>
                                </tr>
                              </>
                            )}
                          </tbody>
                        </table>

                        {pengajuTipe === 'alumni' ? (
                          <p className="pt-3 text-justify">
                            Adalah benar-benar <strong>Alumni {draft.namaSekolahIsi || 'SMA Negeri 9 Surabaya'}</strong>,{' '}
                            <strong className="underline">
                              Alumni Tahun Pelajaran : {draft.alumniTahunPelajaran || draft.tahunPelajaran || '2024/2025'}
                            </strong>
                            . Dengan ini memberikan keterangan untuk Keperluan :
                          </p>
                        ) : pengajuTipe === 'orang_tua' ? (
                          <p className="pt-3 text-justify">
                            Adalah benar-benar <strong>{draft.hubunganPemohon || 'Orang Tua'}</strong> dari peserta didik tersebut di atas pada{' '}
                            {draft.namaSekolahIsi || 'SMA Negeri 9 Surabaya'},{' '}
                            <strong className="underline">
                              Tahun Pelajaran : {draft.tahunPelajaran || '2026 – 2027'}
                            </strong>
                            . Dengan ini memberikan keterangan untuk Keperluan :
                          </p>
                        ) : (
                          <p className="pt-3 text-justify">
                            Benar-benar Peserta Didik {draft.namaSekolahIsi || 'SMA Negeri 9 Surabaya'},{' '}
                            <strong className="underline">
                              Tahun Pelajaran : {draft.tahunPelajaran || '2026 – 2027'}
                            </strong>
                            , dan masih aktif. Dengan ini memberikan keterangan untuk Keperluan :
                          </p>
                        )}

                        <p className="py-2 pl-2 font-bold text-left">
                          &ldquo;{' '}
                          {draft.keperluanKhusus?.trim() ||
                            (draft.showDotsWhenEmpty ? '................................................' : '')}{' '}
                          &rdquo;
                        </p>

                        <p className="text-justify">{draft.kalimatPenutup}</p>
                      </div>
                    ) : (
                      <>
                    {/* PERNYATAAN PESERTA DIDIK / ALUMNI / ORANG TUA */}
                    <div className={`${gapPreset.sectionCls} px-1`}>
                      <p>Menerangkan bahwa yang tersebut di bawah ini :</p>
                      {pengajuTipe === 'alumni' ? (
                        <p className="text-justify">
                          Adalah Alumni{' '}
                          <strong>
                            {draft.namaSekolahIsi || 'SMA Negeri 9 Surabaya'}, Alumni Tahun Pelajaran{' '}
                            {draft.alumniTahunPelajaran || draft.tahunPelajaran || '2024/2025'}
                          </strong>
                          {draft.namaPemohonTerkait?.trim() && (
                            <>
                              {' '}a.n. <strong className="uppercase">{draft.namaPemohonTerkait.trim()}</strong>
                            </>
                          )}
                          ,
                        </p>
                      ) : pengajuTipe === 'orang_tua' ? (
                        <p className="text-justify">
                          Adalah{' '}
                          <strong>
                            {draft.hubunganPemohon || 'Orang Tua'}
                            {draft.namaPemohonTerkait?.trim()
                              ? ` (${draft.namaPemohonTerkait.trim().toUpperCase()})`
                              : ''}
                          </strong>{' '}
                          dari Peserta Didik{' '}
                          <strong>
                            {draft.namaSekolahIsi || 'SMA Negeri 9 Surabaya'}, Tahun Pelajaran{' '}
                            {draft.tahunPelajaran || '2026 - 2027'},
                          </strong>
                        </p>
                      ) : (
                        <p className="text-justify">
                          Adalah Peserta Didik{' '}
                          <strong>
                            {draft.namaSekolahIsi || 'SMA Negeri 9 Surabaya'}, Tahun Pelajaran{' '}
                            {draft.tahunPelajaran || '2026 - 2027'},
                          </strong>
                        </p>
                      )}
                      <div className="font-bold flex flex-wrap items-baseline gap-x-8 gap-y-1">
                        <span>
                          Kelas : {isNonSiswaKelasKosong ? '' : renderField(draft.kelas, 12, true)}
                        </span>
                        <span>
                          dengan Nomor Induk Siswa Nasional (NISN) : {renderField(draft.nisn, 16, true)}
                        </span>
                      </div>
                      <p className="pt-0.5 text-justify">
                        Melakukan {draft.jenisLayanan || 'Pembuatan buku tabungan'}{' '}
                        <strong>{draft.namaBank || 'Bank BNI / Aktivasi Bank'}</strong> untuk keperluan{' '}
                        {draft.keperluan || 'Pendidikan'}, dengan{' '}
                        {draft.keteranganSkPip || 'SK Pemberian PIP Lewat Usulan Sekolah'} nomor{' '}
                        <strong className="break-words">
                          SK : {renderField(draft.nomorSkPip, 28, true)}
                        </strong>.
                      </p>
                    </div>

                    {/* TABEL RINCIAN PIP (9 KOLOM PRESISI, TIDAK TERPOTONG) */}
                    <div className={gapPreset.tableWrapCls}>
                      <table
                        className="w-full table-fixed border-collapse border-[1.4px] border-black text-center"
                        style={{
                          fontSize: `${Math.min(8, Math.max(7, fontSizePt - 3.2))}pt`,
                          lineHeight: 1.25
                        }}
                      >
                        <thead>
                          <tr className="bg-slate-50/70 print:bg-transparent">
                            <th className="border border-black px-0.5 py-2 w-[4%] font-bold whitespace-nowrap">No.</th>
                            <th className="border border-black px-1 py-2 w-[9.5%] font-bold whitespace-nowrap">Provinsi</th>
                            <th className="border border-black px-1 py-2 w-[12.5%] font-bold whitespace-nowrap">Kab / Kota</th>
                            <th className="border border-black px-1 py-2 w-[8.5%] font-bold">Nama Sekolah</th>
                            <th className="border border-black px-1.5 py-2 w-[19%] font-bold">Nama Siswa</th>
                            <th className="border border-black px-1 py-2 w-[10%] font-bold whitespace-nowrap">DANA</th>
                            <th className="border border-black px-1 py-2 w-[18.5%] font-bold whitespace-nowrap">PIP ID</th>
                            <th className="border border-black px-1 py-2 w-[13%] font-bold">NO. TABUNGAN</th>
                            <th className="border border-black px-0.5 py-2 w-[5%] font-bold whitespace-nowrap">PIP</th>
                          </tr>
                        </thead>
                        <tbody>
                          {draft.rows.map((row, idx) => (
                            <tr key={row.id}>
                              <td className={`border border-black px-0.5 ${gapPreset.cellPy} font-semibold`}>
                                {idx + 1}
                              </td>
                              <td className={`border border-black px-1 ${gapPreset.cellPy} font-bold whitespace-nowrap`}>
                                {row.provinsi || (draft.showDotsWhenEmpty ? '.....' : '')}
                              </td>
                              <td className={`border border-black px-1 ${gapPreset.cellPy} font-bold whitespace-nowrap`}>
                                {row.kabKota || (draft.showDotsWhenEmpty ? '.....' : '')}
                              </td>
                              <td className={`border border-black px-1 ${gapPreset.cellPy} font-bold`}>
                                {row.namaSekolah || (draft.showDotsWhenEmpty ? '.....' : '')}
                              </td>
                              <td className={`border border-black px-1.5 ${gapPreset.cellPy} font-bold text-left uppercase break-words`}>
                                {row.namaSiswa || (draft.showDotsWhenEmpty ? '....................' : '')}
                              </td>
                              <td className={`border border-black px-1 ${gapPreset.cellPy} font-bold whitespace-nowrap`}>
                                {row.dana || (draft.showDotsWhenEmpty ? '........' : '')}
                              </td>
                              <td className={`border border-black px-1 ${gapPreset.cellPy} font-bold tracking-tight whitespace-nowrap`}>
                                {row.pipId || (draft.showDotsWhenEmpty ? '............' : '')}
                              </td>
                              <td className={`border border-black px-1 ${gapPreset.cellPy} font-bold tracking-tight whitespace-nowrap`}>
                                {row.noTabungan || (draft.showDotsWhenEmpty ? '..........' : '')}
                              </td>
                              <td className={`border border-black px-0.5 ${gapPreset.cellPy} font-bold`}>
                                {row.pip || (draft.showDotsWhenEmpty ? '-' : '')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* PENUTUP */}
                    <p className="px-1 text-justify">{draft.kalimatPenutup}</p>
                      </>
                    )}

                    {/* BLOK TANDA TANGAN KANAN */}
                    <div className={`${gapPreset.signMt} flex justify-end px-1`}>
                      <div className="w-[46%] text-left relative">
                        <p className="leading-snug">
                          {draft.kotaSurat || cleanKota}, {displayTanggal}
                        </p>
                        <p className="leading-snug">
                          {activeMode === 'siswa_aktif'
                            ? `Kepala ${draft.namaSekolahIsi || 'SMA Negeri 9 Surabaya'}`
                            : 'Kepala Sekolah,'}
                        </p>

                        <div className={`${gapPreset.signH} relative flex items-center`}>
                          {draft.useDigitalTtd && stempelSrc && (
                            <img
                              src={stempelSrc}
                              alt="Stempel Sekolah"
                              className="w-24 h-24 object-contain opacity-85 -ml-10 pointer-events-none select-none"
                            />
                          )}
                          {draft.useDigitalTtd && ttdSrc && (
                            <img
                              src={ttdSrc}
                              alt="TTD Kepala Sekolah"
                              className="h-20 object-contain absolute left-2 top-1 pointer-events-none select-none"
                            />
                          )}
                        </div>

                        <p className="font-bold underline leading-tight">
                          {draft.pejabatNama || 'TRI KURNIAWATI, M.Pd.'}
                        </p>
                        <p className="leading-tight">
                          {draft.pejabatPangkat || 'Pembina Utama Muda / IV.c'}
                        </p>
                        <p className="font-bold leading-tight">
                          NIP. {draft.pejabatNip || '197203251997032003'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* FOOTER RAPI DI BAGIAN BAWAH A4 */}
                  <div className={`${gapPreset.footerPt} border-t border-slate-300 text-center font-bold`} style={{ fontSize: '9pt' }}>
                    Laman : {fullWebsite}&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Surel : {cleanEmail}
                  </div>
                </div>
              );
            })()}
          </div>
        </section>
      </div>

      <KodeKlasifikasiModal
        isOpen={showKodeModal}
        onClose={() => setShowKodeModal(false)}
        currentKode={draft.nomorKodeDepan}
        onSelect={(kode, uraian) => {
          handlePatch({ nomorKodeDepan: kode });
          showToast(`Kode ${kode} (${uraian}) diterapkan.`);
        }}
      />

      <KeperluanSuratModal
        isOpen={showKeperluanModal}
        onClose={() => setShowKeperluanModal(false)}
        currentText={draft.keperluanKhusus}
        onSelect={text => {
          handlePatch({ keperluanKhusus: text });
          showToast('Keperluan surat berhasil dipilih.');
        }}
      />

      <SuketPipRecoveryModal
        isOpen={showRecoveryModal}
        onClose={() => setShowRecoveryModal(false)}
        currentArchive={archive}
        profile={profile}
        siswaList={siswaList}
        onRestoreSelected={handleRestoreRecovered}
      />
    </div>
  );
};
