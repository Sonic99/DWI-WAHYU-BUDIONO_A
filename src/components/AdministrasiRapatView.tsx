import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ClipboardList,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Link2,
  ListChecks,
  Mail,
  Mic,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import {
  Guru,
  RapatDocumentRecord,
  RapatKategori,
  RapatMediaItem,
  RapatPesertaItem,
  RapatStatusKehadiran,
  RapatTindakLanjutItem,
  RapatTindakLanjutStatus,
  SchoolProfile,
  Tendik,
  User
} from '../types';
import {
  deleteMediaBlob,
  exportRapatAttendanceToExcel,
  exportRapatListToExcel,
  formatHariTanggalIndonesia,
  formatMediaByteSize,
  formatTanggalIndonesia,
  getMediaBlob,
  getStoredRapatRecords,
  RAPAT_KATEGORI_LIST,
  saveMediaBlob,
  saveStoredRapatRecords,
  triggerBlobDownload
} from '../services/rapatPkbStorage';
import { OfficialKopSurat } from './OfficialKopSurat';
import { resolveDirectImageUrl } from './ExamCardBarcode';
import { IndexedImageView } from './IndexedMediaPreview';
import {
  VoiceAnalysisA4Sheet,
  VoiceRecorderStudioPanel
} from './VoiceRecorderStudioPanel';

interface AdministrasiRapatViewProps {
  profile: SchoolProfile;
  currentUser: User | null;
  guruList: Guru[];
  tendikList: Tendik[];
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
}

type RapatSubTab = 'undangan' | 'daftar_hadir' | 'notulen' | 'dokumentasi' | 'rekaman_ai';
type PrintMode = 'none' | 'undangan' | 'daftar_hadir' | 'notulen' | 'dokumentasi' | 'rekaman_ai' | 'paket_lengkap';

const makeId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const STATUS_BADGE: Record<RapatDocumentRecord['status'], string> = {
  Terjadwal: 'bg-blue-50 text-blue-700 border-blue-200',
  Berlangsung: 'bg-amber-50 text-amber-700 border-amber-200',
  Selesai: 'bg-emerald-50 text-emerald-700 border-emerald-200'
};

const KEHADIRAN_BADGE: Record<RapatStatusKehadiran, string> = {
  Hadir: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Izin: 'bg-blue-50 text-blue-700 border-blue-200',
  Sakit: 'bg-amber-50 text-amber-700 border-amber-200',
  Alpha: 'bg-rose-50 text-rose-700 border-rose-200'
};

