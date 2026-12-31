import React from 'react';
import {
  SchoolProfile,
  SkpCapaianOrganisasi,
  SkpDocumentRecord,
  SkpPredikatKinerja,
  SkpRhkItem
} from '../types';
import {
  DEFAULT_ATASAN_PENILAI,
  formatPeriodePenilaianHeader,
  formatTanggalIndoId,
  getPanduanPerilakuBerakhlak
} from '../utils/skpPresets';
import { resolveDirectImageUrl } from './ExamCardBarcode';
import { GarudaEmblemImage } from './SkpCoverSheet';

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

const cellBorder: React.CSSProperties = {
  border: '1px solid #000000'
};

/**
 * Strip leading numeric prefix like "1. " from BerAKHLAK aspect name
 * to match exact PDF display ("Berorientasi Pelayanan", "Akuntabel", etc.).
 */
const cleanAspekLabel = (aspek: string): string => {
  return (aspek || '').replace(/^\d+\.\s*/, '').trim();
};

/**
 * Uppercase identity table identical to PDF 1 & PDF 2:
 * NO | PEGAWAI YANG DINILAI | NO | PEJABAT PENILAI KINERJA
 */
const DualIdentityTable: React.FC<{ skp: SkpDocumentRecord }> = ({ skp }) => (
  <table className="w-full border-collapse text-[8.4pt] leading-[1.28]" style={cellBorder}>
    <thead>
      <tr className="skp-header-tint">
        <th
          className="px-1 py-[3px] text-center font-normal uppercase"
          style={{ ...cellBorder, width: '3.8%' }}
        >
          NO
        </th>
        <th
          colSpan={2}
          className="px-2 py-[3px] text-center font-normal uppercase"
          style={{ ...cellBorder, width: '46.2%' }}
        >
          PEGAWAI YANG DINILAI
        </th>
        <th
          className="px-1 py-[3px] text-center font-normal uppercase"
          style={{ ...cellBorder, width: '3.8%' }}
        >
          NO
        </th>
        <th
          colSpan={2}
          className="px-2 py-[3px] text-center font-normal uppercase"
          style={{ ...cellBorder, width: '46.2%' }}
        >
          PEJABAT PENILAI KINERJA
        </th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td className="px-1 py-[2.5px] text-center align-top" style={cellBorder}>
          1
        </td>
        <td
          className="px-1.5 py-[2.5px] align-top uppercase"
          style={{ ...cellBorder, width: '13.2%' }}
        >
          NAMA
        </td>
        <td className="px-1.5 py-[2.5px] align-top" style={{ ...cellBorder, width: '33%' }}>
          {skp.pegawaiNama}
        </td>
        <td className="px-1 py-[2.5px] text-center align-top" style={cellBorder}>
          1
        </td>
        <td
          className="px-1.5 py-[2.5px] align-top uppercase"
          style={{ ...cellBorder, width: '13.2%' }}
        >
          NAMA
        </td>
        <td className="px-1.5 py-[2.5px] align-top" style={{ ...cellBorder, width: '33%' }}>
          {skp.penilaiNama}
        </td>
      </tr>
      <tr>
        <td className="px-1 py-[2.5px] text-center align-top" style={cellBorder}>
          2
        </td>
        <td className="px-1.5 py-[2.5px] align-top uppercase" style={cellBorder}>
          NIP
        </td>
        <td className="px-1.5 py-[2.5px] align-top tabular-nums" style={cellBorder}>
          {skp.pegawaiNip || '-'}
        </td>
        <td className="px-1 py-[2.5px] text-center align-top" style={cellBorder}>
          2
        </td>
        <td className="px-1.5 py-[2.5px] align-top uppercase" style={cellBorder}>
          NIP
        </td>
        <td className="px-1.5 py-[2.5px] align-top tabular-nums" style={cellBorder}>
          {skp.penilaiNip || '-'}
        </td>
      </tr>
      <tr>
        <td className="px-1 py-[2.5px] text-center align-top" style={cellBorder}>
          3
        </td>
        <td className="px-1.5 py-[2.5px] align-top uppercase" style={cellBorder}>
          PANGKAT/ GOL. RUANG
        </td>
        <td className="px-1.5 py-[2.5px] align-top" style={cellBorder}>
          {skp.pegawaiPangkatGol || '-'}
        </td>
        <td className="px-1 py-[2.5px] text-center align-top" style={cellBorder}>
          3
        </td>
        <td className="px-1.5 py-[2.5px] align-top uppercase" style={cellBorder}>
          PANGKAT/ GOL. RUANG
        </td>
        <td className="px-1.5 py-[2.5px] align-top" style={cellBorder}>
          {skp.penilaiPangkatGol || '-'}
        </td>
      </tr>
      <tr>
        <td className="px-1 py-[2.5px] text-center align-top" style={cellBorder}>
          4
        </td>
        <td className="px-1.5 py-[2.5px] align-top uppercase" style={cellBorder}>
          JABATAN
        </td>
        <td className="px-1.5 py-[2.5px] align-top" style={cellBorder}>
          {skp.pegawaiJabatan || '-'}
        </td>
        <td className="px-1 py-[2.5px] text-center align-top" style={cellBorder}>
          4
        </td>
        <td className="px-1.5 py-[2.5px] align-top uppercase" style={cellBorder}>
          JABATAN
        </td>
        <td className="px-1.5 py-[2.5px] align-top" style={cellBorder}>
          {skp.penilaiJabatan || '-'}
        </td>
      </tr>
      <tr>
        <td className="px-1 py-[2.5px] text-center align-top" style={cellBorder}>
          5
        </td>
        <td className="px-1.5 py-[2.5px] align-top uppercase" style={cellBorder}>
          UNIT KERJA
        </td>
        <td className="px-1.5 py-[2.5px] align-top" style={cellBorder}>
          {skp.pegawaiUnitKerja || '-'}
        </td>
        <td className="px-1 py-[2.5px] text-center align-top" style={cellBorder}>
          5
        </td>
        <td className="px-1.5 py-[2.5px] align-top uppercase" style={cellBorder}>
          UNIT KERJA
        </td>
        <td className="px-1.5 py-[2.5px] align-top" style={cellBorder}>
          {skp.penilaiUnitKerja || '-'}
        </td>
      </tr>
    </tbody>
  </table>
);

