import { jsPDF } from 'jspdf';
import type { SchoolProfile } from '../types';

export type ScanFilterPreset = 'magic-color' | 'bw-crisp' | 'grayscale' | 'original';
export type ScanPaperSize = 'A4' | 'F4' | 'AUTO';
export type ScanOrientation = 'portrait' | 'landscape';
export type ScanDpiPreset = 150 | 220 | 300;

export interface NormalizedPoint {
  x: number; // 0..1 relative to source image width
  y: number; // 0..1 relative to source image height
}

export interface ScanPageEnhancement {
  preset: ScanFilterPreset;
  brightness: number; // -40..40
  contrast: number; // -40..60
  sharpness: number; // 0..100
  paperSize: ScanPaperSize;
  orientation: ScanOrientation;
  dpi: ScanDpiPreset;
}

export interface ScannedPageItem {
  id: string;
  label: string;
  rawDataUrl: string;
  rawWidth: number;
  rawHeight: number;
  corners: [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint]; // TL, TR, BR, BL
  rotationDeg: number; // 0 | 90 | 180 | 270
  enhancement: ScanPageEnhancement;
  processedDataUrl: string;
  processedWidth: number;
  processedHeight: number;
}

export interface AiScanTidyResult {
  judulDokumen: string;
  jenisDokumen: string;
  nomorSurat: string;
  tanggalSurat: string;
  pengirim: string;
  perihal: string;
  ringkasan: string;
  catatanKualitas: string;
  recommendedPreset: string;
  suggestedFilename: string;
  htmlRapih: string;
  plainText: string;
  processedAt?: string;
}

export const DEFAULT_FULL_CORNERS: [
  NormalizedPoint,
  NormalizedPoint,
  NormalizedPoint,
  NormalizedPoint
] = [
  { x: 0.03, y: 0.03 },
  { x: 0.97, y: 0.03 },
  { x: 0.97, y: 0.97 },
  { x: 0.03, y: 0.97 }
];

export const DEFAULT_ENHANCEMENT: ScanPageEnhancement = {
  preset: 'magic-color',
  brightness: 6,
  contrast: 18,
  sharpness: 38,
  paperSize: 'A4',
  orientation: 'portrait',
  dpi: 220
};

export const PAPER_SIZE_MM: Record<'A4' | 'F4', { w: number; h: number }> = {
  A4: { w: 210, h: 297 },
  F4: { w: 215, h: 330 }
};

export const loadHtmlImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal membaca gambar dokumen.'));
    img.src = src;
  });

