import * as XLSX from 'xlsx';
import {
  ServiceApplicantType,
  ServiceChatMessage,
  ServiceInquiryThread,
  ServiceLetterTypeItem,
  ServicePublicTicketView,
  ServiceSettings,
  ServiceSurveyRecord,
  ServiceSurveyReaction,
  ServiceSurveyStatus,
  ServiceTicketRecord,
  ServiceTicketStatus,
  ServiceTimelinessAnswer
} from '../types';

export const SERVICE_STATUS_STEPS: ServiceTicketStatus[] = [
  'Diterima',
  'Diverifikasi',
  'Diproses',
  'Menunggu TTD KS',
  'Siap Diambil',
  'Sudah Diambil'
];

export const SERVICE_ALL_STATUSES: ServiceTicketStatus[] = [
  'Diterima',
  'Diverifikasi',
  'Diproses',
  'Menunggu TTD KS',
  'Siap Diambil',
  'Sudah Diambil',
  'Perlu Perbaikan',
  'Ditolak'
];

export const SERVICE_APPLICANT_TYPES: ServiceApplicantType[] = [
  'Siswa',
  'Orang Tua / Wali',
  'Alumni',
  'Guru',
  'Tendik',
  'Instansi / Umum'
];

export const SERVICE_STATUS_STYLE: Record<ServiceTicketStatus, string> = {
  Diterima: 'bg-sky-50 text-sky-700 border-sky-200',
  Diverifikasi: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Diproses: 'bg-blue-50 text-blue-700 border-blue-200',
  'Menunggu TTD KS': 'bg-amber-50 text-amber-800 border-amber-200',
  'Siap Diambil': 'bg-emerald-50 text-emerald-800 border-emerald-300',
  'Sudah Diambil': 'bg-slate-100 text-slate-700 border-slate-300',
  'Perlu Perbaikan': 'bg-orange-50 text-orange-700 border-orange-200',
  Ditolak: 'bg-rose-50 text-rose-700 border-rose-200'
};

export const buildTicketTrackingUrl = (kodeTiket: string, pin?: string): string => {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set('portal', 'layanan-surat');
  url.searchParams.set('tiket', kodeTiket);
  if (pin) url.searchParams.set('pin', pin);
  return url.toString();
};

const formatDateIdShort = (dateYmd?: string): string => {
  if (!dateYmd) return '-';
  const parts = String(dateYmd).slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateYmd;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
};

