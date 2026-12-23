import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import {
  GitBranch,
  BarChart3,
  Table2,
  Plus,
  Pencil,
  Trash2,
  TrendingUp,
  Save,
  X,
  Info,
  CheckCircle2
} from 'lucide-react';
import { SiswaKohortBaseline } from '../types';
import { KohortComputedRow, MUTASI_CATEGORY_META } from '../utils/siswaKohortHelpers';

interface SiswaKohortChartProps {
  kohortRows: KohortComputedRow[];
  baselines: SiswaKohortBaseline[];
  onSaveBaseline: (baseline: SiswaKohortBaseline) => void;
  onDeleteBaseline: (id: string) => void;
  onQuickSyncFromMaster: () => void;
}

type KohortViewMode = 'diagram' | 'chart' | 'matrix';
type RechartsSubMode = 'progression' | 'attrition';

interface BaselineFormState {
  id?: string;
  tahunMasuk: string;
  labelAngkatan: string;
  jumlahAwalX: string;
  overrideAwalXI: string;
  overrideAwalXII: string;
  jumlahLulus: string;
  catatan: string;
  error: string;
}

const DarkTooltip: React.FC<{
  active?: boolean;
  label?: string;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
}> = ({ active, label, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-slate-900 text-white px-3.5 py-2.5 rounded-xl shadow-xl border border-slate-700 text-xs min-w-[180px]">
      <div className="font-bold text-amber-300 mb-1.5 border-b border-slate-700/80 pb-1">
        {label}
      </div>
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-slate-200">
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: entry.color || '#94a3b8' }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-mono font-bold tabular-nums text-white">
              {Number(entry.value || 0).toLocaleString('id-ID')}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const SiswaKohortChart: React.FC<SiswaKohortChartProps> = ({
  kohortRows,
  baselines,
  onSaveBaseline,
  onDeleteBaseline,
  onQuickSyncFromMaster
}) => {
  const [viewMode, setViewMode] = useState<KohortViewMode>('diagram');
  const [rechartsMode, setRechartsMode] = useState<RechartsSubMode>('progression');
  const [selectedTahunMasuk, setSelectedTahunMasuk] = useState<number>(() => {
    if (kohortRows.length === 0) return new Date().getFullYear();
    const activeX = kohortRows.find(r => r.statusAngkatan === 'Aktif Kelas X');
    return activeX ? activeX.tahunMasuk : kohortRows[kohortRows.length - 1].tahunMasuk;
  });
  const [formState, setFormState] = useState<BaselineFormState | null>(null);

  const selectedCohort = useMemo(() => {
    if (kohortRows.length === 0) return null;
    return (
      kohortRows.find(r => r.tahunMasuk === selectedTahunMasuk) ||
      kohortRows[kohortRows.length - 1]
    );
  }, [kohortRows, selectedTahunMasuk]);

  const chartData = useMemo(
    () =>
      kohortRows.map(row => ({
        name: `${row.tahunMasuk}/${row.tahunMasuk + 3}`,
        'Awal Kelas X': row.kelasX.awal,
        'Akhir Kelas X': row.kelasX.akhir,
        'Akhir Kelas XI': row.kelasXI.akhir,
        'Akhir XII / Lulus': row.siswaLulus,
        'Mutasi Masuk': row.totalMutasiMasuk,
        'Mutasi Keluar': row.totalMutasiKeluar,
        Meninggal: row.totalMeninggal,
        'Putus Sekolah': row.totalPutusSekolah,
        'Kejar Paket C': row.totalKejarPaketC,
        'Bertahan (%)': row.angkaBertahanPersen
      })),
    [kohortRows]
  );

  const openAddBaselineModal = () => {
    const earliest = kohortRows.length
      ? Math.min(...kohortRows.map(r => r.tahunMasuk)) - 1
      : new Date().getFullYear() - 3;
    setFormState({
      tahunMasuk: String(earliest),
      labelAngkatan: `Angkatan ${earliest}/${earliest + 3}`,
      jumlahAwalX: '',
      overrideAwalXI: '',
      overrideAwalXII: '',
      jumlahLulus: '',
      catatan: '',
      error: ''
    });
  };

  const openEditBaselineModal = (row: KohortComputedRow) => {
    const existing = baselines.find(b => b.tahunMasuk === row.tahunMasuk);
    setFormState({
      id: existing?.id,
      tahunMasuk: String(row.tahunMasuk),
      labelAngkatan: row.labelAngkatan,
      jumlahAwalX: String(row.kelasX.awal),
      overrideAwalXI:
        existing?.overrideAwalXI !== undefined ? String(existing.overrideAwalXI) : '',
      overrideAwalXII:
        existing?.overrideAwalXII !== undefined ? String(existing.overrideAwalXII) : '',
      jumlahLulus: existing?.jumlahLulus !== undefined ? String(existing.jumlahLulus) : '',
      catatan: existing?.catatan || '',
      error: ''
    });
  };

  const handleSubmitBaseline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState) return;
    const yr = Number(formState.tahunMasuk);
    const awalX = Number(formState.jumlahAwalX);
    if (!Number.isFinite(yr) || yr < 2000 || yr > 2100) {
      setFormState(prev =>
        prev ? { ...prev, error: 'Tahun masuk angkatan harus di antara 2000 s.d. 2100.' } : prev
      );
      return;
    }
    if (!Number.isFinite(awalX) || awalX < 0) {
      setFormState(prev =>
        prev ? { ...prev, error: 'Jumlah awal siswa kelas X tidak valid.' } : prev
      );
      return;
    }

    const parseOptionalNum = (raw: string): number | undefined => {
      const t = raw.trim();
      if (!t) return undefined;
      const n = Number(t);
      return Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined;
    };

    const existing = baselines.find(b => b.tahunMasuk === yr);
    const saved: SiswaKohortBaseline = {
      id: formState.id || existing?.id || `kht-${yr}`,
      tahunMasuk: Math.round(yr),
      labelAngkatan: formState.labelAngkatan.trim() || `Angkatan ${yr}/${yr + 3}`,
      jumlahAwalX: Math.round(awalX),
      overrideAwalXI: parseOptionalNum(formState.overrideAwalXI),
      overrideAwalXII: parseOptionalNum(formState.overrideAwalXII),
      jumlahLulus: parseOptionalNum(formState.jumlahLulus),
      catatan: formState.catatan.trim() || undefined,
      updatedAt: new Date().toISOString()
    };
    onSaveBaseline(saved);
    setSelectedTahunMasuk(saved.tahunMasuk);
    setFormState(null);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
      {/* Header Toolbar */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-blue-700" />
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              Bagan Kohort Siswa (Tahun ke Tahun)
            </h2>
            <span className="text-[10.5px] font-mono px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
              {kohortRows.length} Angkatan
            </span>
          </div>
          <p className="text-[11.5px] text-slate-600 mt-0.5">
            Pelacakan retensi dan perubahan peserta didik dari Kelas X → XI → XII → Lulus akibat mutasi, meninggal, putus sekolah, dan kejar paket C.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print print:hidden">
          <div className="inline-flex items-center bg-white border border-slate-300 rounded-lg p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('diagram')}
              className={`px-2.5 py-1 rounded-md font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === 'diagram'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>Diagram Alir</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('chart')}
              className={`px-2.5 py-1 rounded-md font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === 'chart'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Grafik Tahunan</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('matrix')}
              className={`px-2.5 py-1 rounded-md font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === 'matrix'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>Tabel Matriks</span>
            </button>
          </div>

          <button
            type="button"
            onClick={openAddBaselineModal}
            className="px-3 py-1.5 text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Tahun Angkatan</span>
          </button>
        </div>
      </div>

      {/* Content Area */}
      <div className="p-4 sm:p-5 space-y-4">
        {/* VIEW 1: CLASSIC INDONESIAN COHORT FLOW DIAGRAM */}
        {viewMode === 'diagram' && selectedCohort && (
          <div className="space-y-4">
            {/* Cohort Selector Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500 mr-1">
                  Pilih Angkatan:
                </span>
                {kohortRows.map(row => {
                  const active = row.tahunMasuk === selectedCohort.tahunMasuk;
                  return (
                    <button
                      key={row.tahunMasuk}
                      type="button"
                      onClick={() => setSelectedTahunMasuk(row.tahunMasuk)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-blue-700 text-white border-blue-700 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {row.tahunMasuk}/{row.tahunMasuk + 3}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 no-print print:hidden">
                <button
                  type="button"
                  onClick={() => openEditBaselineModal(selectedCohort)}
                  className="px-2.5 py-1 text-[11.5px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md flex items-center gap-1 cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                  <span>Atur Jumlah Awal / Lulus</span>
                </button>
                <button
                  type="button"
                  onClick={onQuickSyncFromMaster}
                  className="px-2.5 py-1 text-[11.5px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md cursor-pointer"
                  title="Ambil jumlah awal angkatan aktif dari Master Data Siswa"
                >
                  Tarik dari Data Siswa
                </button>
              </div>
            </div>

            {/* Flow Diagram Title */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {selectedCohort.labelAngkatan}{' '}
                  <span className="font-normal text-slate-500">
                    ({selectedCohort.statusAngkatan})
                  </span>
                </h3>
                {selectedCohort.catatan && (
                  <p className="text-[11px] text-slate-500 mt-0.5">{selectedCohort.catatan}</p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px]">
                <span className="inline-flex items-center gap-1.5 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                  Mutasi Masuk: <strong className="tabular-nums">{selectedCohort.totalMutasiMasuk}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-blue-600" />
                  Mutasi Keluar: <strong className="tabular-nums">{selectedCohort.totalMutasiKeluar}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-slate-600" />
                  Meninggal: <strong className="tabular-nums">{selectedCohort.totalMeninggal}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-rose-600" />
                  Putus: <strong className="tabular-nums">{selectedCohort.totalPutusSekolah}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-600" />
                  Paket C: <strong className="tabular-nums">{selectedCohort.totalKejarPaketC}</strong>
                </span>
              </div>
            </div>

            {/* Responsive Horizontal SVG Cohort Flowchart */}
            <div className="w-full overflow-x-auto pb-2">
              <svg
                viewBox="0 0 980 340"
                className="w-full min-w-[760px] h-auto select-none bg-slate-50/60 border border-slate-200 rounded-xl"
                role="img"
                aria-label={`Diagram alir kohort ${selectedCohort.labelAngkatan}`}
              >
                <defs>
                  <marker
                    id="khtArrowSlate"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="#1e3a8a" />
                  </marker>
                  <marker
                    id="khtArrowGreen"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="#059669" />
                  </marker>
                  <marker
                    id="khtArrowRed"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b" />
                  </marker>
                </defs>

                {/* Render 3 Grade Columns: X, XI, XII + Final Lulus Box */}
                {([
                  { grade: 'KELAS X', x: 40, data: selectedCohort.kelasX, accent: '#1d4ed8' },
                  { grade: 'KELAS XI', x: 300, data: selectedCohort.kelasXI, accent: '#0f766e' },
                  { grade: 'KELAS XII', x: 560, data: selectedCohort.kelasXII, accent: '#1e293b' }
                ] as const).map((col, idx) => {
                  const boxW = 190;
                  const boxX = col.x;
                  const boxY = 104;
                  const boxH = 92;
                  const cx = boxX + boxW / 2;

                  return (
                    <g key={col.grade}>
                      {/* Mutasi Masuk incoming arrow from top */}
                      <g>
                        <rect
                          x={cx - 66}
                          y={20}
                          width={132}
                          height={42}
                          rx={8}
                          fill="#ecfdf5"
                          stroke="#6ee7b7"
                          strokeWidth={1.5}
                        />
                        <text
                          x={cx}
                          y={37}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight="700"
                          fill="#065f46"
                        >
                          MUTASI MASUK
                        </text>
                        <text
                          x={cx}
                          y={54}
                          textAnchor="middle"
                          fontSize="13"
                          fontWeight="800"
                          fill="#047857"
                        >
                          +{col.data.mutasiMasuk} siswa
                        </text>
                        <line
                          x1={cx}
                          y1={62}
                          x2={cx}
                          y2={boxY - 4}
                          stroke="#059669"
                          strokeWidth={2}
                          markerEnd="url(#khtArrowGreen)"
                        />
                      </g>

                      {/* Main Grade Node */}
                      <rect
                        x={boxX}
                        y={boxY}
                        width={boxW}
                        height={boxH}
                        rx={12}
                        fill="#ffffff"
                        stroke={col.accent}
                        strokeWidth={2.2}
                      />
                      <rect
                        x={boxX}
                        y={boxY}
                        width={boxW}
                        height={28}
                        rx={10}
                        fill={col.accent}
                      />
                      <rect
                        x={boxX}
                        y={boxY + 18}
                        width={boxW}
                        height={10}
                        fill={col.accent}
                      />
                      <text
                        x={cx}
                        y={boxY + 18}
                        textAnchor="middle"
                        fontSize="11.5"
                        fontWeight="800"
                        fill="#ffffff"
                      >
                        {col.grade} ({col.data.tahunAjaran})
                      </text>
                      <text
                        x={cx}
                        y={boxY + 56}
                        textAnchor="middle"
                        fontSize="24"
                        fontWeight="900"
                        fill="#0f172a"
                      >
                        {col.data.awal.toLocaleString('id-ID')}
                      </text>
                      <text
                        x={cx}
                        y={boxY + 73}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="600"
                        fill="#475569"
                      >
                        Awal Tahun · Akhir: {col.data.akhir.toLocaleString('id-ID')}
                      </text>
                      <text
                        x={cx}
                        y={boxY + 86}
                        textAnchor="middle"
                        fontSize="9.5"
                        fill="#64748b"
                      >
                        (+{col.data.mutasiMasuk} masuk / -{col.data.totalKeluar} keluar)
                      </text>

                      {/* Horizontal arrow to next node */}
                      <line
                        x1={boxX + boxW}
                        y1={boxY + boxH / 2}
                        x2={boxX + boxW + 64}
                        y2={boxY + boxH / 2}
                        stroke="#1e3a8a"
                        strokeWidth={2.5}
                        markerEnd="url(#khtArrowSlate)"
                      />
                      <text
                        x={boxX + boxW + 33}
                        y={boxY + boxH / 2 - 8}
                        textAnchor="middle"
                        fontSize="9.5"
                        fontWeight="700"
                        fill="#1e3a8a"
                      >
                        {idx < 2 ? 'Naik' : 'Lulus'}
                      </text>
                      <text
                        x={boxX + boxW + 33}
                        y={boxY + boxH / 2 + 16}
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="800"
                        fill="#0f172a"
                      >
                        {col.data.akhir}
                      </text>

                      {/* Exit breakdown connector & card below */}
                      <line
                        x1={cx}
                        y1={boxY + boxH}
                        x2={cx}
                        y2={224}
                        stroke="#64748b"
                        strokeWidth={1.8}
                        strokeDasharray="4 3"
                        markerEnd="url(#khtArrowRed)"
                      />
                      <rect
                        x={boxX}
                        y={228}
                        width={boxW}
                        height={94}
                        rx={10}
                        fill="#ffffff"
                        stroke="#cbd5e1"
                        strokeWidth={1.4}
                      />
                      <text
                        x={boxX + 12}
                        y={246}
                        fontSize="10"
                        fontWeight="800"
                        fill="#334155"
                      >
                        RINCIAN KELUAR ({col.data.totalKeluar})
                      </text>
                      <line
                        x1={boxX + 10}
                        y1={252}
                        x2={boxX + boxW - 10}
                        y2={252}
                        stroke="#e2e8f0"
                        strokeWidth={1}
                      />

                      {[
                        { label: 'Mutasi Keluar', val: col.data.mutasiKeluar, color: '#2563eb', y: 267 },
                        { label: 'Meninggal Dunia', val: col.data.meninggal, color: '#475569', y: 282 },
                        { label: 'Putus Sekolah', val: col.data.putusSekolah, color: '#e11d48', y: 297 },
                        { label: 'Kejar Paket C', val: col.data.kejarPaketC, color: '#d97706', y: 312 }
                      ].map(item => (
                        <g key={item.label}>
                          <circle cx={boxX + 16} cy={item.y - 3.5} r={3.5} fill={item.color} />
                          <text x={boxX + 25} y={item.y} fontSize="10.5" fill="#334155">
                            {item.label}
                          </text>
                          <text
                            x={boxX + boxW - 12}
                            y={item.y}
                            textAnchor="end"
                            fontSize="10.5"
                            fontWeight="800"
                            fill={item.val > 0 ? item.color : '#94a3b8'}
                          >
                            {item.val}
                          </text>
                        </g>
                      ))}
                    </g>
                  );
                })}

                {/* Final Lulus / Akhir Node */}
                <g>
                  <rect
                    x={818}
                    y={104}
                    width={132}
                    height={92}
                    rx={12}
                    fill="#ecfdf5"
                    stroke="#059669"
                    strokeWidth={2.2}
                  />
                  <rect
                    x={818}
                    y={104}
                    width={132}
                    height={28}
                    rx={10}
                    fill="#059669"
                  />
                  <rect
                    x={818}
                    y={122}
                    width={132}
                    height={10}
                    fill="#059669"
                  />
                  <text
                    x={884}
                    y={122}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="800"
                    fill="#ffffff"
                  >
                    {selectedCohort.hasExplicitLulus ? 'LULUS RESMI' : 'AKHIR / LULUS'}
                  </text>
                  <text
                    x={884}
                    y={162}
                    textAnchor="middle"
                    fontSize="26"
                    fontWeight="900"
                    fill="#065f46"
                  >
                    {selectedCohort.siswaLulus.toLocaleString('id-ID')}
                  </text>
                  <text
                    x={884}
                    y={181}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="700"
                    fill="#047857"
                  >
                    Bertahan {selectedCohort.angkaBertahanPersen}%
                  </text>

                  {/* Summary Percentage Box Below Lulus */}
                  <rect
                    x={818}
                    y={228}
                    width={132}
                    height={94}
                    rx={10}
                    fill="#ffffff"
                    stroke="#cbd5e1"
                    strokeWidth={1.4}
                  />
                  <text
                    x={884}
                    y={247}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="800"
                    fill="#334155"
                  >
                    INDIKATOR KOHORT
                  </text>
                  <line x1={828} y1={253} x2={940} y2={253} stroke="#e2e8f0" strokeWidth={1} />
                  <text x={828} y={271} fontSize="10" fill="#475569">
                    Retensi
                  </text>
                  <text x={940} y={271} textAnchor="end" fontSize="10.5" fontWeight="800" fill="#059669">
                    {selectedCohort.angkaBertahanPersen}%
                  </text>
                  <text x={828} y={288} fontSize="10" fill="#475569">
                    Total Keluar
                  </text>
                  <text x={940} y={288} textAnchor="end" fontSize="10.5" fontWeight="800" fill="#2563eb">
                    {selectedCohort.angkaKeluarPersen}%
                  </text>
                  <text x={828} y={305} fontSize="10" fill="#475569">
                    Putus (APS)
                  </text>
                  <text x={940} y={305} textAnchor="end" fontSize="10.5" fontWeight="800" fill="#e11d48">
                    {selectedCohort.angkaPutusSekolahPersen}%
                  </text>
                </g>
              </svg>
            </div>
          </div>
        )}

        {/* VIEW 2: RECHARTS YEAR-BY-YEAR COMPARISON */}
        {viewMode === 'chart' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center bg-slate-100 border border-slate-200 rounded-lg p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setRechartsMode('progression')}
                  className={`px-3 py-1 rounded-md font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    rechartsMode === 'progression'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Perkembangan Jumlah Siswa</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRechartsMode('attrition')}
                  className={`px-3 py-1 rounded-md font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    rechartsMode === 'attrition'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5 text-rose-600" />
                  <span>Rincian Keluar Masuk</span>
                </button>
              </div>
              <span className="text-[11px] text-slate-500">
                Membandingkan {kohortRows.length} angkatan secara berdampingan
              </span>
            </div>

            <div className="w-full h-[320px] pt-2">
              <ResponsiveContainer width="100%" height="100%">
                {rechartsMode === 'progression' ? (
                  <LineChart
                    data={chartData}
                    margin={{ top: 10, right: 20, left: 0, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 12, fill: '#334155', fontWeight: 600 }}
                      axisLine={{ stroke: '#cbd5e1' }}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={{ stroke: '#cbd5e1' }}
                    />
                    <Tooltip content={<DarkTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 11.5, paddingTop: 8 }} />
                    <Line
                      type="monotone"
                      dataKey="Awal Kelas X"
                      stroke="#1d4ed8"
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="Akhir Kelas X"
                      stroke="#0284c7"
                      strokeWidth={2}
                      dot={{ r: 3.5 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="Akhir Kelas XI"
                      stroke="#0f766e"
                      strokeWidth={2}
                      dot={{ r: 3.5 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="Akhir XII / Lulus"
                      stroke="#059669"
                      strokeWidth={2.8}
                      dot={{ r: 4.5 }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                ) : (
                  <BarChart
                    data={chartData}
                    margin={{ top: 10, right: 20, left: 0, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 12, fill: '#334155', fontWeight: 600 }}
                      axisLine={{ stroke: '#cbd5e1' }}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={{ stroke: '#cbd5e1' }}
                    />
                    <Tooltip content={<DarkTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 11.5, paddingTop: 8 }} />
                    <Bar
                      dataKey="Mutasi Masuk"
                      fill={MUTASI_CATEGORY_META.mutasi_masuk.colorHex}
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="Mutasi Keluar"
                      fill={MUTASI_CATEGORY_META.mutasi_keluar.colorHex}
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="Meninggal"
                      fill={MUTASI_CATEGORY_META.meninggal.colorHex}
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="Putus Sekolah"
                      fill={MUTASI_CATEGORY_META.putus_sekolah.colorHex}
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="Kejar Paket C"
                      fill={MUTASI_CATEGORY_META.kejar_paket_c.colorHex}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* VIEW 3: FULL YEAR-TO-YEAR COHORT MATRIX TABLE */}
        {viewMode === 'matrix' && (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-[11.5px] border-collapse">
              <thead>
                <tr className="bg-slate-800 text-white">
                  <th rowSpan={2} className="px-3 py-2 text-left border-r border-slate-700 whitespace-nowrap">
                    Angkatan / Kohort
                  </th>
                  <th colSpan={4} className="px-2 py-1.5 text-center border-r border-slate-700 bg-blue-900">
                    Kelas X
                  </th>
                  <th colSpan={4} className="px-2 py-1.5 text-center border-r border-slate-700 bg-teal-900">
                    Kelas XI
                  </th>
                  <th colSpan={4} className="px-2 py-1.5 text-center border-r border-slate-700 bg-slate-900">
                    Kelas XII
                  </th>
                  <th colSpan={4} className="px-2 py-1.5 text-center border-r border-slate-700 bg-slate-700">
                    Total Keluar
                  </th>
                  <th rowSpan={2} className="px-2.5 py-2 text-right border-r border-slate-700 whitespace-nowrap bg-emerald-900">
                    Lulus / Akhir
                  </th>
                  <th rowSpan={2} className="px-2.5 py-2 text-right border-r border-slate-700 whitespace-nowrap">
                    Retensi
                  </th>
                  <th rowSpan={2} className="px-2.5 py-2 text-center no-print print:hidden">
                    Aksi
                  </th>
                </tr>
                <tr className="bg-slate-100 text-slate-700 text-[10.5px] font-bold">
                  <th className="px-2 py-1.5 text-right border-r border-slate-200">Awal</th>
                  <th className="px-1.5 py-1.5 text-right border-r border-slate-200 text-emerald-700">+Msk</th>
                  <th className="px-1.5 py-1.5 text-right border-r border-slate-200 text-rose-700">-Klr</th>
                  <th className="px-2 py-1.5 text-right border-r border-slate-300">Akhir</th>

                  <th className="px-2 py-1.5 text-right border-r border-slate-200">Awal</th>
                  <th className="px-1.5 py-1.5 text-right border-r border-slate-200 text-emerald-700">+Msk</th>
                  <th className="px-1.5 py-1.5 text-right border-r border-slate-200 text-rose-700">-Klr</th>
                  <th className="px-2 py-1.5 text-right border-r border-slate-300">Akhir</th>

                  <th className="px-2 py-1.5 text-right border-r border-slate-200">Awal</th>
                  <th className="px-1.5 py-1.5 text-right border-r border-slate-200 text-emerald-700">+Msk</th>
                  <th className="px-1.5 py-1.5 text-right border-r border-slate-200 text-rose-700">-Klr</th>
                  <th className="px-2 py-1.5 text-right border-r border-slate-300">Akhir</th>

                  <th className="px-1.5 py-1.5 text-right border-r border-slate-200 text-blue-700">Mut</th>
                  <th className="px-1.5 py-1.5 text-right border-r border-slate-200 text-slate-700">Mng</th>
                  <th className="px-1.5 py-1.5 text-right border-r border-slate-200 text-rose-700">Pts</th>
                  <th className="px-1.5 py-1.5 text-right border-r border-slate-300 text-amber-700">Pkt C</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {kohortRows.map(row => (
                  <tr key={row.tahunMasuk} className="hover:bg-blue-50/30">
                    <td className="px-3 py-2 border-r border-slate-200 whitespace-nowrap">
                      <div className="font-bold text-slate-900">{row.labelAngkatan}</div>
                      <div className="text-[10px] text-slate-500">{row.statusAngkatan}</div>
                    </td>

                    <td className="px-2 py-2 text-right font-mono tabular-nums border-r border-slate-100">{row.kelasX.awal}</td>
                    <td className="px-1.5 py-2 text-right font-mono tabular-nums border-r border-slate-100 text-emerald-700">{row.kelasX.mutasiMasuk}</td>
                    <td className="px-1.5 py-2 text-right font-mono tabular-nums border-r border-slate-100 text-rose-700">{row.kelasX.totalKeluar}</td>
                    <td className="px-2 py-2 text-right font-mono tabular-nums font-bold border-r border-slate-300">{row.kelasX.akhir}</td>

                    <td className="px-2 py-2 text-right font-mono tabular-nums border-r border-slate-100">{row.kelasXI.awal}</td>
                    <td className="px-1.5 py-2 text-right font-mono tabular-nums border-r border-slate-100 text-emerald-700">{row.kelasXI.mutasiMasuk}</td>
                    <td className="px-1.5 py-2 text-right font-mono tabular-nums border-r border-slate-100 text-rose-700">{row.kelasXI.totalKeluar}</td>
                    <td className="px-2 py-2 text-right font-mono tabular-nums font-bold border-r border-slate-300">{row.kelasXI.akhir}</td>

                    <td className="px-2 py-2 text-right font-mono tabular-nums border-r border-slate-100">{row.kelasXII.awal}</td>
                    <td className="px-1.5 py-2 text-right font-mono tabular-nums border-r border-slate-100 text-emerald-700">{row.kelasXII.mutasiMasuk}</td>
                    <td className="px-1.5 py-2 text-right font-mono tabular-nums border-r border-slate-100 text-rose-700">{row.kelasXII.totalKeluar}</td>
                    <td className="px-2 py-2 text-right font-mono tabular-nums font-bold border-r border-slate-300">{row.kelasXII.akhir}</td>

                    <td className="px-1.5 py-2 text-right font-mono tabular-nums border-r border-slate-100 text-blue-700 font-semibold">{row.totalMutasiKeluar}</td>
                    <td className="px-1.5 py-2 text-right font-mono tabular-nums border-r border-slate-100 text-slate-700 font-semibold">{row.totalMeninggal}</td>
                    <td className="px-1.5 py-2 text-right font-mono tabular-nums border-r border-slate-100 text-rose-700 font-semibold">{row.totalPutusSekolah}</td>
                    <td className="px-1.5 py-2 text-right font-mono tabular-nums border-r border-slate-300 text-amber-700 font-semibold">{row.totalKejarPaketC}</td>

                    <td className="px-2.5 py-2 text-right font-mono tabular-nums font-bold text-emerald-800 bg-emerald-50/40 border-r border-slate-200">
                      {row.siswaLulus}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums font-bold text-slate-800 border-r border-slate-200">
                      {row.angkaBertahanPersen}%
                    </td>
                    <td className="px-2 py-2 text-center no-print print:hidden whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditBaselineModal(row)}
                          className="p-1 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                          title="Edit angka awal / lulus angkatan"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {row.baselineId && (
                          <button
                            type="button"
                            onClick={() => onDeleteBaseline(row.baselineId!)}
                            className="p-1 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded cursor-pointer"
                            title="Hapus pengaturan baseline angkatan ini"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Legend Note */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>
              Rumus otomatis: <strong>Akhir = Awal + Mutasi Masuk − (Mutasi Keluar + Meninggal + Putus Sekolah + Kejar Paket C)</strong>. Retensi = (Akhir XII ÷ (Awal X + Total Masuk)) × 100%.
            </span>
          </span>
          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Tersinkronisasi otomatis dengan catatan keluar masuk</span>
          </span>
        </div>
      </div>

      {/* Modal Add / Edit Baseline Cohort Year */}
      {formState && (
        <div className="no-print print:hidden fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {formState.id ? 'Ubah Data Awal Angkatan Kohort' : 'Tambah Tahun Angkatan Kohort'}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Atur jumlah awal siswa kelas X untuk perbandingan kohort lintas tahun.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormState(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitBaseline} className="p-5 space-y-3.5 text-xs">
              {formState.error && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-medium">
                  {formState.error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tahun Masuk Kelas X *
                  </label>
                  <input
                    type="number"
                    min={2000}
                    max={2100}
                    value={formState.tahunMasuk}
                    onChange={e => {
                      const val = e.target.value;
                      const num = Number(val);
                      setFormState(prev =>
                        prev
                          ? {
                              ...prev,
                              tahunMasuk: val,
                              labelAngkatan:
                                Number.isFinite(num) && num >= 2000
                                  ? `Angkatan ${num}/${num + 3}`
                                  : prev.labelAngkatan,
                              error: ''
                            }
                          : prev
                      );
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    placeholder="mis. 2024"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Label Angkatan
                  </label>
                  <input
                    type="text"
                    value={formState.labelAngkatan}
                    onChange={e =>
                      setFormState(prev =>
                        prev ? { ...prev, labelAngkatan: e.target.value } : prev
                      )
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    placeholder="Angkatan 2024/2027"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Jumlah Awal Kelas X *
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formState.jumlahAwalX}
                    onChange={e =>
                      setFormState(prev =>
                        prev ? { ...prev, jumlahAwalX: e.target.value, error: '' } : prev
                      )
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    placeholder="mis. 360"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Jumlah Lulus Resmi (Opsional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formState.jumlahLulus}
                    onChange={e =>
                      setFormState(prev =>
                        prev ? { ...prev, jumlahLulus: e.target.value } : prev
                      )
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    placeholder="Otomatis dari akhir XII"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Override Awal XI (Opsional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formState.overrideAwalXI}
                    onChange={e =>
                      setFormState(prev =>
                        prev ? { ...prev, overrideAwalXI: e.target.value } : prev
                      )
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    placeholder="Otomatis dari akhir X"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Override Awal XII (Opsional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formState.overrideAwalXII}
                    onChange={e =>
                      setFormState(prev =>
                        prev ? { ...prev, overrideAwalXII: e.target.value } : prev
                      )
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    placeholder="Otomatis dari akhir XI"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Catatan Kohort
                </label>
                <input
                  type="text"
                  value={formState.catatan}
                  onChange={e =>
                    setFormState(prev =>
                      prev ? { ...prev, catatan: e.target.value } : prev
                    )
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  placeholder="mis. Berdasarkan rekap PPDB dan Dapodik akhir semester"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setFormState(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Simpan Angkatan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
