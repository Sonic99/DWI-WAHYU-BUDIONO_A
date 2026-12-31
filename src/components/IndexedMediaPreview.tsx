import React, { useEffect, useState } from 'react';
import { FileText, Image as ImageIcon } from 'lucide-react';
import { getMediaBlob, RapatPkbBinaryRecord } from '../services/rapatPkbStorage';

export const useIndexedMediaUrl = (
  mediaId: string | undefined,
  enabled: boolean
): { url: string | null; record: RapatPkbBinaryRecord | null; loading: boolean } => {
  const [url, setUrl] = useState<string | null>(null);
  const [record, setRecord] = useState<RapatPkbBinaryRecord | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    if (!mediaId || !enabled) {
      setUrl(null);
      setRecord(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    getMediaBlob(mediaId)
      .then(rec => {
        if (!active) return;
        if (rec && rec.buffer) {
          const blob = new Blob([rec.buffer], {
            type: rec.mimeType || 'application/octet-stream'
          });
          objectUrl = URL.createObjectURL(blob);
          setRecord(rec);
          setUrl(objectUrl);
        } else {
          setRecord(null);
          setUrl(null);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setRecord(null);
        setUrl(null);
        setLoading(false);
      });

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [mediaId, enabled]);

  return { url, record, loading };
};

interface IndexedImageViewProps {
  mediaId: string;
  hasBinaryBlob: boolean;
  externalUrl?: string;
  alt: string;
  className?: string;
}

export const IndexedImageView: React.FC<IndexedImageViewProps> = ({
  mediaId,
  hasBinaryBlob,
  externalUrl,
  alt,
  className = 'w-full h-44 object-cover'
}) => {
  const { url, loading } = useIndexedMediaUrl(mediaId, hasBinaryBlob);
  const src = url || externalUrl || '';

  if (loading) {
    return (
      <div className={`${className} bg-slate-100 animate-pulse flex items-center justify-center text-xs text-slate-400`}>
        Memuat...
      </div>
    );
  }

  if (!src) {
    return (
      <div className={`${className} bg-slate-100 flex flex-col items-center justify-center text-slate-400 gap-1`}>
        <ImageIcon className="w-6 h-6" />
        <span className="text-[11px]">File tidak tersedia</span>
      </div>
    );
  }

  return <img src={src} alt={alt} className={className} />;
};

interface IndexedDocPreviewProps {
  mediaId: string;
  hasBinaryBlob: boolean;
  mimeType?: string;
  externalUrl?: string;
  title: string;
}

export const IndexedDocPreview: React.FC<IndexedDocPreviewProps> = ({
  mediaId,
  hasBinaryBlob,
  mimeType,
  externalUrl,
  title
}) => {
  const { url, loading } = useIndexedMediaUrl(mediaId, hasBinaryBlob);
  const src = url || externalUrl || '';
  const isImage = (mimeType || '').startsWith('image/');
  const isPdf = (mimeType || '').includes('pdf');

  if (loading) {
    return (
      <div className="h-64 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        Memuat pratinjau dokumen...
      </div>
    );
  }

  if (!src) {
    return (
      <div className="h-48 rounded-lg border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-slate-500 gap-2">
        <FileText className="w-8 h-8 text-slate-400" />
        <span className="text-xs">Belum ada berkas digital yang terunggah.</span>
      </div>
    );
  }

  if (isImage) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 flex items-center justify-center">
        <img src={src} alt={title} className="max-h-[480px] w-auto object-contain rounded" />
      </div>
    );
  }

  if (isPdf) {
    return (
      <iframe
        src={src}
        title={title}
        className="w-full h-[520px] rounded-lg border border-slate-200 bg-white"
      />
    );
  }

  return (
    <div className="h-48 rounded-lg border border-slate-200 bg-slate-50 flex flex-col items-center justify-center text-slate-600 gap-2 p-4 text-center">
      <FileText className="w-8 h-8 text-blue-600" />
      <div className="text-sm font-medium">{title}</div>
      <div className="text-xs text-slate-500">
        Pratinjau langsung tersedia untuk gambar dan PDF. Gunakan tombol Unduh untuk membuka berkas ini.
      </div>
    </div>
  );
};
