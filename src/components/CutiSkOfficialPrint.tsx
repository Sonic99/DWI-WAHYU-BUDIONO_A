import React from 'react';
import {
  CutiJenis,
  CutiKeputusanStatus,
  CutiPegawaiRecord,
  SchoolProfile,
  SkKeputusanRecord
} from '../types';
import {
  CUTI_REGULATION_META,
  formatTanggalIndoPanjang
} from '../utils/cutiSkPresets';
import { OfficialKopSurat } from './OfficialKopSurat';
import { OfficialQrStamp } from './OfficialQrStamp';
import { OfficialMergedSignatureBlock } from './PresensiIndividualReportModal';
import { resolveDirectImageUrl } from './ExamCardBarcode';

const CheckMarkBox: React.FC<{ checked: boolean }> = ({ checked }) => (
  <span className="inline-flex items-center justify-center w-5 h-4 border border-black font-bold text-[11px] leading-none bg-white">
    {checked ? '✓' : ''}
  </span>
);

const alphaPrefix = (idx: number): string => {
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  return letters[idx] ? `${letters[idx]}.` : `${idx + 1}.`;
};

const renderDecisionCells = (status: CutiKeputusanStatus) => {
  const cols: { id: CutiKeputusanStatus; label: string }[] = [
    { id: 'disetujui', label: 'DISETUJUI' },
    { id: 'perubahan', label: 'PERUBAHAN****' },
    { id: 'ditangguhkan', label: 'DITANGGUHKAN****' },
    { id: 'tidak_disetujui', label: 'TIDAK DISETUJUI****' }
  ];
  return cols.map(c => (
    <td key={c.id} className="border border-black px-1.5 py-1 text-center font-semibold w-1/4">
      <div className="flex items-center justify-center gap-1">
        <span className="inline-flex items-center justify-center w-3.5 h-3.5 border border-black text-[9px] font-bold">
          {status === c.id ? '✓' : ''}
        </span>
        <span className="text-[9.5px]">{c.label}</span>
      </div>
    </td>
  ));
};

export interface CutiFormPrintProps {
  record: CutiPegawaiRecord;
  profile: SchoolProfile;
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
  sheetMode: 'formulir_bkn' | 'surat_izin_cuti' | 'keduanya';
}

