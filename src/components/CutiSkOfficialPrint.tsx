import React from 'react';
import {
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
import {
  KepalaSekolahSignatureSvg,
  PemprovJatimLogo,
  SchoolStampSvg
} from './OfficialStamps';
import { OfficialMergedSignatureBlock } from './PresensiIndividualReportModal';
import { resolveDirectImageUrl } from './ExamCardBarcode';

const alphaPrefix = (idx: number): string => {
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  return letters[idx] ? `${letters[idx]}.` : `${idx + 1}.`;
};

const renderBkdDecisionRow = (status: CutiKeputusanStatus) => {
  const items: { id: CutiKeputusanStatus; label: string }[] = [
    { id: 'disetujui', label: 'Disetujui' },
    { id: 'perubahan', label: 'Perubahan' },
    { id: 'ditangguhkan', label: 'Ditangguhkan' },
    { id: 'tidak_disetujui', label: 'Tidak disetujui' }
  ];

  return (
    <tr>
      <td className="border border-black w-[26px] py-[3px] text-center">&nbsp;</td>
      {items.map(item => (
        <React.Fragment key={item.id}>
          <td className="border border-black px-2 py-[3px] w-[17.5%] text-[9.5px]">
            {item.label}
          </td>
          <td className="border border-black w-[6%] text-center font-bold text-[10.5px]">
            {status === item.id ? '✓' : ''}
          </td>
        </React.Fragment>
      ))}
    </tr>
  );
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
  const resolvedFoto = resolveDirectImageUrl(record.pegawaiFotoUrl);
  const normalizePersonToken = (val?: string) =>
    (val || '')
      .split(',')[0]
      .replace(/\./g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  const ksBaseToken = normalizePersonToken(profile.kepalaSekolah);
  const isKepalaPenandatangan =
    Boolean(ksBaseToken) &&
    normalizePersonToken(record.pejabatNama).includes(ksBaseToken);
  const isAtasanKepalaSekolah =
    Boolean(ksBaseToken) &&
    normalizePersonToken(record.atasanNama).includes(ksBaseToken);
  const showStampOnAtasan = record.tampilkanTtdStempel && isAtasanKepalaSekolah;
  const showStampOnPejabat =
    record.tampilkanTtdStempel && (isKepalaPenandatangan || !isAtasanKepalaSekolah);

  const showForm = sheetMode === 'formulir_bkn' || sheetMode === 'keduanya';
  const showSuratIzin = sheetMode === 'surat_izin_cuti' || sheetMode === 'keduanya';

  const jenisCutiMeta = CUTI_REGULATION_META[record.jenisCuti];
  const leaveYear =
    Number((record.tanggalMulai || record.tanggalSurat || '').slice(0, 4)) ||
    new Date().getFullYear();

  const unitKerjaLengkap =
    record.cabdinUnitKerja?.trim() ||
    `DINAS PENDIDIKAN - CABANG DINAS PENDIDIKAN WILAYAH SIDOARJO - UPT SATUAN PENDIDIKAN - KOTA ${(
      profile.kota || 'SURABAYA'
    ).toUpperCase()} - ${(profile.namaSekolah || 'SMAN 9 SURABAYA')
      .toUpperCase()
      .replace(/^SMA NEGERI\s+/i, 'SMAN ')}`;

  const pangkatMkgDisplay = `${
    record.pegawaiPangkatGol?.trim() || '-'
  } (MKG : ${record.pegawaiMasaKerjaTahun || 0} Tahun ${
    record.pegawaiMasaKerjaBulan || 0
  } Bulan)`;

  return (
    <div
      className="text-black leading-snug"
      style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
    >
      {/* SHEET 1: FORMULIR PERMINTAAN DAN PEMBERIAN CUTI (FORMAT BKD PROVINSI JAWA TIMUR) */}
      {showForm && (
        <div className={showSuratIzin ? 'print-page-break pb-3' : ''}>
          {/* Header Pemprov Jatim (Kiri) */}
          <div className="flex items-center gap-3 mb-2">
            <div className="w-11 h-12 shrink-0 flex items-center justify-center">
              <PemprovJatimLogo customUrl={profile.pemprovLogoUrl} className="w-10 h-12" />
            </div>
            <div className="leading-[1.18] text-black">
              <div className="text-[13px] font-bold uppercase tracking-normal">
                DINAS PENDIDIKAN
              </div>
              <div className="text-[13.5px] font-bold uppercase tracking-normal">
                PROVINSI JAWA TIMUR
              </div>
            </div>
          </div>

          {/* Tanggal Surat Kanan Atas */}
          <div className="text-right text-[10px] mb-1">
            {record.tempatSurat || profile.kota || 'Surabaya'},{' '}
            {formatTanggalIndoPanjang(record.tanggalSurat)}
          </div>

          {/* Blok Nomor / Sifat / Lampiran / Hal */}
          <table className="text-[10px] leading-[1.35] mb-2">
            <tbody>
              <tr>
                <td className="w-16 py-[1px]">Nomor</td>
                <td className="w-4 text-center">:</td>
                <td>{record.nomorSuratPermohonan || record.nomorSuratIzinCuti}</td>
              </tr>
              <tr>
                <td className="py-[1px]">Sifat</td>
                <td className="text-center">:</td>
                <td>{record.sifatSurat || 'Terbatas'}</td>
              </tr>
              <tr>
                <td className="py-[1px]">Lampiran</td>
                <td className="text-center">:</td>
                <td>{record.lampiranSurat || '-'}</td>
              </tr>
              <tr>
                <td className="py-[1px]">Hal</td>
                <td className="text-center">:</td>
                <td>{record.halSurat || jenisCutiMeta.shortLabel}</td>
              </tr>
            </tbody>
          </table>

          {/* Tujuan Surat */}
          <div className="text-[10px] leading-[1.35] mb-2">
            <p>Kepada Yth.</p>
            <p className="mt-2.5">{record.kepadaYth}</p>
            <p>Di</p>
            <p className="pl-2.5">{record.diTujuan || 'Tempat'}</p>
          </div>

          {/* Judul Tengah Tebal */}
          <h2 className="text-center font-bold text-[11px] uppercase tracking-normal my-2">
            FORMULIR PERMINTAAN DAN PEMBERIAN CUTI
          </h2>

          {/* I. DATA PEGAWAI */}
          <table className="w-full border-collapse border border-black text-[9.5px] mb-1.5">
            <tbody>
              <tr>
                <td className="border border-black w-[26px] py-[2px] text-center font-bold">
                  I.
                </td>
                <td colSpan={4} className="border border-black px-2 py-[2px] font-bold uppercase">
                  DATA PEGAWAI
                </td>
              </tr>
              <tr>
                <td className="border border-black w-[26px] py-[2px] text-center">1.</td>
                <td className="border border-black px-2 py-[2px] w-[22%]">Nama Lengkap</td>
                <td className="border border-black w-[16px] text-center">:</td>
                <td className="border border-black px-2 py-[2px]">
                  {record.pegawaiNama || '-'}
                </td>
                <td
                  rowSpan={6}
                  className="border border-black w-[96px] p-1.5 text-center align-middle bg-white"
                >
                  {resolvedFoto ? (
                    <img
                      src={resolvedFoto}
                      alt={record.pegawaiNama || 'Foto Pegawai'}
                      className="w-[78px] h-[98px] object-cover object-top mx-auto"
                    />
                  ) : (
                    <div className="w-[76px] h-[96px] mx-auto border border-dashed border-slate-400 flex flex-col items-center justify-center text-[8px] text-slate-500 leading-tight px-1">
                      <span>Pas Foto</span>
                      <span>3 × 4</span>
                    </div>
                  )}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-[2px] text-center">2.</td>
                <td className="border border-black px-2 py-[2px]">Tempat / Tanggal Lahir</td>
                <td className="border border-black text-center">:</td>
                <td className="border border-black px-2 py-[2px]">
                  {record.pegawaiTempatTanggalLahir || '-'}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-[2px] text-center">3.</td>
                <td className="border border-black px-2 py-[2px]">NIP</td>
                <td className="border border-black text-center">:</td>
                <td className="border border-black px-2 py-[2px]">
                  {record.pegawaiNip || '-'}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-[2px] text-center">4.</td>
                <td className="border border-black px-2 py-[2px]">Pangkat / Gol. Terakhir</td>
                <td className="border border-black text-center">:</td>
                <td className="border border-black px-2 py-[2px]">{pangkatMkgDisplay}</td>
              </tr>
              <tr>
                <td className="border border-black py-[2px] text-center">5.</td>
                <td className="border border-black px-2 py-[2px]">Jabatan Terakhir</td>
                <td className="border border-black text-center">:</td>
                <td className="border border-black px-2 py-[2px]">
                  {record.pegawaiJabatan || '-'}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-[2px] text-center">6.</td>
                <td className="border border-black px-2 py-[2px]">Unit Kerja</td>
                <td className="border border-black text-center">:</td>
                <td className="border border-black px-2 py-[2px] leading-tight">
                  {unitKerjaLengkap}
                </td>
              </tr>
            </tbody>
          </table>

          {/* II. JENIS CUTI YANG DIAMBIL */}
          <table className="w-full border-collapse border border-black text-[9.5px] mb-1.5">
            <tbody>
              <tr>
                <td className="border border-black w-[26px] py-[2px] text-center font-bold">
                  II.
                </td>
                <td colSpan={5} className="border border-black px-2 py-[2px] font-bold uppercase">
                  JENIS CUTI YANG DIAMBIL
                </td>
              </tr>
              <tr>
                <td className="border border-black w-[26px] py-[2px] text-center">1.</td>
                <td className="border border-black px-2 py-[2px] w-[39%]">Cuti Tahunan</td>
                <td className="border border-black w-[6.5%] text-center font-bold text-[10.5px]">
                  {record.jenisCuti === 'cuti_tahunan' ? '✓' : ''}
                </td>
                <td className="border border-black w-[26px] py-[2px] text-center">4.</td>
                <td className="border border-black px-2 py-[2px] w-[37%]">Cuti Besar</td>
                <td className="border border-black w-[6.5%] text-center font-bold text-[10.5px]">
                  {record.jenisCuti === 'cuti_besar' ? '✓' : ''}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-[2px] text-center">2.</td>
                <td className="border border-black px-2 py-[2px]">Cuti Sakit</td>
                <td className="border border-black text-center font-bold text-[10.5px]">
                  {record.jenisCuti === 'cuti_sakit' ? '✓' : ''}
                </td>
                <td className="border border-black py-[2px] text-center">5.</td>
                <td className="border border-black px-2 py-[2px]">Cuti Melahirkan</td>
                <td className="border border-black text-center font-bold text-[10.5px]">
                  {record.jenisCuti === 'cuti_melahirkan' ? '✓' : ''}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-[2px] text-center">3.</td>
                <td className="border border-black px-2 py-[2px]">
                  Cuti Karena Alasan Penting
                </td>
                <td className="border border-black text-center font-bold text-[10.5px]">
                  {record.jenisCuti === 'cuti_alasan_penting' ? '✓' : ''}
                </td>
                <td className="border border-black py-[2px] text-center">6.</td>
                <td className="border border-black px-2 py-[2px]">
                  Cuti Diluar Tanggungan Negara
                </td>
                <td className="border border-black text-center font-bold text-[10.5px]">
                  {record.jenisCuti === 'cuti_diluar_tanggungan' ? '✓' : ''}
                </td>
              </tr>
            </tbody>
          </table>

          {/* III. ALASAN CUTI */}
          <table className="w-full border-collapse border border-black text-[9.5px] mb-1.5">
            <tbody>
              <tr>
                <td className="border border-black w-[26px] py-[2px] text-center font-bold">
                  III.
                </td>
                <td className="border border-black px-2 py-[2px] font-bold uppercase">
                  ALASAN CUTI
                </td>
              </tr>
              <tr>
                <td colSpan={2} className="border border-black px-2 py-[3px]">
                  <span>{record.alasanCuti || '-'}</span>
                  {record.dokumenPendukung ? (
                    <span className="text-[8.5px] text-slate-700 ml-2">
                      (Lampiran: {record.dokumenPendukung})
                    </span>
                  ) : null}
                </td>
              </tr>
            </tbody>
          </table>

          {/* IV. LAMANYA CUTI */}
          <table className="w-full border-collapse border border-black text-[9.5px] mb-1.5">
            <tbody>
              <tr>
                <td className="border border-black w-[26px] py-[2px] text-center font-bold">
                  IV.
                </td>
                <td colSpan={2} className="border border-black px-2 py-[2px] font-bold uppercase">
                  LAMANYA CUTI
                </td>
              </tr>
              <tr>
                <td colSpan={2} className="border border-black px-2 py-[3px] w-[20%]">
                  Selama : {record.lamaCutiHari}{' '}
                  {record.satuanLamaCuti === 'bulan' ? 'Bulan' : 'Hari'}
                </td>
                <td className="border border-black px-2 py-[3px]">
                  Mulai Tanggal : {formatTanggalIndoPanjang(record.tanggalMulai)} s/d{' '}
                  {formatTanggalIndoPanjang(record.tanggalSelesai)}
                </td>
              </tr>
            </tbody>
          </table>

          {/* V. CATATAN CUTI - TAHUN YYYY */}
          <table className="w-full border-collapse border border-black text-[9.5px] mb-1.5">
            <tbody>
              <tr>
                <td className="border border-black w-[26px] py-[2px] text-center font-bold">
                  V.
                </td>
                <td colSpan={6} className="border border-black px-2 py-[2px] font-bold uppercase">
                  CATATAN CUTI - TAHUN {leaveYear}
                </td>
              </tr>
              <tr>
                <td className="border border-black w-[26px] py-[2px] text-center">1.</td>
                <td colSpan={3} className="border border-black px-2 py-[2px] w-[45.5%]">
                  Cuti Tahunan
                </td>
                <td className="border border-black w-[26px] py-[2px] text-center">2.</td>
                <td className="border border-black px-2 py-[2px] w-[37%]">Cuti Sakit</td>
                <td className="border border-black w-[6.5%] text-center font-bold text-[10.5px]">
                  {record.jenisCuti === 'cuti_sakit' ? '✓' : ''}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-[2px] text-center">&nbsp;</td>
                <td className="border border-black px-2 py-[2px] w-[15%]">Tahun</td>
                <td className="border border-black px-2 py-[2px] w-[9%] text-center">Sisa</td>
                <td className="border border-black px-2 py-[2px] w-[21.5%] text-center">
                  Keterangan
                </td>
                <td className="border border-black py-[2px] text-center">3.</td>
                <td className="border border-black px-2 py-[2px]">
                  Cuti Karena Alasan Penting
                </td>
                <td className="border border-black text-center font-bold text-[10.5px]">
                  {record.jenisCuti === 'cuti_alasan_penting' ? '✓' : ''}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-[2px] text-center">&nbsp;</td>
                <td className="border border-black px-2 py-[2px]">{leaveYear - 2}</td>
                <td className="border border-black px-2 py-[2px] text-center">
                  {record.sisaN2}
                </td>
                <td className="border border-black px-2 py-[2px]">{record.ketN2}</td>
                <td className="border border-black py-[2px] text-center">4.</td>
                <td className="border border-black px-2 py-[2px]">Cuti Besar</td>
                <td className="border border-black text-center font-bold text-[10.5px]">
                  {record.jenisCuti === 'cuti_besar' ? '✓' : ''}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-[2px] text-center">&nbsp;</td>
                <td className="border border-black px-2 py-[2px]">{leaveYear - 1}</td>
                <td className="border border-black px-2 py-[2px] text-center">
                  {record.sisaN1}
                </td>
                <td className="border border-black px-2 py-[2px]">{record.ketN1}</td>
                <td className="border border-black py-[2px] text-center">5.</td>
                <td className="border border-black px-2 py-[2px]">Cuti Melahirkan</td>
                <td className="border border-black text-center font-bold text-[10.5px]">
                  {record.jenisCuti === 'cuti_melahirkan' ? '✓' : ''}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-[2px] text-center">&nbsp;</td>
                <td className="border border-black px-2 py-[2px]">{leaveYear}</td>
                <td className="border border-black px-2 py-[2px] text-center">
                  {record.sisaN}
                </td>
                <td className="border border-black px-2 py-[2px]">{record.ketN}</td>
                <td className="border border-black py-[2px] text-center">6.</td>
                <td className="border border-black px-2 py-[2px]">
                  Cuti Diluar Tanggungan Negara
                </td>
                <td className="border border-black text-center font-bold text-[10.5px]">
                  {record.jenisCuti === 'cuti_diluar_tanggungan' ? '✓' : ''}
                </td>
              </tr>
            </tbody>
          </table>

          {/* VI. ALAMAT SELAMA MENJALANKAN CUTI */}
          <table className="w-full border-collapse border border-black text-[9.5px] mb-1.5">
            <tbody>
              <tr>
                <td className="border border-black w-[26px] py-[2px] text-center font-bold">
                  VI.
                </td>
                <td colSpan={2} className="border border-black px-2 py-[2px] font-bold uppercase">
                  ALAMAT SELAMA MENJALANKAN CUTI
                </td>
              </tr>
              <tr>
                <td colSpan={2} className="border border-black px-2 py-1.5 w-[55%] align-top">
                  <div className="min-h-[30px]">{record.alamatSelamaCuti || '-'}</div>
                  <div className="mt-2">No. HP : {record.teleponSelamaCuti || '-'}</div>
                </td>
                <td className="border border-black px-2 py-1.5 w-[45%] text-center align-top">
                  <div>Yang Bersangkutan</div>
                  <div className="h-11" />
                  <div>{record.pegawaiNama || '...................'}</div>
                  <div className="text-[9px]">NIP. {record.pegawaiNip || '-'}</div>
                </td>
              </tr>
            </tbody>
          </table>

          {/* VII. Pertimbangan Atasan Langsung */}
          <table className="w-full border-collapse border border-black text-[9.5px] mb-1.5">
            <tbody>
              <tr>
                <td className="border border-black w-[26px] py-[2px] text-center font-bold">
                  VII.
                </td>
                <td colSpan={8} className="border border-black px-2 py-[2px] font-bold">
                  Pertimbangan Atasan Langsung
                </td>
              </tr>
              {renderBkdDecisionRow(record.pertimbanganAtasan)}
              <tr>
                <td colSpan={9} className="border border-black px-2 py-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-[55%] text-[9.5px]">
                      <div>Alasan ditangguhkan/tidak disetujui :</div>
                      {record.catatanAtasan && (
                        <p className="mt-1 text-slate-800">{record.catatanAtasan}</p>
                      )}
                    </div>
                    <div className="w-[45%] text-center relative select-none">
                      <div className="font-bold text-[9.5px]">
                        {record.atasanJabatan || 'Atasan Langsung'}
                      </div>
                      <div className="relative h-12 flex items-center justify-center">
                        {showStampOnAtasan && (
                          <>
                            <div
                              className="pointer-events-none select-none opacity-85 mix-blend-multiply"
                              style={{
                                position: 'absolute',
                                left: '14%',
                                top: '-14px',
                                transform: 'rotate(-8deg)',
                                zIndex: 1
                              }}
                            >
                              {resolvedStempel ? (
                                <img
                                  src={resolvedStempel}
                                  alt="Stempel Sekolah"
                                  className="w-20 h-20 object-contain"
                                />
                              ) : (
                                <SchoolStampSvg
                                  schoolName={profile.namaSekolah}
                                  className="w-20 h-20"
                                />
                              )}
                            </div>
                            <div className="relative z-10 mix-blend-multiply">
                              {resolvedTtd ? (
                                <img
                                  src={resolvedTtd}
                                  alt="TTD Atasan"
                                  className="h-11 object-contain mx-auto"
                                />
                              ) : (
                                <KepalaSekolahSignatureSvg className="w-28 h-11 mx-auto" />
                              )}
                            </div>
                          </>
                        )}
                      </div>
                      <div className="relative z-10">{record.atasanNama || '...................'}</div>
                      <div className="text-[9px] relative z-10">
                        NIP. {record.atasanNip || '-'}
                      </div>
                    </div>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          {/* VIII. Pertimbangan Pejabat Yang Berwenang Memberikan Cuti */}
          <table className="w-full border-collapse border border-black text-[9.5px]">
            <tbody>
              <tr>
                <td className="border border-black w-[26px] py-[2px] text-center font-bold">
                  VIII.
                </td>
                <td colSpan={8} className="border border-black px-2 py-[2px] font-bold">
                  Pertimbangan Pejabat Yang Berwenang Memberikan Cuti
                </td>
              </tr>
              {renderBkdDecisionRow(record.keputusanPejabat)}
              <tr>
                <td colSpan={9} className="border border-black px-2 py-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-[55%] text-[9.5px]">
                      <div>Alasan ditangguhkan/tidak disetujui :</div>
                      {record.catatanPejabat && (
                        <p className="mt-1 text-slate-800">{record.catatanPejabat}</p>
                      )}
                    </div>
                    <div className="w-[45%] text-center relative select-none">
                      <div className="font-bold text-[9.5px]">
                        {record.pejabatJabatan || 'Pejabat Yang Berwenang'}
                      </div>
                      <div className="relative h-12 flex items-center justify-center">
                        {showStampOnPejabat && (
                          <>
                            <div
                              className="pointer-events-none select-none opacity-85 mix-blend-multiply"
                              style={{
                                position: 'absolute',
                                left: '14%',
                                top: '-14px',
                                transform: 'rotate(-8deg)',
                                zIndex: 1
                              }}
                            >
                              {resolvedStempel ? (
                                <img
                                  src={resolvedStempel}
                                  alt="Stempel Sekolah"
                                  className="w-20 h-20 object-contain"
                                />
                              ) : (
                                <SchoolStampSvg
                                  schoolName={profile.namaSekolah}
                                  className="w-20 h-20"
                                />
                              )}
                            </div>
                            <div className="relative z-10 mix-blend-multiply">
                              {resolvedTtd ? (
                                <img
                                  src={resolvedTtd}
                                  alt="TTD Pejabat"
                                  className="h-11 object-contain mx-auto"
                                />
                              ) : (
                                <KepalaSekolahSignatureSvg className="w-28 h-11 mx-auto" />
                              )}
                            </div>
                          </>
                        )}
                      </div>
                      <div className="relative z-10">
                        {record.pejabatNama || '...................'}
                      </div>
                      <div className="text-[9px] relative z-10">
                        NIP. {record.pejabatNip || '-'}
                      </div>
                    </div>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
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
                <td className="py-1 align-top text-justify">
                  <p>{dik.isi}</p>
                  {idx === 0 &&
                    sk.presetId === 'sk_individu_kontrak' &&
                    sk.skIndividuDetail && (
                      <div className="mt-1.5 mb-1 pl-2 py-1.5 pr-2 border-l-2 border-black bg-slate-50/60 print:bg-transparent">
                        <table className="w-full text-[10.5px] leading-snug border-collapse">
                          <tbody>
                            <tr>
                              <td className="w-40 py-0.5 align-top">Nama Lengkap</td>
                              <td className="w-3 py-0.5 align-top">:</td>
                              <td className="py-0.5 align-top font-bold uppercase">
                                {sk.skIndividuDetail.pegawaiNama || '-'}
                              </td>
                            </tr>
                            {sk.skIndividuDetail.pegawaiNip && (
                              <tr>
                                <td className="py-0.5 align-top">NIP / NUPTK / NIK</td>
                                <td className="py-0.5 align-top">:</td>
                                <td className="py-0.5 align-top font-mono">
                                  {sk.skIndividuDetail.pegawaiNip}
                                </td>
                              </tr>
                            )}
                            <tr>
                              <td className="py-0.5 align-top">Tempat / Tgl. Lahir</td>
                              <td className="py-0.5 align-top">:</td>
                              <td className="py-0.5 align-top">
                                {sk.skIndividuDetail.pegawaiTempatTanggalLahir || '-'}
                              </td>
                            </tr>
                            <tr>
                              <td className="py-0.5 align-top">Jenis Kelamin</td>
                              <td className="py-0.5 align-top">:</td>
                              <td className="py-0.5 align-top">
                                {sk.skIndividuDetail.pegawaiJenisKelamin || '-'}
                              </td>
                            </tr>
                            {sk.skIndividuDetail.pegawaiPendidikan && (
                              <tr>
                                <td className="py-0.5 align-top">Pendidikan Terakhir</td>
                                <td className="py-0.5 align-top">:</td>
                                <td className="py-0.5 align-top">
                                  {sk.skIndividuDetail.pegawaiPendidikan}
                                </td>
                              </tr>
                            )}
                            <tr>
                              <td className="py-0.5 align-top">Jabatan / Penugasan</td>
                              <td className="py-0.5 align-top">:</td>
                              <td className="py-0.5 align-top font-semibold">
                                {sk.skIndividuDetail.pegawaiJabatan || '-'}
                              </td>
                            </tr>
                            <tr>
                              <td className="py-0.5 align-top">Unit Kerja</td>
                              <td className="py-0.5 align-top">:</td>
                              <td className="py-0.5 align-top">
                                {sk.skIndividuDetail.unitTugas || profile.namaSekolah}
                              </td>
                            </tr>
                            <tr>
                              <td className="py-0.5 align-top">Alamat Tempat Tinggal</td>
                              <td className="py-0.5 align-top">:</td>
                              <td className="py-0.5 align-top">
                                {sk.skIndividuDetail.pegawaiAlamat || '-'}
                              </td>
                            </tr>
                            <tr>
                              <td className="py-0.5 align-top">Masa Berlaku Perpanjangan</td>
                              <td className="py-0.5 align-top">:</td>
                              <td className="py-0.5 align-top font-semibold">
                                {formatTanggalIndoPanjang(sk.skIndividuDetail.masaMulaiBaru)} s.d.{' '}
                                {formatTanggalIndoPanjang(sk.skIndividuDetail.masaSelesaiBaru)} (TA{' '}
                                {sk.skIndividuDetail.tahunAnggaranBaru})
                              </td>
                            </tr>
                            <tr>
                              <td className="py-0.5 align-top">Hasil Evaluasi Kinerja</td>
                              <td className="py-0.5 align-top">:</td>
                              <td className="py-0.5 align-top font-semibold">
                                {sk.skIndividuDetail.predikatEvaluasi || '-'}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    )}
                </td>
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
