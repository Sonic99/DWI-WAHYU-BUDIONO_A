import React from 'react';
import { SchoolProfile } from '../types';
import {
  SATYALANCANA_TIER_META,
  SatyalancanaBundle,
  SatyalancanaNominee,
  SatyalancanaTier,
  formatTanggalIndo,
  getChecklistProgress
} from '../utils/satyalancanaHelpers';
import {
  KepalaSekolahSignatureSvg,
  PemprovJatimLogo,
  SchoolStampSvg
} from './OfficialStamps';
import { resolveDirectImageUrl } from './ExamCardBarcode';

export type SatyalancanaPrintDocType = 'pengantar' | 'nominatif' | 'disiplin';

interface SatyalancanaPrintSheetsProps {
  profile: SchoolProfile;
  bundle: SatyalancanaBundle;
  docType: SatyalancanaPrintDocType;
  selectedDisiplinNominee: SatyalancanaNominee | null;
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
}

const KopSuratResmi: React.FC<{ profile: SchoolProfile }> = ({ profile }) => {
  const pemprovLogo = resolveDirectImageUrl(profile.pemprovLogoUrl);
  return (
    <div className="flex items-center gap-3 pb-2 border-b-[3px] border-double border-slate-900 mb-4">
      <div className="w-16 h-16 shrink-0 flex items-center justify-center">
        {pemprovLogo ? (
          <img src={pemprovLogo} alt="Pemprov Jatim" className="w-14 h-14 object-contain" />
        ) : (
          <PemprovJatimLogo className="w-14 h-14" />
        )}
      </div>
      <div className="flex-1 text-center leading-tight text-slate-950">
        <div className="text-[11px] font-semibold uppercase tracking-wide">
          Pemerintah Provinsi Jawa Timur
        </div>
        <div className="text-[12px] font-bold uppercase tracking-wide">
          Dinas Pendidikan
        </div>
        <div className="text-[16px] font-black uppercase tracking-wide mt-0.5">
          {profile.namaSekolah || 'SMA NEGERI 9 SURABAYA'}
        </div>
        <div className="text-[10px] mt-0.5">
          {profile.alamat || 'Jl. Wijayakusuma No. 48 Surabaya'}
          {profile.telepon ? ` · Telp. ${profile.telepon}` : ''}
        </div>
        <div className="text-[9.5px] text-slate-700">
          {profile.email ? `Surel: ${profile.email}` : ''}
          {profile.website ? ` · Laman: ${profile.website.replace(/sman9surabaya\.sch\.id/gi, 'sman9sby.sch.id')}` : ''}
        </div>
      </div>
      <div className="w-16 shrink-0" />
    </div>
  );
};

const SignatureBlock: React.FC<{
  profile: SchoolProfile;
  tanggalSurat: string;
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
}> = ({ profile, tanggalSurat, fallbackTtdKsUrl, fallbackStempelUrl }) => {
  const ttdSrc = resolveDirectImageUrl(fallbackTtdKsUrl);
  const stampSrc = resolveDirectImageUrl(fallbackStempelUrl);
  return (
    <div className="mt-6 flex justify-end">
      <div className="w-64 text-[11px] text-slate-950 leading-snug relative">
        <div>
          {profile.kota || 'Surabaya'}, {formatTanggalIndo(tanggalSurat)}
        </div>
        <div className="font-semibold">Kepala {profile.namaSekolah || 'Sekolah'},</div>
        <div className="relative h-20 flex items-center">
          {stampSrc ? (
            <img
              src={stampSrc}
              alt="Stempel Sekolah"
              className="w-16 h-16 object-contain opacity-80 -ml-3 mix-blend-multiply"
            />
          ) : (
            <SchoolStampSvg className="w-16 h-16 opacity-75 -ml-3" />
          )}
          {ttdSrc ? (
            <img
              src={ttdSrc}
              alt="TTD Kepala Sekolah"
              className="h-14 object-contain -ml-10 mix-blend-multiply"
            />
          ) : (
            <KepalaSekolahSignatureSvg className="w-32 h-12 -ml-10" />
          )}
        </div>
        <div className="font-bold underline">
          {profile.kepalaSekolah || 'Kepala Sekolah'}
        </div>
        <div className="font-mono text-[10.5px]">
          NIP. {profile.nipKepalaSekolah || '-'}
        </div>
      </div>
    </div>
  );
};

