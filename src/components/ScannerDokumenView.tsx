import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  Copy,
  Crop,
  Download,
  Eye,
  FileDown,
  FileImage,
  FileText,
  FlipHorizontal,
  Layers,
  Maximize2,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ScanLine,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X
} from 'lucide-react';
import type { SchoolProfile } from '../types';
import {
  AiScanTidyResult,
  DEFAULT_ENHANCEMENT,
  DEFAULT_FULL_CORNERS,
  NormalizedPoint,
  ScanDpiPreset,
  ScanFilterPreset,
  ScanOrientation,
  ScanPageEnhancement,
  ScanPaperSize,
  ScannedPageItem,
  detectDocumentCornersWithAi,
  detectHeuristicPaperCorners,
  exportAiTidyToDoc,
  exportScannedPagesToDoc,
  exportScannedPagesToPdf,
  normalizeSourceImage,
  readFileAsDataUrl,
  renderScannedPage,
  rotateDataUrl90,
  tidyScannedPagesWithAi
} from '../services/documentScannerEngine';
import { OfficialKopSurat } from './OfficialKopSurat';

interface ScannerDokumenViewProps {
  profile: SchoolProfile;
}

type StageMode = 'crop' | 'preview' | 'ai-tidy';

const PRESET_OPTIONS: Array<{
  id: ScanFilterPreset;
  label: string;
  desc: string;
}> = [
  { id: 'magic-color', label: 'Magic Color', desc: 'Kertas putih, stempel & TTD tajam' },
  { id: 'bw-crisp', label: 'B&W Dinas', desc: 'Hitam-putih kontras ala scanner meja' },
  { id: 'grayscale', label: 'Grayscale', desc: 'Abu-abu bersih tanpa bayangan' },
  { id: 'original', label: 'Asli', desc: 'Hanya koreksi perspektif & crop' }
];

const CORNER_LABELS = ['Kiri Atas', 'Kanan Atas', 'Kanan Bawah', 'Kiri Bawah'];

const sanitizeRenderHtml = (html: string): string =>
  String(html || '')
    .replace(/<\s*(script|iframe|object|embed|style|link|meta)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|iframe|object|embed|link|meta)[^>]*\/?>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');

