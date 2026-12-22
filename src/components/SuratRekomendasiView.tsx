import React, { useCallback, useMemo, useState } from 'react';
import {
  FileBadge,
  Plus,
  Printer,
  Save,
  Send,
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
  RefreshCw,
  Trophy,
  GraduationCap,
  BookOpenCheck,
  ListChecks
} from 'lucide-react';
import {
  SchoolProfile,
  Siswa,
  SuratKeluar,
  SuratRekomendasiEligibleRow,
  SuratRekomendasiLombaRow,
  SuratRekomendasiRecord,
  User
} from '../types';
import {
  appendAuditLog,
  getStoredSuratRekomendasiRecords,
  saveStoredSuratRekomendasiRecords
} from '../services/storageService';
import { PemprovJatimLogo } from './OfficialStamps';
import { resolveDirectImageUrl } from './ExamCardBarcode';
import { KodeKlasifikasiModal } from './KodeKlasifikasiModal';
import { KeperluanSuratModal } from './KeperluanSuratModal';

interface SuratRekomendasiViewProps {
  profile: SchoolProfile;
  currentUser: User;
  siswaList: Siswa[];
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
  onSaveToSuratKeluar?: (surat: SuratKeluar, isNew: boolean) => void;
}

const BULAN_INDO = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const formatTanggalIndo = (iso?: string): string => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${String(d).padStart(2, '0')} ${BULAN_INDO[m - 1]} ${y}`;
};

const createSampleEligibleRow = (): SuratRekomendasiEligibleRow => ({
  id: `elg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
  nis: '20070',
  nisn: '0116351108',
  nama: 'NAYYARA RAIHANAH RIEFERA',
  kelas: 'XII-D3',
  nilaiTotal: '4898',
  peringkat: '89',
  dari: '154 Siswa'
});

const createBlankEligibleRow = (): SuratRekomendasiEligibleRow => ({
  id: `elg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
  nis: '',
  nisn: '',
  nama: '',
  kelas: '',
  nilaiTotal: '',
  peringkat: '',
  dari: ''
});

const createSampleLombaRows = (): SuratRekomendasiLombaRow[] => [
  { id: 'lmb-1', namaSiswa: 'IRENA LAURENIA MANDY', nis: '19956', kelas: 'X-2', keterangan: '-' },
  { id: 'lmb-2', namaSiswa: 'NAYYARA RAIHANAH RIEFERA', nis: '20070', kelas: 'X-5', keterangan: '-' },
  { id: 'lmb-3', namaSiswa: 'NIRWASITA ANNISA RANIARDHANI', nis: '20074', kelas: 'X-6', keterangan: '-' },
  { id: 'lmb-4', namaSiswa: 'ZAHRA ZAYDAN', nis: '20176', kelas: 'X-6', keterangan: '-' },
  { id: 'lmb-5', namaSiswa: 'LOVELEE SAKINAH SANJAYA PUTRI', nis: '19993', kelas: 'X-8', keterangan: '-' },
  { id: 'lmb-6', namaSiswa: 'MEYSHOFIA DETYA WIJAYANTO', nis: '20009', kelas: 'X-10', keterangan: '-' },
  { id: 'lmb-7', namaSiswa: 'AIRA LUCKYTA SARI', nis: '19435', kelas: 'XI-A4', keterangan: '-' },
  { id: 'lmb-8', namaSiswa: 'DIHYAN ARDHANI NUR IZZATI', nis: '19539', kelas: 'XI-C3', keterangan: '-' },
  { id: 'lmb-9', namaSiswa: 'KEYZA AZZAHRA NABILA ROSKY', nis: '19601', kelas: 'XI-D1', keterangan: '-' },
  { id: 'lmb-10', namaSiswa: 'NADIA SALMA PARAMITA', nis: '19666', kelas: 'XI-D1', keterangan: '-' }
];

const createBlankLombaRow = (): SuratRekomendasiLombaRow => ({
  id: `lmb-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
  namaSiswa: '',
  nis: '',
  kelas: '',
  keterangan: '-'
});

