import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardPlus,
  Mic,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import {
  RapatDocumentRecord,
  RapatKategori,
  SchoolProfile,
  User,
  VoiceAnalysisRecord
} from '../types';
import {
  deleteMediaBlob,
  formatTanggalIndonesia,
  getStoredRapatRecords,
  getStoredVoiceRecords,
  RAPAT_KATEGORI_LIST,
  saveStoredRapatRecords,
  saveStoredVoiceRecords,
  VOICE_KATEGORI_LIST
} from '../services/rapatPkbStorage';
import {
  VoiceAnalysisA4Sheet,
  VoiceRecorderStudioPanel
} from './VoiceRecorderStudioPanel';

interface RekamanAnalisaViewProps {
  profile: SchoolProfile;
  currentUser: User | null;
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
  onNavigateToRapat?: () => void;
}

const makeId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export const RekamanAnalisaView: React.FC<RekamanAnalisaViewProps> = ({
  profile,
  currentUser,
  fallbackTtdKsUrl,
  fallbackStempelUrl,
  onNavigateToRapat
}) => {
  const [records, setRecords] = useState<VoiceAnalysisRecord[]>(() =>
    getStoredVoiceRecords()
  );
  const [selectedId, setSelectedId] = useState<string>(() => {
    const init = getStoredVoiceRecords();
    return init[0]?.id || '';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [filterKategori, setFilterKategori] = useState('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [includeTranscript, setIncludeTranscript] = useState(true);
  const [showTtdStempel, setShowTtdStempel] = useState(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    saveStoredVoiceRecords(records);
  }, [records]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(prev => (prev === msg ? null : prev)), 3200);
  };

  const selected = useMemo(
    () => records.find(r => r.id === selectedId) || records[0] || null,
    [records, selectedId]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter(r => {
      if (filterKategori !== 'ALL' && r.kategori !== filterKategori) return false;
      if (!q) return true;
      return (
        r.judul.toLowerCase().includes(q) ||
        r.kategori.toLowerCase().includes(q) ||
        (r.transkripSuara || '').toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, filterKategori]);

  const updateSelected = (updater: (prev: VoiceAnalysisRecord) => VoiceAnalysisRecord) => {
    if (!selected) return;
    setRecords(prev =>
      prev.map(r =>
        r.id === selected.id
          ? { ...updater(r), updatedAt: new Date().toISOString() }
          : r
      )
    );
  };

  const handleCreateSession = () => {
    const today = new Date().toISOString().slice(0, 10);
    const created: VoiceAnalysisRecord = {
      id: makeId('voice'),
      judul: `Sesi Rekaman & Analisa #${records.length + 1}`,
      kategori: 'Rapat Dinas',
      tanggal: today,
      tempat: profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya',
      pesertaKonteks: '',
      rekamanList: [],
      transkripSuara: '',
      updatedAt: new Date().toISOString()
    };
    setRecords(prev => [created, ...prev]);
    setSelectedId(created.id);
    showToast('Sesi rekaman baru siap digunakan.');
  };

  const handleDeleteSession = async (id: string) => {
    const target = records.find(r => r.id === id);
    if (target) {
      for (const rec of target.rekamanList) {
        if (rec.hasBinaryBlob) {
          await deleteMediaBlob(rec.id);
        }
      }
    }
    const next = records.filter(r => r.id !== id);
    setRecords(next);
    setConfirmDeleteId(null);
    if (selectedId === id) {
      setSelectedId(next[0]?.id || '');
    }
    showToast('Sesi rekaman dihapus.');
  };

  const handleConvertToOfficialMeeting = () => {
    if (!selected) return;
    const existing = getStoredRapatRecords();
    const seq = String(existing.length + 1).padStart(3, '0');
    const matchedCat: RapatKategori = RAPAT_KATEGORI_LIST.includes(selected.kategori as RapatKategori)
      ? (selected.kategori as RapatKategori)
      : 'Rapat Lainnya';

    const newRapat: RapatDocumentRecord = {
      id: makeId('rapat'),
      nomorSurat: `005/${seq}/101.6.1.9/${new Date().getFullYear()}`,
      sifatSurat: 'Penting',
      lampiranSurat: '-',
      perihal: selected.judul,
      judulRapat: selected.judul,
      kategoriRapat: matchedCat,
      tanggalSurat: selected.tanggal,
      hariTanggal: selected.tanggal,
      waktuMulai: '08.30',
      waktuSelesai: '10.30',
      tempat: selected.tempat || profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya',
      kepadaYth: `Bapak/Ibu Guru dan Tenaga Kependidikan\n${profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya'}`,
      pimpinanRapat: profile.kepalaSekolah || 'TRI KURNIAWATI, M.Pd.',
      pimpinanNip: profile.nipKepalaSekolah || '197203251997032003',
      notulis: currentUser?.name || 'DWI WAHYU BUDIONO, S.Sos.',
      notulisNip: '',
      agendaList:
        selected.analisisAi?.poinUtama?.slice(0, 5) || ['Pembahasan utama', 'Kesimpulan dan tindak lanjut'],
      pembahasan: selected.analisisAi?.notulenPembahasan || selected.transkripSuara,
      keputusan: selected.analisisAi?.notulenKeputusan || selected.analisisAi?.kesimpulan || '',
      tindakLanjutList: (selected.analisisAi?.tindakLanjut || []).map(tl => ({
        id: makeId('tl'),
        uraian: tl.uraian,
        pic: tl.pic,
        tenggat: selected.tanggal,
        status: 'Belum'
      })),
      pesertaList: [],
      mediaList: [],
      status: 'Selesai',
      rekamanList: selected.rekamanList.map(rec => ({ ...rec })),
      transkripSuara: selected.transkripSuara,
      analisisAi: selected.analisisAi,
      updatedAt: new Date().toISOString()
    };

    saveStoredRapatRecords([newRapat, ...existing]);
    updateSelected(r => ({ ...r, linkedRapatId: newRapat.id }));
    showToast('Berhasil dikirim menjadi arsip resmi di menu Rapat!');
    if (onNavigateToRapat) {
      setTimeout(() => onNavigateToRapat(), 600);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-rose-600 to-indigo-600 text-white flex items-center justify-center shrink-0">
              <Mic className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                Studio Rekaman & Analisa AI
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                  <Sparkles className="w-3 h-3" />
                  Suara → Teks → Laporan
                </span>
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Rekam rapat, diskusi, brainstorming, supervisi, atau memo kegiatan apa saja. Ubah suara menjadi teks lalu susun ringkasan, kesimpulan, ide brainstorming, notulen, hingga pelaporan resmi A4.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selected && (
              <button
                onClick={handleConvertToOfficialMeeting}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 cursor-pointer"
              >
                <ClipboardPlus className="w-4 h-4" />
                Jadikan Arsip Rapat
              </button>
            )}
            <button
              onClick={handleCreateSession}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Sesi Rekaman Baru
            </button>
          </div>
        </div>
      </div>

      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-xs font-medium flex items-center gap-2 print:hidden">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {toastMsg}
        </div>
      )}

      {/* Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 print:hidden">
        {/* Session Library */}
        <div className="lg:col-span-4 xl:col-span-3 space-y-3">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Cari sesi / transkrip..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <select
              value={filterKategori}
              onChange={e => setFilterKategori(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700"
            >
              <option value="ALL">Semua Kategori Kegiatan</option>
              {VOICE_KATEGORI_LIST.map(k => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>

            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {filtered.length === 0 ? (
                <div className="text-center py-8 px-2 space-y-2">
                  <Mic className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-xs text-slate-400">
                    Belum ada sesi rekaman tersimpan.
                  </p>
                  <button
                    onClick={handleCreateSession}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                  >
                    + Mulai Sesi Pertama
                  </button>
                </div>
              ) : (
                filtered.map(r => {
                  const active = selected?.id === r.id;
                  return (
                    <div
                      key={r.id}
                      onClick={() => setSelectedId(r.id)}
                      className={`p-3 rounded-xl border cursor-pointer transition-all ${
                        active
                          ? 'bg-indigo-50/80 border-indigo-400 shadow-sm'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600 truncate">
                          {r.kategori}
                        </span>
                        {r.analisisAi && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                            Analisa Siap
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-bold text-slate-900 mt-2 line-clamp-2">
                        {r.judul}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        {formatTanggalIndonesia(r.tanggal)}
                      </div>
                      <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-[10px] text-slate-500">
                        <span>{r.rekamanList.length} rekaman</span>
                        {confirmDeleteId === r.id ? (
                          <span
                            className="inline-flex items-center gap-1"
                            onClick={e => e.stopPropagation()}
                          >
                            <button
                              onClick={() => handleDeleteSession(r.id)}
                              className="text-rose-600 font-bold hover:underline cursor-pointer"
                            >
                              Hapus
                            </button>
                            <button
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-slate-500 hover:underline cursor-pointer"
                            >
                              Batal
                            </button>
                          </span>
                        ) : (
                          <button
                            onClick={e => {
                              e.stopPropagation();
                              setConfirmDeleteId(r.id);
                            }}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Active Studio */}
        <div className="lg:col-span-8 xl:col-span-9">
          {!selected ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                <Mic className="w-7 h-7" />
              </div>
              <h2 className="text-base font-bold text-slate-800">
                Siap Merekam & Menganalisa Kegiatan Anda
              </h2>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Buat sesi baru untuk mulai merekam rapat, brainstorming, wawancara, atau catatan suara, lalu ubah menjadi teks, ringkasan, kesimpulan, dan laporan resmi siap cetak.
              </p>
              <button
                onClick={handleCreateSession}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Buat Sesi Rekaman Baru
              </button>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6 space-y-5">
              {/* Session Metadata Editor */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pb-4 border-b border-slate-200">
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Judul / Topik Rekaman
                  </label>
                  <input
                    type="text"
                    value={selected.judul}
                    onChange={e => updateSelected(r => ({ ...r, judul: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Kategori Kegiatan
                  </label>
                  <select
                    value={selected.kategori}
                    onChange={e => updateSelected(r => ({ ...r, kategori: e.target.value }))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
                  >
                    {VOICE_KATEGORI_LIST.map(k => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    value={selected.tanggal}
                    onChange={e => updateSelected(r => ({ ...r, tanggal: e.target.value }))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tempat / Lokasi
                  </label>
                  <input
                    type="text"
                    value={selected.tempat}
                    onChange={e => updateSelected(r => ({ ...r, tempat: e.target.value }))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Peserta / Konteks Tambahan (opsional)
                  </label>
                  <input
                    type="text"
                    value={selected.pesertaKonteks}
                    onChange={e =>
                      updateSelected(r => ({ ...r, pesertaKonteks: e.target.value }))
                    }
                    placeholder="Mis. Kepala Sekolah, Wakasek Kurikulum, Tim Guru Mapel..."
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <VoiceRecorderStudioPanel
                profile={profile}
                title={selected.judul}
                category={selected.kategori}
                dateIso={selected.tanggal}
                tempat={selected.tempat}
                participantsContext={selected.pesertaKonteks}
                rekamanList={selected.rekamanList}
                transkripSuara={selected.transkripSuara}
                analisisAi={selected.analisisAi}
                onChangeRekamanList={next => updateSelected(r => ({ ...r, rekamanList: next }))}
                onChangeTranskrip={next => updateSelected(r => ({ ...r, transkripSuara: next }))}
                onChangeAnalisis={next => updateSelected(r => ({ ...r, analisisAi: next }))}
                onOpenPrintA4={() => setShowPrintModal(true)}
                onToast={showToast}
              />
            </div>
          )}
        </div>
      </div>

      {/* Print Modal A4 */}
      {showPrintModal && selected && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 flex flex-col print:static print:bg-white print:block">
          <div className="bg-white border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div className="text-sm font-bold text-slate-900">
              Cetak Laporan Analisa & Ringkasan — A4
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeTranscript}
                  onChange={e => setIncludeTranscript(e.target.checked)}
                />
                Sertakan Transkrip
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showTtdStempel}
                  onChange={e => setShowTtdStempel(e.target.checked)}
                />
                TTD & Stempel KS
              </label>
              <button
                onClick={() => setTimeout(() => window.print(), 150)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Cetak / Simpan PDF
              </button>
              <button
                onClick={() => setShowPrintModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-6 bg-slate-200/70 print:p-0 print:bg-white print:overflow-visible">
            <div className="shadow-lg print:shadow-none max-w-[210mm] mx-auto bg-white">
              <VoiceAnalysisA4Sheet
                profile={profile}
                title={selected.judul}
                category={selected.kategori}
                dateIso={selected.tanggal}
                tempat={selected.tempat}
                participantsContext={selected.pesertaKonteks}
                transcript={selected.transkripSuara}
                analysis={selected.analisisAi}
                includeTranscript={includeTranscript}
                showTtdStempel={showTtdStempel}
                fallbackTtdKsUrl={fallbackTtdKsUrl}
                fallbackStempelUrl={fallbackStempelUrl}
                notulisName={currentUser?.name || 'DWI WAHYU BUDIONO, S.Sos.'}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
