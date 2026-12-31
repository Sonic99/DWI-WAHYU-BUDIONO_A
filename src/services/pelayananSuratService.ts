import * as XLSX from 'xlsx';
import {
  ServiceApplicantType,
  ServiceChatMessage,
  ServiceInquiryThread,
  ServiceLetterTypeItem,
  ServicePublicTicketView,
  ServiceSettings,
  ServiceTicketRecord,
  ServiceTicketStatus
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
