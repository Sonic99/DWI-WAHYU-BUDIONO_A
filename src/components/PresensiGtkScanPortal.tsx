import React, { useEffect, useMemo, useState } from 'react';
import { Guru, SchoolProfile, Tendik } from '../types';
import { auth } from '../firebase';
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
import { QrCameraScannerCard } from './QrCameraScannerCard';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Compass,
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

interface UnifiedGtkSimple {
  id: string;
  nama: string;
  nip: string;
  jabatan: string;
  fotoUrl?: string;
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
  if (
    profile.nipKepalaSekolah &&
    g.nip &&
    g.nip.replace(/\s+/g, '') === profile.nipKepalaSekolah.replace(/\s+/g, '')
  ) {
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
  const [realtimeLogs, setRealtimeLogs] = useState<RealtimePresensiLogEntry[]>([]);
  const [geoConfig, setGeoConfig] = useState<PresensiGeofenceConfig>(() =>
    loadStoredGeofenceConfig()
  );
  const [geoFix, setGeoFix] = useState<GeoFixResult | null>(null);
  const [isAcquiringGeo, setIsAcquiringGeo] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCameraScanner, setShowCameraScanner] = useState(false);
  const [connState, setConnState] = useState({ sseConnected: false, firestoreConnected: false });

  const [scanInput, setScanInput] = useState('');
  const [actionMode, setActionMode] = useState<'auto' | 'masuk' | 'pulang'>('auto');
  const [jamPulangBatas, setJamPulangBatas] = useState(() => geoConfig.jamPulangBatas || '15:30');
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
  } | null>(null);
  const [clearConfirm, setClearConfirm] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNowClock(getCurrentWibDateAndTime()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const currentUid = auth.currentUser?.emailVerified ? auth.currentUser.uid : null;
  useEffect(() => {
    const unsub = subscribeRealtimePresensiHub(
      {
        onLogs: nextRealtime => {
          setRealtimeLogs(nextRealtime);
          setLogs(getStoredPresensiGtkQrLogs());
        },
        onConfig: nextCfg => {
          setGeoConfig(nextCfg);
          if (nextCfg.jamPulangBatas) {
            setJamPulangBatas(nextCfg.jamPulangBatas);
          }
        },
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
        jabatan: ks ? 'Kepala Sekolah' : g.mataPelajaran || g.jabatan || 'Guru',
        fotoUrl: g.fotoUrl,
        roleLabel: ks ? 'Kepala Sekolah' : 'Guru'
      });
    });
    if (!hasKs && profile.kepalaSekolah) {
      list.unshift({
        id: 'kepsek_profile',
        nama: profile.kepalaSekolah,
        nip: (profile.nipKepalaSekolah || '').trim() || '-',
        jabatan: 'Kepala Sekolah',
        roleLabel: 'Kepala Sekolah'
      });
    }
    tendikList.forEach(t => {
      list.push({
        id: t.id,
        nama: t.gelar ? `${t.nama}, ${t.gelar}` : t.nama,
        nip: (t.nip || '').trim() || '-',
        jabatan: t.jabatan || t.jenisPtk || 'Tenaga Kependidikan',
        fotoUrl: t.fotoUrl,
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
          getGtkPairingCode(r.id, r.nip, r.roleLabel).toUpperCase() === (kode || '').toUpperCase()
      ) ||
      null
    );
  }, [initialParam, roster]);

  const recordAttendance = async (
    gtk: UnifiedGtkSimple,
    forcedMode: 'auto' | 'masuk' | 'pulang',
    metode: PresensiGtkQrRecord['metode']
  ) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const effectiveCfg: PresensiGeofenceConfig = {
        ...geoConfig,
        jamMasukBatas: (settings.presensiJamMasukBatas || geoConfig.jamMasukBatas || '07:00').trim(),
        jamPulangBatas: (jamPulangBatas || geoConfig.jamPulangBatas || '15:30').trim()
      };

      const activeFix =
        geoFix && geoFix.ok && Date.now() - Date.parse(geoFix.capturedAtIso) < 20000
          ? geoFix
          : await refreshGps(effectiveCfg);

      const kode = getGtkPairingCode(gtk.id, gtk.nip, gtk.roleLabel);
      const person: MatchedDigitalCardPerson = {
        entityType:
          gtk.roleLabel === 'Kepala Sekolah'
            ? 'kepala_sekolah'
            : gtk.roleLabel === 'Tendik'
              ? 'tendik'
              : 'guru',
        groupType: 'gtk',
        personId: gtk.id,
        nama: gtk.nama,
        identitas: gtk.nip || '-',
        jabatanAtauKelas: gtk.jabatan || gtk.roleLabel,
        kodePenyandingan: kode,
        fotoUrl: gtk.fotoUrl,
        roleLabel: gtk.roleLabel,
        rawUrlMatched: metode === 'Link Portal' || metode === 'Scan QR Kartu'
      };

      const mappedMode =
        forcedMode === 'masuk' ? 'datang' : forcedMode === 'pulang' ? 'pulang' : 'auto';

      const res = await recordRealtimeAttendance({
        person,
        mode: mappedMode,
        metode: `${metode} + GPS`,
        geoFix: activeFix,
        config: effectiveCfg,
        existingLogs: realtimeLogs
      });

      setLogs(getStoredPresensiGtkQrLogs());
      if (res.entry?.tanggal) {
        setFilterTanggal(res.entry.tanggal);
      }

      if (!res.ok) {
        setFeedback({ type: 'error', text: res.message });
      } else if (res.alreadyRecordedToday) {
        setFeedback({ type: 'info', text: res.message });
      } else {
        setFeedback({ type: 'success', text: res.message });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const resolveInputAndRecord = (rawValue: string, fromCamera = false) => {
    const raw = (rawValue || '').trim();
    if (!raw) return;

    let searchId = '';
    let searchNip = '';
    let searchKode = '';
    const isQrUrl =
      raw.includes('pg=') || raw.includes('portal=presensi-gtk') || raw.startsWith('http');
    if (isQrUrl) {
      try {
        const normalized = raw.startsWith('http')
          ? raw
          : `https://s.id/sipsman9${raw.startsWith('/') ? '' : '/'}${raw}`;
        const u = new URL(normalized);
        searchId = u.searchParams.get('id') || '';
        searchNip = u.searchParams.get('nip') || '';
        searchKode = u.searchParams.get('pg') || u.searchParams.get('kode') || '';
      } catch {
        // ignore
      }
    }

    const q = raw.toUpperCase();
    const tokenPipe = q.startsWith('QRIS-GTK|') ? (raw.split('|')[1] || '').trim().toUpperCase() : '';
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
          tokenPipe &&
          getGtkPairingCode(r.id, r.nip, r.roleLabel).toUpperCase() === tokenPipe
      ) ||
      roster.find(
        r =>
          (r.nip !== '-' && r.nip.toUpperCase() === q) ||
          getGtkPairingCode(r.id, r.nip, r.roleLabel).toUpperCase() === q ||
          (q.length >= 3 && (r.nama || '').toUpperCase().includes(q))
      );

    if (!found) {
      setFeedback({
        type: 'error',
        text: `Kode / NIP "${raw}" tidak ditemukan pada data Guru, Tendik, atau Kepala Sekolah.`
      });
      return;
    }

    const fromQr = fromCamera || raw.includes('pg=') || raw.includes('portal=presensi-gtk');
    void recordAttendance(found, actionMode, fromQr ? 'Scan QR Kartu' : 'Input Kode');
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

  const geoByLogId = useMemo(() => {
    const map = new Map<string, RealtimePresensiLogEntry>();
    realtimeLogs.forEach(r => {
      if (r.groupType === 'gtk') {
        map.set(`${r.personId}_${r.tanggal}`, r);
      }
    });
    return map;
  }, [realtimeLogs]);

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
                Portal Absen Datang &amp; Pulang (Guru, Tendik &amp; Kepala Sekolah)
              </h2>
              <p className={`text-xs mt-0.5 ${isStandalone ? 'text-slate-400' : 'text-slate-500'}`}>
                {profile.namaSekolah} · Masuk s.d. {settings.presensiJamMasukBatas || geoConfig.jamMasukBatas || '07:00'} WIB · Pulang mulai {jamPulangBatas} WIB
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <div
                className={`text-lg font-mono font-extrabold tabular-nums flex items-center justify-end gap-1.5 ${
                  isStandalone ? 'text-cyan-300' : 'text-slate-900'
                }`}
              >
                <Clock className="w-4 h-4 text-cyan-500" />
                <span>{nowClock.jamWib}</span>
              </div>
              <div
                className={`text-[11px] font-mono tabular-nums ${
                  isStandalone ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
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

        {/* Hari Libur Nasional & Cuti Bersama Bulan Berjalan */}
        <div
          className={`rounded-lg border px-4 py-2.5 text-xs space-y-1.5 ${
            activeDateHoliday
              ? activeDateHoliday.type === 'CUTI_BERSAMA'
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-rose-50 border-rose-200 text-rose-950'
              : isStandalone
                ? 'bg-slate-900 border-slate-800 text-slate-200'
                : 'bg-white border-slate-200 text-slate-800'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold">
              {activeDateHoliday
                ? `${activeHolidayRefDate}: ${getHolidayTypeLabel(activeDateHoliday.type)} — ${activeDateHoliday.name}`
                : `Hari Kerja Efektif ${activeBulanLabel} ${monthHolidayStats.year}: ${monthHolidayStats.hariKerjaEfektif} hari`}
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
                      ? 'bg-amber-100/80 border-amber-300 text-amber-900'
                      : 'bg-rose-100/80 border-rose-200 text-rose-900'
                  }`}
                >
                  {Number(h.date.slice(8, 10))} {activeBulanLabel.slice(0, 3)} ({getHolidayTypeShortLabel(h.type)}): {h.name.replace(/^Cuti Bersama\s+/i, '')}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Live GPS SMAN 9 Surabaya Status Strip */}
        <div
          className={`rounded-lg px-4 py-3 border flex flex-wrap items-center justify-between gap-3 text-xs ${
            isStandalone
              ? 'bg-slate-900/90 border-slate-800 text-slate-200'
              : 'bg-slate-50 border-slate-200 text-slate-800'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <MapPin
              className={`w-4 h-4 shrink-0 ${
                geoFix?.ok && geoFix.inGeofence
                  ? 'text-emerald-500'
                  : geoFix?.ok
                    ? 'text-amber-500'
                    : 'text-slate-400'
              }`}
            />
            <div className="min-w-0">
              <div className="font-bold flex flex-wrap items-center gap-2">
                <span>Titik Pusat SMAN 9 Surabaya</span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    geoFix?.ok && geoFix.inGeofence
                      ? 'bg-emerald-500/15 text-emerald-600 border border-emerald-500/30'
                      : geoFix?.ok
                        ? 'bg-amber-500/15 text-amber-600 border border-amber-500/30'
                        : 'bg-slate-500/15 text-slate-500 border border-slate-500/30'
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
                  <span className="inline-flex items-center gap-1 text-[10px] text-cyan-600 font-semibold">
                    <Radio className="w-3 h-3 animate-pulse" />
                    Realtime Live
                  </span>
                )}
              </div>
              <div className="text-[11px] opacity-75 font-mono truncate">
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
              className={`px-2.5 py-1.5 rounded-md border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer ${
                isStandalone
                  ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-white'
                  : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isAcquiringGeo ? 'animate-spin' : ''}`} />
              <span>Perbarui GPS</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCameraScanner(v => !v)}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                showCameraScanner
                  ? 'bg-cyan-700 text-white'
                  : isStandalone
                    ? 'bg-cyan-600 hover:bg-cyan-500 text-white'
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
            title="Kamera QR Kartu Digital (Guru, KS & Tendik)"
            onScanValue={val => resolveInputAndRecord(val, true)}
          />
        )}

        {matchedInitial && (
          <div className="rounded-lg p-5 border border-amber-400/50 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-4 shadow-lg">
            <div>
              <div className="text-[10.5px] font-bold uppercase tracking-widest text-amber-300 flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5" />
                <span>Kartu Terdeteksi · {matchedInitial.roleLabel}</span>
              </div>
              <div className="text-base font-extrabold mt-0.5">{matchedInitial.nama}</div>
              <div className="text-xs font-mono text-slate-300">
                NIP {matchedInitial.nip} · Kode{' '}
                {getGtkPairingCode(matchedInitial.id, matchedInitial.nip, matchedInitial.roleLabel)}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void recordAttendance(matchedInitial, 'masuk', 'Link Portal')}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Absen Datang</span>
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void recordAttendance(matchedInitial, 'pulang', 'Link Portal')}
                className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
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
            <option value="auto">Otomatis (Datang / Pulang)</option>
            <option value="masuk">Absen Datang</option>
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
            disabled={isSubmitting}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-md font-bold cursor-pointer"
          >
            {isSubmitting ? 'Menyimpan...' : 'Catat Absen'}
          </button>
        </form>

        <div className="bg-white text-slate-900 border border-slate-200 rounded-lg shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-bold">Log Absen Datang &amp; Pulang GTK/KS</span>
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
                onClick={() =>
                  exportPresensiGtkQrLogsExcel(dailyLogs, profile.namaSekolah, {
                    holidays,
                    referenceDateIso: activeHolidayRefDate
                  })
                }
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
                      void clearRealtimeLogsByDate(filterTanggal);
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
                  <th className="py-2.5 px-3">Datang (WIB)</th>
                  <th className="py-2.5 px-3">Pulang (WIB)</th>
                  <th className="py-2.5 px-3">Lokasi GPS &amp; Metode</th>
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
                  dailyLogs.map((row, idx) => {
                    const rt = geoByLogId.get(`${row.gtkId}_${row.tanggal}`);
                    return (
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
                              <div
                                className={`text-[10px] font-sans font-bold ${
                                  row.statusMasuk === 'Hadir' ? 'text-emerald-700' : 'text-amber-700'
                                }`}
                              >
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
                              <div
                                className={`text-[10px] font-sans font-bold ${
                                  row.statusPulang === 'Tepat Waktu' ? 'text-cyan-700' : 'text-amber-700'
                                }`}
                              >
                                {row.statusPulang}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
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
