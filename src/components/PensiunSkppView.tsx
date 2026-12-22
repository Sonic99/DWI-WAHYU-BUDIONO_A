import React, { useCallback, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FileSpreadsheet,
  FolderOpen,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
  UserMinus,
  Users,
  Wallet,
  X,
  ArrowRight,
  Clock
} from 'lucide-react';
import {
  Guru,
  PensiunJenis,
  PensiunKeluargaItem,
  PensiunSkppBundle,
  PensiunStatus,
  SchoolProfile,
  SkppRecord,
  SkppStatus,
  Tendik,
  UsulanPensiunRecord,
  User
} from '../types';
import {
  getStoredPensiunSkpp,
  saveStoredPensiunSkpp,
  appendAuditLog
} from '../services/storageService';
import { formatNamaGelarTu } from '../utils/programKerjaTuPresets';
import { formatRupiah } from '../utils/direktoriBerkasPresets';
import {
  analyzeEmployeeBup,
  buildSkppFromUsulan,
  buildUsulanFromGtk,
  calculateTmtPensiunIso,
  computeSkppTotals,
  createDefaultPensiunChecklist,
  createDefaultSkppChecklist,
  formatYmIndo,
  PENSIUN_JENIS_LABELS,
  PENSIUN_STATUS_BADGE,
  PENSIUN_STATUS_OPTIONS,
  SKPP_STATUS_BADGE,
  SKPP_STATUS_OPTIONS
} from '../utils/pensiunSkppPresets';
import {
  PensiunPrintPayload,
  PensiunSkppPrintSheets
} from './PensiunSkppPrintSheets';

interface PensiunSkppViewProps {
  profile: SchoolProfile;
  currentUser: User;
  guruList: Guru[];
  tendikList: Tendik[];
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
  onOpenPensiunFolder?: () => void;
}

type ActiveTab = 'monitoring' | 'usulan' | 'skpp';
type BupFilterMode = 'ALL' | 'urgent_12' | 'prep_24' | 'watch_36' | 'missing_dob';

const CHECKLIST_GROUP_LABELS: Record<
  'utama' | 'kepegawaian' | 'keluarga' | 'pernyataan',
  string
> = {
  utama: 'A. Dokumen Utama Usulan Pensiun',
  kepegawaian: 'B. Berkas Kepegawaian (SK & SKP)',
  keluarga: 'C. Dokumen Identitas & Keluarga',
  pernyataan: 'D. Surat Pernyataan Integritas'
};

