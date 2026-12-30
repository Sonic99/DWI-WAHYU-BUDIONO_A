import React, { useMemo, useState } from 'react';
import {
  DailyPresensiRecord,
  PresensiConfig,
  PresensiEmployeeItem,
  SchoolProfile
} from '../types';
import {
  buildPrincipalMonthlyAttendanceAnalysis,
  exportPresensiKsAnalysisToExcel,
  NAMA_BULAN_ID,
  normalizePresensiAtasanJabatan,
  PRESENSI_PREDICATE_SCALE,
  RankedEmployeePresensiAnalysis,
  resolvePresensiSignatureDateLabel,
  SkpSikapRating
} from '../utils/presensiBkd';
import {
  getPrintTypographyStyleVars,
  getScopedPrintTypographyCss,
  PrintTypographySettings
} from '../utils/printTypography';
import { OfficialKopSurat } from './OfficialKopSurat';
import { OfficialMergedSignatureBlock } from './PresensiIndividualReportModal';
import { PrintTypographyBar } from './PrintTypographyBar';
import {
  AlertTriangle,
  ArrowDownUp,
  Award,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileSpreadsheet,
  FileUp,
  Printer,
  Search,
  ShieldAlert,
  TrendingUp,
  X
} from 'lucide-react';

export interface PresensiKsAnalysisModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: SchoolProfile;
  config: PresensiConfig;
  employees: PresensiEmployeeItem[];
  attendanceMap: Record<string, Record<string, DailyPresensiRecord>>;
  selectedYear: number;
  selectedMonth: number;
  bulanLabel: string;
  daysCount: number;
  onChangePeriod: (year: number, month: number) => void;
  paperSize: 'F4' | 'A4';
  onChangePaperSize: (size: 'F4' | 'A4') => void;
  orientation: 'landscape' | 'portrait';
  onChangeOrientation: (orient: 'landscape' | 'portrait') => void;
  includeTtdStamp: boolean;
  onChangeIncludeTtdStamp: (val: boolean) => void;
  resolvedTtdUrl?: string;
  resolvedStempelUrl?: string;
  onChangeTanggalPengesahan: (iso: string) => void;
  typography: PrintTypographySettings;
  onChangeTypography: (next: PrintTypographySettings) => void;
  onOpenIndividual: (empId: string) => void;
  onOpenImportModal: () => void;
  onTriggerPrint: () => void;
}

const formatRupiahCompact = (n: number): string =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(Math.round(n || 0));

const SKP_TONE_CLASSES: Record<SkpSikapRating, string> = {
  'Di Atas Ekspektasi': 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'Sesuai Ekspektasi': 'bg-teal-50 text-teal-800 border-teal-200',
  'Butuh Perbaikan': 'bg-amber-50 text-amber-800 border-amber-200',
  'Di Bawah Ekspektasi': 'bg-rose-50 text-rose-800 border-rose-200',
  'Belum Dinilai': 'bg-slate-50 text-slate-600 border-slate-200'
};

const GRADE_SURFACE_CLASSES: Record<string, string> = {
  A: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  B: 'bg-teal-50 text-teal-900 border-teal-200',
  C: 'bg-sky-50 text-sky-900 border-sky-200',
  D: 'bg-amber-50 text-amber-900 border-amber-200',
  E: 'bg-rose-50 text-rose-900 border-rose-200',
  UNRECORDED: 'bg-slate-50 text-slate-600 border-slate-200'
};

