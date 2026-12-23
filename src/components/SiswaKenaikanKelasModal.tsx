import React, { useMemo, useState } from 'react';
import { Siswa, SiswaMutasiTingkat } from '../types';
import {
  detectTingkatFromKelas,
  formatTahunAjaran,
  getCurrentAcademicYearStart
} from '../utils/siswaKohortHelpers';
import {
  ArrowUpCircle,
  Award,
  Check,
  GraduationCap,
  RotateCcw,
  Users,
  X,
  AlertCircle
} from 'lucide-react';

export type KenaikanDecisionType = 'naik' | 'tinggal' | 'lulus' | 'tidak_lulus';

export interface SiswaKenaikanDecision {
  siswaId: string;
  tingkatAsal: SiswaMutasiTingkat;
  decision: KenaikanDecisionType;
  kelasAsal: string;
  kelasTujuan: string;
}

export interface KenaikanApplyPayload {
  tahunPelajaran: string;
  tanggalKeputusan: string;
  syncBukuIndukAndKohort: boolean;
  decisions: SiswaKenaikanDecision[];
}

interface SiswaKenaikanKelasModalProps {
  selectedStudents: Siswa[];
  onClose: () => void;
  onApplyDecisions: (payload: KenaikanApplyPayload) => void;
}

/**
 * Smartly computes promoted rombel name (e.g. X-1 -> XI-1, X-E1 -> XI-E1, 10-A -> 11-A, XI MIPA 2 -> XII MIPA 2).
 */
export const suggestNextClassName = (
  kelas: string,
  tingkat: SiswaMutasiTingkat
): string => {
  const raw = (kelas || '').trim();
  if (!raw) return tingkat === 'X' ? 'XI-1' : tingkat === 'XI' ? 'XII-1' : 'XII-1';

  if (tingkat === 'X') {
    if (/^10(?=$|[-_\s.])/.test(raw)) return raw.replace(/^10/, '11');
    if (/^X(?=$|[-_\s.])/i.test(raw)) return raw.replace(/^X/i, 'XI');
    return `XI-${raw}`;
  }

  if (tingkat === 'XI') {
    if (/^11(?=$|[-_\s.])/.test(raw)) return raw.replace(/^11/, '12');
    if (/^XI(?=$|[-_\s.])/i.test(raw)) return raw.replace(/^XI/i, 'XII');
    return `XII-${raw}`;
  }

  return raw;
};

const getDefaultDecisionForTingkat = (tingkat: SiswaMutasiTingkat): KenaikanDecisionType =>
  tingkat === 'XII' ? 'lulus' : 'naik';

const buildYearOptions = (): string[] => {
  const curr = getCurrentAcademicYearStart();
  const years: string[] = [];
  for (let y = curr - 3; y <= curr + 2; y += 1) {
    years.push(formatTahunAjaran(y));
  }
  return years;
};