export const CutiOfficialPrintSheet: React.FC<CutiFormPrintProps> = ({
  record,
  profile,
  fallbackTtdKsUrl,
  fallbackStempelUrl,
  sheetMode
}) => {
  const resolvedTtd = resolveDirectImageUrl(fallbackTtdKsUrl);
  const resolvedStempel = resolveDirectImageUrl(fallbackStempelUrl);
  const isKepalaPenandatangan = record.pejabatNama
    .toLowerCase()
    .includes((profile.kepalaSekolah || '').split(',')[0].trim().toLowerCase());

  const showForm = sheetMode === 'formulir_bkn' || sheetMode === 'keduanya';
  const showSuratIzin = sheetMode === 'surat_izin_cuti' || sheetMode === 'keduanya';

  const jenisCutiMeta = CUTI_REGULATION_META[record.jenisCuti];

  const renderJenisBox = (jenis: CutiJenis, label: string) => (
    <div className="flex items-center justify-between gap-2">
      <span>{label}</span>
      <CheckMarkBox checked={record.jenisCuti === jenis} />
    </div>
  );

  return (
    <div className="text-black leading-snug">
      {/* SHEET 1: FORMULIR PERMINTAAN DAN PEMBERIAN CUTI (LAMPIRAN II PERBAN BKN) */}
      {showForm && (
        <div className={showSuratIzin ? 'print-page-break pb-4' : ''}>
          {/* Sudut Kanan Atas Tujuan Surat */}
          <div className="flex justify-between items-start mb-2 text-[10.5px]">
            <div className="text-[9px] text-slate-600 leading-tight max-w-[52%]">
              <p className="font-bold uppercase tracking-wide text-black">
                LAMPIRAN II PERATURAN BKN NOMOR 24 TAHUN 2017
              </p>
              <p>jo. PERATURAN BKN NOMOR 7 TAHUN 2021 / NOMOR 7 TAHUN 2022</p>
              {record.nomorSuratPermohonan && (
                <p className="font-mono text-black mt-0.5">
                  No. Agenda: {record.nomorSuratPermohonan}
                </p>
              )}
            </div>
            <div className="w-[46%] text-[10.5px] leading-snug">
              <p>
                {record.tempatSurat || profile.kota || 'Surabaya'},{' '}
                {formatTanggalIndoPanjang(record.tanggalSurat)}
              </p>
              <p className="mt-1">Kepada</p>
              <p className="font-semibold">Yth. {record.kepadaYth}</p>
              <p>di {record.diTujuan || profile.kota || 'Surabaya'}</p>
            </div>
          </div>

          <h2 className="text-center font-bold text-[12.5px] uppercase underline tracking-wide my-2">
            FORMULIR PERMINTAAN DAN PEMBERIAN CUTI
          </h2>

          {/* I. DATA PEGAWAI */}
          <table className="w-full border-collapse border border-black text-[10px] mb-1.5">
            <thead>
              <tr className="bg-slate-100">
                <th colSpan={4} className="border border-black px-2 py-1 text-left font-bold">
                  I. DATA PEGAWAI
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-black px-2 py-1 w-[14%]">Nama</td>
                <td className="border border-black px-2 py-1 w-[38%] font-semibold">
                  {record.pegawaiNama || '-'}
                </td>
                <td className="border border-black px-2 py-1 w-[14%]">NIP / NI PPPK</td>
                <td className="border border-black px-2 py-1 w-[34%] font-mono tabular-nums">
                  {record.pegawaiNip || '-'}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1">Jabatan</td>
                <td className="border border-black px-2 py-1">
                  {record.pegawaiJabatan || '-'}{' '}
                  {record.pegawaiPangkatGol ? `(${record.pegawaiPangkatGol})` : ''}
                </td>
                <td className="border border-black px-2 py-1">Masa Kerja</td>
                <td className="border border-black px-2 py-1 tabular-nums">
                  {record.pegawaiMasaKerjaTahun} Tahun {record.pegawaiMasaKerjaBulan} Bulan (
                  {record.pegawaiStatusKepegawaian})
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1">Unit Kerja</td>
                <td colSpan={3} className="border border-black px-2 py-1 font-medium">
                  {record.pegawaiUnitKerja || profile.namaSekolah} · Dinas Pendidikan Provinsi Jawa Timur
                </td>
              </tr>
            </tbody>
          </table>

          {/* II. JENIS CUTI YANG DIAMBIL */}
          <table className="w-full border-collapse border border-black text-[10px] mb-1.5">
            <thead>
              <tr className="bg-slate-100">
                <th colSpan={2} className="border border-black px-2 py-1 text-left font-bold">
                  II. JENIS CUTI YANG DIAMBIL**
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-black px-2 py-1 w-1/2">
                  {renderJenisBox('cuti_tahunan', '1. Cuti Tahunan')}
                </td>
                <td className="border border-black px-2 py-1 w-1/2">
                  {renderJenisBox('cuti_besar', '2. Cuti Besar')}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1">
                  {renderJenisBox('cuti_sakit', '3. Cuti Sakit')}
                </td>
                <td className="border border-black px-2 py-1">
                  {renderJenisBox('cuti_melahirkan', '4. Cuti Melahirkan')}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1">
                  {renderJenisBox('cuti_alasan_penting', '5. Cuti Karena Alasan Penting')}
                </td>
                <td className="border border-black px-2 py-1">
                  {renderJenisBox('cuti_diluar_tanggungan', '6. Cuti di Luar Tanggungan Negara')}
                </td>
              </tr>
            </tbody>
          </table>

          {/* III. ALASAN CUTI */}
          <table className="w-full border-collapse border border-black text-[10px] mb-1.5">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-black px-2 py-1 text-left font-bold">
                  III. ALASAN CUTI
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-black px-2 py-1.5 min-h-[28px]">
                  <p>{record.alasanCuti || '-'}</p>
                  {record.dokumenPendukung && (
                    <p className="text-[9px] text-slate-700 mt-0.5">
                      Dokumen Pendukung: {record.dokumenPendukung}
                    </p>
                  )}
                </td>
              </tr>
            </tbody>
          </table>

          {/* IV. LAMANYA CUTI */}
          <table className="w-full border-collapse border border-black text-[10px] mb-1.5">
            <thead>
              <tr className="bg-slate-100">
                <th colSpan={6} className="border border-black px-2 py-1 text-left font-bold">
                  IV. LAMANYA CUTI
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-black px-2 py-1 w-[12%]">Selama</td>
                <td className="border border-black px-2 py-1 w-[20%] font-bold tabular-nums">
                  {record.lamaCutiHari}{' '}
                  {record.satuanLamaCuti === 'bulan'
                    ? 'Bulan'
                    : record.modeHitungHari === 'hari_kalender'
                    ? 'Hari Kalender'
                    : 'Hari Kerja'}
                </td>
                <td className="border border-black px-2 py-1 w-[16%] text-center">mulai tanggal</td>
                <td className="border border-black px-2 py-1 w-[22%] text-center font-semibold">
                  {formatTanggalIndoPanjang(record.tanggalMulai)}
                </td>
                <td className="border border-black px-2 py-1 w-[8%] text-center">s.d.</td>
                <td className="border border-black px-2 py-1 w-[22%] text-center font-semibold">
                  {formatTanggalIndoPanjang(record.tanggalSelesai)}
                </td>
              </tr>
            </tbody>
          </table>

          {/* V. CATATAN CUTI */}
          <table className="w-full border-collapse border border-black text-[10px] mb-1.5">
            <thead>
              <tr className="bg-slate-100">
                <th colSpan={5} className="border border-black px-2 py-1 text-left font-bold">
                  V. CATATAN CUTI***
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={3} className="border border-black px-2 py-1 font-bold w-1/2">
                  1. CUTI TAHUNAN
                </td>
                <td className="border border-black px-2 py-1 w-[34%]">2. CUTI BESAR</td>
                <td className="border border-black px-2 py-1 w-[16%] text-center">
                  {record.jenisCuti === 'cuti_besar' ? 'Diambil' : '-'}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 text-center font-semibold w-[13%]">
                  Tahun
                </td>
                <td className="border border-black px-2 py-1 text-center font-semibold w-[12%]">
                  Sisa
                </td>
                <td className="border border-black px-2 py-1 text-center font-semibold w-[25%]">
                  Keterangan
                </td>
                <td className="border border-black px-2 py-1">3. CUTI SAKIT</td>
                <td className="border border-black px-2 py-1 text-center">
                  {record.jenisCuti === 'cuti_sakit' ? 'Diambil' : '-'}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 text-center">N-2</td>
                <td className="border border-black px-2 py-1 text-center font-mono tabular-nums">
                  {record.sisaN2} hr
                </td>
                <td className="border border-black px-2 py-1">{record.ketN2 || '-'}</td>
                <td className="border border-black px-2 py-1">4. CUTI MELAHIRKAN</td>
                <td className="border border-black px-2 py-1 text-center">
                  {record.jenisCuti === 'cuti_melahirkan' ? 'Diambil' : '-'}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 text-center">N-1</td>
                <td className="border border-black px-2 py-1 text-center font-mono tabular-nums">
                  {record.sisaN1} hr
                </td>
                <td className="border border-black px-2 py-1">{record.ketN1 || '-'}</td>
                <td className="border border-black px-2 py-1">
                  5. CUTI KARENA ALASAN PENTING
                </td>
                <td className="border border-black px-2 py-1 text-center">
                  {record.jenisCuti === 'cuti_alasan_penting' ? 'Diambil' : '-'}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 text-center font-bold">N</td>
                <td className="border border-black px-2 py-1 text-center font-mono font-bold tabular-nums">
                  {record.sisaN} hr
                </td>
                <td className="border border-black px-2 py-1">{record.ketN || '-'}</td>
                <td className="border border-black px-2 py-1">
                  6. CUTI DI LUAR TANGGUNGAN NEGARA
                </td>
                <td className="border border-black px-2 py-1 text-center">
                  {record.jenisCuti === 'cuti_diluar_tanggungan' ? 'Diambil' : '-'}
                </td>
              </tr>
            </tbody>
          </table>

          {/* VI. ALAMAT SELAMA MENJALANKAN CUTI */}
          <table className="w-full border-collapse border border-black text-[10px] mb-1.5">
            <thead>
              <tr className="bg-slate-100">
                <th colSpan={3} className="border border-black px-2 py-1 text-left font-bold">
                  VI. ALAMAT SELAMA MENJALANKAN CUTI
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-black px-2 py-1.5 w-[50%] align-top">
                  <p>{record.alamatSelamaCuti || '-'}</p>
                </td>
                <td className="border border-black px-2 py-1.5 w-[20%] align-top">
                  <div className="font-semibold">TELEPON / HP</div>
                  <div className="font-mono tabular-nums mt-1">
                    {record.teleponSelamaCuti || '-'}
                  </div>
                </td>
                <td className="border border-black px-2 py-1.5 w-[30%] text-center align-top">
                  <div>Hormat saya,</div>
                  <div className="h-10" />
                  <div className="font-bold underline">{record.pegawaiNama || '...................'}</div>
                  <div className="font-mono text-[9px] tabular-nums">
                    NIP. {record.pegawaiNip || '-'}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          {/* VII. PERTIMBANGAN ATASAN LANGSUNG */}
          <table className="w-full border-collapse border border-black text-[10px] mb-1.5">
            <thead>
              <tr className="bg-slate-100">
                <th colSpan={4} className="border border-black px-2 py-1 text-left font-bold">
                  VII. PERTIMBANGAN ATASAN LANGSUNG**
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>{renderDecisionCells(record.pertimbanganAtasan)}</tr>
              <tr>
                <td colSpan={2} className="border border-black px-2 py-1.5 align-top">
                  <div className="text-[9px] text-slate-600">Catatan Atasan Langsung:</div>
                  <p className="mt-0.5">{record.catatanAtasan || '-'}</p>
                </td>
                <td colSpan={2} className="border border-black px-2 py-1.5 text-center align-top">
                  <div className="font-semibold">{record.atasanJabatan}</div>
                  <div className="h-10" />
                  <div className="font-bold underline">{record.atasanNama}</div>
                  <div className="font-mono text-[9px] tabular-nums">
                    NIP. {record.atasanNip || '-'}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          {/* VIII. KEPUTUSAN PEJABAT YANG BERWENANG MEMBERIKAN CUTI */}
          <table className="w-full border-collapse border border-black text-[10px] mb-1.5">
            <thead>
              <tr className="bg-slate-100">
                <th colSpan={4} className="border border-black px-2 py-1 text-left font-bold">
                  VIII. KEPUTUSAN PEJABAT YANG BERWENANG MEMBERIKAN CUTI**
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>{renderDecisionCells(record.keputusanPejabat)}</tr>
              <tr>
                <td colSpan={2} className="border border-black px-2 py-1.5 align-top">
                  <div className="text-[9px] text-slate-600">Catatan Pejabat Berwenang:</div>
                  <p className="mt-0.5">{record.catatanPejabat || '-'}</p>
                </td>
                <td colSpan={2} className="border border-black px-2 py-1.5 text-center align-top">
                  <OfficialMergedSignatureBlock
                    topLabel="Pejabat Yang Berwenang,"
                    jabatan={record.pejabatJabatan}
                    nama={record.pejabatNama}
                    nip={record.pejabatNip}
                    schoolName={profile.namaSekolah}
                    includeStampAndTtd={record.tampilkanTtdStempel && isKepalaPenandatangan}
                    resolvedTtdUrl={resolvedTtd}
                    resolvedStempelUrl={resolvedStempel}
                    compact
                  />
                </td>
              </tr>
            </tbody>
          </table>

          {/* Catatan Kaki Baku BKN */}
          <div className="text-[8.5px] text-slate-700 leading-tight mt-1 space-y-0.5">
            <p>* Coret yang tidak perlu.</p>
            <p>** Pilih salah satu dengan memberi tanda centang (✓).</p>
            <p>
              *** Diisi oleh pejabat yang menangani bidang kepegawaian sebelum PNS/PPPK mengajukan
              cuti.
            </p>
            <p>
              **** Diberi tanda centang dan alasannya. Pengambilan &amp; pelaksanaan cuti berpedoman
              pada PP No. 11/2017 jo. PP No. 17/2020 dan Peraturan BKN No. 24/2017 jo. No. 7/2021
              serta Perban BKN No. 7/2022.
            </p>
          </div>
        </div>
      )}

      {/* SHEET 2: SURAT IZIN CUTI RESMI (KOP DINAS) */}
      {showSuratIzin && (
        <div className="pt-2">
          <OfficialKopSurat profile={profile} compact />

          <div className="text-center mt-4 mb-5">
            <h2 className="text-[14px] font-bold uppercase underline tracking-wide">
              SURAT IZIN {jenisCutiMeta.shortLabel.toUpperCase()}
            </h2>
            <p className="text-[11px] font-semibold mt-0.5 font-mono tabular-nums">
              NOMOR : {record.nomorSuratIzinCuti || record.nomorSuratPermohonan}
            </p>
          </div>

          <div className="text-[11.5px] space-y-3 text-justify leading-relaxed">
            <p>
              1. Diberikan{' '}
              <span className="font-bold">{jenisCutiMeta.shortLabel}</span> kepada Aparatur /
              Pegawai Negeri pada{' '}
              <span className="font-semibold">
                {record.pegawaiUnitKerja || profile.namaSekolah}
              </span>
              :
            </p>

            <table className="w-full text-[11.5px] ml-4 my-2">
              <tbody>
                <tr>
                  <td className="w-44 py-0.5">Nama</td>
                  <td className="w-4 py-0.5">:</td>
                  <td className="py-0.5 font-bold">{record.pegawaiNama}</td>
                </tr>
                <tr>
                  <td className="py-0.5">NIP / NI PPPK</td>
                  <td className="py-0.5">:</td>
                  <td className="py-0.5 font-mono tabular-nums">{record.pegawaiNip || '-'}</td>
                </tr>
                <tr>
                  <td className="py-0.5">Pangkat / Gol. Ruang</td>
                  <td className="py-0.5">:</td>
                  <td className="py-0.5">{record.pegawaiPangkatGol || '-'}</td>
                </tr>
                <tr>
                  <td className="py-0.5">Jabatan</td>
                  <td className="py-0.5">:</td>
                  <td className="py-0.5">
                    {record.pegawaiJabatan} ({record.pegawaiStatusKepegawaian})
                  </td>
                </tr>
                <tr>
                  <td className="py-0.5">Unit Kerja</td>
                  <td className="py-0.5">:</td>
                  <td className="py-0.5">
                    {record.pegawaiUnitKerja || profile.namaSekolah}, Dinas Pendidikan Provinsi Jawa
                    Timur
                  </td>
                </tr>
              </tbody>
            </table>

            <p>
              selama{' '}
              <span className="font-bold">
                {record.lamaCutiHari}{' '}
                {record.satuanLamaCuti === 'bulan'
                  ? 'bulan'
                  : record.modeHitungHari === 'hari_kalender'
                  ? 'hari kalender'
                  : 'hari kerja'}
              </span>
              , terhitung mulai tanggal{' '}
              <span className="font-semibold">
                {formatTanggalIndoPanjang(record.tanggalMulai)}
              </span>{' '}
              sampai dengan tanggal{' '}
              <span className="font-semibold">
                {formatTanggalIndoPanjang(record.tanggalSelesai)}
              </span>
              , dengan alamat selama menjalankan cuti di{' '}
              <span className="font-medium">{record.alamatSelamaCuti || '-'}</span> (Telepon:{' '}
              {record.teleponSelamaCuti || '-'}), berdasarkan alasan: {record.alasanCuti}.
            </p>

            <p>2. Ketentuan selama menjalankan cuti sebagai berikut:</p>
            <ol className="list-[lower-alpha] pl-8 space-y-1">
              <li>
                Sebelum menjalankan cuti wajib menyerahkan pekerjaan dan tanggung jawab kedinasan
                kepada atasan langsung atau pejabat/rekan pengganti yang ditunjuk.
              </li>
              <li>
                Setelah selesai menjalankan cuti wajib melaporkan diri kembali kepada atasan
                langsung dan bekerja kembali sebagaimana mestinya.
              </li>
              <li>
                Surat Izin Cuti ini berlaku sesuai ketentuan{' '}
                <span>{jenisCutiMeta.dasarHukum}</span>.
              </li>
            </ol>

            <p>
              Demikian Surat Izin {jenisCutiMeta.shortLabel} ini dibuat untuk dipergunakan
              sebagaimana mestinya.
            </p>
          </div>

          {/* Tanda Tangan & Tembusan */}
          <div className="mt-8 flex items-end justify-between gap-4">
            <div className="space-y-3 max-w-[55%]">
              {record.tampilkanQrVerifikasi && (
                <OfficialQrStamp
                  code={record.nomorSuratIzinCuti || record.nomorSuratPermohonan}
                  label="TTE Dokumen Cuti Resmi"
                  verifier={record.pejabatNama}
                  size={64}
                />
              )}
              {record.tembusan.filter(Boolean).length > 0 && (
                <div className="text-[10px]">
                  <p className="font-bold underline mb-0.5">Tembusan disampaikan kepada Yth.:</p>
                  <ol className="list-decimal pl-4 space-y-0.5">
                    {record.tembusan.filter(Boolean).map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ol>
                </div>
              )}
            </div>

            <div className="text-center">
              <OfficialMergedSignatureBlock
                topLabel={`${record.tempatSurat || profile.kota || 'Surabaya'}, ${formatTanggalIndoPanjang(
                  record.tanggalSurat
                )}`}
                jabatan={record.pejabatJabatan}
                nama={record.pejabatNama}
                nip={record.pejabatNip}
                schoolName={profile.namaSekolah}
                includeStampAndTtd={record.tampilkanTtdStempel && isKepalaPenandatangan}
                resolvedTtdUrl={resolvedTtd}
                resolvedStempelUrl={resolvedStempel}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export interface SkOfficialPrintProps {
  sk: SkKeputusanRecord;
  profile: SchoolProfile;
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
}

export const SkOfficialPrintSheet: React.FC<SkOfficialPrintProps> = ({
  sk,
  profile,
  fallbackTtdKsUrl,
  fallbackStempelUrl
}) => {
  const resolvedTtd = resolveDirectImageUrl(fallbackTtdKsUrl);
  const resolvedStempel = resolveDirectImageUrl(fallbackStempelUrl);
  const showLampiranPage = sk.sertakanLampiran && sk.personelList.length > 0;

  return (
    <div className="text-black leading-relaxed">
      {/* HALAMAN UTAMA BATANG TUBUH SK (PERMENDAGRI NO. 1/2023) */}
      <div className={showLampiranPage ? 'print-page-break pb-4' : ''}>
        <OfficialKopSurat profile={profile} compact />

        {/* Kepala Judul SK */}
        <div className="text-center mt-3 mb-4 space-y-0.5">
          <p className="text-[12.5px] font-bold uppercase tracking-wide">
            {sk.pejabatPenetapJudul || `KEPALA ${profile.namaSekolah.toUpperCase()}`}
          </p>
          <p className="text-[11.5px] font-bold font-mono tabular-nums">
            NOMOR : {sk.nomorSk}
          </p>
          <p className="text-[11.5px] font-bold uppercase pt-2">TENTANG</p>
          <p className="text-[12px] font-bold uppercase max-w-[92%] mx-auto leading-snug">
            {sk.tentang}
          </p>
          <p className="text-[11.5px] font-bold uppercase pt-2">
            {sk.pejabatPenetapJudul || `KEPALA ${profile.namaSekolah.toUpperCase()}`},
          </p>
        </div>

        {/* Konsiderans: Menimbang, Mengingat, Memperhatikan */}
        <table className="w-full text-[11px] align-top border-collapse">
          <tbody>
            {sk.menimbang.filter(Boolean).map((item, idx) => (
              <tr key={`menimbang-${idx}`}>
                <td className="w-28 py-0.5 align-top font-semibold">
                  {idx === 0 ? 'Menimbang' : ''}
                </td>
                <td className="w-4 py-0.5 align-top font-semibold">
                  {idx === 0 ? ':' : ''}
                </td>
                <td className="w-6 py-0.5 align-top">{alphaPrefix(idx)}</td>
                <td className="py-0.5 align-top text-justify">{item}</td>
              </tr>
            ))}

            <tr>
              <td colSpan={4} className="h-1.5" />
            </tr>

            {sk.mengingat.filter(Boolean).map((item, idx) => (
              <tr key={`mengingat-${idx}`}>
                <td className="w-28 py-0.5 align-top font-semibold">
                  {idx === 0 ? 'Mengingat' : ''}
                </td>
                <td className="w-4 py-0.5 align-top font-semibold">
                  {idx === 0 ? ':' : ''}
                </td>
                <td className="w-6 py-0.5 align-top tabular-nums">{idx + 1}.</td>
                <td className="py-0.5 align-top text-justify">{item}</td>
              </tr>
            ))}

            {sk.memperhatikan.filter(Boolean).length > 0 && (
              <>
                <tr>
                  <td colSpan={4} className="h-1.5" />
                </tr>
                {sk.memperhatikan.filter(Boolean).map((item, idx) => (
                  <tr key={`memperhatikan-${idx}`}>
                    <td className="w-28 py-0.5 align-top font-semibold">
                      {idx === 0 ? 'Memperhatikan' : ''}
                    </td>
                    <td className="w-4 py-0.5 align-top font-semibold">
                      {idx === 0 ? ':' : ''}
                    </td>
                    <td className="w-6 py-0.5 align-top tabular-nums">{idx + 1}.</td>
                    <td className="py-0.5 align-top text-justify">{item}</td>
                  </tr>
                ))}
              </>
            )}
          </tbody>
        </table>

        {/* MEMUTUSKAN */}
        <p className="text-center font-bold text-[12px] tracking-widest uppercase my-3">
          MEMUTUSKAN :
        </p>

        {/* Diktum */}
        <table className="w-full text-[11px] align-top border-collapse">
          <tbody>
            <tr>
              <td className="w-28 py-1 align-top font-semibold">Menetapkan</td>
              <td className="w-4 py-1 align-top font-semibold">:</td>
              <td className="py-1 align-top font-bold uppercase text-justify">
                {sk.menetapkanJudul ||
                  `${sk.pejabatPenetapJudul} TENTANG ${sk.tentang}`}
              </td>
            </tr>

            {sk.diktumList.map((dik, idx) => (
              <tr key={dik.id || idx}>
                <td className="w-28 py-1 align-top font-bold uppercase">{dik.label}</td>
                <td className="w-4 py-1 align-top font-bold">:</td>
                <td className="py-1 align-top text-justify">{dik.isi}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Blok Penetapan & Tembusan */}
        <div className="mt-7 flex items-end justify-between gap-4 print-card-avoid">
          <div className="space-y-3 max-w-[54%]">
            {sk.tampilkanQrVerifikasi && (
              <OfficialQrStamp
                code={sk.nomorSk}
                label="TTE Keputusan Resmi"
                verifier={sk.penandatanganNama}
                size={62}
              />
            )}
            {sk.tembusan.filter(Boolean).length > 0 && (
              <div className="text-[10px] leading-snug">
                <p className="font-bold underline mb-0.5">Tembusan disampaikan kepada Yth.:</p>
                <ol className="list-decimal pl-4 space-y-0.5">
                  {sk.tembusan.filter(Boolean).map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ol>
              </div>
            )}
          </div>

          <div className="text-left min-w-[230px]">
            <div className="text-[10.5px] leading-snug mb-1 pl-2">
              <div className="flex">
                <span className="w-24">Ditetapkan di</span>
                <span className="mr-1.5">:</span>
                <span className="font-semibold">{sk.tempatDitetapkan || 'Surabaya'}</span>
              </div>
              <div className="flex border-b border-black pb-1 mb-1">
                <span className="w-24">pada tanggal</span>
                <span className="mr-1.5">:</span>
                <span className="font-semibold">
                  {formatTanggalIndoPanjang(sk.tanggalDitetapkan)}
                </span>
              </div>
            </div>

            <OfficialMergedSignatureBlock
              topLabel=" "
              jabatan={sk.penandatanganJabatan || 'Kepala Sekolah,'}
              nama={sk.penandatanganNama}
              nip={sk.penandatanganNip}
              schoolName={profile.namaSekolah}
              includeStampAndTtd={sk.tampilkanTtdStempel}
              resolvedTtdUrl={resolvedTtd}
              resolvedStempelUrl={resolvedStempel}
            />
          </div>
        </div>
      </div>

      {/* HALAMAN LAMPIRAN SK (DAFTAR PERSONEL / PEMBAGIAN TUGAS) */}
      {showLampiranPage && (
        <div className="pt-2">
          {/* Header Sudut Kanan Atas Standar Lampiran Naskah Dinas */}
          <div className="flex justify-end mb-4">
            <table className="text-[10px] leading-snug w-[58%]">
              <tbody>
                <tr>
                  <td className="w-24 font-bold align-top">LAMPIRAN</td>
                  <td className="w-3 align-top">:</td>
                  <td className="font-bold uppercase">
                    KEPUTUSAN {sk.pejabatPenetapJudul}
                  </td>
                </tr>
                <tr>
                  <td className="font-bold align-top">NOMOR</td>
                  <td className="align-top">:</td>
                  <td className="font-mono font-semibold tabular-nums">{sk.nomorSk}</td>
                </tr>
                <tr>
                  <td className="font-bold align-top">TANGGAL</td>
                  <td className="align-top">:</td>
                  <td>{formatTanggalIndoPanjang(sk.tanggalDitetapkan)}</td>
                </tr>
                <tr>
                  <td className="font-bold align-top">TENTANG</td>
                  <td className="align-top">:</td>
                  <td className="uppercase">{sk.tentang}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <h3 className="text-center font-bold text-[11.5px] uppercase mb-3 leading-snug">
            {sk.judulLampiran}
          </h3>

          <table className="w-full border-collapse border border-black text-[10px]">
            <thead>
              <tr className="bg-slate-100 font-bold text-center">
                <th className="border border-black px-1.5 py-1.5 w-8">NO</th>
                <th className="border border-black px-2 py-1.5 w-[24%]">NAMA / NIP</th>
                <th className="border border-black px-2 py-1.5 w-[16%]">PANGKAT / GOL</th>
                <th className="border border-black px-2 py-1.5 w-[18%]">JABATAN ASAL</th>
                <th className="border border-black px-2 py-1.5 w-[18%]">
                  JABATAN DALAM SK / TIM
                </th>
                <th className="border border-black px-2 py-1.5">URAIAN TUGAS / KETERANGAN</th>
              </tr>
            </thead>
            <tbody>
              {sk.personelList.map((p, idx) => (
                <tr key={p.id || idx}>
                  <td className="border border-black px-1.5 py-1.5 text-center tabular-nums align-top">
                    {idx + 1}
                  </td>
                  <td className="border border-black px-2 py-1.5 align-top">
                    <div className="font-bold">{p.nama}</div>
                    <div className="font-mono text-[9px] text-slate-700 tabular-nums">
                      NIP. {p.nip || '-'}
                    </div>
                  </td>
                  <td className="border border-black px-2 py-1.5 align-top">
                    {p.pangkatGol || '-'}
                  </td>
                  <td className="border border-black px-2 py-1.5 align-top">
                    {p.jabatanAsal || '-'}
                  </td>
                  <td className="border border-black px-2 py-1.5 align-top font-semibold">
                    {p.jabatanDalamSk}
                  </td>
                  <td className="border border-black px-2 py-1.5 align-top">
                    {p.uraianTugas || '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-7 flex justify-end print-card-avoid">
            <div className="min-w-[230px]">
              <OfficialMergedSignatureBlock
                topLabel={`${sk.tempatDitetapkan || 'Surabaya'}, ${formatTanggalIndoPanjang(
                  sk.tanggalDitetapkan
                )}`}
                jabatan={sk.penandatanganJabatan || 'Kepala Sekolah,'}
                nama={sk.penandatanganNama}
                nip={sk.penandatanganNip}
                schoolName={profile.namaSekolah}
                includeStampAndTtd={sk.tampilkanTtdStempel}
                resolvedTtdUrl={resolvedTtd}
                resolvedStempelUrl={resolvedStempel}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
