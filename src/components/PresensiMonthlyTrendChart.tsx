import React, { useMemo, useState } from 'react';
import {
  DailyPresensiRecord,
  PresensiConfig,
  PresensiEmployeeItem
} from '../types';
import {
  calculateEmployeeMonthlySummary,
  isValidIsoDateKey,
  NAMA_BULAN_ID
} from '../utils/presensiBkd';
import { BarChart3, TrendingUp } from 'lucide-react';

interface PresensiMonthlyTrendChartProps {
  employees: PresensiEmployeeItem[];
  attendanceMap: Record<string, Record<string, DailyPresensiRecord>>;
  config: PresensiConfig;
  selectedYear: number;
  selectedMonth: number;
  onSelectMonth: (month1To12: number) => void;
}

export interface MonthlyTrendDatum {
  month: number;
  bulanSingkat: string;
  bulanPenuh: string;
  hadirGuruPct: number;
  hadirTendikPct: number;
  hadirSemuaPct: number;
  hadirTepatHari: number;
  terlambatHari: number;
  dinasLuarHari: number;
  izinSakitCutiHari: number;
  alpaHari: number;
  avgMenitTelat: number;
  isRecorded: boolean;
}

type ChartViewMode = 'trend' | 'composition';

const BULAN_SINGKAT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des'
];

const SVG_W = 840;
const SVG_H = 228;
const PAD_L = 44;
const PAD_R = 16;
const PAD_T = 18;
const PAD_B = 30;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

