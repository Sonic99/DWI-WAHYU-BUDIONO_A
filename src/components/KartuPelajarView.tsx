import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SchoolProfile, Siswa, SiswaMutasiTingkat, User } from '../types';
import { appendAuditLog, saveStoredSiswa } from '../services/storageService';
import { compressGtkPhotoFileToDataUrl } from '../services/gtkPhotoStorage';
import { detectTingkatFromKelas } from '../utils/siswaKohortHelpers';
import {
  CardBarcodePurpose,
  KartuPelajarIntegrationSettings,
  PresensiBarcodeMode,
  QrisPayloadMode,
  buildStudentPresensiValue,
  buildStudentQrisPayload,
  formatRupiah,
  getStoredKartuPelajarSettings,
  getStudentPairingCode,
  parseQrisMetadata,
  saveStoredKartuPelajarSettings
} from '../utils/kartuPelajarBridge';
import {
  STUDENT_CARD_THEMES,
  StudentCardVectorBackdrop
} from './CardVectorOrnaments';
import {
  KepalaSekolahSignatureSvg,
  PemprovJatimLogo,
  SchoolStampSvg,
  Sman9SurabayaLogoSvg
} from './OfficialStamps';
import { ExamCardBarcode, resolveDirectImageUrl } from './ExamCardBarcode';
import { PresensiSiswaScanPortal } from './PresensiSiswaScanPortal';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Grid2X2,
  IdCard,
  Image as ImageIcon,
  Link2,
  Printer,
  QrCode,
  ScanLine,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
  X
} from 'lucide-react';

interface KartuPelajarViewProps {
  profile: SchoolProfile;
  currentUser: User;
  siswaList: Siswa[];
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
  onUpdateSiswa: (list: Siswa[]) => void;
}

type WorkspaceTab = 'desain' | 'pengaturan' | 'scan';
type TingkatFilter = 'all' | SiswaMutasiTingkat;
type PhotoFilter = 'all' | 'has_photo' | 'no_photo';
type BrowseMode = 'fokus' | 'galeri';
type SideMode = 'both' | 'front' | 'back';
type PaperSizeOption = 'A4' | 'F4';

const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember'
];

const formatTanggalIndo = (raw?: string): string => {
  const clean = (raw || '').trim();
  if (!clean) return '-';
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return `${d} ${BULAN_ID[mo - 1]} ${y}`;
    }
  }
  return clean;
};

const getInitials = (name: string): string => {
  const tokens = (name || '').trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 'PD';
  if (tokens.length === 1) return tokens[0].slice(0, 2).toUpperCase();
  return `${tokens[0][0] || ''}${tokens[1][0] || ''}`.toUpperCase();
};