/**
 * Dual bottom signature block matching PDF 1, PDF 2 & PDF 3.
 * Supports optional Kepala Sekolah TTD + Stempel overlay.
 */
const DualSignatureBlock: React.FC<{
  skp: SkpDocumentRecord;
  kota: string;
  tanggalLabel: string;
  showDateOnLeft?: boolean;
  leftTitle?: string;
  rightTitle?: string;
  tampilkanTtdStempel: boolean;
  ttdKsUrl: string;
  stempelUrl: string;
  compactTopMargin?: boolean;
}> = ({
  skp,
  kota,
  tanggalLabel,
  showDateOnLeft = false,
  leftTitle = 'Pegawai yang Dinilai',
  rightTitle = 'Pejabat Penilai Kinerja',
  tampilkanTtdStempel,
  ttdKsUrl,
  stempelUrl,
  compactTopMargin = false
}) => (
  <div
    className={`skp-avoid-break grid grid-cols-2 gap-6 text-[8.8pt] leading-[1.35] text-black ${
      compactTopMargin ? 'mt-7' : 'mt-9'
    }`}
  >
    {/* Kiri: Pegawai yang Dinilai */}
    <div className="text-center flex flex-col items-center">
      <div className="h-[13pt]">{showDateOnLeft ? `${kota}, ${tanggalLabel}` : ''}</div>
      <div>{leftTitle}</div>
      <div className="h-[22mm]" />
      <div>{skp.pegawaiNama}</div>
      <div className="tabular-nums">{skp.pegawaiNip || '-'}</div>
    </div>

    {/* Kanan: Pejabat Penilai Kinerja */}
    <div className="text-center flex flex-col items-center">
      <div>
        {kota}, {tanggalLabel}
      </div>
      <div>{rightTitle}</div>
      <div className="relative h-[22mm] w-full flex items-center justify-center">
        {tampilkanTtdStempel && (ttdKsUrl || stempelUrl) && (
          <div className="relative flex items-center justify-center w-[48mm] h-[22mm] pointer-events-none">
            {stempelUrl && (
              <img
                src={stempelUrl}
                alt="Stempel Sekolah"
                referrerPolicy="no-referrer"
                className="w-[24mm] h-[24mm] object-contain opacity-85 mix-blend-multiply -mr-7"
              />
            )}
            {ttdKsUrl && (
              <img
                src={ttdKsUrl}
                alt="Tanda Tangan Kepala Sekolah"
                referrerPolicy="no-referrer"
                className="w-[34mm] h-[18mm] object-contain mix-blend-multiply relative z-10"
              />
            )}
          </div>
        )}
      </div>
      <div>{skp.penilaiNama}</div>
      <div className="tabular-nums">{skp.penilaiNip || '-'}</div>
    </div>
  </div>
);

/**
 * Vector SVG Distribution Curve matching PDF 2 (Form Penilaian SKP):
 * Y-axis: Frekuensi Pegawai (0 - 25000)
 * X-axis: Predikat Kinerja Pegawai (Sangat Kurang, Kurang/Misconduct, Butuh Perbaikan, Baik, Sangat Baik)
 * Kurva Ideal (green dashed) & Kurva Real (blue solid)
 */
