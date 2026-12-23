import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import {
  BarChart3,
  TrendingUp,
  Calendar,
  CalendarRange,
  GitCompareArrows,
  Inbox,
  Send,
  RotateCcw
} from 'lucide-react';
import { SuratKeluar, SuratMasuk } from '../types';

interface PersuratanMonthlyChartProps {
  suratMasuk: SuratMasuk[];
  suratKeluar: SuratKeluar[];
  onNavigate?: (tab: string) => void;
}

interface ParsedDateInfo {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  iso: string; // YYYY-MM-DD
  dateMs: number;
}

interface MonthlyVolumeDatum {
  key: string;
  label: string;
  fullLabel: string;
  masuk: number;
  keluar: number;
  total: number;
  // Used in 'compare' mode
  masukCompare?: number;
  keluarCompare?: number;
  totalCompare?: number;
}

type ChartMode = 'bar' | 'area';
type FilterMode = 'year' | 'compare' | 'range';

const BULAN_SINGKAT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
];

const BULAN_PENUH = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const MONTH_NAME_MAP: Record<string, number> = {
  januari: 1, jan: 1, january: 1,
  februari: 2, feb: 2, february: 2,
  maret: 3, mar: 3, march: 3,
  april: 4, apr: 4,
  mei: 5, may: 5,
  juni: 6, jun: 6, june: 6,
  juli: 7, jul: 7, july: 7,
  agustus: 8, agu: 8, agt: 8, aug: 8, august: 8,
  september: 9, sep: 9, sept: 9,
  oktober: 10, okt: 10, oct: 10, october: 10,
  november: 11, nov: 11, nop: 11,
  desember: 12, des: 12, dec: 12, december: 12
};

const pad2 = (n: number): string => String(n).padStart(2, '0');

const toDateInfo = (year: number, month: number, day: number): ParsedDateInfo | null => {
  if (year < 2000 || year > 2100 || month < 1 || month > 12) return null;
  const safeDay = Math.min(31, Math.max(1, day));
  const iso = `${year}-${pad2(month)}-${pad2(safeDay)}`;
  const dateMs = Date.UTC(year, month - 1, safeDay);
  return { year, month, day: safeDay, iso, dateMs };
};

