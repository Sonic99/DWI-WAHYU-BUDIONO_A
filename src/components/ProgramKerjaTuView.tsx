import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Guru,
  ProgramKerjaTuAgendaBulanItem,
  ProgramKerjaTuAgendaStatus,
  ProgramKerjaTuBidangItem,
  ProgramKerjaTuBundle,
  ProgramKerjaTuKoordinasiItem,
  ProgramKerjaTuRapatAgendaItem,
  ProgramKerjaTuRapatPeserta,
  ProgramKerjaTuStafItem,
  ProgramKerjaTuStafTupoksiDetailItem,
  ProgramKerjaTuStafTupoksiFrekuensi,
  ProgramKerjaTuTupoksiBidangItem,
  SchoolProfile,
  SuratKeluar,
  Tendik,
  User
} from '../types';
import {
  appendAuditLog,
  getStoredProgramKerjaTu,
  saveStoredProgramKerjaTu
} from '../services/storageService';
import {
  BULAN_INDONESIA_2026,
  buildDefaultRapatPesertaFromStaf,
  buildDefaultStafTuFromTendik,
  buildDefaultStafTupoksiDetails,
  buildTupoksiBidangSyncedWithStaf,
  computeParafSeed,
  createInitialProgramKerjaTuBundle,
  createYearRolloverBundle,
  DEFAULT_TUPOKSI_BIDANG_LIST,
  formatNamaGelarTu,
  FREKUENSI_TUPOKSI_OPTIONS,
  getAvailableProkerYears,
  replaceYearInText,
  resolveStafTupoksiDetails,
  STAF_TUPOKSI_TEMPLATE_BANK,
  switchProkerTuYear,
  syncProgramKerjaWithTupoksi,
  URUSAN_TU_LABELS
} from '../utils/programKerjaTuPresets';
import {
  ProgramKerjaTuOfficialPrint,
  ProgramKerjaTuPrintSectionMode
} from './ProgramKerjaTuOfficialPrint';
import { RandomParafSignatureSvg } from './RandomParafSignatureSvg';
import { resolveDirectImageUrl } from './ExamCardBarcode';
import { PrintTypographyBar } from './PrintTypographyBar';
import {
  getPrintTypographyStyleVars,
  getScopedPrintTypographyCss,
  getStoredPrintTypography,
  PrintTypographySettings,
  saveStoredPrintTypography
} from '../utils/printTypography';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  ClipboardList,
  Copy,
  Eye,
  FileSpreadsheet,
  FileText,
  Layers,
  ListPlus,
  Network,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Send,
  Shuffle,
  Trash2,
  UserCheck,
  Users,
  X
} from 'lucide-react';

interface ProgramKerjaTuViewProps {
  profile: SchoolProfile;
  currentUser: User;
  guruList: Guru[];
  tendikList: Tendik[];
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
  onSaveToSuratKeluar: (surat: SuratKeluar, isNew: boolean) => void;
  requestedSubMenu?: {
    target: 'struktur_tu' | 'tupoksi_bidang' | 'tupoksi_staf';
    nonce: number;
  } | null;
}

type WorkspaceTab =
  | 'rancangan_umum'
  | 'koordinasi_staf'
  | 'tupoksi_bidang'
  | 'rapat_awal'
  | 'matriks_bidang'
  | 'agenda_tahunan'
  | 'cek_harian'
  | 'pratinjau_cetak';

type PaperSizeOption = 'A4' | 'F4';

const linesToArray = (raw: string): string[] =>
  raw
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

const arrayToLines = (arr: string[]): string => arr.join('\n');

