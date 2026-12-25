import * as XLSX from 'xlsx';
import { PresensiHolidayItem, Siswa } from '../types';
import {
  getDayOfWeekFromIso,
  getHolidayTypeLabel,
  getMonthHolidayStats,
  NAMA_BULAN_ID,
  NAMA_HARI_SINGKAT
} from './presensiBkd';

export type CardBarcodePurpose = 'dual' | 'presensi_link' | 'qris_payment';
export type PresensiBarcodeMode = 'qr_link' | 'barcode_1d';
export type QrisPayloadMode = 'emvco_payload' | 'merchant_pairing' | 'uploaded_image';

export interface KartuPelajarIntegrationSettings {
  cardBarcodePurpose: CardBarcodePurpose;
  presensiBarcodeMode: PresensiBarcodeMode;
  presensiBaseUrl: string;
  presensiJamMasukBatas: string; // HH:mm WIB
  presensiLinkTemplate: string;
  qrisEnabled: boolean;
  qrisMode: QrisPayloadMode;
  qrisMerchantName: string;
  qrisNmid: string;
  qrisMerchantCity: string;
  qrisBasePayload: string;
  qrisPaymentLinkTemplate: string;
  qrisUploadedImageUrl: string;
  qrisDailyLimit: number;
  qrisPrefixKode: string;
  qrisPeruntukan: string;
  updatedAt: string;
}

export interface PresensiSiswaQrRecord {
  id: string;
  siswaId: string;
  nama: string;
  nisn: string;
  nipd: string;
  kelas: string;
  kodePenyandingan: string;
  tanggal: string; // YYYY-MM-DD (WIB)
  jamMasukWib: string; // HH:mm:ss
  status: 'Hadir' | 'Terlambat';
  metode: 'Scan QR Kartu' | 'Input Barcode' | 'Link Portal';
  catatan?: string;
  createdAt: string;
}

export interface QrisParsedMeta {
  validFormat: boolean;
  crcValid: boolean;
  merchantName: string;
  merchantCity: string;
  acquirerDomain: string;
  nmidHint: string;
  declaredCrc: string;
  computedCrc: string;
  error?: string;
}

const STORAGE_SETTINGS_KEY = 'sip_tu_kartu_pelajar_bridge_v1';
const STORAGE_LOGS_KEY = 'sip_tu_presensi_siswa_qr_logs_v1';

const LEGACY_PRESENSI_TEMPLATE =
  '{origin}?portal=presensi-siswa&nisn={nisn}&id={id}&kelas={kelas}&kode={kode}';
export const SHORT_PRESENSI_TEMPLATE = '{origin}/?ps={kode}';

export const DEFAULT_KARTU_PELAJAR_SETTINGS: KartuPelajarIntegrationSettings = {
  cardBarcodePurpose: 'dual',
  presensiBarcodeMode: 'qr_link',
  presensiBaseUrl: '',
  presensiJamMasukBatas: '07:00',
  presensiLinkTemplate: SHORT_PRESENSI_TEMPLATE,
  qrisEnabled: true,
  qrisMode: 'emvco_payload',
  qrisMerchantName: '',
  qrisNmid: '',
  qrisMerchantCity: 'Surabaya',
  qrisBasePayload: '',
  qrisPaymentLinkTemplate: '',
  qrisUploadedImageUrl: '',
  qrisDailyLimit: 50000,
  qrisPrefixKode: 'S9',
  qrisPeruntukan: 'Kantin, Koperasi & Layanan Sekolah',
  updatedAt: ''
};

export const getShortOrigin = (settings: KartuPelajarIntegrationSettings): string => {
  const raw =
    settings.presensiBaseUrl.trim() ||
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://s.id/sipsman9');
  return raw
    .split('?')[0]
    .split('#')[0]
    .replace(/\/index\.html$/i, '')
    .replace(/\/+$/, '');
};

export const getStoredKartuPelajarSettings = (): KartuPelajarIntegrationSettings => {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return DEFAULT_KARTU_PELAJAR_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<KartuPelajarIntegrationSettings>;
    const merged: KartuPelajarIntegrationSettings = {
      ...DEFAULT_KARTU_PELAJAR_SETTINGS,
      ...parsed
    };
    if (merged.presensiLinkTemplate.trim() === LEGACY_PRESENSI_TEMPLATE) {
      merged.presensiLinkTemplate = SHORT_PRESENSI_TEMPLATE;
    }
    return merged;
  } catch {
    return DEFAULT_KARTU_PELAJAR_SETTINGS;
  }
};

