import React from 'react';
import { SchoolProfile, SkpDocumentRecord, SkpRhkItem } from '../types';
import {
  formatTanggalIndoId,
  getPanduanPerilakuBerakhlak
} from '../utils/skpPresets';
import { resolveDirectImageUrl } from './ExamCardBarcode';

interface SkpOfficialFormsPrintProps {
  profile: SchoolProfile;
  skp: SkpDocumentRecord;
  showRencanaSkp: boolean;
  showEvaluasiKinerja: boolean;
  showDokumenEvaluasi: boolean;
  tampilkanTtdStempel: boolean;
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
}

const IdentityMatrixTable: React.FC<{ skp: SkpDocumentRecord }> = ({ skp }) => (
  <table className="w-full border-collapse border border-black text-[10.5px]">
    <thead>
      <tr className="bg-slate-100 font-bold">
        <th className="border border-black px-1.5 py-1 text-center w-7">NO</th>
        <th colSpan={2} className="border border-black px-2 py-1 text-left w-1/2">
          PEGAWAI YANG DINILAI
        </th>
        <th className="border border-black px-1.5 py-1 text-center w-7">NO</th>
        <th colSpan={2} className="border border-black px-2 py-1 text-left w-1/2">
          PEJABAT PENILAI KINERJA
        </th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td className="border border-black px-1.5 py-1 text-center">1</td>
        <td className="border border-black px-2 py-1 w-28 font-semibold">NAMA</td>
        <td className="border border-black px-2 py-1 font-bold">{skp.pegawaiNama}</td>
        <td className="border border-black px-1.5 py-1 text-center">1</td>
        <td className="border border-black px-2 py-1 w-28 font-semibold">NAMA</td>
        <td className="border border-black px-2 py-1 font-bold">{skp.penilaiNama}</td>
      </tr>
      <tr>
        <td className="border border-black px-1.5 py-1 text-center">2</td>
        <td className="border border-black px-2 py-1 font-semibold">NIP</td>
        <td className="border border-black px-2 py-1 font-mono tabular-nums">
          {skp.pegawaiNip || '-'}
        </td>
        <td className="border border-black px-1.5 py-1 text-center">2</td>
        <td className="border border-black px-2 py-1 font-semibold">NIP</td>
        <td className="border border-black px-2 py-1 font-mono tabular-nums">
          {skp.penilaiNip || '-'}
        </td>
      </tr>
      <tr>
        <td className="border border-black px-1.5 py-1 text-center">3</td>
        <td className="border border-black px-2 py-1 font-semibold">PANGKAT/GOL. RUANG</td>
        <td className="border border-black px-2 py-1">{skp.pegawaiPangkatGol || '-'}</td>
        <td className="border border-black px-1.5 py-1 text-center">3</td>
        <td className="border border-black px-2 py-1 font-semibold">PANGKAT/GOL. RUANG</td>
        <td className="border border-black px-2 py-1">{skp.penilaiPangkatGol || '-'}</td>
      </tr>
      <tr>
        <td className="border border-black px-1.5 py-1 text-center">4</td>
        <td className="border border-black px-2 py-1 font-semibold">JABATAN</td>
        <td className="border border-black px-2 py-1">{skp.pegawaiJabatan}</td>
        <td className="border border-black px-1.5 py-1 text-center">4</td>
        <td className="border border-black px-2 py-1 font-semibold">JABATAN</td>
        <td className="border border-black px-2 py-1">{skp.penilaiJabatan}</td>
      </tr>
      <tr>
        <td className="border border-black px-1.5 py-1 text-center">5</td>
        <td className="border border-black px-2 py-1 font-semibold">UNIT KERJA</td>
        <td className="border border-black px-2 py-1">{skp.pegawaiUnitKerja}</td>
        <td className="border border-black px-1.5 py-1 text-center">5</td>
        <td className="border border-black px-2 py-1 font-semibold">UNIT KERJA</td>
        <td className="border border-black px-2 py-1">{skp.penilaiUnitKerja}</td>
      </tr>
    </tbody>
  </table>
);

