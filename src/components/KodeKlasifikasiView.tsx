import React, { useMemo, useState } from 'react';
import {
  BookOpenCheck,
  CheckCircle2,
  Copy,
  Printer,
  Search
} from 'lucide-react';
import {
  KODE_KLASIFIKASI_GROUPS,
  KODE_KLASIFIKASI_ITEMS,
  KodeKlasifikasiGroup
} from '../utils/kodeKlasifikasiPresets';
import { SchoolProfile } from '../types';

interface KodeKlasifikasiViewProps {
  profile: SchoolProfile;
}

export const KodeKlasifikasiView: React.FC<KodeKlasifikasiViewProps> = ({
  profile
}) => {
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<'all' | KodeKlasifikasiGroup>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const currentYear = new Date().getFullYear();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return KODE_KLASIFIKASI_ITEMS.filter(item => {
      if (groupFilter !== 'all' && item.group !== groupFilter) return false;
      if (!q) return true;
      return `${item.kode} ${item.uraian}`.toLowerCase().includes(q);
    });
  }, [query, groupFilter]);

  const copyText = async (text: string, id: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const temp = document.createElement('textarea');
        temp.value = text;
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      }
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId(prev => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Controls (hidden on print) */}
      <div className="print:hidden bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
              <BookOpenCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                Acuan Kode Klasifikasi Penomoran Surat
              </h1>
              <p className="text-xs text-slate-600">
                Pedoman resmi kode klasifikasi naskah dinas ({profile.namaSekolah || 'SMA Negeri 9 Surabaya'}) — format:{' '}
                <span className="font-mono font-bold text-slate-800">
                  [Kode] / [No. Urut] / 101.8.1.9 / {currentYear}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl inline-flex items-center gap-1.5 self-start lg:self-auto cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-amber-400" />
            <span>Cetak Acuan</span>
          </button>
        </div>

        <div className="flex flex-col md:flex-row gap-2.5 md:items-center justify-between pt-2 border-t border-slate-100">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Cari kode atau perihal (mis: 400.3.8.6, lomba, PIP, cuti, KGB, BOS)..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setGroupFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-[11.5px] font-semibold border cursor-pointer ${
                groupFilter === 'all'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Semua ({KODE_KLASIFIKASI_ITEMS.length})
            </button>
            {KODE_KLASIFIKASI_GROUPS.map(g => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGroupFilter(g.id)}
                className={`px-3 py-1.5 rounded-lg text-[11.5px] font-semibold border cursor-pointer ${
                  groupFilter === g.id
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {g.shortLabel}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Print Title */}
      <div className="hidden print:block text-center mb-3">
        <h2 className="text-base font-black uppercase underline tracking-wide">
          ACUAN KODE KLASIFIKASI PENOMORAN SURAT DINAS
        </h2>
        <p className="text-xs font-semibold">
          {profile.namaSekolah || 'SMA Negeri 9 Surabaya'} — Format: [Kode] / [No. Urut] / 101.8.1.9 / {currentYear}
        </p>
      </div>

      {/* Clean Classification Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden print:rounded-none print:border-black">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-900 text-white print:bg-slate-200 print:text-black text-left">
                <th className="py-2.5 px-3 w-[125px] font-bold border-b border-slate-700 print:border print:border-black">
                  Kode Klasifikasi
                </th>
                <th className="py-2.5 px-3 font-bold border-b border-slate-700 print:border print:border-black">
                  Uraian / Pokok Masalah
                </th>
                <th className="print:hidden py-2.5 px-3 w-[195px] font-bold border-b border-slate-700 text-right">
                  Aksi Cepat
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 print:divide-black">
              {filtered.map(item => {
                const isCopiedCode = copiedId === `code-${item.id}`;
                const isCopiedFmt = copiedId === `fmt-${item.id}`;
                const fullFormat = `${item.kode} / ..... / 101.8.1.9 / ${currentYear}`;
                return (
                  <tr
                    key={item.id}
                    className={
                      item.isHeader
                        ? item.level === 0
                          ? 'bg-slate-100 font-black text-slate-900 print:bg-slate-100'
                          : 'bg-slate-50/90 font-bold text-slate-900'
                        : 'hover:bg-blue-50/40 text-slate-800'
                    }
                  >
                    <td className="py-1.5 px-3 font-mono font-bold align-top whitespace-nowrap print:border print:border-black">
                      {item.kode}
                    </td>
                    <td
                      className="py-1.5 px-3 align-top leading-snug print:border print:border-black"
                      style={{
                        paddingLeft: `${12 + item.level * 14}px`
                      }}
                    >
                      {item.uraian}
                    </td>
                    <td className="print:hidden py-1.5 px-3 text-right whitespace-nowrap align-top">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => copyText(item.kode, `code-${item.id}`)}
                          className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[10.5px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                          title="Salin kode"
                        >
                          {isCopiedCode ? (
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{isCopiedCode ? 'Tersalin' : 'Kode'}</span>
                        </button>
                        {!item.isHeader && (
                          <button
                            type="button"
                            onClick={() => copyText(fullFormat, `fmt-${item.id}`)}
                            className="px-2 py-1 rounded border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[10.5px] font-semibold text-blue-800 inline-flex items-center gap-1 cursor-pointer"
                            title={`Salin ${fullFormat}`}
                          >
                            {isCopiedFmt ? (
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>{isCopiedFmt ? 'Tersalin' : 'Format No.'}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={3} className="py-10 text-center text-slate-500">
                    Tidak ada kode klasifikasi yang cocok dengan pencarian &ldquo;{query}&rdquo;.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
