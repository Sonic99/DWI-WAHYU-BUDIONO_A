import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  Sparkles,
  Printer,
  Save,
  Copy,
  Check,
  Search,
  Trash2,
  FileSpreadsheet,
  Upload,
  FolderOpen,
  UserCheck,
  GraduationCap,
  Briefcase,
  AlertCircle,
  Loader2,
  FileBadge2,
  Image as ImageIcon,
  Archive,
  RotateCcw,
  Wand2
} from 'lucide-react';
import { Guru, SchoolProfile, Siswa, Tendik, User } from '../types';
import {
  AwardRecipientType,
  AwardRecord,
  DEFAULT_FLYER_THEMES,
  FlyerAspect,
  FlyerThemeConfig,
  PIAGAM_THEMES,
  PREDIKAT_PRESETS,
  PiagamThemeId,
  exportPenghargaanExcel,
  formatTanggalIndo,
  generateNomorPiagam,
  loadAwardRecords,
  loadSavedAiFlyerThemes,
  saveAiFlyerThemes,
  saveAwardRecords
} from '../utils/penghargaanHelpers';
import { FlyerCanvas } from './FlyerCanvas';
import { PiagamPrintSheet } from './PiagamPrintSheet';

interface FlyerPiagamViewProps {
  profile: SchoolProfile;
  currentUser: User;
  guruList: Guru[];
  tendikList: Tendik[];
  siswaList: Siswa[];
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
}

const AI_MOOD_CHIPS = [
  'Gala Emas & Biru Laut Elegan',
  'Modern Minimalis Hijau Zamrud',
  'Nuansa Batik Jawa Timur Mewah',
  'Futuristik Indigo & Aksen Sian'
];