export const buildTicketWhatsAppMessage = (params: {
  mode: 'issued' | 'status_updated';
  schoolName?: string;
  ticket: {
    kodeTiket: string;
    jenisSuratNama: string;
    pemohonNama: string;
    pemohonTipe?: string;
    status: ServiceTicketStatus;
    estimasiHariKerja: number;
    estimasiSelesaiTanggal: string;
    nomorSuratHasil?: string;
    waktuPengambilanInfo?: string;
    lokasiPengambilan?: string;
    catatanPublik?: string;
  };
  pin?: string;
  jamLayanan?: string;
}): string => {
  const { mode, ticket, pin, jamLayanan } = params;
  const school = (params.schoolName || 'UPT SMA Negeri 9 Surabaya').trim();
  const trackUrl = buildTicketTrackingUrl(ticket.kodeTiket, pin);
  const surveyUrl =
    typeof window !== 'undefined'
      ? (() => {
          const u = new URL(window.location.origin + window.location.pathname);
          u.searchParams.set('portal', 'survei-tu');
          u.searchParams.set('tiket', ticket.kodeTiket);
          return u.toString();
        })()
      : '';

  const lines: string[] = [];

  if (mode === 'issued') {
    lines.push(`*BUKTI TIKET PELAYANAN SURAT — ${school.toUpperCase()}*`);
    lines.push('');
    lines.push(`Halo *${ticket.pemohonNama}*, permohonan surat Anda telah *DITERIMA* oleh Tata Usaha.`);
  } else {
    lines.push(`*UPDATE STATUS PELAYANAN SURAT — ${school.toUpperCase()}*`);
    lines.push('');
    if (ticket.status === 'Siap Diambil') {
      lines.push(`Halo *${ticket.pemohonNama}*, kabar baik! Surat Anda sudah *SELESAI & SIAP DIAMBIL*.`);
    } else if (ticket.status === 'Sudah Diambil') {
      lines.push(`Halo *${ticket.pemohonNama}*, terima kasih. Dokumen surat Anda tercatat *SUDAH DIAMBIL*.`);
    } else if (ticket.status === 'Perlu Perbaikan') {
      lines.push(`Halo *${ticket.pemohonNama}*, permohonan surat Anda *MEMERLUKAN PERBAIKAN / KELENGKAPAN*.`);
    } else if (ticket.status === 'Ditolak') {
      lines.push(`Halo *${ticket.pemohonNama}*, mohon maaf permohonan surat Anda saat ini berstatus *DITOLAK*.`);
    } else {
      lines.push(`Halo *${ticket.pemohonNama}*, status tiket pelayanan surat Anda telah diperbarui.`);
    }
  }

  lines.push('');
  lines.push(`• Kode Tiket : *${ticket.kodeTiket}*`);
  if (pin) {
    lines.push(`• PIN Lacak  : *${pin}*`);
  }
  lines.push(`• Jenis Surat: ${ticket.jenisSuratNama}`);
  lines.push(`• Status     : *${ticket.status}*`);
  lines.push(`• SLA/Estimasi: ${ticket.estimasiHariKerja} hari kerja`);
  lines.push(`• Target Selesai: ${formatDateIdShort(ticket.estimasiSelesaiTanggal)}`);

  if (ticket.nomorSuratHasil) {
    lines.push(`• No. Surat Hasil: ${ticket.nomorSuratHasil}`);
  }
  if (ticket.status === 'Siap Diambil' || ticket.waktuPengambilanInfo) {
    lines.push(
      `• Jadwal Ambil: ${ticket.waktuPengambilanInfo || jamLayanan || 'Pada jam layanan Tata Usaha'}`
    );
  }
  if (ticket.lokasiPengambilan) {
    lines.push(`• Lokasi Ambil: ${ticket.lokasiPengambilan}`);
  }
  if (ticket.catatanPublik) {
    lines.push('');
    lines.push(`Catatan Petugas TU:`);
    lines.push(ticket.catatanPublik);
  }

  if (trackUrl) {
    lines.push('');
    lines.push('Cek progres & chat langsung dengan petugas TU:');
    lines.push(trackUrl);
  }

  if ((ticket.status === 'Siap Diambil' || ticket.status === 'Sudah Diambil') && surveyUrl) {
    lines.push('');
    lines.push('Mohon kesediaan memberi nilai, saran & harapan pelayanan TU:');
    lines.push(surveyUrl);
  }

  lines.push('');
  lines.push(`_Pesan otomatis Bagian Pelayanan Tata Usaha ${school}_`);

  return lines.join('\n');
};

export const formatShortTime = (iso?: string): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
};