export const ProgramKerjaTuView: React.FC<ProgramKerjaTuViewProps> = ({
  profile,
  currentUser,
  guruList,
  tendikList,
  fallbackTtdKsUrl,
  fallbackStempelUrl,
  onSaveToSuratKeluar,
  requestedSubMenu
}) => {
  const [bundle, setBundle] = useState<ProgramKerjaTuBundle | null>(() =>
    getStoredProgramKerjaTu()
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('rancangan_umum');
  const [koordinasiSubTab, setKoordinasiSubTab] = useState<'bagan_organisasi' | 'tabel_koordinasi'>(
    'bagan_organisasi'
  );
  const [orgSelectedNodeKey, setOrgSelectedNodeKey] = useState<string>('koordinator_tu');
  const [orgFilterBidang, setOrgFilterBidang] = useState<string>('all');
  const [orgSearchQuery, setOrgSearchQuery] = useState<string>('');
  const [orgShowPhoto, setOrgShowPhoto] = useState<boolean>(true);
  const [orgShowNipKode, setOrgShowNipKode] = useState<boolean>(true);

  const [tupoksiSubTab, setTupoksiSubTab] = useState<'bidang' | 'staf_spesifik'>('bidang');
  const [selectedStafId, setSelectedStafId] = useState<string>('');
  const [searchStafQuery, setSearchStafQuery] = useState<string>('');
  const [filterStafFrekuensi, setFilterStafFrekuensi] = useState<
    'all' | ProgramKerjaTuStafTupoksiFrekuensi
  >('all');
  const [showNewTupoksiForm, setShowNewTupoksiForm] = useState<boolean>(false);
  const [showTemplateBank, setShowTemplateBank] = useState<boolean>(false);
  const [searchTemplateQuery, setSearchTemplateQuery] = useState<string>('');
  const [draftNewTupoksi, setDraftNewTupoksi] = useState<{
    namaTugas: string;
    frekuensi: ProgramKerjaTuStafTupoksiFrekuensi;
    bidangTerkait: string;
    targetWaktu: string;
    uraianPelaksanaan: string;
    indikatorKinerja: string;
    outputDokumen: string;
  }>({
    namaTugas: '',
    frekuensi: 'Harian',
    bidangTerkait: URUSAN_TU_LABELS[0],
    targetWaktu: 'Setiap hari kerja sesuai jam layanan',
    uraianPelaksanaan: '',
    indikatorKinerja: 'Terlaksana tepat waktu sesuai SOP Tata Usaha SMAN 9 Surabaya',
    outputDokumen: ''
  });

  const [paperSize, setPaperSize] = useState<PaperSizeOption>('A4');
  const [sectionMode, setSectionMode] = useState<ProgramKerjaTuPrintSectionMode>('lengkap');
  const [previewZoomPct, setPreviewZoomPct] = useState<number>(85);
  const [typography, setTypography] = useState<PrintTypographySettings>(() =>
    getStoredPrintTypography('program_kerja_tu', {
      fontFamily: 'times',
      lineSpacing: 'nyaman',
      fontScalePct: 95
    })
  );

  // Filters for Agenda Tahunan
  const [filterBulan, setFilterBulan] = useState<number>(0); // 0 = semua bulan
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchAgenda, setSearchAgenda] = useState<string>('');

  // Multi-Year Rollover Modal State
  const [isRolloverModalOpen, setIsRolloverModalOpen] = useState<boolean>(false);
  const [rolloverTargetYear, setRolloverTargetYear] = useState<number>(
    () => (bundle?.tahun || new Date().getFullYear()) + 1
  );
  const [rolloverResetProgress, setRolloverResetProgress] = useState<boolean>(true);
  const [rolloverSyncTupoksi, setRolloverSyncTupoksi] = useState<boolean>(true);
  const [rolloverNomorDokumen, setRolloverNomorDokumen] = useState<string>('');
  const [rolloverTanggalPenetapan, setRolloverTanggalPenetapan] = useState<string>('');

  // Daily Tupoksi Checklist State
  const [dailyDate, setDailyDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [dailyFilterBidang, setDailyFilterBidang] = useState<string>('all');
  const [dailySearch, setDailySearch] = useState<string>('');

  // Quick toast
  const [toast, setToast] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(
    null
  );
  const showToast = (type: 'success' | 'info' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast(prev => (prev?.text === text ? null : prev));
    }, 3400);
  };

  // Sync sub-menu navigation request from Sidebar
  useEffect(() => {
    if (!requestedSubMenu) return;
    if (requestedSubMenu.target === 'struktur_tu') {
      setActiveTab('koordinasi_staf');
      setKoordinasiSubTab('bagan_organisasi');
      return;
    }
    setActiveTab('tupoksi_bidang');
    setTupoksiSubTab(requestedSubMenu.target === 'tupoksi_staf' ? 'staf_spesifik' : 'bidang');
  }, [requestedSubMenu]);

  // Keep selectedStafId valid when stafTuList loads or changes
  useEffect(() => {
    if (!bundle || bundle.stafTuList.length === 0) return;
    if (!selectedStafId || !bundle.stafTuList.some(s => s.id === selectedStafId)) {
      setSelectedStafId(bundle.stafTuList[0].id);
    }
  }, [bundle, selectedStafId]);

  // Auto-persist when bundle changes
  useEffect(() => {
    if (!bundle) return;
    const timer = window.setTimeout(() => {
      saveStoredProgramKerjaTu(bundle);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [bundle]);

  const handleTypographyChange = (next: PrintTypographySettings) => {
    setTypography(next);
    saveStoredPrintTypography('program_kerja_tu', next);
  };

  const updateBundle = (updater: (prev: ProgramKerjaTuBundle) => ProgramKerjaTuBundle) => {
    setBundle(prev => {
      if (!prev) return prev;
      return {
        ...updater(prev),
        updatedAt: new Date().toISOString()
      };
    });
  };

  const handleInitializeFromTemplate = () => {
    const fresh = createInitialProgramKerjaTuBundle(profile, tendikList);
    saveStoredProgramKerjaTu(fresh);
    setBundle(fresh);
    appendAuditLog(
      'BUAT_PROKER_TU_2026',
      `Menginisialisasi dokumen Program Kerja Tata Usaha Tahun ${fresh.tahun} dengan koordinator ${formatNamaGelarTu(
        fresh.koordinatorNama,
        fresh.koordinatorGelar
      )}.`
    );
    showToast('success', 'Template Program Kerja Tata Usaha Tahun 2026 berhasil dimuat.');
  };

  const handleManualSave = () => {
    if (!bundle) return;
    const nextBundle: ProgramKerjaTuBundle = {
      ...bundle,
      updatedAt: new Date().toISOString()
    };
    saveStoredProgramKerjaTu(nextBundle);
    setBundle(nextBundle);
    appendAuditLog(
      'SIMPAN_PROKER_TU_2026',
      `Menyimpan pembaruan Program Kerja Tata Usaha Tahun ${nextBundle.tahun} (${nextBundle.agendaTahunanList.length} agenda tahunan).`
    );
    showToast('success', `Program Kerja Tata Usaha ${nextBundle.tahun} berhasil disimpan ke repositori.`);
  };

  const availableYears = useMemo(
    () => (bundle ? getAvailableProkerYears(bundle) : []),
    [bundle]
  );

  const handleSwitchYear = (targetYear: number) => {
    if (!bundle || targetYear === bundle.tahun) return;
    const switched = switchProkerTuYear(bundle, targetYear);
    if (!switched) return;
    saveStoredProgramKerjaTu(switched);
    setBundle(switched);
    appendAuditLog(
      'GANTI_TAHUN_PROKER_TU',
      `Membuka dokumen Program Kerja Tata Usaha Tahun ${targetYear}.`
    );
    showToast('info', `Menampilkan Program Kerja Tata Usaha Tahun ${targetYear}.`);
  };

  const handleOpenRolloverModal = () => {
    if (!bundle) return;
    const maxYear = Math.max(...getAvailableProkerYears(bundle));
    const suggestedYear = maxYear + 1;
    setRolloverTargetYear(suggestedYear);
    setRolloverResetProgress(true);
    setRolloverSyncTupoksi(true);
    setRolloverNomorDokumen(
      replaceYearInText(
        bundle.kodeDokumen || `421.3/014/101.8.1.9/${bundle.tahun}`,
        bundle.tahun,
        suggestedYear
      )
    );
    setRolloverTanggalPenetapan(`${suggestedYear}-01-05`);
    setIsRolloverModalOpen(true);
  };

  const handleConfirmRollover = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bundle) return;
    const yr = Number(rolloverTargetYear);
    if (!Number.isFinite(yr) || yr < 2020 || yr > 2100) {
      showToast('error', 'Masukkan tahun program kerja yang valid (2020–2100).');
      return;
    }
    const nextBundle = createYearRolloverBundle(bundle, yr, {
      resetProgress: rolloverResetProgress,
      syncTupoksiNow: rolloverSyncTupoksi,
      nomorDokumenBaru: rolloverNomorDokumen,
      tanggalPenetapanBaru: rolloverTanggalPenetapan
    });
    saveStoredProgramKerjaTu(nextBundle);
    setBundle(nextBundle);
    setIsRolloverModalOpen(false);
    appendAuditLog(
      'SALIN_TAHUN_PROKER_TU',
      `Membuat & memodifikasi Program Kerja Tata Usaha Tahun ${yr} dari Tahun ${bundle.tahun} (reset=${rolloverResetProgress ? 'ya' : 'tidak'}, sinkron tupoksi=${rolloverSyncTupoksi ? 'ya' : 'tidak'}).`
    );
    showToast(
      'success',
      `Program Kerja TU Tahun ${yr} siap dimodifikasi. Arsip Tahun ${bundle.tahun} tetap tersimpan di pemilih tahun.`
    );
  };

  const handleSyncFromTupoksi = (mode: 'all' | 'matriks' | 'agenda' = 'all') => {
    if (!bundle) return;
    const res = syncProgramKerjaWithTupoksi(bundle, {
      syncMatriksBidang: mode === 'all' || mode === 'matriks',
      syncAgendaHarian: mode === 'all' || mode === 'agenda'
    });
    saveStoredProgramKerjaTu(res.bundle);
    setBundle(res.bundle);
    appendAuditLog(
      'SINKRON_TUPOKSI_PROKER_TU',
      `Menyesuaikan Program Kerja TU Tahun ${bundle.tahun} dengan tupoksi bidang & harian (${res.updatedBidangCount} diperbarui, ${res.addedBidangCount} ditambah, ${res.syncedHarianAgendaCount} agenda harian).`
    );
    showToast(
      'success',
      `Program Kerja ${bundle.tahun} disesuaikan dengan Tupoksi: ${res.updatedBidangCount} bidang diperbarui${
        res.addedBidangCount > 0 ? `, ${res.addedBidangCount} bidang baru` : ''
      }${res.syncedHarianAgendaCount > 0 ? `, ${res.syncedHarianAgendaCount} agenda harian disinkronkan` : ''}.`
    );
  };

  const handleToggleDailyTask = (taskKey: string) => {
    updateBundle(prev => {
      const allLogs = prev.logHarianTupoksi || {};
      const dayMap = allLogs[dailyDate] || {};
      const currentDone = Boolean(dayMap[taskKey]?.done);
      return {
        ...prev,
        logHarianTupoksi: {
          ...allLogs,
          [dailyDate]: {
            ...dayMap,
            [taskKey]: {
              ...dayMap[taskKey],
              done: !currentDone,
              updatedAt: new Date().toISOString(),
              updatedBy: currentUser.name
            }
          }
        }
      };
    });
  };

  const handleUpdateDailyNote = (taskKey: string, catatan: string) => {
    updateBundle(prev => {
      const allLogs = prev.logHarianTupoksi || {};
      const dayMap = allLogs[dailyDate] || {};
      return {
        ...prev,
        logHarianTupoksi: {
          ...allLogs,
          [dailyDate]: {
            ...dayMap,
            [taskKey]: {
              done: Boolean(dayMap[taskKey]?.done),
              catatan,
              updatedAt: new Date().toISOString(),
              updatedBy: currentUser.name
            }
          }
        }
      };
    });
  };

  const handleRegisterToSuratKeluar = () => {
    if (!bundle) return;
    const koordinatorFull = formatNamaGelarTu(bundle.koordinatorNama, bundle.koordinatorGelar);
    const newSurat: SuratKeluar = {
      id: `proker-tu-${bundle.tahun}-${Date.now()}`,
      nomorAgenda: `PROKER-TU-${bundle.tahun}`,
      nomorSurat: bundle.kodeDokumen || `421.3/014/101.8.1.9/${bundle.tahun}`,
      tanggalSurat: bundle.tanggalPenetapan,
      tujuan: `Kepala ${profile.namaSekolah} & Seluruh Staf Tata Usaha`,
      perihal: `Pengesahan ${bundle.judulDokumen} (Koordinator: ${koordinatorFull})`,
      isiRingkas: `Dokumen lengkap Rancangan 8 Urusan, Matriks Koordinasi, Notulen Rapat Awal, dan ${bundle.agendaTahunanList.length} Agenda Tata Usaha Tahun ${bundle.tahun}.`,
      sifat: 'Penting',
      kodeKlasifikasi: '421.3',
      penandatangan: bundle.kepalaSekolahNama,
      nipPenandatangan: bundle.kepalaSekolahNip,
      status: 'Disetujui Kepsek',
      lampiran: [],
      tembusan: [
        'Kepala Cabang Dinas Pendidikan Wilayah Sidoarjo',
        'Koordinator Tata Usaha',
        'Arsip Urusan Tata Usaha'
      ],
      lokasiFisikArsip: 'Ordner Program Kerja Tata Usaha',
      createdAt: new Date().toISOString(),
      createdBy: currentUser.name
    };
    onSaveToSuratKeluar(newSurat, true);
    updateBundle(prev => ({ ...prev, recordedToSuratKeluar: true }));
    showToast(
      'success',
      `Dokumen Program Kerja TU ${bundle.tahun} berhasil dicatat ke Buku Surat Keluar.`
    );
  };

  const handleExportAgendaExcel = () => {
    if (!bundle) return;
    const rows = bundle.agendaTahunanList.map((ag, idx) => ({
      No: idx + 1,
      Bulan: `${ag.bulanNama} ${bundle.tahun}`,
      'Waktu / Minggu': ag.mingguTanggal,
      'Bidang Urusan': ag.bidangUrusan,
      'Uraian Agenda Kegiatan': ag.uraianKegiatan,
      'Target Dokumen / Output': ag.targetDokumen,
      'Sumber Anggaran': ag.anggaranSumber,
      'Penanggung Jawab': ag.penanggungJawab,
      Status: ag.status,
      'Realisasi (%)': ag.realisasiPersen,
      Keterangan: ag.keterangan
    }));

    const wb = XLSX.utils.book_new();
    const wsAgenda = XLSX.utils.json_to_sheet(rows);
    wsAgenda['!cols'] = [
      { wch: 5 },
      { wch: 16 },
      { wch: 18 },
      { wch: 28 },
      { wch: 52 },
      { wch: 36 },
      { wch: 18 },
      { wch: 28 },
      { wch: 14 },
      { wch: 14 },
      { wch: 32 }
    ];
    XLSX.utils.book_append_sheet(wb, wsAgenda, `Agenda_TU_${bundle.tahun}`);

    const bidangRows = bundle.bidangProgramList.map(b => ({
      Kode: b.kode,
      'Bidang Urusan': b.bidangUrusan,
      'Tujuan Program': b.tujuanProgram,
      'Kegiatan Pokok': b.kegiatanPokok,
      Indikator: b.indikatorKeberhasilan,
      'Target Output': b.targetOutput,
      Waktu: b.waktuPelaksanaan,
      'Sumber Dana': b.sumberDana,
      'Penanggung Jawab': b.penanggungJawab,
      Status: b.statusPelaksanaan
    }));
    const wsBidang = XLSX.utils.json_to_sheet(bidangRows);
    XLSX.utils.book_append_sheet(wb, wsBidang, 'Rancangan_8_Urusan');

    const tupoksiSource =
      bundle.tupoksiBidangList && bundle.tupoksiBidangList.length > 0
        ? bundle.tupoksiBidangList
        : DEFAULT_TUPOKSI_BIDANG_LIST;
    const tupoksiRows = tupoksiSource.map(tp => ({
      Kode: tp.kodeBidang,
      'Nama Bidang': tp.namaBidang,
      'Penanggung Jawab': tp.penanggungJawab,
      'Tugas Pokok': tp.tugasPokok,
      'Fungsi Bidang': tp.fungsiList.join(' | '),
      'Rincian Uraian Pekerjaan': tp.rincianUraianPekerjaan.join(' | '),
      'Hasil Kerja / Dokumen': tp.hasilKerjaDokumen
    }));
    const wsTupoksi = XLSX.utils.json_to_sheet(tupoksiRows);
    XLSX.utils.book_append_sheet(wb, wsTupoksi, 'Tupoksi_Per_Bidang');

    const stafTupoksiRows: Record<string, string | number>[] = [];
    let seqStafTupoksi = 0;
    bundle.stafTuList.forEach((staf, sIdx) => {
      const resolved = resolveStafTupoksiDetails(staf, sIdx);
      resolved.tupoksiSpesifikList.forEach(item => {
        seqStafTupoksi += 1;
        stafTupoksiRows.push({
          No: seqStafTupoksi,
          'Kode Jabatan': resolved.kodeJabatan,
          'Nama Staf TU': formatNamaGelarTu(staf.nama, staf.gelar),
          NIP: staf.nip || '-',
          'Jabatan TU': staf.jabatanTu,
          'Atasan Langsung': resolved.atasanLangsung,
          'Bidang Terkait': item.bidangTerkait,
          Frekuensi: item.frekuensi,
          'Uraian Tugas Spesifik': item.namaTugas,
          'Langkah Pelaksanaan': item.uraianPelaksanaan,
          'Indikator Kinerja': item.indikatorKinerja,
          'Target Waktu': item.targetWaktu || '-',
          'Output Dokumen': item.outputDokumen
        });
      });
    });
    const wsStafTupoksi = XLSX.utils.json_to_sheet(stafTupoksiRows);
    XLSX.utils.book_append_sheet(wb, wsStafTupoksi, 'Tupoksi_Spesifik_Staf_TU');

    const strukturRows = bundle.stafTuList.map((staf, sIdx) => {
      const resolved = resolveStafTupoksiDetails(staf, sIdx);
      const isKoord =
        (staf.nama || '').toUpperCase().includes('DWI WAHYU BUDIONO') ||
        (staf.jabatanTu || '').toLowerCase().includes('koordinator');
      return {
        Tingkat: isKoord ? 'Tingkat II · Pimpinan TU' : 'Tingkat III · Pelaksana Urusan TU',
        'Kode Jabatan': resolved.kodeJabatan,
        'Nama Lengkap': formatNamaGelarTu(staf.nama, staf.gelar),
        NIP: staf.nip || '-',
        'Jabatan TU': staf.jabatanTu,
        'Atasan Langsung': resolved.atasanLangsung,
        'Bidang Urusan': staf.urusanUtama,
        'Fungsi Spesifik': resolved.fungsiSpesifik.join(' | '),
        'Rincian Tupoksi Masing-Masing': resolved.tupoksiSpesifikList
          .map((t, i) => `${i + 1}. [${t.frekuensi}] ${t.namaTugas} -> ${t.outputDokumen}`)
          .join(' | ')
      };
    });
    const wsStruktur = XLSX.utils.json_to_sheet(strukturRows);
    XLSX.utils.book_append_sheet(wb, wsStruktur, 'Struktur_Organisasi_TU');

    XLSX.writeFile(
      wb,
      `Program_Kerja_TU_${bundle.tahun}_${bundle.koordinatorNama.replace(/\s+/g, '_')}.xlsx`
    );
    showToast(
      'success',
      `Struktur Organisasi TU, Rancangan, Tupoksi & Agenda ${bundle.tahun} berhasil diekspor ke Excel.`
    );
  };

  const handlePrint = (overrideSection?: ProgramKerjaTuPrintSectionMode) => {
    if (overrideSection) {
      setSectionMode(overrideSection);
    }
    setActiveTab('pratinjau_cetak');
    window.setTimeout(() => {
      window.print();
    }, 180);
  };

  const agendaStats = useMemo(() => {
    if (!bundle) {
      return { total: 0, terlaksana: 0, proses: 0, terjadwal: 0, avg: 0 };
    }
    const total = bundle.agendaTahunanList.length;
    const terlaksana = bundle.agendaTahunanList.filter(a => a.status === 'Terlaksana').length;
    const proses = bundle.agendaTahunanList.filter(a => a.status === 'Proses').length;
    const terjadwal = bundle.agendaTahunanList.filter(a => a.status === 'Terjadwal').length;
    const avg =
      total > 0
        ? Math.round(
            bundle.agendaTahunanList.reduce((acc, a) => acc + (a.realisasiPersen || 0), 0) / total
          )
        : 0;
    return { total, terlaksana, proses, terjadwal, avg };
  }, [bundle]);

  const filteredAgendaList = useMemo(() => {
    if (!bundle) return [];
    const q = searchAgenda.trim().toLowerCase();
    return bundle.agendaTahunanList
      .filter(ag => (filterBulan === 0 ? true : ag.bulanIndex === filterBulan))
      .filter(ag => (filterStatus === 'all' ? true : ag.status === filterStatus))
      .filter(ag => {
        if (!q) return true;
        return (
          ag.uraianKegiatan.toLowerCase().includes(q) ||
          ag.bidangUrusan.toLowerCase().includes(q) ||
          ag.penanggungJawab.toLowerCase().includes(q) ||
          ag.targetDokumen.toLowerCase().includes(q) ||
          ag.bulanNama.toLowerCase().includes(q)
        );
      });
  }, [bundle, filterBulan, filterStatus, searchAgenda]);

  // Empty state if database cleared to zero
  if (!bundle) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-2xl mx-auto my-8">
        <ClipboardList className="w-12 h-12 text-slate-400 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900">
          Dokumen Program Kerja Tata Usaha Belum Tersedia
        </h2>
        <p className="text-sm text-slate-600 mt-1.5">
          Data modul Program Kerja Tata Usaha saat ini kosong. Muat ulang template resmi Tahun
          2026 (Koordinator: <strong>DWI WAHYU BUDIONO, S.Sos</strong>) yang mencakup Rancangan
          8 Urusan, Matriks Koordinasi, Notulen Rapat Awal, dan Agenda Satu Tahun 2026.
        </p>
        <button
          type="button"
          onClick={handleInitializeFromTemplate}
          className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Buat Program Kerja Tata Usaha Tahun 2026
        </button>
      </div>
    );
  }

  const pageWidthMm = paperSize === 'F4' ? 215 : 210;
  const pageHeightMm = paperSize === 'F4' ? 330 : 297;
  const printCssSize = paperSize === 'F4' ? '215mm 330mm' : 'A4 portrait';
  const typoVars = getPrintTypographyStyleVars(typography);
  const koordinatorDisplay = formatNamaGelarTu(bundle.koordinatorNama, bundle.koordinatorGelar);

  return (
    <div className="space-y-4 print:space-y-0">
      <style>{`
        ${getScopedPrintTypographyCss('.proker-tu-sheet-scope')}
        .proker-tu-paper {
          box-sizing: border-box;
        }
        .proker-tu-sheet-scope .proker-root {
          font-family: var(--pt-font, 'Times New Roman', Times, serif);
          line-height: var(--pt-lh, 1.44);
          font-size: calc(9.5pt * var(--pt-scale, 1));
        }
        .proker-tu-sheet-scope .proker-root .pt-prose li,
        .proker-tu-sheet-scope .proker-root .pt-prose p,
        .proker-tu-sheet-scope .proker-root .pt-prose div.pt-para {
          line-height: var(--pt-lh, 1.44);
        }
        .proker-tu-sheet-scope .proker-root ol li + li,
        .proker-tu-sheet-scope .proker-root ul li + li {
          margin-top: calc(var(--pt-para-gap, 10px) * 0.24);
        }
        .proker-tu-sheet-scope table.pt-table-compact > thead > tr > th,
        .proker-tu-sheet-scope table.pt-table-compact > tbody > tr > td {
          padding-left: calc(var(--pt-cell-px, 7px) * 0.85);
          padding-right: calc(var(--pt-cell-px, 7px) * 0.85);
        }
        .proker-tu-sheet-scope table {
          width: 100%;
          border-collapse: collapse;
        }
        .proker-tu-sheet-scope th,
        .proker-tu-sheet-scope td {
          overflow-wrap: break-word;
          word-wrap: break-word;
        }
        .proker-tu-sheet-scope thead {
          display: table-header-group;
        }
        .proker-tu-sheet-scope tfoot {
          display: table-footer-group;
        }
        .proker-tu-sheet-scope tr,
        .proker-tu-sheet-scope .proker-avoid-break {
          break-inside: avoid;
          page-break-inside: avoid;
        }
        .proker-tu-sheet-scope h1,
        .proker-tu-sheet-scope h2,
        .proker-tu-sheet-scope h3,
        .proker-tu-sheet-scope h4,
        .proker-tu-sheet-scope .proker-keep-next {
          break-after: avoid;
          page-break-after: avoid;
        }
        @media screen {
          .proker-tu-sheet-scope .proker-root > .print-page-break:not(:last-child) {
            padding-bottom: 9mm;
            margin-bottom: 9mm;
            border-bottom: 1.5px dashed #cbd5e1;
          }
        }
        @media print {
          @page {
            size: ${printCssSize};
            margin: 13mm 14mm 14mm 17mm;
          }
          html,
          body {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .proker-tu-preview-zoom {
            zoom: 1 !important;
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
          }
          .proker-tu-paper {
            width: 100% !important;
            min-height: ${pageHeightMm - 27}mm !important;
            padding: 0 !important;
            margin: 0 !important;
            border: none !important;
            box-shadow: none !important;
          }
          .proker-tu-sheet-scope .proker-root > .print-page-break:last-child {
            break-after: auto !important;
            page-break-after: auto !important;
          }
        }
      `}</style>

      {/* Toast */}
      {toast && (
        <div
          className={`no-print print:hidden px-4 py-2.5 rounded-lg border text-xs font-semibold flex items-center justify-between ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : toast.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-blue-50 border-blue-200 text-blue-800'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-current opacity-70 hover:opacity-100 ml-4 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Workspace Header & Action Bar */}
      <div className="no-print print:hidden bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500 font-medium">
              Administrasi Ketatausahaan &amp; Pelaporan Tahunan · {profile.namaSekolah}
            </p>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">
              Program Kerja Tata Usaha Tahun {bundle.tahun}
            </h1>
            <p className="text-xs text-slate-600 mt-1">
              Koordinator TU: <strong className="text-slate-900">{koordinatorDisplay}</strong> ·{' '}
              {bundle.stafTuList.length} Staf TU · {bundle.bidangProgramList.length} Bidang Urusan
              · {agendaStats.total} Agenda Kerja ({agendaStats.terlaksana} Terlaksana, rata-rata{' '}
              {agendaStats.avg}%)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2 py-1">
              <span className="text-[11px] font-semibold text-blue-900">Tahun:</span>
              <select
                value={bundle.tahun}
                onChange={e => handleSwitchYear(Number(e.target.value))}
                className="bg-white border border-blue-200 rounded px-2 py-0.5 text-xs font-bold text-blue-900 focus:outline-none cursor-pointer"
                aria-label="Pilih Tahun Program Kerja TU"
              >
                {availableYears.map(yr => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleOpenRolloverModal}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors cursor-pointer whitespace-nowrap"
                title="Salin & modifikasi Program Kerja TU untuk tahun baru"
              >
                <Copy className="w-3 h-3" />
                Tahun Baru
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleSyncFromTupoksi('all')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold bg-amber-50 border border-amber-300 hover:bg-amber-100 text-amber-900 rounded-lg transition-colors cursor-pointer"
              title="Sesuaikan Matriks Bidang dan Agenda Tahunan dari Tupoksi Bidang & Tugas Harian Staf TU"
            >
              <RefreshCw className="w-3.5 h-3.5 text-amber-700" />
              Sesuaikan Tupoksi
            </button>

            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5">
              {(['A4', 'F4'] as PaperSizeOption[]).map(sz => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPaperSize(sz)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    paperSize === sz
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>

            <select
              value={sectionMode}
              onChange={e => setSectionMode(e.target.value as ProgramKerjaTuPrintSectionMode)}
              className="px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-slate-700"
              aria-label="Pilih Bagian Laporan Cetak"
            >
              <option value="lengkap">Cetak: Laporan Lengkap (Bab I–VII)</option>
              <option value="sampul_pengesahan">Cetak: Sampul &amp; Pengesahan</option>
              <option value="rancangan_koordinasi">Cetak: Rancangan &amp; Koordinasi</option>
              <option value="struktur_tu">Cetak: Struktur Organisasi TU &amp; Tupoksi</option>
              <option value="tupoksi_bidang">Cetak: Laporan Tupoksi Bidang &amp; Staf</option>
              <option value="tupoksi_staf">Cetak: Rincian Tupoksi Spesifik Staf TU</option>
              <option value="rapat_awal">Cetak: Notulen &amp; Daftar Hadir Rapat</option>
              <option value="agenda_tahunan">Cetak: Agenda Tahunan &amp; Penutup</option>
            </select>

            <button
              type="button"
              onClick={handleManualSave}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Simpan
            </button>

            <button
              type="button"
              onClick={handleExportAgendaExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              Ekspor Excel
            </button>

            <button
              type="button"
              onClick={handleRegisterToSuratKeluar}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-blue-600" />
              {bundle.recordedToSuratKeluar ? 'Tercatat di Agenda' : 'Catat ke Surat Keluar'}
            </button>

            <button
              type="button"
              onClick={() => handlePrint()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak / PDF
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'rancangan_umum', label: '1. Rancangan & Pendahuluan', icon: FileText },
            { id: 'koordinasi_staf', label: '2. Struktur Organisasi TU & Koordinasi', icon: Network },
            { id: 'tupoksi_bidang', label: '3. Tupoksi Bidang & Staf', icon: Briefcase },
            { id: 'rapat_awal', label: '4. Rapat Awal Permulaan', icon: Users },
            { id: 'matriks_bidang', label: '5. Matriks Urusan', icon: Layers },
            { id: 'agenda_tahunan', label: `6. Agenda 1 Tahun (${bundle.tahun})`, icon: CalendarDays },
            { id: 'cek_harian', label: '7. Ceklis Tupoksi Harian', icon: CheckSquare },
            { id: 'pratinjau_cetak', label: '8. Pratinjau & Cetak Laporan', icon: Eye }
          ].map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as WorkspaceTab)}
                className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: RANCANGAN & PENDAHULUAN */}
      {activeTab === 'rancangan_umum' && (
        <div className="no-print print:hidden grid grid-cols-1 xl:grid-cols-2 gap-4">
          {/* Identitas Dokumen & Pejabat Penandatangan */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Identitas Dokumen &amp; Pengesahan
                </h2>
                <p className="text-xs text-slate-500">
                  Pengaturan judul laporan, Koordinator TU, Kepala Sekolah &amp; stempel pengesahan.
                </p>
              </div>
              <button
                type="button"
                onClick={handleInitializeFromTemplate}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
                title="Reset dokumen ke template awal Tahun 2026"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reset Template 2026
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tahun Program</label>
                <input
                  type="number"
                  value={bundle.tahun}
                  onChange={e =>
                    updateBundle(prev => ({
                      ...prev,
                      tahun: Number(e.target.value) || 2026
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nomor Dokumen</label>
                <input
                  type="text"
                  value={bundle.kodeDokumen}
                  onChange={e => updateBundle(prev => ({ ...prev, kodeDokumen: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Judul Dokumen</label>
                <input
                  type="text"
                  value={bundle.judulDokumen}
                  onChange={e => updateBundle(prev => ({ ...prev, judulDokumen: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Subjudul / Cakupan</label>
                <textarea
                  rows={2}
                  value={bundle.subJudul}
                  onChange={e => updateBundle(prev => ({ ...prev, subJudul: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tempat Penetapan</label>
                <input
                  type="text"
                  value={bundle.tempatPenetapan}
                  onChange={e =>
                    updateBundle(prev => ({ ...prev, tempatPenetapan: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tanggal Penetapan</label>
                <input
                  type="date"
                  value={bundle.tanggalPenetapan}
                  onChange={e =>
                    updateBundle(prev => ({ ...prev, tanggalPenetapan: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="border-t border-slate-200 pt-3 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800">Koordinator Tata Usaha</span>
                <select
                  value=""
                  onChange={e => {
                    const selected = tendikList.find(t => t.id === e.target.value);
                    if (!selected) return;
                    updateBundle(prev => ({
                      ...prev,
                      koordinatorNama: selected.nama.toUpperCase(),
                      koordinatorGelar: selected.gelar || '',
                      koordinatorNip: selected.nip || '-',
                      koordinatorPangkatGol: selected.pangkatGolongan || '-'
                    }));
                  }}
                  className="px-2.5 py-1 border border-slate-200 rounded-lg text-xs text-slate-700 bg-slate-50"
                >
                  <option value="">Pilih dari Master Tendik...</option>
                  {tendikList.map(t => (
                    <option key={t.id} value={t.id}>
                      {formatNamaGelarTu(t.nama, t.gelar)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama Koordinator (Huruf Besar)
                  </label>
                  <input
                    type="text"
                    value={bundle.koordinatorNama}
                    onChange={e =>
                      updateBundle(prev => ({
                        ...prev,
                        koordinatorNama: e.target.value.toUpperCase()
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg uppercase font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Gelar</label>
                  <input
                    type="text"
                    value={bundle.koordinatorGelar || ''}
                    onChange={e =>
                      updateBundle(prev => ({ ...prev, koordinatorGelar: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NIP Koordinator</label>
                  <input
                    type="text"
                    value={bundle.koordinatorNip}
                    onChange={e =>
                      updateBundle(prev => ({ ...prev, koordinatorNip: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Pangkat / Golongan
                  </label>
                  <input
                    type="text"
                    value={bundle.koordinatorPangkatGol}
                    onChange={e =>
                      updateBundle(prev => ({ ...prev, koordinatorPangkatGol: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kepala Sekolah</label>
                  <input
                    type="text"
                    value={bundle.kepalaSekolahNama}
                    onChange={e =>
                      updateBundle(prev => ({ ...prev, kepalaSekolahNama: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    NIP Kepala Sekolah
                  </label>
                  <input
                    type="text"
                    value={bundle.kepalaSekolahNip}
                    onChange={e =>
                      updateBundle(prev => ({ ...prev, kepalaSekolahNip: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bundle.tampilkanTtdStempel}
                    onChange={e =>
                      updateBundle(prev => ({ ...prev, tampilkanTtdStempel: e.target.checked }))
                    }
                    className="rounded border-slate-300"
                  />
                  <span>Tampilkan TTD &amp; Stempel Kepala Sekolah</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bundle.tampilkanQrVerifikasi}
                    onChange={e =>
                      updateBundle(prev => ({ ...prev, tampilkanQrVerifikasi: e.target.checked }))
                    }
                    className="rounded border-slate-300"
                  />
                  <span>Tampilkan QR Verifikasi Dokumen</span>
                </label>
              </div>
            </div>
          </div>

          {/* Narasi Pendahuluan, Visi Misi, Monev & Penutup */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
            <h2 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-2.5">
              Kata Pengantar, Pendahuluan (Bab I) &amp; Penutup (Bab VI)
            </h2>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Kata Pengantar</label>
              <textarea
                rows={4}
                value={bundle.kataPengantar}
                onChange={e => updateBundle(prev => ({ ...prev, kataPengantar: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg leading-relaxed"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                1.1 Latar Belakang
              </label>
              <textarea
                rows={4}
                value={bundle.latarBelakang}
                onChange={e => updateBundle(prev => ({ ...prev, latarBelakang: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg leading-relaxed"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                1.2 Dasar Hukum (1 baris = 1 poin)
              </label>
              <textarea
                rows={4}
                value={arrayToLines(bundle.dasarHukum)}
                onChange={e =>
                  updateBundle(prev => ({ ...prev, dasarHukum: linesToArray(e.target.value) }))
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg leading-relaxed"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                1.3 Visi Layanan Tata Usaha
              </label>
              <input
                type="text"
                value={bundle.visiTu}
                onChange={e => updateBundle(prev => ({ ...prev, visiTu: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Misi TU (1 baris = 1 poin)
                </label>
                <textarea
                  rows={4}
                  value={arrayToLines(bundle.misiTu)}
                  onChange={e =>
                    updateBundle(prev => ({ ...prev, misiTu: linesToArray(e.target.value) }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tujuan &amp; Sasaran (1 baris = 1 poin)
                </label>
                <textarea
                  rows={4}
                  value={arrayToLines(bundle.tujuanSasaran)}
                  onChange={e =>
                    updateBundle(prev => ({
                      ...prev,
                      tujuanSasaran: linesToArray(e.target.value)
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Mekanisme Monitoring &amp; Evaluasi (Bab VI)
                </label>
                <textarea
                  rows={4}
                  value={arrayToLines(bundle.mekanismeMonev)}
                  onChange={e =>
                    updateBundle(prev => ({
                      ...prev,
                      mekanismeMonev: linesToArray(e.target.value)
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Kesimpulan &amp; Penutup (Bab VI)
                </label>
                <textarea
                  rows={4}
                  value={bundle.kesimpulanPenutup}
                  onChange={e =>
                    updateBundle(prev => ({ ...prev, kesimpulanPenutup: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: STRUKTUR ORGANISASI TATA USAHA & KOORDINASI */}
      {activeTab === 'koordinasi_staf' && (() => {
        const resolvePegawaiPhotoUrl = (
          namaRaw: string,
          sourceId?: string,
          preferGuru?: boolean
        ): string => {
          const upper = (namaRaw || '').trim().replace(/\s+/g, ' ').toUpperCase();
          if (preferGuru) {
            const matchedGuru = guruList.find(
              g =>
                g.nama.trim().replace(/\s+/g, ' ').toUpperCase() === upper ||
                upper.includes(g.nama.trim().replace(/\s+/g, ' ').toUpperCase())
            );
            if (matchedGuru?.fotoUrl) return resolveDirectImageUrl(matchedGuru.fotoUrl);
          }
          const matchedTendik =
            tendikList.find(t => sourceId && t.id === sourceId) ||
            tendikList.find(t => {
              const tn = t.nama.trim().replace(/\s+/g, ' ').toUpperCase();
              return tn === upper || upper.includes(tn) || tn.includes(upper);
            });
          if (matchedTendik?.fotoUrl) return resolveDirectImageUrl(matchedTendik.fotoUrl);
          const matchedGuru = guruList.find(
            g => g.nama.trim().replace(/\s+/g, ' ').toUpperCase() === upper
          );
          return matchedGuru?.fotoUrl ? resolveDirectImageUrl(matchedGuru.fotoUrl) : '';
        };

        const getPersonInitials = (raw: string): string => {
          const parts = (raw || '').trim().split(/\s+/).filter(Boolean);
          if (parts.length === 0) return 'TU';
          if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
          return (parts[0][0] + parts[1][0]).toUpperCase();
        };

        const koordIdx = bundle.stafTuList.findIndex(
          s =>
            (s.nama || '').toUpperCase().includes('DWI WAHYU BUDIONO') ||
            (s.jabatanTu || '').toLowerCase().includes('koordinator')
        );
        const koordStaf = koordIdx >= 0 ? bundle.stafTuList[koordIdx] : null;
        const koordDetail = koordStaf
          ? resolveStafTupoksiDetails(koordStaf, Math.max(0, koordIdx))
          : null;

        const pelaksanaAll = bundle.stafTuList
          .map((staf, idx) => ({
            staf,
            idx,
            detail: resolveStafTupoksiDetails(staf, idx)
          }))
          .filter(({ idx }) => idx !== koordIdx);

        const qOrg = (orgSearchQuery || '').trim().toLowerCase();
        const pelaksanaFiltered = pelaksanaAll.filter(({ staf, detail }) => {
          const matchBidang =
            orgFilterBidang === 'all' ||
            (staf.urusanUtama || '').toLowerCase().includes(orgFilterBidang.toLowerCase()) ||
            (detail.tupoksiSpesifikList || []).some(
              t => (t.bidangTerkait || '').toLowerCase() === orgFilterBidang.toLowerCase()
            );
          if (!matchBidang) return false;
          if (!qOrg) return true;
          return (
            (staf.nama || '').toLowerCase().includes(qOrg) ||
            (staf.jabatanTu || '').toLowerCase().includes(qOrg) ||
            (staf.urusanUtama || '').toLowerCase().includes(qOrg) ||
            (detail.kodeJabatan || '').toLowerCase().includes(qOrg) ||
            (detail.tupoksiSpesifikList || []).some(
              t =>
                (t.namaTugas || '').toLowerCase().includes(qOrg) ||
                (t.outputDokumen || '').toLowerCase().includes(qOrg)
            )
          );
        });

        const selectedIsKepsek = orgSelectedNodeKey === 'kepala_sekolah';
        const selectedStafEntry =
          orgSelectedNodeKey === 'koordinator_tu' && koordStaf
            ? {
                staf: koordStaf,
                idx: Math.max(0, koordIdx),
                detail: resolveStafTupoksiDetails(koordStaf, Math.max(0, koordIdx))
              }
            : bundle.stafTuList
                .map((staf, idx) => ({
                  staf,
                  idx,
                  detail: resolveStafTupoksiDetails(staf, idx)
                }))
                .find(item => item.staf.id === orgSelectedNodeKey) ||
              (koordStaf
                ? {
                    staf: koordStaf,
                    idx: Math.max(0, koordIdx),
                    detail: resolveStafTupoksiDetails(koordStaf, Math.max(0, koordIdx))
                  }
                : pelaksanaAll[0] || null);

        const totalTupoksiItems = bundle.stafTuList.reduce(
          (sum, s, i) => sum + resolveStafTupoksiDetails(s, i).tupoksiSpesifikList.length,
          0
        );

        return (
          <div className="no-print print:hidden space-y-4">
            {/* Sub-Menu Switcher Tab 2 */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Struktur Organisasi Tata Usaha &amp; Koordinasi {profile.namaSekolah}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  1 Kepala Sekolah · 1 Koordinator TU · {pelaksanaAll.length} Staf Pelaksana ·{' '}
                  {totalTupoksiItems} Rincian Tugas Pokok &amp; Fungsi
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setKoordinasiSubTab('bagan_organisasi')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      koordinasiSubTab === 'bagan_organisasi'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Network className="w-3.5 h-3.5" />
                    2A. Bagan Struktur Organisasi TU &amp; Tupoksi
                  </button>
                  <button
                    type="button"
                    onClick={() => setKoordinasiSubTab('tabel_koordinasi')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      koordinasiSubTab === 'tabel_koordinasi'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    2B. Edit Susunan Staf &amp; Matriks Koordinasi
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => handlePrint('struktur_tu')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Struktur &amp; Tupoksi (A4)
                </button>
              </div>
            </div>

            {koordinasiSubTab === 'bagan_organisasi' && (
              <div className="space-y-4">
                {/* Filter & Display Bar */}
                <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={orgSearchQuery}
                        onChange={e => setOrgSearchQuery(e.target.value)}
                        placeholder="Cari nama staf, jabatan, atau uraian tugas..."
                        className="pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs w-64"
                      />
                    </div>
                    <select
                      value={orgFilterBidang}
                      onChange={e => setOrgFilterBidang(e.target.value)}
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-medium bg-white"
                      aria-label="Filter Bidang Urusan TU"
                    >
                      <option value="all">Semua Bidang Urusan TU</option>
                      {URUSAN_TU_LABELS.map(lbl => (
                        <option key={lbl} value={lbl}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={orgShowPhoto}
                        onChange={e => setOrgShowPhoto(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>Foto Master GTK</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={orgShowNipKode}
                        onChange={e => setOrgShowNipKode(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>Tampilkan NIP &amp; Kode Jabatan</span>
                    </label>
                  </div>
                </div>

                {/* Main Split: Bagan Organisasi TU (Left 7 cols) + Rincian Tupoksi Inspector (Right 5 cols) */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
                  {/* LEFT: Interactive Visual Bagan Struktur Organisasi Tata Usaha */}
                  <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          Bagan Struktur Organisasi Urusan Tata Usaha
                        </h3>
                        <p className="text-xs text-slate-500">
                          Klik kotak personel pada bagan untuk menampilkan rincian tugas pokok dan
                          fungsinya.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setKoordinasiSubTab('tabel_koordinasi')}
                        className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                      >
                        Ubah Susunan Personel
                      </button>
                    </div>

                    {/* Tier 1: Kepala Sekolah + Lateral Coordination */}
                    <div className="space-y-0">
                      <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2">
                        <div className="sm:col-span-3 border border-dashed border-slate-300 rounded-lg p-2.5 bg-slate-50 text-center">
                          <div className="text-[11px] font-semibold text-slate-500">
                            Mitra &amp; Pembina
                          </div>
                          <div className="text-xs font-bold text-slate-800 mt-0.5">
                            Komite Sekolah &amp; Cabdin
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Pengawasan &amp; Pembinaan
                          </div>
                        </div>
                        <div className="hidden sm:flex sm:col-span-1 items-center">
                          <div className="w-full border-t-2 border-dashed border-slate-300" />
                        </div>

                        {(() => {
                          const ksFoto = resolvePegawaiPhotoUrl(
                            bundle.kepalaSekolahNama,
                            undefined,
                            true
                          );
                          return (
                            <button
                              type="button"
                              onClick={() => setOrgSelectedNodeKey('kepala_sekolah')}
                              className={`sm:col-span-4 text-left border rounded-xl p-3 transition-colors cursor-pointer ${
                                selectedIsKepsek
                                  ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                                  : 'border-slate-300 bg-slate-900 text-white hover:bg-slate-800'
                              }`}
                            >
                              <div className="flex items-center gap-2.5">
                                {orgShowPhoto && (
                                  <div
                                    className={`w-10 h-10 rounded-lg overflow-hidden shrink-0 flex items-center justify-center text-xs font-bold ${
                                      selectedIsKepsek
                                        ? 'bg-slate-200 text-slate-700'
                                        : 'bg-slate-700 text-slate-100'
                                    }`}
                                  >
                                    {ksFoto ? (
                                      <img
                                        src={ksFoto}
                                        alt={bundle.kepalaSekolahNama}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <span>{getPersonInitials(bundle.kepalaSekolahNama)}</span>
                                    )}
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div
                                    className={`text-[11px] font-medium ${
                                      selectedIsKepsek ? 'text-blue-700' : 'text-slate-300'
                                    }`}
                                  >
                                    Penanggung Jawab Utama
                                  </div>
                                  <div className="text-xs font-bold leading-snug truncate">
                                    {bundle.kepalaSekolahJabatan}
                                  </div>
                                  <div className="text-xs font-extrabold uppercase mt-0.5 leading-tight truncate">
                                    {bundle.kepalaSekolahNama}
                                  </div>
                                  {orgShowNipKode && (
                                    <div
                                      className={`text-[11px] font-mono tabular-nums mt-0.5 ${
                                        selectedIsKepsek ? 'text-slate-600' : 'text-slate-300'
                                      }`}
                                    >
                                      NIP. {bundle.kepalaSekolahNip}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </button>
                          );
                        })()}

                        <div className="hidden sm:flex sm:col-span-1 items-center">
                          <div className="w-full border-t-2 border-dashed border-slate-300" />
                        </div>
                        <div className="sm:col-span-3 border border-dashed border-slate-300 rounded-lg p-2.5 bg-slate-50 text-center">
                          <div className="text-[11px] font-semibold text-slate-500">
                            Koordinasi Lintas Unit
                          </div>
                          <div className="text-xs font-bold text-slate-800 mt-0.5">
                            Para Wakasek
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Kurikulum · Kesiswaan · Sarpras · Humas
                          </div>
                        </div>
                      </div>

                      {/* Vertical Command Connector */}
                      <div className="flex justify-center">
                        <div className="w-0.5 h-6 bg-slate-800" />
                      </div>

                      {/* Tier 2: Koordinator Tata Usaha */}
                      {koordStaf && koordDetail && (() => {
                        const koordFoto = resolvePegawaiPhotoUrl(
                          koordStaf.nama,
                          koordStaf.sourceId
                        );
                        const isKoordSelected =
                          !selectedIsKepsek &&
                          (orgSelectedNodeKey === 'koordinator_tu' ||
                            selectedStafEntry?.staf.id === koordStaf.id);
                        return (
                          <div className="max-w-md mx-auto">
                            <button
                              type="button"
                              onClick={() => {
                                setOrgSelectedNodeKey(koordStaf.id);
                                setSelectedStafId(koordStaf.id);
                              }}
                              className={`w-full text-left border rounded-xl p-3.5 transition-colors cursor-pointer ${
                                isKoordSelected
                                  ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                                  : 'border-slate-300 bg-slate-50 hover:bg-slate-100/80'
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                {orgShowPhoto && (
                                  <div className="w-11 h-11 rounded-lg overflow-hidden shrink-0 bg-slate-200 border border-slate-300 flex items-center justify-center text-xs font-bold text-slate-700">
                                    {koordFoto ? (
                                      <img
                                        src={koordFoto}
                                        alt={koordStaf.nama}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <span>{getPersonInitials(koordStaf.nama)}</span>
                                    )}
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="text-[11px] text-slate-500 font-medium tabular-nums">
                                    {orgShowNipKode
                                      ? `${koordDetail.kodeJabatan} · ${koordStaf.statusKepegawaian}`
                                      : koordStaf.statusKepegawaian}
                                  </div>
                                  <div className="text-xs font-bold text-slate-800 mt-0.5">
                                    {koordStaf.jabatanTu}
                                  </div>
                                  <div className="text-sm font-extrabold uppercase text-slate-950 leading-snug">
                                    {formatNamaGelarTu(koordStaf.nama, koordStaf.gelar)}
                                  </div>
                                  {orgShowNipKode && (
                                    <div className="text-[11px] font-mono text-slate-600 tabular-nums mt-0.5">
                                      NIP. {koordStaf.nip || '-'} · {bundle.koordinatorPangkatGol}
                                    </div>
                                  )}
                                  <div className="text-[11px] text-slate-600 mt-1 tabular-nums">
                                    {koordDetail.fungsiSpesifik.length} fungsi ·{' '}
                                    <strong className="text-slate-900">
                                      {koordDetail.tupoksiSpesifikList.length} uraian tupoksi
                                    </strong>
                                  </div>
                                </div>
                              </div>
                            </button>
                          </div>
                        );
                      })()}

                      {/* Distribution Bus to Staf Pelaksana */}
                      {pelaksanaFiltered.length > 0 && (
                        <>
                          <div className="flex justify-center">
                            <div className="w-0.5 h-5 bg-slate-800" />
                          </div>
                          <div className="mx-8 border-t-2 border-slate-800" />
                        </>
                      )}
                    </div>

                    {/* Tier 3: Grid Kartu Pelaksana Urusan TU */}
                    {pelaksanaFiltered.length === 0 ? (
                      <div className="border border-dashed border-slate-300 rounded-xl p-6 text-center text-xs text-slate-500">
                        Tidak ditemukan personel pelaksana TU pada filter pencarian ini.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                        {pelaksanaFiltered.map(({ staf, detail }) => {
                          const foto = resolvePegawaiPhotoUrl(staf.nama, staf.sourceId);
                          const isSelected =
                            !selectedIsKepsek && selectedStafEntry?.staf.id === staf.id;
                          return (
                            <button
                              key={`bagan-card-${staf.id}`}
                              type="button"
                              onClick={() => {
                                setOrgSelectedNodeKey(staf.id);
                                setSelectedStafId(staf.id);
                              }}
                              className={`text-left border rounded-xl p-3 flex flex-col justify-between gap-2 transition-colors cursor-pointer ${
                                isSelected
                                  ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                                  : 'border-slate-200 bg-white hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex items-start gap-2.5">
                                {orgShowPhoto && (
                                  <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 bg-slate-100 border border-slate-200 flex items-center justify-center text-[11px] font-bold text-slate-700">
                                    {foto ? (
                                      <img
                                        src={foto}
                                        alt={staf.nama}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <span>{getPersonInitials(staf.nama)}</span>
                                    )}
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="text-[11px] text-slate-500 font-medium tabular-nums truncate">
                                    {orgShowNipKode
                                      ? `${detail.kodeJabatan} · ${staf.statusKepegawaian}`
                                      : staf.statusKepegawaian}
                                  </div>
                                  <div className="text-xs font-bold uppercase text-slate-900 leading-tight mt-0.5">
                                    {formatNamaGelarTu(staf.nama, staf.gelar)}
                                  </div>
                                  <div className="text-[11px] font-semibold text-slate-700 leading-snug mt-0.5">
                                    {staf.jabatanTu}
                                  </div>
                                  {orgShowNipKode && (
                                    <div className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
                                      NIP. {staf.nip || '-'}
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="border-t border-slate-100 pt-2 space-y-1 text-[11px]">
                                <div className="text-slate-600 font-medium truncate">
                                  {staf.urusanUtama}
                                </div>
                                <div className="text-slate-500 tabular-nums">
                                  {detail.fungsiSpesifik.length} fungsi ·{' '}
                                  <strong className={isSelected ? 'text-blue-700' : 'text-slate-800'}>
                                    {detail.tupoksiSpesifikList.length} uraian tupoksi
                                  </strong>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Legend Footer */}
                    <div className="border-t border-slate-200 pt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <div className="flex flex-wrap items-center gap-4">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="inline-block w-5 border-t-2 border-slate-800" />
                          <span>Garis Komando &amp; Pelaporan</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="inline-block w-5 border-t-2 border-dashed border-slate-400" />
                          <span>Garis Koordinasi Lintas Unit</span>
                        </span>
                      </div>
                      <span className="tabular-nums">
                        Menampilkan {pelaksanaFiltered.length} dari {pelaksanaAll.length} Staf
                        Pelaksana
                      </span>
                    </div>
                  </div>

                  {/* RIGHT: Panel Rincian Tupoksi Tugas Masing-Masing */}
                  <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    {selectedIsKepsek ? (
                      <>
                        <div className="border-b border-slate-200 pb-3">
                          <p className="text-[11px] text-slate-500 font-medium tabular-nums">
                            Tingkat I · Penanggung Jawab Satuan Pendidikan · NIP.{' '}
                            {bundle.kepalaSekolahNip}
                          </p>
                          <h3 className="text-base font-bold text-slate-900 uppercase mt-0.5">
                            {bundle.kepalaSekolahNama}
                          </h3>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {bundle.kepalaSekolahJabatan}
                          </p>
                        </div>

                        <div className="space-y-3 text-xs">
                          <div>
                            <h4 className="font-bold text-slate-900 mb-1.5">
                              Kewenangan &amp; Tupoksi Pembinaan Ketatausahaan
                            </h4>
                            <ol className="list-decimal pl-4 space-y-1.5 text-slate-700 leading-relaxed">
                              <li>
                                Menetapkan pembagian tugas, SK kepanitiaan, dan Program Kerja
                                Tahunan Urusan Tata Usaha bersama Koordinator Tata Usaha.
                              </li>
                              <li>
                                Memberikan disposisi surat masuk penting dan mengesahkan surat
                                dinas keluar serta dokumen kepegawaian ASN/PPPK dan Non-ASN.
                              </li>
                              <li>
                                Mengesahkan Rencana Kegiatan dan Anggaran Sekolah (RKAS/BOSP/BPOPP)
                                serta mengevaluasi realisasi SPJ bulanan dan akhir tahun.
                              </li>
                              <li>
                                Melaksanakan supervisi kinerja, pembinaan disiplin E-Presensi BKD,
                                persetujuan cuti pegawai, dan penilaian SKP/e-Kinerja tenaga
                                kependidikan.
                              </li>
                            </ol>
                          </div>
                          <div className="border-t border-slate-200 pt-3 flex items-center justify-between gap-2 text-[11px] text-slate-600">
                            <span>Garis Komando Langsung ke:</span>
                            <strong className="text-slate-900">{koordinatorDisplay}</strong>
                          </div>
                        </div>
                      </>
                    ) : selectedStafEntry ? (
                      <>
                        <div className="border-b border-slate-200 pb-3 space-y-2">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="text-[11px] text-slate-500 font-medium tabular-nums">
                                {selectedStafEntry.detail.kodeJabatan} · NIP.{' '}
                                {selectedStafEntry.staf.nip || '-'} ·{' '}
                                {selectedStafEntry.staf.statusKepegawaian}
                              </p>
                              <h3 className="text-base font-bold text-slate-900 uppercase mt-0.5">
                                {formatNamaGelarTu(
                                  selectedStafEntry.staf.nama,
                                  selectedStafEntry.staf.gelar
                                )}
                              </h3>
                              <p className="text-xs font-semibold text-slate-700 mt-0.5">
                                {selectedStafEntry.staf.jabatanTu} ·{' '}
                                {selectedStafEntry.staf.urusanUtama}
                              </p>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                Atasan Langsung: {selectedStafEntry.detail.atasanLangsung}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedStafId(selectedStafEntry.staf.id);
                                setActiveTab('tupoksi_bidang');
                                setTupoksiSubTab('staf_spesifik');
                                setShowNewTupoksiForm(true);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Tambah / Edit Tupoksi Staf Ini
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePrint('struktur_tu')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg transition-colors cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              Cetak A4
                            </button>
                          </div>
                        </div>

                        <div className="space-y-3 text-xs">
                          <div>
                            <h4 className="font-bold text-slate-900 mb-1">
                              Fungsi Spesifik Jabatan ({selectedStafEntry.detail.fungsiSpesifik.length})
                            </h4>
                            <ol className="list-decimal pl-4 space-y-1 text-slate-700 leading-relaxed">
                              {selectedStafEntry.detail.fungsiSpesifik.map((fn, fIdx) => (
                                <li key={`insp-fn-${fIdx}`}>{fn}</li>
                              ))}
                            </ol>
                          </div>

                          <div className="border-t border-slate-200 pt-3 space-y-2.5">
                            <h4 className="font-bold text-slate-900 tabular-nums">
                              Rincian Uraian Tugas Pokok (
                              {selectedStafEntry.detail.tupoksiSpesifikList.length} Butir)
                            </h4>
                            <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
                              {selectedStafEntry.detail.tupoksiSpesifikList.map((td, tdIdx) => (
                                <div
                                  key={`insp-td-${td.id}`}
                                  className="border border-slate-200 rounded-lg p-3 space-y-1.5 bg-slate-50/50"
                                >
                                  <div className="text-[11px] text-slate-500 font-medium tabular-nums">
                                    #{tdIdx + 1} · {td.frekuensi} · {td.bidangTerkait}
                                  </div>
                                  <div className="font-bold text-slate-900 text-xs">
                                    {td.namaTugas}
                                  </div>
                                  <p className="text-[11px] text-slate-600 leading-relaxed">
                                    {td.uraianPelaksanaan}
                                  </p>
                                  <div className="border-t border-slate-200/80 pt-1.5 grid grid-cols-1 gap-0.5 text-[11px] text-slate-700">
                                    <div>
                                      <span className="font-semibold text-slate-800">
                                        Indikator Mutu:
                                      </span>{' '}
                                      {td.indikatorKinerja}
                                    </div>
                                    {td.targetWaktu && (
                                      <div>
                                        <span className="font-semibold text-slate-800">
                                          Target Waktu:
                                        </span>{' '}
                                        {td.targetWaktu}
                                      </div>
                                    )}
                                    <div>
                                      <span className="font-semibold text-slate-800">
                                        Output Dokumen:
                                      </span>{' '}
                                      {td.outputDokumen}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </>
                    ) : null}
                  </div>
                </div>

                {/* Matriks Ringkasan Seluruh Personel Tata Usaha & Tupoksi Masing-Masing */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Daftar Lengkap Struktur Organisasi &amp; Rincian Tupoksi Masing-Masing Staf
                        TU
                      </h3>
                      <p className="text-xs text-slate-500">
                        Rekapitulasi seluruh jabatan tata usaha lengkap dengan atasan langsung,
                        daftar tugas spesifik, frekuensi, dan dokumen output.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleExportAgendaExcel()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                      Ekspor Struktur ke Excel
                    </button>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-xs border-collapse">
                      <thead className="bg-slate-50 text-slate-700">
                        <tr>
                          <th className="border-b border-slate-200 px-2.5 py-2 text-center w-10">
                            No
                          </th>
                          <th className="border-b border-slate-200 px-3 py-2 text-left min-w-[200px]">
                            Nama, Kode &amp; Jabatan TU
                          </th>
                          <th className="border-b border-slate-200 px-3 py-2 text-left min-w-[160px]">
                            Atasan Langsung &amp; Bidang
                          </th>
                          <th className="border-b border-slate-200 px-3 py-2 text-left min-w-[340px]">
                            Rincian Tupoksi Tugas Masing-Masing
                          </th>
                          <th className="border-b border-slate-200 px-3 py-2 text-left w-28">
                            Aksi
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {bundle.stafTuList.map((staf, idx) => {
                          const det = resolveStafTupoksiDetails(staf, idx);
                          return (
                            <tr key={`matriks-org-${staf.id}`} className="hover:bg-slate-50/70 align-top">
                              <td className="px-2.5 py-2.5 text-center font-semibold text-slate-500 tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="px-3 py-2.5">
                                <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                                  {det.kodeJabatan} · {staf.statusKepegawaian}
                                </div>
                                <div className="font-bold uppercase text-slate-900 mt-0.5">
                                  {formatNamaGelarTu(staf.nama, staf.gelar)}
                                </div>
                                <div className="text-[11px] font-semibold text-slate-700">
                                  {staf.jabatanTu}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                                  NIP. {staf.nip || '-'}
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-[11px] space-y-1">
                                <div className="font-semibold text-slate-800">
                                  {det.atasanLangsung}
                                </div>
                                <div className="text-slate-600">{staf.urusanUtama}</div>
                              </td>
                              <td className="px-3 py-2.5">
                                <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-700">
                                  {det.tupoksiSpesifikList.map(td => (
                                    <li key={`sum-td-${staf.id}-${td.id}`}>
                                      <strong className="text-slate-900">{td.namaTugas}</strong>{' '}
                                      <span className="text-slate-500">
                                        ({td.frekuensi} · Output: {td.outputDokumen})
                                      </span>
                                    </li>
                                  ))}
                                </ol>
                              </td>
                              <td className="px-3 py-2.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedStafId(staf.id);
                                    setActiveTab('tupoksi_bidang');
                                    setTupoksiSubTab('staf_spesifik');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer whitespace-nowrap"
                                >
                                  Kelola Tupoksi
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {koordinasiSubTab === 'tabel_koordinasi' && (
              <div className="space-y-4">
                {/* Staf TU */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  2.1 Susunan &amp; Pembagian Tugas Staf Tata Usaha ({bundle.stafTuList.length}{' '}
                  Personel)
                </h2>
                <p className="text-xs text-slate-500">
                  Terhubung dengan Database Master Tendik. Koordinator utama berada di urutan
                  pertama.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const synced = buildDefaultStafTuFromTendik(tendikList);
                    updateBundle(prev => ({ ...prev, stafTuList: synced }));
                    showToast(
                      'info',
                      `Daftar staf TU disinkronkan dari Master Tendik (${synced.length} orang).`
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Sinkron Master Tendik
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const baru: ProgramKerjaTuStafItem = {
                      id: `staf-${Date.now()}`,
                      nama: 'STAF BARU',
                      gelar: '',
                      nip: '-',
                      statusKepegawaian: 'Tenaga Kependidikan',
                      jabatanTu: 'Pelaksana Urusan Administrasi',
                      urusanUtama: URUSAN_TU_LABELS[0],
                      rincianTugas: 'Melaksanakan tugas ketatausahaan sesuai arahan Koordinator TU.'
                    };
                    updateBundle(prev => ({ ...prev, stafTuList: [...prev.stafTuList, baru] }));
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Staf
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-700">
                  <tr>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-center w-10">No</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-left min-w-[200px]">
                      Nama, Gelar &amp; NIP
                    </th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-left min-w-[170px]">
                      Jabatan &amp; Status
                    </th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-left min-w-[180px]">
                      Bidang Urusan
                    </th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-left min-w-[280px]">
                      Uraian Tugas Pokok
                    </th>
                    <th className="border-b border-slate-200 px-2 py-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bundle.stafTuList.map((staf, idx) => (
                    <tr key={staf.id} className="hover:bg-slate-50/70 align-top">
                      <td className="px-2.5 py-2 text-center font-semibold text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="px-2.5 py-2 space-y-1">
                        <input
                          type="text"
                          value={staf.nama}
                          onChange={e =>
                            updateBundle(prev => ({
                              ...prev,
                              stafTuList: prev.stafTuList.map(s =>
                                s.id === staf.id ? { ...s, nama: e.target.value.toUpperCase() } : s
                              )
                            }))
                          }
                          placeholder="NAMA LENGKAP"
                          className="w-full px-2 py-1 border border-slate-200 rounded font-semibold uppercase"
                        />
                        <div className="flex gap-1">
                          <input
                            type="text"
                            value={staf.gelar || ''}
                            onChange={e =>
                              updateBundle(prev => ({
                                ...prev,
                                stafTuList: prev.stafTuList.map(s =>
                                  s.id === staf.id ? { ...s, gelar: e.target.value } : s
                                )
                              }))
                            }
                            placeholder="Gelar"
                            className="w-20 px-2 py-1 border border-slate-200 rounded"
                          />
                          <input
                            type="text"
                            value={staf.nip}
                            onChange={e =>
                              updateBundle(prev => ({
                                ...prev,
                                stafTuList: prev.stafTuList.map(s =>
                                  s.id === staf.id ? { ...s, nip: e.target.value } : s
                                )
                              }))
                            }
                            placeholder="NIP / -"
                            className="flex-1 px-2 py-1 border border-slate-200 rounded"
                          />
                        </div>
                      </td>
                      <td className="px-2.5 py-2 space-y-1">
                        <input
                          type="text"
                          value={staf.jabatanTu}
                          onChange={e =>
                            updateBundle(prev => ({
                              ...prev,
                              stafTuList: prev.stafTuList.map(s =>
                                s.id === staf.id ? { ...s, jabatanTu: e.target.value } : s
                              )
                            }))
                          }
                          className="w-full px-2 py-1 border border-slate-200 rounded font-medium"
                        />
                        <input
                          type="text"
                          value={staf.statusKepegawaian}
                          onChange={e =>
                            updateBundle(prev => ({
                              ...prev,
                              stafTuList: prev.stafTuList.map(s =>
                                s.id === staf.id ? { ...s, statusKepegawaian: e.target.value } : s
                              )
                            }))
                          }
                          className="w-full px-2 py-1 border border-slate-200 rounded text-slate-600"
                        />
                      </td>
                      <td className="px-2.5 py-2">
                        <input
                          type="text"
                          value={staf.urusanUtama}
                          onChange={e =>
                            updateBundle(prev => ({
                              ...prev,
                              stafTuList: prev.stafTuList.map(s =>
                                s.id === staf.id ? { ...s, urusanUtama: e.target.value } : s
                              )
                            }))
                          }
                          className="w-full px-2 py-1 border border-slate-200 rounded"
                        />
                      </td>
                      <td className="px-2.5 py-2 space-y-1.5">
                        <textarea
                          rows={2}
                          value={staf.rincianTugas}
                          onChange={e =>
                            updateBundle(prev => ({
                              ...prev,
                              stafTuList: prev.stafTuList.map(s =>
                                s.id === staf.id ? { ...s, rincianTugas: e.target.value } : s
                              )
                            }))
                          }
                          className="w-full px-2 py-1 border border-slate-200 rounded"
                        />
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600">
                          <span className="tabular-nums">
                            {resolveStafTupoksiDetails(staf, idx).tupoksiSpesifikList.length} uraian
                            tupoksi spesifik
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedStafId(staf.id);
                              setActiveTab('tupoksi_bidang');
                              setTupoksiSubTab('staf_spesifik');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded transition-colors cursor-pointer"
                          >
                            <ListPlus className="w-3 h-3" />
                            Kelola Tupoksi Spesifik
                          </button>
                        </div>
                      </td>
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            updateBundle(prev => ({
                              ...prev,
                              stafTuList: prev.stafTuList.filter(s => s.id !== staf.id)
                            }))
                          }
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Hapus Staf"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Matriks Koordinasi Lintas Unit */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  2.2 Matriks Mekanisme Koordinasi Lintas Unit &amp; Instansi Pembina
                </h2>
                <p className="text-xs text-slate-500">
                  Alur koordinasi TU bersama Kepala Sekolah, para Wakasek, Komite, dan Cabang Dinas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const baru: ProgramKerjaTuKoordinasiItem = {
                    id: `koor-${Date.now()}`,
                    unsurTerkait: 'Unit / Unsur Terkait Baru',
                    mekanismeFrekuensi: 'Rapat Koordinasi Bulanan',
                    fokusKoordinasi: 'Sinkronisasi administrasi dan pelaporan kegiatan',
                    outputDokumen: 'Notulen & Laporan Pelaksanaan',
                    penanggungJawab: koordinatorDisplay
                  };
                  updateBundle(prev => ({
                    ...prev,
                    koordinasiList: [...prev.koordinasiList, baru]
                  }));
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Jalur Koordinasi
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-700">
                  <tr>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-center w-10">No</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-left min-w-[170px]">
                      Unsur Terkait
                    </th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-left min-w-[180px]">
                      Pola &amp; Frekuensi
                    </th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-left min-w-[240px]">
                      Fokus Koordinasi
                    </th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-left min-w-[190px]">
                      Output &amp; PJ
                    </th>
                    <th className="border-b border-slate-200 px-2 py-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bundle.koordinasiList.map((koor, idx) => (
                    <tr key={koor.id} className="hover:bg-slate-50/70 align-top">
                      <td className="px-2.5 py-2 text-center font-semibold text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="px-2.5 py-2">
                        <textarea
                          rows={2}
                          value={koor.unsurTerkait}
                          onChange={e =>
                            updateBundle(prev => ({
                              ...prev,
                              koordinasiList: prev.koordinasiList.map(k =>
                                k.id === koor.id ? { ...k, unsurTerkait: e.target.value } : k
                              )
                            }))
                          }
                          className="w-full px-2 py-1 border border-slate-200 rounded font-semibold"
                        />
                      </td>
                      <td className="px-2.5 py-2">
                        <textarea
                          rows={2}
                          value={koor.mekanismeFrekuensi}
                          onChange={e =>
                            updateBundle(prev => ({
                              ...prev,
                              koordinasiList: prev.koordinasiList.map(k =>
                                k.id === koor.id
                                  ? { ...k, mekanismeFrekuensi: e.target.value }
                                  : k
                              )
                            }))
                          }
                          className="w-full px-2 py-1 border border-slate-200 rounded"
                        />
                      </td>
                      <td className="px-2.5 py-2">
                        <textarea
                          rows={2}
                          value={koor.fokusKoordinasi}
                          onChange={e =>
                            updateBundle(prev => ({
                              ...prev,
                              koordinasiList: prev.koordinasiList.map(k =>
                                k.id === koor.id ? { ...k, fokusKoordinasi: e.target.value } : k
                              )
                            }))
                          }
                          className="w-full px-2 py-1 border border-slate-200 rounded"
                        />
                      </td>
                      <td className="px-2.5 py-2 space-y-1">
                        <input
                          type="text"
                          value={koor.outputDokumen}
                          onChange={e =>
                            updateBundle(prev => ({
                              ...prev,
                              koordinasiList: prev.koordinasiList.map(k =>
                                k.id === koor.id ? { ...k, outputDokumen: e.target.value } : k
                              )
                            }))
                          }
                          placeholder="Output Dokumen"
                          className="w-full px-2 py-1 border border-slate-200 rounded"
                        />
                        <input
                          type="text"
                          value={koor.penanggungJawab}
                          onChange={e =>
                            updateBundle(prev => ({
                              ...prev,
                              koordinasiList: prev.koordinasiList.map(k =>
                                k.id === koor.id ? { ...k, penanggungJawab: e.target.value } : k
                              )
                            }))
                          }
                          placeholder="Penanggung Jawab"
                          className="w-full px-2 py-1 border border-slate-200 rounded text-slate-700"
                        />
                      </td>
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            updateBundle(prev => ({
                              ...prev,
                              koordinasiList: prev.koordinasiList.filter(k => k.id !== koor.id)
                            }))
                          }
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Hapus Baris"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB 3: TUPOKSI BIDANG & DETAIL TUPOKSI SPESIFIK STAF TU */}
      {activeTab === 'tupoksi_bidang' && (() => {
        const currentTupoksi =
          bundle.tupoksiBidangList && bundle.tupoksiBidangList.length > 0
            ? bundle.tupoksiBidangList
            : DEFAULT_TUPOKSI_BIDANG_LIST;
        const patchTupoksi = (
          fn: (list: ProgramKerjaTuTupoksiBidangItem[]) => ProgramKerjaTuTupoksiBidangItem[]
        ) => {
          updateBundle(prev => {
            const base =
              prev.tupoksiBidangList && prev.tupoksiBidangList.length > 0
                ? prev.tupoksiBidangList
                : DEFAULT_TUPOKSI_BIDANG_LIST;
            return { ...prev, tupoksiBidangList: fn(base) };
          });
        };

        const filteredStafList = bundle.stafTuList.filter(staf => {
          const q = searchStafQuery.trim().toLowerCase();
          if (!q) return true;
          return (
            staf.nama.toLowerCase().includes(q) ||
            staf.jabatanTu.toLowerCase().includes(q) ||
            staf.urusanUtama.toLowerCase().includes(q)
          );
        });

        const selectedStafIndex = Math.max(
          0,
          bundle.stafTuList.findIndex(s => s.id === selectedStafId)
        );
        const activeStaf = bundle.stafTuList[selectedStafIndex] || bundle.stafTuList[0] || null;
        const activeResolved = activeStaf
          ? resolveStafTupoksiDetails(activeStaf, selectedStafIndex)
          : null;

        const patchActiveStaf = (
          updater: (
            staf: ProgramKerjaTuStafItem,
            resolved: ReturnType<typeof resolveStafTupoksiDetails>
          ) => Partial<ProgramKerjaTuStafItem>
        ) => {
          if (!activeStaf) return;
          updateBundle(prev => ({
            ...prev,
            stafTuList: prev.stafTuList.map((s, idx) => {
              if (s.id !== activeStaf.id) return s;
              const resolvedNow = resolveStafTupoksiDetails(s, idx);
              return {
                ...s,
                kodeJabatan: resolvedNow.kodeJabatan,
                atasanLangsung: resolvedNow.atasanLangsung,
                fungsiSpesifik: resolvedNow.fungsiSpesifik,
                tupoksiSpesifikList: resolvedNow.tupoksiSpesifikList,
                ...updater(s, resolvedNow)
              };
            })
          }));
        };

        const filteredTemplates = STAF_TUPOKSI_TEMPLATE_BANK.filter(tpl => {
          const q = searchTemplateQuery.trim().toLowerCase();
          if (!q) return true;
          return (
            tpl.namaTugas.toLowerCase().includes(q) ||
            tpl.kategoriPeran.toLowerCase().includes(q) ||
            tpl.bidangTerkait.toLowerCase().includes(q) ||
            tpl.uraianPelaksanaan.toLowerCase().includes(q)
          );
        });

        const totalSpesifikCount = bundle.stafTuList.reduce(
          (acc, s, i) => acc + resolveStafTupoksiDetails(s, i).tupoksiSpesifikList.length,
          0
        );

        return (
          <div className="no-print print:hidden space-y-4 text-xs">
            {/* Sub-Menu Switcher */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Sub-Menu Tupoksi Tata Usaha {profile.namaSekolah}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {currentTupoksi.length} Bidang Urusan · {bundle.stafTuList.length} Staf Tata Usaha
                  · {totalSpesifikCount} Uraian Tugas Spesifik Terdaftar
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
                <button
                  type="button"
                  onClick={() => setTupoksiSubTab('bidang')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    tupoksiSubTab === 'bidang'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Briefcase className="w-3.5 h-3.5" />
                  3A. Tupoksi Per Bidang ({currentTupoksi.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTupoksiSubTab('staf_spesifik')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    tupoksiSubTab === 'staf_spesifik'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  3B. Detail &amp; Tambah Tupoksi Spesifik Staf TU ({bundle.stafTuList.length})
                </button>
              </div>
            </div>

            {tupoksiSubTab === 'bidang' && (
              <div className="space-y-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Laporan Tupoksi Pekerjaan Masing-Masing Bidang Tata Usaha (
                      {currentTupoksi.length} Bidang)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Rincian Tugas Pokok, Fungsi, Uraian Pekerjaan Harian/Berkala, dan Hasil Kerja
                      per Bidang untuk Bab III Laporan Proker TU {bundle.tahun}.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const synced = buildTupoksiBidangSyncedWithStaf(bundle.stafTuList);
                        updateBundle(prev => ({ ...prev, tupoksiBidangList: synced }));
                        showToast(
                          'info',
                          'Penanggung jawab Tupoksi disinkronkan dengan data Staf TU.'
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Sinkron PJ Staf TU
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSyncFromTupoksi('all')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 rounded-lg cursor-pointer"
                    >
                      <CheckSquare className="w-3.5 h-3.5 text-amber-700" />
                      Terapkan ke Proker {bundle.tahun}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const baru: ProgramKerjaTuTupoksiBidangItem = {
                          id: `tupoksi-${Date.now()}`,
                          kodeBidang: `TU-0${currentTupoksi.length + 1}`,
                          namaBidang: 'Bidang Pekerjaan Baru',
                          penanggungJawab: koordinatorDisplay,
                          tugasPokok: 'Melaksanakan pelayanan administrasi sesuai bidang kerja.',
                          fungsiList: [
                            'Perencanaan dan pelaksanaan layanan administrasi bidang terkait.'
                          ],
                          rincianUraianPekerjaan: [
                            'Menjalankan tugas operasional harian dan melaporkan capaian secara berkala.'
                          ],
                          hasilKerjaDokumen: 'Laporan Pelaksanaan dan Arsip Dokumen Bidang'
                        };
                        patchTupoksi(list => [...list, baru]);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Bidang Tupoksi
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePrint('tupoksi_bidang')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Cetak Laporan Tupoksi
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  {currentTupoksi.map((tp, idx) => (
                    <div
                      key={tp.id}
                      className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2.5">
                        <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div>
                            <label className="block font-semibold text-slate-600 mb-0.5">
                              Kode ({idx + 1})
                            </label>
                            <input
                              type="text"
                              value={tp.kodeBidang}
                              onChange={e =>
                                patchTupoksi(list =>
                                  list.map(x =>
                                    x.id === tp.id ? { ...x, kodeBidang: e.target.value } : x
                                  )
                                )
                              }
                              className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-bold"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block font-semibold text-slate-600 mb-0.5">
                              Nama Bidang
                            </label>
                            <input
                              type="text"
                              value={tp.namaBidang}
                              onChange={e =>
                                patchTupoksi(list =>
                                  list.map(x =>
                                    x.id === tp.id ? { ...x, namaBidang: e.target.value } : x
                                  )
                                )
                              }
                              className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-bold"
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => patchTupoksi(list => list.filter(x => x.id !== tp.id))}
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer mt-4"
                          title="Hapus Bidang Tupoksi"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Penanggung Jawab Bidang
                        </label>
                        <input
                          type="text"
                          value={tp.penanggungJawab}
                          onChange={e =>
                            patchTupoksi(list =>
                              list.map(x =>
                                x.id === tp.id ? { ...x, penanggungJawab: e.target.value } : x
                              )
                            )
                          }
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-medium"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Tugas Pokok
                        </label>
                        <textarea
                          rows={2}
                          value={tp.tugasPokok}
                          onChange={e =>
                            patchTupoksi(list =>
                              list.map(x =>
                                x.id === tp.id ? { ...x, tugasPokok: e.target.value } : x
                              )
                            )
                          }
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Fungsi Bidang (1 baris = 1 poin)
                          </label>
                          <textarea
                            rows={4}
                            value={arrayToLines(tp.fungsiList)}
                            onChange={e =>
                              patchTupoksi(list =>
                                list.map(x =>
                                  x.id === tp.id
                                    ? { ...x, fungsiList: linesToArray(e.target.value) }
                                    : x
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Rincian Pekerjaan (1 baris = 1 poin)
                          </label>
                          <textarea
                            rows={4}
                            value={arrayToLines(tp.rincianUraianPekerjaan)}
                            onChange={e =>
                              patchTupoksi(list =>
                                list.map(x =>
                                  x.id === tp.id
                                    ? {
                                        ...x,
                                        rincianUraianPekerjaan: linesToArray(e.target.value)
                                      }
                                    : x
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Hasil Kerja / Dokumen Output
                        </label>
                        <input
                          type="text"
                          value={tp.hasilKerjaDokumen}
                          onChange={e =>
                            patchTupoksi(list =>
                              list.map(x =>
                                x.id === tp.id ? { ...x, hasilKerjaDokumen: e.target.value } : x
                              )
                            )
                          }
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tupoksiSubTab === 'staf_spesifik' && (
              <div className="space-y-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Detail &amp; Penambahan Uraian Tupoksi Spesifik Staf Tata Usaha
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Kelola uraian tugas pokok, fungsi spesifik, frekuensi pelaksanaan, indikator
                      mutu, serta bukti output dokumen per individu staf TU {profile.namaSekolah}.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        updateBundle(prev => ({
                          ...prev,
                          stafTuList: prev.stafTuList.map((s, idx) => {
                            const res = resolveStafTupoksiDetails(s, idx);
                            return {
                              ...s,
                              kodeJabatan: res.kodeJabatan,
                              atasanLangsung: res.atasanLangsung,
                              fungsiSpesifik: res.fungsiSpesifik,
                              tupoksiSpesifikList: res.tupoksiSpesifikList
                            };
                          })
                        }));
                        showToast(
                          'success',
                          'Seluruh staf TU dipastikan memiliki rincian tupoksi spesifik sesuai jabatannya.'
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Lengkapi Default Semua Staf
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePrint('tupoksi_staf')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Cetak Tupoksi Staf TU
                    </button>
                  </div>
                </div>

                {bundle.stafTuList.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
                    <p className="text-sm font-semibold text-slate-800">
                      Daftar Staf Tata Usaha Masih Kosong
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Tambahkan atau sinkronkan staf pada tab 2. Koordinasi &amp; Staf TU terlebih
                      dahulu.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('koordinasi_staf')}
                      className="mt-3 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Buka Daftar Staf TU
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                    {/* Left Panel: Daftar Staf TU */}
                    <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                        <span className="font-bold text-slate-900">
                          Daftar Staf TU ({filteredStafList.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveTab('koordinasi_staf')}
                          className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                        >
                          Edit Susunan Staf
                        </button>
                      </div>

                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchStafQuery}
                          onChange={e => setSearchStafQuery(e.target.value)}
                          placeholder="Cari nama atau jabatan staf..."
                          className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                        />
                      </div>

                      <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto border border-slate-200 rounded-lg">
                        {filteredStafList.map(staf => {
                          const realIdx = bundle.stafTuList.findIndex(x => x.id === staf.id);
                          const res = resolveStafTupoksiDetails(staf, Math.max(0, realIdx));
                          const isSelected = activeStaf?.id === staf.id;
                          return (
                            <button
                              key={staf.id}
                              type="button"
                              onClick={() => {
                                setSelectedStafId(staf.id);
                                setShowNewTupoksiForm(false);
                              }}
                              className={`w-full text-left px-3 py-2.5 transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-blue-50 text-slate-900'
                                  : 'bg-white hover:bg-slate-50 text-slate-700'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="font-bold uppercase text-xs leading-snug">
                                  {formatNamaGelarTu(staf.nama, staf.gelar)}
                                </div>
                                <span className="font-mono text-[10px] text-slate-500 shrink-0 tabular-nums">
                                  {res.kodeJabatan}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-600 mt-0.5">
                                {staf.jabatanTu}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                                {res.fungsiSpesifik.length} fungsi ·{' '}
                                <strong className={isSelected ? 'text-blue-700' : 'text-slate-700'}>
                                  {res.tupoksiSpesifikList.length} uraian tupoksi
                                </strong>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Right Panel: Detail & Form Penambahan Tupoksi Spesifik Staf */}
                    {activeStaf && activeResolved && (
                      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
                        {/* Identitas Jabatan Staf */}
                        <div className="border-b border-slate-200 pb-4 space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="text-[11px] text-slate-500 font-medium tabular-nums">
                                {activeResolved.kodeJabatan} · NIP. {activeStaf.nip || '-'} ·{' '}
                                {activeStaf.statusKepegawaian}
                              </p>
                              <h3 className="text-base font-bold text-slate-900 uppercase mt-0.5">
                                {formatNamaGelarTu(activeStaf.nama, activeStaf.gelar)}
                              </h3>
                              <p className="text-xs text-slate-600 mt-0.5">
                                {activeStaf.jabatanTu} · {activeStaf.urusanUtama}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  const isKoord = activeStaf.nama
                                    .toUpperCase()
                                    .includes('DWI WAHYU BUDIONO');
                                  const fresh = buildDefaultStafTupoksiDetails(
                                    activeStaf.jabatanTu,
                                    activeStaf.urusanUtama,
                                    isKoord,
                                    selectedStafIndex
                                  );
                                  patchActiveStaf(() => ({
                                    kodeJabatan: fresh.kodeJabatan,
                                    atasanLangsung: fresh.atasanLangsung,
                                    fungsiSpesifik: fresh.fungsiSpesifik,
                                    tupoksiSpesifikList: fresh.tupoksiSpesifikList
                                  }));
                                  showToast(
                                    'info',
                                    `Tupoksi spesifik ${formatNamaGelarTu(
                                      activeStaf.nama,
                                      activeStaf.gelar
                                    )} dimuat ulang sesuai jabatannya.`
                                  );
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700 cursor-pointer"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                Muat Default Jabatan
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const summaryText = activeResolved.tupoksiSpesifikList
                                    .map((t, i) => `${i + 1}) ${t.namaTugas} (${t.frekuensi})`)
                                    .join('; ');
                                  patchActiveStaf(() => ({ rincianTugas: summaryText }));
                                  showToast(
                                    'success',
                                    'Ringkasan uraian tupoksi spesifik disinkronkan ke tabel Bab II.'
                                  );
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700 cursor-pointer"
                              >
                                Sinkron Ringkasan Bab II
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Kode Jabatan Staf
                              </label>
                              <input
                                type="text"
                                value={activeResolved.kodeJabatan}
                                onChange={e =>
                                  patchActiveStaf(() => ({ kodeJabatan: e.target.value }))
                                }
                                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono font-semibold"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Atasan Langsung
                              </label>
                              <input
                                type="text"
                                value={activeResolved.atasanLangsung}
                                onChange={e =>
                                  patchActiveStaf(() => ({ atasanLangsung: e.target.value }))
                                }
                                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Bidang Urusan Utama
                              </label>
                              <input
                                type="text"
                                value={activeStaf.urusanUtama}
                                onChange={e =>
                                  patchActiveStaf(() => ({ urusanUtama: e.target.value }))
                                }
                                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Fungsi Spesifik Staf Ini (1 baris = 1 poin fungsi)
                            </label>
                            <textarea
                              rows={3}
                              value={arrayToLines(activeResolved.fungsiSpesifik)}
                              onChange={e =>
                                patchActiveStaf(() => ({
                                  fungsiSpesifik: linesToArray(e.target.value)
                                }))
                              }
                              placeholder="Tuliskan fungsi spesifik jabatan staf Tata Usaha (satu poin per baris)..."
                              className="w-full px-3 py-2 border border-slate-200 rounded-lg leading-relaxed"
                            />
                          </div>
                        </div>

                        {/* Action Bar: Tambah Uraian Tupoksi Baru + Bank Template + Filter Frekuensi */}
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="text-sm font-bold text-slate-900 tabular-nums">
                              Daftar Uraian Tugas Pokok Spesifik (
                              {activeResolved.tupoksiSpesifikList.length} Butir)
                            </h4>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setShowTemplateBank(prev => !prev);
                                  setShowNewTupoksiForm(false);
                                }}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border rounded-lg transition-colors cursor-pointer ${
                                  showTemplateBank
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <BookOpen className="w-3.5 h-3.5" />
                                Bank Template TU SMAN 9
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setShowNewTupoksiForm(prev => !prev);
                                  setShowTemplateBank(false);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Tambah Uraian Tupoksi Baru
                              </button>
                            </div>
                          </div>

                          {/* Filter Frekuensi */}
                          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                            {(['all', ...FREKUENSI_TUPOKSI_OPTIONS] as const).map(freq => (
                              <button
                                key={freq}
                                type="button"
                                onClick={() => setFilterStafFrekuensi(freq)}
                                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                                  filterStafFrekuensi === freq
                                    ? 'bg-white text-slate-900 shadow-2xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {freq === 'all' ? 'Semua Periode' : freq}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* FORM DETAIL PENAMBAHAN TUPOKSI BARU */}
                        {showNewTupoksiForm && (
                          <div className="border border-blue-200 bg-blue-50/40 rounded-xl p-4 space-y-3">
                            <div className="flex items-center justify-between border-b border-blue-200/70 pb-2">
                              <span className="font-bold text-slate-900">
                                Tambah Uraian Tupoksi Baru untuk{' '}
                                {formatNamaGelarTu(activeStaf.nama, activeStaf.gelar)}
                              </span>
                              <button
                                type="button"
                                onClick={() => setShowNewTupoksiForm(false)}
                                className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                              >
                                Tutup
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div className="sm:col-span-2">
                                <label className="block font-semibold text-slate-700 mb-1">
                                  Nama / Judul Uraian Tugas Pokok Spesifik
                                </label>
                                <input
                                  type="text"
                                  value={draftNewTupoksi.namaTugas}
                                  onChange={e =>
                                    setDraftNewTupoksi(prev => ({
                                      ...prev,
                                      namaTugas: e.target.value
                                    }))
                                  }
                                  placeholder="Contoh: Pengelolaan Verifikasi Berkas Kenaikan Gaji Berkala (KGB)"
                                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-medium"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold text-slate-700 mb-1">
                                  Frekuensi Pelaksanaan
                                </label>
                                <select
                                  value={draftNewTupoksi.frekuensi}
                                  onChange={e =>
                                    setDraftNewTupoksi(prev => ({
                                      ...prev,
                                      frekuensi: e.target
                                        .value as ProgramKerjaTuStafTupoksiFrekuensi
                                    }))
                                  }
                                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                                >
                                  {FREKUENSI_TUPOKSI_OPTIONS.map(f => (
                                    <option key={f} value={f}>
                                      {f}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block font-semibold text-slate-700 mb-1">
                                  Bidang Urusan Terkait
                                </label>
                                <select
                                  value={draftNewTupoksi.bidangTerkait}
                                  onChange={e =>
                                    setDraftNewTupoksi(prev => ({
                                      ...prev,
                                      bidangTerkait: e.target.value
                                    }))
                                  }
                                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                                >
                                  {URUSAN_TU_LABELS.map(lbl => (
                                    <option key={lbl} value={lbl}>
                                      {lbl}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="sm:col-span-2">
                                <label className="block font-semibold text-slate-700 mb-1">
                                  Prosedur / Langkah Pelaksanaan Spesifik
                                </label>
                                <textarea
                                  rows={3}
                                  value={draftNewTupoksi.uraianPelaksanaan}
                                  onChange={e =>
                                    setDraftNewTupoksi(prev => ({
                                      ...prev,
                                      uraianPelaksanaan: e.target.value
                                    }))
                                  }
                                  placeholder="Jelaskan langkah kerja operasional spesifik yang dilakukan staf..."
                                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold text-slate-700 mb-1">
                                  Indikator Kinerja / Standar Mutu
                                </label>
                                <input
                                  type="text"
                                  value={draftNewTupoksi.indikatorKinerja}
                                  onChange={e =>
                                    setDraftNewTupoksi(prev => ({
                                      ...prev,
                                      indikatorKinerja: e.target.value
                                    }))
                                  }
                                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold text-slate-700 mb-1">
                                  Target Waktu Penyelesaian
                                </label>
                                <input
                                  type="text"
                                  value={draftNewTupoksi.targetWaktu}
                                  onChange={e =>
                                    setDraftNewTupoksi(prev => ({
                                      ...prev,
                                      targetWaktu: e.target.value
                                    }))
                                  }
                                  placeholder="Misal: H-7 sebelum jatuh tempo / Maks 1x24 jam"
                                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className="block font-semibold text-slate-700 mb-1">
                                  Output Dokumen / Bukti Fisik
                                </label>
                                <input
                                  type="text"
                                  value={draftNewTupoksi.outputDokumen}
                                  onChange={e =>
                                    setDraftNewTupoksi(prev => ({
                                      ...prev,
                                      outputDokumen: e.target.value
                                    }))
                                  }
                                  placeholder="Contoh: Surat Usul KGB, Daftar Kontrol Jatuh Tempo & Arsip PDF"
                                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                                />
                              </div>
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setShowNewTupoksiForm(false)}
                                className="px-3 py-1.5 text-xs font-semibold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-lg cursor-pointer"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!draftNewTupoksi.namaTugas.trim()) {
                                    showToast(
                                      'error',
                                      'Judul uraian tugas pokok spesifik wajib diisi.'
                                    );
                                    return;
                                  }
                                  const newItem: ProgramKerjaTuStafTupoksiDetailItem = {
                                    id: `tup-custom-${Date.now()}`,
                                    namaTugas: draftNewTupoksi.namaTugas.trim(),
                                    frekuensi: draftNewTupoksi.frekuensi,
                                    bidangTerkait: draftNewTupoksi.bidangTerkait,
                                    targetWaktu: draftNewTupoksi.targetWaktu.trim(),
                                    uraianPelaksanaan:
                                      draftNewTupoksi.uraianPelaksanaan.trim() ||
                                      'Melaksanakan tugas sesuai petunjuk teknis dan arahan Koordinator Tata Usaha.',
                                    indikatorKinerja:
                                      draftNewTupoksi.indikatorKinerja.trim() ||
                                      'Terlaksana tepat waktu dan terdokumentasi rapi.',
                                    outputDokumen:
                                      draftNewTupoksi.outputDokumen.trim() ||
                                      'Laporan Pelaksanaan & Arsip Dokumen Resmi'
                                  };
                                  patchActiveStaf((_, resolvedNow) => ({
                                    tupoksiSpesifikList: [
                                      ...resolvedNow.tupoksiSpesifikList,
                                      newItem
                                    ]
                                  }));
                                  setDraftNewTupoksi({
                                    namaTugas: '',
                                    frekuensi: 'Harian',
                                    bidangTerkait: URUSAN_TU_LABELS[0],
                                    targetWaktu: 'Setiap hari kerja sesuai jam layanan',
                                    uraianPelaksanaan: '',
                                    indikatorKinerja:
                                      'Terlaksana tepat waktu sesuai SOP Tata Usaha SMAN 9 Surabaya',
                                    outputDokumen: ''
                                  });
                                  setShowNewTupoksiForm(false);
                                  setFilterStafFrekuensi('all');
                                  showToast(
                                    'success',
                                    `Uraian tupoksi "${newItem.namaTugas}" berhasil ditambahkan.`
                                  );
                                }}
                                className="px-3.5 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer"
                              >
                                Simpan ke Daftar Tupoksi Staf
                              </button>
                            </div>
                          </div>
                        )}

                        {/* BANK TEMPLATE TUPOKSI STAF TU SMAN 9 SURABAYA */}
                        {showTemplateBank && (
                          <div className="border border-slate-200 bg-slate-50 rounded-xl p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                              <div>
                                <span className="font-bold text-slate-900">
                                  Bank Template Tupoksi Spesifik Staf TU SMAN 9 Surabaya
                                </span>
                                <p className="text-[11px] text-slate-500">
                                  Klik Tambahkan untuk menyisipkan butir tugas standar ke daftar
                                  tupoksi {formatNamaGelarTu(activeStaf.nama, activeStaf.gelar)}.
                                </p>
                              </div>
                              <div className="relative">
                                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                <input
                                  type="text"
                                  value={searchTemplateQuery}
                                  onChange={e => setSearchTemplateQuery(e.target.value)}
                                  placeholder="Filter template tupoksi..."
                                  className="pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs w-52"
                                />
                              </div>
                            </div>

                            <div className="divide-y divide-slate-200 max-h-72 overflow-y-auto bg-white border border-slate-200 rounded-lg">
                              {filteredTemplates.map(tpl => (
                                <div
                                  key={tpl.id}
                                  className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                >
                                  <div className="space-y-0.5">
                                    <div className="text-[11px] text-slate-500">
                                      {tpl.kategoriPeran} · {tpl.frekuensi} · {tpl.bidangTerkait}
                                    </div>
                                    <div className="font-bold text-slate-900 text-xs">
                                      {tpl.namaTugas}
                                    </div>
                                    <div className="text-[11px] text-slate-600">
                                      {tpl.uraianPelaksanaan}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const copied: ProgramKerjaTuStafTupoksiDetailItem = {
                                        id: `tup-tpl-${Date.now()}-${Math.random()
                                          .toString(36)
                                          .slice(2, 6)}`,
                                        bidangTerkait: tpl.bidangTerkait,
                                        namaTugas: tpl.namaTugas,
                                        frekuensi: tpl.frekuensi,
                                        uraianPelaksanaan: tpl.uraianPelaksanaan,
                                        indikatorKinerja: tpl.indikatorKinerja,
                                        outputDokumen: tpl.outputDokumen,
                                        targetWaktu: tpl.targetWaktu
                                      };
                                      patchActiveStaf((_, resolvedNow) => ({
                                        tupoksiSpesifikList: [
                                          ...resolvedNow.tupoksiSpesifikList,
                                          copied
                                        ]
                                      }));
                                      showToast(
                                        'success',
                                        `Template "${tpl.namaTugas}" ditambahkan.`
                                      );
                                    }}
                                    className="px-2.5 py-1.5 text-[11px] font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg shrink-0 cursor-pointer"
                                  >
                                    + Tambahkan
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* DAFTAR URAIAN TUPOKSI SPESIFIK YANG SUDAH ADA */}
                        <div className="space-y-3">
                          {activeResolved.tupoksiSpesifikList
                            .map((item, rawIdx) => ({ item, rawIdx }))
                            .filter(({ item }) =>
                              filterStafFrekuensi === 'all'
                                ? true
                                : item.frekuensi === filterStafFrekuensi
                            )
                            .map(({ item, rawIdx }, visibleIdx) => (
                              <div
                                key={item.id}
                                className="border border-slate-200 rounded-xl p-4 space-y-2.5 bg-white"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                                  <div className="text-[11px] text-slate-500 font-medium tabular-nums">
                                    Uraian #{visibleIdx + 1} · {item.frekuensi} ·{' '}
                                    {item.bidangTerkait}
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={rawIdx === 0}
                                      onClick={() => {
                                        patchActiveStaf((_, resolvedNow) => {
                                          const arr = [...resolvedNow.tupoksiSpesifikList];
                                          if (rawIdx <= 0) return {};
                                          const tmp = arr[rawIdx - 1];
                                          arr[rawIdx - 1] = arr[rawIdx];
                                          arr[rawIdx] = tmp;
                                          return { tupoksiSpesifikList: arr };
                                        });
                                      }}
                                      className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                                      title="Naikkan urutan"
                                    >
                                      <ArrowUp className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={
                                        rawIdx >= activeResolved.tupoksiSpesifikList.length - 1
                                      }
                                      onClick={() => {
                                        patchActiveStaf((_, resolvedNow) => {
                                          const arr = [...resolvedNow.tupoksiSpesifikList];
                                          if (rawIdx >= arr.length - 1) return {};
                                          const tmp = arr[rawIdx + 1];
                                          arr[rawIdx + 1] = arr[rawIdx];
                                          arr[rawIdx] = tmp;
                                          return { tupoksiSpesifikList: arr };
                                        });
                                      }}
                                      className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                                      title="Turunkan urutan"
                                    >
                                      <ArrowDown className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        patchActiveStaf((_, resolvedNow) => ({
                                          tupoksiSpesifikList:
                                            resolvedNow.tupoksiSpesifikList.filter(
                                              x => x.id !== item.id
                                            )
                                        }));
                                      }}
                                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                      title="Hapus uraian tupoksi"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                                  <div className="sm:col-span-6">
                                    <label className="block font-semibold text-slate-600 mb-0.5">
                                      Nama Tugas Pokok Spesifik
                                    </label>
                                    <input
                                      type="text"
                                      value={item.namaTugas}
                                      onChange={e =>
                                        patchActiveStaf((_, resolvedNow) => ({
                                          tupoksiSpesifikList: resolvedNow.tupoksiSpesifikList.map(
                                            x =>
                                              x.id === item.id
                                                ? { ...x, namaTugas: e.target.value }
                                                : x
                                          )
                                        }))
                                      }
                                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-bold"
                                    />
                                  </div>
                                  <div className="sm:col-span-3">
                                    <label className="block font-semibold text-slate-600 mb-0.5">
                                      Frekuensi
                                    </label>
                                    <select
                                      value={item.frekuensi}
                                      onChange={e =>
                                        patchActiveStaf((_, resolvedNow) => ({
                                          tupoksiSpesifikList: resolvedNow.tupoksiSpesifikList.map(
                                            x =>
                                              x.id === item.id
                                                ? {
                                                    ...x,
                                                    frekuensi: e.target
                                                      .value as ProgramKerjaTuStafTupoksiFrekuensi
                                                  }
                                                : x
                                          )
                                        }))
                                      }
                                      className="w-full px-2 py-1.5 border border-slate-200 rounded-lg"
                                    >
                                      {FREKUENSI_TUPOKSI_OPTIONS.map(f => (
                                        <option key={f} value={f}>
                                          {f}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <div className="sm:col-span-3">
                                    <label className="block font-semibold text-slate-600 mb-0.5">
                                      Bidang Terkait
                                    </label>
                                    <select
                                      value={item.bidangTerkait}
                                      onChange={e =>
                                        patchActiveStaf((_, resolvedNow) => ({
                                          tupoksiSpesifikList: resolvedNow.tupoksiSpesifikList.map(
                                            x =>
                                              x.id === item.id
                                                ? { ...x, bidangTerkait: e.target.value }
                                                : x
                                          )
                                        }))
                                      }
                                      className="w-full px-2 py-1.5 border border-slate-200 rounded-lg"
                                    >
                                      {URUSAN_TU_LABELS.map(lbl => (
                                        <option key={lbl} value={lbl}>
                                          {lbl}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                </div>

                                <div>
                                  <label className="block font-semibold text-slate-600 mb-0.5">
                                    Prosedur / Langkah Pelaksanaan
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={item.uraianPelaksanaan}
                                    onChange={e =>
                                      patchActiveStaf((_, resolvedNow) => ({
                                        tupoksiSpesifikList: resolvedNow.tupoksiSpesifikList.map(
                                          x =>
                                            x.id === item.id
                                              ? { ...x, uraianPelaksanaan: e.target.value }
                                              : x
                                        )
                                      }))
                                    }
                                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                                  />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                  <div>
                                    <label className="block font-semibold text-slate-600 mb-0.5">
                                      Indikator Mutu
                                    </label>
                                    <input
                                      type="text"
                                      value={item.indikatorKinerja}
                                      onChange={e =>
                                        patchActiveStaf((_, resolvedNow) => ({
                                          tupoksiSpesifikList: resolvedNow.tupoksiSpesifikList.map(
                                            x =>
                                              x.id === item.id
                                                ? { ...x, indikatorKinerja: e.target.value }
                                                : x
                                          )
                                        }))
                                      }
                                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                                    />
                                  </div>
                                  <div>
                                    <label className="block font-semibold text-slate-600 mb-0.5">
                                      Target Waktu
                                    </label>
                                    <input
                                      type="text"
                                      value={item.targetWaktu || ''}
                                      onChange={e =>
                                        patchActiveStaf((_, resolvedNow) => ({
                                          tupoksiSpesifikList: resolvedNow.tupoksiSpesifikList.map(
                                            x =>
                                              x.id === item.id
                                                ? { ...x, targetWaktu: e.target.value }
                                                : x
                                          )
                                        }))
                                      }
                                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                                    />
                                  </div>
                                  <div>
                                    <label className="block font-semibold text-slate-600 mb-0.5">
                                      Output Dokumen
                                    </label>
                                    <input
                                      type="text"
                                      value={item.outputDokumen}
                                      onChange={e =>
                                        patchActiveStaf((_, resolvedNow) => ({
                                          tupoksiSpesifikList: resolvedNow.tupoksiSpesifikList.map(
                                            x =>
                                              x.id === item.id
                                                ? { ...x, outputDokumen: e.target.value }
                                                : x
                                          )
                                        }))
                                      }
                                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-medium"
                                    />
                                  </div>
                                </div>
                              </div>
                            ))}

                          {activeResolved.tupoksiSpesifikList.filter(item =>
                            filterStafFrekuensi === 'all'
                              ? true
                              : item.frekuensi === filterStafFrekuensi
                          ).length === 0 && (
                            <div className="border border-dashed border-slate-300 rounded-xl p-6 text-center text-slate-500">
                              Belum ada uraian tupoksi pada filter periode{' '}
                              <strong>
                                {filterStafFrekuensi === 'all' ? 'ini' : filterStafFrekuensi}
                              </strong>
                              . Klik <strong>Tambah Uraian Tupoksi Baru</strong> atau pilih dari{' '}
                              <strong>Bank Template TU SMAN 9</strong>.
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB 4: RAPAT AWAL PERMULAAN TAHUN 2026 */}
      {activeTab === 'rapat_awal' && (
        <div className="no-print print:hidden space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Berita Acara &amp; Notulen Rapat Awal Permulaan Tahun {bundle.tahun}
                </h2>
                <p className="text-xs text-slate-500">
                  Dokumentasi rapat pembukaan tahun kerja: undangan, susunan acara, pembahasan,
                  keputusan rapat, dan daftar hadir peserta.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handlePrint('rapat_awal')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Notulen Rapat Awal
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nomor Undangan</label>
                <input
                  type="text"
                  value={bundle.rapatAwal.nomorUndangan}
                  onChange={e =>
                    updateBundle(prev => ({
                      ...prev,
                      rapatAwal: { ...prev.rapatAwal, nomorUndangan: e.target.value }
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tanggal Rapat</label>
                <input
                  type="date"
                  value={bundle.rapatAwal.tanggalRapat}
                  onChange={e =>
                    updateBundle(prev => ({
                      ...prev,
                      rapatAwal: { ...prev.rapatAwal, tanggalRapat: e.target.value }
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Jam Mulai – Selesai
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={bundle.rapatAwal.waktuMulai}
                    onChange={e =>
                      updateBundle(prev => ({
                        ...prev,
                        rapatAwal: { ...prev.rapatAwal, waktuMulai: e.target.value }
                      }))
                    }
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg"
                  />
                  <span>–</span>
                  <input
                    type="text"
                    value={bundle.rapatAwal.waktuSelesai}
                    onChange={e =>
                      updateBundle(prev => ({
                        ...prev,
                        rapatAwal: { ...prev.rapatAwal, waktuSelesai: e.target.value }
                      }))
                    }
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tempat Rapat</label>
                <input
                  type="text"
                  value={bundle.rapatAwal.tempat}
                  onChange={e =>
                    updateBundle(prev => ({
                      ...prev,
                      rapatAwal: { ...prev.rapatAwal, tempat: e.target.value }
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Pimpinan Rapat</label>
                <input
                  type="text"
                  value={bundle.rapatAwal.pimpinanRapat}
                  onChange={e =>
                    updateBundle(prev => ({
                      ...prev,
                      rapatAwal: { ...prev.rapatAwal, pimpinanRapat: e.target.value }
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-semibold"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notulis</label>
                <input
                  type="text"
                  value={bundle.rapatAwal.notulis}
                  onChange={e =>
                    updateBundle(prev => ({
                      ...prev,
                      rapatAwal: { ...prev.rapatAwal, notulis: e.target.value }
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Agenda Pokok</label>
                <input
                  type="text"
                  value={bundle.rapatAwal.agendaPokok}
                  onChange={e =>
                    updateBundle(prev => ({
                      ...prev,
                      rapatAwal: { ...prev.rapatAwal, agendaPokok: e.target.value }
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            {/* Susunan Acara */}
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-800">3.1 Susunan Acara</h3>
                <button
                  type="button"
                  onClick={() => {
                    const ac: ProgramKerjaTuRapatAgendaItem = {
                      id: `ac-${Date.now()}`,
                      waktu: '11.30 – 12.00 WIB',
                      acara: 'Sesi Tambahan',
                      penyaji: koordinatorDisplay
                    };
                    updateBundle(prev => ({
                      ...prev,
                      rapatAwal: {
                        ...prev.rapatAwal,
                        susunanAcara: [...prev.rapatAwal.susunanAcara, ac]
                      }
                    }));
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Acara
                </button>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-2.5 py-2 text-left w-40">Waktu</th>
                      <th className="px-2.5 py-2 text-left">Uraian Acara</th>
                      <th className="px-2.5 py-2 text-left w-60">Penyaji</th>
                      <th className="px-2 py-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bundle.rapatAwal.susunanAcara.map(ac => (
                      <tr key={ac.id}>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={ac.waktu}
                            onChange={e =>
                              updateBundle(prev => ({
                                ...prev,
                                rapatAwal: {
                                  ...prev.rapatAwal,
                                  susunanAcara: prev.rapatAwal.susunanAcara.map(x =>
                                    x.id === ac.id ? { ...x, waktu: e.target.value } : x
                                  )
                                }
                              }))
                            }
                            className="w-full px-2 py-1 border border-slate-200 rounded"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={ac.acara}
                            onChange={e =>
                              updateBundle(prev => ({
                                ...prev,
                                rapatAwal: {
                                  ...prev.rapatAwal,
                                  susunanAcara: prev.rapatAwal.susunanAcara.map(x =>
                                    x.id === ac.id ? { ...x, acara: e.target.value } : x
                                  )
                                }
                              }))
                            }
                            className="w-full px-2 py-1 border border-slate-200 rounded"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={ac.penyaji}
                            onChange={e =>
                              updateBundle(prev => ({
                                ...prev,
                                rapatAwal: {
                                  ...prev.rapatAwal,
                                  susunanAcara: prev.rapatAwal.susunanAcara.map(x =>
                                    x.id === ac.id ? { ...x, penyaji: e.target.value } : x
                                  )
                                }
                              }))
                            }
                            className="w-full px-2 py-1 border border-slate-200 rounded"
                          />
                        </td>
                        <td className="px-2 py-1.5 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              updateBundle(prev => ({
                                ...prev,
                                rapatAwal: {
                                  ...prev.rapatAwal,
                                  susunanAcara: prev.rapatAwal.susunanAcara.filter(
                                    x => x.id !== ac.id
                                  )
                                }
                              }))
                            }
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Pokok Bahasan, Keputusan, Tindak Lanjut */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Pokok-Pokok Bahasan (1 baris = 1 poin)
                </label>
                <textarea
                  rows={5}
                  value={arrayToLines(bundle.rapatAwal.pokokBahasan)}
                  onChange={e =>
                    updateBundle(prev => ({
                      ...prev,
                      rapatAwal: {
                        ...prev.rapatAwal,
                        pokokBahasan: linesToArray(e.target.value)
                      }
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Keputusan Rapat (1 baris = 1 poin)
                </label>
                <textarea
                  rows={5}
                  value={arrayToLines(bundle.rapatAwal.keputusanRapat)}
                  onChange={e =>
                    updateBundle(prev => ({
                      ...prev,
                      rapatAwal: {
                        ...prev.rapatAwal,
                        keputusanRapat: linesToArray(e.target.value)
                      }
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tindak Lanjut Awal (1 baris = 1 poin)
                </label>
                <textarea
                  rows={5}
                  value={arrayToLines(bundle.rapatAwal.tindakLanjut)}
                  onChange={e =>
                    updateBundle(prev => ({
                      ...prev,
                      rapatAwal: {
                        ...prev.rapatAwal,
                        tindakLanjut: linesToArray(e.target.value)
                      }
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            {/* Daftar Hadir Peserta */}
            <div className="space-y-2 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-slate-800">
                  3.4 Daftar Hadir Peserta ({bundle.rapatAwal.pesertaList.filter(p => p.hadir).length}
                  /{bundle.rapatAwal.pesertaList.length} Hadir)
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value=""
                    onChange={e => {
                      const pickedId = e.target.value;
                      if (!pickedId) return;
                      const g = guruList.find(x => x.id === pickedId);
                      const t = tendikList.find(x => x.id === pickedId);
                      const person = g || t;
                      if (!person) return;
                      const baru: ProgramKerjaTuRapatPeserta = {
                        id: `peserta-add-${Date.now()}`,
                        nama: formatNamaGelarTu(person.nama, person.gelar),
                        jabatan: person.jabatan || (g ? 'Guru / Wakasek' : 'Staf TU'),
                        unsur: g ? 'Pendidik / Wakasek' : 'Tenaga Kependidikan',
                        hadir: true,
                        keterangan: 'Undangan Tambahan',
                        parafSeed: computeParafSeed(
                          `${person.id}|${person.nama}|${Date.now()}`,
                          bundle.rapatAwal.pesertaList.length + 1
                        )
                      };
                      updateBundle(prev => ({
                        ...prev,
                        rapatAwal: {
                          ...prev.rapatAwal,
                          pesertaList: [...prev.rapatAwal.pesertaList, baru]
                        }
                      }));
                    }}
                    className="px-2.5 py-1 border border-slate-200 rounded-lg bg-slate-50 text-xs"
                  >
                    <option value="">+ Tambah Peserta dari GTK...</option>
                    {tendikList.map(t => (
                      <option key={t.id} value={t.id}>
                        [TENDIK] {formatNamaGelarTu(t.nama, t.gelar)}
                      </option>
                    ))}
                    {guruList.slice(0, 35).map(g => (
                      <option key={g.id} value={g.id}>
                        [GURU] {formatNamaGelarTu(g.nama, g.gelar)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const salt = Date.now();
                      updateBundle(prev => ({
                        ...prev,
                        rapatAwal: {
                          ...prev.rapatAwal,
                          pesertaList: prev.rapatAwal.pesertaList.map((ps, idx) => ({
                            ...ps,
                            parafSeed: computeParafSeed(
                              `${ps.id}|${ps.nama}|${salt}`,
                              idx + 17
                            )
                          }))
                        }
                      }));
                      showToast(
                        'success',
                        'Seluruh tanda tangan / paraf peserta diacak ulang (unik tiap orang).'
                      );
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-blue-200 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 cursor-pointer"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    Acak Ulang Semua TTD/Paraf
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const rebuilt = buildDefaultRapatPesertaFromStaf(bundle.stafTuList, profile);
                      updateBundle(prev => ({
                        ...prev,
                        rapatAwal: { ...prev.rapatAwal, pesertaList: rebuilt }
                      }));
                      showToast('info', 'Daftar hadir disinkronkan dengan daftar Staf TU.');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Sinkron Staf TU
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-2.5 py-2 w-10 text-center">No</th>
                      <th className="px-2.5 py-2 text-left">Nama Peserta</th>
                      <th className="px-2.5 py-2 text-left">Jabatan</th>
                      <th className="px-2.5 py-2 text-center w-20">Hadir</th>
                      <th className="px-2.5 py-2 text-left">Keterangan</th>
                      <th className="px-2.5 py-2 text-center w-36">Paraf / TTD Unik</th>
                      <th className="px-2 py-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bundle.rapatAwal.pesertaList.map((p, idx) => (
                      <tr key={p.id}>
                        <td className="px-2 py-1.5 text-center text-slate-500">{idx + 1}</td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={p.nama}
                            onChange={e =>
                              updateBundle(prev => ({
                                ...prev,
                                rapatAwal: {
                                  ...prev.rapatAwal,
                                  pesertaList: prev.rapatAwal.pesertaList.map(x =>
                                    x.id === p.id ? { ...x, nama: e.target.value.toUpperCase() } : x
                                  )
                                }
                              }))
                            }
                            className="w-full px-2 py-1 border border-slate-200 rounded font-semibold uppercase"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={p.jabatan}
                            onChange={e =>
                              updateBundle(prev => ({
                                ...prev,
                                rapatAwal: {
                                  ...prev.rapatAwal,
                                  pesertaList: prev.rapatAwal.pesertaList.map(x =>
                                    x.id === p.id ? { ...x, jabatan: e.target.value } : x
                                  )
                                }
                              }))
                            }
                            className="w-full px-2 py-1 border border-slate-200 rounded"
                          />
                        </td>
                        <td className="px-2 py-1.5 text-center">
                          <input
                            type="checkbox"
                            checked={p.hadir}
                            onChange={e =>
                              updateBundle(prev => ({
                                ...prev,
                                rapatAwal: {
                                  ...prev.rapatAwal,
                                  pesertaList: prev.rapatAwal.pesertaList.map(x =>
                                    x.id === p.id ? { ...x, hadir: e.target.checked } : x
                                  )
                                }
                              }))
                            }
                            className="rounded border-slate-300 cursor-pointer"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={p.keterangan}
                            onChange={e =>
                              updateBundle(prev => ({
                                ...prev,
                                rapatAwal: {
                                  ...prev.rapatAwal,
                                  pesertaList: prev.rapatAwal.pesertaList.map(x =>
                                    x.id === p.id ? { ...x, keterangan: e.target.value } : x
                                  )
                                }
                              }))
                            }
                            className="w-full px-2 py-1 border border-slate-200 rounded"
                          />
                        </td>
                        <td className="px-2 py-1 text-center">
                          {p.hadir ? (
                            <div className="inline-flex items-center gap-1">
                              <RandomParafSignatureSvg
                                seedKey={`${p.id}|${p.nama}`}
                                seedNumber={p.parafSeed}
                                rowIndex={idx}
                                compact
                                className="w-[74px] h-[26px]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateBundle(prev => ({
                                    ...prev,
                                    rapatAwal: {
                                      ...prev.rapatAwal,
                                      pesertaList: prev.rapatAwal.pesertaList.map(x =>
                                        x.id === p.id
                                          ? {
                                              ...x,
                                              parafSeed: computeParafSeed(
                                                `${x.id}|${Date.now()}|${Math.random()}`,
                                                idx + 3
                                              )
                                            }
                                          : x
                                      )
                                    }
                                  }))
                                }
                                title="Acak ulang paraf baris ini"
                                className="p-1 text-slate-400 hover:text-blue-600 cursor-pointer"
                              >
                                <Shuffle className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="px-2 py-1.5 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              updateBundle(prev => ({
                                ...prev,
                                rapatAwal: {
                                  ...prev.rapatAwal,
                                  pesertaList: prev.rapatAwal.pesertaList.filter(x => x.id !== p.id)
                                }
                              }))
                            }
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: MATRIKS RANCANGAN 8 URUSAN TATA USAHA */}
      {activeTab === 'matriks_bidang' && (
        <div className="no-print print:hidden bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Matriks Rancangan Program Kerja {bundle.bidangProgramList.length} Bidang Urusan
                Tata Usaha Tahun {bundle.tahun}
              </h2>
              <p className="text-xs text-slate-500">
                Cakupan seluruh urusan ketatausahaan: Kepegawaian, Kesiswaan/Dapodik, Persuratan,
                Keuangan BOSP/BPOPP, Sarpras/BMD, Kurikulum/Ujian, dan Layanan Publik/7K.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleSyncFromTupoksi('matriks')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-amber-700" />
                Sesuaikan dari Tupoksi
              </button>
              <button
                type="button"
                onClick={() => {
                  const baru: ProgramKerjaTuBidangItem = {
                    id: `bid-${Date.now()}`,
                    kode: `TU-0${bundle.bidangProgramList.length + 1}`,
                    bidangUrusan: 'Bidang Urusan Tambahan',
                    tujuanProgram: 'Meningkatkan layanan administrasi bidang terkait',
                    kegiatanPokok: `Rincian kegiatan utama selama tahun ${bundle.tahun}`,
                    indikatorKeberhasilan: '100% kegiatan terealisasi sesuai jadwal',
                    targetOutput: 'Laporan Pelaksanaan & Dokumen Arsip',
                    waktuPelaksanaan: `Januari – Desember ${bundle.tahun}`,
                    sumberDana: 'BPOPP / BOSP',
                    penanggungJawab: koordinatorDisplay,
                    statusPelaksanaan: 'Terjadwal'
                  };
                  updateBundle(prev => ({
                    ...prev,
                    bidangProgramList: [...prev.bidangProgramList, baru]
                  }));
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Bidang Program
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-700">
                <tr>
                  <th className="border-b border-slate-200 px-2.5 py-2 text-left w-20">Kode</th>
                  <th className="border-b border-slate-200 px-2.5 py-2 text-left min-w-[190px]">
                    Bidang &amp; Tujuan
                  </th>
                  <th className="border-b border-slate-200 px-2.5 py-2 text-left min-w-[240px]">
                    Kegiatan Pokok
                  </th>
                  <th className="border-b border-slate-200 px-2.5 py-2 text-left min-w-[210px]">
                    Indikator &amp; Output
                  </th>
                  <th className="border-b border-slate-200 px-2.5 py-2 text-left min-w-[160px]">
                    Waktu, Dana &amp; PJ
                  </th>
                  <th className="border-b border-slate-200 px-2.5 py-2 text-left w-32">Status</th>
                  <th className="border-b border-slate-200 px-2 py-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bundle.bidangProgramList.map(bid => (
                  <tr key={bid.id} className="hover:bg-slate-50/70 align-top">
                    <td className="px-2 py-2">
                      <input
                        type="text"
                        value={bid.kode}
                        onChange={e =>
                          updateBundle(prev => ({
                            ...prev,
                            bidangProgramList: prev.bidangProgramList.map(b =>
                              b.id === bid.id ? { ...b, kode: e.target.value } : b
                            )
                          }))
                        }
                        className="w-full px-2 py-1 border border-slate-200 rounded font-bold text-center"
                      />
                    </td>
                    <td className="px-2 py-2 space-y-1">
                      <input
                        type="text"
                        value={bid.bidangUrusan}
                        onChange={e =>
                          updateBundle(prev => ({
                            ...prev,
                            bidangProgramList: prev.bidangProgramList.map(b =>
                              b.id === bid.id ? { ...b, bidangUrusan: e.target.value } : b
                            )
                          }))
                        }
                        className="w-full px-2 py-1 border border-slate-200 rounded font-bold"
                      />
                      <textarea
                        rows={2}
                        value={bid.tujuanProgram}
                        onChange={e =>
                          updateBundle(prev => ({
                            ...prev,
                            bidangProgramList: prev.bidangProgramList.map(b =>
                              b.id === bid.id ? { ...b, tujuanProgram: e.target.value } : b
                            )
                          }))
                        }
                        className="w-full px-2 py-1 border border-slate-200 rounded"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <textarea
                        rows={3}
                        value={bid.kegiatanPokok}
                        onChange={e =>
                          updateBundle(prev => ({
                            ...prev,
                            bidangProgramList: prev.bidangProgramList.map(b =>
                              b.id === bid.id ? { ...b, kegiatanPokok: e.target.value } : b
                            )
                          }))
                        }
                        className="w-full px-2 py-1 border border-slate-200 rounded"
                      />
                    </td>
                    <td className="px-2 py-2 space-y-1">
                      <textarea
                        rows={2}
                        value={bid.indikatorKeberhasilan}
                        onChange={e =>
                          updateBundle(prev => ({
                            ...prev,
                            bidangProgramList: prev.bidangProgramList.map(b =>
                              b.id === bid.id
                                ? { ...b, indikatorKeberhasilan: e.target.value }
                                : b
                            )
                          }))
                        }
                        className="w-full px-2 py-1 border border-slate-200 rounded"
                      />
                      <input
                        type="text"
                        value={bid.targetOutput}
                        onChange={e =>
                          updateBundle(prev => ({
                            ...prev,
                            bidangProgramList: prev.bidangProgramList.map(b =>
                              b.id === bid.id ? { ...b, targetOutput: e.target.value } : b
                            )
                          }))
                        }
                        placeholder="Target Output"
                        className="w-full px-2 py-1 border border-slate-200 rounded"
                      />
                    </td>
                    <td className="px-2 py-2 space-y-1">
                      <input
                        type="text"
                        value={bid.waktuPelaksanaan}
                        onChange={e =>
                          updateBundle(prev => ({
                            ...prev,
                            bidangProgramList: prev.bidangProgramList.map(b =>
                              b.id === bid.id ? { ...b, waktuPelaksanaan: e.target.value } : b
                            )
                          }))
                        }
                        className="w-full px-2 py-1 border border-slate-200 rounded"
                      />
                      <input
                        type="text"
                        value={bid.sumberDana}
                        onChange={e =>
                          updateBundle(prev => ({
                            ...prev,
                            bidangProgramList: prev.bidangProgramList.map(b =>
                              b.id === bid.id ? { ...b, sumberDana: e.target.value } : b
                            )
                          }))
                        }
                        className="w-full px-2 py-1 border border-slate-200 rounded"
                      />
                      <input
                        type="text"
                        value={bid.penanggungJawab}
                        onChange={e =>
                          updateBundle(prev => ({
                            ...prev,
                            bidangProgramList: prev.bidangProgramList.map(b =>
                              b.id === bid.id ? { ...b, penanggungJawab: e.target.value } : b
                            )
                          }))
                        }
                        className="w-full px-2 py-1 border border-slate-200 rounded font-medium"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <select
                        value={bid.statusPelaksanaan}
                        onChange={e =>
                          updateBundle(prev => ({
                            ...prev,
                            bidangProgramList: prev.bidangProgramList.map(b =>
                              b.id === bid.id
                                ? {
                                    ...b,
                                    statusPelaksanaan: e.target.value as
                                      | 'Terjadwal'
                                      | 'Berjalan'
                                      | 'Selesai'
                                  }
                                : b
                            )
                          }))
                        }
                        className="w-full px-2 py-1.5 border border-slate-200 rounded font-semibold"
                      >
                        <option value="Terjadwal">Terjadwal</option>
                        <option value="Berjalan">Berjalan</option>
                        <option value="Selesai">Selesai</option>
                      </select>
                    </td>
                    <td className="px-2 py-2 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          updateBundle(prev => ({
                            ...prev,
                            bidangProgramList: prev.bidangProgramList.filter(b => b.id !== bid.id)
                          }))
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: AGENDA TATA USAHA SATU TAHUN (JANUARI - DESEMBER 2026) */}
      {activeTab === 'agenda_tahunan' && (
        <div className="no-print print:hidden bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Agenda Kerja Tata Usaha Satu Tahun Penuh (Januari – Desember {bundle.tahun})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Menampilkan {filteredAgendaList.length} dari {bundle.agendaTahunanList.length}{' '}
                agenda · Terlaksana {agendaStats.terlaksana} · Proses {agendaStats.proses} ·
                Terjadwal {agendaStats.terjadwal}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchAgenda}
                  onChange={e => setSearchAgenda(e.target.value)}
                  placeholder="Cari kegiatan / PJ..."
                  className="pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs w-48"
                />
              </div>

              <select
                value={filterBulan}
                onChange={e => setFilterBulan(Number(e.target.value))}
                className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-medium bg-white"
              >
                <option value={0}>Semua Bulan (Jan–Des)</option>
                {BULAN_INDONESIA_2026.map(b => (
                  <option key={b.index} value={b.index}>
                    {b.nama} {bundle.tahun}
                  </option>
                ))}
              </select>

              <select
                value={filterStatus}
                onChange={e => setFilterStatus(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-medium bg-white"
              >
                <option value="all">Semua Status</option>
                <option value="Terlaksana">Terlaksana</option>
                <option value="Proses">Proses</option>
                <option value="Terjadwal">Terjadwal</option>
                <option value="Tertunda">Tertunda</option>
              </select>

              <button
                type="button"
                onClick={() => handleSyncFromTupoksi('agenda')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-semibold rounded-lg cursor-pointer"
                title="Sinkronkan daftar kegiatan harian setiap bidang dari Tupoksi ke Agenda Tahunan"
              >
                <RefreshCw className="w-3.5 h-3.5 text-amber-700" />
                Sinkron Harian
              </button>

              <button
                type="button"
                onClick={() => {
                  const targetMonth = filterBulan > 0 ? filterBulan : 12;
                  const bulanMeta =
                    BULAN_INDONESIA_2026.find(b => b.index === targetMonth) ||
                    BULAN_INDONESIA_2026[0];
                  const baru: ProgramKerjaTuAgendaBulanItem = {
                    id: `ag-${Date.now()}`,
                    bulanIndex: bulanMeta.index,
                    bulanNama: bulanMeta.nama,
                    mingguTanggal: `Minggu I ${bulanMeta.nama.slice(0, 3)} ${bundle.tahun}`,
                    bidangUrusan: URUSAN_TU_LABELS[0],
                    uraianKegiatan: 'Kegiatan tambahan agenda Tata Usaha',
                    penanggungJawab: koordinatorDisplay,
                    targetDokumen: 'Laporan & Arsip Kegiatan',
                    anggaranSumber: 'BPOPP / Rutin',
                    status: 'Terjadwal',
                    realisasiPersen: 0,
                    keterangan: ''
                  };
                  updateBundle(prev => ({
                    ...prev,
                    agendaTahunanList: [...prev.agendaTahunanList, baru].sort(
                      (a, b) => a.bulanIndex - b.bulanIndex
                    )
                  }));
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Agenda
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-700">
                <tr>
                  <th className="border-b border-slate-200 px-2.5 py-2 text-center w-10">No</th>
                  <th className="border-b border-slate-200 px-2.5 py-2 text-left w-36">
                    Bulan &amp; Waktu
                  </th>
                  <th className="border-b border-slate-200 px-2.5 py-2 text-left w-44">
                    Bidang Urusan
                  </th>
                  <th className="border-b border-slate-200 px-2.5 py-2 text-left min-w-[260px]">
                    Uraian Agenda Kegiatan
                  </th>
                  <th className="border-b border-slate-200 px-2.5 py-2 text-left min-w-[180px]">
                    Target Dokumen &amp; Dana
                  </th>
                  <th className="border-b border-slate-200 px-2.5 py-2 text-left w-44">
                    Penanggung Jawab
                  </th>
                  <th className="border-b border-slate-200 px-2.5 py-2 text-left w-36">
                    Status &amp; (%)
                  </th>
                  <th className="border-b border-slate-200 px-2 py-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAgendaList.map((ag, idx) => (
                  <tr key={ag.id} className="hover:bg-slate-50/70 align-top">
                    <td className="px-2 py-2 text-center font-semibold text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="px-2 py-2 space-y-1">
                      <select
                        value={ag.bulanIndex}
                        onChange={e => {
                          const mIdx = Number(e.target.value);
                          const bMeta = BULAN_INDONESIA_2026.find(b => b.index === mIdx);
                          updateBundle(prev => ({
                            ...prev,
                            agendaTahunanList: prev.agendaTahunanList
                              .map(item =>
                                item.id === ag.id
                                  ? {
                                      ...item,
                                      bulanIndex: mIdx,
                                      bulanNama: bMeta?.nama || item.bulanNama
                                    }
                                  : item
                              )
                              .sort((a, b) => a.bulanIndex - b.bulanIndex)
                          }));
                        }}
                        className="w-full px-2 py-1 border border-slate-200 rounded font-semibold"
                      >
                        {BULAN_INDONESIA_2026.map(b => (
                          <option key={b.index} value={b.index}>
                            {b.nama}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={ag.mingguTanggal}
                        onChange={e =>
                          updateBundle(prev => ({
                            ...prev,
                            agendaTahunanList: prev.agendaTahunanList.map(item =>
                              item.id === ag.id ? { ...item, mingguTanggal: e.target.value } : item
                            )
                          }))
                        }
                        className="w-full px-2 py-1 border border-slate-200 rounded text-[11px]"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <select
                        value={ag.bidangUrusan}
                        onChange={e =>
                          updateBundle(prev => ({
                            ...prev,
                            agendaTahunanList: prev.agendaTahunanList.map(item =>
                              item.id === ag.id ? { ...item, bidangUrusan: e.target.value } : item
                            )
                          }))
                        }
                        className="w-full px-2 py-1 border border-slate-200 rounded"
                      >
                        {URUSAN_TU_LABELS.map(lbl => (
                          <option key={lbl} value={lbl}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-2 space-y-1">
                      <textarea
                        rows={2}
                        value={ag.uraianKegiatan}
                        onChange={e =>
                          updateBundle(prev => ({
                            ...prev,
                            agendaTahunanList: prev.agendaTahunanList.map(item =>
                              item.id === ag.id
                                ? { ...item, uraianKegiatan: e.target.value }
                                : item
                            )
                          }))
                        }
                        className="w-full px-2 py-1 border border-slate-200 rounded"
                      />
                      <input
                        type="text"
                        value={ag.keterangan}
                        onChange={e =>
                          updateBundle(prev => ({
                            ...prev,
                            agendaTahunanList: prev.agendaTahunanList.map(item =>
                              item.id === ag.id ? { ...item, keterangan: e.target.value } : item
                            )
                          }))
                        }
                        placeholder="Catatan keterangan..."
                        className="w-full px-2 py-1 border border-slate-200 rounded text-[11px] text-slate-600"
                      />
                    </td>
                    <td className="px-2 py-2 space-y-1">
                      <input
                        type="text"
                        value={ag.targetDokumen}
                        onChange={e =>
                          updateBundle(prev => ({
                            ...prev,
                            agendaTahunanList: prev.agendaTahunanList.map(item =>
                              item.id === ag.id ? { ...item, targetDokumen: e.target.value } : item
                            )
                          }))
                        }
                        className="w-full px-2 py-1 border border-slate-200 rounded"
                      />
                      <input
                        type="text"
                        value={ag.anggaranSumber}
                        onChange={e =>
                          updateBundle(prev => ({
                            ...prev,
                            agendaTahunanList: prev.agendaTahunanList.map(item =>
                              item.id === ag.id
                                ? { ...item, anggaranSumber: e.target.value }
                                : item
                            )
                          }))
                        }
                        className="w-full px-2 py-1 border border-slate-200 rounded text-[11px]"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="text"
                        value={ag.penanggungJawab}
                        onChange={e =>
                          updateBundle(prev => ({
                            ...prev,
                            agendaTahunanList: prev.agendaTahunanList.map(item =>
                              item.id === ag.id
                                ? { ...item, penanggungJawab: e.target.value }
                                : item
                            )
                          }))
                        }
                        className="w-full px-2 py-1 border border-slate-200 rounded font-medium"
                      />
                    </td>
                    <td className="px-2 py-2 space-y-1">
                      <select
                        value={ag.status}
                        onChange={e => {
                          const st = e.target.value as ProgramKerjaTuAgendaStatus;
                          const pct =
                            st === 'Terlaksana'
                              ? 100
                              : st === 'Terjadwal'
                                ? 0
                                : ag.realisasiPersen;
                          updateBundle(prev => ({
                            ...prev,
                            agendaTahunanList: prev.agendaTahunanList.map(item =>
                              item.id === ag.id ? { ...item, status: st, realisasiPersen: pct } : item
                            )
                          }));
                        }}
                        className="w-full px-2 py-1 border border-slate-200 rounded font-semibold"
                      >
                        <option value="Terlaksana">Terlaksana</option>
                        <option value="Proses">Proses</option>
                        <option value="Terjadwal">Terjadwal</option>
                        <option value="Tertunda">Tertunda</option>
                      </select>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={ag.realisasiPersen}
                          onChange={e =>
                            updateBundle(prev => ({
                              ...prev,
                              agendaTahunanList: prev.agendaTahunanList.map(item =>
                                item.id === ag.id
                                  ? {
                                      ...item,
                                      realisasiPersen: Math.max(
                                        0,
                                        Math.min(100, Number(e.target.value) || 0)
                                      )
                                    }
                                  : item
                              )
                            }))
                          }
                          className="w-full px-2 py-1 border border-slate-200 rounded text-center"
                        />
                        <span className="text-slate-500">%</span>
                      </div>
                    </td>
                    <td className="px-2 py-2 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          updateBundle(prev => ({
                            ...prev,
                            agendaTahunanList: prev.agendaTahunanList.filter(
                              item => item.id !== ag.id
                            )
                          }))
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 7: CEKLIS TUPOKSI HARIAN PER BIDANG */}
      {activeTab === 'cek_harian' && (() => {
        const tupoksiBidang =
          bundle.tupoksiBidangList && bundle.tupoksiBidangList.length > 0
            ? bundle.tupoksiBidangList
            : DEFAULT_TUPOKSI_BIDANG_LIST;
        const dayLogs = (bundle.logHarianTupoksi && bundle.logHarianTupoksi[dailyDate]) || {};

        type DailyChecklistItem = {
          key: string;
          bidangId: string;
          bidangNama: string;
          kodeBidang: string;
          pelaksana: string;
          tugas: string;
          output: string;
          targetWaktu: string;
          sumber: 'staf_harian' | 'uraian_bidang';
        };

        const allDailyItems: DailyChecklistItem[] = [];
        tupoksiBidang.forEach(tp => {
          const lowerBidang = (tp.namaBidang || '').trim().toLowerCase();
          const matchedStafTasks: DailyChecklistItem[] = [];
          bundle.stafTuList.forEach((staf, sIdx) => {
            const resolved = resolveStafTupoksiDetails(staf, sIdx);
            const stafName = formatNamaGelarTu(staf.nama, staf.gelar);
            resolved.tupoksiSpesifikList
              .filter(t => t.frekuensi === 'Harian')
              .forEach(t => {
                const taskBidang = (t.bidangTerkait || staf.urusanUtama || '').trim().toLowerCase();
                if (
                  taskBidang === lowerBidang ||
                  lowerBidang.includes(taskBidang) ||
                  taskBidang.includes(lowerBidang)
                ) {
                  matchedStafTasks.push({
                    key: `staf-${staf.id}-${t.id}`,
                    bidangId: tp.id,
                    bidangNama: tp.namaBidang,
                    kodeBidang: tp.kodeBidang,
                    pelaksana: stafName,
                    tugas: t.namaTugas,
                    output: t.outputDokumen || tp.hasilKerjaDokumen,
                    targetWaktu: t.targetWaktu || 'Setiap hari kerja',
                    sumber: 'staf_harian'
                  });
                }
              });
          });

          if (matchedStafTasks.length > 0) {
            allDailyItems.push(...matchedStafTasks);
          } else {
            (tp.rincianUraianPekerjaan || []).forEach((uraian, uIdx) => {
              allDailyItems.push({
                key: `bid-${tp.id}-${uIdx}`,
                bidangId: tp.id,
                bidangNama: tp.namaBidang,
                kodeBidang: tp.kodeBidang,
                pelaksana: tp.penanggungJawab,
                tugas: uraian,
                output: tp.hasilKerjaDokumen,
                targetWaktu: 'Setiap hari kerja',
                sumber: 'uraian_bidang'
              });
            });
          }
        });

        const qDaily = dailySearch.trim().toLowerCase();
        const visibleItems = allDailyItems.filter(item => {
          if (dailyFilterBidang !== 'all' && item.bidangId !== dailyFilterBidang) return false;
          if (!qDaily) return true;
          return (
            item.tugas.toLowerCase().includes(qDaily) ||
            item.pelaksana.toLowerCase().includes(qDaily) ||
            item.bidangNama.toLowerCase().includes(qDaily) ||
            item.output.toLowerCase().includes(qDaily)
          );
        });

        const doneCount = visibleItems.filter(i => dayLogs[i.key]?.done).length;
        const pct = visibleItems.length > 0 ? Math.round((doneCount / visibleItems.length) * 100) : 0;

        const grouped = new Map<string, { kode: string; nama: string; items: DailyChecklistItem[] }>();
        visibleItems.forEach(item => {
          const prev = grouped.get(item.bidangId) || {
            kode: item.kodeBidang,
            nama: item.bidangNama,
            items: []
          };
          prev.items.push(item);
          grouped.set(item.bidangId, prev);
        });

        return (
          <div className="no-print print:hidden space-y-4 text-xs">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Ceklis Pelaksanaan Tupoksi Harian per Bidang — Tahun {bundle.tahun}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pantau pekerjaan harian setiap bidang sesuai Tupoksi staf dan sinkronkan ke
                    Program Kerja Tahunan {bundle.tahun}.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={dailyDate}
                    onChange={e => setDailyDate(e.target.value)}
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono text-xs bg-white"
                  />
                  <select
                    value={dailyFilterBidang}
                    onChange={e => setDailyFilterBidang(e.target.value)}
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="all">Semua Bidang ({tupoksiBidang.length})</option>
                    {tupoksiBidang.map(tp => (
                      <option key={tp.id} value={tp.id}>
                        {tp.kodeBidang} — {tp.namaBidang}
                      </option>
                    ))}
                  </select>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={dailySearch}
                      onChange={e => setDailySearch(e.target.value)}
                      placeholder="Cari tugas / staf..."
                      className="pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs w-44"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSyncFromTupoksi('all')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-semibold rounded-lg cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-amber-700" />
                    Sinkron ke Proker {bundle.tahun}
                  </button>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-semibold text-slate-800">
                    Capaian Harian ({dailyDate}): {doneCount} / {visibleItems.length} tugas selesai ({pct}%)
                  </span>
                </div>
                <div className="w-full sm:w-56 h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            </div>

            {Array.from(grouped.entries()).length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-500">
                Tidak ada daftar tugas harian yang cocok dengan filter pencarian.
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {Array.from(grouped.entries()).map(([bId, grp]) => {
                  const grpDone = grp.items.filter(i => dayLogs[i.key]?.done).length;
                  return (
                    <div
                      key={bId}
                      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                    >
                      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                            {grp.kode}
                          </span>
                          <h3 className="text-xs font-bold text-slate-900 truncate">{grp.nama}</h3>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-white border border-slate-200 text-slate-700 shrink-0">
                          {grpDone}/{grp.items.length}
                        </span>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {grp.items.map(item => {
                          const entry = dayLogs[item.key];
                          const checked = Boolean(entry?.done);
                          return (
                            <div
                              key={item.key}
                              className={`p-3 space-y-1.5 transition-colors ${
                                checked ? 'bg-emerald-50/40' : 'hover:bg-slate-50/60'
                              }`}
                            >
                              <label className="flex items-start gap-2.5 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => handleToggleDailyTask(item.key)}
                                  className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                                />
                                <div className="flex-1 min-w-0">
                                  <div
                                    className={`font-semibold leading-snug ${
                                      checked ? 'line-through text-slate-500' : 'text-slate-900'
                                    }`}
                                  >
                                    {item.tugas}
                                  </div>
                                  <div className="text-[10.5px] text-slate-500 mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5">
                                    <span>Pelaksana: <strong>{item.pelaksana}</strong></span>
                                    <span>· Output: {item.output}</span>
                                    <span>· Waktu: {item.targetWaktu}</span>
                                  </div>
                                </div>
                              </label>
                              <input
                                type="text"
                                value={entry?.catatan || ''}
                                onChange={e => handleUpdateDailyNote(item.key, e.target.value)}
                                placeholder="Catatan harian / kendala (opsional)..."
                                className="w-full ml-6 max-w-[calc(100%-1.5rem)] px-2.5 py-1 text-[11px] border border-slate-200 rounded bg-white text-slate-700"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB 8: PRATINJAU & CETAK DOKUMEN RESMI */}
      {(activeTab === 'pratinjau_cetak' || typeof window !== 'undefined') && (
        <div
          className={
            activeTab === 'pratinjau_cetak'
              ? 'space-y-3'
              : 'hidden print:block'
          }
        >
          <div className="no-print print:hidden bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <PrintTypographyBar
              value={typography}
              onChange={handleTypographyChange}
              previewZoomPct={previewZoomPct}
              onPreviewZoomChange={setPreviewZoomPct}
              zoomPresets={[60, 75, 85, 100]}
            />
            <div className="flex items-center gap-2 text-xs text-slate-600 tabular-nums">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Standar Dinas {paperSize} ({pageWidthMm}×{pageHeightMm} mm) · Margin 13/14/14/17 mm ·
                Presisi Tanpa Halaman Berlebih
              </span>
            </div>
          </div>

          <div className="bg-slate-200/80 border border-slate-300 rounded-xl p-4 sm:p-6 overflow-x-auto print:bg-white print:border-0 print:p-0">
            <div
              className="proker-tu-preview-zoom mx-auto"
              style={{ zoom: `${previewZoomPct}%` }}
            >
              <div
                className="proker-tu-paper proker-tu-sheet-scope bg-white border border-slate-300 shadow-sm mx-auto"
                style={{
                  width: `${pageWidthMm}mm`,
                  minHeight: `${pageHeightMm}mm`,
                  padding: '13mm 14mm 14mm 17mm',
                  ...typoVars
                }}
              >
                <ProgramKerjaTuOfficialPrint
                  bundle={bundle}
                  profile={profile}
                  sectionMode={sectionMode}
                  paperSize={paperSize}
                  fallbackTtdKsUrl={fallbackTtdKsUrl}
                  fallbackStempelUrl={fallbackStempelUrl}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL BUAT / SALIN PROGRAM KERJA TAHUN BARU */}
      {isRolloverModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 no-print print:hidden">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden text-xs">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Salin &amp; Modifikasi Program Kerja TU Tahun Baru
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Arsip Tahun {bundle.tahun} tetap tersimpan aman dan dapat dibuka kembali kapan saja.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRolloverModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmRollover} className="p-5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tahun Program Baru
                  </label>
                  <input
                    type="number"
                    min={2020}
                    max={2100}
                    value={rolloverTargetYear}
                    onChange={e => {
                      const yr = Number(e.target.value) || bundle.tahun + 1;
                      setRolloverTargetYear(yr);
                      setRolloverNomorDokumen(
                        replaceYearInText(
                          bundle.kodeDokumen || `421.3/014/101.8.1.9/${bundle.tahun}`,
                          bundle.tahun,
                          yr
                        )
                      );
                      setRolloverTanggalPenetapan(`${yr}-01-05`);
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold text-slate-900"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tanggal Penetapan Baru
                  </label>
                  <input
                    type="date"
                    value={rolloverTanggalPenetapan}
                    onChange={e => setRolloverTanggalPenetapan(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nomor Dokumen Tahun Baru
                </label>
                <input
                  type="text"
                  value={rolloverNomorDokumen}
                  onChange={e => setRolloverNomorDokumen(e.target.value)}
                  placeholder={`421.3/014/101.8.1.9/${rolloverTargetYear}`}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>

              <div className="space-y-2 bg-slate-50 border border-slate-200 rounded-lg p-3">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rolloverResetProgress}
                    onChange={e => setRolloverResetProgress(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <span>
                    <strong className="text-slate-900">Reset status &amp; realisasi agenda ke 0% (Terjadwal)</strong>
                    <span className="block text-[11px] text-slate-500">
                      Direkomendasikan agar siap dipakai sebagai rencana kerja baru sepanjang tahun {rolloverTargetYear}.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rolloverSyncTupoksi}
                    onChange={e => setRolloverSyncTupoksi(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <span>
                    <strong className="text-slate-900">Sesuaikan otomatis dengan Tupoksi Harian &amp; Bidang</strong>
                    <span className="block text-[11px] text-slate-500">
                      Memperbarui Matriks Urusan dan menyisipkan agenda harian tiap bidang berdasarkan tupoksi terbaru.
                    </span>
                  </span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsRolloverModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Buat Program Kerja {rolloverTargetYear}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
