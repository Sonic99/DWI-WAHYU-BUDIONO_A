import React, { useMemo } from 'react';
import {
  ProgramKerjaTuAgendaBulanItem,
  ProgramKerjaTuBundle,
  SchoolProfile
} from '../types';
import { formatTanggalIndoPanjang } from '../utils/cutiSkPresets';
import {
  BULAN_INDONESIA_2026,
  DEFAULT_TUPOKSI_BIDANG_LIST,
  formatNamaGelarTu,
  resolveStafTupoksiDetails
} from '../utils/programKerjaTuPresets';
import { OfficialKopSurat } from './OfficialKopSurat';
import { OfficialQrStamp } from './OfficialQrStamp';
import { PemprovJatimLogo, Sman9SurabayaLogoSvg } from './OfficialStamps';
import { OfficialMergedSignatureBlock } from './PresensiIndividualReportModal';
import { AlignedTuSignature } from './OfficialSignatureStamp';
import { resolveDirectImageUrl } from './ExamCardBarcode';
import { RandomParafSignatureSvg } from './RandomParafSignatureSvg';

export type ProgramKerjaTuPrintSectionMode =
  | 'lengkap'
  | 'sampul_pengesahan'
  | 'rancangan_koordinasi'
  | 'struktur_tu'
  | 'tupoksi_bidang'
  | 'tupoksi_staf'
  | 'rapat_awal'
  | 'agenda_tahunan';

export interface ProgramKerjaTuOfficialPrintProps {
  bundle: ProgramKerjaTuBundle;
  profile: SchoolProfile;
  sectionMode: ProgramKerjaTuPrintSectionMode;
  paperSize?: 'A4' | 'F4';
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
}

