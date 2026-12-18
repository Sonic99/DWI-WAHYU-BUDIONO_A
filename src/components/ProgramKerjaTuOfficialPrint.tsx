import React, { useMemo } from 'react';
import {
  ProgramKerjaTuAgendaBulanItem,
  ProgramKerjaTuBundle,
  SchoolProfile
} from '../types';
import { formatTanggalIndoPanjang } from '../utils/cutiSkPresets';
import { BULAN_INDONESIA_2026, formatNamaGelarTu } from '../utils/programKerjaTuPresets';
import { OfficialKopSurat } from './OfficialKopSurat';
import { OfficialQrStamp } from './OfficialQrStamp';
import { PemprovJatimLogo, Sman9SurabayaLogoSvg } from './OfficialStamps';
import { OfficialMergedSignatureBlock } from './PresensiIndividualReportModal';
import { resolveDirectImageUrl } from './ExamCardBarcode';

export type ProgramKerjaTuPrintSectionMode =
  | 'lengkap'
  | 'sampul_pengesahan'
  | 'rancangan_koordinasi'
  | 'rapat_awal'
  | 'agenda_tahunan';

export interface ProgramKerjaTuOfficialPrintProps {
  bundle: ProgramKerjaTuBundle;
  profile: SchoolProfile;
  sectionMode: ProgramKerjaTuPrintSectionMode;
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
}

