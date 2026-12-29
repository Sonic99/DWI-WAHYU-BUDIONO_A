import React, { useEffect, useMemo, useState } from 'react';
import { Guru, SchoolProfile, Siswa, Tendik, User } from '../types';
import { auth } from '../firebase';
import {
  buildGtkPresensiValue,
  buildStudentPresensiValue,
  getCurrentWibDateAndTime,
  getGtkPairingCode,
  getStoredKartuPelajarSettings,
  getStudentPairingCode
} from '../utils/kartuPelajarBridge';
import {
  acquireCurrentGeoFix,
  exportRealtimeGeoPresensiExcel,
  GeoFixResult,
  loadStoredGeofenceConfig,
  MatchedDigitalCardPerson,
  parseDigitalCardQrInput,
  PresensiGeofenceConfig,
  RealtimeActionType,
  RealtimePresensiLogEntry,
  SMAN9_SURABAYA_COORDS
} from '../utils/presensiGeolocation';
import {
  clearRealtimeLogsByDate,
  pushGeofenceConfigToServer,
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
import { ExamCardBarcode } from './ExamCardBarcode';
import {
  AlertCircle,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  Compass,
  Copy,
  Download,
  ExternalLink,
  IdCard,
  LogIn,
  LogOut,
  MapPin,
  Navigation,
  QrCode,
  Radio,
  RefreshCw,
  ScanLine,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users
} from 'lucide-react';

interface PresensiRealtimeGeoViewProps {
  profile: SchoolProfile;
  currentUser: User;
  guruList: Guru[];
  tendikList: Tendik[];
  siswaList: Siswa[];
  onNavigateTab?: (tab: string) => void;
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

export const PresensiRealtimeGeoView: React.FC<PresensiRealtimeGeoViewProps> = ({
  profile,
  guruList,
  tendikList,
  siswaList,
  onNavigateTab
}) => {
  const cardSettings = useMemo(() => getStoredKartuPelajarSettings(), []);
  const [subTab, setSubTab] = useState<'scanner' | 'kartu_bridge' | 'logs'>('scanner');

  // Realtime state
  const [logs, setLogs] = useState<RealtimePresensiLogEntry[]>([]);
  const [geoConfig, setGeoConfig] = useState<PresensiGeofenceConfig>(() =>
    loadStoredGeofenceConfig()
  );
  const [connState, setConnState] = useState({ sseConnected: false, firestoreConnected: false });

  // Live WIB Clock
  const [clock, setClock] = useState(() => getCurrentWibDateAndTime());
  useEffect(() => {
    const t = window.setInterval(() => setClock(getCurrentWibDateAndTime()), 1000);
    return () => window.clearInterval(t);
  }, []);

  // Holidays from E-Presensi Config (shared between GTK & Siswa)
  const [holidays, setHolidays] = useState(() => getStoredPresensiConfig().holidays || []);
  useEffect(() => {
    const refreshHolidays = () => setHolidays(getStoredPresensiConfig().holidays || []);
    window.addEventListener('focus', refreshHolidays);
    return () => window.removeEventListener('focus', refreshHolidays);
  }, []);

  // Subscribe to Realtime Presensi Hub (SSE + BroadcastChannel + Firestore onSnapshot)
  const currentFirebaseUid = auth.currentUser?.emailVerified ? auth.currentUser.uid : null;
  useEffect(() => {
    const unsubscribe = subscribeRealtimePresensiHub(
      {
        onLogs: nextLogs => setLogs(nextLogs),
        onConfig: nextCfg => setGeoConfig(nextCfg),
        onConnectionChange: st => setConnState(st)
      },
      currentFirebaseUid
    );
    return unsubscribe;
  }, [currentFirebaseUid]);

  // GPS Geolocation Fix state
  const [geoFix, setGeoFix] = useState<GeoFixResult | null>(null);
  const [isLocating, setIsLocating] = useState(false);

  const refreshLocation = async () => {
    setIsLocating(true);
    const fix = await acquireCurrentGeoFix(geoConfig);
    setGeoFix(fix);
    setIsLocating(false);
    return fix;
  };

  useEffect(() => {
    void refreshLocation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geoConfig.centerLat, geoConfig.centerLng, geoConfig.radiusMeters]);

  // Controls & Inputs
  const [actionMode, setActionMode] = useState<'auto' | RealtimeActionType>('auto');
  const [scanInput, setScanInput] = useState('');
  const [quickSearch, setQuickSearch] = useState('');
  const [quickGroupFilter, setQuickGroupFilter] = useState<'all' | 'gtk' | 'siswa'>('all');
  const [showGeoSettings, setShowGeoSettings] = useState(false);
  const [draftConfig, setDraftConfig] = useState<PresensiGeofenceConfig>(geoConfig);
  useEffect(() => {
    setDraftConfig(geoConfig);
  }, [geoConfig]);

  // Feedback toast
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  // Digital Card Bridge filters
  const [bridgeGroup, setBridgeGroup] = useState<'gtk' | 'siswa'>('gtk');
  const [bridgeQuery, setBridgeQuery] = useState('');
  const [copiedCode, setCopiedCode] = useState('');

  // Log table filters
  const [filterTanggal, setFilterTanggal] = useState(() => getCurrentWibDateAndTime().tanggal);
  const [filterKategori, setFilterKategori] = useState<
    'semua' | 'kepala_sekolah' | 'guru' | 'tendik' | 'siswa'
  >('semua');
  const [filterZona, setFilterZona] = useState<'semua' | 'dalam' | 'luar'>('semua');
  const [clearConfirm, setClearConfirm] = useState(false);

  // Unified master roster for Quick Tap & Digital Card Bridge
  const allDigitalPeople = useMemo<MatchedDigitalCardPerson[]>(() => {
    const items: MatchedDigitalCardPerson[] = [];
    let hasKs = false;
    (guruList || []).forEach(g => {
      if (g.statusAktif && g.statusAktif !== 'Aktif') return;
      const ks = isKs(g, profile);
      if (ks) hasKs = true;
      const roleLabel = ks ? 'Kepala Sekolah' : 'Guru';
      const fullName = g.gelar ? `${g.nama}, ${g.gelar}` : g.nama;
      const nip = (g.nip || '').trim() || '-';
      items.push({
        entityType: ks ? 'kepala_sekolah' : 'guru',
        groupType: 'gtk',
        personId: g.id,
        nama: fullName,
        identitas: nip,
        jabatanAtauKelas: ks ? 'Kepala Sekolah' : g.mataPelajaran || g.jabatan || 'Guru',
        kodePenyandingan: getGtkPairingCode(g.id, nip, roleLabel),
        fotoUrl: g.fotoUrl,
        roleLabel,
        rawUrlMatched: false
      });
    });

    if (!hasKs && profile.kepalaSekolah) {
      const nipKs = (profile.nipKepalaSekolah || '').trim() || '-';
      items.unshift({
        entityType: 'kepala_sekolah',
        groupType: 'gtk',
        personId: 'kepsek_profile',
        nama: profile.kepalaSekolah,
        identitas: nipKs,
        jabatanAtauKelas: 'Kepala Sekolah',
        kodePenyandingan: getGtkPairingCode('kepsek_profile', nipKs, 'Kepala Sekolah'),
        roleLabel: 'Kepala Sekolah',
        rawUrlMatched: false
      });
    }

    (tendikList || []).forEach(t => {
      if (t.statusAktif && t.statusAktif !== 'Aktif') return;
      const fullName = t.gelar ? `${t.nama}, ${t.gelar}` : t.nama;
      const nip = (t.nip || '').trim() || '-';
      items.push({
        entityType: 'tendik',
        groupType: 'gtk',
        personId: t.id,
        nama: fullName,
        identitas: nip,
        jabatanAtauKelas: t.jabatan || t.jenisPtk || 'Tenaga Kependidikan',
        kodePenyandingan: getGtkPairingCode(t.id, nip, 'Tendik'),
        fotoUrl: t.fotoUrl,
        roleLabel: 'Tendik',
        rawUrlMatched: false
      });
    });

    (siswaList || []).forEach(s => {
      items.push({
        entityType: 'siswa',
        groupType: 'siswa',
        personId: s.id,
        nama: s.nama,
        identitas: s.nisn || s.nipd || s.nis || '-',
        jabatanAtauKelas: s.rombelSaatIni || s.kelas || 'Siswa',
        kodePenyandingan: getStudentPairingCode(s, cardSettings.qrisPrefixKode),
        fotoUrl: s.fotoUrl,
        roleLabel: 'Siswa',
        rawUrlMatched: false
      });
    });

    return items;
  }, [guruList, tendikList, siswaList, profile, cardSettings.qrisPrefixKode]);

  const executeCheckIn = async (
    person: MatchedDigitalCardPerson,
    forcedMode: 'auto' | RealtimeActionType,
    metode: string
  ) => {
    const activeFix = geoFix?.ok ? geoFix : await refreshLocation();
    const res = await recordRealtimeAttendance({
      person,
      mode: forcedMode,
      metode,
      geoFix: activeFix,
      config: geoConfig,
      existingLogs: logs
    });

    setFeedback({
      type: !res.ok ? 'error' : res.alreadyRecordedToday ? 'info' : 'success',
      text: res.message
    });
  };

  const handleQrRawValue = (rawVal: string, source: 'Kamera QR + GPS' | 'Scanner / Kode + GPS') => {
    const matched = parseDigitalCardQrInput(rawVal, {
      profile,
      guruList,
      tendikList,
      siswaList,
      qrisPrefixKode: cardSettings.qrisPrefixKode
    });

    if (!matched) {
      setFeedback({
        type: 'error',
        text: `QR / Kode penyandingan "${rawVal}" tidak cocok dengan kartu digital Guru, KS, Tendik, maupun Siswa.`
      });
      return;
    }

    void executeCheckIn(matched, actionMode, source);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanInput.trim()) return;
    handleQrRawValue(scanInput.trim(), 'Scanner / Kode + GPS');
    setScanInput('');
  };

  const handleSaveGeoConfig = async () => {
    await pushGeofenceConfigToServer(draftConfig);
    setGeoConfig(draftConfig);
    setShowGeoSettings(false);
    setFeedback({
      type: 'success',
      text: `Titik pusat lokasi (${draftConfig.centerLat}, ${draftConfig.centerLng}) & radius ${draftConfig.radiusMeters} m berhasil disimpan secara realtime.`
    });
    void refreshLocation();
  };

  const handleUseMyLocationAsCenter = async (applyImmediately = true) => {
    setIsLocating(true);
    const fix = await acquireCurrentGeoFix(geoConfig);
    setIsLocating(false);
    if (!fix.ok || fix.latitude == null || fix.longitude == null) {
      setGeoFix(fix);
      setFeedback({
        type: 'error',
        text: fix.errorMessage || 'Gagal membaca lokasi GPS perangkat. Pastikan izin lokasi aktif.'
      });
      return;
    }

    const nextCfg: PresensiGeofenceConfig = {
      ...(applyImmediately ? geoConfig : draftConfig),
      centerLat: fix.latitude,
      centerLng: fix.longitude,
      radiusMeters: 300,
      schoolLabel: `SMA Negeri 9 Surabaya (Titik Lokasi Anda · Radius 300 m)`
    };
    setDraftConfig(nextCfg);

    if (applyImmediately) {
      await pushGeofenceConfigToServer(nextCfg);
      setGeoConfig(nextCfg);
      setGeoFix({
        ...fix,
        distanceMeters: 0,
        inGeofence: true,
        compassLabel: 'Pusat Kampus SMAN 9 (Lokasi Anda)'
      });
      setFeedback({
        type: 'success',
        text: `Titik pusat SMAN 9 Surabaya berhasil dipindahkan ke lokasi Anda (${fix.latitude}, ${fix.longitude}) dengan radius 300 m.`
      });
    } else {
      setFeedback({
        type: 'info',
        text: `Koordinat lokasi Anda (${fix.latitude}, ${fix.longitude}) & radius 300 m dimuat ke formulir. Klik "Simpan Titik & Aturan" untuk menerapkan.`
      });
    }
  };

  const quickFilteredPeople = useMemo(() => {
    const q = (quickSearch || '').trim().toLowerCase();
    return allDigitalPeople
      .filter(p => {
        if (quickGroupFilter !== 'all' && p.groupType !== quickGroupFilter) return false;
        if (!q) return true;
        return (
          p.nama.toLowerCase().includes(q) ||
          p.identitas.toLowerCase().includes(q) ||
          p.kodePenyandingan.toLowerCase().includes(q) ||
          p.jabatanAtauKelas.toLowerCase().includes(q)
        );
      })
      .slice(0, 12);
  }, [allDigitalPeople, quickSearch, quickGroupFilter]);

  const bridgePeople = useMemo(() => {
    const q = (bridgeQuery || '').trim().toLowerCase();
    return allDigitalPeople
      .filter(p => p.groupType === bridgeGroup)
      .filter(
        p =>
          !q ||
          p.nama.toLowerCase().includes(q) ||
          p.identitas.toLowerCase().includes(q) ||
          p.kodePenyandingan.toLowerCase().includes(q) ||
          p.jabatanAtauKelas.toLowerCase().includes(q)
      )
      .slice(0, 18);
  }, [allDigitalPeople, bridgeGroup, bridgeQuery]);

  const todayLogs = useMemo(
    () => logs.filter(l => l.tanggal === clock.tanggal),
    [logs, clock.tanggal]
  );

  const summary = useMemo(() => {
    const gtkDatang = todayLogs.filter(l => l.groupType === 'gtk' && l.jamMasukWib).length;
    const gtkPulang = todayLogs.filter(l => l.groupType === 'gtk' && l.jamPulangWib).length;
    const siswaHadir = todayLogs.filter(l => l.groupType === 'siswa' && l.jamMasukWib).length;
    const insideZone = todayLogs.filter(l => l.inGeofence).length;
    return {
      totalToday: todayLogs.length,
      gtkDatang,
      gtkPulang,
      siswaHadir,
      insideZone
    };
  }, [todayLogs]);

  const filteredLogsTable = useMemo(() => {
    return logs.filter(l => {
      if (filterTanggal && l.tanggal !== filterTanggal) return false;
      if (filterKategori !== 'semua' && l.entityType !== filterKategori) return false;
      if (filterZona === 'dalam' && !l.inGeofence) return false;
      if (filterZona === 'luar' && l.inGeofence) return false;
      return true;
    });
  }, [logs, filterTanggal, filterKategori, filterZona]);

  const activeHolidayRefDate = filterTanggal || clock.tanggal;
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

  // SVG radar dot calculation (inner cyan ring r=44px equals exact radiusMeters, outer ring r=66px equals 1.5x radiusMeters)
  const radarDot = useMemo(() => {
    if (!geoFix?.ok || geoFix.latitude == null || geoFix.longitude == null) {
      return { x: 80, y: 80, visible: false };
    }
    const maxRangeMeters = Math.max(geoConfig.radiusMeters * 1.5, 300);
    const dLatM = (geoFix.latitude - geoConfig.centerLat) * 111320;
    const dLngM =
      (geoFix.longitude - geoConfig.centerLng) *
      111320 *
      Math.cos((geoConfig.centerLat * Math.PI) / 180);
    const dist = Math.hypot(dLatM, dLngM);
    const scale = Math.min(1, dist / maxRangeMeters);
    const angle = Math.atan2(-dLatM, dLngM);
    const rPx = scale * 66;
    return {
      x: 80 + Math.cos(angle) * rPx,
      y: 80 + Math.sin(angle) * rPx,
      visible: true
    };
  }, [geoFix, geoConfig]);

  const getPortalUrlForPerson = (p: MatchedDigitalCardPerson): string => {
    if (p.groupType === 'gtk') {
      const roleLbl: 'Kepala Sekolah' | 'Guru' | 'Tendik' =
        p.entityType === 'kepala_sekolah'
          ? 'Kepala Sekolah'
          : p.entityType === 'tendik'
            ? 'Tendik'
            : 'Guru';
      return buildGtkPresensiValue(cardSettings, {
        id: p.personId,
        nama: p.nama,
        nip: p.identitas,
        roleLabel: roleLbl
      });
    }
    const siswaMatch = siswaList.find(s => s.id === p.personId);
    if (siswaMatch) {
      return buildStudentPresensiValue(cardSettings, siswaMatch);
    }
    return `https://s.id/sipsman9/?ps=${encodeURIComponent(p.kodePenyandingan)}`;
  };

  return (
    <div className="space-y-5">
      {/* HERO HEADER + REALTIME STATUS */}
      <div className="bg-gradient-to-r from-slate-900 via-cyan-950 to-slate-900 rounded-2xl p-5 sm:p-6 text-white shadow-sm border border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 text-[10.5px] font-bold uppercase tracking-wider">
                <Radio className="w-3 h-3 animate-pulse" />
                <span>{connState.sseConnected ? 'Realtime Live Aktif' : 'Mode Sinkronisasi Lokal'}</span>
              </span>
              {connState.firestoreConnected && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-200 border border-blue-400/35 text-[10.5px] font-bold">
                  <Cloud className="w-3 h-3" />
                  <span>Cloud Firestore Terhubung</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400/15 text-amber-300 border border-amber-400/30 text-[10.5px] font-bold">
                <MapPin className="w-3 h-3" />
                <span>Titik Pusat SMAN 9 ({geoConfig.centerLat}, {geoConfig.centerLng})</span>
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Presensi Realtime &amp; Geolocation SMAN 9 Surabaya
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              Presensi datang &amp; pulang Guru, Kepala Sekolah, Tendik, serta Siswa terhubung langsung dengan{' '}
              <strong className="text-white">QR Code Penyandingan Kartu Digital</strong> &amp; verifikasi GPS area sekolah.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="bg-slate-950/60 border border-slate-700/80 rounded-xl px-4 py-2 text-right">
              <div className="text-xl font-mono font-black text-cyan-300 tabular-nums flex items-center justify-end gap-1.5">
                <Clock className="w-4 h-4 text-cyan-400" />
                <span>{clock.jamWib} WIB</span>
              </div>
              <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                {clock.tanggal}
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                exportRealtimeGeoPresensiExcel(filteredLogsTable, profile.namaSekolah, {
                  holidays,
                  referenceDateIso: activeHolidayRefDate
                })
              }
              disabled={filteredLogsTable.length === 0}
              className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-400 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Ekspor Excel</span>
            </button>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap items-center gap-2 mt-5 pt-4 border-t border-slate-800">
          <button
            type="button"
            onClick={() => setSubTab('scanner')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              subTab === 'scanner'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <ScanLine className="w-3.5 h-3.5 text-cyan-600" />
            <span>Scan QR &amp; Live Monitor</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('kartu_bridge')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              subTab === 'kartu_bridge'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <IdCard className="w-3.5 h-3.5 text-amber-600" />
            <span>Koneksi Kartu Digital (QR Penyandingan)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('logs')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              subTab === 'logs'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-emerald-600" />
            <span>Log Presensi Geolocation ({logs.length})</span>
          </button>
        </div>
      </div>

      {/* Kalender Libur Nasional, Cuti Bersama & Hari Efektif Bulan Berjalan */}
      <div
        className={`rounded-2xl border p-3.5 sm:px-4 text-xs space-y-2 ${
          activeDateHoliday
            ? activeDateHoliday.type === 'CUTI_BERSAMA'
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : activeDateHoliday.type === 'INSTITUSIONAL'
                ? 'bg-indigo-50 border-indigo-200 text-indigo-950'
                : 'bg-rose-50 border-rose-300 text-rose-950'
            : 'bg-white border-slate-200 text-slate-800'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <CalendarDays className="w-4 h-4 shrink-0" />
            {activeDateHoliday ? (
              <span className="font-bold">
                Tanggal {activeHolidayRefDate}: {getHolidayTypeLabel(activeDateHoliday.type)} — {activeDateHoliday.name}
              </span>
            ) : (
              <span className="font-bold">
                Kalender E-Presensi {activeBulanLabel} {monthHolidayStats.year} (Siswa, Guru &amp; Tendik)
              </span>
            )}
          </div>
          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab('kehadiran-pegawai')}
              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-[11px] cursor-pointer"
            >
              Kelola Kalender Libur
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold tabular-nums">
            {monthHolidayStats.hariKerjaEfektif} Hari Kerja Efektif
          </span>
          <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 font-semibold tabular-nums">
            {monthHolidayStats.akhirPekan} Akhir Pekan
          </span>
          <span className="px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-800 font-bold tabular-nums">
            {monthHolidayStats.liburNasional} Libur Nasional
          </span>
          <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-300 text-amber-900 font-bold tabular-nums">
            {monthHolidayStats.cutiBersama} Cuti Bersama
          </span>
          {monthHolidayStats.items.map(h => (
            <span
              key={h.id}
              className={`px-2 py-0.5 rounded border font-semibold ${
                h.type === 'CUTI_BERSAMA'
                  ? 'bg-amber-100/70 border-amber-300 text-amber-900'
                  : h.type === 'INSTITUSIONAL'
                    ? 'bg-indigo-100/70 border-indigo-200 text-indigo-900'
                    : 'bg-rose-100/70 border-rose-200 text-rose-900'
              }`}
            >
              {Number(h.date.slice(8, 10))} {activeBulanLabel.slice(0, 3)} ({getHolidayTypeShortLabel(h.type)}): {h.name.replace(/^Cuti Bersama\s+/i, '')}
            </span>
          ))}
        </div>
      </div>

      {/* KPI STRIP */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: 'Scan Hari Ini', val: summary.totalToday, sub: clock.tanggal, cls: 'bg-white border-slate-200 text-slate-900' },
          { label: 'GTK & KS Datang', val: summary.gtkDatang, sub: `Batas ${geoConfig.jamMasukBatas} WIB`, cls: 'bg-blue-50 border-blue-200 text-blue-950' },
          { label: 'GTK & KS Pulang', val: summary.gtkPulang, sub: `Batas ${geoConfig.jamPulangBatas} WIB`, cls: 'bg-cyan-50 border-cyan-200 text-cyan-950' },
          { label: 'Siswa Hadir QR', val: summary.siswaHadir, sub: 'Terhubung Kartu Pelajar', cls: 'bg-amber-50 border-amber-200 text-amber-950' },
          { label: 'Terverifikasi Radius', val: summary.insideZone, sub: `<= ${geoConfig.radiusMeters} m SMAN 9`, cls: 'bg-emerald-50 border-emerald-200 text-emerald-950' }
        ].map(k => (
          <div key={k.label} className={`rounded-2xl border p-3.5 shadow-xs ${k.cls}`}>
            <div className="text-[11px] font-bold opacity-75">{k.label}</div>
            <div className="text-2xl font-black mt-0.5 tabular-nums">{k.val}</div>
            <div className="text-[10px] opacity-70 mt-0.5">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* FEEDBACK BANNER */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center gap-2.5 shadow-xs ${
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

      {/* TAB 1: SCANNER & LIVE MONITOR */}
      {subTab === 'scanner' && (
        <div className="grid grid-cols-1 xl:grid-cols-[420px_1fr] gap-5 items-start">
          {/* LEFT: Geolocation Radar + Config */}
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-cyan-50 text-cyan-700 flex items-center justify-center border border-cyan-200">
                    <Compass className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-xs font-extrabold text-slate-900">
                      Radar Titik Lokasi SMAN 9 Surabaya
                    </h2>
                    <p className="text-[10.5px] text-slate-500">
                      Radius geofence aktif: <strong>{geoConfig.radiusMeters} m</strong> (
                      {geoConfig.enforceGeofence ? 'Ketat Wajib Zona' : 'Mode Toleransi'})
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void refreshLocation()}
                    disabled={isLocating}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                    title="Muat ulang GPS perangkat"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowGeoSettings(v => !v)}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                    title="Atur titik koordinat & radius"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Radar Visualization + Live Telemetry */}
              <div className="bg-slate-950 rounded-xl p-3.5 text-white flex items-center gap-3.5">
                <svg viewBox="0 0 160 160" className="w-28 h-28 shrink-0">
                  <circle cx="80" cy="80" r="68" fill="#0f172a" stroke="#1e293b" strokeWidth="1" />
                  <circle
                    cx="80"
                    cy="80"
                    r="44"
                    fill="rgba(6, 182, 212, 0.12)"
                    stroke="#06b6d4"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                  <line x1="12" y1="80" x2="148" y2="80" stroke="#1e293b" strokeWidth="1" />
                  <line x1="80" y1="12" x2="80" y2="148" stroke="#1e293b" strokeWidth="1" />
                  {/* School Center Pin */}
                  <circle cx="80" cy="80" r="4.5" fill="#facc15" />
                  <text x="80" y="93" textAnchor="middle" fill="#fde047" fontSize="7" fontWeight="700">
                    SMAN 9
                  </text>
                  {/* Device Dot */}
                  {radarDot.visible && (
                    <>
                      <circle
                        cx={radarDot.x}
                        cy={radarDot.y}
                        r="8"
                        fill={geoFix?.inGeofence ? 'rgba(16,185,129,0.35)' : 'rgba(244,63,94,0.35)'}
                      />
                      <circle
                        cx={radarDot.x}
                        cy={radarDot.y}
                        r="4"
                        fill={geoFix?.inGeofence ? '#34d399' : '#fb7185'}
                        stroke="#ffffff"
                        strokeWidth="1.2"
                      />
                    </>
                  )}
                </svg>

                <div className="min-w-0 flex-1 space-y-1.5 text-xs">
                  {geoFix?.ok ? (
                    <>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          geoFix.inGeofence
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        }`}
                      >
                        <ShieldCheck className="w-3 h-3" />
                        <span>
                          {geoFix.inGeofence ? 'Di Dalam Area SMAN 9' : 'Di Luar Radius SMAN 9'}
                        </span>
                      </span>
                      <div className="text-sm font-black text-white tabular-nums">
                        {geoFix.distanceMeters} meter{' '}
                        <span className="text-[10.5px] font-normal text-slate-400">
                          (batas {geoConfig.radiusMeters} m)
                        </span>
                      </div>
                      <div className="text-[10.5px] font-mono text-cyan-300">
                        GPS: {geoFix.latitude}, {geoFix.longitude}
                        {geoFix.accuracyMeters != null ? ` (±${geoFix.accuracyMeters} m)` : ''}
                      </div>
                      <div className="text-[10px] text-slate-400">{geoFix.compassLabel}</div>
                    </>
                  ) : (
                    <div className="space-y-1">
                      <span className="inline-block px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                        {isLocating ? 'Mencari Sinyal GPS...' : 'GPS Belum Aktif'}
                      </span>
                      <p className="text-[10.5px] text-slate-300 leading-snug">
                        {geoFix?.errorMessage ||
                          'Izinkan akses lokasi pada peramban untuk mendeteksi jarak terhadap titik SMAN 9 Surabaya.'}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                <span className="truncate">{geoConfig.schoolLabel}</span>
                <a
                  href={`https://www.google.com/maps?q=${geoConfig.centerLat},${geoConfig.centerLng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-700 hover:underline font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  <Navigation className="w-3 h-3" />
                  <span>Cek Titik Sekolah</span>
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </div>

              <button
                type="button"
                onClick={() => void handleUseMyLocationAsCenter(true)}
                disabled={isLocating}
                className="w-full py-2 px-3 rounded-xl bg-cyan-700 hover:bg-cyan-800 disabled:bg-slate-400 text-white text-[11.5px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs"
              >
                <MapPin className={`w-3.5 h-3.5 ${isLocating ? 'animate-pulse' : ''}`} />
                <span>
                  {isLocating
                    ? 'Membaca Lokasi GPS Anda...'
                    : 'Posisikan Titik SMAN 9 di Tempat Saya (Radius 300 m)'}
                </span>
              </button>

              {/* Collapsible Geo Settings */}
              {showGeoSettings && (
                <div className="pt-3 border-t border-slate-200 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800">Konfigurasi Titik &amp; Jam</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftConfig(prev => ({
                          ...prev,
                          centerLat: SMAN9_SURABAYA_COORDS.latitude,
                          centerLng: SMAN9_SURABAYA_COORDS.longitude,
                          radiusMeters: SMAN9_SURABAYA_COORDS.defaultRadiusMeters,
                          schoolLabel: SMAN9_SURABAYA_COORDS.addressLabel
                        }))
                      }
                      className="text-[10.5px] font-bold text-blue-700 hover:underline cursor-pointer"
                    >
                      Reset Titik SMAN 9 (-7.2575, 112.7502)
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                        Latitude Pusat
                      </label>
                      <input
                        type="number"
                        step="0.0001"
                        value={draftConfig.centerLat}
                        onChange={e =>
                          setDraftConfig(p => ({ ...p, centerLat: Number(e.target.value) }))
                        }
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                        Longitude Pusat
                      </label>
                      <input
                        type="number"
                        step="0.0001"
                        value={draftConfig.centerLng}
                        onChange={e =>
                          setDraftConfig(p => ({ ...p, centerLng: Number(e.target.value) }))
                        }
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                        Radius (meter)
                      </label>
                      <input
                        type="number"
                        min={25}
                        max={5000}
                        value={draftConfig.radiusMeters}
                        onChange={e =>
                          setDraftConfig(p => ({
                            ...p,
                            radiusMeters: Math.max(25, Number(e.target.value) || 300)
                          }))
                        }
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-xs"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                          Datang
                        </label>
                        <input
                          type="time"
                          value={draftConfig.jamMasukBatas}
                          onChange={e =>
                            setDraftConfig(p => ({ ...p, jamMasukBatas: e.target.value }))
                          }
                          className="w-full px-1.5 py-1.5 border border-slate-300 rounded-lg font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                          Pulang
                        </label>
                        <input
                          type="time"
                          value={draftConfig.jamPulangBatas}
                          onChange={e =>
                            setDraftConfig(p => ({ ...p, jamPulangBatas: e.target.value }))
                          }
                          className="w-full px-1.5 py-1.5 border border-slate-300 rounded-lg font-mono text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftConfig.enforceGeofence}
                      onChange={e =>
                        setDraftConfig(p => ({ ...p, enforceGeofence: e.target.checked }))
                      }
                      className="rounded border-slate-300 text-cyan-600"
                    />
                    <span>Blokir presensi jika perangkat di luar radius / tanpa GPS</span>
                  </label>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowGeoSettings(false)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveGeoConfig()}
                      className="px-3.5 py-1.5 rounded-lg bg-cyan-700 hover:bg-cyan-800 text-white text-xs font-bold cursor-pointer"
                    >
                      Simpan Titik &amp; Aturan
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Camera QR Scanner */}
            <QrCameraScannerCard
              autoStart
              onScanValue={val => handleQrRawValue(val, 'Kamera QR + GPS')}
            />
          </div>

          {/* RIGHT: Scanner Input + Quick Tap + Live Realtime Feed */}
          <div className="space-y-4 min-w-0">
            {/* Input Scanner / Action Mode */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Scan QR Penyandingan Kartu Digital (Guru, KS, Tendik &amp; Siswa)
                </span>
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                  {[
                    { id: 'auto' as const, label: 'Otomatis (Datang/Pulang)' },
                    { id: 'datang' as const, label: 'Absen Datang' },
                    { id: 'pulang' as const, label: 'Absen Pulang' }
                  ].map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setActionMode(m.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                        actionMode === m.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <QrCode className="w-4 h-4 text-cyan-700 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={scanInput}
                    onChange={e => setScanInput(e.target.value)}
                    placeholder="Scan USB QR / tempel URL (?pg=GR-... / ?ps=S9-...) atau ketik Kode / NIP / NISN..."
                    className="w-full pl-9 pr-3 py-2.5 text-xs font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-cyan-600"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  Catat Presensi + GPS
                </button>
              </form>

              {/* Quick Tap Attendance */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={quickSearch}
                      onChange={e => setQuickSearch(e.target.value)}
                      placeholder="Pilih cepat Guru, KS, Tendik, atau Siswa untuk tap hadir..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-cyan-600 focus:bg-white"
                    />
                  </div>
                  <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
                    {[
                      { id: 'all' as const, label: 'Semua' },
                      { id: 'gtk' as const, label: 'Guru/KS/Tendik' },
                      { id: 'siswa' as const, label: 'Siswa' }
                    ].map(f => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setQuickGroupFilter(f.id)}
                        className={`px-2 py-1 rounded-md cursor-pointer ${
                          quickGroupFilter === f.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-0.5">
                  {quickFilteredPeople.map(p => (
                    <div
                      key={`${p.groupType}-${p.personId}`}
                      className="flex items-center justify-between gap-2 p-2 rounded-xl border border-slate-200 hover:border-cyan-300 bg-slate-50/50"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.2 rounded text-[9.5px] font-extrabold uppercase shrink-0 ${
                              p.entityType === 'kepala_sekolah'
                                ? 'bg-amber-100 text-amber-900'
                                : p.entityType === 'guru'
                                  ? 'bg-blue-100 text-blue-800'
                                  : p.entityType === 'tendik'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-indigo-100 text-indigo-800'
                            }`}
                          >
                            {p.roleLabel}
                          </span>
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {p.nama}
                          </span>
                        </div>
                        <div className="text-[10.5px] font-mono text-slate-500 truncate mt-0.5">
                          {p.kodePenyandingan} · {p.jabatanAtauKelas}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void executeCheckIn(p, 'datang', 'Tap Kartu + GPS')}
                          className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          title="Catat Datang"
                        >
                          <LogIn className="w-3 h-3" />
                          <span>Datang</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void executeCheckIn(p, 'pulang', 'Tap Kartu + GPS')}
                          className="px-2 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          title="Catat Pulang"
                        >
                          <LogOut className="w-3 h-3" />
                          <span>Pulang</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Live Realtime Feed */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-xs font-extrabold text-slate-900">
                    Arus Log Presensi Realtime ({todayLogs.length} hari ini)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSubTab('logs')}
                  className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                >
                  Lihat Semua Log &rarr;
                </button>
              </div>

              <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
                {todayLogs.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">
                    Belum ada scan presensi hari ini ({clock.tanggal}). Pindai QR Kartu Digital atau klik Datang/Pulang di atas.
                  </div>
                ) : (
                  todayLogs.slice(0, 20).map(row => (
                    <div
                      key={row.logId}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9.5px] font-extrabold uppercase ${
                              row.entityType === 'kepala_sekolah'
                                ? 'bg-amber-100 text-amber-900'
                                : row.entityType === 'guru'
                                  ? 'bg-blue-100 text-blue-800'
                                  : row.entityType === 'tendik'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-indigo-100 text-indigo-800'
                            }`}
                          >
                            {row.entityType === 'kepala_sekolah' ? 'Kepala Sekolah' : row.entityType}
                          </span>
                          <span className="text-xs font-bold text-slate-900">{row.nama}</span>
                          <span className="text-[10.5px] font-mono text-slate-500">
                            {row.kodePenyandingan}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                          <span>{row.jabatanAtauKelas}</span>
                          <span>•</span>
                          <span
                            className={`font-semibold ${
                              row.inGeofence ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {row.geofenceLabel}
                          </span>
                          <span>•</span>
                          <span>{row.metode}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 text-right font-mono text-xs">
                        {row.jamMasukWib && (
                          <div className="bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                            <div className="text-[9.5px] font-sans font-bold text-emerald-700 uppercase">
                              Datang · {row.statusMasuk}
                            </div>
                            <div className="font-bold text-emerald-950 tabular-nums">
                              {row.jamMasukWib}
                            </div>
                          </div>
                        )}
                        {row.jamPulangWib && (
                          <div className="bg-cyan-50 border border-cyan-200 px-2.5 py-1 rounded-lg">
                            <div className="text-[9.5px] font-sans font-bold text-cyan-700 uppercase">
                              Pulang · {row.statusPulang}
                            </div>
                            <div className="font-bold text-cyan-950 tabular-nums">
                              {row.jamPulangWib}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: KONEKSI KARTU DIGITAL (QR PENYANDINGAN) */}
      {subTab === 'kartu_bridge' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setBridgeGroup('gtk')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    bridgeGroup === 'gtk'
                      ? 'bg-white text-blue-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Kartu Digital Guru, KS &amp; Tendik
                </button>
                <button
                  type="button"
                  onClick={() => setBridgeGroup('siswa')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    bridgeGroup === 'siswa'
                      ? 'bg-white text-emerald-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Kartu Digital Siswa (Pelajar)
                </button>
              </div>

              <div className="relative min-w-[230px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={bridgeQuery}
                  onChange={e => setBridgeQuery(e.target.value)}
                  placeholder="Cari nama / kode penyandingan / NIP / NISN..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            {onNavigateTab && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateTab('kartu-gtk')}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Buka Cetak Kartu GTK/KS</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('kartu-pelajar')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <IdCard className="w-3.5 h-3.5" />
                  <span>Buka Cetak Kartu Siswa</span>
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {bridgePeople.map(p => {
              const portalUrl = getPortalUrlForPerson(p);
              const isCopied = copiedCode === p.kodePenyandingan;
              return (
                <div
                  key={`${p.groupType}-${p.personId}`}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex gap-3.5 items-center justify-between"
                >
                  <div className="p-2 bg-slate-50 border border-slate-200 rounded-xl shrink-0">
                    <ExamCardBarcode
                      value={portalUrl}
                      mode="qr_link"
                      size={76}
                      bare
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div>
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[9.5px] font-extrabold uppercase ${
                          p.entityType === 'kepala_sekolah'
                            ? 'bg-amber-100 text-amber-900'
                            : p.entityType === 'guru'
                              ? 'bg-blue-100 text-blue-800'
                              : p.entityType === 'tendik'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-indigo-100 text-indigo-800'
                        }`}
                      >
                        {p.roleLabel}
                      </span>
                      <div className="text-xs font-bold text-slate-900 truncate mt-1">
                        {p.nama}
                      </div>
                      <div className="text-[10.5px] text-slate-500 truncate">
                        {p.jabatanAtauKelas}
                      </div>
                      <div className="text-[10.5px] font-mono font-bold text-cyan-800 truncate">
                        Kode: {p.kodePenyandingan}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => void executeCheckIn(p, 'datang', 'QR Kartu Digital + GPS')}
                        className="px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                      >
                        Datang
                      </button>
                      <button
                        type="button"
                        onClick={() => void executeCheckIn(p, 'pulang', 'QR Kartu Digital + GPS')}
                        className="px-2 py-1 rounded-md bg-cyan-600 hover:bg-cyan-700 text-white text-[10px] font-bold cursor-pointer"
                      >
                        Pulang
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(portalUrl);
                          setCopiedCode(p.kodePenyandingan);
                          window.setTimeout(() => setCopiedCode(''), 1800);
                        }}
                        className="px-2 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {isCopied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{isCopied ? 'Tersalin' : 'Salin Link'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: FULL GEOLOCATION LOGS TABLE */}
      {subTab === 'logs' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={filterTanggal}
                onChange={e => setFilterTanggal(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono text-xs"
              />
              <select
                value={filterKategori}
                onChange={e => setFilterKategori(e.target.value as any)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold"
              >
                <option value="semua">Semua Kategori</option>
                <option value="kepala_sekolah">Kepala Sekolah</option>
                <option value="guru">Guru</option>
                <option value="tendik">Tendik</option>
                <option value="siswa">Siswa</option>
              </select>
              <select
                value={filterZona}
                onChange={e => setFilterZona(e.target.value as any)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold"
              >
                <option value="semua">Semua Zona GPS</option>
                <option value="dalam">Dalam Radius SMAN 9</option>
                <option value="luar">Luar Radius / Tanpa GPS</option>
              </select>
              {filterTanggal && (
                <button
                  type="button"
                  onClick={() => setFilterTanggal('')}
                  className="text-blue-700 hover:underline font-semibold cursor-pointer"
                >
                  Semua Tanggal
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={filteredLogsTable.length === 0}
                onClick={() =>
                  exportRealtimeGeoPresensiExcel(filteredLogsTable, profile.namaSekolah, {
                    holidays,
                    referenceDateIso: activeHolidayRefDate
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Ekspor Excel</span>
              </button>

              {filteredLogsTable.length > 0 && !clearConfirm && (
                <button
                  type="button"
                  onClick={() => setClearConfirm(true)}
                  className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Bersihkan</span>
                </button>
              )}

              {clearConfirm && (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      void clearRealtimeLogsByDate(filterTanggal || undefined);
                      setClearConfirm(false);
                      setFeedback({
                        type: 'info',
                        text: filterTanggal
                          ? `Log presensi tanggal ${filterTanggal} telah dibersihkan.`
                          : 'Seluruh log presensi realtime telah dibersihkan.'
                      });
                    }}
                    className="px-2.5 py-1 rounded bg-rose-700 text-white font-bold cursor-pointer"
                  >
                    Ya, Hapus
                  </button>
                  <button
                    type="button"
                    onClick={() => setClearConfirm(false)}
                    className="px-2.5 py-1 rounded border border-slate-300 bg-white font-semibold cursor-pointer"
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
                  <th className="py-2.5 px-3">Tanggal</th>
                  <th className="py-2.5 px-3">Nama &amp; Kategori</th>
                  <th className="py-2.5 px-3">Kode / ID</th>
                  <th className="py-2.5 px-3">Datang (WIB)</th>
                  <th className="py-2.5 px-3">Pulang (WIB)</th>
                  <th className="py-2.5 px-3">Geolocation SMAN 9</th>
                  <th className="py-2.5 px-3">Metode</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogsTable.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-400">
                      Belum ada rekaman presensi realtime yang sesuai filter saat ini.
                    </td>
                  </tr>
                ) : (
                  filteredLogsTable.map((row, idx) => (
                    <tr key={row.logId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 text-center font-mono text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                        {row.tanggal}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900">{row.nama}</div>
                        <div className="text-[10.5px] text-slate-500">
                          {row.entityType === 'kepala_sekolah' ? 'Kepala Sekolah' : row.entityType.toUpperCase()} · {row.jabatanAtauKelas}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                        <div>{row.kodePenyandingan}</div>
                        <div className="text-[10px] text-slate-400">{row.identitas}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono whitespace-nowrap">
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
                      <td className="py-2.5 px-3 font-mono whitespace-nowrap">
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
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            row.inGeofence
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {row.geofenceLabel}
                        </span>
                        {row.latitude != null && row.longitude != null && (
                          <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                            {row.latitude}, {row.longitude}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{row.metode}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
