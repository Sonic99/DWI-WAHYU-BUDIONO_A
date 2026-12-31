import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FilePlus2,
  FileText,
  HelpCircle,
  Lock,
  MapPin,
  MessageCircle,
  Printer,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Ticket
} from 'lucide-react';
import {
  SchoolProfile,
  ServiceApplicantType,
  ServiceChatMessage,
  ServiceInquiryThread,
  ServiceLetterTypeItem,
  ServicePublicTicketView,
  ServiceSettings
} from '../types';
import {
  SERVICE_APPLICANT_TYPES,
  SERVICE_STATUS_STEPS,
  SERVICE_STATUS_STYLE,
  buildTicketTrackingUrl,
  buildTicketWhatsAppMessage,
  createInquiryThread,
  fetchInquiryThread,
  fetchServiceCatalog,
  formatDateTimeId,
  formatShortTime,
  makeClientMsgId,
  sendApplicantInquiryMessage,
  sendApplicantTicketMessage,
  submitServiceTicket,
  trackServiceTicket
} from '../services/pelayananSuratService';
import { formatTanggalIndonesia } from '../services/rapatPkbStorage';
import { TicketReceiptPrintModal } from './TicketReceiptPrint';
import { SurveiPelayananPortalView } from './SurveiPelayananPortalView';

interface PelayananSuratPortalViewProps {
  profile: SchoolProfile;
  isStandalone?: boolean;
  initialTicketCode?: string;
  initialPin?: string;
  onBackToApp?: () => void;
}

type PortalTab = 'ajukan' | 'lacak' | 'chat' | 'survei';

interface SavedTicketCredential {
  kodeTiket: string;
  pin: string;
  jenisSuratNama: string;
  createdAt: string;
}

interface SavedInquiryCredential {
  id: string;
  kodeSesi: string;
  pin: string;
  topik: string;
  updatedAt: string;
}

const STORAGE_RECENT_TICKETS = 'sip_tu_last_tickets_v1';
const STORAGE_RECENT_INQUIRY = 'sip_tu_last_inquiry_v1';

