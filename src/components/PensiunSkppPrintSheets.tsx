import React from 'react';
import {
  SchoolProfile,
  SkppRecord,
  UsulanPensiunRecord
} from '../types';
import { OfficialKopSurat } from './OfficialKopSurat';
import { formatTanggalIndoPanjang } from '../utils/cutiSkPresets';
import { formatRupiah } from '../utils/direktoriBerkasPresets';
import {
  BupAnalysisResult,
  computeSkppTotals,
  formatYmIndo,
  PENSIUN_JENIS_LABELS
} from '../utils/pensiunSkppPresets';

export type PensiunPrintPayload =
  | { type: 'pengantar'; usulan: UsulanPensiunRecord }
  | { type: 'dpcp'; usulan: UsulanPensiunRecord }
  | { type: 'skpp'; skpp: SkppRecord }
  | {
      type: 'rekap_bup';
      rows: {
        nama: string;
        nip: string;
        kategori: string;
        statusKepegawaian: string;
        jabatan: string;
        analysis: BupAnalysisResult;
      }[];
      filterLabel: string;
    };

interface PensiunSkppPrintSheetsProps {
  profile: SchoolProfile;
  payload: PensiunPrintPayload;
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
}

export const PensiunSkppPrintSheets: React.FC<PensiunSkppPrintSheetsProps> = ({
  profile,
  payload
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="bg-white p-7 sm:p-9 print:p-0 text-black font-serif max-w-[210mm] mx-auto shadow-md print:shadow-none leading-snug">
      <OfficialKopSurat profile={profile} compact />

      {/* ================= 1. SURAT PENGANTAR USULAN PENSIUN ================= */}
      {payload.type === 'pengantar' && (
        <div className="text-[11.5px] space-y-3 mt-2">
          <div className="flex justify-between items-start gap-4">
            <table className="text-[11.5px]">
              <tbody>
                <tr>
                  <td className="w-20 align-top">Nomor</td>
                  <td className="w-3 align-top">:</td>
                  <td>{payload.usulan.nomorSuratPengantar || '800.1.6/___/101.8.1.9/2026'}</td>
                </tr>
                <tr>
                  <td className="align-top">Lampiran</td>
                  <td className="align-top">:</td>
                  <td>
                    1 (satu) berkas ({payload.usulan.checklist.filter(c => c.checked).length} dokumen terverifikasi)
                  </td>
                </tr>
                <tr>
                  <td className="align-top">Perihal</td>
                  <td className="align-top">:</td>
                  <td className="font-bold underline">
                    Usul Pemberian Pensiun {PENSIUN_JENIS_LABELS[payload.usulan.jenisPensiun]}
                  </td>
                </tr>
              </tbody>
            </table>
            <div className="text-right shrink-0">
              {profile.kota || 'Surabaya'},{' '}
              {formatTanggalIndoPanjang(payload.usulan.tanggalSuratPengantar || todayIso)}
            </div>
          </div>

          <div className="pt-2">
            <p>Kepada Yth.</p>
            <p className="font-semibold">Kepala Dinas Pendidikan Provinsi Jawa Timur</p>
            <p>u.p. Kepala Cabang Dinas Pendidikan Wilayah Sidoarjo / Bidang GTK</p>
            <p>di –</p>
            <p className="pl-6 font-semibold">SURABAYA</p>
          </div>

          <p className="text-justify pt-1">
            Dengan hormat, bersama ini kami sampaikan berkas usulan pensiun ({PENSIUN_JENIS_LABELS[payload.usulan.jenisPensiun]}) atas nama pegawai di lingkungan {profile.namaSekolah} sebagai berikut:
          </p>

          <table className="w-full text-[11px] border-collapse border border-black">
            <thead>
              <tr className="bg-slate-100 print:bg-transparent">
                <th className="border border-black px-2 py-1.5 w-8 text-center">No</th>
                <th className="border border-black px-2 py-1.5 text-left">Nama / NIP</th>
                <th className="border border-black px-2 py-1.5 text-left">Pangkat / Gol. &amp; Jabatan</th>
                <th className="border border-black px-2 py-1.5 text-center w-24">Tgl Lahir / BUP</th>
                <th className="border border-black px-2 py-1.5 text-center w-28">TMT Pensiun</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-black px-2 py-2 text-center align-top">1</td>
                <td className="border border-black px-2 py-2 align-top">
                  <div className="font-bold">{payload.usulan.pegawaiNama}</div>
                  <div className="font-mono text-[10.5px]">NIP. {payload.usulan.pegawaiNip || '-'}</div>
                  <div className="text-[10px]">Status: {payload.usulan.statusKepegawaian}</div>
                </td>
                <td className="border border-black px-2 py-2 align-top">
                  <div>{payload.usulan.pangkatGolongan || '-'}</div>
                  <div>{payload.usulan.jabatan}</div>
                </td>
                <td className="border border-black px-2 py-2 text-center align-top font-mono text-[10.5px]">
                  <div>{payload.usulan.tanggalLahir || '-'}</div>
                  <div className="font-sans text-[10px]">BUP {payload.usulan.usiaBup} Thn</div>
                </td>
                <td className="border border-black px-2 py-2 text-center align-top font-bold">
                  {payload.usulan.tmtPensiun ? formatTanggalIndoPanjang(payload.usulan.tmtPensiun) : '-'}
                </td>
              </tr>
            </tbody>
          </table>

          <p className="text-justify pt-1">
            Sebagai bahan pertimbangan dan proses lebih lanjut melalui sistem SIASN BKN, bersama ini kami lampirkan DPCP beserta kelengkapan administrasi kepegawaian yang telah diperiksa dan dinyatakan memenuhi syarat sesuai ketentuan peraturan perundang-undangan yang berlaku.
          </p>

          <p className="text-justify">
            Demikian surat pengantar ini kami sampaikan. Atas perhatian dan kerja samanya kami ucapkan terima kasih.
          </p>

          <div className="grid grid-cols-2 gap-8 pt-8 text-[11.5px]">
            <div />
            <div className="text-center">
              <p>Kepala {profile.namaSekolah},</p>
              <div className="h-16" />
              <p className="font-bold underline">{profile.kepalaSekolah}</p>
              <p className="font-mono text-[11px]">NIP. {profile.nipKepalaSekolah}</p>
            </div>
          </div>

          <div className="pt-4 text-[10px] border-t border-slate-300">
            <p className="font-semibold">Tembusan:</p>
            <ol className="list-decimal list-inside space-y-0.5">
              <li>Arsip Kepegawaian {profile.namaSekolah}</li>
              <li>Pegawai yang bersangkutan</li>
            </ol>
          </div>
        </div>
      )}

      {/* ================= 2. DPCP + CHECKLIST KELENGKAPAN PENSIUN ================= */}
      {payload.type === 'dpcp' && (
        <div className="text-[10.5px] space-y-2.5 mt-1">
          <div className="text-center">
            <h2 className="text-[13px] font-bold uppercase underline">
              DATA PERORANGAN CALON PENERIMA PENSIUN (DPCP)
            </h2>
            <p className="text-[10.5px]">
              Jenis Usulan: <strong>{PENSIUN_JENIS_LABELS[payload.usulan.jenisPensiun]}</strong> · Status: {payload.usulan.statusKepegawaian}
            </p>
          </div>

          {/* Bagian I: Biodata Pegawai */}
          <div>
            <div className="font-bold uppercase border-b border-black pb-0.5 mb-1 text-[10.5px]">
              I. Keterangan Pribadi &amp; Kepegawaian
            </div>
            <div className="grid grid-cols-2 gap-x-5 gap-y-0.5 text-[10px]">
              <div className="flex gap-1.5">
                <span className="w-32 shrink-0">Nama Lengkap</span><span>:</span>
                <span className="font-bold">{payload.usulan.pegawaiNama}</span>
              </div>
              <div className="flex gap-1.5">
                <span className="w-32 shrink-0">NIP / Karpeg</span><span>:</span>
                <span className="font-mono">{payload.usulan.pegawaiNip || '-'} / {payload.usulan.karpeg || '-'}</span>
              </div>
              <div className="flex gap-1.5">
                <span className="w-32 shrink-0">NIK / NPWP</span><span>:</span>
                <span className="font-mono">{payload.usulan.nik || '-'} / {payload.usulan.npwp || '-'}</span>
              </div>
              <div className="flex gap-1.5">
                <span className="w-32 shrink-0">Tempat / Tgl Lahir</span><span>:</span>
                <span>
                  {payload.usulan.tempatLahir || '-'},{' '}
                  {payload.usulan.tanggalLahir ? formatTanggalIndoPanjang(payload.usulan.tanggalLahir) : '-'}
                </span>
              </div>
              <div className="flex gap-1.5">
                <span className="w-32 shrink-0">Pangkat / Golongan</span><span>:</span>
                <span>{payload.usulan.pangkatGolongan || '-'}</span>
              </div>
              <div className="flex gap-1.5">
                <span className="w-32 shrink-0">Jabatan / Unit</span><span>:</span>
                <span>{payload.usulan.jabatan}</span>
              </div>
              <div className="flex gap-1.5">
                <span className="w-32 shrink-0">TMT CPNS / PNS</span><span>:</span>
                <span className="font-mono">{payload.usulan.tmtCpns || '-'} / {payload.usulan.tmtPns || '-'}</span>
              </div>
              <div className="flex gap-1.5">
                <span className="w-32 shrink-0">Masa Kerja Gol.</span><span>:</span>
                <span>{payload.usulan.masaKerjaGolTahun} Thn {payload.usulan.masaKerjaGolBulan} Bln</span>
              </div>
              <div className="flex gap-1.5">
                <span className="w-32 shrink-0">Gaji Pokok Terakhir</span><span>:</span>
                <span className="font-mono font-semibold">{formatRupiah(payload.usulan.gajiPokokTerakhir)}</span>
              </div>
              <div className="flex gap-1.5">
                <span className="w-32 shrink-0">BUP / TMT Pensiun</span><span>:</span>
                <span className="font-bold">
                  {payload.usulan.usiaBup} Thn / {payload.usulan.tmtPensiun ? formatTanggalIndoPanjang(payload.usulan.tmtPensiun) : '-'}
                </span>
              </div>
              <div className="flex gap-1.5 col-span-2">
                <span className="w-32 shrink-0">Alamat Pensiun</span><span>:</span>
                <span>{payload.usulan.alamatPensiun || '-'} (HP: {payload.usulan.noHp || '-'})</span>
              </div>
              <div className="flex gap-1.5 col-span-2">
                <span className="w-32 shrink-0">Bank Penyalur</span><span>:</span>
                <span>
                  {payload.usulan.namaBankPensiun || '-'} — Rek. <span className="font-mono">{payload.usulan.nomorRekeningPensiun || '-'}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Bagian II: Susunan Keluarga */}
          <div>
            <div className="font-bold uppercase border-b border-black pb-0.5 mb-1 text-[10.5px]">
              II. Susunan Keluarga (Tanggungan Pensiun)
            </div>
            <table className="w-full border-collapse border border-black text-[9.5px]">
              <thead>
                <tr className="bg-slate-100 print:bg-transparent">
                  <th className="border border-black px-1.5 py-0.5 w-7 text-center">No</th>
                  <th className="border border-black px-1.5 py-0.5 text-left">Nama Lengkap</th>
                  <th className="border border-black px-1.5 py-0.5 text-center w-24">Hubungan</th>
                  <th className="border border-black px-1.5 py-0.5 text-center w-24">Tgl Lahir</th>
                  <th className="border border-black px-1.5 py-0.5 text-left">Status Tanggungan / Ket.</th>
                </tr>
              </thead>
              <tbody>
                {payload.usulan.daftarKeluarga.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="border border-black px-2 py-1 text-center italic">
                      Belum ada data anggota keluarga tercatat.
                    </td>
                  </tr>
                ) : (
                  payload.usulan.daftarKeluarga.map((k, idx) => (
                    <tr key={k.id}>
                      <td className="border border-black px-1.5 py-0.5 text-center">{idx + 1}</td>
                      <td className="border border-black px-1.5 py-0.5 font-semibold">{k.nama}</td>
                      <td className="border border-black px-1.5 py-0.5 text-center">{k.hubungan}</td>
                      <td className="border border-black px-1.5 py-0.5 text-center font-mono">{k.tanggalLahir || '-'}</td>
                      <td className="border border-black px-1.5 py-0.5">
                        {k.statusNikahTanggungan}{k.keterangan ? ` (${k.keterangan})` : ''}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Bagian III: Daftar Periksa Kelengkapan Berkas */}
          <div>
            <div className="font-bold uppercase border-b border-black pb-0.5 mb-1 text-[10.5px] flex justify-between">
              <span>III. Daftar Periksa Kelengkapan Berkas Usulan Pensiun (BKN / SIASN)</span>
              <span className="font-mono">
                Lengkap: {payload.usulan.checklist.filter(c => c.checked).length}/{payload.usulan.checklist.length}
              </span>
            </div>
            <table className="w-full border-collapse border border-black text-[9px]">
              <thead>
                <tr className="bg-slate-100 print:bg-transparent">
                  <th className="border border-black px-1 py-0.5 w-6 text-center">No</th>
                  <th className="border border-black px-1.5 py-0.5 text-left">Uraian Dokumen Persyaratan</th>
                  <th className="border border-black px-1 py-0.5 w-12 text-center">Status</th>
                  <th className="border border-black px-1.5 py-0.5 w-40 text-left">No. Dokumen / Catatan</th>
                </tr>
              </thead>
              <tbody>
                {payload.usulan.checklist.map((item, idx) => (
                  <tr key={item.key}>
                    <td className="border border-black px-1 py-0.5 text-center">{idx + 1}</td>
                    <td className="border border-black px-1.5 py-0.5">
                      {item.label}
                      {item.wajib && <span className="text-[8px] font-bold"> *</span>}
                    </td>
                    <td className="border border-black px-1 py-0.5 text-center font-bold">
                      {item.checked ? '✓ Ada' : '☐ Belum'}
                    </td>
                    <td className="border border-black px-1.5 py-0.5 text-[8.5px]">
                      {[item.nomorDokumen, item.catatan].filter(Boolean).join(' · ') || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-[8.5px] italic mt-0.5">* Dokumen wajib untuk verifikasi usulan pensiun SIASN BKN / BKD Provinsi Jawa Timur.</p>
          </div>

          <div className="grid grid-cols-2 gap-8 pt-4 text-[10.5px]">
            <div className="text-center">
              <p>Calon Penerima Pensiun,</p>
              <div className="h-12" />
              <p className="font-bold underline">{payload.usulan.pegawaiNama}</p>
              <p className="font-mono text-[9.5px]">NIP. {payload.usulan.pegawaiNip || '-'}</p>
            </div>
            <div className="text-center">
              <p>{profile.kota || 'Surabaya'}, {formatTanggalIndoPanjang(payload.usulan.tanggalSuratPengantar || todayIso)}</p>
              <p>Kepala {profile.namaSekolah},</p>
              <div className="h-12" />
              <p className="font-bold underline">{profile.kepalaSekolah}</p>
              <p className="font-mono text-[9.5px]">NIP. {profile.nipKepalaSekolah}</p>
            </div>
          </div>
        </div>
      )}

      {/* ================= 3. SURAT KETERANGAN PENGHENTIAN PEMBAYARAN (SKPP) ================= */}
      {payload.type === 'skpp' && (() => {
        const totals = computeSkppTotals(payload.skpp);
        return (
          <div className="text-[10.5px] space-y-2.5 mt-1">
            <div className="text-center">
              <h2 className="text-[13px] font-bold uppercase underline">
                SURAT KETERANGAN PENGHENTIAN PEMBAYARAN (SKPP)
              </h2>
              <p className="text-[10.5px] font-mono">Nomor: {payload.skpp.nomorSkpp || '-'}</p>
            </div>

            <p className="text-justify text-[10.5px]">
              Yang bertanda tangan di bawah ini Kepala <strong>{profile.namaSekolah}</strong> bersama Bendahara Pengeluaran Pembantu, menerangkan bahwa pegawai tersebut di bawah ini:
            </p>

            <table className="w-full text-[10.5px]">
              <tbody>
                <tr>
                  <td className="w-44 py-0.5">Nama Lengkap</td>
                  <td className="w-3">:</td>
                  <td className="font-bold">{payload.skpp.pegawaiNama}</td>
                </tr>
                <tr>
                  <td className="py-0.5">NIP</td>
                  <td>:</td>
                  <td className="font-mono">{payload.skpp.pegawaiNip || '-'}</td>
                </tr>
                <tr>
                  <td className="py-0.5">Pangkat / Golongan &amp; Status</td>
                  <td>:</td>
                  <td>{payload.skpp.pangkatGolongan || '-'} ({payload.skpp.statusKepegawaian})</td>
                </tr>
                <tr>
                  <td className="py-0.5">Jabatan / Unit Kerja</td>
                  <td>:</td>
                  <td>{payload.skpp.jabatan} — {payload.skpp.unitKerja}</td>
                </tr>
                <tr>
                  <td className="py-0.5">Dasar SK Pensiun</td>
                  <td>:</td>
                  <td>
                    Nomor: <strong>{payload.skpp.nomorSkPensiun || '-'}</strong>{' '}
                    {payload.skpp.tanggalSkPensiun ? `tgl. ${formatTanggalIndoPanjang(payload.skpp.tanggalSkPensiun)}` : ''}
                  </td>
                </tr>
                <tr>
                  <td className="py-0.5">TMT Pensiun</td>
                  <td>:</td>
                  <td className="font-bold">
                    {payload.skpp.tmtPensiun ? formatTanggalIndoPanjang(payload.skpp.tmtPensiun) : '-'}
                  </td>
                </tr>
                <tr>
                  <td className="py-0.5">Gaji Terakhir Dibayarkan s.d.</td>
                  <td>:</td>
                  <td>
                    <strong>{formatYmIndo(payload.skpp.gajiDibayarSampaiBulan)}</strong> (dihentikan mulai{' '}
                    <strong>{formatYmIndo(payload.skpp.penghentianMulaiBulan)}</strong>)
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="grid grid-cols-2 gap-4 pt-1">
              <table className="w-full border-collapse border border-black text-[9.5px]">
                <thead>
                  <tr className="bg-slate-100 print:bg-transparent">
                    <th className="border border-black px-2 py-1 text-left">I. Rincian Penghasilan Terakhir</th>
                    <th className="border border-black px-2 py-1 text-right w-28">Jumlah (Rp)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-black px-2 py-0.5">Gaji Pokok</td>
                    <td className="border border-black px-2 py-0.5 text-right font-mono">{formatRupiah(payload.skpp.gajiPokokTerakhir)}</td>
                  </tr>
                  <tr>
                    <td className="border border-black px-2 py-0.5">Tunjangan Suami / Istri</td>
                    <td className="border border-black px-2 py-0.5 text-right font-mono">{formatRupiah(payload.skpp.tunjanganSuamiIstri)}</td>
                  </tr>
                  <tr>
                    <td className="border border-black px-2 py-0.5">Tunjangan Anak</td>
                    <td className="border border-black px-2 py-0.5 text-right font-mono">{formatRupiah(payload.skpp.tunjanganAnak)}</td>
                  </tr>
                  <tr>
                    <td className="border border-black px-2 py-0.5">Tunjangan Fungsional / Umum</td>
                    <td className="border border-black px-2 py-0.5 text-right font-mono">{formatRupiah(payload.skpp.tunjanganFungsionalUmum)}</td>
                  </tr>
                  <tr>
                    <td className="border border-black px-2 py-0.5">Tunjangan Beras</td>
                    <td className="border border-black px-2 py-0.5 text-right font-mono">{formatRupiah(payload.skpp.tunjanganBeras)}</td>
                  </tr>
                  <tr>
                    <td className="border border-black px-2 py-0.5">Tunjangan Lainnya</td>
                    <td className="border border-black px-2 py-0.5 text-right font-mono">{formatRupiah(payload.skpp.tunjanganLainnya)}</td>
                  </tr>
                  <tr className="font-bold">
                    <td className="border border-black px-2 py-1">Jumlah Penghasilan Kotor</td>
                    <td className="border border-black px-2 py-1 text-right font-mono">{formatRupiah(totals.totalKotor)}</td>
                  </tr>
                </tbody>
              </table>

              <div className="flex flex-col justify-between gap-2">
                <table className="w-full border-collapse border border-black text-[9.5px]">
                  <thead>
                    <tr className="bg-slate-100 print:bg-transparent">
                      <th className="border border-black px-2 py-1 text-left">II. Potongan Wajib</th>
                      <th className="border border-black px-2 py-1 text-right w-28">Jumlah (Rp)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-black px-2 py-0.5">IWP (Taspen / BPJS)</td>
                      <td className="border border-black px-2 py-0.5 text-right font-mono">{formatRupiah(payload.skpp.potonganIwp)}</td>
                    </tr>
                    <tr>
                      <td className="border border-black px-2 py-0.5">Pajak PPh 21</td>
                      <td className="border border-black px-2 py-0.5 text-right font-mono">{formatRupiah(payload.skpp.potonganPajak)}</td>
                    </tr>
                    <tr>
                      <td className="border border-black px-2 py-0.5">Potongan Lainnya</td>
                      <td className="border border-black px-2 py-0.5 text-right font-mono">{formatRupiah(payload.skpp.potonganLainnya)}</td>
                    </tr>
                    <tr className="font-bold">
                      <td className="border border-black px-2 py-1">Total Potongan</td>
                      <td className="border border-black px-2 py-1 text-right font-mono">{formatRupiah(totals.totalPotongan)}</td>
                    </tr>
                  </tbody>
                </table>

                <div className="border-2 border-black px-3 py-1.5 flex items-center justify-between">
                  <span className="font-bold uppercase text-[9.5px]">Gaji Bersih Terakhir</span>
                  <span className="font-mono font-bold text-[12px]">{formatRupiah(totals.jumlahBersih)}</span>
                </div>
              </div>
            </div>

            <div className="border border-black p-2 text-[9.5px] space-y-0.5">
              <div>
                <strong>Keterangan Utang Negara / TGR:</strong>{' '}
                {payload.skpp.hutangNegaraNominal > 0
                  ? `${formatRupiah(payload.skpp.hutangNegaraNominal)} (${payload.skpp.hutangNegaraKeterangan || 'Ada kewajiban belum lunas'})`
                  : payload.skpp.hutangNegaraKeterangan || 'Nihil (tidak memiliki utang kepada negara/sekolah)'}
              </div>
              <div>
                <strong>Rekening Penyalur Pensiun (Taspen):</strong>{' '}
                {payload.skpp.namaBankPensiun || '-'} — No. Rek:{' '}
                <span className="font-mono">{payload.skpp.nomorRekeningPensiun || '-'}</span>
              </div>
              <div>
                <strong>Alamat Tempat Tinggal Pensiun:</strong> {payload.skpp.alamatPensiun || '-'}
              </div>
            </div>

            {/* Ringkasan Ceklis Berkas SKPP & Taspen */}
            <div>
              <div className="font-bold uppercase border-b border-black pb-0.5 mb-1 text-[9.5px]">
                III. Kelengkapan Berkas Pengantar SKPP &amp; Klaim PT Taspen ({payload.skpp.checklist.filter(c => c.checked).length}/{payload.skpp.checklist.length})
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[9px]">
                {payload.skpp.checklist.map(c => (
                  <div key={c.key} className="flex items-start gap-1">
                    <span className="font-bold shrink-0">{c.checked ? '☑' : '☐'}</span>
                    <span>{c.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 pt-5 text-[10.5px]">
              <div className="text-center">
                <p>Mengetahui,</p>
                <p>Kepala {profile.namaSekolah}</p>
                <div className="h-14" />
                <p className="font-bold underline">{profile.kepalaSekolah}</p>
                <p className="font-mono text-[9.5px]">NIP. {profile.nipKepalaSekolah}</p>
              </div>
              <div className="text-center">
                <p>{profile.kota || 'Surabaya'}, {formatTanggalIndoPanjang(payload.skpp.tanggalSkpp || todayIso)}</p>
                <p>Bendahara / Koordinator Tata Usaha</p>
                <div className="h-14" />
                <p className="font-bold underline">{payload.skpp.namaBendahara || profile.kepalaTU}</p>
                <p className="font-mono text-[9.5px]">NIP. {payload.skpp.nipBendahara || profile.nipKepalaTU}</p>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ================= 4. REKAP MONITORING BUP ================= */}
      {payload.type === 'rekap_bup' && (
        <div className="text-[10.5px] space-y-3 mt-1">
          <div className="text-center">
            <h2 className="text-[13px] font-bold uppercase underline">
              DAFTAR MONITORING BATAS USIA PENSIUN (BUP) PEGAWAI
            </h2>
            <p className="text-[10.5px]">{profile.namaSekolah} · Filter: {payload.filterLabel}</p>
          </div>

          <table className="w-full border-collapse border border-black text-[9.5px]">
            <thead>
              <tr className="bg-slate-100 print:bg-transparent">
                <th className="border border-black px-1 py-1 w-7 text-center">No</th>
                <th className="border border-black px-1.5 py-1 text-left">Nama Pegawai / NIP</th>
                <th className="border border-black px-1.5 py-1 text-center w-16">Status</th>
                <th className="border border-black px-1.5 py-1 text-left">Jabatan</th>
                <th className="border border-black px-1.5 py-1 text-center w-24">Tgl Lahir</th>
                <th className="border border-black px-1 py-1 text-center w-12">BUP</th>
                <th className="border border-black px-1.5 py-1 text-center w-24">TMT Pensiun</th>
                <th className="border border-black px-1.5 py-1 text-center w-28">Keterangan</th>
              </tr>
            </thead>
            <tbody>
              {payload.rows.map((r, idx) => (
                <tr key={`${r.nama}-${idx}`}>
                  <td className="border border-black px-1 py-1 text-center">{idx + 1}</td>
                  <td className="border border-black px-1.5 py-1">
                    <div className="font-semibold">{r.nama}</div>
                    {r.nip && <div className="text-[8.5px] font-mono">NIP. {r.nip}</div>}
                  </td>
                  <td className="border border-black px-1.5 py-1 text-center">{r.statusKepegawaian}</td>
                  <td className="border border-black px-1.5 py-1">{r.jabatan}</td>
                  <td className="border border-black px-1.5 py-1 text-center font-mono">{r.analysis.tanggalLahirIso || '-'}</td>
                  <td className="border border-black px-1 py-1 text-center">{r.analysis.usiaBup} Thn</td>
                  <td className="border border-black px-1.5 py-1 text-center font-mono font-semibold">{r.analysis.tmtPensiun || '-'}</td>
                  <td className="border border-black px-1.5 py-1 text-center">{r.analysis.urgensiLabel}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="grid grid-cols-2 gap-8 pt-6 text-[11px]">
            <div className="text-center">
              <p>Mengetahui,</p>
              <p>Kepala {profile.namaSekolah}</p>
              <div className="h-14" />
              <p className="font-bold underline">{profile.kepalaSekolah}</p>
              <p className="font-mono text-[10px]">NIP. {profile.nipKepalaSekolah}</p>
            </div>
            <div className="text-center">
              <p>{profile.kota || 'Surabaya'}, {formatTanggalIndoPanjang(todayIso)}</p>
              <p>Koordinator Tata Usaha</p>
              <div className="h-14" />
              <p className="font-bold underline">{profile.kepalaTU}</p>
              <p className="font-mono text-[10px]">NIP. {profile.nipKepalaTU}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
