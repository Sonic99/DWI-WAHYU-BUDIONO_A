import { SchoolProfile, TtdStampAlignmentConfig } from '../types';
import { resolveDirectImageUrl } from '../components/ExamCardBarcode';

export const DEFAULT_TTD_STAMP_CONFIG: TtdStampAlignmentConfig = {
  stampOffsetX: -36, // Menempel presisi di sisi kiri ~30% tanda tangan KS (standar tata naskah dinas)
  stampOffsetY: -2,
  stampScale: 1.0,
  stampOpacity: 0.88,
  stampRotation: -6,
  ttdKsScale: 1.0,
  ttdKsOffsetY: 0,
  ttdKsOffsetX: 12,
  ttdTuScale: 1.0,
  ttdTuOffsetY: 0,
  multiplyInk: true,
  showStampOnTu: false
};

export const getEffectiveTtdStampConfig = (
  profile?: Partial<SchoolProfile> | null
): TtdStampAlignmentConfig => ({
  ...DEFAULT_TTD_STAMP_CONFIG,
  ...(profile?.ttdStampConfig || {})
});

export const getEffectiveTtdKsUrl = (
  profile?: Partial<SchoolProfile> | null,
  fallbackUrl?: string
): string => {
  return resolveDirectImageUrl(profile?.ttdKsUrl || fallbackUrl || '') || '';
};

export const getEffectiveStempelUrl = (
  profile?: Partial<SchoolProfile> | null,
  fallbackUrl?: string
): string => {
  return resolveDirectImageUrl(profile?.stempelUrl || fallbackUrl || '') || '';
};

export const getEffectiveTtdTuUrl = (
  profile?: Partial<SchoolProfile> | null,
  fallbackUrl?: string
): string => {
  return resolveDirectImageUrl(profile?.ttdTuUrl || fallbackUrl || '') || '';
};

/**
 * Memproses berkas upload scan TTD / stempel sekolah:
 * - Memperkecil dimensi agar ringan disimpan & cepat dicetak (max 760px)
 * - Opsional otomatis menghapus latar belakang kertas putih/abu terang menjadi PNG transparan
 *   sehingga tinta TTD & stempel dapat dipadukan secara presisi tanpa kotak putih.
 */
export const processSignatureOrStampFile = (
  file: File,
  options: { removeWhiteBg?: boolean; whiteThreshold?: number; maxDimension?: number } = {}
): Promise<string> => {
  const { removeWhiteBg = true, whiteThreshold = 228, maxDimension = 760 } = options;

  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Berkas harus berupa gambar (PNG, JPG, atau WEBP).'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error('Ukuran gambar maksimal 5 MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = ev => {
      const src = ev.target?.result as string;
      if (!src) {
        reject(new Error('Isi gambar kosong.'));
        return;
      }

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onerror = () => reject(new Error('Gagal memuat berkas gambar untuk diproses.'));
      img.onload = () => {
        try {
          const scale = Math.min(1, maxDimension / Math.max(img.width, img.height, 1));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(src);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);

          if (removeWhiteBg) {
            const imgData = ctx.getImageData(0, 0, w, h);
            const data = imgData.data;
            const softBand = 38;
            for (let i = 0; i < data.length; i += 4) {
              const r = data[i];
              const g = data[i + 1];
              const b = data[i + 2];
              const a = data[i + 3];
              if (a === 0) continue;
              // Luminance & near-white detection
              const minCh = Math.min(r, g, b);
              const lum = 0.299 * r + 0.587 * g + 0.114 * b;
              if (lum >= whiteThreshold && minCh >= whiteThreshold - 26) {
                data[i + 3] = 0;
              } else if (lum >= whiteThreshold - softBand && minCh >= whiteThreshold - softBand - 24) {
                const factor = (whiteThreshold - lum) / softBand;
                data[i + 3] = Math.round(a * Math.max(0, Math.min(1, factor)));
              }
            }
            ctx.putImageData(imgData, 0, 0);
          }

          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(src);
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
};
