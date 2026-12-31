import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Mail,
  MessageSquareHeart,
  RefreshCw,
  Send,
  Star,
  Target,
  Zap
} from 'lucide-react';
import {
  SchoolProfile,
  ServiceApplicantType,
  ServiceLetterTypeItem,
  ServiceSurveyReaction,
  ServiceSurveyRecord,
  ServiceTimelinessAnswer
} from '../types';
import {
  SERVICE_APPLICANT_TYPES,
  SURVEY_REACTIONS,
  SURVEY_REACTION_STYLE,
  SURVEY_TIMELINESS_OPTIONS,
  fetchServiceCatalog,
  submitServiceSurvey
} from '../services/pelayananSuratService';

interface SurveiPelayananPortalViewProps {
  profile: SchoolProfile;
  isStandalone?: boolean;
  initialTicketCode?: string;
  onBackToApp?: () => void;
}

const STAR_LABELS: Record<number, string> = {
  1: 'Sangat Kurang',
  2: 'Kurang',
  3: 'Cukup',
  4: 'Baik',
  5: 'Sangat Baik'
};

interface StarRatingRowProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  value: number;
  onChange: (val: number) => void;
}

const StarRatingRow: React.FC<StarRatingRowProps> = ({
  icon,
  title,
  subtitle,
  value,
  onChange
}) => (
  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
    <div className="flex items-start gap-2.5">
      <div className="mt-0.5 shrink-0">{icon}</div>
      <div>
        <div className="text-xs font-extrabold text-slate-900">{title}</div>
        <div className="text-[11px] text-slate-500">{subtitle}</div>
      </div>
    </div>
    <div className="flex items-center gap-1 shrink-0">
      {[1, 2, 3, 4, 5].map(num => (
        <button
          key={num}
          type="button"
          onClick={() => onChange(num)}
          className="p-1 cursor-pointer transition-transform hover:scale-110"
          title={`${num} - ${STAR_LABELS[num]}`}
        >
          <Star
            className={`w-6 h-6 ${
              num <= value ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
            }`}
          />
        </button>
      ))}
      <span className="ml-1.5 w-20 text-right text-[11px] font-bold text-slate-700">
        {STAR_LABELS[value] || ''}
      </span>
    </div>
  </div>
);