export const PresensiKsAnalysisModal: React.FC<PresensiKsAnalysisModalProps> = ({
  isOpen,
  onClose,
  profile,
  config,
  employees,
  attendanceMap,
  selectedYear,
  selectedMonth,
  bulanLabel,
  daysCount,
  onChangePeriod,
  paperSize,
  onChangePaperSize,
  orientation,
  onChangeOrientation,
  includeTtdStamp,
  onChangeIncludeTtdStamp,
  resolvedTtdUrl,
  resolvedStempelUrl,
  onChangeTanggalPengesahan,
  typography,
  onChangeTypography,
  onOpenIndividual,
  onOpenImportModal,
  onTriggerPrint
}) => {
  const [kategoriFilter, setKategoriFilter] = useState<'ALL' | 'Guru' | 'Karyawan / Tendik'>('ALL');
  const [gradeFilter, setGradeFilter] = useState<'ALL' | 'A' | 'B' | 'C' | 'D' | 'E' | 'UNRECORDED'>('ALL');
  const [sortDirection, setSortDirection] = useState<'best-first' | 'worst-first'>('best-first');
  const [searchQuery, setSearchQuery] = useState('');

  const analysis = useMemo(
    () =>
      buildPrincipalMonthlyAttendanceAnalysis({
        employees,
        attendanceMap,
        config,
        year: selectedYear,
        month1To12: selectedMonth,
        kategoriFilter
      }),
    [employees, attendanceMap, config, selectedYear, selectedMonth, kategoriFilter]
  );

  const displayedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = [...analysis.rankedEmployees];

    if (sortDirection === 'worst-first') {
      const recorded = list.filter(i => i.hasRecordedData).reverse();
      const unrecorded = list.filter(i => !i.hasRecordedData);
      list = [...recorded, ...unrecorded];
    }

    if (gradeFilter !== 'ALL') {
      list = list.filter(item =>
        gradeFilter === 'UNRECORDED'
          ? !item.hasRecordedData
          : item.hasRecordedData && item.predicate.grade === gradeFilter
      );
    }

    if (q) {
      list = list.filter(
        item =>
          (item.summary.employee.nama || '').toLowerCase().includes(q) ||
          (item.summary.employee.nip || '').toLowerCase().includes(q) ||
          (item.summary.employee.jabatan || '').toLowerCase().includes(q)
      );
    }

    return list;
  }, [analysis.rankedEmployees, sortDirection, gradeFilter, searchQuery]);

  if (!isOpen) return null;

  const sheetWidthMm =
    orientation === 'landscape'
      ? paperSize === 'F4'
        ? '314mm'
        : '281mm'
      : paperSize === 'F4'
      ? '199mm'
      : '194mm';

  const skpPositiveCount =
    (analysis.skpDistribution.find(s => s.rating === 'Di Atas Ekspektasi')?.count || 0) +
    (analysis.skpDistribution.find(s => s.rating === 'Sesuai Ekspektasi')?.count || 0);
  const skpAttentionCount =
    (analysis.skpDistribution.find(s => s.rating === 'Butuh Perbaikan')?.count || 0) +
    (analysis.skpDistribution.find(s => s.rating === 'Di Bawah Ekspektasi')?.count || 0);

  const renderEmpQuickRow = (item: RankedEmployeePresensiAnalysis, tone: 'best' | 'attention') => (
    <div
      key={item.summary.employee.id}
      className="flex items-center justify-between gap-2.5 py-1.5 px-2.5 rounded border border-slate-200 bg-white text-[11px]"
    >
      <div className="min-w-0 flex items-center gap-2">
        <span
          className={`w-6 h-6 rounded flex items-center justify-center font-mono font-bold text-[10px] shrink-0 border ${
            tone === 'best'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          #{item.rank}
        </span>
        <div className="min-w-0">
          <div className="font-bold text-slate-900 truncate">{item.summary.employee.nama}</div>
          <div className="text-[9.5px] text-slate-600 truncate">
            {item.summary.employee.kategori} · {item.summary.persentaseHadir}% hadir ·{' '}
            {item.summary.terlambatHari > 0
              ? `${item.summary.totalMenitTerlambat}m telat`
              : '0m telat'}
            {item.summary.alpa > 0 ? ` · ${item.summary.alpa} Alpa` : ''}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="text-right">
          <div
            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border tabular-nums ${
              GRADE_SURFACE_CLASSES[item.predicate.grade]
            }`}
          >
            {item.predicate.grade} · {item.skpRef.skorDisiplin}
          </div>
          <div className="text-[9px] text-slate-500 mt-0.5">{item.skpRef.skpRating}</div>
        </div>
        <button
          type="button"
          onClick={() => onOpenIndividual(item.summary.employee.id)}
          className="print:hidden px-2 py-1 text-[10px] font-semibold rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 cursor-pointer whitespace-nowrap"
          title={`Buka Rapor Presensi ${item.summary.employee.nama}`}
        >
          Rapor
        </button>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/80 flex items-center justify-center p-2 sm:p-4 print:static print:bg-white print:p-0">
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-[97vw] w-full max-h-[95vh] flex flex-col overflow-hidden print:max-h-none print:border-none print:shadow-none">
        {/* Top Studio Control Bar */}
        <div className="px-4 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2.5 shrink-0 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClipboardCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">
                Analisa Kehadiran Bulanan untuk Kepala Sekolah &amp; Acuan SKP
              </div>
              <div className="text-[11px] text-slate-300 truncate">
                {config.namaSubUnit} · Periode {bulanLabel} {selectedYear} · Peringkat Terbaik → Terburuk
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Period Picker */}
            <div className="flex items-center gap-1 bg-slate-800 border border-slate-600 rounded-lg px-2 py-1">
              <Calendar className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <select
                value={selectedMonth}
                onChange={e => onChangePeriod(selectedYear, Number(e.target.value))}
                className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer"
                aria-label="Bulan Analisa KS"
              >
                {NAMA_BULAN_ID.map((m, idx) => (
                  <option key={m} value={idx + 1} className="text-slate-900">
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={selectedYear}
                onChange={e => onChangePeriod(Number(e.target.value), selectedMonth)}
                className="bg-transparent text-xs font-mono font-bold text-emerald-200 focus:outline-none cursor-pointer"
                aria-label="Tahun Analisa KS"
              >
                {[2025, 2026, 2027].map(y => (
                  <option key={y} value={y} className="text-slate-900">
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <PrintTypographyBar value={typography} onChange={onChangeTypography} />

            <select
              value={paperSize}
              onChange={e => onChangePaperSize(e.target.value as 'F4' | 'A4')}
              className="bg-slate-800 border border-slate-600 text-white text-xs rounded-lg px-2 py-1.5"
              aria-label="Ukuran Kertas"
            >
              <option value="F4">Kertas F4 / Folio</option>
              <option value="A4">Kertas A4</option>
            </select>

            <select
              value={orientation}
              onChange={e => onChangeOrientation(e.target.value as 'landscape' | 'portrait')}
              className="bg-slate-800 border border-slate-600 text-white text-xs rounded-lg px-2 py-1.5"
              aria-label="Orientasi Cetak"
            >
              <option value="landscape">Landscape</option>
              <option value="portrait">Portrait</option>
            </select>

            <label className="flex items-center gap-1.5 text-xs bg-slate-800 border border-slate-600 px-2.5 py-1.5 rounded-lg cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={includeTtdStamp}
                onChange={e => onChangeIncludeTtdStamp(e.target.checked)}
              />
              <span>TTD &amp; Stempel</span>
            </label>

            <div className="flex items-center gap-1.5 text-xs bg-slate-800 border border-slate-600 px-2 py-1 rounded-lg">
              <span className="text-slate-300 font-semibold whitespace-nowrap">Tgl TTD:</span>
              <input
                type="date"
                aria-label="Tanggal Pengesahan Analisa KS"
                value={config.tanggalPengesahanIso || ''}
                onChange={e => onChangeTanggalPengesahan(e.target.value)}
                className="bg-slate-900 border border-slate-600 text-white rounded px-1.5 py-0.5 font-mono text-xs tabular-nums"
              />
              {config.tanggalPengesahanIso && (
                <button
                  type="button"
                  onClick={() => onChangeTanggalPengesahan('')}
                  className="text-[11px] text-amber-300 hover:text-amber-200 underline cursor-pointer"
                >
                  Auto
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => exportPresensiKsAnalysisToExcel(analysis, config)}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              title="Ekspor Analisa KS, Peringkat Terbaik-Terburuk, dan Acuan Nilai SKP ke Excel"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Ekspor Excel KS</span>
            </button>

            <button
              type="button"
              onClick={onTriggerPrint}
              className="px-3.5 py-1.5 bg-sky-400 hover:bg-sky-300 text-slate-950 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Analisa KS</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              aria-label="Tutup Analisa KS"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Interactive Filter Strip (Hidden when Printing) */}
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0 print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Cari nama pegawai, NIP, jabatan..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <select
              value={kategoriFilter}
              onChange={e =>
                setKategoriFilter(e.target.value as 'ALL' | 'Guru' | 'Karyawan / Tendik')
              }
              className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold bg-white text-slate-800"
              aria-label="Filter Kategori Pegawai"
            >
              <option value="ALL">Semua GTK ({employees.length})</option>
              <option value="Guru">Khusus Guru</option>
              <option value="Karyawan / Tendik">Khusus Karyawan / Tendik</option>
            </select>

            <select
              value={gradeFilter}
              onChange={e =>
                setGradeFilter(
                  e.target.value as 'ALL' | 'A' | 'B' | 'C' | 'D' | 'E' | 'UNRECORDED'
                )
              }
              className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold bg-white text-slate-800"
              aria-label="Filter Predikat Pegawai"
            >
              <option value="ALL">Semua Predikat (A–E)</option>
              <option value="A">Predikat A · Sangat Baik</option>
              <option value="B">Predikat B · Baik</option>
              <option value="C">Predikat C · Cukup</option>
              <option value="D">Predikat D · Kurang</option>
              <option value="E">Predikat E · Pembinaan Khusus</option>
              <option value="UNRECORDED">Belum Ada Data</option>
            </select>

            <button
              type="button"
              onClick={() =>
                setSortDirection(d => (d === 'best-first' ? 'worst-first' : 'best-first'))
              }
              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ArrowDownUp className="w-3.5 h-3.5 text-emerald-700" />
              <span>
                {sortDirection === 'best-first'
                  ? 'Urut: Terbaik → Terburuk'
                  : 'Urut: Terburuk → Terbaik'}
              </span>
            </button>
          </div>

          <div className="text-[11px] text-slate-600 tabular-nums">
            Menampilkan <strong>{displayedRows.length}</strong> dari{' '}
            <strong>{analysis.totalEmployees}</strong> GTK · Tercatat:{' '}
            <strong>{analysis.recordedEmployeesCount}</strong>
          </div>
        </div>

        {/* Scrollable Sheet Container */}
        <div className="p-3 sm:p-5 overflow-auto flex-1 bg-slate-200 print:bg-white print:p-0">
          <style>{`
            ${getScopedPrintTypographyCss('.presensi-ks-sheet-scope')}
          `}</style>

          {/* Empty State Banner when Period Has No Attendance Logs Yet */}
          {analysis.recordedEmployeesCount === 0 && (
            <div className="mx-auto mb-3 max-w-4xl bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 print:hidden">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-950">
                  <div className="font-bold">
                    Belum Ada Rekam Presensi Terisi untuk {bulanLabel} {selectedYear}
                  </div>
                  <div className="text-amber-800 mt-0.5">
                    Impor file Excel Log E-Presensi BKD atau catat presensi harian agar analisa SKP, peringkat Terbaik–Terburuk, dan rekomendasi KS terisi presisi sesuai data nyata.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenImportModal}
                className="px-3 py-1.5 bg-amber-700 hover:bg-amber-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <FileUp className="w-3.5 h-3.5" />
                <span>Impor Excel {bulanLabel}</span>
              </button>
            </div>
          )}

          {/* Printable Executive Document */}
          <div
            id="printable-presensi-ks-analisa"
            className="presensi-ks-sheet-scope bg-white text-slate-900 mx-auto p-5 sm:p-6 border border-slate-300 shadow-lg print:border-none print:shadow-none print:p-0"
            style={{
              width: sheetWidthMm,
              ...getPrintTypographyStyleVars(typography)
            }}
          >
            <OfficialKopSurat profile={profile} compact dense />

            {/* Document Title */}
            <div className="text-center mt-2 mb-3 pb-2 border-b border-slate-900">
              <h2 className="text-[13.5px] font-extrabold uppercase tracking-wide text-slate-950">
                ANALISA KEHADIRAN PEGAWAI BULANAN &amp; PERTIMBANGAN KEPALA SEKOLAH
              </h2>
              <div className="text-[10.5px] font-semibold text-slate-700 mt-0.5">
                Acuan Penilaian Perilaku Kerja SKP, Peringkat Kedisiplinan &amp; Tindak Lanjut Pembinaan GTK · Periode{' '}
                {bulanLabel} {selectedYear}
              </div>
              <div className="text-[9.5px] text-slate-600 mt-0.5 tabular-nums">
                {config.namaSubUnit} · Jam Dinas Baku Sen–Kam {config.defaultJamMasuk}–{config.defaultJamPulang}{' '}
                {config.zonaWaktu} · Jum&apos;at {config.defaultJamMasuk}–{config.defaultJamPulangJumat}{' '}
                {config.zonaWaktu} · {analysis.recordedEmployeesCount}/{analysis.totalEmployees} GTK Tercatat
              </div>
            </div>

            {/* Executive Narrative for KS */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 mb-3">
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                Ringkasan Pertimbangan Kepala Sekolah (Pejabat Penilai SKP)
              </div>
              <p className="text-[10.5px] leading-relaxed text-slate-800">
                {analysis.executiveSummaryNarrative}
              </p>
            </div>

            {/* Unboxed Clean 4-Metric KPI Grid (Hairline 1px borders, tabular-nums) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-3">
              <div className="border border-slate-200 rounded-lg p-2.5 bg-white">
                <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
                  Rata-rata Kehadiran
                </div>
                <div className="text-xl font-black text-emerald-800 mt-0.5 font-mono tabular-nums">
                  {analysis.avgPersentaseHadir}%
                </div>
                <div className="text-[9.5px] text-slate-600 mt-0.5 tabular-nums">
                  Tepat Waktu: {analysis.onTimeRatioPct}% · {analysis.totalHadirTepat} hr hadir
                </div>
              </div>

              <div className="border border-slate-200 rounded-lg p-2.5 bg-white">
                <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
                  Indeks Disiplin SKP
                </div>
                <div className="text-xl font-black text-slate-900 mt-0.5 font-mono tabular-nums">
                  {analysis.avgSkorDisiplin}
                  <span className="text-xs font-semibold text-slate-500">/100</span>
                </div>
                <div className="text-[9.5px] text-slate-600 mt-0.5 tabular-nums">
                  Guru {analysis.guruStats.avgSkorDisiplin} · Tendik {analysis.tendikStats.avgSkorDisiplin}
                </div>
              </div>

              <div className="border border-slate-200 rounded-lg p-2.5 bg-white">
                <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
                  Kelayakan Sikap SKP
                </div>
                <div className="text-xl font-black text-teal-800 mt-0.5 font-mono tabular-nums">
                  {skpPositiveCount}
                  <span className="text-xs font-semibold text-slate-500">
                    /{analysis.recordedEmployeesCount} GTK
                  </span>
                </div>
                <div className="text-[9.5px] text-slate-600 mt-0.5 tabular-nums">
                  Di Atas / Sesuai Ekspektasi · {skpAttentionCount} perlu perbaikan
                </div>
              </div>

              <div className="border border-slate-200 rounded-lg p-2.5 bg-white">
                <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
                  Pelanggaran &amp; Dampak TPP
                </div>
                <div className="text-xl font-black text-rose-800 mt-0.5 font-mono tabular-nums">
                  {analysis.totalAlpa} Alpa
                </div>
                <div className="text-[9.5px] text-slate-600 mt-0.5 tabular-nums">
                  {analysis.totalMenitTerlambat}m telat · {analysis.totalMenitPulangAwal}m pulang awal ·{' '}
                  {formatRupiahCompact(analysis.totalPotonganTppRp)}
                </div>
              </div>
            </div>

            {/* Predicate Distribution + Unit Comparison + SKP Reference Guide */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 mb-3">
              {/* Predicate A-E Distribution */}
              <div className="lg:col-span-7 border border-slate-200 rounded-lg p-2.5 bg-white">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-700">
                    Sebaran Predikat Kehadiran (Terbaik A → Pembinaan E)
                  </span>
                  <span className="text-[9.5px] text-slate-500 tabular-nums">
                    {analysis.totalEmployees} GTK
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {PRESENSI_PREDICATE_SCALE.map(scale => {
                    const dist = analysis.predicateDistribution.find(d => d.grade === scale.grade);
                    const count = dist?.count || 0;
                    const pct = dist?.pct || 0;
                    return (
                      <div
                        key={scale.grade}
                        className={`border rounded p-1.5 text-center ${GRADE_SURFACE_CLASSES[scale.grade]}`}
                      >
                        <div className="text-[10px] font-bold leading-tight">
                          {scale.grade} · {scale.label}
                        </div>
                        <div className="text-base font-black font-mono tabular-nums mt-0.5">
                          {count}
                        </div>
                        <div className="text-[9px] opacity-80 font-mono tabular-nums">{pct}%</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Guru vs Tendik & Acuan SKP Summary */}
              <div className="lg:col-span-5 border border-slate-200 rounded-lg p-2.5 bg-white">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Acuan Nilai Sikap / Perilaku Kerja SKP
                </div>
                <table className="w-full border-collapse text-[9.5px]">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-bold">
                      <th className="border border-slate-200 px-2 py-1 text-left">Predikat Hadir</th>
                      <th className="border border-slate-200 px-2 py-1 text-left">Acuan SKP / Sikap</th>
                      <th className="border border-slate-200 px-2 py-1 text-center">Jml</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-200 px-2 py-1 font-bold text-emerald-800">
                        A (Sangat Baik)
                      </td>
                      <td className="border border-slate-200 px-2 py-1">Di Atas Ekspektasi (95–100)</td>
                      <td className="border border-slate-200 px-2 py-1 text-center font-mono font-bold tabular-nums">
                        {analysis.predicateDistribution.find(d => d.grade === 'A')?.count || 0}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-200 px-2 py-1 font-bold text-teal-800">
                        B (Baik)
                      </td>
                      <td className="border border-slate-200 px-2 py-1">Sesuai Ekspektasi (85–94,9)</td>
                      <td className="border border-slate-200 px-2 py-1 text-center font-mono font-bold tabular-nums">
                        {analysis.predicateDistribution.find(d => d.grade === 'B')?.count || 0}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-200 px-2 py-1 font-bold text-amber-800">
                        C / D (Cukup–Kurang)
                      </td>
                      <td className="border border-slate-200 px-2 py-1">Butuh Perbaikan (58–84,9)</td>
                      <td className="border border-slate-200 px-2 py-1 text-center font-mono font-bold tabular-nums">
                        {(analysis.predicateDistribution.find(d => d.grade === 'C')?.count || 0) +
                          (analysis.predicateDistribution.find(d => d.grade === 'D')?.count || 0)}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-200 px-2 py-1 font-bold text-rose-800">
                        E (Pembinaan Khusus)
                      </td>
                      <td className="border border-slate-200 px-2 py-1">Di Bawah Ekspektasi (&lt;65)</td>
                      <td className="border border-slate-200 px-2 py-1 text-center font-mono font-bold tabular-nums">
                        {analysis.predicateDistribution.find(d => d.grade === 'E')?.count || 0}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* 3 Strategic Pillars for KS: Dipertahankan, Ditingkatkan, Dinaikkan */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 mb-3">
              {/* 1. Hal yang Perlu Dipertahankan */}
              <div className="border border-emerald-200 bg-emerald-50/40 rounded-lg p-3">
                <div className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wide text-emerald-900 pb-1.5 mb-2 border-b border-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>1. Hal yang Perlu Dipertahankan</span>
                </div>
                <ul className="space-y-1.5 text-[10px] leading-snug text-slate-800 list-disc pl-4">
                  {analysis.dipertahankan.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>

              {/* 2. Hal yang Perlu Ditingkatkan */}
              <div className="border border-amber-200 bg-amber-50/40 rounded-lg p-3">
                <div className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wide text-amber-900 pb-1.5 mb-2 border-b border-amber-200">
                  <TrendingUp className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>2. Hal yang Perlu Ditingkatkan</span>
                </div>
                <ul className="space-y-1.5 text-[10px] leading-snug text-slate-800 list-disc pl-4">
                  {analysis.ditingkatkan.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>

              {/* 3. Hal yang Perlu Dinaikkan */}
              <div className="border border-rose-200 bg-rose-50/40 rounded-lg p-3">
                <div className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wide text-rose-900 pb-1.5 mb-2 border-b border-rose-200">
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                  <span>3. Hal yang Perlu Dinaikkan</span>
                </div>
                <ul className="space-y-1.5 text-[10px] leading-snug text-slate-800 list-disc pl-4">
                  {analysis.dinaikkan.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Spotlight: Peringkat Terbaik vs Prioritas Pembinaan KS */}
            {analysis.recordedEmployeesCount > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 mb-3">
                <div className="border border-slate-200 rounded-lg p-2.5 bg-slate-50/60">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-900">
                      <Award className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Peringkat Teratas · Teladan Kedisiplinan</span>
                    </div>
                    <span className="text-[9px] text-slate-500">Top {analysis.topPerformers.length}</span>
                  </div>
                  <div className="space-y-1.5">
                    {analysis.topPerformers.map(item => renderEmpQuickRow(item, 'best'))}
                  </div>
                </div>

                <div className="border border-slate-200 rounded-lg p-2.5 bg-slate-50/60">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-rose-900">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-700" />
                      <span>Prioritas Pembinaan &amp; Pemantauan KS</span>
                    </div>
                    <span className="text-[9px] text-slate-500">
                      {analysis.attentionRequired.length} GTK
                    </span>
                  </div>
                  {analysis.attentionRequired.length === 0 ? (
                    <div className="text-[10.5px] text-emerald-800 bg-white border border-emerald-200 rounded p-2.5">
                      Seluruh pegawai tercatat memenuhi predikat Baik/Sangat Baik tanpa catatan Alpa maupun keterlambatan signifikan bulan ini.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {analysis.attentionRequired.slice(0, 5).map(item => renderEmpQuickRow(item, 'attention'))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Complete Ranked Table: Peringkat Kehadiran & Predikat Pegawai (Terbaik -> Terburuk) */}
            <div className="mb-3">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-900">
                  Daftar Peringkat Kehadiran, Predikat &amp; Acuan Nilai SKP Pegawai (
                  {sortDirection === 'best-first' ? 'Terbaik → Terburuk' : 'Terburuk → Terbaik'})
                </h3>
                <div className="text-[9.5px] text-slate-600">
                  Guru: {analysis.guruStats.avgPersentaseHadir}% ({analysis.guruStats.recordedCount} GTK) ·
                  Tendik: {analysis.tendikStats.avgPersentaseHadir}% ({analysis.tendikStats.recordedCount} GTK)
                </div>
              </div>

              <table className="presensi-ks-table w-full border-collapse text-[9px]">
                <thead>
                  <tr className="bg-slate-900 text-white text-center font-bold">
                    <th className="border border-slate-700 py-1.5 px-1 w-10">Peringkat</th>
                    <th className="border border-slate-700 py-1.5 px-2 text-left min-w-[155px]">
                      Nama Pegawai / NIP / Jabatan
                    </th>
                    <th className="border border-slate-700 py-1.5 px-1 w-16">Unit</th>
                    <th className="border border-slate-700 py-1.5 px-1 w-9" title="Hari Kerja Efektif">
                      Efektif
                    </th>
                    <th className="border border-slate-700 py-1.5 px-1 w-9" title="Hadir Tepat Waktu">
                      Tepat
                    </th>
                    <th className="border border-slate-700 py-1.5 px-1 w-14" title="Terlambat (Hari / Menit)">
                      Telat
                    </th>
                    <th className="border border-slate-700 py-1.5 px-1 w-11" title="Pulang Awal (Menit)">
                      P.Awal
                    </th>
                    <th className="border border-slate-700 py-1.5 px-1 w-14" title="Dinas Luar / Lupa Absen / Sakit-Izin-Cuti">
                      DL/LA/SIC
                    </th>
                    <th className="border border-slate-700 py-1.5 px-1 w-9" title="Tanpa Keterangan (Alpa)">
                      Alpa
                    </th>
                    <th className="border border-slate-700 py-1.5 px-1 w-11">Hadir %</th>
                    <th className="border border-slate-700 py-1.5 px-1.5 w-28">
                      Predikat (A–E)
                    </th>
                    <th className="border border-slate-700 py-1.5 px-1.5 w-32 text-left">
                      Skor &amp; Acuan SKP / Sikap
                    </th>
                    <th className="border border-slate-700 py-1.5 px-2 text-left min-w-[150px]">
                      Pertimbangan &amp; Tindak Lanjut KS
                    </th>
                    <th className="border border-slate-700 py-1.5 px-1 w-12 print:hidden">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={14}
                        className="border border-slate-200 py-6 text-center text-slate-500 text-xs"
                      >
                        Tidak ada pegawai yang sesuai dengan filter saat ini.
                      </td>
                    </tr>
                  ) : (
                    displayedRows.map((item, idx) => {
                      const emp = item.summary.employee;
                      const sic = item.summary.sakit + item.summary.izin + item.summary.cuti;
                      const gradeCls = item.hasRecordedData
                        ? GRADE_SURFACE_CLASSES[item.predicate.grade]
                        : GRADE_SURFACE_CLASSES.UNRECORDED;
                      const noteSummary =
                        item.improvementPoints[0] ||
                        item.strengthPoints[0] ||
                        item.skpRef.rekomendasiPenilaianKs;

                      return (
                        <tr
                          key={emp.id}
                          className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}
                        >
                          <td className="border border-slate-300 px-1 py-1 text-center font-mono font-bold tabular-nums">
                            {item.rank !== null ? `#${item.rank}` : '—'}
                          </td>
                          <td className="border border-slate-300 px-2 py-1 leading-tight">
                            <div className="font-bold text-slate-950">{emp.nama}</div>
                            <div className="text-[8px] font-mono text-slate-600 tabular-nums">
                              NIP. {emp.nip}
                            </div>
                            <div className="text-[8px] text-slate-500 truncate max-w-[190px]">
                              {emp.jabatan}
                            </div>
                          </td>
                          <td className="border border-slate-300 px-1 py-1 text-center leading-tight">
                            <div className="font-semibold text-slate-800">
                              {emp.kategori === 'Guru' ? 'Guru' : 'Tendik'}
                            </div>
                            <div className="text-[8px] text-slate-500">{emp.statusKepegawaian}</div>
                          </td>
                          <td className="border border-slate-300 px-1 py-1 text-center font-mono tabular-nums">
                            {item.summary.hariKerjaEfektif}
                          </td>
                          <td className="border border-slate-300 px-1 py-1 text-center font-mono font-bold text-emerald-800 tabular-nums">
                            {item.summary.hadirTepat}
                          </td>
                          <td className="border border-slate-300 px-1 py-1 text-center font-mono tabular-nums">
                            {item.summary.terlambatHari > 0 ? (
                              <span className="text-amber-800 font-semibold">
                                {item.summary.terlambatHari}hr/{item.summary.totalMenitTerlambat}m
                              </span>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>
                          <td className="border border-slate-300 px-1 py-1 text-center font-mono tabular-nums">
                            {item.summary.totalMenitPulangAwal > 0 ? (
                              <span className="text-amber-800 font-semibold">
                                {item.summary.totalMenitPulangAwal}m
                              </span>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>
                          <td className="border border-slate-300 px-1 py-1 text-center font-mono tabular-nums text-[8.5px]">
                            {item.summary.dinasLuar}/{item.summary.lupaAbsen}/{sic}
                          </td>
                          <td
                            className={`border border-slate-300 px-1 py-1 text-center font-mono font-bold tabular-nums ${
                              item.summary.pelanggaranSerius
                                ? 'bg-rose-100 text-rose-900'
                                : item.summary.alpa > 0
                                ? 'bg-rose-50 text-rose-800'
                                : 'text-slate-500'
                            }`}
                          >
                            {item.summary.alpa}
                            {item.summary.pelanggaranSerius && (
                              <span className="ml-0.5 px-0.5 rounded bg-rose-700 text-white text-[7px] font-extrabold">
                                PS
                              </span>
                            )}
                          </td>
                          <td className="border border-slate-300 px-1 py-1 text-center font-mono font-extrabold tabular-nums">
                            {item.hasRecordedData ? `${item.summary.persentaseHadir}%` : '—'}
                          </td>
                          <td className={`border border-slate-300 px-1.5 py-1 text-center ${gradeCls}`}>
                            <div className="font-extrabold leading-tight">
                              {item.hasRecordedData
                                ? `${item.predicate.grade} · ${item.predicate.label}`
                                : 'Belum Ada Data'}
                            </div>
                          </td>
                          <td className="border border-slate-300 px-1.5 py-1 leading-tight">
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className={`inline-block px-1 py-0.5 rounded border text-[8px] font-bold ${
                                  SKP_TONE_CLASSES[item.skpRef.skpRating]
                                }`}
                              >
                                {item.skpRef.skpRating}
                              </span>
                              <span className="font-mono font-bold text-[8.5px] tabular-nums text-slate-800">
                                {item.hasRecordedData ? item.skpRef.skorDisiplin : '—'}
                              </span>
                            </div>
                          </td>
                          <td className="border border-slate-300 px-2 py-1 leading-snug text-[8.5px]">
                            <div className="font-bold text-slate-900">
                              {item.skpRef.kategoriTindakan}
                            </div>
                            <div className="text-slate-600">{noteSummary}</div>
                          </td>
                          <td className="border border-slate-300 px-1 py-1 text-center print:hidden">
                            <button
                              type="button"
                              onClick={() => onOpenIndividual(emp.id)}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-slate-300 bg-white hover:bg-emerald-50 hover:border-emerald-300 text-[8.5px] font-semibold text-slate-800 cursor-pointer"
                              title={`Lihat & Edit Rapor Individu ${emp.nama}`}
                            >
                              <span>Rapor</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer Methodology & Signatures */}
            <div className="mt-3 pt-2 border-t border-slate-300 flex flex-col sm:flex-row items-start justify-between gap-4 text-[9px]">
              <div className="border border-slate-300 rounded px-2.5 py-2 max-w-xl space-y-1 bg-slate-50/50">
                <div className="font-bold uppercase text-slate-900">
                  Metodologi Peringkat &amp; Konversi Acuan SKP Kepala Sekolah
                </div>
                <div>
                  <strong>Urutan Peringkat Terbaik → Terburuk:</strong> Ditentukan berdasarkan tingkat Predikat (A→E), status Pelanggaran Serius (≥3 Alpa/bulan), skor disiplin, dan persentase kehadiran (Hadir, Terlambat, Dinas Luar, &amp; Cuti dihitung setara masuk; Lupa Absen dengan masuk/pulang dihitung 0,5 hari; Izin/Force Majeur &lt;3× ket. sama tidak dihitung, ≥3× ket. sama dihitung 1 Alpa).
                </div>
                <div>
                  <strong>Acuan Nilai SKP / Predikat (Persentase Kehadiran · DL &amp; Cuti = Masuk):</strong> A (≥98%) = <em>Di Atas Ekspektasi</em> · B (92–97,9%) = <em>Sesuai Ekspektasi</em> · C–D (75–91,9%) = <em>Butuh Perbaikan</em> · E (&lt;75% atau <strong>≥3 Alpa/bln = Pelanggaran Serius</strong>, penalti skor -15/kelipatan maks -40, skor akhir maks. 59,9) = <em>Di Bawah Ekspektasi</em>.
                </div>
              </div>

              <div className="flex gap-8 items-start self-end sm:self-start">
                <OfficialMergedSignatureBlock
                  topLabel="Mengetahui,"
                  jabatan="Koordinator Tata Usaha"
                  nama={config.ttdOperatorNama}
                  nip={config.ttdOperatorNip}
                  includeStampAndTtd={false}
                  compact
                />

                <OfficialMergedSignatureBlock
                  topLabel={resolvePresensiSignatureDateLabel(config, daysCount, bulanLabel, selectedYear)}
                  jabatan={normalizePresensiAtasanJabatan(
                    config.ttdAtasanJabatan,
                    profile.namaSekolah
                  )}
                  nama={config.ttdAtasanNama}
                  nip={config.ttdAtasanNip}
                  schoolName={profile.namaSekolah}
                  includeStampAndTtd={includeTtdStamp}
                  resolvedTtdUrl={resolvedTtdUrl}
                  resolvedStempelUrl={resolvedStempelUrl}
                  compact
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
