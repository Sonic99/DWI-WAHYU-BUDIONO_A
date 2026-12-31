import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, X } from 'lucide-react';
import { SchoolProfile, ServicePublicTicketView, ServiceSettings } from '../types';
import {
  buildSurveyPortalUrl,
  buildTicketTrackingUrl,
  formatDateTimeId
} from '../services/pelayananSuratService';
import { formatTanggalIndonesia } from '../services/rapatPkbStorage';
import { OfficialKopSurat } from './OfficialKopSurat';

interface TicketReceiptPrintModalProps {
  profile: SchoolProfile;
  ticket: ServicePublicTicketView;
  pin?: string;
  settings?: ServiceSettings;
  onClose: () => void;
}

export const TicketReceiptPrintModal: React.FC<TicketReceiptPrintModalProps> = ({
  profile,
  ticket,
  pin,
  settings,
  onClose
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [surveyQrDataUrl, setSurveyQrDataUrl] = useState<string>('');
  const trackUrl = buildTicketTrackingUrl(ticket.kodeTiket, pin);
  const surveyUrl = buildSurveyPortalUrl(ticket.kodeTiket);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(trackUrl || ticket.kodeTiket, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M'
    })
      .then(url => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    QRCode.toDataURL(surveyUrl || ticket.kodeTiket, {
      width: 180,
      margin: 1,
      errorCorrectionLevel: 'M'
    })
      .then(url => {
        if (active) setSurveyQrDataUrl(url);
      })
      .catch(() => {
        if (active) setSurveyQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [trackUrl, surveyUrl, ticket.kodeTiket]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 flex flex-col print:static print:bg-white print:block">
      <div className="bg-white border-b border-slate-200 px-5 py-3 flex items-center justify-between gap-3 print:hidden">
        <div className="text-sm font-bold text-slate-900">
          Cetak Bukti Tiket Pelayanan — {ticket.kodeTiket}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setTimeout(() => window.print(), 120)}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Cetak / Simpan PDF
          </button>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 bg-slate-200/70 print:p-0 print:bg-white print:overflow-visible">
        <div className="max-w-[190mm] mx-auto bg-white shadow-lg print:shadow-none border border-slate-300 print:border-black p-6 sm:p-8 text-black">
          <OfficialKopSurat profile={profile} compact />

          <div className="mt-3 pb-3 border-b-2 border-dashed border-black/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                {settings?.namaLoket || 'Bukti Ajuan & Tiket Pelayanan Persuratan'}
              </div>
              <div className="text-2xl font-black tracking-tight font-mono mt-0.5">
                {ticket.kodeTiket}
              </div>
              {pin && (
                <div className="inline-flex items-center gap-2 mt-1 px-2.5 py-0.5 border border-black rounded bg-slate-50 text-xs">
                  <span className="font-semibold">PIN Lacak & Chat:</span>
                  <span className="font-mono font-black tracking-widest text-sm">{pin}</span>
                </div>
              )}
            </div>
            <div className="flex flex-col items-center shrink-0">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt={`QR ${ticket.kodeTiket}`}
                  className="w-28 h-28 border border-black p-1 bg-white"
                />
              )}
              <span className="text-[9.5px] mt-1 font-semibold text-center">
                Scan untuk Cek Status Online &amp; Chat TU
              </span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-[12px]">
            <div>
              <span className="text-slate-600 text-[10.5px] uppercase font-semibold block">
                Jenis Layanan Surat
              </span>
              <span className="font-bold">{ticket.jenisSuratNama}</span>
            </div>
            <div>
              <span className="text-slate-600 text-[10.5px] uppercase font-semibold block">
                Status Saat Ini
              </span>
              <span className="font-bold uppercase">{ticket.status}</span>
            </div>
            <div>
              <span className="text-slate-600 text-[10.5px] uppercase font-semibold block">
                Nama Pemohon ({ticket.pemohonTipe})
              </span>
              <span className="font-bold">{ticket.pemohonNama}</span>
            </div>
            <div>
              <span className="text-slate-600 text-[10.5px] uppercase font-semibold block">
                Kelas / Unit / Instansi
              </span>
              <span>{ticket.kelasAtauUnit || '-'}</span>
            </div>
            <div className="sm:col-span-2">
              <span className="text-slate-600 text-[10.5px] uppercase font-semibold block">
                Keperluan Surat
              </span>
              <span>{ticket.keperluan || '-'}</span>
            </div>
          </div>

          <div className="mt-4 border-2 border-black rounded-lg p-3.5 bg-slate-50 grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
            <div>
              <div className="text-[10px] uppercase font-semibold text-slate-600">
                Tanggal Pengajuan
              </div>
              <div className="text-xs font-bold mt-0.5">
                {formatDateTimeId(ticket.tanggalPengajuan)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase font-semibold text-slate-600">
                Estimasi Selesai
              </div>
              <div className="text-sm font-black mt-0.5">
                {ticket.estimasiHariKerja} Hari Kerja
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase font-semibold text-slate-600">
                Target Tanggal Ambil
              </div>
              <div className="text-sm font-black mt-0.5">
                {formatTanggalIndonesia(ticket.estimasiSelesaiTanggal)}
              </div>
            </div>
          </div>

          <div className="mt-4 text-[11px] space-y-1 leading-snug">
            <div>
              <strong>Lokasi Pengambilan:</strong>{' '}
              {ticket.lokasiPengambilan || settings?.lokasiPengambilan || 'Ruang Tata Usaha'}
            </div>
            <div>
              <strong>Jam Layanan:</strong>{' '}
              {settings?.jamLayanan || 'Senin–Kamis 07.00–15.00 WIB · Jumat 07.00–14.00 WIB'}
            </div>
            {ticket.nomorSuratHasil && (
              <div>
                <strong>Nomor Surat Hasil:</strong> {ticket.nomorSuratHasil}
              </div>
            )}
            <div className="pt-2 text-[10.5px] italic text-slate-700 border-t border-slate-300 mt-2">
              {settings?.catatanLoket ||
                'Simpan bukti tiket ini. Gunakan Kode Tiket dan PIN (atau scan QR di atas) untuk mengecek status penyelesaian dan berdiskusi langsung melalui Chat Bagian Pelayanan Tata Usaha.'}
            </div>
          </div>

          {surveyQrDataUrl && (
            <div className="mt-4 pt-3 border-t-2 border-dashed border-black/50 flex items-center justify-between gap-4">
              <div className="text-[11px] leading-snug">
                <div className="font-black uppercase tracking-wide">
                  Beri Nilai, Saran &amp; Harapan Pelayanan TU
                </div>
                <div className="text-slate-700 mt-0.5">
                  Setelah surat selesai/diambil, scan barcode di samping untuk menilai{' '}
                  <strong>ketepatan</strong> &amp; <strong>kecepatan pelayanan</strong> serta
                  menyampaikan saran dan masukan demi perbaikan layanan kami.
                </div>
              </div>
              <div className="flex flex-col items-center shrink-0">
                <img
                  src={surveyQrDataUrl}
                  alt="QR Survei Pelayanan TU"
                  className="w-20 h-20 border border-black p-0.5 bg-white"
                />
                <span className="text-[8.5px] font-bold mt-0.5 text-center">Scan Survei TU</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
