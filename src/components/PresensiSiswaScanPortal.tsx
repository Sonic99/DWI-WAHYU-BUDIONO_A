import React, { useEffect, useMemo, useState } from 'react';
import { SchoolProfile, Siswa } from '../types';
import { detectTingkatFromKelas } from '../utils/siswaKohortHelpers';
import {
  KartuPelajarIntegrationSettings,
  PresensiSiswaQrRecord,
  exportPresensiQrLogsExcel,
  getCurrentWibDateAndTime,
  getStoredPresensiSiswaQrLogs,
  getStudentPairingCode,
  saveStoredPresensiSiswaQrLogs
} from '../utils/kartuPelajarBridge';
import { STUDENT_CARD_THEMES } from './CardVectorOrnaments';
import { resolveDirectImageUrl } from './ExamCardBarcode';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  QrCode,
  ScanLine,
  Trash2,
  AlertCircle
} from 'lucide-react';

interface PresensiSiswaScanPortalProps {
  profile: SchoolProfile;
  siswaList: Siswa[];
  settings: KartuPelajarIntegrationSettings;
  isStandalone?: boolean;
  initialSiswaParam?: {
    id?: string;
    nisn?: string;
    kode?: string;
  };
  onBackToApp?: () => void;
}

export const PresensiSiswaScanPortal: React.FC<PresensiSiswaScanPortalProps> = ({
  profile,
  siswaList,
  settings,
  isStandalone = false,
  initialSiswaParam,
  onBackToApp
}) => {
  const [logs, setLogs] = useState<PresensiSiswaQrRecord[]>(getStoredPresensiSiswaQrLogs);
  const [scanInput, setScanInput] = useState('');
  const [nowClock, setNowClock] = useState(() => getCurrentWibDateAndTime());
  const [filterTanggal, setFilterTanggal] = useState(() => getCurrentWibDateAndTime().tanggal);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
    student?: Siswa;
  } | null>(null);
  const [clearConfirm, setClearConfirm] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowClock(getCurrentWibDateAndTime());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const matchedInitialStudent = useMemo(() => {
    if (!initialSiswaParam) return null;
    const { id, nisn, kode } = initialSiswaParam;
    return (
      siswaList.find(s => id && s.id === id) ||
      siswaList.find(s => nisn && s.nisn === nisn) ||
      siswaList.find(
        s => kode && getStudentPairingCode(s, settings.qrisPrefixKode).toUpperCase() === kode.toUpperCase()
      ) ||
      null
    );
  }, [initialSiswaParam, siswaList, settings.qrisPrefixKode]);

  const recordCheckIn = (
    siswa: Siswa,
    metode: PresensiSiswaQrRecord['metode']
  ) => {
    const clock = getCurrentWibDateAndTime();
    const existing = logs.find(l => l.siswaId === siswa.id && l.tanggal === clock.tanggal);
    if (existing) {
      setFeedback({
        type: 'info',
        text: `${siswa.nama} sudah tercatat hadir masuk hari ini pukul ${existing.jamMasukWib} WIB (${existing.status}).`,
        student: siswa
      });
      return;
    }

    const batas = (settings.presensiJamMasukBatas || '07:00').trim();
    const status: PresensiSiswaQrRecord['status'] = clock.hhmm > batas ? 'Terlambat' : 'Hadir';
    const nextRecord: PresensiSiswaQrRecord = {
      id: `pqr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      siswaId: siswa.id,
      nama: siswa.nama,
      nisn: siswa.nisn || '',
      nipd: siswa.nipd || siswa.nis || '',
      kelas: siswa.rombelSaatIni || siswa.kelas || '',
      kodePenyandingan: getStudentPairingCode(siswa, settings.qrisPrefixKode),
      tanggal: clock.tanggal,
      jamMasukWib: clock.jamWib,
      status,
      metode,
      createdAt: new Date().toISOString()
    };
    const nextLogs = [nextRecord, ...logs];
    setLogs(nextLogs);
    saveStoredPresensiSiswaQrLogs(nextLogs);
    setFilterTanggal(clock.tanggal);
    setFeedback({
      type: 'success',
      text: `Presensi masuk berhasil: ${siswa.nama} (${nextRecord.kelas}) tercatat ${status} pukul ${clock.jamWib} WIB.`,
      student: siswa
    });
  };

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = scanInput.trim();
    if (!raw) return;

    // Support raw URL pasted from QR scanner or direct NISN/NIPD/Pairing Code
    let searchNisn = '';
    let searchId = '';
    let searchKode = '';
    const isQrUrl =
      raw.includes('ps=') || raw.includes('portal=presensi-siswa') || raw.startsWith('http');
    if (isQrUrl) {
      try {
        const parsed = new URL(raw);
        searchNisn = parsed.searchParams.get('nisn') || '';
        searchId = parsed.searchParams.get('id') || '';
        searchKode = parsed.searchParams.get('ps') || parsed.searchParams.get('kode') || '';
      } catch {
        // fallback to plain match
      }
    }

    const q = raw.toUpperCase();
    const found =
      siswaList.find(s => searchId && s.id === searchId) ||
      siswaList.find(s => searchNisn && s.nisn === searchNisn) ||
      siswaList.find(
        s =>
          searchKode &&
          getStudentPairingCode(s, settings.qrisPrefixKode).toUpperCase() === searchKode.toUpperCase()
      ) ||
      siswaList.find(
        s =>
          (s.nisn || '').toUpperCase() === q ||
          (s.nipd || '').toUpperCase() === q ||
          (s.nis || '').toUpperCase() === q ||
          getStudentPairingCode(s, settings.qrisPrefixKode).toUpperCase() === q ||
          s.nama.toUpperCase() === q
      );

    if (!found) {
      setFeedback({
        type: 'error',
        text: `Kode / NISN "${raw}" tidak ditemukan pada data peserta didik sekolah.`
      });
      return;
    }

    const fromQr = raw.includes('ps=') || raw.includes('portal=presensi-siswa');
    recordCheckIn(found, fromQr ? 'Scan QR Kartu' : 'Input Barcode');
    setScanInput('');
  };

  const dailyLogs = useMemo(
    () => logs.filter(l => !filterTanggal || l.tanggal === filterTanggal),
    [logs, filterTanggal]
  );

  const dailySummary = useMemo(() => {
    const hadir = dailyLogs.filter(l => l.status === 'Hadir').length;
    const terlambat = dailyLogs.filter(l => l.status === 'Terlambat').length;
    return { total: dailyLogs.length, hadir, terlambat };
  }, [dailyLogs]);

  const handleClearToday = () => {
    const remaining = logs.filter(l => l.tanggal !== filterTanggal);
    setLogs(remaining);
    saveStoredPresensiSiswaQrLogs(remaining);
    setClearConfirm(false);
    setFeedback({
      type: 'info',
      text: `Log presensi tanggal ${filterTanggal} telah dibersihkan.`
    });
  };

  return (
    <div
      className={
        isStandalone
          ? 'min-h-screen bg-slate-50 py-6 px-4 flex flex-col items-center'
          : 'space-y-4'
      }
    >
      <div className={isStandalone ? 'w-full max-w-3xl space-y-4' : 'space-y-4'}>
        {/* Header Banner */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Portal Scan Presensi Kehadiran Siswa (Masuk)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {profile.namaSekolah} · Batas jam masuk: <strong className="text-slate-800">{settings.presensiJamMasukBatas || '07:00'} WIB</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-lg font-mono font-extrabold text-slate-900 tabular-nums flex items-center justify-end gap-1.5">
                <Clock className="w-4 h-4 text-emerald-700" />
                <span>{nowClock.jamWib}</span>
              </div>
              <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                {nowClock.tanggal} WIB
              </div>
            </div>
            {isStandalone && onBackToApp && (
              <button
                type="button"
                onClick={onBackToApp}
                className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded-md text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Buka Aplikasi</span>
              </button>
            )}
          </div>
        </div>

        {/* Highlighted Scanned Student (when opened from QR Link URL) */}
        {matchedInitialStudent && (() => {
          const rombel = matchedInitialStudent.rombelSaatIni || matchedInitialStudent.kelas || 'X-1';
          const tingkat = detectTingkatFromKelas(rombel);
          const theme = STUDENT_CARD_THEMES[tingkat];
          const fotoSrc = resolveDirectImageUrl(matchedInitialStudent.fotoUrl);
          return (
            <div
              className="rounded-lg p-5 border flex flex-wrap items-center justify-between gap-4 shadow-xs"
              style={{
                background: theme.bgGradient,
                borderColor: theme.borderColor,
                color: theme.bodyTextColor
              }}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className="w-14 h-18 rounded-md bg-white/90 border-2 overflow-hidden shrink-0 flex items-center justify-center"
                  style={{ borderColor: theme.photoRingColor }}
                >
                  {fotoSrc ? (
                    <img src={fotoSrc} alt={matchedInitialStudent.nama} className="w-full h-full object-cover object-top" />
                  ) : (
                    <span className="font-bold text-sm">{matchedInitialStudent.nama.slice(0, 2).toUpperCase()}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                    Kartu Terdeteksi · Kelas {tingkat}
                  </div>
                  <div className="text-base font-extrabold truncate">{matchedInitialStudent.nama}</div>
                  <div className="text-xs font-mono opacity-90">
                    {rombel} · NISN {matchedInitialStudent.nisn || '-'} · Kode {getStudentPairingCode(matchedInitialStudent, settings.qrisPrefixKode)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => recordCheckIn(matchedInitialStudent, 'Link Portal')}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Catat Kehadiran Masuk Sekarang</span>
              </button>
            </div>
          );
        })()}

        {/* Feedback */}
        {feedback && (
          <div
            className={`px-4 py-3 rounded-lg border text-xs flex items-center gap-2.5 font-medium ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : feedback.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-blue-50 border-blue-200 text-blue-900'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Barcode / USB Scanner Input */}
        <form
          onSubmit={handleScanSubmit}
          className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs flex flex-col sm:flex-row gap-2.5 text-xs"
        >
          <div className="relative flex-1">
            <ScanLine className="w-4 h-4 text-emerald-700 absolute left-3 top-2.5" />
            <input
              type="text"
              autoFocus
              value={scanInput}
              onChange={e => setScanInput(e.target.value)}
              placeholder="Scan QR/Barcode kartu pelajar (USB scanner) atau ketik NISN / Kode Penyandingan (mis. S9-4821-12)..."
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600 font-mono"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-md font-bold whitespace-nowrap cursor-pointer"
          >
            Catat Masuk
          </button>
        </form>

        {/* Daily Stats & Table */}
        <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-bold text-slate-900">Log Presensi Masuk</span>
              <input
                type="date"
                value={filterTanggal}
                onChange={e => setFilterTanggal(e.target.value)}
                className="px-2 py-1 border border-slate-300 rounded bg-white font-mono text-[11px]"
              />
              <span className="text-slate-600 tabular-nums">
                Total <strong>{dailySummary.total}</strong> · Hadir <strong className="text-emerald-700">{dailySummary.hadir}</strong> · Terlambat <strong className="text-amber-700">{dailySummary.terlambat}</strong>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={dailyLogs.length === 0}
                onClick={() => exportPresensiQrLogsExcel(dailyLogs, profile.namaSekolah)}
                className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-50 rounded font-semibold text-slate-700 flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-700" />
                <span>Ekspor Excel</span>
              </button>
              {dailyLogs.length > 0 && !clearConfirm && (
                <button
                  type="button"
                  onClick={() => setClearConfirm(true)}
                  className="px-2.5 py-1 border border-rose-200 bg-rose-50 hover:bg-rose-100 rounded font-semibold text-rose-700 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Bersihkan</span>
                </button>
              )}
              {clearConfirm && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleClearToday}
                    className="px-2 py-1 bg-rose-700 text-white rounded font-bold cursor-pointer"
                  >
                    Ya, Hapus
                  </button>
                  <button
                    type="button"
                    onClick={() => setClearConfirm(false)}
                    className="px-2 py-1 border border-slate-300 bg-white rounded text-slate-600 cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200 text-[10.5px] uppercase tracking-wider text-slate-500 font-semibold">
                  <th className="py-2.5 px-3 w-10 text-center">No</th>
                  <th className="py-2.5 px-3">Jam WIB</th>
                  <th className="py-2.5 px-3">Nama Peserta Didik</th>
                  <th className="py-2.5 px-3">Kelas</th>
                  <th className="py-2.5 px-3">NISN / Kode</th>
                  <th className="py-2.5 px-3">Metode</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dailyLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      Belum ada scan presensi masuk pada tanggal {filterTanggal}.
                    </td>
                  </tr>
                ) : (
                  dailyLogs.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 text-center font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-2 px-3 font-mono font-bold text-slate-900 tabular-nums">{row.jamMasukWib}</td>
                      <td className="py-2 px-3 font-semibold text-slate-900">{row.nama}</td>
                      <td className="py-2 px-3 font-semibold text-slate-700">{row.kelas}</td>
                      <td className="py-2 px-3 font-mono text-slate-600 tabular-nums">
                        {row.nisn || '-'} · {row.kodePenyandingan}
                      </td>
                      <td className="py-2 px-3 text-slate-600">{row.metode}</td>
                      <td className="py-2 px-3 font-bold">
                        <span
                          className={
                            row.status === 'Hadir' ? 'text-emerald-700' : 'text-amber-700'
                          }
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
