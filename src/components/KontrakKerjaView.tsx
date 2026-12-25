import React, { useEffect, useMemo, useState } from 'react';
import {
  Guru,
  KontrakKerjaPasal,
  KontrakKerjaRecord,
  KontrakKerjaStatus,
  SchoolProfile,
  SuratKeluar,
  Tendik,
  User
} from '../types';
import {
  appendAuditLog,
  getStoredKontrakKerjaRecords,
  saveStoredKontrakKerjaRecords
} from '../services/storageService';
import {
  applyGtkToPihakKedua,
  buildBlankKontrakRecord,
  buildDefaultKontrakPasalList,
  createInitialKontrakKerjaRecords,
  getNamaHariFromIsoDate
} from '../utils/kontrakKerjaPresets';
import { formatTanggalIndoPanjang } from '../utils/cutiSkPresets';
import { formatNamaGelarTu } from '../utils/programKerjaTuPresets';
import { KontrakKerjaOfficialPrint } from './KontrakKerjaOfficialPrint';
import { PrintTypographyBar } from './PrintTypographyBar';
import {
  getPrintTypographyStyleVars,
  getScopedPrintTypographyCss,
  getStoredPrintTypography,
  PrintTypographySettings,
  saveStoredPrintTypography
} from '../utils/printTypography';
import {
  Archive,
  CheckCircle2,
  Copy,
  Eye,
  FileSignature,
  FileText,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Send,
  Trash2,
  UserCheck
} from 'lucide-react';

interface KontrakKerjaViewProps {
  profile: SchoolProfile;
  currentUser: User;
  guruList: Guru[];
  tendikList: Tendik[];
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
  onSaveToSuratKeluar: (surat: SuratKeluar, isNew: boolean) => void;
  onIssueSkIndividu?: (kontrak: KontrakKerjaRecord) => void;
}

type WorkspaceTab = 'para_pihak' | 'pasal' | 'pengesahan' | 'arsip' | 'pratinjau_cetak';
type PaperSizeOption = 'A4' | 'F4';

const STATUS_BADGE_MAP: Record<KontrakKerjaStatus, string> = {
  Aktif: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Draf: 'bg-slate-100 text-slate-700 border-slate-200',
  Diperpanjang: 'bg-blue-50 text-blue-700 border-blue-200',
  Berakhir: 'bg-amber-50 text-amber-800 border-amber-200',
  Dibatalkan: 'bg-rose-50 text-rose-700 border-rose-200'
};

const getAlpha = (i: number): string => 'abcdefghijklmnopqrstuvwxyz'[i] || String(i + 1);