export const FlyerPiagamView: React.FC<FlyerPiagamViewProps> = ({
  profile,
  guruList,
  tendikList,
  siswaList,
  fallbackTtdKsUrl,
  fallbackStempelUrl
}) => {
  const [activeTab, setActiveTab] = useState<'flyer' | 'piagam' | 'arsip'>('flyer');

  // Saved records & AI-generated themes
  const [records, setRecords] = useState<AwardRecord[]>(() => loadAwardRecords());
  const [aiThemes, setAiThemes] = useState<FlyerThemeConfig[]>(() => loadSavedAiFlyerThemes());

  // Recipient selection state
  const [recipientType, setRecipientType] = useState<AwardRecipientType>('guru');
  const [recipientId, setRecipientId] = useState<string>('');
  const [recipientSearch, setRecipientSearch] = useState<string>('');
  const [showPickerDropdown, setShowPickerDropdown] = useState<boolean>(false);

  // Form fields
  const todayIso = new Date().toISOString().slice(0, 10);
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [nama, setNama] = useState<string>(() => guruList[0]?.nama || '');
  const [identitasLabel, setIdentitasLabel] = useState<string>('NIP');
  const [identitasValue, setIdentitasValue] = useState<string>(() => guruList[0]?.nip || '');
  const [jabatanAtauKelas, setJabatanAtauKelas] = useState<string>(
    () => guruList[0]?.mataPelajaran || guruList[0]?.jabatan || 'Guru SMA Negeri 9 Surabaya'
  );
  const [fotoUrl, setFotoUrl] = useState<string>(() => guruList[0]?.fotoUrl || '');
  const [predikat, setPredikat] = useState<string>('Guru Berprestasi Terbaik');
  const [judulPrestasi, setJudulPrestasi] = useState<string>(
    'Inovasi Pembelajaran & Dedikasi Terbaik Semester Gasal'
  );
  const [bidang, setBidang] = useState<string>('Akademik & Inovasi');
  const [tingkat, setTingkat] = useState<string>('Tingkat Sekolah 2026');
  const [tanggalIso, setTanggalIso] = useState<string>(todayIso);
  const [kota, setKota] = useState<string>(profile.kota || 'Surabaya');
  const [nomorPiagam, setNomorPiagam] = useState<string>(() =>
    generateNomorPiagam(loadAwardRecords().length + 1, 'guru', todayIso)
  );
  const [redaksiDasar, setRedaksiDasar] = useState<string>(
    'Semoga penghargaan ini menjadi motivasi untuk terus berkarya, menginspirasi, dan membawa harum nama SMA Negeri 9 Surabaya.'
  );

  // Flyer design controls
  const [flyerAspect, setFlyerAspect] = useState<FlyerAspect>('portrait_4_5');
  const [flyerThemeId, setFlyerThemeId] = useState<string>(DEFAULT_FLYER_THEMES[0].id);
  const [flyerHeadline, setFlyerHeadline] = useState<string>(
    DEFAULT_FLYER_THEMES[0].headline || 'SELAMAT & APRESIASI'
  );
  const [flyerSubheadline, setFlyerSubheadline] = useState<string>(
    DEFAULT_FLYER_THEMES[0].subheadline || 'Penghargaan Insan Berprestasi SMA Negeri 9 Surabaya'
  );
  const [flyerQuote, setFlyerQuote] = useState<string>(
    DEFAULT_FLYER_THEMES[0].quote || ''
  );
  const [captionSosmed, setCaptionSosmed] = useState<string>('');
  const [showPemprovLogo, setShowPemprovLogo] = useState<boolean>(true);

  // Piagam controls
  const [piagamThemeId, setPiagamThemeId] = useState<PiagamThemeId>('emas_klasik');
  const [showQrPiagam, setShowQrPiagam] = useState<boolean>(true);
  const [showTtdStempel, setShowTtdStempel] = useState<boolean>(true);
  const [namaKepsekOverride, setNamaKepsekOverride] = useState<string>(profile.kepalaSekolah || '');
  const [nipKepsekOverride, setNipKepsekOverride] = useState<string>(profile.nipKepalaSekolah || '');

  // AI Flyer Generator state
  const [aiPrompt, setAiPrompt] = useState<string>('Gala Emas & Biru Laut Elegan');
  const [isGeneratingAi, setIsGeneratingAi] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string>('');
  const [aiNotice, setAiNotice] = useState<string>('');

  // Inline UI feedbacks
  const [toastMsg, setToastMsg] = useState<string>('');
  const [copiedCaption, setCopiedCaption] = useState<boolean>(false);
  const [archiveSearch, setArchiveSearch] = useState<string>('');
  const [archiveFilter, setArchiveFilter] = useState<'semua' | AwardRecipientType>('semua');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const allThemes = useMemo(
    () => [...aiThemes, ...DEFAULT_FLYER_THEMES],
    [aiThemes]
  );

  const activeFlyerTheme = useMemo(
    () => allThemes.find(t => t.id === flyerThemeId) || DEFAULT_FLYER_THEMES[0],
    [allThemes, flyerThemeId]
  );

  const activePiagamTheme = useMemo(
    () => PIAGAM_THEMES.find(t => t.id === piagamThemeId) || PIAGAM_THEMES[0],
    [piagamThemeId]
  );

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(prev => (prev === msg ? '' : prev)), 3200);
  };

  // Switch recipient category
  const handleSwitchCategory = (nextCat: AwardRecipientType) => {
    setRecipientType(nextCat);
    setRecipientSearch('');
    setShowPickerDropdown(false);
    setPredikat(PREDIKAT_PRESETS[nextCat][0]);
    if (!editingRecordId) {
      setNomorPiagam(generateNomorPiagam(records.length + 1, nextCat, tanggalIso));
    }
    if (nextCat === 'guru') {
      setIdentitasLabel('NIP');
      if (guruList[0]) applyGuruSelection(guruList[0]);
    } else if (nextCat === 'tendik') {
      setIdentitasLabel('NIP / NUPTK');
      if (tendikList[0]) applyTendikSelection(tendikList[0]);
    } else {
      setIdentitasLabel('NISN');
      if (siswaList[0]) applySiswaSelection(siswaList[0]);
    }
  };

  const applyGuruSelection = (g: Guru) => {
    setRecipientId(g.id);
    setNama(g.nama || '');
    setIdentitasLabel(g.nip ? 'NIP' : g.nuptk ? 'NUPTK' : 'NIP');
    setIdentitasValue(g.nip || g.nuptk || '');
    setJabatanAtauKelas(
      [g.jabatan || 'Guru', g.mataPelajaran].filter(Boolean).join(' • ')
    );
    setFotoUrl(g.fotoUrl || '');
    setShowPickerDropdown(false);
    setRecipientSearch('');
  };

  const applyTendikSelection = (t: Tendik) => {
    setRecipientId(t.id);
    setNama(t.nama || '');
    setIdentitasLabel(t.nip ? 'NIP' : 'NUPTK / ID');
    setIdentitasValue(t.nip || t.nuptk || '');
    setJabatanAtauKelas(t.jabatan || t.jenisPtk || 'Tenaga Kependidikan');
    setFotoUrl(t.fotoUrl || '');
    setShowPickerDropdown(false);
    setRecipientSearch('');
  };

  const applySiswaSelection = (s: Siswa) => {
    setRecipientId(s.id);
    setNama(s.nama || '');
    setIdentitasLabel('NISN');
    setIdentitasValue(s.nisn || s.nis || '');
    const kls = s.rombelSaatIni || s.kelas || '';
    setJabatanAtauKelas(kls ? `Siswa Kelas ${kls}` : 'Siswa SMAN 9 Surabaya');
    setFotoUrl(s.fotoUrl || '');
    setShowPickerDropdown(false);
    setRecipientSearch('');
  };

  const filteredCandidates = useMemo(() => {
    const q = (recipientSearch || '').trim().toLowerCase();
    if (recipientType === 'guru') {
      return guruList
        .filter(
          g =>
            !q ||
            (g.nama || '').toLowerCase().includes(q) ||
            (g.nip || '').toLowerCase().includes(q) ||
            (g.mataPelajaran || '').toLowerCase().includes(q)
        )
        .slice(0, 30);
    }
    if (recipientType === 'tendik') {
      return tendikList
        .filter(
          t =>
            !q ||
            (t.nama || '').toLowerCase().includes(q) ||
            (t.nip || '').toLowerCase().includes(q) ||
            (t.jabatan || '').toLowerCase().includes(q)
        )
        .slice(0, 30);
    }
    return siswaList
      .filter(
        s =>
          !q ||
          (s.nama || '').toLowerCase().includes(q) ||
          (s.nisn || '').toLowerCase().includes(q) ||
          (s.rombelSaatIni || s.kelas || '').toLowerCase().includes(q)
      )
      .slice(0, 30);
  }, [recipientType, recipientSearch, guruList, tendikList, siswaList]);

  const handleApplyFlyerTheme = (t: FlyerThemeConfig, includeCopy = true) => {
    setFlyerThemeId(t.id);
    if (includeCopy) {
      if (t.headline) setFlyerHeadline(t.headline);
      if (t.subheadline) setFlyerSubheadline(t.subheadline);
      if (t.quote) setFlyerQuote(t.quote);
      if (t.captionSosmed) setCaptionSosmed(t.captionSosmed);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Pilih berkas gambar (JPG/PNG/WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFotoUrl(reader.result);
        showToast('Foto penerima berhasil dimuat.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateAiFlyers = async () => {
    setIsGeneratingAi(true);
    setAiError('');
    setAiNotice('');
    try {
      const resp = await fetch('/api/ai/generate-flyer-concepts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kategori: recipientType,
          nama,
          jabatanAtauKelas,
          predikat,
          judulPrestasi,
          tingkat,
          gayaDiminta: aiPrompt || 'Elegan, modern, dan inspiratif',
          namaSekolah: profile.namaSekolah || 'SMA Negeri 9 Surabaya'
        })
      });
      const data = await resp.json();
      if (!resp.ok || !data?.success) {
        setAiError(data?.message || 'Gagal membuat ragam flyer dengan AI.');
        return;
      }

      const rawConcepts = Array.isArray(data.concepts) ? data.concepts : [];
      const stamped: FlyerThemeConfig[] = rawConcepts.map((c: any, idx: number) => ({
        id: `ai-${Date.now()}-${idx}`,
        name: c.name || `Desain AI ${idx + 1}`,
        moodTag: c.moodTag || 'Kreasi AI',
        isAiGenerated: true,
        bgStartHex: c.bgStartHex || '#0B1933',
        bgEndHex: c.bgEndHex || '#1E3A8A',
        accentHex: c.accentHex || '#F5C451',
        textHex: c.textHex || '#FFFFFF',
        subTextHex: c.subTextHex || '#E2E8F0',
        badgeBgHex: c.badgeBgHex || '#F5C451',
        badgeTextHex: c.badgeTextHex || '#0B1933',
        pattern: c.pattern || 'laurel_gold',
        layoutStyle: c.layoutStyle || 'centered_gala',
        fontStyle: c.fontStyle || 'serif_royal',
        headline: c.headline || 'SELAMAT & APRESIASI',
        subheadline: c.subheadline || 'Penghargaan Terbaik SMA Negeri 9 Surabaya',
        quote: c.quote || '',
        captionSosmed: c.captionSosmed || ''
      }));

      if (stamped.length > 0) {
        const merged = [...stamped, ...aiThemes].slice(0, 12);
        setAiThemes(merged);
        saveAiFlyerThemes(merged);
        handleApplyFlyerTheme(stamped[0], true);
        setAiNotice(`${stamped.length} ragam desain flyer AI berhasil dibuat & siap dipilih di bawah.`);
      }
    } catch {
      setAiError('Koneksi ke layanan desain AI terganggu. Pastikan server aktif lalu coba kembali.');
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleSaveRecord = () => {
    if (!nama.trim()) {
      showToast('Mohon isi nama penerima penghargaan terlebih dahulu.');
      return;
    }
    const id = editingRecordId || `pgm-${Date.now()}`;
    const newRecord: AwardRecord = {
      id,
      createdAt: new Date().toISOString(),
      recipientType,
      recipientId,
      nama: nama.trim(),
      identitasLabel,
      identitasValue: identitasValue.trim(),
      jabatanAtauKelas: jabatanAtauKelas.trim(),
      fotoUrl,
      predikat: predikat.trim(),
      judulPrestasi: judulPrestasi.trim(),
      bidang: bidang.trim(),
      tingkat: tingkat.trim(),
      tanggalIso,
      kota: kota.trim() || 'Surabaya',
      nomorPiagam: nomorPiagam.trim() || generateNomorPiagam(records.length + 1, recipientType, tanggalIso),
      redaksiDasar: redaksiDasar.trim(),
      flyerHeadline,
      flyerSubheadline,
      flyerQuote,
      captionSosmed,
      flyerThemeId,
      flyerAspect,
      piagamThemeId,
      showQrPiagam,
      showTtdStempel,
      showPemprovLogo,
      namaKepsekOverride,
      nipKepsekOverride
    };

    const updated = editingRecordId
      ? records.map(r => (r.id === editingRecordId ? newRecord : r))
      : [newRecord, ...records];
    setRecords(updated);
    saveAwardRecords(updated);
    setEditingRecordId(id);
    showToast(editingRecordId ? 'Perubahan penghargaan berhasil disimpan.' : 'Penghargaan baru tersimpan ke arsip.');
  };

  const handleLoadRecord = (r: AwardRecord, targetTab: 'flyer' | 'piagam') => {
    setEditingRecordId(r.id);
    setRecipientType(r.recipientType);
    setRecipientId(r.recipientId || '');
    setNama(r.nama);
    setIdentitasLabel(r.identitasLabel || 'NIP');
    setIdentitasValue(r.identitasValue || '');
    setJabatanAtauKelas(r.jabatanAtauKelas || '');
    setFotoUrl(r.fotoUrl || '');
    setPredikat(r.predikat);
    setJudulPrestasi(r.judulPrestasi);
    setBidang(r.bidang || '');
    setTingkat(r.tingkat || '');
    setTanggalIso(r.tanggalIso || todayIso);
    setKota(r.kota || 'Surabaya');
    setNomorPiagam(r.nomorPiagam);
    setRedaksiDasar(r.redaksiDasar || '');
    setFlyerHeadline(r.flyerHeadline || 'SELAMAT & APRESIASI');
    setFlyerSubheadline(r.flyerSubheadline || '');
    setFlyerQuote(r.flyerQuote || '');
    setCaptionSosmed(r.captionSosmed || '');
    setFlyerThemeId(r.flyerThemeId || DEFAULT_FLYER_THEMES[0].id);
    setFlyerAspect(r.flyerAspect || 'portrait_4_5');
    setPiagamThemeId(r.piagamThemeId || 'emas_klasik');
    setShowQrPiagam(r.showQrPiagam ?? true);
    setShowTtdStempel(r.showTtdStempel ?? true);
    setShowPemprovLogo(r.showPemprovLogo ?? true);
    if (r.namaKepsekOverride) setNamaKepsekOverride(r.namaKepsekOverride);
    if (r.nipKepsekOverride) setNipKepsekOverride(r.nipKepsekOverride);
    setActiveTab(targetTab);
  };

  const handleResetNew = () => {
    setEditingRecordId(null);
    setNomorPiagam(generateNomorPiagam(records.length + 1, recipientType, todayIso));
    setCaptionSosmed('');
    showToast('Siap mencatat penerima penghargaan baru.');
  };

  const handleDeleteRecord = (id: string) => {
    const updated = records.filter(r => r.id !== id);
    setRecords(updated);
    saveAwardRecords(updated);
    if (editingRecordId === id) setEditingRecordId(null);
    setConfirmDeleteId(null);
    showToast('Data penghargaan dihapus dari arsip.');
  };

  const handleCopyCaption = async () => {
    const fallbackCaption = `Selamat & Sukses kepada ${nama} (${jabatanAtauKelas}) atas penghargaan ${predikat} — ${judulPrestasi} (${tingkat}) di ${profile.namaSekolah || 'SMA Negeri 9 Surabaya'}. Semoga terus menginspirasi! #SMAN9Surabaya #SMANIXBerprestasi #PenghargaanSMANIX`;
    const text = (captionSosmed || '').trim() || fallbackCaption;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCaption(true);
      showToast('Caption WhatsApp/Instagram berhasil disalin.');
      window.setTimeout(() => setCopiedCaption(false), 2200);
    } catch {
      showToast('Gagal menyalin otomatis. Silakan blok teks caption secara manual.');
    }
  };

  const filteredRecords = useMemo(() => {
    const q = (archiveSearch || '').trim().toLowerCase();
    return records.filter(r => {
      if (archiveFilter !== 'semua' && r.recipientType !== archiveFilter) return false;
      if (!q) return true;
      return (
        (r.nama || '').toLowerCase().includes(q) ||
        (r.predikat || '').toLowerCase().includes(q) ||
        (r.judulPrestasi || '').toLowerCase().includes(q) ||
        (r.nomorPiagam || '').toLowerCase().includes(q) ||
        (r.jabatanAtauKelas || '').toLowerCase().includes(q)
      );
    });
  }, [records, archiveSearch, archiveFilter]);

  const counts = useMemo(
    () => ({
      total: records.length,
      guru: records.filter(r => r.recipientType === 'guru').length,
      tendik: records.filter(r => r.recipientType === 'tendik').length,
      siswa: records.filter(r => r.recipientType === 'siswa').length
    }),
    [records]
  );

  return (
    <div className="space-y-5">
      {/* Dynamic Print Styles scoped to active view */}
      <style>{`
        @media print {
          @page {
            size: ${activeTab === 'piagam' ? 'A4 landscape' : 'A4 portrait'};
            margin: ${activeTab === 'piagam' ? '0' : '12mm'};
          }
          body * {
            visibility: hidden !important;
          }
          .penghargaan-print-area,
          .penghargaan-print-area * {
            visibility: visible !important;
          }
          .penghargaan-print-area {
            position: fixed !important;
            inset: 0 !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            background: white !important;
            margin: 0 !important;
            padding: 0 !important;
            z-index: 99999 !important;
          }
          .penghargaan-print-area .piagam-scale-wrapper {
            transform: none !important;
            width: 297mm !important;
            height: 210mm !important;
          }
          .penghargaan-print-area .flyer-print-target {
            max-width: 170mm !important;
            width: 170mm !important;
            box-shadow: none !important;
            border-radius: 16px !important;
          }
        }
      `}</style>

      {/* Header Banner */}
      <div className="no-print print:hidden bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 rounded-2xl p-5 sm:p-6 text-white shadow-sm border border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400/15 text-amber-300 border border-amber-400/30 text-[11px] font-bold uppercase tracking-wider">
              <Award className="w-3.5 h-3.5" />
              <span>Apresiasi &amp; Prestasi SMAN 9 Surabaya</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Flyer &amp; Piagam Penghargaan
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              Buat flyer apresiasi Guru, Tendik, dan Siswa berprestasi lengkap dengan ragam desain AI,
              caption media sosial, serta cetak piagam resmi A4 Landscape berstempel sekolah.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetNew}
              className="px-3 py-2 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Entri Baru</span>
            </button>
            <button
              type="button"
              onClick={handleSaveRecord}
              className="px-3.5 py-2 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{editingRecordId ? 'Perbarui Arsip' : 'Simpan ke Arsip'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 text-xs font-bold rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{activeTab === 'piagam' ? 'Cetak Piagam A4' : 'Cetak / PDF Flyer'}</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 mt-5 pt-4 border-t border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('flyer')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'flyer'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>1. Studio Flyer &amp; Desain AI</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('piagam')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'piagam'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <FileBadge2 className="w-3.5 h-3.5 text-blue-600" />
            <span>2. Piagam Penghargaan Resmi (A4)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('arsip')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'arsip'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Archive className="w-3.5 h-3.5 text-emerald-600" />
            <span>3. Arsip Penerima ({counts.total})</span>
          </button>
        </div>
      </div>

      {/* Inline Toast Feedback */}
      {toastMsg && (
        <div className="no-print print:hidden bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-xs">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* TAB 1 & TAB 2: Shared Form Column + Live Preview */}
      {activeTab !== 'arsip' && (
        <div className="grid grid-cols-1 xl:grid-cols-[430px_1fr] gap-5 items-start">
          {/* LEFT PANEL: Editor Form */}
          <div className="no-print print:hidden space-y-4">
            {/* Recipient Picker Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Data Penerima Penghargaan
                </h2>
                {editingRecordId && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                    Mode Edit Arsip
                  </span>
                )}
              </div>

              {/* Category Toggle */}
              <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
                {[
                  { id: 'guru' as const, label: 'Guru', icon: UserCheck },
                  { id: 'tendik' as const, label: 'Tendik', icon: Briefcase },
                  { id: 'siswa' as const, label: 'Siswa', icon: GraduationCap }
                ].map(opt => {
                  const Icon = opt.icon;
                  const active = recipientType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSwitchCategory(opt.id)}
                      className={`py-1.5 px-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        active
                          ? 'bg-white text-blue-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Search Master Data Dropdown */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={recipientSearch}
                  onFocus={() => setShowPickerDropdown(true)}
                  onChange={e => {
                    setRecipientSearch(e.target.value);
                    setShowPickerDropdown(true);
                  }}
                  placeholder={`Cari ${
                    recipientType === 'guru'
                      ? 'nama / NIP guru'
                      : recipientType === 'tendik'
                        ? 'nama / jabatan tendik'
                        : 'nama / NISN / kelas siswa'
                  } dari master data...`}
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 focus:bg-white"
                />
                {showPickerDropdown && (
                  <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-slate-200 rounded-xl shadow-lg max-h-56 overflow-y-auto divide-y divide-slate-100">
                    <div className="flex items-center justify-between px-3 py-1.5 bg-slate-50 text-[10px] font-bold text-slate-500">
                      <span>Pilih dari Master Data ({filteredCandidates.length})</span>
                      <button
                        type="button"
                        onClick={() => setShowPickerDropdown(false)}
                        className="text-blue-600 hover:underline cursor-pointer"
                      >
                        Tutup
                      </button>
                    </div>
                    {filteredCandidates.map((item: any) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (recipientType === 'guru') applyGuruSelection(item);
                          else if (recipientType === 'tendik') applyTendikSelection(item);
                          else applySiswaSelection(item);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-blue-50 transition-colors cursor-pointer"
                      >
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {item.nama}
                        </div>
                        <div className="text-[10.5px] text-slate-500 truncate">
                          {recipientType === 'siswa'
                            ? `NISN: ${item.nisn || '-'} • Kelas ${item.rombelSaatIni || item.kelas || '-'}`
                            : `${item.nip || item.nuptk || '-'} • ${item.mataPelajaran || item.jabatan || '-'}`}
                        </div>
                      </button>
                    ))}
                    {filteredCandidates.length === 0 && (
                      <div className="px-3 py-4 text-center text-xs text-slate-400">
                        Tidak ditemukan. Anda dapat mengisi nama secara manual di bawah.
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Nama Lengkap &amp; Gelar
                  </label>
                  <input
                    type="text"
                    value={nama}
                    onChange={e => setNama(e.target.value)}
                    placeholder="Contoh: Dra. Sri Wahyuni, M.Pd."
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Label Identitas
                  </label>
                  <input
                    type="text"
                    value={identitasLabel}
                    onChange={e => setIdentitasLabel(e.target.value)}
                    placeholder="NIP / NISN"
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Nomor NIP / NUPTK / NISN
                  </label>
                  <input
                    type="text"
                    value={identitasValue}
                    onChange={e => setIdentitasValue(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Jabatan / Mata Pelajaran / Kelas
                  </label>
                  <input
                    type="text"
                    value={jabatanAtauKelas}
                    onChange={e => setJabatanAtauKelas(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Photo input for Flyer */}
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1.5 text-[11px] font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Unggah Foto</span>
                </button>
                <input
                  type="text"
                  value={fotoUrl}
                  onChange={e => setFotoUrl(e.target.value)}
                  placeholder="Atau tempel link URL foto / Google Drive"
                  className="flex-1 min-w-[160px] px-2.5 py-1.5 text-[11px] border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                />
                {fotoUrl && (
                  <button
                    type="button"
                    onClick={() => setFotoUrl('')}
                    className="text-[11px] text-rose-600 hover:underline font-semibold cursor-pointer"
                  >
                    Hapus
                  </button>
                )}
              </div>
            </div>

            {/* Achievement Details Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Detail Prestasi &amp; Predikat
              </h2>

              <div className="flex flex-wrap gap-1.5">
                {PREDIKAT_PRESETS[recipientType].map(preset => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPredikat(preset)}
                    className={`px-2 py-1 rounded-md text-[10.5px] font-semibold border transition-colors cursor-pointer ${
                      predikat === preset
                        ? 'bg-amber-100 text-amber-900 border-amber-400'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Predikat / Gelar Penghargaan
                  </label>
                  <input
                    type="text"
                    value={predikat}
                    onChange={e => setPredikat(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Judul Prestasi / Capaian / Lomba
                  </label>
                  <textarea
                    rows={2}
                    value={judulPrestasi}
                    onChange={e => setJudulPrestasi(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 resize-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Bidang
                  </label>
                  <input
                    type="text"
                    value={bidang}
                    onChange={e => setBidang(e.target.value)}
                    placeholder="Akademik / Seni / Olahraga"
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tingkat / Tahun
                  </label>
                  <input
                    type="text"
                    value={tingkat}
                    onChange={e => setTingkat(e.target.value)}
                    placeholder="Kota / Provinsi / Nasional 2026"
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tanggal Penghargaan
                  </label>
                  <input
                    type="date"
                    value={tanggalIso}
                    onChange={e => setTanggalIso(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Kota Penetapan
                  </label>
                  <input
                    type="text"
                    value={kota}
                    onChange={e => setKota(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* FLYER-SPECIFIC CONTROLS */}
            {activeTab === 'flyer' && (
              <>
                {/* AI Flyer Design Generator */}
                <div className="bg-gradient-to-br from-indigo-50 via-white to-amber-50 rounded-2xl border border-indigo-200 p-4 shadow-xs space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                        <Wand2 className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-xs font-extrabold text-indigo-950">
                          Ragam Desain Flyer oleh AI
                        </h3>
                        <p className="text-[10.5px] text-slate-600">
                          Hasilkan 4 variasi tema warna, tata letak, ucapan &amp; caption WA/IG sekaligus.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {AI_MOOD_CHIPS.map(chip => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setAiPrompt(chip)}
                        className="px-2 py-1 rounded-md text-[10px] font-semibold bg-white hover:bg-indigo-100 text-indigo-900 border border-indigo-200 cursor-pointer"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={aiPrompt}
                      onChange={e => setAiPrompt(e.target.value)}
                      placeholder="Arahan gaya (contoh: Mewah emas hitam, pastel cerah siswa)..."
                      className="flex-1 min-w-0 px-3 py-2 text-xs bg-white border border-indigo-200 rounded-lg focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      disabled={isGeneratingAi}
                      onClick={() => void handleGenerateAiFlyers()}
                      className="px-3.5 py-2 text-xs font-bold rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      {isGeneratingAi ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Merancang...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Buat 4 Ragam</span>
                        </>
                      )}
                    </button>
                  </div>

                  {aiError && (
                    <div className="flex items-start gap-2 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] leading-snug">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{aiError}</span>
                    </div>
                  )}

                  {aiNotice && (
                    <div className="flex items-start gap-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] leading-snug">
                      <Check className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{aiNotice}</span>
                    </div>
                  )}
                </div>

                {/* Copywriting Flyer */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Teks Flyer &amp; Caption Media Sosial
                  </h2>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Judul Atas (Headline)
                    </label>
                    <input
                      type="text"
                      value={flyerHeadline}
                      onChange={e => setFlyerHeadline(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Subjudul
                    </label>
                    <input
                      type="text"
                      value={flyerSubheadline}
                      onChange={e => setFlyerSubheadline(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Kutipan Apresiasi
                    </label>
                    <textarea
                      rows={2}
                      value={flyerQuote}
                      onChange={e => setFlyerQuote(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 resize-none"
                    />
                  </div>
                  <div className="pt-1">
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-slate-600">
                        Caption WA / Instagram
                      </label>
                      <button
                        type="button"
                        onClick={() => void handleCopyCaption()}
                        className="text-[11px] font-bold text-blue-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedCaption ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedCaption ? 'Tersalin' : 'Salin Caption'}</span>
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={captionSosmed}
                      onChange={e => setCaptionSosmed(e.target.value)}
                      placeholder="Caption otomatis dibuat saat menggunakan ragam flyer AI, atau tulis sendiri di sini..."
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 resize-none"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-700 pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showPemprovLogo}
                      onChange={e => setShowPemprovLogo(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    <span>Tampilkan Logo Pemprov Jawa Timur</span>
                  </label>
                </div>
              </>
            )}

            {/* PIAGAM-SPECIFIC CONTROLS */}
            {activeTab === 'piagam' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Pengaturan Piagam Resmi (A4 Landscape)
                </h2>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                    Pilih Tema Bingkai Piagam
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {PIAGAM_THEMES.map(pt => (
                      <button
                        key={pt.id}
                        type="button"
                        onClick={() => setPiagamThemeId(pt.id)}
                        className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                          piagamThemeId === pt.id
                            ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-200'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-4 h-4 rounded-full border shrink-0"
                            style={{ backgroundColor: pt.borderPrimaryHex, borderColor: pt.borderAccentHex }}
                          />
                          <span className="text-xs font-bold text-slate-900 truncate">{pt.name}</span>
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5 truncate">{pt.subtitle}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Nomor Piagam
                  </label>
                  <input
                    type="text"
                    value={nomorPiagam}
                    onChange={e => setNomorPiagam(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Kalimat Keterangan Tambahan / Penutup
                  </label>
                  <textarea
                    rows={2}
                    value={redaksiDasar}
                    onChange={e => setRedaksiDasar(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 resize-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Nama Kepala Sekolah
                    </label>
                    <input
                      type="text"
                      value={namaKepsekOverride}
                      onChange={e => setNamaKepsekOverride(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      NIP Kepala Sekolah
                    </label>
                    <input
                      type="text"
                      value={nipKepsekOverride}
                      onChange={e => setNipKepsekOverride(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1 text-xs text-slate-700">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showTtdStempel}
                      onChange={e => setShowTtdStempel(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    <span>TTD &amp; Stempel</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showQrPiagam}
                      onChange={e => setShowQrPiagam(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    <span>QR Verifikasi</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showPemprovLogo}
                      onChange={e => setShowPemprovLogo(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    <span>Logo Pemprov Jatim</span>
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT PANEL: Live Preview + Gallery */}
          <div className="space-y-4 min-w-0">
            {activeTab === 'flyer' ? (
              <>
                {/* Flyer Preview Card */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
                  <div className="no-print print:hidden flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ImageIcon className="w-4 h-4 text-blue-700" />
                      <span className="text-xs font-extrabold text-slate-800">
                        Pratinjau Flyer — {activeFlyerTheme.name}
                      </span>
                      {activeFlyerTheme.isAiGenerated && (
                        <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800">
                          Kreasi AI
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                      {[
                        { id: 'portrait_4_5' as const, label: '4:5 Feed' },
                        { id: 'story_9_16' as const, label: '9:16 Story' },
                        { id: 'square_1_1' as const, label: '1:1 Kotak' }
                      ].map(a => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => setFlyerAspect(a.id)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                            flyerAspect === a.id
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {a.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="penghargaan-print-area bg-slate-100/80 rounded-xl p-4 sm:p-6 flex items-center justify-center">
                    <FlyerCanvas
                      profile={profile}
                      theme={activeFlyerTheme}
                      aspect={flyerAspect}
                      recipientType={recipientType}
                      nama={nama}
                      identitasLabel={identitasLabel}
                      identitasValue={identitasValue}
                      jabatanAtauKelas={jabatanAtauKelas}
                      fotoUrl={fotoUrl}
                      predikat={predikat}
                      judulPrestasi={judulPrestasi}
                      bidang={bidang}
                      tingkat={tingkat}
                      tanggalIso={tanggalIso}
                      headline={flyerHeadline}
                      subheadline={flyerSubheadline}
                      quote={flyerQuote}
                      showPemprovLogo={showPemprovLogo}
                    />
                  </div>
                </div>

                {/* Theme Gallery (AI + Built-in) */}
                <div className="no-print print:hidden bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                      Galeri Ragam Desain Flyer ({allThemes.length})
                    </h3>
                    {aiThemes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAiThemes([]);
                          saveAiFlyerThemes([]);
                          if (flyerThemeId.startsWith('ai-')) {
                            handleApplyFlyerTheme(DEFAULT_FLYER_THEMES[0], false);
                          }
                          showToast('Riwayat desain AI dibersihkan.');
                        }}
                        className="text-[10.5px] font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
                      >
                        Bersihkan Kreasi AI
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                    {allThemes.map(t => {
                      const active = t.id === flyerThemeId;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => handleApplyFlyerTheme(t, true)}
                          className={`group rounded-xl p-2.5 text-left border transition-all cursor-pointer ${
                            active
                              ? 'border-blue-600 ring-2 ring-blue-200 bg-blue-50/40'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                          }`}
                        >
                          <div
                            className="h-14 rounded-lg mb-2 p-2 flex flex-col justify-between relative overflow-hidden"
                            style={{
                              background: `linear-gradient(135deg, ${t.bgStartHex}, ${t.bgEndHex})`
                            }}
                          >
                            <div className="flex items-center justify-between">
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-white/40"
                                style={{ backgroundColor: t.accentHex }}
                              />
                              {t.isAiGenerated && (
                                <span className="text-[8px] font-black px-1.5 py-0.5 rounded bg-white/90 text-indigo-900">
                                  AI
                                </span>
                              )}
                            </div>
                            <span
                              className="text-[8.5px] font-bold truncate"
                              style={{ color: t.textHex }}
                            >
                              {t.moodTag}
                            </span>
                          </div>
                          <div className="text-[11px] font-bold text-slate-900 truncate">
                            {t.name}
                          </div>
                          <div className="text-[9.5px] text-slate-500 capitalize truncate">
                            {t.layoutStyle.replace('_', ' ')} • {t.pattern.replace('_', ' ')}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              /* Piagam A4 Landscape Preview */
              <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
                <div className="no-print print:hidden flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileBadge2 className="w-4 h-4 text-amber-600" />
                    <span className="text-xs font-extrabold text-slate-800">
                      Pratinjau Piagam Resmi A4 Landscape — {activePiagamTheme.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Cetak / Simpan PDF A4</span>
                  </button>
                </div>

                {/* Responsive Scaled Wrapper */}
                <div className="penghargaan-print-area overflow-x-auto bg-slate-100 rounded-xl p-3 sm:p-5">
                  <div className="piagam-scale-wrapper origin-top-left mx-auto w-[297mm] max-w-none scale-[0.34] sm:scale-[0.55] md:scale-[0.68] lg:scale-[0.72] xl:scale-[0.64] 2xl:scale-[0.78] -mb-[138mm] sm:-mb-[95mm] md:-mb-[67mm] lg:-mb-[58mm] xl:-mb-[75mm] 2xl:-mb-[46mm]">
                    <PiagamPrintSheet
                      profile={profile}
                      theme={activePiagamTheme}
                      recipientType={recipientType}
                      nama={nama}
                      identitasLabel={identitasLabel}
                      identitasValue={identitasValue}
                      jabatanAtauKelas={jabatanAtauKelas}
                      predikat={predikat}
                      judulPrestasi={judulPrestasi}
                      bidang={bidang}
                      tingkat={tingkat}
                      nomorPiagam={nomorPiagam}
                      redaksiDasar={redaksiDasar}
                      tanggalIso={tanggalIso}
                      kota={kota}
                      namaKepsek={namaKepsekOverride}
                      nipKepsek={nipKepsekOverride}
                      fallbackTtdKsUrl={fallbackTtdKsUrl}
                      fallbackStempelUrl={fallbackStempelUrl}
                      showQr={showQrPiagam}
                      showTtdStempel={showTtdStempel}
                      showPemprovLogo={showPemprovLogo}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Arsip Penerima Penghargaan */}
      {activeTab === 'arsip' && (
        <div className="space-y-4">
          {/* Stats Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Total Penghargaan', val: counts.total, tone: 'bg-slate-900 text-white' },
              { label: 'Guru Berprestasi', val: counts.guru, tone: 'bg-blue-50 text-blue-900 border border-blue-200' },
              { label: 'Tendik Terbaik', val: counts.tendik, tone: 'bg-emerald-50 text-emerald-900 border border-emerald-200' },
              { label: 'Siswa Berprestasi', val: counts.siswa, tone: 'bg-amber-50 text-amber-900 border border-amber-200' }
            ].map(s => (
              <div key={s.label} className={`rounded-2xl p-4 ${s.tone}`}>
                <div className="text-[11px] font-semibold opacity-80">{s.label}</div>
                <div className="text-2xl font-black mt-1 tabular-nums">{s.val}</div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={archiveSearch}
                    onChange={e => setArchiveSearch(e.target.value)}
                    placeholder="Cari nama, predikat, atau nomor piagam..."
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                  {(['semua', 'guru', 'tendik', 'siswa'] as const).map(f => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setArchiveFilter(f)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold capitalize cursor-pointer ${
                        archiveFilter === f
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={records.length === 0}
                onClick={() => exportPenghargaanExcel(filteredRecords)}
                className="px-3.5 py-2 text-xs font-bold rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Ekspor Excel</span>
              </button>
            </div>

            {filteredRecords.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <FolderOpen className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="text-sm font-bold text-slate-700">
                  Belum ada data penghargaan tersimpan
                </div>
                <p className="text-xs text-slate-500">
                  Buat flyer atau piagam di tab Studio lalu klik &ldquo;Simpan ke Arsip&rdquo;.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-[10.5px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4">Penerima</th>
                      <th className="py-2.5 px-3">Kategori</th>
                      <th className="py-2.5 px-3">Predikat &amp; Prestasi</th>
                      <th className="py-2.5 px-3">Nomor Piagam &amp; Tanggal</th>
                      <th className="py-2.5 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRecords.map(r => (
                      <tr key={r.id} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{r.nama}</div>
                          <div className="text-[11px] text-slate-500">
                            {r.jabatanAtauKelas} {r.identitasValue ? `• ${r.identitasLabel}: ${r.identitasValue}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              r.recipientType === 'guru'
                                ? 'bg-blue-100 text-blue-800'
                                : r.recipientType === 'tendik'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {r.recipientType}
                          </span>
                        </td>
                        <td className="py-3 px-3 max-w-xs">
                          <div className="font-bold text-slate-800">{r.predikat}</div>
                          <div className="text-[11px] text-slate-600 line-clamp-2">
                            {r.judulPrestasi} {r.tingkat ? `(${r.tingkat})` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="font-mono text-[11px] font-semibold text-slate-700">
                            {r.nomorPiagam}
                          </div>
                          <div className="text-[10.5px] text-slate-500">
                            {formatTanggalIndo(r.tanggalIso)}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleLoadRecord(r, 'flyer')}
                              className="px-2 py-1 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold text-[10.5px] cursor-pointer"
                            >
                              Flyer
                            </button>
                            <button
                              type="button"
                              onClick={() => handleLoadRecord(r, 'piagam')}
                              className="px-2 py-1 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-[10.5px] cursor-pointer"
                            >
                              Piagam
                            </button>
                            {confirmDeleteId === r.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteRecord(r.id)}
                                  className="px-2 py-1 rounded-md bg-rose-600 text-white font-bold text-[10.5px] cursor-pointer"
                                >
                                  Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 rounded-md bg-slate-200 text-slate-700 font-bold text-[10.5px] cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(r.id)}
                                title="Hapus"
                                className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
