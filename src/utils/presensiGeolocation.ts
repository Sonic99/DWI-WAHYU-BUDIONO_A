import * as XLSX from 'xlsx';
import { Guru, PresensiHolidayItem, SchoolProfile, Siswa, Tendik } from '../types';
import {
  getCurrentWibDateAndTime,
  getGtkPairingCode,
  getStudentPairingCode
} from './kartuPelajarBridge';
import {
  getDayOfWeekFromIso,
  getHolidayTypeLabel,
  getMonthHolidayStats,
  NAMA_BULAN_ID,
  NAMA_HARI_SINGKAT
} from './presensiBkd';

export type RealtimeEntityType = 'guru' | 'kepala_sekolah' | 'tendik' | 'siswa';
export type RealtimeGroupType = 'gtk' | 'siswa';
export type RealtimeActionType = 'datang' | 'pulang';

export interface PresensiGeofenceConfig {
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  enforceGeofence: boolean;
  jamMasukBatas: string;
  jamPulangBatas: string;
  schoolLabel: string;
  updatedAt?: string;
}

export interface GeoFixResult {
  ok: boolean;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  distanceMeters: number | null;
  inGeofence: boolean;
  compassLabel: string;
  capturedAtIso: string;
  errorMessage?: string;
}

export interface RealtimePresensiLogEntry {
  id: string;
  logId: string;
  entityType: RealtimeEntityType;
  groupType: RealtimeGroupType;
  personId: string;
  nama: string;
  identitas: string;
  jabatanAtauKelas: string;
  kodePenyandingan: string;
  tanggal: string; // YYYY-MM-DD (WIB)
  jamMasukWib?: string;
  jamPulangWib?: string;
  statusMasuk?: 'Hadir' | 'Terlambat';
  statusPulang?: 'Tepat Waktu' | 'Pulang Awal';
  lastActionType: RealtimeActionType;
  metode: string;
  latitude?: number | null;
  longitude?: number | null;
  accuracyMeters?: number | null;
  distanceMeters?: number | null;
  inGeofence: boolean;
  geofenceLabel: string;
  deviceLabel: string;
  timestampMs: number;
  createdAtIso: string;
  updatedAtIso: string;
  isCleared?: boolean;
}

export interface MatchedDigitalCardPerson {
  entityType: RealtimeEntityType;
  groupType: RealtimeGroupType;
  personId: string;
  nama: string;
  identitas: string;
  jabatanAtauKelas: string;
  kodePenyandingan: string;
  fotoUrl?: string;
  roleLabel: 'Kepala Sekolah' | 'Guru' | 'Tendik' | 'Siswa';
  rawUrlMatched: boolean;
}

/**
 * Titik Pusat Resmi SMA Negeri 9 Surabaya
 * Jl. Wijaya Kusuma No. 48, Ketabang, Kec. Genteng, Kota Surabaya, Jawa Timur
 */
export const SMAN9_SURABAYA_COORDS = {
  latitude: -7.2575,
  longitude: 112.7502,
  defaultRadiusMeters: 300,
  addressLabel: 'SMA Negeri 9 Surabaya (Jl. Wijaya Kusuma No. 48, Genteng)'
} as const;

export const DEFAULT_PRESENSI_GEOFENCE_CONFIG: PresensiGeofenceConfig = {
  centerLat: SMAN9_SURABAYA_COORDS.latitude,
  centerLng: SMAN9_SURABAYA_COORDS.longitude,
  radiusMeters: SMAN9_SURABAYA_COORDS.defaultRadiusMeters,
  enforceGeofence: true,
  jamMasukBatas: '07:00',
  jamPulangBatas: '15:30',
  schoolLabel: SMAN9_SURABAYA_COORDS.addressLabel
};

const STORAGE_GEO_CONFIG_KEY = 'sip_tu_presensi_geofence_cfg_v1';

