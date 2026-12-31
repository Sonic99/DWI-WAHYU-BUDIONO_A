import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  Globe,
  Inbox,
  MessageCircle,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Save,
  Search,
  Send,
  Settings,
  Ticket,
  Trash2,
  X
} from 'lucide-react';
import {
  SchoolProfile,
  ServiceChatMessage,
  ServiceInquiryThread,
  ServiceLetterTypeItem,
  ServiceSettings,
  ServiceTicketRecord,
  ServiceTicketStatus,
  User
} from '../types';
import {
  SERVICE_ALL_STATUSES,
  SERVICE_STATUS_STYLE,
  buildTicketWhatsAppMessage,
  deleteServiceTicketAdmin,
  exportServiceTicketsToExcel,
  fetchServiceAdminOverview,
  formatDateTimeId,
  formatShortTime,
  makeClientMsgId,
  saveServiceCatalogAdmin,
  sendAdminInquiryMessage,
  sendAdminTicketMessage,
  updateInquiryAdmin,
  updateServiceTicketAdmin
} from '../services/pelayananSuratService';
import { formatTanggalIndonesia } from '../services/rapatPkbStorage';
import { TicketReceiptPrintModal } from './TicketReceiptPrint';
import { PelayananSuratPortalView } from './PelayananSuratPortalView';
import { SurveiPelayananAdminView } from './SurveiPelayananAdminView';

interface PelayananSuratAdminViewProps {
  profile: SchoolProfile;
  currentUser: User | null;
}

type AdminTab = 'tickets' | 'inbox' | 'survey' | 'catalog' | 'portal';

const appendUnique = (
  list: ServiceChatMessage[],
  msg: ServiceChatMessage
): ServiceChatMessage[] => (list.some(m => m.id === msg.id) ? list : [...list, msg]);