export const formatDateTimeId = (iso?: string): string => {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export const makeClientMsgId = (): string =>
  `cmsg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

// ================= PUBLIC API =================

export async function fetchServiceCatalog(): Promise<{
  catalog: ServiceLetterTypeItem[];
  settings: ServiceSettings;
}> {
  const res = await fetch('/api/pelayanan-surat/catalog');
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Gagal memuat katalog layanan persuratan.');
  }
  return { catalog: data.catalog, settings: data.settings };
}

export async function submitServiceTicket(payload: {
  jenisSuratId: string;
  jenisSuratNama?: string;
  pemohonTipe: ServiceApplicantType;
  pemohonNama: string;
  identitasNomor: string;
  kelasAtauUnit: string;
  noHp: string;
  email: string;
  keperluan: string;
  catatanPemohon: string;
  prioritas: 'Normal' | 'Mendesak';
}): Promise<{ ticket: ServicePublicTicketView; pin: string; settings: ServiceSettings }> {
  const res = await fetch('/api/pelayanan-surat/tickets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Gagal mengajukan permohonan surat.');
  }
  return { ticket: data.ticket, pin: data.pin, settings: data.settings };
}

export async function trackServiceTicket(
  kode: string,
  pin?: string
): Promise<{ ticket: ServicePublicTicketView; settings: ServiceSettings }> {
  const qs = new URLSearchParams({ kode: kode.trim() });
  if (pin && pin.trim()) qs.set('pin', pin.trim());
  const res = await fetch(`/api/pelayanan-surat/tickets/track?${qs.toString()}`);
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Tiket tidak ditemukan.');
  }
  return { ticket: data.ticket, settings: data.settings };
}

export async function sendApplicantTicketMessage(
  kodeTiket: string,
  pin: string,
  text: string,
  clientMsgId?: string
): Promise<ServiceChatMessage> {
  const res = await fetch(`/api/pelayanan-surat/tickets/${encodeURIComponent(kodeTiket)}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin, text, clientMsgId })
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Gagal mengirim pesan.');
  }
  return data.message;
}

export async function createInquiryThread(payload: {
  namaPengirim: string;
  tipePengirim: ServiceApplicantType;
  kontak: string;
  topik: string;
  pesanAwal: string;
}): Promise<ServiceInquiryThread> {
  const res = await fetch('/api/pelayanan-surat/inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Gagal memulai sesi chat.');
  }
  return data.inquiry;
}

export async function fetchInquiryThread(
  threadIdOrCode: string,
  pin: string
): Promise<ServiceInquiryThread> {
  const qs = new URLSearchParams({ pin: pin.trim() });
  const res = await fetch(
    `/api/pelayanan-surat/inquiries/${encodeURIComponent(threadIdOrCode)}?${qs.toString()}`
  );
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Sesi chat tidak ditemukan.');
  }
  return data.inquiry;
}

export async function sendApplicantInquiryMessage(
  threadIdOrCode: string,
  pin: string,
  text: string,
  clientMsgId?: string
): Promise<ServiceChatMessage> {
  const res = await fetch(
    `/api/pelayanan-surat/inquiries/${encodeURIComponent(threadIdOrCode)}/messages`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin, text, clientMsgId })
    }
  );
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Gagal mengirim pesan.');
  }
  return data.message;
}

// ================= ADMIN TU API =================

export async function fetchServiceAdminOverview(): Promise<{
  tickets: ServiceTicketRecord[];
  inquiries: ServiceInquiryThread[];
  catalog: ServiceLetterTypeItem[];
  settings: ServiceSettings;
}> {
  const res = await fetch('/api/pelayanan-surat/admin/overview');
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Gagal memuat antrian pelayanan surat.');
  }
  return {
    tickets: data.tickets,
    inquiries: data.inquiries,
    catalog: data.catalog,
    settings: data.settings
  };
}

export async function updateServiceTicketAdmin(
  id: string,
  patch: Partial<{
    status: ServiceTicketStatus;
    estimasiHariKerja: number;
    estimasiSelesaiTanggal: string;
    nomorSuratHasil: string;
    waktuPengambilanInfo: string;
    lokasiPengambilan: string;
    catatanPublik: string;
    catatanRiwayat: string;
    petugasPenanggungJawab: string;
    prioritas: 'Normal' | 'Mendesak';
  }>
): Promise<ServiceTicketRecord> {
  const res = await fetch(`/api/pelayanan-surat/admin/tickets/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch)
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Gagal memperbarui tiket.');
  }
  return data.ticket;
}

export async function deleteServiceTicketAdmin(id: string): Promise<void> {
  const res = await fetch(`/api/pelayanan-surat/admin/tickets/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Gagal menghapus tiket.');
  }
}