export const SurveiPelayananPortalView: React.FC<SurveiPelayananPortalViewProps> = ({
  profile,
  isStandalone = false,
  initialTicketCode = '',
  onBackToApp
}) => {
  const [catalog, setCatalog] = useState<ServiceLetterTypeItem[]>([]);
  const [layananNama, setLayananNama] = useState('Pelayanan Tata Usaha Umum');
  const [kodeTiketTerkait, setKodeTiketTerkait] = useState(initialTicketCode.toUpperCase());
  const [reaksiUmum, setReaksiUmum] = useState<ServiceSurveyReaction | ''>('');
  const [ratingKetepatan, setRatingKetepatan] = useState(5);
  const [ratingKecepatan, setRatingKecepatan] = useState(5);
  const [ratingKeramahan, setRatingKeramahan] = useState(5);
  const [sesuaiEstimasi, setSesuaiEstimasi] = useState<ServiceTimelinessAnswer>('Tepat Waktu');
  const [saranMasukan, setSaranMasukan] = useState('');
  const [harapan, setHarapan] = useState('');
  const [anonim, setAnonim] = useState(false);
  const [namaResponden, setNamaResponden] = useState('');
  const [peranResponden, setPeranResponden] = useState<ServiceApplicantType>('Siswa');
  const [kelasAtauUnit, setKelasAtauUnit] = useState('');
  const [noHp, setNoHp] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<ServiceSurveyRecord | null>(null);

  useEffect(() => {
    let active = true;
    fetchServiceCatalog()
      .then(res => {
        if (active) setCatalog(res.catalog);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reaksiUmum) {
      setErrorMsg('Pilih reaksi kepuasan Anda terlebih dahulu (emoticon di bagian atas).');
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const record = await submitServiceSurvey({
        kodeTiketTerkait: kodeTiketTerkait.trim() || undefined,
        layananNama,
        anonim,
        namaResponden: namaResponden.trim(),
        peranResponden,
        kelasAtauUnit: kelasAtauUnit.trim() || undefined,
        noHp: noHp.trim() || undefined,
        reaksiUmum,
        ratingKetepatan,
        ratingKecepatan,
        ratingKeramahan,
        sesuaiEstimasi,
        saranMasukan: saranMasukan.trim(),
        harapan: harapan.trim()
      });
      setSubmitted(record);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengirim survei. Silakan coba kembali.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setSubmitted(null);
    setReaksiUmum('');
    setRatingKetepatan(5);
    setRatingKecepatan(5);
    setRatingKeramahan(5);
    setSesuaiEstimasi('Tepat Waktu');
    setSaranMasukan('');
    setHarapan('');
    setErrorMsg(null);
  };

  return (
    <div
      className={
        isStandalone
          ? 'min-h-screen bg-gradient-to-br from-emerald-50 via-white to-sky-50 text-slate-900'
          : 'space-y-4'
      }
    >
      {/* Header */}
      <div
        className={
          isStandalone
            ? 'bg-gradient-to-r from-slate-900 via-emerald-900 to-slate-900 text-white shadow-md'
            : 'bg-gradient-to-r from-slate-900 via-emerald-900 to-slate-900 text-white rounded-2xl shadow-sm overflow-hidden'
        }
      >
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {profile.logoUrl ? (
              <img
                src={profile.logoUrl}
                alt="Logo Sekolah"
                className="w-11 h-11 rounded-xl bg-white p-1 object-contain shadow shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center font-black shrink-0">
                TU
              </div>
            )}
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-200">
                {profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya'}
              </div>
              <h1 className="text-base sm:text-lg font-black leading-tight">
                Survei Kepuasan &amp; Saran Pelayanan Tata Usaha
              </h1>
            </div>
          </div>

          {isStandalone && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== 'undefined') {
                    const url = new URL(window.location.href);
                    url.search = '?portal=layanan-surat';
                    window.location.href = url.toString();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold border border-white/20 cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" />
                Portal Surat
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onBackToApp) {
                    onBackToApp();
                  } else if (typeof window !== 'undefined') {
                    const url = new URL(window.location.href);
                    url.search = '';
                    window.location.href = url.toString();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold border border-white/20 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Login
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Body */}
      <div className={isStandalone ? 'max-w-3xl mx-auto px-4 sm:px-6 py-6' : ''}>
        {submitted ? (
          <div className="bg-white rounded-3xl border-2 border-emerald-300 shadow-sm p-6 sm:p-10 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                Terima Kasih Atas Masukan Anda!
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
                Tanggapan Berhasil Direkam
              </h2>
              <p className="text-xs text-slate-600 max-w-md mx-auto mt-1.5 leading-relaxed">
                Penilaian, reaksi, saran, dan harapan Anda langsung diterima oleh Bagian Tata Usaha
                sebagai bahan evaluasi peningkatan ketepatan dan kecepatan pelayanan.
              </p>
            </div>

            <div className="inline-flex flex-wrap items-center justify-center gap-2 px-4 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
              <span className="text-slate-500">Kode Survei:</span>
              <span className="font-mono font-black text-slate-900">{submitted.kodeSurvei}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${SURVEY_REACTION_STYLE[submitted.reaksiUmum].badge}`}
              >
                {SURVEY_REACTION_STYLE[submitted.reaksiUmum].emoji} {submitted.reaksiUmum}
              </span>
            </div>

            <div className="pt-3 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={resetForm}
                className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                Isi Survei Lainnya
              </button>
              {isStandalone && (
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== 'undefined') {
                      const url = new URL(window.location.href);
                      url.search = '?portal=layanan-surat';
                      window.location.href = url.toString();
                    }
                  }}
                  className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                >
                  Ajukan / Lacak Tiket Surat
                </button>
              )}
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 sm:p-7 space-y-6"
          >
            <div className="text-center sm:text-left">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                <MessageSquareHeart className="w-3.5 h-3.5" />
                Masukan Langsung Pengguna Layanan
              </div>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Silakan beri reaksi jujur tentang ketepatan &amp; kecepatan pelayanan kami serta
                sampaikan saran dan harapan Anda agar layanan Tata Usaha semakin baik.
              </p>
            </div>

            {errorMsg && (
              <div className="px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                {errorMsg}
              </div>
            )}

            {/* 1. Reaksi Umum */}
            <div className="space-y-2.5">
              <label className="block text-xs font-black uppercase tracking-wide text-slate-800">
                1. Bagaimana reaksi Anda terhadap pelayanan kami secara umum? *
              </label>
              <div className="grid grid-cols-5 gap-2">
                {SURVEY_REACTIONS.map(reaction => {
                  const style = SURVEY_REACTION_STYLE[reaction];
                  const active = reaksiUmum === reaction;
                  return (
                    <button
                      key={reaction}
                      type="button"
                      onClick={() => setReaksiUmum(reaction)}
                      className={`py-3 px-1.5 rounded-2xl border-2 text-center transition cursor-pointer flex flex-col items-center gap-1 ${
                        active
                          ? style.cardActive
                          : 'bg-white border-slate-200 hover:border-slate-300 text-slate-600'
                      }`}
                    >
                      <span className="text-2xl sm:text-3xl leading-none">{style.emoji}</span>
                      <span className="text-[10px] sm:text-[11px] font-extrabold leading-tight">
                        {reaction}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Rating Ketepatan, Kecepatan, Keramahan */}
            <div className="space-y-2.5">
              <div className="text-xs font-black uppercase tracking-wide text-slate-800">
                2. Penilaian Ketepatan, Kecepatan &amp; Keramahan
              </div>
              <StarRatingRow
                icon={<Target className="w-5 h-5 text-sky-600" />}
                title="Ketepatan Pelayanan"
                subtitle="Kesesuaian dokumen/informasi dengan kebutuhan & prosedur"
                value={ratingKetepatan}
                onChange={setRatingKetepatan}
              />
              <StarRatingRow
                icon={<Zap className="w-5 h-5 text-amber-500" />}
                title="Kecepatan Pelayanan"
                subtitle="Respons petugas & lamanya waktu penyelesaian layanan"
                value={ratingKecepatan}
                onChange={setRatingKecepatan}
              />
              <StarRatingRow
                icon={<HeartHandshake className="w-5 h-5 text-emerald-600" />}
                title="Keramahan & Kejelasan Informasi"
                subtitle="Sikap melayani, komunikasi, dan kejelasan syarat"
                value={ratingKeramahan}
                onChange={setRatingKeramahan}
              />
            </div>

            {/* 3. Ketepatan Estimasi Waktu */}
            <div className="space-y-2.5">
              <label className="block text-xs font-black uppercase tracking-wide text-slate-800 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-sky-600" />
                3. Apakah waktu penyelesaian sesuai dengan estimasi/janji layanan?
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {SURVEY_TIMELINESS_OPTIONS.map(opt => {
                  const active = sesuaiEstimasi === opt;
                  const tone =
                    opt === 'Lebih Cepat'
                      ? 'bg-emerald-600 border-emerald-700 text-white'
                      : opt === 'Tepat Waktu'
                        ? 'bg-sky-700 border-sky-800 text-white'
                        : 'bg-rose-600 border-rose-700 text-white';
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setSesuaiEstimasi(opt)}
                      className={`py-2.5 px-2 rounded-xl border text-xs font-bold cursor-pointer transition ${
                        active
                          ? tone
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Jenis Layanan & Tiket */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Jenis Layanan yang Diterima
                </label>
                <select
                  value={layananNama}
                  onChange={e => setLayananNama(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="Pelayanan Tata Usaha Umum">Pelayanan Tata Usaha Umum</option>
                  {catalog.map(c => (
                    <option key={c.id} value={c.nama}>
                      {c.nama}
                    </option>
                  ))}
                  <option value="Legalisir / Informasi / Tamu">Legalisir / Informasi / Tamu</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Kode Tiket Surat (Opsional)
                </label>
                <input
                  type="text"
                  value={kodeTiketTerkait}
                  onChange={e => setKodeTiketTerkait(e.target.value.toUpperCase())}
                  placeholder="Contoh: TU-2026-0001"
                  className="w-full px-3 py-2.5 font-mono uppercase border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            {/* 5. Saran & Harapan */}
            <div className="space-y-3.5 text-xs">
              <div>
                <label className="block font-black uppercase tracking-wide text-slate-800 mb-1">
                  4. Saran &amp; Masukan untuk Bagian Tata Usaha
                </label>
                <textarea
                  rows={3}
                  value={saranMasukan}
                  onChange={e => setSaranMasukan(e.target.value)}
                  placeholder="Apa yang sudah baik atau perlu kami perbaiki (antrian, alur surat, kejelasan syarat, dll.)?"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block font-black uppercase tracking-wide text-slate-800 mb-1">
                  5. Harapan Anda untuk Pelayanan TU ke Depan
                </label>
                <textarea
                  rows={2}
                  value={harapan}
                  onChange={e => setHarapan(e.target.value)}
                  placeholder="Harapan Anda terkait kecepatan, kemudahan digital, atau inovasi pelayanan sekolah..."
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            {/* 6. Identitas Opsional / Anonim */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-slate-800">Identitas Pengisi (Opsional)</div>
                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={anonim}
                    onChange={e => setAnonim(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Kirim sebagai Anonim
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Peran / Status</label>
                  <select
                    value={peranResponden}
                    onChange={e => setPeranResponden(e.target.value as ServiceApplicantType)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {SERVICE_APPLICANT_TYPES.map(t => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                {!anonim && (
                  <>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Nama Anda</label>
                      <input
                        type="text"
                        value={namaResponden}
                        onChange={e => setNamaResponden(e.target.value)}
                        placeholder="Boleh dikosongkan"
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">
                        Kelas / Unit / Instansi
                      </label>
                      <input
                        type="text"
                        value={kelasAtauUnit}
                        onChange={e => setKelasAtauUnit(e.target.value)}
                        placeholder="Misal: XI IPA 1 / Alumni / Wali"
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">
                        No. HP (Jika berkenan dihubungi)
                      </label>
                      <input
                        type="tel"
                        value={noHp}
                        onChange={e => setNoHp(e.target.value)}
                        placeholder="Opsional"
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 px-6 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-black flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-60 transition"
            >
              {submitting ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>{submitting ? 'Mengirim Tanggapan...' : 'Kirim Penilaian, Saran & Harapan'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