export const PelayananSuratAdminView: React.FC<PelayananSuratAdminViewProps> = ({
  profile,
  currentUser
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('tickets');
  const [tickets, setTickets] = useState<ServiceTicketRecord[]>([]);
  const [inquiries, setInquiries] = useState<ServiceInquiryThread[]>([]);
  const [catalog, setCatalog] = useState<ServiceLetterTypeItem[]>([]);
  const [settings, setSettings] = useState<ServiceSettings>({
    namaLoket: 'Loket Pelayanan Persuratan Tata Usaha',
    lokasiPengambilan: 'Ruang Tata Usaha',
    jamLayanan: 'Senin–Kamis 07.00–15.00 WIB · Jumat 07.00–14.00 WIB',
    kontakWaInfo: '',
    catatanLoket: '',
    autoReplyWelcome: ''
  });
  const [loading, setLoading] = useState(true);
  const [sseConnected, setSseConnected] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
    waText?: string;
  } | null>(null);
  const [copiedWaKey, setCopiedWaKey] = useState<string | null>(null);

  const copyWhatsAppText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedWaKey(key);
    setTimeout(() => setCopiedWaKey(prev => (prev === key ? null : prev)), 2000);
  };

  // Filters & Selection (Tickets)
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ServiceTicketStatus>('ALL');
  const [selectedTicketId, setSelectedTicketId] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [printTicket, setPrintTicket] = useState<ServiceTicketRecord | null>(null);

  // Ticket edit form state
  const [editStatus, setEditStatus] = useState<ServiceTicketStatus>('Diterima');
  const [editPrioritas, setEditPrioritas] = useState<'Normal' | 'Mendesak'>('Normal');
  const [editHariKerja, setEditHariKerja] = useState<number>(2);
  const [editTargetTgl, setEditTargetTgl] = useState<string>('');
  const [editNomorSurat, setEditNomorSurat] = useState<string>('');
  const [editWaktuAmbil, setEditWaktuAmbil] = useState<string>('');
  const [editLokasiAmbil, setEditLokasiAmbil] = useState<string>('');
  const [editCatatanPublik, setEditCatatanPublik] = useState<string>('');
  const [editCatatanRiwayat, setEditCatatanRiwayat] = useState<string>('');
  const [editPetugas, setEditPetugas] = useState<string>('');
  const [savingTicket, setSavingTicket] = useState(false);

  // Ticket Chat
  const [ticketReply, setTicketReply] = useState('');
  const [sendingTicketReply, setSendingTicketReply] = useState(false);
  const ticketChatEndRef = useRef<HTMLDivElement | null>(null);

  // Inquiry Inbox
  const [selectedInquiryId, setSelectedInquiryId] = useState<string>('');
  const [inquiryReply, setInquiryReply] = useState('');
  const [sendingInquiryReply, setSendingInquiryReply] = useState(false);
  const inquiryChatEndRef = useRef<HTMLDivElement | null>(null);

  // Catalog save
  const [savingCatalog, setSavingCatalog] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const staffName = currentUser?.name || 'Petugas Tata Usaha';

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchServiceAdminOverview();
      setTickets(data.tickets);
      setInquiries(data.inquiries);
      setCatalog(data.catalog);
      setSettings(data.settings);
      if (data.tickets.length > 0) {
        setSelectedTicketId(prev =>
          data.tickets.some(t => t.id === prev) ? prev : data.tickets[0].id
        );
      }
      if (data.inquiries.length > 0) {
        setSelectedInquiryId(prev =>
          data.inquiries.some(i => i.id === prev) ? prev : data.inquiries[0].id
        );
      }
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Gagal memuat data pelayanan surat.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Real-time Admin SSE Subscription
  useEffect(() => {
    const es = new EventSource('/api/pelayanan-surat/stream?scope=admin');
    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);

    es.addEventListener('init', () => setSseConnected(true));

    es.addEventListener('ticket:created', (ev: MessageEvent) => {
      try {
        const { ticket } = JSON.parse(ev.data) as { ticket: ServiceTicketRecord };
        if (!ticket) return;
        setTickets(prev => (prev.some(t => t.id === ticket.id) ? prev : [ticket, ...prev]));
        setSelectedTicketId(prev => prev || ticket.id);
      } catch {
        // ignore
      }
    });

    es.addEventListener('ticket:updated', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data);
        const updated: ServiceTicketRecord | undefined = data.adminTicket;
        if (!updated) return;
        setTickets(prev => prev.map(t => (t.id === updated.id ? updated : t)));
      } catch {
        // ignore
      }
    });

    es.addEventListener('ticket:deleted', (ev: MessageEvent) => {
      try {
        const { id } = JSON.parse(ev.data);
        setTickets(prev => prev.filter(t => t.id !== id));
        setSelectedTicketId(prev => (prev === id ? '' : prev));
      } catch {
        // ignore
      }
    });

    es.addEventListener('inquiry:created', (ev: MessageEvent) => {
      try {
        const { inquiry } = JSON.parse(ev.data) as { inquiry: ServiceInquiryThread };
        if (!inquiry) return;
        setInquiries(prev => (prev.some(i => i.id === inquiry.id) ? prev : [inquiry, ...prev]));
        setSelectedInquiryId(prev => prev || inquiry.id);
      } catch {
        // ignore
      }
    });

    es.addEventListener('inquiry:updated', (ev: MessageEvent) => {
      try {
        const { inquiry } = JSON.parse(ev.data) as { inquiry: ServiceInquiryThread };
        if (!inquiry) return;
        setInquiries(prev => prev.map(i => (i.id === inquiry.id ? inquiry : i)));
      } catch {
        // ignore
      }
    });

    es.addEventListener('chat:message', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data);
        const msg: ServiceChatMessage | undefined = data.message;
        if (!msg) return;
        if (data.roomType === 'ticket') {
          setTickets(prev =>
            prev.map(t =>
              t.id === data.ticketId
                ? {
                    ...t,
                    messages: appendUnique(t.messages, msg),
                    unreadByAdmin:
                      typeof data.unreadByAdmin === 'number' ? data.unreadByAdmin : t.unreadByAdmin,
                    unreadByApplicant:
                      typeof data.unreadByApplicant === 'number'
                        ? data.unreadByApplicant
                        : t.unreadByApplicant,
                    updatedAt: msg.createdAt
                  }
                : t
            )
          );
        } else if (data.roomType === 'inquiry') {
          setInquiries(prev =>
            prev.map(i =>
              i.id === data.threadId
                ? {
                    ...i,
                    messages: appendUnique(i.messages, msg),
                    unreadByAdmin:
                      typeof data.unreadByAdmin === 'number' ? data.unreadByAdmin : i.unreadByAdmin,
                    unreadByApplicant:
                      typeof data.unreadByApplicant === 'number'
                        ? data.unreadByApplicant
                        : i.unreadByApplicant,
                    updatedAt: msg.createdAt
                  }
                : i
            )
          );
        }
      } catch {
        // ignore
      }
    });

    es.addEventListener('catalog:updated', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data);
        if (Array.isArray(data.catalog)) setCatalog(data.catalog);
        if (data.settings) setSettings(data.settings);
      } catch {
        // ignore
      }
    });

    return () => {
      es.close();
      setSseConnected(false);
    };
  }, []);

  const selectedTicket = useMemo(
    () => tickets.find(t => t.id === selectedTicketId) || null,
    [tickets, selectedTicketId]
  );

  const selectedInquiry = useMemo(
    () => inquiries.find(i => i.id === selectedInquiryId) || null,
    [inquiries, selectedInquiryId]
  );

  // Sync edit form whenever selected ticket changes
  useEffect(() => {
    if (!selectedTicket) return;
    setEditStatus(selectedTicket.status);
    setEditPrioritas(selectedTicket.prioritas);
    setEditHariKerja(selectedTicket.estimasiHariKerja);
    setEditTargetTgl(selectedTicket.estimasiSelesaiTanggal);
    setEditNomorSurat(selectedTicket.nomorSuratHasil || '');
    setEditWaktuAmbil(selectedTicket.waktuPengambilanInfo || '');
    setEditLokasiAmbil(selectedTicket.lokasiPengambilan || settings.lokasiPengambilan || '');
    setEditCatatanPublik(selectedTicket.catatanPublik || '');
    setEditCatatanRiwayat('');
    setEditPetugas(selectedTicket.petugasPenanggungJawab || staffName);
  }, [selectedTicket?.id, selectedTicket?.updatedAt, settings.lokasiPengambilan, staffName]);

  useEffect(() => {
    ticketChatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedTicket?.messages.length]);

  useEffect(() => {
    inquiryChatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedInquiry?.messages.length]);

  // Mark inquiry read when selected
  useEffect(() => {
    if (activeTab !== 'inbox' || !selectedInquiry || selectedInquiry.unreadByAdmin <= 0) return;
    updateInquiryAdmin(selectedInquiry.id, { markRead: true })
      .then(updated => {
        setInquiries(prev => prev.map(i => (i.id === updated.id ? updated : i)));
      })
      .catch(() => {});
  }, [activeTab, selectedInquiry?.id, selectedInquiry?.unreadByAdmin]);

  const filteredTickets = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return tickets.filter(t => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.kodeTiket.toLowerCase().includes(q) ||
        t.pemohonNama.toLowerCase().includes(q) ||
        t.jenisSuratNama.toLowerCase().includes(q) ||
        t.kelasAtauUnit.toLowerCase().includes(q) ||
        (t.identitasNomor || '').toLowerCase().includes(q)
      );
    });
  }, [tickets, searchTerm, statusFilter]);

  const stats = useMemo(() => {
    const total = tickets.length;
    const menunggu = tickets.filter(t => t.status === 'Diterima' || t.status === 'Diverifikasi').length;
    const diproses = tickets.filter(
      t => t.status === 'Diproses' || t.status === 'Menunggu TTD KS'
    ).length;
    const siap = tickets.filter(t => t.status === 'Siap Diambil').length;
    const diambil = tickets.filter(t => t.status === 'Sudah Diambil').length;
    const unreadTicket = tickets.reduce((acc, t) => acc + (t.unreadByAdmin || 0), 0);
    const unreadInq = inquiries.reduce((acc, i) => acc + (i.unreadByAdmin || 0), 0);
    return { total, menunggu, diproses, siap, diambil, unreadTicket, unreadInq };
  }, [tickets, inquiries]);

  const handleSaveTicket = async (overrideStatus?: ServiceTicketStatus) => {
    if (!selectedTicket) return;
    setSavingTicket(true);
    setFeedback(null);
    try {
      const updated = await updateServiceTicketAdmin(selectedTicket.id, {
        status: overrideStatus || editStatus,
        prioritas: editPrioritas,
        estimasiHariKerja: Number(editHariKerja) || 1,
        estimasiSelesaiTanggal: editTargetTgl,
        nomorSuratHasil: editNomorSurat.trim(),
        waktuPengambilanInfo: editWaktuAmbil.trim(),
        lokasiPengambilan: editLokasiAmbil.trim(),
        catatanPublik: editCatatanPublik.trim(),
        catatanRiwayat: editCatatanRiwayat.trim(),
        petugasPenanggungJawab: editPetugas.trim() || staffName
      });
      setTickets(prev => prev.map(t => (t.id === updated.id ? updated : t)));
      setEditCatatanRiwayat('');
      const waText = buildTicketWhatsAppMessage({
        mode: 'status_updated',
        schoolName: profile.namaSekolah,
        ticket: updated,
        pin: updated.pin,
        jamLayanan: settings.jamLayanan
      });
      setFeedback({
        type: 'ok',
        text: `Tiket ${updated.kodeTiket} berhasil diperbarui (${updated.status}).`,
        waText
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Gagal memperbarui tiket.' });
    } finally {
      setSavingTicket(false);
    }
  };

  const handleDeleteTicket = async (id: string) => {
    try {
      await deleteServiceTicketAdmin(id);
      setTickets(prev => prev.filter(t => t.id !== id));
      setConfirmDeleteId(null);
      if (selectedTicketId === id) setSelectedTicketId('');
      setFeedback({ type: 'ok', text: 'Tiket berhasil dihapus.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Gagal menghapus tiket.' });
    }
  };

  const handleSendTicketReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !ticketReply.trim()) return;
    const text = ticketReply.trim();
    const clientMsgId = makeClientMsgId();
    setTicketReply('');
    setSendingTicketReply(true);
    try {
      const msg = await sendAdminTicketMessage(selectedTicket.id, text, staffName, clientMsgId);
      setTickets(prev =>
        prev.map(t =>
          t.id === selectedTicket.id
            ? { ...t, messages: appendUnique(t.messages, msg), unreadByAdmin: 0 }
            : t
        )
      );
    } catch (err: any) {
      setTicketReply(text);
      setFeedback({ type: 'err', text: err?.message || 'Gagal mengirim balasan chat.' });
    } finally {
      setSendingTicketReply(false);
    }
  };

  const handleSendInquiryReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInquiry || !inquiryReply.trim()) return;
    const text = inquiryReply.trim();
    const clientMsgId = makeClientMsgId();
    setInquiryReply('');
    setSendingInquiryReply(true);
    try {
      const msg = await sendAdminInquiryMessage(selectedInquiry.id, text, staffName, clientMsgId);
      setInquiries(prev =>
        prev.map(i =>
          i.id === selectedInquiry.id
            ? { ...i, messages: appendUnique(i.messages, msg), unreadByAdmin: 0 }
            : i
        )
      );
    } catch (err: any) {
      setInquiryReply(text);
      setFeedback({ type: 'err', text: err?.message || 'Gagal mengirim balasan chat.' });
    } finally {
      setSendingInquiryReply(false);
    }
  };

  const handleToggleInquiryStatus = async (thread: ServiceInquiryThread) => {
    const next = thread.status === 'Terbuka' ? 'Selesai' : 'Terbuka';
    try {
      const updated = await updateInquiryAdmin(thread.id, { status: next, markRead: true });
      setInquiries(prev => prev.map(i => (i.id === updated.id ? updated : i)));
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Gagal mengubah status sesi.' });
    }
  };

  const handleAddCatalogItem = () => {
    setCatalog(prev => [
      ...prev,
      {
        id: `cat-${Date.now()}`,
        kode: 'SRT',
        nama: 'Jenis Surat Baru',
        kategori: 'Umum',
        estimasiHariKerja: 2,
        syaratDokumen: ['Identitas pemohon'],
        deskripsiSingkat: 'Deskripsi singkat layanan.',
        aktif: true
      }
    ]);
  };

  const handleSaveCatalog = async () => {
    setSavingCatalog(true);
    setFeedback(null);
    try {
      const res = await saveServiceCatalogAdmin(catalog, settings);
      setCatalog(res.catalog);
      setSettings(res.settings);
      setFeedback({ type: 'ok', text: 'Katalog jenis surat & pengaturan loket berhasil disimpan.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Gagal menyimpan pengaturan.' });
    } finally {
      setSavingCatalog(false);
    }
  };

  const publicPortalUrl = useMemo(() => {
    if (typeof window === 'undefined') return '?portal=layanan-surat';
    return `${window.location.origin}${window.location.pathname}?portal=layanan-surat`;
  }, []);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-bold">
              <Ticket className="w-3.5 h-3.5" />
              Loket Persuratan &amp; Tiket Online
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${
                sseConnected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${sseConnected ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`}
              />
              {sseConnected ? 'Real-Time Aktif' : 'Menghubungkan'}
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-black text-slate-900 mt-1.5">
            Pelayanan Persuratan, Tiket &amp; Live Chat TU
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Kelola ajuan surat pemohon, atur SLA hari kerja, jadwal pengambilan, serta balas chat
            langsung dari siswa, orang tua, alumni, atau GTK.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(publicPortalUrl).catch(() => {});
              setCopiedUrl(true);
              setTimeout(() => setCopiedUrl(false), 1800);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-xs font-bold cursor-pointer"
          >
            {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedUrl ? 'Link Portal Tersalin' : 'Salin Link Portal Pemohon'}
          </button>
          <button
            type="button"
            onClick={() => exportServiceTicketsToExcel(tickets)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Segarkan
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          { label: 'Total Tiket', value: stats.total, tone: 'border-slate-200 text-slate-900' },
          { label: 'Menunggu / Baru', value: stats.menunggu, tone: 'border-sky-200 text-sky-800 bg-sky-50/40' },
          { label: 'Sedang Diproses', value: stats.diproses, tone: 'border-amber-200 text-amber-800 bg-amber-50/40' },
          { label: 'Siap Diambil', value: stats.siap, tone: 'border-emerald-300 text-emerald-800 bg-emerald-50/50' },
          { label: 'Sudah Diambil', value: stats.diambil, tone: 'border-slate-200 text-slate-600' },
          {
            label: 'Chat Belum Dibaca',
            value: stats.unreadTicket + stats.unreadInq,
            tone:
              stats.unreadTicket + stats.unreadInq > 0
                ? 'border-rose-300 text-rose-700 bg-rose-50'
                : 'border-slate-200 text-slate-600'
          }
        ].map(kpi => (
          <div
            key={kpi.label}
            className={`bg-white rounded-xl border px-3.5 py-2.5 shadow-sm ${kpi.tone}`}
          >
            <div className="text-[10.5px] font-bold uppercase opacity-75">{kpi.label}</div>
            <div className="text-xl font-black mt-0.5">{kpi.value}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-1.5 flex flex-wrap gap-1.5">
        {[
          { id: 'tickets' as AdminTab, label: 'Antrian Tiket', icon: Inbox, badge: stats.unreadTicket },
          { id: 'inbox' as AdminTab, label: 'Kotak Masuk Chat', icon: MessageCircle, badge: stats.unreadInq },
          { id: 'survey' as AdminTab, label: 'Survei & Saran (QR)', icon: QrCode, badge: 0 },
          { id: 'catalog' as AdminTab, label: 'Katalog & Loket', icon: Settings, badge: 0 },
          { id: 'portal' as AdminTab, label: 'Portal Pemohon', icon: Globe, badge: 0 }
        ].map(tab => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
                active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {tab.badge > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black leading-none">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{feedback.text}</span>
          <div className="flex items-center gap-2 shrink-0">
            {feedback.waText && (
              <button
                type="button"
                onClick={() => copyWhatsAppText('banner-wa', feedback.waText!)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
              >
                {copiedWaKey === 'banner-wa' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <MessageCircle className="w-3.5 h-3.5" />
                )}
                {copiedWaKey === 'banner-wa' ? 'Format WA Tersalin' : 'Salin Format WA'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-current opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ================= TAB 1: ANTRIAN TIKET ================= */}
      {activeTab === 'tickets' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Left Queue */}
          <div className="xl:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Cari kode tiket, nama, jenis surat..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as any)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="ALL">Semua Status ({tickets.length})</option>
              {SERVICE_ALL_STATUSES.map(st => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <div className="space-y-2 max-h-[640px] overflow-y-auto pr-1">
              {filteredTickets.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  Belum ada tiket surat yang sesuai filter.
                </div>
              ) : (
                filteredTickets.map(t => {
                  const active = t.id === selectedTicketId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTicketId(t.id)}
                      className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                        active
                          ? 'bg-sky-50 border-sky-500 ring-1 ring-sky-400'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-black text-slate-900">
                          {t.kodeTiket}
                        </span>
                        <div className="flex items-center gap-1">
                          {t.unreadByAdmin > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black">
                              {t.unreadByAdmin} chat
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${SERVICE_STATUS_STYLE[t.status]}`}
                          >
                            {t.status}
                          </span>
                        </div>
                      </div>
                      <div className="text-xs font-bold text-slate-800 mt-1 truncate">
                        {t.pemohonNama}{' '}
                        <span className="font-normal text-slate-500">({t.pemohonTipe})</span>
                      </div>
                      <div className="text-[11px] text-slate-600 truncate">{t.jenisSuratNama}</div>
                      <div className="flex items-center justify-between text-[10.5px] text-slate-500 mt-1.5">
                        <span>SLA: {t.estimasiHariKerja} hr kerja</span>
                        <span className={t.prioritas === 'Mendesak' ? 'font-bold text-amber-700' : ''}>
                          {t.prioritas === 'Mendesak' ? 'MENDESAK' : formatDateTimeId(t.tanggalPengajuan)}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Detail + Chat */}
          <div className="xl:col-span-8 space-y-4">
            {!selectedTicket ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
                Pilih tiket pada daftar sebelah kiri untuk memproses atau membalas chat pemohon.
              </div>
            ) : (
              <>
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-lg font-black text-slate-900">
                          {selectedTicket.kodeTiket}
                        </span>
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                          PIN: {selectedTicket.pin}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${SERVICE_STATUS_STYLE[selectedTicket.status]}`}
                        >
                          {selectedTicket.status}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-800 mt-1">
                        {selectedTicket.jenisSuratNama}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        <strong>{selectedTicket.pemohonNama}</strong> ({selectedTicket.pemohonTipe})
                        {selectedTicket.identitasNomor ? ` · ID: ${selectedTicket.identitasNomor}` : ''}
                        {selectedTicket.kelasAtauUnit ? ` · ${selectedTicket.kelasAtauUnit}` : ''}
                        {selectedTicket.noHp ? ` · HP: ${selectedTicket.noHp}` : ''}
                      </div>
                      <div className="text-xs text-slate-700 mt-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                        <strong>Keperluan:</strong> {selectedTicket.keperluan}
                        {selectedTicket.catatanPemohon && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Catatan pemohon: {selectedTicket.catatanPemohon}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          copyWhatsAppText(
                            `ticket-wa-${selectedTicket.id}`,
                            buildTicketWhatsAppMessage({
                              mode: 'status_updated',
                              schoolName: profile.namaSekolah,
                              ticket: selectedTicket,
                              pin: selectedTicket.pin,
                              jamLayanan: settings.jamLayanan
                            })
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        {copiedWaKey === `ticket-wa-${selectedTicket.id}` ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <MessageCircle className="w-3.5 h-3.5" />
                        )}
                        {copiedWaKey === `ticket-wa-${selectedTicket.id}`
                          ? 'WA Tersalin'
                          : 'Salin Pesan WA'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintTicket(selectedTicket)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 text-amber-300" />
                        Cetak Tiket
                      </button>
                      {confirmDeleteId === selectedTicket.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteTicket(selectedTicket.id)}
                            className="px-2.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                          >
                            Ya, Hapus
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(selectedTicket.id)}
                          className="p-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Hapus tiket"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Action Form */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Status Tiket</label>
                      <select
                        value={editStatus}
                        onChange={e => setEditStatus(e.target.value as ServiceTicketStatus)}
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-sky-500"
                      >
                        {SERVICE_ALL_STATUSES.map(st => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Prioritas</label>
                      <select
                        value={editPrioritas}
                        onChange={e => setEditPrioritas(e.target.value as 'Normal' | 'Mendesak')}
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-sky-500"
                      >
                        <option value="Normal">Normal</option>
                        <option value="Mendesak">Mendesak</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">SLA (Hari Kerja)</label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={editHariKerja}
                        onChange={e => setEditHariKerja(Number(e.target.value))}
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Target Tanggal Ambil
                      </label>
                      <input
                        type="date"
                        value={editTargetTgl}
                        onChange={e => setEditTargetTgl(e.target.value)}
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block font-bold text-slate-700 mb-1">
                        Nomor Surat Hasil (Setelah Terbit)
                      </label>
                      <input
                        type="text"
                        value={editNomorSurat}
                        onChange={e => setEditNomorSurat(e.target.value)}
                        placeholder="Misal: 421.3/125/101.6.1.9/2026"
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-slate-700 mb-1">
                        Info Jadwal Pengambilan
                      </label>
                      <input
                        type="text"
                        value={editWaktuAmbil}
                        onChange={e => setEditWaktuAmbil(e.target.value)}
                        placeholder="Misal: Senin–Jumat pukul 08.00–14.00 WIB"
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block font-bold text-slate-700 mb-1">
                        Lokasi Pengambilan
                      </label>
                      <input
                        type="text"
                        value={editLokasiAmbil}
                        onChange={e => setEditLokasiAmbil(e.target.value)}
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-slate-700 mb-1">
                        Petugas Penanggung Jawab
                      </label>
                      <input
                        type="text"
                        value={editPetugas}
                        onChange={e => setEditPetugas(e.target.value)}
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block font-bold text-slate-700 mb-1">
                        Catatan Publik (Tampil ke Pemohon)
                      </label>
                      <input
                        type="text"
                        value={editCatatanPublik}
                        onChange={e => setEditCatatanPublik(e.target.value)}
                        placeholder="Misal: Harap membawa fotokopi KK saat pengambilan"
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-slate-700 mb-1">
                        Catatan Riwayat Progres (Opsional)
                      </label>
                      <input
                        type="text"
                        value={editCatatanRiwayat}
                        onChange={e => setEditCatatanRiwayat(e.target.value)}
                        placeholder="Dicatat di timeline status"
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={savingTicket}
                        onClick={() => handleSaveTicket('Siap Diambil')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Tandai Siap Diambil
                      </button>
                      <button
                        type="button"
                        disabled={savingTicket}
                        onClick={() => handleSaveTicket('Sudah Diambil')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        Tandai Sudah Diambil
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={savingTicket}
                      onClick={() => handleSaveTicket()}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {savingTicket ? 'Menyimpan...' : 'Simpan Perubahan Tiket'}
                    </button>
                  </div>
                </div>

                {/* Live Chat Panel for Selected Ticket */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden h-[360px]">
                  <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between gap-2">
                    <div className="text-xs font-extrabold flex items-center gap-2">
                      <MessageCircle className="w-4 h-4 text-emerald-400" />
                      Live Chat Pemohon — {selectedTicket.kodeTiket} ({selectedTicket.pemohonNama})
                    </div>
                    <span className="text-[10.5px] text-slate-300">
                      Target: {formatTanggalIndonesia(selectedTicket.estimasiSelesaiTanggal)}
                    </span>
                  </div>

                  <div className="flex-1 overflow-y-auto p-3.5 space-y-2 bg-slate-50">
                    {selectedTicket.messages.map(msg => {
                      if (msg.senderRole === 'system') {
                        return (
                          <div key={msg.id} className="text-center">
                            <span className="inline-block px-3 py-1 rounded-full bg-slate-200/80 text-slate-700 text-[10.5px]">
                              {msg.text}
                            </span>
                          </div>
                        );
                      }
                      const isStaff = msg.senderRole === 'petugas';
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isStaff ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[82%] px-3.5 py-2 rounded-2xl text-xs shadow-sm whitespace-pre-wrap ${
                              isStaff
                                ? 'bg-slate-900 text-white rounded-br-sm'
                                : 'bg-white text-slate-800 border border-slate-200 rounded-bl-sm'
                            }`}
                          >
                            {!isStaff && (
                              <div className="text-[10px] font-extrabold text-sky-700 mb-0.5">
                                {msg.senderName}
                              </div>
                            )}
                            <div>{msg.text}</div>
                            <div
                              className={`text-[9.5px] mt-1 text-right ${
                                isStaff ? 'text-slate-300' : 'text-slate-400'
                              }`}
                            >
                              {formatShortTime(msg.createdAt)}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    <div ref={ticketChatEndRef} />
                  </div>

                  <form
                    onSubmit={handleSendTicketReply}
                    className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={ticketReply}
                      onChange={e => setTicketReply(e.target.value)}
                      placeholder="Balas pesan pemohon secara real-time..."
                      className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
                    />
                    <button
                      type="submit"
                      disabled={sendingTicketReply || !ticketReply.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Kirim
                    </button>
                  </form>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 2: KOTAK MASUK CHAT UMUM ================= */}
      {activeTab === 'inbox' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm p-3 space-y-2 max-h-[580px] overflow-y-auto">
            {inquiries.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Belum ada percakapan masuk dari pengguna.
              </div>
            ) : (
              inquiries.map(inq => {
                const active = inq.id === selectedInquiryId;
                return (
                  <button
                    key={inq.id}
                    type="button"
                    onClick={() => setSelectedInquiryId(inq.id)}
                    className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                      active
                        ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-400'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-black text-slate-900">
                        {inq.kodeSesi}
                      </span>
                      <div className="flex items-center gap-1">
                        {inq.unreadByAdmin > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black">
                            {inq.unreadByAdmin}
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            inq.status === 'Terbuka'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-300'
                          }`}
                        >
                          {inq.status}
                        </span>
                      </div>
                    </div>
                    <div className="text-xs font-bold text-slate-800 mt-1">{inq.namaPengirim}</div>
                    <div className="text-[11px] text-slate-600 truncate">{inq.topik}</div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      {formatDateTimeId(inq.updatedAt)}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden h-[580px]">
            {!selectedInquiry ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
                Pilih sesi chat di sebelah kiri untuk membalas pertanyaan pengguna.
              </div>
            ) : (
              <>
                <div className="px-4 py-3 bg-emerald-800 text-white flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold">
                      {selectedInquiry.namaPengirim} ({selectedInquiry.tipePengirim}) —{' '}
                      <span className="font-mono">{selectedInquiry.kodeSesi}</span>
                    </div>
                    <div className="text-[11px] text-emerald-100">
                      Topik: {selectedInquiry.topik}
                      {selectedInquiry.kontak ? ` · Kontak: ${selectedInquiry.kontak}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleInquiryStatus(selectedInquiry)}
                    className="px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
                  >
                    {selectedInquiry.status === 'Terbuka' ? 'Tandai Selesai' : 'Buka Kembali'}
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-slate-50">
                  {selectedInquiry.messages.map(msg => {
                    if (msg.senderRole === 'system') {
                      return (
                        <div key={msg.id} className="text-center">
                          <span className="inline-block px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 text-[10.5px]">
                            {msg.text}
                          </span>
                        </div>
                      );
                    }
                    const isStaff = msg.senderRole === 'petugas';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isStaff ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[82%] px-3.5 py-2 rounded-2xl text-xs shadow-sm whitespace-pre-wrap ${
                            isStaff
                              ? 'bg-slate-900 text-white rounded-br-sm'
                              : 'bg-white text-slate-800 border border-slate-200 rounded-bl-sm'
                          }`}
                        >
                          {!isStaff && (
                            <div className="text-[10px] font-extrabold text-emerald-700 mb-0.5">
                              {msg.senderName}
                            </div>
                          )}
                          <div>{msg.text}</div>
                          <div
                            className={`text-[9.5px] mt-1 text-right ${
                              isStaff ? 'text-slate-300' : 'text-slate-400'
                            }`}
                          >
                            {formatShortTime(msg.createdAt)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={inquiryChatEndRef} />
                </div>

                <form
                  onSubmit={handleSendInquiryReply}
                  className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={inquiryReply}
                    onChange={e => setInquiryReply(e.target.value)}
                    placeholder="Tulis balasan ke pengguna..."
                    className="flex-1 px-3.5 py-2.5 text-xs border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="submit"
                    disabled={sendingInquiryReply || !inquiryReply.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    Balas
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 3: KATALOG & PENGATURAN LOKET ================= */}
      {activeTab === 'catalog' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-slate-900">Pengaturan Loket Pelayanan</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nama Loket</label>
                <input
                  type="text"
                  value={settings.namaLoket}
                  onChange={e => setSettings({ ...settings, namaLoket: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Lokasi Pengambilan</label>
                <input
                  type="text"
                  value={settings.lokasiPengambilan}
                  onChange={e => setSettings({ ...settings, lokasiPengambilan: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Jam Layanan</label>
                <input
                  type="text"
                  value={settings.jamLayanan}
                  onChange={e => setSettings({ ...settings, jamLayanan: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Catatan Bawah Tiket</label>
                <input
                  type="text"
                  value={settings.catatanLoket}
                  onChange={e => setSettings({ ...settings, catatanLoket: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Pesan Sambutan Otomatis (Chat Baru)
                </label>
                <input
                  type="text"
                  value={settings.autoReplyWelcome}
                  onChange={e => setSettings({ ...settings, autoReplyWelcome: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-slate-900">
                Daftar Jenis Surat &amp; Estimasi Hari Kerja (SLA)
              </h2>
              <button
                type="button"
                onClick={handleAddCatalogItem}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Jenis Surat
              </button>
            </div>

            <div className="space-y-3">
              {catalog.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs items-end"
                >
                  <div className="sm:col-span-1">
                    <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">
                      Kode
                    </label>
                    <input
                      type="text"
                      value={item.kode}
                      onChange={e => {
                        const next = [...catalog];
                        next[idx] = { ...item, kode: e.target.value.toUpperCase() };
                        setCatalog(next);
                      }}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">
                      Nama Layanan Surat
                    </label>
                    <input
                      type="text"
                      value={item.nama}
                      onChange={e => {
                        const next = [...catalog];
                        next[idx] = { ...item, nama: e.target.value };
                        setCatalog(next);
                      }}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">
                      SLA (Hari)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={item.estimasiHariKerja}
                      onChange={e => {
                        const next = [...catalog];
                        next[idx] = {
                          ...item,
                          estimasiHariKerja: Math.max(1, Number(e.target.value) || 1)
                        };
                        setCatalog(next);
                      }}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white font-bold"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">
                      Syarat (pisahkan koma)
                    </label>
                    <input
                      type="text"
                      value={item.syaratDokumen.join(', ')}
                      onChange={e => {
                        const next = [...catalog];
                        next[idx] = {
                          ...item,
                          syaratDokumen: e.target.value
                            .split(',')
                            .map(s => s.trim())
                            .filter(Boolean)
                        };
                        setCatalog(next);
                      }}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-center justify-end gap-2">
                    <label className="inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.aktif}
                        onChange={e => {
                          const next = [...catalog];
                          next[idx] = { ...item, aktif: e.target.checked };
                          setCatalog(next);
                        }}
                      />
                      <span className="font-semibold">Aktif</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setCatalog(prev => prev.filter(c => c.id !== item.id))}
                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                disabled={savingCatalog}
                onClick={handleSaveCatalog}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {savingCatalog ? 'Menyimpan...' : 'Simpan Katalog & Pengaturan Loket'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB: SURVEI & SARAN TU (QR) ================= */}
      {activeTab === 'survey' && (
        <SurveiPelayananAdminView profile={profile} currentUser={currentUser} embedded />
      )}

      {/* ================= TAB 4: PREVIEW PORTAL PEMOHON ================= */}
      {activeTab === 'portal' && (
        <div className="space-y-3">
          <div className="bg-sky-50 border border-sky-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="text-sky-900">
              <strong>Tautan Publik Portal Pemohon:</strong>{' '}
              <span className="font-mono break-all">{publicPortalUrl}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(publicPortalUrl).catch(() => {});
                setCopiedUrl(true);
                setTimeout(() => setCopiedUrl(false), 1800);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-700 text-white font-bold cursor-pointer"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              Salin Link
            </button>
          </div>
          <PelayananSuratPortalView profile={profile} />
        </div>
      )}

      {printTicket && (
        <TicketReceiptPrintModal
          profile={profile}
          ticket={{
            id: printTicket.id,
            kodeTiket: printTicket.kodeTiket,
            verifiedFullAccess: true,
            jenisSuratNama: printTicket.jenisSuratNama,
            pemohonTipe: printTicket.pemohonTipe,
            pemohonNama: printTicket.pemohonNama,
            kelasAtauUnit: printTicket.kelasAtauUnit,
            keperluan: printTicket.keperluan,
            prioritas: printTicket.prioritas,
            status: printTicket.status,
            estimasiHariKerja: printTicket.estimasiHariKerja,
            estimasiSelesaiTanggal: printTicket.estimasiSelesaiTanggal,
            tanggalPengajuan: printTicket.tanggalPengajuan,
            nomorSuratHasil: printTicket.nomorSuratHasil,
            waktuPengambilanInfo: printTicket.waktuPengambilanInfo,
            lokasiPengambilan: printTicket.lokasiPengambilan,
            catatanPublik: printTicket.catatanPublik,
            petugasPenanggungJawab: printTicket.petugasPenanggungJawab,
            riwayatStatus: printTicket.riwayatStatus,
            updatedAt: printTicket.updatedAt
          }}
          pin={printTicket.pin}
          settings={settings}
          onClose={() => setPrintTicket(null)}
        />
      )}
    </div>
  );
};