const parseFullDate = (raw?: string): ParsedDateInfo | null => {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;

  // ISO: YYYY-MM-DD or YYYY/MM/DD or full ISO timestamp
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    return toDateInfo(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    return toDateInfo(Number(dmyMatch[3]), Number(dmyMatch[2]), Number(dmyMatch[1]));
  }

  // Indonesian text date: "22-Desember-2026" or "12 Januari 2026"
  const textMatch = s.toLowerCase().match(/(\d{1,2})?[\s\-/]*([a-z]{3,9})[\s\-/]+(\d{4})/);
  if (textMatch) {
    const month = MONTH_NAME_MAP[textMatch[2]];
    const year = Number(textMatch[3]);
    const day = textMatch[1] ? Number(textMatch[1]) : 1;
    if (month) return toDateInfo(year, month, day);
  }

  const parsed = Date.parse(s);
  if (Number.isFinite(parsed)) {
    const d = new Date(parsed);
    return toDateInfo(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }

  return null;
};

const getMasukDate = (s: SuratMasuk): ParsedDateInfo | null =>
  parseFullDate(s.tanggalTerima) || parseFullDate(s.tanggalSurat) || parseFullDate(s.createdAt);

const getKeluarDate = (s: SuratKeluar): ParsedDateInfo | null =>
  parseFullDate(s.tanggalSurat) || parseFullDate(s.createdAt);

const formatDateIsoLocal = (d: Date): string =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

interface CustomTooltipPayloadItem {
  dataKey?: string;
  value?: number;
  payload?: MonthlyVolumeDatum;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  filterMode: FilterMode;
  primaryYear: number;
  compareYear: number;
}

const PersuratanTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  filterMode,
  primaryYear,
  compareYear
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const datum = payload[0]?.payload;
  if (!datum) return null;

  if (filterMode === 'compare') {
    const cmpTotal = datum.totalCompare ?? 0;
    const diff = datum.total - cmpTotal;
    return (
      <div className="bg-slate-900 text-white rounded-lg border border-slate-700 shadow-xl px-3.5 py-2.5 text-xs min-w-[225px]">
        <div className="font-bold text-slate-100 border-b border-slate-700/80 pb-1.5 mb-2">
          {datum.fullLabel} ({primaryYear} vs {compareYear})
        </div>
        <div className="space-y-1.5 tabular-nums">
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-blue-300">
              <span className="w-2 h-2 rounded-xs bg-blue-500 inline-block" />
              Total Tahun {primaryYear}
            </span>
            <span className="font-mono font-bold text-white">{datum.total}</span>
          </div>
          <div className="text-[10.5px] text-slate-400 pl-3.5">
            Masuk: {datum.masuk} · Keluar: {datum.keluar}
          </div>
          <div className="flex items-center justify-between gap-4 pt-1">
            <span className="inline-flex items-center gap-1.5 text-slate-300">
              <span className="w-2 h-2 rounded-xs bg-slate-400 inline-block" />
              Total Tahun {compareYear}
            </span>
            <span className="font-mono font-bold text-slate-100">{cmpTotal}</span>
          </div>
          <div className="text-[10.5px] text-slate-400 pl-3.5">
            Masuk: {datum.masukCompare ?? 0} · Keluar: {datum.keluarCompare ?? 0}
          </div>
          <div className="pt-1.5 mt-1 border-t border-slate-700/80 flex items-center justify-between gap-4">
            <span className="text-slate-300 font-medium">Selisih Volume</span>
            <span
              className={`font-mono font-bold ${
                diff > 0 ? 'text-emerald-300' : diff < 0 ? 'text-rose-300' : 'text-slate-300'
              }`}
            >
              {diff > 0 ? `+${diff}` : diff} surat
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-slate-900 text-white rounded-lg border border-slate-700 shadow-xl px-3.5 py-2.5 text-xs min-w-[195px]">
      <div className="font-bold text-slate-100 border-b border-slate-700/80 pb-1.5 mb-2">
        {datum.fullLabel}
      </div>
      <div className="space-y-1.5 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-blue-300">
            <span className="w-2 h-2 rounded-xs bg-blue-500 inline-block" />
            Surat Masuk
          </span>
          <span className="font-mono font-bold text-white">{datum.masuk}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-amber-300">
            <span className="w-2 h-2 rounded-xs bg-amber-500 inline-block" />
            Surat Keluar
          </span>
          <span className="font-mono font-bold text-white">{datum.keluar}</span>
        </div>
        <div className="pt-1.5 mt-1 border-t border-slate-700/80 flex items-center justify-between gap-4">
          <span className="text-slate-300 font-medium">Total Volume</span>
          <span className="font-mono font-bold text-emerald-300">{datum.total} surat</span>
        </div>
      </div>
    </div>
  );
};

export const PersuratanMonthlyChart: React.FC<PersuratanMonthlyChartProps> = ({
  suratMasuk,
  suratKeluar,
  onNavigate
}) => {
  const [chartMode, setChartMode] = useState<ChartMode>('bar');
  const [filterMode, setFilterMode] = useState<FilterMode>('year');

  const parsedEntries = useMemo(() => {
    const masukDated = suratMasuk
      .map(s => getMasukDate(s))
      .filter((d): d is ParsedDateInfo => d !== null);
    const keluarDated = suratKeluar
      .map(s => getKeluarDate(s))
      .filter((d): d is ParsedDateInfo => d !== null);
    return { masukDated, keluarDated };
  }, [suratMasuk, suratKeluar]);

  const availableYears = useMemo(() => {
    const set = new Set<number>();
    const currentYear = new Date().getFullYear();
    set.add(currentYear);
    set.add(currentYear - 1);
    parsedEntries.masukDated.forEach(d => set.add(d.year));
    parsedEntries.keluarDated.forEach(d => set.add(d.year));
    return Array.from(set).sort((a, b) => b - a);
  }, [parsedEntries]);

  const dataBounds = useMemo(() => {
    const all = [...parsedEntries.masukDated, ...parsedEntries.keluarDated];
    if (all.length === 0) {
      const now = new Date();
      return {
        minIso: `${now.getFullYear()}-01-01`,
        maxIso: formatDateIsoLocal(now)
      };
    }
    let min = all[0];
    let max = all[0];
    for (const d of all) {
      if (d.dateMs < min.dateMs) min = d;
      if (d.dateMs > max.dateMs) max = d;
    }
    return { minIso: min.iso, maxIso: max.iso };
  }, [parsedEntries]);

  const [selectedYear, setSelectedYear] = useState<number>(() => {
    const years = new Set<number>();
    suratMasuk.forEach(s => {
      const d = getMasukDate(s);
      if (d) years.add(d.year);
    });
    suratKeluar.forEach(s => {
      const d = getKeluarDate(s);
      if (d) years.add(d.year);
    });
    const sorted = Array.from(years).sort((a, b) => b - a);
    return sorted[0] ?? new Date().getFullYear();
  });

  const [compareYear, setCompareYear] = useState<number>(() => {
    const years = new Set<number>();
    suratMasuk.forEach(s => {
      const d = getMasukDate(s);
      if (d) years.add(d.year);
    });
    suratKeluar.forEach(s => {
      const d = getKeluarDate(s);
      if (d) years.add(d.year);
    });
    const sorted = Array.from(years).sort((a, b) => b - a);
    const primary = sorted[0] ?? new Date().getFullYear();
    return sorted[1] ?? primary - 1;
  });

  const [rangeStart, setRangeStart] = useState<string>(() => {
    const y = new Date().getFullYear();
    return `${y}-01-01`;
  });
  const [rangeEnd, setRangeEnd] = useState<string>(() => formatDateIsoLocal(new Date()));

  const activeYear = availableYears.includes(selectedYear)
    ? selectedYear
    : availableYears[0];
  const activeCompareYear = availableYears.includes(compareYear)
    ? compareYear
    : availableYears.find(y => y !== activeYear) ?? activeYear - 1;

  const isRangeInverted = filterMode === 'range' && Boolean(rangeStart && rangeEnd && rangeStart > rangeEnd);

  const chartData: MonthlyVolumeDatum[] = useMemo(() => {
    if (filterMode === 'year') {
      const masukCounts = new Array<number>(12).fill(0);
      const keluarCounts = new Array<number>(12).fill(0);

      for (const d of parsedEntries.masukDated) {
        if (d.year === activeYear) masukCounts[d.month - 1] += 1;
      }
      for (const d of parsedEntries.keluarDated) {
        if (d.year === activeYear) keluarCounts[d.month - 1] += 1;
      }

      return BULAN_SINGKAT.map((shortLabel, idx) => ({
        key: `${activeYear}-${pad2(idx + 1)}`,
        label: shortLabel,
        fullLabel: `${BULAN_PENUH[idx]} ${activeYear}`,
        masuk: masukCounts[idx],
        keluar: keluarCounts[idx],
        total: masukCounts[idx] + keluarCounts[idx]
      }));
    }

    if (filterMode === 'compare') {
      const mPrimary = new Array<number>(12).fill(0);
      const kPrimary = new Array<number>(12).fill(0);
      const mCmp = new Array<number>(12).fill(0);
      const kCmp = new Array<number>(12).fill(0);

      for (const d of parsedEntries.masukDated) {
        if (d.year === activeYear) mPrimary[d.month - 1] += 1;
        if (d.year === activeCompareYear) mCmp[d.month - 1] += 1;
      }
      for (const d of parsedEntries.keluarDated) {
        if (d.year === activeYear) kPrimary[d.month - 1] += 1;
        if (d.year === activeCompareYear) kCmp[d.month - 1] += 1;
      }

      return BULAN_SINGKAT.map((shortLabel, idx) => ({
        key: `cmp-${idx + 1}`,
        label: shortLabel,
        fullLabel: BULAN_PENUH[idx],
        masuk: mPrimary[idx],
        keluar: kPrimary[idx],
        total: mPrimary[idx] + kPrimary[idx],
        masukCompare: mCmp[idx],
        keluarCompare: kCmp[idx],
        totalCompare: mCmp[idx] + kCmp[idx]
      }));
    }

    // Custom date range mode: chronological month buckets from start to end
    const startInfo = parseFullDate(rangeStart) || parseFullDate(dataBounds.minIso);
    const endInfo = parseFullDate(rangeEnd) || parseFullDate(dataBounds.maxIso);
    if (!startInfo || !endInfo || startInfo.dateMs > endInfo.dateMs) {
      return [];
    }

    const buckets = new Map<string, MonthlyVolumeDatum>();
    const startMonthIdx = startInfo.year * 12 + (startInfo.month - 1);
    const endMonthIdx = endInfo.year * 12 + (endInfo.month - 1);
    const spanMonths = endMonthIdx - startMonthIdx + 1;

    // Pre-populate continuous monthly axis when span is up to 36 months
    if (spanMonths <= 36) {
      for (let idx = startMonthIdx; idx <= endMonthIdx; idx++) {
        const y = Math.floor(idx / 12);
        const m = (idx % 12) + 1;
        const key = `${y}-${pad2(m)}`;
        const showYr = startInfo.year !== endInfo.year || spanMonths > 12;
        buckets.set(key, {
          key,
          label: showYr ? `${BULAN_SINGKAT[m - 1]} '${String(y).slice(-2)}` : BULAN_SINGKAT[m - 1],
          fullLabel: `${BULAN_PENUH[m - 1]} ${y}`,
          masuk: 0,
          keluar: 0,
          total: 0
        });
      }
    }

    for (const d of parsedEntries.masukDated) {
      if (d.dateMs < startInfo.dateMs || d.dateMs > endInfo.dateMs) continue;
      const key = `${d.year}-${pad2(d.month)}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          key,
          label: `${BULAN_SINGKAT[d.month - 1]} '${String(d.year).slice(-2)}`,
          fullLabel: `${BULAN_PENUH[d.month - 1]} ${d.year}`,
          masuk: 0,
          keluar: 0,
          total: 0
        };
        buckets.set(key, bucket);
      }
      bucket.masuk += 1;
      bucket.total += 1;
    }

    for (const d of parsedEntries.keluarDated) {
      if (d.dateMs < startInfo.dateMs || d.dateMs > endInfo.dateMs) continue;
      const key = `${d.year}-${pad2(d.month)}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          key,
          label: `${BULAN_SINGKAT[d.month - 1]} '${String(d.year).slice(-2)}`,
          fullLabel: `${BULAN_PENUH[d.month - 1]} ${d.year}`,
          masuk: 0,
          keluar: 0,
          total: 0
        };
        buckets.set(key, bucket);
      }
      bucket.keluar += 1;
      bucket.total += 1;
    }

    return Array.from(buckets.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [filterMode, parsedEntries, activeYear, activeCompareYear, rangeStart, rangeEnd, dataBounds]);

  const summary = useMemo(() => {
    const totalMasuk = chartData.reduce((acc, d) => acc + d.masuk, 0);
    const totalKeluar = chartData.reduce((acc, d) => acc + d.keluar, 0);
    const grandTotal = totalMasuk + totalKeluar;
    const totalCompare = chartData.reduce((acc, d) => acc + (d.totalCompare ?? 0), 0);
    const diff = grandTotal - totalCompare;
    const diffPct =
      totalCompare > 0
        ? Math.round((diff / totalCompare) * 1000) / 10
        : null;

    const peak = chartData.reduce<MonthlyVolumeDatum | null>(
      (best, cur) => (!best || cur.total > best.total ? cur : best),
      null
    );
    const activeMonths = chartData.filter(d => d.total > 0).length;
    const avgPerActiveMonth =
      activeMonths > 0 ? Math.round((grandTotal / activeMonths) * 10) / 10 : 0;

    return {
      totalMasuk,
      totalKeluar,
      grandTotal,
      totalCompare,
      diff,
      diffPct,
      peakLabel: peak && peak.total > 0 ? peak.fullLabel : '-',
      peakValue: peak ? peak.total : 0,
      avgPerActiveMonth
    };
  }, [chartData]);

  const applyRangePreset = (preset: '3m' | '6m' | '1y' | 'all') => {
    if (preset === 'all') {
      setRangeStart(dataBounds.minIso);
      setRangeEnd(dataBounds.maxIso);
      return;
    }
    const anchor = parseFullDate(dataBounds.maxIso);
    const end = anchor ? new Date(anchor.year, anchor.month - 1, anchor.day) : new Date();
    const start = new Date(end.getFullYear(), end.getMonth(), 1);
    if (preset === '3m') start.setMonth(start.getMonth() - 2);
    if (preset === '6m') start.setMonth(start.getMonth() - 5);
    if (preset === '1y') start.setMonth(start.getMonth() - 11);
    setRangeStart(formatDateIsoLocal(start));
    setRangeEnd(formatDateIsoLocal(end));
  };

  const hasAnyVisibleData =
    filterMode === 'compare'
      ? summary.grandTotal > 0 || summary.totalCompare > 0
      : summary.grandTotal > 0;

  const chartTitle =
    filterMode === 'compare'
      ? `Perbandingan Volume Surat: ${activeYear} vs ${activeCompareYear}`
      : filterMode === 'range'
        ? 'Rekapitulasi Surat Berdasarkan Rentang Tanggal'
        : `Rekapitulasi Bulanan Surat Masuk & Keluar (${activeYear})`;

  const chartSubtitle =
    filterMode === 'compare'
      ? `Membandingkan total volume bulanan tahun ${activeYear} terhadap tahun ${activeCompareYear} (Jan–Des)`
      : filterMode === 'range'
        ? `Periode ${rangeStart || '...'} s.d. ${rangeEnd || '...'} · Dikelompokkan otomatis per bulan`
        : 'Ringkasan volume persuratan sepanjang Januari–Desember untuk pemantauan pimpinan';

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-3">
      {/* Header Row */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{chartTitle}</h3>
          <p className="text-xs text-slate-500 mt-0.5">{chartSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Filter Mode Tabs */}
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setFilterMode('year')}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                filterMode === 'year'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 text-blue-600" />
              <span>Per Tahun</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('compare')}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                filterMode === 'compare'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GitCompareArrows className="w-3.5 h-3.5 text-emerald-600" />
              <span>Bandingkan</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('range')}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                filterMode === 'range'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarRange className="w-3.5 h-3.5 text-amber-600" />
              <span>Rentang Tanggal</span>
            </button>
          </div>

          {/* Chart Type Toggle */}
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setChartMode('bar')}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                chartMode === 'bar'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 text-blue-600" />
              <span>Batang</span>
            </button>
            <button
              type="button"
              onClick={() => setChartMode('area')}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                chartMode === 'area'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 text-amber-600" />
              <span>Tren</span>
            </button>
          </div>
        </div>
      </div>

      {/* Filter Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/80 border border-slate-200/80 rounded-lg px-3 py-2 text-xs">
        {filterMode === 'year' && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-600 font-medium">Pilih Tahun:</span>
            <select
              value={activeYear}
              onChange={e => setSelectedYear(Number(e.target.value))}
              aria-label="Pilih tahun rekapitulasi"
              className="px-2.5 py-1 bg-white border border-slate-300 rounded-md font-semibold text-slate-900 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              {availableYears.map(year => (
                <option key={year} value={year}>
                  Tahun {year}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap items-center gap-1 pl-1">
              {availableYears.slice(0, 4).map(year => (
                <button
                  key={year}
                  type="button"
                  onClick={() => setSelectedYear(year)}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold cursor-pointer transition-colors ${
                    year === activeYear
                      ? 'bg-blue-600 text-white'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {year}
                </button>
              ))}
            </div>
          </div>
        )}

        {filterMode === 'compare' && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-600 font-medium">Tahun Utama:</span>
            <select
              value={activeYear}
              onChange={e => setSelectedYear(Number(e.target.value))}
              aria-label="Pilih tahun utama"
              className="px-2.5 py-1 bg-white border border-blue-300 rounded-md font-semibold text-blue-900 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              {availableYears.map(year => (
                <option key={year} value={year}>
                  Tahun {year}
                </option>
              ))}
            </select>
            <span className="text-slate-400 font-semibold">vs</span>
            <span className="text-slate-600 font-medium">Tahun Pembanding:</span>
            <select
              value={activeCompareYear}
              onChange={e => setCompareYear(Number(e.target.value))}
              aria-label="Pilih tahun pembanding"
              className="px-2.5 py-1 bg-white border border-slate-300 rounded-md font-semibold text-slate-800 focus:outline-none focus:border-slate-500 cursor-pointer"
            >
              {availableYears.map(year => (
                <option key={year} value={year}>
                  Tahun {year}
                </option>
              ))}
            </select>
          </div>
        )}

        {filterMode === 'range' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <label htmlFor="chart-range-start" className="text-slate-600 font-medium">
                Dari:
              </label>
              <input
                id="chart-range-start"
                type="date"
                value={rangeStart}
                onChange={e => setRangeStart(e.target.value)}
                className="px-2 py-1 bg-white border border-slate-300 rounded-md font-mono text-[11px] text-slate-900 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <label htmlFor="chart-range-end" className="text-slate-600 font-medium">
                s.d.:
              </label>
              <input
                id="chart-range-end"
                type="date"
                value={rangeEnd}
                onChange={e => setRangeEnd(e.target.value)}
                className="px-2 py-1 bg-white border border-slate-300 rounded-md font-mono text-[11px] text-slate-900 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => applyRangePreset('3m')}
                className="px-2 py-0.5 rounded bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
              >
                3 Bulan
              </button>
              <button
                type="button"
                onClick={() => applyRangePreset('6m')}
                className="px-2 py-0.5 rounded bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
              >
                6 Bulan
              </button>
              <button
                type="button"
                onClick={() => applyRangePreset('1y')}
                className="px-2 py-0.5 rounded bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
              >
                1 Tahun
              </button>
              <button
                type="button"
                onClick={() => applyRangePreset('all')}
                className="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[11px] font-semibold text-blue-800 cursor-pointer inline-flex items-center gap-1"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span>Semua</span>
              </button>
            </div>
          </div>
        )}

        {/* Quick Navigation */}
        {onNavigate && (
          <div className="flex items-center gap-3 text-[11px] font-medium ml-auto">
            <button
              type="button"
              onClick={() => onNavigate('surat-masuk')}
              className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
            >
              <Inbox className="w-3 h-3" />
              <span>Agenda Masuk</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('surat-keluar')}
              className="inline-flex items-center gap-1 text-amber-700 hover:text-amber-900 hover:underline cursor-pointer"
            >
              <Send className="w-3 h-3" />
              <span>Agenda Keluar</span>
            </button>
          </div>
        )}
      </div>

      {isRangeInverted && (
        <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
          Tanggal awal melebihi tanggal akhir. Silakan sesuaikan rentang tanggal agar grafik dapat ditampilkan.
        </div>
      )}

      {/* Legend Bar */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold text-slate-600">
        {filterMode === 'compare' ? (
          <>
            <span className="inline-flex items-center gap-1.5 text-blue-900">
              <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 inline-block" />
              Total Tahun {activeYear}
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-2.5 h-2.5 rounded-xs bg-slate-400 inline-block" />
              Total Tahun {activeCompareYear}
            </span>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5 text-blue-900">
              <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 inline-block" />
              Surat Masuk
            </span>
            <span className="inline-flex items-center gap-1.5 text-amber-900">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
              Surat Keluar
            </span>
          </>
        )}
      </div>

      {/* Chart Area */}
      {!hasAnyVisibleData ? (
        <div className="h-[250px] flex flex-col items-center justify-center text-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-4">
          <BarChart3 className="w-8 h-8 text-slate-300 mb-2" />
          <p className="text-xs font-semibold text-slate-700">
            {filterMode === 'range'
              ? 'Belum ada catatan surat pada rentang tanggal yang dipilih.'
              : filterMode === 'compare'
                ? `Belum ada catatan surat pada tahun ${activeYear} maupun ${activeCompareYear}.`
                : `Belum ada catatan surat masuk atau keluar pada tahun ${activeYear}.`}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Pilih tahun atau rentang tanggal lain yang memiliki riwayat surat untuk membandingkan volume.
          </p>
          {filterMode === 'range' && (
            <button
              type="button"
              onClick={() => applyRangePreset('all')}
              className="mt-3 px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-100 border border-slate-300 rounded-md text-slate-700 cursor-pointer"
            >
              Tampilkan Semua Data Surat
            </button>
          )}
        </div>
      ) : (
        <div className="w-full h-[270px]">
          <ResponsiveContainer width="100%" height="100%">
            {chartMode === 'bar' ? (
              <BarChart
                data={chartData}
                margin={{ top: 10, right: 12, left: -12, bottom: 2 }}
                barGap={4}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                  tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ fill: '#f1f5f9' }}
                  content={
                    <PersuratanTooltip
                      filterMode={filterMode}
                      primaryYear={activeYear}
                      compareYear={activeCompareYear}
                    />
                  }
                />
                {filterMode === 'compare' ? (
                  <>
                    <Bar
                      dataKey="total"
                      name={`Tahun ${activeYear}`}
                      fill="#2563eb"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                    />
                    <Bar
                      dataKey="totalCompare"
                      name={`Tahun ${activeCompareYear}`}
                      fill="#94a3b8"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                    />
                  </>
                ) : (
                  <>
                    <Bar
                      dataKey="masuk"
                      name="Surat Masuk"
                      fill="#2563eb"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                    />
                    <Bar
                      dataKey="keluar"
                      name="Surat Keluar"
                      fill="#f59e0b"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                    />
                  </>
                )}
              </BarChart>
            ) : (
              <AreaChart
                data={chartData}
                margin={{ top: 10, right: 12, left: -12, bottom: 2 }}
              >
                <defs>
                  <linearGradient id="suratMasukFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="suratKeluarFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="suratCompareFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#64748b" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#64748b" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                  tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                />
                <Tooltip
                  content={
                    <PersuratanTooltip
                      filterMode={filterMode}
                      primaryYear={activeYear}
                      compareYear={activeCompareYear}
                    />
                  }
                />
                {filterMode === 'compare' ? (
                  <>
                    <Area
                      type="monotone"
                      dataKey="total"
                      name={`Tahun ${activeYear}`}
                      stroke="#2563eb"
                      strokeWidth={2.2}
                      fill="url(#suratMasukFill)"
                      activeDot={{ r: 5 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="totalCompare"
                      name={`Tahun ${activeCompareYear}`}
                      stroke="#64748b"
                      strokeWidth={2}
                      strokeDasharray="4 3"
                      fill="url(#suratCompareFill)"
                      activeDot={{ r: 4 }}
                    />
                  </>
                ) : (
                  <>
                    <Area
                      type="monotone"
                      dataKey="masuk"
                      name="Surat Masuk"
                      stroke="#2563eb"
                      strokeWidth={2.2}
                      fill="url(#suratMasukFill)"
                      activeDot={{ r: 5 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="keluar"
                      name="Surat Keluar"
                      stroke="#d97706"
                      strokeWidth={2.2}
                      fill="url(#suratKeluarFill)"
                      activeDot={{ r: 5 }}
                    />
                  </>
                )}
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>
      )}

      {/* Summary Footer Strip */}
      <div className="pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
        {filterMode === 'compare' ? (
          <>
            <div>
              <div className="text-[11px] text-slate-500">Total Tahun {activeYear}</div>
              <div className="text-sm font-bold font-mono text-blue-700 mt-0.5">
                {summary.grandTotal} surat
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Total Tahun {activeCompareYear}</div>
              <div className="text-sm font-bold font-mono text-slate-700 mt-0.5">
                {summary.totalCompare} surat
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Perubahan Volume</div>
              <div
                className={`text-sm font-bold font-mono mt-0.5 ${
                  summary.diff > 0
                    ? 'text-emerald-700'
                    : summary.diff < 0
                      ? 'text-rose-700'
                      : 'text-slate-700'
                }`}
              >
                {summary.diff > 0 ? `+${summary.diff}` : summary.diff} surat
                {summary.diffPct !== null && (
                  <span className="text-[11px] ml-1">
                    ({summary.diffPct > 0 ? `+${summary.diffPct}%` : `${summary.diffPct}%`})
                  </span>
                )}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Bulan Terpadat ({activeYear})</div>
              <div className="text-sm font-bold text-slate-900 mt-0.5 truncate">
                {summary.peakLabel}{' '}
                {summary.peakValue > 0 && (
                  <span className="font-mono text-emerald-700">({summary.peakValue})</span>
                )}
              </div>
            </div>
          </>
        ) : (
          <>
            <div>
              <div className="text-[11px] text-slate-500">
                Surat Masuk {filterMode === 'year' ? `(${activeYear})` : '(Periode)'}
              </div>
              <div className="text-sm font-bold font-mono text-blue-700 mt-0.5">
                {summary.totalMasuk} surat
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">
                Surat Keluar {filterMode === 'year' ? `(${activeYear})` : '(Periode)'}
              </div>
              <div className="text-sm font-bold font-mono text-amber-700 mt-0.5">
                {summary.totalKeluar} surat
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Bulan Terpadat</div>
              <div className="text-sm font-bold text-slate-900 mt-0.5 truncate">
                {summary.peakLabel}{' '}
                {summary.peakValue > 0 && (
                  <span className="font-mono text-emerald-700">({summary.peakValue})</span>
                )}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Rata-rata / Bulan Aktif</div>
              <div className="text-sm font-bold font-mono text-slate-900 mt-0.5">
                {summary.avgPerActiveMonth} surat
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