export async function sendAdminTicketMessage(
  id: string,
  text: string,
  senderName: string,
  clientMsgId?: string
): Promise<ServiceChatMessage> {
  const res = await fetch(`/api/pelayanan-surat/admin/tickets/${encodeURIComponent(id)}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, senderName, clientMsgId })
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Gagal mengirim balasan.');
  }
  return data.message;
}

export async function sendAdminInquiryMessage(
  threadId: string,
  text: string,
  senderName: string,
  clientMsgId?: string
): Promise<ServiceChatMessage> {
  const res = await fetch(
    `/api/pelayanan-surat/admin/inquiries/${encodeURIComponent(threadId)}/messages`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, senderName, clientMsgId })
    }
  );
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Gagal mengirim balasan.');
  }
  return data.message;
}

export async function updateInquiryAdmin(
  threadId: string,
  patch: { status?: 'Terbuka' | 'Selesai'; markRead?: boolean }
): Promise<ServiceInquiryThread> {
  const res = await fetch(`/api/pelayanan-surat/admin/inquiries/${encodeURIComponent(threadId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch)
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Gagal memperbarui sesi chat.');
  }
  return data.inquiry;
}

export async function saveServiceCatalogAdmin(
  catalog: ServiceLetterTypeItem[],
  settings: ServiceSettings
): Promise<{ catalog: ServiceLetterTypeItem[]; settings: ServiceSettings }> {
  const res = await fetch('/api/pelayanan-surat/admin/catalog', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ catalog, settings })
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Gagal menyimpan katalog & pengaturan loket.');
  }
  return { catalog: data.catalog, settings: data.settings };
}