export const saveStoredKartuPelajarSettings = (
  settings: KartuPelajarIntegrationSettings
): void => {
  try {
    const stamped: KartuPelajarIntegrationSettings = {
      ...settings,
      updatedAt: new Date().toISOString()
    };
    localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(stamped));
  } catch {
    // ignore storage quota errors
  }
};

export const getStoredPresensiSiswaQrLogs = (): PresensiSiswaQrRecord[] => {
  try {
    const raw = localStorage.getItem(STORAGE_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveStoredPresensiSiswaQrLogs = (logs: PresensiSiswaQrRecord[]): void => {
  try {
    localStorage.setItem(STORAGE_LOGS_KEY, JSON.stringify(logs));
  } catch {
    // ignore storage quota errors
  }
};

export const getCurrentWibDateAndTime = (date = new Date()): {
  tanggal: string;
  jamWib: string;
  hhmm: string;
} => {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
  const parts = fmt.formatToParts(date);
  const pick = (type: string) => parts.find(p => p.type === type)?.value || '00';
  const y = pick('year');
  const m = pick('month');
  const d = pick('day');
  const hh = pick('hour') === '24' ? '00' : pick('hour');
  const mm = pick('minute');
  const ss = pick('second');
  return {
    tanggal: `${y}-${m}-${d}`,
    jamWib: `${hh}:${mm}:${ss}`,
    hhmm: `${hh}:${mm}`
  };
};

/**
 * Deterministic short pairing code per student, e.g. S9-4821-X1.
 */
export const getStudentPairingCode = (siswa: Siswa, prefix = 'S9'): string => {
  const cleanPrefix = (prefix || 'S9').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'S9';
  const seedStr = `${siswa.id}|${siswa.nisn || ''}|${siswa.nipd || siswa.nis || ''}`;
  let hash = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  const digits = (siswa.nisn || siswa.nipd || siswa.nis || '').replace(/\D/g, '');
  const tail4 = digits.length >= 4 ? digits.slice(-4) : String(hash % 10000).padStart(4, '0');
  const check = (hash % 90 + 10).toString();
  return `${cleanPrefix}-${tail4}-${check}`;
};

/**
 * Builds the scannable attendance check-in URL or 1D barcode identifier for a student.
 */
export const buildStudentPresensiValue = (
  settings: KartuPelajarIntegrationSettings,
  siswa: Siswa
): string => {
  const kode = getStudentPairingCode(siswa, settings.qrisPrefixKode);
  const kelas = siswa.rombelSaatIni || siswa.kelas || '';
  const nis = siswa.nis || siswa.nipd || '';
  const nipd = siswa.nipd || siswa.nis || '';

  if (settings.presensiBarcodeMode === 'barcode_1d') {
    const cleanCode = (siswa.nisn || nipd || kode).toUpperCase().replace(/[^A-Z0-9-]/g, '');
    return cleanCode || kode;
  }

  const origin = getShortOrigin(settings);
  const template =
    settings.presensiLinkTemplate.trim() ||
    DEFAULT_KARTU_PELAJAR_SETTINGS.presensiLinkTemplate;

  return template
    .replace(/\{origin\}/gi, origin)
    .replace(/\{nisn\}/gi, encodeURIComponent(siswa.nisn || ''))
    .replace(/\{nis\}/gi, encodeURIComponent(nis))
    .replace(/\{nipd\}/gi, encodeURIComponent(nipd))
    .replace(/\{id\}/gi, encodeURIComponent(siswa.id || ''))
    .replace(/\{kelas\}/gi, encodeURIComponent(kelas))
    .replace(/\{kode\}/gi, encodeURIComponent(kode))
    .replace(/\{nama\}/gi, encodeURIComponent(siswa.nama || ''));
};

/**
 * Standard EMVCo CRC16-CCITT (polynomial 0x1021, initial value 0xFFFF).
 */
export const computeCrc16Ccitt = (input: string): string => {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i += 1) {
    crc ^= input.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
};

interface TlvEntry {
  tag: string;
  value: string;
}

const parseTopLevelTlv = (raw: string): TlvEntry[] | null => {
  const entries: TlvEntry[] = [];
  let idx = 0;
  while (idx < raw.length) {
    if (idx + 4 > raw.length) return null;
    const tag = raw.slice(idx, idx + 2);
    const lenStr = raw.slice(idx + 2, idx + 4);
    if (!/^\d{2}$/.test(lenStr)) return null;
    const len = Number(lenStr);
    const valStart = idx + 4;
    const valEnd = valStart + len;
    if (valEnd > raw.length) return null;
    entries.push({ tag, value: raw.slice(valStart, valEnd) });
    idx = valEnd;
  }
  return entries;
};

const serializeTlv = (entries: TlvEntry[]): string =>
  entries
    .map(e => `${e.tag}${String(e.value.length).padStart(2, '0')}${e.value}`)
    .join('');

/**
 * Validates and extracts human-readable metadata from an official EMVCo QRIS string.
 */
export const parseQrisMetadata = (rawPayload?: string): QrisParsedMeta => {
  const clean = (rawPayload || '').trim();
  if (!clean) {
    return {
      validFormat: false,
      crcValid: false,
      merchantName: '',
      merchantCity: '',
      acquirerDomain: '',
      nmidHint: '',
      declaredCrc: '',
      computedCrc: ''
    };
  }
  if (!clean.startsWith('000201')) {
    return {
      validFormat: false,
      crcValid: false,
      merchantName: '',
      merchantCity: '',
      acquirerDomain: '',
      nmidHint: '',
      declaredCrc: '',
      computedCrc: '',
      error: 'Payload QRIS resmi harus diawali "000201" (standar EMVCo / BI).'
    };
  }

  const entries = parseTopLevelTlv(clean);
  if (!entries) {
    return {
      validFormat: false,
      crcValid: false,
      merchantName: '',
      merchantCity: '',
      acquirerDomain: '',
      nmidHint: '',
      declaredCrc: '',
      computedCrc: '',
      error: 'Format panjang TLV QRIS tidak valid. Periksa salinan payload dari bank/PJSP.'
    };
  }

  const merchantName = entries.find(e => e.tag === '59')?.value || '';
  const merchantCity = entries.find(e => e.tag === '60')?.value || '';
  const crcIdx = clean.lastIndexOf('6304');
  let declaredCrc = '';
  let computedCrc = '';
  let crcValid = false;
  if (crcIdx >= 0 && clean.length >= crcIdx + 8) {
    declaredCrc = clean.slice(crcIdx + 4, crcIdx + 8).toUpperCase();
    computedCrc = computeCrc16Ccitt(clean.slice(0, crcIdx + 4));
    crcValid = declaredCrc === computedCrc;
  }

  let acquirerDomain = '';
  let nmidHint = '';
  const merchantInfo = entries.find(e => Number(e.tag) >= 26 && Number(e.tag) <= 51);
  if (merchantInfo) {
    const sub = parseTopLevelTlv(merchantInfo.value);
    if (sub) {
      acquirerDomain = sub.find(s => s.tag === '00')?.value || '';
      nmidHint = sub.find(s => s.tag === '02')?.value || sub.find(s => s.tag === '01')?.value || '';
    }
  }

  return {
    validFormat: true,
    crcValid,
    merchantName,
    merchantCity,
    acquirerDomain,
    nmidHint,
    declaredCrc,
    computedCrc
  };
};

/**
 * Generates the student-paired QRIS payload:
 * - If valid EMVCo QRIS base payload is provided, injects Tag 62 (Bill No = NISN, Ref Label = Pairing Code)
 *   and recalculates valid CRC16-CCITT (Tag 63).
 * - If payment link template is provided, formats URL.
 * - Otherwise produces a structured school merchant-pairing token ready for canteen/POS scanners.
 */
export const buildStudentQrisPayload = (
  settings: KartuPelajarIntegrationSettings,
  siswa: Siswa,
  schoolName: string
): {
  payload: string;
  sourceLabel: string;
  isOfficialEmvco: boolean;
  pairingCode: string;
} => {
  const pairingCode = getStudentPairingCode(siswa, settings.qrisPrefixKode);
  const nisnOrNis = (siswa.nisn || siswa.nipd || siswa.nis || pairingCode).replace(/[^A-Za-z0-9]/g, '');
  const kelas = siswa.rombelSaatIni || siswa.kelas || '';

  const rawBase = (settings.qrisBasePayload || '').trim();
  if (settings.qrisMode === 'emvco_payload' && rawBase.startsWith('000201')) {
    const entries = parseTopLevelTlv(rawBase);
    if (entries) {
      const withoutCrc = entries.filter(e => e.tag !== '63');
      const existing62 = withoutCrc.find(e => e.tag === '62');
      const sub62 = existing62 ? parseTopLevelTlv(existing62.value) || [] : [];

      const filteredSub62 = sub62.filter(s => s.tag !== '01' && s.tag !== '05');
      filteredSub62.push({ tag: '01', value: nisnOrNis.slice(0, 25) }); // Bill Number = NISN
      filteredSub62.push({ tag: '05', value: pairingCode.slice(0, 25) }); // Reference Label = Kode Penyandingan
      const serialized62 = serializeTlv(filteredSub62);

      const nextEntries = withoutCrc.filter(e => e.tag !== '62');
      nextEntries.push({ tag: '62', value: serialized62 });

      const bodyWithTag63 = `${serializeTlv(nextEntries)}6304`;
      const crc = computeCrc16Ccitt(bodyWithTag63);
      return {
        payload: `${bodyWithTag63}${crc}`,
        sourceLabel: 'EMVCo QRIS Valid (CRC16)',
        isOfficialEmvco: true,
        pairingCode
      };
    }
  }

  const linkTpl = (settings.qrisPaymentLinkTemplate || '').trim();
  if (linkTpl && settings.qrisMode === 'merchant_pairing') {
    const builtUrl = linkTpl
      .replace(/\{nmid\}/gi, encodeURIComponent(settings.qrisNmid || ''))
      .replace(/\{merchant\}/gi, encodeURIComponent(settings.qrisMerchantName || schoolName))
      .replace(/\{nisn\}/gi, encodeURIComponent(siswa.nisn || ''))
      .replace(/\{nis\}/gi, encodeURIComponent(siswa.nis || siswa.nipd || ''))
      .replace(/\{kode\}/gi, encodeURIComponent(pairingCode))
      .replace(/\{kelas\}/gi, encodeURIComponent(kelas))
      .replace(/\{nama\}/gi, encodeURIComponent(siswa.nama || ''));
    return {
      payload: builtUrl,
      sourceLabel: 'Link Pembayaran / E-Wallet',
      isOfficialEmvco: false,
      pairingCode
    };
  }

  const merchant = (settings.qrisMerchantName || schoolName || 'SEKOLAH').trim();
  const nmid = (settings.qrisNmid || 'BELUM-DISET').trim();
  const payload = `QRIS-KARTU|${pairingCode}|NMID:${nmid}|MERCHANT:${merchant}|NISN:${siswa.nisn || '-'}|NAMA:${siswa.nama}|KELAS:${kelas}|LIMIT:${settings.qrisDailyLimit}`;
  return {
    payload,
    sourceLabel: 'Penyandingan Kantin / POS',
    isOfficialEmvco: false,
    pairingCode
  };
};

export const formatRupiah = (amount: number): string =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(Number.isFinite(amount) ? amount : 0);

const appendHolidaySummarySheet = (
  wb: XLSX.WorkBook,
  holidays: PresensiHolidayItem[] | undefined,
  refIso: string
): void => {
  const safeIso = (refIso || getCurrentWibDateAndTime().tanggal).slice(0, 10);
  const year = Number(safeIso.slice(0, 4)) || 2026;
  const month = Number(safeIso.slice(5, 7)) || 12;
  const stats = getMonthHolidayStats(holidays || [], year, month);
  const rows = [
    {
      Kategori: 'Ringkasan Bulan Berjalan',
      Tanggal: `${NAMA_BULAN_ID[month - 1] || month} ${year}`,
      Hari: '-',
      Keterangan: `Total Hari: ${stats.totalHariBulan} | Akhir Pekan: ${stats.akhirPekan} | Libur Nasional: ${stats.liburNasional} | Cuti Bersama: ${stats.cutiBersama} | Libur Institusional: ${stats.liburInstitusional} | Hari Kerja Efektif: ${stats.hariKerjaEfektif}`
    },
    ...stats.items.map(h => {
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
  const wsLibur = XLSX.utils.json_to_sheet(rows);
  wsLibur['!cols'] = [{ wch: 26 }, { wch: 18 }, { wch: 8 }, { wch: 68 }];
  XLSX.utils.book_append_sheet(wb, wsLibur, 'Libur & Hari Efektif');
};

export const exportPresensiQrLogsExcel = (
  logs: PresensiSiswaQrRecord[],
  schoolName: string,
  holidayOpts?: {
    holidays: PresensiHolidayItem[];
    referenceDateIso?: string;
  }
): void => {
  const holMap = new Map((holidayOpts?.holidays || []).map(h => [h.date, h]));
  const rows = logs.map((item, idx) => {
    const hol = holMap.get(item.tanggal);
    return {
      No: idx + 1,
      Tanggal: item.tanggal,
      'Status Hari': hol ? `${getHolidayTypeLabel(hol.type)} (${hol.name})` : 'Hari Sekolah',
      'Jam Masuk (WIB)': item.jamMasukWib,
      Nama: item.nama,
      NISN: item.nisn || '-',
      NIPD: item.nipd || '-',
      Kelas: item.kelas,
      'Kode Penyandingan': item.kodePenyandingan,
      Status: item.status,
      Metode: item.metode,
      Catatan: item.catatan || '-'
    };
  });
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 13 },
    { wch: 28 },
    { wch: 14 },
    { wch: 28 },
    { wch: 14 },
    { wch: 12 },
    { wch: 10 },
    { wch: 16 },
    { wch: 12 },
    { wch: 16 },
    { wch: 24 }
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Presensi QR Siswa');
  if (holidayOpts) {
    appendHolidaySummarySheet(wb, holidayOpts.holidays, holidayOpts.referenceDateIso || logs[0]?.tanggal || '');
  }
  const today = getCurrentWibDateAndTime().tanggal;
  const safeName = (schoolName || 'Sekolah').replace(/[^a-zA-Z0-9]+/g, '_');
  XLSX.writeFile(wb, `Presensi_QR_Siswa_${safeName}_${today}.xlsx`);
};

// ================= GTK (GURU, TENDIK & KEPALA SEKOLAH) PRESENSI MASUK/PULANG & QRIS =================

export interface PresensiGtkQrRecord {
  id: string;
  gtkId: string;
  nama: string;
  nip: string;
  roleLabel: 'Kepala Sekolah' | 'Guru' | 'Tendik';
  kodePenyandingan: string;
  tanggal: string; // YYYY-MM-DD (WIB)
  jamMasukWib?: string; // HH:mm:ss
  jamPulangWib?: string; // HH:mm:ss
  statusMasuk?: 'Hadir' | 'Terlambat';
  statusPulang?: 'Tepat Waktu' | 'Pulang Awal';
  metode: 'Scan QR Kartu' | 'Input Kode' | 'Link Portal';
  updatedAt: string;
}

const STORAGE_GTK_LOGS_KEY = 'sip_tu_presensi_gtk_qr_logs_v1';

export const getStoredPresensiGtkQrLogs = (): PresensiGtkQrRecord[] => {
  try {
    const raw = localStorage.getItem(STORAGE_GTK_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveStoredPresensiGtkQrLogs = (logs: PresensiGtkQrRecord[]): void => {
  try {
    localStorage.setItem(STORAGE_GTK_LOGS_KEY, JSON.stringify(logs));
  } catch {
    // ignore quota error
  }
};

export const getGtkPairingCode = (
  id: string,
  nip: string,
  roleLabel: 'Kepala Sekolah' | 'Guru' | 'Tendik'
): string => {
  const prefix =
    roleLabel === 'Kepala Sekolah' ? 'KS' : roleLabel === 'Guru' ? 'GR' : 'TD';
  const seed = `${id}|${nip || ''}|${roleLabel}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const digits = (nip || '').replace(/\D/g, '');
  const tail4 = digits.length >= 4 ? digits.slice(-4) : String(hash % 10000).padStart(4, '0');
  const check = ((hash % 90) + 10).toString();
  return `${prefix}-${tail4}-${check}`;
};

export const buildGtkPresensiValue = (
  settings: KartuPelajarIntegrationSettings,
  gtk: {
    id: string;
    nama: string;
    nip: string;
    roleLabel: 'Kepala Sekolah' | 'Guru' | 'Tendik';
  }
): string => {
  const kode = getGtkPairingCode(gtk.id, gtk.nip, gtk.roleLabel);
  const cleanOrigin = getShortOrigin(settings);
  return `${cleanOrigin}/?pg=${encodeURIComponent(kode)}`;
};

export const buildGtkQrisPayload = (
  settings: KartuPelajarIntegrationSettings,
  gtk: {
    id: string;
    nama: string;
    nip: string;
    roleLabel: 'Kepala Sekolah' | 'Guru' | 'Tendik';
  },
  schoolName: string
): {
  payload: string;
  sourceLabel: string;
  isOfficialEmvco: boolean;
  pairingCode: string;
} => {
  const pairingCode = getGtkPairingCode(gtk.id, gtk.nip, gtk.roleLabel);
  const billId = (gtk.nip && gtk.nip !== '-' ? gtk.nip : pairingCode).replace(/[^A-Za-z0-9]/g, '');

  const rawBase = (settings.qrisBasePayload || '').trim();
  if (settings.qrisMode === 'emvco_payload' && rawBase.startsWith('000201')) {
    const entries = parseTopLevelTlv(rawBase);
    if (entries) {
      const withoutCrc = entries.filter(e => e.tag !== '63');
      const existing62 = withoutCrc.find(e => e.tag === '62');
      const sub62 = existing62 ? parseTopLevelTlv(existing62.value) || [] : [];
      const filteredSub62 = sub62.filter(s => s.tag !== '01' && s.tag !== '05');
      filteredSub62.push({ tag: '01', value: billId.slice(0, 25) });
      filteredSub62.push({ tag: '05', value: pairingCode.slice(0, 25) });
      const nextEntries = withoutCrc.filter(e => e.tag !== '62');
      nextEntries.push({ tag: '62', value: serializeTlv(filteredSub62) });
      const bodyWithTag63 = `${serializeTlv(nextEntries)}6304`;
      const crc = computeCrc16Ccitt(bodyWithTag63);
      return {
        payload: `${bodyWithTag63}${crc}`,
        sourceLabel: 'EMVCo QRIS Valid (CRC16)',
        isOfficialEmvco: true,
        pairingCode
      };
    }
  }

  const merchant = (settings.qrisMerchantName || schoolName || 'SEKOLAH').trim();
  const nmid = (settings.qrisNmid || 'BELUM-DISET').trim();
  const payload = `QRIS-GTK|${pairingCode}|ROLE:${gtk.roleLabel}|NMID:${nmid}|MERCHANT:${merchant}|NIP:${gtk.nip || '-'}|NAMA:${gtk.nama}`;
  return {
    payload,
    sourceLabel: 'Penyandingan QRIS GTK',
    isOfficialEmvco: false,
    pairingCode
  };
};

export const exportPresensiGtkQrLogsExcel = (
  logs: PresensiGtkQrRecord[],
  schoolName: string,
  holidayOpts?: {
    holidays: PresensiHolidayItem[];
    referenceDateIso?: string;
  }
): void => {
  const holMap = new Map((holidayOpts?.holidays || []).map(h => [h.date, h]));
  const rows = logs.map((item, idx) => {
    const hol = holMap.get(item.tanggal);
    return {
      No: idx + 1,
      Tanggal: item.tanggal,
      'Status Hari': hol ? `${getHolidayTypeLabel(hol.type)} (${hol.name})` : 'Hari Kerja',
      'Jam Masuk (WIB)': item.jamMasukWib || '-',
      'Status Masuk': item.statusMasuk || '-',
      'Jam Pulang (WIB)': item.jamPulangWib || '-',
      'Status Pulang': item.statusPulang || '-',
      Nama: item.nama,
      Jabatan: item.roleLabel,
      NIP: item.nip || '-',
      'Kode Penyandingan': item.kodePenyandingan,
      Metode: item.metode
    };
  });
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 13 },
    { wch: 28 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 28 },
    { wch: 16 },
    { wch: 20 },
    { wch: 16 },
    { wch: 14 }
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Presensi QR GTK');
  if (holidayOpts) {
    appendHolidaySummarySheet(wb, holidayOpts.holidays, holidayOpts.referenceDateIso || logs[0]?.tanggal || '');
  }
  const today = getCurrentWibDateAndTime().tanggal;
  const safeName = (schoolName || 'Sekolah').replace(/[^a-zA-Z0-9]+/g, '_');
  XLSX.writeFile(wb, `Presensi_QR_GTK_${safeName}_${today}.xlsx`);
};