export const PensiunSkppView: React.FC<PensiunSkppViewProps> = ({
  profile,
  currentUser,
  guruList,
  tendikList,
  fallbackTtdKsUrl,
  fallbackStempelUrl,
  onOpenPensiunFolder
}) => {
  const [bundle, setBundle] = useState<PensiunSkppBundle>(getStoredPensiunSkpp);
  const [activeTab, setActiveTab] = useState<ActiveTab>('monitoring');
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' | 'info' } | null>(null);
  const [printPayload, setPrintPayload] = useState<PensiunPrintPayload | null>(null);

  // Tab 1: Monitoring BUP
  const [bupFilter, setBupFilter] = useState<BupFilterMode>('ALL');
  const [bupKategoriFilter, setBupKategoriFilter] = useState<'ALL' | 'guru' | 'tendik'>('ALL');
  const [bupSearch, setBupSearch] = useState('');

  // Tab 2: Usulan Pensiun
  const [selectedUsulanId, setSelectedUsulanId] = useState<string | null>(() => {
    const init = getStoredPensiunSkpp();
    return init.usulanList[0]?.id || null;
  });
  const [usulanSearch, setUsulanSearch] = useState('');
  const [confirmDeleteUsulanId, setConfirmDeleteUsulanId] = useState<string | null>(null);
  const [newKelNama, setNewKelNama] = useState('');
  const [newKelHub, setNewKelHub] = useState<PensiunKeluargaItem['hubungan']>('Anak Kandung');
  const [newKelTgl, setNewKelTgl] = useState('');
  const [newKelStatus, setNewKelStatus] = useState('Belum Menikah / Tanggungan');

  // Tab 3: SKPP
  const [selectedSkppId, setSelectedSkppId] = useState<string | null>(() => {
    const init = getStoredPensiunSkpp();
    return init.skppList[0]?.id || null;
  });
  const [skppSearch, setSkppSearch] = useState('');
  const [confirmDeleteSkppId, setConfirmDeleteSkppId] = useState<string | null>(null);

  const showToast = useCallback(
    (text: string, tone: 'success' | 'error' | 'info' = 'success') => {
      setToast({ text, tone });
      window.setTimeout(() => {
        setToast(prev => (prev?.text === text ? null : prev));
      }, 4200);
    },
    []
  );

  const commitBundle = useCallback((next: PensiunSkppBundle) => {
    const stamped: PensiunSkppBundle = {
      ...next,
      updatedAt: new Date().toISOString()
    };
    setBundle(stamped);
    saveStoredPensiunSkpp(stamped);
  }, []);

  // Build BUP monitoring rows from Master Guru & Tendik (only active / belum keluar)
  const allBupRows = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const items: {
      key: string;
      id: string;
      kategori: 'guru' | 'tendik';
      nama: string;
      nip: string;
      statusKepegawaian: string;
      jabatan: string;
      pangkatGolongan: string;
      raw: Guru | Tendik;
      analysis: ReturnType<typeof analyzeEmployeeBup>;
    }[] = [];

    guruList.forEach(g => {
      if (g.statusAktif && g.statusAktif !== 'Aktif') return;
      items.push({
        key: `guru:${g.id}`,
        id: g.id,
        kategori: 'guru',
        nama: formatNamaGelarTu(g.nama, g.gelar),
        nip: g.nip || '',
        statusKepegawaian: g.statusKepegawaian || g.status || '-',
        jabatan: g.jabatan || g.mapel || g.mataPelajaran || 'Guru',
        pangkatGolongan: g.pangkatGolongan || '-',
        raw: g,
        analysis: analyzeEmployeeBup(g, 'guru', todayIso)
      });
    });

    tendikList.forEach(t => {
      if (t.statusAktif && t.statusAktif !== 'Aktif') return;
      items.push({
        key: `tendik:${t.id}`,
        id: t.id,
        kategori: 'tendik',
        nama: formatNamaGelarTu(t.nama, t.gelar),
        nip: t.nip || '',
        statusKepegawaian: t.statusKepegawaian || t.status || '-',
        jabatan: t.jabatan || t.tugasUtama || 'Tenaga Kependidikan',
        pangkatGolongan: t.pangkatGolongan || '-',
        raw: t,
        analysis: analyzeEmployeeBup(t, 'tendik', todayIso)
      });
    });

    return items.sort((a, b) => {
      const da = a.analysis.daysUntilTmt ?? 999999;
      const db = b.analysis.daysUntilTmt ?? 999999;
      if (da !== db) return da - db;
      return a.nama.localeCompare(b.nama, 'id');
    });
  }, [guruList, tendikList]);

  const bupSummary = useMemo(() => {
    let sudahBup = 0;
    let kritis12 = 0;
    let persiapan24 = 0;
    let missingDob = 0;
    allBupRows.forEach(r => {
      if (r.analysis.urgensi === 'sudah_bup') sudahBup++;
      else if (r.analysis.urgensi === 'kritis_12') kritis12++;
      else if (r.analysis.urgensi === 'persiapan_24') persiapan24++;
      else if (r.analysis.urgensi === 'data_kurang') missingDob++;
    });
    return {
      total: allBupRows.length,
      sudahBup,
      kritis12,
      persiapan24,
      missingDob,
      usulanAktif: bundle.usulanList.length,
      skppAktif: bundle.skppList.length
    };
  }, [allBupRows, bundle.usulanList.length, bundle.skppList.length]);

  const filteredBupRows = useMemo(() => {
    const q = bupSearch.trim().toLowerCase();
    return allBupRows.filter(r => {
      if (bupKategoriFilter !== 'ALL' && r.kategori !== bupKategoriFilter) return false;
      if (bupFilter === 'urgent_12' && r.analysis.urgensi !== 'sudah_bup' && r.analysis.urgensi !== 'kritis_12') {
        return false;
      }
      if (
        bupFilter === 'prep_24' &&
        !['sudah_bup', 'kritis_12', 'persiapan_24'].includes(r.analysis.urgensi)
      ) {
        return false;
      }
      if (
        bupFilter === 'watch_36' &&
        !['sudah_bup', 'kritis_12', 'persiapan_24', 'pantau_36'].includes(r.analysis.urgensi)
      ) {
        return false;
      }
      if (bupFilter === 'missing_dob' && r.analysis.urgensi !== 'data_kurang') return false;
      if (q) {
        const hay = `${r.nama} ${r.nip} ${r.jabatan} ${r.statusKepegawaian}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allBupRows, bupFilter, bupKategoriFilter, bupSearch]);

  // Create or open Usulan Pensiun from BUP Monitoring row
  const handleProposeFromBup = (row: (typeof allBupRows)[number]) => {
    const existing = bundle.usulanList.find(
      u => u.pegawaiId === row.id && u.pegawaiKategori === row.kategori
    );
    if (existing) {
      setSelectedUsulanId(existing.id);
      setActiveTab('usulan');
      showToast(`Membuka berkas usulan pensiun ${row.nama} yang sudah ada.`, 'info');
      return;
    }
    const draft = buildUsulanFromGtk(row.raw, row.kategori, profile, bundle.usulanList.length + 1);
    commitBundle({ ...bundle, usulanList: [draft, ...bundle.usulanList] });
    appendAuditLog(
      'BUAT_USULAN_PENSIUN',
      `Membuat draf usulan pensiun untuk ${draft.pegawaiNama} (TMT ${draft.tmtPensiun || '-'}).`
    );
    setSelectedUsulanId(draft.id);
    setActiveTab('usulan');
    showToast(`Draf usulan pensiun ${draft.pegawaiNama} berhasil dibuat.`);
  };

  const handleCreateManualUsulan = () => {
    const nowIso = new Date().toISOString();
    const year = new Date().getFullYear();
    const seq = String(bundle.usulanList.length + 1).padStart(3, '0');
    const draft: UsulanPensiunRecord = {
      id: `pens-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      pegawaiNama: 'NAMA PEGAWAI BARU',
      pegawaiNip: '',
      statusKepegawaian: 'PNS',
      pangkatGolongan: 'IV/a',
      jabatan: 'Guru',
      unitKerja: profile.namaSekolah,
      tanggalLahir: '',
      masaKerjaGolTahun: 0,
      masaKerjaGolBulan: 0,
      gajiPokokTerakhir: 0,
      usiaBup: 60,
      tmtPensiun: '',
      jenisPensiun: 'BUP',
      status: 'Draf',
      nomorSuratPengantar: `800.1.6/${seq}/101.6.1.9/${year}`,
      tanggalSuratPengantar: nowIso.slice(0, 10),
      daftarKeluarga: [],
      checklist: createDefaultPensiunChecklist(),
      createdAt: nowIso,
      updatedAt: nowIso
    };
    commitBundle({ ...bundle, usulanList: [draft, ...bundle.usulanList] });
    setSelectedUsulanId(draft.id);
    setActiveTab('usulan');
    showToast('Draf usulan pensiun manual ditambahkan.');
  };

  const activeUsulan = useMemo(
    () => bundle.usulanList.find(u => u.id === selectedUsulanId) || null,
    [bundle.usulanList, selectedUsulanId]
  );

  const filteredUsulanList = useMemo(() => {
    const q = usulanSearch.trim().toLowerCase();
    return bundle.usulanList.filter(u => {
      if (!q) return true;
      return `${u.pegawaiNama} ${u.pegawaiNip} ${u.status} ${u.jabatan}`.toLowerCase().includes(q);
    });
  }, [bundle.usulanList, usulanSearch]);

  const patchUsulan = (id: string, patch: Partial<UsulanPensiunRecord>) => {
    const nextList = bundle.usulanList.map(u => {
      if (u.id !== id) return u;
      const merged: UsulanPensiunRecord = {
        ...u,
        ...patch,
        updatedAt: new Date().toISOString()
      };
      if ('tanggalLahir' in patch || 'usiaBup' in patch) {
        if (merged.tanggalLahir) {
          merged.tmtPensiun = calculateTmtPensiunIso(merged.tanggalLahir, merged.usiaBup);
        }
      }
      return merged;
    });
    commitBundle({ ...bundle, usulanList: nextList });
  };

  const handleToggleChecklistItem = (usulanId: string, itemKey: string) => {
    const target = bundle.usulanList.find(u => u.id === usulanId);
    if (!target) return;
    const nextChecklist = target.checklist.map(c =>
      c.key === itemKey ? { ...c, checked: !c.checked } : c
    );
    patchUsulan(usulanId, { checklist: nextChecklist });
  };

  const handleUpdateChecklistField = (
    usulanId: string,
    itemKey: string,
    field: 'nomorDokumen' | 'catatan',
    val: string
  ) => {
    const target = bundle.usulanList.find(u => u.id === usulanId);
    if (!target) return;
    const nextChecklist = target.checklist.map(c =>
      c.key === itemKey ? { ...c, [field]: val } : c
    );
    patchUsulan(usulanId, { checklist: nextChecklist });
  };

  const handleCheckAllUsulan = (usulanId: string, checked: boolean) => {
    const target = bundle.usulanList.find(u => u.id === usulanId);
    if (!target) return;
    patchUsulan(usulanId, {
      checklist: target.checklist.map(c => ({ ...c, checked }))
    });
  };

  const handleAddKeluarga = () => {
    if (!activeUsulan || !newKelNama.trim()) return;
    const item: PensiunKeluargaItem = {
      id: `kel-${Date.now()}`,
      nama: newKelNama.trim().toUpperCase(),
      hubungan: newKelHub,
      tanggalLahir: newKelTgl,
      statusNikahTanggungan: newKelStatus.trim() || 'Tanggungan'
    };
    patchUsulan(activeUsulan.id, {
      daftarKeluarga: [...activeUsulan.daftarKeluarga, item]
    });
    setNewKelNama('');
    setNewKelTgl('');
  };

  const handleRemoveKeluarga = (kelId: string) => {
    if (!activeUsulan) return;
    patchUsulan(activeUsulan.id, {
      daftarKeluarga: activeUsulan.daftarKeluarga.filter(k => k.id !== kelId)
    });
  };

  const handleDeleteUsulan = (id: string) => {
    const nextList = bundle.usulanList.filter(u => u.id !== id);
    commitBundle({ ...bundle, usulanList: nextList });
    if (selectedUsulanId === id) setSelectedUsulanId(nextList[0]?.id || null);
    setConfirmDeleteUsulanId(null);
    showToast('Usulan pensiun dihapus.');
  };

  // Create or open SKPP from an Usulan Pensiun
  const handlePrepareSkppFromUsulan = (usulan: UsulanPensiunRecord) => {
    const existing = bundle.skppList.find(s => s.usulanPensiunId === usulan.id);
    if (existing) {
      setSelectedSkppId(existing.id);
      setActiveTab('skpp');
      showToast(`Membuka berkas SKPP ${usulan.pegawaiNama} yang sudah ada.`, 'info');
      return;
    }
    const skpp = buildSkppFromUsulan(
      usulan,
      profile,
      bundle.skppList.length + 1,
      bundle.defaultBendaharaNama,
      bundle.defaultBendaharaNip
    );
    const updatedUsulanList = bundle.usulanList.map(u =>
      u.id === usulan.id ? { ...u, status: 'Proses SKPP' as PensiunStatus, updatedAt: new Date().toISOString() } : u
    );
    commitBundle({
      ...bundle,
      usulanList: updatedUsulanList,
      skppList: [skpp, ...bundle.skppList]
    });
    appendAuditLog(
      'BUAT_BERKAS_SKPP',
      `Membuat persiapan berkas SKPP untuk ${skpp.pegawaiNama} (Nomor: ${skpp.nomorSkpp}).`
    );
    setSelectedSkppId(skpp.id);
    setActiveTab('skpp');
    showToast(`Berkas SKPP ${skpp.pegawaiNama} siap dilengkapi.`);
  };

  const handleCreateManualSkpp = () => {
    const nowIso = new Date().toISOString();
    const year = new Date().getFullYear();
    const seq = String(bundle.skppList.length + 1).padStart(3, '0');
    const draft: SkppRecord = {
      id: `skpp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      nomorSkpp: `900/${seq}/SKPP/101.6.1.9/${year}`,
      tanggalSkpp: nowIso.slice(0, 10),
      pegawaiNama: 'NAMA PEGAWAI PENSIUN',
      pegawaiNip: '',
      pangkatGolongan: 'IV/a',
      jabatan: 'Guru',
      statusKepegawaian: 'PNS',
      unitKerja: profile.namaSekolah,
      nomorSkPensiun: '',
      tanggalSkPensiun: '',
      tmtPensiun: '',
      gajiDibayarSampaiBulan: `${year}-${String(new Date().getMonth() + 1).padStart(2, '0')}`,
      penghentianMulaiBulan: `${year}-${String(Math.min(12, new Date().getMonth() + 2)).padStart(2, '0')}`,
      gajiPokokTerakhir: 0,
      tunjanganSuamiIstri: 0,
      tunjanganAnak: 0,
      tunjanganFungsionalUmum: 0,
      tunjanganBeras: 0,
      tunjanganLainnya: 0,
      potonganIwp: 0,
      potonganPajak: 0,
      potonganLainnya: 0,
      hutangNegaraNominal: 0,
      hutangNegaraKeterangan: 'Tidak ada utang kepada negara / sekolah',
      namaBendahara: bundle.defaultBendaharaNama || profile.kepalaTU || '',
      nipBendahara: bundle.defaultBendaharaNip || profile.nipKepalaTU || '',
      status: 'Persiapan Berkas',
      checklist: createDefaultSkppChecklist(),
      createdAt: nowIso,
      updatedAt: nowIso
    };
    commitBundle({ ...bundle, skppList: [draft, ...bundle.skppList] });
    setSelectedSkppId(draft.id);
    setActiveTab('skpp');
    showToast('Draf berkas SKPP manual ditambahkan.');
  };

  const activeSkpp = useMemo(
    () => bundle.skppList.find(s => s.id === selectedSkppId) || null,
    [bundle.skppList, selectedSkppId]
  );

  const filteredSkppList = useMemo(() => {
    const q = skppSearch.trim().toLowerCase();
    return bundle.skppList.filter(s => {
      if (!q) return true;
      return `${s.pegawaiNama} ${s.pegawaiNip} ${s.nomorSkpp} ${s.status}`.toLowerCase().includes(q);
    });
  }, [bundle.skppList, skppSearch]);

  const patchSkpp = (id: string, patch: Partial<SkppRecord>) => {
    const nextList = bundle.skppList.map(s =>
      s.id === id ? { ...s, ...patch, updatedAt: new Date().toISOString() } : s
    );
    commitBundle({
      ...bundle,
      skppList: nextList,
      defaultBendaharaNama: patch.namaBendahara ?? bundle.defaultBendaharaNama,
      defaultBendaharaNip: patch.nipBendahara ?? bundle.defaultBendaharaNip
    });
  };

  const handleToggleSkppChecklist = (skppId: string, itemKey: string) => {
    const target = bundle.skppList.find(s => s.id === skppId);
    if (!target) return;
    patchSkpp(skppId, {
      checklist: target.checklist.map(c =>
        c.key === itemKey ? { ...c, checked: !c.checked } : c
      )
    });
  };

  const handleDeleteSkpp = (id: string) => {
    const nextList = bundle.skppList.filter(s => s.id !== id);
    commitBundle({ ...bundle, skppList: nextList });
    if (selectedSkppId === id) setSelectedSkppId(nextList[0]?.id || null);
    setConfirmDeleteSkppId(null);
    showToast('Berkas SKPP dihapus.');
  };

  // Exports
  const handleExportBupExcel = () => {
    const rows = filteredBupRows.map((r, idx) => ({
      No: idx + 1,
      'Nama Pegawai': r.nama,
      NIP: r.nip,
      Kategori: r.kategori === 'guru' ? 'Guru' : 'Tendik',
      Status: r.statusKepegawaian,
      'Pangkat/Gol': r.pangkatGolongan,
      Jabatan: r.jabatan,
      'Tgl Lahir': r.analysis.tanggalLahirIso || 'Belum diisi',
      'Usia Saat Ini': r.analysis.usiaDetailLabel,
      'Masa Kerja': r.analysis.masaKerjaLabel,
      'Usia BUP': `${r.analysis.usiaBup} Thn`,
      'TMT Pensiun': r.analysis.tmtPensiun || '-',
      Status_BUP: r.analysis.urgensiLabel
    }));
    const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ Keterangan: 'Tidak ada data' }]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Monitoring BUP');
    XLSX.writeFile(wb, `Monitoring_BUP_SMAN9_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast('Daftar monitoring BUP berhasil diekspor ke Excel.');
  };

  const handleExportSkppExcel = () => {
    const rows = bundle.skppList.map((s, idx) => {
      const t = computeSkppTotals(s);
      return {
        No: idx + 1,
        'No. SKPP': s.nomorSkpp,
        'Tgl SKPP': s.tanggalSkpp,
        'Nama Pegawai': s.pegawaiNama,
        NIP: s.pegawaiNip,
        'No. SK Pensiun': s.nomorSkPensiun,
        'TMT Pensiun': s.tmtPensiun,
        'Gaji Dibayar s.d.': formatYmIndo(s.gajiDibayarSampaiBulan),
        'Penghentian Mulai': formatYmIndo(s.penghentianMulaiBulan),
        'Total Kotor': t.totalKotor,
        'Total Potongan': t.totalPotongan,
        'Gaji Bersih': t.jumlahBersih,
        'Utang Negara': s.hutangNegaraNominal,
        'Bank Penyalur': s.namaBankPensiun || '',
        'No. Rekening': s.nomorRekeningPensiun || '',
        Status: s.status
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ Keterangan: 'Belum ada data SKPP' }]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekap SKPP');
    XLSX.writeFile(wb, `Rekap_SKPP_SMAN9_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast('Rekap SKPP berhasil diekspor ke Excel.');
  };

  const triggerPrint = (payload: PensiunPrintPayload) => {
    setPrintPayload(payload);
    window.setTimeout(() => window.print(), 150);
  };

  const getUrgensiBadgeCls = (u: ReturnType<typeof analyzeEmployeeBup>['urgensi']) => {
    switch (u) {
      case 'sudah_bup':
        return 'bg-rose-100 text-rose-800 border-rose-300';
      case 'kritis_12':
        return 'bg-amber-100 text-amber-900 border-amber-300';
      case 'persiapan_24':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'pantau_36':
        return 'bg-cyan-50 text-cyan-800 border-cyan-200';
      case 'data_kurang':
        return 'bg-slate-100 text-slate-600 border-slate-300';
      default:
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
  };

  const filterLabelMap: Record<BupFilterMode, string> = {
    ALL: 'Seluruh Pegawai Aktif',
    urgent_12: 'Sudah BUP / Mendekati (≤ 12 Bulan)',
    prep_24: 'Persiapan Pensiun (≤ 24 Bulan)',
    watch_36: 'Pantauan Jangka Menengah (≤ 36 Bulan)',
    missing_dob: 'Tanggal Lahir Belum Diisi'
  };

  return (
    <div className="space-y-4">
      {/* MAIN INTERACTIVE UI */}
      <div className={printPayload ? 'print:hidden space-y-4' : 'space-y-4'}>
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
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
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
                <UserMinus className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                  Usulan Pensiun, Kelengkapan Berkas &amp; SKPP
                </h1>
                <p className="text-xs text-slate-600 mt-0.5">
                  Monitoring otomatis Batas Usia Pensiun (BUP), formulir DPCP &amp; daftar periksa BKN/SIASN, hingga persiapan berkas SKPP dan klaim PT Taspen.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onOpenPensiunFolder && (
                <button
                  type="button"
                  onClick={onOpenPensiunFolder}
                  className="px-3 py-2 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-amber-700" />
                  <span>Folder Arsip Pensiun &amp; SKPP</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleCreateManualUsulan}
                className="px-3.5 py-2 text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Usulan Baru</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  commitBundle({ ...bundle });
                  appendAuditLog('SIMPAN_PENSIUN_SKPP', `Menyimpan ${bundle.usulanList.length} usulan pensiun & ${bundle.skppList.length} SKPP (${currentUser.name}).`);
                  showToast('Seluruh data usulan pensiun & SKPP tersimpan.');
                }}
                className="px-3 py-2 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-emerald-700" />
                <span>Simpan</span>
              </button>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mt-4 pt-4 border-t border-slate-100">
            <div className="bg-rose-50/70 rounded-xl p-3 border border-rose-200/80">
              <div className="text-[11px] text-rose-700 font-medium">Sudah / Lewat BUP</div>
              <div className="text-lg font-bold text-rose-900 tabular-nums mt-0.5">
                {bupSummary.sudahBup}
                <span className="text-xs font-normal text-rose-700 ml-1">pegawai</span>
              </div>
            </div>
            <div className="bg-amber-50/70 rounded-xl p-3 border border-amber-200/80">
              <div className="text-[11px] text-amber-800 font-medium">Mendekati (≤ 12 Bln)</div>
              <div className="text-lg font-bold text-amber-900 tabular-nums mt-0.5">
                {bupSummary.kritis12}
                <span className="text-xs font-normal text-amber-800 ml-1">pegawai</span>
              </div>
            </div>
            <div className="bg-blue-50/60 rounded-xl p-3 border border-blue-200/80">
              <div className="text-[11px] text-blue-700 font-medium">Persiapan (13–24 Bln)</div>
              <div className="text-lg font-bold text-blue-900 tabular-nums mt-0.5">
                {bupSummary.persiapan24}
                <span className="text-xs font-normal text-blue-700 ml-1">pegawai</span>
              </div>
            </div>
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/80">
              <div className="text-[11px] text-slate-600 font-medium">Berkas Usulan Aktif</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                {bupSummary.usulanAktif}
                <span className="text-xs font-normal text-slate-500 ml-1">usulan</span>
              </div>
            </div>
            <div className="bg-purple-50/60 rounded-xl p-3 border border-purple-200/80 col-span-2 lg:col-span-1">
              <div className="text-[11px] text-purple-700 font-medium">Persiapan SKPP</div>
              <div className="text-lg font-bold text-purple-900 tabular-nums mt-0.5">
                {bupSummary.skppAktif}
                <span className="text-xs font-normal text-purple-700 ml-1">berkas</span>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200 shadow-xs">
          {(
            [
              {
                id: 'monitoring',
                label: '1. Monitoring BUP Otomatis',
                icon: CalendarClock,
                count: bupSummary.sudahBup + bupSummary.kritis12
              },
              {
                id: 'usulan',
                label: '2. Form Usulan & Kelengkapan Pensiun',
                icon: ClipboardCheck,
                count: bundle.usulanList.length
              },
              {
                id: 'skpp',
                label: '3. Persiapan Berkas SKPP (Pasca Pensiun)',
                icon: FileCheck2,
                count: bundle.skppList.length
              }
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
                {tab.count > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                      active ? 'bg-amber-400 text-slate-900' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* ================= TAB 1: MONITORING BUP OTOMATIS ================= */}
        {activeTab === 'monitoring' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-60 max-w-full">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={bupSearch}
                    onChange={e => setBupSearch(e.target.value)}
                    placeholder="Cari nama pegawai, NIP..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <select
                  value={bupFilter}
                  onChange={e => setBupFilter(e.target.value as BupFilterMode)}
                  className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ALL">Semua Pegawai Aktif ({allBupRows.length})</option>
                  <option value="urgent_12">
                    Sudah BUP / ≤ 12 Bln ({bupSummary.sudahBup + bupSummary.kritis12})
                  </option>
                  <option value="prep_24">
                    Persiapan ≤ 24 Bln ({bupSummary.sudahBup + bupSummary.kritis12 + bupSummary.persiapan24})
                  </option>
                  <option value="watch_36">Pantauan ≤ 36 Bln</option>
                  <option value="missing_dob">Tgl Lahir Belum Diisi ({bupSummary.missingDob})</option>
                </select>
                <select
                  value={bupKategoriFilter}
                  onChange={e => setBupKategoriFilter(e.target.value as 'ALL' | 'guru' | 'tendik')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ALL">Guru &amp; Tendik</option>
                  <option value="guru">Guru (BUP 60 Thn)</option>
                  <option value="tendik">Tendik (BUP 58/60 Thn)</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportBupExcel}
                  className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Ekspor Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerPrint({
                      type: 'rekap_bup',
                      rows: filteredBupRows.map(r => ({
                        nama: r.nama,
                        nip: r.nip,
                        kategori: r.kategori,
                        statusKepegawaian: r.statusKepegawaian,
                        jabatan: r.jabatan,
                        analysis: r.analysis
                      })),
                      filterLabel: filterLabelMap[bupFilter]
                    })
                  }
                  disabled={filteredBupRows.length === 0}
                  className="px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-amber-400" />
                  <span>Cetak Rekap BUP</span>
                </button>
              </div>
            </div>

            <div className="px-4 py-2 bg-blue-50/60 border-b border-blue-100 text-[11px] text-blue-900 flex flex-wrap items-center justify-between gap-2">
              <span>
                Acuan BUP (UU No. 20/2023): <strong>Guru = 60 Tahun</strong>, <strong>Tendik Pelaksana/Administrasi = 58 Tahun</strong> (Jabatan Fungsional Madya = 60 Tahun, Utama = 65 Tahun). TMT Pensiun selalu tanggal <strong>1 bulan berikutnya</strong> setelah ulang tahun BUP.
              </span>
            </div>

            {filteredBupRows.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                Tidak ada data pegawai sesuai filter yang dipilih.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10.5px] tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Nama Pegawai &amp; Jabatan</th>
                      <th className="py-2.5 px-3 font-semibold text-center">Status</th>
                      <th className="py-2.5 px-3 font-semibold text-center">Tgl Lahir / Usia</th>
                      <th className="py-2.5 px-3 font-semibold text-center">BUP</th>
                      <th className="py-2.5 px-3 font-semibold text-center">TMT Pensiun</th>
                      <th className="py-2.5 px-3 font-semibold text-center">Keterangan</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBupRows.map(row => {
                      const existingUsulan = bundle.usulanList.find(
                        u => u.pegawaiId === row.id && u.pegawaiKategori === row.kategori
                      );
                      return (
                        <tr key={row.key} className="hover:bg-slate-50/80">
                          <td className="py-2.5 px-4">
                            <div className="font-bold text-slate-900">{row.nama}</div>
                            <div className="text-[10.5px] text-slate-500">
                              {row.nip ? `NIP. ${row.nip} · ` : ''}
                              {row.jabatan} ({row.pangkatGolongan})
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10.5px] font-semibold">
                              {row.kategori === 'guru' ? 'Guru' : 'Tendik'} · {row.statusKepegawaian}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono text-[11px]">
                            <div>{row.analysis.tanggalLahirIso || '-'}</div>
                            <div className="font-sans text-[10px] text-slate-500">
                              {row.analysis.usiaDetailLabel}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center font-semibold tabular-nums">
                            {row.analysis.usiaBup} Thn
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-900">
                            {row.analysis.tmtPensiun || '-'}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${getUrgensiBadgeCls(
                                row.analysis.urgensi
                              )}`}
                            >
                              {row.analysis.urgensiLabel}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleProposeFromBup(row)}
                              className={`px-3 py-1.5 text-[11px] font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors ${
                                existingUsulan
                                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  : row.analysis.urgensi === 'sudah_bup' || row.analysis.urgensi === 'kritis_12'
                                    ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs'
                                    : 'bg-blue-700 hover:bg-blue-800 text-white'
                              }`}
                            >
                              <span>{existingUsulan ? 'Buka Usulan' : 'Usulkan Pensiun'}</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 2: FORM USULAN & KELENGKAPAN PENSIUN ================= */}
        {activeTab === 'usulan' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left Sidebar List */}
            <aside className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-3.5 border-b border-slate-100 space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Daftar Usulan ({bundle.usulanList.length})
                  </h2>
                  <button
                    type="button"
                    onClick={handleCreateManualUsulan}
                    className="text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 px-2 py-1 rounded-md flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Baru</span>
                  </button>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={usulanSearch}
                    onChange={e => setUsulanSearch(e.target.value)}
                    placeholder="Cari nama / NIP / status..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
                {filteredUsulanList.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 space-y-2">
                    <Users className="w-7 h-7 text-slate-300 mx-auto" />
                    <p>Belum ada berkas usulan pensiun.</p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('monitoring')}
                      className="text-blue-700 font-semibold hover:underline cursor-pointer"
                    >
                      Pilih pegawai dari Monitoring BUP
                    </button>
                  </div>
                ) : (
                  filteredUsulanList.map(u => {
                    const done = u.checklist.filter(c => c.checked).length;
                    const total = u.checklist.length;
                    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
                    const active = selectedUsulanId === u.id;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setSelectedUsulanId(u.id)}
                        className={`w-full text-left p-3 space-y-1.5 transition-colors cursor-pointer ${
                          active ? 'bg-blue-50/90 border-l-4 border-l-blue-600' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">
                              {u.pegawaiNama}
                            </div>
                            <div className="text-[10.5px] text-slate-500 font-mono truncate">
                              {u.pegawaiNip || 'NIP belum diisi'} · TMT {u.tmtPensiun || '-'}
                            </div>
                          </div>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold border shrink-0 ${PENSIUN_STATUS_BADGE[u.status]}`}
                          >
                            {u.status}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-600 rounded-full transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-[10px] font-mono text-slate-500 tabular-nums shrink-0">
                            {done}/{total}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Right Detail Form & Checklist */}
            <section className="lg:col-span-8 space-y-4">
              {!activeUsulan ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500 space-y-2">
                  <ClipboardCheck className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="font-semibold text-slate-700">Pilih atau buat Usulan Pensiun terlebih dahulu.</p>
                  <p>Anda dapat menarik data otomatis dari tab Monitoring BUP Otomatis.</p>
                </div>
              ) : (
                <>
                  {/* Action Toolbar */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900">
                          {activeUsulan.pegawaiNama}
                        </h2>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${PENSIUN_STATUS_BADGE[activeUsulan.status]}`}
                        >
                          {activeUsulan.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        NIP. {activeUsulan.pegawaiNip || '-'} · {activeUsulan.statusKepegawaian} · TMT Pensiun:{' '}
                        <strong className="text-slate-800">{activeUsulan.tmtPensiun || '-'}</strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => triggerPrint({ type: 'pengantar', usulan: activeUsulan })}
                        className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Surat Pengantar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerPrint({ type: 'dpcp', usulan: activeUsulan })}
                        className="px-3 py-1.5 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 text-amber-400" />
                        <span>Cetak DPCP &amp; Ceklis</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrepareSkppFromUsulan(activeUsulan)}
                        className="px-3 py-1.5 text-xs font-bold bg-purple-700 hover:bg-purple-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span>Siapkan Berkas SKPP</span>
                      </button>
                      {confirmDeleteUsulanId === activeUsulan.id ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteUsulan(activeUsulan.id)}
                          className="px-2.5 py-1.5 text-xs font-bold bg-rose-600 text-white rounded-lg cursor-pointer"
                        >
                          Yakin Hapus?
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUsulanId(activeUsulan.id)}
                          title="Hapus usulan pensiun"
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Form Biodata & Surat */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4 text-xs">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-2">
                      I. Data Pegawai, Usia BUP &amp; SK Pensiun
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-slate-700 mb-1">Nama Lengkap (Huruf Kapital)</label>
                        <input
                          type="text"
                          value={activeUsulan.pegawaiNama}
                          onChange={e => patchUsulan(activeUsulan.id, { pegawaiNama: e.target.value.toUpperCase() })}
                          className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Status Proses Usulan</label>
                        <select
                          value={activeUsulan.status}
                          onChange={e => patchUsulan(activeUsulan.id, { status: e.target.value as PensiunStatus })}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold"
                        >
                          {PENSIUN_STATUS_OPTIONS.map(st => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">NIP</label>
                        <input
                          type="text"
                          value={activeUsulan.pegawaiNip}
                          onChange={e => patchUsulan(activeUsulan.id, { pegawaiNip: e.target.value })}
                          className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Pangkat / Golongan</label>
                        <input
                          type="text"
                          value={activeUsulan.pangkatGolongan}
                          onChange={e => patchUsulan(activeUsulan.id, { pangkatGolongan: e.target.value })}
                          className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Jabatan</label>
                        <input
                          type="text"
                          value={activeUsulan.jabatan}
                          onChange={e => patchUsulan(activeUsulan.id, { jabatan: e.target.value })}
                          className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Tanggal Lahir</label>
                        <input
                          type="date"
                          value={activeUsulan.tanggalLahir}
                          onChange={e => patchUsulan(activeUsulan.id, { tanggalLahir: e.target.value })}
                          className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Batas Usia Pensiun (BUP)</label>
                        <select
                          value={activeUsulan.usiaBup}
                          onChange={e => patchUsulan(activeUsulan.id, { usiaBup: Number(e.target.value) as 58 | 60 | 65 })}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                        >
                          <option value={58}>58 Tahun (Pelaksana / Tendik)</option>
                          <option value={60}>60 Tahun (Guru / JF Madya)</option>
                          <option value={65}>65 Tahun (JF Utama)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">TMT Pensiun (Otomatis)</label>
                        <input
                          type="date"
                          value={activeUsulan.tmtPensiun}
                          onChange={e => patchUsulan(activeUsulan.id, { tmtPensiun: e.target.value })}
                          className="w-full px-3 py-1.5 border border-blue-300 bg-blue-50/40 rounded-lg font-bold"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Jenis Pensiun</label>
                        <select
                          value={activeUsulan.jenisPensiun}
                          onChange={e => patchUsulan(activeUsulan.id, { jenisPensiun: e.target.value as PensiunJenis })}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                        >
                          {(Object.keys(PENSIUN_JENIS_LABELS) as PensiunJenis[]).map(k => (
                            <option key={k} value={k}>{PENSIUN_JENIS_LABELS[k]}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">No. Surat Pengantar Sekolah</label>
                        <input
                          type="text"
                          value={activeUsulan.nomorSuratPengantar || ''}
                          onChange={e => patchUsulan(activeUsulan.id, { nomorSuratPengantar: e.target.value })}
                          className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Gaji Pokok Terakhir (Rp)</label>
                        <input
                          type="number"
                          min={0}
                          value={activeUsulan.gajiPokokTerakhir}
                          onChange={e => patchUsulan(activeUsulan.id, { gajiPokokTerakhir: Number(e.target.value) || 0 })}
                          className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Masa Kerja Gol. (Thn / Bln)</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={0}
                            value={activeUsulan.masaKerjaGolTahun}
                            onChange={e => patchUsulan(activeUsulan.id, { masaKerjaGolTahun: Number(e.target.value) || 0 })}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                            placeholder="Thn"
                          />
                          <input
                            type="number"
                            min={0}
                            max={11}
                            value={activeUsulan.masaKerjaGolBulan}
                            onChange={e => patchUsulan(activeUsulan.id, { masaKerjaGolBulan: Number(e.target.value) || 0 })}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                            placeholder="Bln"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Bank Penyalur Pensiun</label>
                        <input
                          type="text"
                          value={activeUsulan.namaBankPensiun || ''}
                          onChange={e => patchUsulan(activeUsulan.id, { namaBankPensiun: e.target.value })}
                          placeholder="Bank Jatim / Mandiri Taspen"
                          className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">No. Rekening Pensiun</label>
                        <input
                          type="text"
                          value={activeUsulan.nomorRekeningPensiun || ''}
                          onChange={e => patchUsulan(activeUsulan.id, { nomorRekeningPensiun: e.target.value })}
                          className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                        />
                      </div>
                      <div className="sm:col-span-2 lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                        <div>
                          <label className="block font-semibold text-emerald-800 mb-1">Nomor SK Pensiun (isi setelah terbit)</label>
                          <input
                            type="text"
                            value={activeUsulan.nomorSkPensiun || ''}
                            onChange={e => patchUsulan(activeUsulan.id, { nomorSkPensiun: e.target.value })}
                            placeholder="Contoh: 00123/KEP/AA/12000/26"
                            className="w-full px-3 py-1.5 border border-emerald-300 bg-emerald-50/30 rounded-lg font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-emerald-800 mb-1">Tanggal SK Pensiun</label>
                          <input
                            type="date"
                            value={activeUsulan.tanggalSkPensiun || ''}
                            onChange={e => patchUsulan(activeUsulan.id, { tanggalSkPensiun: e.target.value })}
                            className="w-full px-3 py-1.5 border border-emerald-300 bg-emerald-50/30 rounded-lg"
                          />
                        </div>
                      </div>
                      <div className="sm:col-span-2 lg:col-span-3">
                        <label className="block font-semibold text-slate-700 mb-1">Alamat Domisili Pensiun</label>
                        <input
                          type="text"
                          value={activeUsulan.alamatPensiun || ''}
                          onChange={e => patchUsulan(activeUsulan.id, { alamatPensiun: e.target.value })}
                          className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Daftar Susunan Keluarga */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3 text-xs">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-2">
                      II. Susunan Keluarga (Tanggungan DPCP)
                    </h3>
                    {activeUsulan.daftarKeluarga.length > 0 && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border border-slate-200 rounded-lg overflow-hidden">
                          <thead className="bg-slate-50 text-[10.5px] uppercase text-slate-500">
                            <tr>
                              <th className="px-3 py-1.5">Nama</th>
                              <th className="px-3 py-1.5">Hubungan</th>
                              <th className="px-3 py-1.5">Tgl Lahir</th>
                              <th className="px-3 py-1.5">Status / Ket.</th>
                              <th className="px-2 py-1.5 w-10" />
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {activeUsulan.daftarKeluarga.map(k => (
                              <tr key={k.id}>
                                <td className="px-3 py-1.5 font-semibold">{k.nama}</td>
                                <td className="px-3 py-1.5">{k.hubungan}</td>
                                <td className="px-3 py-1.5 font-mono">{k.tanggalLahir || '-'}</td>
                                <td className="px-3 py-1.5">{k.statusNikahTanggungan}</td>
                                <td className="px-2 py-1.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveKeluarga(k.id)}
                                    className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-4">
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">Nama Anggota Keluarga</label>
                        <input
                          type="text"
                          value={newKelNama}
                          onChange={e => setNewKelNama(e.target.value)}
                          placeholder="Nama lengkap..."
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">Hubungan</label>
                        <select
                          value={newKelHub}
                          onChange={e => setNewKelHub(e.target.value as PensiunKeluargaItem['hubungan'])}
                          className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="Suami">Suami</option>
                          <option value="Istri">Istri</option>
                          <option value="Anak Kandung">Anak Kandung</option>
                          <option value="Anak Tiri">Anak Tiri</option>
                          <option value="Anak Angkat">Anak Angkat</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">Tgl Lahir</label>
                        <input
                          type="date"
                          value={newKelTgl}
                          onChange={e => setNewKelTgl(e.target.value)}
                          className="w-full px-2 py-1.5 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">Status Tanggungan</label>
                        <input
                          type="text"
                          value={newKelStatus}
                          onChange={e => setNewKelStatus(e.target.value)}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <button
                          type="button"
                          onClick={handleAddKeluarga}
                          className="w-full py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg cursor-pointer flex items-center justify-center"
                          title="Tambah anggota keluarga"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Checklist 15 Berkas Usulan Pensiun */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          III. Checklist Kelengkapan Berkas Usulan Pensiun (BKN / SIASN)
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Centang setiap dokumen yang telah diverifikasi dan catat nomor dokumen bila perlu.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCheckAllUsulan(activeUsulan.id, true)}
                          className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md cursor-pointer"
                        >
                          Centang Semua
                        </button>
                        <span className="px-2.5 py-1 text-xs font-bold bg-slate-900 text-amber-400 rounded-md tabular-nums">
                          {activeUsulan.checklist.filter(c => c.checked).length} / {activeUsulan.checklist.length}
                        </span>
                      </div>
                    </div>

                    {(['utama', 'kepegawaian', 'keluarga', 'pernyataan'] as const).map(groupKey => {
                      const items = activeUsulan.checklist.filter(c => c.kategori === groupKey);
                      return (
                        <div key={groupKey} className="space-y-1.5">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            {CHECKLIST_GROUP_LABELS[groupKey]}
                          </div>
                          <div className="space-y-1.5">
                            {items.map(item => (
                              <div
                                key={item.key}
                                className={`p-2.5 rounded-xl border transition-colors ${
                                  item.checked
                                    ? 'bg-emerald-50/70 border-emerald-200'
                                    : 'bg-slate-50 border-slate-200'
                                }`}
                              >
                                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                                  <label className="flex items-start gap-2.5 flex-1 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={item.checked}
                                      onChange={() => handleToggleChecklistItem(activeUsulan.id, item.key)}
                                      className="mt-0.5 w-4 h-4 accent-emerald-600 cursor-pointer shrink-0"
                                    />
                                    <span className={`font-medium leading-snug ${item.checked ? 'text-emerald-950' : 'text-slate-800'}`}>
                                      {item.label}
                                      {item.wajib && (
                                        <span className="ml-1.5 px-1.5 py-0.2 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[9.5px] font-bold">
                                          Wajib
                                        </span>
                                      )}
                                    </span>
                                  </label>
                                  <input
                                    type="text"
                                    value={item.nomorDokumen || ''}
                                    onChange={e =>
                                      handleUpdateChecklistField(activeUsulan.id, item.key, 'nomorDokumen', e.target.value)
                                    }
                                    placeholder="No. dokumen / catatan..."
                                    className="sm:w-52 px-2.5 py-1 text-[11px] bg-white border border-slate-300 rounded-md"
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
          </div>
        )}

        {/* ================= TAB 3: PERSIAPAN BERKAS SKPP (PASCA PENSIUN) ================= */}
        {activeTab === 'skpp' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left List */}
            <aside className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-3.5 border-b border-slate-100 space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Daftar SKPP ({bundle.skppList.length})
                  </h2>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleExportSkppExcel}
                      className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2 py-1 rounded-md cursor-pointer"
                      title="Ekspor Excel Rekap SKPP"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateManualSkpp}
                      className="text-[11px] font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 px-2 py-1 rounded-md flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Baru</span>
                    </button>
                  </div>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={skppSearch}
                    onChange={e => setSkppSearch(e.target.value)}
                    placeholder="Cari nama / No. SKPP..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
                {filteredSkppList.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 space-y-2">
                    <Wallet className="w-7 h-7 text-slate-300 mx-auto" />
                    <p>Belum ada persiapan berkas SKPP.</p>
                    <p className="text-[11px] text-slate-400">
                      Buat dari tombol <strong>Siapkan Berkas SKPP</strong> di tab Usulan Pensiun atau klik <strong>Baru</strong>.
                    </p>
                  </div>
                ) : (
                  filteredSkppList.map(s => {
                    const done = s.checklist.filter(c => c.checked).length;
                    const total = s.checklist.length;
                    const active = selectedSkppId === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedSkppId(s.id)}
                        className={`w-full text-left p-3 space-y-1 transition-colors cursor-pointer ${
                          active ? 'bg-purple-50/90 border-l-4 border-l-purple-600' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">
                              {s.pegawaiNama}
                            </div>
                            <div className="text-[10.5px] text-slate-500 font-mono truncate">
                              {s.nomorSkpp}
                            </div>
                          </div>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold border shrink-0 ${SKPP_STATUS_BADGE[s.status]}`}
                          >
                            {s.status}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10.5px] text-slate-500">
                          <span>Berhenti: {formatYmIndo(s.penghentianMulaiBulan)}</span>
                          <span className="font-mono">{done}/{total} berkas</span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Right SKPP Editor */}
            <section className="lg:col-span-8 space-y-4">
              {!activeSkpp ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500 space-y-2">
                  <FileCheck2 className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="font-semibold text-slate-700">Pilih atau buat berkas SKPP terlebih dahulu.</p>
                  <p>SKPP digunakan untuk penghentian pembayaran gaji induk &amp; kelengkapan klaim THT/pensiun PT Taspen.</p>
                </div>
              ) : (() => {
                const totals = computeSkppTotals(activeSkpp);
                return (
                  <>
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-bold text-slate-900">{activeSkpp.pegawaiNama}</h2>
                          <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${SKPP_STATUS_BADGE[activeSkpp.status]}`}>
                            {activeSkpp.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                          {activeSkpp.nomorSkpp} · Gaji bersih terakhir: <strong className="text-emerald-700">{formatRupiah(totals.jumlahBersih)}</strong>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => triggerPrint({ type: 'skpp', skpp: activeSkpp })}
                          className="px-3.5 py-1.5 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5 text-amber-400" />
                          <span>Cetak SKPP Resmi (A4)</span>
                        </button>
                        {confirmDeleteSkppId === activeSkpp.id ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteSkpp(activeSkpp.id)}
                            className="px-2.5 py-1.5 text-xs font-bold bg-rose-600 text-white rounded-lg cursor-pointer"
                          >
                            Yakin Hapus?
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSkppId(activeSkpp.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Identitas & Dasar SK Pensiun */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4 text-xs">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-2">
                        I. Identitas SKPP &amp; Dasar Penghentian Gaji
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Nomor SKPP</label>
                          <input
                            type="text"
                            value={activeSkpp.nomorSkpp}
                            onChange={e => patchSkpp(activeSkpp.id, { nomorSkpp: e.target.value })}
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Tanggal SKPP</label>
                          <input
                            type="date"
                            value={activeSkpp.tanggalSkpp}
                            onChange={e => patchSkpp(activeSkpp.id, { tanggalSkpp: e.target.value })}
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Status Berkas SKPP</label>
                          <select
                            value={activeSkpp.status}
                            onChange={e => patchSkpp(activeSkpp.id, { status: e.target.value as SkppStatus })}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold"
                          >
                            {SKPP_STATUS_OPTIONS.map(st => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block font-semibold text-slate-700 mb-1">Nama Pegawai</label>
                          <input
                            type="text"
                            value={activeSkpp.pegawaiNama}
                            onChange={e => patchSkpp(activeSkpp.id, { pegawaiNama: e.target.value.toUpperCase() })}
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-semibold"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">NIP</label>
                          <input
                            type="text"
                            value={activeSkpp.pegawaiNip}
                            onChange={e => patchSkpp(activeSkpp.id, { pegawaiNip: e.target.value })}
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">No. SK Pensiun</label>
                          <input
                            type="text"
                            value={activeSkpp.nomorSkPensiun}
                            onChange={e => patchSkpp(activeSkpp.id, { nomorSkPensiun: e.target.value })}
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Tgl SK Pensiun</label>
                          <input
                            type="date"
                            value={activeSkpp.tanggalSkPensiun}
                            onChange={e => patchSkpp(activeSkpp.id, { tanggalSkPensiun: e.target.value })}
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">TMT Pensiun</label>
                          <input
                            type="date"
                            value={activeSkpp.tmtPensiun}
                            onChange={e => patchSkpp(activeSkpp.id, { tmtPensiun: e.target.value })}
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Gaji Dibayar s.d. Bulan</label>
                          <input
                            type="month"
                            value={activeSkpp.gajiDibayarSampaiBulan}
                            onChange={e => patchSkpp(activeSkpp.id, { gajiDibayarSampaiBulan: e.target.value })}
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-rose-700 mb-1">Penghentian Mulai Bulan</label>
                          <input
                            type="month"
                            value={activeSkpp.penghentianMulaiBulan}
                            onChange={e => patchSkpp(activeSkpp.id, { penghentianMulaiBulan: e.target.value })}
                            className="w-full px-3 py-1.5 border border-rose-300 bg-rose-50/40 rounded-lg font-semibold"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Bank Penyalur Pensiun</label>
                          <input
                            type="text"
                            value={activeSkpp.namaBankPensiun || ''}
                            onChange={e => patchSkpp(activeSkpp.id, { namaBankPensiun: e.target.value })}
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">No. Rekening Pensiun</label>
                          <input
                            type="text"
                            value={activeSkpp.nomorRekeningPensiun || ''}
                            onChange={e => patchSkpp(activeSkpp.id, { nomorRekeningPensiun: e.target.value })}
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Nama Bendahara / KTU</label>
                          <input
                            type="text"
                            value={activeSkpp.namaBendahara || ''}
                            onChange={e => patchSkpp(activeSkpp.id, { namaBendahara: e.target.value })}
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">NIP Bendahara / KTU</label>
                          <input
                            type="text"
                            value={activeSkpp.nipBendahara || ''}
                            onChange={e => patchSkpp(activeSkpp.id, { nipBendahara: e.target.value })}
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Rincian Gaji Terakhir & Utang Negara */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          II. Rincian Penghasilan Terakhir &amp; Utang Negara
                        </h3>
                        <span className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg font-mono">
                          Bersih: {formatRupiah(totals.jumlahBersih)}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <div className="font-bold text-slate-700">Penghasilan Kotor ({formatRupiah(totals.totalKotor)})</div>
                          {(
                            [
                              ['gajiPokokTerakhir', 'Gaji Pokok Terakhir'],
                              ['tunjanganSuamiIstri', 'Tunjangan Suami / Istri (10%)'],
                              ['tunjanganAnak', 'Tunjangan Anak (2% / anak)'],
                              ['tunjanganFungsionalUmum', 'Tunjangan Fungsional / Umum'],
                              ['tunjanganBeras', 'Tunjangan Beras'],
                              ['tunjanganLainnya', 'Tunjangan Lainnya']
                            ] as const
                          ).map(([key, label]) => (
                            <div key={key} className="flex items-center justify-between gap-2">
                              <label className="text-slate-600">{label}</label>
                              <input
                                type="number"
                                min={0}
                                value={activeSkpp[key]}
                                onChange={e => patchSkpp(activeSkpp.id, { [key]: Number(e.target.value) || 0 })}
                                className="w-40 px-2.5 py-1 border border-slate-300 rounded-md text-right font-mono"
                              />
                            </div>
                          ))}
                        </div>

                        <div className="space-y-2">
                          <div className="font-bold text-rose-700">Potongan ({formatRupiah(totals.totalPotongan)})</div>
                          {(
                            [
                              ['potonganIwp', 'IWP (Taspen / BPJS)'],
                              ['potonganPajak', 'Pajak PPh 21'],
                              ['potonganLainnya', 'Potongan Lainnya']
                            ] as const
                          ).map(([key, label]) => (
                            <div key={key} className="flex items-center justify-between gap-2">
                              <label className="text-slate-600">{label}</label>
                              <input
                                type="number"
                                min={0}
                                value={activeSkpp[key]}
                                onChange={e => patchSkpp(activeSkpp.id, { [key]: Number(e.target.value) || 0 })}
                                className="w-40 px-2.5 py-1 border border-slate-300 rounded-md text-right font-mono"
                              />
                            </div>
                          ))}

                          <div className="pt-2 border-t border-slate-100 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <label className="font-semibold text-slate-700">Utang Negara / TGR (Rp)</label>
                              <input
                                type="number"
                                min={0}
                                value={activeSkpp.hutangNegaraNominal}
                                onChange={e => patchSkpp(activeSkpp.id, { hutangNegaraNominal: Number(e.target.value) || 0 })}
                                className="w-40 px-2.5 py-1 border border-slate-300 rounded-md text-right font-mono"
                              />
                            </div>
                            <input
                              type="text"
                              value={activeSkpp.hutangNegaraKeterangan || ''}
                              onChange={e => patchSkpp(activeSkpp.id, { hutangNegaraKeterangan: e.target.value })}
                              placeholder="Keterangan bebas/rincian utang..."
                              className="w-full px-2.5 py-1 border border-slate-300 rounded-md"
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Checklist 8 Berkas SKPP & PT Taspen */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3 text-xs">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <h3 className="text-sm font-bold text-slate-900">
                          III. Checklist Berkas SKPP &amp; Klaim PT Taspen
                        </h3>
                        <span className="px-2.5 py-1 text-xs font-bold bg-purple-900 text-amber-300 rounded-md tabular-nums">
                          {activeSkpp.checklist.filter(c => c.checked).length} / {activeSkpp.checklist.length}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {(['skpp', 'taspen'] as const).map(grp => (
                          <div key={grp} className="space-y-1.5">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              {grp === 'skpp' ? 'Berkas SKPP (Sekolah / BPKAD)' : 'Berkas Klaim THT & Pensiun (PT Taspen)'}
                            </div>
                            {activeSkpp.checklist
                              .filter(c => c.kelompok === grp)
                              .map(item => (
                                <label
                                  key={item.key}
                                  className={`p-2.5 rounded-xl border flex items-start gap-2.5 cursor-pointer ${
                                    item.checked
                                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                                      : 'bg-slate-50 border-slate-200 text-slate-800'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={item.checked}
                                    onChange={() => handleToggleSkppChecklist(activeSkpp.id, item.key)}
                                    className="mt-0.5 w-4 h-4 accent-emerald-600 shrink-0"
                                  />
                                  <span className="font-medium leading-snug">{item.label}</span>
                                </label>
                              ))}
                          </div>
                        ))}
                      </div>
                      <div className="flex items-center gap-2 pt-1 text-[11px] text-slate-500">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>
                          Pastikan SKPP diterbitkan tepat sebelum bulan TMT Pensiun ({activeSkpp.tmtPensiun || '-'}) untuk mencegah kelebihan bayar gaji induk.
                        </span>
                      </div>
                    </div>
                  </>
                );
              })()}
            </section>
          </div>
        )}
      </div>

      {/* ================= PRINTABLE OFFICIAL A4 VIEW ================= */}
      {printPayload && (
        <div className="space-y-4">
          <div className="print:hidden bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-amber-900">
              Pratinjau Cetak Resmi A4 —{' '}
              {printPayload.type === 'pengantar'
                ? 'Surat Pengantar Usulan Pensiun'
                : printPayload.type === 'dpcp'
                  ? 'DPCP & Checklist Kelengkapan Pensiun'
                  : printPayload.type === 'skpp'
                    ? 'Surat Keterangan Penghentian Pembayaran (SKPP)'
                    : 'Rekap Monitoring BUP'}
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
                onClick={() => setPrintPayload(null)}
                className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 font-semibold rounded-lg cursor-pointer"
              >
                Tutup Pratinjau
              </button>
            </div>
          </div>

          <PensiunSkppPrintSheets
            profile={profile}
            payload={printPayload}
            fallbackTtdKsUrl={fallbackTtdKsUrl}
            fallbackStempelUrl={fallbackStempelUrl}
          />
        </div>
      )}
    </div>
  );
};
