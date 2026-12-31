import React, { useEffect, useState } from 'react';
import garudaEmblemImg from '../assets/images/garuda_pancasila_emblem_1795771704117.jpg';
import { SchoolProfile, SkpDocumentRecord } from '../types';
import {
  DEFAULT_ATASAN_PENILAI,
  formatPeriodePenilaianHeader
} from '../utils/skpPresets';

export const GARUDA_PANCASILA_PUBLIC_URL = '/logo-garuda.jpg';
export const GARUDA_PANCASILA_ASSET_URL = garudaEmblemImg;

export const GarudaEmblemImage: React.FC<{
  className?: string;
  size?: number;
  resetKey?: string;
}> = ({ className = 'w-24 h-24 object-contain block mx-auto', size = 120, resetKey }) => {
  const [imgStage, setImgStage] = useState<'asset' | 'public' | 'svg'>('asset');

  useEffect(() => {
    setImgStage('asset');
  }, [resetKey]);

  if (imgStage === 'svg') {
    return (
      <svg
        viewBox="0 0 120 120"
        width={size}
        height={size}
        className={className}
        aria-label="Lambang Negara Garuda Pancasila"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M60 12 C48 16 44 26 48 36 L20 26 C18 42 24 58 38 66 L32 82 L60 98 L88 82 L82 66 C96 58 102 42 100 26 L72 36 C76 26 72 16 60 12 Z"
          fill="#D97706"
          stroke="#78350F"
          strokeWidth="2.5"
        />
        <path
          d="M44 38 L76 38 L76 62 C76 74 60 84 60 84 C60 84 44 74 44 62 Z"
          fill="#B91C1C"
          stroke="#78350F"
          strokeWidth="2"
        />
        <polygon
          points="60,48 63,56 71,56 64.5,61 67,69 60,64 53,69 55.5,61 49,56 57,56"
          fill="#FACC15"
        />
        <text
          x="60"
          y="110"
          textAnchor="middle"
          fontSize="7"
          fontWeight="800"
          fill="#1E293B"
        >
          BHINNEKA TUNGGAL IKA
        </text>
      </svg>
    );
  }

  return (
    <img
      src={imgStage === 'asset' ? garudaEmblemImg : GARUDA_PANCASILA_PUBLIC_URL}
      alt="Lambang Negara Republik Indonesia Garuda Pancasila"
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      onError={() => {
        setImgStage(prev => (prev === 'asset' ? 'public' : 'svg'));
      }}
      className={className}
    />
  );
};

interface SkpCoverSheetProps {
  profile: SchoolProfile;
  skp: SkpDocumentRecord;
  withPageBreakAfter?: boolean;
}