export const SiswaKenaikanKelasModal: React.FC<SiswaKenaikanKelasModalProps> = ({
  selectedStudents,
  onClose,
  onApplyDecisions
}) => {
  const defaultTahun = formatTahunAjaran(getCurrentAcademicYearStart());
  const [tahunPelajaran, setTahunPelajaran] = useState<string>(defaultTahun);
  const [tanggalKeputusan, setTanggalKeputusan] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [syncBukuIndukAndKohort, setSyncBukuIndukAndKohort] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const groupedByTingkat = useMemo(() => {
    const groups: Record<SiswaMutasiTingkat, Siswa[]> = {
      X: [],
      XI: [],
      XII: []
    };
    selectedStudents.forEach(s => {
      const kelas = s.rombelSaatIni || s.kelas || '';
      const t = detectTingkatFromKelas(kelas);
      groups[t].push(s);
    });
    (['X', 'XI', 'XII'] as SiswaMutasiTingkat[]).forEach(t => {
      groups[t].sort((a, b) => {
        const ka = a.rombelSaatIni || a.kelas || '';
        const kb = b.rombelSaatIni || b.kelas || '';
        if (ka !== kb) return ka.localeCompare(kb, 'id');
        return a.nama.localeCompare(b.nama, 'id');
      });
    });
    return groups;
  }, [selectedStudents]);

  const presentTingkat = useMemo(
    () => (['X', 'XI', 'XII'] as SiswaMutasiTingkat[]).filter(t => groupedByTingkat[t].length > 0),
    [groupedByTingkat]
  );

  const [activeTingkatTab, setActiveTingkatTab] = useState<'SEMUA' | SiswaMutasiTingkat>(() =>
    presentTingkat.length === 1 ? presentTingkat[0] : 'SEMUA'
  );

  const [decisionMap, setDecisionMap] = useState<
    Record<string, { decision: KenaikanDecisionType; kelasTujuan: string }>
  >(() => {
    const init: Record<string, { decision: KenaikanDecisionType; kelasTujuan: string }> = {};
    selectedStudents.forEach(s => {
      const kelas = s.rombelSaatIni || s.kelas || '';
      const t = detectTingkatFromKelas(kelas);
      const decision = getDefaultDecisionForTingkat(t);
      init[s.id] = {
        decision,
        kelasTujuan: decision === 'naik' ? suggestNextClassName(kelas, t) : kelas
      };
    });
    return init;
  });

  const yearOptions = useMemo(() => buildYearOptions(), []);

  const updateRowDecision = (siswa: Siswa, decision: KenaikanDecisionType) => {
    const kelasAsal = siswa.rombelSaatIni || siswa.kelas || '';
    const t = detectTingkatFromKelas(kelasAsal);
    setDecisionMap(prev => ({
      ...prev,
      [siswa.id]: {
        decision,
        kelasTujuan:
          decision === 'naik'
            ? prev[siswa.id]?.kelasTujuan && prev[siswa.id].kelasTujuan !== kelasAsal
              ? prev[siswa.id].kelasTujuan
              : suggestNextClassName(kelasAsal, t)
            : kelasAsal
      }
    }));
  };

  const updateRowTargetClass = (siswaId: string, value: string) => {
    setDecisionMap(prev => ({
      ...prev,
      [siswaId]: {
        ...prev[siswaId],
        kelasTujuan: value
      }
    }));
  };

  const applyBulkToTingkat = (tingkat: SiswaMutasiTingkat, decision: KenaikanDecisionType) => {
    setDecisionMap(prev => {
      const next = { ...prev };
      groupedByTingkat[tingkat].forEach(s => {
        const kelasAsal = s.rombelSaatIni || s.kelas || '';
        next[s.id] = {
          decision,
          kelasTujuan:
            decision === 'naik' ? suggestNextClassName(kelasAsal, tingkat) : kelasAsal
        };
      });
      return next;
    });
  };

  const summary = useMemo(() => {
    let naik = 0;
    let tinggal = 0;
    let lulus = 0;
    let tidakLulus = 0;
    selectedStudents.forEach(s => {
      const d = decisionMap[s.id]?.decision;
      if (d === 'naik') naik += 1;
      else if (d === 'tinggal') tinggal += 1;
      else if (d === 'lulus') lulus += 1;
      else if (d === 'tidak_lulus') tidakLulus += 1;
    });
    return { naik, tinggal, lulus, tidakLulus };
  }, [selectedStudents, decisionMap]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedYear = tahunPelajaran.trim();
    if (!cleanedYear) {
      setErrorMsg('Tahun Pelajaran wajib diisi (contoh: 2026/2027).');
      return;
    }
    if (!tanggalKeputusan) {
      setErrorMsg('Tanggal Keputusan akhir tahun wajib diisi.');
      return;
    }

    const decisions: SiswaKenaikanDecision[] = [];
    for (const s of selectedStudents) {
      const kelasAsal = s.rombelSaatIni || s.kelas || '';
      const tingkatAsal = detectTingkatFromKelas(kelasAsal);
      const entry = decisionMap[s.id];
      const decision = entry?.decision || getDefaultDecisionForTingkat(tingkatAsal);
      const kelasTujuan =
        decision === 'naik'
          ? (entry?.kelasTujuan || '').trim() || suggestNextClassName(kelasAsal, tingkatAsal)
          : kelasAsal;

      decisions.push({
        siswaId: s.id,
        tingkatAsal,
        decision,
        kelasAsal,
        kelasTujuan
      });
    }

    onApplyDecisions({
      tahunPelajaran: cleanedYear,
      tanggalKeputusan,
      syncBukuIndukAndKohort,
      decisions
    });
  };

  const visibleTingkat =
    activeTingkatTab === 'SEMUA'
      ? presentTingkat
      : presentTingkat.includes(activeTingkatTab)
      ? [activeTingkatTab]
      : presentTingkat;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-blue-700 text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 truncate">
                Proses Kenaikan Kelas &amp; Kelulusan Akhir Tahun Pelajaran
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {selectedStudents.length} peserta didik dipilih (
                {groupedByTingkat.X.length > 0 ? `Kelas X: ${groupedByTingkat.X.length}` : ''}
                {groupedByTingkat.X.length > 0 && (groupedByTingkat.XI.length > 0 || groupedByTingkat.XII.length > 0) ? ' · ' : ''}
                {groupedByTingkat.XI.length > 0 ? `Kelas XI: ${groupedByTingkat.XI.length}` : ''}
                {groupedByTingkat.XI.length > 0 && groupedByTingkat.XII.length > 0 ? ' · ' : ''}
                {groupedByTingkat.XII.length > 0 ? `Kelas XII: ${groupedByTingkat.XII.length}` : ''}
                )
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors"
            title="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          {/* Top Controls */}
          <div className="px-5 py-3.5 border-b border-slate-200 bg-white space-y-3 shrink-0">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tahun Pelajaran <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  list="tahun-pelajaran-options"
                  value={tahunPelajaran}
                  onChange={e => {
                    setTahunPelajaran(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="contoh: 2026/2027"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold text-slate-900"
                />
                <datalist id="tahun-pelajaran-options">
                  {yearOptions.map(y => (
                    <option key={y} value={y} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tanggal Keputusan <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  value={tanggalKeputusan}
                  onChange={e => {
                    setTanggalKeputusan(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-900"
                />
              </div>

              <div className="flex items-end pb-1">
                <label className="inline-flex items-start gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={syncBukuIndukAndKohort}
                    onChange={e => setSyncBukuIndukAndKohort(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-[11px] leading-tight text-slate-600">
                    <span className="font-semibold text-slate-800 block">
                      Sinkronkan ke Buku Induk &amp; Kohort
                    </span>
                    Perbarui status akhir rapor &amp; jumlah lulus tahunan
                  </span>
                </label>
              </div>
            </div>

            {/* Live Summary Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1 font-semibold text-blue-800">
                  <ArrowUpCircle className="w-3.5 h-3.5 text-blue-600" />
                  <span>{summary.naik} Naik Kelas</span>
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                  <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                  <span>{summary.tinggal} Tinggal Kelas</span>
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                  <Award className="w-3.5 h-3.5 text-emerald-600" />
                  <span>
                    {summary.lulus} Lulus → Alumni TP {tahunPelajaran || '...'}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-rose-800">
                  <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                  <span>{summary.tidakLulus} Tidak Lulus (Mengulang XII)</span>
                </span>
              </div>

              {presentTingkat.length > 1 && (
                <div className="inline-flex items-center gap-1 bg-white p-0.5 rounded border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setActiveTingkatTab('SEMUA')}
                    className={`px-2 py-0.5 rounded font-semibold transition-colors ${
                      activeTingkatTab === 'SEMUA'
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Semua
                  </button>
                  {presentTingkat.map(t => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setActiveTingkatTab(t)}
                      className={`px-2 py-0.5 rounded font-semibold transition-colors ${
                        activeTingkatTab === t
                          ? 'bg-blue-700 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      Kelas {t} ({groupedByTingkat[t].length})
                    </button>
                  ))}
                </div>
              )}
            </div>

            {errorMsg && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>

          {/* Scrollable List by Jenjang */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 bg-slate-50/40">
            {visibleTingkat.map(tingkat => {
              const rows = groupedByTingkat[tingkat];
              const isXII = tingkat === 'XII';
              return (
                <div
                  key={tingkat}
                  className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-2xs"
                >
                  {/* Group header with bulk action presets */}
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center justify-center px-2 py-0.5 rounded text-[11px] font-extrabold ${
                          tingkat === 'X'
                            ? 'bg-sky-100 text-sky-900 border border-sky-200'
                            : tingkat === 'XI'
                            ? 'bg-indigo-100 text-indigo-900 border border-indigo-200'
                            : 'bg-emerald-100 text-emerald-900 border border-emerald-200'
                        }`}
                      >
                        Jenjang Kelas {tingkat}
                      </span>
                      <span className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        {rows.length} siswa
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                      {isXII ? (
                        <>
                          <button
                            type="button"
                            onClick={() => applyBulkToTingkat('XII', 'lulus')}
                            className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-colors cursor-pointer"
                          >
                            Set Semua Lulus (Alumni)
                          </button>
                          <button
                            type="button"
                            onClick={() => applyBulkToTingkat('XII', 'tidak_lulus')}
                            className="px-2.5 py-1 rounded bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 font-semibold transition-colors cursor-pointer"
                          >
                            Set Semua Tidak Lulus (Mengulang XII)
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => applyBulkToTingkat(tingkat, 'naik')}
                            className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white font-semibold transition-colors cursor-pointer"
                          >
                            Set Semua Naik ({tingkat} → {tingkat === 'X' ? 'XI' : 'XII'})
                          </button>
                          <button
                            type="button"
                            onClick={() => applyBulkToTingkat(tingkat, 'tinggal')}
                            className="px-2.5 py-1 rounded bg-white hover:bg-amber-50 text-amber-800 border border-amber-300 font-semibold transition-colors cursor-pointer"
                          >
                            Set Semua Tinggal di {tingkat}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Table rows */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50/60 border-b border-slate-100 text-[10.5px] uppercase tracking-wider text-slate-500 font-semibold">
                          <th className="py-2 px-3 w-8 text-center">No</th>
                          <th className="py-2 px-3">Nama Peserta Didik</th>
                          <th className="py-2 px-3 w-24">Kelas Asal</th>
                          <th className="py-2 px-3 w-64">Keputusan Akhir Tahun</th>
                          <th className="py-2 px-3 w-44">
                            {isXII ? 'Status Akhir' : 'Kelas Tujuan'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {rows.map((s, idx) => {
                          const kelasAsal = s.rombelSaatIni || s.kelas || '';
                          const rowState = decisionMap[s.id] || {
                            decision: getDefaultDecisionForTingkat(tingkat),
                            kelasTujuan: isXII
                              ? kelasAsal
                              : suggestNextClassName(kelasAsal, tingkat)
                          };
                          return (
                            <tr key={s.id} className="hover:bg-slate-50/80">
                              <td className="py-2 px-3 text-center text-slate-400 font-mono">
                                {idx + 1}
                              </td>
                              <td className="py-2 px-3">
                                <div className="font-semibold text-slate-900">{s.nama}</div>
                                <div className="text-[10.5px] text-slate-500 font-mono">
                                  NIPD: {s.nipd || s.nis || '-'} · NISN: {s.nisn || '-'}
                                </div>
                              </td>
                              <td className="py-2 px-3">
                                <span className="inline-flex px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-bold text-slate-700 text-[11px]">
                                  {kelasAsal || '-'}
                                </span>
                              </td>
                              <td className="py-2 px-3">
                                {isXII ? (
                                  <div className="inline-flex p-0.5 bg-slate-100 rounded-md border border-slate-200">
                                    <button
                                      type="button"
                                      onClick={() => updateRowDecision(s, 'lulus')}
                                      className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                                        rowState.decision === 'lulus'
                                          ? 'bg-emerald-600 text-white shadow-2xs'
                                          : 'text-slate-600 hover:bg-white'
                                      }`}
                                    >
                                      Lulus (Alumni)
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => updateRowDecision(s, 'tidak_lulus')}
                                      className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                                        rowState.decision === 'tidak_lulus'
                                          ? 'bg-rose-600 text-white shadow-2xs'
                                          : 'text-slate-600 hover:bg-white'
                                      }`}
                                    >
                                      Tidak Lulus
                                    </button>
                                  </div>
                                ) : (
                                  <div className="inline-flex p-0.5 bg-slate-100 rounded-md border border-slate-200">
                                    <button
                                      type="button"
                                      onClick={() => updateRowDecision(s, 'naik')}
                                      className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                                        rowState.decision === 'naik'
                                          ? 'bg-blue-600 text-white shadow-2xs'
                                          : 'text-slate-600 hover:bg-white'
                                      }`}
                                    >
                                      Naik Kelas
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => updateRowDecision(s, 'tinggal')}
                                      className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                                        rowState.decision === 'tinggal'
                                          ? 'bg-amber-600 text-white shadow-2xs'
                                          : 'text-slate-600 hover:bg-white'
                                      }`}
                                    >
                                      Tinggal Kelas
                                    </button>
                                  </div>
                                )}
                              </td>
                              <td className="py-2 px-3">
                                {isXII ? (
                                  rowState.decision === 'lulus' ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[10.5px]">
                                      <Award className="w-3 h-3 text-emerald-600" />
                                      Alumni TP {tahunPelajaran || '...'}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200 font-semibold text-[10.5px]">
                                      Mengulang di {kelasAsal || 'XII'}
                                    </span>
                                  )
                                ) : rowState.decision === 'naik' ? (
                                  <input
                                    type="text"
                                    value={rowState.kelasTujuan}
                                    onChange={e => updateRowTargetClass(s.id, e.target.value)}
                                    className="w-full px-2 py-1 border border-blue-300 rounded bg-blue-50/40 font-bold text-blue-900 text-[11px] focus:outline-none focus:ring-1 focus:ring-blue-500"
                                    placeholder={suggestNextClassName(kelasAsal, tingkat)}
                                  />
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold text-[10.5px]">
                                    Tetap di {kelasAsal || tingkat}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Footer */}
          <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
            <p className="text-[11px] text-slate-500">
              Siswa kelas XII yang dinyatakan <strong className="text-emerald-700">Lulus</strong> akan otomatis tersimpan di kategori{' '}
              <strong className="text-emerald-700">Alumni TP {tahunPelajaran || '...'}</strong>.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Simpan Keputusan ({selectedStudents.length} Siswa)</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
