import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  Medal,
  Plus,
  Printer,
  Search,
  Trash2,
  Users
} from 'lucide-react';
import { Guru, SchoolProfile, Tendik, User } from '../types';
import { appendAuditLog } from '../services/storageService';
import {
  SATYALANCANA_STATUS_BADGE,
  SATYALANCANA_STATUS_OPTIONS,
  SATYALANCANA_TIER_META,
  SatyalancanaBundle,
  SatyalancanaNominee,
  SatyalancanaStatus,
  SatyalancanaTier,
  analyzeGtkSatyalancana,
  buildNomineeFromAnalysis,
  createDefaultSatyalancanaChecklist,
  exportSatyalancanaExcel,
  formatTanggalIndo,
  getChecklistProgress,
  getStoredSatyalancanaBundle,
  getTodayIso,
  saveStoredSatyalancanaBundle
} from '../utils/satyalancanaHelpers';
import {
  SatyalancanaPrintDocType,
  SatyalancanaPrintSheets
} from './SatyalancanaPrintSheets';

interface UsulanSatyalancanaViewProps {
  profile: SchoolProfile;
  currentUser: User;
  guruList: Guru[];
  tendikList: Tendik[];
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
}

type ActiveTab = 'seleksi' | 'usulan' | 'cetak';
type EntityFilter = 'guru' | 'tendik' | 'all';
type EligibilityFilter = 'ALL' | 'X' | 'XX' | 'XXX' | 'BELUM' | 'NO_TMT';