const DistributionCurveSvg: React.FC<{
  capaianOrganisasi: SkpCapaianOrganisasi;
  predikatPegawai: SkpPredikatKinerja;
}> = ({ capaianOrganisasi, predikatPegawai }) => {
  const w = 520;
  const h = 215;
  const padL = 62;
  const padR = 24;
  const padT = 22;
  const padB = 56;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  // Ideal curve points [Sangat Kurang, Kurang/Misconduct, Butuh Perbaikan, Baik, Sangat Baik] (max 25000)
  const idealMap: Record<SkpCapaianOrganisasi, number[]> = {
    Istimewa: [400, 1200, 4000, 12500, 23800],
    Baik: [1100, 3200, 9600, 24000, 9800],
    'Butuh Perbaikan': [2000, 6200, 21000, 10500, 2800],
    Kurang: [5500, 20000, 9000, 3200, 900],
    'Sangat Kurang': [21500, 9500, 3500, 1200, 350]
  };

  // Real curve reflects overall distribution anchored smoothly around the employee's predicate
  const realMap: Record<SkpPredikatKinerja, number[]> = {
    'Sangat Baik': [200, 200, 1600, 10800, 13200],
    Baik: [150, 150, 1500, 10400, 12200],
    'Butuh Perbaikan': [400, 2400, 12800, 6200, 1800],
    Kurang: [1800, 12600, 5600, 1800, 400],
    'Sangat Kurang': [12400, 5200, 1400, 350, 150]
  };

  const idealPts = idealMap[capaianOrganisasi] || idealMap.Baik;
  const realPts = realMap[predikatPegawai] || realMap.Baik;

  const toCoords = (vals: number[]) =>
    vals.map((v, i) => ({
      x: padL + (i / (vals.length - 1)) * plotW,
      y: padT + plotH - (Math.max(0, Math.min(25000, v)) / 25000) * plotH
    }));

  // Smooth Catmull-Rom to cubic Bezier path
  const smoothPath = (pts: { x: number; y: number }[]) => {
    if (pts.length < 2) return '';
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = Math.min(padT + plotH, Math.max(padT, p1.y + (p2.y - p0.y) / 6));
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = Math.min(padT + plotH, Math.max(padT, p2.y - (p3.y - p1.y) / 6));
      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  };

  const yTicks = [0, 5000, 10000, 15000, 20000, 25000];
  const xLabels: [string, string][] = [
    ['Sangat', 'Kurang'],
    ['Kurang/', 'Misconduct'],
    ['Butuh Perbaikan', ''],
    ['Baik', ''],
    ['Sangat', 'Baik']
  ];

  const idealCoords = toCoords(idealPts);
  const realCoords = toCoords(realPts);

  return (
    <div className="flex flex-col items-center py-2">
      <div className="text-center text-[8.8pt] uppercase tracking-[0.02em] leading-[1.35] mb-1.5">
        <div>KURVA DISTRIBUSI PREDIKAT KINERJA PEGAWAI DENGAN</div>
        <div>CAPAIAN KINERJA ORGANISASI {capaianOrganisasi.toUpperCase()}</div>
      </div>

      <div className="bg-white px-3 pt-2 pb-1.5 border border-[#e5e7eb]">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="w-[148mm] max-w-full h-auto block"
          role="img"
          aria-label={`Kurva Distribusi Predikat Kinerja Pegawai dengan Capaian Kinerja Organisasi ${capaianOrganisasi}`}
        >
          {/* Horizontal grid lines */}
          {yTicks.map(t => {
            const y = padT + plotH - (t / 25000) * plotH;
            return (
              <g key={`y-${t}`}>
                <line
                  x1={padL}
                  y1={y}
                  x2={padL + plotW}
                  y2={y}
                  stroke={t === 0 ? '#666666' : '#e2e8f0'}
                  strokeWidth={t === 0 ? 1 : 0.7}
                  strokeDasharray={t === 0 ? undefined : '2 2'}
                />
                <line x1={padL - 4} y1={y} x2={padL} y2={y} stroke="#444444" strokeWidth={0.9} />
                <text
                  x={padL - 7}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="9.5"
                  fill="#222222"
                  fontFamily="Bookman Old Style, Georgia, serif"
                >
                  {t}
                </text>
              </g>
            );
          })}

          {/* Vertical grid lines */}
          {xLabels.map((lbl, i) => {
            const x = padL + (i / (xLabels.length - 1)) * plotW;
            return (
              <g key={`x-${i}-${lbl[0]}-${lbl[1]}`}>
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={padT + plotH}
                  stroke={i === 0 ? '#666666' : '#e2e8f0'}
                  strokeWidth={i === 0 ? 1 : 0.7}
                  strokeDasharray={i === 0 ? undefined : '2 2'}
                />
                <line
                  x1={x}
                  y1={padT + plotH}
                  x2={x}
                  y2={padT + plotH + 4}
                  stroke="#444444"
                  strokeWidth={0.9}
                />
                <text
                  x={x}
                  y={padT + plotH + 15}
                  textAnchor="middle"
                  fontSize="9.5"
                  fill="#222222"
                  fontFamily="Bookman Old Style, Georgia, serif"
                >
                  {lbl[0]}
                </text>
                {lbl[1] && (
                  <text
                    x={x}
                    y={padT + plotH + 26}
                    textAnchor="middle"
                    fontSize="9.5"
                    fill="#222222"
                    fontFamily="Bookman Old Style, Georgia, serif"
                  >
                    {lbl[1]}
                  </text>
                )}
              </g>
            );
          })}

          {/* Right & top box edges */}
          <rect
            x={padL}
            y={padT}
            width={plotW}
            height={plotH}
            fill="none"
            stroke="#d1d5db"
            strokeWidth="0.7"
          />

          {/* Y axis title */}
          <text
            transform={`translate(18, ${padT + plotH / 2}) rotate(-90)`}
            textAnchor="middle"
            fontSize="9.5"
            fill="#111111"
            fontFamily="Bookman Old Style, Georgia, serif"
          >
            Frekuensi Pegawai
          </text>

          {/* X axis title */}
          <text
            x={padL + plotW / 2}
            y={padT + plotH + 44}
            textAnchor="middle"
            fontSize="9.5"
            fill="#111111"
            fontFamily="Bookman Old Style, Georgia, serif"
          >
            Predikat Kinerja Pegawai
          </text>

          {/* Kurva Ideal (green dashed) */}
          <path
            d={smoothPath(idealCoords)}
            fill="none"
            stroke="#6bb36b"
            strokeWidth="1.6"
            strokeDasharray="4 3"
          />
          {idealCoords.map((pt, i) => (
            <circle key={`ic-${i}`} cx={pt.x} cy={pt.y} r="1.8" fill="#6bb36b" />
          ))}

          {/* Kurva Real (blue solid) */}
          <path
            d={smoothPath(realCoords)}
            fill="none"
            stroke="#1e22aa"
            strokeWidth="1.5"
          />
          {realCoords.map((pt, i) => (
            <circle key={`rc-${i}`} cx={pt.x} cy={pt.y} r="1.8" fill="#1e22aa" />
          ))}
        </svg>

        {/* Legend centered bottom */}
        <div className="flex items-center justify-center gap-4 text-[8pt] mt-0.5 text-black">
          <span className="inline-flex items-center gap-1">
            <span
              className="inline-block w-2 h-2"
              style={{ backgroundColor: '#6bb36b' }}
            />
            Kurva Ideal
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="inline-block w-2 h-2"
              style={{ backgroundColor: '#1e22aa' }}
            />
            Kurva Real
          </span>
        </div>
      </div>
    </div>
  );
};

/**
 * Renders RHK rows for either Rencana SKP (6 cols) or Evaluasi Kinerja (8 cols).
 * Matches exact official PDF layout including `Indikator : ...` inside column (2).
 */