export const KontrakKerjaView: React.FC<KontrakKerjaViewProps> = ({
  profile,
  currentUser,
  guruList,
  tendikList,
  fallbackTtdKsUrl,
  fallbackStempelUrl,
  onSaveToSuratKeluar,
  onIssueSkIndividu
}) => {
  const [records, setRecords] = useState<KontrakKerjaRecord[]>(() =>
    getStoredKontrakKerjaRecords()
  );
  const [activeId, setActiveId] = useState<string>(
    () => getStoredKontrakKerjaRecords()[0]?.id || ''
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('pratinjau_cetak');
  const [paperSize, setPaperSize] = useState<PaperSizeOption>('A4');
  const [previewZoomPct, setPreviewZoomPct] = useState<number>(95);
  const [baseFontPt, setBaseFontPt] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('sman9_kontrak_kerja_font_pt'));
      if (Number.isFinite(saved) && saved >= 8.5 && saved <= 14) return saved;
    } catch {
      // ignore storage errors
    }
    return 10.5;
  });
  const [searchArchive, setSearchArchive] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | KontrakKerjaStatus>('all');
  const [expandedPasalId, setExpandedPasalId] = useState<string>('pasal-2');
  const [typography, setTypography] = useState<PrintTypographySettings>(() =>
    getStoredPrintTypography('sman9_kontrak_kerja_print_typo', {
      fontFamily: 'times',
      lineSpacing: 'nyaman',
      fontScalePct: 100
    })
  );

  const handleBaseFontPtChange = (nextPt: number) => {
    const clamped = Math.max(8.5, Math.min(14, Math.round(nextPt * 2) / 2));
    setBaseFontPt(clamped);
    try {
      localStorage.setItem('sman9_kontrak_kerja_font_pt', String(clamped));
    } catch {
      // ignore storage errors
    }
  };
  const [toast, setToast] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(
    null
  );

  const showToast = (type: 'success' | 'info' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast(prev => (prev?.text === text ? null : prev));
    }, 3400);
  };

  // Auto-persist
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveStoredKontrakKerjaRecords(records);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [records]);

  // Keep activeId valid
  useEffect(() => {
    if (records.length === 0) return;
    if (!activeId || !records.some(r => r.id === activeId)) {
      setActiveId(records[0].id);
    }
  }, [records, activeId]);

  const activeRecord = useMemo(
    () => records.find(r => r.id === activeId) || records[0] || null,
    [records, activeId]
  );

  const handleTypographyChange = (next: PrintTypographySettings) => {
    setTypography(next);
    saveStoredPrintTypography('sman9_kontrak_kerja_print_typo', next);
  };

  const updateActive = (updater: (prev: KontrakKerjaRecord) => KontrakKerjaRecord) => {
    if (!activeRecord) return;
    const targetId = activeRecord.id;
    setRecords(prev =>
      prev.map(rec =>
        rec.id === targetId
          ? { ...updater(rec), updatedAt: new Date().toISOString() }
          : rec
      )
    );
  };

  const handleCreateInitialSample = () => {
    const seeded = createInitialKontrakKerjaRecords(profile);
    setRecords(seeded);
    setActiveId(seeded[0].id);
    saveStoredKontrakKerjaRecords(seeded);
    appendAuditLog(
      'MUAT_TEMPLATE_PKWT',
      `Memuat template resmi Surat Perjanjian Kontrak Kerja Tertentu (${seeded[0].pihakKedua.nama}).`
    );
    showToast('success', 'Template resmi Surat Perjanjian Kontrak Kerja berhasil dimuat.');
  };

  const handleCreateNew = () => {
    const fresh = buildBlankKontrakRecord(profile, undefined, activeRecord || undefined);
    setRecords(prev => [fresh, ...prev]);
    setActiveId(fresh.id);
    setActiveTab('para_pihak');
    showToast('info', 'Draf kontrak baru dibuat. Silakan pilih Pihak Kedua dari Data Master GTK.');
  };

  const handleDuplicate = (source: KontrakKerjaRecord) => {
    const dup: KontrakKerjaRecord = {
      ...JSON.parse(JSON.stringify(source)),
      id: `pkwt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      nomorKontrak: '',
      status: 'Draf',
      recordedToSuratKeluar: false,
      updatedAt: new Date().toISOString()
    };
    setRecords(prev => [dup, ...prev]);
    setActiveId(dup.id);
    setActiveTab('para_pihak');
    showToast('success', `Salinan kontrak untuk "${source.pihakKedua.nama || 'Pegawai'}" dibuat.`);
  };

  const handleDelete = (target: KontrakKerjaRecord) => {
    setRecords(prev => {
      const next = prev.filter(r => r.id !== target.id);
      if (activeId === target.id) {
        setActiveId(next[0]?.id || '');
      }
      return next;
    });
    appendAuditLog(
      'HAPUS_KONTRAK_KERJA',
      `Menghapus kontrak kerja atas nama ${target.pihakKedua.nama || '-'}.`
    );
    showToast('info', 'Data kontrak berhasil dihapus.');
  };

  const handleManualSave = () => {
    saveStoredKontrakKerjaRecords(records);
    appendAuditLog(
      'SIMPAN_KONTRAK_KERJA',
      `Menyimpan ${records.length} dokumen Surat Perjanjian Kontrak Kerja Tertentu.`
    );
    showToast('success', 'Seluruh data Kontrak Kerja berhasil disimpan ke repositori.');
  };

  const handleSyncPasalDatesAndFee = () => {
    if (!activeRecord) return;
    const mulaiLabel = formatTanggalIndoPanjang(activeRecord.masaMulai);
    const selesaiLabel = formatTanggalIndoPanjang(activeRecord.masaSelesai);
    const tahun = activeRecord.tahunAnggaran || 2026;
    const potongan = (activeRecord.potonganHarianLabel || '100 rb / hari').trim();
    const sekolah = activeRecord.pihakPertama.unitKerja || profile.namaSekolah;

    updateActive(prev => ({
      ...prev,
      pasalList: prev.pasalList.map(pasal => {
        if (pasal.nomor === 2) {
          return {
            ...pasal,
            poinList: pasal.poinList.map((pt, idx) => {
              if (idx === 0) {
                return {
                  ...pt,
                  text: `Kesepakatan kerja ini berlaku untuk masa Tahun Anggaran ${tahun}, terhitung berlaku sejak tanggal ${mulaiLabel} sampai dengan tanggal ${selesaiLabel}.`
                };
              }
              if (idx === 2) {
                return {
                  ...pt,
                  text: `Pihak Kedua wajib menaati seluruh peraturan yang berlaku di ${sekolah}.`
                };
              }
              if (idx === 3) {
                return {
                  ...pt,
                  text: `Apabila sampai dengan tanggal ${selesaiLabel} belum diberikan surat kontrak baru atau Surat Keputusan Kepala Sekolah Individu dan SKPBM maka dinyatakan tidak diperpanjang masa kontraknya, dan dapat diperpanjang lagi berdasarkan Evaluasi Kinerja Guru dan Analisis Kebutuhan Guru.`
                };
              }
              return pt;
            })
          };
        }
        if (pasal.nomor === 4) {
          return {
            ...pasal,
            poinList: pasal.poinList.map((pt, idx) =>
              idx === 1
                ? {
                    ...pt,
                    text: `Upah Pihak Kedua akan dipotong ( ${potongan} ) oleh Pihak Pertama jika Pihak Kedua tidak masuk kerja dengan alasan apapun kecuali sakit yang dibuktikan dengan surat keterangan dokter.`
                  }
                : pt
            )
          };
        }
        return pasal;
      })
    }));
    showToast('success', 'Redaksi Pasal 2 dan Pasal 4 disinkronkan dengan masa kontrak & potongan.');
  };

  const handleRegisterToSuratKeluar = () => {
    if (!activeRecord) return;
    const nomorFinal =
      activeRecord.nomorKontrak.trim() ||
      `800/PKWT/${activeRecord.tahunAnggaran}/101.8.1.9`;
    const surat: SuratKeluar = {
      id: `sk-pkwt-${activeRecord.id}`,
      nomorAgenda: `PKWT-${activeRecord.tahunAnggaran}-${activeRecord.id.slice(-4).toUpperCase()}`,
      nomorSurat: nomorFinal,
      tanggalSurat: activeRecord.tanggalPembuatan,
      tujuan: `${activeRecord.pihakKedua.nama} (${activeRecord.pihakKedua.jabatan})`,
      perihal: `Surat Perjanjian Kontrak Kerja Tertentu Tahun Anggaran ${activeRecord.tahunAnggaran} - ${activeRecord.pihakKedua.nama}`,
      kodeKlasifikasi: '800',
      sifat: 'Penting',
      penandatangan: activeRecord.pihakPertama.nama,
      nipPenandatangan: activeRecord.pihakPertama.nip,
      status: 'Disetujui Kepsek',
      lampiran: [],
      tembusan: [...activeRecord.tembusanList],
      lokasiFisikArsip: 'Ordner Kontrak Kerja (PKWT) Kepegawaian',
      isiRingkas: `Kontrak kerja ${activeRecord.pihakKedua.jabatan} masa ${formatTanggalIndoPanjang(
        activeRecord.masaMulai
      )} s.d. ${formatTanggalIndoPanjang(activeRecord.masaSelesai)} (Saksi: ${
        activeRecord.saksi1.nama
      }).`,
      createdAt: new Date().toISOString(),
      createdBy: currentUser.name
    };
    onSaveToSuratKeluar(surat, !activeRecord.recordedToSuratKeluar);
    updateActive(prev => ({ ...prev, recordedToSuratKeluar: true }));
    appendAuditLog(
      'CATAT_PKWT_SURAT_KELUAR',
      `Mencatat Surat Perjanjian Kontrak Kerja (${activeRecord.pihakKedua.nama}) ke Agenda Surat Keluar.`
    );
    showToast('success', 'Kontrak kerja berhasil dicatat ke Agenda Surat Keluar.');
  };

  const handlePrint = () => {
    setActiveTab('pratinjau_cetak');
    window.setTimeout(() => {
      window.print();
    }, 160);
  };

  const filteredArchive = useMemo(() => {
    const q = searchArchive.trim().toLowerCase();
    return records
      .filter(r => (statusFilter === 'all' ? true : r.status === statusFilter))
      .filter(r => {
        if (!q) return true;
        return (
          r.pihakKedua.nama.toLowerCase().includes(q) ||
          r.pihakKedua.jabatan.toLowerCase().includes(q) ||
          r.nomorKontrak.toLowerCase().includes(q) ||
          String(r.tahunAnggaran).includes(q)
        );
      });
  }, [records, searchArchive, statusFilter]);

  const pageWidthMm = paperSize === 'F4' ? 215 : 210;
  const pageHeightMm = paperSize === 'F4' ? 330 : 297;
  const printCssSize = paperSize === 'F4' ? '215mm 330mm' : 'A4 portrait';
  const typoVars = getPrintTypographyStyleVars(typography);

  const updatePasal = (
    pasalId: string,
    updater: (pasal: KontrakKerjaPasal) => KontrakKerjaPasal
  ) => {
    updateActive(prev => ({
      ...prev,
      pasalList: prev.pasalList.map(p => (p.id === pasalId ? updater(p) : p))
    }));
  };

  if (!activeRecord) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-2xl mx-auto my-8 space-y-4">
        <FileSignature className="w-12 h-12 text-slate-400 mx-auto" />
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Belum Ada Surat Perjanjian Kontrak Kerja
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Muat template resmi Surat Perjanjian Kontrak Kerja Tertentu {profile.namaSekolah} (Pasal
            1 s.d. Pasal 8, Meterai Rp. 10.000, Saksi 1, Tembusan) atau buat draf kosong baru.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={handleCreateInitialSample}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Muat Template Resmi SMAN 9 (2026)
          </button>
          <button
            type="button"
            onClick={handleCreateNew}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Buat Kontrak Baru
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 print:space-y-0">
      <style>{`
        ${getScopedPrintTypographyCss('.kontrak-sheet-scope')}
        .kontrak-paper {
          box-sizing: border-box;
        }
        .kontrak-sheet-scope .kontrak-root {
          font-family: var(--pt-font, 'Times New Roman', Times, serif);
          line-height: var(--pt-lh, 1.32);
          font-size: calc(var(--kk-font-pt, 10.5pt) * var(--pt-scale, 1));
          color: #000000;
        }
        .kontrak-sheet-scope .kontrak-doc-header {
          margin-top: 1.5mm;
          margin-bottom: 3mm;
        }
        .kontrak-sheet-scope .kontrak-doc-title {
          font-size: calc((var(--kk-font-pt, 10.5pt) + 2.5pt) * var(--pt-scale, 1));
          letter-spacing: 0.02em;
        }
        .kontrak-sheet-scope .kontrak-doc-nomor {
          font-size: calc(var(--kk-font-pt, 10.5pt) * var(--pt-scale, 1));
        }
        .kontrak-sheet-scope .kontrak-meta-table td {
          padding-top: 0.35mm;
          padding-bottom: 0.35mm;
          padding-right: 1.5mm;
          line-height: calc(var(--pt-lh, 1.32) * 0.94);
        }
        .kontrak-sheet-scope .kontrak-lead {
          margin-top: 2mm;
          margin-bottom: 1.5mm;
        }
        .kontrak-sheet-scope .kontrak-party-table td {
          padding-top: 0.25mm;
          padding-bottom: 0.25mm;
          line-height: calc(var(--pt-lh, 1.32) * 0.94);
        }
        .kontrak-sheet-scope .kontrak-para-pihak {
          margin-top: 2mm;
          margin-bottom: 2mm;
          line-height: calc(var(--pt-lh, 1.32) * 0.94);
        }
        .kontrak-sheet-scope .kontrak-pasal-stack > .kontrak-pasal + .kontrak-pasal {
          margin-top: calc(var(--pt-para-gap, 8px) * 0.48);
        }
        .kontrak-sheet-scope .kontrak-pasal-title {
          font-size: calc((var(--kk-font-pt, 10.5pt) + 0.5pt) * var(--pt-scale, 1));
          margin-bottom: 0.8mm;
        }
        .kontrak-sheet-scope .kontrak-pengantar {
          margin-bottom: 0.8mm;
          line-height: calc(var(--pt-lh, 1.32) * 0.92);
        }
        .kontrak-sheet-scope .kontrak-clause-table td {
          padding-top: 0.3mm;
          padding-bottom: 0.3mm;
          line-height: calc(var(--pt-lh, 1.32) * 0.92);
        }
        .kontrak-sheet-scope .kontrak-subclause-table td {
          padding-top: 0.2mm;
          padding-bottom: 0.2mm;
          line-height: calc(var(--pt-lh, 1.32) * 0.91);
        }
        .kontrak-sheet-scope .kontrak-closing {
          margin-top: 3mm;
          margin-bottom: 3mm;
          line-height: calc(var(--pt-lh, 1.32) * 0.94);
        }
        .kontrak-sheet-scope .kontrak-sign-block {
          margin-top: 2mm;
          font-size: calc(var(--kk-font-pt, 10.5pt) * var(--pt-scale, 1));
        }
        .kontrak-sheet-scope .kontrak-tembusan {
          margin-top: 4mm;
          font-size: calc((var(--kk-font-pt, 10.5pt) - 1pt) * var(--pt-scale, 1));
          line-height: calc(var(--pt-lh, 1.32) * 0.92);
        }
        .kontrak-sheet-scope .kontrak-avoid-break {
          break-inside: avoid;
          page-break-inside: avoid;
        }
        @media screen {
          .kontrak-sheet-scope .kontrak-root > .print-page-break:not(:last-child) {
            padding-bottom: 10mm;
            margin-bottom: 10mm;
            border-bottom: 1.5px dashed #cbd5e1;
          }
        }
        @media print {
          @page {
            size: ${printCssSize};
            margin: 12mm 14mm 12mm 16mm;
          }
          html,
          body {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .kontrak-preview-zoom {
            zoom: 1 !important;
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
          }
          .kontrak-paper {
            width: 100% !important;
            min-height: ${pageHeightMm - 24}mm !important;
            padding: 0 !important;
            margin: 0 !important;
            border: none !important;
            box-shadow: none !important;
          }
          .kontrak-sheet-scope .kontrak-root > .print-page-break:last-child {
            break-after: auto !important;
            page-break-after: auto !important;
          }
        }
      `}</style>

      {/* Toast */}
      {toast && (
        <div
          className={`no-print print:hidden px-4 py-2.5 rounded-lg border text-xs font-semibold flex items-center justify-between ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : toast.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-blue-50 border-blue-200 text-blue-800'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="opacity-70 hover:opacity-100 ml-4 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Header & Controls */}
      <div className="no-print print:hidden bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500 font-medium">
              Administrasi Kepegawaian &amp; Perjanjian Kerja · {profile.namaSekolah}
            </p>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">
              Surat Perjanjian Kontrak Kerja Tertentu (PKWT)
            </h1>
            <p className="text-xs text-slate-600 mt-1">
              Dokumen Aktif:{' '}
              <strong className="text-slate-900">
                {activeRecord.pihakKedua.nama || 'Belum diisi'}
              </strong>{' '}
              · {activeRecord.pihakKedua.jabatan} · Masa TA {activeRecord.tahunAnggaran} (
              {formatTanggalIndoPanjang(activeRecord.masaMulai)} s.d.{' '}
              {formatTanggalIndoPanjang(activeRecord.masaSelesai)}) · Total Arsip:{' '}
              <strong>{records.length}</strong> dokumen
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5">
              {(['A4', 'F4'] as PaperSizeOption[]).map(sz => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPaperSize(sz)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    paperSize === sz
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>

            <select
              value={activeRecord.modeHalaman}
              onChange={e =>
                updateActive(prev => ({
                  ...prev,
                  modeHalaman: e.target.value as 'dua_halaman_presisi' | 'mengalir'
                }))
              }
              className="px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-slate-700"
              aria-label="Mode Pemisahan Halaman"
            >
              <option value="dua_halaman_presisi">Cetak: 2 Halaman Presisi (Hal. 2 = Pasal 5)</option>
              <option value="mengalir">Cetak: Mengalir Otomatis</option>
            </select>

            <button
              type="button"
              onClick={handleCreateNew}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Kontrak Baru
            </button>

            <button
              type="button"
              onClick={handleManualSave}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Simpan
            </button>

            <button
              type="button"
              onClick={handleRegisterToSuratKeluar}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-blue-600" />
              {activeRecord.recordedToSuratKeluar ? 'Tercatat di Agenda' : 'Catat ke Surat Keluar'}
            </button>

            {onIssueSkIndividu && (
              <button
                type="button"
                onClick={() => onIssueSkIndividu(activeRecord)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg cursor-pointer"
                title="Buat SK Individu sebagai dasar perpanjangan/kelanjutan kontrak kerja"
              >
                <FileText className="w-3.5 h-3.5" />
                Terbitkan SK Individu
              </button>
            )}

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak / PDF
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'para_pihak', label: '1. Para Pihak & Waktu', icon: UserCheck },
            { id: 'pasal', label: '2. Isi Pasal 1–8', icon: FileText },
            { id: 'pengesahan', label: '3. Meterai, Saksi & Tembusan', icon: FileSignature },
            { id: 'arsip', label: `4. Arsip Kontrak (${records.length})`, icon: Archive },
            { id: 'pratinjau_cetak', label: '5. Pratinjau & Cetak', icon: Eye }
          ].map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as WorkspaceTab)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: PARA PIHAK & WAKTU */}
      {activeTab === 'para_pihak' && (
        <div className="no-print print:hidden space-y-4">
          {/* Metadata Kesepakatan */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                Identitas Dokumen &amp; Waktu Kesepakatan
              </h2>
              <button
                type="button"
                onClick={handleSyncPasalDatesAndFee}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Sinkronkan ke Pasal 2 &amp; Pasal 4
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div className="md:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Judul Dokumen</label>
                <input
                  type="text"
                  value={activeRecord.judulDokumen}
                  onChange={e => updateActive(prev => ({ ...prev, judulDokumen: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-semibold"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nomor Kontrak (opsional)
                </label>
                <input
                  type="text"
                  value={activeRecord.nomorKontrak}
                  onChange={e => updateActive(prev => ({ ...prev, nomorKontrak: e.target.value }))}
                  placeholder="Kosongkan jika tanpa nomor"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Status Kontrak</label>
                <select
                  value={activeRecord.status}
                  onChange={e =>
                    updateActive(prev => ({
                      ...prev,
                      status: e.target.value as KontrakKerjaStatus
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-semibold bg-white"
                >
                  <option value="Aktif">Aktif</option>
                  <option value="Draf">Draf</option>
                  <option value="Diperpanjang">Diperpanjang</option>
                  <option value="Berakhir">Berakhir</option>
                  <option value="Dibatalkan">Dibatalkan</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tanggal Kesepakatan
                </label>
                <input
                  type="date"
                  value={activeRecord.tanggalPembuatan}
                  onChange={e => {
                    const iso = e.target.value;
                    updateActive(prev => ({
                      ...prev,
                      tanggalPembuatan: iso,
                      tanggalTtd: iso,
                      hari: getNamaHariFromIsoDate(iso)
                    }));
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Pada Hari</label>
                <input
                  type="text"
                  value={activeRecord.hari}
                  onChange={e => updateActive(prev => ({ ...prev, hari: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Waktu / Pukul</label>
                <input
                  type="text"
                  value={activeRecord.waktuPukul}
                  onChange={e => updateActive(prev => ({ ...prev, waktuPukul: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Bertempat di</label>
                <input
                  type="text"
                  value={activeRecord.tempatKesepakatan}
                  onChange={e =>
                    updateActive(prev => ({ ...prev, tempatKesepakatan: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tahun Anggaran</label>
                <input
                  type="number"
                  value={activeRecord.tahunAnggaran}
                  onChange={e =>
                    updateActive(prev => ({
                      ...prev,
                      tahunAnggaran: Number(e.target.value) || 2026
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Masa Berlaku Mulai
                </label>
                <input
                  type="date"
                  value={activeRecord.masaMulai}
                  onChange={e => updateActive(prev => ({ ...prev, masaMulai: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Masa Berlaku Sampai
                </label>
                <input
                  type="date"
                  value={activeRecord.masaSelesai}
                  onChange={e => updateActive(prev => ({ ...prev, masaSelesai: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Ketentuan Potongan (Pasal 4)
                </label>
                <input
                  type="text"
                  value={activeRecord.potonganHarianLabel}
                  onChange={e =>
                    updateActive(prev => ({ ...prev, potonganHarianLabel: e.target.value }))
                  }
                  placeholder="100 rb / hari"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Pihak Pertama */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  (1) Pihak Pertama (Pemberi Kerja)
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    const ksRaw = profile.kepalaSekolah || 'Tri Kurniawati, M.Pd.';
                    const parts = ksRaw.split(',');
                    const formatted =
                      parts.length > 1
                        ? formatNamaGelarTu(parts[0], parts.slice(1).join(',').trim())
                        : formatNamaGelarTu(ksRaw);
                    updateActive(prev => ({
                      ...prev,
                      pihakPertama: {
                        ...prev.pihakPertama,
                        nama: formatted,
                        nip: profile.nipKepalaSekolah || prev.pihakPertama.nip,
                        jabatan: `Kepala ${profile.namaSekolah}`,
                        unitKerja: profile.namaSekolah
                      }
                    }));
                    showToast('info', 'Data Pihak Pertama disinkronkan dari Profil Sekolah.');
                  }}
                  className="px-2.5 py-1 border border-slate-200 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Ambil dari Profil Sekolah
                </button>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nama Lengkap</label>
                  <input
                    type="text"
                    value={activeRecord.pihakPertama.nama}
                    onChange={e =>
                      updateActive(prev => ({
                        ...prev,
                        pihakPertama: { ...prev.pihakPertama, nama: e.target.value }
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-semibold"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">NIP</label>
                    <input
                      type="text"
                      value={activeRecord.pihakPertama.nip}
                      onChange={e =>
                        updateActive(prev => ({
                          ...prev,
                          pihakPertama: { ...prev.pihakPertama, nip: e.target.value }
                        }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Pangkat / Gol.
                    </label>
                    <input
                      type="text"
                      value={activeRecord.pihakPertama.pangkatGolongan}
                      onChange={e =>
                        updateActive(prev => ({
                          ...prev,
                          pihakPertama: {
                            ...prev.pihakPertama,
                            pangkatGolongan: e.target.value
                          }
                        }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Jabatan</label>
                    <input
                      type="text"
                      value={activeRecord.pihakPertama.jabatan}
                      onChange={e =>
                        updateActive(prev => ({
                          ...prev,
                          pihakPertama: { ...prev.pihakPertama, jabatan: e.target.value }
                        }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Unit Kerja</label>
                    <input
                      type="text"
                      value={activeRecord.pihakPertama.unitKerja}
                      onChange={e =>
                        updateActive(prev => ({
                          ...prev,
                          pihakPertama: { ...prev.pihakPertama, unitKerja: e.target.value }
                        }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kalimat Bertindak Atas Nama
                  </label>
                  <textarea
                    rows={2}
                    value={activeRecord.pihakPertama.keteranganKuasa}
                    onChange={e =>
                      updateActive(prev => ({
                        ...prev,
                        pihakPertama: { ...prev.pihakPertama, keteranganKuasa: e.target.value }
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            </div>

            {/* Pihak Kedua */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  (2) Pihak Kedua (Tenaga Kontrak)
                </h2>
                <select
                  value=""
                  onChange={e => {
                    const val = e.target.value;
                    if (!val) return;
                    const [cat, id] = val.split('::');
                    const person =
                      cat === 'guru'
                        ? guruList.find(g => g.id === id)
                        : tendikList.find(t => t.id === id);
                    if (!person) return;
                    updateActive(prev => ({
                      ...prev,
                      pihakKedua: applyGtkToPihakKedua(person, cat as 'guru' | 'tendik')
                    }));
                    showToast(
                      'success',
                      `Biodata "${formatNamaGelarTu(person.nama, person.gelar)}" dimuat dari Master Data.`
                    );
                  }}
                  className="px-2.5 py-1 border border-blue-200 bg-blue-50 text-blue-800 rounded-lg font-semibold max-w-[240px]"
                >
                  <option value="">+ Auto-Isi dari Guru / Tendik...</option>
                  {guruList.map(g => (
                    <option key={`g-${g.id}`} value={`guru::${g.id}`}>
                      [GURU] {formatNamaGelarTu(g.nama, g.gelar)}
                    </option>
                  ))}
                  {tendikList.map(t => (
                    <option key={`t-${t.id}`} value={`tendik::${t.id}`}>
                      [TENDIK] {formatNamaGelarTu(t.nama, t.gelar)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama Lengkap &amp; Gelar
                  </label>
                  <input
                    type="text"
                    value={activeRecord.pihakKedua.nama}
                    onChange={e =>
                      updateActive(prev => ({
                        ...prev,
                        pihakKedua: { ...prev.pihakKedua, nama: e.target.value }
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-semibold"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Jenis Kelamin
                    </label>
                    <select
                      value={activeRecord.pihakKedua.jenisKelamin}
                      onChange={e =>
                        updateActive(prev => ({
                          ...prev,
                          pihakKedua: { ...prev.pihakKedua, jenisKelamin: e.target.value }
                        }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="Laki - Laki">Laki - Laki</option>
                      <option value="Perempuan">Perempuan</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tempat / Tgl. Lahir
                    </label>
                    <input
                      type="text"
                      value={activeRecord.pihakKedua.tempatTanggalLahir}
                      onChange={e =>
                        updateActive(prev => ({
                          ...prev,
                          pihakKedua: {
                            ...prev.pihakKedua,
                            tempatTanggalLahir: e.target.value
                          }
                        }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Jabatan</label>
                    <input
                      type="text"
                      value={activeRecord.pihakKedua.jabatan}
                      onChange={e =>
                        updateActive(prev => ({
                          ...prev,
                          pihakKedua: { ...prev.pihakKedua, jabatan: e.target.value }
                        }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      No. Handphone
                    </label>
                    <input
                      type="text"
                      value={activeRecord.pihakKedua.noHp}
                      onChange={e =>
                        updateActive(prev => ({
                          ...prev,
                          pihakKedua: { ...prev.pihakKedua, noHp: e.target.value }
                        }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Alamat Rumah ( KTP )
                  </label>
                  <input
                    type="text"
                    value={activeRecord.pihakKedua.alamatKtp}
                    onChange={e =>
                      updateActive(prev => ({
                        ...prev,
                        pihakKedua: { ...prev.pihakKedua, alamatKtp: e.target.value }
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-slate-700">Alamat Rumah Domisili</label>
                    <button
                      type="button"
                      onClick={() =>
                        updateActive(prev => ({
                          ...prev,
                          pihakKedua: {
                            ...prev.pihakKedua,
                            alamatDomisili: prev.pihakKedua.alamatKtp
                          }
                        }))
                      }
                      className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      Samakan dengan KTP
                    </button>
                  </div>
                  <input
                    type="text"
                    value={activeRecord.pihakKedua.alamatDomisili}
                    onChange={e =>
                      updateActive(prev => ({
                        ...prev,
                        pihakKedua: { ...prev.pihakKedua, alamatDomisili: e.target.value }
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs">
            <label className="block font-semibold text-slate-700 mb-1">
              Paragraf Pengantar Para Pihak
            </label>
            <textarea
              rows={2}
              value={activeRecord.teksPembukaParaPihak}
              onChange={e =>
                updateActive(prev => ({ ...prev, teksPembukaParaPihak: e.target.value }))
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
        </div>
      )}

      {/* TAB 2: PASAL 1-8 */}
      {activeTab === 'pasal' && (
        <div className="no-print print:hidden space-y-3">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-600">
              Edit bebas setiap ayat &amp; huruf pada <strong>Pasal 1 s.d. Pasal 8</strong>. Pada
              mode <strong>2 Halaman Presisi</strong>, Pasal 1–4 dicetak di Halaman 1 dan Pasal 5–8
              di Halaman 2.
            </div>
            <button
              type="button"
              onClick={() => {
                updateActive(prev => ({
                  ...prev,
                  pasalList: buildDefaultKontrakPasalList({
                    tahunAnggaran: prev.tahunAnggaran,
                    masaMulai: prev.masaMulai,
                    masaSelesai: prev.masaSelesai,
                    potonganHarianLabel: prev.potonganHarianLabel,
                    namaSekolah: prev.pihakPertama.unitKerja || profile.namaSekolah
                  })
                }));
                showToast('info', 'Pasal 1–8 dikembalikan ke redaksi resmi SMAN 9 Surabaya.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reset Redaksi Resmi
            </button>
          </div>

          {activeRecord.pasalList.map(pasal => {
            const isOpen = expandedPasalId === pasal.id;
            return (
              <div
                key={pasal.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setExpandedPasalId(isOpen ? '' : pasal.id)}
                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 text-xs font-bold bg-slate-900 text-white rounded">
                      Pasal {pasal.nomor}
                    </span>
                    <span className="text-xs font-semibold text-slate-700">
                      {pasal.poinList.length} ayat
                      {pasal.poinList.some(p => p.subPoints?.length)
                        ? ` · ${pasal.poinList.reduce(
                            (acc, p) => acc + (p.subPoints?.length || 0),
                            0
                          )} rincian huruf`
                        : ''}
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-blue-600">
                    {isOpen ? 'Tutup' : 'Edit Isi'}
                  </span>
                </button>

                {isOpen && (
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-3 text-xs">
                    {pasal.pengantar !== undefined && (
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Kalimat Pengantar Pasal {pasal.nomor}
                        </label>
                        <textarea
                          rows={2}
                          value={pasal.pengantar}
                          onChange={e =>
                            updatePasal(pasal.id, p => ({ ...p, pengantar: e.target.value }))
                          }
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                        />
                      </div>
                    )}

                    <div className="space-y-2.5">
                      {pasal.poinList.map((pt, idx) => (
                        <div
                          key={pt.id}
                          className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2"
                        >
                          <div className="flex items-start gap-2">
                            <span className="w-6 pt-2 font-bold text-slate-700 shrink-0">
                              {idx + 1}.
                            </span>
                            <textarea
                              rows={2}
                              value={pt.text}
                              onChange={e =>
                                updatePasal(pasal.id, p => ({
                                  ...p,
                                  poinList: p.poinList.map(item =>
                                    item.id === pt.id ? { ...item, text: e.target.value } : item
                                  )
                                }))
                              }
                              className="flex-1 px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updatePasal(pasal.id, p => ({
                                  ...p,
                                  poinList: p.poinList.filter(item => item.id !== pt.id)
                                }))
                              }
                              className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                              title="Hapus ayat"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {pt.subPoints && pt.subPoints.length > 0 && (
                            <div className="pl-6 space-y-1.5">
                              {pt.subPoints.map((sp, sIdx) => (
                                <div key={sp.id} className="flex items-start gap-2">
                                  <span className="w-5 pt-1.5 font-semibold text-slate-600 shrink-0">
                                    {getAlpha(sIdx)}.
                                  </span>
                                  <input
                                    type="text"
                                    value={sp.text}
                                    onChange={e =>
                                      updatePasal(pasal.id, p => ({
                                        ...p,
                                        poinList: p.poinList.map(item =>
                                          item.id === pt.id
                                            ? {
                                                ...item,
                                                subPoints: (item.subPoints || []).map(sub =>
                                                  sub.id === sp.id
                                                    ? { ...sub, text: e.target.value }
                                                    : sub
                                                )
                                              }
                                            : item
                                        )
                                      }))
                                    }
                                    className="flex-1 px-2.5 py-1 border border-slate-200 rounded bg-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updatePasal(pasal.id, p => ({
                                        ...p,
                                        poinList: p.poinList.map(item =>
                                          item.id === pt.id
                                            ? {
                                                ...item,
                                                subPoints: (item.subPoints || []).filter(
                                                  sub => sub.id !== sp.id
                                                )
                                              }
                                            : item
                                        )
                                      }))
                                    }
                                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                    title="Hapus sub-poin"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                              <button
                                type="button"
                                onClick={() =>
                                  updatePasal(pasal.id, p => ({
                                    ...p,
                                    poinList: p.poinList.map(item =>
                                      item.id === pt.id
                                        ? {
                                            ...item,
                                            subPoints: [
                                              ...(item.subPoints || []),
                                              {
                                                id: `sp-${Date.now()}`,
                                                text: 'Ketentuan tambahan...'
                                              }
                                            ]
                                          }
                                        : item
                                    )
                                  }))
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                Tambah Rincian Huruf
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        updatePasal(pasal.id, p => ({
                          ...p,
                          poinList: [
                            ...p.poinList,
                            {
                              id: `pt-${Date.now()}`,
                              text: 'Ketentuan tambahan pasal ini...'
                            }
                          ]
                        }))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Ayat pada Pasal {pasal.nomor}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: METERAI, SAKSI & TEMBUSAN */}
      {activeTab === 'pengesahan' && (
        <div className="no-print print:hidden grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">
              Penutup, Meterai &amp; Tanda Tangan
            </h2>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Paragraf Penutup Kontrak
              </label>
              <textarea
                rows={3}
                value={activeRecord.teksPenutup}
                onChange={e => updateActive(prev => ({ ...prev, teksPenutup: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Kota Tanda Tangan
                </label>
                <input
                  type="text"
                  value={activeRecord.kotaTtd}
                  onChange={e => updateActive(prev => ({ ...prev, kotaTtd: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tanggal Tanda Tangan
                </label>
                <input
                  type="date"
                  value={activeRecord.tanggalTtd}
                  onChange={e => updateActive(prev => ({ ...prev, tanggalTtd: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeRecord.tampilkanMeterai}
                  onChange={e =>
                    updateActive(prev => ({ ...prev, tampilkanMeterai: e.target.checked }))
                  }
                  className="rounded border-slate-300"
                />
                Tampilkan Kotak Meterai Tempel Rp. 10.000
              </label>
              <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeRecord.tampilkanTtdStempelKs}
                  onChange={e =>
                    updateActive(prev => ({ ...prev, tampilkanTtdStempelKs: e.target.checked }))
                  }
                  className="rounded border-slate-300"
                />
                Sertakan TTD &amp; Stempel Digital Kepala Sekolah (opsional)
              </label>
              <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeRecord.tampilkanTtdSaksi}
                  onChange={e =>
                    updateActive(prev => ({ ...prev, tampilkanTtdSaksi: e.target.checked }))
                  }
                  className="rounded border-slate-300"
                />
                Sertakan Paraf Digital Saksi (opsional)
              </label>
              <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(activeRecord.tampilkanSaksi2)}
                  onChange={e =>
                    updateActive(prev => ({
                      ...prev,
                      tampilkanSaksi2: e.target.checked,
                      saksi2: prev.saksi2 || { nama: '', nip: '' }
                    }))
                  }
                  className="rounded border-slate-300"
                />
                Tambahkan Saksi 2
              </label>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Saksi &amp; Daftar Tembusan</h2>

            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-800">Saksi 1</span>
                <select
                  value=""
                  onChange={e => {
                    const id = e.target.value;
                    if (!id) return;
                    const t = tendikList.find(x => x.id === id) || guruList.find(x => x.id === id);
                    if (!t) return;
                    updateActive(prev => ({
                      ...prev,
                      saksi1: {
                        nama: formatNamaGelarTu(t.nama, t.gelar),
                        nip: t.nip || '',
                        jabatan: t.jabatan || ''
                      }
                    }));
                  }}
                  className="px-2 py-1 border border-slate-200 rounded bg-white text-[11px] max-w-[200px]"
                >
                  <option value="">Pilih dari GTK...</option>
                  {tendikList.map(t => (
                    <option key={t.id} value={t.id}>
                      [TU] {formatNamaGelarTu(t.nama, t.gelar)}
                    </option>
                  ))}
                  {guruList.slice(0, 30).map(g => (
                    <option key={g.id} value={g.id}>
                      [GURU] {formatNamaGelarTu(g.nama, g.gelar)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={activeRecord.saksi1.nama}
                  onChange={e =>
                    updateActive(prev => ({
                      ...prev,
                      saksi1: { ...prev.saksi1, nama: e.target.value }
                    }))
                  }
                  placeholder="Nama Saksi 1"
                  className="px-2.5 py-1.5 border border-slate-200 rounded bg-white font-semibold"
                />
                <input
                  type="text"
                  value={activeRecord.saksi1.nip || ''}
                  onChange={e =>
                    updateActive(prev => ({
                      ...prev,
                      saksi1: { ...prev.saksi1, nip: e.target.value }
                    }))
                  }
                  placeholder="NIP Saksi 1"
                  className="px-2.5 py-1.5 border border-slate-200 rounded bg-white"
                />
              </div>
            </div>

            {activeRecord.tampilkanSaksi2 && (
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2">
                <div className="font-bold text-slate-800">Saksi 2</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={activeRecord.saksi2?.nama || ''}
                    onChange={e =>
                      updateActive(prev => ({
                        ...prev,
                        saksi2: { ...(prev.saksi2 || { nama: '' }), nama: e.target.value }
                      }))
                    }
                    placeholder="Nama Saksi 2"
                    className="px-2.5 py-1.5 border border-slate-200 rounded bg-white font-semibold"
                  />
                  <input
                    type="text"
                    value={activeRecord.saksi2?.nip || ''}
                    onChange={e =>
                      updateActive(prev => ({
                        ...prev,
                        saksi2: { ...(prev.saksi2 || { nama: '' }), nip: e.target.value }
                      }))
                    }
                    placeholder="NIP Saksi 2"
                    className="px-2.5 py-1.5 border border-slate-200 rounded bg-white"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Daftar Tembusan (1 baris = 1 poin)
              </label>
              <textarea
                rows={5}
                value={activeRecord.tembusanList.join('\n')}
                onChange={e =>
                  updateActive(prev => ({
                    ...prev,
                    tembusanList: e.target.value
                      .split('\n')
                      .map(s => s.trim())
                      .filter(Boolean)
                  }))
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ARSIP KONTRAK */}
      {activeTab === 'arsip' && (
        <div className="no-print print:hidden bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchArchive}
                onChange={e => setSearchArchive(e.target.value)}
                placeholder="Cari nama pegawai, jabatan, atau tahun..."
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as 'all' | KontrakKerjaStatus)}
              className="px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg bg-white"
            >
              <option value="all">Semua Status</option>
              <option value="Aktif">Aktif</option>
              <option value="Draf">Draf</option>
              <option value="Diperpanjang">Diperpanjang</option>
              <option value="Berakhir">Berakhir</option>
              <option value="Dibatalkan">Dibatalkan</option>
            </select>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-700">
                <tr>
                  <th className="px-3 py-2 text-left">Pihak Kedua</th>
                  <th className="px-3 py-2 text-left">Jabatan</th>
                  <th className="px-3 py-2 text-left">Masa Kontrak</th>
                  <th className="px-3 py-2 text-center">Status</th>
                  <th className="px-3 py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredArchive.map(rec => (
                  <tr
                    key={rec.id}
                    className={rec.id === activeRecord.id ? 'bg-blue-50/60' : 'hover:bg-slate-50'}
                  >
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-slate-900">
                        {rec.pihakKedua.nama || '(Belum diisi)'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Tgl. Kesepakatan: {formatTanggalIndoPanjang(rec.tanggalPembuatan)}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{rec.pihakKedua.jabatan}</td>
                    <td className="px-3 py-2.5 text-slate-700 tabular-nums">
                      TA {rec.tahunAnggaran} ({formatTanggalIndoPanjang(rec.masaMulai)} –{' '}
                      {formatTanggalIndoPanjang(rec.masaSelesai)})
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 text-[11px] font-semibold border rounded ${
                          STATUS_BADGE_MAP[rec.status]
                        }`}
                      >
                        {rec.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveId(rec.id);
                            setActiveTab('para_pihak');
                          }}
                          className="px-2 py-1 text-[11px] font-semibold border border-slate-200 rounded hover:bg-white cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveId(rec.id);
                            setActiveTab('pratinjau_cetak');
                          }}
                          className="px-2 py-1 text-[11px] font-semibold bg-slate-900 text-white rounded hover:bg-slate-800 cursor-pointer"
                        >
                          Pratinjau
                        </button>
                        {onIssueSkIndividu && (
                          <button
                            type="button"
                            onClick={() => onIssueSkIndividu(rec)}
                            className="px-2 py-1 text-[11px] font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200 rounded hover:bg-indigo-100 cursor-pointer"
                            title="Terbitkan SK Individu perpanjangan kontrak"
                          >
                            SK Individu
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDuplicate(rec)}
                          className="p-1 text-slate-500 hover:text-blue-600 cursor-pointer"
                          title="Duplikat kontrak untuk pegawai lain"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(rec)}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Hapus kontrak"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredArchive.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Tidak ada dokumen kontrak yang sesuai pencarian.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: PRATINJAU & CETAK */}
      <div className={activeTab === 'pratinjau_cetak' ? 'space-y-3' : 'hidden print:block'}>
        <div className="no-print print:hidden bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-1.5 py-0.5 text-xs"
              title="Ubah Ukuran Font Surat Kontrak (pt)"
            >
              <span className="text-[11px] font-bold text-blue-900 px-1 whitespace-nowrap">
                Ukuran Font:
              </span>
              <button
                type="button"
                onClick={() => handleBaseFontPtChange(baseFontPt - 0.5)}
                className="w-6 h-6 inline-flex items-center justify-center rounded bg-white border border-blue-200 font-bold text-blue-800 hover:bg-blue-100 cursor-pointer"
                title="Perkecil Font 0.5 pt"
              >
                A-
              </button>
              <select
                value={baseFontPt}
                onChange={e => handleBaseFontPtChange(Number(e.target.value))}
                className="px-1.5 py-0.5 rounded bg-white border border-blue-200 text-[11px] font-bold text-slate-900 tabular-nums cursor-pointer"
                aria-label="Pilih Ukuran Font (pt)"
              >
                {[9, 9.5, 10, 10.5, 11, 11.5, 12, 12.5, 13, 14].map(pt => (
                  <option key={pt} value={pt}>
                    {pt} pt
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => handleBaseFontPtChange(baseFontPt + 0.5)}
                className="w-6 h-6 inline-flex items-center justify-center rounded bg-white border border-blue-200 font-bold text-blue-800 hover:bg-blue-100 cursor-pointer"
                title="Perbesar Font 0.5 pt"
              >
                A+
              </button>
            </div>

            <PrintTypographyBar
              value={typography}
              onChange={handleTypographyChange}
              fontScaleOptions={[90, 100, 110, 120, 130, 140]}
              previewZoomPct={previewZoomPct}
              onPreviewZoomChange={setPreviewZoomPct}
              zoomPresets={[75, 85, 95, 100, 115]}
            />
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-600 tabular-nums">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Standar {paperSize} ({pageWidthMm}×{pageHeightMm} mm) · Font {baseFontPt} pt ·{' '}
              {activeRecord.modeHalaman === 'dua_halaman_presisi'
                ? 'Presisi 2 Halaman'
                : 'Mengalir Otomatis'}
            </span>
          </div>
        </div>

        <div className="bg-slate-200/80 border border-slate-300 rounded-xl p-4 sm:p-6 overflow-x-auto print:bg-white print:border-0 print:p-0">
          <div className="kontrak-preview-zoom mx-auto" style={{ zoom: `${previewZoomPct}%` }}>
            <div
              className="kontrak-paper kontrak-sheet-scope bg-white border border-slate-300 shadow-sm mx-auto"
              style={{
                width: `${pageWidthMm}mm`,
                minHeight: `${pageHeightMm}mm`,
                padding: '12mm 14mm 12mm 16mm',
                ['--kk-font-pt' as string]: `${baseFontPt}pt`,
                ...typoVars
              }}
            >
              <KontrakKerjaOfficialPrint
                record={activeRecord}
                profile={profile}
                paperSize={paperSize}
                fallbackTtdKsUrl={fallbackTtdKsUrl}
                fallbackStempelUrl={fallbackStempelUrl}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