export const ProgramKerjaTuOfficialPrint: React.FC<ProgramKerjaTuOfficialPrintProps> = ({
  bundle,
  profile,
  sectionMode,
  paperSize = 'A4',
  fallbackTtdKsUrl,
  fallbackStempelUrl
}) => {
  const resolvedTtd = resolveDirectImageUrl(fallbackTtdKsUrl);
  const resolvedStempel = resolveDirectImageUrl(fallbackStempelUrl);
  const koordinatorFull = formatNamaGelarTu(bundle.koordinatorNama, bundle.koordinatorGelar);

  const isCustomLogo = profile.logoType === 'custom' && !!profile.logoUrl;
  const isDefaultShield = profile.logoType === 'default' || profile.logoType === 'default_vector';
  const customLogoSrc = resolveDirectImageUrl(profile.logoUrl);

  // Calibrated below printable height (A4 297 - 27 = 270mm; F4 330 - 27 = 303mm)
  // so fractional sub-pixel rounding or slightly larger text scale never spawns an empty trailing page.
  const coverHeightMm = paperSize === 'F4' ? 286 : 255;
  const approvalMinHeightMm = paperSize === 'F4' ? 282 : 250;

  const showCoverAndApproval =
    sectionMode === 'lengkap' || sectionMode === 'sampul_pengesahan';
  const showRancanganKoordinasi =
    sectionMode === 'lengkap' || sectionMode === 'rancangan_koordinasi';
  const showStrukturTuOrganigram =
    sectionMode === 'lengkap' ||
    sectionMode === 'rancangan_koordinasi' ||
    sectionMode === 'struktur_tu';
  const showTupoksiBidang =
    sectionMode === 'lengkap' || sectionMode === 'tupoksi_bidang';
  const showTupoksiStaf =
    sectionMode === 'lengkap' ||
    sectionMode === 'tupoksi_bidang' ||
    sectionMode === 'tupoksi_staf' ||
    sectionMode === 'struktur_tu';
  const showRapatAwal =
    sectionMode === 'lengkap' || sectionMode === 'rapat_awal';
  const showAgendaTahunan =
    sectionMode === 'lengkap' || sectionMode === 'agenda_tahunan';

  const effectiveTupoksiList =
    bundle.tupoksiBidangList && bundle.tupoksiBidangList.length > 0
      ? bundle.tupoksiBidangList
      : DEFAULT_TUPOKSI_BIDANG_LIST;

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
      className="proker-root text-black"
      style={{
        fontFamily: 'var(--pt-font, "Times New Roman", Times, serif)',
        lineHeight: 'var(--pt-lh, 1.44)'
      }}
    >
      {/* ===================== HALAMAN 1: SAMPUL RESMI (COVER A4/F4 PRESISI) ===================== */}
      {showCoverAndApproval && (
        <div
          className="print-page-break box-border border-[2px] border-black p-[2.4mm]"
          style={{ height: `${coverHeightMm}mm` }}
        >
          <div className="box-border h-full border border-slate-600 flex flex-col justify-between px-[9mm] py-[7mm]">
            <div className="text-center">
              <p className="text-[10pt] font-bold uppercase tracking-wider leading-tight">
                PEMERINTAH PROVINSI {(profile.provinsi || 'JAWA TIMUR').toUpperCase()}
              </p>
              <p className="text-[10.5pt] font-bold uppercase tracking-wider leading-tight mt-0.5">
                DINAS PENDIDIKAN
              </p>
              <p className="text-[13pt] font-black uppercase tracking-wide mt-0.5 leading-tight">
                {(profile.namaSekolah || 'SMA NEGERI 9 SURABAYA').toUpperCase()}
              </p>
              <p className="text-[8.5pt] text-slate-800 mt-1">
                {profile.alamat}, {profile.kota}, {profile.provinsi} {profile.kodePos} · Laman:{' '}
                {cleanWebsite}
              </p>
              <div className="mt-2.5 border-b-[2px] border-black" />
              <div className="mt-[1.5px] border-b border-black" />
            </div>

            <div className="my-[3mm] text-center flex flex-col items-center">
              <div className="w-[26mm] h-[26mm] flex items-center justify-center mb-[6mm]">
                {isCustomLogo ||
                (customLogoSrc && !customLogoSrc.includes('Lambang_Provinsi_Jawa_Timur')) ? (
                  <img
                    src={customLogoSrc}
                    alt={profile.namaSekolah}
                    className="max-w-full max-h-full object-contain"
                  />
                ) : isDefaultShield ? (
                  <Sman9SurabayaLogoSvg customUrl={profile.sekolahLogoUrl} className="w-24 h-26" />
                ) : (
                  <PemprovJatimLogo customUrl={profile.pemprovLogoUrl} className="w-24 h-26" />
                )}
              </div>

              <div className="border-y-[1.8px] border-black py-[4mm] px-[6mm] w-full max-w-[148mm] bg-slate-50/40">
                <h1 className="text-[16.5pt] font-black uppercase tracking-wide leading-tight">
                  {bundle.judulDokumen}
                </h1>
                <p className="text-[9.5pt] font-semibold mt-2 leading-snug text-slate-900">
                  {bundle.subJudul}
                </p>
              </div>

              <p className="text-[9pt] font-bold uppercase tracking-widest mt-[5mm] border border-black px-3 py-1">
                Nomor Dokumen: {bundle.kodeDokumen}
              </p>
            </div>

            <div className="space-y-[4.5mm]">
              <div className="border border-black px-[4mm] py-[3mm] mx-auto max-w-[144mm]">
                <table className="pt-table-compact w-full text-[9pt] border-collapse">
                  <tbody>
                    <tr>
                      <td className="w-[46mm] font-semibold">Unit Kerja</td>
                      <td className="w-[4mm]">:</td>
                      <td className="font-bold uppercase">{bundle.unitKerja}</td>
                    </tr>
                    <tr>
                      <td className="font-semibold">Koordinator Tata Usaha</td>
                      <td>:</td>
                      <td className="font-bold">{koordinatorFull}</td>
                    </tr>
                    <tr>
                      <td className="font-semibold">NIP / Pangkat-Golongan</td>
                      <td>:</td>
                      <td>
                        NIP. {bundle.koordinatorNip} · {bundle.koordinatorPangkatGol}
                      </td>
                    </tr>
                    <tr>
                      <td className="font-semibold">Mengesahkan</td>
                      <td>:</td>
                      <td className="font-semibold">{bundle.kepalaSekolahNama}</td>
                    </tr>
                    <tr>
                      <td className="font-semibold">Jumlah Staf Pelaksana</td>
                      <td>:</td>
                      <td>{bundle.stafTuList.length} Tenaga Kependidikan</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="text-center border-t-[1.5px] border-black pt-[3mm]">
                <p className="text-[10pt] font-bold uppercase tracking-wider leading-tight">
                  URUSAN TATA USAHA ·{' '}
                  {(profile.namaSekolah || 'SMA NEGERI 9 SURABAYA').toUpperCase()}
                </p>
                <p className="text-[9.5pt] font-bold uppercase tracking-wider mt-0.5 leading-tight">
                  TAHUN KALENDER {bundle.tahun}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== HALAMAN 2: LEMBAR PENGESAHAN ===================== */}
      {showCoverAndApproval && (
        <div
          className="print-page-break flex flex-col justify-between"
          style={{ minHeight: `${approvalMinHeightMm}mm` }}
        >
          <div>
            <OfficialKopSurat profile={profile} compact />

            <div className="text-center mb-[3.5mm]">
              <h2 className="text-[12.5pt] font-bold uppercase underline underline-offset-4">
                LEMBAR PENGESAHAN
              </h2>
              <p className="text-[9.5pt] font-semibold mt-1 uppercase">{bundle.judulDokumen}</p>
            </div>

            <div className="pt-prose">
              <p className="pt-para text-[9.5pt] text-justify">
                Dokumen <strong>{bundle.judulDokumen}</strong> {profile.namaSekolah} yang disusun
                oleh Koordinator Tata Usaha bersama seluruh staf Tenaga Kependidikan melalui Rapat
                Koordinasi Awal Permulaan Tahun tanggal {formattedTanggalRapat}, setelah ditelaah
                dan disesuaikan dengan Rencana Kerja Sekolah serta Ketentuan Tata Naskah Dinas,
                dengan ini dinyatakan sah dan berlaku sebagai pedoman kerja resmi Urusan Tata Usaha
                selama Tahun Kalender {bundle.tahun}.
              </p>
            </div>

            <table className="pt-table-compact w-full text-[9pt] border-collapse border border-black mt-[2.5mm] mb-[4mm]">
              <tbody>
                <tr>
                  <td className="border border-black w-[33%] font-semibold bg-slate-50">
                    Nomor Dokumen
                  </td>
                  <td className="border border-black font-semibold">{bundle.kodeDokumen}</td>
                </tr>
                <tr>
                  <td className="border border-black font-semibold bg-slate-50">
                    Unit Kerja / Satuan Pendidikan
                  </td>
                  <td className="border border-black">{bundle.unitKerja}</td>
                </tr>
                <tr>
                  <td className="border border-black font-semibold bg-slate-50">
                    Koordinator Tata Usaha
                  </td>
                  <td className="border border-black font-bold">
                    {koordinatorFull} (NIP. {bundle.koordinatorNip})
                  </td>
                </tr>
                <tr>
                  <td className="border border-black font-semibold bg-slate-50">
                    Cakupan Isi Pelaporan
                  </td>
                  <td className="border border-black leading-snug">
                    Rancangan 8 Bidang Urusan, Pembagian Tugas &amp; Matriks Koordinasi, Laporan
                    Tupoksi Pekerjaan {effectiveTupoksiList.length} Bidang &amp;{' '}
                    {bundle.stafTuList.length} Staf TU, Notulen &amp; Daftar Hadir Rapat Awal,
                    serta Agenda Kerja Bulanan Januari – Desember {bundle.tahun} (
                    {bundle.agendaTahunanList.length} agenda)
                  </td>
                </tr>
                <tr>
                  <td className="border border-black font-semibold bg-slate-50">
                    Ditetapkan di / Tanggal
                  </td>
                  <td className="border border-black">
                    {bundle.tempatPenetapan}, {formattedTanggalPenetapan}
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="proker-avoid-break grid grid-cols-2 gap-6 items-start mt-[4mm] mb-[3mm] text-[9.5pt]">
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
                <div>
                  {bundle.tempatPenetapan}, {formattedTanggalPenetapan}
                </div>
                <div className="font-bold">{bundle.koordinatorJabatan},</div>
                <div className="h-[62px] flex items-center justify-center">
                  {bundle.tampilkanTtdStempel && (
                    <AlignedTuSignature
                      profile={profile}
                      fallbackStempelUrl={resolvedStempel}
                      size="md"
                      fallbackNode={
                        <RandomParafSignatureSvg
                          seedKey={`koord-${koordinatorFull}`}
                          rowIndex={11}
                          className="w-[114px] h-[42px]"
                        />
                      }
                    />
                  )}
                </div>
                <div className="font-bold underline">{koordinatorFull}</div>
                <div>NIP. {bundle.koordinatorNip}</div>
              </div>
            </div>
          </div>

          {bundle.tampilkanQrVerifikasi && (
            <div className="proker-avoid-break flex justify-between items-end border-t border-slate-400 pt-[2.5mm] mt-[2mm] text-[8pt]">
              <div className="text-slate-700 leading-snug max-w-[115mm]">
                Dokumen resmi Urusan Tata Usaha {profile.namaSekolah}. Disusun dan dicetak sesuai
                standar Tata Naskah Dinas ukuran kertas {paperSize}.
              </div>
              <OfficialQrStamp
                code={`PROKER-TU-${bundle.tahun}|${bundle.kodeDokumen}|KOORD:${koordinatorFull}|KS:${bundle.kepalaSekolahNama}`}
                label="Verifikasi Dokumen Resmi"
                verifier={`${koordinatorFull} · ${bundle.kepalaSekolahNama}`}
                size={44}
              />
            </div>
          )}
        </div>
      )}

      {/* ===================== HALAMAN 3: KATA PENGANTAR & DAFTAR ISI ===================== */}
      {showCoverAndApproval && (
        <div
          className={
            showRancanganKoordinasi ||
            showTupoksiBidang ||
            showTupoksiStaf ||
            showRapatAwal ||
            showAgendaTahunan
              ? 'print-page-break'
              : ''
          }
        >
          <OfficialKopSurat profile={profile} dense />

          <div className="mb-[4mm]">
            <h3 className="text-[11.5pt] font-bold uppercase text-center mb-[2.5mm] underline underline-offset-4">
              KATA PENGANTAR
            </h3>
            <div className="pt-prose">
              <div className="pt-para text-[9.5pt] text-justify whitespace-pre-line">
                {bundle.kataPengantar}
              </div>
            </div>
            <div className="proker-avoid-break mt-[3mm] text-right text-[9.5pt] pr-3">
              <p>
                {bundle.tempatPenetapan}, {formattedTanggalPenetapan}
              </p>
              <p className="font-bold">Koordinator Tata Usaha,</p>
              <div className="h-[46px] flex items-center justify-end pr-1">
                {bundle.tampilkanTtdStempel && (
                  <AlignedTuSignature
                    profile={profile}
                    fallbackStempelUrl={resolvedStempel}
                    size="sm"
                    align="end"
                    fallbackNode={
                      <RandomParafSignatureSvg
                        seedKey={`koord-${koordinatorFull}`}
                        rowIndex={11}
                        className="w-[100px] h-[36px]"
                      />
                    }
                  />
                )}
              </div>
              <p className="font-bold underline">{koordinatorFull}</p>
              <p className="text-[8.5pt]">NIP. {bundle.koordinatorNip}</p>
            </div>
          </div>

          <div className="proker-avoid-break border-t-[1.5px] border-black pt-[3mm]">
            <h3 className="text-[10.5pt] font-bold uppercase text-center mb-[2mm]">
              DAFTAR ISI LAPORAN PROGRAM KERJA
            </h3>
            <table className="pt-table-compact w-full text-[8.8pt] border-collapse border border-black">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-black w-[18%] text-left">Bagian</th>
                  <th className="border border-black text-left">
                    Judul Bab &amp; Materi Pokok Pelaporan
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-black font-semibold">Bagian Awal</td>
                  <td className="border border-black">
                    Sampul Resmi, Lembar Pengesahan, Kata Pengantar &amp; Daftar Isi
                  </td>
                </tr>
                <tr>
                  <td className="border border-black font-semibold">BAB I</td>
                  <td className="border border-black">
                    Pendahuluan (Latar Belakang, Dasar Hukum, Visi &amp; Misi, Tujuan, Ruang Lingkup)
                  </td>
                </tr>
                <tr>
                  <td className="border border-black font-semibold">BAB II</td>
                  <td className="border border-black">
                    Bagan Struktur Organisasi Tata Usaha, Pembagian Tugas{' '}
                    {bundle.stafTuList.length} Staf TU &amp; Matriks Koordinasi Lintas Unit
                  </td>
                </tr>
                <tr>
                  <td className="border border-black font-semibold">BAB III</td>
                  <td className="border border-black">
                    Laporan Tupoksi {effectiveTupoksiList.length} Bidang Usaha &amp; Rincian Tupoksi
                    Spesifik Masing-Masing Staf Tata Usaha
                  </td>
                </tr>
                <tr>
                  <td className="border border-black font-semibold">BAB IV</td>
                  <td className="border border-black">
                    Laporan &amp; Notulen Rapat Awal Permulaan Tahun {bundle.tahun} serta Daftar
                    Hadir Peserta
                  </td>
                </tr>
                <tr>
                  <td className="border border-black font-semibold">BAB V</td>
                  <td className="border border-black">
                    Matriks Rancangan Program Kerja {bundle.bidangProgramList.length} Bidang Urusan
                    Tata Usaha
                  </td>
                </tr>
                <tr>
                  <td className="border border-black font-semibold">BAB VI</td>
                  <td className="border border-black">
                    Agenda Kerja Tata Usaha Satu Tahun Penuh (Januari – Desember {bundle.tahun} ·{' '}
                    {bundle.agendaTahunanList.length} Agenda)
                  </td>
                </tr>
                <tr>
                  <td className="border border-black font-semibold">BAB VII</td>
                  <td className="border border-black">
                    Mekanisme Monitoring, Evaluasi, Pelaporan &amp; Penutup
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================== BAB I: PENDAHULUAN ===================== */}
      {showRancanganKoordinasi && (
        <div className="print-page-break">
          <OfficialKopSurat profile={profile} dense />

          <div className="text-center border-b-[1.5px] border-black pb-[1.5mm] mb-[3mm]">
            <h2 className="text-[11pt] font-bold uppercase">BAB I · PENDAHULUAN</h2>
          </div>

          <div className="pt-prose pt-stack text-[9.2pt]">
            <div>
              <h3 className="proker-keep-next font-bold uppercase text-[9.5pt] mb-1">
                1.1 Latar Belakang
              </h3>
              <p className="pt-para text-justify whitespace-pre-line">{bundle.latarBelakang}</p>
            </div>

            <div>
              <h3 className="proker-keep-next font-bold uppercase text-[9.5pt] mb-1">
                1.2 Dasar Hukum &amp; Pedoman Operasional
              </h3>
              <ol className="list-decimal pl-5 space-y-0.5 text-justify">
                {bundle.dasarHukum.map((item, idx) => (
                  <li key={`hukum-${idx}`}>{item}</li>
                ))}
              </ol>
            </div>

            <div>
              <h3 className="proker-keep-next font-bold uppercase text-[9.5pt] mb-1">
                1.3 Visi dan Misi Pelayanan Tata Usaha
              </h3>
              <p className="italic font-semibold border-l-2 border-black pl-3 py-1 my-1 bg-slate-50">
                “{bundle.visiTu}”
              </p>
              <ol className="list-decimal pl-5 space-y-0.5 text-justify mt-1">
                {bundle.misiTu.map((item, idx) => (
                  <li key={`misi-${idx}`}>{item}</li>
                ))}
              </ol>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[4mm] pt-1">
              <div className="border-t border-slate-400 pt-1.5">
                <h3 className="proker-keep-next font-bold uppercase text-[9.5pt] mb-1">
                  1.4 Tujuan &amp; Sasaran
                </h3>
                <ul className="list-disc pl-4 space-y-0.5 text-justify">
                  {bundle.tujuanSasaran.map((item, idx) => (
                    <li key={`tuj-${idx}`}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="border-t border-slate-400 pt-1.5">
                <h3 className="proker-keep-next font-bold uppercase text-[9.5pt] mb-1">
                  1.5 Ruang Lingkup Program
                </h3>
                <ul className="list-disc pl-4 space-y-0.5 text-justify">
                  {bundle.ruangLingkup.map((item, idx) => (
                    <li key={`rl-${idx}`}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== BAGAN STRUKTUR ORGANISASI TATA USAHA (A4 PRESISI 1 HALAMAN) ===================== */}
      {showStrukturTuOrganigram &&
        (() => {
          const koordIdx = bundle.stafTuList.findIndex(
            s =>
              (s.nama || '').toUpperCase().includes('DWI WAHYU BUDIONO') ||
              (s.jabatanTu || '').toLowerCase().includes('koordinator')
          );
          const koordStaf = koordIdx >= 0 ? bundle.stafTuList[koordIdx] : null;
          const koordDetail = koordStaf
            ? resolveStafTupoksiDetails(koordStaf, Math.max(0, koordIdx))
            : null;
          const pelaksanaList = bundle.stafTuList.filter((_, i) => i !== koordIdx);
          const useFourCols = pelaksanaList.length > 9;
          const hasSectionAfterStruktur =
            showRancanganKoordinasi ||
            showTupoksiBidang ||
            showTupoksiStaf ||
            showRapatAwal ||
            showAgendaTahunan;

          return (
            <div className={hasSectionAfterStruktur ? 'print-page-break' : ''}>
              <OfficialKopSurat profile={profile} dense />

              <div className="text-center mb-[2mm]">
                <h2 className="text-[10.5pt] font-bold uppercase leading-tight">
                  {sectionMode === 'struktur_tu'
                    ? `STRUKTUR ORGANISASI TATA USAHA ${(profile.namaSekolah || 'SMA NEGERI 9 SURABAYA').toUpperCase()} TAHUN ${bundle.tahun}`
                    : `BAB II · BAGAN STRUKTUR ORGANISASI TATA USAHA TAHUN ${bundle.tahun}`}
                </h2>
                <p className="text-[7.8pt] text-slate-700 mt-0.5">
                  {bundle.kodeDokumen} · Garis Komando Pertanggungjawaban &amp; Pembagian Urusan
                  Kerja
                </p>
              </div>

              <div className="border-[1.4px] border-black p-[2.2mm] bg-white">
                {/* LEVEL 1: KEPALA SEKOLAH + GARIS KOORDINASI SAMPING */}
                <div className="grid grid-cols-12 items-center gap-[1.5mm]">
                  <div className="col-span-3 border border-dashed border-slate-700 px-[2mm] py-[1.2mm] text-center bg-slate-50">
                    <div className="text-[6.8pt] font-bold uppercase text-slate-700">
                      Unsur Mitra &amp; Pembina
                    </div>
                    <div className="text-[7.5pt] font-bold mt-0.5">KOMITE SEKOLAH &amp; CABDIN</div>
                    <div className="text-[6.5pt] text-slate-700 leading-tight">
                      Konsultasi &amp; Pembinaan Kedinasan
                    </div>
                  </div>
                  <div className="col-span-1 flex items-center">
                    <div className="w-full border-t-[1.5px] border-dashed border-slate-700" />
                  </div>
                  <div className="col-span-4 border-[1.4px] border-black px-[2.5mm] py-[1.5mm] text-center bg-slate-100">
                    <div className="text-[6.8pt] font-bold uppercase tracking-wide">
                      Penanggung Jawab Satuan Pendidikan
                    </div>
                    <div className="text-[8pt] font-black uppercase mt-0.5 leading-tight">
                      {bundle.kepalaSekolahJabatan}
                    </div>
                    <div className="text-[8.2pt] font-bold uppercase mt-0.5 underline leading-tight">
                      {bundle.kepalaSekolahNama}
                    </div>
                    <div className="text-[6.8pt]">NIP. {bundle.kepalaSekolahNip}</div>
                  </div>
                  <div className="col-span-1 flex items-center">
                    <div className="w-full border-t-[1.5px] border-dashed border-slate-700" />
                  </div>
                  <div className="col-span-3 border border-dashed border-slate-700 px-[2mm] py-[1.2mm] text-center bg-slate-50">
                    <div className="text-[6.8pt] font-bold uppercase text-slate-700">
                      Koordinasi Lintas Unit
                    </div>
                    <div className="text-[7.5pt] font-bold mt-0.5">
                      PARA WAKIL KEPALA SEKOLAH
                    </div>
                    <div className="text-[6.5pt] text-slate-700 leading-tight">
                      Kurikulum · Kesiswaan · Sarpras · Humas
                    </div>
                  </div>
                </div>

                {/* Garis Komando Vertikal Kepala Sekolah -> Koordinator TU */}
                <div className="flex justify-center">
                  <div className="w-[1.5px] h-[2.5mm] bg-black" />
                </div>

                {/* LEVEL 2: KOORDINATOR TATA USAHA */}
                <div className="mx-auto max-w-[116mm] border-[1.4px] border-black bg-slate-50 px-[3mm] py-[1.4mm] text-center">
                  <div className="text-[6.8pt] font-bold uppercase tracking-wider text-slate-700">
                    {koordDetail?.kodeJabatan || 'TU-KOORD-01'} · Pimpinan Unit Ketatausahaan
                  </div>
                  <div className="text-[8.5pt] font-black uppercase leading-tight">
                    {bundle.koordinatorJabatan}
                  </div>
                  <div className="text-[9pt] font-black uppercase underline leading-tight mt-0.5">
                    {koordinatorFull}
                  </div>
                  <div className="text-[6.8pt]">
                    NIP. {bundle.koordinatorNip} · {bundle.koordinatorPangkatGol}
                  </div>
                  {koordDetail && (
                    <div className="mt-1 pt-0.5 border-t border-slate-400 text-left text-[6.8pt] leading-tight">
                      <span className="font-bold">Tupoksi Pokok:</span>{' '}
                      {koordDetail.tupoksiSpesifikList
                        .slice(0, 2)
                        .map(t => t.namaTugas)
                        .join('; ')}
                      .
                    </div>
                  )}
                </div>

                {/* Garis Distribusi Komando ke Pelaksana Staf TU */}
                {pelaksanaList.length > 0 && (
                  <>
                    <div className="flex justify-center">
                      <div className="w-[1.5px] h-[2.5mm] bg-black" />
                    </div>
                    <div className="mx-6 border-t-[1.4px] border-black" />
                    <div
                      className={`grid ${
                        useFourCols ? 'grid-cols-4 gap-[1.6mm]' : 'grid-cols-3 gap-[2mm]'
                      } mt-[1.8mm]`}
                    >
                      {pelaksanaList.map((staf, pIdx) => {
                        const origIdx = bundle.stafTuList.findIndex(x => x.id === staf.id);
                        const detail = resolveStafTupoksiDetails(
                          staf,
                          origIdx >= 0 ? origIdx : pIdx + 1
                        );
                        return (
                          <div
                            key={`org-print-${staf.id}`}
                            className="proker-avoid-break border border-black bg-white flex flex-col"
                          >
                            <div className="bg-slate-100 border-b border-black px-[1.5mm] py-[0.7mm] flex items-center justify-between gap-1 text-[6.4pt] font-bold leading-none">
                              <span>{detail.kodeJabatan}</span>
                              <span className="uppercase">{staf.statusKepegawaian}</span>
                            </div>
                            <div className="p-[1.5mm] flex-1 flex flex-col justify-between gap-[1mm]">
                              <div>
                                <div className="text-[7pt] font-bold text-slate-900 leading-tight">
                                  {staf.jabatanTu}
                                </div>
                                <div className="text-[7.5pt] font-black uppercase text-black mt-0.5 leading-tight">
                                  {formatNamaGelarTu(staf.nama, staf.gelar)}
                                </div>
                                <div className="text-[6.4pt] text-slate-700 leading-tight">
                                  NIP. {staf.nip || '-'}
                                </div>
                                <div className="text-[6.5pt] font-semibold text-slate-800 mt-0.5 leading-tight">
                                  Bidang: {staf.urusanUtama}
                                </div>
                              </div>
                              <div className="border-t border-slate-300 pt-[0.8mm] text-[6.3pt] leading-[1.24] text-slate-800">
                                <div className="font-bold">Tugas Pokok:</div>
                                <ul className="list-disc pl-2.5 space-y-[0.4mm]">
                                  {detail.tupoksiSpesifikList.slice(0, 2).map(td => (
                                    <li key={`${staf.id}-brief-${td.id}`}>{td.namaTugas}</li>
                                  ))}
                                </ul>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* Legenda Garis Bagan */}
                <div className="mt-[2mm] pt-[1.4mm] border-t border-slate-400 flex flex-wrap items-center justify-between gap-2 text-[6.8pt] text-slate-700 leading-none">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block w-5 border-t-[1.5px] border-black" />
                      <span>Garis Komando &amp; Pertanggungjawaban</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block w-5 border-t-[1.5px] border-dashed border-slate-700" />
                      <span>Garis Koordinasi Lintas Unit / Pembinaan</span>
                    </span>
                  </div>
                  <span className="font-semibold">
                    Total Personel Unit TU: {bundle.stafTuList.length} Orang
                  </span>
                </div>
              </div>

              {sectionMode === 'struktur_tu' && (
                <p className="text-[8pt] text-slate-800 italic mt-[1.8mm]">
                  Catatan: Uraian lengkap fungsi spesifik, langkah pelaksanaan, indikator mutu, dan
                  bukti dokumen untuk masing-masing personel tercantum pada halaman berikutnya.
                </p>
              )}
            </div>
          );
        })()}

      {/* ===================== BAB II: SUSUNAN STAF & MATRIKS KOORDINASI ===================== */}
      {showRancanganKoordinasi && (
        <div
          className={
            showTupoksiBidang || showTupoksiStaf || showRapatAwal || showAgendaTahunan
              ? 'print-page-break'
              : ''
          }
        >
          <OfficialKopSurat profile={profile} dense />

          <div className="text-center border-b-[1.5px] border-black pb-[1.5mm] mb-[3mm]">
            <h2 className="text-[11pt] font-bold uppercase">
              BAB II · SUSUNAN PEMBAGIAN TUGAS &amp; MATRIKS KOORDINASI TATA USAHA
            </h2>
          </div>

          <div className="pt-stack text-[9pt]">
            <div>
              <h3 className="proker-keep-next font-bold uppercase text-[9.5pt] mb-[1.5mm]">
                2.1 Susunan &amp; Pembagian Tugas Staf Tata Usaha Tahun {bundle.tahun}
              </h3>
              <table className="pt-table-compact w-full border-collapse border border-black text-[8.3pt]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-black w-[24px] text-center">No</th>
                    <th className="border border-black w-[22%] text-left">Nama Lengkap / NIP</th>
                    <th className="border border-black w-[18%] text-left">Jabatan &amp; Status</th>
                    <th className="border border-black w-[18%] text-left">Bidang Urusan</th>
                    <th className="border border-black text-left">
                      Uraian Tugas Pokok Tahun {bundle.tahun}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {bundle.stafTuList.map((staf, idx) => (
                    <tr key={staf.id}>
                      <td className="border border-black text-center align-top">{idx + 1}</td>
                      <td className="border border-black align-top">
                        <div className="font-bold">
                          {formatNamaGelarTu(staf.nama, staf.gelar)}
                        </div>
                        <div className="text-[7.5pt] text-slate-700">NIP. {staf.nip || '-'}</div>
                      </td>
                      <td className="border border-black align-top">
                        <div className="font-semibold">{staf.jabatanTu}</div>
                        <div className="text-[7.5pt] text-slate-700">{staf.statusKepegawaian}</div>
                      </td>
                      <td className="border border-black align-top font-medium">
                        {staf.urusanUtama}
                      </td>
                      <td className="border border-black align-top text-justify">
                        {staf.rincianTugas}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <h3 className="proker-keep-next font-bold uppercase text-[9.5pt] mb-[1.5mm]">
                2.2 Matriks Mekanisme Koordinasi Lintas Unit &amp; Instansi Pembina
              </h3>
              <table className="pt-table-compact w-full border-collapse border border-black text-[8.3pt]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-black w-[24px] text-center">No</th>
                    <th className="border border-black w-[18%] text-left">Unsur / Unit Terkait</th>
                    <th className="border border-black w-[18%] text-left">Pola &amp; Frekuensi</th>
                    <th className="border border-black text-left">Fokus Materi Koordinasi</th>
                    <th className="border border-black w-[20%] text-left">
                      Output Dokumen &amp; PJ
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {bundle.koordinasiList.map((item, idx) => (
                    <tr key={item.id}>
                      <td className="border border-black text-center align-top">{idx + 1}</td>
                      <td className="border border-black align-top font-bold">
                        {item.unsurTerkait}
                      </td>
                      <td className="border border-black align-top">{item.mekanismeFrekuensi}</td>
                      <td className="border border-black align-top text-justify">
                        {item.fokusKoordinasi}
                      </td>
                      <td className="border border-black align-top">
                        <div>{item.outputDokumen}</div>
                        <div className="text-[7.5pt] font-semibold mt-0.5 text-slate-800">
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
      )}

      {/* ===================== BAB III: LAPORAN TUPOKSI BIDANG & TUPOKSI SPESIFIK STAF TU ===================== */}
      {(showTupoksiBidang || showTupoksiStaf) && (
        <div className={showRapatAwal || showAgendaTahunan ? 'print-page-break' : ''}>
          <OfficialKopSurat profile={profile} dense />

          <div className="text-center border-b-[1.5px] border-black pb-[1.5mm] mb-[3mm]">
            <h2 className="text-[11pt] font-bold uppercase">
              {sectionMode === 'tupoksi_staf' || sectionMode === 'struktur_tu'
                ? 'RINCIAN TUGAS POKOK & FUNGSI (TUPOKSI) MASING-MASING PERSONEL TATA USAHA'
                : 'BAB III · LAPORAN TUPOKSI BIDANG & RINCIAN TUGAS SPESIFIK STAF TATA USAHA'}
            </h2>
            <p className="text-[8.2pt] text-slate-700 mt-0.5">
              {sectionMode === 'tupoksi_staf' || sectionMode === 'struktur_tu'
                ? `Penjabaran Fungsi Spesifik, Uraian Tugas Pokok, Frekuensi, Indikator Mutu & Output Dokumen untuk ${bundle.stafTuList.length} Personel Tata Usaha Tahun ${bundle.tahun}`
                : `Rincian Tupoksi ${effectiveTupoksiList.length} Bidang Usaha serta Penjabaran Tugas Spesifik ${bundle.stafTuList.length} Staf Tata Usaha Tahun ${bundle.tahun}`}
            </p>
          </div>

          {showTupoksiBidang && (
            <div className="pt-stack mb-[4mm]">
              <h3 className="proker-keep-next font-bold uppercase text-[9.5pt] border-b border-black pb-0.5">
                3.1 Tupoksi Pekerjaan Masing-Masing Bidang Tata Usaha ({effectiveTupoksiList.length}{' '}
                Bidang)
              </h3>
              {effectiveTupoksiList.map((tp, idx) => (
                <div key={tp.id} className="border border-black">
                  <div className="proker-avoid-break proker-keep-next bg-slate-100 border-b border-black px-[2.5mm] py-[1.2mm] flex items-center justify-between gap-2 text-[8.5pt]">
                    <div className="font-bold uppercase">
                      {idx + 1}. [{tp.kodeBidang}] {tp.namaBidang}
                    </div>
                    <div className="text-[7.8pt] font-semibold">
                      Penanggung Jawab: {tp.penanggungJawab}
                    </div>
                  </div>
                  <table className="pt-table-compact w-full border-collapse text-[8pt]">
                    <tbody>
                      <tr>
                        <td className="border-b border-r border-black w-[20%] font-bold bg-slate-50 align-top">
                          Tugas Pokok
                        </td>
                        <td className="border-b border-black text-justify align-top">
                          {tp.tugasPokok}
                        </td>
                      </tr>
                      <tr>
                        <td className="border-b border-r border-black font-bold bg-slate-50 align-top">
                          Fungsi Bidang
                        </td>
                        <td className="border-b border-black align-top">
                          <ol className="list-decimal pl-4 space-y-0.5 text-justify">
                            {tp.fungsiList.map((fn, fIdx) => (
                              <li key={`${tp.id}-f-${fIdx}`}>{fn}</li>
                            ))}
                          </ol>
                        </td>
                      </tr>
                      <tr>
                        <td className="border-b border-r border-black font-bold bg-slate-50 align-top">
                          Rincian Uraian Pekerjaan
                        </td>
                        <td className="border-b border-black align-top">
                          <ul className="list-disc pl-4 space-y-0.5 text-justify">
                            {tp.rincianUraianPekerjaan.map((uk, uIdx) => (
                              <li key={`${tp.id}-u-${uIdx}`}>{uk}</li>
                            ))}
                          </ul>
                        </td>
                      </tr>
                      <tr>
                        <td className="border-r border-black font-bold bg-slate-50 align-top">
                          Hasil Kerja / Dokumen Output
                        </td>
                        <td className="font-medium align-top">{tp.hasilKerjaDokumen}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          )}

          {showTupoksiStaf && (
            <div className="pt-stack">
              <h3 className="proker-keep-next font-bold uppercase text-[9.5pt] border-b border-black pb-0.5">
                {sectionMode === 'tupoksi_staf' || sectionMode === 'struktur_tu'
                  ? `Daftar Uraian Tugas Pokok & Fungsi (Tupoksi) Spesifik (${bundle.stafTuList.length} Personel)`
                  : `3.2 Uraian Tugas Pokok & Fungsi (Tupoksi) Spesifik Masing-Masing Staf Tata Usaha (${bundle.stafTuList.length} Personel)`}
              </h3>

              {bundle.stafTuList.map((staf, idx) => {
                const resolved = resolveStafTupoksiDetails(staf, idx);
                return (
                  <div key={`staf-tupoksi-${staf.id}`} className="border border-black">
                    <div className="proker-avoid-break proker-keep-next bg-slate-100 border-b border-black px-[2.5mm] py-[1.2mm] flex flex-wrap items-center justify-between gap-2 text-[8.3pt]">
                      <div>
                        <span className="font-bold uppercase">
                          {idx + 1}. [{resolved.kodeJabatan}]{' '}
                          {formatNamaGelarTu(staf.nama, staf.gelar)}
                        </span>
                        <span className="text-slate-700 ml-2">
                          (NIP. {staf.nip || '-'} · {staf.statusKepegawaian})
                        </span>
                      </div>
                      <div className="font-semibold">
                        {staf.jabatanTu} · Atasan Langsung: {resolved.atasanLangsung}
                      </div>
                    </div>

                    <div className="proker-avoid-break proker-keep-next px-[2.5mm] py-[1.2mm] border-b border-black text-[7.8pt] bg-white">
                      <div className="font-bold mb-0.5">
                        Fungsi Spesifik ({staf.urusanUtama}):
                      </div>
                      <ol className="list-decimal pl-4 space-y-0.5 text-justify">
                        {resolved.fungsiSpesifik.map((fn, fIdx) => (
                          <li key={`${staf.id}-fn-${fIdx}`}>{fn}</li>
                        ))}
                      </ol>
                    </div>

                    <table className="pt-table-compact w-full border-collapse text-[7.8pt]">
                      <thead>
                        <tr className="bg-slate-50">
                          <th className="border-b border-r border-black w-[24px] text-center">
                            No
                          </th>
                          <th className="border-b border-r border-black w-[24%] text-left">
                            Uraian Tugas Spesifik &amp; Frekuensi
                          </th>
                          <th className="border-b border-r border-black text-left">
                            Langkah / Prosedur Pelaksanaan
                          </th>
                          <th className="border-b border-r border-black w-[22%] text-left">
                            Indikator Mutu &amp; Target Waktu
                          </th>
                          <th className="border-b border-black w-[20%] text-left">
                            Output / Bukti Dokumen
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {resolved.tupoksiSpesifikList.map((td, tdIdx) => (
                          <tr key={td.id}>
                            <td className="border-t border-r border-black text-center align-top">
                              {tdIdx + 1}
                            </td>
                            <td className="border-t border-r border-black align-top">
                              <div className="font-bold">{td.namaTugas}</div>
                              <div className="text-[7pt] text-slate-700 mt-0.5">
                                Frekuensi: <strong>{td.frekuensi}</strong> · {td.bidangTerkait}
                              </div>
                            </td>
                            <td className="border-t border-r border-black align-top text-justify">
                              {td.uraianPelaksanaan}
                            </td>
                            <td className="border-t border-r border-black align-top">
                              <div>{td.indikatorKinerja}</div>
                              {td.targetWaktu && (
                                <div className="text-[7pt] font-semibold text-slate-700 mt-0.5">
                                  Waktu: {td.targetWaktu}
                                </div>
                              )}
                            </td>
                            <td className="border-t border-black align-top font-medium">
                              {td.outputDokumen}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })}

              {(sectionMode === 'tupoksi_staf' || sectionMode === 'struktur_tu') && (
                <div className="proker-avoid-break grid grid-cols-2 gap-6 items-start pt-[4mm] text-[9.5pt]">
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
                    <div className="h-[60px] flex items-center justify-center">
                      {bundle.tampilkanTtdStempel && (
                        <AlignedTuSignature
                          profile={profile}
                          fallbackStempelUrl={resolvedStempel}
                          size="md"
                          fallbackNode={
                            <RandomParafSignatureSvg
                              seedKey={`koord-${koordinatorFull}`}
                              rowIndex={11}
                              className="w-[114px] h-[42px]"
                            />
                          }
                        />
                      )}
                    </div>
                    <div className="font-bold underline">{koordinatorFull}</div>
                    <div>NIP. {bundle.koordinatorNip}</div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ===================== BAB IV: RAPAT AWAL PERMULAAN TAHUN 2026 ===================== */}
      {showRapatAwal && (
        <div
          className={
            showRancanganKoordinasi || showAgendaTahunan ? 'print-page-break' : ''
          }
        >
          <OfficialKopSurat profile={profile} dense />

          <div className="text-center border-b-[1.5px] border-black pb-[1.5mm] mb-[3mm]">
            <h2 className="text-[11pt] font-bold uppercase">
              BAB IV · LAPORAN &amp; NOTULEN RAPAT AWAL PERMULAAN TAHUN {bundle.tahun}
            </h2>
            <p className="text-[8.5pt] font-semibold mt-0.5">
              Rapat Koordinasi Persiapan &amp; Penetapan Program Kerja Tata Usaha
            </p>
          </div>

          <table className="pt-table-compact w-full text-[8.5pt] border-collapse border border-black mb-[3mm]">
            <tbody>
              <tr>
                <td className="border border-black w-[22%] font-semibold bg-slate-50">
                  Nomor Undangan
                </td>
                <td className="border border-black w-[28%]">{bundle.rapatAwal.nomorUndangan}</td>
                <td className="border border-black w-[20%] font-semibold bg-slate-50">
                  Tanggal &amp; Pukul
                </td>
                <td className="border border-black">
                  {formattedTanggalRapat} · {bundle.rapatAwal.waktuMulai} –{' '}
                  {bundle.rapatAwal.waktuSelesai} WIB
                </td>
              </tr>
              <tr>
                <td className="border border-black font-semibold bg-slate-50">Pimpinan Rapat</td>
                <td className="border border-black font-bold">{bundle.rapatAwal.pimpinanRapat}</td>
                <td className="border border-black font-semibold bg-slate-50">Tempat Rapat</td>
                <td className="border border-black">{bundle.rapatAwal.tempat}</td>
              </tr>
              <tr>
                <td className="border border-black font-semibold bg-slate-50">Notulis</td>
                <td className="border border-black">{bundle.rapatAwal.notulis}</td>
                <td className="border border-black font-semibold bg-slate-50">Agenda Pokok</td>
                <td className="border border-black font-medium">{bundle.rapatAwal.agendaPokok}</td>
              </tr>
            </tbody>
          </table>

          <div className="pt-stack text-[8.8pt]">
            <div>
              <h3 className="proker-keep-next font-bold uppercase text-[9.2pt] mb-[1.2mm]">
                4.1 Susunan Acara Rapat Awal Tahun
              </h3>
              <table className="pt-table-compact w-full border-collapse border border-black text-[8.2pt]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-black w-[24px] text-center">No</th>
                    <th className="border border-black w-[22%] text-left">Waktu</th>
                    <th className="border border-black text-left">Uraian Acara</th>
                    <th className="border border-black w-[26%] text-left">
                      Penyaji / Penanggung Jawab
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {bundle.rapatAwal.susunanAcara.map((ac, idx) => (
                    <tr key={ac.id}>
                      <td className="border border-black text-center">{idx + 1}</td>
                      <td className="border border-black font-medium">{ac.waktu}</td>
                      <td className="border border-black">{ac.acara}</td>
                      <td className="border border-black font-semibold">{ac.penyaji}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[3mm]">
              <div className="border border-black p-[2.2mm]">
                <h3 className="proker-keep-next font-bold uppercase text-[9pt] mb-1">
                  4.2 Pokok-Pokok Bahasan Rapat
                </h3>
                <ol className="list-decimal pl-4 space-y-0.5 text-[8.2pt] text-justify">
                  {bundle.rapatAwal.pokokBahasan.map((pb, idx) => (
                    <li key={`pb-${idx}`}>{pb}</li>
                  ))}
                </ol>
              </div>
              <div className="border border-black p-[2.2mm]">
                <h3 className="proker-keep-next font-bold uppercase text-[9pt] mb-1">
                  4.3 Keputusan &amp; Tindak Lanjut Rapat
                </h3>
                <ol className="list-decimal pl-4 space-y-0.5 text-[8.2pt] text-justify">
                  {bundle.rapatAwal.keputusanRapat.map((kp, idx) => (
                    <li key={`kp-${idx}`}>{kp}</li>
                  ))}
                </ol>
                {bundle.rapatAwal.tindakLanjut.length > 0 && (
                  <div className="mt-1.5 pt-1.5 border-t border-slate-400">
                    <p className="font-bold text-[8.2pt] mb-0.5">Tindak Lanjut Segera:</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-[7.8pt] text-justify">
                      {bundle.rapatAwal.tindakLanjut.map((tl, idx) => (
                        <li key={`tl-${idx}`}>{tl}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>

            <div>
              <h3 className="proker-keep-next font-bold uppercase text-[9.2pt] mb-[1.2mm]">
                4.4 Daftar Hadir Peserta Rapat Awal Permulaan Tahun {bundle.tahun}
              </h3>
              <table className="pt-table-compact w-full border-collapse border border-black text-[8pt]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-black w-[24px] text-center">No</th>
                    <th className="border border-black w-[25%] text-left">Nama Peserta</th>
                    <th className="border border-black w-[21%] text-left">Jabatan / Peran TU</th>
                    <th className="border border-black w-[11%] text-center">Kehadiran</th>
                    <th className="border border-black text-left">Keterangan</th>
                    <th className="border border-black w-[20%] text-center">Tanda Tangan / Paraf</th>
                  </tr>
                </thead>
                <tbody>
                  {bundle.rapatAwal.pesertaList.map((p, idx) => {
                    const isEven = idx % 2 === 1;
                    return (
                      <tr key={p.id}>
                        <td className="border border-black text-center">{idx + 1}</td>
                        <td className="border border-black font-bold">{p.nama}</td>
                        <td className="border border-black">{p.jabatan}</td>
                        <td className="border border-black text-center font-semibold">
                          {p.hadir ? 'Hadir' : 'Izin'}
                        </td>
                        <td className="border border-black">{p.keterangan}</td>
                        <td className="border border-black align-middle">
                          {p.hadir ? (
                            <div
                              className={`flex items-center gap-1 ${
                                isEven ? 'justify-end pl-3' : 'justify-start pr-3'
                              }`}
                            >
                              <span className="text-[7pt] font-semibold text-slate-700 shrink-0">
                                {idx + 1}.
                              </span>
                              <RandomParafSignatureSvg
                                seedKey={`${p.id}|${p.nama}`}
                                seedNumber={p.parafSeed}
                                rowIndex={idx}
                                compact
                                className="w-[70px] h-[23px] shrink-0"
                              />
                            </div>
                          ) : (
                            <div className="text-center text-slate-500">-</div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {bundle.rapatAwal.catatanTambahan && (
              <p className="text-[8.2pt] italic">
                Catatan Tambahan: {bundle.rapatAwal.catatanTambahan}
              </p>
            )}

            <div className="proker-avoid-break grid grid-cols-2 gap-6 pt-[2.5mm] text-[8.8pt]">
              <div className="text-center">
                <div>Notulis Rapat,</div>
                <div className="h-[42px] flex items-center justify-center">
                  <RandomParafSignatureSvg
                    seedKey={`notulis-${bundle.rapatAwal.notulis}`}
                    rowIndex={37}
                    className="w-[96px] h-[34px]"
                  />
                </div>
                <div className="font-bold underline">{bundle.rapatAwal.notulis}</div>
              </div>
              <div className="text-center">
                <div>Pimpinan Rapat / Koordinator Tata Usaha,</div>
                <div className="h-[48px] flex items-center justify-center">
                  <AlignedTuSignature
                    profile={profile}
                    fallbackStempelUrl={resolvedStempel}
                    size="sm"
                    fallbackNode={
                      <RandomParafSignatureSvg
                        seedKey={`koord-${koordinatorFull}`}
                        rowIndex={11}
                        className="w-[104px] h-[36px]"
                      />
                    }
                  />
                </div>
                <div className="font-bold underline">{koordinatorFull}</div>
                <div>NIP. {bundle.koordinatorNip}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== BAB V: MATRIKS RANCANGAN PROGRAM 8 BIDANG URUSAN ===================== */}
      {showRancanganKoordinasi && (
        <div className={showAgendaTahunan ? 'print-page-break' : ''}>
          <OfficialKopSurat profile={profile} dense />

          <div className="text-center border-b-[1.5px] border-black pb-[1.5mm] mb-[3mm]">
            <h2 className="text-[11pt] font-bold uppercase">
              BAB V · MATRIKS RANCANGAN PROGRAM KERJA {bundle.bidangProgramList.length} BIDANG
              URUSAN TATA USAHA
            </h2>
          </div>

          <table className="pt-table-compact w-full border-collapse border border-black text-[8pt]">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-black w-[38px] text-center">Kode</th>
                <th className="border border-black w-[17%] text-left">
                  Bidang Urusan &amp; Tujuan
                </th>
                <th className="border border-black w-[27%] text-left">Kegiatan Pokok</th>
                <th className="border border-black w-[24%] text-left">
                  Indikator &amp; Target Output
                </th>
                <th className="border border-black w-[16%] text-left">Waktu &amp; Sumber Dana</th>
                <th className="border border-black text-left">Penanggung Jawab &amp; Status</th>
              </tr>
            </thead>
            <tbody>
              {bundle.bidangProgramList.map(bid => (
                <tr key={bid.id}>
                  <td className="border border-black text-center font-bold align-top">
                    {bid.kode}
                  </td>
                  <td className="border border-black align-top">
                    <div className="font-bold">{bid.bidangUrusan}</div>
                    <div className="text-[7.2pt] text-slate-700 mt-0.5 text-justify">
                      {bid.tujuanProgram}
                    </div>
                  </td>
                  <td className="border border-black align-top text-justify">
                    {bid.kegiatanPokok}
                  </td>
                  <td className="border border-black align-top">
                    <div className="text-justify">{bid.indikatorKeberhasilan}</div>
                    <div className="text-[7.2pt] font-semibold mt-0.5">
                      Output: {bid.targetOutput}
                    </div>
                  </td>
                  <td className="border border-black align-top">
                    <div>{bid.waktuPelaksanaan}</div>
                    <div className="text-[7.2pt] text-slate-700 mt-0.5">{bid.sumberDana}</div>
                  </td>
                  <td className="border border-black align-top">
                    <div className="font-semibold">{bid.penanggungJawab}</div>
                    <div className="text-[7.2pt] font-bold uppercase mt-0.5">
                      [{bid.statusPelaksanaan}]
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ===================== BAB VI & VII: AGENDA TAHUNAN 2026 & PENUTUP ===================== */}
      {showAgendaTahunan && (
        <>
          <div className="print-page-break">
            <OfficialKopSurat profile={profile} dense />

            <div className="text-center border-b-[1.5px] border-black pb-[1.5mm] mb-[2.5mm]">
              <h2 className="text-[11pt] font-bold uppercase">
                BAB VI · AGENDA KERJA TATA USAHA SATU TAHUN (JANUARI – DESEMBER {bundle.tahun})
              </h2>
              <p className="text-[8pt] text-slate-700 mt-0.5">
                Total Agenda: {agendaStats.total} Kegiatan · Terlaksana: {agendaStats.terlaksana}{' '}
                · Proses: {agendaStats.proses} · Terjadwal: {agendaStats.terjadwal} · Rata-rata
                Realisasi: {agendaStats.avg}%
              </p>
            </div>

            <table className="pt-table-compact w-full border-collapse border border-black text-[7.8pt]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-black w-[22px] text-center">No</th>
                  <th className="border border-black w-[12%] text-left">Bulan &amp; Waktu</th>
                  <th className="border border-black w-[15%] text-left">Bidang Urusan</th>
                  <th className="border border-black text-left">Uraian Agenda Kegiatan</th>
                  <th className="border border-black w-[17%] text-left">
                    Target Dokumen &amp; Sumber Dana
                  </th>
                  <th className="border border-black w-[14%] text-left">Penanggung Jawab</th>
                  <th className="border border-black w-[9%] text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  let seq = 0;
                  return agendaGroupedByMonth.map(group =>
                    group.items.length === 0 ? (
                      <tr key={`empty-${group.bulanIndex}`}>
                        <td className="border border-black text-center text-slate-500">-</td>
                        <td className="border border-black font-bold">
                          {group.bulanNama} {bundle.tahun}
                        </td>
                        <td colSpan={5} className="border border-black text-slate-600 italic">
                          Pelaksanaan administrasi rutin harian &amp; pelayanan publik berjalan.
                        </td>
                      </tr>
                    ) : (
                      group.items.map(ag => {
                        seq += 1;
                        return (
                          <tr key={ag.id}>
                            <td className="border border-black text-center align-top">{seq}</td>
                            <td className="border border-black align-top">
                              <div className="font-bold">{ag.bulanNama}</div>
                              <div className="text-[7pt] text-slate-700">{ag.mingguTanggal}</div>
                            </td>
                            <td className="border border-black align-top font-semibold">
                              {ag.bidangUrusan}
                            </td>
                            <td className="border border-black align-top text-justify">
                              <div>{ag.uraianKegiatan}</div>
                              {ag.keterangan && (
                                <div className="text-[7pt] italic text-slate-700 mt-0.5">
                                  Ket: {ag.keterangan}
                                </div>
                              )}
                            </td>
                            <td className="border border-black align-top">
                              <div>{ag.targetDokumen}</div>
                              <div className="text-[7pt] text-slate-700 mt-0.5">
                                Dana: {ag.anggaranSumber}
                              </div>
                            </td>
                            <td className="border border-black align-top font-medium">
                              {ag.penanggungJawab}
                            </td>
                            <td className="border border-black text-center align-top">
                              <div className="font-bold">{ag.status}</div>
                              <div className="text-[7pt]">{ag.realisasiPersen}%</div>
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

          {/* BAB VII: MONITORING, EVALUASI, PENUTUP & TTD */}
          <div>
            <OfficialKopSurat profile={profile} dense />

            <div className="text-center border-b-[1.5px] border-black pb-[1.5mm] mb-[3mm]">
              <h2 className="text-[11pt] font-bold uppercase">
                BAB VII · MONITORING, EVALUASI, PELAPORAN &amp; PENUTUP
              </h2>
            </div>

            <div className="pt-prose pt-stack text-[9.5pt]">
              <div>
                <h3 className="proker-keep-next font-bold uppercase text-[9.8pt] mb-1.5">
                  7.1 Mekanisme Pengendalian, Monitoring &amp; Evaluasi Pelaksanaan Program
                </h3>
                <ol className="list-decimal pl-5 space-y-1 text-justify">
                  {bundle.mekanismeMonev.map((item, idx) => (
                    <li key={`monev-${idx}`}>{item}</li>
                  ))}
                </ol>
              </div>

              <div>
                <h3 className="proker-keep-next font-bold uppercase text-[9.8pt] mb-1.5">
                  7.2 Penutup &amp; Komitmen Pelaporan
                </h3>
                <div className="pt-para text-justify whitespace-pre-line">
                  {bundle.kesimpulanPenutup}
                </div>
              </div>

              <div className="proker-avoid-break grid grid-cols-2 gap-6 items-start pt-[5mm] text-[9.5pt]">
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
                  <div className="h-[62px] flex items-center justify-center">
                    {bundle.tampilkanTtdStempel && (
                      <AlignedTuSignature
                        profile={profile}
                        fallbackStempelUrl={resolvedStempel}
                        size="md"
                        fallbackNode={
                          <RandomParafSignatureSvg
                            seedKey={`koord-${koordinatorFull}`}
                            rowIndex={11}
                            className="w-[114px] h-[42px]"
                          />
                        }
                      />
                    )}
                  </div>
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
