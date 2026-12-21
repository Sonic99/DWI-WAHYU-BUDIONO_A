import React from 'react';
import { KontrakKerjaPasal, KontrakKerjaRecord, SchoolProfile } from '../types';
import { formatTanggalIndoPanjang } from '../utils/cutiSkPresets';
import { OfficialKopSurat } from './OfficialKopSurat';
import { KepalaSekolahSignatureSvg, SchoolStampSvg } from './OfficialStamps';
import { resolveDirectImageUrl } from './ExamCardBarcode';
import { RandomParafSignatureSvg } from './RandomParafSignatureSvg';

export interface KontrakKerjaOfficialPrintProps {
  record: KontrakKerjaRecord;
  profile: SchoolProfile;
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
  paperSize?: 'A4' | 'F4';
}

const getAlphaLabel = (index: number): string => {
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  return letters[index] || String(index + 1);
};

const PasalBlock: React.FC<{ pasal: KontrakKerjaPasal }> = ({ pasal }) => (
  <div className="kontrak-avoid-break kontrak-pasal">
    <div className="text-center font-bold kontrak-pasal-title">
      Pasal {pasal.nomor}
      {pasal.judul ? ` — ${pasal.judul}` : ''}
    </div>

    {pasal.pengantar && (
      <p className="text-justify kontrak-pengantar">{pasal.pengantar}</p>
    )}

    <table className="w-full border-collapse kontrak-clause-table">
      <tbody>
        {pasal.poinList.map((pt, idx) => {
          const numLabel = pt.label || `${idx + 1}.`;
          return (
            <tr key={pt.id}>
              <td className="align-top w-[5.5mm] pr-[1mm] text-left">{numLabel}</td>
              <td className="align-top text-justify">
                <div>{pt.text}</div>
                {pt.subPoints && pt.subPoints.length > 0 && (
                  <table className="w-full border-collapse mt-[0.6mm] kontrak-subclause-table">
                    <tbody>
                      {pt.subPoints.map((sp, sIdx) => {
                        const alpha = sp.label || `${getAlphaLabel(sIdx)}.`;
                        return (
                          <tr key={sp.id}>
                            <td className="align-top w-[5mm] pr-[1mm] text-left">{alpha}</td>
                            <td className="align-top text-justify">{sp.text}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

export const KontrakKerjaOfficialPrint: React.FC<KontrakKerjaOfficialPrintProps> = ({
  record,
  profile,
  fallbackTtdKsUrl,
  fallbackStempelUrl
}) => {
  const resolvedTtd = resolveDirectImageUrl(fallbackTtdKsUrl);
  const resolvedStempel = resolveDirectImageUrl(fallbackStempelUrl);

  const tanggalPembuatanLabel = formatTanggalIndoPanjang(record.tanggalPembuatan);
  const tanggalTtdLabel = formatTanggalIndoPanjang(record.tanggalTtd || record.tanggalPembuatan);

  const isTwoPagePrecision = record.modeHalaman === 'dua_halaman_presisi';
  const page1Pasals = isTwoPagePrecision
    ? record.pasalList.filter(p => p.nomor <= 4)
    : record.pasalList;
  const page2Pasals = isTwoPagePrecision
    ? record.pasalList.filter(p => p.nomor >= 5)
    : [];

  const renderSignaturesAndTembusan = () => (
    <>
      <p className="text-justify kontrak-closing">{record.teksPenutup}</p>

      {/* Blok Tanda Tangan Para Pihak */}
      <div className="kontrak-avoid-break kontrak-sign-block">
        <div className="grid grid-cols-2 gap-6">
          <div className="text-left font-normal">
            <div>Para Pihak,</div>
            <div className="mt-[0.5mm]">Pihak Pertama</div>
          </div>
          <div className="text-left pl-[8mm]">
            <div>
              {record.kotaTtd || profile.kota || 'Surabaya'}, {tanggalTtdLabel}
            </div>
            <div className="mt-[0.5mm]">Pihak Kedua</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 items-center">
          {/* Area TTD Pihak Pertama + Meterai Tempel Rp. 10.000 */}
          <div className="relative h-[24mm] flex items-center">
            {record.tampilkanMeterai && (
              <div className="inline-flex items-center justify-center border border-dashed border-slate-500 text-slate-600 text-[6.8pt] leading-tight text-center w-[21mm] h-[16mm] px-1 shrink-0 select-none">
                <span className="whitespace-pre-line font-semibold">
                  {record.labelMeterai || 'Meterai Tempel\nRp. 10.000'}
                </span>
              </div>
            )}

            {record.tampilkanTtdStempelKs && (
              <div className="relative ml-[1mm] flex items-center h-[22mm] w-[42mm] isolate">
                <div
                  className="absolute -left-[6mm] -top-[1mm] w-[20mm] h-[20mm] pointer-events-none select-none z-20 -rotate-6"
                  style={{ mixBlendMode: 'multiply', opacity: 0.88 }}
                >
                  {resolvedStempel ? (
                    <img
                      src={resolvedStempel}
                      alt="Stempel Sekolah"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <SchoolStampSvg schoolName={profile.namaSekolah} className="w-full h-full" />
                  )}
                </div>
                <div
                  className="relative z-10 pl-[4mm] pointer-events-none select-none"
                  style={{ mixBlendMode: 'multiply' }}
                >
                  {resolvedTtd ? (
                    <img
                      src={resolvedTtd}
                      alt="TTD Kepala Sekolah"
                      className="h-[15mm] max-w-[34mm] object-contain"
                    />
                  ) : (
                    <KepalaSekolahSignatureSvg className="w-[30mm] h-[14mm]" />
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Area TTD Pihak Kedua */}
          <div className="h-[24mm] pl-[8mm] flex items-center">
            {/* Dikosongkan untuk tanda tangan basah Pihak Kedua */}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 leading-snug">
          <div className="text-left">
            <div className="font-bold underline underline-offset-2">{record.pihakPertama.nama}</div>
            <div>NIP. {record.pihakPertama.nip}</div>
          </div>
          <div className="text-left pl-[8mm]">
            <div className="font-bold underline underline-offset-2">{record.pihakKedua.nama}</div>
            <div>&nbsp;</div>
          </div>
        </div>

        {/* Saksi 1 (+ optional Saksi 2) */}
        <div
          className={`mt-[4mm] ${
            record.tampilkanSaksi2 && record.saksi2?.nama
              ? 'grid grid-cols-2 gap-6'
              : 'flex justify-start'
          }`}
        >
          <div
            className={
              record.tampilkanSaksi2 && record.saksi2?.nama
                ? 'text-left'
                : 'text-left min-w-[72mm]'
            }
          >
            <div>Saksi 1</div>
            <div className="h-[15mm] flex items-center">
              {record.tampilkanTtdSaksi && (
                <RandomParafSignatureSvg
                  seedKey={`saksi1-${record.saksi1.nama}`}
                  rowIndex={11}
                  className="w-[28mm] h-[11mm]"
                />
              )}
            </div>
            <div className="font-bold underline underline-offset-2">{record.saksi1.nama}</div>
            {record.saksi1.nip && <div>NIP. {record.saksi1.nip}</div>}
          </div>

          {record.tampilkanSaksi2 && record.saksi2?.nama && (
            <div className="text-left pl-[8mm]">
              <div>Saksi 2</div>
              <div className="h-[15mm] flex items-center">
                {record.tampilkanTtdSaksi && (
                  <RandomParafSignatureSvg
                    seedKey={`saksi2-${record.saksi2.nama}`}
                    rowIndex={23}
                    className="w-[28mm] h-[11mm]"
                  />
                )}
              </div>
              <div className="font-bold underline underline-offset-2">{record.saksi2.nama}</div>
              {record.saksi2.nip && <div>NIP. {record.saksi2.nip}</div>}
            </div>
          )}
        </div>
      </div>

      {/* Tembusan */}
      {record.tembusanList.length > 0 && (
        <div className="kontrak-avoid-break kontrak-tembusan">
          <div className="font-semibold">Tembusan kepada :</div>
          <table className="border-collapse mt-[0.5mm]">
            <tbody>
              {record.tembusanList.map((item, idx) => (
                <tr key={`temb-${idx}`}>
                  <td className="align-top pr-[2mm] whitespace-nowrap">
                    {idx === 0 ? 'Yth.' : ''}
                  </td>
                  <td className="align-top pr-[1.5mm] text-right whitespace-nowrap">
                    {idx + 1}.
                  </td>
                  <td className="align-top">{item}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );

  return (
    <div
      className="kontrak-root text-black"
      style={{
        fontFamily: 'var(--pt-font, "Times New Roman", Times, serif)',
        lineHeight: 'var(--pt-lh, 1.32)'
      }}
    >
      {/* ==================== HALAMAN 1 ==================== */}
      <div className={isTwoPagePrecision && page2Pasals.length > 0 ? 'print-page-break' : ''}>
        <OfficialKopSurat profile={profile} compact />

        <div className="text-center kontrak-doc-header">
          <h1 className="font-bold uppercase tracking-wide underline underline-offset-[3px] kontrak-doc-title">
            {record.judulDokumen}
          </h1>
          {record.nomorKontrak.trim() && (
            <p className="kontrak-doc-nomor mt-[0.8mm]">Nomor : {record.nomorKontrak}</p>
          )}
        </div>

        {/* Metadata Hari / Tanggal / Waktu / Tempat */}
        <table className="border-collapse kontrak-meta-table">
          <tbody>
            <tr>
              <td className="w-[34mm] align-top">Pada Hari</td>
              <td className="w-[4mm] align-top">:</td>
              <td className="align-top font-semibold">{record.hari}</td>
            </tr>
            <tr>
              <td className="align-top">Tanggal</td>
              <td className="align-top">:</td>
              <td className="align-top font-semibold">{tanggalPembuatanLabel}</td>
            </tr>
            <tr>
              <td className="align-top">Waktu / Pukul</td>
              <td className="align-top">:</td>
              <td className="align-top">{record.waktuPukul}</td>
            </tr>
            <tr>
              <td className="align-top">Bertempat di</td>
              <td className="align-top">:</td>
              <td className="align-top">{record.tempatKesepakatan}</td>
            </tr>
          </tbody>
        </table>

        <p className="kontrak-lead">Telah dibuat dan disepakati Perjanjian Kerja antara :</p>

        {/* Pihak Pertama */}
        <table className="w-full border-collapse kontrak-party-table">
          <tbody>
            <tr>
              <td className="w-[8mm] align-top">(1)</td>
              <td className="w-[44mm] align-top">Nama</td>
              <td className="w-[4mm] align-top">:</td>
              <td className="align-top font-bold">{record.pihakPertama.nama}</td>
            </tr>
            <tr>
              <td />
              <td className="align-top">NIP</td>
              <td className="align-top">:</td>
              <td className="align-top">{record.pihakPertama.nip}</td>
            </tr>
            <tr>
              <td />
              <td className="align-top">Pangkat / Gol.</td>
              <td className="align-top">:</td>
              <td className="align-top">{record.pihakPertama.pangkatGolongan}</td>
            </tr>
            <tr>
              <td />
              <td className="align-top">Jabatan</td>
              <td className="align-top">:</td>
              <td className="align-top">{record.pihakPertama.jabatan}</td>
            </tr>
            <tr>
              <td />
              <td className="align-top">Unit Kerja</td>
              <td className="align-top">:</td>
              <td className="align-top">{record.pihakPertama.unitKerja}</td>
            </tr>
            <tr>
              <td />
              <td colSpan={3} className="align-top text-justify pt-[0.6mm]">
                {record.pihakPertama.keteranganKuasa}
                <div className="mt-[0.3mm]">
                  Selanjutnya disebut <strong>“Pihak Pertama”</strong>
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* Pihak Kedua */}
        <table className="w-full border-collapse kontrak-party-table mt-[2.2mm]">
          <tbody>
            <tr>
              <td className="w-[8mm] align-top">(2)</td>
              <td className="w-[44mm] align-top">Nama</td>
              <td className="w-[4mm] align-top">:</td>
              <td className="align-top font-bold">{record.pihakKedua.nama || '-'}</td>
            </tr>
            <tr>
              <td />
              <td className="align-top">Jenis Kelamin</td>
              <td className="align-top">:</td>
              <td className="align-top">{record.pihakKedua.jenisKelamin || '-'}</td>
            </tr>
            <tr>
              <td />
              <td className="align-top">Tempat / Tgl. Lahir</td>
              <td className="align-top">:</td>
              <td className="align-top">{record.pihakKedua.tempatTanggalLahir || '-'}</td>
            </tr>
            <tr>
              <td />
              <td className="align-top">Jabatan</td>
              <td className="align-top">:</td>
              <td className="align-top">{record.pihakKedua.jabatan || '-'}</td>
            </tr>
            <tr>
              <td />
              <td className="align-top">Alamat Rumah ( KTP )</td>
              <td className="align-top">:</td>
              <td className="align-top text-justify">{record.pihakKedua.alamatKtp || '-'}</td>
            </tr>
            <tr>
              <td />
              <td className="align-top">Alamat Rumah Domisili</td>
              <td className="align-top">:</td>
              <td className="align-top text-justify">
                {record.pihakKedua.alamatDomisili || '-'}
              </td>
            </tr>
            <tr>
              <td />
              <td className="align-top">No. Handphone</td>
              <td className="align-top">:</td>
              <td className="align-top">{record.pihakKedua.noHp || '-'}</td>
            </tr>
            <tr>
              <td />
              <td colSpan={3} className="align-top text-justify pt-[0.6mm]">
                Dalam hal ini bertindak untuk dan atas nama sendiri, yang selanjutnya disebut{' '}
                <strong>“Pihak Kedua”</strong>
              </td>
            </tr>
          </tbody>
        </table>

        <p className="text-justify kontrak-para-pihak">{record.teksPembukaParaPihak}</p>

        {/* Pasal 1-4 (or all Pasals if flowing mode) */}
        <div className="kontrak-pasal-stack">
          {page1Pasals.map(pasal => (
            <PasalBlock key={pasal.id} pasal={pasal} />
          ))}
        </div>

        {/* If flowing mode, render signatures & tembusan right after */}
        {!isTwoPagePrecision && renderSignaturesAndTembusan()}
      </div>

      {/* ==================== HALAMAN 2 (Pasal 5-8 + Tanda Tangan + Saksi + Tembusan) ==================== */}
      {isTwoPagePrecision && page2Pasals.length > 0 && (
        <div>
          <div className="kontrak-pasal-stack">
            {page2Pasals.map(pasal => (
              <PasalBlock key={pasal.id} pasal={pasal} />
            ))}
          </div>
          {renderSignaturesAndTembusan()}
        </div>
      )}
    </div>
  );
};