const renderRhkRows = (
  list: SkpRhkItem[],
  mode: 'rencana' | 'evaluasi',
  emptyColSpan: number
) => {
  if (list.length === 0) {
    return (
      <tr>
        <td colSpan={emptyColSpan} className="border border-black px-2 py-1.5 text-center italic text-slate-600">
          - Tidak ada rencana hasil kerja pada kategori ini -
        </td>
      </tr>
    );
  }

  return list.map((rhk, idx) => {
    const rows = rhk.indikatorList.length > 0 ? rhk.indikatorList : [null];
    return rows.map((ind, iIdx) => (
      <tr key={`${mode}-${rhk.id}-${iIdx}`}>
        {iIdx === 0 && (
          <>
            <td
              rowSpan={rows.length}
              className="border border-black px-1.5 py-1.5 text-center align-top font-mono tabular-nums"
            >
              {idx + 1}
            </td>
            <td
              rowSpan={rows.length}
              className="border border-black px-2 py-1.5 align-top"
            >
              {rhk.rhkAtasan}
            </td>
            <td
              rowSpan={rows.length}
              className="border border-black px-2 py-1.5 align-top font-semibold"
            >
              {rhk.rencanaHasilKerja}
            </td>
          </>
        )}
        <td className="border border-black px-1.5 py-1.5 align-top">
          {ind ? ind.aspek : '-'}
        </td>
        <td className="border border-black px-2 py-1.5 align-top">
          {ind ? ind.indikator : '-'}
        </td>
        <td className="border border-black px-1.5 py-1.5 align-top font-mono tabular-nums">
          {ind ? ind.target : '-'}
        </td>

        {mode === 'evaluasi' && (
          <>
            <td className="border border-black px-2 py-1.5 align-top">
              {ind ? (
                <div className="font-semibold font-mono tabular-nums">
                  {ind.realisasi} ({ind.capaianPersen}%)
                </div>
              ) : (
                '-'
              )}
              {iIdx === 0 && rhk.buktiDukungList.length > 0 && (
                <div className="mt-1 pt-1 border-t border-slate-300 text-[9.5px] space-y-0.5">
                  <div className="font-bold">Berdasarkan Bukti Dukung:</div>
                  {rhk.buktiDukungList.map((b, bi) => (
                    <div key={b.id}>
                      {bi + 1}. {b.judul}
                      {b.nomorDokumen ? ` (${b.nomorDokumen})` : ''}
                    </div>
                  ))}
                </div>
              )}
            </td>
            <td className="border border-black px-2 py-1.5 align-top">
              {ind?.umpanBalik?.trim()
                ? ind.umpanBalik
                : '👍 Sesuai ekspektasi, bukti dukung lengkap dan terverifikasi.'}
            </td>
          </>
        )}
      </tr>
    ));
  });
};

