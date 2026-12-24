import React from 'react';
import { SchoolProfile } from '../types';
import {
  AwardRecipientType,
  PiagamThemeConfig,
  formatTanggalIndo
} from '../utils/penghargaanHelpers';
import {
  KepalaSekolahSignatureSvg,
  PemprovJatimLogo,
  SchoolStampSvg,
  Sman9SurabayaLogoSvg
} from './OfficialStamps';
import { ExamCardBarcode, resolveDirectImageUrl } from './ExamCardBarcode';

interface PiagamPrintSheetProps {
  profile: SchoolProfile;
  theme: PiagamThemeConfig;
  recipientType: AwardRecipientType;
  nama: string;
  identitasLabel: string;
  identitasValue: string;
  jabatanAtauKelas: string;
  predikat: string;
  judulPrestasi: string;
  bidang: string;
  tingkat: string;
  nomorPiagam: string;
  redaksiDasar: string;
  tanggalIso: string;
  kota: string;
  namaKepsek: string;
  nipKepsek: string;
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
  showQr?: boolean;
  showTtdStempel?: boolean;
  showPemprovLogo?: boolean;
}

const CornerFlourish: React.FC<{ color: string; accent: string; className?: string }> = ({
  color,
  accent,
  className = ''
}) => (
  <svg
    viewBox="0 0 80 80"
    className={`w-16 h-16 pointer-events-none select-none ${className}`}
    aria-hidden="true"
  >
    <path d="M4,4 L68,4 C42,10 10,42 4,68 Z" fill={color} opacity="0.14" />
    <path d="M6,6 L58,6 M6,6 L6,58" stroke={color} strokeWidth="2.8" fill="none" />
    <path d="M12,12 L44,12 M12,12 L12,44" stroke={accent} strokeWidth="1.5" fill="none" />
    <circle cx="15" cy="15" r="3" fill={accent} />
    <path d="M18,6 C26,18 32,20 44,16" stroke={accent} strokeWidth="1.1" fill="none" opacity="0.8" />
    <path d="M6,18 C18,26 20,32 16,44" stroke={accent} strokeWidth="1.1" fill="none" opacity="0.8" />
  </svg>
);

const RibbonSealSvg: React.FC<{ sealHex: string; sealAccentHex: string }> = ({
  sealHex,
  sealAccentHex
}) => (
  <svg viewBox="0 0 110 130" className="w-[74px] h-[86px] select-none" aria-hidden="true">
    <polygon points="36,70 22,124 42,112 52,126 56,74" fill={sealHex} opacity="0.92" />
    <polygon points="74,70 88,124 68,112 58,126 54,74" fill={sealHex} opacity="0.82" />
    <circle cx="55" cy="48" r="36" fill={sealHex} stroke={sealAccentHex} strokeWidth="2.5" />
    <circle cx="55" cy="48" r="29" fill="none" stroke={sealAccentHex} strokeWidth="1.2" strokeDasharray="3 2" />
    <circle cx="55" cy="48" r="23" fill={sealAccentHex} opacity="0.22" />
    <polygon
      points="55,28 60.5,40 73.5,41.5 63.8,50.5 66.5,63.2 55,56.5 43.5,63.2 46.2,50.5 36.5,41.5 49.5,40"
      fill={sealAccentHex}
    />
  </svg>
);