export const exportServiceTicketsToExcel = (tickets: ServiceTicketRecord[]): void => {
  const rows = tickets.map((t, i) => ({
    No: i + 1,
    'Kode Tiket': t.kodeTiket,
    Status: t.status,
    Prioritas: t.prioritas,
    'Jenis Surat': t.jenisSuratNama,
    'Tipe Pemohon': t.pemohonTipe,
    'Nama Pemohon': t.pemohonNama,
    'NISN/NIP/ID': t.identitasNomor || '-',
    'Kelas/Unit': t.kelasAtauUnit || '-',
    'No. HP': t.noHp || '-',
    Keperluan: t.keperluan,
    'SLA (Hari Kerja)': t.estimasiHariKerja,
    'Estimasi Selesai': t.estimasiSelesaiTanggal,
    'Tgl Pengajuan': formatDateTimeId(t.tanggalPengajuan),
    'Nomor Surat Hasil': t.nomorSuratHasil || '-',
    'Jadwal Ambil': t.waktuPengambilanInfo || '-',
    Petugas: t.petugasPenanggungJawab || '-'
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Tiket Pelayanan Surat');
  XLSX.writeFile(wb, `Rekap_Pelayanan_Surat_${new Date().toISOString().slice(0, 10)}.xlsx`);
};

// ================= SURVEI KEPUASAN, SARAN & REAKSI TU (SCAN QR / BARCODE) =================

export const SURVEY_REACTIONS: ServiceSurveyReaction[] = [
  'Sangat Puas',
  'Puas',
  'Cukup',
  'Kurang',
  'Tidak Puas'
];

export const SURVEY_TIMELINESS_OPTIONS: ServiceTimelinessAnswer[] = [
  'Lebih Cepat',
  'Tepat Waktu',
  'Terlambat'
];

export const SURVEY_REACTION_SCORE: Record<ServiceSurveyReaction, number> = {
  'Sangat Puas': 5,
  Puas: 4,
  Cukup: 3,
  Kurang: 2,
  'Tidak Puas': 1
};

export const SURVEY_REACTION_STYLE: Record<
  ServiceSurveyReaction,
  { badge: string; bar: string; cardActive: string; emoji: string }
> = {
  'Sangat Puas': {
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-300',
    bar: 'bg-emerald-500',
    cardActive: 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-300 text-emerald-950',
    emoji: '😄'
  },
  Puas: {
    badge: 'bg-sky-50 text-sky-800 border-sky-300',
    bar: 'bg-sky-500',
    cardActive: 'bg-sky-50 border-sky-500 ring-2 ring-sky-300 text-sky-950',
    emoji: '🙂'
  },
  Cukup: {
    badge: 'bg-amber-50 text-amber-800 border-amber-300',
    bar: 'bg-amber-500',
    cardActive: 'bg-amber-50 border-amber-500 ring-2 ring-amber-300 text-amber-950',
    emoji: '😐'
  },
  Kurang: {
    badge: 'bg-orange-50 text-orange-800 border-orange-300',
    bar: 'bg-orange-500',
    cardActive: 'bg-orange-50 border-orange-500 ring-2 ring-orange-300 text-orange-950',
    emoji: '🙁'
  },
  'Tidak Puas': {
    badge: 'bg-rose-50 text-rose-800 border-rose-300',
    bar: 'bg-rose-500',
    cardActive: 'bg-rose-50 border-rose-500 ring-2 ring-rose-300 text-rose-950',
    emoji: '😞'
  }
};

export const buildSurveyPortalUrl = (kodeTiket?: string): string => {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set('portal', 'survei-tu');
  if (kodeTiket && kodeTiket.trim()) {
    url.searchParams.set('tiket', kodeTiket.trim().toUpperCase());
  }
  return url.toString();
};

export async function submitServiceSurvey(payload: {
  kodeTiketTerkait?: string;
  layananNama: string;
  anonim: boolean;
  namaResponden: string;
  peranResponden: ServiceApplicantType;
  kelasAtauUnit?: string;
  noHp?: string;
  reaksiUmum: ServiceSurveyReaction;
  ratingKetepatan: number;
  ratingKecepatan: number;
  ratingKeramahan: number;
  sesuaiEstimasi: ServiceTimelinessAnswer;
  saranMasukan: string;
  harapan: string;
}): Promise<ServiceSurveyRecord> {
  const res = await fetch('/api/pelayanan-surat/surveys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Gagal mengirim survei pelayanan.');
  }
  return data.survey;
}

export async function fetchAdminSurveys(): Promise<ServiceSurveyRecord[]> {
  const res = await fetch('/api/pelayanan-surat/admin/surveys');
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Gagal memuat data survei pelayanan.');
  }
  return data.surveys;
}

export async function updateAdminSurvey(
  id: string,
  patch: Partial<{
    statusTindakLanjut: ServiceSurveyStatus;
    catatanTindakLanjut: string;
    petugasPenindak: string;
  }>
): Promise<ServiceSurveyRecord> {
  const res = await fetch(`/api/pelayanan-surat/admin/surveys/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch)
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Gagal memperbarui tindak lanjut survei.');
  }
  return data.survey;
}

export async function deleteAdminSurvey(id: string): Promise<void> {
  const res = await fetch(`/api/pelayanan-surat/admin/surveys/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Gagal menghapus data survei.');
  }
}

export const exportSurveysToExcel = (surveys: ServiceSurveyRecord[]): void => {
  const rows = surveys.map((s, i) => ({
    No: i + 1,
    'Kode Survei': s.kodeSurvei,
    Tanggal: formatDateTimeId(s.createdAt),
    'Tiket Terkait': s.kodeTiketTerkait || '-',
    Layanan: s.layananNama,
    Responden: s.namaResponden,
    Peran: s.peranResponden,
    'Kelas/Unit': s.kelasAtauUnit || '-',
    'No. HP': s.noHp || '-',
    'Reaksi Umum': s.reaksiUmum,
    'Ketepatan (1-5)': s.ratingKetepatan,
    'Kecepatan (1-5)': s.ratingKecepatan,
    'Keramahan (1-5)': s.ratingKeramahan,
    'Sesuai Estimasi': s.sesuaiEstimasi,
    'Saran & Masukan': s.saranMasukan || '-',
    'Harapan ke Depan': s.harapan || '-',
    'Status Tindak Lanjut': s.statusTindakLanjut,
    'Catatan Tindak Lanjut': s.catatanTindakLanjut || '-'
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Survei Kepuasan TU');
  XLSX.writeFile(wb, `Rekap_Survei_Pelayanan_TU_${new Date().toISOString().slice(0, 10)}.xlsx`);
};