const loadSavedTickets = (): SavedTicketCredential[] => {
  try {
    const raw = localStorage.getItem(STORAGE_RECENT_TICKETS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
};

const saveTicketCredential = (cred: SavedTicketCredential) => {
  try {
    const list = loadSavedTickets().filter(
      item => item.kodeTiket.toUpperCase() !== cred.kodeTiket.toUpperCase()
    );
    localStorage.setItem(STORAGE_RECENT_TICKETS, JSON.stringify([cred, ...list].slice(0, 8)));
  } catch {
    // ignore storage errors
  }
};

const loadSavedInquiry = (): SavedInquiryCredential | null => {
  try {
    const raw = localStorage.getItem(STORAGE_RECENT_INQUIRY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.id && parsed?.pin ? parsed : null;
  } catch {
    return null;
  }
};

const saveInquiryCredential = (cred: SavedInquiryCredential | null) => {
  try {
    if (!cred) {
      localStorage.removeItem(STORAGE_RECENT_INQUIRY);
    } else {
      localStorage.setItem(STORAGE_RECENT_INQUIRY, JSON.stringify(cred));
    }
  } catch {
    // ignore storage errors
  }
};

const appendUniqueMessage = (
  prev: ServiceChatMessage[] | undefined,
  incoming: ServiceChatMessage
): ServiceChatMessage[] => {
  const list = prev || [];
  if (list.some(m => m.id === incoming.id)) return list;
  return [...list, incoming];
};

export const PelayananSuratPortalView: React.FC<PelayananSuratPortalViewProps> = ({
  profile,
  isStandalone = false,
  initialTicketCode = '',
  initialPin = '',
  onBackToApp
}) => {
  const [activeTab, setActiveTab] = useState<PortalTab>(initialTicketCode ? 'lacak' : 'ajukan');
  const [catalog, setCatalog] = useState<ServiceLetterTypeItem[]>([]);
  const [settings, setSettings] = useState<ServiceSettings | undefined>(undefined);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [notice, setNotice] = useState<{ type: 'error' | 'info' | 'success'; text: string } | null>(
    null
  );

  // Recent local creds
  const [recentTickets, setRecentTickets] = useState<SavedTicketCredential[]>(() =>
    loadSavedTickets()
  );

  // Tab: Ajukan Surat
  const [selectedJenisId, setSelectedJenisId] = useState<string>('');
  const [pemohonTipe, setPemohonTipe] = useState<ServiceApplicantType>('Siswa');
  const [pemohonNama, setPemohonNama] = useState('');
  const [identitasNomor, setIdentitasNomor] = useState('');
  const [kelasAtauUnit, setKelasAtauUnit] = useState('');
  const [alumniTahunPelajaran, setAlumniTahunPelajaran] = useState('');
  const [hubunganOrtu, setHubunganOrtu] = useState('Orang Tua');
  const [namaTerkaitOrtuSiswa, setNamaTerkaitOrtuSiswa] = useState('');
  const isAlumniOrOrtu = pemohonTipe === 'Alumni' || pemohonTipe === 'Orang Tua / Wali';
  const ALUMNI_TAHUN_PRESETS = [
    '2025/2026',
    '2024/2025',
    '2023/2024',
    '2022/2023',
    '2021/2022',
    '2020/2021'
  ];
  const [noHp, setNoHp] = useState('');
  const [email, setEmail] = useState('');
  const [keperluan, setKeperluan] = useState('');
  const [catatanPemohon, setCatatanPemohon] = useState('');
  const [prioritas, setPrioritas] = useState<'Normal' | 'Mendesak'>('Normal');
  const [submitting, setSubmitting] = useState(false);
  const [createdResult, setCreatedResult] = useState<{
    ticket: ServicePublicTicketView;
    pin: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Print receipt modal
  const [printTicketData, setPrintTicketData] = useState<{
    ticket: ServicePublicTicketView;
    pin?: string;
  } | null>(null);

  // Tab: Lacak Tiket
  const [trackCode, setTrackCode] = useState(initialTicketCode.toUpperCase());
  const [trackPin, setTrackPin] = useState(initialPin);
  const [trackedTicket, setTrackedTicket] = useState<ServicePublicTicketView | null>(null);
  const [trackedVerifiedPin, setTrackedVerifiedPin] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [ticketSseConnected, setTicketSseConnected] = useState(false);
  const [ticketChatInput, setTicketChatInput] = useState('');
  const [sendingTicketChat, setSendingTicketChat] = useState(false);
  const ticketChatEndRef = useRef<HTMLDivElement | null>(null);

  // Tab: Chat Bagian Pelayanan (Umum)
  const [inquiryThread, setInquiryThread] = useState<ServiceInquiryThread | null>(null);
  const [inquirySseConnected, setInquirySseConnected] = useState(false);
  const [inqNama, setInqNama] = useState('');
  const [inqTipe, setInqTipe] = useState<ServiceApplicantType>('Siswa');
  const [inqKontak, setInqKontak] = useState('');
  const [inqTopik, setInqTopik] = useState('');
  const [inqPesanAwal, setInqPesanAwal] = useState('');
  const [inqResumeCode, setInqResumeCode] = useState('');
  const [inqResumePin, setInqResumePin] = useState('');
  const [inqLoading, setInqLoading] = useState(false);
  const [inqChatInput, setInqChatInput] = useState('');
  const [sendingInqChat, setSendingInqChat] = useState(false);
  const inqChatEndRef = useRef<HTMLDivElement | null>(null);

  const selectedJenis = useMemo(
    () => catalog.find(c => c.id === selectedJenisId) || catalog[0] || null,
    [catalog, selectedJenisId]
  );

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(prev => (prev === key ? null : prev)), 1800);
  };

  // Initial load catalog + saved inquiry
  useEffect(() => {
    let active = true;
    setLoadingCatalog(true);
    fetchServiceCatalog()
      .then(res => {
        if (!active) return;
        setCatalog(res.catalog);
        setSettings(res.settings);
        if (res.catalog.length > 0) {
          setSelectedJenisId(prev => prev || res.catalog[0].id);
        }
      })
      .catch(err => {
        if (active) setNotice({ type: 'error', text: err.message || 'Gagal memuat katalog surat.' });
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });

    const savedInq = loadSavedInquiry();
    if (savedInq) {
      fetchInquiryThread(savedInq.id, savedInq.pin)
        .then(thread => {
          if (active) setInquiryThread(thread);
        })
        .catch(() => {
          saveInquiryCredential(null);
        });
    }
    return () => {
      active = false;
    };
  }, []);

  const performTrack = useCallback(async (kode: string, pin: string) => {
    const cleanCode = kode.trim().toUpperCase();
    if (!cleanCode) {
      setNotice({ type: 'error', text: 'Masukkan Kode Tiket terlebih dahulu.' });
      return;
    }
    setNotice(null);
    setTrackingLoading(true);
    try {
      const res = await trackServiceTicket(cleanCode, pin.trim());
      setTrackedTicket(res.ticket);
      setSettings(res.settings);
      if (res.ticket.verifiedFullAccess && pin.trim()) {
        setTrackedVerifiedPin(pin.trim());
        saveTicketCredential({
          kodeTiket: res.ticket.kodeTiket,
          pin: pin.trim(),
          jenisSuratNama: res.ticket.jenisSuratNama,
          createdAt: res.ticket.tanggalPengajuan
        });
        setRecentTickets(loadSavedTickets());
      } else {
        setTrackedVerifiedPin('');
      }
    } catch (err: any) {
      setTrackedTicket(null);
      setTrackedVerifiedPin('');
      setNotice({ type: 'error', text: err?.message || 'Tiket tidak ditemukan.' });
    } finally {
      setTrackingLoading(false);
    }
  }, []);

  // Auto-track if URL carried initialTicketCode
  useEffect(() => {
    if (initialTicketCode) {
      performTrack(initialTicketCode, initialPin);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTicketCode, initialPin]);

  // SSE stream for tracked ticket (verified)
  useEffect(() => {
    if (!trackedTicket?.verifiedFullAccess || !trackedVerifiedPin) {
      setTicketSseConnected(false);
      return;
    }
    const qs = new URLSearchParams({
      scope: 'ticket',
      kode: trackedTicket.kodeTiket,
      pin: trackedVerifiedPin
    });
    const es = new EventSource(`/api/pelayanan-surat/stream?${qs.toString()}`);

    es.addEventListener('init', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.ticket) setTrackedTicket(data.ticket);
        setTicketSseConnected(true);
      } catch {
        // ignore parse error
      }
    });

    es.addEventListener('ticket:updated', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.ticket) setTrackedTicket(data.ticket);
      } catch {
        // ignore
      }
    });

    es.addEventListener('chat:message', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.roomType === 'ticket' && data.message) {
          setTrackedTicket(prev => {
            if (!prev) return prev;
            if (prev.kodeTiket !== data.kodeTiket && prev.id !== data.ticketId) return prev;
            return {
              ...prev,
              messages: appendUniqueMessage(prev.messages, data.message)
            };
          });
        }
      } catch {
        // ignore
      }
    });

    es.onopen = () => setTicketSseConnected(true);
    es.onerror = () => setTicketSseConnected(false);

    return () => {
      es.close();
      setTicketSseConnected(false);
    };
  }, [trackedTicket?.kodeTiket, trackedTicket?.verifiedFullAccess, trackedVerifiedPin]);

  // SSE stream for general inquiry chat
  useEffect(() => {
    if (!inquiryThread?.id || !inquiryThread?.pin) {
      setInquirySseConnected(false);
      return;
    }
    const qs = new URLSearchParams({
      scope: 'inquiry',
      threadId: inquiryThread.id,
      pin: inquiryThread.pin
    });
    const es = new EventSource(`/api/pelayanan-surat/stream?${qs.toString()}`);

    es.addEventListener('init', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.inquiry) setInquiryThread(data.inquiry);
        setInquirySseConnected(true);
      } catch {
        // ignore
      }
    });

    es.addEventListener('inquiry:updated', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.inquiry) setInquiryThread(data.inquiry);
      } catch {
        // ignore
      }
    });

    es.addEventListener('chat:message', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.roomType === 'inquiry' && data.message) {
          setInquiryThread(prev => {
            if (!prev || prev.id !== data.threadId) return prev;
            return {
              ...prev,
              messages: appendUniqueMessage(prev.messages, data.message)
            };
          });
        }
      } catch {
        // ignore
      }
    });

    es.onopen = () => setInquirySseConnected(true);
    es.onerror = () => setInquirySseConnected(false);

    return () => {
      es.close();
      setInquirySseConnected(false);
    };
  }, [inquiryThread?.id, inquiryThread?.pin]);

  // Auto-scroll chat panes
  useEffect(() => {
    ticketChatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [trackedTicket?.messages?.length]);

  useEffect(() => {
    inqChatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [inquiryThread?.messages?.length]);

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJenis) return;
    setNotice(null);
    setSubmitting(true);
    try {
      const templateNote =
        pemohonTipe === 'Alumni'
          ? `[Template Alumni] Nama Alumni (ybs): ${pemohonNama.trim() || '-'} | Alumni Tahun Pelajaran: ${alumniTahunPelajaran.trim() || '-'} | Kelas: (dikosongkan)`
          : pemohonTipe === 'Orang Tua / Wali'
            ? `[Template Orang Tua/Wali] Nama ${hubunganOrtu}: ${pemohonNama.trim() || '-'} | Nama Siswa/Putra-Putri: ${namaTerkaitOrtuSiswa.trim() || '-'} | Kelas: (dikosongkan)`
            : '';
      const combinedCatatan = [templateNote, catatanPemohon.trim()].filter(Boolean).join(' • ');
      const res = await submitServiceTicket({
        jenisSuratId: selectedJenis.id,
        jenisSuratNama: selectedJenis.nama,
        pemohonTipe,
        pemohonNama: pemohonNama.trim(),
        identitasNomor: identitasNomor.trim(),
        kelasAtauUnit: isAlumniOrOrtu ? '' : kelasAtauUnit.trim(),
        noHp: noHp.trim(),
        email: email.trim(),
        keperluan: keperluan.trim(),
        catatanPemohon: combinedCatatan,
        prioritas
      });
      setCreatedResult({ ticket: res.ticket, pin: res.pin });
      setSettings(res.settings);
      saveTicketCredential({
        kodeTiket: res.ticket.kodeTiket,
        pin: res.pin,
        jenisSuratNama: res.ticket.jenisSuratNama,
        createdAt: res.ticket.tanggalPengajuan
      });
      setRecentTickets(loadSavedTickets());
      setNotice({
        type: 'success',
        text: `Tiket ${res.ticket.kodeTiket} berhasil diterbitkan. Simpan Kode Tiket & PIN Anda.`
      });
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Gagal mengirim ajuan surat.' });
    } finally {
      setSubmitting(false);
    }
  };

  const resetSubmissionForm = () => {
    setCreatedResult(null);
    setKeperluan('');
    setCatatanPemohon('');
    setAlumniTahunPelajaran('');
    setHubunganOrtu('Orang Tua');
    setNamaTerkaitOrtuSiswa('');
    if (pemohonTipe === 'Alumni' || pemohonTipe === 'Orang Tua / Wali') {
      setKelasAtauUnit('');
    }
    setPrioritas('Normal');
  };

  const handleOpenTrackFromResult = (kodeTiket: string, pin: string) => {
    setTrackCode(kodeTiket);
    setTrackPin(pin);
    setActiveTab('lacak');
    performTrack(kodeTiket, pin);
  };

  const handleSendTicketChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackedTicket || !trackedVerifiedPin || !ticketChatInput.trim()) return;
    const text = ticketChatInput.trim();
    const clientMsgId = makeClientMsgId();
    setTicketChatInput('');
    setSendingTicketChat(true);
    try {
      const msg = await sendApplicantTicketMessage(
        trackedTicket.kodeTiket,
        trackedVerifiedPin,
        text,
        clientMsgId
      );
      setTrackedTicket(prev =>
        prev ? { ...prev, messages: appendUniqueMessage(prev.messages, msg) } : prev
      );
    } catch (err: any) {
      setTicketChatInput(text);
      setNotice({ type: 'error', text: err?.message || 'Gagal mengirim pesan.' });
    } finally {
      setSendingTicketChat(false);
    }
  };

  const handleStartInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inqNama.trim()) return;
    setNotice(null);
    setInqLoading(true);
    try {
      const thread = await createInquiryThread({
        namaPengirim: inqNama.trim(),
        tipePengirim: inqTipe,
        kontak: inqKontak.trim(),
        topik: inqTopik.trim() || 'Tanya Pelayanan Persuratan',
        pesanAwal: inqPesanAwal.trim()
      });
      setInquiryThread(thread);
      saveInquiryCredential({
        id: thread.id,
        kodeSesi: thread.kodeSesi,
        pin: thread.pin,
        topik: thread.topik,
        updatedAt: thread.updatedAt
      });
      setInqPesanAwal('');
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Gagal memulai sesi chat.' });
    } finally {
      setInqLoading(false);
    }
  };

  const handleResumeInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inqResumeCode.trim() || !inqResumePin.trim()) return;
    setNotice(null);
    setInqLoading(true);
    try {
      const thread = await fetchInquiryThread(inqResumeCode.trim().toUpperCase(), inqResumePin.trim());
      setInquiryThread(thread);
      saveInquiryCredential({
        id: thread.id,
        kodeSesi: thread.kodeSesi,
        pin: thread.pin,
        topik: thread.topik,
        updatedAt: thread.updatedAt
      });
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Sesi chat tidak ditemukan / PIN salah.' });
    } finally {
      setInqLoading(false);
    }
  };

  const handleSendInquiryChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inquiryThread || !inqChatInput.trim()) return;
    const text = inqChatInput.trim();
    const clientMsgId = makeClientMsgId();
    setInqChatInput('');
    setSendingInqChat(true);
    try {
      const msg = await sendApplicantInquiryMessage(
        inquiryThread.id,
        inquiryThread.pin,
        text,
        clientMsgId
      );
      setInquiryThread(prev =>
        prev ? { ...prev, messages: appendUniqueMessage(prev.messages, msg) } : prev
      );
    } catch (err: any) {
      setInqChatInput(text);
      setNotice({ type: 'error', text: err?.message || 'Gagal mengirim pesan.' });
    } finally {
      setSendingInqChat(false);
    }
  };

  const activeStepIndex = useMemo(() => {
    if (!trackedTicket) return -1;
    return SERVICE_STATUS_STEPS.indexOf(trackedTicket.status);
  }, [trackedTicket]);

  const containerClass = isStandalone
    ? 'min-h-screen bg-gradient-to-br from-sky-50 via-white to-amber-50/50 text-slate-900'
    : 'space-y-4';

  return (
    <div className={containerClass}>
      {/* Header Banner */}
      <div
        className={
          isStandalone
            ? 'bg-gradient-to-r from-slate-900 via-sky-900 to-slate-900 text-white border-b border-sky-800/60 shadow-md'
            : 'bg-gradient-to-r from-slate-900 via-sky-900 to-slate-900 text-white rounded-2xl border border-sky-800/40 shadow-sm overflow-hidden'
        }
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            {profile.logoUrl ? (
              <img
                src={profile.logoUrl}
                alt="Logo Sekolah"
                className="w-12 h-12 rounded-xl bg-white p-1 object-contain shadow shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center font-black text-lg shrink-0">
                TU
              </div>
            )}
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-200">
                {profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya'}
              </div>
              <h1 className="text-base sm:text-lg font-extrabold leading-tight">
                {settings?.namaLoket || 'Portal Pelayanan Persuratan Tata Usaha'}
              </h1>
              <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-amber-300" />
                  {settings?.jamLayanan || 'Senin–Kamis 07.00–15.00 WIB · Jumat 07.00–14.00 WIB'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-sky-300" />
                  {settings?.lokasiPengambilan || 'Ruang Tata Usaha'}
                </span>
              </div>
            </div>
          </div>

          {isStandalone && (
            <button
              type="button"
              onClick={() => {
                if (onBackToApp) {
                  onBackToApp();
                } else if (typeof window !== 'undefined') {
                  const url = new URL(window.location.href);
                  url.search = '';
                  window.location.href = url.toString();
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold border border-white/20 cursor-pointer shrink-0 self-start sm:self-center"
            >
              <ArrowLeft className="w-4 h-4" />
              Kembali ke Login Pegawai
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className={isStandalone ? 'max-w-6xl mx-auto px-4 sm:px-6 py-5 space-y-4' : 'space-y-4'}>
        {/* Navigation Tabs */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-1.5 grid grid-cols-2 lg:grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('ajukan');
              setNotice(null);
            }}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'ajukan'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FilePlus2 className="w-4 h-4 shrink-0" />
            <span>Ajukan Surat Baru</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('lacak');
              setNotice(null);
            }}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'lacak'
                ? 'bg-sky-700 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Search className="w-4 h-4 shrink-0" />
            <span>Lacak Tiket Online</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('chat');
              setNotice(null);
            }}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'chat'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>Chat Bagian Pelayanan</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('survei');
              setNotice(null);
            }}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'survei'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Star className="w-4 h-4 shrink-0" />
            <span>Survei &amp; Saran TU</span>
          </button>
        </div>

        {/* Notice Alert */}
        {notice && (
          <div
            className={`px-4 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
              notice.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : notice.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-sky-50 border-sky-200 text-sky-800'
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-[11px] font-bold underline cursor-pointer shrink-0"
            >
              Tutup
            </button>
          </div>
        )}

        {/* ================= TAB 1: AJUKAN SURAT ================= */}
        {activeTab === 'ajukan' && (
          <>
            {createdResult ? (
              <div className="bg-white rounded-2xl border-2 border-emerald-300 shadow-sm p-6 sm:p-8 max-w-2xl mx-auto text-center space-y-5">
                <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                    Ajuan Surat Berhasil Diterima
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
                    Tiket Pelayanan Anda Sudah Terbit
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    Simpan Kode Tiket &amp; PIN berikut (atau cetak bukti tiket dengan QR Code) untuk
                    memantau progres dan menghubungi petugas Tata Usaha.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <div>
                    <div className="text-[10.5px] font-bold uppercase text-slate-500">Kode Tiket</div>
                    <div className="text-2xl font-black font-mono text-slate-900 tracking-wide mt-0.5">
                      {createdResult.ticket.kodeTiket}
                    </div>
                  </div>
                  <div className="sm:border-l border-slate-200 sm:pl-4">
                    <div className="text-[10.5px] font-bold uppercase text-slate-500">
                      PIN Lacak &amp; Chat
                    </div>
                    <div className="text-2xl font-black font-mono text-sky-700 tracking-widest mt-0.5">
                      {createdResult.pin}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left text-xs">
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                    <div className="text-[10px] font-bold uppercase text-amber-800">
                      Estimasi Selesai
                    </div>
                    <div className="font-extrabold text-amber-950 mt-0.5">
                      {createdResult.ticket.estimasiHariKerja} Hari Kerja
                    </div>
                  </div>
                  <div className="bg-sky-50 border border-sky-200 rounded-xl p-3 sm:col-span-2">
                    <div className="text-[10px] font-bold uppercase text-sky-800">
                      Target Tanggal Pengambilan
                    </div>
                    <div className="font-extrabold text-sky-950 mt-0.5">
                      {formatTanggalIndonesia(createdResult.ticket.estimasiSelesaiTanggal)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setPrintTicketData(createdResult)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-amber-300" />
                    Cetak Bukti Tiket (QR)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenTrackFromResult(createdResult.ticket.kodeTiket, createdResult.pin)
                    }
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Lacak &amp; Chat Tiket Ini
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        'ticket-wa-issued',
                        buildTicketWhatsAppMessage({
                          mode: 'issued',
                          schoolName: profile.namaSekolah,
                          ticket: createdResult.ticket,
                          pin: createdResult.pin,
                          jamLayanan: settings?.jamLayanan
                        })
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    {copiedKey === 'ticket-wa-issued' ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <MessageCircle className="w-4 h-4" />
                    )}
                    {copiedKey === 'ticket-wa-issued' ? 'Format WA Tersalin' : 'Salin Format WA'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        'ticket-creds',
                        `Kode Tiket: ${createdResult.ticket.kodeTiket}\nPIN: ${createdResult.pin}\nLink Lacak: ${buildTicketTrackingUrl(createdResult.ticket.kodeTiket, createdResult.pin)}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer"
                  >
                    {copiedKey === 'ticket-creds' ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                    {copiedKey === 'ticket-creds' ? 'Tersalin' : 'Salin Kode & Link'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={resetSubmissionForm}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  Ajukan permohonan surat lainnya
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* Left: Catalog selector */}
                <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                      <FileText className="w-4 h-4 text-sky-700" />
                      Pilih Keperluan Surat
                    </h2>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {catalog.length} layanan
                    </span>
                  </div>

                  {loadingCatalog ? (
                    <div className="py-8 text-center text-xs text-slate-500">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-sky-600" />
                      Memuat daftar layanan...
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                      {catalog.map(item => {
                        const isSelected = selectedJenis?.id === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setSelectedJenisId(item.id)}
                            className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                              isSelected
                                ? 'bg-sky-50 border-sky-500 ring-1 ring-sky-400'
                                : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-xs font-extrabold text-slate-900">
                                  {item.nama}
                                </div>
                                <div className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                                  {item.deskripsiSingkat}
                                </div>
                              </div>
                              <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 border border-amber-200 text-[10.5px] font-bold">
                                <CalendarClock className="w-3 h-3" />
                                {item.estimasiHariKerja} hr
                              </span>
                            </div>
                            {isSelected && item.syaratDokumen.length > 0 && (
                              <div className="mt-2 pt-2 border-t border-sky-200/80 text-[11px] text-slate-700">
                                <div className="font-bold text-sky-900 mb-0.5">
                                  Syarat / Info yang perlu dibawa:
                                </div>
                                <ul className="list-disc pl-4 space-y-0.5">
                                  {item.syaratDokumen.map((s, idx) => (
                                    <li key={idx}>{s}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Right: Submission Form */}
                <form
                  onSubmit={handleSubmitTicket}
                  className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                        Formulir Pengajuan Tiket
                      </div>
                      <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                        {selectedJenis?.nama || 'Pilih jenis surat di sebelah kiri'}
                      </h2>
                    </div>
                    {selectedJenis && (
                      <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-1.5 text-right">
                        <div className="text-[10px] font-semibold uppercase text-emerald-700">
                          Estimasi Selesai
                        </div>
                        <div className="text-xs font-black text-emerald-900">
                          {selectedJenis.estimasiHariKerja} Hari Kerja
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Status / Tipe Pemohon *
                      </label>
                      <select
                        value={pemohonTipe}
                        onChange={e => {
                          const nextType = e.target.value as ServiceApplicantType;
                          setPemohonTipe(nextType);
                          if (nextType === 'Alumni' || nextType === 'Orang Tua / Wali') {
                            setKelasAtauUnit('');
                          }
                        }}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none bg-white"
                      >
                        {SERVICE_APPLICANT_TYPES.map(t => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        {pemohonTipe === 'Alumni'
                          ? 'Nama Alumni (ybs) *'
                          : pemohonTipe === 'Orang Tua / Wali'
                            ? 'Nama Orang Tua / Wali (ybs) *'
                            : 'Nama Lengkap Pemohon *'}
                      </label>
                      <input
                        type="text"
                        required
                        value={pemohonNama}
                        onChange={e => setPemohonNama(e.target.value)}
                        placeholder={
                          pemohonTipe === 'Alumni'
                            ? 'Contoh: Ahmad Fauzan (Alumni)'
                            : pemohonTipe === 'Orang Tua / Wali'
                              ? 'Contoh: Budi Santoso (Orang Tua)'
                              : 'Contoh: Budi Santoso'
                        }
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none"
                      />
                    </div>

                    {pemohonTipe === 'Alumni' && (
                      <div className="sm:col-span-2 p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-amber-900">
                            Template Pemohon Alumni
                          </span>
                          <span className="text-[10px] font-bold text-amber-800 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full">
                            Keterangan Kelas Otomatis Kosong
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-amber-900 mb-1">
                              Nama Alumni (ybs)
                            </label>
                            <input
                              type="text"
                              value={pemohonNama}
                              onChange={e => setPemohonNama(e.target.value)}
                              placeholder="Nama lengkap alumni ybs"
                              className="w-full px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none font-semibold"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-amber-900 mb-1">
                              Alumni Tahun Pelajaran *
                            </label>
                            <input
                              type="text"
                              required
                              value={alumniTahunPelajaran}
                              onChange={e => setAlumniTahunPelajaran(e.target.value)}
                              placeholder="Contoh: 2024/2025"
                              className="w-full px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none font-semibold"
                            />
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {ALUMNI_TAHUN_PRESETS.map(tp => (
                            <button
                              key={tp}
                              type="button"
                              onClick={() => setAlumniTahunPelajaran(tp)}
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                                alumniTahunPelajaran === tp
                                  ? 'bg-amber-600 text-white border-amber-600'
                                  : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-100'
                              }`}
                            >
                              {tp}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {pemohonTipe === 'Orang Tua / Wali' && (
                      <div className="sm:col-span-2 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-emerald-900">
                            Template Pemohon Orang Tua / Wali Siswa
                          </span>
                          <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-full">
                            Keterangan Kelas Otomatis Kosong
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-emerald-900 mb-1">
                              Nama Orang Tua / Wali (ybs)
                            </label>
                            <input
                              type="text"
                              value={pemohonNama}
                              onChange={e => setPemohonNama(e.target.value)}
                              placeholder="Nama orang tua / wali"
                              className="w-full px-3 py-2 text-xs bg-white border border-emerald-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none font-semibold"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-emerald-900 mb-1">
                              Hubungan
                            </label>
                            <select
                              value={hubunganOrtu}
                              onChange={e => setHubunganOrtu(e.target.value)}
                              className="w-full px-3 py-2 text-xs bg-white border border-emerald-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none font-semibold"
                            >
                              <option value="Orang Tua">Orang Tua</option>
                              <option value="Ayah">Ayah</option>
                              <option value="Ibu">Ibu</option>
                              <option value="Wali">Wali</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-emerald-900 mb-1">
                              Nama Siswa / Putra-Putri *
                            </label>
                            <input
                              type="text"
                              required
                              value={namaTerkaitOrtuSiswa}
                              onChange={e => setNamaTerkaitOrtuSiswa(e.target.value)}
                              placeholder="Nama lengkap siswa terkait"
                              className="w-full px-3 py-2 text-xs bg-white border border-emerald-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none font-semibold"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        NISN / NIP / No. Identitas
                      </label>
                      <input
                        type="text"
                        value={identitasNomor}
                        onChange={e => setIdentitasNomor(e.target.value)}
                        placeholder="Memudahkan verifikasi & lacak"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Kelas / Unit{' '}
                        {isAlumniOrOrtu && (
                          <span className="text-amber-700 font-normal">(otomatis kosong)</span>
                        )}
                      </label>
                      <input
                        type="text"
                        disabled={isAlumniOrOrtu}
                        value={isAlumniOrOrtu ? '' : kelasAtauUnit}
                        onChange={e => setKelasAtauUnit(e.target.value)}
                        placeholder={
                          isAlumniOrOrtu
                            ? 'Otomatis kosong untuk Alumni / Orang Tua'
                            : 'Contoh: XII IPA 2 / Unit Kerja'
                        }
                        className={`w-full px-3 py-2 text-xs border rounded-xl outline-none ${
                          isAlumniOrOrtu
                            ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                            : 'border-slate-300 focus:ring-2 focus:ring-sky-500'
                        }`}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Nomor HP / WhatsApp *
                      </label>
                      <input
                        type="tel"
                        required
                        value={noHp}
                        onChange={e => setNoHp(e.target.value)}
                        placeholder="08xxxxxxxxxx"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Email (Opsional)
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        placeholder="nama@email.com"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Rincian Keperluan Surat *
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={keperluan}
                      onChange={e => setKeperluan(e.target.value)}
                      placeholder="Contoh: Untuk persyaratan pendaftaran beasiswa KIP-Kuliah / tunjangan gaji orang tua di instansi X..."
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Catatan Tambahan (Opsional)
                      </label>
                      <input
                        type="text"
                        value={catatanPemohon}
                        onChange={e => setCatatanPemohon(e.target.value)}
                        placeholder="Misal: butuh rangkap 2 / bahasa Inggris"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Tingkat Kebutuhan
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {(['Normal', 'Mendesak'] as const).map(p => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setPrioritas(p)}
                            className={`py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer transition ${
                              prioritas === p
                                ? p === 'Mendesak'
                                  ? 'bg-amber-100 border-amber-400 text-amber-900'
                                  : 'bg-slate-900 border-slate-900 text-white'
                                : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-100">
                    <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        Setelah dikirim, Anda langsung mendapat Kode Tiket, PIN, &amp; bukti cetak QR.
                      </span>
                    </div>
                    <button
                      type="submit"
                      disabled={submitting || !selectedJenis}
                      className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60 shrink-0"
                    >
                      {submitting ? (
                        <RefreshCw className="w-4 h-4 animate-spin text-amber-300" />
                      ) : (
                        <Ticket className="w-4 h-4 text-amber-300" />
                      )}
                      <span>{submitting ? 'Menerbitkan Tiket...' : 'Ajukan & Dapatkan Tiket'}</span>
                    </button>
                  </div>
                </form>
              </div>
            )}
          </>
        )}

        {/* ================= TAB 2: LACAK TIKET ONLINE ================= */}
        {activeTab === 'lacak' && (
          <div className="space-y-4">
            <form
              onSubmit={e => {
                e.preventDefault();
                performTrack(trackCode, trackPin);
              }}
              className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3"
            >
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-5">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kode Tiket Pelayanan *
                  </label>
                  <input
                    type="text"
                    required
                    value={trackCode}
                    onChange={e => setTrackCode(e.target.value.toUpperCase())}
                    placeholder="Contoh: TU-2026-0001"
                    className="w-full px-3.5 py-2.5 text-xs font-mono font-bold uppercase border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none"
                  />
                </div>
                <div className="md:col-span-4">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    PIN / 4 Digit Terakhir HP atau NISN
                  </label>
                  <input
                    type="text"
                    value={trackPin}
                    onChange={e => setTrackPin(e.target.value)}
                    placeholder="Untuk buka detail & chat petugas"
                    className="w-full px-3.5 py-2.5 text-xs font-mono border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none"
                  />
                </div>
                <div className="md:col-span-3">
                  <button
                    type="submit"
                    disabled={trackingLoading}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {trackingLoading ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Search className="w-4 h-4" />
                    )}
                    <span>Telusuri Status</span>
                  </button>
                </div>
              </div>

              {recentTickets.length > 0 && (
                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-500">
                    Tiket tersimpan di perangkat ini:
                  </span>
                  {recentTickets.map(rt => (
                    <button
                      key={rt.kodeTiket}
                      type="button"
                      onClick={() => handleOpenTrackFromResult(rt.kodeTiket, rt.pin)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-sky-100 text-slate-800 hover:text-sky-900 border border-slate-200 text-[11px] font-mono font-bold cursor-pointer"
                    >
                      <Ticket className="w-3 h-3 text-sky-600" />
                      {rt.kodeTiket}
                    </button>
                  ))}
                </div>
              )}
            </form>

            {trackedTicket && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* Left: Status, Pickup info, Timeline */}
                <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-lg font-black text-slate-900">
                          {trackedTicket.kodeTiket}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${SERVICE_STATUS_STYLE[trackedTicket.status]}`}
                        >
                          {trackedTicket.status}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-800 mt-1">
                        {trackedTicket.jenisSuratNama}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Pemohon: <strong>{trackedTicket.pemohonNama}</strong> (
                        {trackedTicket.pemohonTipe})
                        {trackedTicket.kelasAtauUnit ? ` · ${trackedTicket.kelasAtauUnit}` : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          copyText(
                            'ticket-wa-track',
                            buildTicketWhatsAppMessage({
                              mode: 'status_updated',
                              schoolName: profile.namaSekolah,
                              ticket: trackedTicket,
                              pin: trackedVerifiedPin || undefined,
                              jamLayanan: settings?.jamLayanan
                            })
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        {copiedKey === 'ticket-wa-track' ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <MessageCircle className="w-3.5 h-3.5" />
                        )}
                        {copiedKey === 'ticket-wa-track' ? 'WA Tersalin' : 'Salin Format WA'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPrintTicketData({
                            ticket: trackedTicket,
                            pin: trackedVerifiedPin || undefined
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 text-amber-300" />
                        Cetak Tiket
                      </button>
                    </div>
                  </div>

                  {/* Highlight Pickup Status */}
                  {(trackedTicket.status === 'Siap Diambil' ||
                    trackedTicket.status === 'Sudah Diambil') && (
                    <div
                      className={`p-4 rounded-xl border ${
                        trackedTicket.status === 'Siap Diambil'
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                          : 'bg-slate-100 border-slate-300 text-slate-900'
                      }`}
                    >
                      <div className="text-xs font-extrabold flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-emerald-600" />
                        {trackedTicket.status === 'Siap Diambil'
                          ? 'Surat Anda Sudah Selesai dan Siap Diambil!'
                          : 'Surat Telah Diambil'}
                      </div>
                      <div className="mt-1.5 space-y-1 text-xs">
                        {trackedTicket.nomorSuratHasil && (
                          <div>
                            <strong>Nomor Surat:</strong> {trackedTicket.nomorSuratHasil}
                          </div>
                        )}
                        <div>
                          <strong>Jadwal Ambil:</strong>{' '}
                          {trackedTicket.waktuPengambilanInfo ||
                            settings?.jamLayanan ||
                            'Pada jam layanan Tata Usaha'}
                        </div>
                        <div>
                          <strong>Lokasi:</strong>{' '}
                          {trackedTicket.lokasiPengambilan || settings?.lokasiPengambilan}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Progress Stepper */}
                  {activeStepIndex >= 0 ? (
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {SERVICE_STATUS_STEPS.map((step, idx) => {
                        const done = idx <= activeStepIndex;
                        const current = idx === activeStepIndex;
                        return (
                          <div
                            key={step}
                            className={`p-2 rounded-xl border text-center ${
                              current
                                ? 'bg-sky-700 text-white border-sky-800 shadow-sm'
                                : done
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-slate-50 text-slate-400 border-slate-200'
                            }`}
                          >
                            <div className="text-[10px] font-black">Tahap {idx + 1}</div>
                            <div className="text-[10.5px] font-bold leading-tight mt-0.5">
                              {step}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold">
                      Status khusus: {trackedTicket.status}. Mohon cek catatan petugas atau hubungi
                      melalui Chat Bagian Pelayanan.
                    </div>
                  )}

                  {/* Key Dates & Notes */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-500">
                        Diajukan
                      </div>
                      <div className="font-bold text-slate-800 mt-0.5">
                        {formatDateTimeId(trackedTicket.tanggalPengajuan)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-500">
                        Estimasi SLA
                      </div>
                      <div className="font-bold text-slate-800 mt-0.5">
                        {trackedTicket.estimasiHariKerja} Hari Kerja
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-sky-50 border border-sky-200">
                      <div className="text-[10px] font-bold uppercase text-sky-700">
                        Target Selesai / Ambil
                      </div>
                      <div className="font-extrabold text-sky-950 mt-0.5">
                        {formatTanggalIndonesia(trackedTicket.estimasiSelesaiTanggal)}
                      </div>
                    </div>
                  </div>

                  {trackedTicket.catatanPublik && (
                    <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200 text-xs text-slate-800">
                      <div className="text-[10.5px] font-bold uppercase text-sky-800 mb-0.5">
                        Catatan Petugas Tata Usaha
                      </div>
                      <div>{trackedTicket.catatanPublik}</div>
                    </div>
                  )}

                  {trackedTicket.keperluan && (
                    <div className="text-xs text-slate-700">
                      <span className="font-bold">Keperluan:</span> {trackedTicket.keperluan}
                    </div>
                  )}

                  {/* Timeline */}
                  <div className="pt-2 border-t border-slate-100">
                    <h3 className="text-xs font-extrabold text-slate-900 mb-2">
                      Riwayat Progres Layanan
                    </h3>
                    <div className="space-y-2">
                      {[...trackedTicket.riwayatStatus].reverse().map(item => (
                        <div
                          key={item.id}
                          className="flex items-start gap-2.5 text-xs bg-slate-50 border border-slate-100 rounded-xl p-2.5"
                        >
                          <div className="w-2 h-2 rounded-full bg-sky-600 mt-1.5 shrink-0" />
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-slate-900">{item.status}</span>
                              <span className="text-[10.5px] text-slate-500">
                                {formatDateTimeId(item.timestampIso)}
                              </span>
                            </div>
                            <div className="text-slate-600 mt-0.5">{item.catatan}</div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              Oleh: {item.aktor}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right: Live Ticket Chat */}
                <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden h-[540px]">
                  <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-extrabold flex items-center gap-1.5">
                        <MessageCircle className="w-4 h-4 text-emerald-400" />
                        Chat Petugas — {trackedTicket.kodeTiket}
                      </div>
                      <div className="text-[10.5px] text-slate-300">
                        {trackedTicket.verifiedFullAccess
                          ? ticketSseConnected
                            ? 'Terhubung real-time ke loket TU'
                            : 'Menghubungkan ke server...'
                          : 'Masukkan PIN untuk membuka chat privat'}
                      </div>
                    </div>
                    {trackedTicket.verifiedFullAccess && (
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          ticketSseConnected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
                        }`}
                      />
                    )}
                  </div>

                  {!trackedTicket.verifiedFullAccess ? (
                    <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2.5">
                      <Lock className="w-8 h-8 text-slate-400" />
                      <div className="text-xs font-bold text-slate-800">
                        Chat &amp; Detail Lengkap Dilindungi PIN
                      </div>
                      <p className="text-[11px] text-slate-500 max-w-xs">
                        Untuk menjaga privasi pemohon, masukkan 4 digit PIN pada bukti tiket (atau 4
                        digit terakhir nomor HP / NISN) di kolom pencarian di atas untuk mengobrol
                        langsung dengan petugas TU.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-slate-50">
                        {(trackedTicket.messages || []).map(msg => {
                          if (msg.senderRole === 'system') {
                            return (
                              <div key={msg.id} className="text-center">
                                <span className="inline-block px-3 py-1 rounded-full bg-slate-200/80 text-slate-700 text-[10.5px] font-medium">
                                  {msg.text}
                                </span>
                              </div>
                            );
                          }
                          const isMe = msg.senderRole === 'pemohon';
                          return (
                            <div
                              key={msg.id}
                              className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                            >
                              <div
                                className={`max-w-[85%] px-3.5 py-2 rounded-2xl text-xs shadow-sm whitespace-pre-wrap ${
                                  isMe
                                    ? 'bg-sky-700 text-white rounded-br-sm'
                                    : 'bg-white text-slate-800 border border-slate-200 rounded-bl-sm'
                                }`}
                              >
                                {!isMe && (
                                  <div className="text-[10px] font-extrabold text-emerald-700 mb-0.5">
                                    {msg.senderName}
                                  </div>
                                )}
                                <div>{msg.text}</div>
                                <div
                                  className={`text-[9.5px] mt-1 text-right ${
                                    isMe ? 'text-sky-200' : 'text-slate-400'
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
                        onSubmit={handleSendTicketChat}
                        className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={ticketChatInput}
                          onChange={e => setTicketChatInput(e.target.value)}
                          placeholder="Tulis pesan untuk petugas TU..."
                          className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 outline-none"
                        />
                        <button
                          type="submit"
                          disabled={sendingTicketChat || !ticketChatInput.trim()}
                          className="p-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          <Send className="w-4 h-4" />
                        </button>
                      </form>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 3: CHAT BAGIAN PELAYANAN (UMUM) ================= */}
        {activeTab === 'chat' && (
          <div className="max-w-4xl mx-auto">
            {!inquiryThread ? (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                <form
                  onSubmit={handleStartInquiry}
                  className="md:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3.5"
                >
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                      <MessageCircle className="w-4 h-4 text-emerald-700" />
                      Mulai Chat dengan Bagian Pelayanan TU
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Tanyakan syarat surat, jadwal pengambilan, legalisir, atau kendala lainnya
                      secara langsung tanpa harus membuat tiket terlebih dahulu.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Nama Anda *
                      </label>
                      <input
                        type="text"
                        required
                        value={inqNama}
                        onChange={e => setInqNama(e.target.value)}
                        placeholder="Nama lengkap"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Status</label>
                      <select
                        value={inqTipe}
                        onChange={e => setInqTipe(e.target.value as ServiceApplicantType)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none bg-white"
                      >
                        {SERVICE_APPLICANT_TYPES.map(t => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        No. HP / Kelas (Opsional)
                      </label>
                      <input
                        type="text"
                        value={inqKontak}
                        onChange={e => setInqKontak(e.target.value)}
                        placeholder="08xx / Kelas XI"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Topik Pertanyaan
                      </label>
                      <input
                        type="text"
                        value={inqTopik}
                        onChange={e => setInqTopik(e.target.value)}
                        placeholder="Misal: Syarat legalisir ijazah"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Pesan Awal
                    </label>
                    <textarea
                      rows={3}
                      value={inqPesanAwal}
                      onChange={e => setInqPesanAwal(e.target.value)}
                      placeholder="Tuliskan pertanyaan Anda kepada petugas Tata Usaha..."
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={inqLoading}
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {inqLoading ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>{inqLoading ? 'Membuka Sesi Chat...' : 'Mulai Percakapan Live'}</span>
                  </button>
                </form>

                <div className="md:col-span-5 space-y-4">
                  <form
                    onSubmit={handleResumeInquiry}
                    className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3"
                  >
                    <h3 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                      <HelpCircle className="w-4 h-4 text-sky-600" />
                      Lanjutkan Sesi Chat Sebelumnya
                    </h3>
                    <input
                      type="text"
                      value={inqResumeCode}
                      onChange={e => setInqResumeCode(e.target.value.toUpperCase())}
                      placeholder="Kode Sesi (mis: CH-0001)"
                      className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
                    />
                    <input
                      type="text"
                      value={inqResumePin}
                      onChange={e => setInqResumePin(e.target.value)}
                      placeholder="PIN Sesi (4 digit)"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
                    />
                    <button
                      type="submit"
                      disabled={inqLoading}
                      className="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      Buka Riwayat Chat
                    </button>
                  </form>

                  <div className="bg-sky-50 border border-sky-200 rounded-2xl p-4 text-xs text-slate-700 space-y-1.5">
                    <div className="font-extrabold text-sky-900">Jam Operasional Loket TU</div>
                    <div>
                      {settings?.jamLayanan || 'Senin–Kamis 07.00–15.00 WIB · Jumat 07.00–14.00 WIB'}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {settings?.catatanLoket ||
                        'Pesan yang dikirim di luar jam kerja tetap tersimpan dan akan dibalas pada hari kerja berikutnya.'}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden h-[560px]">
                <div className="px-4 py-3 bg-emerald-800 text-white flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold flex items-center gap-2">
                      <span>Chat Bagian Pelayanan TU</span>
                      <span className="font-mono bg-white/15 px-2 py-0.5 rounded text-[11px]">
                        {inquiryThread.kodeSesi} · PIN: {inquiryThread.pin}
                      </span>
                    </div>
                    <div className="text-[11px] text-emerald-100 mt-0.5">
                      Topik: {inquiryThread.topik} ·{' '}
                      {inquirySseConnected ? 'Terhubung real-time' : 'Menghubungkan...'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        inquirySseConnected ? 'bg-emerald-300' : 'bg-amber-300 animate-pulse'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setInquiryThread(null);
                        saveInquiryCredential(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-bold cursor-pointer"
                    >
                      Sesi Baru
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-slate-50">
                  {inquiryThread.messages.map(msg => {
                    if (msg.senderRole === 'system') {
                      return (
                        <div key={msg.id} className="text-center">
                          <span className="inline-block px-3 py-1 rounded-full bg-emerald-100/80 text-emerald-900 text-[10.5px] font-medium">
                            {msg.text}
                          </span>
                        </div>
                      );
                    }
                    const isMe = msg.senderRole === 'pemohon';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[82%] px-3.5 py-2 rounded-2xl text-xs shadow-sm whitespace-pre-wrap ${
                            isMe
                              ? 'bg-emerald-700 text-white rounded-br-sm'
                              : 'bg-white text-slate-800 border border-slate-200 rounded-bl-sm'
                          }`}
                        >
                          {!isMe && (
                            <div className="text-[10px] font-extrabold text-sky-700 mb-0.5">
                              {msg.senderName}
                            </div>
                          )}
                          <div>{msg.text}</div>
                          <div
                            className={`text-[9.5px] mt-1 text-right ${
                              isMe ? 'text-emerald-200' : 'text-slate-400'
                            }`}
                          >
                            {formatShortTime(msg.createdAt)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={inqChatEndRef} />
                </div>

                <form
                  onSubmit={handleSendInquiryChat}
                  className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={inqChatInput}
                    onChange={e => setInqChatInput(e.target.value)}
                    placeholder="Ketik pesan ke petugas Tata Usaha..."
                    className="flex-1 px-3.5 py-2.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingInqChat || !inqChatInput.trim()}
                    className="p-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 4: SURVEI & SARAN TU ================= */}
        {activeTab === 'survei' && (
          <SurveiPelayananPortalView
            profile={profile}
            initialTicketCode={trackedTicket?.kodeTiket || createdResult?.ticket.kodeTiket || ''}
          />
        )}
      </div>

      {/* Print Modal */}
      {printTicketData && (
        <TicketReceiptPrintModal
          profile={profile}
          ticket={printTicketData.ticket}
          pin={printTicketData.pin}
          settings={settings}
          onClose={() => setPrintTicketData(null)}
        />
      )}
    </div>
  );
};
