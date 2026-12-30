import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { RegisteredEmailAccount } from '../types';
import { buildQrLoginUrl } from '../services/emailAuthService';
import {
  CheckCircle2,
  Copy,
  Download,
  Printer,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X
} from 'lucide-react';

interface QrLoginPassModalProps {
  open: boolean;
  onClose: () => void;
  account: RegisteredEmailAccount | null;
  schoolName: string;
  qrPayload: string | null;
  isLoading?: boolean;
  errorText?: string | null;
  onRegenerate?: () => void;
  onRevoke?: () => void;
  isSelfService?: boolean;
}

const ROLE_LABEL: Record<string, string> = {
  admin_tu: 'Koordinator TU (Admin)',
  staf_agenda: 'Staf Agenda TU',
  kepala_sekolah: 'Kepala Sekolah',
  wakasek: 'Wakil Kepala Sekolah',
  guru_staf: 'Guru / Staf Pegawai'
};

export const QrLoginPassModal: React.FC<QrLoginPassModalProps> = ({
  open,
  onClose,
  account,
  schoolName,
  qrPayload,
  isLoading = false,
  errorText = null,
  onRegenerate,
  onRevoke,
  isSelfService = false
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);

  const loginUrl = qrPayload ? buildQrLoginUrl(qrPayload) : '';

  useEffect(() => {
    if (!open || !qrPayload) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    const encodedValue = buildQrLoginUrl(qrPayload);
    void QRCode.toDataURL(encodedValue, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 320,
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
  }, [open, qrPayload]);

  if (!open || !account) return null;

  const handleDownloadCard = () => {
    if (!qrDataUrl) return;
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 860;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background card
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, 168);

    // Accent bar
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 168, canvas.width, 8);

    // Header text
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KARTU AKSES QR MASUK APLIKASI', canvas.width / 2, 62);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(schoolName.toUpperCase().slice(0, 32), canvas.width / 2, 108);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '18px sans-serif';
    ctx.fillText('SIP TU • Akun Terverifikasi & Disetujui Admin', canvas.width / 2, 144);

    // QR container
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.fillRect(140, 220, 360, 360);
    ctx.strokeRect(140, 220, 360, 360);

    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 160, 240, 320, 320);

      // User details
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(account.name.slice(0, 34), canvas.width / 2, 640);

      ctx.fillStyle = '#334155';
      ctx.font = '19px sans-serif';
      ctx.fillText(account.jabatan || ROLE_LABEL[account.role] || account.role, canvas.width / 2, 678);

      ctx.fillStyle = '#0284c7';
      ctx.font = '18px monospace';
      ctx.fillText(account.email, canvas.width / 2, 714);

      if (account.nip) {
        ctx.fillStyle = '#64748b';
        ctx.font = '17px monospace';
        ctx.fillText(`NIP. ${account.nip}`, canvas.width / 2, 746);
      }

      ctx.fillStyle = '#dc2626';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(
        'RAHASIA PRIBADI: Jangan bagikan kartu QR ini kepada orang lain.',
        canvas.width / 2,
        805
      );
      ctx.fillStyle = '#64748b';
      ctx.font = '14px sans-serif';
      ctx.fillText(
        `Diterbitkan: ${new Date().toLocaleDateString('id-ID', {
          day: '2-digit',
          month: 'long',
          year: 'numeric'
        })}`,
        canvas.width / 2,
        832
      );

      const link = document.createElement('a');
      const safeName = account.name.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 32);
      link.download = `QR_Masuk_SIPTU_${safeName}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    };
    img.src = qrDataUrl;
  };

  const handleCopyLink = async () => {
    if (!loginUrl) return;
    try {
      await navigator.clipboard.writeText(loginUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Clipboard blocked silently
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden my-6">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between no-print print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center border border-amber-400/30">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white leading-tight">
                {isSelfService ? 'Kode QR Masuk Saya' : 'Kartu Akses QR Pengguna'}
              </h3>
              <p className="text-[11px] text-slate-300">
                Scan untuk langsung masuk tanpa ketik email & sandi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer"
            aria-label="Tutup jendela QR"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Printable Card Body */}
          <div className="border-2 border-slate-900 rounded-xl overflow-hidden bg-slate-50">
            <div className="bg-slate-900 px-4 py-3 text-center border-b-4 border-amber-400">
              <div className="text-[10px] font-bold tracking-wider uppercase text-amber-300">
                Kartu Akses QR Masuk Aplikasi
              </div>
              <div className="text-sm font-bold text-white mt-0.5">{schoolName}</div>
            </div>

            <div className="p-4 flex flex-col items-center text-center space-y-3">
              {isLoading ? (
                <div className="w-56 h-56 rounded-xl bg-white border border-slate-200 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
                  <RefreshCw className="w-6 h-6 animate-spin text-sky-600" />
                  <span>Menyiapkan Kode QR resmi...</span>
                </div>
              ) : qrPayload && qrDataUrl ? (
                <div className="p-2.5 bg-white rounded-xl border border-slate-200 shadow-xs">
                  <img
                    src={qrDataUrl}
                    alt={`Kode QR Masuk ${account.name}`}
                    className="w-52 h-52 block"
                  />
                </div>
              ) : (
                <div className="w-full py-8 px-4 rounded-xl bg-white border border-dashed border-slate-300 text-center space-y-2">
                  <QrCode className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-xs font-semibold text-slate-700">
                    {account.qrLoginActive
                      ? 'Kode QR sudah aktif & disimpan aman (terenkripsi) di server.'
                      : 'Kode QR Masuk belum aktif untuk akun ini.'}
                  </p>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {account.qrLoginActive
                      ? 'Demi keamanan, kode QR lama tidak dapat ditampilkan ulang. Klik "Buat Ulang QR" untuk menerbitkan gambar QR baru (kode lama otomatis nonaktif).'
                      : 'Klik "Terbitkan QR" untuk membuat Kode QR Masuk resmi.'}
                  </p>
                </div>
              )}

              <div className="space-y-0.5 w-full">
                <div className="text-sm font-bold text-slate-900">{account.name}</div>
                <div className="text-[11px] text-slate-600 font-medium">
                  {account.jabatan || ROLE_LABEL[account.role] || account.role}
                </div>
                <div className="text-[11px] text-sky-700 font-mono break-all">{account.email}</div>
                {account.nip && (
                  <div className="text-[10px] text-slate-500 font-mono">NIP. {account.nip}</div>
                )}
              </div>

              <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  {account.qrLoginActive
                    ? 'Status QR: Aktif & Terverifikasi Admin'
                    : 'Status QR: Belum Aktif'}
                </span>
              </div>
            </div>
          </div>

          {errorText && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorText}</span>
            </div>
          )}

          {/* Security notice */}
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-relaxed no-print print:hidden">
            <strong>Penting (Keamanan Pribadi):</strong> Siapa pun yang memiliki gambar QR atau tautan ini dapat masuk ke akun <strong>{account.name}</strong>. Kirimkan hanya kepada pemilik akun. Jika kartu hilang, segera klik <strong>Buat Ulang QR</strong> atau <strong>Cabut QR</strong>.
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 no-print print:hidden">
            {qrPayload && qrDataUrl && (
              <>
                <button
                  type="button"
                  onClick={handleDownloadCard}
                  className="px-3 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Kartu PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedLink ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Tautan Disalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Tautan QR</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer sm:col-span-2"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Kartu QR</span>
                </button>
              </>
            )}

            {onRegenerate && (
              <button
                type="button"
                disabled={isLoading}
                onClick={onRegenerate}
                className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                  qrPayload
                    ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300'
                    : 'bg-slate-900 hover:bg-slate-800 text-white sm:col-span-2'
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                <span>{account.qrLoginActive ? 'Buat Ulang QR' : 'Terbitkan QR'}</span>
              </button>
            )}

            {onRevoke && account.qrLoginActive && (
              <button
                type="button"
                disabled={isLoading}
                onClick={onRevoke}
                className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Cabut QR</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
