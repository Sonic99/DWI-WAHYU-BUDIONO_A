import React, { useCallback, useMemo, useState } from 'react';
import {
  FileSignature,
  Printer,
  Save,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  X,
  RotateCcw,
  Eraser,
  Archive,
  Edit3,
  Type,
  Users,
  Plus,
  Search,
  Copy,
  Ban
} from 'lucide-react';
import { SchoolProfile, Siswa, SuratPerjanjianRecord, User } from '../types';
import {
  appendAuditLog,
  getStoredSuratPerjanjianRecords,
  saveStoredSuratPerjanjianRecords
} from '../services/storageService';

interface SuratPerjanjianViewProps {
  profile: SchoolProfile;
  currentUser: User;
  siswaList: Siswa[];
}

const DEFAULT_POIN_PERNYATAAN: string[] = [
  'Saya akan mentaati peraturan pemberian bantuan pendidikan prestasi / Kemala dari Bhayangkari.',
  'Saya akan belajar sungguh - sungguh dan tidak akan menyalahgunakan kesempatan bantuan pendidikan ini.',
  'Jika keterangan - keterangan yang saya berikan kemudian terbukti tidak benar, bantuan pendidikan tersebut akan kami kembalikan.'
];

const DEFAULT_TANGGAL_TEXT = '        Februari 2027';

const BULAN_INDO = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember'
];

const formatDateIndo = (raw?: string): string => {
  const s = (raw || '').trim();
  if (!s) return '';
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const year = isoMatch[1];
    const monthIdx = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    if (monthIdx >= 0 && monthIdx < 12) {
      return `${day} ${BULAN_INDO[monthIdx]} ${year}`;
    }
  }
  return s;
};

const formatSiswaTtl = (s: Siswa): string => {
  if (s.tempatTanggalLahir && s.tempatTanggalLahir.trim()) {
    return s.tempatTanggalLahir.trim();
  }
  const tempat = (s.tempatLahir || '').trim();
  const tgl = formatDateIndo(s.tanggalLahir);
  if (tempat && tgl) return `${tempat}, ${tgl}`;
  return tempat || tgl;
};