const createDefaultRecord = (
  profile: SchoolProfile,
  mode: 'eligible' | 'lomba' = 'eligible',
  blankMode = false
): SuratRekomendasiRecord => {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const year = today.slice(0, 4);
  const namaSekolah = profile.namaSekolah || 'SMA Negeri 9 Surabaya';
  const isLomba = mode === 'lomba';
  return {
    id: `rekom-${mode}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    mode,
    nomorKodeDepan: isLomba ? '400.3.8.6' : '400.3.8.1',
    nomorUrut: '',
    nomorKodeSatuan: '101.8.1.9',
    nomorTahun: year,
    judulSurat: isLomba ? 'SURAT REKOMENDASI SISWA' : 'SURAT REKOMENDASI',
    pejabatNama: (profile.kepalaSekolah || 'TRI KURNIAWATI, M.Pd.').toUpperCase(),
    pejabatNip: profile.nipKepalaSekolah || '197203251997032003',
    pejabatJabatan: `Kepala ${namaSekolah}`,
    pejabatInstansi: namaSekolah,
    pejabatPangkat: isLomba
      ? 'Pembina Utama Muda / IV.c'
      : 'Pembina Utama Muda (IV/c)',
    siswaNama: blankMode ? '' : 'NAYYARA RAIHANAH RIEFERA',
    siswaNis: blankMode ? '' : '20070',
    siswaNisn: blankMode ? '' : '0116351108',
    siswaTempatLahir: blankMode ? '' : 'KOTA SURABAYA',
    siswaTanggalLahir: blankMode ? '' : '20 Maret 2011',
    siswaKelas: blankMode ? '' : 'X-5',
    siswaProgram: blankMode ? '' : '(UMUM) KUR. MERDEKA',
    siswaAlamat: blankMode ? '' : 'MEDAYU SELATAN 19/S-12 SURABAYA',
    siswaNamaOrtu: blankMode ? '' : 'ARIEF ZAN SADEK',
    siswaPekerjaanOrtu: blankMode ? '' : 'Karyawan Swasta',
    namaSekolahIsi: namaSekolah,
    tahunPelajaran: `${year} – ${Number(year) + 1}`,
    statusSiswaKalimat: 'masih aktif',
    showEligibleTable: true,
    kalimatPengantarTabel:
      'Dengan ini memberikan keterangan Peringkat Eligible sebagai berikut:',
    eligibleRows: blankMode
      ? [createBlankEligibleRow()]
      : [createSampleEligibleRow()],
    kalimatPenutupAwal:
      'Demikian surat rekomendasi ini dibuat dengan sebenar-benarnya untuk dipergunakan sebagai',
    tujuanPengajuan: blankMode
      ? ''
      : 'Persyaratan Pendaftaran Jalur Mandiri di Universitas Airlangga',
    lombaRows: blankMode
      ? [createBlankLombaRow(), createBlankLombaRow(), createBlankLombaRow()]
      : createSampleLombaRows(),
    lombaKalimatPengantar: 'Yang bertanda tangan di bawah ini menerangkan :',
    lombaNamaEvent: blankMode ? '' : 'AMAZING COMPETITION OF CASTLE 2027',
    lombaHariTanggal: blankMode
      ? ''
      : 'Selasa - Sabtu / 08 Desember 2026 - 30 Januari 2027',
    lombaWaktu: blankMode ? '' : '10.00 WIB s.d. Selesai',
    lombaAcara: blankMode ? '' : 'Pertandingan Basket',
    lombaTempat: blankMode ? '' : 'SMAN 1 PURI Mojokerto',
    lombaKalimatPenutup:
      'Demikian surat rekomendasi ini dibuat untuk dipergunakan sebagaimana mestinya.',
    kotaSurat: profile.kota || 'Surabaya',
    tanggalSurat: today,
    useCustomTanggalText: true,
    tanggalSuratText: formatTanggalIndo(today),
    jabatanPenandatangan: `Kepala ${namaSekolah}`,
    npsn: profile.npsn || '20532263',
    showDotsWhenEmpty: true,
    useDigitalTtd: false,
    updatedAt: nowIso
  };
};

export const SuratRekomendasiView: React.FC<SuratRekomendasiViewProps> = ({
  profile,
  currentUser,
  siswaList,
  fallbackTtdKsUrl,
  fallbackStempelUrl,
  onSaveToSuratKeluar
}) => {
  const [archive, setArchive] = useState<SuratRekomendasiRecord[]>(
    getStoredSuratRekomendasiRecords
  );
  const [draft, setDraft] = useState<SuratRekomendasiRecord>(() => {
    const existing = getStoredSuratRekomendasiRecords();
    if (existing[0]) {
      return {
        ...createDefaultRecord(profile, existing[0].mode || 'eligible', false),
        ...existing[0]
      };
    }
    return createDefaultRecord(profile, 'eligible', false);
  });
  const [sideTab, setSideTab] = useState<'form' | 'arsip'>('form');
  const [fontSizePt, setFontSizePt] = useState<number>(10.5);
  const [spacingMode, setSpacingMode] = useState<'rapat' | 'ideal' | 'lega'>(
    'ideal'
  );
  const [siswaSearch, setSiswaSearch] = useState('');
  const [toast, setToast] = useState<{
    text: string;
    tone: 'success' | 'error' | 'info';
  } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showKodeModal, setShowKodeModal] = useState(false);
  const [showKeperluanModal, setShowKeperluanModal] = useState(false);

  const activeMode: 'eligible' | 'lomba' = draft.mode === 'lomba' ? 'lomba' : 'eligible';
  const lombaRows = draft.lombaRows && draft.lombaRows.length > 0 ? draft.lombaRows : [];

  const showToast = useCallback(
    (text: string, tone: 'success' | 'error' | 'info' = 'success') => {
      setToast({ text, tone });
      window.setTimeout(() => {
        setToast(prev => (prev?.text === text ? null : prev));
      }, 4000);
    },
    []
  );

  const cleanWebsite = (profile.website || 'sman9sby.sch.id')
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/+$/, '');
  const cleanEmail = profile.email || 'smanixsurabaya@gmail.com';
  const cleanTelp = profile.telepon || '(031) 5342608';
  const cleanFax = profile.faksimili || '(031) 5477817';
  const cleanAlamat =
    profile.alamat || 'Jalan Wijayakusuma Nomor 48, Ketabang, Genteng';
  const cleanKota = profile.kota || 'Surabaya';
  const cleanProvinsi = profile.provinsi || 'Jawa Timur';
  const cleanKodePos = profile.kodePos || '60272';
  const namaSekolahKop = (
    profile.namaSekolah || 'SMA NEGERI 9 SURABAYA'
  ).toUpperCase();
  const spacedKota = cleanKota.toUpperCase().split('').join(' ');

  const ttdSrc = resolveDirectImageUrl(fallbackTtdKsUrl);
  const stempelSrc = resolveDirectImageUrl(fallbackStempelUrl);

  const filteredSiswa = useMemo(() => {
    const q = siswaSearch.trim().toLowerCase();
    const base = siswaList.slice(0, 60);
    if (!q) return base;
    return siswaList
      .filter(s =>
        `${s.nama} ${s.nis || ''} ${s.nisn || ''} ${s.kelas || ''}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 40);
  }, [siswaList, siswaSearch]);

  const firstEligible = draft.eligibleRows[0];
  const hasMismatchWarning = useMemo(() => {
    if (activeMode !== 'eligible' || !draft.showEligibleTable || !firstEligible) {
      return false;
    }
    const a = draft.siswaNama.trim().toUpperCase();
    const b = firstEligible.nama.trim().toUpperCase();
    return Boolean(a && b && a !== b);
  }, [activeMode, draft.showEligibleTable, draft.siswaNama, firstEligible]);

  const renderField = (val: string | undefined, dotLen = 18, bold = false) => {
    const trimmed = (val || '').trim();
    if (trimmed) {
      return <span className={bold ? 'font-bold' : ''}>{trimmed}</span>;
    }
    if (draft.showDotsWhenEmpty) {
      return (
        <span
          className="inline-block border-b border-dotted border-black align-baseline"
          style={{ minWidth: `${dotLen * 4}px` }}
        >
          &nbsp;
        </span>
      );
    }
    return (
      <span className="inline-block" style={{ minWidth: `${dotLen * 3.5}px` }}>
        &nbsp;
      </span>
    );
  };

  const fullNomorSurat = `${draft.nomorKodeDepan || (activeMode === 'lomba' ? '400.3.8.6' : '400.3.8.1')} / ${
    draft.nomorUrut?.trim()
      ? draft.nomorUrut.trim()
      : draft.showDotsWhenEmpty
        ? '...............'
        : '     '
  } / ${draft.nomorKodeSatuan || '101.8.1.9'} / ${
    draft.nomorTahun || new Date().getFullYear()
  }`;

  const displayTanggal =
    draft.useCustomTanggalText && draft.tanggalSuratText?.trim()
      ? draft.tanggalSuratText.trim()
      : formatTanggalIndo(draft.tanggalSurat) || '...............';

  const handlePatch = (patch: Partial<SuratRekomendasiRecord>) => {
    setDraft(prev => ({ ...prev, ...patch }));
  };

  const handleSwitchMode = (target: 'eligible' | 'lomba') => {
    if (target === activeMode) return;
    const savedOfMode = archive.find(a => (a.mode || 'eligible') === target);
    if (savedOfMode) {
      setDraft({
        ...createDefaultRecord(profile, target, false),
        ...savedOfMode
      });
      showToast(
        `Arsip terbaru mode ${target === 'lomba' ? 'Rekomendasi Lomba' : 'Eligible / PTN'} dimuat.`,
        'info'
      );
    } else {
      setDraft(createDefaultRecord(profile, target, false));
      showToast(
        `Beralih ke format ${target === 'lomba' ? 'Surat Rekomendasi Siswa (Lomba)' : 'Surat Rekomendasi (Eligible / PTN)'}.`,
        'info'
      );
    }
  };

  const handleRowPatch = (
    rowId: string,
    field: keyof SuratRekomendasiEligibleRow,
    val: string
  ) => {
    setDraft(prev => ({
      ...prev,
      eligibleRows: prev.eligibleRows.map(r =>
        r.id === rowId ? { ...r, [field]: val } : r
      )
    }));
  };

  const handleAddRow = () => {
    setDraft(prev => ({
      ...prev,
      eligibleRows: [...prev.eligibleRows, createBlankEligibleRow()]
    }));
  };

  const handleRemoveRow = (rowId: string) => {
    setDraft(prev => ({
      ...prev,
      eligibleRows:
        prev.eligibleRows.length > 1
          ? prev.eligibleRows.filter(r => r.id !== rowId)
          : prev.eligibleRows
    }));
  };

  const handleLombaRowPatch = (
    rowId: string,
    field: keyof SuratRekomendasiLombaRow,
    val: string
  ) => {
    setDraft(prev => ({
      ...prev,
      lombaRows: (prev.lombaRows || []).map(r =>
        r.id === rowId ? { ...r, [field]: val } : r
      )
    }));
  };

  const handleAddLombaRow = () => {
    setDraft(prev => ({
      ...prev,
      lombaRows: [...(prev.lombaRows || []), createBlankLombaRow()]
    }));
  };

  const handleRemoveLombaRow = (rowId: string) => {
    setDraft(prev => {
      const cur = prev.lombaRows || [];
      return {
        ...prev,
        lombaRows: cur.length > 1 ? cur.filter(r => r.id !== rowId) : cur
      };
    });
  };

  const handleSyncEligibleFromSiswa = () => {
    setDraft(prev => {
      const nextRows =
        prev.eligibleRows.length > 0
          ? [...prev.eligibleRows]
          : [createBlankEligibleRow()];
      nextRows[0] = {
        ...nextRows[0],
        nis: prev.siswaNis,
        nisn: prev.siswaNisn,
        nama: prev.siswaNama.toUpperCase(),
        kelas: prev.siswaKelas
      };
      return { ...prev, eligibleRows: nextRows };
    });
    showToast('Baris tabel eligible disamakan dengan identitas siswa di atas.');
  };

  const handlePickSiswa = (siswaId: string) => {
    const s = siswaList.find(x => x.id === siswaId);
    if (!s) return;

    if (activeMode === 'lomba') {
      setDraft(prev => {
        const cur = prev.lombaRows || [];
        const emptyIdx = cur.findIndex(r => !r.namaSiswa.trim());
        const nextRows = [...cur];
        const filled: SuratRekomendasiLombaRow = {
          id: emptyIdx >= 0 ? cur[emptyIdx].id : `lmb-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          namaSiswa: (s.nama || '').toUpperCase(),
          nis: s.nis || '',
          kelas: s.kelas || '',
          keterangan: '-'
        };
        if (emptyIdx >= 0) {
          nextRows[emptyIdx] = filled;
        } else {
          nextRows.push(filled);
        }
        return { ...prev, lombaRows: nextRows };
      });
      showToast(`${(s.nama || '').toUpperCase()} ditambahkan ke daftar peserta lomba.`);
      return;
    }

    let tempat = s.tempatLahir || '';
    let tgl = s.tanggalLahir
      ? formatTanggalIndo(s.tanggalLahir) || s.tanggalLahir
      : '';
    if ((!tempat || !tgl) && s.tempatTanggalLahir) {
      const parts = s.tempatTanggalLahir.split(',').map(p => p.trim());
      if (!tempat && parts[0]) tempat = parts[0];
      if (!tgl && parts[1]) tgl = parts.slice(1).join(', ');
    }

    setDraft(prev => {
      const nextRows =
        prev.eligibleRows.length > 0
          ? [...prev.eligibleRows]
          : [createBlankEligibleRow()];
      nextRows[0] = {
        ...nextRows[0],
        nis: s.nis || nextRows[0].nis,
        nisn: s.nisn || nextRows[0].nisn,
        nama: (s.nama || '').toUpperCase(),
        kelas: s.kelas || nextRows[0].kelas
      };
      return {
        ...prev,
        siswaNama: (s.nama || '').toUpperCase(),
        siswaNis: s.nis || '',
        siswaNisn: s.nisn || '',
        siswaTempatLahir: tempat.toUpperCase(),
        siswaTanggalLahir: tgl,
        siswaKelas: s.kelas || '',
        siswaProgram: s.jurusan
          ? `(${s.jurusan.toUpperCase()}) KUR. MERDEKA`
          : prev.siswaProgram,
        siswaAlamat: (s.alamat || '').toUpperCase(),
        siswaNamaOrtu: (s.namaOrtu || '').toUpperCase(),
        eligibleRows: nextRows
      };
    });
    showToast(
      `Data siswa ${(s.nama || '').toUpperCase()} dimuat ke Surat Rekomendasi.`
    );
  };

  const handleSaveToArchive = () => {
    const stamped: SuratRekomendasiRecord = {
      ...draft,
      mode: activeMode,
      id: draft.id || `rekom-${activeMode}-${Date.now()}`,
      updatedAt: new Date().toISOString()
    };
    const exists = archive.some(a => a.id === stamped.id);
    const next = exists
      ? archive.map(a => (a.id === stamped.id ? stamped : a))
      : [stamped, ...archive];
    setDraft(stamped);
    setArchive(next);
    saveStoredSuratRekomendasiRecords(next);
    appendAuditLog(
      'SIMPAN_SURAT_REKOMENDASI',
      activeMode === 'lomba'
        ? `Menyimpan Surat Rekomendasi Lomba "${stamped.lombaNamaEvent || 'Blanko'}" (${stamped.lombaRows?.length || 0} siswa) Nomor: ${fullNomorSurat}.`
        : `Menyimpan Surat Rekomendasi (${stamped.siswaNama || 'Blanko'}) Nomor: ${fullNomorSurat}.`
    );
    showToast(
      exists
        ? 'Arsip Surat Rekomendasi diperbarui.'
        : 'Surat Rekomendasi disimpan ke arsip.'
    );
  };

  const handleCreateBlank = () => {
    setDraft(createDefaultRecord(profile, activeMode, true));
    showToast('Mode blanko titik-titik (.....) diaktifkan.', 'info');
  };

  const handleLoadSample = () => {
    setDraft(createDefaultRecord(profile, activeMode, false));
    showToast(
      activeMode === 'lomba'
        ? 'Contoh Surat Rekomendasi Lomba (10 siswa) dimuat.'
        : 'Contoh Surat Rekomendasi Eligible dimuat.',
      'info'
    );
  };

  const handleSaveToSuratKeluar = () => {
    if (!onSaveToSuratKeluar) return;
    const isLomba = activeMode === 'lomba';
    const lombaCount = lombaRows.filter(r => r.namaSiswa.trim()).length;
    const record: SuratKeluar = {
      id: `skl-rekom-${Date.now()}`,
      nomorAgenda: `SKL-REK-${Date.now().toString().slice(-4)}`,
      nomorSurat: fullNomorSurat.replace(/\.{5,}/g, '...'),
      tanggalSurat: draft.tanggalSurat || new Date().toISOString().slice(0, 10),
      tujuan: isLomba
        ? draft.lombaTempat || 'Panitia Penyelenggara Lomba'
        : draft.tujuanPengajuan || 'Instansi / Perguruan Tinggi Tujuan',
      perihal: isLomba
        ? `${draft.judulSurat} - ${draft.lombaNamaEvent || 'Kegiatan Lomba'} (${lombaCount} Siswa)`
        : `${draft.judulSurat} - ${draft.siswaNama || 'Peserta Didik'} (${draft.siswaKelas || '-'})`,
      isiRingkas: isLomba
        ? `Rekomendasi ${lombaCount} siswa mengikuti ${draft.lombaNamaEvent || '-'} (${draft.lombaAcara || '-'}) pada ${draft.lombaHariTanggal || '-'} di ${draft.lombaTempat || '-'}`
        : `Rekomendasi peserta didik a.n. ${draft.siswaNama || '-'} (NIS/NISN: ${draft.siswaNis || '-'}/${draft.siswaNisn || '-'}) untuk ${draft.tujuanPengajuan || '-'}`,
      kodeKlasifikasi: draft.nomorKodeDepan || (isLomba ? '400.3.8.6' : '400.3.8.1'),
      namaKlasifikasi: isLomba
        ? 'Surat Rekomendasi Siswa (Lomba/Kegiatan)'
        : 'Surat Rekomendasi Siswa / Eligible',
      penandatangan: draft.pejabatNama || profile.kepalaSekolah,
      nipPenandatangan: draft.pejabatNip || profile.nipKepalaSekolah,
      status: 'Disetujui Kepsek',
      sifat: 'Biasa',
      lampiran: [],
      tembusan: ['Arsip Sekolah'],
      lokasiFisikArsip: 'Ordner Surat Rekomendasi Peserta Didik',
      createdBy: currentUser.name,
      createdAt: new Date().toISOString()
    };
    onSaveToSuratKeluar(record, true);
    showToast('Tercatat ke daftar Surat Keluar & Buku Agenda.');
  };

  const handleDeleteArchive = (id: string) => {
    const next = archive.filter(a => a.id !== id);
    setArchive(next);
    saveStoredSuratRekomendasiRecords(next);
    setConfirmDeleteId(null);
    showToast('Arsip Surat Rekomendasi dihapus.');
  };

  const alamatKopLine = `${cleanAlamat}, ${cleanKota}, ${cleanProvinsi} ${cleanKodePos}`;

  return (
    <div className="space-y-4">
      {/* Toolbar (hidden on print) */}
      <div className="print:hidden bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-3">
        {toast && (
          <div
            className={`p-2.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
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
              className="cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
              <FileBadge className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                Surat Rekomendasi Kedinasan (Eligible / PTN &amp; Lomba)
              </h1>
              <p className="text-xs text-slate-600">
                Susunan resmi tata naskah dinas Pemerintah Provinsi Jawa Timur — pilih jenis surat di bawah, otomatis rapi &amp; pas cetak <strong>1 lembar A4</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 rounded-lg border border-slate-200 text-xs">
              <Type className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-slate-600 font-medium">Font:</span>
              <input
                type="range"
                min={9.5}
                max={12}
                step={0.5}
                value={fontSizePt}
                onChange={e => setFontSizePt(Number(e.target.value))}
                className="w-16 accent-blue-700 cursor-pointer"
              />
              <span className="font-mono font-bold text-slate-800 w-9 text-right">
                {fontSizePt}pt
              </span>
            </div>
            <select
              value={spacingMode}
              onChange={e =>
                setSpacingMode(e.target.value as 'rapat' | 'ideal' | 'lega')
              }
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
              onClick={handleLoadSample}
              className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Contoh</span>
            </button>
            <button
              type="button"
              onClick={handleSaveToArchive}
              className="px-3 py-1.5 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Arsip</span>
            </button>
            {onSaveToSuratKeluar && (
              <button
                type="button"
                onClick={handleSaveToSuratKeluar}
                className="px-3 py-1.5 text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Ke Surat Keluar</span>
              </button>
            )}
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

        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => handleSwitchMode('eligible')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border transition-colors cursor-pointer ${
              activeMode === 'eligible'
                ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <GraduationCap
              className={`w-4 h-4 ${activeMode === 'eligible' ? 'text-amber-400' : 'text-slate-500'}`}
            />
            <span>Individu — Eligible / PTN (400.3.8.1)</span>
          </button>
          <button
            type="button"
            onClick={() => handleSwitchMode('lomba')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border transition-colors cursor-pointer ${
              activeMode === 'lomba'
                ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Trophy
              className={`w-4 h-4 ${activeMode === 'lomba' ? 'text-amber-400' : 'text-slate-500'}`}
            />
            <span>Kolektif Siswa — Lomba / Kegiatan (400.3.8.6)</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT: EDITABLE FORM (hidden on print) */}
        <aside className="print:hidden xl:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="flex border-b border-slate-200 bg-slate-50">
            <button
              type="button"
              onClick={() => setSideTab('form')}
              className={`flex-1 py-2.5 px-3 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer border-b-2 transition-colors ${
                sideTab === 'form'
                  ? 'border-blue-600 text-blue-700 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Kolom Isian Surat</span>
            </button>
            <button
              type="button"
              onClick={() => setSideTab('arsip')}
              className={`flex-1 py-2.5 px-3 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer border-b-2 transition-colors ${
                sideTab === 'arsip'
                  ? 'border-blue-600 text-blue-700 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Arsip Tersimpan ({archive.length})</span>
            </button>
          </div>

          {sideTab === 'form' ? (
            <div className="p-4 space-y-4 max-h-[82vh] overflow-y-auto text-xs">
              {/* Toggles */}
              <div className="flex flex-col gap-2 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200">
                <label className="flex items-center gap-2 font-semibold text-amber-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.showDotsWhenEmpty}
                    onChange={e =>
                      handlePatch({ showDotsWhenEmpty: e.target.checked })
                    }
                    className="w-4 h-4 accent-amber-600"
                  />
                  <span>Tampilkan titik-titik (.....) pada kolom kosong</span>
                </label>
                {activeMode === 'eligible' && (
                  <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.showEligibleTable}
                      onChange={e =>
                        handlePatch({ showEligibleTable: e.target.checked })
                      }
                      className="w-4 h-4 accent-blue-600"
                    />
                    <span>Tampilkan Tabel Peringkat Eligible</span>
                  </label>
                )}
                {(ttdSrc || stempelSrc) && (
                  <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.useDigitalTtd)}
                      onChange={e =>
                        handlePatch({ useDigitalTtd: e.target.checked })
                      }
                      className="w-4 h-4 accent-blue-600"
                    />
                    <span>Sertakan TTD &amp; Stempel Digital</span>
                  </label>
                )}
              </div>

              {hasMismatchWarning && (
                <div className="p-2.5 rounded-xl bg-amber-100/80 border border-amber-300 text-amber-950 flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>
                      Nama di tabel eligible berbeda dengan identitas siswa di atas.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSyncEligibleFromSiswa}
                    className="px-2 py-1 rounded bg-amber-700 hover:bg-amber-800 text-white font-bold shrink-0 cursor-pointer"
                  >
                    Samakan
                  </button>
                </div>
              )}

              {/* 1. Nomor Surat */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-[11px] uppercase tracking-wider text-slate-500">
                    1. Judul &amp; Nomor Surat
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowKodeModal(true)}
                    className="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <BookOpenCheck className="w-3 h-3" />
                    <span>Acuan Kode</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={draft.judulSurat}
                  onChange={e => handlePatch({ judulSurat: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-bold uppercase"
                />
                <div className="grid grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                      Kode
                    </label>
                    <input
                      type="text"
                      value={draft.nomorKodeDepan}
                      onChange={e =>
                        handlePatch({ nomorKodeDepan: e.target.value })
                      }
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-blue-700 mb-0.5">
                      No. Urut
                    </label>
                    <input
                      type="text"
                      value={draft.nomorUrut}
                      onChange={e => handlePatch({ nomorUrut: e.target.value })}
                      placeholder="....."
                      className="w-full px-2 py-1.5 border border-blue-300 bg-blue-50/40 rounded-md font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                      Kode Unit
                    </label>
                    <input
                      type="text"
                      value={draft.nomorKodeSatuan}
                      onChange={e =>
                        handlePatch({ nomorKodeSatuan: e.target.value })
                      }
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                      Tahun
                    </label>
                    <input
                      type="text"
                      value={draft.nomorTahun}
                      onChange={e => handlePatch({ nomorTahun: e.target.value })}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Tarik Cepat Master Siswa */}
              {siswaList.length > 0 && (
                <div className="space-y-1.5 p-2.5 rounded-xl bg-blue-50/70 border border-blue-200">
                  <div className="font-bold text-[11px] text-blue-900 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>
                      {activeMode === 'lomba'
                        ? 'Tambah Cepat Peserta dari Master Siswa'
                        : 'Tarik Cepat dari Master Siswa'}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={siswaSearch}
                    onChange={e => setSiswaSearch(e.target.value)}
                    placeholder="Ketik nama / NIS / NISN / kelas..."
                    className="w-full px-2.5 py-1 bg-white border border-blue-200 rounded-md text-[11px]"
                  />
                  <select
                    defaultValue=""
                    onChange={e => {
                      if (e.target.value) handlePickSiswa(e.target.value);
                      e.target.value = '';
                    }}
                    className="w-full px-2 py-1.5 bg-white border border-blue-200 rounded-md text-[11px]"
                  >
                    <option value="">
                      {activeMode === 'lomba'
                        ? '— Pilih siswa untuk ditambahkan ke tabel lomba —'
                        : '— Pilih siswa untuk mengisi otomatis —'}
                    </option>
                    {filteredSiswa.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.nama.toUpperCase()} ({s.kelas || '-'}) — NIS:{' '}
                        {s.nis || '-'}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {activeMode === 'lomba' ? (
                <>
                  {/* LOMBA: Daftar Siswa */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-bold text-[11px] uppercase tracking-wider text-slate-500">
                        2. Daftar Siswa Peserta ({lombaRows.length} siswa)
                      </div>
                      <button
                        type="button"
                        onClick={handleAddLombaRow}
                        className="px-2 py-1 text-[10.5px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 rounded flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Tambah Siswa</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      value={draft.lombaKalimatPengantar || ''}
                      onChange={e =>
                        handlePatch({ lombaKalimatPengantar: e.target.value })
                      }
                      placeholder="Yang bertanda tangan di bawah ini menerangkan :"
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                    />
                    <div className="space-y-1.5 max-h-[280px] overflow-y-auto pr-0.5">
                      {lombaRows.map((row, idx) => (
                        <div
                          key={row.id}
                          className="p-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-1.5"
                        >
                          <span className="w-5 text-center text-[10.5px] font-bold text-slate-500 shrink-0">
                            {idx + 1}.
                          </span>
                          <div className="grid grid-cols-12 gap-1.5 flex-1 min-w-0">
                            <input
                              type="text"
                              value={row.namaSiswa}
                              onChange={e =>
                                handleLombaRowPatch(
                                  row.id,
                                  'namaSiswa',
                                  e.target.value.toUpperCase()
                                )
                              }
                              placeholder="Nama Siswa"
                              className="col-span-6 px-2 py-1 bg-white border border-slate-300 rounded text-[11px] font-semibold uppercase"
                            />
                            <input
                              type="text"
                              value={row.nis}
                              onChange={e =>
                                handleLombaRowPatch(row.id, 'nis', e.target.value)
                              }
                              placeholder="NIS"
                              className="col-span-2 px-1.5 py-1 bg-white border border-slate-300 rounded text-[10.5px] font-mono"
                            />
                            <input
                              type="text"
                              value={row.kelas}
                              onChange={e =>
                                handleLombaRowPatch(
                                  row.id,
                                  'kelas',
                                  e.target.value
                                )
                              }
                              placeholder="Kelas"
                              className="col-span-2 px-1.5 py-1 bg-white border border-slate-300 rounded text-[10.5px]"
                            />
                            <input
                              type="text"
                              value={row.keterangan}
                              onChange={e =>
                                handleLombaRowPatch(
                                  row.id,
                                  'keterangan',
                                  e.target.value
                                )
                              }
                              placeholder="Ket."
                              className="col-span-2 px-1.5 py-1 bg-white border border-slate-300 rounded text-[10.5px]"
                            />
                          </div>
                          {lombaRows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveLombaRow(row.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* LOMBA: Detail Event */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="font-bold text-[11px] uppercase tracking-wider text-slate-500">
                      3. Rincian Event / Lomba
                    </div>
                    <div className="space-y-2">
                      <div>
                        <label className="block text-[10.5px] font-semibold text-blue-700 mb-0.5">
                          Nama Event / Kegiatan
                        </label>
                        <input
                          type="text"
                          value={draft.lombaNamaEvent || ''}
                          onChange={e =>
                            handlePatch({ lombaNamaEvent: e.target.value })
                          }
                          placeholder="AMAZING COMPETITION OF CASTLE 2027"
                          className="w-full px-2.5 py-1.5 border border-blue-300 bg-blue-50/30 rounded-md font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                          Hari / Tanggal
                        </label>
                        <input
                          type="text"
                          value={draft.lombaHariTanggal || ''}
                          onChange={e =>
                            handlePatch({ lombaHariTanggal: e.target.value })
                          }
                          placeholder="Selasa - Sabtu / 08 Desember 2026 - 30 Januari 2027"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-semibold"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                            Waktu
                          </label>
                          <input
                            type="text"
                            value={draft.lombaWaktu || ''}
                            onChange={e =>
                              handlePatch({ lombaWaktu: e.target.value })
                            }
                            placeholder="10.00 WIB s.d. Selesai"
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                          />
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                            Acara / Cabang
                          </label>
                          <input
                            type="text"
                            value={draft.lombaAcara || ''}
                            onChange={e =>
                              handlePatch({ lombaAcara: e.target.value })
                            }
                            placeholder="Pertandingan Basket"
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                          Tempat Pelaksanaan
                        </label>
                        <input
                          type="text"
                          value={draft.lombaTempat || ''}
                          onChange={e =>
                            handlePatch({ lombaTempat: e.target.value })
                          }
                          placeholder="SMAN 1 PURI Mojokerto"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-semibold"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={draft.lombaKalimatPenutup || ''}
                        onChange={e =>
                          handlePatch({ lombaKalimatPenutup: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* ELIGIBLE: Identitas Peserta Didik */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="font-bold text-[11px] uppercase tracking-wider text-slate-500">
                      2. Identitas Peserta Didik
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="sm:col-span-2">
                        <label className="block text-[10.5px] font-semibold text-blue-700 mb-0.5">
                          Nama Lengkap Siswa
                        </label>
                        <input
                          type="text"
                          value={draft.siswaNama}
                          onChange={e =>
                            handlePatch({
                              siswaNama: e.target.value.toUpperCase()
                            })
                          }
                          placeholder="....."
                          className="w-full px-2.5 py-1.5 border border-blue-300 bg-blue-50/30 rounded-md font-bold uppercase"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                          No. Induk (NIS)
                        </label>
                        <input
                          type="text"
                          value={draft.siswaNis}
                          onChange={e =>
                            handlePatch({ siswaNis: e.target.value })
                          }
                          placeholder="....."
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                          NISN
                        </label>
                        <input
                          type="text"
                          value={draft.siswaNisn}
                          onChange={e =>
                            handlePatch({ siswaNisn: e.target.value })
                          }
                          placeholder="....."
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                          Tempat Lahir
                        </label>
                        <input
                          type="text"
                          value={draft.siswaTempatLahir}
                          onChange={e =>
                            handlePatch({ siswaTempatLahir: e.target.value })
                          }
                          placeholder="KOTA SURABAYA"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                          Tanggal Lahir
                        </label>
                        <input
                          type="text"
                          value={draft.siswaTanggalLahir}
                          onChange={e =>
                            handlePatch({ siswaTanggalLahir: e.target.value })
                          }
                          placeholder="20 Maret 2011"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                          Kelas
                        </label>
                        <input
                          type="text"
                          value={draft.siswaKelas}
                          onChange={e =>
                            handlePatch({ siswaKelas: e.target.value })
                          }
                          placeholder="X-5"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                          Program / Kurikulum
                        </label>
                        <input
                          type="text"
                          value={draft.siswaProgram}
                          onChange={e =>
                            handlePatch({ siswaProgram: e.target.value })
                          }
                          placeholder="(UMUM) KUR. MERDEKA"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                          Alamat Tempat Tinggal
                        </label>
                        <input
                          type="text"
                          value={draft.siswaAlamat}
                          onChange={e =>
                            handlePatch({ siswaAlamat: e.target.value })
                          }
                          placeholder="....."
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                          Nama Orang Tua / Wali
                        </label>
                        <input
                          type="text"
                          value={draft.siswaNamaOrtu}
                          onChange={e =>
                            handlePatch({ siswaNamaOrtu: e.target.value })
                          }
                          placeholder="....."
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                          Pekerjaan Orang Tua
                        </label>
                        <input
                          type="text"
                          value={draft.siswaPekerjaanOrtu}
                          onChange={e =>
                            handlePatch({ siswaPekerjaanOrtu: e.target.value })
                          }
                          placeholder="....."
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                        />
                      </div>
                    </div>
                  </div>

                  {/* ELIGIBLE: Keterangan Aktif & Tabel Eligible */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="font-bold text-[11px] uppercase tracking-wider text-slate-500">
                      3. Keterangan Aktif &amp; Peringkat Eligible
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                          Tahun Pelajaran
                        </label>
                        <input
                          type="text"
                          value={draft.tahunPelajaran}
                          onChange={e =>
                            handlePatch({ tahunPelajaran: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                          Status Keaktifan
                        </label>
                        <input
                          type="text"
                          value={draft.statusSiswaKalimat}
                          onChange={e =>
                            handlePatch({ statusSiswaKalimat: e.target.value })
                          }
                          placeholder="masih aktif"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                        />
                      </div>
                    </div>

                    {draft.showEligibleTable && (
                      <div className="space-y-2 pt-1">
                        <textarea
                          rows={2}
                          value={draft.kalimatPengantarTabel}
                          onChange={e =>
                            handlePatch({
                              kalimatPengantarTabel: e.target.value
                            })
                          }
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={handleSyncEligibleFromSiswa}
                            className="px-2 py-1 text-[10.5px] font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded flex items-center gap-1 cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Samakan dr Identitas Atas</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleAddRow}
                            className="px-2 py-1 text-[10.5px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 rounded flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Tambah Baris</span>
                          </button>
                        </div>

                        {draft.eligibleRows.map((row, idx) => (
                          <div
                            key={row.id}
                            className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[10.5px] font-bold text-slate-700">
                                Baris Eligible #{idx + 1}
                              </span>
                              {draft.eligibleRows.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveRow(row.id)}
                                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                              <input
                                type="text"
                                value={row.nis}
                                onChange={e =>
                                  handleRowPatch(row.id, 'nis', e.target.value)
                                }
                                placeholder="NIS"
                                className="px-2 py-1 bg-white border border-slate-300 rounded text-[11px] font-mono"
                              />
                              <input
                                type="text"
                                value={row.nisn}
                                onChange={e =>
                                  handleRowPatch(row.id, 'nisn', e.target.value)
                                }
                                placeholder="NISN"
                                className="col-span-1 sm:col-span-2 px-2 py-1 bg-white border border-slate-300 rounded text-[11px] font-mono"
                              />
                              <input
                                type="text"
                                value={row.nama}
                                onChange={e =>
                                  handleRowPatch(
                                    row.id,
                                    'nama',
                                    e.target.value.toUpperCase()
                                  )
                                }
                                placeholder="NAMA SISWA"
                                className="col-span-2 sm:col-span-3 px-2 py-1 bg-white border border-blue-300 rounded text-[11px] font-bold uppercase"
                              />
                              <input
                                type="text"
                                value={row.kelas}
                                onChange={e =>
                                  handleRowPatch(
                                    row.id,
                                    'kelas',
                                    e.target.value
                                  )
                                }
                                placeholder="KELAS"
                                className="px-2 py-1 bg-white border border-slate-300 rounded text-[11px]"
                              />
                              <input
                                type="text"
                                value={row.nilaiTotal}
                                onChange={e =>
                                  handleRowPatch(
                                    row.id,
                                    'nilaiTotal',
                                    e.target.value
                                  )
                                }
                                placeholder="NILAI TOTAL"
                                className="px-2 py-1 bg-white border border-slate-300 rounded text-[11px] font-mono"
                              />
                              <input
                                type="text"
                                value={row.peringkat}
                                onChange={e =>
                                  handleRowPatch(
                                    row.id,
                                    'peringkat',
                                    e.target.value
                                  )
                                }
                                placeholder="PERINGKAT"
                                className="px-2 py-1 bg-white border border-slate-300 rounded text-[11px] font-mono font-bold"
                              />
                              <input
                                type="text"
                                value={row.dari}
                                onChange={e =>
                                  handleRowPatch(row.id, 'dari', e.target.value)
                                }
                                placeholder="DARI (mis: 154 Siswa)"
                                className="col-span-2 sm:col-span-3 px-2 py-1 bg-white border border-slate-300 rounded text-[11px]"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* ELIGIBLE: Tujuan Pengajuan */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-bold text-[11px] uppercase tracking-wider text-slate-500">
                        4. Tujuan Pengajuan
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowKeperluanModal(true)}
                        className="px-2 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ListChecks className="w-3 h-3" />
                        <span>Pilih List Keperluan</span>
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={draft.kalimatPenutupAwal}
                      onChange={e =>
                        handlePatch({ kalimatPenutupAwal: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                    />
                    <textarea
                      rows={2}
                      value={draft.tujuanPengajuan}
                      onChange={e =>
                        handlePatch({ tujuanPengajuan: e.target.value })
                      }
                      placeholder="Persyaratan Pendaftaran Jalur Mandiri di Universitas Airlangga"
                      className="w-full px-2.5 py-1.5 border border-blue-300 bg-blue-50/30 rounded-md font-semibold"
                    />
                  </div>
                </>
              )}

              {/* Pejabat & Tanggal TTD (shared) */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="font-bold text-[11px] uppercase tracking-wider text-slate-500">
                  Penandatangan &amp; Tanggal Surat
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="sm:col-span-2">
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                      Nama Pejabat
                    </label>
                    <input
                      type="text"
                      value={draft.pejabatNama}
                      onChange={e =>
                        handlePatch({ pejabatNama: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                      NIP
                    </label>
                    <input
                      type="text"
                      value={draft.pejabatNip}
                      onChange={e =>
                        handlePatch({ pejabatNip: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                      Pangkat / Golongan
                    </label>
                    <input
                      type="text"
                      value={draft.pejabatPangkat}
                      onChange={e =>
                        handlePatch({ pejabatPangkat: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                      Kota
                    </label>
                    <input
                      type="text"
                      value={draft.kotaSurat}
                      onChange={e => handlePatch({ kotaSurat: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                      Teks Tanggal (Cetak)
                    </label>
                    <input
                      type="text"
                      value={draft.tanggalSuratText || ''}
                      onChange={e =>
                        handlePatch({
                          tanggalSuratText: e.target.value,
                          useCustomTanggalText: true
                        })
                      }
                      placeholder="22 Desember 2026"
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                      Jabatan di Blok TTD
                    </label>
                    <input
                      type="text"
                      value={draft.jabatanPenandatangan}
                      onChange={e =>
                        handlePatch({ jabatanPenandatangan: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[82vh] overflow-y-auto">
              {archive.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 space-y-2">
                  <Archive className="w-7 h-7 text-slate-300 mx-auto" />
                  <p>Belum ada arsip Surat Rekomendasi tersimpan.</p>
                </div>
              ) : (
                archive.map(item => {
                  const isLmb = item.mode === 'lomba';
                  return (
                    <div
                      key={item.id}
                      className="p-3 hover:bg-slate-50 space-y-1.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDraft({
                              ...createDefaultRecord(
                                profile,
                                item.mode || 'eligible',
                                false
                              ),
                              ...item
                            });
                            setSideTab('form');
                            showToast('Arsip dimuat ke editor.', 'info');
                          }}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded uppercase shrink-0 ${
                                isLmb
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-blue-100 text-blue-800'
                              }`}
                            >
                              {isLmb ? 'Lomba' : 'Eligible'}
                            </span>
                            <span className="font-bold text-slate-900 truncate">
                              {isLmb
                                ? item.lombaNamaEvent || '(Blanko Lomba)'
                                : item.siswaNama || '(Blanko Kosong)'}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-slate-500 font-mono truncate mt-0.5">
                            {isLmb
                              ? `${item.lombaRows?.length || 0} siswa · ${item.lombaAcara || '-'}`
                              : `Kelas ${item.siswaKelas || '-'} · NIS ${item.siswaNis || '-'} / NISN ${item.siswaNisn || '-'}`}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {item.tanggalSuratText || item.tanggalSurat}
                          </div>
                        </button>
                        {confirmDeleteId === item.id ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteArchive(item.id)}
                            className="px-2 py-1 text-[10px] font-bold bg-rose-600 text-white rounded cursor-pointer"
                          >
                            Hapus
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </aside>

        {/* RIGHT: OFFICIAL A4 PORTRAIT PRINT PREVIEW */}
        <section className="xl:col-span-7 print:col-span-12 suket-a4-print-wrap">
          <div className="bg-slate-200/75 print:bg-transparent p-3 sm:p-5 print:p-0 rounded-2xl overflow-x-auto">
            {(() => {
              const manyLombaRows =
                activeMode === 'lomba' && lombaRows.length >= 10;
              const gapPreset =
                spacingMode === 'rapat'
                  ? {
                      lineHeight: 1.22,
                      titleCls: 'mt-2 mb-2.5',
                      blockMt: 'mt-2.5',
                      rowPy: 'py-[1.5px]',
                      tableWrapCls: 'mt-2 mb-2.5',
                      cellPy: manyLombaRows ? 'py-[3px]' : 'py-1',
                      signMt: 'mt-3.5',
                      signH: 'h-14',
                      footerPt: 'pt-2'
                    }
                  : spacingMode === 'lega'
                    ? {
                        lineHeight: 1.42,
                        titleCls: 'mt-4 mb-4.5',
                        blockMt: 'mt-4.5',
                        rowPy: 'py-[3.5px]',
                        tableWrapCls: 'mt-4 mb-4.5',
                        cellPy: manyLombaRows ? 'py-1.5' : 'py-2',
                        signMt: 'mt-7',
                        signH: 'h-22',
                        footerPt: 'pt-3.5'
                      }
                    : {
                        lineHeight: 1.32,
                        titleCls: 'mt-3 mb-3.5',
                        blockMt: 'mt-3',
                        rowPy: 'py-[2.5px]',
                        tableWrapCls: 'mt-3 mb-3.5',
                        cellPy: manyLombaRows ? 'py-[4.5px]' : 'py-1.5',
                        signMt: 'mt-5',
                        signH: 'h-18',
                        footerPt: 'pt-2.5'
                      };

              return (
                <div
                  className="suket-a4-sheet bg-white text-black mx-auto shadow-lg flex flex-col justify-between"
                  style={{
                    fontFamily:
                      '"Bookman Old Style", "Times New Roman", Georgia, serif',
                    fontSize: `${fontSizePt}pt`,
                    lineHeight: gapPreset.lineHeight
                  }}
                >
                  <div>
                    {/* KOP SURAT DINAS RESMI (SIMETRIS) */}
                    <div className="pb-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="w-[68px] h-[78px] shrink-0 flex items-center justify-center">
                          <PemprovJatimLogo
                            customUrl={profile.pemprovLogoUrl}
                            className="w-[64px] h-[74px]"
                          />
                        </div>
                        {activeMode === 'lomba' ? (
                          <div className="flex-1 text-center text-black leading-[1.2]">
                            <div className="text-[12pt] tracking-wide uppercase font-normal">
                              PEMERINTAH PROVINSI {cleanProvinsi.toUpperCase()}
                            </div>
                            <div className="text-[12pt] tracking-wide uppercase font-normal">
                              DINAS PENDIDIKAN
                            </div>
                            <div className="text-[14pt] font-black tracking-wide uppercase mt-0.5">
                              SEKOLAH MENENGAH ATAS NEGERI 9
                            </div>
                            <div className="text-[13pt] font-black tracking-[0.14em] uppercase">
                              {cleanKota.toUpperCase()}
                            </div>
                            <div className="text-[8.4pt] mt-0.5">
                              Jalan Wijayakusuma No. 48 {cleanKota}, Telepon :{' '}
                              {cleanTelp}, Faksimili : {cleanFax}
                            </div>
                            <div className="text-[8.4pt]">
                              Laman : www.{cleanWebsite}, Surel : {cleanEmail}
                            </div>
                            <div className="text-[8.9pt] mt-0.5">
                              <span className="underline">{spacedKota}</span>{' '}
                              <span>{cleanKodePos},</span>{' '}
                              <span className="underline">
                                NPSN : {draft.npsn || '20532263'}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="flex-1 text-center text-black leading-[1.2]">
                            <div className="text-[12pt] tracking-wide uppercase font-normal">
                              PEMERINTAH PROVINSI {cleanProvinsi.toUpperCase()}
                            </div>
                            <div className="text-[12pt] tracking-wide uppercase font-normal">
                              DINAS PENDIDIKAN
                            </div>
                            <div className="text-[14.5pt] font-black tracking-wide uppercase mt-0.5">
                              {namaSekolahKop}
                            </div>
                            <div className="text-[8.5pt] mt-0.5">
                              {alamatKopLine}
                            </div>
                            <div className="text-[8.5pt]">
                              Telepon {cleanTelp} – Faksimili {cleanFax}
                            </div>
                            <div className="text-[8.5pt]">
                              Laman : {cleanWebsite}&nbsp;&nbsp;Surel :{' '}
                              {cleanEmail}, NPSN : {draft.npsn || '20532263'}
                            </div>
                          </div>
                        )}
                        <div className="w-[68px] shrink-0" aria-hidden="true" />
                      </div>
                      <div className="mt-2 border-b-[2.5px] border-black" />
                      <div className="mt-[2px] border-b border-black" />
                    </div>

                    {/* JUDUL & NOMOR SURAT */}
                    <div className={`text-center ${gapPreset.titleCls}`}>
                      <h2 className="text-[13.5pt] font-black underline tracking-wider uppercase leading-tight">
                        {draft.judulSurat ||
                          (activeMode === 'lomba'
                            ? 'SURAT REKOMENDASI SISWA'
                            : 'SURAT REKOMENDASI')}
                      </h2>
                      <p
                        className="font-bold mt-1"
                        style={{
                          fontSize: `${Math.max(9.5, fontSizePt - 0.5)}pt`
                        }}
                      >
                        {activeMode === 'lomba' ? 'Nomor Surat : ' : 'Nomor : '}
                        {draft.nomorKodeDepan ||
                          (activeMode === 'lomba' ? '400.3.8.6' : '400.3.8.1')}{' '}
                        / {renderField(draft.nomorUrut, 12, true)} /{' '}
                        {draft.nomorKodeSatuan || '101.8.1.9'} /{' '}
                        {draft.nomorTahun || '2026'}
                      </p>
                    </div>

                    {activeMode === 'lomba' ? (
                      /* ============== MODE KOLEKTIF LOMBA / KEGIATAN ============== */
                      <>
                        <p className="px-1">
                          {draft.lombaKalimatPengantar ||
                            'Yang bertanda tangan di bawah ini menerangkan :'}
                        </p>

                        {/* TABEL DAFTAR SISWA (5 KOLOM PRESISI) */}
                        <div className={gapPreset.tableWrapCls}>
                          <table
                            className="w-full table-fixed border-collapse border-[1.4px] border-black"
                            style={{
                              fontSize: `${Math.min(9.2, Math.max(7.6, fontSizePt - 1.3))}pt`,
                              lineHeight: 1.25
                            }}
                          >
                            <thead>
                              <tr className="bg-slate-50/80 print:bg-transparent text-center">
                                <th className="border border-black px-1 py-1.5 w-[6%] font-bold">
                                  No.
                                </th>
                                <th className="border border-black px-2 py-1.5 w-[44%] font-bold">
                                  Nama Siswa
                                </th>
                                <th className="border border-black px-1 py-1.5 w-[13%] font-bold whitespace-nowrap">
                                  NIS
                                </th>
                                <th className="border border-black px-1 py-1.5 w-[13%] font-bold whitespace-nowrap">
                                  Kelas
                                </th>
                                <th className="border border-black px-1.5 py-1.5 w-[24%] font-bold">
                                  Keterangan
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {lombaRows.map((row, idx) => (
                                <tr key={row.id}>
                                  <td
                                    className={`border border-black px-1 ${gapPreset.cellPy} text-center font-medium`}
                                  >
                                    {idx + 1}
                                  </td>
                                  <td
                                    className={`border border-black px-2 ${gapPreset.cellPy} text-left uppercase break-words font-medium`}
                                  >
                                    {row.namaSiswa ||
                                      (draft.showDotsWhenEmpty
                                        ? '...........................'
                                        : '')}
                                  </td>
                                  <td
                                    className={`border border-black px-1 ${gapPreset.cellPy} text-center whitespace-nowrap`}
                                  >
                                    {row.nis ||
                                      (draft.showDotsWhenEmpty ? '.....' : '')}
                                  </td>
                                  <td
                                    className={`border border-black px-1 ${gapPreset.cellPy} text-center whitespace-nowrap`}
                                  >
                                    {row.kelas ||
                                      (draft.showDotsWhenEmpty ? '.....' : '')}
                                  </td>
                                  <td
                                    className={`border border-black px-1.5 ${gapPreset.cellPy} text-center`}
                                  >
                                    {row.keterangan ||
                                      (draft.showDotsWhenEmpty ? '-' : '')}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {/* URAIAN KEGIATAN / LOMBA */}
                        <div className="px-1 space-y-1.5">
                          <p className="text-justify">
                            Untuk mengikuti kegiatan{' '}
                            <strong>
                              &ldquo;
                              {draft.lombaNamaEvent?.trim() ||
                                '........................................'}
                              &rdquo;
                            </strong>{' '}
                            yang akan dilaksanakan pada :
                          </p>
                          <table
                            className="w-full"
                            style={{ fontSize: `${fontSizePt}pt` }}
                          >
                            <tbody>
                              <tr>
                                <td
                                  className={`w-[140px] ${gapPreset.rowPy} pl-4 align-top`}
                                >
                                  Hari / Tanggal
                                </td>
                                <td
                                  className={`w-4 ${gapPreset.rowPy} align-top font-bold`}
                                >
                                  :
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  {renderField(draft.lombaHariTanggal, 34, true)}
                                </td>
                              </tr>
                              <tr>
                                <td
                                  className={`${gapPreset.rowPy} pl-4 align-top`}
                                >
                                  Waktu
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  :
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  {renderField(draft.lombaWaktu, 24, true)}
                                </td>
                              </tr>
                              <tr>
                                <td
                                  className={`${gapPreset.rowPy} pl-4 align-top`}
                                >
                                  Acara
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  :
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  {renderField(draft.lombaAcara, 26, true)}
                                </td>
                              </tr>
                              <tr>
                                <td
                                  className={`${gapPreset.rowPy} pl-4 align-top`}
                                >
                                  Tempat
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  :
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  {renderField(draft.lombaTempat, 28, true)}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                          <p className="pt-1 text-justify">
                            {draft.lombaKalimatPenutup ||
                              'Demikian surat rekomendasi ini dibuat untuk dipergunakan sebagaimana mestinya.'}
                          </p>
                        </div>
                      </>
                    ) : (
                      /* ============== MODE INDIVIDU ELIGIBLE / PTN ============== */
                      <>
                        {/* PEJABAT PENANDATANGAN */}
                        <div className="px-1">
                          <p className="mb-1">
                            Yang bertanda tangan di bawah ini :
                          </p>
                          <table
                            className="w-full"
                            style={{ fontSize: `${fontSizePt}pt` }}
                          >
                            <tbody>
                              <tr>
                                <td
                                  className={`w-[185px] ${gapPreset.rowPy} pl-4 align-top`}
                                >
                                  Nama
                                </td>
                                <td
                                  className={`w-4 ${gapPreset.rowPy} align-top font-bold`}
                                >
                                  :
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  {renderField(draft.pejabatNama, 26, true)}
                                </td>
                              </tr>
                              <tr>
                                <td
                                  className={`${gapPreset.rowPy} pl-4 align-top`}
                                >
                                  NIP
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  :
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  {renderField(draft.pejabatNip, 24, true)}
                                </td>
                              </tr>
                              <tr>
                                <td
                                  className={`${gapPreset.rowPy} pl-4 align-top`}
                                >
                                  Jabatan
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  :
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  {renderField(draft.pejabatJabatan, 26, true)}
                                </td>
                              </tr>
                              <tr>
                                <td
                                  className={`${gapPreset.rowPy} pl-4 align-top`}
                                >
                                  Instansi
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  :
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  {renderField(draft.pejabatInstansi, 26, true)}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        {/* IDENTITAS PESERTA DIDIK */}
                        <div className={`${gapPreset.blockMt} px-1`}>
                          <p className="mb-1">
                            Menerangkan bahwa yang tersebut di bawah ini :
                          </p>
                          <table
                            className="w-full"
                            style={{ fontSize: `${fontSizePt}pt` }}
                          >
                            <tbody>
                              <tr>
                                <td
                                  className={`w-[185px] ${gapPreset.rowPy} pl-4 align-top`}
                                >
                                  Nama
                                </td>
                                <td
                                  className={`w-4 ${gapPreset.rowPy} align-top font-bold`}
                                >
                                  :
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold uppercase`}
                                >
                                  {renderField(draft.siswaNama, 26, true)}
                                </td>
                              </tr>
                              <tr>
                                <td
                                  className={`${gapPreset.rowPy} pl-4 align-top`}
                                >
                                  No. Induk / NISN
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  :
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  {renderField(draft.siswaNis, 8, true)} /{' '}
                                  {renderField(draft.siswaNisn, 14, true)}
                                </td>
                              </tr>
                              <tr>
                                <td
                                  className={`${gapPreset.rowPy} pl-4 align-top`}
                                >
                                  Tempat / Tgl. Lahir
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  :
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  {renderField(draft.siswaTempatLahir, 16, true)}{' '}
                                  /{' '}
                                  {renderField(
                                    draft.siswaTanggalLahir,
                                    14,
                                    true
                                  )}
                                </td>
                              </tr>
                              <tr>
                                <td
                                  className={`${gapPreset.rowPy} pl-4 align-top`}
                                >
                                  Kelas / Program
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  :
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  {renderField(draft.siswaKelas, 8, true)} /{' '}
                                  {renderField(draft.siswaProgram, 20, true)}
                                </td>
                              </tr>
                              <tr>
                                <td
                                  className={`${gapPreset.rowPy} pl-4 align-top`}
                                >
                                  Alamat
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  :
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold uppercase`}
                                >
                                  {renderField(draft.siswaAlamat, 28, true)}
                                </td>
                              </tr>
                              <tr>
                                <td
                                  className={`${gapPreset.rowPy} pl-4 align-top`}
                                >
                                  Nama Orang Tua / Wali
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  :
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold uppercase`}
                                >
                                  {renderField(draft.siswaNamaOrtu, 24, true)}
                                </td>
                              </tr>
                              <tr>
                                <td
                                  className={`${gapPreset.rowPy} pl-4 align-top`}
                                >
                                  Pekerjaan Orang Tua
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  :
                                </td>
                                <td
                                  className={`${gapPreset.rowPy} align-top font-bold`}
                                >
                                  {renderField(
                                    draft.siswaPekerjaanOrtu,
                                    20,
                                    true
                                  )}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        {/* PARAGRAF KETERANGAN AKTIF */}
                        <p className={`${gapPreset.blockMt} px-1 text-justify`}>
                          Benar-benar Peserta Didik Kelas{' '}
                          <strong>
                            {renderField(draft.siswaKelas, 6, true)}
                          </strong>{' '}
                          {draft.namaSekolahIsi || 'SMA Negeri 9 Surabaya'},
                          Tahun Pelajaran{' '}
                          <strong>
                            {draft.tahunPelajaran || '2026 – 2027'}
                          </strong>
                          , dan {draft.statusSiswaKalimat || 'masih aktif'}.{' '}
                          {draft.showEligibleTable
                            ? draft.kalimatPengantarTabel ||
                              'Dengan ini memberikan keterangan Peringkat Eligible sebagai berikut:'
                            : ''}
                        </p>

                        {/* TABEL PERINGKAT ELIGIBLE (7 KOLOM PRESISI) */}
                        {draft.showEligibleTable && (
                          <div className={gapPreset.tableWrapCls}>
                            <table
                              className="w-full table-fixed border-collapse border-[1.4px] border-black text-center"
                              style={{
                                fontSize: `${Math.min(8.5, Math.max(7.2, fontSizePt - 2.3))}pt`,
                                lineHeight: 1.25
                              }}
                            >
                              <thead>
                                <tr className="bg-slate-50/80 print:bg-transparent">
                                  <th className="border border-black px-1 py-2 w-[10%] font-bold whitespace-nowrap">
                                    NIS
                                  </th>
                                  <th className="border border-black px-1 py-2 w-[14.5%] font-bold whitespace-nowrap">
                                    NISN
                                  </th>
                                  <th className="border border-black px-1.5 py-2 w-[33.5%] font-bold">
                                    NAMA
                                  </th>
                                  <th className="border border-black px-1 py-2 w-[11%] font-bold whitespace-nowrap">
                                    KELAS
                                  </th>
                                  <th className="border border-black px-1 py-2 w-[11%] font-bold">
                                    NILAI TOTAL
                                  </th>
                                  <th className="border border-black px-1 py-2 w-[10%] font-bold">
                                    PERINGKAT
                                  </th>
                                  <th className="border border-black px-1 py-2 w-[10%] font-bold whitespace-nowrap">
                                    DARI
                                  </th>
                                </tr>
                              </thead>
                              <tbody>
                                {draft.eligibleRows.map(row => (
                                  <tr key={row.id}>
                                    <td
                                      className={`border border-black px-1 ${gapPreset.cellPy} font-medium whitespace-nowrap`}
                                    >
                                      {row.nis ||
                                        (draft.showDotsWhenEmpty ? '.....' : '')}
                                    </td>
                                    <td
                                      className={`border border-black px-1 ${gapPreset.cellPy} font-medium tracking-tight whitespace-nowrap`}
                                    >
                                      {row.nisn ||
                                        (draft.showDotsWhenEmpty
                                          ? '..........'
                                          : '')}
                                    </td>
                                    <td
                                      className={`border border-black px-1.5 ${gapPreset.cellPy} font-semibold uppercase break-words`}
                                    >
                                      {row.nama ||
                                        (draft.showDotsWhenEmpty
                                          ? '....................'
                                          : '')}
                                    </td>
                                    <td
                                      className={`border border-black px-1 ${gapPreset.cellPy} font-medium whitespace-nowrap`}
                                    >
                                      {row.kelas ||
                                        (draft.showDotsWhenEmpty ? '.....' : '')}
                                    </td>
                                    <td
                                      className={`border border-black px-1 ${gapPreset.cellPy} font-semibold whitespace-nowrap`}
                                    >
                                      {row.nilaiTotal ||
                                        (draft.showDotsWhenEmpty ? '.....' : '')}
                                    </td>
                                    <td
                                      className={`border border-black px-1 ${gapPreset.cellPy} font-bold whitespace-nowrap`}
                                    >
                                      {row.peringkat ||
                                        (draft.showDotsWhenEmpty ? '...' : '')}
                                    </td>
                                    <td
                                      className={`border border-black px-1 ${gapPreset.cellPy} font-medium whitespace-nowrap`}
                                    >
                                      {row.dari ||
                                        (draft.showDotsWhenEmpty ? '.....' : '')}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}

                        {/* PENUTUP */}
                        <p
                          className={`px-1 text-justify ${
                            draft.showEligibleTable ? '' : gapPreset.blockMt
                          }`}
                        >
                          {draft.kalimatPenutupAwal ||
                            'Demikian surat rekomendasi ini dibuat dengan sebenar-benarnya untuk dipergunakan sebagai'}{' '}
                          <strong>
                            &ldquo;
                            {draft.tujuanPengajuan?.trim() ||
                              '................................................'}
                            &rdquo;
                          </strong>
                          .
                        </p>
                      </>
                    )}

                    {/* BLOK TANDA TANGAN KANAN (RESMI DINAS) */}
                    <div className={`${gapPreset.signMt} flex justify-end px-1`}>
                      <div className="w-[46%] text-left relative">
                        <p className="leading-snug">
                          {draft.kotaSurat || cleanKota}, {displayTanggal}
                        </p>
                        <p className="leading-snug">
                          {draft.jabatanPenandatangan ||
                            `Kepala ${draft.namaSekolahIsi || 'SMA Negeri 9 Surabaya'}`}
                        </p>

                        <div
                          className={`${gapPreset.signH} relative flex items-center`}
                        >
                          {draft.useDigitalTtd && stempelSrc && (
                            <img
                              src={stempelSrc}
                              alt="Stempel Sekolah"
                              className="w-24 h-24 object-contain opacity-85 -ml-10 pointer-events-none select-none"
                            />
                          )}
                          {draft.useDigitalTtd && ttdSrc && (
                            <img
                              src={ttdSrc}
                              alt="TTD Kepala Sekolah"
                              className="h-20 object-contain absolute left-2 top-1 pointer-events-none select-none"
                            />
                          )}
                        </div>

                        <p className="font-bold underline leading-tight">
                          {draft.pejabatNama || 'TRI KURNIAWATI, M.Pd.'}
                        </p>
                        <p className="font-semibold leading-tight">
                          {draft.pejabatPangkat || 'Pembina Utama Muda (IV/c)'}
                        </p>
                        <p className="font-bold leading-tight">
                          NIP. {draft.pejabatNip || '197203251997032003'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* FOOTER RAPI */}
                  <div
                    className={`${gapPreset.footerPt} border-t border-slate-300 text-center font-bold`}
                    style={{ fontSize: '8.8pt' }}
                  >
                    {activeMode === 'lomba'
                      ? `Laman : www.${cleanWebsite},   Surel : ${cleanEmail}`
                      : `Website : www.${cleanWebsite}   E-mail : ${cleanEmail}`}
                  </div>
                </div>
              );
            })()}
          </div>
        </section>
      </div>

      <KodeKlasifikasiModal
        isOpen={showKodeModal}
        onClose={() => setShowKodeModal(false)}
        currentKode={draft.nomorKodeDepan}
        onSelect={(kode, uraian) => {
          handlePatch({ nomorKodeDepan: kode });
          showToast(`Kode ${kode} (${uraian}) diterapkan.`);
        }}
      />

      <KeperluanSuratModal
        isOpen={showKeperluanModal}
        onClose={() => setShowKeperluanModal(false)}
        currentText={draft.tujuanPengajuan}
        onSelect={text => {
          handlePatch({ tujuanPengajuan: text });
          showToast('Tujuan pengajuan berhasil dipilih.');
        }}
      />
    </div>
  );
};
