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
  createInitialProgramKerjaTuBundle,
  formatNamaGelarTu,
  URUSAN_TU_LABELS
} from '../utils/programKerjaTuPresets';
import {
  ProgramKerjaTuOfficialPrint,
  ProgramKerjaTuPrintSectionMode
} from './ProgramKerjaTuOfficialPrint';
import { PrintTypographyBar } from './PrintTypographyBar';
import {
  getPrintTypographyStyleVars,
  getScopedPrintTypographyCss,
  getStoredPrintTypography,
  PrintTypographySettings,
  saveStoredPrintTypography
} from '../utils/printTypography';
import {
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Eye,
  FileSpreadsheet,
  FileText,
  Layers,
  Network,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Send,
  Trash2,
  Users
} from 'lucide-react';

interface ProgramKerjaTuViewProps {
  profile: SchoolProfile;
  currentUser: User;
  guruList: Guru[];
  tendikList: Tendik[];
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
  onSaveToSuratKeluar: (surat: SuratKeluar, isNew: boolean) => void;
}

type WorkspaceTab =
  | 'rancangan_umum'
  | 'koordinasi_staf'
  | 'rapat_awal'
  | 'matriks_bidang'
  | 'agenda_tahunan'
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
  onSaveToSuratKeluar
}) => {
  const [bundle, setBundle] = useState<ProgramKerjaTuBundle | null>(() =>
    getStoredProgramKerjaTu()
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('rancangan_umum');
  const [paperSize, setPaperSize] = useState<PaperSizeOption>('A4');
  const [sectionMode, setSectionMode] = useState<ProgramKerjaTuPrintSectionMode>('lengkap');
  const [previewZoomPct, setPreviewZoomPct] = useState<number>(85);
  const [typography, setTypography] = useState<PrintTypographySettings>(() =>
    getStoredPrintTypography('program_kerja_tu')
  );

  // Filters for Agenda Tahunan 2026
  const [filterBulan, setFilterBulan] = useState<number>(0); // 0 = semua bulan
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchAgenda, setSearchAgenda] = useState<string>('');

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
    showToast('success', 'Program Kerja Tata Usaha 2026 berhasil disimpan ke repositori.');
  };

  const handleRegisterToSuratKeluar = () => {
    if (!bundle) return;
    const koordinatorFull = formatNamaGelarTu(bundle.koordinatorNama, bundle.koordinatorGelar);
    const newSurat: SuratKeluar = {
      id: `proker-tu-${bundle.tahun}-${Date.now()}`,
      nomorAgenda: `PROKER-TU-${bundle.tahun}`,
      nomorSurat: bundle.kodeDokumen || `421.3/014/101.6.1.9/${bundle.tahun}`,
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
    XLSX.utils.book_append_sheet(wb, wsAgenda, 'Agenda_TU_2026');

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

    XLSX.writeFile(wb, `Program_Kerja_TU_${bundle.tahun}_${bundle.koordinatorNama.replace(/\s+/g, '_')}.xlsx`);
    showToast('success', 'Matriks Rancangan & Agenda TU 2026 berhasil diekspor ke Excel.');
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
        @media print {
          @page {
            size: ${printCssSize};
            margin: 12mm 14mm 14mm 14mm;
          }
          .proker-tu-preview-zoom {
            zoom: 1 !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .proker-tu-paper {
            width: 100% !important;
            min-height: ${pageHeightMm - 26}mm !important;
            padding: 0 !important;
            margin: 0 !important;
            border: none !important;
            box-shadow: none !important;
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
              <option value="lengkap">Cetak: Laporan Lengkap (Bab I–VI)</option>
              <option value="sampul_pengesahan">Cetak: Sampul &amp; Pengesahan</option>
              <option value="rancangan_koordinasi">Cetak: Rancangan &amp; Koordinasi</option>
              <option value="rapat_awal">Cetak: Notulen Rapat Awal</option>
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
            { id: 'koordinasi_staf', label: '2. Koordinasi & Staf TU', icon: Network },
            { id: 'rapat_awal', label: '3. Rapat Awal Permulaan', icon: Users },
            { id: 'matriks_bidang', label: '4. Matriks 8 Urusan', icon: Layers },
            { id: 'agenda_tahunan', label: '5. Agenda 1 Tahun (2026)', icon: CalendarDays },
            { id: 'pratinjau_cetak', label: '6. Pratinjau & Cetak Laporan', icon: Eye }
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

      {/* TAB 2: KOORDINASI & PEMBAGIAN TUGAS STAF TU */}
      {activeTab === 'koordinasi_staf' && (
        <div className="no-print print:hidden space-y-4">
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
                      <td className="px-2.5 py-2">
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

      {/* TAB 3: RAPAT AWAL PERMULAAN TAHUN 2026 */}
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
                        keterangan: 'Undangan Tambahan'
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
                      <th className="px-2.5 py-2 text-center w-24">Hadir</th>
                      <th className="px-2.5 py-2 text-left">Keterangan</th>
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
            <button
              type="button"
              onClick={() => {
                const baru: ProgramKerjaTuBidangItem = {
                  id: `bid-${Date.now()}`,
                  kode: `TU-0${bundle.bidangProgramList.length + 1}`,
                  bidangUrusan: 'Bidang Urusan Tambahan',
                  tujuanProgram: 'Meningkatkan layanan administrasi bidang terkait',
                  kegiatanPokok: 'Rincian kegiatan utama selama tahun 2026',
                  indikatorKeberhasilan: '100% kegiatan terealisasi sesuai jadwal',
                  targetOutput: 'Laporan Pelaksanaan & Dokumen Arsip',
                  waktuPelaksanaan: 'Januari – Desember 2026',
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

      {/* TAB 6: PRATINJAU & CETAK DOKUMEN RESMI */}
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
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>
                Kertas {paperSize} ({pageWidthMm}×{pageHeightMm} mm) · siap cetak atau Simpan PDF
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
                  padding: '14mm 15mm',
                  ...typoVars
                }}
              >
                <ProgramKerjaTuOfficialPrint
                  bundle={bundle}
                  profile={profile}
                  sectionMode={sectionMode}
                  fallbackTtdKsUrl={fallbackTtdKsUrl}
                  fallbackStempelUrl={fallbackStempelUrl}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