export function loadStoredGeofenceConfig(): PresensiGeofenceConfig {
  if (typeof window === 'undefined') return DEFAULT_PRESENSI_GEOFENCE_CONFIG;
  try {
    const raw = window.localStorage.getItem(STORAGE_GEO_CONFIG_KEY);
    if (!raw) return DEFAULT_PRESENSI_GEOFENCE_CONFIG;
    const parsed = JSON.parse(raw);
    const merged: PresensiGeofenceConfig = {
      ...DEFAULT_PRESENSI_GEOFENCE_CONFIG,
      ...(parsed && typeof parsed === 'object' ? parsed : {})
    };
    if (merged.radiusMeters === 150 && !merged.updatedAt) {
      merged.radiusMeters = SMAN9_SURABAYA_COORDS.defaultRadiusMeters;
    }
    return merged;
  } catch {
    return DEFAULT_PRESENSI_GEOFENCE_CONFIG;
  }
}

export function saveStoredGeofenceConfig(cfg: PresensiGeofenceConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      STORAGE_GEO_CONFIG_KEY,
      JSON.stringify({ ...cfg, updatedAt: new Date().toISOString() })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function calculateHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function computeCompassBearingLabel(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number
): string {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const y = Math.sin(toRad(toLng - fromLng)) * Math.cos(toRad(toLat));
  const x =
    Math.cos(toRad(fromLat)) * Math.sin(toRad(toLat)) -
    Math.sin(toRad(fromLat)) *
      Math.cos(toRad(toLat)) *
      Math.cos(toRad(toLng - fromLng));
  const brng = (toDeg(Math.atan2(y, x)) + 360) % 360;
  const dirs = ['Utara', 'Timur Laut', 'Timur', 'Tenggara', 'Selatan', 'Barat Daya', 'Barat', 'Barat Laut'];
  return dirs[Math.round(brng / 45) % 8];
}

export function evaluateGeoPosition(
  lat: number,
  lng: number,
  accuracyMeters: number | null,
  config: PresensiGeofenceConfig
): GeoFixResult {
  const dist = calculateHaversineDistanceMeters(lat, lng, config.centerLat, config.centerLng);
  const effectiveRadius = Math.max(25, Number(config.radiusMeters) || 300);
  const inZone = dist <= effectiveRadius;
  const compass = computeCompassBearingLabel(config.centerLat, config.centerLng, lat, lng);
  return {
    ok: true,
    latitude: Number(lat.toFixed(6)),
    longitude: Number(lng.toFixed(6)),
    accuracyMeters: accuracyMeters != null ? Math.round(accuracyMeters) : null,
    distanceMeters: dist,
    inGeofence: inZone,
    compassLabel: dist <= 15 ? 'Pusat Kampus SMAN 9' : `${dist} m ke arah ${compass}`,
    capturedAtIso: new Date().toISOString()
  };
}

export function acquireCurrentGeoFix(config: PresensiGeofenceConfig): Promise<GeoFixResult> {
  return new Promise(resolve => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({
        ok: false,
        latitude: null,
        longitude: null,
        accuracyMeters: null,
        distanceMeters: null,
        inGeofence: false,
        compassLabel: 'GPS Tidak Tersedia',
        capturedAtIso: new Date().toISOString(),
        errorMessage: 'Peramban tidak mendukung Geolocation GPS.'
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      pos => {
        resolve(
          evaluateGeoPosition(
            pos.coords.latitude,
            pos.coords.longitude,
            pos.coords.accuracy ?? null,
            config
          )
        );
      },
      err => {
        let msg = 'Gagal membaca titik lokasi GPS perangkat.';
        if (err.code === err.PERMISSION_DENIED) {
          msg = 'Izin akses lokasi (GPS) ditolak oleh peramban. Aktifkan izin lokasi untuk verifikasi area SMAN 9 Surabaya.';
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          msg = 'Sinyal GPS/Lokasi tidak tersedia. Pastikan GPS perangkat aktif.';
        } else if (err.code === err.TIMEOUT) {
          msg = 'Waktu pembacaan sinyal GPS habis. Coba muat ulang titik lokasi.';
        }
        resolve({
          ok: false,
          latitude: null,
          longitude: null,
          accuracyMeters: null,
          distanceMeters: null,
          inGeofence: false,
          compassLabel: 'Lokasi Belum Terdeteksi',
          capturedAtIso: new Date().toISOString(),
          errorMessage: msg
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 8000
      }
    );
  });
}

const isKsMember = (g: Guru, profile: SchoolProfile): boolean => {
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

export function parseDigitalCardQrInput(
  rawInput: string,
  opts: {
    profile: SchoolProfile;
    guruList: Guru[];
    tendikList: Tendik[];
    siswaList: Siswa[];
    qrisPrefixKode?: string;
  }
): MatchedDigitalCardPerson | null {
  const raw = (rawInput || '').trim();
  if (!raw) return null;

  let paramId = '';
  let paramNip = '';
  let paramNisn = '';
  let paramPs = '';
  let paramPg = '';
  let paramPortal = '';
  let paramKode = '';

  const isUrl =
    raw.startsWith('http://') ||
    raw.startsWith('https://') ||
    raw.includes('?ps=') ||
    raw.includes('?pg=') ||
    raw.includes('portal=presensi');

  if (isUrl) {
    try {
      const normalized = raw.startsWith('http') ? raw : `https://s.id/sipsman9${raw.startsWith('/') ? '' : '/'}${raw}`;
      const url = new URL(normalized);
      paramId = url.searchParams.get('id') || '';
      paramNip = url.searchParams.get('nip') || '';
      paramNisn = url.searchParams.get('nisn') || '';
      paramPs = url.searchParams.get('ps') || '';
      paramPg = url.searchParams.get('pg') || '';
      paramPortal = (url.searchParams.get('portal') || '').toLowerCase();
      paramKode = url.searchParams.get('kode') || '';
    } catch {
      // ignore URL parse error and fall back to token scan
    }
  }

  const qUpper = raw.toUpperCase();
  const gtkCandidates: MatchedDigitalCardPerson[] = [];
  let hasKs = false;

  (opts.guruList || []).forEach(g => {
    const ks = isKsMember(g, opts.profile);
    if (ks) hasKs = true;
    const roleLabel: 'Kepala Sekolah' | 'Guru' = ks ? 'Kepala Sekolah' : 'Guru';
    const fullName = g.gelar ? `${g.nama}, ${g.gelar}` : g.nama;
    const nipClean = (g.nip || '').trim() || '-';
    gtkCandidates.push({
      entityType: ks ? 'kepala_sekolah' : 'guru',
      groupType: 'gtk',
      personId: g.id,
      nama: fullName,
      identitas: nipClean,
      jabatanAtauKelas: ks ? 'Kepala Sekolah' : g.mataPelajaran || g.jabatan || 'Guru Mapel',
      kodePenyandingan: getGtkPairingCode(g.id, nipClean, roleLabel),
      fotoUrl: g.fotoUrl,
      roleLabel,
      rawUrlMatched: isUrl
    });
  });

  if (!hasKs && opts.profile.kepalaSekolah) {
    const nipKs = (opts.profile.nipKepalaSekolah || '').trim() || '-';
    gtkCandidates.unshift({
      entityType: 'kepala_sekolah',
      groupType: 'gtk',
      personId: 'kepsek_profile',
      nama: opts.profile.kepalaSekolah,
      identitas: nipKs,
      jabatanAtauKelas: 'Kepala Sekolah',
      kodePenyandingan: getGtkPairingCode('kepsek_profile', nipKs, 'Kepala Sekolah'),
      roleLabel: 'Kepala Sekolah',
      rawUrlMatched: isUrl
    });
  }

  (opts.tendikList || []).forEach(t => {
    const fullName = t.gelar ? `${t.nama}, ${t.gelar}` : t.nama;
    const nipClean = (t.nip || '').trim() || '-';
    gtkCandidates.push({
      entityType: 'tendik',
      groupType: 'gtk',
      personId: t.id,
      nama: fullName,
      identitas: nipClean,
      jabatanAtauKelas: t.jabatan || t.jenisPtk || 'Tenaga Kependidikan',
      kodePenyandingan: getGtkPairingCode(t.id, nipClean, 'Tendik'),
      fotoUrl: t.fotoUrl,
      roleLabel: 'Tendik',
      rawUrlMatched: isUrl
    });
  });

  const prefix = opts.qrisPrefixKode || 'S9';
  const siswaCandidates: MatchedDigitalCardPerson[] = (opts.siswaList || []).map(s => ({
    entityType: 'siswa',
    groupType: 'siswa',
    personId: s.id,
    nama: s.nama || 'Siswa',
    identitas: (s.nisn || s.nipd || s.nis || '-').trim(),
    jabatanAtauKelas: s.rombelSaatIni || s.kelas || 'Siswa',
    kodePenyandingan: getStudentPairingCode(s, prefix),
    fotoUrl: s.fotoUrl,
    roleLabel: 'Siswa',
    rawUrlMatched: isUrl
  }));

  // Priority 1: Explicit ?pg= or portal=presensi-gtk
  if (paramPg || paramPortal === 'presensi-gtk') {
    const pgUpper = (paramPg || paramKode).toUpperCase();
    const matched =
      gtkCandidates.find(c => paramId && c.personId === paramId) ||
      gtkCandidates.find(c => paramNip && c.identitas !== '-' && c.identitas === paramNip) ||
      gtkCandidates.find(c => pgUpper && c.kodePenyandingan.toUpperCase() === pgUpper);
    if (matched) return matched;
  }

  // Priority 2: Explicit ?ps= or portal=presensi-siswa
  if (paramPs || paramPortal === 'presensi-siswa') {
    const psUpper = (paramPs || paramKode).toUpperCase();
    const matched =
      siswaCandidates.find(c => paramId && c.personId === paramId) ||
      siswaCandidates.find(c => paramNisn && c.identitas === paramNisn) ||
      siswaCandidates.find(c => psUpper && c.kodePenyandingan.toUpperCase() === psUpper);
    if (matched) return matched;
  }

  // Priority 3: QRIS Pipe Token (QRIS-KARTU|S9-... or QRIS-GTK|GR-...)
  if (qUpper.startsWith('QRIS-GTK|') || qUpper.startsWith('QRIS-KARTU|')) {
    const tokens = raw.split('|');
    const tokenKode = (tokens[1] || '').trim().toUpperCase();
    if (tokenKode) {
      const mGtk = gtkCandidates.find(c => c.kodePenyandingan.toUpperCase() === tokenKode);
      if (mGtk) return mGtk;
      const mSw = siswaCandidates.find(c => c.kodePenyandingan.toUpperCase() === tokenKode);
      if (mSw) return mSw;
    }
  }

  // Priority 4: Direct Pairing Code / NIP / NISN / Exact ID / Unique Name
  const directGtk =
    gtkCandidates.find(c => c.kodePenyandingan.toUpperCase() === qUpper) ||
    gtkCandidates.find(c => c.identitas !== '-' && c.identitas.toUpperCase() === qUpper) ||
    gtkCandidates.find(c => c.personId.toUpperCase() === qUpper);
  if (directGtk) return directGtk;

  const directSiswa =
    siswaCandidates.find(c => c.kodePenyandingan.toUpperCase() === qUpper) ||
    siswaCandidates.find(c => c.identitas !== '-' && c.identitas.toUpperCase() === qUpper) ||
    siswaCandidates.find(c => c.personId.toUpperCase() === qUpper);
  if (directSiswa) return directSiswa;

  // Name fallback (require >= 3 chars)
  if (qUpper.length >= 3) {
    const byNameGtk = gtkCandidates.find(c => c.nama.toUpperCase().includes(qUpper));
    if (byNameGtk) return byNameGtk;
    const byNameSw = siswaCandidates.find(c => c.nama.toUpperCase().includes(qUpper));
    if (byNameSw) return byNameSw;
  }

  return null;
}

export function buildSafeDailyLogId(groupType: RealtimeGroupType, personId: string, tanggal: string): string {
  const cleanDate = (tanggal || '').replace(/[^0-9]/g, '');
  const cleanPerson = (personId || 'person')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 72);
  return `geo_${groupType}_${cleanDate}_${cleanPerson}`;
}

export function getShortDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'Perangkat Android (GPS)';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'Perangkat iOS (GPS)';
  if (/Windows/i.test(ua)) return 'PC Windows';
  if (/Macintosh/i.test(ua)) return 'Mac Desktop';
  return 'Peramban Web';
}

export function exportRealtimeGeoPresensiExcel(
  logs: RealtimePresensiLogEntry[],
  schoolName: string,
  holidayOpts?: {
    holidays: PresensiHolidayItem[];
    referenceDateIso?: string;
  }
): void {
  const refIso = (holidayOpts?.referenceDateIso || logs[0]?.tanggal || getCurrentWibDateAndTime().tanggal).slice(0, 10);
  const refYear = Number(refIso.slice(0, 4)) || 2026;
  const refMonth = Number(refIso.slice(5, 7)) || 12;
  const holidayList = holidayOpts?.holidays || [];
  const monthStats = getMonthHolidayStats(holidayList, refYear, refMonth);
  const holidayByDate = new Map(holidayList.map(h => [h.date, h]));

  const rows = logs.map((l, idx) => {
    const hol = holidayByDate.get(l.tanggal);
    return {
      No: idx + 1,
      Tanggal: l.tanggal,
      'Status Hari': hol ? `${getHolidayTypeLabel(hol.type)} (${hol.name})` : 'Hari Kerja',
      Kategori:
        l.entityType === 'kepala_sekolah'
          ? 'Kepala Sekolah'
          : l.entityType === 'guru'
            ? 'Guru'
            : l.entityType === 'tendik'
              ? 'Tendik'
              : 'Siswa',
      Nama: l.nama,
      'NIP / NISN': l.identitas || '-',
      'Jabatan / Kelas': l.jabatanAtauKelas,
      'Kode Kartu Digital': l.kodePenyandingan,
      'Datang (WIB)': l.jamMasukWib || '-',
      'Status Datang': l.statusMasuk || '-',
      'Pulang (WIB)': l.jamPulangWib || '-',
      'Status Pulang': l.statusPulang || '-',
      'Status Zona GPS': l.inGeofence ? 'Dalam Zona SMAN 9' : 'Luar Zona',
      'Jarak dari SMAN 9 (m)': l.distanceMeters != null ? l.distanceMeters : '-',
      'Koordinat GPS':
        l.latitude != null && l.longitude != null
          ? `${l.latitude}, ${l.longitude}`
          : 'Tanpa GPS',
      'Akurasi (m)': l.accuracyMeters != null ? l.accuracyMeters : '-',
      Metode: l.metode
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 30 },
    { wch: 15 },
    { wch: 28 },
    { wch: 20 },
    { wch: 22 },
    { wch: 16 },
    { wch: 12 },
    { wch: 13 },
    { wch: 12 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
    { wch: 22 },
    { wch: 12 },
    { wch: 22 }
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Presensi Realtime Geo');

  const liburRows = [
    {
      Kategori: 'Ringkasan Bulan Berjalan',
      Tanggal: `${NAMA_BULAN_ID[refMonth - 1] || refMonth} ${refYear}`,
      Hari: '-',
      Keterangan: `Total Hari: ${monthStats.totalHariBulan} | Akhir Pekan: ${monthStats.akhirPekan} | Libur Nasional: ${monthStats.liburNasional} | Cuti Bersama: ${monthStats.cutiBersama} | Libur Institusional: ${monthStats.liburInstitusional} | Hari Kerja Efektif: ${monthStats.hariKerjaEfektif}`
    },
    ...monthStats.items.map(h => {
      const dow = getDayOfWeekFromIso(h.date);
      const isWeekend = dow === 0 || dow === 6;
      return {
        Kategori: getHolidayTypeLabel(h.type),
        Tanggal: h.date,
        Hari: NAMA_HARI_SINGKAT[dow] || '-',
        Keterangan: `${h.name}${isWeekend ? ' (Bertepatan Akhir Pekan)' : ' (Memotong Hari Kerja Efektif)'}`
      };
    })
  ];
  const wsLibur = XLSX.utils.json_to_sheet(liburRows);
  wsLibur['!cols'] = [{ wch: 26 }, { wch: 18 }, { wch: 8 }, { wch: 68 }];
  XLSX.utils.book_append_sheet(wb, wsLibur, 'Libur & Hari Efektif');

  const today = getCurrentWibDateAndTime().tanggal;
  const safeName = (schoolName || 'SMAN9_Surabaya').replace(/[^a-zA-Z0-9]+/g, '_');
  XLSX.writeFile(wb, `Presensi_Realtime_Geo_${safeName}_${today}.xlsx`);
}