export const ScannerDokumenView: React.FC<ScannerDokumenViewProps> = ({ profile }) => {
  const [pages, setPages] = useState<ScannedPageItem[]>([]);
  const [activePageId, setActivePageId] = useState<string>('');
  const [stageMode, setStageMode] = useState<StageMode>('preview');
  const [showCompareOriginal, setShowCompareOriginal] = useState(false);

  const [documentName, setDocumentName] = useState(
    `Scan_Dokumen_${new Date().toISOString().slice(0, 10)}`
  );
  const [documentHint, setDocumentHint] = useState('');
  const [aiMode, setAiMode] = useState<'tidy-official' | 'ocr-literal'>('tidy-official');
  const [includeKopInDoc, setIncludeKopInDoc] = useState(false);
  const [aiTidyResult, setAiTidyResult] = useState<AiScanTidyResult | null>(null);
  const [editingAiText, setEditingAiText] = useState(false);
  const [copiedText, setCopiedText] = useState(false);

  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Camera state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Interactive corner drag state
  const cropWrapRef = useRef<HTMLDivElement | null>(null);
  const [draggingCornerIdx, setDraggingCornerIdx] = useState<number | null>(null);
  const [printMode, setPrintMode] = useState<'none' | 'scan' | 'ai'>('none');

  const activePage = useMemo(
    () => pages.find(p => p.id === activePageId) || pages[0] || null,
    [pages, activePageId]
  );

  // Stop camera stream helper
  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopCamera();
      setCameraError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Peramban tidak mendukung akses kamera langsung. Gunakan tombol Unggah Foto.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 2560 },
            height: { ideal: 1440 }
          },
          audio: false
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch (err: any) {
        setCameraError(
          err?.name === 'NotAllowedError'
            ? 'Izin kamera ditolak. Aktifkan izin kamera pada peramban Anda atau unggah foto dokumen.'
            : 'Kamera tidak dapat dibuka pada perangkat ini. Silakan unggah foto dokumen.'
        );
      }
    },
    [stopCamera]
  );

  useEffect(() => {
    if (cameraOpen) {
      startCamera(facingMode);
    } else {
      stopCamera();
    }
  }, [cameraOpen, facingMode, startCamera, stopCamera]);

  // Add raw image(s) -> normalize HD -> heuristic crop -> render HD scan
  const addImageSources = useCallback(
    async (dataUrls: string[]) => {
      if (dataUrls.length === 0) return;
      setNotice(null);
      setBusyMessage(`Memproses ${dataUrls.length} halaman ke kualitas HD scanner...`);
      try {
        const newItems: ScannedPageItem[] = [];
        for (let i = 0; i < dataUrls.length; i++) {
          const norm = await normalizeSourceImage(dataUrls[i], 2400);
          const autoCorners = await detectHeuristicPaperCorners(norm.dataUrl);
          const isLandscape = norm.width > norm.height * 1.1;
          const enhancement: ScanPageEnhancement = {
            ...DEFAULT_ENHANCEMENT,
            orientation: isLandscape ? 'landscape' : 'portrait'
          };
          const rendered = await renderScannedPage(norm.dataUrl, autoCorners, enhancement);
          newItems.push({
            id: `scan-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            label: `Halaman ${pages.length + i + 1}`,
            rawDataUrl: norm.dataUrl,
            rawWidth: norm.width,
            rawHeight: norm.height,
            corners: autoCorners,
            rotationDeg: 0,
            enhancement,
            processedDataUrl: rendered.dataUrl,
            processedWidth: rendered.width,
            processedHeight: rendered.height
          });
        }
        setPages(prev => [...prev, ...newItems]);
        setActivePageId(newItems[0].id);
        setStageMode('crop');
        setNotice({
          type: 'ok',
          text: `${newItems.length} halaman siap. Tarik 4 titik sudut atau tekan "Deteksi Sudut AI" untuk hasil presisi ala scanner dinas.`
        });
      } catch (err: any) {
        setNotice({ type: 'err', text: err?.message || 'Gagal memproses foto dokumen.' });
      } finally {
        setBusyMessage(null);
      }
    },
    [pages.length]
  );

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter(f => f.type.startsWith('image/'));
    if (files.length === 0) {
      setNotice({ type: 'err', text: 'Pilih file gambar dokumen (JPG, PNG, WebP).' });
      return;
    }
    try {
      const urls = await Promise.all(files.map(readFileAsDataUrl));
      await addImageSources(urls);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Gagal membaca file gambar.' });
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCaptureFromCamera = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, c.width, c.height);
    const dataUrl = c.toDataURL('image/jpeg', 0.95);
    setCameraOpen(false);
    await addImageSources([dataUrl]);
  };

  // Re-render a single page cleanly with given corners / enhancement
  const reprocessPage = useCallback(
    async (
      pageId: string,
      nextCorners?: [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint],
      nextEnhancement?: ScanPageEnhancement
    ) => {
      const target = pages.find(p => p.id === pageId);
      if (!target) return;
      const corners = nextCorners || target.corners;
      const enhancement = nextEnhancement || target.enhancement;
      const rendered = await renderScannedPage(target.rawDataUrl, corners, enhancement);
      setPages(prev =>
        prev.map(p =>
          p.id === pageId
            ? {
                ...p,
                corners,
                enhancement,
                processedDataUrl: rendered.dataUrl,
                processedWidth: rendered.width,
                processedHeight: rendered.height
              }
            : p
        )
      );
    },
    [pages]
  );

  const handleUpdateEnhancement = async (patch: Partial<ScanPageEnhancement>) => {
    if (!activePage) return;
    const nextEnh = { ...activePage.enhancement, ...patch };
    setPages(prev =>
      prev.map(p => (p.id === activePage.id ? { ...p, enhancement: nextEnh } : p))
    );
    try {
      await reprocessPage(activePage.id, activePage.corners, nextEnh);
    } catch {
      // ignore transient render error
    }
  };

  const handleApplyEnhancementAll = async () => {
    if (!activePage || pages.length === 0) return;
    setBusyMessage(`Menerapkan pengaturan ke ${pages.length} halaman...`);
    try {
      const updated = await Promise.all(
        pages.map(async p => {
          const enh = { ...activePage.enhancement };
          const rendered = await renderScannedPage(p.rawDataUrl, p.corners, enh);
          return {
            ...p,
            enhancement: enh,
            processedDataUrl: rendered.dataUrl,
            processedWidth: rendered.width,
            processedHeight: rendered.height
          };
        })
      );
      setPages(updated);
      setNotice({ type: 'ok', text: `Pengaturan scanner berhasil diterapkan ke seluruh ${updated.length} halaman.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Gagal memproses ulang semua halaman.' });
    } finally {
      setBusyMessage(null);
    }
  };

  const handleRotatePage = async (clockwise: boolean) => {
    if (!activePage) return;
    setBusyMessage('Memutar halaman...');
    try {
      const rot = await rotateDataUrl90(activePage.rawDataUrl, clockwise);
      const nextOrientation: ScanOrientation =
        rot.width > rot.height * 1.1 ? 'landscape' : 'portrait';
      const nextEnh: ScanPageEnhancement = {
        ...activePage.enhancement,
        orientation: nextOrientation
      };
      const nextCorners = [...DEFAULT_FULL_CORNERS] as [
        NormalizedPoint,
        NormalizedPoint,
        NormalizedPoint,
        NormalizedPoint
      ];
      const rendered = await renderScannedPage(rot.dataUrl, nextCorners, nextEnh);
      setPages(prev =>
        prev.map(p =>
          p.id === activePage.id
            ? {
                ...p,
                rawDataUrl: rot.dataUrl,
                rawWidth: rot.width,
                rawHeight: rot.height,
                corners: nextCorners,
                rotationDeg: (p.rotationDeg + (clockwise ? 90 : 270)) % 360,
                enhancement: nextEnh,
                processedDataUrl: rendered.dataUrl,
                processedWidth: rendered.width,
                processedHeight: rendered.height
              }
            : p
        )
      );
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Gagal memutar gambar.' });
    } finally {
      setBusyMessage(null);
    }
  };

  const handleAiAutoDetectCorners = async () => {
    if (!activePage) return;
    setNotice(null);
    setBusyMessage('AI mendeteksi 4 sudut kertas & kualitas terbaik...');
    try {
      const det = await detectDocumentCornersWithAi(activePage.rawDataUrl);
      let rawUrl = activePage.rawDataUrl;
      let rawW = activePage.rawWidth;
      let rawH = activePage.rawHeight;
      let corners = det.corners;

      // Apply upright rotation if AI strongly suggests 90/180/270
      if (det.rotationCw === 90 || det.rotationCw === 180 || det.rotationCw === 270) {
        const steps = det.rotationCw / 90;
        for (let s = 0; s < steps; s++) {
          const r = await rotateDataUrl90(rawUrl, true);
          rawUrl = r.dataUrl;
          rawW = r.width;
          rawH = r.height;
        }
        corners = await detectHeuristicPaperCorners(rawUrl);
      }

      const nextEnh: ScanPageEnhancement = {
        ...activePage.enhancement,
        preset: det.recommendedPreset,
        orientation: rawW > rawH * 1.1 ? 'landscape' : 'portrait'
      };
      const rendered = await renderScannedPage(rawUrl, corners, nextEnh);
      setPages(prev =>
        prev.map(p =>
          p.id === activePage.id
            ? {
                ...p,
                rawDataUrl: rawUrl,
                rawWidth: rawW,
                rawHeight: rawH,
                corners,
                enhancement: nextEnh,
                processedDataUrl: rendered.dataUrl,
                processedWidth: rendered.width,
                processedHeight: rendered.height
              }
            : p
        )
      );
      setStageMode('preview');
      setNotice({
        type: 'ok',
        text: `AI selesai merapikan batas kertas (${det.recommendedPreset}). ${det.catatan || ''}`
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Deteksi sudut AI gagal.' });
    } finally {
      setBusyMessage(null);
    }
  };

  const handleRunAiTidy = async () => {
    if (pages.length === 0) return;
    setNotice(null);
    setBusyMessage(
      aiMode === 'tidy-official'
        ? `AI membaca & merapikan tata naskah ${pages.length} halaman dokumen dinas...`
        : `AI menjalankan OCR presisi pada ${pages.length} halaman...`
    );
    try {
      const targetPaper = pages[0].enhancement.paperSize === 'F4' ? 'F4' : 'A4';
      const res = await tidyScannedPagesWithAi({
        pages,
        mode: aiMode,
        paperSize: targetPaper,
        documentHint: documentHint.trim() || undefined
      });
      setAiTidyResult(res);
      if (res.suggestedFilename) {
        setDocumentName(res.suggestedFilename);
      }
      setStageMode('ai-tidy');
      setEditingAiText(false);
      setNotice({
        type: 'ok',
        text: `Dokumen "${res.judulDokumen || documentName}" berhasil dirapikan AI. Siap diunduh ke .DOC (editable) atau dicetak PDF!`
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Gagal merapikan dokumen dengan AI.' });
    } finally {
      setBusyMessage(null);
    }
  };

  // Dragging 4 corners handlers (pointer events work on mouse + touch!)
  const updateCornerFromPointer = useCallback(
    (clientX: number, clientY: number, cornerIdx: number) => {
      if (!cropWrapRef.current || !activePage) return;
      const rect = cropWrapRef.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = Math.min(0.995, Math.max(0.005, (clientX - rect.left) / rect.width));
      const ny = Math.min(0.995, Math.max(0.005, (clientY - rect.top) / rect.height));
      setPages(prev =>
        prev.map(p => {
          if (p.id !== activePage.id) return p;
          const next = [...p.corners] as [
            NormalizedPoint,
            NormalizedPoint,
            NormalizedPoint,
            NormalizedPoint
          ];
          next[cornerIdx] = { x: nx, y: ny };
          return { ...p, corners: next };
        })
      );
    },
    [activePage]
  );

  useEffect(() => {
    if (draggingCornerIdx === null) return;
    const onMove = (e: PointerEvent) => {
      e.preventDefault();
      updateCornerFromPointer(e.clientX, e.clientY, draggingCornerIdx);
    };
    const onUp = () => {
      setDraggingCornerIdx(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingCornerIdx, updateCornerFromPointer]);

  const handleConfirmCrop = async () => {
    if (!activePage) return;
    setBusyMessage('Meluruskan perspektif & meningkatkan ketajaman HD...');
    try {
      await reprocessPage(activePage.id, activePage.corners, activePage.enhancement);
      setStageMode('preview');
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Gagal menerapkan potongan perspektif.' });
    } finally {
      setBusyMessage(null);
    }
  };

  const handleMovePage = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= pages.length) return;
    const next = [...pages];
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    setPages(next);
  };

  const handleDeletePage = (id: string) => {
    setPages(prev => {
      const next = prev.filter(p => p.id !== id);
      if (activePageId === id) {
        setActivePageId(next[0]?.id || '');
      }
      return next;
    });
  };

  const handlePrint = (mode: 'scan' | 'ai') => {
    setPrintMode(mode);
    setTimeout(() => {
      window.print();
      setTimeout(() => setPrintMode('none'), 300);
    }, 150);
  };

  const safeAiHtml = useMemo(
    () => (aiTidyResult ? sanitizeRenderHtml(aiTidyResult.htmlRapih) : ''),
    [aiTidyResult]
  );

  // Print overlay view (clean A4/F4 precision when printing)
  if (printMode !== 'none') {
    return (
      <div className="bg-white text-black print:block">
        {printMode === 'scan' &&
          pages.map((p, idx) => (
            <div
              key={p.id}
              className="w-full flex items-center justify-center"
              style={{
                pageBreakAfter: idx < pages.length - 1 ? 'always' : 'auto'
              }}
            >
              <img
                src={p.processedDataUrl}
                alt={p.label}
                className="w-full h-auto object-contain"
              />
            </div>
          ))}
        {printMode === 'ai' && aiTidyResult && (
          <div className="p-8 font-serif text-[12pt] leading-relaxed">
            {includeKopInDoc && <OfficialKopSurat profile={profile} />}
            <div
              className={includeKopInDoc ? 'mt-4' : ''}
              dangerouslySetInnerHTML={{ __html: safeAiHtml }}
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header & Export Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-bold">
              <ScanLine className="w-3.5 h-3.5" />
              Scanner Dokumen Dinas HD &amp; AI
            </div>
            <h1 className="text-lg sm:text-xl font-black text-slate-900 mt-1">
              Scan Foto Dokumen → PDF HD &amp; Word (.DOC) Presisi
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              Luruskan perspektif 4 sudut, hapus bayangan otomatis layaknya scanner meja dinas, dan
              rapikan isi dokumen ke format editable Word dengan AI.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
            >
              <Camera className="w-4 h-4 text-amber-300" />
              Buka Kamera HD
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Unggah Foto
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={e => handleFilesSelected(e.target.files)}
            />
          </div>
        </div>

        {/* Export Controls (visible when pages exist) */}
        {pages.length > 0 && (
          <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <span className="text-xs font-bold text-slate-600 shrink-0">Nama File:</span>
              <input
                type="text"
                value={documentName}
                onChange={e => setDocumentName(e.target.value)}
                className="flex-1 max-w-xs px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => exportScannedPagesToPdf(pages, documentName)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer shadow-sm"
              >
                <FileDown className="w-4 h-4" />
                Unduh PDF HD ({pages.length} hal)
              </button>
              <button
                type="button"
                onClick={() => exportScannedPagesToDoc(pages, documentName)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer shadow-sm"
              >
                <FileImage className="w-4 h-4" />
                Unduh .DOC (Gambar HD)
              </button>
              {aiTidyResult && (
                <button
                  type="button"
                  onClick={() =>
                    exportAiTidyToDoc(
                      aiTidyResult,
                      profile,
                      documentName,
                      activePage?.enhancement.paperSize === 'F4' ? 'F4' : 'A4',
                      includeKopInDoc
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer shadow-sm"
                >
                  <FileText className="w-4 h-4" />
                  Unduh .DOC Editable (AI)
                </button>
              )}
              <button
                type="button"
                onClick={() => handlePrint(stageMode === 'ai-tidy' && aiTidyResult ? 'ai' : 'scan')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-bold cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Cetak
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Busy / Notice banners */}
      {busyMessage && (
        <div className="px-4 py-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs font-bold flex items-center gap-2.5">
          <RefreshCw className="w-4 h-4 animate-spin text-sky-700 shrink-0" />
          <span>{busyMessage}</span>
        </div>
      )}

      {notice && !busyMessage && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : notice.type === 'err'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-sky-50 border-sky-200 text-sky-800'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Empty Upload Dropzone */}
      {pages.length === 0 ? (
        <div
          onDragOver={e => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={e => {
            e.preventDefault();
            setIsDraggingFile(false);
            handleFilesSelected(e.dataTransfer.files);
          }}
          className={`rounded-3xl border-2 border-dashed p-10 sm:p-16 text-center transition bg-white ${
            isDraggingFile ? 'border-sky-500 bg-sky-50/70' : 'border-slate-300'
          }`}
        >
          <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center mx-auto mb-4">
            <ScanLine className="w-9 h-9" />
          </div>
          <h2 className="text-lg font-black text-slate-900">
            Mulai Scan Dokumen Fisik Anda
          </h2>
          <p className="text-xs text-slate-600 max-w-md mx-auto mt-1.5 leading-relaxed">
            Ambil foto dokumen langsung dari kamera HP/webcam atau tarik &amp; jatuhkan beberapa
            foto surat ke sini. Sistem akan meluruskan perspektif, menghapus bayangan, dan
            mengekspor ke <strong>PDF HD</strong> atau <strong>.DOC (Word)</strong>.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer shadow-sm"
            >
              <Camera className="w-4 h-4 text-amber-300" />
              Ambil Foto dari Kamera
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer shadow-sm"
            >
              <Upload className="w-4 h-4" />
              Pilih Banyak Foto Dokumen
            </button>
          </div>
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl mx-auto text-left text-xs">
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                <Crop className="w-4 h-4 text-indigo-600" />
                Presisi 4 Sudut
              </div>
              <div className="text-[11px] text-slate-600 mt-1">
                Koreksi foto miring menjadi persegi presisi ukuran A4/F4 ala flatbed scanner.
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-500" />
                Hapus Bayangan HD
              </div>
              <div className="text-[11px] text-slate-600 mt-1">
                Magic Color &amp; B&amp;W Dinas meratakan cahaya kertas tanpa menghilangkan stempel.
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                <Wand2 className="w-4 h-4 text-emerald-600" />
                Perapihan &amp; OCR AI
              </div>
              <div className="text-[11px] text-slate-600 mt-1">
                Susun ulang isi surat &amp; tabel menjadi file Word (.DOC) siap diedit.
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* LEFT: Multi-Page Queue */}
          <div className="xl:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-extrabold uppercase text-slate-700 flex items-center gap-1">
                <Layers className="w-3.5 h-3.5 text-sky-600" />
                Halaman ({pages.length})
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 cursor-pointer"
                title="Tambah halaman"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex xl:flex-col gap-2 overflow-x-auto xl:overflow-y-auto xl:max-h-[640px] pb-1 xl:pb-0">
              {pages.map((p, idx) => {
                const active = activePage?.id === p.id;
                return (
                  <div
                    key={p.id}
                    className={`shrink-0 w-28 xl:w-full rounded-xl border p-1.5 transition ${
                      active
                        ? 'border-sky-500 bg-sky-50 ring-1 ring-sky-400'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActivePageId(p.id)}
                      className="w-full cursor-pointer"
                    >
                      <div className="aspect-[210/297] w-full bg-slate-100 rounded-lg overflow-hidden border border-slate-200">
                        <img
                          src={p.processedDataUrl}
                          alt={p.label}
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="text-[10.5px] font-bold text-slate-800 mt-1 text-center truncate">
                        Hal. {idx + 1}
                      </div>
                    </button>
                    <div className="flex items-center justify-center gap-1 mt-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMovePage(idx, -1)}
                        className="p-1 rounded hover:bg-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                        title="Geser naik"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === pages.length - 1}
                        onClick={() => handleMovePage(idx, 1)}
                        className="p-1 rounded hover:bg-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                        title="Geser turun"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePage(p.id)}
                        className="p-1 rounded hover:bg-rose-100 text-rose-600 cursor-pointer"
                        title="Hapus halaman"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* CENTER: Workspace Stage */}
          <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
            {/* Stage Mode Tabs */}
            <div className="px-3 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-white rounded-xl border border-slate-200 p-1">
                <button
                  type="button"
                  onClick={() => setStageMode('crop')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    stageMode === 'crop'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Crop className="w-3.5 h-3.5" />
                  4 Sudut &amp; Perspektif
                </button>
                <button
                  type="button"
                  onClick={() => setStageMode('preview')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    stageMode === 'preview'
                      ? 'bg-sky-700 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  Hasil Scan HD
                </button>
                <button
                  type="button"
                  onClick={() => setStageMode('ai-tidy')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    stageMode === 'ai-tidy'
                      ? 'bg-emerald-700 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  Dokumen AI
                </button>
              </div>

              {activePage && stageMode !== 'ai-tidy' && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleRotatePage(false)}
                    className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                    title="Putar 90° kiri"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRotatePage(true)}
                    className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                    title="Putar 90° kanan"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Stage Body */}
            <div className="p-4 bg-slate-100/80 min-h-[520px] flex flex-col items-center justify-center">
              {stageMode === 'crop' && activePage && (
                <div className="w-full space-y-3">
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={handleAiAutoDetectCorners}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold cursor-pointer shadow-sm"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      Deteksi Sudut &amp; Rotasi Otomatis (AI)
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const c = await detectHeuristicPaperCorners(activePage.rawDataUrl);
                        setPages(prev =>
                          prev.map(p => (p.id === activePage.id ? { ...p, corners: c } : p))
                        );
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                      Auto Cepat
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPages(prev =>
                          prev.map(p =>
                            p.id === activePage.id
                              ? {
                                  ...p,
                                  corners: [...DEFAULT_FULL_CORNERS] as [
                                    NormalizedPoint,
                                    NormalizedPoint,
                                    NormalizedPoint,
                                    NormalizedPoint
                                  ]
                                }
                              : p
                          )
                        )
                      }
                      className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      Pilih Penuh
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmCrop}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-sm"
                    >
                      <Check className="w-4 h-4" />
                      Terapkan &amp; Luruskan HD
                    </button>
                  </div>

                  <div className="flex justify-center">
                    <div
                      ref={cropWrapRef}
                      className="relative inline-block max-w-full select-none touch-none rounded-xl overflow-hidden shadow-lg bg-slate-900"
                    >
                      <img
                        src={activePage.rawDataUrl}
                        alt="Sumber dokumen"
                        className="block max-h-[540px] w-auto max-w-full pointer-events-none"
                        draggable={false}
                      />
                      <svg
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        className="absolute inset-0 w-full h-full pointer-events-none"
                      >
                        <polygon
                          points={activePage.corners
                            .map(c => `${c.x * 100},${c.y * 100}`)
                            .join(' ')}
                          fill="rgba(14, 165, 233, 0.16)"
                          stroke="#0284c7"
                          strokeWidth="0.6"
                          vectorEffect="non-scaling-stroke"
                        />
                        {/* Subtle center crosshair lines for horizontal/vertical alignment */}
                        <line
                          x1={((activePage.corners[0].x + activePage.corners[3].x) / 2) * 100}
                          y1={((activePage.corners[0].y + activePage.corners[3].y) / 2) * 100}
                          x2={((activePage.corners[1].x + activePage.corners[2].x) / 2) * 100}
                          y2={((activePage.corners[1].y + activePage.corners[2].y) / 2) * 100}
                          stroke="rgba(255,255,255,0.65)"
                          strokeDasharray="2 2"
                          strokeWidth="0.35"
                        />
                        <line
                          x1={((activePage.corners[0].x + activePage.corners[1].x) / 2) * 100}
                          y1={((activePage.corners[0].y + activePage.corners[1].y) / 2) * 100}
                          x2={((activePage.corners[3].x + activePage.corners[2].x) / 2) * 100}
                          y2={((activePage.corners[3].y + activePage.corners[2].y) / 2) * 100}
                          stroke="rgba(255,255,255,0.65)"
                          strokeDasharray="2 2"
                          strokeWidth="0.35"
                        />
                      </svg>
                      {activePage.corners.map((c, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onPointerDown={e => {
                            e.preventDefault();
                            setDraggingCornerIdx(idx);
                          }}
                          title={`Geser sudut ${CORNER_LABELS[idx]}`}
                          className="absolute w-7 h-7 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-600/90 border-[3px] border-white shadow-lg flex items-center justify-center text-[10px] font-black text-white cursor-grab active:cursor-grabbing hover:scale-110 transition-transform"
                          style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%` }}
                        >
                          {idx + 1}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="text-center text-[11px] text-slate-500">
                    Tarik titik 1–4 tepat ke keempat sudut kertas dokumen, lalu tekan{' '}
                    <strong>Terapkan &amp; Luruskan HD</strong>.
                  </div>
                </div>
              )}

              {stageMode === 'preview' && activePage && (
                <div className="w-full space-y-2.5 flex flex-col items-center">
                  <div className="w-full flex flex-wrap items-center justify-between gap-2 text-xs px-1">
                    <span className="font-mono font-bold text-slate-700 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                      {activePage.processedWidth} × {activePage.processedHeight} px ·{' '}
                      {activePage.enhancement.paperSize} ({activePage.enhancement.dpi} DPI)
                    </span>
                    <button
                      type="button"
                      onPointerDown={() => setShowCompareOriginal(true)}
                      onPointerUp={() => setShowCompareOriginal(false)}
                      onPointerLeave={() => setShowCompareOriginal(false)}
                      onClick={() => setShowCompareOriginal(prev => !prev)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold cursor-pointer"
                    >
                      <FlipHorizontal className="w-3.5 h-3.5" />
                      {showCompareOriginal ? 'Menampilkan Foto Asli' : 'Bandingkan dengan Asli'}
                    </button>
                  </div>
                  <div className="bg-white p-2 rounded-xl shadow-lg border border-slate-300 max-w-full">
                    <img
                      src={
                        showCompareOriginal ? activePage.rawDataUrl : activePage.processedDataUrl
                      }
                      alt="Pratinjau hasil scan HD"
                      className="max-h-[580px] w-auto max-w-full object-contain rounded"
                    />
                  </div>
                </div>
              )}

              {stageMode === 'ai-tidy' && (
                <div className="w-full space-y-3">
                  {!aiTidyResult ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
                      <Wand2 className="w-10 h-10 text-emerald-600 mx-auto" />
                      <div className="text-sm font-extrabold text-slate-900">
                        Belum Ada Hasil Perapihan AI
                      </div>
                      <p className="text-xs text-slate-600 max-w-md mx-auto">
                        Klik tombol <strong>Rapikan &amp; Baca dengan AI</strong> di panel kanan
                        untuk menyusun ulang isi dokumen dan tabel menjadi file Word (.DOC) siap
                        diedit dan dicetak rapi.
                      </p>
                      <button
                        type="button"
                        onClick={handleRunAiTidy}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4 text-amber-300" />
                        Rapikan Sekarang dengan AI
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3 w-full">
                      {/* Metadata summary */}
                      <div className="bg-white rounded-xl border border-emerald-200 p-3.5 text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-extrabold text-emerald-900">
                            {aiTidyResult.judulDokumen || 'Dokumen Hasil Perapihan AI'}
                          </div>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10.5px]">
                            {aiTidyResult.jenisDokumen || 'Dokumen Dinas'}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600">
                          {aiTidyResult.nomorSurat && (
                            <span>
                              <strong>No:</strong> {aiTidyResult.nomorSurat}
                            </span>
                          )}
                          {aiTidyResult.tanggalSurat && (
                            <span>
                              <strong>Tgl:</strong> {aiTidyResult.tanggalSurat}
                            </span>
                          )}
                          {aiTidyResult.pengirim && (
                            <span>
                              <strong>Dari:</strong> {aiTidyResult.pengirim}
                            </span>
                          )}
                        </div>
                        {aiTidyResult.catatanKualitas && (
                          <div className="text-[11px] bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 text-amber-900">
                            <strong>Catatan AI:</strong> {aiTidyResult.catatanKualitas}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={includeKopInDoc}
                              onChange={e => setIncludeKopInDoc(e.target.checked)}
                            />
                            Sertakan Kop Sekolah pada .DOC/Cetak
                          </label>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingAiText(v => !v)}
                              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-bold cursor-pointer"
                            >
                              {editingAiText ? 'Pratinjau Dokumen' : 'Edit HTML/Isi'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard
                                  ?.writeText(aiTidyResult.plainText || '')
                                  .catch(() => {});
                                setCopiedText(true);
                                setTimeout(() => setCopiedText(false), 1800);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-bold cursor-pointer"
                            >
                              {copiedText ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              {copiedText ? 'Tersalin' : 'Salin Teks'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                exportAiTidyToDoc(
                                  aiTidyResult,
                                  profile,
                                  documentName,
                                  activePage?.enhancement.paperSize === 'F4' ? 'F4' : 'A4',
                                  includeKopInDoc
                                )
                              }
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              Unduh .DOC Editable
                            </button>
                          </div>
                        </div>
                      </div>

                      {editingAiText ? (
                        <textarea
                          rows={18}
                          value={aiTidyResult.htmlRapih}
                          onChange={e =>
                            setAiTidyResult(prev =>
                              prev ? { ...prev, htmlRapih: e.target.value } : prev
                            )
                          }
                          className="w-full p-4 rounded-xl border border-slate-300 bg-white font-mono text-xs outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      ) : (
                        <div className="bg-white rounded-xl border border-slate-300 shadow-md p-6 sm:p-8 max-h-[540px] overflow-y-auto font-serif text-[12pt] leading-relaxed text-black">
                          {includeKopInDoc && <OfficialKopSurat profile={profile} compact />}
                          <div
                            className={`[&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-slate-500 [&_th]:p-1.5 [&_td]:border [&_td]:border-slate-400 [&_td]:p-1.5 [&_p]:mb-2 [&_p]:text-justify [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 ${
                              includeKopInDoc ? 'mt-4' : ''
                            }`}
                            dangerouslySetInnerHTML={{ __html: safeAiHtml }}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Scanner Enhancement & AI Assistant Controls */}
          <div className="xl:col-span-3 space-y-4">
            {activePage && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-4 text-xs">
                <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  Kualitas Scanner Dinas
                </div>

                {/* Preset Grid */}
                <div className="grid grid-cols-2 gap-2">
                  {PRESET_OPTIONS.map(opt => {
                    const active = activePage.enhancement.preset === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleUpdateEnhancement({ preset: opt.id })}
                        className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                          active
                            ? 'bg-sky-50 border-sky-500 ring-1 ring-sky-400 text-sky-950'
                            : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="font-extrabold text-[11.5px]">{opt.label}</div>
                        <div className="text-[10px] text-slate-500 leading-tight mt-0.5">
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Paper / Orientation / DPI */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1 text-[11px]">
                      Ukuran Kertas
                    </label>
                    <select
                      value={activePage.enhancement.paperSize}
                      onChange={e =>
                        handleUpdateEnhancement({ paperSize: e.target.value as ScanPaperSize })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold outline-none"
                    >
                      <option value="A4">A4 (210×297)</option>
                      <option value="F4">F4 (215×330)</option>
                      <option value="AUTO">Otomatis</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1 text-[11px]">
                      Resolusi HD
                    </label>
                    <select
                      value={activePage.enhancement.dpi}
                      onChange={e =>
                        handleUpdateEnhancement({ dpi: Number(e.target.value) as ScanDpiPreset })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold outline-none"
                    >
                      <option value={150}>150 DPI</option>
                      <option value={220}>220 DPI (HD)</option>
                      <option value={300}>300 DPI (Ultra)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {(['portrait', 'landscape'] as ScanOrientation[]).map(ori => (
                    <button
                      key={ori}
                      type="button"
                      onClick={() => handleUpdateEnhancement({ orientation: ori })}
                      className={`py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        activePage.enhancement.orientation === ori
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {ori === 'portrait' ? 'Potret' : 'Lanskap'}
                    </button>
                  ))}
                </div>

                {/* Fine Sliders */}
                <div className="space-y-2.5 pt-1 border-t border-slate-100">
                  <div>
                    <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-0.5">
                      <span>Kecerahan</span>
                      <span className="font-mono">{activePage.enhancement.brightness}</span>
                    </div>
                    <input
                      type="range"
                      min={-40}
                      max={40}
                      value={activePage.enhancement.brightness}
                      onChange={e =>
                        handleUpdateEnhancement({ brightness: Number(e.target.value) })
                      }
                      className="w-full accent-sky-600"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-0.5">
                      <span>Kontras</span>
                      <span className="font-mono">{activePage.enhancement.contrast}</span>
                    </div>
                    <input
                      type="range"
                      min={-30}
                      max={60}
                      value={activePage.enhancement.contrast}
                      onChange={e => handleUpdateEnhancement({ contrast: Number(e.target.value) })}
                      className="w-full accent-sky-600"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-0.5">
                      <span>Ketajaman Teks</span>
                      <span className="font-mono">{activePage.enhancement.sharpness}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={activePage.enhancement.sharpness}
                      onChange={e => handleUpdateEnhancement({ sharpness: Number(e.target.value) })}
                      className="w-full accent-sky-600"
                    />
                  </div>
                </div>

                {pages.length > 1 && (
                  <button
                    type="button"
                    onClick={handleApplyEnhancementAll}
                    className="w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px] cursor-pointer"
                  >
                    Terapkan ke Semua ({pages.length}) Halaman
                  </button>
                )}
              </div>
            )}

            {/* AI Tidying Panel */}
            <div className="bg-gradient-to-br from-emerald-50 to-sky-50 rounded-2xl border border-emerald-200 shadow-sm p-4 space-y-3 text-xs">
              <div className="font-extrabold text-emerald-950 flex items-center gap-1.5">
                <Wand2 className="w-4 h-4 text-emerald-700" />
                Perapihan Dokumen dengan AI
              </div>
              <p className="text-[11px] text-slate-700 leading-snug">
                Ubah foto scan menjadi teks &amp; tabel resmi Word (<strong>.DOC editable</strong>)
                secara akurat tanpa mengarang data.
              </p>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setAiMode('tidy-official')}
                  className={`py-1.5 px-2 rounded-lg border text-[10.5px] font-bold cursor-pointer ${
                    aiMode === 'tidy-official'
                      ? 'bg-emerald-700 text-white border-emerald-800'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  Tata Naskah Dinas
                </button>
                <button
                  type="button"
                  onClick={() => setAiMode('ocr-literal')}
                  className={`py-1.5 px-2 rounded-lg border text-[10.5px] font-bold cursor-pointer ${
                    aiMode === 'ocr-literal'
                      ? 'bg-emerald-700 text-white border-emerald-800'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  OCR Apa Adanya
                </button>
              </div>

              <input
                type="text"
                value={documentHint}
                onChange={e => setDocumentHint(e.target.value)}
                placeholder="Petunjuk opsional (mis: Surat Tugas / Daftar Nilai)"
                className="w-full px-3 py-2 text-[11px] bg-white border border-emerald-200 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500"
              />

              <button
                type="button"
                disabled={Boolean(busyMessage) || pages.length === 0}
                onClick={handleRunAiTidy}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-sm"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                Rapikan &amp; Baca dengan AI
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live HD Camera Capture Modal */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 flex flex-col items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-slate-900 rounded-3xl border border-slate-700 overflow-hidden shadow-2xl flex flex-col">
            <div className="px-4 py-3 flex items-center justify-between text-white border-b border-slate-800">
              <div className="text-xs font-extrabold flex items-center gap-2">
                <Camera className="w-4 h-4 text-amber-300" />
                Kamera Scanner Dokumen HD
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode(m => (m === 'environment' ? 'user' : 'environment'))
                  }
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold cursor-pointer"
                >
                  Ganti Kamera
                </button>
                <button
                  type="button"
                  onClick={() => setCameraOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="relative bg-black aspect-[4/3] sm:aspect-[16/10] flex items-center justify-center overflow-hidden">
              {cameraError ? (
                <div className="p-6 text-center text-xs text-rose-300 max-w-sm">
                  {cameraError}
                </div>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-contain"
                  />
                  {/* Paper alignment guide frame */}
                  <div className="absolute inset-6 sm:inset-8 border-2 border-dashed border-amber-300/80 rounded-xl pointer-events-none flex items-end justify-center pb-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-black/60 text-amber-200 text-[10px] font-bold">
                      Posisikan seluruh tepi kertas di dalam bingkai
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="px-6 py-4 flex items-center justify-center gap-4 bg-slate-900 border-t border-slate-800">
              <button
                type="button"
                disabled={Boolean(cameraError)}
                onClick={handleCaptureFromCamera}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer disabled:opacity-40 shadow-lg"
              >
                <Camera className="w-4 h-4" />
                Ambil Foto Dokumen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