export const SkpOfficialFormsPrint: React.FC<SkpOfficialFormsPrintProps> = ({
  profile,
  skp,
  showRencanaSkp,
  showEvaluasiKinerja,
  showDokumenEvaluasi,
  tampilkanTtdStempel,
  fallbackTtdKsUrl,
  fallbackStempelUrl
}) => {
  const utamaList = skp.rhkList.filter(r => r.jenis === 'Utama');
  const tambahanList = skp.rhkList.filter(r => r.jenis === 'Tambahan');
  const jenisJabatan =
    skp.jenisJabatan ||
    (skp.pegawaiSourceType === 'tendik'
      ? 'Jabatan Pelaksana'
      : 'Jabatan Fungsional');
  const kota = profile.kota || 'Surabaya';
  const tglPenetapan = formatTanggalIndoId(
    skp.tanggalPenetapanSkp,
    `5 Januari ${skp.tahun}`
  );
  const tglEvaluasi = formatTanggalIndoId(
    skp.tanggalEvaluasiSkp,
    `31 Desember ${skp.tahun}`
  );
  const capaianOrganisasi = skp.capaianKinerjaOrganisasi || 'Baik';

  const ttdKsSrc = resolveDirectImageUrl(fallbackTtdKsUrl || '');
  const stempelSrc = resolveDirectImageUrl(fallbackStempelUrl || '');

  const renderPejabatSignatureGraphic = () => (
    <div className="h-16 relative flex items-center justify-center">
      {tampilkanTtdStempel && stempelSrc && (
        <img
          src={stempelSrc}
          alt="Stempel Sekolah"
          className="h-16 w-auto object-contain opacity-80 -ml-10"
        />
      )}
      {tampilkanTtdStempel && ttdKsSrc && (
        <img
          src={ttdKsSrc}
          alt="TTD Kepala Sekolah"
          className="h-14 w-auto object-contain"
        />
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* FORM 1: SASARAN KINERJA PEGAWAI (PERENCANAAN / KONTRAK KINERJA) */}
      {showRencanaSkp && (
        <div
          className={`print-container bg-white border border-slate-200 rounded-lg p-6 md:p-8 text-black text-[10.5px] leading-snug space-y-3 ${
            showEvaluasiKinerja || showDokumenEvaluasi ? 'print-page-break' : ''
          }`}
        >
          <div className="text-center space-y-0.5 pb-1">
            <div className="text-xs font-extrabold uppercase tracking-wide">
              SASARAN KINERJA PEGAWAI
            </div>
            <div className="text-[11px] font-bold uppercase">
              PENDEKATAN HASIL KERJA {skp.pendekatan.toUpperCase()} — BAGI {jenisJabatan.toUpperCase()}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-bold uppercase border-b border-black pb-1">
            <span>PEMERINTAH PROVINSI JAWA TIMUR · {skp.pegawaiUnitKerja}</span>
            <span>PERIODE PENILAIAN: {skp.periode.toUpperCase()}</span>
          </div>

          <IdentityMatrixTable skp={skp} />

          {/* HASIL KERJA (KONTRAK SKP - 6 KOLOM BAKU) */}
          <table className="w-full border-collapse border border-black text-[10px]">
            <thead>
              <tr className="bg-slate-100 font-bold text-left">
                <th colSpan={6} className="border border-black px-2 py-1 uppercase">
                  HASIL KERJA
                </th>
              </tr>
              <tr className="bg-slate-100 font-bold text-center">
                <th className="border border-black px-1.5 py-1.5 w-7">NO</th>
                <th className="border border-black px-2 py-1.5 w-1/4">
                  RENCANA HASIL KERJA PIMPINAN YANG DIINTERVENSI
                </th>
                <th className="border border-black px-2 py-1.5 w-1/4">
                  RENCANA HASIL KERJA
                </th>
                <th className="border border-black px-1.5 py-1.5 w-16">ASPEK</th>
                <th className="border border-black px-2 py-1.5">
                  INDIKATOR KINERJA INDIVIDU
                </th>
                <th className="border border-black px-1.5 py-1.5 w-24">TARGET</th>
              </tr>
              <tr className="bg-slate-50 font-bold text-center text-[9.5px]">
                <th className="border border-black px-1 py-0.5">(1)</th>
                <th className="border border-black px-1 py-0.5">(2)</th>
                <th className="border border-black px-1 py-0.5">(3)</th>
                <th className="border border-black px-1 py-0.5">(4)</th>
                <th className="border border-black px-1 py-0.5">(5)</th>
                <th className="border border-black px-1 py-0.5">(6)</th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-slate-50 font-bold">
                <td colSpan={6} className="border border-black px-2 py-1 uppercase">
                  A. UTAMA
                </td>
              </tr>
              {renderRhkRows(utamaList, 'rencana', 6)}
              <tr className="bg-slate-50 font-bold">
                <td colSpan={6} className="border border-black px-2 py-1 uppercase">
                  B. TAMBAHAN
                </td>
              </tr>
              {renderRhkRows(tambahanList, 'rencana', 6)}
            </tbody>
          </table>

          {/* PERILAKU KERJA (KONTRAK SKP - 3 KOLOM BAKU + PANDUAN PERILAKU) */}
          <table className="w-full border-collapse border border-black text-[10px]">
            <thead>
              <tr className="bg-slate-100 font-bold text-left">
                <th colSpan={3} className="border border-black px-2 py-1 uppercase">
                  PERILAKU KERJA
                </th>
              </tr>
              <tr className="bg-slate-100 font-bold">
                <th className="border border-black px-1.5 py-1 text-center w-7">NO</th>
                <th className="border border-black px-2 py-1 text-left w-1/2">
                  PERILAKU KERJA BERAKHLAK
                </th>
                <th className="border border-black px-2 py-1 text-left w-1/2">
                  EKSPEKTASI KHUSUS PIMPINAN
                </th>
              </tr>
            </thead>
            <tbody>
              {skp.perilakuList.map((p, idx) => {
                const panduan = getPanduanPerilakuBerakhlak(p.aspek);
                return (
                  <tr key={`rencana-p-${p.aspek}`}>
                    <td className="border border-black px-1.5 py-1 text-center align-top font-mono">
                      {idx + 1}
                    </td>
                    <td className="border border-black px-2 py-1 align-top">
                      <div className="font-bold">{p.aspek}</div>
                      {panduan.length > 0 && (
                        <ul className="mt-0.5 space-y-0.5 text-[9.5px] text-slate-800">
                          {panduan.map((bullet, bi) => (
                            <li key={bi}>- {bullet}</li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="border border-black px-2 py-1 align-top">
                      {p.ekspektasiKhusus}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* TANDA TANGAN RENCANA SKP */}
          <div className="grid grid-cols-2 gap-8 pt-4 text-[10.5px] print-card-avoid">
            <div className="text-center space-y-0.5">
              <div>&nbsp;</div>
              <div>Pegawai yang Dinilai,</div>
              <div className="h-16" />
              <div className="font-bold underline">{skp.pegawaiNama}</div>
              <div className="font-mono tabular-nums">
                NIP. {skp.pegawaiNip || '-'}
              </div>
            </div>

            <div className="text-center space-y-0.5 relative">
              <div>
                {kota}, {tglPenetapan}
              </div>
              <div>Pejabat Penilai Kinerja,</div>
              {renderPejabatSignatureGraphic()}
              <div className="font-bold underline">{skp.penilaiNama}</div>
              <div className="font-mono tabular-nums">
                NIP. {skp.penilaiNip || '-'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FORM 2: EVALUASI KINERJA PEGAWAI (LAMPIRAN PERMENPANRB NO. 6/2022) */}
      {showEvaluasiKinerja && (
        <div
          className={`print-container bg-white border border-slate-200 rounded-lg p-6 md:p-8 text-black text-[10.5px] leading-snug space-y-3 ${
            showDokumenEvaluasi ? 'print-page-break' : ''
          }`}
        >
          <div className="text-center space-y-0.5 pb-1">
            <div className="text-xs font-extrabold uppercase tracking-wide">
              EVALUASI KINERJA PEGAWAI
            </div>
            <div className="text-[11px] font-bold uppercase">
              PENDEKATAN HASIL KERJA {skp.pendekatan.toUpperCase()} — BAGI {jenisJabatan.toUpperCase()}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-bold uppercase border-b border-black pb-1">
            <span>PEMERINTAH PROVINSI JAWA TIMUR · {skp.pegawaiUnitKerja}</span>
            <span>PERIODE PENILAIAN: {skp.periode.toUpperCase()}</span>
          </div>

          <IdentityMatrixTable skp={skp} />

          {/* CAPAIAN KINERJA ORGANISASI */}
          <table className="w-full border-collapse border border-black text-[10.5px]">
            <tbody>
              <tr className="bg-slate-50 font-bold">
                <td className="border border-black px-2 py-1.5 w-60 uppercase">
                  CAPAIAN KINERJA ORGANISASI
                </td>
                <td className="border border-black px-2 py-1.5 uppercase">
                  {capaianOrganisasi}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 font-semibold">
                  POLA DISTRIBUSI
                </td>
                <td className="border border-black px-2 py-1 text-[10px]">
                  Mengikuti kurva distribusi capaian kinerja organisasi predikat{' '}
                  <strong>{capaianOrganisasi.toUpperCase()}</strong> (PermenPANRB No. 6 Tahun 2022).
                </td>
              </tr>
            </tbody>
          </table>

          {/* HASIL KERJA (EVALUASI KINERJA - 8 KOLOM BAKU) */}
          <table className="w-full border-collapse border border-black text-[9.8px]">
            <thead>
              <tr className="bg-slate-100 font-bold text-left">
                <th colSpan={8} className="border border-black px-2 py-1 uppercase">
                  HASIL KERJA
                </th>
              </tr>
              <tr className="bg-slate-100 font-bold text-center">
                <th className="border border-black px-1 py-1.5 w-6">NO</th>
                <th className="border border-black px-1.5 py-1.5 w-[16%]">
                  RENCANA HASIL KERJA PIMPINAN YANG DIINTERVENSI
                </th>
                <th className="border border-black px-1.5 py-1.5 w-[17%]">
                  RENCANA HASIL KERJA
                </th>
                <th className="border border-black px-1 py-1.5 w-14">ASPEK</th>
                <th className="border border-black px-1.5 py-1.5 w-[18%]">
                  INDIKATOR KINERJA INDIVIDU
                </th>
                <th className="border border-black px-1 py-1.5 w-16">TARGET</th>
                <th className="border border-black px-1.5 py-1.5 w-[20%]">
                  REALISASI BERDASARKAN BUKTI DUKUNG
                </th>
                <th className="border border-black px-1.5 py-1.5 w-[16%]">
                  UMPAN BALIK BERKELANJUTAN BERDASARKAN BUKTI DUKUNG
                </th>
              </tr>
              <tr className="bg-slate-50 font-bold text-center text-[9px]">
                <th className="border border-black px-1 py-0.5">(1)</th>
                <th className="border border-black px-1 py-0.5">(2)</th>
                <th className="border border-black px-1 py-0.5">(3)</th>
                <th className="border border-black px-1 py-0.5">(4)</th>
                <th className="border border-black px-1 py-0.5">(5)</th>
                <th className="border border-black px-1 py-0.5">(6)</th>
                <th className="border border-black px-1 py-0.5">(7)</th>
                <th className="border border-black px-1 py-0.5">(8)</th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-slate-50 font-bold">
                <td colSpan={8} className="border border-black px-2 py-1 uppercase">
                  A. UTAMA
                </td>
              </tr>
              {renderRhkRows(utamaList, 'evaluasi', 8)}
              <tr className="bg-slate-50 font-bold">
                <td colSpan={8} className="border border-black px-2 py-1 uppercase">
                  B. TAMBAHAN
                </td>
              </tr>
              {renderRhkRows(tambahanList, 'evaluasi', 8)}
              <tr className="bg-slate-100 font-bold">
                <td colSpan={6} className="border border-black px-2 py-1.5 uppercase">
                  RATING HASIL KERJA
                </td>
                <td colSpan={2} className="border border-black px-2 py-1.5 uppercase font-extrabold">
                  {skp.ratingHasilKerja}
                </td>
              </tr>
            </tbody>
          </table>

          {/* PERILAKU KERJA (EVALUASI KINERJA - 4 KOLOM BAKU) */}
          <table className="w-full border-collapse border border-black text-[9.8px]">
            <thead>
              <tr className="bg-slate-100 font-bold text-left">
                <th colSpan={4} className="border border-black px-2 py-1 uppercase">
                  PERILAKU KERJA
                </th>
              </tr>
              <tr className="bg-slate-100 font-bold">
                <th className="border border-black px-1 py-1 text-center w-6">NO</th>
                <th className="border border-black px-2 py-1 text-left w-[36%]">
                  PERILAKU KERJA BERAKHLAK
                </th>
                <th className="border border-black px-2 py-1 text-left w-[32%]">
                  EKSPEKTASI KHUSUS PIMPINAN
                </th>
                <th className="border border-black px-2 py-1 text-left w-[32%]">
                  UMPAN BALIK BERKELANJUTAN BERDASARKAN BUKTI DUKUNG
                </th>
              </tr>
            </thead>
            <tbody>
              {skp.perilakuList.map((p, idx) => {
                const panduan = getPanduanPerilakuBerakhlak(p.aspek);
                return (
                  <tr key={`eval-p-${p.aspek}`}>
                    <td className="border border-black px-1 py-1 text-center align-top font-mono">
                      {idx + 1}
                    </td>
                    <td className="border border-black px-2 py-1 align-top">
                      <div className="font-bold">{p.aspek}</div>
                      {panduan.length > 0 && (
                        <ul className="mt-0.5 space-y-0.5 text-[9.2px] text-slate-800">
                          {panduan.map((bullet, bi) => (
                            <li key={bi}>- {bullet}</li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="border border-black px-2 py-1 align-top">
                      {p.ekspektasiKhusus}
                    </td>
                    <td className="border border-black px-2 py-1 align-top">
                      {p.umpanBalik}
                    </td>
                  </tr>
                );
              })}
              <tr className="bg-slate-50 font-bold">
                <td colSpan={3} className="border border-black px-2 py-1.5 uppercase">
                  RATING PERILAKU KERJA
                </td>
                <td className="border border-black px-2 py-1.5 uppercase font-extrabold">
                  {skp.ratingPerilaku}
                </td>
              </tr>
              <tr className="bg-slate-100 font-extrabold text-[11px]">
                <td colSpan={3} className="border border-black px-2 py-2 uppercase">
                  PREDIKAT KINERJA PEGAWAI
                </td>
                <td className="border border-black px-2 py-2 uppercase">
                  {skp.predikatKinerja}
                </td>
              </tr>
            </tbody>
          </table>

          {/* TANDA TANGAN EVALUASI KINERJA (PEJABAT PENILAI) */}
          <div className="grid grid-cols-2 gap-8 pt-4 text-[10.5px] print-card-avoid">
            <div />
            <div className="text-center space-y-0.5 relative">
              <div>
                {kota}, {tglEvaluasi}
              </div>
              <div>Pejabat Penilai Kinerja,</div>
              {renderPejabatSignatureGraphic()}
              <div className="font-bold underline">{skp.penilaiNama}</div>
              <div className="font-mono tabular-nums">
                NIP. {skp.penilaiNip || '-'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FORM 3: DOKUMEN EVALUASI KINERJA PEGAWAI (DEKP) */}
      {showDokumenEvaluasi && (
        <div className="print-container bg-white border border-slate-200 rounded-lg p-6 md:p-8 text-black text-[10.5px] leading-snug space-y-4">
          <div className="text-center space-y-1 border-b-2 border-black pb-2">
            <div className="text-xs font-extrabold uppercase tracking-wide">
              DOKUMEN EVALUASI KINERJA PEGAWAI
            </div>
            <div className="text-[11px] font-bold uppercase">
              PERIODE : {skp.periode.toUpperCase()}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between text-[10.5px] font-bold uppercase">
            <span>PEMERINTAH PROVINSI JAWA TIMUR · DINAS PENDIDIKAN</span>
            <span>PERIODE PENILAIAN: {skp.periode.toUpperCase()}</span>
          </div>

          <table className="w-full border-collapse border border-black text-[10.5px]">
            <tbody>
              {/* 1. PEGAWAI YANG DINILAI */}
              <tr className="bg-slate-100 font-bold">
                <td className="border border-black px-2 py-1 text-center w-8">1.</td>
                <td colSpan={2} className="border border-black px-2 py-1 uppercase">
                  PEGAWAI YANG DINILAI
                </td>
              </tr>
              <tr>
                <td rowSpan={5} className="border border-black" />
                <td className="border border-black px-2 py-1 w-48 font-semibold">NAMA</td>
                <td className="border border-black px-2 py-1 font-bold">{skp.pegawaiNama}</td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 font-semibold">NIP</td>
                <td className="border border-black px-2 py-1 font-mono tabular-nums">{skp.pegawaiNip || '-'}</td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 font-semibold">PANGKAT / GOL. RUANG</td>
                <td className="border border-black px-2 py-1">{skp.pegawaiPangkatGol || '-'}</td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 font-semibold">JABATAN</td>
                <td className="border border-black px-2 py-1">{skp.pegawaiJabatan}</td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 font-semibold">UNIT KERJA</td>
                <td className="border border-black px-2 py-1">{skp.pegawaiUnitKerja}</td>
              </tr>

              {/* 2. PEJABAT PENILAI KINERJA */}
              <tr className="bg-slate-100 font-bold">
                <td className="border border-black px-2 py-1 text-center">2.</td>
                <td colSpan={2} className="border border-black px-2 py-1 uppercase">
                  PEJABAT PENILAI KINERJA
                </td>
              </tr>
              <tr>
                <td rowSpan={5} className="border border-black" />
                <td className="border border-black px-2 py-1 font-semibold">NAMA</td>
                <td className="border border-black px-2 py-1 font-bold">{skp.penilaiNama}</td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 font-semibold">NIP</td>
                <td className="border border-black px-2 py-1 font-mono tabular-nums">{skp.penilaiNip || '-'}</td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 font-semibold">PANGKAT / GOL. RUANG</td>
                <td className="border border-black px-2 py-1">{skp.penilaiPangkatGol || '-'}</td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 font-semibold">JABATAN</td>
                <td className="border border-black px-2 py-1">{skp.penilaiJabatan}</td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 font-semibold">UNIT KERJA</td>
                <td className="border border-black px-2 py-1">{skp.penilaiUnitKerja}</td>
              </tr>

              {/* 3. ATASAN PEJABAT PENILAI KINERJA */}
              <tr className="bg-slate-100 font-bold">
                <td className="border border-black px-2 py-1 text-center">3.</td>
                <td colSpan={2} className="border border-black px-2 py-1 uppercase">
                  ATASAN PEJABAT PENILAI KINERJA
                </td>
              </tr>
              <tr>
                <td rowSpan={5} className="border border-black" />
                <td className="border border-black px-2 py-1 font-semibold">NAMA</td>
                <td className="border border-black px-2 py-1 font-bold">
                  {skp.atasanPenilaiNama || 'Kepala Cabang Dinas Pendidikan Wil. Sidoarjo-Surabaya'}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 font-semibold">NIP</td>
                <td className="border border-black px-2 py-1 font-mono tabular-nums">
                  {skp.atasanPenilaiNip || '-'}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 font-semibold">PANGKAT / GOL. RUANG</td>
                <td className="border border-black px-2 py-1">
                  {skp.atasanPenilaiPangkatGol || 'Pembina Utama Muda / IV-c'}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 font-semibold">JABATAN</td>
                <td className="border border-black px-2 py-1">
                  {skp.atasanPenilaiJabatan || 'Kepala Cabang Dinas Pendidikan'}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 font-semibold">UNIT KERJA</td>
                <td className="border border-black px-2 py-1">
                  {skp.atasanPenilaiUnitKerja || 'Dinas Pendidikan Provinsi Jawa Timur'}
                </td>
              </tr>

              {/* 4. EVALUASI KINERJA */}
              <tr className="bg-slate-100 font-bold">
                <td className="border border-black px-2 py-1 text-center">4.</td>
                <td colSpan={2} className="border border-black px-2 py-1 uppercase">
                  EVALUASI KINERJA
                </td>
              </tr>
              <tr>
                <td rowSpan={4} className="border border-black" />
                <td className="border border-black px-2 py-1 font-semibold">CAPAIAN KINERJA ORGANISASI</td>
                <td className="border border-black px-2 py-1 font-bold uppercase">{capaianOrganisasi}</td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 font-semibold">RATING HASIL KERJA</td>
                <td className="border border-black px-2 py-1 font-bold uppercase">{skp.ratingHasilKerja}</td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 font-semibold">RATING PERILAKU KERJA</td>
                <td className="border border-black px-2 py-1 font-bold uppercase">{skp.ratingPerilaku}</td>
              </tr>
              <tr className="bg-slate-50">
                <td className="border border-black px-2 py-1.5 font-extrabold">PREDIKAT KINERJA PEGAWAI</td>
                <td className="border border-black px-2 py-1.5 font-extrabold uppercase text-xs">
                  {skp.predikatKinerja}
                </td>
              </tr>

              {/* 5. CATATAN / REKOMENDASI */}
              <tr className="bg-slate-100 font-bold">
                <td className="border border-black px-2 py-1 text-center">5.</td>
                <td colSpan={2} className="border border-black px-2 py-1 uppercase">
                  CATATAN / REKOMENDASI
                </td>
              </tr>
              <tr>
                <td className="border border-black" />
                <td colSpan={2} className="border border-black px-2 py-2 min-h-[48px]">
                  {skp.catatanEvaluasi?.trim() ||
                    `Pegawai telah melaksanakan seluruh Rencana Hasil Kerja dan perilaku ASN BerAKHLAK sesuai ekspektasi pimpinan pada periode ${skp.periode}.`}
                </td>
              </tr>
            </tbody>
          </table>

          {/* TANDA TANGAN PENGESAHAN DEKP */}
          <div className="grid grid-cols-2 gap-8 pt-6 text-[10.5px] print-card-avoid">
            <div className="text-center space-y-0.5">
              <div>
                7. {kota}, {tglEvaluasi}
              </div>
              <div>Pegawai yang Dinilai,</div>
              <div className="h-16" />
              <div className="font-bold underline">{skp.pegawaiNama}</div>
              <div className="font-mono tabular-nums">
                NIP. {skp.pegawaiNip || '-'}
              </div>
            </div>

            <div className="text-center space-y-0.5 relative">
              <div>
                6. {kota}, {tglEvaluasi}
              </div>
              <div>Pejabat Penilai Kinerja,</div>
              {renderPejabatSignatureGraphic()}
              <div className="font-bold underline">{skp.penilaiNama}</div>
              <div className="font-mono tabular-nums">
                NIP. {skp.penilaiNip || '-'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