export const PiagamPrintSheet: React.FC<PiagamPrintSheetProps> = ({
  profile,
  theme,
  recipientType,
  nama,
  identitasLabel,
  identitasValue,
  jabatanAtauKelas,
  predikat,
  judulPrestasi,
  bidang,
  tingkat,
  nomorPiagam,
  redaksiDasar,
  tanggalIso,
  kota,
  namaKepsek,
  nipKepsek,
  fallbackTtdKsUrl,
  fallbackStempelUrl,
  showQr = true,
  showTtdStempel = true,
  showPemprovLogo = true
}) => {
  const ttdUrl = resolveDirectImageUrl(fallbackTtdKsUrl);
  const stempelUrl = resolveDirectImageUrl(fallbackStempelUrl);
  const [ttdFailed, setTtdFailed] = React.useState(false);
  const [stempelFailed, setStempelFailed] = React.useState(false);

  React.useEffect(() => {
    setTtdFailed(false);
  }, [ttdUrl]);

  React.useEffect(() => {
    setStempelFailed(false);
  }, [stempelUrl]);

  const kategoriSub =
    recipientType === 'guru'
      ? 'PENDIDIK / GURU BERPRESTASI'
      : recipientType === 'tendik'
        ? 'TENAGA KEPENDIDIKAN TERBAIK'
        : 'SISWA BERPRESTASI';

  const qrVerifyUrl = `https://s.id/sipsman9?pgm=${encodeURIComponent(nomorPiagam || 'SMAN9')}`;

  return (
    <div
      className="piagam-print-sheet relative overflow-hidden shadow-2xl mx-auto select-text"
      style={{
        width: '297mm',
        height: '210mm',
        backgroundColor: theme.bgHex,
        backgroundImage: `radial-gradient(circle at 50% 45%, #FFFFFF 0%, ${theme.paperTintHex} 78%, ${theme.bgHex} 100%)`
      }}
    >
      {/* Subtle Guilloche-style Outer Borders */}
      <div
        className="absolute inset-[6mm] pointer-events-none"
        style={{ border: `4px solid ${theme.borderPrimaryHex}` }}
      />
      <div
        className="absolute inset-[8.5mm] pointer-events-none"
        style={{ border: `1.8px solid ${theme.borderAccentHex}` }}
      />
      <div
        className="absolute inset-[10.5mm] pointer-events-none"
        style={{ border: `0.9px dashed ${theme.borderPrimaryHex}`, opacity: 0.45 }}
      />

      {/* Four Ornate Corners */}
      <CornerFlourish
        color={theme.borderPrimaryHex}
        accent={theme.borderAccentHex}
        className="absolute top-[7mm] left-[7mm]"
      />
      <CornerFlourish
        color={theme.borderPrimaryHex}
        accent={theme.borderAccentHex}
        className="absolute top-[7mm] right-[7mm] rotate-90"
      />
      <CornerFlourish
        color={theme.borderPrimaryHex}
        accent={theme.borderAccentHex}
        className="absolute bottom-[7mm] left-[7mm] -rotate-90"
      />
      <CornerFlourish
        color={theme.borderPrimaryHex}
        accent={theme.borderAccentHex}
        className="absolute bottom-[7mm] right-[7mm] rotate-180"
      />

      {/* Centered Watermark */}
      <div
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-center pointer-events-none select-none opacity-[0.055]"
      >
        <Sman9SurabayaLogoSvg
          customUrl={profile.sekolahLogoUrl}
          className="w-[105mm] h-[105mm]"
        />
      </div>

      {/* Main Content Container */}
      <div className="relative z-10 w-full h-full flex flex-col justify-between px-[20mm] py-[14mm] text-center">
        {/* Header Institutions */}
        <div className="flex items-center justify-center gap-5">
          {showPemprovLogo && (
            <div className="w-[16mm] h-[16mm] flex items-center justify-center shrink-0">
              <PemprovJatimLogo customUrl={profile.pemprovLogoUrl} className="w-full h-full" />
            </div>
          )}

          <div className="leading-tight">
            <div
              className="text-[11px] font-bold uppercase tracking-[0.2em]"
              style={{ color: theme.borderPrimaryHex }}
            >
              Pemerintah Provinsi Jawa Timur • Dinas Pendidikan
            </div>
            <div
              className="text-[18px] font-black uppercase tracking-[0.08em] mt-0.5"
              style={{ color: theme.titleHex }}
            >
              {profile.namaSekolah || 'SMA NEGERI 9 SURABAYA'}
            </div>
            <div className="text-[9.5px] text-slate-600 mt-0.5">
              {profile.alamat || 'Jl. Wijaya Kusuma No. 48, Surabaya'} • Laman: sman9sby.sch.id • Portal: s.id/sipsman9
            </div>
          </div>

          <div className="w-[16mm] h-[16mm] flex items-center justify-center shrink-0">
            <Sman9SurabayaLogoSvg customUrl={profile.sekolahLogoUrl} className="w-full h-full" />
          </div>
        </div>

        {/* Certificate Title */}
        <div className="mt-1">
          <div className="flex items-center justify-center gap-3 mb-1">
            <span className="h-[1.5px] w-16" style={{ backgroundColor: theme.borderAccentHex }} />
            <span
              className="text-[10px] font-bold uppercase tracking-[0.28em]"
              style={{ color: theme.borderAccentHex }}
            >
              {kategoriSub}
            </span>
            <span className="h-[1.5px] w-16" style={{ backgroundColor: theme.borderAccentHex }} />
          </div>

          <h1
            className="font-serif font-bold tracking-[0.12em] uppercase leading-none"
            style={{ color: theme.titleHex, fontSize: '39px' }}
          >
            Piagam Penghargaan
          </h1>
          <div className="text-[11px] font-mono font-semibold text-slate-700 mt-1.5">
            Nomor: {nomorPiagam || '421.3/001/PGM/101.6.1.9/2026'}
          </div>
        </div>

        {/* Recipient Body */}
        <div className="space-y-1.5 my-1">
          <p className="text-[13px] font-serif italic text-slate-700">
            Diberikan dengan penuh rasa bangga dan penghargaan setinggi-tingginya kepada:
          </p>

          <div className="py-1">
            <div
              className="font-serif font-bold tracking-wide inline-block px-8 pb-1 leading-tight"
              style={{
                color: theme.nameHex,
                fontSize: '31px',
                borderBottom: `2px solid ${theme.borderAccentHex}`
              }}
            >
              {(nama || '').trim() || 'Nama Penerima Penghargaan'}
            </div>
          </div>

          <div className="text-[12px] font-semibold text-slate-700">
            {jabatanAtauKelas || '-'}
            {identitasValue ? `  |  ${identitasLabel}: ${identitasValue}` : ''}
          </div>

          <p className="text-[12.5px] text-slate-700 pt-1.5">
            Atas prestasi, keteladanan, dan dedikasi terbaik sebagai:
          </p>

          <div
            className="text-[18px] font-extrabold uppercase tracking-wider leading-tight"
            style={{ color: theme.borderAccentHex }}
          >
            {predikat || 'PENERIMA PENGHARGAAN TERBAIK'}
          </div>

          <div className="text-[14.5px] font-bold text-slate-900 max-w-[230mm] mx-auto leading-snug">
            {judulPrestasi || 'Capaian Kinerja dan Prestasi Unggul di Lingkungan SMA Negeri 9 Surabaya'}
            {bidang ? ` — Bidang ${bidang}` : ''}
            {tingkat ? ` (${tingkat})` : ''}
          </div>

          {redaksiDasar && (
            <p className="text-[11px] text-slate-600 max-w-[220mm] mx-auto leading-relaxed pt-0.5">
              {redaksiDasar}
            </p>
          )}
        </div>

        {/* Footer: QR + Golden Seal + Signature */}
        <div className="grid grid-cols-[1fr_auto_1.15fr] items-end gap-4 pt-1">
          {/* Left: Verification QR */}
          <div className="flex items-end justify-start gap-2.5 text-left pb-1">
            {showQr && (
              <>
                <div
                  className="w-[21mm] h-[21mm] p-1 bg-white rounded-md shrink-0 flex items-center justify-center"
                  style={{ border: `1.5px solid ${theme.borderPrimaryHex}` }}
                >
                  <ExamCardBarcode
                    value={qrVerifyUrl}
                    mode="qr_link"
                    size={72}
                    bare
                    fluid
                    className="w-full h-full"
                  />
                </div>
                <div className="text-[8.5px] text-slate-600 leading-snug">
                  <div className="font-bold uppercase tracking-wider text-slate-800">
                    Verifikasi Digital
                  </div>
                  <div>Pindai QR untuk validasi</div>
                  <div className="font-mono font-semibold" style={{ color: theme.borderPrimaryHex }}>
                    s.id/sipsman9
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Center: Golden Ribbon Seal */}
          <div className="flex flex-col items-center justify-end pb-0.5">
            <RibbonSealSvg sealHex={theme.sealHex} sealAccentHex={theme.sealAccentHex} />
          </div>

          {/* Right: Principal Signature */}
          <div className="text-center flex flex-col items-center justify-end text-[11.5px] text-slate-800 relative">
            <div>
              {kota || profile.kota || 'Surabaya'}, {formatTanggalIndo(tanggalIso)}
            </div>
            <div className="font-semibold">
              Kepala {profile.namaSekolah || 'SMA Negeri 9 Surabaya'}
            </div>

            <div className="relative h-[22mm] w-[58mm] flex items-center justify-center my-0.5">
              {showTtdStempel && (
                <>
                  <div className="absolute left-1 top-1/2 -translate-y-1/2 -rotate-12 opacity-80 pointer-events-none">
                    {stempelUrl && !stempelFailed ? (
                      <img
                        src={stempelUrl}
                        alt="Stempel Sekolah"
                        onError={() => setStempelFailed(true)}
                        className="w-[21mm] h-[21mm] object-contain"
                      />
                    ) : (
                      <SchoolStampSvg
                        schoolName={profile.namaSekolah}
                        className="w-[21mm] h-[21mm]"
                      />
                    )}
                  </div>
                  <div className="relative z-10 flex items-center justify-center">
                    {ttdUrl && !ttdFailed ? (
                      <img
                        src={ttdUrl}
                        alt="Tanda Tangan Kepala Sekolah"
                        onError={() => setTtdFailed(true)}
                        className="h-[19mm] max-w-[44mm] object-contain"
                      />
                    ) : (
                      <KepalaSekolahSignatureSvg className="w-[38mm] h-[16mm]" />
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="font-bold underline decoration-slate-700 underline-offset-2 text-[12px]">
              {namaKepsek || profile.kepalaSekolah || 'Kepala Sekolah'}
            </div>
            <div className="text-[10.5px] text-slate-700">
              NIP. {nipKepsek || profile.nipKepalaSekolah || '-'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