export const SkpCoverSheet: React.FC<SkpCoverSheetProps> = ({
  profile,
  skp,
  withPageBreakAfter = false
}) => {
  const schoolName = (
    skp.pegawaiUnitKerja ||
    profile.namaSekolah ||
    'UPT SMA Negeri 9 Surabaya'
  ).toUpperCase();
  const schoolAddress =
    profile.alamat || 'Jl. Wijaya Kusuma No. 48, Ketabang, Genteng, Surabaya';
  const cabangDinas = (
    skp.atasanPenilaiUnitKerja || DEFAULT_ATASAN_PENILAI.unitKerja
  ).toUpperCase();
  const periodeHeader = formatPeriodePenilaianHeader(skp.periode, skp.tahun);
  const pendekatanUpper = (skp.pendekatan || 'Kuantitatif').toUpperCase();
  const kotaUpper = (profile.kota || 'Surabaya').toUpperCase();

  return (
    <div
      className={`print-container skp-print-portrait-wrap ${
        withPageBreakAfter ? 'skp-page-break-after mb-6' : ''
      }`}
    >
      <div className="skp-a4-sheet-portrait skp-single-a4-page skp-official-serif flex flex-col">
        {/* Bingkai Ganda Resmi Cover Depan SKP (A4 Portrait 1 Halaman Presisi) */}
        <div
          className="flex-1 flex flex-col justify-between bg-white"
          style={{
            border: '3px double #000000',
            padding: '10mm 11mm 9mm 11mm'
          }}
        >
          {/* Bagian Atas: Lambang Negara Garuda Pancasila & Instansi */}
          <div className="text-center">
            <div className="flex justify-center mb-3">
              <GarudaEmblemImage
                resetKey={skp.id}
                size={112}
                className="w-[28mm] h-[28mm] object-contain block mx-auto bg-white"
              />
            </div>

            <div className="space-y-0.5 text-[11pt] leading-snug tracking-[0.06em] uppercase font-bold text-black">
              <div>PEMERINTAH PROVINSI JAWA TIMUR</div>
              <div className="text-[10.5pt]">DINAS PENDIDIKAN</div>
              <div className="text-[9.5pt] font-semibold tracking-[0.04em]">
                {cabangDinas}
              </div>
              <div className="text-[11.5pt] pt-0.5 tracking-[0.05em]">
                {schoolName}
              </div>
            </div>

            <div
              className="mx-auto mt-3"
              style={{
                width: '62mm',
                borderTop: '2px solid #000000',
                borderBottom: '0.75px solid #000000',
                height: '2px'
              }}
            />
          </div>

          {/* Bagian Tengah: Judul Utama Dokumen SKP */}
          <div className="text-center my-4 space-y-3">
            <div className="space-y-1">
              <h1 className="text-[20pt] font-bold uppercase tracking-[0.06em] leading-tight text-black">
                SASARAN KINERJA PEGAWAI
              </h1>
              <div className="text-[14pt] font-bold tracking-[0.28em] text-black">
                ( S K P )
              </div>
              <div className="text-[9.5pt] uppercase tracking-[0.04em] text-black pt-1 leading-relaxed">
                PENDEKATAN HASIL KERJA {pendekatanUpper}
                <br />
                BAGI PEJABAT ADMINISTRASI DAN PEJABAT FUNGSIONAL
              </div>
            </div>

            <div
              className="skp-header-tint inline-block px-7 py-2.5"
              style={{ border: '1.5px solid #000000' }}
            >
              <div className="text-[13pt] font-bold uppercase tracking-[0.12em] text-black">
                TAHUN {skp.tahun}
              </div>
              <div className="text-[9pt] font-semibold uppercase tracking-[0.03em] text-black mt-0.5">
                PERIODE PENILAIAN: {periodeHeader}
              </div>
            </div>
          </div>

          {/* Bagian Identitas Pegawai, Pejabat Penilai & Atasan Pejabat Penilai */}
          <div className="space-y-2.5 my-2">
            {/* 1. Pegawai yang Dinilai */}
            <table
              className="w-full border-collapse text-[9.2pt] leading-snug"
              style={{ border: '1px solid #000000' }}
            >
              <thead>
                <tr>
                  <th
                    colSpan={3}
                    className="skp-header-tint text-left px-2.5 py-1 uppercase font-bold tracking-[0.03em]"
                    style={{ border: '1px solid #000000' }}
                  >
                    1. PEGAWAI YANG DINILAI
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td
                    className="px-2.5 py-1 w-[44mm] uppercase"
                    style={{ border: '1px solid #000000' }}
                  >
                    NAMA
                  </td>
                  <td
                    className="px-1.5 py-1 w-[5mm] text-center"
                    style={{ border: '1px solid #000000' }}
                  >
                    :
                  </td>
                  <td
                    className="px-2.5 py-1 font-bold"
                    style={{ border: '1px solid #000000' }}
                  >
                    {skp.pegawaiNama}
                  </td>
                </tr>
                <tr>
                  <td
                    className="px-2.5 py-1 uppercase"
                    style={{ border: '1px solid #000000' }}
                  >
                    NIP
                  </td>
                  <td
                    className="px-1.5 py-1 text-center"
                    style={{ border: '1px solid #000000' }}
                  >
                    :
                  </td>
                  <td
                    className="px-2.5 py-1 tabular-nums"
                    style={{ border: '1px solid #000000' }}
                  >
                    {skp.pegawaiNip || '-'}
                  </td>
                </tr>
                <tr>
                  <td
                    className="px-2.5 py-1 uppercase"
                    style={{ border: '1px solid #000000' }}
                  >
                    PANGKAT/GOL. RUANG
                  </td>
                  <td
                    className="px-1.5 py-1 text-center"
                    style={{ border: '1px solid #000000' }}
                  >
                    :
                  </td>
                  <td className="px-2.5 py-1" style={{ border: '1px solid #000000' }}>
                    {skp.pegawaiPangkatGol || '-'}
                  </td>
                </tr>
                <tr>
                  <td
                    className="px-2.5 py-1 uppercase"
                    style={{ border: '1px solid #000000' }}
                  >
                    JABATAN
                  </td>
                  <td
                    className="px-1.5 py-1 text-center"
                    style={{ border: '1px solid #000000' }}
                  >
                    :
                  </td>
                  <td className="px-2.5 py-1" style={{ border: '1px solid #000000' }}>
                    {skp.pegawaiJabatan || '-'}
                  </td>
                </tr>
                <tr>
                  <td
                    className="px-2.5 py-1 uppercase"
                    style={{ border: '1px solid #000000' }}
                  >
                    UNIT KERJA
                  </td>
                  <td
                    className="px-1.5 py-1 text-center"
                    style={{ border: '1px solid #000000' }}
                  >
                    :
                  </td>
                  <td className="px-2.5 py-1" style={{ border: '1px solid #000000' }}>
                    {skp.pegawaiUnitKerja || profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya'}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* 2. Pejabat Penilai Kinerja */}
            <table
              className="w-full border-collapse text-[9.2pt] leading-snug"
              style={{ border: '1px solid #000000' }}
            >
              <thead>
                <tr>
                  <th
                    colSpan={3}
                    className="skp-header-tint text-left px-2.5 py-1 uppercase font-bold tracking-[0.03em]"
                    style={{ border: '1px solid #000000' }}
                  >
                    2. PEJABAT PENILAI KINERJA
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td
                    className="px-2.5 py-1 w-[44mm] uppercase"
                    style={{ border: '1px solid #000000' }}
                  >
                    NAMA
                  </td>
                  <td
                    className="px-1.5 py-1 w-[5mm] text-center"
                    style={{ border: '1px solid #000000' }}
                  >
                    :
                  </td>
                  <td
                    className="px-2.5 py-1 font-bold"
                    style={{ border: '1px solid #000000' }}
                  >
                    {skp.penilaiNama}
                  </td>
                </tr>
                <tr>
                  <td
                    className="px-2.5 py-1 uppercase"
                    style={{ border: '1px solid #000000' }}
                  >
                    NIP
                  </td>
                  <td
                    className="px-1.5 py-1 text-center"
                    style={{ border: '1px solid #000000' }}
                  >
                    :
                  </td>
                  <td
                    className="px-2.5 py-1 tabular-nums"
                    style={{ border: '1px solid #000000' }}
                  >
                    {skp.penilaiNip || '-'}
                  </td>
                </tr>
                <tr>
                  <td
                    className="px-2.5 py-1 uppercase"
                    style={{ border: '1px solid #000000' }}
                  >
                    PANGKAT/GOL. RUANG
                  </td>
                  <td
                    className="px-1.5 py-1 text-center"
                    style={{ border: '1px solid #000000' }}
                  >
                    :
                  </td>
                  <td className="px-2.5 py-1" style={{ border: '1px solid #000000' }}>
                    {skp.penilaiPangkatGol || '-'}
                  </td>
                </tr>
                <tr>
                  <td
                    className="px-2.5 py-1 uppercase"
                    style={{ border: '1px solid #000000' }}
                  >
                    JABATAN
                  </td>
                  <td
                    className="px-1.5 py-1 text-center"
                    style={{ border: '1px solid #000000' }}
                  >
                    :
                  </td>
                  <td className="px-2.5 py-1" style={{ border: '1px solid #000000' }}>
                    {skp.penilaiJabatan || 'Kepala Sekolah'}
                  </td>
                </tr>
                <tr>
                  <td
                    className="px-2.5 py-1 uppercase"
                    style={{ border: '1px solid #000000' }}
                  >
                    UNIT KERJA
                  </td>
                  <td
                    className="px-1.5 py-1 text-center"
                    style={{ border: '1px solid #000000' }}
                  >
                    :
                  </td>
                  <td className="px-2.5 py-1" style={{ border: '1px solid #000000' }}>
                    {skp.penilaiUnitKerja || profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya'}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* 3. Ringkasan Isi Bundel SKP */}
            <div
              className="px-3 py-2 text-[8.3pt] leading-relaxed"
              style={{ border: '1px solid #000000' }}
            >
              <div className="font-bold uppercase tracking-[0.03em] mb-0.5">
                DAFTAR ISI DOKUMEN SKP :
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
                <div>1. Sasaran Kinerja Pegawai (Rencana SKP)</div>
                <div>3. Dokumen Evaluasi Kinerja Pegawai (DEKP)</div>
                <div>2. Evaluasi Kinerja Pegawai (Periode {skp.periodeEvaluasiLabel || 'Final'})</div>
                <div>4. Lampiran Bukti Dukung Kinerja</div>
              </div>
            </div>
          </div>

          {/* Bagian Bawah: Alamat Instansi & Tahun */}
          <div className="text-center pt-3" style={{ borderTop: '1.5px solid #000000' }}>
            <div className="text-[10pt] font-bold uppercase tracking-[0.05em] text-black">
              {schoolName}
            </div>
            <div className="text-[8.5pt] text-black mt-0.5">{schoolAddress}</div>
            <div className="text-[10pt] font-bold uppercase tracking-[0.14em] text-black mt-1.5">
              {kotaUpper} — {skp.tahun}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
