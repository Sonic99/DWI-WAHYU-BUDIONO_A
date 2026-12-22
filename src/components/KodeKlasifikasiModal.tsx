import React, { useMemo, useState } from 'react';
import { BookOpenCheck, Check, Search, X } from 'lucide-react';
import {
  KODE_KLASIFIKASI_GROUPS,
  KODE_KLASIFIKASI_ITEMS,
  KodeKlasifikasiGroup
} from '../utils/kodeKlasifikasiPresets';

interface KodeKlasifikasiModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (kode: string, uraian: string) => void;
  currentKode?: string;
}

export const KodeKlasifikasiModal: React.FC<KodeKlasifikasiModalProps> = ({
  isOpen,
  onClose,
  onSelect,
  currentKode
}) => {
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<'all' | KodeKlasifikasiGroup>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return KODE_KLASIFIKASI_ITEMS.filter(item => {
      if (groupFilter !== 'all' && item.group !== groupFilter) return false;
      if (!q) return true;
      return `${item.kode} ${item.uraian}`.toLowerCase().includes(q);
    });
  }, [query, groupFilter]);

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
            <BookOpenCheck className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold truncate">
                Acuan Kode Klasifikasi Penomoran Surat
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                Pilih kode untuk langsung dipasang ke nomor surat dinas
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
              placeholder="Cari kode atau uraian (mis: lomba, kurikulum, pip, cuti, kgb, bos, surat tugas)..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-blue-600"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setGroupFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                groupFilter === 'all'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              Semua ({KODE_KLASIFIKASI_ITEMS.length})
            </button>
            {KODE_KLASIFIKASI_GROUPS.map(g => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGroupFilter(g.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                  groupFilter === g.id
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {g.shortLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Tidak ditemukan kode klasifikasi untuk &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map(item => {
              const isSelected = currentKode === item.kode && !item.isHeader;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelect(item.kode, item.uraian);
                    onClose();
                  }}
                  className={`w-full text-left px-4 py-2 flex items-start gap-3 transition-colors cursor-pointer ${
                    item.isHeader
                      ? 'bg-slate-100/90 hover:bg-slate-200/70'
                      : isSelected
                        ? 'bg-blue-50 hover:bg-blue-100/70'
                        : 'hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`w-24 shrink-0 font-mono text-xs ${
                      item.isHeader
                        ? 'font-black text-slate-900'
                        : 'font-bold text-blue-700'
                    }`}
                  >
                    {item.kode}
                  </span>
                  <span
                    className={`flex-1 text-xs leading-snug ${
                      item.isHeader
                        ? 'font-extrabold text-slate-900 uppercase'
                        : 'text-slate-700'
                    }`}
                    style={{ paddingLeft: `${item.level * 10}px` }}
                  >
                    {item.uraian}
                  </span>
                  {isSelected && (
                    <Check className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
