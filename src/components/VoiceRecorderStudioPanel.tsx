import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileAudio,
  FileText,
  Lightbulb,
  Loader2,
  Mic,
  Pause,
  Play,
  Printer,
  ScrollText,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Wand2
} from 'lucide-react';
import {
  RapatAiAnalysisResult,
  RapatAudioRecordingItem,
  SchoolProfile,
  VoiceAnalysisMode
} from '../types';
import {
  buildAnalysisPlainText,
  deleteMediaBlob,
  downloadAnalysisWordDoc,
  downloadTextFile,
  formatDurationClock,
  formatMediaByteSize,
  formatTanggalIndonesia,
  getMediaBlob,
  saveMediaBlob,
  triggerBlobDownload
} from '../services/rapatPkbStorage';
import { OfficialKopSurat } from './OfficialKopSurat';
import { resolveDirectImageUrl } from './ExamCardBarcode';

interface VoiceRecorderStudioPanelProps {
  profile: SchoolProfile;
  title: string;
  category: string;
  dateLabel?: string;
  dateIso?: string;
  tempat?: string;
  participantsContext?: string;
  rekamanList: RapatAudioRecordingItem[];
  transkripSuara: string;
  analisisAi?: RapatAiAnalysisResult;
  onChangeRekamanList: (next: RapatAudioRecordingItem[]) => void;
  onChangeTranskrip: (next: string) => void;
  onChangeAnalisis: (next: RapatAiAnalysisResult | undefined) => void;
  onApplyToNotulen?: (analysis: RapatAiAnalysisResult) => void;
  onOpenPrintA4?: () => void;
  onToast?: (msg: string) => void;
}

type ResultTab = 'ringkasan' | 'brainstorming' | 'notulen' | 'laporan';

const makeId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',').pop() || '' : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas audio.'));
    reader.readAsDataURL(blob);
  });

const pickSupportedAudioMime = (): string => {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus'
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c)) return c;
    } catch {
      // ignore unsupported check error
    }
  }
  return '';
};

const AudioBlobPlayer: React.FC<{ rec: RapatAudioRecordingItem }> = ({ rec }) => {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objUrl: string | null = null;
    if (!rec.hasBinaryBlob) return;
    getMediaBlob(rec.id).then(stored => {
      if (!active || !stored) return;
      const blob = new Blob([stored.buffer], {
        type: stored.mimeType || rec.mimeType || 'audio/webm'
      });
      objUrl = URL.createObjectURL(blob);
      setUrl(objUrl);
    });
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [rec.id, rec.hasBinaryBlob, rec.mimeType]);

  if (!url) {
    return (
      <div className="text-[11px] text-slate-400 italic py-1">
        Memuat pemutar audio...
      </div>
    );
  }
  return <audio controls src={url} className="w-full h-9" />;
};

const PRIORITY_STYLE: Record<string, string> = {
  Tinggi: 'bg-rose-50 text-rose-700 border-rose-200',
  Sedang: 'bg-amber-50 text-amber-700 border-amber-200',
  Rendah: 'bg-emerald-50 text-emerald-700 border-emerald-200'
};

