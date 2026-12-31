import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Printer, QrCode, X } from 'lucide-react';
import { SchoolProfile } from '../types';
import { buildSurveyPortalUrl } from '../services/pelayananSuratService';
import { OfficialKopSurat } from './OfficialKopSurat';

interface SurveiQrPosterPrintModalProps {
  profile: SchoolProfile;
  onClose: () => void;
}

export const SurveiQrPosterPrintModal: React.FC<SurveiQrPosterPrintModalProps> = ({
  profile,
  onClose
}) => {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const surveyUrl = buildSurveyPortalUrl();

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(surveyUrl || 'https://sman9surabaya.sch.id', {
      width: 560,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#0f172a',
        light: '#ffffff'
      }
    })
      .then(url => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [surveyUrl]);

  const handleDownloadQrPng = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `QR_Survei_Pelayanan_TU_${(profile.namaSekolah || 'SMAN9').replace(/\s+/g, '_')}.png`;
    link.click();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 flex flex-col print:static print:bg-white print:block">
      {/* Toolbar */}
      <div className="bg-white border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
          <QrCode className="w-4 h-4 text-sky-700" />
          Cetak Poster Scan Barcode / QR — Survei &amp; Saran Pelayanan TU (A4)
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(surveyUrl).catch(() => {});
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Link Tersalin' : 'Salin Link'}
          </button>
          <button
            type="button"
            onClick={handleDownloadQrPng}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh QR PNG
          </button>
          <button
            type="button"
            onClick={() => setTimeout(() => window.print(), 120)}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-lg bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-amber-300" />
            Cetak Poster A4
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Printable A4 Sheet */}
      <div className="flex-1 overflow-y-auto p-6 bg-slate-200/70 print:p-0 print:bg-white print:overflow-visible">
        <div className="max-w-[210mm] min-h-[270mm] mx-auto bg-white shadow-xl print:shadow-none border border-slate-300 print:border-0 p-8 sm:p-10 flex flex-col justify-between text-slate-900">
          <div>
            <OfficialKopSurat profile={profile} />

            <div className="mt-6 text-center space-y-2">
              <div className="inline-block px-4 py-1 rounded-full bg-slate-900 text-amber-300 text-xs font-black uppercase tracking-widest print:border print:border-black print:bg-white print:text-black">
                Suara Anda Sangat Berarti
              </div>
              <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900 leading-tight pt-1">
                SURVEI KEPUASAN &amp; SARAN
                <br />
                PELAYANAN TATA USAHA
              </h1>
              <p className="text-sm text-slate-700 max-w-lg mx-auto">
                Sampaikan <strong>reaksi Anda</strong> mengenai <strong>ketepatan</strong> &amp;{' '}
                <strong>kecepatan pelayanan</strong>, serta <strong>saran, masukan</strong>, dan{' '}
                <strong>harapan</strong> demi peningkatan mutu layanan {profile.namaSekolah || 'sekolah kami'}.
              </p>
            </div>

            {/* Big QR Box */}
            <div className="mt-8 flex flex-col items-center">
              <div className="p-6 rounded-3xl border-4 border-slate-900 bg-white shadow-sm flex flex-col items-center">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="QR Code Survei Pelayanan Tata Usaha"
                    className="w-72 h-72 object-contain"
                  />
                ) : (
                  <div className="w-72 h-72 flex items-center justify-center text-xs text-slate-400">
                    Menyiapkan QR Code...
                  </div>
                )}
                <div className="mt-3 text-center">
                  <div className="text-base font-black tracking-wide text-slate-900 uppercase">
                    Scan dengan Kamera HP Anda
                  </div>
                  <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                    Tanpa perlu login · Bisa anonim · Hanya butuh ± 1 menit
                  </div>
                </div>
              </div>
            </div>

            {/* 3 Evaluation Highlights */}
            <div className="mt-8 grid grid-cols-3 gap-4 text-center">
              <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50/60 p-4">
                <div className="text-2xl">⚡</div>
                <div className="text-xs font-black text-emerald-900 mt-1">Kecepatan</div>
                <div className="text-[11px] text-emerald-800 mt-0.5">
                  Respons &amp; durasi penyelesaian surat
                </div>
              </div>
              <div className="rounded-2xl border-2 border-sky-300 bg-sky-50/60 p-4">
                <div className="text-2xl">🎯</div>
                <div className="text-xs font-black text-sky-900 mt-1">Ketepatan</div>
                <div className="text-[11px] text-sky-800 mt-0.5">
                  Kesesuaian hasil &amp; jadwal janji layanan
                </div>
              </div>
              <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/60 p-4">
                <div className="text-2xl">💬</div>
                <div className="text-xs font-black text-amber-900 mt-1">Saran &amp; Harapan</div>
                <div className="text-[11px] text-amber-800 mt-0.5">
                  Masukan terbuka demi layanan lebih baik
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-4 border-t-2 border-dashed border-slate-300 text-center space-y-1">
            <div className="text-xs font-bold text-slate-700">
              Atau kunjungi tautan langsung pada peramban:
            </div>
            <div className="text-[11px] font-mono text-slate-600 break-all">{surveyUrl}</div>
            <div className="text-[10.5px] text-slate-500 pt-2">
              Bagian Tata Usaha — {profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya'} · Melayani dengan Ramah, Tepat, dan Cepat
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