export const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Gagal membaca file ${file.name}`));
    reader.readAsDataURL(file);
  });

/**
 * Resize image to reasonable HD capture limit (max 2800px long side) while preserving aspect ratio.
 */
export const normalizeSourceImage = async (
  dataUrl: string,
  maxSide = 2600
): Promise<{ dataUrl: string; width: number; height: number }> => {
  const img = await loadHtmlImage(dataUrl);
  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;
  if (w > maxSide || h > maxSide) {
    const scale = maxSide / Math.max(w, h);
    w = Math.round(w * scale);
    h = Math.round(h * scale);
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia.');
  ctx.drawImage(img, 0, 0, w, h);
  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.94),
    width: w,
    height: h
  };
};

export const rotateDataUrl90 = async (
  dataUrl: string,
  clockwise: boolean
): Promise<{ dataUrl: string; width: number; height: number }> => {
  const img = await loadHtmlImage(dataUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');
  canvas.width = h;
  canvas.height = w;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia.');
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(clockwise ? Math.PI / 2 : -Math.PI / 2);
  ctx.drawImage(img, -w / 2, -h / 2);
  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.94),
    width: canvas.width,
    height: canvas.height
  };
};

/**
 * Solve 8x8 linear system using Gaussian elimination with partial pivoting
 * to find exact 3x3 homography matrix mapping dst -> src.
 */
function solveHomography(
  src: Array<{ x: number; y: number }>,
  dst: Array<{ x: number; y: number }>
): number[] {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const { x: dx, y: dy } = dst[i];
    const { x: sx, y: sy } = src[i];
    A.push([dx, dy, 1, 0, 0, 0, -dx * sx, -dy * sx]);
    b.push(sx);
    A.push([0, 0, 0, dx, dy, 1, -dx * sy, -dy * sy]);
    b.push(sy);
  }

  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(A[row][col]) > Math.abs(A[pivot][col])) {
        pivot = row;
      }
    }
    if (pivot !== col) {
      [A[col], A[pivot]] = [A[pivot], A[col]];
      [b[col], b[pivot]] = [b[pivot], b[col]];
    }
    const diag = A[col][col];
    if (Math.abs(diag) < 1e-10) {
      return [1, 0, 0, 0, 1, 0, 0, 0, 1];
    }
    for (let j = col; j < n; j++) A[col][j] /= diag;
    b[col] /= diag;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = A[row][col];
      for (let j = col; j < n; j++) A[row][j] -= factor * A[col][j];
      b[row] -= factor * b[col];
    }
  }

  return [...b, 1];
}

const clampByte = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Compute target HD pixel dimensions matching paper size & DPI (capped safely for smooth browser performance).
 */
export const computeTargetDimensions = (
  corners: [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint],
  srcW: number,
  srcH: number,
  enhancement: ScanPageEnhancement
): { width: number; height: number } => {
  const { paperSize, orientation, dpi } = enhancement;
  if (paperSize === 'A4' || paperSize === 'F4') {
    const mm = PAPER_SIZE_MM[paperSize];
    const widthMm = orientation === 'landscape' ? mm.h : mm.w;
    const heightMm = orientation === 'landscape' ? mm.w : mm.h;
    const rawOutW = Math.round((widthMm / 25.4) * dpi);
    const rawOutH = Math.round((heightMm / 25.4) * dpi);
    const maxDim = dpi >= 300 ? 2500 : dpi >= 220 ? 1950 : 1400;
    const scale = Math.min(1, maxDim / Math.max(rawOutW, rawOutH));
    return {
      width: Math.max(480, Math.round(rawOutW * scale)),
      height: Math.max(480, Math.round(rawOutH * scale))
    };
  }

  // AUTO: derive ratio directly from selected 4 corners
  const px = corners.map(p => ({ x: p.x * srcW, y: p.y * srcH }));
  const topW = dist(px[0], px[1]);
  const botW = dist(px[3], px[2]);
  const leftH = dist(px[0], px[3]);
  const rightH = dist(px[1], px[2]);
  let outW = Math.max(topW, botW);
  let outH = Math.max(leftH, rightH);
  const maxDim = dpi >= 300 ? 2400 : dpi >= 220 ? 1900 : 1400;
  const scale = maxDim / Math.max(outW, outH, 1);
  if (scale < 1 || dpi >= 220) {
    outW = Math.round(outW * Math.min(1.6, scale));
    outH = Math.round(outH * Math.min(1.6, scale));
  }
  return {
    width: Math.max(480, Math.round(outW)),
    height: Math.max(480, Math.round(outH))
  };
};

/**
 * Estimates local background illumination via downscaled multi-pass max/box smoothing
 * so shadows, dark corners, and yellow phone lighting are flattened like a flatbed scanner.
 */
function buildIlluminationMap(
  srcCanvas: HTMLCanvasElement,
  targetW: number,
  targetH: number
): Float32Array {
  const sampleW = 96;
  const sampleH = Math.max(48, Math.round((sampleW * targetH) / targetW));
  const small = document.createElement('canvas');
  small.width = sampleW;
  small.height = sampleH;
  const sctx = small.getContext('2d')!;
  sctx.drawImage(srcCanvas, 0, 0, sampleW, sampleH);
  const img = sctx.getImageData(0, 0, sampleW, sampleH);
  const lum = new Float32Array(sampleW * sampleH);
  for (let i = 0; i < lum.length; i++) {
    const idx = i * 4;
    lum[i] = 0.299 * img.data[idx] + 0.587 * img.data[idx + 1] + 0.114 * img.data[idx + 2];
  }

  // 2-pass morphological dilation (to ignore dark ink/text) + box blur
  const work = new Float32Array(lum.length);
  const dilateRadius = 3;
  for (let y = 0; y < sampleH; y++) {
    for (let x = 0; x < sampleW; x++) {
      let mx = 0;
      for (let dy = -dilateRadius; dy <= dilateRadius; dy++) {
        const ny = Math.min(sampleH - 1, Math.max(0, y + dy));
        for (let dx = -dilateRadius; dx <= dilateRadius; dx++) {
          const nx = Math.min(sampleW - 1, Math.max(0, x + dx));
          const val = lum[ny * sampleW + nx];
          if (val > mx) mx = val;
        }
      }
      work[y * sampleW + x] = mx;
    }
  }

  const blurred = new Float32Array(lum.length);
  const blurR = 4;
  for (let y = 0; y < sampleH; y++) {
    for (let x = 0; x < sampleW; x++) {
      let sum = 0;
      let cnt = 0;
      for (let dy = -blurR; dy <= blurR; dy++) {
        const ny = Math.min(sampleH - 1, Math.max(0, y + dy));
        for (let dx = -blurR; dx <= blurR; dx++) {
          const nx = Math.min(sampleW - 1, Math.max(0, x + dx));
          sum += work[ny * sampleW + nx];
          cnt++;
        }
      }
      blurred[y * sampleW + x] = Math.max(60, sum / cnt);
    }
  }

  // Upscale illumination map linearly to full output size via canvas
  const illumSmall = sctx.createImageData(sampleW, sampleH);
  for (let i = 0; i < blurred.length; i++) {
    const b = clampByte(blurred[i]);
    const idx = i * 4;
    illumSmall.data[idx] = b;
    illumSmall.data[idx + 1] = b;
    illumSmall.data[idx + 2] = b;
    illumSmall.data[idx + 3] = 255;
  }
  sctx.putImageData(illumSmall, 0, 0);

  const big = document.createElement('canvas');
  big.width = targetW;
  big.height = targetH;
  const bctx = big.getContext('2d')!;
  bctx.imageSmoothingEnabled = true;
  bctx.imageSmoothingQuality = 'high';
  bctx.drawImage(small, 0, 0, targetW, targetH);
  const bigData = bctx.getImageData(0, 0, targetW, targetH).data;
  const out = new Float32Array(targetW * targetH);
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.max(55, bigData[i * 4]);
  }
  return out;
}

/**
 * Unsharp mask (3x3 crisp sharpening kernel) applied directly to Uint8ClampedArray.
 */
function applyUnsharpMask(data: Uint8ClampedArray, w: number, h: number, amount: number) {
  if (amount <= 0.01) return;
  const src = new Uint8ClampedArray(data);
  const strength = amount * 1.15;
  for (let y = 1; y < h - 1; y++) {
    const rowOff = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = (rowOff + x) * 4;
      for (let c = 0; c < 3; c++) {
        const center = src[idx + c];
        const avg =
          (src[idx - 4 + c] +
            src[idx + 4 + c] +
            src[idx - w * 4 + c] +
            src[idx + w * 4 + c]) *
          0.25;
        data[idx + c] = clampByte(center + (center - avg) * strength);
      }
    }
  }
}

/**
 * Full perspective-corrected HD document scan pipeline:
 * 1. Inverse homography warp from 4 draggable corners into exact A4/F4/AUTO sheet
 * 2. Local background illumination flattening (wipes uneven shadows/lamp tint)
 * 3. Scanner preset filter (Magic Color / B&W Crisp / Grayscale / Original)
 * 4. Brightness, contrast, and unsharp mask
 */
export const renderScannedPage = async (
  rawDataUrl: string,
  corners: [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint],
  enhancement: ScanPageEnhancement,
  previewMaxDim?: number
): Promise<{ dataUrl: string; width: number; height: number }> => {
  const img = await loadHtmlImage(rawDataUrl);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  // Read source pixels
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcW;
  srcCanvas.height = srcH;
  const srcCtx = srcCanvas.getContext('2d')!;
  srcCtx.drawImage(img, 0, 0, srcW, srcH);
  const srcData = srcCtx.getImageData(0, 0, srcW, srcH).data;

  // Compute output size
  let { width: outW, height: outH } = computeTargetDimensions(corners, srcW, srcH, enhancement);
  if (previewMaxDim && Math.max(outW, outH) > previewMaxDim) {
    const s = previewMaxDim / Math.max(outW, outH);
    outW = Math.max(320, Math.round(outW * s));
    outH = Math.max(320, Math.round(outH * s));
  }

  const srcPts = corners.map(p => ({
    x: Math.min(srcW - 1, Math.max(0, p.x * (srcW - 1))),
    y: Math.min(srcH - 1, Math.max(0, p.y * (srcH - 1)))
  }));
  const dstPts = [
    { x: 0, y: 0 },
    { x: outW - 1, y: 0 },
    { x: outW - 1, y: outH - 1 },
    { x: 0, y: outH - 1 }
  ];

  // Solve homography dst -> src
  const H = solveHomography(srcPts, dstPts);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(outW, outH);
  const dst = outImg.data;

  // Bilinear perspective warp
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const denom = H[6] * x + H[7] * y + H[8];
      const sx = (H[0] * x + H[1] * y + H[2]) / denom;
      const sy = (H[3] * x + H[4] * y + H[5]) / denom;

      const dIdx = (y * outW + x) * 4;
      if (sx < 0 || sy < 0 || sx >= srcW - 1 || sy >= srcH - 1) {
        dst[dIdx] = 255;
        dst[dIdx + 1] = 255;
        dst[dIdx + 2] = 255;
        dst[dIdx + 3] = 255;
        continue;
      }

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const fx = sx - x0;
      const fy = sy - y0;
      const i00 = (y0 * srcW + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + srcW * 4;
      const i11 = i01 + 4;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      dst[dIdx] = srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11;
      dst[dIdx + 1] =
        srcData[i00 + 1] * w00 +
        srcData[i10 + 1] * w10 +
        srcData[i01 + 1] * w01 +
        srcData[i11 + 1] * w11;
      dst[dIdx + 2] =
        srcData[i00 + 2] * w00 +
        srcData[i10 + 2] * w10 +
        srcData[i01 + 2] * w01 +
        srcData[i11 + 2] * w11;
      dst[dIdx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);

  // Enhance pixels if not 'original'
  const { preset, brightness, contrast, sharpness } = enhancement;
  const contrastFactor = Math.pow((contrast + 100) / 100, 1.35);

  if (preset !== 'original') {
    const illum = buildIlluminationMap(outCanvas, outW, outH);
    const total = outW * outH;
    for (let i = 0; i < total; i++) {
      const idx = i * 4;
      const bg = illum[i];
      // Normalize against local paper white (scale to 252)
      let r = (dst[idx] / bg) * 252;
      let g = (dst[idx + 1] / bg) * 252;
      let b = (dst[idx + 2] / bg) * 252;

      if (preset === 'magic-color') {
        // Gentle white-clipping so paper is bright clean white while keeping stamps/inks vivid
        r = (r - 128) * contrastFactor + 128 + brightness;
        g = (g - 128) * contrastFactor + 128 + brightness;
        b = (b - 128) * contrastFactor + 128 + brightness;
        const avg = (r + g + b) / 3;
        if (avg > 218) {
          const boost = (avg - 218) * 1.45;
          r += boost;
          g += boost;
          b += boost;
        } else {
          // Slight saturation boost for colored stamps & signatures
          const sat = 1.18;
          r = avg + (r - avg) * sat;
          g = avg + (g - avg) * sat;
          b = avg + (b - avg) * sat;
        }
        dst[idx] = clampByte(r);
        dst[idx + 1] = clampByte(g);
        dst[idx + 2] = clampByte(b);
      } else if (preset === 'grayscale') {
        let gray = 0.299 * r + 0.587 * g + 0.114 * b;
        gray = (gray - 128) * (contrastFactor * 1.12) + 128 + brightness;
        if (gray > 215) gray = 215 + (gray - 215) * 1.9;
        const v = clampByte(gray);
        dst[idx] = v;
        dst[idx + 1] = v;
        dst[idx + 2] = v;
      } else if (preset === 'bw-crisp') {
        let gray = 0.299 * r + 0.587 * g + 0.114 * b;
        // Shift threshold with brightness slider
        const thresh = 192 - brightness * 0.85;
        const band = Math.max(12, 48 - contrast * 0.45);
        let outVal: number;
        if (gray >= thresh + band * 0.5) {
          outVal = 255;
        } else if (gray <= thresh - band * 0.5) {
          outVal = 12;
        } else {
          const t = (gray - (thresh - band * 0.5)) / band;
          const smooth = t * t * (3 - 2 * t);
          outVal = 12 + smooth * 243;
        }
        const v = clampByte(outVal);
        dst[idx] = v;
        dst[idx + 1] = v;
        dst[idx + 2] = v;
      }
    }
  } else if (brightness !== 0 || contrast !== 0) {
    const total = outW * outH;
    for (let i = 0; i < total; i++) {
      const idx = i * 4;
      for (let c = 0; c < 3; c++) {
        dst[idx + c] = clampByte((dst[idx + c] - 128) * contrastFactor + 128 + brightness);
      }
    }
  }

  if (sharpness > 0) {
    applyUnsharpMask(dst, outW, outH, sharpness / 100);
  }

  outCtx.putImageData(outImg, 0, 0);

  return {
    dataUrl: outCanvas.toDataURL('image/jpeg', enhancement.dpi >= 220 ? 0.94 : 0.88),
    width: outW,
    height: outH
  };
};

/**
 * Simple offline heuristic auto-crop fallback (finds bright paper bounding box if image has dark border).
 */
export const detectHeuristicPaperCorners = async (
  dataUrl: string
): Promise<[NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint]> => {
  try {
    const img = await loadHtmlImage(dataUrl);
    const sw = 120;
    const sh = Math.max(80, Math.round((sw * (img.naturalHeight || 1)) / (img.naturalWidth || 1)));
    const c = document.createElement('canvas');
    c.width = sw;
    c.height = sh;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, sw, sh);
    const data = ctx.getImageData(0, 0, sw, sh).data;

    let minX = sw,
      minY = sh,
      maxX = 0,
      maxY = 0,
      count = 0;
    for (let y = 2; y < sh - 2; y++) {
      for (let x = 2; x < sw - 2; x++) {
        const i = (y * sw + x) * 4;
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        if (lum > 165) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          count++;
        }
      }
    }
    if (count < sw * sh * 0.2) return [...DEFAULT_FULL_CORNERS] as any;
    const pad = 0.015;
    const lx = Math.max(0.01, minX / sw - pad);
    const rx = Math.min(0.99, maxX / sw + pad);
    const ty = Math.max(0.01, minY / sh - pad);
    const by = Math.min(0.99, maxY / sh + pad);
    if (rx - lx < 0.3 || by - ty < 0.3) return [...DEFAULT_FULL_CORNERS] as any;
    return [
      { x: lx, y: ty },
      { x: rx, y: ty },
      { x: rx, y: by },
      { x: lx, y: by }
    ];
  } catch {
    return [...DEFAULT_FULL_CORNERS] as any;
  }
};

// ================= EXPORT: HD PDF & WORD (.doc) =================

const safeFileBase = (name: string): string =>
  (name || 'Dokumen_Scan_TU')
    .trim()
    .replace(/[^a-zA-Z0-9_\- ]+/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 70) || 'Dokumen_Scan_TU';

/**
 * Multi-page precision HD PDF export directly via jsPDF (exact A4/F4 millimeter geometry).
 */
export const exportScannedPagesToPdf = (
  pages: ScannedPageItem[],
  filename: string
): void => {
  if (pages.length === 0) return;

  const first = pages[0];
  const getPageFormat = (p: ScannedPageItem) => {
    const isLand = p.enhancement.orientation === 'landscape';
    if (p.enhancement.paperSize === 'F4') {
      return {
        format: [215, 330] as [number, number],
        orientation: (isLand ? 'landscape' : 'portrait') as 'portrait' | 'landscape',
        w: isLand ? 330 : 215,
        h: isLand ? 215 : 330
      };
    }
    return {
      format: 'a4' as const,
      orientation: (isLand ? 'landscape' : 'portrait') as 'portrait' | 'landscape',
      w: isLand ? 297 : 210,
      h: isLand ? 210 : 297
    };
  };

  const firstFmt = getPageFormat(first);
  const doc = new jsPDF({
    orientation: firstFmt.orientation,
    unit: 'mm',
    format: firstFmt.format,
    compress: true
  });

  pages.forEach((p, idx) => {
    const fmt = getPageFormat(p);
    if (idx > 0) {
      doc.addPage(fmt.format, fmt.orientation);
    }
    // Fit cleanly inside page while maintaining exact aspect ratio
    const imgRatio = p.processedWidth / Math.max(1, p.processedHeight);
    const pageRatio = fmt.w / fmt.h;
    let drawW = fmt.w;
    let drawH = fmt.h;
    let offsetX = 0;
    let offsetY = 0;

    if (p.enhancement.paperSize === 'AUTO') {
      if (imgRatio > pageRatio) {
        drawW = fmt.w - 8;
        drawH = drawW / imgRatio;
      } else {
        drawH = fmt.h - 8;
        drawW = drawH * imgRatio;
      }
      offsetX = (fmt.w - drawW) / 2;
      offsetY = (fmt.h - drawH) / 2;
    }

    doc.addImage(p.processedDataUrl, 'JPEG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');
  });

  doc.save(`${safeFileBase(filename)}.pdf`);
};

/**
 * Exports exact HD scanned image pages as a Microsoft Word (.doc) document (A4/F4 precision).
 */
export const exportScannedPagesToDoc = (
  pages: ScannedPageItem[],
  filename: string
): void => {
  if (pages.length === 0) return;
  const isF4 = pages[0].enhancement.paperSize === 'F4';
  const pageSizeCss = isF4 ? '215mm 330mm' : 'A4';

  const pagesHtml = pages
    .map(
      (p, i) => `
    <div style="text-align:center;${i < pages.length - 1 ? 'page-break-after:always;' : ''}">
      <img src="${p.processedDataUrl}" style="width:100%;max-width:${isF4 ? '215mm' : '210mm'};height:auto;display:block;margin:0 auto;" alt="${p.label}" />
    </div>`
    )
    .join('\n');

  const docHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office"
xmlns:w="urn:schemas-microsoft-com:office:word"
xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>${safeFileBase(filename)}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>
  @page { size: ${pageSizeCss}; margin: 0mm; }
  body { margin: 0; padding: 0; background: #ffffff; }
</style>
</head>
<body>
${pagesHtml}
</body>
</html>`;

  const blob = new Blob(['\ufeff', docHtml], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeFileBase(filename)}.doc`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/**
 * Exports AI-tidied editable official text (with tables, headings, signature blocks) to Microsoft Word (.doc).
 */
export const exportAiTidyToDoc = (
  tidy: AiScanTidyResult,
  profile: SchoolProfile,
  filename: string,
  paperSize: 'A4' | 'F4' = 'A4',
  includeKop = false
): void => {
  const pageSizeCss = paperSize === 'F4' ? '215mm 330mm' : '210mm 297mm';
  const kopHtml = includeKop
    ? `
    <div style="border-bottom:3px solid #000;padding-bottom:8px;margin-bottom:16px;text-align:center;">
      <div style="font-size:11pt;font-weight:bold;text-transform:uppercase;">PEMERINTAH PROVINSI ${(profile.provinsi || 'JAWA TIMUR').toUpperCase()} — DINAS PENDIDIKAN</div>
      <div style="font-size:14pt;font-weight:bold;text-transform:uppercase;margin:2px 0;">${profile.namaSekolah || 'UPT SMA NEGERI 9 SURABAYA'}</div>
      <div style="font-size:9.5pt;">${profile.alamat || ''}${profile.telepon ? ` · Telp. ${profile.telepon}` : ''}${profile.email ? ` · Email: ${profile.email}` : ''}</div>
    </div>`
    : '';

  const docHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office"
xmlns:w="urn:schemas-microsoft-com:office:word"
xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>${safeFileBase(filename)}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>
  @page { size: ${pageSizeCss}; margin: 20mm 20mm 20mm 25mm; }
  body { font-family: 'Times New Roman', Times, serif; font-size: 12pt; line-height: 1.35; color: #000000; }
  h1, h2, h3 { margin-top: 8pt; margin-bottom: 4pt; }
  p { margin: 4pt 0; text-align: justify; }
  table { border-collapse: collapse; width: 100%; margin: 8pt 0; }
  th, td { padding: 4pt 6pt; vertical-align: top; font-size: 11pt; }
  hr { border: none; border-top: 1px dashed #999; page-break-after: always; margin: 16pt 0; }
</style>
</head>
<body>
${kopHtml}
${tidy.htmlRapih}
</body>
</html>`;

  const blob = new Blob(['\ufeff', docHtml], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeFileBase(filename)}_AI_Editable.doc`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// ================= AI SERVER API CALLS =================

export async function detectDocumentCornersWithAi(dataUrl: string): Promise<{
  corners: [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint];
  rotationCw: number;
  recommendedPreset: ScanFilterPreset;
  catatan: string;
}> {
  // Send a lightweight preview (~1024px) for ultra-fast corner detection
  const resized = await normalizeSourceImage(dataUrl, 1024);
  const res = await fetch('/api/ai/scan-document-tidy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'auto-detect-corners',
      images: [{ mimeType: 'image/jpeg', dataBase64: resized.dataUrl }]
    })
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'Gagal mendeteksi batas dokumen dengan AI.');
  }
  const d = data.detection;
  const clamp01 = (v: number) => Math.min(0.995, Math.max(0.005, (Number(v) || 0) / 1000));
  const presetRaw = String(d.recommendedPreset || '').toLowerCase();
  const recommendedPreset: ScanFilterPreset =
    presetRaw === 'bw-crisp' || presetRaw === 'grayscale' || presetRaw === 'magic-color'
      ? presetRaw
      : 'magic-color';

  return {
    corners: [
      { x: clamp01(d.topLeft?.x ?? 30), y: clamp01(d.topLeft?.y ?? 30) },
      { x: clamp01(d.topRight?.x ?? 970), y: clamp01(d.topRight?.y ?? 30) },
      { x: clamp01(d.bottomRight?.x ?? 970), y: clamp01(d.bottomRight?.y ?? 970) },
      { x: clamp01(d.bottomLeft?.x ?? 30), y: clamp01(d.bottomLeft?.y ?? 970) }
    ],
    rotationCw: [0, 90, 180, 270].includes(Number(d.rotationCw)) ? Number(d.rotationCw) : 0,
    recommendedPreset,
    catatan: String(d.catatan || '')
  };
}

export async function tidyScannedPagesWithAi(params: {
  pages: ScannedPageItem[];
  mode: 'tidy-official' | 'ocr-literal';
  paperSize: 'A4' | 'F4';
  documentHint?: string;
}): Promise<AiScanTidyResult> {
  const { pages, mode, paperSize, documentHint } = params;
  const payloadImages = await Promise.all(
    pages.slice(0, 6).map(async p => {
      // Keep sharp readable OCR quality without blowing up payload size
      const opt = await normalizeSourceImage(p.processedDataUrl, 1800);
      return { mimeType: 'image/jpeg', dataBase64: opt.dataUrl };
    })
  );

  const res = await fetch('/api/ai/scan-document-tidy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode,
      paperSize,
      documentHint,
      images: payloadImages
    })
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'Gagal merapikan dokumen dengan AI.');
  }
  return {
    ...data.result,
    processedAt: data.processedAt
  };
}