export const VoiceRecorderStudioPanel: React.FC<VoiceRecorderStudioPanelProps> = ({
  profile,
  title,
  category,
  dateLabel,
  dateIso,
  tempat,
  participantsContext,
  rekamanList,
  transkripSuara,
  analisisAi,
  onChangeRekamanList,
  onChangeTranskrip,
  onChangeAnalisis,
  onApplyToNotulen,
  onOpenPrintA4,
  onToast
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [audioLevels, setAudioLevels] = useState<number[]>(() => Array(20).fill(8));
  const [recordingLabel, setRecordingLabel] = useState('');
  const [appendTranscript, setAppendTranscript] = useState(true);
  const [customInstruction, setCustomInstruction] = useState('');
  const [transcribingId, setTranscribingId] = useState<string | null>(null);
  const [analyzingMode, setAnalyzingMode] = useState<VoiceAnalysisMode | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [resultTab, setResultTab] = useState<ResultTab>('ringkasan');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const recordSecondsRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stopVisualizer = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevels(Array(20).fill(8));
  };

  const cleanupRecordingHandles = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    stopVisualizer();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
  };

  useEffect(() => {
    return () => {
      cleanupRecordingHandles();
    };
  }, []);

  const wordCount = useMemo(() => {
    const clean = transkripSuara.trim();
    if (!clean) return 0;
    return clean.split(/\s+/).length;
  }, [transkripSuara]);

  const notify = (msg: string) => {
    if (onToast) onToast(msg);
  };

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(prev => (prev === key ? null : prev)), 1800);
      notify('Teks disalin ke papan klip.');
    } catch {
      notify('Tidak dapat menyalin otomatis.');
    }
  };

  const startRecording = async () => {
    setErrorBanner(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorBanner('Browser Anda tidak mendukung perekaman mikrofon langsung. Gunakan tombol Unggah File Audio.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Audio visualizer
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        audioCtxRef.current = ctx;
        const buffer = new Uint8Array(analyser.frequencyBinCount);
        const updateBars = () => {
          analyser.getByteFrequencyData(buffer);
          const bars: number[] = [];
          for (let i = 0; i < 20; i++) {
            const val = buffer[i] || 0;
            bars.push(Math.max(8, Math.min(100, Math.round((val / 255) * 100))));
          }
          setAudioLevels(bars);
          rafRef.current = requestAnimationFrame(updateBars);
        };
        updateBars();
      } catch {
        // visualizer optional
      }

      const preferredMime = pickSupportedAudioMime();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime, audioBitsPerSecond: 48000 })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = e => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        const finalDuration = recordSecondsRef.current;
        const mime = recorder.mimeType || preferredMime || 'audio/webm';
        const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        cleanupRecordingHandles();
        setIsRecording(false);
        setIsPaused(false);
        setRecordSeconds(0);
        recordSecondsRef.current = 0;

        if (blob.size < 500) {
          setErrorBanner('Rekaman terlalu singkat atau kosong.');
          return;
        }

        const recId = makeId('rec');
        const label = recordingLabel.trim() || `Rekaman #${rekamanList.length + 1}`;
        const fileName = `${label.replace(/[^a-zA-Z0-9_-]+/g, '_')}.${ext}`;
        const file = new File([blob], fileName, { type: mime });
        const meta = await saveMediaBlob(recId, file);

        const newItem: RapatAudioRecordingItem = {
          id: recId,
          label,
          fileName: meta.fileName,
          mimeType: meta.mimeType,
          sizeBytes: meta.sizeBytes,
          durationSec: finalDuration,
          source: 'rekam_langsung',
          hasBinaryBlob: true,
          recordedAt: new Date().toISOString()
        };
        onChangeRekamanList([newItem, ...rekamanList]);
        setRecordingLabel('');
        notify(`Rekaman "${label}" tersimpan. Klik "Ubah Suara ke Teks" untuk mentranskripsi.`);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(500);
      setIsRecording(true);
      setIsPaused(false);
      setRecordSeconds(0);
      recordSecondsRef.current = 0;
      timerRef.current = window.setInterval(() => {
        setRecordSeconds(prev => {
          const next = prev + 1;
          recordSecondsRef.current = next;
          return next;
        });
      }, 1000);
    } catch (err) {
      cleanupRecordingHandles();
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('permission')) {
        setErrorBanner('Izin mikrofon ditolak browser. Aktifkan izin mikrofon di ikon gembok address bar lalu coba kembali, atau unggah file audio.');
      } else {
        setErrorBanner(`Tidak dapat mengakses mikrofon: ${msg || 'Perangkat audio tidak tersedia.'}`);
      }
    }
  };

  const togglePauseRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      setIsPaused(true);
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    } else if (rec.state === 'paused') {
      rec.resume();
      setIsPaused(false);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds(prev => {
          const next = prev + 1;
          recordSecondsRef.current = next;
          return next;
        });
      }, 1000);
    }
  };

  const stopRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
  };

  const handleUploadAudioFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorBanner(null);
    const added: RapatAudioRecordingItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (f.size > 21 * 1024 * 1024) {
        setErrorBanner(`File "${f.name}" melebihi 21 MB. Kompres audio ke MP3/M4A/WEBM terlebih dahulu agar proses transkripsi lancar.`);
        continue;
      }
      const recId = makeId('aud');
      const meta = await saveMediaBlob(recId, f);
      added.push({
        id: recId,
        label: recordingLabel.trim() || f.name.replace(/\.[^.]+$/, ''),
        fileName: meta.fileName,
        mimeType: meta.mimeType || f.type || 'audio/mpeg',
        sizeBytes: meta.sizeBytes,
        durationSec: 0,
        source: 'unggah_file',
        hasBinaryBlob: true,
        recordedAt: new Date().toISOString()
      });
    }
    if (added.length > 0) {
      onChangeRekamanList([...added, ...rekamanList]);
      setRecordingLabel('');
      notify(`${added.length} file audio berhasil diunggah.`);
    }
  };

  const handleDeleteRecording = async (item: RapatAudioRecordingItem) => {
    if (item.hasBinaryBlob) {
      await deleteMediaBlob(item.id);
    }
    onChangeRekamanList(rekamanList.filter(r => r.id !== item.id));
    notify('Rekaman dihapus.');
  };

  const handleDownloadRecording = async (item: RapatAudioRecordingItem) => {
    const stored = await getMediaBlob(item.id);
    if (!stored) {
      setErrorBanner('File audio tidak ditemukan di penyimpanan lokal.');
      return;
    }
    triggerBlobDownload(stored);
  };

  const handleTranscribe = async (item: RapatAudioRecordingItem) => {
    setErrorBanner(null);
    setTranscribingId(item.id);
    try {
      const stored = await getMediaBlob(item.id);
      if (!stored || !stored.buffer) {
        throw new Error('Berkas audio tidak ditemukan di penyimpanan lokal browser.');
      }
      if (stored.sizeBytes > 21 * 1024 * 1024) {
        throw new Error('Ukuran file melebihi batas 21 MB untuk transkripsi langsung. Gunakan rekaman berdurasi lebih ringkas atau kompres audio.');
      }

      const blob = new Blob([stored.buffer], {
        type: stored.mimeType || item.mimeType || 'audio/webm'
      });
      const audioBase64 = await blobToBase64(blob);

      const res = await fetch('/api/ai/transcribe-audio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType: stored.mimeType || item.mimeType || 'audio/webm',
          contextTitle: `${title} (${item.label})`,
          languageHint: 'Bahasa Indonesia'
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Gagal mentranskripsi audio (HTTP ${res.status}).`);
      }

      const nextText =
        appendTranscript && transkripSuara.trim()
          ? `${transkripSuara.trim()}\n\n--- [${item.label}] ---\n${data.transcript}`
          : data.transcript;
      onChangeTranskrip(nextText);
      notify(`Suara "${item.label}" berhasil diubah menjadi teks!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mentranskripsi suara.';
      setErrorBanner(msg);
    } finally {
      setTranscribingId(null);
    }
  };

  const handleAnalyze = async (mode: VoiceAnalysisMode) => {
    setErrorBanner(null);
    if (transkripSuara.trim().length < 10) {
      setErrorBanner('Silakan rekam & transkripsikan suara, atau ketik/tempel teks transkrip terlebih dahulu sebelum menganalisa.');
      return;
    }
    setAnalyzingMode(mode);
    try {
      const res = await fetch('/api/ai/analyze-transcript', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: transkripSuara,
          mode,
          title,
          category,
          dateLabel: dateLabel || (dateIso ? formatTanggalIndonesia(dateIso) : ''),
          participants: participantsContext || '',
          schoolName: profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya',
          instruction: customInstruction.trim()
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.analysis) {
        throw new Error(data.error || `Gagal menganalisa transkrip (HTTP ${res.status}).`);
      }

      const result: RapatAiAnalysisResult = {
        mode,
        model: data.model || 'gemini-helium',
        analyzedAt: data.analyzedAt || new Date().toISOString(),
        ringkasanEksekutif: data.analysis.ringkasanEksekutif || '',
        poinUtama: Array.isArray(data.analysis.poinUtama) ? data.analysis.poinUtama : [],
        kesimpulan: data.analysis.kesimpulan || '',
        brainstorming: Array.isArray(data.analysis.brainstorming) ? data.analysis.brainstorming : [],
        notulenPembahasan: data.analysis.notulenPembahasan || '',
        notulenKeputusan: data.analysis.notulenKeputusan || '',
        tindakLanjut: Array.isArray(data.analysis.tindakLanjut) ? data.analysis.tindakLanjut : [],
        risikoCatatan: Array.isArray(data.analysis.risikoCatatan) ? data.analysis.risikoCatatan : [],
        laporanResmi: data.analysis.laporanResmi || ''
      };
      onChangeAnalisis(result);

      if (mode === 'brainstorming') setResultTab('brainstorming');
      else if (mode === 'notulen') setResultTab('notulen');
      else if (mode === 'pelaporan') setResultTab('laporan');
      else setResultTab('ringkasan');

      notify('Analisa AI selesai disusun!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menganalisa transkrip.';
      setErrorBanner(msg);
    } finally {
      setAnalyzingMode(null);
    }
  };

  return (
    <div className="space-y-5">
      {errorBanner && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1 leading-relaxed">{errorBanner}</div>
          <button
            onClick={() => setErrorBanner(null)}
            className="text-rose-500 hover:text-rose-800 font-bold cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Step 1: Rekaman & Unggah Audio */}
      <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Mic className="w-4 h-4 text-rose-600" />
              1. Rekam Suara atau Unggah File Audio
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Rekam rapat, diskusi, brainstorming, supervisi, atau memo kegiatan langsung dari mikrofon maupun file MP3/WAV/M4A/WEBM.
            </p>
          </div>
          {isRecording && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-600 text-white text-[11px] font-bold self-start">
              <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
              {isPaused ? 'JEDA' : 'MEREKAM'} · {formatDurationClock(recordSeconds)}
            </span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={recordingLabel}
            onChange={e => setRecordingLabel(e.target.value)}
            placeholder="Label rekaman (opsional, mis. Sesi 1 Pembahasan Anggaran)..."
            className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:border-blue-500 focus:outline-none"
          />

          {!isRecording ? (
            <button
              onClick={startRecording}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-700 text-white cursor-pointer shrink-0"
            >
              <Mic className="w-4 h-4" />
              Mulai Rekam
            </button>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={togglePauseRecording}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-amber-500 hover:bg-amber-600 text-white cursor-pointer"
              >
                {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                {isPaused ? 'Lanjut' : 'Jeda'}
              </button>
              <button
                onClick={stopRecording}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop & Simpan
              </button>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.webm,.ogg,.aac"
            multiple
            className="hidden"
            onChange={e => {
              handleUploadAudioFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isRecording}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Upload className="w-4 h-4 text-blue-600" />
            Unggah Audio
          </button>
        </div>

        {/* Live Waveform Visualizer */}
        {isRecording && (
          <div className="rounded-xl bg-slate-900 px-4 py-3 flex items-center justify-center gap-1.5 h-16">
            {audioLevels.map((lvl, idx) => (
              <div
                key={`bar-${idx}`}
                className={`w-1.5 rounded-full transition-all duration-75 ${
                  isPaused ? 'bg-amber-400/60' : 'bg-rose-400'
                }`}
                style={{ height: `${Math.max(12, lvl)}%` }}
              />
            ))}
          </div>
        )}

        {/* Saved Recordings List */}
        {rekamanList.length > 0 && (
          <div className="space-y-2.5 pt-1">
            {rekamanList.map(item => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-white p-3 space-y-2 shadow-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <FileAudio className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{item.label}</div>
                      <div className="text-[10.5px] text-slate-500">
                        {item.source === 'rekam_langsung' ? 'Rekam langsung' : 'Unggahan file'}
                        {item.durationSec > 0 ? ` · ${formatDurationClock(item.durationSec)}` : ''} ·{' '}
                        {formatMediaByteSize(item.sizeBytes)}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => handleTranscribe(item)}
                      disabled={transcribingId !== null}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60 cursor-pointer"
                    >
                      {transcribingId === item.id ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Mentranskripsi...
                        </>
                      ) : (
                        <>
                          <Wand2 className="w-3.5 h-3.5" />
                          Ubah Suara ke Teks
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => handleDownloadRecording(item)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                      title="Unduh audio"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteRecording(item)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
                      title="Hapus rekaman"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <AudioBlobPlayer rec={item} />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Step 2: Transkrip Suara ke Teks */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600" />
              2. Transkrip Teks (Dapat Diedit Manual)
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Hasil konversi suara ke teks muncul di sini. Anda juga bisa menempel catatan mentah atau menyunting nama pembicara sebelum dianalisa.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={appendTranscript}
                onChange={e => setAppendTranscript(e.target.checked)}
              />
              Tambahkan ke bawah
            </label>
            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-medium">
              {wordCount} kata
            </span>
            {transkripSuara.trim() && (
              <button
                onClick={() => handleCopyText(transkripSuara, 'transkrip')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
              >
                {copiedKey === 'transkrip' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                Salin
              </button>
            )}
          </div>
        </div>

        <textarea
          rows={7}
          value={transkripSuara}
          onChange={e => onChangeTranskrip(e.target.value)}
          placeholder="Hasil transkrip rekaman suara akan muncul otomatis di sini, atau ketik/tempel teks rapat untuk langsung dianalisa..."
          className="w-full px-3.5 py-3 text-xs rounded-xl border border-slate-200 leading-relaxed focus:border-blue-500 focus:outline-none bg-slate-50/40 focus:bg-white"
        />
      </div>

      {/* Step 3: Analisa AI */}
      <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/60 to-white p-4 sm:p-5 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-indigo-950 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600" />
            3. Analisa, Kesimpulan, Brainstorming, Notulen & Pelaporan
          </h3>
          <p className="text-[11px] text-slate-600 mt-0.5">
            Pilih fokus keluaran yang diinginkan atau tekan <strong>Analisa Lengkap</strong> untuk menghasilkan ringkasan, kesimpulan, ide brainstorming, notulen, dan draf laporan resmi sekaligus.
          </p>
        </div>

        <input
          type="text"
          value={customInstruction}
          onChange={e => setCustomInstruction(e.target.value)}
          placeholder="Instruksi tambahan opsional (mis. Fokus pada tenggat anggaran, poin evaluasi kelas XII, dll)..."
          className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:border-indigo-500 focus:outline-none"
        />

        <div className="flex flex-wrap gap-2">
          {[
            { mode: 'paket_lengkap' as VoiceAnalysisMode, label: 'Analisa Lengkap', icon: Sparkles, cls: 'bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-600' },
            { mode: 'ringkasan' as VoiceAnalysisMode, label: 'Ringkasan & Kesimpulan', icon: FileText, cls: 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200' },
            { mode: 'brainstorming' as VoiceAnalysisMode, label: 'Brainstorming & Ide', icon: Lightbulb, cls: 'bg-white hover:bg-amber-50 text-amber-800 border-amber-200' },
            { mode: 'notulen' as VoiceAnalysisMode, label: 'Notulen & RTL', icon: ScrollText, cls: 'bg-white hover:bg-blue-50 text-blue-800 border-blue-200' },
            { mode: 'pelaporan' as VoiceAnalysisMode, label: 'Pelaporan Resmi', icon: Printer, cls: 'bg-white hover:bg-emerald-50 text-emerald-800 border-emerald-200' }
          ].map(btn => {
            const Icon = btn.icon;
            const busy = analyzingMode === btn.mode;
            return (
              <button
                key={btn.mode}
                onClick={() => handleAnalyze(btn.mode)}
                disabled={analyzingMode !== null}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors disabled:opacity-60 cursor-pointer ${btn.cls}`}
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Icon className="w-3.5 h-3.5" />}
                {busy ? 'Menganalisa...' : btn.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 4: Hasil Analisa Terstruktur */}
      {analisisAi && (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {[
                { id: 'ringkasan' as ResultTab, label: 'Ringkasan & Kesimpulan' },
                { id: 'brainstorming' as ResultTab, label: `Brainstorming (${analisisAi.brainstorming.length})` },
                { id: 'notulen' as ResultTab, label: 'Notulen & RTL' },
                { id: 'laporan' as ResultTab, label: 'Laporan Resmi' }
              ].map(t => (
                <button
                  key={t.id}
                  onClick={() => setResultTab(t.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                    resultTab === t.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {onApplyToNotulen && (
                <button
                  onClick={() => onApplyToNotulen(analisisAi)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  Terapkan ke Notulen Rapat
                </button>
              )}
              <button
                onClick={() =>
                  downloadAnalysisWordDoc(
                    title,
                    profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya',
                    { kategori: category, tanggal: dateIso, tempat },
                    transkripSuara,
                    analisisAi
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-blue-600" />
                Unduh Word (.doc)
              </button>
              <button
                onClick={() => {
                  const text = buildAnalysisPlainText(
                    title,
                    { kategori: category, tanggal: dateIso, tempat },
                    transkripSuara,
                    analisisAi
                  );
                  const safe = (title || 'Laporan_Analisa').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 36);
                  downloadTextFile(text, `${safe}.txt`);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
              >
                .TXT
              </button>
              {onOpenPrintA4 && (
                <button
                  onClick={onOpenPrintA4}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak A4
                </button>
              )}
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-4 text-xs">
            {resultTab === 'ringkasan' && (
              <div className="space-y-4">
                <div className="rounded-xl bg-blue-50/50 border border-blue-100 p-4">
                  <div className="font-bold text-blue-950 mb-1.5">Ringkasan Eksekutif</div>
                  <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                    {analisisAi.ringkasanEksekutif || '-'}
                  </p>
                </div>

                <div>
                  <div className="font-bold text-slate-900 mb-2">Poin Utama Pembahasan</div>
                  <ol className="list-decimal pl-5 space-y-1.5 text-slate-700 leading-relaxed">
                    {analisisAi.poinUtama.map((p, i) => (
                      <li key={`pu-${i}`}>{p}</li>
                    ))}
                  </ol>
                </div>

                <div className="rounded-xl bg-emerald-50/60 border border-emerald-200 p-4">
                  <div className="font-bold text-emerald-950 mb-1.5">Kesimpulan</div>
                  <p className="text-slate-800 leading-relaxed whitespace-pre-line">
                    {analisisAi.kesimpulan || '-'}
                  </p>
                </div>

                {analisisAi.risikoCatatan.length > 0 && (
                  <div className="rounded-xl bg-amber-50/60 border border-amber-200 p-4">
                    <div className="font-bold text-amber-950 mb-1.5">
                      Catatan Perhatian / Risiko / Pertanyaan Terbuka
                    </div>
                    <ul className="list-disc pl-5 space-y-1 text-amber-900">
                      {analisisAi.risikoCatatan.map((rc, i) => (
                        <li key={`rc-${i}`}>{rc}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {resultTab === 'brainstorming' && (
              <div className="space-y-3">
                {analisisAi.brainstorming.length === 0 ? (
                  <div className="text-center py-8 text-slate-400">
                    Belum ada ide brainstorming terekstrak.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {analisisAi.brainstorming.map((b, i) => (
                      <div
                        key={`bs-${i}`}
                        className="rounded-xl border border-slate-200 p-4 bg-white space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-bold text-slate-900 flex items-start gap-1.5">
                            <Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                            <span>{b.ide}</span>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                              PRIORITY_STYLE[b.prioritas] || PRIORITY_STYLE.Sedang
                            }`}
                          >
                            {b.prioritas}
                          </span>
                        </div>
                        <p className="text-slate-600 leading-relaxed">{b.manfaat}</p>
                        <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                          Estimasi pelaksanaan: <strong className="text-slate-700">{b.estimasiPelaksanaan}</strong>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {resultTab === 'notulen' && (
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-slate-900">Pembahasan</span>
                    <button
                      onClick={() => handleCopyText(analisisAi.notulenPembahasan, 'pembahasan')}
                      className="text-[11px] text-blue-600 hover:underline cursor-pointer"
                    >
                      {copiedKey === 'pembahasan' ? 'Tersalin' : 'Salin'}
                    </button>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 whitespace-pre-line leading-relaxed text-slate-700">
                    {analisisAi.notulenPembahasan || '-'}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-slate-900">Keputusan / Kesepakatan</span>
                    <button
                      onClick={() => handleCopyText(analisisAi.notulenKeputusan, 'keputusan')}
                      className="text-[11px] text-blue-600 hover:underline cursor-pointer"
                    >
                      {copiedKey === 'keputusan' ? 'Tersalin' : 'Salin'}
                    </button>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 whitespace-pre-line leading-relaxed text-slate-700">
                    {analisisAi.notulenKeputusan || '-'}
                  </div>
                </div>

                <div>
                  <div className="font-bold text-slate-900 mb-2">Usulan Rencana Tindak Lanjut (RTL)</div>
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 text-center w-10">No</th>
                          <th className="px-3 py-2 text-left">Uraian Tindak Lanjut</th>
                          <th className="px-3 py-2 text-left w-44">PIC</th>
                          <th className="px-3 py-2 text-left w-36">Tenggat (Saran)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {analisisAi.tindakLanjut.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-3 py-5 text-center text-slate-400">
                              Tidak ada tindak lanjut terdeteksi.
                            </td>
                          </tr>
                        ) : (
                          analisisAi.tindakLanjut.map((tl, idx) => (
                            <tr key={`aitl-${idx}`}>
                              <td className="px-3 py-2 text-center text-slate-500">{idx + 1}</td>
                              <td className="px-3 py-2 text-slate-800">{tl.uraian}</td>
                              <td className="px-3 py-2 text-slate-600">{tl.pic}</td>
                              <td className="px-3 py-2 text-slate-600">{tl.tenggatSaran}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {resultTab === 'laporan' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">
                    Draf Laporan Resmi Kegiatan (dapat diedit)
                  </span>
                  <button
                    onClick={() => handleCopyText(analisisAi.laporanResmi, 'laporan')}
                    className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline cursor-pointer"
                  >
                    {copiedKey === 'laporan' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'laporan' ? 'Tersalin' : 'Salin Laporan'}
                  </button>
                </div>
                <textarea
                  rows={12}
                  value={analisisAi.laporanResmi}
                  onChange={e =>
                    onChangeAnalisis({
                      ...analisisAi,
                      laporanResmi: e.target.value
                    })
                  }
                  className="w-full px-4 py-3 text-xs rounded-xl border border-slate-200 leading-relaxed bg-slate-50/40 focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface VoiceAnalysisA4SheetProps {
  profile: SchoolProfile;
  title: string;
  category: string;
  dateIso?: string;
  tempat?: string;
  participantsContext?: string;
  transcript?: string;
  analysis?: RapatAiAnalysisResult;
  includeTranscript?: boolean;
  showTtdStempel?: boolean;
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
  notulisName?: string;
  notulisNip?: string;
}

export const VoiceAnalysisA4Sheet: React.FC<VoiceAnalysisA4SheetProps> = ({
  profile,
  title,
  category,
  dateIso,
  tempat,
  participantsContext,
  transcript,
  analysis,
  includeTranscript = false,
  showTtdStempel = true,
  fallbackTtdKsUrl,
  fallbackStempelUrl,
  notulisName,
  notulisNip
}) => {
  const ttdSrc = resolveDirectImageUrl(profile.ttdKsUrl || fallbackTtdKsUrl);
  const stempelSrc = resolveDirectImageUrl(profile.stempelUrl || fallbackStempelUrl);

  return (
    <div className="bg-white text-black p-8 sm:p-10 print:p-0 w-full max-w-[210mm] mx-auto font-serif text-[11.5px] leading-relaxed">
      <OfficialKopSurat profile={profile} compact />

      <div className="text-center mt-3 mb-4">
        <h2 className="text-[14px] font-bold uppercase tracking-wide underline">
          Laporan Analisa & Ringkasan Hasil Rekaman
        </h2>
        <div className="text-[12px] font-semibold mt-1">{title}</div>
      </div>

      <table className="w-full border-collapse border border-black text-[11px] mb-4">
        <tbody>
          <tr>
            <td className="border border-black px-2.5 py-1 w-40 bg-slate-50 font-semibold">
              Kategori Kegiatan
            </td>
            <td className="border border-black px-2.5 py-1">{category || '-'}</td>
          </tr>
          <tr>
            <td className="border border-black px-2.5 py-1 bg-slate-50 font-semibold">
              Tanggal / Tempat
            </td>
            <td className="border border-black px-2.5 py-1">
              {formatTanggalIndonesia(dateIso)} · {tempat || '-'}
            </td>
          </tr>
          {participantsContext && (
            <tr>
              <td className="border border-black px-2.5 py-1 bg-slate-50 font-semibold">
                Peserta / Konteks
              </td>
              <td className="border border-black px-2.5 py-1">{participantsContext}</td>
            </tr>
          )}
        </tbody>
      </table>

      {analysis ? (
        <div className="space-y-4">
          <div>
            <div className="font-bold uppercase text-[11.5px] mb-1">I. Ringkasan Eksekutif</div>
            <div className="text-justify whitespace-pre-line">{analysis.ringkasanEksekutif || '-'}</div>
          </div>

          {analysis.poinUtama.length > 0 && (
            <div>
              <div className="font-bold uppercase text-[11.5px] mb-1">II. Poin-Poin Utama</div>
              <ol className="list-decimal pl-5 space-y-0.5">
                {analysis.poinUtama.map((p, i) => (
                  <li key={`ap-p-${i}`}>{p}</li>
                ))}
              </ol>
            </div>
          )}

          <div>
            <div className="font-bold uppercase text-[11.5px] mb-1">III. Kesimpulan</div>
            <div className="text-justify whitespace-pre-line border border-black/40 p-2.5">
              {analysis.kesimpulan || '-'}
            </div>
          </div>

          {analysis.brainstorming.length > 0 && (
            <div className="break-inside-avoid">
              <div className="font-bold uppercase text-[11.5px] mb-1">
                IV. Brainstorming & Ide Strategis
              </div>
              <table className="w-full border-collapse border border-black text-[10.5px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-black px-2 py-1 w-8 text-center">No</th>
                    <th className="border border-black px-2 py-1 text-left">Ide / Solusi</th>
                    <th className="border border-black px-2 py-1 text-left">Manfaat</th>
                    <th className="border border-black px-2 py-1 text-center w-20">Prioritas</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.brainstorming.map((b, i) => (
                    <tr key={`ap-b-${i}`}>
                      <td className="border border-black px-2 py-1 text-center">{i + 1}</td>
                      <td className="border border-black px-2 py-1 font-medium">{b.ide}</td>
                      <td className="border border-black px-2 py-1">{b.manfaat}</td>
                      <td className="border border-black px-2 py-1 text-center">{b.prioritas}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {analysis.tindakLanjut.length > 0 && (
            <div className="break-inside-avoid">
              <div className="font-bold uppercase text-[11.5px] mb-1">
                V. Rencana Tindak Lanjut
              </div>
              <table className="w-full border-collapse border border-black text-[10.5px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-black px-2 py-1 w-8 text-center">No</th>
                    <th className="border border-black px-2 py-1 text-left">Uraian Tindak Lanjut</th>
                    <th className="border border-black px-2 py-1 text-left w-36">PIC</th>
                    <th className="border border-black px-2 py-1 text-center w-28">Tenggat</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.tindakLanjut.map((tl, i) => (
                    <tr key={`ap-tl-${i}`}>
                      <td className="border border-black px-2 py-1 text-center">{i + 1}</td>
                      <td className="border border-black px-2 py-1">{tl.uraian}</td>
                      <td className="border border-black px-2 py-1">{tl.pic}</td>
                      <td className="border border-black px-2 py-1 text-center">{tl.tenggatSaran}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {analysis.laporanResmi && (
            <div>
              <div className="font-bold uppercase text-[11.5px] mb-1">
                VI. Uraian Laporan Resmi Kegiatan
              </div>
              <div className="text-justify whitespace-pre-line">{analysis.laporanResmi}</div>
            </div>
          )}
        </div>
      ) : (
        <div className="border border-dashed border-black/40 p-6 text-center italic">
          Belum ada hasil analisa AI.
        </div>
      )}

      <div className="mt-8 grid grid-cols-2 gap-8 text-center break-inside-avoid">
        <div>
          <div>Mengetahui,</div>
          <div>Kepala {profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya'}</div>
          <div className="h-20 relative flex items-center justify-center">
            {showTtdStempel && stempelSrc && (
              <img
                src={stempelSrc}
                alt="Stempel"
                className="w-20 h-20 object-contain opacity-80 absolute left-8 pointer-events-none"
              />
            )}
            {showTtdStempel && ttdSrc && (
              <img
                src={ttdSrc}
                alt="TTD KS"
                className="h-16 w-auto object-contain relative z-10 pointer-events-none"
              />
            )}
          </div>
          <div className="font-bold underline">{profile.kepalaSekolah || 'TRI KURNIAWATI, M.Pd.'}</div>
          <div>NIP. {profile.nipKepalaSekolah || '197203251997032003'}</div>
        </div>
        <div>
          <div>Surabaya, {formatTanggalIndonesia(dateIso)}</div>
          <div>Notulis / Penyusun Laporan</div>
          <div className="h-20" />
          <div className="font-bold underline">{notulisName || '-'}</div>
          <div>{notulisNip ? `NIP. ${notulisNip}` : ''}</div>
        </div>
      </div>

      {includeTranscript && transcript && transcript.trim() && (
        <div className="mt-8 pt-4 print:break-before-page">
          <div className="font-bold uppercase text-[12px] underline mb-2">
            Lampiran: Transkrip Rekaman Suara
          </div>
          <div className="text-[10.5px] whitespace-pre-line text-justify leading-relaxed border border-black/30 p-3">
            {transcript}
          </div>
        </div>
      )}
    </div>
  );
};
