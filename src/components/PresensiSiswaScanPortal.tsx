import React, { useEffect, useMemo, useState } from 'react';
import { SchoolProfile, Siswa } from '../types';
import { auth } from '../firebase';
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
import {
  acquireCurrentGeoFix,
  GeoFixResult,
  loadStoredGeofenceConfig,
  MatchedDigitalCardPerson,
  PresensiGeofenceConfig,
  RealtimePresensiLogEntry,
  SMAN9_SURABAYA_COORDS
} from '../utils/presensiGeolocation';
import {
  clearRealtimeLogsByDate,
  recordRealtimeAttendance,
  subscribeRealtimePresensiHub
} from '../services/realtimePresensiService';
import { getStoredPresensiConfig } from '../services/storageService';
import {
  findHolidayByDate,
  getHolidayTypeLabel,
  getHolidayTypeShortLabel,
  getMonthHolidayStats,
  NAMA_BULAN_ID
} from '../utils/presensiBkd';
import { STUDENT_CARD_THEMES } from './CardVectorOrnaments';
import { resolveDirectImageUrl } from './ExamCardBarcode';
import { QrCameraScannerCard } from './QrCameraScannerCard';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  LogIn,
  LogOut,
  MapPin,
  QrCode,
  Radio,
  RefreshCw,
  ScanLine,
  Trash2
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
  const [realtimeLogs, setRealtimeLogs] = useState<RealtimePresensiLogEntry[]>([]);
  const [geoConfig, setGeoConfig] = useState<PresensiGeofenceConfig>(() =>
    loadStoredGeofenceConfig()
  );
  const [geoFix, setGeoFix] = useState<GeoFixResult | null>(null);
  const [isAcquiringGeo, setIsAcquiringGeo] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCameraScanner, setShowCameraScanner] = useState(false);
  const [actionMode, setActionMode] = useState<'auto' | 'datang' | 'pulang'>('datang');
  const [connState, setConnState] = useState({ sseConnected: false, firestoreConnected: false });

  const [scanInput, setScanInput] = useState('');
  const [nowClock, setNowClock] = useState(() => getCurrentWibDateAndTime());
  const [filterTanggal, setFilterTanggal] = useState(() => getCurrentWibDateAndTime().tanggal);
  const [holidays, setHolidays] = useState(() => getStoredPresensiConfig().holidays || []);
  useEffect(() => {
    const onFocus = () => setHolidays(getStoredPresensiConfig().holidays || []);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);
  const activeHolidayRefDate = filterTanggal || nowClock.tanggal;
  const activeDateHoliday = useMemo(
    () => findHolidayByDate(holidays, activeHolidayRefDate),
    [holidays, activeHolidayRefDate]
  );
  const monthHolidayStats = useMemo(() => {
    const y = Number(activeHolidayRefDate.slice(0, 4)) || 2026;
    const m = Number(activeHolidayRefDate.slice(5, 7)) || 12;
    return getMonthHolidayStats(holidays, y, m);
  }, [holidays, activeHolidayRefDate]);
  const activeBulanLabel = NAMA_BULAN_ID[monthHolidayStats.month - 1] || String(monthHolidayStats.month);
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

  const currentUid = auth.currentUser?.emailVerified ? auth.currentUser.uid : null;
  useEffect(() => {
    const unsub = subscribeRealtimePresensiHub(
      {
        onLogs: nextRealtime => {
          setRealtimeLogs(nextRealtime);
          setLogs(getStoredPresensiSiswaQrLogs());
        },
        onConfig: nextCfg => setGeoConfig(nextCfg),
        onConnectionChange: st => setConnState(st)
      },
      currentUid
    );
    return unsub;
  }, [currentUid]);

  const refreshGps = async (cfgOverride?: PresensiGeofenceConfig): Promise<GeoFixResult> => {
    setIsAcquiringGeo(true);
    const fix = await acquireCurrentGeoFix(cfgOverride || geoConfig);
    setGeoFix(fix);
    setIsAcquiringGeo(false);
    return fix;
  };

  useEffect(() => {
    void refreshGps(geoConfig);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geoConfig.centerLat, geoConfig.centerLng, geoConfig.radiusMeters]);

  const matchedInitialStudent = useMemo(() => {
    if (!initialSiswaParam) return null;
    const { id, nisn, kode } = initialSiswaParam;
    return (
      siswaList.find(s => id && s.id === id) ||
      siswaList.find(s => nisn && s.nisn === nisn) ||
      siswaList.find(
        s =>
          kode &&
          getStudentPairingCode(s, settings.qrisPrefixKode).toUpperCase() ===
            (kode || '').toUpperCase()
      ) ||
      null
    );
  }, [initialSiswaParam, siswaList, settings.qrisPrefixKode]);

  const recordCheckIn = async (
    siswa: Siswa,
    metode: PresensiSiswaQrRecord['metode'],
    forcedMode: 'auto' | 'datang' | 'pulang' = actionMode
  ) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const effectiveCfg: PresensiGeofenceConfig = {
        ...geoConfig,
        jamMasukBatas: (settings.presensiJamMasukBatas || geoConfig.jamMasukBatas || '07:00').trim(),
        jamPulangBatas: (geoConfig.jamPulangBatas || '15:30').trim()
      };
      const activeFix =
        geoFix && geoFix.ok && Date.now() - Date.parse(geoFix.capturedAtIso) < 20000
          ? geoFix
          : await refreshGps(effectiveCfg);

      const kode = getStudentPairingCode(siswa, settings.qrisPrefixKode);
      const person: MatchedDigitalCardPerson = {
        entityType: 'siswa',
        groupType: 'siswa',
        personId: siswa.id,
        nama: siswa.nama,
        identitas: (siswa.nisn || siswa.nipd || siswa.nis || '-').trim(),
        jabatanAtauKelas: siswa.rombelSaatIni || siswa.kelas || '-',
        kodePenyandingan: kode,
        fotoUrl: siswa.fotoUrl,
        roleLabel: 'Siswa',
        rawUrlMatched: metode === 'Link Portal' || metode === 'Scan QR Kartu'
      };

      const res = await recordRealtimeAttendance({
        person,
        mode: forcedMode,
        metode: `${metode} + GPS`,
        geoFix: activeFix,
        config: effectiveCfg,
        existingLogs: realtimeLogs
      });

      setLogs(getStoredPresensiSiswaQrLogs());
      if (res.entry?.tanggal) {
        setFilterTanggal(res.entry.tanggal);
      }

      if (!res.ok) {
        setFeedback({ type: 'error', text: res.message, student: siswa });
      } else if (res.alreadyRecordedToday) {
        setFeedback({ type: 'info', text: res.message, student: siswa });
      } else {
        setFeedback({ type: 'success', text: res.message, student: siswa });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const resolveInputAndRecord = (rawValue: string, fromCamera = false) => {
    const raw = (rawValue || '').trim();
    if (!raw) return;

    let searchNisn = '';
    let searchId = '';
    let searchKode = '';
    const isQrUrl =
      raw.includes('ps=') || raw.includes('portal=presensi-siswa') || raw.startsWith('http');
    if (isQrUrl) {
      try {
        const normalized = raw.startsWith('http')
          ? raw
          : `https://s.id/sipsman9${raw.startsWith('/') ? '' : '/'}${raw}`;
        const parsed = new URL(normalized);
        searchNisn = parsed.searchParams.get('nisn') || '';
        searchId = parsed.searchParams.get('id') || '';
        searchKode = parsed.searchParams.get('ps') || parsed.searchParams.get('kode') || '';
      } catch {
        // fallback to plain match
      }
    }

    const q = raw.toUpperCase();
    const tokenPipe = q.startsWith('QRIS-KARTU|') ? (raw.split('|')[1] || '').trim().toUpperCase() : '';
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
          tokenPipe &&
          getStudentPairingCode(s, settings.qrisPrefixKode).toUpperCase() === tokenPipe
      ) ||
      siswaList.find(
        s =>
          (s.nisn || '').toUpperCase() === q ||
          (s.nipd || '').toUpperCase() === q ||
          (s.nis || '').toUpperCase() === q ||
          getStudentPairingCode(s, settings.qrisPrefixKode).toUpperCase() === q ||
          (q.length >= 3 && (s.nama || '').toUpperCase().includes(q))
      );

    if (!found) {
      setFeedback({
        type: 'error',
        text: `Kode / NISN "${raw}" tidak ditemukan pada data peserta didik sekolah.`
      });
      return;
    }

    const fromQr = fromCamera || raw.includes('ps=') || raw.includes('portal=presensi-siswa');
    void recordCheckIn(found, fromQr ? 'Scan QR Kartu' : 'Input Barcode', actionMode);
    setScanInput('');
  };

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    resolveInputAndRecord(scanInput, false);
  };

  const dailyLogs = useMemo(
    () => logs.filter(l => !filterTanggal || l.tanggal === filterTanggal),
    [logs, filterTanggal]
  );

  const realtimeSiswaByKey = useMemo(() => {
    const map = new Map<string, RealtimePresensiLogEntry>();
    realtimeLogs.forEach(r => {
      if (r.groupType === 'siswa') {
        map.set(`${r.personId}_${r.tanggal}`, r);
      }
    });
    return map;
  }, [realtimeLogs]);

  const dailySummary = useMemo(() => {
    const hadir = dailyLogs.filter(l => l.status === 'Hadir').length;
    const terlambat = dailyLogs.filter(l => l.status === 'Terlambat').length;
    return { total: dailyLogs.length, hadir, terlambat };
  }, [dailyLogs]);

  const handleClearToday = () => {
    const remaining = logs.filter(l => l.tanggal !== filterTanggal);
    setLogs(remaining);
    saveStoredPresensiSiswaQrLogs(remaining);
    void clearRealtimeLogsByDate(filterTanggal);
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
                Portal Scan Presensi Kehadiran Siswa (Realtime &amp; GPS)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {profile.namaSekolah} · Batas masuk:{' '}
                <strong className="text-slate-800">
                  {settings.presensiJamMasukBatas || geoConfig.jamMasukBatas || '07:00'} WIB
                </strong>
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

        {/* Hari Libur Nasional & Cuti Bersama Bulan Berjalan */}
        <div
          className={`rounded-lg border px-4 py-2.5 text-xs space-y-1.5 ${
            activeDateHoliday
              ? activeDateHoliday.type === 'CUTI_BERSAMA'
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-rose-50 border-rose-200 text-rose-950'
              : 'bg-white border-slate-200 text-slate-800'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold">
              {activeDateHoliday
                ? `${activeHolidayRefDate}: ${getHolidayTypeLabel(activeDateHoliday.type)} — ${activeDateHoliday.name}`
                : `Hari Efektif Siswa ${activeBulanLabel} ${monthHolidayStats.year}: ${monthHolidayStats.hariKerjaEfektif} hari`}
            </span>
            <span className="text-[11px] font-semibold tabular-nums">
              {monthHolidayStats.liburNasional} Libur Nasional · {monthHolidayStats.cutiBersama} Cuti Bersama · {monthHolidayStats.akhirPekan} Akhir Pekan
            </span>
          </div>
          {monthHolidayStats.items.length > 0 && (
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {monthHolidayStats.items.map(h => (
                <span
                  key={h.id}
                  className={`px-2 py-0.5 rounded border font-semibold ${
                    h.type === 'CUTI_BERSAMA'
                      ? 'bg-amber-100/70 border-amber-300 text-amber-900'
                      : 'bg-rose-100/70 border-rose-200 text-rose-900'
                  }`}
                >
                  {Number(h.date.slice(8, 10))} {activeBulanLabel.slice(0, 3)} ({getHolidayTypeShortLabel(h.type)}): {h.name.replace(/^Cuti Bersama\s+/i, '')}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* GPS Geolocation Bar (SMAN 9 Surabaya) */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <MapPin
              className={`w-4 h-4 shrink-0 ${
                geoFix?.ok && geoFix.inGeofence
                  ? 'text-emerald-600'
                  : geoFix?.ok
                    ? 'text-amber-600'
                    : 'text-slate-400'
              }`}
            />
            <div className="min-w-0">
              <div className="font-bold text-slate-900 flex flex-wrap items-center gap-2">
                <span>Titik Pusat SMAN 9 Surabaya</span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    geoFix?.ok && geoFix.inGeofence
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      : geoFix?.ok
                        ? 'bg-amber-100 text-amber-800 border border-amber-200'
                        : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {isAcquiringGeo
                    ? 'Mencari GPS...'
                    : geoFix?.ok
                      ? geoFix.inGeofence
                        ? `Dalam Radius (${geoFix.distanceMeters} m / ${geoConfig.radiusMeters} m)`
                        : `Luar Radius (${geoFix.distanceMeters} m / ${geoConfig.radiusMeters} m)`
                      : 'GPS Belum Aktif'}
                </span>
                {connState.sseConnected && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-semibold">
                    <Radio className="w-3 h-3 animate-pulse" />
                    Realtime Live
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-500 font-mono truncate">
                Pusat: {SMAN9_SURABAYA_COORDS.latitude}, {SMAN9_SURABAYA_COORDS.longitude}
                {geoFix?.ok && geoFix.latitude != null
                  ? ` · Posisi Anda: ${geoFix.latitude}, ${geoFix.longitude} (${geoFix.compassLabel})`
                  : geoFix?.errorMessage
                    ? ` · ${geoFix.errorMessage}`
                    : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void refreshGps()}
              disabled={isAcquiringGeo}
              className="px-2.5 py-1.5 border border-slate-300 bg-white hover:bg-slate-100 rounded-md text-[11px] font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isAcquiringGeo ? 'animate-spin' : ''}`} />
              <span>Perbarui GPS</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCameraScanner(v => !v)}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                showCameraScanner
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-900 hover:bg-slate-800 text-white'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{showCameraScanner ? 'Tutup Kamera' : 'Scan Kamera'}</span>
            </button>
          </div>
        </div>

        {showCameraScanner && (
          <QrCameraScannerCard
            autoStart
            title="Kamera QR Kartu Pelajar Digital"
            onScanValue={val => resolveInputAndRecord(val, true)}
          />
        )}

        {/* Highlighted Scanned Student (when opened from QR Link URL) */}
        {matchedInitialStudent &&
          (() => {
            const rombel =
              matchedInitialStudent.rombelSaatIni || matchedInitialStudent.kelas || 'X-1';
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
                      <img
                        src={fotoSrc}
                        alt={matchedInitialStudent.nama}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <span className="font-bold text-sm">
                        {matchedInitialStudent.nama.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                      Kartu Terdeteksi · Kelas {tingkat}
                    </div>
                    <div className="text-base font-extrabold truncate">
                      {matchedInitialStudent.nama}
                    </div>
                    <div className="text-xs font-mono opacity-90">
                      {rombel} · NISN {matchedInitialStudent.nisn || '-'} · Kode{' '}
                      {getStudentPairingCode(matchedInitialStudent, settings.qrisPrefixKode)}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void recordCheckIn(matchedInitialStudent, 'Link Portal', 'datang')}
                    className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <LogIn className="w-4 h-4 text-emerald-400" />
                    <span>Absen Masuk</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void recordCheckIn(matchedInitialStudent, 'Link Portal', 'pulang')}
                    className="px-4 py-2 rounded-lg bg-cyan-800 hover:bg-cyan-900 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 text-cyan-200" />
                    <span>Absen Pulang</span>
                  </button>
                </div>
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
          className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs flex flex-wrap gap-2.5 text-xs items-center"
        >
          <div className="relative flex-1 min-w-[220px]">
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
          <select
            value={actionMode}
            onChange={e => setActionMode(e.target.value as 'auto' | 'datang' | 'pulang')}
            className="px-2.5 py-2 border border-slate-300 rounded-md bg-white font-semibold"
          >
            <option value="datang">Absen Masuk</option>
            <option value="pulang">Absen Pulang</option>
            <option value="auto">Otomatis (Masuk / Pulang)</option>
          </select>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-md font-bold whitespace-nowrap cursor-pointer"
          >
            {isSubmitting ? 'Menyimpan...' : 'Catat Presensi'}
          </button>
        </form>

        {/* Daily Stats & Table */}
        <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-bold text-slate-900">Log Presensi Siswa (Realtime)</span>
              <input
                type="date"
                value={filterTanggal}
                onChange={e => setFilterTanggal(e.target.value)}
                className="px-2 py-1 border border-slate-300 rounded bg-white font-mono text-[11px]"
              />
              <span className="text-slate-600 tabular-nums">
                Total <strong>{dailySummary.total}</strong> · Hadir{' '}
                <strong className="text-emerald-700">{dailySummary.hadir}</strong> · Terlambat{' '}
                <strong className="text-amber-700">{dailySummary.terlambat}</strong>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={dailyLogs.length === 0}
                onClick={() =>
                  exportPresensiQrLogsExcel(dailyLogs, profile.namaSekolah, {
                    holidays,
                    referenceDateIso: activeHolidayRefDate
                  })
                }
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
                  <th className="py-2.5 px-3">Masuk / Pulang</th>
                  <th className="py-2.5 px-3">Nama Peserta Didik</th>
                  <th className="py-2.5 px-3">Kelas</th>
                  <th className="py-2.5 px-3">NISN / Kode</th>
                  <th className="py-2.5 px-3">Lokasi GPS &amp; Metode</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dailyLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      Belum ada scan presensi siswa pada tanggal {filterTanggal}.
                    </td>
                  </tr>
                ) : (
                  dailyLogs.map((row, idx) => {
                    const rt = realtimeSiswaByKey.get(`${row.siswaId}_${row.tanggal}`);
                    return (
                      <tr key={row.id} className="hover:bg-slate-50">
                        <td className="py-2 px-3 text-center font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-2 px-3 font-mono font-bold text-slate-900 tabular-nums">
                          <div>{row.jamMasukWib}</div>
                          {rt?.jamPulangWib && (
                            <div className="text-[10px] text-cyan-700 font-semibold">
                              Pulang {rt.jamPulangWib}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 font-semibold text-slate-900">{row.nama}</td>
                        <td className="py-2 px-3 font-semibold text-slate-700">{row.kelas}</td>
                        <td className="py-2 px-3 font-mono text-slate-600 tabular-nums">
                          {row.nisn || '-'} · {row.kodePenyandingan}
                        </td>
                        <td className="py-2 px-3 text-slate-600">
                          <div>{row.metode}</div>
                          {rt && (
                            <div
                              className={`text-[10px] font-semibold ${
                                rt.inGeofence ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {rt.geofenceLabel}
                            </div>
                          )}
                        </td>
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
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
