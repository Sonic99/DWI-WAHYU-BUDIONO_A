import React, { useMemo, useState } from 'react';
import { Check, ListChecks, Search, X } from 'lucide-react';
import {
  KEPERLUAN_KATEGORI_LIST,
  KEPERLUAN_SURAT_ITEMS,
  KeperluanKategori
} from '../utils/keperluanSuratPresets';

interface KeperluanSuratModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (text: string) => void;
  currentText?: string;
}

export const KeperluanSuratModal: React.FC<KeperluanSuratModalProps> = ({
  isOpen,
  onClose,
  onSelect,
  currentText
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | KeperluanKategori>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return KEPERLUAN_SURAT_ITEMS.filter(item => {
      if (category !== 'all' && item.kategori !== category) return false;
      if (!q) return true;
      return item.text.toLowerCase().includes(q);
    });
  }, [query, category]);

  if (!isOpen) return null;

  return (
    <div
      className="print:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ListChecks className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold truncate">
                Daftar Keperluan Surat Keterangan / Rekomendasi
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                Klik salah satu keperluan untuk langsung mengisi surat (tetap bisa diedit bebas)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 border-b border-slate-200 bg-slate-50 space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Cari keperluan (mis: PIP, SKTM, BNI, hilang, UNAIR, ITS, UNESA, pensiun, Taspen, lomba, kartu pelajar)..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-blue-600"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCategory('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                category === 'all'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              Semua ({KEPERLUAN_SURAT_ITEMS.length})
            </button>
            {KEPERLUAN_KATEGORI_LIST.map(cat => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                  category === cat.id
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {cat.shortLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Tidak ditemukan keperluan surat untuk &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isSelected =
                (currentText || '').trim().toLowerCase() === item.text.toLowerCase();
              const catLabel =
                KEPERLUAN_KATEGORI_LIST.find(c => c.id === item.kategori)?.shortLabel || '';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelect(item.text);
                    onClose();
                  }}
                  className={`w-full text-left px-4 py-2.5 flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                    isSelected ? 'bg-blue-50 hover:bg-blue-100/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="text-[10.5px] font-mono text-slate-400 w-6 shrink-0 pt-0.5">
                      {idx + 1}.
                    </span>
                    <span className="text-xs text-slate-800 leading-snug">
                      &ldquo; {item.text} &rdquo;
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                      {catLabel}
                    </span>
                    {isSelected && <Check className="w-4 h-4 text-blue-700" />}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
