import React, { useEffect, useState } from 'react';
import garudaEmblemImg from '../assets/images/garuda_pancasila_emblem_1795771704117.jpg';
import { SchoolProfile, SkpDocumentRecord } from '../types';

export const GARUDA_PANCASILA_PUBLIC_URL = '/logo-garuda.jpg';
export const GARUDA_PANCASILA_ASSET_URL = garudaEmblemImg;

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
  const [imgStage, setImgStage] = useState<'asset' | 'public' | 'svg'>('asset');

  useEffect(() => {
    setImgStage('asset');
  }, [skp.id]);

  const schoolName = (profile.namaSekolah || 'SMA NEGERI 9 SURABAYA').toUpperCase();
  const schoolAddress =
    profile.alamat || 'Jl. Wijaya Kusuma No. 48, Ketabang, Genteng, Surabaya';
  const jenisJabatan =
    skp.jenisJabatan ||
    (skp.pegawaiSourceType === 'tendik'
      ? 'Jabatan Pelaksana'
      : 'Jabatan Fungsional');

  const currentImgSrc =
    imgStage === 'asset' ? garudaEmblemImg : GARUDA_PANCASILA_PUBLIC_URL;

  return (
    <div
      className={`print-container bg-white border border-slate-200 rounded-lg p-5 md:p-8 text-black ${
        withPageBreakAfter ? 'print-page-break mb-6' : ''
      }`}
    >
      {/* Bingkai Ganda Resmi Cover SKP PNS (PermenPANRB No. 6 Tahun 2022) */}
      <div className="border-[4px] border-double border-slate-900 p-6 md:p-10 min-h-[252mm] flex flex-col justify-between bg-white">
        {/* Bagian Atas: Lambang Negara Garuda Pancasila & Instansi */}
        <div className="text-center space-y-3.5 pt-2">
          <div className="flex justify-center">
            {imgStage !== 'svg' ? (
              <img
                src={currentImgSrc}
                alt="Lambang Negara Republik Indonesia Garuda Pancasila"
                width={140}
                height={140}
                referrerPolicy="no-referrer"
                onError={() => {
                  setImgStage(prev => (prev === 'asset' ? 'public' : 'svg'));
                }}
                className="w-32 h-32 md:w-36 md:h-36 object-contain block mx-auto bg-white"
              />
            ) : (
              <svg
                viewBox="0 0 120 120"
                className="w-32 h-32 md:w-36 md:h-36 mx-auto"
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
            )}
          </div>

          <div className="space-y-1">
            <div className="text-xs md:text-sm font-bold tracking-[0.18em] uppercase text-slate-900">
              PEMERINTAH PROVINSI JAWA TIMUR
            </div>
            <div className="text-xs md:text-sm font-bold tracking-[0.14em] uppercase text-slate-800">
              DINAS PENDIDIKAN
            </div>
            <div className="text-sm md:text-base font-extrabold tracking-wider uppercase text-slate-950">
              {schoolName}
            </div>
          </div>

          <div className="w-44 h-0.5 bg-slate-900 mx-auto" />
        </div>

        {/* Bagian Tengah: Judul Utama SKP sesuai PermenPANRB No. 6 Tahun 2022 */}
        <div className="text-center space-y-5 my-6">
          <div className="space-y-1.5">
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-wide uppercase text-slate-950 leading-tight">
              SASARAN KINERJA PEGAWAI
            </h1>
            <div className="text-base md:text-lg font-bold tracking-[0.28em] text-slate-800">
              ( S K P )
            </div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-800 pt-1">
              PENDEKATAN HASIL KERJA {skp.pendekatan.toUpperCase()} · BAGI PEGAWAI NEGERI SIPIL ({jenisJabatan.toUpperCase()})
            </p>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              SESUAI PERATURAN MENTERI PANRB NOMOR 6 TAHUN 2022
            </p>
          </div>

          <div className="inline-block border-2 border-slate-900 px-8 py-3 bg-slate-50/70">
            <div className="text-sm md:text-base font-extrabold uppercase tracking-widest text-slate-950 tabular-nums">
              TAHUN PENILAIAN {skp.tahun}
            </div>
            <div className="text-xs font-semibold text-slate-700 mt-0.5">
              Periode Penilaian: {skp.periode}
            </div>
          </div>
        </div>

        {/* Bagian Identitas Pegawai & Pejabat Penilai */}
        <div className="max-w-xl w-full mx-auto space-y-4 my-3">
          <div className="border border-slate-900">
            <div className="bg-slate-100 border-b border-slate-900 px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-900 text-center">
              PEGAWAI YANG DINILAI
            </div>
            <table className="w-full text-xs border-collapse">
              <tbody>
                <tr className="border-b border-slate-300">
                  <td className="py-1.5 px-4 w-44 font-semibold text-slate-700">
                    Nama
                  </td>
                  <td className="py-1.5 px-2 w-4 text-center">:</td>
                  <td className="py-1.5 px-4 font-bold text-slate-950">
                    {skp.pegawaiNama}
                  </td>
                </tr>
                <tr className="border-b border-slate-300">
                  <td className="py-1.5 px-4 font-semibold text-slate-700">
                    NIP
                  </td>
                  <td className="py-1.5 px-2 text-center">:</td>
                  <td className="py-1.5 px-4 font-mono tabular-nums text-slate-900">
                    {skp.pegawaiNip || '-'}
                  </td>
                </tr>
                <tr className="border-b border-slate-300">
                  <td className="py-1.5 px-4 font-semibold text-slate-700">
                    Pangkat / Gol. Ruang
                  </td>
                  <td className="py-1.5 px-2 text-center">:</td>
                  <td className="py-1.5 px-4 text-slate-900">
                    {skp.pegawaiPangkatGol || '-'}
                  </td>
                </tr>
                <tr className="border-b border-slate-300">
                  <td className="py-1.5 px-4 font-semibold text-slate-700">
                    Jabatan
                  </td>
                  <td className="py-1.5 px-2 text-center">:</td>
                  <td className="py-1.5 px-4 text-slate-900">
                    {skp.pegawaiJabatan}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 px-4 font-semibold text-slate-700">
                    Unit Kerja
                  </td>
                  <td className="py-1.5 px-2 text-center">:</td>
                  <td className="py-1.5 px-4 text-slate-900">
                    {skp.pegawaiUnitKerja}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="border border-slate-900">
            <div className="bg-slate-100 border-b border-slate-900 px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-900 text-center">
              PEJABAT PENILAI KINERJA
            </div>
            <table className="w-full text-xs border-collapse">
              <tbody>
                <tr className="border-b border-slate-300">
                  <td className="py-1.5 px-4 w-44 font-semibold text-slate-700">
                    Nama
                  </td>
                  <td className="py-1.5 px-2 w-4 text-center">:</td>
                  <td className="py-1.5 px-4 font-bold text-slate-950">
                    {skp.penilaiNama}
                  </td>
                </tr>
                <tr className="border-b border-slate-300">
                  <td className="py-1.5 px-4 font-semibold text-slate-700">
                    NIP
                  </td>
                  <td className="py-1.5 px-2 text-center">:</td>
                  <td className="py-1.5 px-4 font-mono tabular-nums text-slate-900">
                    {skp.penilaiNip || '-'}
                  </td>
                </tr>
                <tr className="border-b border-slate-300">
                  <td className="py-1.5 px-4 font-semibold text-slate-700">
                    Pangkat / Gol. Ruang
                  </td>
                  <td className="py-1.5 px-2 text-center">:</td>
                  <td className="py-1.5 px-4 text-slate-900">
                    {skp.penilaiPangkatGol || '-'}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 px-4 font-semibold text-slate-700">
                    Jabatan / Unit Kerja
                  </td>
                  <td className="py-1.5 px-2 text-center">:</td>
                  <td className="py-1.5 px-4 text-slate-900">
                    {skp.penilaiJabatan} · {skp.penilaiUnitKerja}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Bagian Bawah: Alamat Sekolah & Tahun */}
        <div className="text-center space-y-1 pt-5 border-t border-slate-300">
          <div className="text-xs font-extrabold tracking-wider uppercase text-slate-950">
            {schoolName}
          </div>
          <div className="text-[11px] text-slate-700">{schoolAddress}</div>
          <div className="text-xs font-bold tracking-widest text-slate-900 pt-1 tabular-nums">
            {profile.kota?.toUpperCase() || 'SURABAYA'} — {skp.tahun}
          </div>
        </div>
      </div>
    </div>
  );
};
