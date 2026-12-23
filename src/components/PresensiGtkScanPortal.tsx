import React, { useEffect, useMemo, useState } from 'react';
import { Guru, SchoolProfile, Tendik } from '../types';
import {
  KartuPelajarIntegrationSettings,
  PresensiGtkQrRecord,
  exportPresensiGtkQrLogsExcel,
  getCurrentWibDateAndTime,
  getGtkPairingCode,
  getStoredPresensiGtkQrLogs,
  saveStoredPresensiGtkQrLogs
} from '../utils/kartuPelajarBridge';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  LogIn,
  LogOut,
  QrCode,
  ScanLine,
  Trash2
} from 'lucide-react';

interface UnifiedGtkSimple {
  id: string;
  nama: string;
  nip: string;
  roleLabel: 'Kepala Sekolah' | 'Guru' | 'Tendik';
}

interface PresensiGtkScanPortalProps {
  profile: SchoolProfile;
  guruList: Guru[];
  tendikList: Tendik[];
  settings: KartuPelajarIntegrationSettings;
  isStandalone?: boolean;
  initialParam?: {
    id?: string;
    nip?: string;
    kode?: string;
  };
  onBackToApp?: () => void;
}

const isKs = (g: Guru, profile: SchoolProfile): boolean => {
  const jab = `${g.jenisPtk || ''} ${g.jabatan || ''} ${g.tugasTambahan || ''}`.toLowerCase();
  if (jab.includes('kepala sekolah')) return true;
  if (profile.nipKepalaSekolah && g.nip && g.nip.replace(/\s+/g, '') === profile.nipKepalaSekolah.replace(/\s+/g, '')) {
    return true;
  }
  return false;
};