export const PresensiMonthlyTrendChart: React.FC<PresensiMonthlyTrendChartProps> = ({
  employees,
  attendanceMap,
  config,
  selectedYear,
  selectedMonth,
  onSelectMonth
}) => {
  const [viewMode, setViewMode] = useState<ChartViewMode>('trend');
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);

  const safeEmployees = useMemo(
    () =>
      (Array.isArray(employees) ? employees : []).filter(
        (e): e is PresensiEmployeeItem => Boolean(e && typeof e === 'object' && e.id)
      ),
    [employees]
  );

  const safeAttendanceMap = useMemo(
    () =>
      attendanceMap && typeof attendanceMap === 'object' && !Array.isArray(attendanceMap)
        ? attendanceMap
        : {},
    [attendanceMap]
  );

  const monthlySeries: MonthlyTrendDatum[] = useMemo(() => {
    if (safeEmployees.length === 0) {
      return BULAN_SINGKAT.map((b, idx) => ({
        month: idx + 1,
        bulanSingkat: b,
        bulanPenuh: `${NAMA_BULAN_ID[idx]} ${selectedYear}`,
        hadirGuruPct: 0,
        hadirTendikPct: 0,
        hadirSemuaPct: 0,
        hadirTepatHari: 0,
        terlambatHari: 0,
        dinasLuarHari: 0,
        izinSakitCutiHari: 0,
        alpaHari: 0,
        avgMenitTelat: 0,
        isRecorded: false
      }));
    }

    const recordedMonths = new Set<number>();
    const yearPrefix = `${selectedYear}-`;
    for (const emp of safeEmployees) {
      const recs = safeAttendanceMap[emp.id];
      if (!recs || typeof recs !== 'object' || Array.isArray(recs)) continue;
      for (const dateKey of Object.keys(recs)) {
        if (typeof dateKey === 'string' && dateKey.startsWith(yearPrefix) && isValidIsoDateKey(dateKey)) {
          const mNum = Number(dateKey.slice(5, 7));
          if (mNum >= 1 && mNum <= 12) {
            recordedMonths.add(mNum);
          }
        }
      }
    }

    const guruEmps = safeEmployees.filter(e => e.kategori === 'Guru');
    const tendikEmps = safeEmployees.filter(e => e.kategori !== 'Guru');

    return BULAN_SINGKAT.map((bShort, idx) => {
      const m = idx + 1;
      if (!recordedMonths.has(m)) {
        return {
          month: m,
          bulanSingkat: bShort,
          bulanPenuh: `${NAMA_BULAN_ID[idx]} ${selectedYear}`,
          hadirGuruPct: 0,
          hadirTendikPct: 0,
          hadirSemuaPct: 0,
          hadirTepatHari: 0,
          terlambatHari: 0,
          dinasLuarHari: 0,
          izinSakitCutiHari: 0,
          alpaHari: 0,
          avgMenitTelat: 0,
          isRecorded: false
        };
      }

      const guruSums = guruEmps.map(emp =>
        calculateEmployeeMonthlySummary(emp, safeAttendanceMap[emp.id], config, selectedYear, m)
      );
      const tendikSums = tendikEmps.map(emp =>
        calculateEmployeeMonthlySummary(emp, safeAttendanceMap[emp.id], config, selectedYear, m)
      );
      const allSums = [...guruSums, ...tendikSums];

      const avg = (list: typeof allSums) => {
        if (list.length === 0) return 0;
        const val = list.reduce((acc, s) => acc + s.persentaseHadir, 0) / list.length;
        return Math.round(val * 10) / 10;
      };

      const hadirTepatHari = allSums.reduce((acc, s) => acc + s.hadirTepat, 0);
      const terlambatHari = allSums.reduce((acc, s) => acc + s.terlambatHari, 0);
      const dinasLuarHari = allSums.reduce((acc, s) => acc + s.dinasLuar, 0);
      const izinSakitCutiHari = allSums.reduce(
        (acc, s) => acc + s.sakit + s.izin + s.cuti,
        0
      );
      const alpaHari = allSums.reduce((acc, s) => acc + s.alpa, 0);
      const totalMenitTelat = allSums.reduce((acc, s) => acc + s.totalMenitTerlambat, 0);

      return {
        month: m,
        bulanSingkat: bShort,
        bulanPenuh: `${NAMA_BULAN_ID[idx]} ${selectedYear}`,
        hadirGuruPct: avg(guruSums),
        hadirTendikPct: avg(tendikSums),
        hadirSemuaPct: avg(allSums),
        hadirTepatHari,
        terlambatHari,
        dinasLuarHari,
        izinSakitCutiHari,
        alpaHari,
        avgMenitTelat:
          allSums.length > 0 ? Math.round((totalMenitTelat / allSums.length) * 10) / 10 : 0,
        isRecorded: true
      };
    });
  }, [safeEmployees, safeAttendanceMap, config, selectedYear]);

  const yearlyInsights = useMemo(() => {
    if (monthlySeries.length === 0 || safeEmployees.length === 0) {
      return {
        avgGuru: 0,
        avgTendik: 0,
        bestMonthLabel: '-',
        bestMonthPct: 0,
        activeDatum: monthlySeries[selectedMonth - 1]
      };
    }
    const recorded = monthlySeries.filter(d => d.isRecorded);
    const basis = recorded.length > 0 ? recorded : monthlySeries;
    const avgGuru =
      recorded.length > 0
        ? Math.round((basis.reduce((a, d) => a + d.hadirGuruPct, 0) / basis.length) * 10) / 10
        : 0;
    const avgTendik =
      recorded.length > 0
        ? Math.round((basis.reduce((a, d) => a + d.hadirTendikPct, 0) / basis.length) * 10) / 10
        : 0;
    const best = basis.reduce((prev, cur) =>
      cur.hadirSemuaPct > prev.hadirSemuaPct ? cur : prev
    );
    return {
      avgGuru,
      avgTendik,
      bestMonthLabel: recorded.length > 0 ? best.bulanSingkat : '-',
      bestMonthPct: recorded.length > 0 ? best.hadirSemuaPct : 0,
      activeDatum: monthlySeries[selectedMonth - 1]
    };
  }, [monthlySeries, safeEmployees.length, selectedMonth]);

  const bandW = PLOT_W / 12;
  const xCenter = (idx: number) => PAD_L + bandW * idx + bandW / 2;
  const yFromPct = (pct: number) => {
    const clamped = Math.max(0, Math.min(100, pct));
    return PAD_T + PLOT_H * (1 - clamped / 100);
  };

  const maxStackedTotal = useMemo(() => {
    const maxVal = monthlySeries.reduce((m, d) => {
      const sum =
        d.hadirTepatHari +
        d.dinasLuarHari +
        d.terlambatHari +
        d.izinSakitCutiHari +
        d.alpaHari;
      return Math.max(m, sum);
    }, 0);
    return Math.max(10, Math.ceil(maxVal / 10) * 10);
  }, [monthlySeries]);

  const guruPoints = monthlySeries.map((d, i) => `${xCenter(i)},${yFromPct(d.hadirGuruPct)}`).join(' ');
  const tendikPoints = monthlySeries.map((d, i) => `${xCenter(i)},${yFromPct(d.hadirTendikPct)}`).join(' ');
  const semuaPoints = monthlySeries.map((d, i) => `${xCenter(i)},${yFromPct(d.hadirSemuaPct)}`).join(' ');

  const guruAreaPath =
    `M ${xCenter(0)},${yFromPct(0)} ` +
    monthlySeries.map((d, i) => `L ${xCenter(i)},${yFromPct(d.hadirGuruPct)}`).join(' ') +
    ` L ${xCenter(11)},${yFromPct(0)} Z`;

  const hoveredDatum = hoveredMonth !== null ? monthlySeries[hoveredMonth - 1] : null;
  const tooltipAlignRight = hoveredMonth !== null && hoveredMonth >= 8;

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 print:hidden">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Tren Tingkat Kehadiran Guru &amp; Karyawan Per Bulan ({selectedYear})
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Perbandingan Guru vs Karyawan / Tendik sepanjang Januari–Desember · Bulan aktif:{' '}
            <strong className="text-emerald-700">
              {NAMA_BULAN_ID[selectedMonth - 1]} {selectedYear}
            </strong>{' '}
            · Klik titik bulan untuk berpindah periode
          </p>
        </div>

        {/* Mode Segmented Switch */}
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 self-start lg:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('trend')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'trend'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
            <span>Tren Kehadiran (%)</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('composition')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'composition'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5 text-sky-600" />
            <span>Komposisi Status Harian</span>
          </button>
        </div>
      </div>

      {/* Legend Bar */}
      {safeEmployees.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 pb-1 text-[11px] font-semibold text-slate-600">
          {viewMode === 'trend' ? (
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5 text-emerald-800">
                <span className="w-3 h-0.5 bg-emerald-600 inline-block" />
                Kehadiran Guru (%)
              </span>
              <span className="inline-flex items-center gap-1.5 text-sky-800">
                <span className="w-3 h-0.5 bg-sky-600 inline-block" />
                Karyawan / Tendik (%)
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-800">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-slate-800 inline-block" />
                Rata-rata Semua GTK (%)
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3.5">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                Hadir Tepat
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-teal-600 inline-block" />
                Dinas Luar
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                Terlambat
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-indigo-500 inline-block" />
                Sakit/Izin/Cuti
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-600 inline-block" />
                Alpa
              </span>
            </div>
          )}
          <span className="text-[10.5px] font-medium text-amber-700">
            Target Disiplin BKD: 95%
          </span>
        </div>
      )}

      {/* Main Chart Body */}
      {safeEmployees.length === 0 ? (
        <div className="h-[220px] flex flex-col items-center justify-center text-center text-xs text-slate-500">
          <p className="font-semibold text-slate-700">Belum ada data pegawai untuk divisualisasikan.</p>
          <p className="mt-1">Sinkronkan data Guru &amp; Tendik atau impor Excel BKD untuk melihat grafik tren bulanan.</p>
        </div>
      ) : (
        <div
          className="relative w-full select-none pt-1"
          onMouseLeave={() => setHoveredMonth(null)}
        >
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="w-full h-[228px] overflow-visible"
            role="img"
            aria-label={`Grafik presensi pegawai tahun ${selectedYear}`}
          >
            <defs>
              <linearGradient id="svgPresensiGuruFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#059669" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#059669" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Horizontal Grid Lines */}
            {viewMode === 'trend'
              ? [0, 25, 50, 75, 100].map(tick => {
                  const y = yFromPct(tick);
                  return (
                    <g key={tick}>
                      <line
                        x1={PAD_L}
                        y1={y}
                        x2={SVG_W - PAD_R}
                        y2={y}
                        stroke="#e2e8f0"
                        strokeDasharray={tick === 0 ? undefined : '3 3'}
                      />
                      <text
                        x={PAD_L - 8}
                        y={y + 3.5}
                        textAnchor="end"
                        className="fill-slate-500 text-[10px] font-mono"
                      >
                        {tick}%
                      </text>
                    </g>
                  );
                })
              : [0, 0.25, 0.5, 0.75, 1].map(ratio => {
                  const val = Math.round(maxStackedTotal * ratio);
                  const y = PAD_T + PLOT_H * (1 - ratio);
                  return (
                    <g key={ratio}>
                      <line
                        x1={PAD_L}
                        y1={y}
                        x2={SVG_W - PAD_R}
                        y2={y}
                        stroke="#e2e8f0"
                        strokeDasharray={ratio === 0 ? undefined : '3 3'}
                      />
                      <text
                        x={PAD_L - 8}
                        y={y + 3.5}
                        textAnchor="end"
                        className="fill-slate-500 text-[10px] font-mono"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

            {/* Active Selected Month Highlight Column */}
            <rect
              x={PAD_L + bandW * (selectedMonth - 1)}
              y={PAD_T}
              width={bandW}
              height={PLOT_H}
              fill="#059669"
              fillOpacity={0.07}
              rx={4}
            />

            {/* Hovered Month Highlight Column */}
            {hoveredMonth !== null && (
              <rect
                x={PAD_L + bandW * (hoveredMonth - 1)}
                y={PAD_T}
                width={bandW}
                height={PLOT_H}
                fill="#0f172a"
                fillOpacity={0.05}
                rx={4}
              />
            )}

            {viewMode === 'trend' ? (
              <>
                {/* Target 95% Reference Line */}
                <line
                  x1={PAD_L}
                  y1={yFromPct(95)}
                  x2={SVG_W - PAD_R}
                  y2={yFromPct(95)}
                  stroke="#d97706"
                  strokeWidth={1.25}
                  strokeDasharray="4 4"
                />

                {/* Guru Area & Line */}
                <path d={guruAreaPath} fill="url(#svgPresensiGuruFill)" />
                <polyline
                  fill="none"
                  stroke="#059669"
                  strokeWidth={2.5}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={guruPoints}
                />

                {/* Tendik Line */}
                <polyline
                  fill="none"
                  stroke="#0284c7"
                  strokeWidth={2.2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={tendikPoints}
                />

                {/* Average Line */}
                <polyline
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth={1.5}
                  strokeDasharray="5 3"
                  points={semuaPoints}
                />

                {/* Month Data Dots */}
                {monthlySeries.map((d, i) => {
                  const cx = xCenter(i);
                  const isActive = d.month === selectedMonth || d.month === hoveredMonth;
                  return (
                    <g key={d.month}>
                      <circle
                        cx={cx}
                        cy={yFromPct(d.hadirGuruPct)}
                        r={isActive ? 4.5 : d.isRecorded ? 3.2 : 2.2}
                        fill={d.isRecorded ? '#059669' : '#cbd5e1'}
                        stroke="#ffffff"
                        strokeWidth={1.5}
                      />
                      <circle
                        cx={cx}
                        cy={yFromPct(d.hadirTendikPct)}
                        r={isActive ? 4 : d.isRecorded ? 2.8 : 2}
                        fill={d.isRecorded ? '#0284c7' : '#cbd5e1'}
                        stroke="#ffffff"
                        strokeWidth={1.5}
                      />
                    </g>
                  );
                })}
              </>
            ) : (
              /* Composition Stacked Bars */
              monthlySeries.map((d, i) => {
                const barW = Math.min(34, bandW * 0.56);
                const x = xCenter(i) - barW / 2;
                const segments = [
                  { val: d.hadirTepatHari, color: '#059669' },
                  { val: d.dinasLuarHari, color: '#0d9488' },
                  { val: d.terlambatHari, color: '#f59e0b' },
                  { val: d.izinSakitCutiHari, color: '#6366f1' },
                  { val: d.alpaHari, color: '#e11d48' }
                ];
                let currentY = PAD_T + PLOT_H;
                return (
                  <g key={d.month}>
                    {segments.map((seg, sIdx) => {
                      if (seg.val <= 0) return null;
                      const segH = (seg.val / maxStackedTotal) * PLOT_H;
                      currentY -= segH;
                      return (
                        <rect
                          key={sIdx}
                          x={x}
                          y={currentY}
                          width={barW}
                          height={Math.max(1.5, segH)}
                          fill={seg.color}
                        />
                      );
                    })}
                  </g>
                );
              })
            )}

            {/* X-Axis Labels + Interactive Hit Zones */}
            {monthlySeries.map((d, i) => {
              const cx = xCenter(i);
              const isSelected = d.month === selectedMonth;
              return (
                <g
                  key={`hit-${d.month}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredMonth(d.month)}
                  onClick={() => onSelectMonth(d.month)}
                >
                  <text
                    x={cx}
                    y={SVG_H - 8}
                    textAnchor="middle"
                    className={`text-[11px] font-semibold ${
                      isSelected ? 'fill-emerald-800 font-bold' : 'fill-slate-600'
                    }`}
                  >
                    {d.bulanSingkat}
                  </text>
                  <rect
                    x={PAD_L + bandW * i}
                    y={PAD_T}
                    width={bandW}
                    height={PLOT_H + PAD_B}
                    fill="transparent"
                  />
                </g>
              );
            })}
          </svg>

          {/* Interactive Hover Tooltip */}
          {hoveredDatum && (
            <div
              className={`pointer-events-none absolute top-2 z-20 bg-slate-950 text-white rounded-lg border border-slate-700 shadow-xl px-3.5 py-2.5 text-xs min-w-[230px] ${
                tooltipAlignRight ? 'left-4' : 'right-4'
              }`}
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-1.5 mb-2">
                <span className="font-bold text-slate-100">{hoveredDatum.bulanPenuh}</span>
                <span className="text-[10px] text-slate-400">
                  {hoveredDatum.isRecorded ? 'Data Tersimpan' : 'Belum Ada Data'}
                </span>
              </div>

              {viewMode === 'trend' ? (
                <div className="space-y-1.5 tabular-nums">
                  <div className="flex items-center justify-between gap-4">
                    <span className="flex items-center gap-1.5 text-emerald-300">
                      <span className="w-2 h-2 rounded-xs bg-emerald-400 inline-block" />
                      Kehadiran Guru
                    </span>
                    <span className="font-bold font-mono text-white">{hoveredDatum.hadirGuruPct}%</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="flex items-center gap-1.5 text-sky-300">
                      <span className="w-2 h-2 rounded-xs bg-sky-400 inline-block" />
                      Karyawan / Tendik
                    </span>
                    <span className="font-bold font-mono text-white">{hoveredDatum.hadirTendikPct}%</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="flex items-center gap-1.5 text-slate-300">
                      <span className="w-2 h-0.5 bg-amber-300 inline-block" />
                      Rata-rata GTK
                    </span>
                    <span className="font-bold font-mono text-amber-300">{hoveredDatum.hadirSemuaPct}%</span>
                  </div>
                  <div className="pt-1.5 mt-1 border-t border-slate-800 grid grid-cols-3 gap-1.5 text-[10.5px] text-slate-300">
                    <div>
                      Telat: <strong className="text-amber-300 font-mono">{hoveredDatum.terlambatHari}</strong>
                    </div>
                    <div>
                      DL: <strong className="text-teal-300 font-mono">{hoveredDatum.dinasLuarHari}</strong>
                    </div>
                    <div>
                      Alpa: <strong className="text-rose-300 font-mono">{hoveredDatum.alpaHari}</strong>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-1 tabular-nums">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-emerald-300">Hadir Tepat Waktu</span>
                    <span className="font-bold font-mono">{hoveredDatum.hadirTepatHari} hr</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-amber-300">Terlambat</span>
                    <span className="font-bold font-mono">{hoveredDatum.terlambatHari} hr</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-cyan-300">Dinas Luar</span>
                    <span className="font-bold font-mono">{hoveredDatum.dinasLuarHari} hr</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-indigo-300">Sakit / Izin / Cuti</span>
                    <span className="font-bold font-mono">{hoveredDatum.izinSakitCutiHari} hr</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-rose-300">Tanpa Keterangan (Alpa)</span>
                    <span className="font-bold font-mono">{hoveredDatum.alpaHari} hr</span>
                  </div>
                </div>
              )}

              <div className="mt-2 pt-1 border-t border-slate-800 text-[10px] text-slate-400">
                Klik kolom bulan untuk membuka {hoveredDatum.bulanPenuh}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Comparative Summary Strip */}
      <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
        <div>
          <div className="text-[11px] text-slate-500">Rata-rata Kehadiran Guru ({selectedYear})</div>
          <div className="text-sm font-bold text-emerald-700 font-mono mt-0.5">
            {yearlyInsights.avgGuru}%
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500">Rata-rata Karyawan / Tendik ({selectedYear})</div>
          <div className="text-sm font-bold text-sky-700 font-mono mt-0.5">
            {yearlyInsights.avgTendik}%
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500">Capaian Tertinggi Tahun {selectedYear}</div>
          <div className="text-sm font-bold text-slate-900 mt-0.5">
            {yearlyInsights.bestMonthLabel} ·{' '}
            <span className="font-mono text-emerald-700">{yearlyInsights.bestMonthPct}%</span>
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500">
            Bulan Aktif ({NAMA_BULAN_ID[selectedMonth - 1]})
          </div>
          <div className="text-sm font-bold text-slate-900 mt-0.5">
            Guru {yearlyInsights.activeDatum?.hadirGuruPct ?? 0}% · Tendik{' '}
            {yearlyInsights.activeDatum?.hadirTendikPct ?? 0}%
          </div>
        </div>
      </div>
    </div>
  );
};