export const KartuPelajarView: React.FC<KartuPelajarViewProps> = ({
  profile,
  currentUser,
  siswaList,
  fallbackTtdKsUrl,
  fallbackStempelUrl,
  onUpdateSiswa
}) => {
  const canEdit = ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek'].includes(
    currentUser.role
  );

  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('desain');
  const [integration, setIntegration] = useState<KartuPelajarIntegrationSettings>(() => {
    const stored = getStoredKartuPelajarSettings();
    if (!stored.qrisMerchantCity && profile.kota) {
      return { ...stored, qrisMerchantCity: profile.kota };
    }
    return stored;
  });

  const [tingkatFilter, setTingkatFilter] = useState<TingkatFilter>('all');
  const [rombelFilter, setRombelFilter] = useState<string>('all');
  const [photoFilter, setPhotoFilter] = useState<PhotoFilter>('all');
  const [includeAlumni, setIncludeAlumni] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState('');

  const [browseMode, setBrowseMode] = useState<BrowseMode>('fokus');
  const [sideMode, setSideMode] = useState<SideMode>('both');
  const [paperSize, setPaperSize] = useState<PaperSizeOption>('A4');

  const [showQr, setShowQr] = useState(true);
  const [showSignatureStamp, setShowSignatureStamp] = useState(true);
  const [showCutMarks, setShowCutMarks] = useState(true);
  const [validUntil, setValidUntil] = useState('Selama Menjadi Siswa');
  const [issueDate, setIssueDate] = useState(() => {
    const now = new Date();
    return `${now.getDate()} ${BULAN_ID[now.getMonth()]} ${now.getFullYear()}`;
  });

  const [selectedId, setSelectedId] = useState<string>('');
  const [printScope, setPrintScope] = useState<'single' | 'batch'>('single');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const [urlModalTarget, setUrlModalTarget] = useState<Siswa | null>(null);
  const [urlInputValue, setUrlInputValue] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const qrisImgInputRef = useRef<HTMLInputElement>(null);
  const pendingUploadTargetRef = useRef<Siswa | null>(null);

  const resolvedSchoolLogo = resolveDirectImageUrl(
    profile.sekolahLogoUrl || profile.logoUrl
  );
  const resolvedPemprovLogo = resolveDirectImageUrl(profile.pemprovLogoUrl);
  const resolvedTtdSrc = resolveDirectImageUrl(fallbackTtdKsUrl);
  const resolvedStempelSrc = resolveDirectImageUrl(fallbackStempelUrl);

  const updateIntegration = (patch: Partial<KartuPelajarIntegrationSettings>) => {
    setIntegration(prev => {
      const next = { ...prev, ...patch };
      saveStoredKartuPelajarSettings(next);
      return next;
    });
  };

  const qrisParsedMeta = useMemo(
    () => parseQrisMetadata(integration.qrisBasePayload),
    [integration.qrisBasePayload]
  );

  const eligibleSiswa = useMemo(() => {
    return siswaList.filter(s => {
      const isAktif = !s.status || s.status === 'Aktif';
      const isAlumni = s.status === 'Alumni' || s.jenisKeluar === 'Lulus';
      if (isAktif) return true;
      return includeAlumni && isAlumni;
    });
  }, [siswaList, includeAlumni]);

  const countsByTingkat = useMemo(() => {
    const c = { all: eligibleSiswa.length, X: 0, XI: 0, XII: 0 };
    eligibleSiswa.forEach(s => {
      const t = detectTingkatFromKelas(s.rombelSaatIni || s.kelas);
      c[t] += 1;
    });
    return c;
  }, [eligibleSiswa]);

  const availableRombel = useMemo(() => {
    const set = new Set<string>();
    eligibleSiswa.forEach(s => {
      const cls = s.rombelSaatIni || s.kelas;
      if (!cls) return;
      if (tingkatFilter !== 'all' && detectTingkatFromKelas(cls) !== tingkatFilter) return;
      set.add(cls);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [eligibleSiswa, tingkatFilter]);

  const filteredSiswa = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return eligibleSiswa.filter(s => {
      const cls = s.rombelSaatIni || s.kelas || '';
      const t = detectTingkatFromKelas(cls);
      if (tingkatFilter !== 'all' && t !== tingkatFilter) return false;
      if (rombelFilter !== 'all' && cls !== rombelFilter) return false;
      const hasFoto = Boolean(resolveDirectImageUrl(s.fotoUrl));
      if (photoFilter === 'has_photo' && !hasFoto) return false;
      if (photoFilter === 'no_photo' && hasFoto) return false;
      if (!q) return true;
      return (
        (s.nama || '').toLowerCase().includes(q) ||
        (s.nisn || '').toLowerCase().includes(q) ||
        (s.nipd || s.nis || '').toLowerCase().includes(q) ||
        (cls || '').toLowerCase().includes(q)
      );
    });
  }, [eligibleSiswa, tingkatFilter, rombelFilter, photoFilter, searchTerm]);

  const selectedSiswa = useMemo(() => {
    if (filteredSiswa.length === 0) return null;
    return filteredSiswa.find(s => s.id === selectedId) || filteredSiswa[0];
  }, [filteredSiswa, selectedId]);

  useEffect(() => {
    if (selectedSiswa && selectedSiswa.id !== selectedId) {
      setSelectedId(selectedSiswa.id);
    }
  }, [selectedSiswa, selectedId]);

  const selectedIndex = selectedSiswa
    ? filteredSiswa.findIndex(s => s.id === selectedSiswa.id)
    : -1;

  const printItems = useMemo(() => {
    if (printScope === 'single' && selectedSiswa) return [selectedSiswa];
    return filteredSiswa;
  }, [printScope, selectedSiswa, filteredSiswa]);

  const applyPhotoToSiswa = (target: Siswa, nextFotoUrl: string, auditLabel: string) => {
    const trimmed = nextFotoUrl.trim();
    const updated = siswaList.map(s => (s.id === target.id ? { ...s, fotoUrl: trimmed } : s));
    onUpdateSiswa(updated);
    saveStoredSiswa(updated);
    appendAuditLog(
      auditLabel,
      trimmed
        ? `Memperbarui pas foto Kartu Pelajar ${target.nama} (${target.rombelSaatIni || target.kelas}).`
        : `Menghapus pas foto Kartu Pelajar ${target.nama}.`
    );
    setFeedback({
      type: 'success',
      message: trimmed
        ? `Pas foto ${target.nama} berhasil disimpan.`
        : `Pas foto ${target.nama} berhasil dihapus.`
    });
  };

  const triggerPhotoUploadFor = (s: Siswa) => {
    pendingUploadTargetRef.current = s;
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handlePhotoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = pendingUploadTargetRef.current;
    if (!file || !target) return;
    try {
      const dataUrl = await compressGtkPhotoFileToDataUrl(file);
      applyPhotoToSiswa(target, dataUrl, 'UPLOAD_FOTO_SISWA');
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal memproses berkas foto.'
      });
    }
  };

  const handleQrisImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateIntegration({ qrisUploadedImageUrl: reader.result, qrisMode: 'uploaded_image' });
        setFeedback({ type: 'success', message: 'Gambar QRIS resmi berhasil diunggah.' });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSavePhotoUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlModalTarget) return;
    applyPhotoToSiswa(urlModalTarget, urlInputValue, 'SET_URL_FOTO_SISWA');
    setUrlModalTarget(null);
    setUrlInputValue('');
  };

  const copyText = (label: string, text: string) => {
    navigator.clipboard?.writeText(text).then(
      () => setFeedback({ type: 'success', message: `${label} disalin ke clipboard.` }),
      () => setFeedback({ type: 'error', message: `Gagal menyalin ${label}.` })
    );
  };

  const handlePrintSingle = () => {
    if (!selectedSiswa) return;
    setPrintScope('single');
    setTimeout(() => window.print(), 80);
  };

  const handlePrintBatch = () => {
    if (filteredSiswa.length === 0) return;
    setPrintScope('batch');
    setTimeout(() => window.print(), 80);
  };

  const renderStudentCardFront = (s: Siswa, forPrint: boolean) => {
    const rombel = s.rombelSaatIni || s.kelas || 'X-1';
    const tingkat = detectTingkatFromKelas(rombel);
    const theme = STUDENT_CARD_THEMES[tingkat];
    const fotoSrc = resolveDirectImageUrl(s.fotoUrl);
    const ttl =
      s.tempatTanggalLahir ||
      (s.tempatLahir || s.tanggalLahir
        ? `${s.tempatLahir || '-'}, ${formatTanggalIndo(s.tanggalLahir)}`
        : '-');
    const pairingCode = getStudentPairingCode(s, integration.qrisPrefixKode);
    const presensiVal = buildStudentPresensiValue(integration, s);
    const qrisInfo = buildStudentQrisPayload(integration, s, profile.namaSekolah);
    const showPresensiOnFront =
      showQr &&
      (integration.cardBarcodePurpose === 'dual' ||
        integration.cardBarcodePurpose === 'presensi_link');
    const showQrisOnFrontOnly =
      showQr && integration.cardBarcodePurpose === 'qris_payment';

    return (
      <div
        className={`relative overflow-hidden rounded-[10px] select-none flex flex-col justify-between ${
          forPrint
            ? 'w-[85.6mm] h-[54mm]'
            : 'w-full max-w-[430px] min-h-[214px] sm:min-h-[268px]'
        }`}
        style={{
          background: theme.bgGradient,
          border: `1.5px solid ${theme.borderColor}`,
          boxShadow: forPrint ? 'none' : '0 10px 26px -14px rgba(15, 23, 42, 0.25)',
          color: theme.bodyTextColor
        }}
      >
        <StudentCardVectorBackdrop tingkat={tingkat} side="front" />

        {/* Header */}
        <div
          className={`relative z-10 flex items-center justify-between gap-2 ${
            forPrint ? 'px-[3mm] pt-[2.2mm] pb-[1.3mm]' : 'px-4 pt-3 pb-1.5'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`rounded-full bg-white/95 shrink-0 flex items-center justify-center overflow-hidden border ${
                forPrint ? 'w-[7mm] h-[7mm] p-[0.4mm]' : 'w-9 h-9 p-0.5'
              }`}
              style={{ borderColor: theme.borderColor }}
            >
              {resolvedSchoolLogo ? (
                <img
                  src={resolvedSchoolLogo}
                  alt={profile.namaSekolah}
                  className="w-full h-full object-contain"
                />
              ) : profile.logoType === 'default' || profile.logoType === 'default_vector' ? (
                <Sman9SurabayaLogoSvg className="w-full h-full" />
              ) : (
                <PemprovJatimLogo className="w-full h-full" />
              )}
            </div>
            <div className="min-w-0 leading-tight">
              <div
                className={`font-extrabold uppercase tracking-wider truncate ${
                  forPrint ? 'text-[5.5pt]' : 'text-[8.5px]'
                }`}
                style={{ color: theme.subTextColor }}
              >
                Kartu Tanda Pelajar · {profile.kota || 'Surabaya'}
              </div>
              <div
                className={`font-black uppercase tracking-tight truncate ${
                  forPrint ? 'text-[7.8pt]' : 'text-[12.5px]'
                }`}
                style={{ color: theme.headerTextColor }}
              >
                {profile.namaSekolah}
              </div>
            </div>
          </div>

          <div
            className={`rounded-md font-extrabold tracking-wide shrink-0 border ${
              forPrint
                ? 'px-[1.8mm] py-[0.5mm] text-[6.2pt]'
                : 'px-2.5 py-1 text-[10px]'
            }`}
            style={{
              background: theme.badgeBg,
              color: theme.badgeText,
              borderColor: theme.badgeBorder
            }}
          >
            KELAS {tingkat}
          </div>
        </div>

        <div
          className={`relative z-10 ${forPrint ? 'mx-[3mm]' : 'mx-4'}`}
          style={{ height: '1px', backgroundColor: theme.dividerColor }}
        />

        {/* Body */}
        <div
          className={`relative z-10 flex items-center flex-1 ${
            forPrint ? 'px-[3mm] py-[1.4mm] gap-[2.6mm]' : 'px-4 py-2 gap-3'
          }`}
        >
          <div
            className={`rounded-[6px] bg-white/90 overflow-hidden shrink-0 flex items-center justify-center relative group ${
              forPrint ? 'w-[17.5mm] h-[23mm]' : 'w-[70px] h-[92px]'
            }`}
            style={{
              border: `2px solid ${theme.photoRingColor}`,
              boxShadow: forPrint ? 'none' : '0 4px 10px -4px rgba(15,23,42,0.22)'
            }}
          >
            {fotoSrc ? (
              <img
                src={fotoSrc}
                alt={s.nama}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-center px-1">
                <span
                  className={`font-extrabold ${forPrint ? 'text-[8.5pt]' : 'text-base'}`}
                  style={{ color: theme.accentDarkHex }}
                >
                  {getInitials(s.nama)}
                </span>
                {!forPrint && (
                  <span
                    className="text-[8px] font-medium mt-0.5 opacity-70"
                    style={{ color: theme.mutedTextColor }}
                  >
                    Foto 3×4
                  </span>
                )}
              </div>
            )}
            {!forPrint && canEdit && (
              <button
                type="button"
                onClick={() => triggerPhotoUploadFor(s)}
                className="absolute inset-0 bg-slate-900/55 text-white opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-0.5 text-[9px] font-semibold cursor-pointer"
                title="Unggah / ganti foto siswa"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{fotoSrc ? 'Ganti' : 'Foto'}</span>
              </button>
            )}
          </div>

          <div className="flex-1 min-w-0 leading-snug">
            <div
              className={`font-extrabold leading-tight line-clamp-2 ${
                forPrint ? 'text-[7.8pt] mb-[0.8mm]' : 'text-[13px] mb-1'
              }`}
              style={{ color: theme.headerTextColor }}
            >
              {s.nama}
            </div>

            <div
              className={`grid ${
                forPrint
                  ? 'grid-cols-[11.5mm_1fr] gap-y-[0.4mm] text-[5.4pt]'
                  : 'grid-cols-[50px_1fr] gap-y-0.5 text-[10px]'
              }`}
            >
              <span className="font-medium opacity-75">NISN</span>
              <span className="font-mono font-bold tabular-nums truncate">
                : {s.nisn || '-'} / {s.nipd || s.nis || '-'}
              </span>

              <span className="font-medium opacity-75">Kelas</span>
              <span className="font-bold truncate">
                : {rombel} · {s.jenisKelamin === 'P' ? 'Perempuan' : 'Laki-laki'}
              </span>

              <span className="font-medium opacity-75">TTL</span>
              <span className="truncate">: {ttl}</span>

              <span className="font-medium opacity-75">ID Kartu</span>
              <span className="font-mono font-bold tabular-nums truncate">
                : {pairingCode}
              </span>
            </div>
          </div>
        </div>

        {/* Footer: Valid info + Barcode Presensi Masuk (or QRIS if front-only) */}
        <div
          className={`relative z-10 flex items-end justify-between gap-2 ${
            forPrint ? 'px-[3mm] pb-[1.8mm] pt-[0.3mm]' : 'px-4 pb-2.5 pt-0.5'
          }`}
        >
          <div className="min-w-0 leading-tight flex-1">
            {showPresensiOnFront && integration.presensiBarcodeMode === 'barcode_1d' && (
              <div className="bg-white/95 rounded px-1 py-0.5 inline-block mb-0.5 border border-white/80">
                <ExamCardBarcode
                  value={presensiVal}
                  mode="barcode_1d"
                  size={forPrint ? 16 : 22}
                />
              </div>
            )}
            <div
              className={`font-bold truncate ${forPrint ? 'text-[5pt]' : 'text-[9px]'}`}
              style={{ color: theme.accentDarkHex }}
            >
              Berlaku: {validUntil}
            </div>
            <div
              className={`opacity-80 truncate ${forPrint ? 'text-[4.4pt]' : 'text-[8px]'}`}
              style={{ color: theme.mutedTextColor }}
            >
              {showPresensiOnFront
                ? `Presensi Masuk · ${profile.website?.replace(/^https?:\/\//i, '') || 'Portal Sekolah'}`
                : showQrisOnFrontOnly
                ? `QRIS ${integration.qrisNmid || 'Penyandingan Sekolah'}`
                : `NPSN ${profile.npsn || '-'}`}
            </div>
          </div>

          {showPresensiOnFront && integration.presensiBarcodeMode === 'qr_link' && (
            <div className="flex flex-col items-center shrink-0">
              <div
                className={`bg-white/95 rounded p-[2px] border border-white/80 shadow-2xs flex items-center justify-center ${
                  forPrint ? 'w-[8.5mm] h-[8.5mm]' : 'w-10 h-10 sm:w-12 sm:h-12'
                }`}
              >
                <ExamCardBarcode
                  value={presensiVal}
                  mode="qr_link"
                  size={forPrint ? 28 : 42}
                  bare
                  fluid
                />
              </div>
              <span
                className={`font-extrabold uppercase tracking-wider mt-[2px] leading-none ${
                  forPrint ? 'text-[3.8pt]' : 'text-[6px] sm:text-[7px]'
                }`}
                style={{ color: theme.headerTextColor }}
              >
                QR Presensi
              </span>
            </div>
          )}

          {showQrisOnFrontOnly && (
            <div className="flex flex-col items-center shrink-0">
              <div
                className={`bg-white/95 rounded p-[2px] border border-white/80 shadow-2xs flex items-center justify-center ${
                  forPrint ? 'w-[8.5mm] h-[8.5mm]' : 'w-10 h-10 sm:w-12 sm:h-12'
                }`}
              >
                {integration.qrisMode === 'uploaded_image' && integration.qrisUploadedImageUrl ? (
                  <img
                    src={integration.qrisUploadedImageUrl}
                    alt="QRIS"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <ExamCardBarcode
                    value={qrisInfo.payload}
                    mode="qr_link"
                    size={forPrint ? 28 : 42}
                    bare
                    fluid
                  />
                )}
              </div>
              <span
                className={`font-black uppercase tracking-wider mt-[2px] leading-none ${
                  forPrint ? 'text-[3.8pt]' : 'text-[6px] sm:text-[7px]'
                }`}
                style={{ color: theme.headerTextColor }}
              >
                QRIS
              </span>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderStudentCardBack = (s: Siswa, forPrint: boolean) => {
    const rombel = s.rombelSaatIni || s.kelas || 'X-1';
    const tingkat = detectTingkatFromKelas(rombel);
    const theme = STUDENT_CARD_THEMES[tingkat];
    const qrisInfo = buildStudentQrisPayload(integration, s, profile.namaSekolah);
    const showQrisPanel =
      showQr &&
      integration.qrisEnabled &&
      (integration.cardBarcodePurpose === 'dual' ||
        integration.cardBarcodePurpose === 'qris_payment');

    return (
      <div
        className={`relative overflow-hidden rounded-[10px] select-none flex flex-col justify-between ${
          forPrint
            ? 'w-[85.6mm] h-[54mm]'
            : 'w-full max-w-[430px] min-h-[214px] sm:min-h-[268px]'
        }`}
        style={{
          background: theme.backBgGradient,
          border: `1.5px solid ${theme.borderColor}`,
          boxShadow: forPrint ? 'none' : '0 10px 26px -14px rgba(15, 23, 42, 0.25)',
          color: theme.bodyTextColor
        }}
      >
        <StudentCardVectorBackdrop tingkat={tingkat} side="back" />

        {/* Back Header */}
        <div
          className={`relative z-10 flex items-center justify-between gap-2 ${
            forPrint ? 'px-[3mm] pt-[2mm] pb-[1.2mm]' : 'px-3.5 pt-2.5 pb-1.5'
          }`}
          style={{ borderBottom: `1px solid ${theme.dividerColor}` }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {resolvedPemprovLogo ? (
              <img
                src={resolvedPemprovLogo}
                alt="Pemprov"
                className={forPrint ? 'w-[4.6mm] h-[4.6mm] object-contain' : 'w-5 h-5 object-contain'}
              />
            ) : (
              <PemprovJatimLogo className={forPrint ? 'w-[4.6mm] h-[4.6mm]' : 'w-5 h-5'} />
            )}
            <span
              className={`font-extrabold uppercase tracking-wider truncate ${
                forPrint ? 'text-[5.5pt]' : 'text-[9.5px]'
              }`}
              style={{ color: theme.headerTextColor }}
            >
              {showQrisPanel ? 'Ketentuan & Penyandingan QRIS' : 'Ketentuan Kartu Pelajar'}
            </span>
          </div>
          <span
            className={`font-mono font-bold opacity-85 ${
              forPrint ? 'text-[4.8pt]' : 'text-[8.5px]'
            }`}
            style={{ color: theme.subTextColor }}
          >
            {qrisInfo.pairingCode}
          </span>
        </div>

        {/* Middle Row: Rules + Optional QRIS Payment Panel */}
        <div
          className={`relative z-10 flex flex-1 items-center gap-2 ${
            forPrint ? 'px-[3mm] py-[1.4mm]' : 'px-3.5 py-2'
          }`}
        >
          <div className="flex-1 min-w-0 space-y-1">
            <ol
              className={`list-decimal list-inside space-y-0.5 ${
                forPrint ? 'text-[4.5pt] leading-[1.25]' : 'text-[8px] leading-snug'
              }`}
              style={{ color: theme.bodyTextColor }}
            >
              <li>Wajib dibawa setiap hari &amp; dipindai untuk presensi masuk.</li>
              <li>Identitas resmi siswa {profile.namaSekolah}.</li>
              <li>Dilarang meminjamkan atau menyalahgunakan kartu ini.</li>
              <li>Bila ditemukan, mohon dikembalikan ke alamat sekolah.</li>
            </ol>

            {showQrisPanel && (
              <div
                className={`pt-1 ${forPrint ? 'text-[4.1pt]' : 'text-[7.5px]'}`}
                style={{
                  borderTop: `1px dashed ${theme.dividerColor}`,
                  color: theme.mutedTextColor
                }}
              >
                <div className="font-bold truncate" style={{ color: theme.headerTextColor }}>
                  {integration.qrisMerchantName || `Kantin & Koperasi ${profile.namaSekolah}`}
                </div>
                <div className="font-mono truncate">
                  NMID: {integration.qrisNmid || 'Atur di Pengaturan QRIS'}
                </div>
                <div className="truncate">
                  {integration.qrisPeruntukan || 'Kantin & Layanan'} · Limit{' '}
                  {formatRupiah(integration.qrisDailyLimit)}/hr
                </div>
              </div>
            )}
          </div>

          {showQrisPanel && (
            <div
              className={`bg-white/95 rounded-lg border shrink-0 flex flex-col items-center shadow-2xs ${
                forPrint ? 'p-[1.2mm] w-[24mm]' : 'p-1.5 sm:p-2 w-[88px] sm:w-[108px]'
              }`}
              style={{ borderColor: theme.borderColor }}
            >
              <div className="w-full flex items-center justify-between mb-0.5">
                <span
                  className={`font-black tracking-tight ${
                    forPrint ? 'text-[5.2pt]' : 'text-[8.5px] sm:text-[9.5px]'
                  }`}
                  style={{ color: '#0f172a' }}
                >
                  QRIS
                </span>
                <span
                  className={`font-bold uppercase ${
                    forPrint ? 'text-[3.4pt]' : 'text-[6px] sm:text-[6.5px]'
                  }`}
                  style={{ color: theme.accentDarkHex }}
                >
                  GPN
                </span>
              </div>
              <div
                className={
                  forPrint
                    ? 'w-[18mm] h-[18mm] flex items-center justify-center'
                    : 'w-[68px] h-[68px] sm:w-[80px] sm:h-[80px] flex items-center justify-center'
                }
              >
                {integration.qrisMode === 'uploaded_image' && integration.qrisUploadedImageUrl ? (
                  <img
                    src={integration.qrisUploadedImageUrl}
                    alt="QRIS Pembayaran"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <ExamCardBarcode
                    value={qrisInfo.payload}
                    mode="qr_link"
                    size={forPrint ? 50 : 76}
                    bare
                    fluid
                  />
                )}
              </div>
              <div
                className={`font-mono font-bold text-slate-700 truncate max-w-full mt-0.5 ${
                  forPrint ? 'text-[3.4pt]' : 'text-[6px] sm:text-[6.5px]'
                }`}
              >
                {qrisInfo.isOfficialEmvco ? 'CRC16 VALID' : qrisInfo.pairingCode}
              </div>
            </div>
          )}
        </div>

        {/* Bottom School Address & Signature Block */}
        <div
          className={`relative z-10 flex items-end justify-between gap-2 ${
            forPrint ? 'px-[3mm] pb-[1.8mm] pt-[0.5mm]' : 'px-3.5 pb-2 pt-0.5'
          }`}
        >
          <div
            className={`min-w-0 leading-tight ${forPrint ? 'text-[4.2pt]' : 'text-[7.5px]'}`}
            style={{ color: theme.mutedTextColor }}
          >
            <div className="font-bold truncate" style={{ color: theme.headerTextColor }}>
              {profile.namaSekolah}
            </div>
            <div className="truncate">{profile.alamat || '-'}</div>
            <div className="font-mono">Telp. {profile.telepon || '-'}</div>
          </div>

          {showSignatureStamp && (
            <div
              className={`relative text-left shrink-0 ${
                forPrint ? 'w-[28mm] text-[4.2pt]' : 'w-[122px] text-[7.5px]'
              }`}
              style={{ color: theme.headerTextColor }}
            >
              <div>
                {profile.kota || 'Surabaya'}, {issueDate}
              </div>
              <div className="font-semibold">Kepala Sekolah,</div>
              <div className={`relative flex items-center ${forPrint ? 'h-[6.2mm]' : 'h-7'}`}>
                {resolvedStempelSrc ? (
                  <img
                    src={resolvedStempelSrc}
                    alt="Stempel"
                    className={`absolute -left-2 top-0 object-contain opacity-80 pointer-events-none ${
                      forPrint ? 'w-[6.5mm] h-[6.5mm]' : 'w-7 h-7'
                    }`}
                  />
                ) : (
                  <SchoolStampSvg
                    schoolName={profile.namaSekolah}
                    className={`absolute -left-2 top-0 opacity-70 pointer-events-none ${
                      forPrint ? 'w-[6.5mm] h-[6.5mm]' : 'w-7 h-7'
                    }`}
                  />
                )}
                {resolvedTtdSrc ? (
                  <img
                    src={resolvedTtdSrc}
                    alt="TTD Kepala Sekolah"
                    className={`relative z-10 w-auto object-contain ml-2 ${
                      forPrint ? 'h-[5.8mm]' : 'h-6'
                    }`}
                  />
                ) : (
                  <KepalaSekolahSignatureSvg
                    className={`relative z-10 ml-2 ${forPrint ? 'w-[13mm] h-[5.5mm]' : 'w-16 h-6'}`}
                  />
                )}
              </div>
              <div className="font-bold underline truncate">
                {profile.kepalaSekolah || 'Kepala Sekolah'}
              </div>
              <div className="font-mono opacity-80 truncate">
                NIP. {profile.nipKepalaSekolah || '-'}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const pageCssSize = paperSize === 'F4' ? '215mm 330mm' : 'A4 portrait';

  const previewTarget = selectedSiswa || eligibleSiswa[0] || null;
  const previewPresensiUrl = previewTarget
    ? buildStudentPresensiValue(integration, previewTarget)
    : '';
  const previewQris = previewTarget
    ? buildStudentQrisPayload(integration, previewTarget, profile.namaSekolah)
    : null;

  return (
    <div className="space-y-4">
      <style>{`
        @media print {
          @page {
            size: ${pageCssSize};
            margin: 10mm;
          }
          html, body {
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body * {
            visibility: hidden !important;
          }
          #printable-kartu-pelajar-sheet,
          #printable-kartu-pelajar-sheet * {
            visibility: visible !important;
          }
          #printable-kartu-pelajar-sheet {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            display: block !important;
            background: #ffffff !important;
          }
          .kp-print-pair {
            break-inside: avoid;
            page-break-inside: avoid;
          }
        }
      `}</style>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/jpg"
        onChange={handlePhotoFileSelected}
        className="hidden"
      />
      <input
        ref={qrisImgInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/jpg"
        onChange={handleQrisImageUpload}
        className="hidden"
      />

      {/* Top Workspace Header & Mode Tabs */}
      <div className="no-print bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <IdCard className="w-5 h-5 text-emerald-700 shrink-0" />
              <h2 className="text-base font-bold text-slate-900">
                Kartu Pelajar, Presensi QR &amp; Penyandingan QRIS
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Kelas X (Hijau Soft), Kelas XI (Kuning Soft), Kelas XII (Merah Soft) berornamen vektor — dilengkapi barcode presensi masuk &amp; penyandingan pembayaran QRIS.
            </p>
          </div>

          <div className="inline-flex p-1 bg-slate-100 rounded-lg border border-slate-200 text-xs font-semibold flex-wrap">
            {(
              [
                { id: 'desain', label: 'Desain & Cetak Kartu', icon: IdCard },
                { id: 'pengaturan', label: 'Pengaturan Presensi & QRIS', icon: Settings },
                { id: 'scan', label: 'Scan Presensi Masuk', icon: ScanLine }
              ] as const
            ).map(tab => {
              const Icon = tab.icon;
              const active = workspaceTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setWorkspaceTab(tab.id)}
                  className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-emerald-700' : ''}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Feedback */}
        {feedback && (
          <div
            className={`px-3 py-2 rounded-md border text-xs flex items-center justify-between gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-slate-400 hover:text-slate-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Filters shown when on Desain tab */}
        {workspaceTab === 'desain' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {(
                  [
                    { id: 'all', label: 'Semua Jenjang', count: countsByTingkat.all, swatch: 'bg-gradient-to-r from-emerald-300 via-amber-200 to-rose-200 border-slate-400' },
                    { id: 'X', label: 'Kelas X · Hijau Soft', count: countsByTingkat.X, swatch: STUDENT_CARD_THEMES.X.swatchClass },
                    { id: 'XI', label: 'Kelas XI · Kuning Soft', count: countsByTingkat.XI, swatch: STUDENT_CARD_THEMES.XI.swatchClass },
                    { id: 'XII', label: 'Kelas XII · Merah Soft', count: countsByTingkat.XII, swatch: STUDENT_CARD_THEMES.XII.swatchClass }
                  ] as const
                ).map(item => {
                  const active = tingkatFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTingkatFilter(item.id);
                        setRombelFilter('all');
                      }}
                      className={`px-3 py-1.5 rounded-lg border font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                          : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      <span className={`w-3.5 h-3.5 rounded-sm border ${item.swatch}`} />
                      <span>{item.label}</span>
                      <span className={`font-mono text-[11px] tabular-nums ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                        ({item.count})
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex p-0.5 bg-slate-100 rounded-lg border border-slate-200 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setBrowseMode('fokus')}
                    className={`px-2.5 py-1 rounded-md flex items-center gap-1 cursor-pointer ${
                      browseMode === 'fokus' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    <IdCard className="w-3.5 h-3.5" />
                    <span>Fokus</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBrowseMode('galeri')}
                    className={`px-2.5 py-1 rounded-md flex items-center gap-1 cursor-pointer ${
                      browseMode === 'galeri' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    <Grid2X2 className="w-3.5 h-3.5" />
                    <span>Galeri</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handlePrintSingle}
                  disabled={!selectedSiswa}
                  className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Cetak Kartu Ini</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrintBatch}
                  disabled={filteredSiswa.length === 0}
                  className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs disabled:opacity-40 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Semua ({filteredSiswa.length})</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder="Cari nama siswa, NISN, NIPD, atau rombel..."
                  className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-md bg-slate-50/50 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </div>

              <select
                value={rombelFilter}
                onChange={e => setRombelFilter(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white font-medium text-slate-800"
              >
                <option value="all">Semua Rombel</option>
                {availableRombel.map(r => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>

              <select
                value={photoFilter}
                onChange={e => setPhotoFilter(e.target.value as PhotoFilter)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white font-medium text-slate-800"
              >
                <option value="all">Semua Foto</option>
                <option value="has_photo">Ada Foto</option>
                <option value="no_photo">Belum Ada Foto</option>
              </select>

              <select
                value={integration.cardBarcodePurpose}
                onChange={e =>
                  updateIntegration({ cardBarcodePurpose: e.target.value as CardBarcodePurpose })
                }
                className="px-2.5 py-1.5 border border-indigo-300 rounded-md bg-indigo-50 font-semibold text-indigo-900"
                title="Fungsi barcode pada kartu pelajar"
              >
                <option value="dual">Dual: QR Presensi + QRIS</option>
                <option value="presensi_link">Presensi Masuk Saja</option>
                <option value="qris_payment">Pembayaran QRIS Saja</option>
              </select>

              <select
                value={sideMode}
                onChange={e => setSideMode(e.target.value as SideMode)}
                className="px-2.5 py-1.5 border border-emerald-300 rounded-md bg-emerald-50 font-semibold text-emerald-900"
              >
                <option value="both">Depan &amp; Belakang</option>
                <option value="front">Sisi Depan Saja</option>
                <option value="back">Sisi Belakang Saja</option>
              </select>

              <select
                value={paperSize}
                onChange={e => setPaperSize(e.target.value as PaperSizeOption)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white font-medium text-slate-800"
              >
                <option value="A4">Kertas A4</option>
                <option value="F4">Kertas F4</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-[11px] text-slate-700">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showQr}
                    onChange={e => setShowQr(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  <span>Tampilkan QR / Barcode</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showSignatureStamp}
                    onChange={e => setShowSignatureStamp(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  <span>TTD &amp; Stempel KS</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showCutMarks}
                    onChange={e => setShowCutMarks(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  <span>Garis Potong</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeAlumni}
                    onChange={e => setIncludeAlumni(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  <span>Sertakan Alumni</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5">
                  <span className="text-slate-500">Berlaku:</span>
                  <input
                    type="text"
                    value={validUntil}
                    onChange={e => setValidUntil(e.target.value)}
                    className="px-2 py-0.5 border border-slate-300 rounded w-38 font-medium text-slate-800"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <span className="text-slate-500">Tgl Terbit:</span>
                  <input
                    type="text"
                    value={issueDate}
                    onChange={e => setIssueDate(e.target.value)}
                    className="px-2 py-0.5 border border-slate-300 rounded w-28 font-medium text-slate-800"
                  />
                </label>
              </div>
            </div>
          </>
        )}
      </div>

      {/* TAB 1: DESAIN & CETAK */}
      {workspaceTab === 'desain' && (
        <div className="no-print">
          {filteredSiswa.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-xs text-slate-500">
              Tidak ada data peserta didik yang cocok dengan filter saat ini.
            </div>
          ) : browseMode === 'fokus' && selectedSiswa ? (
            <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-4 items-start">
              <aside className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs">
                <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>Daftar Siswa ({filteredSiswa.length})</span>
                  <span className="text-[10px] font-medium text-slate-500">Pilih siswa</span>
                </div>
                <div className="max-h-[640px] overflow-y-auto divide-y divide-slate-100">
                  {filteredSiswa.map(s => {
                    const active = s.id === selectedSiswa.id;
                    const cls = s.rombelSaatIni || s.kelas || 'X-1';
                    const t = detectTingkatFromKelas(cls);
                    const theme = STUDENT_CARD_THEMES[t];
                    const fotoSrc = resolveDirectImageUrl(s.fotoUrl);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedId(s.id)}
                        className={`w-full text-left px-3 py-2.5 flex items-center gap-2.5 transition-colors cursor-pointer ${
                          active ? 'bg-slate-100' : 'hover:bg-slate-50'
                        }`}
                      >
                        <span className={`w-2.5 h-8 rounded-full border shrink-0 ${theme.swatchClass}`} />
                        <div className="w-8 h-10 rounded overflow-hidden border border-slate-200 bg-slate-100 shrink-0 flex items-center justify-center">
                          {fotoSrc ? (
                            <img src={fotoSrc} alt={s.nama} className="w-full h-full object-cover object-top" />
                          ) : (
                            <span className="text-[10px] font-bold text-slate-500">
                              {getInitials(s.nama)}
                            </span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">{s.nama}</div>
                          <div className="text-[10.5px] text-slate-500 truncate">
                            {cls} · {getStudentPairingCode(s, integration.qrisPrefixKode)}
                          </div>
                        </div>
                        {fotoSrc ? (
                          <ImageIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <Camera className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </aside>

              <div className="space-y-3">
                <div className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-xs text-xs">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => selectedIndex > 0 && setSelectedId(filteredSiswa[selectedIndex - 1].id)}
                      disabled={selectedIndex <= 0}
                      className="p-1.5 border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="font-mono text-[11px] text-slate-600 tabular-nums px-1.5">
                      {selectedIndex + 1} / {filteredSiswa.length}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        selectedIndex >= 0 &&
                        selectedIndex < filteredSiswa.length - 1 &&
                        setSelectedId(filteredSiswa[selectedIndex + 1].id)
                      }
                      disabled={selectedIndex < 0 || selectedIndex >= filteredSiswa.length - 1}
                      className="p-1.5 border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  {canEdit && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => triggerPhotoUploadFor(selectedSiswa)}
                        className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{selectedSiswa.fotoUrl ? 'Ganti Foto' : 'Upload Foto'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUrlModalTarget(selectedSiswa);
                          setUrlInputValue(selectedSiswa.fotoUrl || '');
                        }}
                        className="px-2.5 py-1.5 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded font-medium flex items-center gap-1.5 cursor-pointer"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Link URL</span>
                      </button>
                      {selectedSiswa.fotoUrl && (
                        <button
                          type="button"
                          onClick={() => applyPhotoToSiswa(selectedSiswa, '', 'HAPUS_FOTO_SISWA')}
                          className="px-2.5 py-1.5 border border-rose-200 hover:bg-rose-50 text-rose-700 rounded font-medium flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-6 shadow-xs space-y-5">
                  <div className="flex flex-wrap items-start justify-center gap-6">
                    {(sideMode === 'both' || sideMode === 'front') && (
                      <div className="space-y-2 w-full max-w-[430px]">
                        <div className="text-[11px] font-semibold text-slate-500 text-center">
                          Sisi Depan (Identitas &amp; Barcode Presensi)
                        </div>
                        {renderStudentCardFront(selectedSiswa, false)}
                      </div>
                    )}
                    {(sideMode === 'both' || sideMode === 'back') && (
                      <div className="space-y-2 w-full max-w-[430px]">
                        <div className="text-[11px] font-semibold text-slate-500 text-center">
                          Sisi Belakang (Ketentuan &amp; QRIS Pembayaran)
                        </div>
                        {renderStudentCardBack(selectedSiswa, false)}
                      </div>
                    )}
                  </div>

                  {/* Live Pairing Summary Strip */}
                  {previewQris && (
                    <div className="border-t border-slate-100 pt-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-800 flex items-center gap-1.5">
                            <QrCode className="w-3.5 h-3.5 text-emerald-700" />
                            Tautan Presensi Masuk ({selectedSiswa.nama})
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText('Tautan Presensi', previewPresensiUrl)}
                            className="text-emerald-700 hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" /> Salin
                          </button>
                        </div>
                        <div className="font-mono text-[10px] text-slate-600 break-all">
                          {previewPresensiUrl}
                        </div>
                      </div>

                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-800 flex items-center gap-1.5">
                            <CreditCard className="w-3.5 h-3.5 text-indigo-700" />
                            Penyandingan QRIS ({previewQris.sourceLabel})
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText('Payload QRIS Siswa', previewQris.payload)}
                            className="text-indigo-700 hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" /> Salin
                          </button>
                        </div>
                        <div className="font-mono text-[10px] text-slate-600 break-all line-clamp-2">
                          {previewQris.payload}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {filteredSiswa.map(s => (
                <div
                  key={s.id}
                  className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{s.nama}</div>
                      <div className="text-[11px] text-slate-500">
                        {s.rombelSaatIni || s.kelas} · Kode {getStudentPairingCode(s, integration.qrisPrefixKode)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => triggerPhotoUploadFor(s)}
                          className="px-2 py-1 border border-slate-300 hover:bg-slate-50 rounded font-medium flex items-center gap-1 cursor-pointer text-[11px]"
                        >
                          <Camera className="w-3 h-3 text-emerald-700" />
                          <span>{s.fotoUrl ? 'Ganti' : 'Foto'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(s.id);
                          setPrintScope('single');
                          setTimeout(() => window.print(), 80);
                        }}
                        className="px-2 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded font-medium flex items-center gap-1 cursor-pointer text-[11px]"
                      >
                        <Printer className="w-3 h-3" />
                        <span>Cetak</span>
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    {(sideMode === 'both' || sideMode === 'front') && renderStudentCardFront(s, false)}
                    {(sideMode === 'both' || sideMode === 'back') && renderStudentCardBack(s, false)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PENGATURAN PRESENSI & QRIS */}
      {workspaceTab === 'pengaturan' && (
        <div className="no-print grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Panel Presensi Kehadiran Masuk */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-4 text-xs">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <QrCode className="w-4 h-4 text-emerald-700" />
              <h3 className="font-bold text-sm text-slate-900">
                Pengaturan Link &amp; Barcode Presensi Masuk
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Format Barcode Presensi
                </label>
                <select
                  value={integration.presensiBarcodeMode}
                  onChange={e =>
                    updateIntegration({ presensiBarcodeMode: e.target.value as PresensiBarcodeMode })
                  }
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-md bg-white font-medium"
                >
                  <option value="qr_link">QR Code Link URL (Direkomendasikan)</option>
                  <option value="barcode_1d">Barcode 1D Garis (Code 39 / USB Scanner)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Batas Jam Masuk (WIB)
                </label>
                <input
                  type="time"
                  value={integration.presensiJamMasukBatas}
                  onChange={e => updateIntegration({ presensiJamMasukBatas: e.target.value })}
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-md font-mono font-semibold"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Base URL Portal Presensi (Opsional)
              </label>
              <input
                type="url"
                value={integration.presensiBaseUrl}
                onChange={e => updateIntegration({ presensiBaseUrl: e.target.value })}
                placeholder="Kosongkan untuk otomatis memakai alamat aplikasi ini (mis. https://s.id/sipsman9)"
                className="w-full px-2.5 py-2 border border-slate-300 rounded-md font-mono"
              />
              <p className="text-[10.5px] text-slate-500 mt-1">
                Isi dengan domain singkat sekolah Anda agar alamat di QR kartu semakin pendek dan cepat dipindai.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block font-semibold text-slate-700">
                  Template Tautan Presensi Siswa
                </label>
                <button
                  type="button"
                  onClick={() => updateIntegration({ presensiLinkTemplate: '{origin}/?ps={kode}' })}
                  className="text-[10.5px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                >
                  Pakai Link Singkat
                </button>
              </div>
              <input
                type="text"
                value={integration.presensiLinkTemplate}
                onChange={e => updateIntegration({ presensiLinkTemplate: e.target.value })}
                placeholder="{origin}/?ps={kode}"
                className="w-full px-2.5 py-2 border border-slate-300 rounded-md font-mono text-[11px]"
              />
              <p className="text-[10.5px] text-slate-500 mt-1">
                Format singkat bawaan: <code>{'{origin}/?ps={kode}'}</code>. Variabel lain: <code>{'{nisn}'}</code>, <code>{'{nis}'}</code>, <code>{'{nipd}'}</code>, <code>{'{id}'}</code>, <code>{'{kelas}'}</code>, <code>{'{nama}'}</code>.
              </p>
            </div>

            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 space-y-1">
              <div className="font-bold text-emerald-900">
                Uji Tautan Presensi ({previewTarget?.nama || 'Belum ada siswa'})
              </div>
              <div className="font-mono text-[10.5px] text-emerald-800 break-all">
                {previewPresensiUrl || 'Tambahkan data siswa terlebih dahulu.'}
              </div>
              <div className="pt-1 flex gap-2">
                <button
                  type="button"
                  onClick={() => setWorkspaceTab('scan')}
                  className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded font-semibold cursor-pointer"
                >
                  Buka Portal Scan Presensi
                </button>
              </div>
            </div>
          </div>

          {/* Panel Penyandingan Pembayaran QRIS */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-indigo-700" />
                <h3 className="font-bold text-sm text-slate-900">
                  Penyandingan Pembayaran QRIS Resmi
                </h3>
              </div>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={integration.qrisEnabled}
                  onChange={e => updateIntegration({ qrisEnabled: e.target.checked })}
                  className="rounded border-slate-300 text-indigo-600"
                />
                <span>Aktifkan</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Mode Penyandingan QRIS
                </label>
                <select
                  value={integration.qrisMode}
                  onChange={e => updateIntegration({ qrisMode: e.target.value as QrisPayloadMode })}
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-md bg-white font-medium"
                >
                  <option value="emvco_payload">Payload EMVCo QRIS Bank/PJSP (000201...)</option>
                  <option value="merchant_pairing">Kode Merchant / Link Pembayaran Kantin</option>
                  <option value="uploaded_image">Unggah Gambar QRIS Resmi Sekolah</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Prefix Kode Penyandingan
                </label>
                <input
                  type="text"
                  maxLength={4}
                  value={integration.qrisPrefixKode}
                  onChange={e => updateIntegration({ qrisPrefixKode: e.target.value.toUpperCase() })}
                  placeholder="S9"
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-md font-mono font-bold uppercase"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nama Merchant (Kantin / Koperasi / Komite)
                </label>
                <input
                  type="text"
                  value={integration.qrisMerchantName}
                  onChange={e => updateIntegration({ qrisMerchantName: e.target.value })}
                  placeholder="Koperasi Siswa / Kantin Sekolah"
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  NMID (National Merchant ID)
                </label>
                <input
                  type="text"
                  value={integration.qrisNmid}
                  onChange={e => updateIntegration({ qrisNmid: e.target.value })}
                  placeholder="ID1025xxxxxxxx"
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-md font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kota Merchant</label>
                <input
                  type="text"
                  value={integration.qrisMerchantCity}
                  onChange={e => updateIntegration({ qrisMerchantCity: e.target.value })}
                  placeholder="Surabaya"
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Limit Harian (Rp)</label>
                <input
                  type="number"
                  min={0}
                  step={5000}
                  value={integration.qrisDailyLimit}
                  onChange={e => updateIntegration({ qrisDailyLimit: Number(e.target.value) || 0 })}
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-md font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Peruntukan</label>
                <input
                  type="text"
                  value={integration.qrisPeruntukan}
                  onChange={e => updateIntegration({ qrisPeruntukan: e.target.value })}
                  placeholder="Kantin & Koperasi"
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-md"
                />
              </div>
            </div>

            {integration.qrisMode === 'emvco_payload' && (
              <div className="space-y-1.5">
                <label className="block font-semibold text-slate-700">
                  Payload String QRIS Resmi Bank / PJSP (mulai <code>000201...</code>)
                </label>
                <textarea
                  rows={3}
                  value={integration.qrisBasePayload}
                  onChange={e => updateIntegration({ qrisBasePayload: e.target.value })}
                  placeholder="Tempel hasil scan teks QRIS statis dari Bank Jatim / BCA / BRI / Mandiri / GoPay / DANA sekolah di sini. Sistem otomatis menyisipkan Tag 62 (NISN & Kode Penyandingan siswa) lalu menghitung ulang CRC16-CCITT."
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-md font-mono text-[10.5px]"
                />
                {integration.qrisBasePayload.trim() && (
                  <div
                    className={`px-3 py-2 rounded-md border flex items-start gap-2 text-[11px] ${
                      qrisParsedMeta.validFormat && qrisParsedMeta.crcValid
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    {qrisParsedMeta.validFormat && qrisParsedMeta.crcValid ? (
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      {qrisParsedMeta.validFormat ? (
                        <>
                          <div className="font-bold">
                            {qrisParsedMeta.crcValid
                              ? 'Struktur EMVCo QRIS Valid (CRC16 Cocok)'
                              : `Format OK, tetapi CRC berbeda (terbaca ${qrisParsedMeta.declaredCrc}, seharusnya ${qrisParsedMeta.computedCrc})`}
                          </div>
                          <div>
                            Merchant: <strong>{qrisParsedMeta.merchantName || '-'}</strong> · Kota:{' '}
                            <strong>{qrisParsedMeta.merchantCity || '-'}</strong>
                            {qrisParsedMeta.acquirerDomain && ` · ${qrisParsedMeta.acquirerDomain}`}
                          </div>
                        </>
                      ) : (
                        <span>{qrisParsedMeta.error || 'Format QRIS belum valid.'}</span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {integration.qrisMode === 'merchant_pairing' && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Template Link Pembayaran / E-Wallet Sekolah (Opsional)
                </label>
                <input
                  type="text"
                  value={integration.qrisPaymentLinkTemplate}
                  onChange={e => updateIntegration({ qrisPaymentLinkTemplate: e.target.value })}
                  placeholder="https://pay.sekolah.sch.id/?k={kode}"
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-md font-mono text-[11px]"
                />
              </div>
            )}

            {integration.qrisMode === 'uploaded_image' && (
              <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50">
                <button
                  type="button"
                  onClick={() => qrisImgInputRef.current?.click()}
                  className="px-3 py-1.5 bg-indigo-700 hover:bg-indigo-800 text-white rounded font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Unggah Gambar QRIS Resmi</span>
                </button>
                {integration.qrisUploadedImageUrl && (
                  <>
                    <img
                      src={integration.qrisUploadedImageUrl}
                      alt="Pratinjau QRIS"
                      className="w-12 h-12 rounded border border-slate-300 bg-white object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => updateIntegration({ qrisUploadedImageUrl: '' })}
                      className="text-rose-700 hover:underline font-semibold cursor-pointer"
                    >
                      Hapus
                    </button>
                  </>
                )}
              </div>
            )}

            <p className="text-[10.5px] text-slate-500">
              Catatan: Aplikasi tidak menyimpan saldo uang atau nomor rekening pribadi. Untuk transaksi bank/e-wallet langsung, tempel string QRIS resmi milik koperasi/sekolah pada kolom di atas.
            </p>
          </div>
        </div>
      )}

      {/* TAB 3: SCAN PRESENSI MASUK & LOG */}
      {workspaceTab === 'scan' && (
        <div className="no-print">
          <PresensiSiswaScanPortal
            profile={profile}
            siswaList={siswaList}
            settings={integration}
          />
        </div>
      )}

      {/* Dedicated Hidden-on-Screen Official CR80 Print Sheet */}
      <div id="printable-kartu-pelajar-sheet" className="hidden print:block">
        {sideMode === 'both' ? (
          <div className="flex flex-col gap-[5mm] items-center">
            {printItems.map(s => (
              <div
                key={`kp-pair-${s.id}`}
                className={`kp-print-pair flex items-center gap-[4mm] ${
                  showCutMarks ? 'p-[2mm] border border-dashed border-slate-400' : ''
                }`}
              >
                {renderStudentCardFront(s, true)}
                {renderStudentCardBack(s, true)}
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-[6mm] justify-items-center">
            {printItems.map(s => (
              <div
                key={`kp-single-${s.id}`}
                className={`kp-print-pair ${
                  showCutMarks ? 'p-[1.5mm] border border-dashed border-slate-400' : ''
                }`}
              >
                {sideMode === 'front'
                  ? renderStudentCardFront(s, true)
                  : renderStudentCardBack(s, true)}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* URL Photo Modal */}
      {urlModalTarget && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 max-w-md w-full p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div>
                <h3 className="font-bold text-sm text-slate-900">Tautan Foto Kartu Pelajar</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">{urlModalTarget.nama}</p>
              </div>
              <button
                type="button"
                onClick={() => setUrlModalTarget(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSavePhotoUrl} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  URL Gambar / Tautan Google Drive:
                </label>
                <input
                  type="url"
                  required
                  value={urlInputValue}
                  onChange={e => setUrlInputValue(e.target.value)}
                  placeholder="https://drive.google.com/file/d/.../view"
                  className="w-full px-3 py-2 border border-slate-300 rounded font-mono text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setUrlModalTarget(null)}
                  className="px-3.5 py-1.5 border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded font-semibold"
                >
                  Simpan Foto URL
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