export const PresensiGtkScanPortal: React.FC<PresensiGtkScanPortalProps> = ({
  profile,
  guruList,
  tendikList,
  settings,
  isStandalone = false,
  initialParam,
  onBackToApp
}) => {
  const [logs, setLogs] = useState<PresensiGtkQrRecord[]>(getStoredPresensiGtkQrLogs);
  const [scanInput, setScanInput] = useState('');
  const [actionMode, setActionMode] = useState<'auto' | 'masuk' | 'pulang'>('auto');
  const [jamPulangBatas, setJamPulangBatas] = useState('15:30');
  const [nowClock, setNowClock] = useState(() => getCurrentWibDateAndTime());
  const [filterTanggal, setFilterTanggal] = useState(() => getCurrentWibDateAndTime().tanggal);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);
  const [clearConfirm, setClearConfirm] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNowClock(getCurrentWibDateAndTime()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const roster = useMemo<UnifiedGtkSimple[]>(() => {
    const list: UnifiedGtkSimple[] = [];
    let hasKs = false;
    guruList.forEach(g => {
      const ks = isKs(g, profile);
      if (ks) hasKs = true;
      list.push({
        id: g.id,
        nama: g.gelar ? `${g.nama}, ${g.gelar}` : g.nama,
        nip: (g.nip || '').trim() || '-',
        roleLabel: ks ? 'Kepala Sekolah' : 'Guru'
      });
    });
    if (!hasKs && profile.kepalaSekolah) {
      list.unshift({
        id: 'kepsek_profile',
        nama: profile.kepalaSekolah,
        nip: (profile.nipKepalaSekolah || '').trim() || '-',
        roleLabel: 'Kepala Sekolah'
      });
    }
    tendikList.forEach(t => {
      list.push({
        id: t.id,
        nama: t.gelar ? `${t.nama}, ${t.gelar}` : t.nama,
        nip: (t.nip || '').trim() || '-',
        roleLabel: 'Tendik'
      });
    });
    return list;
  }, [guruList, tendikList, profile]);

  const matchedInitial = useMemo(() => {
    if (!initialParam) return null;
    const { id, nip, kode } = initialParam;
    return (
      roster.find(r => id && r.id === id) ||
      roster.find(r => nip && r.nip !== '-' && r.nip === nip) ||
      roster.find(
        r =>
          kode &&
          getGtkPairingCode(r.id, r.nip, r.roleLabel).toUpperCase() === kode.toUpperCase()
      ) ||
      null
    );
  }, [initialParam, roster]);

  const recordAttendance = (
    gtk: UnifiedGtkSimple,
    forcedMode: 'auto' | 'masuk' | 'pulang',
    metode: PresensiGtkQrRecord['metode']
  ) => {
    const clock = getCurrentWibDateAndTime();
    const batasMasuk = (settings.presensiJamMasukBatas || '07:00').trim();
    const existingIdx = logs.findIndex(l => l.gtkId === gtk.id && l.tanggal === clock.tanggal);
    const existing = existingIdx >= 0 ? logs[existingIdx] : null;
    const effectiveMode: 'masuk' | 'pulang' =
      forcedMode === 'auto'
        ? existing?.jamMasukWib && !existing?.jamPulangWib
          ? 'pulang'
          : 'masuk'
        : forcedMode;

    const kode = getGtkPairingCode(gtk.id, gtk.nip, gtk.roleLabel);

    if (effectiveMode === 'masuk') {
      if (existing?.jamMasukWib) {
        setFeedback({
          type: 'info',
          text: `${gtk.nama} (${gtk.roleLabel}) sudah absen masuk hari ini pukul ${existing.jamMasukWib} WIB (${existing.statusMasuk}).`
        });
        return;
      }
      const statusMasuk: PresensiGtkQrRecord['statusMasuk'] =
        clock.hhmm > batasMasuk ? 'Terlambat' : 'Hadir';
      const nextRec: PresensiGtkQrRecord = existing
        ? {
            ...existing,
            jamMasukWib: clock.jamWib,
            statusMasuk,
            metode,
            updatedAt: new Date().toISOString()
          }
        : {
            id: `pgtk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            gtkId: gtk.id,
            nama: gtk.nama,
            nip: gtk.nip,
            roleLabel: gtk.roleLabel,
            kodePenyandingan: kode,
            tanggal: clock.tanggal,
            jamMasukWib: clock.jamWib,
            statusMasuk,
            metode,
            updatedAt: new Date().toISOString()
          };
      const nextLogs = existing
        ? logs.map((l, i) => (i === existingIdx ? nextRec : l))
        : [nextRec, ...logs];
      setLogs(nextLogs);
      saveStoredPresensiGtkQrLogs(nextLogs);
      setFilterTanggal(clock.tanggal);
      setFeedback({
        type: 'success',
        text: `Absen MASUK tercatat: ${gtk.nama} (${gtk.roleLabel}) — ${statusMasuk} pukul ${clock.jamWib} WIB.`
      });
      return;
    }

    // Pulang
    const statusPulang: PresensiGtkQrRecord['statusPulang'] =
      clock.hhmm < jamPulangBatas ? 'Pulang Awal' : 'Tepat Waktu';
    const nextRec: PresensiGtkQrRecord = existing
      ? {
          ...existing,
          jamPulangWib: clock.jamWib,
          statusPulang,
          metode,
          updatedAt: new Date().toISOString()
        }
      : {
          id: `pgtk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          gtkId: gtk.id,
          nama: gtk.nama,
          nip: gtk.nip,
          roleLabel: gtk.roleLabel,
          kodePenyandingan: kode,
          tanggal: clock.tanggal,
          jamPulangWib: clock.jamWib,
          statusPulang,
          metode,
          updatedAt: new Date().toISOString()
        };
    const nextLogs = existing
      ? logs.map((l, i) => (i === existingIdx ? nextRec : l))
      : [nextRec, ...logs];
    setLogs(nextLogs);
    saveStoredPresensiGtkQrLogs(nextLogs);
    setFilterTanggal(clock.tanggal);
    setFeedback({
      type: 'success',
      text: `Absen PULANG tercatat: ${gtk.nama} (${gtk.roleLabel}) — ${statusPulang} pukul ${clock.jamWib} WIB.`
    });
  };

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = scanInput.trim();
    if (!raw) return;

    let searchId = '';
    let searchNip = '';
    let searchKode = '';
    const isQrUrl =
      raw.includes('pg=') || raw.includes('portal=presensi-gtk') || raw.startsWith('http');
    if (isQrUrl) {
      try {
        const u = new URL(raw);
        searchId = u.searchParams.get('id') || '';
        searchNip = u.searchParams.get('nip') || '';
        searchKode = u.searchParams.get('pg') || u.searchParams.get('kode') || '';
      } catch {
        // ignore
      }
    }

    const q = raw.toUpperCase();
    const found =
      roster.find(r => searchId && r.id === searchId) ||
      roster.find(r => searchNip && r.nip !== '-' && r.nip === searchNip) ||
      roster.find(
        r =>
          searchKode &&
          getGtkPairingCode(r.id, r.nip, r.roleLabel).toUpperCase() === searchKode.toUpperCase()
      ) ||
      roster.find(
        r =>
          (r.nip !== '-' && r.nip.toUpperCase() === q) ||
          getGtkPairingCode(r.id, r.nip, r.roleLabel).toUpperCase() === q ||
          r.nama.toUpperCase().includes(q)
      );

    if (!found) {
      setFeedback({
        type: 'error',
        text: `Kode / NIP "${raw}" tidak ditemukan pada data Guru, Tendik, atau Kepala Sekolah.`
      });
      return;
    }

    const fromQr = raw.includes('pg=') || raw.includes('portal=presensi-gtk');
    recordAttendance(found, actionMode, fromQr ? 'Scan QR Kartu' : 'Input Kode');
    setScanInput('');
  };

  const dailyLogs = useMemo(
    () => logs.filter(l => !filterTanggal || l.tanggal === filterTanggal),
    [logs, filterTanggal]
  );

  return (
    <div
      className={
        isStandalone
          ? 'min-h-screen bg-slate-950 text-slate-100 py-6 px-4 flex flex-col items-center'
          : 'space-y-4'
      }
    >
      <div className={isStandalone ? 'w-full max-w-3xl space-y-4' : 'space-y-4'}>
        <div
          className={`rounded-lg p-5 border flex flex-wrap items-center justify-between gap-4 ${
            isStandalone
              ? 'bg-slate-900 border-slate-800'
              : 'bg-white border-slate-200 shadow-xs'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-cyan-600 text-white flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h2 className={`text-sm font-bold ${isStandalone ? 'text-white' : 'text-slate-900'}`}>
                Portal Absen Masuk &amp; Pulang (Guru, Tendik &amp; Kepala Sekolah)
              </h2>
              <p className={`text-xs mt-0.5 ${isStandalone ? 'text-slate-400' : 'text-slate-500'}`}>
                {profile.namaSekolah} · Masuk s.d. {settings.presensiJamMasukBatas || '07:00'} WIB · Pulang mulai {jamPulangBatas} WIB
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className={`text-lg font-mono font-extrabold tabular-nums flex items-center justify-end gap-1.5 ${isStandalone ? 'text-cyan-300' : 'text-slate-900'}`}>
                <Clock className="w-4 h-4 text-cyan-500" />
                <span>{nowClock.jamWib}</span>
              </div>
              <div className={`text-[11px] font-mono tabular-nums ${isStandalone ? 'text-slate-400' : 'text-slate-500'}`}>
                {nowClock.tanggal} WIB
              </div>
            </div>
            {isStandalone && onBackToApp && (
              <button
                type="button"
                onClick={onBackToApp}
                className="px-3 py-1.5 border border-slate-700 bg-slate-800 hover:bg-slate-700 rounded-md text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Kembali</span>
              </button>
            )}
          </div>
        </div>

        {matchedInitial && (
          <div className="rounded-lg p-5 border border-amber-400/50 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-4 shadow-lg">
            <div>
              <div className="text-[10.5px] font-bold uppercase tracking-widest text-amber-300">
                Kartu Terdeteksi · {matchedInitial.roleLabel}
              </div>
              <div className="text-base font-extrabold mt-0.5">{matchedInitial.nama}</div>
              <div className="text-xs font-mono text-slate-300">
                NIP {matchedInitial.nip} · Kode {getGtkPairingCode(matchedInitial.id, matchedInitial.nip, matchedInitial.roleLabel)}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => recordAttendance(matchedInitial, 'masuk', 'Link Portal')}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Absen Masuk</span>
              </button>
              <button
                type="button"
                onClick={() => recordAttendance(matchedInitial, 'pulang', 'Link Portal')}
                className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Absen Pulang</span>
              </button>
            </div>
          </div>
        )}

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

        <form
          onSubmit={handleScanSubmit}
          className="bg-white text-slate-900 border border-slate-200 rounded-lg p-4 shadow-xs flex flex-wrap gap-2.5 text-xs items-center"
        >
          <div className="relative flex-1 min-w-[220px]">
            <ScanLine className="w-4 h-4 text-cyan-700 absolute left-3 top-2.5" />
            <input
              type="text"
              value={scanInput}
              onChange={e => setScanInput(e.target.value)}
              placeholder="Scan QR Kartu GTK/KS atau ketik NIP / Kode (mis. GR-4412-19 / KS-...)..."
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-cyan-600 font-mono"
            />
          </div>
          <select
            value={actionMode}
            onChange={e => setActionMode(e.target.value as 'auto' | 'masuk' | 'pulang')}
            className="px-2.5 py-2 border border-slate-300 rounded-md bg-white font-semibold"
          >
            <option value="auto">Otomatis (Masuk / Pulang)</option>
            <option value="masuk">Absen Masuk</option>
            <option value="pulang">Absen Pulang</option>
          </select>
          <label className="inline-flex items-center gap-1 text-[11px] text-slate-600">
            <span>Pulang:</span>
            <input
              type="time"
              value={jamPulangBatas}
              onChange={e => setJamPulangBatas(e.target.value)}
              className="px-1.5 py-1.5 border border-slate-300 rounded font-mono"
            />
          </label>
          <button
            type="submit"
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-md font-bold cursor-pointer"
          >
            Catat Absen
          </button>
        </form>

        <div className="bg-white text-slate-900 border border-slate-200 rounded-lg shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-bold">Log Absen Masuk &amp; Pulang GTK/KS</span>
              <input
                type="date"
                value={filterTanggal}
                onChange={e => setFilterTanggal(e.target.value)}
                className="px-2 py-1 border border-slate-300 rounded bg-white font-mono text-[11px]"
              />
              <span className="text-slate-600 tabular-nums">{dailyLogs.length} pegawai</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={dailyLogs.length === 0}
                onClick={() => exportPresensiGtkQrLogsExcel(dailyLogs, profile.namaSekolah)}
                className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-50 rounded font-semibold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-cyan-700" />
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
                    onClick={() => {
                      const remaining = logs.filter(l => l.tanggal !== filterTanggal);
                      setLogs(remaining);
                      saveStoredPresensiGtkQrLogs(remaining);
                      setClearConfirm(false);
                    }}
                    className="px-2 py-1 bg-rose-700 text-white rounded font-bold cursor-pointer"
                  >
                    Ya
                  </button>
                  <button
                    type="button"
                    onClick={() => setClearConfirm(false)}
                    className="px-2 py-1 border border-slate-300 bg-white rounded cursor-pointer"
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
                <tr className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase tracking-wider text-slate-500 font-semibold">
                  <th className="py-2.5 px-3 w-10 text-center">No</th>
                  <th className="py-2.5 px-3">Nama &amp; Jabatan</th>
                  <th className="py-2.5 px-3">NIP / Kode</th>
                  <th className="py-2.5 px-3">Masuk (WIB)</th>
                  <th className="py-2.5 px-3">Pulang (WIB)</th>
                  <th className="py-2.5 px-3">Metode</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dailyLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      Belum ada scan absen GTK / KS pada tanggal {filterTanggal}.
                    </td>
                  </tr>
                ) : (
                  dailyLogs.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 text-center font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-2 px-3">
                        <div className="font-bold text-slate-900">{row.nama}</div>
                        <div className="text-[10.5px] text-slate-500">{row.roleLabel}</div>
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-600 tabular-nums">
                        {row.nip} · {row.kodePenyandingan}
                      </td>
                      <td className="py-2 px-3 font-mono">
                        {row.jamMasukWib ? (
                          <div>
                            <div className="font-bold text-slate-900">{row.jamMasukWib}</div>
                            <div className={`text-[10px] font-sans font-bold ${row.statusMasuk === 'Hadir' ? 'text-emerald-700' : 'text-amber-700'}`}>
                              {row.statusMasuk}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-2 px-3 font-mono">
                        {row.jamPulangWib ? (
                          <div>
                            <div className="font-bold text-slate-900">{row.jamPulangWib}</div>
                            <div className={`text-[10px] font-sans font-bold ${row.statusPulang === 'Tepat Waktu' ? 'text-cyan-700' : 'text-amber-700'}`}>
                              {row.statusPulang}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-slate-600">{row.metode}</td>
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