export const SatyalancanaPrintSheets: React.FC<SatyalancanaPrintSheetsProps> = ({
  profile,
  bundle,
  docType,
  selectedDisiplinNominee,
  fallbackTtdKsUrl,
  fallbackStempelUrl
}) => {
  const { config, nominees } = bundle;
  const countByTier: Record<SatyalancanaTier, number> = {
    X: nominees.filter(n => n.tier === 'X').length,
    XX: nominees.filter(n => n.tier === 'XX').length,
    XXX: nominees.filter(n => n.tier === 'XXX').length
  };
  const tiersOrder: SatyalancanaTier[] = ['XXX', 'XX', 'X'];

  if (docType === 'nominatif') {
    return (
      <div
        className="bg-white text-slate-950 p-6 sm:p-8 shadow-sm border border-slate-200 mx-auto max-w-[297mm] satyalancana-print-sheet"
        style={{ fontFamily: "'Times New Roman', Georgia, serif" }}
      >
        <div className="text-center mb-4">
          <div className="text-[13px] font-bold uppercase tracking-wide">
            Lampiran Daftar Nominatif Usulan Tanda Kehormatan
          </div>
          <div className="text-[14px] font-black uppercase tracking-wide">
            Satyalancana Karya Satya X, XX, dan XXX Tahun
          </div>
          <div className="text-[11px] mt-0.5">
            {profile.namaSekolah} · Periode {config.periodePenganugerahan || '-'} · Lampiran Surat No.{' '}
            <span className="font-mono">{config.nomorSuratPengantar || '-'}</span>
          </div>
        </div>

        {tiersOrder.map(tier => {
          const group = nominees
            .filter(n => n.tier === tier)
            .sort((a, b) => (a.nama || '').localeCompare(b.nama || '', 'id'));
          if (group.length === 0) return null;
          const meta = SATYALANCANA_TIER_META[tier];
          return (
            <div key={tier} className="mb-5">
              <div className="text-[11px] font-bold uppercase mb-1.5 pb-0.5 border-b border-slate-700">
                Kategori Satyalancana Karya Satya {tier} Tahun ({meta.medalName}) — {group.length} Orang
              </div>
              <table className="w-full border-collapse text-[10px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-800 px-1.5 py-1 w-7">No</th>
                    <th className="border border-slate-800 px-2 py-1 text-left">Nama Lengkap / Gelar</th>
                    <th className="border border-slate-800 px-2 py-1 text-left">NIP</th>
                    <th className="border border-slate-800 px-2 py-1 text-left">Pangkat / Gol</th>
                    <th className="border border-slate-800 px-2 py-1 text-left">Jabatan</th>
                    <th className="border border-slate-800 px-1.5 py-1 text-center">TMT CPNS</th>
                    <th className="border border-slate-800 px-1.5 py-1 text-center">Masa Kerja</th>
                    <th className="border border-slate-800 px-1.5 py-1 text-left">SK Pangkat Terakhir</th>
                    <th className="border border-slate-800 px-1.5 py-1 text-center">SKP 2 Thn</th>
                    {tier !== 'X' && (
                      <th className="border border-slate-800 px-1.5 py-1 text-left">Piagam Lama</th>
                    )}
                    <th className="border border-slate-800 px-1.5 py-1 text-center">Berkas</th>
                  </tr>
                </thead>
                <tbody>
                  {group.map((n, i) => {
                    const prog = getChecklistProgress(n);
                    return (
                      <tr key={n.id}>
                        <td className="border border-slate-800 px-1.5 py-1 text-center">{i + 1}</td>
                        <td className="border border-slate-800 px-2 py-1 font-semibold">{n.nama}</td>
                        <td className="border border-slate-800 px-2 py-1 font-mono">{n.nip}</td>
                        <td className="border border-slate-800 px-2 py-1">{n.pangkatGolongan}</td>
                        <td className="border border-slate-800 px-2 py-1">{n.jabatan}</td>
                        <td className="border border-slate-800 px-1.5 py-1 text-center whitespace-nowrap">
                          {formatTanggalIndo(n.tmtCpns)}
                        </td>
                        <td className="border border-slate-800 px-1.5 py-1 text-center whitespace-nowrap">
                          {n.masaKerjaTahun} thn {n.masaKerjaBulan} bln
                        </td>
                        <td className="border border-slate-800 px-1.5 py-1">
                          {n.skPangkatTerakhir || '-'}
                        </td>
                        <td className="border border-slate-800 px-1.5 py-1 text-center">
                          {n.nilaiSkp2Thn || '-'}
                        </td>
                        {tier !== 'X' && (
                          <td className="border border-slate-800 px-1.5 py-1">
                            {n.noPiagamSebelumnya || '-'}
                          </td>
                        )}
                        <td className="border border-slate-800 px-1.5 py-1 text-center whitespace-nowrap">
                          {prog.done}/{prog.total}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        })}

        {nominees.length === 0 && (
          <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-300">
            Belum ada pegawai dalam daftar usulan Satyalancana. Tambahkan dari tab Monitoring &amp; Seleksi.
          </div>
        )}

        <SignatureBlock
          profile={profile}
          tanggalSurat={config.tanggalSurat}
          fallbackTtdKsUrl={fallbackTtdKsUrl}
          fallbackStempelUrl={fallbackStempelUrl}
        />
      </div>
    );
  }

  if (docType === 'disiplin') {
    const n = selectedDisiplinNominee || nominees[0] || null;
    return (
      <div
        className="bg-white text-slate-950 p-6 sm:p-10 shadow-sm border border-slate-200 mx-auto max-w-[210mm] satyalancana-print-sheet"
        style={{ fontFamily: "'Times New Roman', Georgia, serif" }}
      >
        <KopSuratResmi profile={profile} />
        <div className="text-center my-5">
          <div className="text-[13.5px] font-bold uppercase underline tracking-wide">
            Surat Keterangan Tidak Pernah Dijatuhi Hukuman Disiplin
          </div>
          <div className="text-[11px] font-mono mt-0.5">
            Nomor: {config.nomorSuratDisiplinPrefix || '-'}
          </div>
        </div>

        <div className="text-[11.5px] leading-relaxed space-y-3 text-justify">
          <p>Yang bertanda tangan di bawah ini:</p>
          <table className="w-full ml-4 text-[11.5px]">
            <tbody>
              <tr>
                <td className="w-44 py-0.5">Nama</td>
                <td className="w-4">:</td>
                <td className="font-bold">{profile.kepalaSekolah || '-'}</td>
              </tr>
              <tr>
                <td className="py-0.5">NIP</td>
                <td>:</td>
                <td className="font-mono">{profile.nipKepalaSekolah || '-'}</td>
              </tr>
              <tr>
                <td className="py-0.5">Jabatan</td>
                <td>:</td>
                <td>Kepala {profile.namaSekolah || 'Sekolah'}</td>
              </tr>
              <tr>
                <td className="py-0.5">Unit Kerja</td>
                <td>:</td>
                <td>{profile.namaSekolah || 'SMA Negeri 9 Surabaya'}</td>
              </tr>
            </tbody>
          </table>

          <p>Dengan ini menyatakan dengan sesungguhnya bahwa Pegawai Negeri Sipil di bawah ini:</p>
          {n ? (
            <table className="w-full ml-4 text-[11.5px]">
              <tbody>
                <tr>
                  <td className="w-44 py-0.5">Nama Lengkap</td>
                  <td className="w-4">:</td>
                  <td className="font-bold">{n.nama}</td>
                </tr>
                <tr>
                  <td className="py-0.5">NIP</td>
                  <td>:</td>
                  <td className="font-mono">{n.nip}</td>
                </tr>
                <tr>
                  <td className="py-0.5">Pangkat / Gol. Ruang</td>
                  <td>:</td>
                  <td>{n.pangkatGolongan}</td>
                </tr>
                <tr>
                  <td className="py-0.5">Jabatan</td>
                  <td>:</td>
                  <td>{n.jabatan}</td>
                </tr>
                <tr>
                  <td className="py-0.5">TMT CPNS / Masa Kerja</td>
                  <td>:</td>
                  <td>
                    {formatTanggalIndo(n.tmtCpns)} ({n.masaKerjaTahun} tahun {n.masaKerjaBulan} bulan)
                  </td>
                </tr>
                <tr>
                  <td className="py-0.5">Usulan Tanda Kehormatan</td>
                  <td>:</td>
                  <td className="font-semibold">
                    Satyalancana Karya Satya {n.tier} Tahun ({SATYALANCANA_TIER_META[n.tier].medalName})
                  </td>
                </tr>
              </tbody>
            </table>
          ) : (
            <p className="italic text-slate-500 ml-4">
              (Pilih pegawai pada daftar usulan terlebih dahulu.)
            </p>
          )}

          <p>
            Berdasarkan data kepegawaian yang ada pada kami, yang bersangkutan{' '}
            <strong>tidak pernah dijatuhi hukuman disiplin tingkat sedang maupun tingkat berat</strong>{' '}
            sesuai ketentuan Peraturan Pemerintah Nomor 94 Tahun 2021 tentang Disiplin Pegawai Negeri
            Sipil, serta senantiasa menunjukkan kesetiaan, pengabdian, kecakapan, kejujuran, dan
            kedisiplinan dalam melaksanakan tugas kedinasan.
          </p>
          <p>
            Surat keterangan ini dibuat dengan sebenarnya sebagai salah satu persyaratan pengusulan
            Tanda Kehormatan <strong>Satyalancana Karya Satya</strong> periode{' '}
            {config.periodePenganugerahan || '-'}, dan apabila di kemudian hari ternyata pernyataan
            ini tidak benar, saya bersedia menerima sanksi sesuai peraturan perundang-undangan yang
            berlaku.
          </p>
        </div>

        <SignatureBlock
          profile={profile}
          tanggalSurat={config.tanggalSurat}
          fallbackTtdKsUrl={fallbackTtdKsUrl}
          fallbackStempelUrl={fallbackStempelUrl}
        />
      </div>
    );
  }

  // Default: Surat Pengantar Usulan
  return (
    <div
      className="bg-white text-slate-950 p-6 sm:p-10 shadow-sm border border-slate-200 mx-auto max-w-[210mm] satyalancana-print-sheet"
      style={{ fontFamily: "'Times New Roman', Georgia, serif" }}
    >
      <KopSuratResmi profile={profile} />

      <div className="flex flex-wrap justify-between gap-4 text-[11.5px] mb-5">
        <table className="leading-snug">
          <tbody>
            <tr>
              <td className="w-24 align-top">Nomor</td>
              <td className="w-3 align-top">:</td>
              <td className="font-mono">{config.nomorSuratPengantar || '-'}</td>
            </tr>
            <tr>
              <td className="align-top">Sifat</td>
              <td className="align-top">:</td>
              <td>Penting</td>
            </tr>
            <tr>
              <td className="align-top">Lampiran</td>
              <td className="align-top">:</td>
              <td>1 (satu) berkas daftar nominatif &amp; persyaratan</td>
            </tr>
            <tr>
              <td className="align-top">Perihal</td>
              <td className="align-top">:</td>
              <td className="font-bold">
                Usulan Tanda Kehormatan Satyalancana Karya Satya X, XX, dan XXX Tahun
              </td>
            </tr>
          </tbody>
        </table>
        <div className="text-right">
          {profile.kota || 'Surabaya'}, {formatTanggalIndo(config.tanggalSurat)}
        </div>
      </div>

      <div className="text-[11.5px] leading-snug mb-4">
        <div>Yth.</div>
        <div className="font-semibold whitespace-pre-line">{config.tujuanInstansi}</div>
        <div>{config.tujuanAlamat || 'di Tempat'}</div>
      </div>

      <div className="text-[11.5px] leading-relaxed space-y-3 text-justify">
        <p>Dengan hormat,</p>
        <p>
          Menindaklanjuti ketentuan Undang-Undang Nomor 20 Tahun 2009 tentang Gelar, Tanda Jasa,
          dan Tanda Kehormatan serta Peraturan Pemerintah Nomor 35 Tahun 2010 tentang Pelaksanaan
          Undang-Undang Nomor 20 Tahun 2009, bersama ini kami mengajukan usulan pemberian Tanda
          Kehormatan <strong>Satyalancana Karya Satya</strong> bagi Pegawai Negeri Sipil (Guru dan
          Tenaga Kependidikan) di lingkungan <strong>{profile.namaSekolah}</strong> untuk periode{' '}
          <strong>{config.periodePenganugerahan || '-'}</strong>.
        </p>

        <p>Adapun rekapitulasi jumlah usulan per kategori masa kerja adalah sebagai berikut:</p>

        <table className="w-full border-collapse text-[11px] my-2">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-800 px-2 py-1.5 w-10">No</th>
              <th className="border border-slate-800 px-3 py-1.5 text-left">Kategori Penghargaan</th>
              <th className="border border-slate-800 px-3 py-1.5 text-center w-28">Masa Kerja</th>
              <th className="border border-slate-800 px-3 py-1.5 text-center w-28">Jumlah Usulan</th>
            </tr>
          </thead>
          <tbody>
            {tiersOrder.map((tier, idx) => (
              <tr key={tier}>
                <td className="border border-slate-800 px-2 py-1.5 text-center">{idx + 1}</td>
                <td className="border border-slate-800 px-3 py-1.5 font-semibold">
                  Satyalancana Karya Satya {tier} Tahun ({SATYALANCANA_TIER_META[tier].medalName})
                </td>
                <td className="border border-slate-800 px-3 py-1.5 text-center">
                  &ge; {SATYALANCANA_TIER_META[tier].years} Tahun
                </td>
                <td className="border border-slate-800 px-3 py-1.5 text-center font-bold">
                  {countByTier[tier]} Orang
                </td>
              </tr>
            ))}
            <tr className="bg-slate-50 font-bold">
              <td colSpan={3} className="border border-slate-800 px-3 py-1.5 text-right">
                Total Keseluruhan Usulan
              </td>
              <td className="border border-slate-800 px-3 py-1.5 text-center">
                {nominees.length} Orang
              </td>
            </tr>
          </tbody>
        </table>

        <p>
          Daftar nominatif lengkap beserta seluruh dokumen persyaratan (DRH, legalisir SK CPNS, SK
          PNS, SK pangkat terakhir, SK jabatan, SKP 2 tahun terakhir, fotokopi piagam sebelumnya
          bagi usulan XX/XXX, serta surat keterangan tidak pernah dijatuhi hukuman disiplin) kami
          lampirkan bersama surat ini.
        </p>
        <p>
          Demikian surat pengantar usulan ini kami sampaikan. Atas perhatian dan kebijaksanaan
          Bapak/Ibu, kami ucapkan terima kasih.
        </p>
      </div>

      <SignatureBlock
        profile={profile}
        tanggalSurat={config.tanggalSurat}
        fallbackTtdKsUrl={fallbackTtdKsUrl}
        fallbackStempelUrl={fallbackStempelUrl}
      />

      {config.tembusan && (
        <div className="mt-6 pt-3 border-t border-slate-300 text-[10.5px] leading-snug">
          <div className="font-semibold underline">Tembusan:</div>
          <div className="whitespace-pre-line">{config.tembusan}</div>
        </div>
      )}
    </div>
  );
};