const renderRhkRowsOfficial = (
  list: SkpRhkItem[],
  mode: 'rencana' | 'evaluasi',
  startIndex: number
) => {
  const colSpan = mode === 'rencana' ? 6 : 8;
  if (list.length === 0) {
    return (
      <tr>
        <td
          colSpan={colSpan}
          className="px-2 py-2 text-center italic text-[#333333]"
          style={cellBorder}
        >
          - Tidak ada rencana hasil kerja pada kategori ini -
        </td>
      </tr>
    );
  }

  return list.map((rhk, idx) => {
    const indicators =
      rhk.indikatorList.length > 0
        ? rhk.indikatorList
        : [
            {
              id: `${rhk.id}-empty`,
              aspek: 'Kualitas' as const,
              indikator: '-',
              target: '100%',
              realisasi: '',
              capaianPersen: 100,
              umpanBalik: ''
            }
          ];

    return indicators.map((ind, iIdx) => {
      const verifiedCount = rhk.buktiDukungList.filter(
        b => b.statusVerifikasi === 'Terbaca & Valid'
      ).length;
      const customRealisasi = (ind.realisasi || '').trim();
      const realisasiDisplay =
        customRealisasi && customRealisasi !== '-'
          ? customRealisasi
          : 'Realisasi berdasarkan capaian yang disetujui atasan dalam platform';

      const umpanBalikText = (ind.umpanBalik || '').replace(/^[👍\s]+/, '').trim();

      return (
        <tr key={`${rhk.id}-${ind.id}-${iIdx}`} className="skp-avoid-split align-top">
          {iIdx === 0 && (
            <>
              <td
                rowSpan={indicators.length}
                className="px-1 py-1.5 text-center align-top"
                style={cellBorder}
              >
                {startIndex + idx + 1}
              </td>
              <td
                rowSpan={indicators.length}
                className="px-1.5 py-1.5 align-top leading-[1.32]"
                style={cellBorder}
              >
                <div>{rhk.rhkAtasan || '-'}</div>
                {rhk.indikatorAtasan?.trim() && (
                  <div className="mt-2.5">
                    Indikator : {rhk.indikatorAtasan.trim()}
                  </div>
                )}
              </td>
              <td
                rowSpan={indicators.length}
                className="px-1.5 py-1.5 align-top leading-[1.32]"
                style={cellBorder}
              >
                {rhk.rencanaHasilKerja}
              </td>
            </>
          )}

          <td className="px-1.5 py-1.5 text-center align-top" style={cellBorder}>
            {ind.aspek}
          </td>
          <td className="px-1.5 py-1.5 align-top leading-[1.32]" style={cellBorder}>
            {ind.indikator}
          </td>
          <td className="px-1.5 py-1.5 text-center align-top" style={cellBorder}>
            {ind.target}
          </td>

          {mode === 'evaluasi' && (
            <>
              <td
                className="px-1.5 py-1.5 text-center align-top leading-[1.28]"
                style={cellBorder}
              >
                <div>{realisasiDisplay}</div>
                {verifiedCount > 0 && (
                  <div className="text-[7.2pt] text-[#333333] mt-1">
                    ({verifiedCount} bukti dukung disetujui)
                  </div>
                )}
              </td>
              <td
                className="px-1.5 py-1.5 align-top leading-[1.28]"
                style={cellBorder}
              >
                <div className="font-bold">
                  Pimpinan:{' '}
                  <span aria-hidden="true" className="font-normal">
                    &#128077;
                  </span>
                </div>
                {umpanBalikText && (
                  <div className="mt-0.5 text-[7.8pt]">{umpanBalikText}</div>
                )}
              </td>
            </>
          )}
        </tr>
      );
    });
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
  const kota = profile.kota || 'Surabaya';
  const periodeHeader = formatPeriodePenilaianHeader(skp.periode, skp.tahun);
  const periodeEvaluasi = (skp.periodeEvaluasiLabel || 'Final').trim() || 'Final';
  const pendekatanUpper = (skp.pendekatan || 'Kuantitatif').toUpperCase();
  const tglPenetapan = formatTanggalIndoId(
    skp.tanggalPenetapanSkp,
    `2 Januari ${skp.tahun}`
  );
  const tglEvaluasi = formatTanggalIndoId(
    skp.tanggalEvaluasiSkp,
    `31 Desember ${skp.tahun}`
  );

  const rhkUtama = skp.rhkList.filter(r => r.jenis === 'Utama');
  const rhkTambahan = skp.rhkList.filter(r => r.jenis === 'Tambahan');
  const capaianOrganisasi: SkpCapaianOrganisasi =
    skp.capaianKinerjaOrganisasi || 'Baik';

  const ttdKsUrl = resolveDirectImageUrl(
    profile.ttdKsUrl || fallbackTtdKsUrl || ''
  );
  const stempelUrl = resolveDirectImageUrl(
    profile.stempelUrl || fallbackStempelUrl || ''
  );

  const atasanNama = skp.atasanPenilaiNama || DEFAULT_ATASAN_PENILAI.nama;
  const atasanNip = skp.atasanPenilaiNip || DEFAULT_ATASAN_PENILAI.nip;
  const atasanPangkat =
    skp.atasanPenilaiPangkatGol || DEFAULT_ATASAN_PENILAI.pangkatGol;
  const atasanJabatan =
    skp.atasanPenilaiJabatan || DEFAULT_ATASAN_PENILAI.jabatan;
  const atasanUnitKerja =
    skp.atasanPenilaiUnitKerja || DEFAULT_ATASAN_PENILAI.unitKerja;

  const hasAfterRencana = showEvaluasiKinerja || showDokumenEvaluasi;
  const hasAfterEvaluasi = showDokumenEvaluasi;

  return (
    <div className="space-y-6">
      {/* ====================================================================
          DOKUMEN 1: SASARAN KINERJA PEGAWAI (RENCANA SKP) — A4 LANDSCAPE
          Persis sesuai format PDF "Rencana SKP 2026"
          ==================================================================== */}
      {showRencanaSkp && (
        <div
          className={`print-container skp-print-landscape-wrap ${
            hasAfterRencana ? 'skp-page-break-after' : ''
          }`}
        >
          <div className="skp-a4-sheet-landscape skp-official-serif text-[8.4pt]">
            {/* Judul Resmi 3 Baris */}
            <div className="text-center text-[10pt] leading-[1.35] uppercase mb-3">
              <div>SASARAN KINERJA PEGAWAI</div>
              <div>PENDEKATAN HASIL KERJA {pendekatanUpper}</div>
              <div>BAGI PEJABAT ADMINISTRASI DAN PEJABAT FUNGSIONAL</div>
            </div>

            {/* Baris Meta Instansi & Periode */}
            <div className="flex items-end justify-between gap-4 text-[8.6pt] uppercase mb-1">
              <div>PEMERINTAH PROVINSI JAWA TIMUR</div>
              <div className="text-right">PERIODE PENILAIAN: {periodeHeader}</div>
            </div>

            {/* Tabel Identitas Pegawai & Pejabat Penilai */}
            <DualIdentityTable skp={skp} />

            {/* Tabel HASIL KERJA (6 Kolom, header berulang di setiap halaman A4 Landscape) */}
            <table
              className="skp-repeat-table text-[8.2pt] leading-[1.3]"
              style={{ ...cellBorder, borderTop: 'none' }}
            >
              <thead>
                <tr className="skp-header-tint">
                  <th
                    colSpan={6}
                    className="px-1.5 py-[2.5px] text-left font-normal uppercase"
                    style={cellBorder}
                  >
                    HASIL KERJA
                  </th>
                </tr>
                <tr className="skp-header-tint">
                  <th
                    className="px-1 py-[3px] text-center font-normal uppercase"
                    style={{ ...cellBorder, width: '3.8%' }}
                  >
                    NO
                  </th>
                  <th
                    className="px-1.5 py-[3px] text-center font-normal uppercase"
                    style={{ ...cellBorder, width: '28.2%' }}
                  >
                    RENCANA HASIL KERJA PIMPINAN YANG DIINTERVENSI
                  </th>
                  <th
                    className="px-1.5 py-[3px] text-center font-normal uppercase"
                    style={{ ...cellBorder, width: '26%' }}
                  >
                    RENCANA HASIL KERJA
                  </th>
                  <th
                    className="px-1 py-[3px] text-center font-normal uppercase"
                    style={{ ...cellBorder, width: '8%' }}
                  >
                    ASPEK
                  </th>
                  <th
                    className="px-1.5 py-[3px] text-center font-normal uppercase"
                    style={{ ...cellBorder, width: '25%' }}
                  >
                    INDIKATOR KINERJA INDIVIDU
                  </th>
                  <th
                    className="px-1 py-[3px] text-center font-normal uppercase"
                    style={{ ...cellBorder, width: '9%' }}
                  >
                    TARGET
                  </th>
                </tr>
                <tr className="skp-header-tint">
                  {['(1)', '(2)', '(3)', '(4)', '(5)', '(6)'].map(num => (
                    <th
                      key={num}
                      className="px-1 py-[1.5px] text-center font-normal"
                      style={cellBorder}
                    >
                      {num}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="skp-header-tint">
                  <td colSpan={6} className="px-1.5 py-[2px] uppercase" style={cellBorder}>
                    UTAMA
                  </td>
                </tr>
                {renderRhkRowsOfficial(rhkUtama, 'rencana', 0)}
                <tr className="skp-header-tint">
                  <td colSpan={6} className="px-1.5 py-[2px] uppercase" style={cellBorder}>
                    TAMBAHAN
                  </td>
                </tr>
                {renderRhkRowsOfficial(rhkTambahan, 'rencana', rhkUtama.length)}
              </tbody>
            </table>

            {/* Tabel PERILAKU KERJA (BerAKHLAK, tanpa terpotong di pergantian halaman) */}
            <table
              className="skp-repeat-table text-[8.2pt] leading-[1.3]"
              style={{ ...cellBorder, borderTop: 'none' }}
            >
              <thead>
                <tr className="skp-header-tint">
                  <th
                    colSpan={3}
                    className="px-1.5 py-[2.5px] text-left font-normal uppercase"
                    style={cellBorder}
                  >
                    PERILAKU KERJA
                  </th>
                </tr>
              </thead>
              {skp.perilakuList.map((item, idx) => {
                const panduan = getPanduanPerilakuBerakhlak(item.aspek);
                return (
                  <tbody key={`rp-${item.aspek}`} className="skp-avoid-split">
                    <tr>
                      <td
                        rowSpan={2}
                        className="px-1 py-1 text-center align-top"
                        style={{ ...cellBorder, width: '3.8%' }}
                      >
                        {idx + 1}
                      </td>
                      <td
                        colSpan={2}
                        className="px-1.5 py-1 align-top"
                        style={{ ...cellBorder, width: '96.2%' }}
                      >
                        {cleanAspekLabel(item.aspek)}
                      </td>
                    </tr>
                    <tr>
                      <td
                        className="px-1.5 py-1 align-top"
                        style={{ ...cellBorder, width: '48.1%' }}
                      >
                        {panduan.length > 0 ? (
                          <div className="space-y-0">
                            {panduan.map(line => (
                              <div key={line}>- {line}</div>
                            ))}
                          </div>
                        ) : (
                          <span>-</span>
                        )}
                      </td>
                      <td
                        className="px-1.5 py-1 align-top"
                        style={{ ...cellBorder, width: '48.1%' }}
                      >
                        <div>Ekspektasi Khusus Pimpinan:</div>
                        <div>{item.ekspektasiKhusus || '-'}</div>
                      </td>
                    </tr>
                  </tbody>
                );
              })}
            </table>

            {/* Tanda Tangan Ganda Bawah */}
            <DualSignatureBlock
              skp={skp}
              kota={kota}
              tanggalLabel={tglPenetapan}
              showDateOnLeft={false}
              tampilkanTtdStempel={tampilkanTtdStempel}
              ttdKsUrl={ttdKsUrl}
              stempelUrl={stempelUrl}
            />
          </div>
        </div>
      )}

      {/* ====================================================================
          DOKUMEN 2: EVALUASI KINERJA PEGAWAI (FORM PENILAIAN SKP) — A4 LANDSCAPE
          Persis sesuai format PDF "Form Penilaian SKP - Final 2026"
          ==================================================================== */}
      {showEvaluasiKinerja && (
        <div
          className={`print-container skp-print-landscape-wrap ${
            hasAfterEvaluasi ? 'skp-page-break-after' : ''
          }`}
        >
          <div className="skp-a4-sheet-landscape skp-official-serif text-[8.2pt]">
            {/* Judul Resmi */}
            <div className="text-center text-[10pt] leading-[1.35] mb-3">
              <div className="uppercase">EVALUASI KINERJA PEGAWAI</div>
              <div className="uppercase">PENDEKATAN HASIL KERJA {pendekatanUpper}</div>
              <div className="mt-2.5">PERIODE: {periodeEvaluasi}</div>
            </div>

            {/* Baris Meta Instansi & Periode */}
            <div className="flex items-end justify-between gap-4 text-[8.6pt] uppercase mb-1">
              <div>PEMERINTAH PROVINSI JAWA TIMUR</div>
              <div className="text-right">PERIODE PENILAIAN: {periodeHeader}</div>
            </div>

            {/* Tabel Identitas Pegawai & Pejabat Penilai */}
            <DualIdentityTable skp={skp} />

            {/* Blok CAPAIAN KINERJA ORGANISASI & POLA DISTRIBUSI */}
            <table
              className="w-full border-collapse text-[8.2pt] leading-[1.3]"
              style={{ ...cellBorder, borderTop: 'none' }}
            >
              <tbody>
                <tr className="skp-header-tint">
                  <td className="px-1.5 py-[3px]" style={cellBorder}>
                    <div className="font-bold uppercase">CAPAIAN KINERJA ORGANISASI</div>
                    <div className="uppercase">{capaianOrganisasi.toUpperCase()}</div>
                  </td>
                </tr>
                <tr className="skp-header-tint skp-avoid-split">
                  <td className="px-1.5 pt-1 pb-2" style={cellBorder}>
                    <div className="font-bold uppercase mb-1">POLA DISTRIBUSI:</div>
                    <DistributionCurveSvg
                      capaianOrganisasi={capaianOrganisasi}
                      predikatPegawai={skp.predikatKinerja}
                    />
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Pemisah halaman bersih sebelum tabel 8 kolom HASIL KERJA jika muat 1 halaman untuk kurva */}
            <div className="skp-page-break-after" />

            {/* Tabel HASIL KERJA (8 Kolom, header berulang di setiap halaman A4 Landscape) */}
            <table
              className="skp-repeat-table text-[7.9pt] leading-[1.28]"
              style={cellBorder}
            >
              <thead>
                <tr className="skp-header-tint">
                  <th
                    colSpan={8}
                    className="px-1.5 py-[2.5px] text-left font-normal uppercase"
                    style={cellBorder}
                  >
                    HASIL KERJA
                  </th>
                </tr>
                <tr className="skp-header-tint">
                  <th
                    className="px-1 py-[3px] text-center font-normal uppercase"
                    style={{ ...cellBorder, width: '3%' }}
                  >
                    NO
                  </th>
                  <th
                    className="px-1.5 py-[3px] text-center font-normal uppercase"
                    style={{ ...cellBorder, width: '21.5%' }}
                  >
                    RENCANA HASIL KERJA PIMPINAN YANG DIINTERVENSI
                  </th>
                  <th
                    className="px-1.5 py-[3px] text-center font-normal uppercase"
                    style={{ ...cellBorder, width: '17.5%' }}
                  >
                    RENCANA HASIL KERJA
                  </th>
                  <th
                    className="px-1 py-[3px] text-center font-normal uppercase"
                    style={{ ...cellBorder, width: '6.5%' }}
                  >
                    ASPEK
                  </th>
                  <th
                    className="px-1.5 py-[3px] text-center font-normal uppercase"
                    style={{ ...cellBorder, width: '17.5%' }}
                  >
                    INDIKATOR KINERJA INDIVIDU
                  </th>
                  <th
                    className="px-1 py-[3px] text-center font-normal uppercase"
                    style={{ ...cellBorder, width: '6.5%' }}
                  >
                    TARGET
                  </th>
                  <th
                    className="px-1.5 py-[3px] text-center font-normal uppercase"
                    style={{ ...cellBorder, width: '13.5%' }}
                  >
                    REALISASI BERDASARKAN BUKTI DUKUNG
                  </th>
                  <th
                    className="px-1.5 py-[3px] text-center font-normal uppercase"
                    style={{ ...cellBorder, width: '14%' }}
                  >
                    UMPAN BALIK BERKELANJUTAN BERDASARKAN BUKTI DUKUNG
                  </th>
                </tr>
                <tr className="skp-header-tint">
                  {['(1)', '(2)', '(3)', '(4)', '(5)', '(6)', '(7)', '(8)'].map(num => (
                    <th
                      key={num}
                      className="px-1 py-[1.5px] text-center font-normal"
                      style={cellBorder}
                    >
                      {num}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="skp-header-tint">
                  <td colSpan={8} className="px-1.5 py-[2px] uppercase" style={cellBorder}>
                    UTAMA
                  </td>
                </tr>
                {renderRhkRowsOfficial(rhkUtama, 'evaluasi', 0)}
                <tr className="skp-header-tint">
                  <td colSpan={8} className="px-1.5 py-[2px] uppercase" style={cellBorder}>
                    TAMBAHAN
                  </td>
                </tr>
                {renderRhkRowsOfficial(rhkTambahan, 'evaluasi', rhkUtama.length)}
                <tr className="skp-header-tint skp-avoid-split">
                  <td colSpan={8} className="px-1.5 py-[3px]" style={cellBorder}>
                    <div className="font-bold uppercase">RATING HASIL KERJA</div>
                    <div className="uppercase">{skp.ratingHasilKerja.toUpperCase()}</div>
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Tabel PERILAKU KERJA dengan Kolom Umpan Balik */}
            <table
              className="skp-repeat-table text-[8pt] leading-[1.28]"
              style={{ ...cellBorder, borderTop: 'none' }}
            >
              <thead>
                <tr className="skp-header-tint">
                  <th
                    colSpan={3}
                    className="px-1.5 py-[3px] text-left font-normal uppercase align-top"
                    style={{ ...cellBorder, width: '82%' }}
                  >
                    PERILAKU KERJA
                  </th>
                  <th
                    className="px-1.5 py-[3px] text-center font-normal uppercase align-middle"
                    style={{ ...cellBorder, width: '18%' }}
                  >
                    UMPAN BALIK BERKELANJUTAN BERDASARKAN BUKTI DUKUNG
                  </th>
                </tr>
              </thead>
              {skp.perilakuList.map((item, idx) => {
                const panduan = getPanduanPerilakuBerakhlak(item.aspek);
                return (
                  <tbody key={`ep-${item.aspek}`} className="skp-avoid-split">
                    <tr>
                      <td
                        rowSpan={2}
                        className="px-1 py-1 text-center align-top"
                        style={{ ...cellBorder, width: '3%' }}
                      >
                        {idx + 1}
                      </td>
                      <td
                        colSpan={3}
                        className="px-1.5 py-1 align-top"
                        style={{ ...cellBorder, width: '97%' }}
                      >
                        {cleanAspekLabel(item.aspek)}
                      </td>
                    </tr>
                    <tr>
                      <td
                        className="px-1.5 py-1 align-top"
                        style={{ ...cellBorder, width: '41%' }}
                      >
                        {panduan.length > 0 ? (
                          <div className="space-y-0">
                            {panduan.map(line => (
                              <div key={line}>- {line}</div>
                            ))}
                          </div>
                        ) : (
                          <span>-</span>
                        )}
                      </td>
                      <td
                        className="px-1.5 py-1 align-top"
                        style={{ ...cellBorder, width: '38%' }}
                      >
                        <div>Ekspektasi Khusus Pimpinan:</div>
                        <div>{item.ekspektasiKhusus || '-'}</div>
                      </td>
                      <td
                        className="px-1.5 py-1 align-top"
                        style={{ ...cellBorder, width: '18%' }}
                      >
                        {item.umpanBalik || ''}
                      </td>
                    </tr>
                  </tbody>
                );
              })}
              <tbody>
                <tr className="skp-header-tint skp-avoid-split">
                  <td colSpan={4} className="px-1.5 py-[3px]" style={cellBorder}>
                    <div className="font-bold uppercase">RATING PERILAKU KERJA</div>
                    <div className="uppercase">{skp.ratingPerilaku.toUpperCase()}</div>
                  </td>
                </tr>
                <tr className="skp-header-tint skp-avoid-split">
                  <td colSpan={4} className="px-1.5 py-[3px]" style={cellBorder}>
                    <div className="font-bold uppercase">PREDIKAT KINERJA PEGAWAI</div>
                    <div className="uppercase">{skp.predikatKinerja.toUpperCase()}</div>
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Tanda Tangan Ganda Bawah */}
            <DualSignatureBlock
              skp={skp}
              kota={kota}
              tanggalLabel={tglEvaluasi}
              showDateOnLeft={false}
              tampilkanTtdStempel={tampilkanTtdStempel}
              ttdKsUrl={ttdKsUrl}
              stempelUrl={stempelUrl}
            />
          </div>
        </div>
      )}

      {/* ====================================================================
          DOKUMEN 3: DOKUMEN EVALUASI KINERJA PEGAWAI (DEKP) — A4 PORTRAIT (1 HALAMAN)
          Persis sesuai format PDF "Dokumen Evaluasi Kinerja - Final 2026"
          ==================================================================== */}
      {showDokumenEvaluasi && (
        <div className="print-container skp-print-portrait-wrap">
          <div className="skp-a4-sheet-portrait skp-single-a4-page skp-official-serif text-[9.4pt] leading-[1.35]">
            {/* Lambang Negara Garuda Pancasila di Tengah Atas */}
            <div className="flex justify-center pt-1 mb-4">
              <GarudaEmblemImage
                resetKey={skp.id}
                size={96}
                className="w-[24mm] h-[24mm] object-contain block mx-auto bg-white"
              />
            </div>

            {/* Judul Resmi DEKP */}
            <div className="text-center text-[10.5pt] leading-[1.4] uppercase mb-5">
              <div>DOKUMEN EVALUASI KINERJA PEGAWAI</div>
              <div className="mt-3">PERIODE : {periodeEvaluasi.toUpperCase()}</div>
            </div>

            {/* Meta Bar Kiri-Kanan */}
            <div className="grid grid-cols-2 gap-4 text-[9pt] uppercase mb-1.5 items-end">
              <div>PEMERINTAH PROVINSI JAWA TIMUR</div>
              <div className="leading-[1.35]">
                <div>PERIODE PENILAIAN:</div>
                <div>{periodeHeader}</div>
              </div>
            </div>

            {/* Tabel Utama 4 Kolom (1. sampai 5.) persis sesuai PDF */}
            <table className="w-full border-collapse text-[9.2pt] leading-[1.38]" style={cellBorder}>
              <tbody>
                {/* 1. PEGAWAI YANG DINILAI */}
                <tr className="skp-header-tint">
                  <td
                    rowSpan={6}
                    className="px-1.5 py-[3px] align-top"
                    style={{ ...cellBorder, width: '7%' }}
                  >
                    1.
                  </td>
                  <td
                    colSpan={3}
                    className="px-2 py-[3px] uppercase"
                    style={cellBorder}
                  >
                    PEGAWAI YANG DINILAI
                  </td>
                </tr>
                {[
                  ['NAMA', skp.pegawaiNama],
                  ['NIP', skp.pegawaiNip || '-'],
                  ['PANGKAT/GOL RUANG', skp.pegawaiPangkatGol || '-'],
                  ['JABATAN', skp.pegawaiJabatan || '-'],
                  ['UNIT KERJA', skp.pegawaiUnitKerja || '-']
                ].map(([label, val]) => (
                  <tr key={`dekp-p-${label}`}>
                    <td
                      className="px-2 py-[3px] uppercase"
                      style={{ ...cellBorder, width: '34%' }}
                    >
                      {label}
                    </td>
                    <td
                      className="px-1.5 py-[3px] text-center"
                      style={{ ...cellBorder, width: '3%' }}
                    >
                      :
                    </td>
                    <td
                      className={`px-2 py-[3px] ${label === 'NIP' ? 'tabular-nums' : ''}`}
                      style={{ ...cellBorder, width: '56%' }}
                    >
                      {val}
                    </td>
                  </tr>
                ))}

                {/* 2. PEJABAT PENILAI KINERJA */}
                <tr className="skp-header-tint">
                  <td
                    rowSpan={6}
                    className="px-1.5 py-[3px] align-top"
                    style={cellBorder}
                  >
                    2.
                  </td>
                  <td colSpan={3} className="px-2 py-[3px] uppercase" style={cellBorder}>
                    PEJABAT PENILAI KINERJA
                  </td>
                </tr>
                {[
                  ['NAMA', skp.penilaiNama],
                  ['NIP', skp.penilaiNip || '-'],
                  ['PANGKAT/GOL RUANG', skp.penilaiPangkatGol || '-'],
                  ['JABATAN', skp.penilaiJabatan || '-'],
                  ['UNIT KERJA', skp.penilaiUnitKerja || '-']
                ].map(([label, val]) => (
                  <tr key={`dekp-k-${label}`}>
                    <td className="px-2 py-[3px] uppercase" style={cellBorder}>
                      {label}
                    </td>
                    <td className="px-1.5 py-[3px] text-center" style={cellBorder}>
                      :
                    </td>
                    <td
                      className={`px-2 py-[3px] ${label === 'NIP' ? 'tabular-nums' : ''}`}
                      style={cellBorder}
                    >
                      {val}
                    </td>
                  </tr>
                ))}

                {/* 3. ATASAN PEJABAT PENILAI KINERJA */}
                <tr className="skp-header-tint">
                  <td
                    rowSpan={6}
                    className="px-1.5 py-[3px] align-top"
                    style={cellBorder}
                  >
                    3.
                  </td>
                  <td colSpan={3} className="px-2 py-[3px] uppercase" style={cellBorder}>
                    ATASAN PEJABAT PENILAI KINERJA
                  </td>
                </tr>
                {[
                  ['NAMA', atasanNama],
                  ['NIP', atasanNip],
                  ['PANGKAT/GOL RUANG', atasanPangkat],
                  ['JABATAN', atasanJabatan],
                  ['UNIT KERJA', atasanUnitKerja]
                ].map(([label, val]) => (
                  <tr key={`dekp-a-${label}`}>
                    <td className="px-2 py-[3px] uppercase" style={cellBorder}>
                      {label}
                    </td>
                    <td className="px-1.5 py-[3px] text-center" style={cellBorder}>
                      :
                    </td>
                    <td
                      className={`px-2 py-[3px] ${label === 'NIP' ? 'tabular-nums' : ''}`}
                      style={cellBorder}
                    >
                      {val}
                    </td>
                  </tr>
                ))}

                {/* 4. EVALUASI KINERJA */}
                <tr className="skp-header-tint">
                  <td
                    rowSpan={3}
                    className="px-1.5 py-[3px] align-top"
                    style={cellBorder}
                  >
                    4.
                  </td>
                  <td colSpan={3} className="px-2 py-[3px] uppercase" style={cellBorder}>
                    EVALUASI KINERJA
                  </td>
                </tr>
                <tr>
                  <td className="px-2 py-[3px] uppercase" style={cellBorder}>
                    CAPAIAN KINERJA ORGANISASI
                  </td>
                  <td className="px-1.5 py-[3px] text-center" style={cellBorder}>
                    :
                  </td>
                  <td className="px-2 py-[3px] uppercase" style={cellBorder}>
                    {capaianOrganisasi.toUpperCase()}
                  </td>
                </tr>
                <tr>
                  <td className="px-2 py-[3px] uppercase" style={cellBorder}>
                    PREDIKAT KINERJA PEGAWAI
                  </td>
                  <td className="px-1.5 py-[3px] text-center" style={cellBorder}>
                    :
                  </td>
                  <td className="px-2 py-[3px] uppercase" style={cellBorder}>
                    {skp.predikatKinerja.toUpperCase()}
                  </td>
                </tr>

                {/* 5. CATATAN/REKOMENDASI */}
                <tr className="skp-header-tint">
                  <td
                    rowSpan={2}
                    className="px-1.5 py-[3px] align-top"
                    style={cellBorder}
                  >
                    5.
                  </td>
                  <td colSpan={3} className="px-2 py-[3px] uppercase" style={cellBorder}>
                    CATATAN/REKOMENDASI
                  </td>
                </tr>
                <tr>
                  <td
                    colSpan={3}
                    className="px-2 py-2 align-top"
                    style={{ ...cellBorder, height: '28mm' }}
                  >
                    {skp.catatanEvaluasi ? (
                      <div className="whitespace-pre-wrap">{skp.catatanEvaluasi}</div>
                    ) : (
                      <span>&nbsp;</span>
                    )}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Tanda Tangan Ganda DEKP (7. Pegawai kiri, 6. Pejabat Penilai kanan) */}
            <DualSignatureBlock
              skp={skp}
              kota={kota}
              tanggalLabel={tglEvaluasi}
              showDateOnLeft={true}
              leftTitle="7. Pegawai yang Dinilai"
              rightTitle="6. Pejabat Penilai Kinerja"
              tampilkanTtdStempel={tampilkanTtdStempel}
              ttdKsUrl={ttdKsUrl}
              stempelUrl={stempelUrl}
              compactTopMargin={true}
            />
          </div>
        </div>
      )}
    </div>
  );
};
