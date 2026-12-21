import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Calculator,
  CalendarClock,
  CheckCircle2,
  FileSpreadsheet,
  FolderOpen,
  Printer,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
  AlertTriangle,
  Info
} from 'lucide-react';
import {
  Guru,
  KgbPegawaiRecord,
  KgbStatusAsn,
  SchoolProfile,
  Tendik
} from '../types';
import {
  ASN_GOLONGAN_REF,
  buildKgbRecordFromGtk,
  calculateKgbSchedule,
  detectAsnStatus,
  extractGolonganCode,
  formatMkgLabel
} from '../utils/kgbCalculator';
import { formatRupiah } from '../utils/direktoriBerkasPresets';
import { formatNamaGelarTu } from '../utils/programKerjaTuPresets';
import { formatTanggalIndoPanjang } from '../utils/cutiSkPresets';

interface KgbCalculatorPanelProps {
  profile: SchoolProfile;
  guruList: Guru[];
  tendikList: Tendik[];
  kgbRecords: KgbPegawaiRecord[];
  onSaveRecords: (next: KgbPegawaiRecord[]) => void;
  onOpenGajiBerkalaFolder: () => void;
  onUploadSkKgbForEmployee: (pegawaiId?: string, pegawaiKategori?: 'guru' | 'tendik') => void;
  onTriggerPrintRekap: (rows: { rec: KgbPegawaiRecord; calc: ReturnType<typeof calculateKgbSchedule> }[]) => void;
  showToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

const DEFAULT_DRAFT: KgbPegawaiRecord = {
  id: '',
  pegawaiNama: '',
  pegawaiNip: '',
  jabatan: 'Guru',
  statusAsn: 'PNS',
  golongan: 'III/b',
  tmtAwalKerja: '2020-01-01',
  nomorSkSebelumnya: '',
  tmtKgbSebelumnya: '2024-01-01',
  mkgSebelumnyaTahun: 4,
  mkgSebelumnyaBulan: 0,
  gajiPokokSebelumnya: 3089300,
  updatedAt: ''
};

export const KgbCalculatorPanel: React.FC<KgbCalculatorPanelProps> = ({
  profile,
  guruList,
  tendikList,
  kgbRecords,
  onSaveRecords,
  onOpenGajiBerkalaFolder,
  onUploadSkKgbForEmployee,
  onTriggerPrintRekap,
  showToast
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [referenceDate, setReferenceDate] = useState<string>(todayIso);
  const [customStepPercent, setCustomStepPercent] = useState<number>(3.15);
  const [draft, setDraft] = useState<KgbPegawaiRecord>(() => ({
    ...DEFAULT_DRAFT,
    id: `kgb-draft-${Date.now()}`
  }));
  const [statusFilter, setStatusFilter] = useState<'ALL' | KgbStatusAsn>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Strictly PNS & PPPK (P3K) eligible roster
  const eligibleAsnList = useMemo(() => {
    const out: { person: Guru | Tendik; kategori: 'guru' | 'tendik'; statusAsn: KgbStatusAsn; nama: string }[] = [];
    guruList.forEach(g => {
      const s = detectAsnStatus(g.statusKepegawaian || g.status);
      if (s) {
        out.push({ person: g, kategori: 'guru', statusAsn: s, nama: formatNamaGelarTu(g.nama, g.gelar) });
      }
    });
    tendikList.forEach(t => {
      const s = detectAsnStatus(t.statusKepegawaian || t.status);
      if (s) {
        out.push({ person: t, kategori: 'tendik', statusAsn: s, nama: formatNamaGelarTu(t.nama, t.gelar) });
      }
    });
    return out.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [guruList, tendikList]);

  const draftCalc = useMemo(
    () => calculateKgbSchedule(draft, referenceDate, customStepPercent),
    [draft, referenceDate, customStepPercent]
  );

  const computedList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return kgbRecords
      .map(rec => ({
        rec,
        calc: calculateKgbSchedule(rec, referenceDate, customStepPercent)
      }))
      .filter(({ rec }) => (statusFilter === 'ALL' ? true : rec.statusAsn === statusFilter))
      .filter(({ rec }) => {
        if (!q) return true;
        return (
          rec.pegawaiNama.toLowerCase().includes(q) ||
          (rec.pegawaiNip || '').toLowerCase().includes(q) ||
          rec.golongan.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (a.calc.tmtKgbBerikutnya || '9999').localeCompare(b.calc.tmtKgbBerikutnya || '9999'));
  }, [kgbRecords, referenceDate, customStepPercent, statusFilter, searchQuery]);

  const kpiStats = useMemo(() => {
    const all = kgbRecords.map(r => calculateKgbSchedule(r, referenceDate, customStepPercent));
    return {
      total: kgbRecords.length,
      pns: kgbRecords.filter(r => r.statusAsn === 'PNS').length,
      pppk: kgbRecords.filter(r => r.statusAsn === 'PPPK').length,
      jatuhTempo: all.filter(c => c.statusUrgensi === 'jatuh_tempo').length,
      segera: all.filter(c => c.statusUrgensi === 'segera').length
    };
  }, [kgbRecords, referenceDate, customStepPercent]);

  const handleSelectAsnPerson = (val: string) => {
    if (!val) return;
    const [kat, id] = val.split('::') as ['guru' | 'tendik', string];
    const match = eligibleAsnList.find(x => x.kategori === kat && x.person.id === id);
    if (!match) return;

    const existing = kgbRecords.find(r => r.pegawaiKategori === kat && r.pegawaiId === id);
    if (existing) {
      setDraft({ ...existing });
      showToast(`Data dasar KGB ${existing.pegawaiNama} dimuat dari pantauan.`, 'info');
      return;
    }

    const built = buildKgbRecordFromGtk(match.person, match.kategori);
    if (built) {
      setDraft(built);
      showToast(`Pegawai ${built.statusAsn} ${built.pegawaiNama} dimuat ke kalkulator.`);
    }
  };

  const handleSaveDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.pegawaiNama.trim()) {
      showToast('Nama pegawai PNS / PPPK wajib diisi.', 'error');
      return;
    }
    if (!draft.tmtKgbSebelumnya) {
      showToast('TMT Gaji Berkala sebelumnya wajib diisi.', 'error');
      return;
    }
    const targetId = draft.id || `kgb-manual-${Date.now()}`;
    const saved: KgbPegawaiRecord = {
      ...draft,
      id: targetId,
      pegawaiNama: draft.pegawaiNama.trim().toUpperCase(),
      updatedAt: new Date().toISOString()
    };
    const exists = kgbRecords.some(r => r.id === targetId);
    const next = exists
      ? kgbRecords.map(r => (r.id === targetId ? saved : r))
      : [saved, ...kgbRecords];
    onSaveRecords(next);
    setDraft(saved);
    showToast(`Data KGB ${saved.pegawaiNama} (${saved.statusAsn}) disimpan ke daftar pantauan.`);
  };

  const handleSyncAsnFromMaster = () => {
    if (eligibleAsnList.length === 0) {
      showToast(
        'Belum ada pegawai berstatus PNS atau PPPK (P3K) pada Master Guru & Tendik.',
        'info'
      );
      return;
    }
    const existingKeys = new Set(
      kgbRecords.filter(r => r.pegawaiId).map(r => `${r.pegawaiKategori}:${r.pegawaiId}`)
    );
    const additions: KgbPegawaiRecord[] = [];
    eligibleAsnList.forEach(({ person, kategori }) => {
      if ((person.statusAktif || 'Aktif') !== 'Aktif') return;
      const key = `${kategori}:${person.id}`;
      if (!existingKeys.has(key)) {
        const built = buildKgbRecordFromGtk(person, kategori);
        if (built) additions.push(built);
      }
    });
    if (additions.length === 0) {
      showToast('Seluruh pegawai PNS & PPPK aktif sudah ada di daftar pantauan KGB.', 'info');
      return;
    }
    onSaveRecords([...kgbRecords, ...additions]);
    showToast(`${additions.length} pegawai PNS/PPPK ditambahkan ke daftar pantauan KGB.`);
  };

  const handleDeleteRecord = (id: string) => {
    onSaveRecords(kgbRecords.filter(r => r.id !== id));
    setConfirmDeleteId(null);
    showToast('Data KGB dihapus dari daftar pantauan.');
  };

  const handleExportExcel = () => {
    const rows = computedList.map(({ rec, calc }, idx) => ({
      No: idx + 1,
      Nama: rec.pegawaiNama,
      NIP: rec.pegawaiNip || '',
      Status: rec.statusAsn === 'PPPK' ? 'PPPK (P3K)' : 'PNS',
      Golongan: rec.golongan,
      'TMT Awal': rec.tmtAwalKerja || '',
      'Masa Kerja Saat Ini': calc.masaKerjaSaatIni?.label || '-',
      'TMT KGB Sebelumnya': rec.tmtKgbSebelumnya,
      'MKG Sebelumnya': formatMkgLabel(rec.mkgSebelumnyaTahun, rec.mkgSebelumnyaBulan),
      'Gaji Pokok Lama': rec.gajiPokokSebelumnya,
      'TMT KGB Berikutnya (+2 Thn)': calc.tmtKgbBerikutnya,
      'MKG Berikutnya (+2 Thn)': formatMkgLabel(calc.mkgBerikutnya.tahun, calc.mkgBerikutnya.bulan),
      'Gaji Pokok Baru (Est./SK)': calc.gajiBaruFinal,
      'Selisih Kenaikan': calc.selisihRp,
      'Status Jadwal': calc.statusLabel,
      'No. SK Lama': rec.nomorSkSebelumnya || ''
    }));
    const ws = XLSX.utils.json_to_sheet(
      rows.length > 0 ? rows : [{ Keterangan: 'Belum ada data pantauan KGB PNS/PPPK' }]
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Jadwal KGB 2 Tahunan');
    XLSX.writeFile(wb, `Rekap_KGB_ASN_SMAN9_${referenceDate}.xlsx`);
    showToast('Rekap masa kerja & KGB 2 tahunan berhasil diekspor ke Excel.');
  };

  const golonganOptions = ASN_GOLONGAN_REF[draft.statusAsn] || ASN_GOLONGAN_REF.PNS;

  return (
    <div className="space-y-4">
      {/* KPI & Quick Navigation Strip */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-blue-700" />
            <h2 className="text-sm font-bold text-slate-900">
              Rumus Masa Kerja &amp; Kenaikan Gaji Berkala (KGB) 2 Tahunan
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
              Khusus PNS &amp; PPPK (P3K)
            </span>
          </div>
          <p className="text-[11px] text-slate-600">
            Menghitung otomatis Masa Kerja, MKG +2 Tahun, TMT KGB Berikutnya, dan estimasi gaji pokok baru (PP No. 5/2024 &amp; Perpres No. 11/2024).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenGajiBerkalaFolder}
            className="px-3 py-1.5 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-700" />
            <span>Buka Folder Gaji Berkala</span>
          </button>
          <button
            type="button"
            onClick={handleSyncAsnFromMaster}
            className="px-3 py-1.5 text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sinkron PNS &amp; P3K</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            disabled={computedList.length === 0}
            onClick={() => onTriggerPrintRekap(computedList)}
            className="px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-amber-400" />
            <span>Cetak Jadwal</span>
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-3.5">
          <div className="text-[11px] text-slate-500 font-medium">Pegawai ASN Dipantau</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
            {kpiStats.total}
            <span className="text-[11px] font-normal text-slate-500 ml-1.5">
              ({kpiStats.pns} PNS · {kpiStats.pppk} P3K)
            </span>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-rose-200 bg-rose-50/40 p-3.5">
          <div className="text-[11px] text-rose-700 font-semibold">Sudah Jatuh Tempo KGB</div>
          <div className="text-xl font-bold text-rose-800 tabular-nums mt-0.5">
            {kpiStats.jatuhTempo}
            <span className="text-[11px] font-normal text-rose-700 ml-1.5">pegawai</span>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-amber-200 bg-amber-50/40 p-3.5">
          <div className="text-[11px] text-amber-800 font-semibold">Segera (&le; 90 Hari Lagi)</div>
          <div className="text-xl font-bold text-amber-900 tabular-nums mt-0.5">
            {kpiStats.segera}
            <span className="text-[11px] font-normal text-amber-800 ml-1.5">pegawai</span>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3.5">
          <div className="text-[11px] text-slate-500 font-medium">Tanggal Acuan Perhitungan</div>
          <input
            type="date"
            value={referenceDate}
            onChange={e => setReferenceDate(e.target.value || todayIso)}
            className="mt-1 w-full px-2 py-1 text-xs font-semibold border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      {/* Calculator Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT: Formula Input Form */}
        <form
          onSubmit={handleSaveDraft}
          className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">Input Dasar Berkala Sebelumnya</h3>
            <span className="text-[10.5px] font-semibold text-blue-700">Siklus +2 Thn</span>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Pilih Pegawai PNS / PPPK dari Master GTK
            </label>
            <select
              value=""
              onChange={e => handleSelectAsnPerson(e.target.value)}
              className="w-full px-2.5 py-2 border border-blue-300 bg-blue-50/60 text-blue-950 font-semibold rounded-lg"
            >
              <option value="">
                — Pilih Pegawai PNS / PPPK ({eligibleAsnList.length} tersedia) —
              </option>
              {eligibleAsnList.map(({ person, kategori, statusAsn, nama }) => (
                <option key={`${kategori}:${person.id}`} value={`${kategori}::${person.id}`}>
                  [{statusAsn}] {nama}
                </option>
              ))}
            </select>
            <p className="text-[10.5px] text-slate-500 mt-1 flex items-center gap-1">
              <Info className="w-3 h-3 shrink-0" />
              GTT / PTT / Guru Kontrak tidak termasuk skema KGB 2 tahunan.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Nama Pegawai *</label>
              <input
                type="text"
                required
                value={draft.pegawaiNama}
                onChange={e => setDraft(p => ({ ...p, pegawaiNama: e.target.value }))}
                placeholder="Nama lengkap & gelar"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg uppercase font-semibold"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Status ASN *</label>
              <select
                value={draft.statusAsn}
                onChange={e => {
                  const nextStatus = e.target.value as KgbStatusAsn;
                  setDraft(p => ({
                    ...p,
                    statusAsn: nextStatus,
                    golongan: extractGolonganCode(p.golongan, nextStatus)
                  }));
                }}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-bold"
              >
                <option value="PNS">PNS (PP No. 5/2024)</option>
                <option value="PPPK">PPPK / P3K (Perpres 11/2024)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Golongan / Ruang</label>
              <select
                value={draft.golongan}
                onChange={e => setDraft(p => ({ ...p, golongan: e.target.value }))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono font-semibold"
              >
                {golonganOptions.map(g => (
                  <option key={g.code} value={g.code}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">NIP</label>
              <input
                type="text"
                value={draft.pegawaiNip || ''}
                onChange={e => setDraft(p => ({ ...p, pegawaiNip: e.target.value }))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                TMT Awal (CPNS / PPPK)
              </label>
              <input
                type="date"
                value={draft.tmtAwalKerja || ''}
                onChange={e => setDraft(p => ({ ...p, tmtAwalKerja: e.target.value }))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                TMT KGB Sebelumnya *
              </label>
              <input
                type="date"
                required
                value={draft.tmtKgbSebelumnya}
                onChange={e => setDraft(p => ({ ...p, tmtKgbSebelumnya: e.target.value }))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-semibold"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                No. SK KGB Sebelumnya
              </label>
              <input
                type="text"
                value={draft.nomorSkSebelumnya || ''}
                onChange={e => setDraft(p => ({ ...p, nomorSkSebelumnya: e.target.value }))}
                placeholder="Opsional"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                MKG Lama (Tahun)
              </label>
              <input
                type="number"
                min={0}
                max={40}
                value={draft.mkgSebelumnyaTahun}
                onChange={e =>
                  setDraft(p => ({ ...p, mkgSebelumnyaTahun: Math.max(0, Number(e.target.value) || 0) }))
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono font-bold"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                MKG Lama (Bulan)
              </label>
              <input
                type="number"
                min={0}
                max={11}
                value={draft.mkgSebelumnyaBulan}
                onChange={e =>
                  setDraft(p => ({ ...p, mkgSebelumnyaBulan: Math.max(0, Number(e.target.value) || 0) }))
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono font-bold"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Gaji Pokok Sebelumnya (Rp)
              </label>
              <input
                type="number"
                min={0}
                step={100}
                value={draft.gajiPokokSebelumnya || 0}
                onChange={e =>
                  setDraft(p => ({ ...p, gajiPokokSebelumnya: Math.max(0, Number(e.target.value) || 0) }))
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-right font-semibold"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Faktor Kenaikan / 2 Thn (%)
              </label>
              <input
                type="number"
                min={0}
                max={15}
                step={0.01}
                value={customStepPercent}
                onChange={e => setCustomStepPercent(Number(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-right"
              />
            </div>

            <div className="col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">
                Override Gaji Baru dari SK Resmi (opsional)
              </label>
              <input
                type="number"
                min={0}
                step={100}
                value={draft.gajiPokokBaruOverride || ''}
                onChange={e =>
                  setDraft(p => ({
                    ...p,
                    gajiPokokBaruOverride: e.target.value ? Number(e.target.value) : undefined
                  }))
                }
                placeholder="Kosongkan agar dihitung otomatis oleh rumus"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-right"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
            <button
              type="submit"
              className="flex-1 px-3.5 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan ke Pantauan KGB</span>
            </button>
            <button
              type="button"
              onClick={() => onUploadSkKgbForEmployee(draft.pegawaiId, draft.pegawaiKategori)}
              className="px-3 py-2 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
              title="Unggah file SK KGB ke Folder Gaji Berkala"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Unggah SK</span>
            </button>
          </div>
        </form>

        {/* RIGHT: Live Formula Output & 5-Cycle Projection */}
        <div className="xl:col-span-7 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Hasil Perhitungan Rumus KGB 2 Tahunan
              </h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  draftCalc.statusUrgensi === 'jatuh_tempo'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : draftCalc.statusUrgensi === 'segera'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                {draftCalc.statusLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                  1. Masa Kerja Saat Ini (Real-Time)
                </div>
                <div className="text-lg font-bold text-slate-900 tabular-nums">
                  {draftCalc.masaKerjaSaatIni?.label || '-'}
                </div>
                <div className="text-[10.5px] text-slate-500 font-mono">
                  Rumus: Acuan ({referenceDate}) &minus; TMT Awal ({draft.tmtAwalKerja || draft.tmtKgbSebelumnya})
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-1">
                <div className="text-[10.5px] font-semibold uppercase tracking-wide text-blue-700">
                  2. TMT Gaji Berkala Selanjutnya
                </div>
                <div className="text-lg font-bold text-blue-950 tabular-nums">
                  {formatTanggalIndoPanjang(draftCalc.tmtKgbBerikutnya)}
                </div>
                <div className="text-[10.5px] text-blue-800/80 font-mono">
                  Rumus: {draft.tmtKgbSebelumnya} + 2 Tahun
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-1">
                <div className="text-[10.5px] font-semibold uppercase tracking-wide text-indigo-700">
                  3. MKG KGB Selanjutnya (+2 Tahun)
                </div>
                <div className="text-lg font-bold text-indigo-950 tabular-nums">
                  {formatMkgLabel(draftCalc.mkgBerikutnya.tahun, draftCalc.mkgBerikutnya.bulan)}
                </div>
                <div className="text-[10.5px] text-indigo-800/80 font-mono">
                  Rumus: {formatMkgLabel(draft.mkgSebelumnyaTahun, draft.mkgSebelumnyaBulan)} + 2 Thn 00 Bln
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-50/80 border border-emerald-200 space-y-1">
                <div className="text-[10.5px] font-semibold uppercase tracking-wide text-emerald-800">
                  4. Gaji Pokok Baru ({draft.statusAsn === 'PPPK' ? 'PPPK' : 'PNS'} Gol. {draft.golongan})
                </div>
                <div className="text-lg font-bold text-emerald-900 font-mono tabular-nums">
                  {formatRupiah(draftCalc.gajiBaruFinal)}
                </div>
                <div className="text-[10.5px] text-emerald-800">
                  Naik {formatRupiah(draftCalc.selisihRp)} · {draftCalc.sourceNote}
                </div>
              </div>
            </div>

            {draftCalc.isMaxMkg && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  Perhatian: MKG sudah mencapai batas puncak golongan {draft.golongan} pada tabel gaji pokok saat ini.
                </span>
              </div>
            )}

            {/* 5-Cycle Projection */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5 text-blue-600" />
                Proyeksi 5 Periode KGB Berikutnya (Kelipatan 2 Tahun)
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600 text-[10.5px] uppercase">
                    <tr>
                      <th className="py-2 px-3 text-center">Periode</th>
                      <th className="py-2 px-3 text-left">TMT KGB</th>
                      <th className="py-2 px-3 text-center">MKG Baru</th>
                      <th className="py-2 px-3 text-right">Estimasi Gaji Pokok</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {draftCalc.projections.map(p => (
                      <tr key={p.ke} className={p.ke === 1 ? 'bg-emerald-50/40 font-semibold' : ''}>
                        <td className="py-2 px-3 text-center tabular-nums">
                          +{p.ke * 2} Thn
                        </td>
                        <td className="py-2 px-3 tabular-nums">
                          {formatTanggalIndoPanjang(p.tmt)}
                        </td>
                        <td className="py-2 px-3 text-center font-mono tabular-nums">
                          {formatMkgLabel(p.mkgTahun, p.mkgBulan)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-900">
                          {formatRupiah(p.estimasiGaji)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Monitoring Table for all PNS & PPPK */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            Daftar Pantauan Jadwal KGB — PNS &amp; PPPK ({computedList.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
              {(['ALL', 'PNS', 'PPPK'] as const).map(s => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    statusFilter === s ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  {s === 'ALL' ? 'Semua ASN' : s === 'PPPK' ? 'PPPK (P3K)' : 'PNS'}
                </button>
              ))}
            </div>
            <div className="relative w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Cari nama, NIP, gol..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        {computedList.length === 0 ? (
          <div className="p-8 text-center space-y-2 text-xs text-slate-500">
            <p className="font-semibold text-slate-700">
              Belum ada data jadwal KGB PNS / PPPK tersimpan.
            </p>
            <p>
              Klik <strong>Sinkron PNS &amp; P3K</strong> untuk memuat otomatis dari Master Guru &amp; Tendik, atau simpan hasil perhitungan dari kalkulator di atas.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10.5px] tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Pegawai ASN</th>
                  <th className="py-2.5 px-3 font-semibold text-center">Gol</th>
                  <th className="py-2.5 px-3 font-semibold">Masa Kerja</th>
                  <th className="py-2.5 px-3 font-semibold">KGB Lama &rarr; Baru (+2 Thn)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Gaji Baru (Est./SK)</th>
                  <th className="py-2.5 px-3 font-semibold text-center">Status</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {computedList.map(({ rec, calc }) => (
                  <tr key={rec.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-900">{rec.pegawaiNama}</div>
                      <div className="text-[10.5px] text-slate-500 font-mono">
                        {rec.statusAsn === 'PPPK' ? 'PPPK' : 'PNS'}
                        {rec.pegawaiNip ? ` · NIP. ${rec.pegawaiNip}` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-800">
                      {rec.golongan}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums text-slate-700">
                      {calc.masaKerjaSaatIni?.label || '-'}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">
                      <div className="text-slate-500 text-[10.5px]">
                        {rec.tmtKgbSebelumnya} ({formatMkgLabel(rec.mkgSebelumnyaTahun, rec.mkgSebelumnyaBulan)})
                      </div>
                      <div className="font-bold text-blue-900">
                        &rarr; {calc.tmtKgbBerikutnya} ({formatMkgLabel(calc.mkgBerikutnya.tahun, calc.mkgBerikutnya.bulan)})
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-emerald-800">
                      {formatRupiah(calc.gajiBaruFinal)}
                      <div className="text-[10px] font-normal text-slate-500">
                        +{formatRupiah(calc.selisihRp)}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          calc.statusUrgensi === 'jatuh_tempo'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : calc.statusUrgensi === 'segera'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {calc.statusUrgensi === 'aman' && <CheckCircle2 className="w-3 h-3" />}
                        {calc.statusLabel}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setDraft({ ...rec })}
                          className="px-2 py-1 text-[10.5px] font-semibold bg-blue-50 text-blue-800 border border-blue-200 rounded hover:bg-blue-100 cursor-pointer"
                        >
                          Hitung
                        </button>
                        {confirmDeleteId === rec.id ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteRecord(rec.id)}
                            className="px-2 py-1 text-[10px] font-bold bg-rose-600 text-white rounded cursor-pointer"
                          >
                            Hapus
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(rec.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                            title="Hapus"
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
      </div>

      {/* Note about unit profile */}
      <p className="text-[10.5px] text-slate-500">
        Sumber acuan: Tabel &amp; siklus KGB 2 tahunan {profile.namaSekolah} mengacu pada PP No. 5 Tahun 2024 (PNS) serta PermenPANRB No. 7/2023 &amp; Perpres No. 11 Tahun 2024 (PPPK/P3K). Nominal final mengikuti SK KGB resmi yang diterbitkan pejabat berwenang.
      </p>
    </div>
  );
};
