import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  MessageSquareHeart,
  QrCode,
  RefreshCw,
  Search,
  Star,
  Trash2,
  X
} from 'lucide-react';
import {
  SchoolProfile,
  ServiceSurveyReaction,
  ServiceSurveyRecord,
  ServiceSurveyStatus,
  User
} from '../types';
import {
  SURVEY_REACTIONS,
  SURVEY_REACTION_SCORE,
  SURVEY_REACTION_STYLE,
  SURVEY_TIMELINESS_OPTIONS,
  buildSurveyPortalUrl,
  deleteAdminSurvey,
  exportSurveysToExcel,
  fetchAdminSurveys,
  formatDateTimeId,
  updateAdminSurvey
} from '../services/pelayananSuratService';
import { SurveiQrPosterPrintModal } from './SurveiQrPosterPrint';

interface SurveiPelayananAdminViewProps {
  profile: SchoolProfile;
  currentUser: User | null;
  embedded?: boolean;
}

export const SurveiPelayananAdminView: React.FC<SurveiPelayananAdminViewProps> = ({
  profile,
  currentUser,
  embedded = false
}) => {
  const [surveys, setSurveys] = useState<ServiceSurveyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [sseConnected, setSseConnected] = useState(false);
  const [showPosterModal, setShowPosterModal] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [reactionFilter, setReactionFilter] = useState<'ALL' | ServiceSurveyReaction>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ServiceSurveyStatus>('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const surveyUrl = useMemo(() => buildSurveyPortalUrl(), []);
  const staffName = currentUser?.name || 'Petugas Tata Usaha';

  const loadSurveys = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminSurveys();
      setSurveys(data);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Gagal memuat hasil survei.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSurveys();
  }, [loadSurveys]);

  useEffect(() => {
    const es = new EventSource('/api/pelayanan-surat/stream?scope=admin');
    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);
    es.addEventListener('init', () => setSseConnected(true));

    es.addEventListener('survey:created', (ev: MessageEvent) => {
      try {
        const { survey } = JSON.parse(ev.data) as { survey: ServiceSurveyRecord };
        if (!survey) return;
        setSurveys(prev => (prev.some(s => s.id === survey.id) ? prev : [survey, ...prev]));
      } catch {
        // ignore
      }
    });

    es.addEventListener('survey:updated', (ev: MessageEvent) => {
      try {
        const { survey } = JSON.parse(ev.data) as { survey: ServiceSurveyRecord };
        if (!survey) return;
        setSurveys(prev => prev.map(s => (s.id === survey.id ? survey : s)));
      } catch {
        // ignore
      }
    });

    es.addEventListener('survey:deleted', (ev: MessageEvent) => {
      try {
        const { id } = JSON.parse(ev.data) as { id: string };
        setSurveys(prev => prev.filter(s => s.id !== id));
      } catch {
        // ignore
      }
    });

    return () => {
      es.close();
      setSseConnected(false);
    };
  }, []);

  const stats = useMemo(() => {
    const total = surveys.length;
    if (total === 0) {
      return {
        total: 0,
        satisfactionPct: 0,
        avgKetepatan: 0,
        avgKecepatan: 0,
        avgKeramahan: 0,
        onTimePct: 0,
        reactionCounts: {} as Record<ServiceSurveyReaction, number>,
        timelinessCounts: {} as Record<string, number>,
        baruCount: 0
      };
    }
    const reactionScoreSum = surveys.reduce(
      (acc, s) => acc + (SURVEY_REACTION_SCORE[s.reaksiUmum] || 3),
      0
    );
    const avgKetepatan = surveys.reduce((a, s) => a + s.ratingKetepatan, 0) / total;
    const avgKecepatan = surveys.reduce((a, s) => a + s.ratingKecepatan, 0) / total;
    const avgKeramahan = surveys.reduce((a, s) => a + s.ratingKeramahan, 0) / total;
    const onTimeCount = surveys.filter(
      s => s.sesuaiEstimasi === 'Tepat Waktu' || s.sesuaiEstimasi === 'Lebih Cepat'
    ).length;

    const reactionCounts = SURVEY_REACTIONS.reduce(
      (acc, r) => {
        acc[r] = surveys.filter(s => s.reaksiUmum === r).length;
        return acc;
      },
      {} as Record<ServiceSurveyReaction, number>
    );

    const timelinessCounts = SURVEY_TIMELINESS_OPTIONS.reduce(
      (acc, t) => {
        acc[t] = surveys.filter(s => s.sesuaiEstimasi === t).length;
        return acc;
      },
      {} as Record<string, number>
    );

    return {
      total,
      satisfactionPct: Math.round((reactionScoreSum / (total * 5)) * 100),
      avgKetepatan,
      avgKecepatan,
      avgKeramahan,
      onTimePct: Math.round((onTimeCount / total) * 100),
      reactionCounts,
      timelinessCounts,
      baruCount: surveys.filter(s => s.statusTindakLanjut === 'Baru').length
    };
  }, [surveys]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return surveys.filter(s => {
      if (reactionFilter !== 'ALL' && s.reaksiUmum !== reactionFilter) return false;
      if (statusFilter !== 'ALL' && s.statusTindakLanjut !== statusFilter) return false;
      if (!q) return true;
      return (
        s.kodeSurvei.toLowerCase().includes(q) ||
        s.namaResponden.toLowerCase().includes(q) ||
        s.layananNama.toLowerCase().includes(q) ||
        (s.kodeTiketTerkait || '').toLowerCase().includes(q) ||
        s.saranMasukan.toLowerCase().includes(q) ||
        s.harapan.toLowerCase().includes(q)
      );
    });
  }, [surveys, searchTerm, reactionFilter, statusFilter]);

  const handleMarkFollowUp = async (item: ServiceSurveyRecord, nextStatus: ServiceSurveyStatus, note?: string) => {
    try {
      const updated = await updateAdminSurvey(item.id, {
        statusTindakLanjut: nextStatus,
        catatanTindakLanjut: note !== undefined ? note : item.catatanTindakLanjut,
        petugasPenindak: staffName
      });
      setSurveys(prev => prev.map(s => (s.id === updated.id ? updated : s)));
      setEditingNoteId(null);
      setNoteDraft('');
      setFeedback({ type: 'ok', text: `Tindak lanjut ${item.kodeSurvei} berhasil diperbarui.` });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Gagal memperbarui tindak lanjut.' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteAdminSurvey(id);
      setSurveys(prev => prev.filter(s => s.id !== id));
      setConfirmDeleteId(null);
      setFeedback({ type: 'ok', text: 'Data survei berhasil dihapus.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Gagal menghapus data survei.' });
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div
        className={
          embedded
            ? 'bg-emerald-50/70 rounded-2xl border border-emerald-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3'
            : 'bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4'
        }
      >
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
              <MessageSquareHeart className="w-3.5 h-3.5" />
              Survei Kepuasan &amp; Masukan TU (QR)
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${
                sseConnected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${sseConnected ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`}
              />
              {sseConnected ? 'Live' : 'Menghubungkan'}
            </span>
          </div>
          {!embedded && (
            <h1 className="text-lg sm:text-xl font-black text-slate-900 mt-1.5">
              Scan Barcode Survei, Saran &amp; Reaksi Pelayanan TU
            </h1>
          )}
          <p className="text-xs text-slate-600 mt-0.5">
            Pantau reaksi pengguna mengenai ketepatan &amp; kecepatan pelayanan, saran, masukan, dan
            harapan langsung dari scan QR di loket Tata Usaha.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPosterModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-amber-300" />
            Cetak Poster QR A4
          </button>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(surveyUrl).catch(() => {});
              setCopiedUrl(true);
              setTimeout(() => setCopiedUrl(false), 1800);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-xs font-bold cursor-pointer"
          >
            {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedUrl ? 'Tersalin' : 'Salin Link'}
          </button>
          <button
            type="button"
            onClick={() => exportSurveysToExcel(surveys)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={loadSurveys}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Segarkan
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm">
          <div className="text-[10.5px] font-bold uppercase text-slate-500">Total Responden</div>
          <div className="text-xl font-black text-slate-900 mt-0.5">{stats.total}</div>
        </div>
        <div className="bg-emerald-50/60 rounded-xl border border-emerald-200 p-3.5 shadow-sm">
          <div className="text-[10.5px] font-bold uppercase text-emerald-800">Indeks Kepuasan</div>
          <div className="text-xl font-black text-emerald-950 mt-0.5">{stats.satisfactionPct}%</div>
        </div>
        <div className="bg-sky-50/60 rounded-xl border border-sky-200 p-3.5 shadow-sm">
          <div className="text-[10.5px] font-bold uppercase text-sky-800">Avg Ketepatan</div>
          <div className="text-xl font-black text-sky-950 mt-0.5 flex items-center gap-1">
            {stats.avgKetepatan.toFixed(1)}
            <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
          </div>
        </div>
        <div className="bg-amber-50/60 rounded-xl border border-amber-200 p-3.5 shadow-sm">
          <div className="text-[10.5px] font-bold uppercase text-amber-800">Avg Kecepatan</div>
          <div className="text-xl font-black text-amber-950 mt-0.5 flex items-center gap-1">
            {stats.avgKecepatan.toFixed(1)}
            <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm">
          <div className="text-[10.5px] font-bold uppercase text-slate-500">Avg Keramahan</div>
          <div className="text-xl font-black text-slate-900 mt-0.5 flex items-center gap-1">
            {stats.avgKeramahan.toFixed(1)}
            <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
          </div>
        </div>
        <div className="bg-white rounded-xl border border-emerald-200 p-3.5 shadow-sm">
          <div className="text-[10.5px] font-bold uppercase text-emerald-700">Tepat / Lebih Cepat</div>
          <div className="text-xl font-black text-emerald-800 mt-0.5">{stats.onTimePct}%</div>
        </div>
      </div>

      {/* Distribution Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-2.5">
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
            Distribusi Reaksi Pengguna
          </h2>
          {SURVEY_REACTIONS.map(r => {
            const count = stats.reactionCounts[r] || 0;
            const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
            const style = SURVEY_REACTION_STYLE[r];
            return (
              <div key={r} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700">
                    {style.emoji} {r}
                  </span>
                  <span className="font-mono font-bold text-slate-600">
                    {count} ({pct}%)
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${style.bar}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
            Reaksi Ketepatan Janji / Estimasi Waktu
          </h2>
          <div className="space-y-2.5">
            {SURVEY_TIMELINESS_OPTIONS.map(opt => {
              const count = stats.timelinessCounts[opt] || 0;
              const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
              const barColor =
                opt === 'Lebih Cepat'
                  ? 'bg-emerald-500'
                  : opt === 'Tepat Waktu'
                    ? 'bg-sky-600'
                    : 'bg-rose-500';
              return (
                <div key={opt} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700">{opt}</span>
                    <span className="font-mono font-bold text-slate-600">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500">
            Masukan belum ditindaklanjuti: <strong className="text-slate-800">{stats.baruCount}</strong>{' '}
            dari {stats.total} tanggapan.
          </div>
        </div>
      </div>

      {/* Filters & List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-6 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Cari responden, tiket, layanan, saran, atau harapan..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div className="sm:col-span-3">
            <select
              value={reactionFilter}
              onChange={e => setReactionFilter(e.target.value as any)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="ALL">Semua Reaksi</option>
              {SURVEY_REACTIONS.map(r => (
                <option key={r} value={r}>
                  {SURVEY_REACTION_STYLE[r].emoji} {r}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as any)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="ALL">Semua Status</option>
              <option value="Baru">Baru</option>
              <option value="Ditindaklanjuti">Ditindaklanjuti</option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500 space-y-2">
            <QrCode className="w-8 h-8 mx-auto text-slate-300" />
            <div>Belum ada tanggapan survei masuk.</div>
            <button
              type="button"
              onClick={() => setShowPosterModal(true)}
              className="text-sky-700 font-bold underline cursor-pointer"
            >
              Cetak Poster Barcode/QR untuk dipajang di loket TU
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map(item => {
              const rStyle = SURVEY_REACTION_STYLE[item.reaksiUmum];
              const isEditing = editingNoteId === item.id;
              return (
                <div
                  key={item.id}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-black text-slate-900">
                          {item.kodeSurvei}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${rStyle.badge}`}
                        >
                          {rStyle.emoji} {item.reaksiUmum}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${
                            item.sesuaiEstimasi === 'Terlambat'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : item.sesuaiEstimasi === 'Lebih Cepat'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-sky-50 text-sky-700 border-sky-200'
                          }`}
                        >
                          {item.sesuaiEstimasi}
                        </span>
                        {item.kodeTiketTerkait && (
                          <span className="font-mono text-[10.5px] px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-700 font-bold">
                            Tiket: {item.kodeTiketTerkait}
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            item.statusTindakLanjut === 'Ditindaklanjuti'
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {item.statusTindakLanjut}
                        </span>
                      </div>
                      <div className="text-xs text-slate-700">
                        <strong>{item.namaResponden}</strong> ({item.peranResponden})
                        {item.kelasAtauUnit ? ` · ${item.kelasAtauUnit}` : ''} ·{' '}
                        <span className="text-slate-500">{item.layananNama}</span>
                      </div>
                    </div>

                    <div className="text-right text-[11px] text-slate-500 space-y-1">
                      <div>{formatDateTimeId(item.createdAt)}</div>
                      <div className="flex flex-wrap justify-end gap-2 font-bold text-slate-700">
                        <span>Tepat: {item.ratingKetepatan}/5</span>
                        <span>Cepat: {item.ratingKecepatan}/5</span>
                        <span>Ramah: {item.ratingKeramahan}/5</span>
                      </div>
                    </div>
                  </div>

                  {(item.saranMasukan || item.harapan) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                      {item.saranMasukan && (
                        <div className="p-3 rounded-xl bg-white border border-slate-200">
                          <div className="text-[10px] font-bold uppercase text-slate-500 mb-0.5">
                            Saran &amp; Masukan
                          </div>
                          <div className="text-slate-800 whitespace-pre-wrap">
                            {item.saranMasukan}
                          </div>
                        </div>
                      )}
                      {item.harapan && (
                        <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200">
                          <div className="text-[10px] font-bold uppercase text-sky-700 mb-0.5">
                            Harapan ke Depan
                          </div>
                          <div className="text-slate-800 whitespace-pre-wrap">{item.harapan}</div>
                        </div>
                      )}
                    </div>
                  )}

                  {item.catatanTindakLanjut && !isEditing && (
                    <div className="text-[11px] bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-emerald-900">
                      <strong>Tindak lanjut ({item.petugasPenindak || 'TU'}):</strong>{' '}
                      {item.catatanTindakLanjut}
                    </div>
                  )}

                  {isEditing ? (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        value={noteDraft}
                        onChange={e => setNoteDraft(e.target.value)}
                        placeholder="Catatan tindak lanjut / evaluasi TU..."
                        className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <button
                        type="button"
                        onClick={() => handleMarkFollowUp(item, 'Ditindaklanjuti', noteDraft)}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Simpan &amp; Selesai
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(null);
                          setNoteDraft('');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(item.id);
                          setNoteDraft(item.catatanTindakLanjut || '');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        {item.statusTindakLanjut === 'Ditindaklanjuti'
                          ? 'Ubah Catatan Tindak Lanjut'
                          : 'Tindak Lanjuti'}
                      </button>
                      {confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Ya, Hapus
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 rounded-lg bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Hapus tanggapan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showPosterModal && (
        <SurveiQrPosterPrintModal profile={profile} onClose={() => setShowPosterModal(false)} />
      )}
    </div>
  );
};