export const ProgramKerjaTuOfficialPrint: React.FC<ProgramKerjaTuOfficialPrintProps> = ({
  bundle,
  profile,
  sectionMode,
  fallbackTtdKsUrl,
  fallbackStempelUrl
}) => {
  const resolvedTtd = resolveDirectImageUrl(fallbackTtdKsUrl);
  const resolvedStempel = resolveDirectImageUrl(fallbackStempelUrl);
  const koordinatorFull = formatNamaGelarTu(bundle.koordinatorNama, bundle.koordinatorGelar);

  const isCustomLogo = profile.logoType === 'custom' && !!profile.logoUrl;
  const isDefaultShield = profile.logoType === 'default' || profile.logoType === 'default_vector';
  const customLogoSrc = resolveDirectImageUrl(profile.logoUrl);

  const showCoverAndApproval =
    sectionMode === 'lengkap' || sectionMode === 'sampul_pengesahan';
  const showRancanganKoordinasi =
    sectionMode === 'lengkap' || sectionMode === 'rancangan_koordinasi';
  const showRapatAwal =
    sectionMode === 'lengkap' || sectionMode === 'rapat_awal';
  const showAgendaTahunan =
    sectionMode === 'lengkap' || sectionMode === 'agenda_tahunan';

  const agendaGroupedByMonth = useMemo(() => {
    const map = new Map<number, ProgramKerjaTuAgendaBulanItem[]>();
    BULAN_INDONESIA_2026.forEach(b => map.set(b.index, []));
    bundle.agendaTahunanList.forEach(item => {
      const list = map.get(item.bulanIndex) || [];
      list.push(item);
      map.set(item.bulanIndex, list);
    });
    return BULAN_INDONESIA_2026.map(b => ({
      bulanIndex: b.index,
      bulanNama: b.nama,
      items: map.get(b.index) || []
    }));
  }, [bundle.agendaTahunanList]);

  const agendaStats = useMemo(() => {
    const total = bundle.agendaTahunanList.length;
    const terlaksana = bundle.agendaTahunanList.filter(a => a.status === 'Terlaksana').length;
    const proses = bundle.agendaTahunanList.filter(a => a.status === 'Proses').length;
    const terjadwal = bundle.agendaTahunanList.filter(a => a.status === 'Terjadwal').length;
    const avg =
      total > 0
        ? Math.round(
            bundle.agendaTahunanList.reduce((acc, a) => acc + (a.realisasiPersen || 0), 0) / total
          )
        : 0;
    return { total, terlaksana, proses, terjadwal, avg };
  }, [bundle.agendaTahunanList]);

  const formattedTanggalPenetapan = formatTanggalIndoPanjang(bundle.tanggalPenetapan);
  const formattedTanggalRapat = formatTanggalIndoPanjang(bundle.rapatAwal.tanggalRapat);
  const cleanWebsite = (profile.website || 'sman9sby.sch.id')
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');

  return (
    <div
      className="text-black leading-relaxed"
      style={{ fontFamily: 'var(--print-font-family, "Times New Roman", Times, serif)' }}
    >
      {/* ===================== SAMPUL RESMI (COVER) ===================== */}
      {showCoverAndApproval && (
        <div className="print-page-break flex flex-col justify-between min-h-[258mm] border-[2.5px] border-black p-8 sm:p-10 mb-8 print:mb-0">
          <div className="text-center">
            <p className="text-[13px] font-bold uppercase tracking-wider">
              PEMERINTAH PROVINSI {(profile.provinsi || 'JAWA TIMUR').toUpperCase()}
            </p>
            <p className="text-[14px] font-bold uppercase tracking-wider">
              DINAS PENDIDIKAN
            </p>
            <p className="text-[17px] font-black uppercase tracking-wide mt-0.5">
              {(profile.namaSekolah || 'SMA NEGERI 9 SURABAYA').toUpperCase()}
            </p>
            <p className="text-[11px] text-slate-800 mt-1">
              {profile.alamat}, {profile.kota}, {profile.provinsi} {profile.kodePos} · Laman: {cleanWebsite}
            </p>
            <div className="mt-3 border-b-[2.5px] border-black" />
            <div className="mt-0.5 border-b border-black" />
          </div>

          <div className="my-8 text-center flex flex-col items-center">
            <div className="w-28 h-28 flex items-center justify-center mb-8">
              {isCustomLogo || (customLogoSrc && !customLogoSrc.includes('Lambang_Provinsi_Jawa_Timur')) ? (
                <img
                  src={customLogoSrc}
                  alt={profile.namaSekolah}
                  className="max-w-full max-h-full object-contain"
                />
              ) : isDefaultShield ? (
                <Sman9SurabayaLogoSvg customUrl={profile.sekolahLogoUrl} className="w-26 h-28" />
              ) : (
                <PemprovJatimLogo customUrl={profile.pemprovLogoUrl} className="w-26 h-28" />
              )}
            </div>

            <div className="border-y-2 border-black py-4 px-6 w-full max-w-[155mm]">
              <h1 className="text-[22px] font-black uppercase tracking-wide leading-tight">
                {bundle.judulDokumen}
              </h1>
              <p className="text-[12.5px] font-semibold mt-2 leading-snug text-slate-900">
                {bundle.subJudul}
              </p>
            </div>

            <p className="text-[11.5px] font-bold uppercase tracking-widest mt-6">
              Nomor Dokumen: {bundle.kodeDokumen}
            </p>
          </div>

          <div className="space-y-6">
            <div className="border border-black p-4 mx-auto max-w-[148mm]">
              <table className="w-full text-[11.5px] border-collapse">
                <tbody>
                  <tr>
                    <td className="py-1 w-[155px] font-semibold">Unit Kerja</td>
                    <td className="py-1 w-[14px]">:</td>
                    <td className="py-1 font-bold uppercase">{bundle.unitKerja}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">Koordinator Tata Usaha</td>
                    <td className="py-1">:</td>
                    <td className="py-1 font-bold">{koordinatorFull}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">NIP / Pangkat-Golongan</td>
                    <td className="py-1">:</td>
                    <td className="py-1">
                      NIP. {bundle.koordinatorNip} · {bundle.koordinatorPangkatGol}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">Mengesahkan</td>
                    <td className="py-1">:</td>
                    <td className="py-1 font-semibold">{bundle.kepalaSekolahNama}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">Jumlah Staf Pelaksana</td>
                    <td className="py-1">:</td>
                    <td className="py-1">{bundle.stafTuList.length} Tenaga Kependidikan</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="text-center border-t-2 border-black pt-4">
              <p className="text-[13px] font-bold uppercase tracking-wider">
                URUSAN TATA USAHA · {(profile.namaSekolah || 'SMA NEGERI 9 SURABAYA').toUpperCase()}
              </p>
              <p className="text-[12px] font-bold uppercase tracking-wider mt-0.5">
                TAHUN KALENDER {bundle.tahun}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ===================== LEMBAR PENGESAHAN & KATA PENGANTAR ===================== */}
      {showCoverAndApproval && (
        <div
          className={
            showRancanganKoordinasi || showRapatAwal || showAgendaTahunan
              ? 'print-page-break mb-8 print:mb-0'
              : ''
          }
        >
          <OfficialKopSurat profile={profile} compact />

          <div className="text-center mb-4">
            <h2 className="text-[14.5px] font-bold uppercase underline underline-offset-4">
              LEMBAR PENGESAHAN
            </h2>
            <p className="text-[11.5px] font-semibold mt-1 uppercase">
              {bundle.judulDokumen}
            </p>
          </div>

          <p className="text-[11.5px] text-justify leading-relaxed mb-3">
            Dokumen <strong>{bundle.judulDokumen}</strong> {profile.namaSekolah} yang disusun oleh
            Koordinator Tata Usaha bersama seluruh staf Tenaga Kependidikan melalui Rapat Koordinasi
            Awal Permulaan Tahun tanggal {formattedTanggalRapat}, setelah ditelaah dan disesuaikan
            dengan Rencana Kerja Sekolah serta Ketentuan Tata Naskah Dinas, dengan ini dinyatakan sah
            dan berlaku sebagai pedoman kerja resmi Urusan Tata Usaha selama Tahun Kalender {bundle.tahun}.
          </p>

          <table className="w-full text-[11px] border-collapse border border-black mb-5">
            <tbody>
              <tr>
                <td className="border border-black px-2.5 py-1.5 w-[32%] font-semibold bg-slate-50">
                  Nomor Dokumen
                </td>
                <td className="border border-black px-2.5 py-1.5 font-semibold">
                  {bundle.kodeDokumen}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2.5 py-1.5 font-semibold bg-slate-50">
                  Unit Kerja / Satuan Pendidikan
                </td>
                <td className="border border-black px-2.5 py-1.5">{bundle.unitKerja}</td>
              </tr>
              <tr>
                <td className="border border-black px-2.5 py-1.5 font-semibold bg-slate-50">
                  Koordinator Tata Usaha
                </td>
                <td className="border border-black px-2.5 py-1.5 font-bold">
                  {koordinatorFull} (NIP. {bundle.koordinatorNip})
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2.5 py-1.5 font-semibold bg-slate-50">
                  Cakupan Isi Pelaporan
                </td>
                <td className="border border-black px-2.5 py-1.5">
                  Rancangan 8 Bidang Urusan, Matriks Koordinasi, Notulen &amp; Daftar Hadir Rapat Awal,
                  serta Agenda Kerja Bulanan Januari – Desember {bundle.tahun} ({bundle.agendaTahunanList.length} agenda)
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2.5 py-1.5 font-semibold bg-slate-50">
                  Ditetapkan di / Tanggal
                </td>
                <td className="border border-black px-2.5 py-1.5">
                  {bundle.tempatPenetapan}, {formattedTanggalPenetapan}
                </td>
              </tr>
            </tbody>
          </table>

          <div className="grid grid-cols-2 gap-6 items-start mb-6 text-[11px]">
            <div className="flex flex-col items-center">
              <OfficialMergedSignatureBlock
                topLabel="Mengetahui & Mengesahkan,"
                jabatan={bundle.kepalaSekolahJabatan}
                nama={bundle.kepalaSekolahNama}
                nip={bundle.kepalaSekolahNip}
                schoolName={profile.namaSekolah}
                includeStampAndTtd={bundle.tampilkanTtdStempel}
                resolvedTtdUrl={resolvedTtd}
                resolvedStempelUrl={resolvedStempel}
              />
            </div>
            <div className="text-center">
              <div>{bundle.tempatPenetapan}, {formattedTanggalPenetapan}</div>
              <div className="font-bold">{bundle.koordinatorJabatan},</div>
              <div className="h-[64px]" />
              <div className="font-bold underline">{koordinatorFull}</div>
              <div>NIP. {bundle.koordinatorNip}</div>
            </div>
          </div>

          {bundle.tampilkanQrVerifikasi && (
            <div className="flex justify-end mb-5">
              <OfficialQrStamp
                code={`PROKER-TU-${bundle.tahun}|${bundle.kodeDokumen}|KOORD:${koordinatorFull}|KS:${bundle.kepalaSekolahNama}`}
                label="Verifikasi Dokumen Resmi"
                verifier={`${koordinatorFull} · ${bundle.kepalaSekolahNama}`}
                size={48}
              />
            </div>
          )}

          <div className="border-t border-black pt-4">
            <h3 className="text-[13px] font-bold uppercase text-center mb-2.5">
              KATA PENGANTAR
            </h3>
            <div className="text-[11px] text-justify whitespace-pre-line leading-relaxed">
              {bundle.kataPengantar}
            </div>
            <div className="mt-3 text-right text-[11px]">
              <p>
                {bundle.tempatPenetapan}, {formattedTanggalPenetapan}
              </p>
              <p className="font-bold">Koordinator Tata Usaha,</p>
              <p className="font-bold mt-4">{koordinatorFull}</p>
            </div>
          </div>
        </div>
      )}

      {/* ===================== BAB I & II: PENDAHULUAN, STAF TU & KOORDINASI ===================== */}
      {showRancanganKoordinasi && (
        <>
          <div className="print-page-break mb-8 print:mb-0">
            <OfficialKopSurat profile={profile} dense />

            <div className="text-center mb-3">
              <h2 className="text-[13.5px] font-bold uppercase">
                BAB I · PENDAHULUAN
              </h2>
            </div>

            <div className="space-y-3 text-[11px]">
              <div>
                <h3 className="font-bold uppercase text-[11.5px] mb-1">
                  1.1 Latar Belakang
                </h3>
                <p className="text-justify whitespace-pre-line leading-relaxed">
                  {bundle.latarBelakang}
                </p>
              </div>

              <div>
                <h3 className="font-bold uppercase text-[11.5px] mb-1">
                  1.2 Dasar Hukum &amp; Pedoman Operasional
                </h3>
                <ol className="list-decimal pl-5 space-y-0.5 text-justify">
                  {bundle.dasarHukum.map((item, idx) => (
                    <li key={`hukum-${idx}`}>{item}</li>
                  ))}
                </ol>
              </div>

              <div>
                <h3 className="font-bold uppercase text-[11.5px] mb-1">
                  1.3 Visi dan Misi Pelayanan Tata Usaha
                </h3>
                <p className="italic font-semibold border-l-2 border-black pl-3 py-1 my-1 bg-slate-50">
                  “{bundle.visiTu}”
                </p>
                <ol className="list-decimal pl-5 space-y-0.5 text-justify mt-1.5">
                  {bundle.misiTu.map((item, idx) => (
                    <li key={`misi-${idx}`}>{item}</li>
                  ))}
                </ol>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <h3 className="font-bold uppercase text-[11.5px] mb-1">
                    1.4 Tujuan &amp; Sasaran
                  </h3>
                  <ul className="list-disc pl-5 space-y-0.5 text-justify">
                    {bundle.tujuanSasaran.map((item, idx) => (
                      <li key={`tuj-${idx}`}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="font-bold uppercase text-[11.5px] mb-1">
                    1.5 Ruang Lingkup Program
                  </h3>
                  <ul className="list-disc pl-5 space-y-0.5 text-justify">
                    {bundle.ruangLingkup.map((item, idx) => (
                      <li key={`rl-${idx}`}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* BAB II: STRUKTUR PEMBAGIAN TUGAS STAF TU & KOORDINASI */}
          <div className="print-page-break mb-8 print:mb-0">
            <OfficialKopSurat profile={profile} dense />

            <div className="text-center mb-3">
              <h2 className="text-[13.5px] font-bold uppercase">
                BAB II · RANCANGAN ORGANISASI, PEMBAGIAN TUGAS &amp; KOORDINASI TATA USAHA
              </h2>
            </div>

            <div className="space-y-4 text-[10.5px]">
              <div>
                <h3 className="font-bold uppercase text-[11px] mb-1.5">
                  2.1 Susunan &amp; Pembagian Tugas Staf Tata Usaha Tahun {bundle.tahun}
                </h3>
                <table className="w-full border-collapse border border-black text-[9.5px]">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-black px-1.5 py-1.5 w-[28px] text-center">No</th>
                      <th className="border border-black px-2 py-1.5 w-[22%] text-left">
                        Nama Lengkap / NIP
                      </th>
                      <th className="border border-black px-2 py-1.5 w-[18%] text-left">
                        Jabatan &amp; Status
                      </th>
                      <th className="border border-black px-2 py-1.5 w-[18%] text-left">
                        Bidang Urusan
                      </th>
                      <th className="border border-black px-2 py-1.5 text-left">
                        Uraian Tugas Pokok Tahun {bundle.tahun}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {bundle.stafTuList.map((staf, idx) => (
                      <tr key={staf.id}>
                        <td className="border border-black px-1.5 py-1 text-center align-top">
                          {idx + 1}
                        </td>
                        <td className="border border-black px-2 py-1 align-top">
                          <div className="font-bold">
                            {formatNamaGelarTu(staf.nama, staf.gelar)}
                          </div>
                          <div className="text-[8.5px] text-slate-700">NIP. {staf.nip || '-'}</div>
                        </td>
                        <td className="border border-black px-2 py-1 align-top">
                          <div className="font-semibold">{staf.jabatanTu}</div>
                          <div className="text-[8.5px] text-slate-700">
                            {staf.statusKepegawaian}
                          </div>
                        </td>
                        <td className="border border-black px-2 py-1 align-top font-medium">
                          {staf.urusanUtama}
                        </td>
                        <td className="border border-black px-2 py-1 align-top text-justify leading-snug">
                          {staf.rincianTugas}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <h3 className="font-bold uppercase text-[11px] mb-1.5">
                  2.2 Matriks Mekanisme Koordinasi Lintas Unit &amp; Instansi Pembina
                </h3>
                <table className="w-full border-collapse border border-black text-[9.5px]">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-black px-1.5 py-1.5 w-[28px] text-center">No</th>
                      <th className="border border-black px-2 py-1.5 w-[18%] text-left">
                        Unsur / Unit Terkait
                      </th>
                      <th className="border border-black px-2 py-1.5 w-[18%] text-left">
                        Pola &amp; Frekuensi
                      </th>
                      <th className="border border-black px-2 py-1.5 text-left">
                        Fokus Materi Koordinasi
                      </th>
                      <th className="border border-black px-2 py-1.5 w-[20%] text-left">
                        Output Dokumen &amp; PJ
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {bundle.koordinasiList.map((item, idx) => (
                      <tr key={item.id}>
                        <td className="border border-black px-1.5 py-1 text-center align-top">
                          {idx + 1}
                        </td>
                        <td className="border border-black px-2 py-1 align-top font-bold">
                          {item.unsurTerkait}
                        </td>
                        <td className="border border-black px-2 py-1 align-top">
                          {item.mekanismeFrekuensi}
                        </td>
                        <td className="border border-black px-2 py-1 align-top text-justify">
                          {item.fokusKoordinasi}
                        </td>
                        <td className="border border-black px-2 py-1 align-top">
                          <div>{item.outputDokumen}</div>
                          <div className="text-[8.5px] font-semibold mt-0.5 text-slate-800">
                            PJ: {item.penanggungJawab}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* BAB IV: MATRIKS RANCANGAN PROGRAM 8 BIDANG URUSAN */}
          <div className="print-page-break mb-8 print:mb-0">
            <OfficialKopSurat profile={profile} dense />

            <div className="text-center mb-3">
              <h2 className="text-[13.5px] font-bold uppercase">
                BAB IV · MATRIKS RANCANGAN PROGRAM KERJA 8 BIDANG URUSAN TATA USAHA
              </h2>
            </div>

            <table className="w-full border-collapse border border-black text-[9px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-black px-1.5 py-1.5 w-[44px] text-center">Kode</th>
                  <th className="border border-black px-2 py-1.5 w-[17%] text-left">
                    Bidang Urusan &amp; Tujuan
                  </th>
                  <th className="border border-black px-2 py-1.5 w-[27%] text-left">
                    Kegiatan Pokok
                  </th>
                  <th className="border border-black px-2 py-1.5 w-[24%] text-left">
                    Indikator &amp; Target Output
                  </th>
                  <th className="border border-black px-2 py-1.5 w-[16%] text-left">
                    Waktu &amp; Sumber Dana
                  </th>
                  <th className="border border-black px-2 py-1.5 text-left">
                    Penanggung Jawab &amp; Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {bundle.bidangProgramList.map(bid => (
                  <tr key={bid.id}>
                    <td className="border border-black px-1.5 py-1 text-center font-bold align-top">
                      {bid.kode}
                    </td>
                    <td className="border border-black px-2 py-1 align-top">
                      <div className="font-bold">{bid.bidangUrusan}</div>
                      <div className="text-[8.5px] text-slate-700 mt-0.5 text-justify">
                        {bid.tujuanProgram}
                      </div>
                    </td>
                    <td className="border border-black px-2 py-1 align-top text-justify">
                      {bid.kegiatanPokok}
                    </td>
                    <td className="border border-black px-2 py-1 align-top">
                      <div className="text-justify">{bid.indikatorKeberhasilan}</div>
                      <div className="text-[8.5px] font-semibold mt-0.5">
                        Output: {bid.targetOutput}
                      </div>
                    </td>
                    <td className="border border-black px-2 py-1 align-top">
                      <div>{bid.waktuPelaksanaan}</div>
                      <div className="text-[8.5px] text-slate-700 mt-0.5">{bid.sumberDana}</div>
                    </td>
                    <td className="border border-black px-2 py-1 align-top">
                      <div className="font-semibold">{bid.penanggungJawab}</div>
                      <div className="text-[8.5px] font-bold uppercase mt-0.5">
                        [{bid.statusPelaksanaan}]
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ===================== BAB III: RAPAT AWAL PERMULAAN TAHUN 2026 ===================== */}
      {showRapatAwal && (
        <div
          className={
            showAgendaTahunan ? 'print-page-break mb-8 print:mb-0' : ''
          }
        >
          <OfficialKopSurat profile={profile} dense />

          <div className="text-center mb-3">
            <h2 className="text-[13.5px] font-bold uppercase">
              BAB III · LAPORAN &amp; NOTULEN RAPAT AWAL PERMULAAN TAHUN {bundle.tahun}
            </h2>
            <p className="text-[10.5px] font-semibold">
              Rapat Koordinasi Persiapan &amp; Penetapan Program Kerja Tata Usaha
            </p>
          </div>

          <table className="w-full text-[10px] border-collapse border border-black mb-3">
            <tbody>
              <tr>
                <td className="border border-black px-2 py-1 w-[22%] font-semibold bg-slate-50">
                  Nomor Undangan
                </td>
                <td className="border border-black px-2 py-1 w-[28%]">
                  {bundle.rapatAwal.nomorUndangan}
                </td>
                <td className="border border-black px-2 py-1 w-[20%] font-semibold bg-slate-50">
                  Tanggal &amp; Pukul
                </td>
                <td className="border border-black px-2 py-1">
                  {formattedTanggalRapat} · {bundle.rapatAwal.waktuMulai} –{' '}
                  {bundle.rapatAwal.waktuSelesai} WIB
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 font-semibold bg-slate-50">
                  Pimpinan Rapat
                </td>
                <td className="border border-black px-2 py-1 font-bold">
                  {bundle.rapatAwal.pimpinanRapat}
                </td>
                <td className="border border-black px-2 py-1 font-semibold bg-slate-50">
                  Tempat Rapat
                </td>
                <td className="border border-black px-2 py-1">{bundle.rapatAwal.tempat}</td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 font-semibold bg-slate-50">
                  Notulis
                </td>
                <td className="border border-black px-2 py-1">{bundle.rapatAwal.notulis}</td>
                <td className="border border-black px-2 py-1 font-semibold bg-slate-50">
                  Agenda Pokok
                </td>
                <td className="border border-black px-2 py-1 font-medium">
                  {bundle.rapatAwal.agendaPokok}
                </td>
              </tr>
            </tbody>
          </table>

          <div className="space-y-3 text-[10px]">
            <div>
              <h3 className="font-bold uppercase text-[10.5px] mb-1">
                3.1 Susunan Acara Rapat Awal Tahun
              </h3>
              <table className="w-full border-collapse border border-black text-[9.5px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-black px-1.5 py-1 w-[28px] text-center">No</th>
                    <th className="border border-black px-2 py-1 w-[22%] text-left">Waktu</th>
                    <th className="border border-black px-2 py-1 text-left">Uraian Acara</th>
                    <th className="border border-black px-2 py-1 w-[26%] text-left">
                      Penyaji / Penanggung Jawab
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {bundle.rapatAwal.susunanAcara.map((ac, idx) => (
                    <tr key={ac.id}>
                      <td className="border border-black px-1.5 py-1 text-center">{idx + 1}</td>
                      <td className="border border-black px-2 py-1 font-medium">{ac.waktu}</td>
                      <td className="border border-black px-2 py-1">{ac.acara}</td>
                      <td className="border border-black px-2 py-1 font-semibold">{ac.penyaji}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="border border-black p-2.5">
                <h3 className="font-bold uppercase text-[10.5px] mb-1">
                  3.2 Pokok-Pokok Bahasan Rapat
                </h3>
                <ol className="list-decimal pl-4 space-y-0.5 text-[9.5px] text-justify">
                  {bundle.rapatAwal.pokokBahasan.map((pb, idx) => (
                    <li key={`pb-${idx}`}>{pb}</li>
                  ))}
                </ol>
              </div>
              <div className="border border-black p-2.5">
                <h3 className="font-bold uppercase text-[10.5px] mb-1">
                  3.3 Keputusan &amp; Tindak Lanjut Rapat
                </h3>
                <ol className="list-decimal pl-4 space-y-0.5 text-[9.5px] text-justify">
                  {bundle.rapatAwal.keputusanRapat.map((kp, idx) => (
                    <li key={`kp-${idx}`}>{kp}</li>
                  ))}
                </ol>
                {bundle.rapatAwal.tindakLanjut.length > 0 && (
                  <div className="mt-2 pt-1.5 border-t border-slate-400">
                    <p className="font-bold text-[9.5px] mb-0.5">Tindak Lanjut Segera:</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-[9px] text-justify">
                      {bundle.rapatAwal.tindakLanjut.map((tl, idx) => (
                        <li key={`tl-${idx}`}>{tl}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>

            <div>
              <h3 className="font-bold uppercase text-[10.5px] mb-1">
                3.4 Daftar Hadir Peserta Rapat Awal Permulaan Tahun {bundle.tahun}
              </h3>
              <table className="w-full border-collapse border border-black text-[9px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-black px-1.5 py-1 w-[28px] text-center">No</th>
                    <th className="border border-black px-2 py-1 w-[26%] text-left">Nama Peserta</th>
                    <th className="border border-black px-2 py-1 w-[22%] text-left">
                      Jabatan / Peran TU
                    </th>
                    <th className="border border-black px-2 py-1 w-[14%] text-center">Kehadiran</th>
                    <th className="border border-black px-2 py-1 text-left">Keterangan</th>
                    <th className="border border-black px-2 py-1 w-[13%] text-center">Paraf</th>
                  </tr>
                </thead>
                <tbody>
                  {bundle.rapatAwal.pesertaList.map((p, idx) => (
                    <tr key={p.id}>
                      <td className="border border-black px-1.5 py-1 text-center">{idx + 1}</td>
                      <td className="border border-black px-2 py-1 font-bold">{p.nama}</td>
                      <td className="border border-black px-2 py-1">{p.jabatan}</td>
                      <td className="border border-black px-2 py-1 text-center font-semibold">
                        {p.hadir ? 'Hadir' : 'Izin/Tidak Hadir'}
                      </td>
                      <td className="border border-black px-2 py-1">{p.keterangan}</td>
                      <td className="border border-black px-2 py-1 text-center text-slate-600">
                        {p.hadir ? `${idx + 1}. ___` : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {bundle.rapatAwal.catatanTambahan && (
              <p className="text-[9.5px] italic">
                Catatan Tambahan: {bundle.rapatAwal.catatanTambahan}
              </p>
            )}

            <div className="grid grid-cols-2 gap-6 pt-3 text-[10px]">
              <div className="text-center">
                <div>Notulis Rapat,</div>
                <div className="h-[46px]" />
                <div className="font-bold underline">{bundle.rapatAwal.notulis}</div>
              </div>
              <div className="text-center">
                <div>Pimpinan Rapat / Koordinator Tata Usaha,</div>
                <div className="h-[46px]" />
                <div className="font-bold underline">{koordinatorFull}</div>
                <div>NIP. {bundle.koordinatorNip}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== BAB V & VI: AGENDA TAHUNAN 2026 & PENUTUP ===================== */}
      {showAgendaTahunan && (
        <>
          <div className="print-page-break mb-8 print:mb-0">
            <OfficialKopSurat profile={profile} dense />

            <div className="text-center mb-2.5">
              <h2 className="text-[13.5px] font-bold uppercase">
                BAB V · AGENDA KERJA TATA USAHA SATU TAHUN (JANUARI – DESEMBER {bundle.tahun})
              </h2>
              <p className="text-[9.5px] text-slate-800 mt-0.5">
                Total Agenda: {agendaStats.total} Kegiatan · Terlaksana: {agendaStats.terlaksana} ·
                Proses: {agendaStats.proses} · Terjadwal: {agendaStats.terjadwal} · Rata-rata
                Realisasi: {agendaStats.avg}%
              </p>
            </div>

            <table className="w-full border-collapse border border-black text-[8.8px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-black px-1 py-1.5 w-[24px] text-center">No</th>
                  <th className="border border-black px-1.5 py-1.5 w-[12%] text-left">
                    Bulan &amp; Waktu
                  </th>
                  <th className="border border-black px-1.5 py-1.5 w-[15%] text-left">
                    Bidang Urusan
                  </th>
                  <th className="border border-black px-1.5 py-1.5 text-left">
                    Uraian Agenda Kegiatan
                  </th>
                  <th className="border border-black px-1.5 py-1.5 w-[17%] text-left">
                    Target Dokumen &amp; Sumber Dana
                  </th>
                  <th className="border border-black px-1.5 py-1.5 w-[14%] text-left">
                    Penanggung Jawab
                  </th>
                  <th className="border border-black px-1.5 py-1.5 w-[9%] text-center">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  let seq = 0;
                  return agendaGroupedByMonth.map(group =>
                    group.items.length === 0 ? (
                      <tr key={`empty-${group.bulanIndex}`}>
                        <td className="border border-black px-1 py-1 text-center text-slate-500">
                          -
                        </td>
                        <td className="border border-black px-1.5 py-1 font-bold">
                          {group.bulanNama} {bundle.tahun}
                        </td>
                        <td
                          colSpan={5}
                          className="border border-black px-1.5 py-1 text-slate-600 italic"
                        >
                          Pelaksanaan administrasi rutin harian &amp; pelayanan publik berjalan.
                        </td>
                      </tr>
                    ) : (
                      group.items.map(ag => {
                        seq += 1;
                        return (
                          <tr key={ag.id}>
                            <td className="border border-black px-1 py-1 text-center align-top">
                              {seq}
                            </td>
                            <td className="border border-black px-1.5 py-1 align-top">
                              <div className="font-bold">{ag.bulanNama}</div>
                              <div className="text-[8px] text-slate-700">{ag.mingguTanggal}</div>
                            </td>
                            <td className="border border-black px-1.5 py-1 align-top font-semibold">
                              {ag.bidangUrusan}
                            </td>
                            <td className="border border-black px-1.5 py-1 align-top text-justify">
                              <div>{ag.uraianKegiatan}</div>
                              {ag.keterangan && (
                                <div className="text-[8px] italic text-slate-700 mt-0.5">
                                  Ket: {ag.keterangan}
                                </div>
                              )}
                            </td>
                            <td className="border border-black px-1.5 py-1 align-top">
                              <div>{ag.targetDokumen}</div>
                              <div className="text-[8px] text-slate-700 mt-0.5">
                                Dana: {ag.anggaranSumber}
                              </div>
                            </td>
                            <td className="border border-black px-1.5 py-1 align-top font-medium">
                              {ag.penanggungJawab}
                            </td>
                            <td className="border border-black px-1.5 py-1 text-center align-top">
                              <div className="font-bold">{ag.status}</div>
                              <div className="text-[8px]">{ag.realisasiPersen}%</div>
                            </td>
                          </tr>
                        );
                      })
                    )
                  );
                })()}
              </tbody>
            </table>
          </div>

          {/* BAB VI: MONITORING, EVALUASI, PENUTUP & TTD */}
          <div>
            <OfficialKopSurat profile={profile} dense />

            <div className="text-center mb-3">
              <h2 className="text-[13.5px] font-bold uppercase">
                BAB VI · MONITORING, EVALUASI, PELAPORAN &amp; PENUTUP
              </h2>
            </div>

            <div className="space-y-4 text-[11px]">
              <div>
                <h3 className="font-bold uppercase text-[11.5px] mb-1.5">
                  6.1 Mekanisme Pengendalian, Monitoring &amp; Evaluasi Pelaksanaan Program
                </h3>
                <ol className="list-decimal pl-5 space-y-1 text-justify">
                  {bundle.mekanismeMonev.map((item, idx) => (
                    <li key={`monev-${idx}`}>{item}</li>
                  ))}
                </ol>
              </div>

              <div>
                <h3 className="font-bold uppercase text-[11.5px] mb-1.5">
                  6.2 Penutup &amp; Komitmen Pelaporan
                </h3>
                <div className="text-justify whitespace-pre-line leading-relaxed">
                  {bundle.kesimpulanPenutup}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6 items-start pt-6 text-[11px]">
                <div className="flex flex-col items-center">
                  <OfficialMergedSignatureBlock
                    topLabel="Mengetahui & Menyetujui,"
                    jabatan={bundle.kepalaSekolahJabatan}
                    nama={bundle.kepalaSekolahNama}
                    nip={bundle.kepalaSekolahNip}
                    schoolName={profile.namaSekolah}
                    includeStampAndTtd={bundle.tampilkanTtdStempel}
                    resolvedTtdUrl={resolvedTtd}
                    resolvedStempelUrl={resolvedStempel}
                  />
                </div>
                <div className="text-center">
                  <div>
                    {bundle.tempatPenetapan}, {formattedTanggalPenetapan}
                  </div>
                  <div className="font-bold">{bundle.koordinatorJabatan},</div>
                  <div className="h-[64px]" />
                  <div className="font-bold underline">{koordinatorFull}</div>
                  <div>NIP. {bundle.koordinatorNip}</div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