export const UsulanSatyalancanaView: React.FC<UsulanSatyalancanaViewProps> = ({
  profile,
  currentUser,
  guruList,
  tendikList,
  fallbackTtdKsUrl,
  fallbackStempelUrl
}) => {
  const [bundle, setBundle] = useState<SatyalancanaBundle>(getStoredSatyalancanaBundle);
  const [activeTab, setActiveTab] = useState<ActiveTab>('seleksi');
  const [entityFilter, setEntityFilter] = useState<EntityFilter>('guru');
  const [eligFilter, setEligFilter] = useState<EligibilityFilter>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedNomineeId, setSelectedNomineeId] = useState<string | null>(() => {
    const init = getStoredSatyalancanaBundle();
    return init.nominees[0]?.id || null;
  });
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [printDocType, setPrintDocType] = useState<SatyalancanaPrintDocType>('pengantar');
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'info' } | null>(null);

  const showToast = (text: string, tone: 'success' | 'info' = 'success') => {
    setToast({ text, tone });
    window.setTimeout(() => setToast(null), 2800);
  };

  const commitBundle = (next: SatyalancanaBundle) => {
    setBundle(next);
    saveStoredSatyalancanaBundle(next);
  };

  const cutoffDate = bundle.config.cutoffDate || getTodayIso();

  const allAnalysis = useMemo(() => {
    const gRows = (Array.isArray(guruList) ? guruList : []).map(g =>
      analyzeGtkSatyalancana(g, 'guru', cutoffDate)
    );
    const tRows = (Array.isArray(tendikList) ? tendikList : []).map(t =>
      analyzeGtkSatyalancana(t, 'tendik', cutoffDate)
    );
    return [...gRows, ...tRows];
  }, [guruList, tendikList, cutoffDate]);

  const entityScopedAnalysis = useMemo(() => {
    return allAnalysis.filter(item => {
      if (entityFilter === 'guru') return item.entityType === 'guru';
      if (entityFilter === 'tendik') return item.entityType === 'tendik';
      return true;
    });
  }, [allAnalysis, entityFilter]);

  const summaryCounts = useMemo(() => {
    const x = entityScopedAnalysis.filter(a => a.eligibility === 'X').length;
    const xx = entityScopedAnalysis.filter(a => a.eligibility === 'XX').length;
    const xxx = entityScopedAnalysis.filter(a => a.eligibility === 'XXX').length;
    const proposed = bundle.nominees.length;
    return { x, xx, xxx, proposed };
  }, [entityScopedAnalysis, bundle.nominees.length]);

  const nomineeByGtkId = useMemo(() => {
    const map = new Map<string, SatyalancanaNominee>();
    bundle.nominees.forEach(n => map.set(n.gtkId, n));
    return map;
  }, [bundle.nominees]);

  const filteredAnalysis = useMemo(() => {
    const q = (searchTerm || '').trim().toLowerCase();
    return entityScopedAnalysis
      .filter(a => {
        if (eligFilter !== 'ALL' && a.eligibility !== eligFilter) return false;
        if (!q) return true;
        return (
          (a.nama || '').toLowerCase().includes(q) ||
          (a.nip || '').toLowerCase().includes(q) ||
          (a.pangkatGolongan || '').toLowerCase().includes(q) ||
          (a.jabatan || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const rank: Record<string, number> = {
          XXX: 0,
          XX: 1,
          X: 2,
          BELUM: 3,
          NO_TMT: 4,
          NON_PNS: 5
        };
        const rDiff = (rank[a.eligibility] ?? 9) - (rank[b.eligibility] ?? 9);
        if (rDiff !== 0) return rDiff;
        if (b.masaKerjaTahun !== a.masaKerjaTahun) return b.masaKerjaTahun - a.masaKerjaTahun;
        return (a.nama || '').localeCompare(b.nama || '', 'id');
      });
  }, [entityScopedAnalysis, eligFilter, searchTerm]);

  const handleToggleNominee = (
    a: ReturnType<typeof analyzeGtkSatyalancana>,
    overrideTier?: SatyalancanaTier
  ) => {
    const existing = nomineeByGtkId.get(a.gtkId);
    if (existing) {
      const nextNominees = bundle.nominees.filter(n => n.gtkId !== a.gtkId);
      commitBundle({ ...bundle, nominees: nextNominees });
      if (selectedNomineeId === existing.id) {
        setSelectedNomineeId(nextNominees[0]?.id || null);
      }
      showToast(`${a.nama} dikeluarkan dari daftar usulan.`, 'info');
      return;
    }
    const created = buildNomineeFromAnalysis(a, profile.namaSekolah, overrideTier);
    const nextNominees = [...bundle.nominees, created];
    commitBundle({ ...bundle, nominees: nextNominees });
    setSelectedNomineeId(created.id);
    appendAuditLog(
      'TAMBAH_USULAN_SATYALANCANA',
      `Menambahkan ${created.nama} ke usulan Satyalancana ${created.tier} Tahun oleh ${currentUser.name}.`
    );
    showToast(`${created.nama} masuk usulan Satyalancana ${created.tier} Tahun.`);
  };

  const handleBulkAddTier = (tier: SatyalancanaTier) => {
    const candidates = entityScopedAnalysis.filter(
      a => a.eligibility === tier && !nomineeByGtkId.has(a.gtkId)
    );
    if (candidates.length === 0) {
      showToast(`Semua pegawai layak kategori ${tier} Tahun sudah masuk daftar usulan.`, 'info');
      return;
    }
    const added = candidates.map(a => buildNomineeFromAnalysis(a, profile.namaSekolah, tier));
    const nextNominees = [...bundle.nominees, ...added];
    commitBundle({ ...bundle, nominees: nextNominees });
    if (!selectedNomineeId && added[0]) {
      setSelectedNomineeId(added[0].id);
    }
    appendAuditLog(
      'USULAN_MASSAL_SATYALANCANA',
      `Menambahkan ${added.length} pegawai layak Satyalancana ${tier} Tahun oleh ${currentUser.name}.`
    );
    showToast(`${added.length} pegawai layak ${tier} Tahun berhasil ditambahkan ke daftar usulan.`);
  };

  const selectedNominee = useMemo(
    () => bundle.nominees.find(n => n.id === selectedNomineeId) || bundle.nominees[0] || null,
    [bundle.nominees, selectedNomineeId]
  );

  const updateNominee = (id: string, patch: Partial<SatyalancanaNominee>) => {
    const nextNominees = bundle.nominees.map(n => {
      if (n.id !== id) return n;
      const merged = { ...n, ...patch, updatedAt: new Date().toISOString() };
      if (patch.tier && patch.tier !== n.tier) {
        merged.checklist = (merged.checklist || createDefaultSatyalancanaChecklist(patch.tier)).map(
          item =>
            item.key === 'piagam_lama'
              ? { ...item, checked: patch.tier === 'X' ? true : item.checked }
              : item
        );
      }
      return merged;
    });
    commitBundle({ ...bundle, nominees: nextNominees });
  };

  const toggleChecklist = (nomineeId: string, itemKey: string) => {
    const target = bundle.nominees.find(n => n.id === nomineeId);
    if (!target) return;
    const nextChecklist = (target.checklist || []).map(it =>
      it.key === itemKey ? { ...it, checked: !it.checked } : it
    );
    updateNominee(nomineeId, { checklist: nextChecklist });
  };

  const markAllChecklistDone = (nomineeId: string) => {
    const target = bundle.nominees.find(n => n.id === nomineeId);
    if (!target) return;
    const nextChecklist = (target.checklist || []).map(it => ({ ...it, checked: true }));
    updateNominee(nomineeId, { checklist: nextChecklist });
    showToast('Seluruh berkas ditandai lengkap.');
  };

  const deleteNominee = (id: string) => {
    const target = bundle.nominees.find(n => n.id === id);
    const nextNominees = bundle.nominees.filter(n => n.id !== id);
    commitBundle({ ...bundle, nominees: nextNominees });
    setConfirmDeleteId(null);
    if (selectedNomineeId === id) {
      setSelectedNomineeId(nextNominees[0]?.id || null);
    }
    if (target) {
      showToast(`${target.nama} dihapus dari daftar usulan.`, 'info');
    }
  };

  const updateConfig = (patch: Partial<SatyalancanaBundle['config']>) => {
    commitBundle({
      ...bundle,
      config: { ...bundle.config, ...patch }
    });
  };

  const setQuickCutoff = (mode: 'today' | 'hut_ri' | 'hari_pahlawan') => {
    const yr = new Date().getFullYear();
    const next =
      mode === 'today'
        ? getTodayIso()
        : mode === 'hut_ri'
        ? `${yr}-08-17`
        : `${yr}-11-10`;
    updateConfig({
      cutoffDate: next,
      periodePenganugerahan:
        mode === 'hut_ri'
          ? `17 Agustus ${yr} (HUT RI)`
          : mode === 'hari_pahlawan'
          ? `10 November ${yr} (Hari Pahlawan / HGN)`
          : bundle.config.periodePenganugerahan
    });
  };

  return (
    <div className="space-y-4">
      <style>{`
        @media print {
          @page {
            size: ${printDocType === 'nominatif' ? 'A4 landscape' : 'A4 portrait'};
            margin: 12mm;
          }
          body * {
            visibility: hidden !important;
          }
          .satyalancana-print-area, .satyalancana-print-area * {
            visibility: visible !important;
          }
          .satyalancana-print-area {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
          }
          .satyalancana-print-sheet {
            border: none !important;
            box-shadow: none !important;
            padding: 0 !important;
            max-width: none !important;
          }
        }
      `}</style>

      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-800 border border-amber-300 flex items-center justify-center shrink-0">
            <Medal className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-900">
              Usulan Satyalancana Karya Satya (X, XX, XXX Tahun)
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              Deteksi otomatis masa kerja PNS Guru &amp; Tendik dari NIP / tanggal CPNS sesuai UU No. 20/2009 &amp; PP No. 35/2010.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportSatyalancanaExcel(bundle, profile.namaSekolah)}
            disabled={bundle.nominees.length === 0}
            className="px-3 py-2 text-xs font-semibold rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Ekspor Excel</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('cetak')}
            className="px-3 py-2 text-xs font-bold rounded-lg bg-slate-900 hover:bg-slate-800 text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak Surat Usulan</span>
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`px-3.5 py-2.5 rounded-lg border text-xs font-medium flex items-center gap-2 ${
            toast.tone === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-sky-50 border-sky-200 text-sky-900'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setActiveTab('seleksi');
            setEligFilter('X');
          }}
          className="text-left bg-white border border-orange-200 hover:border-orange-400 rounded-xl p-3.5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-orange-800">
            <span>Layak X Tahun (Perunggu)</span>
            <Award className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">{summaryCounts.x}</div>
          <div className="text-[10.5px] text-slate-500">Masa kerja 10–19 tahun</div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('seleksi');
            setEligFilter('XX');
          }}
          className="text-left bg-white border border-slate-300 hover:border-slate-500 rounded-xl p-3.5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
            <span>Layak XX Tahun (Perak)</span>
            <Award className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">{summaryCounts.xx}</div>
          <div className="text-[10.5px] text-slate-500">Masa kerja 20–29 tahun</div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('seleksi');
            setEligFilter('XXX');
          }}
          className="text-left bg-white border border-amber-300 hover:border-amber-500 rounded-xl p-3.5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-amber-800">
            <span>Layak XXX Tahun (Emas)</span>
            <Medal className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">{summaryCounts.xxx}</div>
          <div className="text-[10.5px] text-slate-500">Masa kerja &ge; 30 tahun</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('usulan')}
          className="text-left bg-slate-900 text-white rounded-xl p-3.5 hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-amber-300">
            <span>Masuk Daftar Usulan</span>
            <ClipboardCheck className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black mt-1">{summaryCounts.proposed}</div>
          <div className="text-[10.5px] text-slate-300">Siap verifikasi berkas &amp; cetak</div>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'seleksi' as ActiveTab, label: '1. Monitoring & Seleksi Otomatis', icon: Users },
          {
            id: 'usulan' as ActiveTab,
            label: `2. Daftar Usulan & Berkas (${bundle.nominees.length})`,
            icon: ClipboardCheck
          },
          { id: 'cetak' as ActiveTab, label: '3. Cetak Surat & Lampiran Resmi', icon: FileText }
        ].map(t => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: MONITORING & SELEKSI */}
      {activeTab === 'seleksi' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4 shadow-xs">
          {/* Controls */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Kelompok Pegawai
                </label>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                  {(
                    [
                      { id: 'guru', label: 'Guru' },
                      { id: 'tendik', label: 'Tendik' },
                      { id: 'all', label: 'Semua GTK' }
                    ] as const
                  ).map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEntityFilter(opt.id)}
                      className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                        entityFilter === opt.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Tanggal Hitung Masa Kerja
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="date"
                    value={cutoffDate}
                    onChange={e => updateConfig({ cutoffDate: e.target.value || getTodayIso() })}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setQuickCutoff('today')}
                    className="px-2 py-1.5 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer"
                  >
                    Hari Ini
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickCutoff('hut_ri')}
                    className="px-2 py-1.5 text-[11px] font-medium bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg cursor-pointer"
                  >
                    17 Agt
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickCutoff('hari_pahlawan')}
                    className="px-2 py-1.5 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer"
                  >
                    10 Nov
                  </button>
                </div>
              </div>
            </div>

            {/* Bulk Add */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(['X', 'XX', 'XXX'] as SatyalancanaTier[]).map(tier => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => handleBulkAddTier(tier)}
                  className={`px-2.5 py-1.5 text-[11px] font-bold rounded-lg flex items-center gap-1 cursor-pointer ${SATYALANCANA_TIER_META[tier].solidClass} hover:opacity-90`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Usulkan Semua {tier}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Search & Eligibility Filters */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap gap-1.5 text-xs">
              {(
                [
                  { id: 'ALL', label: 'Semua' },
                  { id: 'XXX', label: 'XXX Thn' },
                  { id: 'XX', label: 'XX Thn' },
                  { id: 'X', label: 'X Thn' },
                  { id: 'BELUM', label: 'Belum 10 Thn' },
                  { id: 'NO_TMT', label: 'Perlu Cek TMT' }
                ] as const
              ).map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setEligFilter(f.id)}
                  className={`px-2.5 py-1 rounded-md border font-semibold cursor-pointer ${
                    eligFilter === f.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Cari nama, NIP, golongan..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2 text-left">Nama / NIP</th>
                  <th className="px-3 py-2 text-left">Gol. / Status</th>
                  <th className="px-3 py-2 text-left">TMT CPNS</th>
                  <th className="px-3 py-2 text-center">Masa Kerja</th>
                  <th className="px-3 py-2 text-center">Rekomendasi</th>
                  <th className="px-3 py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAnalysis.map(a => {
                  const existing = nomineeByGtkId.get(a.gtkId);
                  return (
                    <tr key={`${a.entityType}-${a.gtkId}`} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-slate-900">{a.nama}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {a.nip} · {a.jabatan}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-800">{a.pangkatGolongan}</div>
                        <div className="text-[10.5px] text-slate-500">{a.statusKepegawaian}</div>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="font-mono text-slate-800">
                          {a.tmtCpns ? formatTanggalIndo(a.tmtCpns) : '-'}
                        </div>
                        {a.tmtSource !== 'Tidak Ada' && (
                          <div className="text-[10px] text-slate-500">sumber: {a.tmtSource}</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap font-semibold text-slate-800">
                        {a.tmtCpns && a.isPns
                          ? `${a.masaKerjaTahun} thn ${a.masaKerjaBulan} bln`
                          : '-'}
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        {a.eligibility === 'X' ||
                        a.eligibility === 'XX' ||
                        a.eligibility === 'XXX' ? (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-bold ${SATYALANCANA_TIER_META[a.eligibility].badgeClass}`}
                          >
                            {SATYALANCANA_TIER_META[a.eligibility].shortLabel}
                          </span>
                        ) : a.eligibility === 'BELUM' ? (
                          <span className="text-[11px] text-slate-500">
                            Target X: {a.nextMilestone?.tahunTarget || '-'}
                          </span>
                        ) : a.eligibility === 'NO_TMT' ? (
                          <span className="text-[11px] text-amber-700 font-medium">
                            TMT belum terbaca
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">Non-PNS</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleToggleNominee(a)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                            existing
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200'
                              : 'bg-slate-900 text-white hover:bg-slate-700'
                          }`}
                        >
                          {existing ? `Diusulkan (${existing.tier})` : '+ Usulkan'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredAnalysis.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Tidak ada data pegawai yang sesuai filter pencarian.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: DAFTAR USULAN & BERKAS */}
      {activeTab === 'usulan' && (
        <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-4">
          {/* Left list */}
          <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2 shadow-xs">
            <div className="text-xs font-bold text-slate-900 px-1 pb-1 border-b border-slate-100">
              Daftar Nominatif ({bundle.nominees.length} Pegawai)
            </div>
            {bundle.nominees.length === 0 ? (
              <div className="py-8 px-3 text-center text-xs text-slate-500 space-y-2">
                <p>Belum ada pegawai dalam daftar usulan.</p>
                <button
                  type="button"
                  onClick={() => setActiveTab('seleksi')}
                  className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer"
                >
                  Pilih Pegawai
                </button>
              </div>
            ) : (
              <div className="space-y-1.5 max-h-[560px] overflow-y-auto pr-1">
                {bundle.nominees.map(n => {
                  const prog = getChecklistProgress(n);
                  const active = selectedNominee?.id === n.id;
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        setSelectedNomineeId(n.id);
                        setConfirmDeleteId(null);
                      }}
                      className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-amber-50/70 border-amber-400'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">{n.nama}</div>
                          <div className="text-[10.5px] font-mono text-slate-500 truncate">
                            {n.nip}
                          </div>
                        </div>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${SATYALANCANA_TIER_META[n.tier].badgeClass}`}
                        >
                          {n.tier}
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-1.5 text-[10.5px]">
                        <span
                          className={`px-1.5 py-0.5 rounded border font-medium ${SATYALANCANA_STATUS_BADGE[n.status]}`}
                        >
                          {n.status}
                        </span>
                        <span className="font-mono text-slate-600">
                          Berkas {prog.done}/{prog.total}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right detail */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs space-y-5">
            {!selectedNominee ? (
              <div className="py-12 text-center text-xs text-slate-500">
                Pilih salah satu pegawai di sebelah kiri untuk melengkapi data SK &amp; ceklist berkas Satyalancana.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm sm:text-base font-bold text-slate-900">
                        {selectedNominee.nama}
                      </h2>
                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] font-bold ${SATYALANCANA_TIER_META[selectedNominee.tier].badgeClass}`}
                      >
                        Satyalancana {selectedNominee.tier} Tahun
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 font-mono mt-0.5">
                      NIP. {selectedNominee.nip} · {selectedNominee.pangkatGolongan} · Masa Kerja:{' '}
                      {selectedNominee.masaKerjaTahun} thn {selectedNominee.masaKerjaBulan} bln
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPrintDocType('disiplin');
                        setActiveTab('cetak');
                      }}
                      className="px-2.5 py-1.5 text-[11px] font-semibold border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                    >
                      Cetak Ket. Disiplin
                    </button>
                    {confirmDeleteId === selectedNominee.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => deleteNominee(selectedNominee.id)}
                          className="px-2.5 py-1.5 text-[11px] font-bold bg-rose-600 text-white rounded-lg cursor-pointer"
                        >
                          Ya, Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 text-[11px] border border-slate-300 rounded-lg cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(selectedNominee.id)}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                        title="Hapus dari daftar usulan"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Form fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Kategori Usulan
                    </label>
                    <select
                      value={selectedNominee.tier}
                      onChange={e =>
                        updateNominee(selectedNominee.id, {
                          tier: e.target.value as SatyalancanaTier
                        })
                      }
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                    >
                      <option value="X">X Tahun (10 thn - Perunggu)</option>
                      <option value="XX">XX Tahun (20 thn - Perak)</option>
                      <option value="XXX">XXX Tahun (30 thn - Emas)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Status Usulan
                    </label>
                    <select
                      value={selectedNominee.status}
                      onChange={e =>
                        updateNominee(selectedNominee.id, {
                          status: e.target.value as SatyalancanaStatus
                        })
                      }
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                    >
                      {SATYALANCANA_STATUS_OPTIONS.map(st => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      TMT CPNS
                    </label>
                    <input
                      type="date"
                      value={selectedNominee.tmtCpns}
                      onChange={e =>
                        updateNominee(selectedNominee.id, { tmtCpns: e.target.value })
                      }
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nomor SK CPNS
                    </label>
                    <input
                      type="text"
                      value={selectedNominee.skCpns}
                      onChange={e =>
                        updateNominee(selectedNominee.id, { skCpns: e.target.value })
                      }
                      placeholder="Mis. 813.3/..."
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      SK Pangkat Terakhir
                    </label>
                    <input
                      type="text"
                      value={selectedNominee.skPangkatTerakhir}
                      onChange={e =>
                        updateNominee(selectedNominee.id, { skPangkatTerakhir: e.target.value })
                      }
                      placeholder="Mis. 823.4/..."
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nilai SKP 2 Tahun Terakhir
                    </label>
                    <input
                      type="text"
                      value={selectedNominee.nilaiSkp2Thn}
                      onChange={e =>
                        updateNominee(selectedNominee.id, { nilaiSkp2Thn: e.target.value })
                      }
                      placeholder="Mis. Baik / Sangat Baik"
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  {selectedNominee.tier !== 'X' && (
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        No. Piagam Satyalancana Lama
                      </label>
                      <input
                        type="text"
                        value={selectedNominee.noPiagamSebelumnya}
                        onChange={e =>
                          updateNominee(selectedNominee.id, {
                            noPiagamSebelumnya: e.target.value
                          })
                        }
                        placeholder="Nomor Keppres sebelumnya"
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Riwayat Hukuman Disiplin
                    </label>
                    <select
                      value={selectedNominee.hukumanDisiplin}
                      onChange={e =>
                        updateNominee(selectedNominee.id, {
                          hukumanDisiplin: e.target
                            .value as SatyalancanaNominee['hukumanDisiplin']
                        })
                      }
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="Tidak Pernah">Tidak Pernah</option>
                      <option value="Pernah (Sedang/Berat)">Pernah (Sedang/Berat)</option>
                    </select>
                  </div>
                  <div className={selectedNominee.tier === 'X' ? 'sm:col-span-2' : ''}>
                    <label className="block font-semibold text-slate-700 mb-1">Catatan</label>
                    <input
                      type="text"
                      value={selectedNominee.catatan}
                      onChange={e =>
                        updateNominee(selectedNominee.id, { catatan: e.target.value })
                      }
                      placeholder="Keterangan tambahan berkas"
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                {/* Checklist */}
                {(() => {
                  const prog = getChecklistProgress(selectedNominee);
                  return (
                    <div className="border border-slate-200 rounded-lg p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-slate-900">
                            Ceklist Kelengkapan Berkas ({prog.done}/{prog.total} — {prog.pct}%)
                          </div>
                          <div className="w-48 h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1">
                            <div
                              className="h-full bg-emerald-600 transition-all"
                              style={{ width: `${prog.pct}%` }}
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => markAllChecklistDone(selectedNominee.id)}
                          className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-md cursor-pointer"
                        >
                          Tandai Semua Lengkap
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {(selectedNominee.checklist || [])
                          .filter(it => it.requiredFor === 'ALL' || selectedNominee.tier !== 'X')
                          .map(it => (
                            <label
                              key={it.key}
                              className={`flex items-start gap-2 p-2 rounded-lg border text-xs cursor-pointer ${
                                it.checked
                                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={it.checked}
                                onChange={() => toggleChecklist(selectedNominee.id, it.key)}
                                className="mt-0.5 rounded border-slate-300 text-emerald-600"
                              />
                              <span>{it.label}</span>
                            </label>
                          ))}
                      </div>
                    </div>
                  );
                })()}
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CETAK SURAT & LAMPIRAN */}
      {activeTab === 'cetak' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5 text-xs">
                {(
                  [
                    { id: 'pengantar', label: 'Surat Pengantar' },
                    { id: 'nominatif', label: 'Lampiran Daftar Nominatif (Landscape)' },
                    { id: 'disiplin', label: 'Surat Ket. Bebas Hukdis' }
                  ] as const
                ).map(d => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setPrintDocType(d.id)}
                    className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                      printDocType === d.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak / Simpan PDF</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nomor Surat Pengantar
                </label>
                <input
                  type="text"
                  value={bundle.config.nomorSuratPengantar}
                  onChange={e => updateConfig({ nomorSuratPengantar: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nomor Surat Ket. Disiplin
                </label>
                <input
                  type="text"
                  value={bundle.config.nomorSuratDisiplinPrefix}
                  onChange={e => updateConfig({ nomorSuratDisiplinPrefix: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tanggal Surat</label>
                <input
                  type="date"
                  value={bundle.config.tanggalSurat}
                  onChange={e => updateConfig({ tanggalSurat: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Periode Penganugerahan
                </label>
                <input
                  type="text"
                  value={bundle.config.periodePenganugerahan}
                  onChange={e => updateConfig({ periodePenganugerahan: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Tujuan Instansi</label>
                <textarea
                  rows={2}
                  value={bundle.config.tujuanInstansi}
                  onChange={e => updateConfig({ tujuanInstansi: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Tembusan</label>
                <textarea
                  rows={2}
                  value={bundle.config.tembusan}
                  onChange={e => updateConfig({ tembusan: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              {printDocType === 'disiplin' && bundle.nominees.length > 0 && (
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Pegawai pada Surat Ket. Bebas Hukdis
                  </label>
                  <select
                    value={selectedNominee?.id || ''}
                    onChange={e => setSelectedNomineeId(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    {bundle.nominees.map(n => (
                      <option key={n.id} value={n.id}>
                        {n.nama} — Satyalancana {n.tier} Thn
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          <div className="satyalancana-print-area overflow-x-auto pb-4">
            <SatyalancanaPrintSheets
              profile={profile}
              bundle={bundle}
              docType={printDocType}
              selectedDisiplinNominee={selectedNominee}
              fallbackTtdKsUrl={fallbackTtdKsUrl}
              fallbackStempelUrl={fallbackStempelUrl}
            />
          </div>
        </div>
      )}
    </div>
  );
};