export const AdministrasiRapatView: React.FC<AdministrasiRapatViewProps> = ({
  profile,
  currentUser,
  guruList,
  tendikList,
  fallbackTtdKsUrl,
  fallbackStempelUrl
}) => {
  const [records, setRecords] = useState<RapatDocumentRecord[]>(() =>
    getStoredRapatRecords()
  );
  const [selectedId, setSelectedId] = useState<string>(() => {
    const initial = getStoredRapatRecords();
    return initial[0]?.id || '';
  });
  const [activeTab, setActiveTab] = useState<RapatSubTab>('undangan');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterKategori, setFilterKategori] = useState<'ALL' | RapatKategori>('ALL');
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [printMode, setPrintMode] = useState<PrintMode>('undangan');
  const [showTtdStempel, setShowTtdStempel] = useState(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Peserta quick add
  const [pesertaSearch, setPesertaSearch] = useState('');
  const [showImportModal, setShowImportModal] = useState(false);
  const [importFilterType, setImportFilterType] = useState<'all' | 'guru' | 'tendik'>('all');
  const [manualNama, setManualNama] = useState('');
  const [manualNip, setManualNip] = useState('');
  const [manualJabatan, setManualJabatan] = useState('');
  const [manualUnit, setManualUnit] = useState(profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya');

  // Agenda input
  const [newAgenda, setNewAgenda] = useState('');

  // Media upload
  const [fotoCaption, setFotoCaption] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [lightboxItem, setLightboxItem] = useState<RapatMediaItem | null>(null);
  const fotoInputRef = useRef<HTMLInputElement>(null);
  const lampiranInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    saveStoredRapatRecords(records);
  }, [records]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(prev => (prev === msg ? null : prev)), 3200);
  };

  const selected = useMemo(
    () => records.find(r => r.id === selectedId) || records[0] || null,
    [records, selectedId]
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter(r => {
      if (filterKategori !== 'ALL' && r.kategoriRapat !== filterKategori) return false;
      if (!q) return true;
      return (
        r.judulRapat.toLowerCase().includes(q) ||
        r.nomorSurat.toLowerCase().includes(q) ||
        r.tempat.toLowerCase().includes(q) ||
        r.pimpinanRapat.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, filterKategori]);

  const updateSelected = (updater: (prev: RapatDocumentRecord) => RapatDocumentRecord) => {
    if (!selected) return;
    setRecords(prev =>
      prev.map(item =>
        item.id === selected.id
          ? { ...updater(item), updatedAt: new Date().toISOString() }
          : item
      )
    );
  };

  const handleCreateMeeting = () => {
    const today = new Date().toISOString().slice(0, 10);
    const nextSeq = String(records.length + 1).padStart(3, '0');
    const created: RapatDocumentRecord = {
      id: makeId('rapat'),
      nomorSurat: `005/${nextSeq}/101.6.1.9/${new Date().getFullYear()}`,
      sifatSurat: 'Penting',
      lampiranSurat: '-',
      perihal: 'Undangan Rapat Dinas',
      judulRapat: `Rapat Koordinasi Baru #${records.length + 1}`,
      kategoriRapat: 'Rapat Dinas',
      tanggalSurat: today,
      hariTanggal: today,
      waktuMulai: '08.30',
      waktuSelesai: '10.30',
      tempat: 'Ruang Rapat SMAN 9 Surabaya',
      kepadaYth: `Bapak/Ibu Guru dan Tenaga Kependidikan\n${profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya'}`,
      pimpinanRapat: profile.kepalaSekolah || 'TRI KURNIAWATI, M.Pd.',
      pimpinanNip: profile.nipKepalaSekolah || '197203251997032003',
      notulis: currentUser?.name || 'DWI WAHYU BUDIONO, S.Sos.',
      notulisNip: '',
      agendaList: ['Pembukaan dan pengarahan', 'Pembahasan pokok agenda', 'Penutup'],
      pembahasan: '',
      keputusan: '',
      tindakLanjutList: [],
      pesertaList: [],
      mediaList: [],
      status: 'Terjadwal',
      catatanUndangan:
        'Mengingat pentingnya acara tersebut, dimohon hadir tepat waktu.',
      tembusan: [`Arsip Tata Usaha ${profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya'}`],
      updatedAt: new Date().toISOString()
    };
    setRecords(prev => [created, ...prev]);
    setSelectedId(created.id);
    setActiveTab('undangan');
    showToast('Rapat baru berhasil dibuat.');
  };

  const handleDeleteMeeting = async (id: string) => {
    const target = records.find(r => r.id === id);
    if (target) {
      for (const m of target.mediaList) {
        if (m.hasBinaryBlob) {
          await deleteMediaBlob(m.id);
        }
      }
      for (const rec of target.rekamanList || []) {
        if (rec.hasBinaryBlob) {
          await deleteMediaBlob(rec.id);
        }
      }
    }
    const next = records.filter(r => r.id !== id);
    setRecords(next);
    setConfirmDeleteId(null);
    if (selectedId === id) {
      setSelectedId(next[0]?.id || '');
    }
    showToast('Dokumen rapat dihapus.');
  };

  const handleAddAgenda = () => {
    const text = newAgenda.trim();
    if (!text) return;
    updateSelected(r => ({ ...r, agendaList: [...r.agendaList, text] }));
    setNewAgenda('');
  };

  const handleRemoveAgenda = (idx: number) => {
    updateSelected(r => ({
      ...r,
      agendaList: r.agendaList.filter((_, i) => i !== idx)
    }));
  };

  const handleAddTindakLanjut = () => {
    const newItem: RapatTindakLanjutItem = {
      id: makeId('tl'),
      uraian: '',
      pic: '',
      tenggat: selected?.hariTanggal || new Date().toISOString().slice(0, 10),
      status: 'Belum'
    };
    updateSelected(r => ({
      ...r,
      tindakLanjutList: [...r.tindakLanjutList, newItem]
    }));
  };

  const handleUpdateTindakLanjut = (
    id: string,
    patch: Partial<RapatTindakLanjutItem>
  ) => {
    updateSelected(r => ({
      ...r,
      tindakLanjutList: r.tindakLanjutList.map(tl =>
        tl.id === id ? { ...tl, ...patch } : tl
      )
    }));
  };

  const handleRemoveTindakLanjut = (id: string) => {
    updateSelected(r => ({
      ...r,
      tindakLanjutList: r.tindakLanjutList.filter(tl => tl.id !== id)
    }));
  };

  const handleAddPesertaManual = () => {
    if (!manualNama.trim()) return;
    const item: RapatPesertaItem = {
      id: makeId('ps'),
      sourceType: 'manual',
      nama: manualNama.trim(),
      nip: manualNip.trim(),
      jabatan: manualJabatan.trim() || 'Peserta Rapat',
      unitKerja: manualUnit.trim() || profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya',
      statusKehadiran: 'Hadir',
      keterangan: ''
    };
    updateSelected(r => ({ ...r, pesertaList: [...r.pesertaList, item] }));
    setManualNama('');
    setManualNip('');
    setManualJabatan('');
    showToast('Peserta berhasil ditambahkan.');
  };

  const handleImportAllStaff = (type: 'guru' | 'tendik') => {
    if (!selected) return;
    const existingKeys = new Set(
      selected.pesertaList.map(p => `${p.sourceType}:${p.sourceId || p.nama.toLowerCase()}`)
    );
    const additions: RapatPesertaItem[] = [];

    if (type === 'guru') {
      guruList.forEach(g => {
        const key = `guru:${g.id}`;
        if (!existingKeys.has(key)) {
          additions.push({
            id: makeId('ps'),
            sourceType: 'guru',
            sourceId: g.id,
            nama: g.nama,
            nip: g.nip || '',
            jabatan: g.mapel ? `Guru ${g.mapel}` : g.jabatan || 'Guru',
            unitKerja: profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya',
            statusKehadiran: 'Hadir',
            keterangan: ''
          });
        }
      });
    } else {
      tendikList.forEach(t => {
        const key = `tendik:${t.id}`;
        if (!existingKeys.has(key)) {
          additions.push({
            id: makeId('ps'),
            sourceType: 'tendik',
            sourceId: t.id,
            nama: t.nama,
            nip: t.nip || '',
            jabatan: t.jabatan || 'Tenaga Kependidikan',
            unitKerja: profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya',
            statusKehadiran: 'Hadir',
            keterangan: ''
          });
        }
      });
    }

    if (additions.length === 0) {
      showToast(`Semua data ${type === 'guru' ? 'guru' : 'tendik'} sudah ada di daftar hadir.`);
      return;
    }

    updateSelected(r => ({
      ...r,
      pesertaList: [...r.pesertaList, ...additions]
    }));
    showToast(`${additions.length} ${type === 'guru' ? 'guru' : 'tendik'} berhasil diimpor.`);
  };

  const handleImportSingleStaff = (
    type: 'guru' | 'tendik',
    sourceId: string,
    nama: string,
    nip: string,
    jabatan: string
  ) => {
    if (!selected) return;
    const exists = selected.pesertaList.some(
      p => p.sourceType === type && p.sourceId === sourceId
    );
    if (exists) {
      showToast(`${nama} sudah terdaftar di daftar hadir.`);
      return;
    }
    const item: RapatPesertaItem = {
      id: makeId('ps'),
      sourceType: type,
      sourceId,
      nama,
      nip,
      jabatan,
      unitKerja: profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya',
      statusKehadiran: 'Hadir',
      keterangan: ''
    };
    updateSelected(r => ({ ...r, pesertaList: [...r.pesertaList, item] }));
    showToast(`${nama} ditambahkan.`);
  };

  const handleUpdatePeserta = (id: string, patch: Partial<RapatPesertaItem>) => {
    updateSelected(r => ({
      ...r,
      pesertaList: r.pesertaList.map(p => (p.id === id ? { ...p, ...patch } : p))
    }));
  };

  const handleMarkAllHadir = () => {
    updateSelected(r => ({
      ...r,
      pesertaList: r.pesertaList.map(p => ({ ...p, statusKehadiran: 'Hadir' }))
    }));
    showToast('Semua peserta ditandai Hadir.');
  };

  const handleUploadMedia = async (
    files: FileList | null,
    kategori: 'foto' | 'lampiran'
  ) => {
    if (!files || files.length === 0 || !selected) return;
    const uploaded: RapatMediaItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const mediaId = makeId(kategori === 'foto' ? 'rfoto' : 'rlamp');
      const meta = await saveMediaBlob(mediaId, f);
      uploaded.push({
        id: mediaId,
        kategori,
        fileName: meta.fileName,
        mimeType: meta.mimeType,
        sizeBytes: meta.sizeBytes,
        caption:
          kategori === 'foto'
            ? fotoCaption.trim() || f.name.replace(/\.[^.]+$/, '')
            : f.name,
        hasBinaryBlob: true,
        uploadedAt: new Date().toISOString()
      });
    }
    updateSelected(r => ({ ...r, mediaList: [...r.mediaList, ...uploaded] }));
    if (kategori === 'foto') setFotoCaption('');
    showToast(`${uploaded.length} ${kategori === 'foto' ? 'foto' : 'lampiran'} berhasil diunggah.`);
  };

  const handleAddExternalLink = () => {
    if (!linkUrl.trim()) return;
    const item: RapatMediaItem = {
      id: makeId('rlink'),
      kategori: 'lampiran',
      fileName: linkTitle.trim() || 'Tautan Lampiran Eksternal',
      mimeType: 'text/uri-list',
      sizeBytes: 0,
      caption: linkTitle.trim() || 'Tautan Dokumen Rapat',
      hasBinaryBlob: false,
      externalUrl: linkUrl.trim(),
      uploadedAt: new Date().toISOString()
    };
    updateSelected(r => ({ ...r, mediaList: [...r.mediaList, item] }));
    setLinkTitle('');
    setLinkUrl('');
    showToast('Tautan lampiran ditambahkan.');
  };

  const handleDeleteMedia = async (media: RapatMediaItem) => {
    if (media.hasBinaryBlob) {
      await deleteMediaBlob(media.id);
    }
    updateSelected(r => ({
      ...r,
      mediaList: r.mediaList.filter(m => m.id !== media.id)
    }));
    showToast('Lampiran dihapus.');
  };

  const handleDownloadMedia = async (media: RapatMediaItem) => {
    if (media.hasBinaryBlob) {
      const rec = await getMediaBlob(media.id);
      if (rec) {
        triggerBlobDownload(rec);
        return;
      }
      showToast('Berkas tidak ditemukan di penyimpanan lokal.');
      return;
    }
    if (media.externalUrl) {
      const a = document.createElement('a');
      a.href = media.externalUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  };

  const handlePrint = (mode: PrintMode) => {
    setPrintMode(mode);
    setShowPrintPreview(true);
  };

  const executeBrowserPrint = () => {
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const ttdSrc = resolveDirectImageUrl(profile.ttdKsUrl || fallbackTtdKsUrl);
  const stempelSrc = resolveDirectImageUrl(profile.stempelUrl || fallbackStempelUrl);

  const filteredPeserta = useMemo(() => {
    if (!selected) return [];
    const q = pesertaSearch.trim().toLowerCase();
    if (!q) return selected.pesertaList;
    return selected.pesertaList.filter(
      p =>
        p.nama.toLowerCase().includes(q) ||
        p.nip.toLowerCase().includes(q) ||
        p.jabatan.toLowerCase().includes(q)
    );
  }, [selected, pesertaSearch]);

  const attendanceStats = useMemo(() => {
    if (!selected) return { total: 0, hadir: 0, izin: 0, sakit: 0, alpha: 0 };
    return {
      total: selected.pesertaList.length,
      hadir: selected.pesertaList.filter(p => p.statusKehadiran === 'Hadir').length,
      izin: selected.pesertaList.filter(p => p.statusKehadiran === 'Izin').length,
      sakit: selected.pesertaList.filter(p => p.statusKehadiran === 'Sakit').length,
      alpha: selected.pesertaList.filter(p => p.statusKehadiran === 'Alpha').length
    };
  }, [selected]);

  const fotoList = useMemo(
    () => (selected ? selected.mediaList.filter(m => m.kategori === 'foto') : []),
    [selected]
  );
  const lampiranList = useMemo(
    () => (selected ? selected.mediaList.filter(m => m.kategori === 'lampiran') : []),
    [selected]
  );

  const staffCandidates = useMemo(() => {
    const out: {
      type: 'guru' | 'tendik';
      id: string;
      nama: string;
      nip: string;
      jabatan: string;
    }[] = [];
    if (importFilterType === 'all' || importFilterType === 'guru') {
      guruList.forEach(g =>
        out.push({
          type: 'guru',
          id: g.id,
          nama: g.nama,
          nip: g.nip || '',
          jabatan: g.mapel ? `Guru ${g.mapel}` : g.jabatan || 'Guru'
        })
      );
    }
    if (importFilterType === 'all' || importFilterType === 'tendik') {
      tendikList.forEach(t =>
        out.push({
          type: 'tendik',
          id: t.id,
          nama: t.nama,
          nip: t.nip || '',
          jabatan: t.jabatan || 'Tendik'
        })
      );
    }
    return out;
  }, [guruList, tendikList, importFilterType]);

  // Render A4 Printable Sections
  const renderUndanganSheet = (r: RapatDocumentRecord) => (
    <div className="bg-white text-black p-8 sm:p-10 print:p-0 w-full max-w-[210mm] mx-auto font-serif text-[12px] leading-relaxed">
      <OfficialKopSurat profile={profile} compact />

      <div className="mt-4 flex justify-between items-start gap-6 text-[12px]">
        <table className="border-collapse">
          <tbody>
            <tr>
              <td className="pr-3 py-0.5 align-top w-20">Nomor</td>
              <td className="pr-2 py-0.5 align-top">:</td>
              <td className="py-0.5 align-top">{r.nomorSurat}</td>
            </tr>
            <tr>
              <td className="pr-3 py-0.5 align-top">Sifat</td>
              <td className="pr-2 py-0.5 align-top">:</td>
              <td className="py-0.5 align-top">{r.sifatSurat}</td>
            </tr>
            <tr>
              <td className="pr-3 py-0.5 align-top">Lampiran</td>
              <td className="pr-2 py-0.5 align-top">:</td>
              <td className="py-0.5 align-top">{r.lampiranSurat}</td>
            </tr>
            <tr>
              <td className="pr-3 py-0.5 align-top">Hal</td>
              <td className="pr-2 py-0.5 align-top">:</td>
              <td className="py-0.5 align-top font-bold">{r.perihal}</td>
            </tr>
          </tbody>
        </table>
        <div className="text-right whitespace-nowrap">
          Surabaya, {formatTanggalIndonesia(r.tanggalSurat)}
        </div>
      </div>

      <div className="mt-6">
        <div>Kepada Yth.</div>
        <div className="whitespace-pre-line font-semibold mt-0.5">{r.kepadaYth}</div>
        <div className="mt-0.5">di {profile.kota || 'Surabaya'}</div>
      </div>

      <div className="mt-6 text-justify">
        <p>Dengan hormat,</p>
        <p className="mt-2 indent-8">
          Dalam rangka kelancaran program kerja dan koordinasi kegiatan di lingkungan{' '}
          {profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya'}, bersama ini kami mengharap
          kehadiran Bapak/Ibu pada kegiatan <strong>{r.judulRapat}</strong> yang akan
          dilaksanakan pada:
        </p>
      </div>

      <table className="mt-4 ml-8 border-collapse text-[12px]">
        <tbody>
          <tr>
            <td className="pr-4 py-1 w-32 align-top">Hari / Tanggal</td>
            <td className="pr-2 py-1 align-top">:</td>
            <td className="py-1 font-semibold">{formatHariTanggalIndonesia(r.hariTanggal)}</td>
          </tr>
          <tr>
            <td className="pr-4 py-1 align-top">Waktu</td>
            <td className="pr-2 py-1 align-top">:</td>
            <td className="py-1">
              {r.waktuMulai} – {r.waktuSelesai} WIB
            </td>
          </tr>
          <tr>
            <td className="pr-4 py-1 align-top">Tempat</td>
            <td className="pr-2 py-1 align-top">:</td>
            <td className="py-1 font-semibold">{r.tempat}</td>
          </tr>
          <tr>
            <td className="pr-4 py-1 align-top">Agenda</td>
            <td className="pr-2 py-1 align-top">:</td>
            <td className="py-1">
              <ol className="list-decimal pl-4 space-y-0.5">
                {r.agendaList.map((ag, i) => (
                  <li key={`u-ag-${i}`}>{ag}</li>
                ))}
              </ol>
            </td>
          </tr>
        </tbody>
      </table>

      <p className="mt-5 text-justify indent-8">
        {r.catatanUndangan ||
          'Mengingat pentingnya acara tersebut, dimohon hadir tepat waktu.'}{' '}
        Demikian undangan ini kami sampaikan, atas perhatian dan kehadirannya diucapkan
        terima kasih.
      </p>

      <div className="mt-10 flex justify-end">
        <div className="w-72 text-center relative">
          <div>Kepala {profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya'},</div>
          <div className="h-24 relative flex items-center justify-center">
            {showTtdStempel && stempelSrc && (
              <img
                src={stempelSrc}
                alt="Stempel Sekolah"
                className="w-24 h-24 object-contain opacity-80 absolute left-4 -top-1 pointer-events-none"
              />
            )}
            {showTtdStempel && ttdSrc && (
              <img
                src={ttdSrc}
                alt="TTD Kepala Sekolah"
                className="h-20 w-auto object-contain relative z-10 pointer-events-none"
              />
            )}
          </div>
          <div className="font-bold underline">{profile.kepalaSekolah || r.pimpinanRapat}</div>
          <div>NIP. {profile.nipKepalaSekolah || r.pimpinanNip || '-'}</div>
        </div>
      </div>

      {r.tembusan && r.tembusan.length > 0 && (
        <div className="mt-8 text-[11px]">
          <div className="font-bold underline">Tembusan:</div>
          <ol className="list-decimal pl-4 mt-1">
            {r.tembusan.map((t, i) => (
              <li key={`tmb-${i}`}>{t}</li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );

  const renderDaftarHadirSheet = (r: RapatDocumentRecord) => (
    <div className="bg-white text-black p-8 sm:p-10 print:p-0 w-full max-w-[210mm] mx-auto font-serif text-[11.5px] leading-snug">
      <OfficialKopSurat profile={profile} compact />
      <div className="text-center mt-3 mb-4">
        <h2 className="text-[14px] font-bold uppercase tracking-wide underline">
          Daftar Hadir Rapat
        </h2>
        <div className="text-[12px] font-semibold mt-1">{r.judulRapat}</div>
      </div>

      <table className="mb-4 text-[11.5px] border-collapse">
        <tbody>
          <tr>
            <td className="pr-3 py-0.5 w-32">Hari / Tanggal</td>
            <td className="pr-2 py-0.5">:</td>
            <td className="py-0.5 font-semibold">{formatHariTanggalIndonesia(r.hariTanggal)}</td>
          </tr>
          <tr>
            <td className="pr-3 py-0.5">Waktu</td>
            <td className="pr-2 py-0.5">:</td>
            <td className="py-0.5">
              {r.waktuMulai} – {r.waktuSelesai} WIB
            </td>
          </tr>
          <tr>
            <td className="pr-3 py-0.5">Tempat</td>
            <td className="pr-2 py-0.5">:</td>
            <td className="py-0.5">{r.tempat}</td>
          </tr>
          <tr>
            <td className="pr-3 py-0.5">Nomor Undangan</td>
            <td className="pr-2 py-0.5">:</td>
            <td className="py-0.5">{r.nomorSurat}</td>
          </tr>
        </tbody>
      </table>

      <table className="w-full border-collapse border border-black text-[11px]">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-black px-2 py-1.5 w-9 text-center">No</th>
            <th className="border border-black px-2 py-1.5 text-left">Nama Lengkap</th>
            <th className="border border-black px-2 py-1.5 text-left w-36">NIP</th>
            <th className="border border-black px-2 py-1.5 text-left w-36">Jabatan</th>
            <th className="border border-black px-2 py-1.5 text-center w-20">Status</th>
            <th className="border border-black px-2 py-1.5 text-center w-28">Tanda Tangan</th>
          </tr>
        </thead>
        <tbody>
          {r.pesertaList.length === 0 ? (
            <tr>
              <td colSpan={6} className="border border-black px-3 py-6 text-center italic">
                Belum ada peserta tercatat.
              </td>
            </tr>
          ) : (
            r.pesertaList.map((p, idx) => (
              <tr key={p.id} className="h-9">
                <td className="border border-black px-2 py-1 text-center">{idx + 1}</td>
                <td className="border border-black px-2 py-1 font-medium">{p.nama}</td>
                <td className="border border-black px-2 py-1">{p.nip || '-'}</td>
                <td className="border border-black px-2 py-1">{p.jabatan || '-'}</td>
                <td className="border border-black px-2 py-1 text-center">
                  {p.statusKehadiran}
                </td>
                <td className="border border-black px-2 py-1 text-[10px] text-slate-500">
                  <div className={idx % 2 === 0 ? 'text-left' : 'text-right'}>
                    {idx + 1}. ...............
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      <div className="mt-3 text-[11px]">
        Rekapitulasi: Total <strong>{r.pesertaList.length}</strong> peserta · Hadir:{' '}
        <strong>{r.pesertaList.filter(p => p.statusKehadiran === 'Hadir').length}</strong> · Izin:{' '}
        <strong>{r.pesertaList.filter(p => p.statusKehadiran === 'Izin').length}</strong> · Sakit:{' '}
        <strong>{r.pesertaList.filter(p => p.statusKehadiran === 'Sakit').length}</strong> · Alpha:{' '}
        <strong>{r.pesertaList.filter(p => p.statusKehadiran === 'Alpha').length}</strong>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-8 text-center">
        <div>
          <div>Mengetahui,</div>
          <div>Kepala Sekolah</div>
          <div className="h-20 relative flex items-center justify-center">
            {showTtdStempel && stempelSrc && (
              <img
                src={stempelSrc}
                alt="Stempel"
                className="w-20 h-20 object-contain opacity-80 absolute left-8 pointer-events-none"
              />
            )}
            {showTtdStempel && ttdSrc && (
              <img
                src={ttdSrc}
                alt="TTD KS"
                className="h-16 w-auto object-contain relative z-10 pointer-events-none"
              />
            )}
          </div>
          <div className="font-bold underline">{profile.kepalaSekolah || r.pimpinanRapat}</div>
          <div>NIP. {profile.nipKepalaSekolah || r.pimpinanNip || '-'}</div>
        </div>
        <div>
          <div>Surabaya, {formatTanggalIndonesia(r.hariTanggal)}</div>
          <div>Notulis Rapat</div>
          <div className="h-20" />
          <div className="font-bold underline">{r.notulis || '-'}</div>
          <div>NIP. {r.notulisNip || '-'}</div>
        </div>
      </div>
    </div>
  );

  const renderNotulenSheet = (r: RapatDocumentRecord) => (
    <div className="bg-white text-black p-8 sm:p-10 print:p-0 w-full max-w-[210mm] mx-auto font-serif text-[12px] leading-relaxed">
      <OfficialKopSurat profile={profile} compact />
      <div className="text-center mt-3 mb-4">
        <h2 className="text-[14px] font-bold uppercase tracking-wide underline">
          Notulen Rapat
        </h2>
        <div className="text-[12px] font-semibold mt-1">{r.judulRapat}</div>
      </div>

      <table className="w-full border-collapse border border-black text-[11.5px] mb-4">
        <tbody>
          <tr>
            <td className="border border-black px-2.5 py-1.5 w-40 bg-slate-50 font-semibold">
              Kategori / Nomor Surat
            </td>
            <td className="border border-black px-2.5 py-1.5">
              {r.kategoriRapat} — {r.nomorSurat}
            </td>
          </tr>
          <tr>
            <td className="border border-black px-2.5 py-1.5 bg-slate-50 font-semibold">
              Hari / Tanggal & Waktu
            </td>
            <td className="border border-black px-2.5 py-1.5">
              {formatHariTanggalIndonesia(r.hariTanggal)}, pukul {r.waktuMulai} – {r.waktuSelesai} WIB
            </td>
          </tr>
          <tr>
            <td className="border border-black px-2.5 py-1.5 bg-slate-50 font-semibold">
              Tempat
            </td>
            <td className="border border-black px-2.5 py-1.5">{r.tempat}</td>
          </tr>
          <tr>
            <td className="border border-black px-2.5 py-1.5 bg-slate-50 font-semibold">
              Pimpinan Rapat
            </td>
            <td className="border border-black px-2.5 py-1.5">
              {r.pimpinanRapat} {r.pimpinanNip ? `(NIP. ${r.pimpinanNip})` : ''}
            </td>
          </tr>
          <tr>
            <td className="border border-black px-2.5 py-1.5 bg-slate-50 font-semibold">
              Notulis
            </td>
            <td className="border border-black px-2.5 py-1.5">
              {r.notulis} {r.notulisNip ? `(NIP. ${r.notulisNip})` : ''}
            </td>
          </tr>
          <tr>
            <td className="border border-black px-2.5 py-1.5 bg-slate-50 font-semibold">
              Jumlah Kehadiran
            </td>
            <td className="border border-black px-2.5 py-1.5">
              Hadir {r.pesertaList.filter(p => p.statusKehadiran === 'Hadir').length} dari{' '}
              {r.pesertaList.length} peserta tercatat
            </td>
          </tr>
        </tbody>
      </table>

      <div className="mb-4">
        <div className="font-bold uppercase text-[11.5px] mb-1">A. Agenda Rapat</div>
        <ol className="list-decimal pl-5 space-y-0.5 text-[11.5px]">
          {r.agendaList.map((ag, i) => (
            <li key={`n-ag-${i}`}>{ag}</li>
          ))}
        </ol>
      </div>

      <div className="mb-4">
        <div className="font-bold uppercase text-[11.5px] mb-1">B. Jalannya Pembahasan</div>
        <div className="whitespace-pre-line text-justify border border-black/40 p-3 min-h-[70px] text-[11.5px]">
          {r.pembahasan || '-'}
        </div>
      </div>

      <div className="mb-4">
        <div className="font-bold uppercase text-[11.5px] mb-1">C. Keputusan / Kesimpulan</div>
        <div className="whitespace-pre-line text-justify border border-black/40 p-3 min-h-[60px] text-[11.5px]">
          {r.keputusan || '-'}
        </div>
      </div>

      <div className="mb-6">
        <div className="font-bold uppercase text-[11.5px] mb-1">D. Rencana Tindak Lanjut</div>
        <table className="w-full border-collapse border border-black text-[11px]">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-black px-2 py-1 w-9 text-center">No</th>
              <th className="border border-black px-2 py-1 text-left">Uraian Tindak Lanjut</th>
              <th className="border border-black px-2 py-1 text-left w-36">PIC</th>
              <th className="border border-black px-2 py-1 text-center w-28">Tenggat</th>
              <th className="border border-black px-2 py-1 text-center w-20">Status</th>
            </tr>
          </thead>
          <tbody>
            {r.tindakLanjutList.length === 0 ? (
              <tr>
                <td colSpan={5} className="border border-black px-2 py-3 text-center italic">
                  Tidak ada catatan tindak lanjut.
                </td>
              </tr>
            ) : (
              r.tindakLanjutList.map((tl, idx) => (
                <tr key={tl.id}>
                  <td className="border border-black px-2 py-1 text-center">{idx + 1}</td>
                  <td className="border border-black px-2 py-1">{tl.uraian || '-'}</td>
                  <td className="border border-black px-2 py-1">{tl.pic || '-'}</td>
                  <td className="border border-black px-2 py-1 text-center">
                    {formatTanggalIndonesia(tl.tenggat)}
                  </td>
                  <td className="border border-black px-2 py-1 text-center">{tl.status}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-8 text-center">
        <div>
          <div>Pimpinan Rapat / Kepala Sekolah</div>
          <div className="h-20 relative flex items-center justify-center">
            {showTtdStempel && stempelSrc && (
              <img
                src={stempelSrc}
                alt="Stempel"
                className="w-20 h-20 object-contain opacity-80 absolute left-8 pointer-events-none"
              />
            )}
            {showTtdStempel && ttdSrc && (
              <img
                src={ttdSrc}
                alt="TTD KS"
                className="h-16 w-auto object-contain relative z-10 pointer-events-none"
              />
            )}
          </div>
          <div className="font-bold underline">{r.pimpinanRapat}</div>
          <div>NIP. {r.pimpinanNip || '-'}</div>
        </div>
        <div>
          <div>Surabaya, {formatTanggalIndonesia(r.hariTanggal)}</div>
          <div>Notulis Rapat</div>
          <div className="h-20" />
          <div className="font-bold underline">{r.notulis}</div>
          <div>NIP. {r.notulisNip || '-'}</div>
        </div>
      </div>
    </div>
  );

  const renderDokumentasiSheet = (r: RapatDocumentRecord) => {
    const fotos = r.mediaList.filter(m => m.kategori === 'foto');
    return (
      <div className="bg-white text-black p-8 sm:p-10 print:p-0 w-full max-w-[210mm] mx-auto font-serif text-[12px]">
        <OfficialKopSurat profile={profile} compact />
        <div className="text-center mt-3 mb-5">
          <h2 className="text-[14px] font-bold uppercase tracking-wide underline">
            Dokumentasi Foto Kegiatan Rapat
          </h2>
          <div className="text-[12px] font-semibold mt-1">{r.judulRapat}</div>
          <div className="text-[11px] text-slate-700 mt-0.5">
            {formatHariTanggalIndonesia(r.hariTanggal)} · {r.tempat}
          </div>
        </div>

        {fotos.length === 0 ? (
          <div className="border border-dashed border-black/40 p-10 text-center italic">
            Belum ada foto dokumentasi kegiatan yang diunggah.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            {fotos.map((f, i) => (
              <div key={f.id} className="border border-black/60 p-2 break-inside-avoid">
                <IndexedImageView
                  mediaId={f.id}
                  hasBinaryBlob={f.hasBinaryBlob}
                  externalUrl={f.externalUrl}
                  alt={f.caption}
                  className="w-full h-48 object-cover"
                />
                <div className="mt-1.5 text-[11px] text-center font-medium">
                  Foto {i + 1}: {f.caption || f.fileName}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                Administrasi & Dokumentasi Rapat
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Kelola Undangan Rapat, Daftar Hadir, Catatan Notulen, Rencana Tindak Lanjut, serta Foto & Lampiran siap cetak A4.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => exportRapatListToExcel(records)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              Rekap Excel
            </button>
            {selected && (
              <button
                onClick={() => handlePrint('paket_lengkap')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Paket Lengkap A4
              </button>
            )}
            <button
              onClick={handleCreateMeeting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Buat Rapat Baru
            </button>
          </div>
        </div>
      </div>

      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-xs font-medium flex items-center gap-2 print:hidden">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {toastMsg}
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 print:hidden">
        {/* Meeting List Sidebar */}
        <div className="lg:col-span-4 xl:col-span-3 space-y-3">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Cari rapat, nomor, tempat..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
            <select
              value={filterKategori}
              onChange={e => setFilterKategori(e.target.value as 'ALL' | RapatKategori)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700"
            >
              <option value="ALL">Semua Kategori Rapat</option>
              {RAPAT_KATEGORI_LIST.map(k => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>

            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {filteredRecords.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400">
                  Belum ada arsip rapat yang cocok.
                </div>
              ) : (
                filteredRecords.map(r => {
                  const isActive = selected?.id === r.id;
                  return (
                    <div
                      key={r.id}
                      onClick={() => setSelectedId(r.id)}
                      className={`p-3 rounded-xl border cursor-pointer transition-all ${
                        isActive
                          ? 'bg-blue-50/80 border-blue-400 shadow-sm'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-white text-slate-600 border-slate-200">
                          {r.kategoriRapat}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${STATUS_BADGE[r.status]}`}
                        >
                          {r.status}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-900 mt-2 line-clamp-2">
                        {r.judulRapat}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        {formatTanggalIndonesia(r.hariTanggal)} · {r.waktuMulai} WIB
                      </div>
                      <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-[10px] text-slate-500">
                        <span>{r.pesertaList.length} peserta</span>
                        <span>
                          {r.mediaList.filter(m => m.kategori === 'foto').length} foto
                        </span>
                        {confirmDeleteId === r.id ? (
                          <span
                            className="inline-flex items-center gap-1"
                            onClick={e => e.stopPropagation()}
                          >
                            <button
                              onClick={() => handleDeleteMeeting(r.id)}
                              className="text-rose-600 font-bold hover:underline cursor-pointer"
                            >
                              Hapus
                            </button>
                            <button
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-slate-500 hover:underline cursor-pointer"
                            >
                              Batal
                            </button>
                          </span>
                        ) : (
                          <button
                            onClick={e => {
                              e.stopPropagation();
                              setConfirmDeleteId(r.id);
                            }}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Hapus rapat"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Active Meeting Editor */}
        <div className="lg:col-span-8 xl:col-span-9">
          {!selected ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <ClipboardList className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-600">
                Pilih rapat atau klik &ldquo;Buat Rapat Baru&rdquo; untuk memulai.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              {/* Sub-tab Bar */}
              <div className="border-b border-slate-200 bg-slate-50/70 px-4 pt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1">
                  {[
                    { id: 'undangan' as RapatSubTab, label: 'Undangan Rapat', icon: Mail },
                    {
                      id: 'daftar_hadir' as RapatSubTab,
                      label: `Daftar Hadir (${selected.pesertaList.length})`,
                      icon: Users
                    },
                    { id: 'notulen' as RapatSubTab, label: 'Catatan Notulen', icon: FileText },
                    {
                      id: 'dokumentasi' as RapatSubTab,
                      label: `Foto & Lampiran (${selected.mediaList.length})`,
                      icon: Camera
                    },
                    {
                      id: 'rekaman_ai' as RapatSubTab,
                      label: `Rekaman & Analisa AI${(selected.rekamanList?.length || 0) > 0 ? ` (${selected.rekamanList?.length})` : ''}`,
                      icon: Mic
                    }
                  ].map(tab => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-t-xl border-b-2 transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-blue-700 border-blue-600'
                            : 'text-slate-600 border-transparent hover:text-slate-900'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2 pb-2">
                  <button
                    onClick={() => handlePrint(activeTab)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Cetak A4
                  </button>
                </div>
              </div>

              <div className="p-4 sm:p-6 space-y-5">
                {/* Tab 1: Undangan Rapat */}
                {activeTab === 'undangan' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Judul / Nama Rapat
                        </label>
                        <input
                          type="text"
                          value={selected.judulRapat}
                          onChange={e =>
                            updateSelected(r => ({ ...r, judulRapat: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Status Rapat
                        </label>
                        <select
                          value={selected.status}
                          onChange={e =>
                            updateSelected(r => ({
                              ...r,
                              status: e.target.value as RapatDocumentRecord['status']
                            }))
                          }
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
                        >
                          <option value="Terjadwal">Terjadwal</option>
                          <option value="Berlangsung">Berlangsung</option>
                          <option value="Selesai">Selesai</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Nomor Surat Undangan
                        </label>
                        <input
                          type="text"
                          value={selected.nomorSurat}
                          onChange={e =>
                            updateSelected(r => ({ ...r, nomorSurat: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Kategori Rapat
                        </label>
                        <select
                          value={selected.kategoriRapat}
                          onChange={e =>
                            updateSelected(r => ({
                              ...r,
                              kategoriRapat: e.target.value as RapatKategori
                            }))
                          }
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
                        >
                          {RAPAT_KATEGORI_LIST.map(k => (
                            <option key={k} value={k}>
                              {k}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Sifat / Lampiran
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={selected.sifatSurat}
                            onChange={e =>
                              updateSelected(r => ({ ...r, sifatSurat: e.target.value }))
                            }
                            placeholder="Penting"
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                          />
                          <input
                            type="text"
                            value={selected.lampiranSurat}
                            onChange={e =>
                              updateSelected(r => ({ ...r, lampiranSurat: e.target.value }))
                            }
                            placeholder="-"
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Tanggal Surat
                        </label>
                        <input
                          type="date"
                          value={selected.tanggalSurat}
                          onChange={e =>
                            updateSelected(r => ({ ...r, tanggalSurat: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Tanggal Pelaksanaan
                        </label>
                        <input
                          type="date"
                          value={selected.hariTanggal}
                          onChange={e =>
                            updateSelected(r => ({ ...r, hariTanggal: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Waktu (Mulai – Selesai)
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={selected.waktuMulai}
                            onChange={e =>
                              updateSelected(r => ({ ...r, waktuMulai: e.target.value }))
                            }
                            placeholder="08.30"
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                          />
                          <input
                            type="text"
                            value={selected.waktuSelesai}
                            onChange={e =>
                              updateSelected(r => ({ ...r, waktuSelesai: e.target.value }))
                            }
                            placeholder="11.00"
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                          />
                        </div>
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Perihal Surat
                        </label>
                        <input
                          type="text"
                          value={selected.perihal}
                          onChange={e =>
                            updateSelected(r => ({ ...r, perihal: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Tempat Pelaksanaan
                        </label>
                        <input
                          type="text"
                          value={selected.tempat}
                          onChange={e =>
                            updateSelected(r => ({ ...r, tempat: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Kepada Yth. (baris baru diperbolehkan)
                        </label>
                        <textarea
                          rows={3}
                          value={selected.kepadaYth}
                          onChange={e =>
                            updateSelected(r => ({ ...r, kepadaYth: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Catatan Penutup Undangan
                        </label>
                        <textarea
                          rows={3}
                          value={selected.catatanUndangan || ''}
                          onChange={e =>
                            updateSelected(r => ({ ...r, catatanUndangan: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                        />
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/60 space-y-2.5">
                      <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <ListChecks className="w-4 h-4 text-blue-600" />
                        Susunan Agenda Rapat
                      </div>
                      <ol className="space-y-1.5">
                        {selected.agendaList.map((ag, idx) => (
                          <li
                            key={`ag-${idx}`}
                            className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs"
                          >
                            <span className="font-bold text-slate-500 w-5">{idx + 1}.</span>
                            <input
                              type="text"
                              value={ag}
                              onChange={e =>
                                updateSelected(r => ({
                                  ...r,
                                  agendaList: r.agendaList.map((item, i) =>
                                    i === idx ? e.target.value : item
                                  )
                                }))
                              }
                              className="flex-1 bg-transparent focus:outline-none"
                            />
                            <button
                              onClick={() => handleRemoveAgenda(idx)}
                              className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </li>
                        ))}
                      </ol>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newAgenda}
                          onChange={e => setNewAgenda(e.target.value)}
                          onKeyDown={e => e.key === 'Enter' && handleAddAgenda()}
                          placeholder="Tambah poin agenda baru..."
                          className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                        />
                        <button
                          onClick={handleAddAgenda}
                          className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                        >
                          Tambah
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab 2: Daftar Hadir */}
                {activeTab === 'daftar_hadir' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {[
                        { label: 'Total', value: attendanceStats.total, cls: 'bg-slate-50 text-slate-900 border-slate-200' },
                        { label: 'Hadir', value: attendanceStats.hadir, cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
                        { label: 'Izin', value: attendanceStats.izin, cls: 'bg-blue-50 text-blue-800 border-blue-200' },
                        { label: 'Sakit', value: attendanceStats.sakit, cls: 'bg-amber-50 text-amber-800 border-amber-200' },
                        { label: 'Alpha', value: attendanceStats.alpha, cls: 'bg-rose-50 text-rose-800 border-rose-200' }
                      ].map(st => (
                        <div key={st.label} className={`rounded-xl border px-3 py-2 text-center ${st.cls}`}>
                          <div className="text-[11px] font-medium opacity-80">{st.label}</div>
                          <div className="text-lg font-bold">{st.value}</div>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => handleImportAllStaff('guru')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Impor Semua Guru ({guruList.length})
                      </button>
                      <button
                        onClick={() => handleImportAllStaff('tendik')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Impor Semua Tendik ({tendikList.length})
                      </button>
                      <button
                        onClick={() => setShowImportModal(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
                      >
                        Pilih Per Orang
                      </button>
                      <button
                        onClick={handleMarkAllHadir}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 cursor-pointer"
                      >
                        Tandai Semua Hadir
                      </button>
                      <button
                        onClick={() => exportRapatAttendanceToExcel(selected)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer ml-auto"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                        Export Excel
                      </button>
                    </div>

                    {/* Add Manual Row */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-4">
                        <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                          Tambah Peserta Manual (Nama)
                        </label>
                        <input
                          type="text"
                          value={manualNama}
                          onChange={e => setManualNama(e.target.value)}
                          placeholder="Nama lengkap..."
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                          NIP / ID
                        </label>
                        <input
                          type="text"
                          value={manualNip}
                          onChange={e => setManualNip(e.target.value)}
                          placeholder="Opsional"
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                          Jabatan / Unsur
                        </label>
                        <input
                          type="text"
                          value={manualJabatan}
                          onChange={e => setManualJabatan(e.target.value)}
                          placeholder="Komite / Guru / Staf"
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <button
                          onClick={handleAddPesertaManual}
                          className="w-full px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                        >
                          + Tambah
                        </button>
                      </div>
                    </div>

                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
                      <input
                        type="text"
                        value={pesertaSearch}
                        onChange={e => setPesertaSearch(e.target.value)}
                        placeholder="Filter daftar hadir..."
                        className="w-full sm:w-72 pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200"
                      />
                    </div>

                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 text-slate-600">
                          <tr>
                            <th className="px-3 py-2 text-center w-10">No</th>
                            <th className="px-3 py-2 text-left">Nama</th>
                            <th className="px-3 py-2 text-left">NIP</th>
                            <th className="px-3 py-2 text-left">Jabatan</th>
                            <th className="px-3 py-2 text-center w-32">Kehadiran</th>
                            <th className="px-3 py-2 text-left w-40">Keterangan</th>
                            <th className="px-3 py-2 text-center w-10">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredPeserta.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="px-3 py-8 text-center text-slate-400">
                                Belum ada peserta di daftar hadir.
                              </td>
                            </tr>
                          ) : (
                            filteredPeserta.map((p, idx) => (
                              <tr key={p.id} className="hover:bg-slate-50/70">
                                <td className="px-3 py-2 text-center text-slate-500">{idx + 1}</td>
                                <td className="px-3 py-2 font-semibold text-slate-800">{p.nama}</td>
                                <td className="px-3 py-2 text-slate-600">{p.nip || '-'}</td>
                                <td className="px-3 py-2 text-slate-600">{p.jabatan || '-'}</td>
                                <td className="px-3 py-2 text-center">
                                  <select
                                    value={p.statusKehadiran}
                                    onChange={e =>
                                      handleUpdatePeserta(p.id, {
                                        statusKehadiran: e.target.value as RapatStatusKehadiran
                                      })
                                    }
                                    className={`px-2 py-1 text-[11px] font-semibold rounded-lg border cursor-pointer ${KEHADIRAN_BADGE[p.statusKehadiran]}`}
                                  >
                                    <option value="Hadir">Hadir</option>
                                    <option value="Izin">Izin</option>
                                    <option value="Sakit">Sakit</option>
                                    <option value="Alpha">Alpha</option>
                                  </select>
                                </td>
                                <td className="px-3 py-2">
                                  <input
                                    type="text"
                                    value={p.keterangan || ''}
                                    onChange={e =>
                                      handleUpdatePeserta(p.id, { keterangan: e.target.value })
                                    }
                                    placeholder="-"
                                    className="w-full px-2 py-1 text-xs rounded border border-slate-200 bg-white"
                                  />
                                </td>
                                <td className="px-3 py-2 text-center">
                                  <button
                                    onClick={() =>
                                      updateSelected(r => ({
                                        ...r,
                                        pesertaList: r.pesertaList.filter(x => x.id !== p.id)
                                      }))
                                    }
                                    className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Tab 3: Catatan Notulen */}
                {activeTab === 'notulen' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Pimpinan Rapat
                        </label>
                        <input
                          type="text"
                          value={selected.pimpinanRapat}
                          onChange={e =>
                            updateSelected(r => ({ ...r, pimpinanRapat: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          NIP Pimpinan Rapat
                        </label>
                        <input
                          type="text"
                          value={selected.pimpinanNip}
                          onChange={e =>
                            updateSelected(r => ({ ...r, pimpinanNip: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Notulis Rapat
                        </label>
                        <input
                          type="text"
                          value={selected.notulis}
                          onChange={e =>
                            updateSelected(r => ({ ...r, notulis: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          NIP Notulis
                        </label>
                        <input
                          type="text"
                          value={selected.notulisNip}
                          onChange={e =>
                            updateSelected(r => ({ ...r, notulisNip: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Jalannya Pembahasan / Catatan Notulen
                      </label>
                      <textarea
                        rows={6}
                        value={selected.pembahasan}
                        onChange={e =>
                          updateSelected(r => ({ ...r, pembahasan: e.target.value }))
                        }
                        placeholder="Tuliskan ringkasan jalannya rapat, poin penting, masukan peserta, dan dinamika pembahasan..."
                        className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-200 leading-relaxed"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Keputusan / Kesimpulan Rapat
                      </label>
                      <textarea
                        rows={4}
                        value={selected.keputusan}
                        onChange={e =>
                          updateSelected(r => ({ ...r, keputusan: e.target.value }))
                        }
                        placeholder="1. Keputusan pertama...&#10;2. Keputusan kedua..."
                        className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-200 leading-relaxed"
                      />
                    </div>

                    <div className="rounded-xl border border-slate-200 overflow-hidden">
                      <div className="bg-slate-50 px-4 py-2.5 flex items-center justify-between border-b border-slate-200">
                        <span className="text-xs font-bold text-slate-800">
                          Rencana Tindak Lanjut (RTL)
                        </span>
                        <button
                          onClick={handleAddTindakLanjut}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Tambah RTL
                        </button>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead className="bg-slate-50/70 text-slate-600">
                            <tr>
                              <th className="px-3 py-2 text-left">Uraian Tindak Lanjut</th>
                              <th className="px-3 py-2 text-left w-44">Penanggung Jawab (PIC)</th>
                              <th className="px-3 py-2 text-center w-36">Tenggat</th>
                              <th className="px-3 py-2 text-center w-28">Status</th>
                              <th className="px-3 py-2 text-center w-10">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {selected.tindakLanjutList.length === 0 ? (
                              <tr>
                                <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                                  Belum ada rencana tindak lanjut.
                                </td>
                              </tr>
                            ) : (
                              selected.tindakLanjutList.map(tl => (
                                <tr key={tl.id}>
                                  <td className="px-3 py-2">
                                    <input
                                      type="text"
                                      value={tl.uraian}
                                      onChange={e =>
                                        handleUpdateTindakLanjut(tl.id, { uraian: e.target.value })
                                      }
                                      placeholder="Uraian kegiatan..."
                                      className="w-full px-2 py-1 text-xs rounded border border-slate-200"
                                    />
                                  </td>
                                  <td className="px-3 py-2">
                                    <input
                                      type="text"
                                      value={tl.pic}
                                      onChange={e =>
                                        handleUpdateTindakLanjut(tl.id, { pic: e.target.value })
                                      }
                                      placeholder="Nama / Jabatan"
                                      className="w-full px-2 py-1 text-xs rounded border border-slate-200"
                                    />
                                  </td>
                                  <td className="px-3 py-2">
                                    <input
                                      type="date"
                                      value={tl.tenggat}
                                      onChange={e =>
                                        handleUpdateTindakLanjut(tl.id, { tenggat: e.target.value })
                                      }
                                      className="w-full px-2 py-1 text-xs rounded border border-slate-200"
                                    />
                                  </td>
                                  <td className="px-3 py-2">
                                    <select
                                      value={tl.status}
                                      onChange={e =>
                                        handleUpdateTindakLanjut(tl.id, {
                                          status: e.target.value as RapatTindakLanjutStatus
                                        })
                                      }
                                      className="w-full px-2 py-1 text-xs rounded border border-slate-200 bg-white"
                                    >
                                      <option value="Belum">Belum</option>
                                      <option value="Proses">Proses</option>
                                      <option value="Selesai">Selesai</option>
                                    </select>
                                  </td>
                                  <td className="px-3 py-2 text-center">
                                    <button
                                      onClick={() => handleRemoveTindakLanjut(tl.id)}
                                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab 4: Foto & Lampiran */}
                {activeTab === 'dokumentasi' && (
                  <div className="space-y-6">
                    {/* Foto Kegiatan */}
                    <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                            <ImageIcon className="w-4 h-4 text-blue-600" />
                            Dokumentasi Foto Kegiatan ({fotoList.length})
                          </h3>
                          <p className="text-[11px] text-slate-500">
                            Tersimpan aman di penyimpanan lokal browser (IndexedDB), siap dicetak pada lembar A4 dokumentasi.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={fotoCaption}
                          onChange={e => setFotoCaption(e.target.value)}
                          placeholder="Keterangan foto (opsional, mis. Pengarahan Kepala Sekolah)..."
                          className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200"
                        />
                        <input
                          ref={fotoInputRef}
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={e => {
                            handleUploadMedia(e.target.files, 'foto');
                            e.target.value = '';
                          }}
                        />
                        <button
                          onClick={() => fotoInputRef.current?.click()}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-blue-600 text-white hover:bg-blue-700 cursor-pointer shrink-0"
                        >
                          <Upload className="w-4 h-4" />
                          Unggah Foto
                        </button>
                      </div>

                      {fotoList.length === 0 ? (
                        <div className="border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-400">
                          Belum ada foto dokumentasi kegiatan rapat.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          {fotoList.map(foto => (
                            <div
                              key={foto.id}
                              className="rounded-xl border border-slate-200 overflow-hidden bg-white shadow-sm"
                            >
                              <div
                                className="cursor-pointer relative group"
                                onClick={() => setLightboxItem(foto)}
                              >
                                <IndexedImageView
                                  mediaId={foto.id}
                                  hasBinaryBlob={foto.hasBinaryBlob}
                                  externalUrl={foto.externalUrl}
                                  alt={foto.caption}
                                  className="w-full h-40 object-cover"
                                />
                                <div className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/30 transition-colors flex items-center justify-center">
                                  <Eye className="w-6 h-6 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                                </div>
                              </div>
                              <div className="p-2.5 space-y-1.5">
                                <input
                                  type="text"
                                  value={foto.caption}
                                  onChange={e =>
                                    updateSelected(r => ({
                                      ...r,
                                      mediaList: r.mediaList.map(m =>
                                        m.id === foto.id ? { ...m, caption: e.target.value } : m
                                      )
                                    }))
                                  }
                                  className="w-full text-xs font-medium text-slate-800 border-b border-transparent focus:border-blue-400 focus:outline-none"
                                />
                                <div className="flex items-center justify-between text-[10px] text-slate-400">
                                  <span>{formatMediaByteSize(foto.sizeBytes)}</span>
                                  <div className="flex items-center gap-2">
                                    <button
                                      onClick={() => handleDownloadMedia(foto)}
                                      className="hover:text-blue-600 cursor-pointer"
                                      title="Unduh"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      onClick={() => handleDeleteMedia(foto)}
                                      className="hover:text-rose-600 cursor-pointer"
                                      title="Hapus"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Lampiran Dokumen & Tautan */}
                    <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                          <FileText className="w-4 h-4 text-indigo-600" />
                          Lampiran Dokumen / Bahan Rapat ({lampiranList.length})
                        </h3>
                        <input
                          ref={lampiranInputRef}
                          type="file"
                          multiple
                          className="hidden"
                          onChange={e => {
                            handleUploadMedia(e.target.files, 'lampiran');
                            e.target.value = '';
                          }}
                        />
                        <button
                          onClick={() => lampiranInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Unggah File (PDF/DOCX/PPT/XLS)
                        </button>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={linkTitle}
                          onChange={e => setLinkTitle(e.target.value)}
                          placeholder="Judul tautan (mis. Folder Drive Bahan Rapat)"
                          className="sm:w-64 px-3 py-1.5 text-xs rounded-lg border border-slate-200"
                        />
                        <input
                          type="url"
                          value={linkUrl}
                          onChange={e => setLinkUrl(e.target.value)}
                          placeholder="https://drive.google.com/..."
                          className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200"
                        />
                        <button
                          onClick={handleAddExternalLink}
                          className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 text-white hover:bg-slate-700 cursor-pointer"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          Tambah Tautan
                        </button>
                      </div>

                      {lampiranList.length === 0 ? (
                        <div className="text-center py-4 text-xs text-slate-400">
                          Belum ada lampiran berkas atau tautan.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                          {lampiranList.map(l => (
                            <div
                              key={l.id}
                              className="px-3 py-2.5 flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                {l.externalUrl ? (
                                  <Link2 className="w-4 h-4 text-blue-600 shrink-0" />
                                ) : (
                                  <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                                )}
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-800 truncate">
                                    {l.caption || l.fileName}
                                  </div>
                                  <div className="text-[11px] text-slate-400 truncate">
                                    {l.externalUrl
                                      ? l.externalUrl
                                      : `${l.fileName} · ${formatMediaByteSize(l.sizeBytes)}`}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  onClick={() => handleDownloadMedia(l)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
                                >
                                  {l.externalUrl ? (
                                    <>
                                      <ExternalLink className="w-3.5 h-3.5" />
                                      Buka
                                    </>
                                  ) : (
                                    <>
                                      <Download className="w-3.5 h-3.5" />
                                      Unduh
                                    </>
                                  )}
                                </button>
                                <button
                                  onClick={() => handleDeleteMedia(l)}
                                  className="text-slate-400 hover:text-rose-600 cursor-pointer p-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Tab 5: Rekaman Suara, Transkrip & Analisa AI */}
                {activeTab === 'rekaman_ai' && (
                  <VoiceRecorderStudioPanel
                    profile={profile}
                    title={selected.judulRapat}
                    category={selected.kategoriRapat}
                    dateIso={selected.hariTanggal}
                    dateLabel={formatHariTanggalIndonesia(selected.hariTanggal)}
                    tempat={selected.tempat}
                    participantsContext={
                      selected.pesertaList.length > 0
                        ? `${selected.pesertaList.length} peserta (${selected.pesertaList
                            .slice(0, 8)
                            .map(p => p.nama)
                            .join(', ')}${selected.pesertaList.length > 8 ? ', dll.' : ''})`
                        : `Pimpinan: ${selected.pimpinanRapat}, Notulis: ${selected.notulis}`
                    }
                    rekamanList={selected.rekamanList || []}
                    transkripSuara={selected.transkripSuara || ''}
                    analisisAi={selected.analisisAi}
                    onChangeRekamanList={next => updateSelected(r => ({ ...r, rekamanList: next }))}
                    onChangeTranskrip={next => updateSelected(r => ({ ...r, transkripSuara: next }))}
                    onChangeAnalisis={next => updateSelected(r => ({ ...r, analisisAi: next }))}
                    onApplyToNotulen={analysis => {
                      updateSelected(r => {
                        const existingRtl = r.tindakLanjutList || [];
                        const newRtl: RapatTindakLanjutItem[] = (analysis.tindakLanjut || []).map(tl => ({
                          id: makeId('tl'),
                          uraian: tl.uraian,
                          pic: tl.pic,
                          tenggat: r.hariTanggal || new Date().toISOString().slice(0, 10),
                          status: 'Belum'
                        }));
                        return {
                          ...r,
                          pembahasan: analysis.notulenPembahasan || r.pembahasan,
                          keputusan: analysis.notulenKeputusan || r.keputusan,
                          tindakLanjutList: [...existingRtl, ...newRtl]
                        };
                      });
                      setActiveTab('notulen');
                      showToast('Hasil analisa berhasil diterapkan ke Notulen & Rencana Tindak Lanjut!');
                    }}
                    onOpenPrintA4={() => handlePrint('rekaman_ai')}
                    onToast={showToast}
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal Pilih Peserta Per Orang */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[82vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Pilih Guru / Tendik untuk Daftar Hadir
              </h3>
              <button
                onClick={() => setShowImportModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-5 py-3 border-b border-slate-100 flex gap-2">
              {(['all', 'guru', 'tendik'] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setImportFilterType(t)}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg border cursor-pointer ${
                    importFilterType === t
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {t === 'all' ? 'Semua' : t === 'guru' ? 'Guru' : 'Tendik'}
                </button>
              ))}
            </div>
            <div className="overflow-y-auto flex-1 divide-y divide-slate-100 px-5">
              {staffCandidates.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Data master guru/tendik kosong.
                </div>
              ) : (
                staffCandidates.map(s => (
                  <div key={`${s.type}-${s.id}`} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-slate-800">{s.nama}</div>
                      <div className="text-[11px] text-slate-500">
                        {s.type === 'guru' ? 'Guru' : 'Tendik'} · {s.jabatan} · {s.nip || '-'}
                      </div>
                    </div>
                    <button
                      onClick={() =>
                        handleImportSingleStaff(s.type, s.id, s.nama, s.nip, s.jabatan)
                      }
                      className="px-3 py-1 text-xs font-semibold rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer"
                    >
                      + Tambah
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Foto */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4 print:hidden"
          onClick={() => setLightboxItem(null)}
        >
          <div
            className="max-w-4xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
              <div className="text-xs font-bold text-slate-800 truncate">
                {lightboxItem.caption || lightboxItem.fileName}
              </div>
              <button
                onClick={() => setLightboxItem(null)}
                className="text-slate-400 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-slate-900 flex items-center justify-center p-2">
              <IndexedImageView
                mediaId={lightboxItem.id}
                hasBinaryBlob={lightboxItem.hasBinaryBlob}
                externalUrl={lightboxItem.externalUrl}
                alt={lightboxItem.caption}
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* A4 Print Preview Modal / Print Portal */}
      {showPrintPreview && selected && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 flex flex-col print:static print:bg-white print:block">
          <div className="bg-white border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-slate-900 mr-2">Pratinjau Cetak A4</span>
              {[
                { id: 'undangan' as PrintMode, label: 'Undangan' },
                { id: 'daftar_hadir' as PrintMode, label: 'Daftar Hadir' },
                { id: 'notulen' as PrintMode, label: 'Notulen' },
                { id: 'dokumentasi' as PrintMode, label: 'Foto' },
                { id: 'rekaman_ai' as PrintMode, label: 'Laporan Analisa' },
                { id: 'paket_lengkap' as PrintMode, label: 'Paket Lengkap' }
              ].map(m => (
                <button
                  key={m.id}
                  onClick={() => setPrintMode(m.id)}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg border cursor-pointer ${
                    printMode === m.id
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showTtdStempel}
                  onChange={e => setShowTtdStempel(e.target.checked)}
                />
                TTD & Stempel KS
              </label>
              <button
                onClick={executeBrowserPrint}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Cetak / Simpan PDF
              </button>
              <button
                onClick={() => setShowPrintPreview(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6 print:p-0 print:overflow-visible space-y-6 bg-slate-200/70 print:bg-white">
            {(printMode === 'undangan' || printMode === 'paket_lengkap') && (
              <div className="shadow-lg print:shadow-none bg-white max-w-[210mm] mx-auto">
                {renderUndanganSheet(selected)}
              </div>
            )}
            {(printMode === 'daftar_hadir' || printMode === 'paket_lengkap') && (
              <div
                className={`shadow-lg print:shadow-none bg-white max-w-[210mm] mx-auto ${
                  printMode === 'paket_lengkap' ? 'print:break-before-page' : ''
                }`}
              >
                {renderDaftarHadirSheet(selected)}
              </div>
            )}
            {(printMode === 'notulen' || printMode === 'paket_lengkap') && (
              <div
                className={`shadow-lg print:shadow-none bg-white max-w-[210mm] mx-auto ${
                  printMode === 'paket_lengkap' ? 'print:break-before-page' : ''
                }`}
              >
                {renderNotulenSheet(selected)}
              </div>
            )}
            {(printMode === 'dokumentasi' || printMode === 'paket_lengkap') && (
              <div
                className={`shadow-lg print:shadow-none bg-white max-w-[210mm] mx-auto ${
                  printMode === 'paket_lengkap' ? 'print:break-before-page' : ''
                }`}
              >
                {renderDokumentasiSheet(selected)}
              </div>
            )}
            {(printMode === 'rekaman_ai' || (printMode === 'paket_lengkap' && selected.analisisAi)) && (
              <div
                className={`shadow-lg print:shadow-none bg-white max-w-[210mm] mx-auto ${
                  printMode === 'paket_lengkap' ? 'print:break-before-page' : ''
                }`}
              >
                <VoiceAnalysisA4Sheet
                  profile={profile}
                  title={selected.judulRapat}
                  category={selected.kategoriRapat}
                  dateIso={selected.hariTanggal}
                  tempat={selected.tempat}
                  participantsContext={`${selected.pesertaList.length} peserta`}
                  transcript={selected.transkripSuara}
                  analysis={selected.analisisAi}
                  includeTranscript={Boolean(selected.transkripSuara?.trim())}
                  showTtdStempel={showTtdStempel}
                  fallbackTtdKsUrl={fallbackTtdKsUrl}
                  fallbackStempelUrl={fallbackStempelUrl}
                  notulisName={selected.notulis}
                  notulisNip={selected.notulisNip}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