const createRecordId = (): string =>
  `prj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const createDefaultRecord = (
  profile: SchoolProfile,
  blankMode = false
): SuratPerjanjianRecord => {
  const cleanSekolah = (profile.namaSekolah || 'SMA Negeri 9 Surabaya').trim();
  const cleanKota = (profile.kota || 'Surabaya').trim();

  if (blankMode) {
    return {
      id: createRecordId(),
      lampiranLabel: 'Lampiran : B',
      judulSurat: 'SURAT PERJANJIAN',
      kalimatPembuka: 'Yang bertanda tangan dibawah ini :',
      nama: '',
      tempatTanggalLahir: '',
      alamatTetap: '',
      pelajarDariSekolah: '',
      perguruanTinggiAtauAkademi: '',
      kelasAtauTingkat: '',
      poinPernyataan: [...DEFAULT_POIN_PERNYATAAN],
      kotaSurat: cleanKota || 'Surabaya',
      tanggalSuratText: DEFAULT_TANGGAL_TEXT,
      showLabelTtd: false,
      labelPenandatangan: 'Yang membuat pernyataan,',
      showMateraiBox: false,
      materaiLabel: 'Materai 10.000',
      showMengetahuiOrtu: false,
      labelMengetahuiOrtu: 'Mengetahui,\nOrang Tua / Wali',
      namaOrtu: '',
      showDotsWhenEmpty: true,
      updatedAt: new Date().toISOString()
    };
  }

  return {
    id: createRecordId(),
    lampiranLabel: 'Lampiran : B',
    judulSurat: 'SURAT PERJANJIAN',
    kalimatPembuka: 'Yang bertanda tangan dibawah ini :',
    nama: '',
    tempatTanggalLahir: '',
    alamatTetap: '',
    pelajarDariSekolah: cleanSekolah || 'SMA Negeri 9 Surabaya',
    perguruanTinggiAtauAkademi: '',
    kelasAtauTingkat: '',
    poinPernyataan: [...DEFAULT_POIN_PERNYATAAN],
    kotaSurat: cleanKota || 'Surabaya',
    tanggalSuratText: DEFAULT_TANGGAL_TEXT,
    showLabelTtd: true,
    labelPenandatangan: 'Yang membuat pernyataan,',
    showMateraiBox: false,
    materaiLabel: 'Materai 10.000',
    showMengetahuiOrtu: false,
    labelMengetahuiOrtu: 'Mengetahui,\nOrang Tua / Wali',
    namaOrtu: '',
    showDotsWhenEmpty: true,
    updatedAt: new Date().toISOString()
  };
};

export const SuratPerjanjianView: React.FC<SuratPerjanjianViewProps> = ({
  profile,
  currentUser,
  siswaList
}) => {
  const [archive, setArchive] = useState<SuratPerjanjianRecord[]>(getStoredSuratPerjanjianRecords);
  const [draft, setDraft] = useState<SuratPerjanjianRecord>(() => {
    const existing = getStoredSuratPerjanjianRecords();
    if (existing[0]) {
      return {
        ...createDefaultRecord(profile, false),
        ...existing[0],
        poinPernyataan:
          Array.isArray(existing[0].poinPernyataan) && existing[0].poinPernyataan.length > 0
            ? existing[0].poinPernyataan
            : [...DEFAULT_POIN_PERNYATAAN]
      };
    }
    return createDefaultRecord(profile, false);
  });

  const [sideTab, setSideTab] = useState<'form' | 'arsip'>('form');
  const [fontSizePt, setFontSizePt] = useState<number>(11.5);
  const [spacingMode, setSpacingMode] = useState<'rapat' | 'ideal' | 'lega'>('ideal');
  const [siswaSearch, setSiswaSearch] = useState('');
  const [arsipSearch, setArsipSearch] = useState('');
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' | 'info' } | null>(
    null
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const showToast = useCallback(
    (text: string, tone: 'success' | 'error' | 'info' = 'success') => {
      setToast({ text, tone });
      window.setTimeout(() => {
        setToast(prev => (prev?.text === text ? null : prev));
      }, 3800);
    },
    []
  );

  const handlePatch = (patch: Partial<SuratPerjanjianRecord>) => {
    setDraft(prev => ({ ...prev, ...patch }));
  };

  const handlePoinChange = (index: number, value: string) => {
    setDraft(prev => ({
      ...prev,
      poinPernyataan: prev.poinPernyataan.map((item, idx) => (idx === index ? value : item))
    }));
  };

  const handleAddPoin = () => {
    setDraft(prev => ({
      ...prev,
      poinPernyataan: [...prev.poinPernyataan, '']
    }));
  };

  const handleRemovePoin = (index: number) => {
    setDraft(prev => {
      if (prev.poinPernyataan.length <= 1) return prev;
      return {
        ...prev,
        poinPernyataan: prev.poinPernyataan.filter((_, idx) => idx !== index)
      };
    });
  };

  const handleResetPoin = () => {
    handlePatch({ poinPernyataan: [...DEFAULT_POIN_PERNYATAAN] });
    showToast('Poin pernyataan dikembalikan ke teks standar Bhayangkari / Kemala.', 'info');
  };

  const handleCreateBlank = () => {
    setDraft(createDefaultRecord(profile, true));
    setSideTab('form');
    showToast('Mode blanko kosong siap cetak tanpa kop sekolah.', 'info');
  };

  const handleResetDefault = () => {
    setDraft(createDefaultRecord(profile, false));
    setSideTab('form');
    showToast('Template default Lampiran B dimuat ulang.', 'info');
  };

  const handlePickSiswa = (s: Siswa) => {
    handlePatch({
      nama: s.nama || '',
      tempatTanggalLahir: formatSiswaTtl(s),
      alamatTetap: s.alamat || '',
      pelajarDariSekolah: (profile.namaSekolah || 'SMA Negeri 9 Surabaya').trim(),
      kelasAtauTingkat: s.kelas || '',
      namaOrtu: s.namaOrtu || ''
    });
    showToast(`Data siswa "${s.nama}" berhasil diisikan ke surat perjanjian.`);
  };

  const handleSaveToArchive = () => {
    const nowIso = new Date().toISOString();
    const record: SuratPerjanjianRecord = {
      ...draft,
      id: draft.id || createRecordId(),
      updatedAt: nowIso
    };
    const nextList = [record, ...archive.filter(a => a.id !== record.id)];
    setArchive(nextList);
    setDraft(record);
    saveStoredSuratPerjanjianRecords(nextList);
    appendAuditLog(
      'SIMPAN_SURAT_PERJANJIAN',
      `${currentUser.name} menyimpan Surat Perjanjian (${record.lampiranLabel || 'Lampiran B'}) a.n. ${
        record.nama || 'Blanko Kosong'
      }.`
    );
    showToast('Surat Perjanjian berhasil disimpan ke arsip.');
  };

  const handleDuplicate = (item: SuratPerjanjianRecord) => {
    const copy: SuratPerjanjianRecord = {
      ...item,
      id: createRecordId(),
      updatedAt: new Date().toISOString()
    };
    setDraft(copy);
    setSideTab('form');
    showToast('Salinan surat siap diedit sebagai data baru.', 'info');
  };

  const handleDeleteArchive = (id: string) => {
    const target = archive.find(a => a.id === id);
    const nextList = archive.filter(a => a.id !== id);
    setArchive(nextList);
    saveStoredSuratPerjanjianRecords(nextList);
    setConfirmDeleteId(null);
    if (target) {
      appendAuditLog(
        'HAPUS_SURAT_PERJANJIAN',
        `${currentUser.name} menghapus arsip Surat Perjanjian a.n. ${target.nama || 'Blanko Kosong'}.`
      );
    }
    showToast('Arsip surat perjanjian dihapus.', 'info');
  };

  const filteredSiswa = useMemo(() => {
    const q = siswaSearch.trim().toLowerCase();
    if (!q) return siswaList.slice(0, 12);
    return siswaList
      .filter(s => `${s.nama} ${s.nisn || ''} ${s.nis || ''} ${s.kelas || ''}`.toLowerCase().includes(q))
      .slice(0, 20);
  }, [siswaList, siswaSearch]);

  const filteredArchive = useMemo(() => {
    const q = arsipSearch.trim().toLowerCase();
    if (!q) return archive;
    return archive.filter(item =>
      `${item.nama} ${item.lampiranLabel} ${item.judulSurat} ${item.kelasAtauTingkat} ${item.pelajarDariSekolah}`
        .toLowerCase()
        .includes(q)
    );
  }, [archive, arsipSearch]);

  const spacing = useMemo(() => {
    if (spacingMode === 'rapat') {
      return {
        sheetPadTop: '14mm',
        sheetPadSide: '18mm',
        afterLampiran: '18px',
        afterTitle: '26px',
        afterOpening: '14px',
        rowPy: '5px',
        groupGap: '16px',
        beforePoints: '22px',
        pointGap: '10px',
        beforeSign: '36px',
        signHeight: '64px',
        lineHeight: 1.45
      };
    }
    if (spacingMode === 'lega') {
      return {
        sheetPadTop: '22mm',
        sheetPadSide: '22mm',
        afterLampiran: '30px',
        afterTitle: '42px',
        afterOpening: '22px',
        rowPy: '9px',
        groupGap: '26px',
        beforePoints: '36px',
        pointGap: '18px',
        beforeSign: '56px',
        signHeight: '86px',
        lineHeight: 1.65
      };
    }
    return {
      sheetPadTop: '18mm',
      sheetPadSide: '20mm',
      afterLampiran: '24px',
      afterTitle: '34px',
      afterOpening: '18px',
      rowPy: '7px',
      groupGap: '22px',
      beforePoints: '28px',
      pointGap: '14px',
      beforeSign: '46px',
      signHeight: '76px',
      lineHeight: 1.55
    };
  }, [spacingMode]);

  const renderValueOrDots = (value?: string, bold = false) => {
    const trimmed = (value || '').trim();
    if (trimmed) {
      return <span className={bold ? 'font-bold' : ''}>{trimmed}</span>;
    }
    if (draft.showDotsWhenEmpty) {
      return (
        <span className="block w-full border-b border-dotted border-black leading-none pb-0.5">
          &nbsp;
        </span>
      );
    }
    return <span className="block w-full">&nbsp;</span>;
  };

  const identityGroup1: Array<{ label: string; value: string; bold?: boolean }> = [
    { label: 'Nama', value: draft.nama, bold: true },
    { label: 'Tempat dan tanggal lahir', value: draft.tempatTanggalLahir },
    { label: 'Alamat tetap', value: draft.alamatTetap }
  ];

  const identityGroup2: Array<{ label: string; value: string }> = [
    { label: 'Pelajar dari sekolah', value: draft.pelajarDariSekolah },
    { label: 'Perguruan Tinggi atau Akademi', value: draft.perguruanTinggiAtauAkademi },
    { label: 'Kelas atau Tingkat', value: draft.kelasAtauTingkat }
  ];

  const displayKota = (draft.kotaSurat || 'Surabaya').trim();
  const displayTanggal = draft.tanggalSuratText ?? DEFAULT_TANGGAL_TEXT;

  return (
    <div className="space-y-4">
      {/* Top Toolbar (No Print) */}
      <div className="no-print bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
        {toast && (
          <div
            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-medium ${
              toast.tone === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : toast.tone === 'info'
                  ? 'bg-blue-50 border-blue-200 text-blue-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.tone === 'error' ? (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              )}
              <span>{toast.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
              <FileSignature className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold text-slate-900">
                  Surat Perjanjian (Lampiran B)
                </h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold bg-amber-50 text-amber-900 border border-amber-300 rounded-md">
                  <Ban className="w-3 h-3 text-amber-700" />
                  TANPA KOP SEKOLAH
                </span>
              </div>
              <p className="text-xs text-slate-600">
                Format Bantuan Pendidikan Prestasi / Kemala dari Bhayangkari — cetak bersih 1 lembar A4 tanpa kop sekolah maupun footer instansi.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 rounded-lg border border-slate-200 text-xs">
              <Type className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-slate-600 font-medium">Font:</span>
              <input
                type="range"
                min={10}
                max={13}
                step={0.5}
                value={fontSizePt}
                onChange={e => setFontSizePt(Number(e.target.value))}
                className="w-16 accent-slate-900 cursor-pointer"
              />
              <span className="font-mono font-bold text-slate-800 w-10 text-right">
                {fontSizePt}pt
              </span>
            </div>
            <select
              value={spacingMode}
              onChange={e => setSpacingMode(e.target.value as 'rapat' | 'ideal' | 'lega')}
              title="Pengaturan jarak spasi vertikal"
              className="px-2.5 py-1.5 text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200 rounded-lg cursor-pointer"
            >
              <option value="rapat">Spasi: Rapat</option>
              <option value="ideal">Spasi: Ideal A4</option>
              <option value="lega">Spasi: Lega</option>
            </select>
            <button
              type="button"
              onClick={handleCreateBlank}
              className="px-3 py-1.5 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5 text-amber-700" />
              <span>Blanko (.....)</span>
            </button>
            <button
              type="button"
              onClick={handleResetDefault}
              className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Default</span>
            </button>
            <button
              type="button"
              onClick={handleSaveToArchive}
              className="px-3 py-1.5 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Arsip</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-1.5 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-amber-400" />
              <span>Cetak A4</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left Editor / Archive Panel (No Print) */}
        <div className="no-print xl:col-span-5 bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="flex border-b border-slate-200 bg-slate-50 p-1.5 gap-1.5">
            <button
              type="button"
              onClick={() => setSideTab('form')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                sideTab === 'form'
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Form Isian</span>
            </button>
            <button
              type="button"
              onClick={() => setSideTab('arsip')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                sideTab === 'arsip'
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Arsip ({archive.length})</span>
            </button>
          </div>

          {sideTab === 'form' ? (
            <div className="p-4 space-y-5 max-h-[78vh] overflow-y-auto main-scroll">
              {/* Auto-fill from Master Siswa */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-blue-600" />
                    Ambil Cepat dari Master Siswa
                  </span>
                  <span className="text-[11px] text-slate-500">{siswaList.length} siswa</span>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={siswaSearch}
                    onChange={e => setSiswaSearch(e.target.value)}
                    placeholder="Cari nama, NIS, NISN, atau kelas..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>
                {siswaSearch.trim() && (
                  <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-lg bg-white divide-y divide-slate-100">
                    {filteredSiswa.length === 0 ? (
                      <div className="p-2.5 text-xs text-slate-500 text-center">
                        Tidak ada siswa yang cocok.
                      </div>
                    ) : (
                      filteredSiswa.map(s => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            handlePickSiswa(s);
                            setSiswaSearch('');
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-blue-50 transition-colors cursor-pointer flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 truncate">{s.nama}</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {s.kelas || '-'} • NIS {s.nis || '-'} • NISN {s.nisn || '-'}
                            </p>
                          </div>
                          <span className="text-[11px] font-bold text-blue-700 shrink-0">Pilih</span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Header Dokumen */}
              <div className="space-y-2.5">
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Bagian Kepala Surat (Tanpa Kop)
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Label Lampiran
                    </label>
                    <input
                      type="text"
                      value={draft.lampiranLabel}
                      onChange={e => handlePatch({ lampiranLabel: e.target.value })}
                      placeholder="Lampiran : B"
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Judul Dokumen
                    </label>
                    <input
                      type="text"
                      value={draft.judulSurat}
                      onChange={e => handlePatch({ judulSurat: e.target.value })}
                      placeholder="SURAT PERJANJIAN"
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Kalimat Pembuka
                  </label>
                  <input
                    type="text"
                    value={draft.kalimatPembuka}
                    onChange={e => handlePatch({ kalimatPembuka: e.target.value })}
                    placeholder="Yang bertanda tangan dibawah ini :"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>
              </div>

              {/* Identitas */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Identitas Pembuat Pernyataan
                </h2>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Nama
                  </label>
                  <input
                    type="text"
                    value={draft.nama}
                    onChange={e => handlePatch({ nama: e.target.value })}
                    placeholder="Kosongkan untuk garis titik-titik"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Tempat dan tanggal lahir
                  </label>
                  <input
                    type="text"
                    value={draft.tempatTanggalLahir}
                    onChange={e => handlePatch({ tempatTanggalLahir: e.target.value })}
                    placeholder="Contoh: Surabaya, 12 Mei 2009"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Alamat tetap
                  </label>
                  <textarea
                    rows={2}
                    value={draft.alamatTetap}
                    onChange={e => handlePatch({ alamatTetap: e.target.value })}
                    placeholder="Alamat domisili lengkap"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 resize-y"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Pelajar dari sekolah
                  </label>
                  <input
                    type="text"
                    value={draft.pelajarDariSekolah}
                    onChange={e => handlePatch({ pelajarDariSekolah: e.target.value })}
                    placeholder="SMA Negeri 9 Surabaya"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Perguruan Tinggi atau Akademi
                  </label>
                  <input
                    type="text"
                    value={draft.perguruanTinggiAtauAkademi}
                    onChange={e => handlePatch({ perguruanTinggiAtauAkademi: e.target.value })}
                    placeholder="Isi jika mahasiswa / kosongkan jika pelajar SMA"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Kelas atau Tingkat
                  </label>
                  <input
                    type="text"
                    value={draft.kelasAtauTingkat}
                    onChange={e => handlePatch({ kelasAtauTingkat: e.target.value })}
                    placeholder="Contoh: XI-C2 / Semester 1"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>
              </div>

              {/* Butir Pernyataan */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Butir Perjanjian ({draft.poinPernyataan.length})
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleResetPoin}
                      className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 px-2 py-0.5 rounded border border-slate-200 hover:bg-slate-50 cursor-pointer"
                    >
                      Reset Teks
                    </button>
                    <button
                      type="button"
                      onClick={handleAddPoin}
                      className="text-[11px] font-bold text-blue-700 hover:text-blue-900 px-2 py-0.5 rounded border border-blue-200 bg-blue-50 hover:bg-blue-100 flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      Tambah
                    </button>
                  </div>
                </div>
                <div className="space-y-2">
                  {draft.poinPernyataan.map((poin, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="text-xs font-bold text-slate-600 pt-2 w-5 shrink-0 text-right">
                        {idx + 1}.
                      </span>
                      <textarea
                        rows={2}
                        value={poin}
                        onChange={e => handlePoinChange(idx, e.target.value)}
                        className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 resize-y"
                      />
                      {draft.poinPernyataan.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemovePoin(idx)}
                          title="Hapus poin"
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer mt-0.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Tanggal & Tanda Tangan */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Tanggal & Tanda Tangan
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Kota
                    </label>
                    <input
                      type="text"
                      value={draft.kotaSurat}
                      onChange={e => handlePatch({ kotaSurat: e.target.value })}
                      placeholder="Surabaya"
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Tanggal Surat
                    </label>
                    <input
                      type="text"
                      value={draft.tanggalSuratText}
                      onChange={e => handlePatch({ tanggalSuratText: e.target.value })}
                      placeholder="        Februari 2027"
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handlePatch({ tanggalSuratText: DEFAULT_TANGGAL_TEXT })}
                    className="text-[11px] font-semibold px-2 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
                  >
                    Kosongkan tgl (Februari 2027)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      handlePatch({
                        tanggalSuratText: `${now.getDate()} ${BULAN_INDO[now.getMonth()]} ${now.getFullYear()}`
                      });
                    }}
                    className="text-[11px] font-semibold px-2 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
                  >
                    Tanggal Hari Ini
                  </button>
                </div>

                <div className="space-y-2 pt-1">
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.showDotsWhenEmpty}
                      onChange={e => handlePatch({ showDotsWhenEmpty: e.target.checked })}
                      className="rounded border-slate-300 accent-slate-900"
                    />
                    <span>Tampilkan garis titik-titik saat kolom isian kosong</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.showLabelTtd}
                      onChange={e => handlePatch({ showLabelTtd: e.target.checked })}
                      className="rounded border-slate-300 accent-slate-900"
                    />
                    <span>Tampilkan label penandatangan</span>
                  </label>
                  {draft.showLabelTtd && (
                    <input
                      type="text"
                      value={draft.labelPenandatangan}
                      onChange={e => handlePatch({ labelPenandatangan: e.target.value })}
                      placeholder="Yang membuat pernyataan,"
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                  )}
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.showMateraiBox}
                      onChange={e => handlePatch({ showMateraiBox: e.target.checked })}
                      className="rounded border-slate-300 accent-slate-900"
                    />
                    <span>Tampilkan kotak tempel Materai</span>
                  </label>
                  {draft.showMateraiBox && (
                    <input
                      type="text"
                      value={draft.materaiLabel}
                      onChange={e => handlePatch({ materaiLabel: e.target.value })}
                      placeholder="Materai 10.000"
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                  )}
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.showMengetahuiOrtu}
                      onChange={e => handlePatch({ showMengetahuiOrtu: e.target.checked })}
                      className="rounded border-slate-300 accent-slate-900"
                    />
                    <span>Tampilkan kolom Mengetahui Orang Tua / Wali</span>
                  </label>
                  {draft.showMengetahuiOrtu && (
                    <div className="space-y-2 pl-6">
                      <textarea
                        rows={2}
                        value={draft.labelMengetahuiOrtu}
                        onChange={e => handlePatch({ labelMengetahuiOrtu: e.target.value })}
                        placeholder={'Mengetahui,\nOrang Tua / Wali'}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                      />
                      <input
                        type="text"
                        value={draft.namaOrtu}
                        onChange={e => handlePatch({ namaOrtu: e.target.value })}
                        placeholder="Nama Orang Tua / Wali"
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 space-y-3 max-h-[78vh] overflow-y-auto main-scroll">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={arsipSearch}
                  onChange={e => setArsipSearch(e.target.value)}
                  placeholder="Cari arsip nama siswa atau kelas..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>

              {filteredArchive.length === 0 ? (
                <div className="text-center py-10 px-4 text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                  Belum ada arsip Surat Perjanjian tersimpan. Klik <strong>Simpan Arsip</strong> untuk menyimpan draf ini.
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredArchive.map(item => (
                    <div
                      key={item.id}
                      className={`p-3 rounded-xl border transition-colors ${
                        draft.id === item.id
                          ? 'bg-amber-50/60 border-amber-300'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] font-bold px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded border border-slate-200">
                              {item.lampiranLabel || 'Lampiran B'}
                            </span>
                            {item.kelasAtauTingkat && (
                              <span className="text-[11px] text-slate-500">
                                {item.kelasAtauTingkat}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-bold text-slate-900 mt-1 truncate">
                            {item.nama || '(Blanko Kosong)'}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {item.pelajarDariSekolah || '-'} • {item.kotaSurat},{' '}
                            {item.tanggalSuratText.trim() || '-'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setDraft({
                                ...createDefaultRecord(profile, false),
                                ...item
                              });
                              setSideTab('form');
                              showToast('Arsip dimuat ke editor.', 'info');
                            }}
                            className="px-2 py-1 text-[11px] font-bold bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                          >
                            Buka
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(item)}
                            title="Duplikasi"
                            className="p-1 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          {confirmDeleteId === item.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDeleteArchive(item.id)}
                                className="px-2 py-1 text-[10px] font-bold bg-rose-600 text-white rounded cursor-pointer"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-1 text-[10px] font-semibold bg-slate-100 text-slate-700 rounded cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              title="Hapus"
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Live A4 Preview — Strictly TANPA KOP SEKOLAH */}
        <div className="xl:col-span-7 flex flex-col items-center">
          <div className="no-print w-full max-w-[210mm] mb-2 flex items-center justify-between text-[11px] text-slate-500 px-1">
            <span>Pratinjau Cetak A4 (210 × 297 mm) — Tanpa Kop Sekolah</span>
            <span className="font-semibold text-amber-800">1 Lembar Presisi</span>
          </div>

          <div className="suket-a4-print-wrap w-full overflow-x-auto pb-4 flex justify-center">
            <div
              className="suket-a4-sheet bg-white text-black border border-slate-300 shadow-md"
              style={{
                fontFamily: '"Times New Roman", Times, serif',
                fontSize: `${fontSizePt}pt`,
                lineHeight: spacing.lineHeight,
                paddingTop: spacing.sheetPadTop,
                paddingLeft: spacing.sheetPadSide,
                paddingRight: spacing.sheetPadSide,
                paddingBottom: '16mm'
              }}
            >
              <div className="print:pt-[10mm] print:px-[6mm]">
              {/* Lampiran Label — Top Right (Tanpa Kop Sekolah) */}
              {draft.lampiranLabel.trim() && (
                <div
                  className="text-right font-normal"
                  style={{ marginBottom: spacing.afterLampiran }}
                >
                  <span>{draft.lampiranLabel}</span>
                </div>
              )}

              {/* Judul Surat */}
              <div
                className="text-center"
                style={{ marginBottom: spacing.afterTitle }}
              >
                <h2
                  className="font-bold uppercase tracking-wide inline-block border-b-[1.5px] border-black pb-0.5"
                  style={{ fontSize: `${Math.min(16, fontSizePt + 2.5)}pt` }}
                >
                  {draft.judulSurat || 'SURAT PERJANJIAN'}
                </h2>
              </div>

              {/* Kalimat Pembuka */}
              <p style={{ marginBottom: spacing.afterOpening }}>
                {draft.kalimatPembuka || 'Yang bertanda tangan dibawah ini :'}
              </p>

              {/* Identitas Kelompok 1 */}
              <table className="w-full border-collapse">
                <tbody>
                  {identityGroup1.map(row => (
                    <tr key={row.label} className="align-top">
                      <td
                        className="pr-2 whitespace-nowrap"
                        style={{
                          width: '39%',
                          paddingTop: spacing.rowPy,
                          paddingBottom: spacing.rowPy
                        }}
                      >
                        {row.label}
                      </td>
                      <td
                        className="text-center"
                        style={{
                          width: '3%',
                          paddingTop: spacing.rowPy,
                          paddingBottom: spacing.rowPy
                        }}
                      >
                        :
                      </td>
                      <td
                        className="pl-1"
                        style={{
                          width: '58%',
                          paddingTop: spacing.rowPy,
                          paddingBottom: spacing.rowPy
                        }}
                      >
                        {renderValueOrDots(row.value, row.bold)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Spacer between identity groups */}
              <div style={{ height: spacing.groupGap }} />

              {/* Identitas Kelompok 2 */}
              <table className="w-full border-collapse">
                <tbody>
                  {identityGroup2.map(row => (
                    <tr key={row.label} className="align-top">
                      <td
                        className="pr-2 whitespace-nowrap"
                        style={{
                          width: '39%',
                          paddingTop: spacing.rowPy,
                          paddingBottom: spacing.rowPy
                        }}
                      >
                        {row.label}
                      </td>
                      <td
                        className="text-center"
                        style={{
                          width: '3%',
                          paddingTop: spacing.rowPy,
                          paddingBottom: spacing.rowPy
                        }}
                      >
                        :
                      </td>
                      <td
                        className="pl-1"
                        style={{
                          width: '58%',
                          paddingTop: spacing.rowPy,
                          paddingBottom: spacing.rowPy
                        }}
                      >
                        {renderValueOrDots(row.value)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Daftar Butir Perjanjian */}
              <div
                style={{
                  marginTop: spacing.beforePoints,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: spacing.pointGap
                }}
              >
                {draft.poinPernyataan.map((poin, idx) => (
                  <div key={idx} className="flex items-start text-justify">
                    <span className="w-7 shrink-0">{idx + 1}.</span>
                    <span className="flex-1">{poin || '\u00A0'}</span>
                  </div>
                ))}
              </div>

              {/* Blok Tanggal & Tanda Tangan */}
              <div
                className="flex items-start justify-between gap-8"
                style={{ marginTop: spacing.beforeSign }}
              >
                {/* Opsional: Mengetahui Orang Tua / Wali */}
                <div className="w-[44%]">
                  {draft.showMengetahuiOrtu && (
                    <div className="text-left">
                      <p className="whitespace-pre-line">
                        {draft.labelMengetahuiOrtu || 'Mengetahui,\nOrang Tua / Wali'}
                      </p>
                      <div style={{ height: spacing.signHeight }} />
                      {draft.namaOrtu.trim() ? (
                        <p className="font-bold underline">{draft.namaOrtu.trim()}</p>
                      ) : (
                        <p className="border-b border-dotted border-black w-52">&nbsp;</p>
                      )}
                    </div>
                  )}
                </div>

                {/* Utama: Tanggal & Pembuat Pernyataan */}
                <div className="w-[48%] text-left">
                  <p className="whitespace-pre-wrap">
                    {displayKota}, {displayTanggal}
                  </p>
                  {draft.showLabelTtd && (
                    <p className="mt-1">{draft.labelPenandatangan || 'Yang membuat pernyataan,'}</p>
                  )}

                  <div
                    className="flex items-center"
                    style={{ height: spacing.signHeight }}
                  >
                    {draft.showMateraiBox && (
                      <div className="border border-dashed border-black/70 px-2.5 py-2 text-center text-[8.5pt] leading-tight text-black/80">
                        {draft.materaiLabel || 'Materai 10.000'}
                      </div>
                    )}
                  </div>

                  {draft.nama.trim() ? (
                    <p className="font-bold underline">{draft.nama.trim()}</p>
                  ) : draft.showDotsWhenEmpty ? (
                    <p className="border-b border-dotted border-black w-56">&nbsp;</p>
                  ) : (
                    <p>&nbsp;</p>
                  )}
                </div>
              </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
