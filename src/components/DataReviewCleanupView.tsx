import React, { useMemo, useState } from 'react';
import {
  SearchCheck,
  Trash2,
  RotateCcw,
  AlertTriangle,
  Copy,
  FileWarning,
  FlaskConical,
  Search,
  Eye,
  X,
  CheckCircle2,
  ShieldCheck,
  Layers,
  CheckSquare,
  Square
} from 'lucide-react';
import {
  getStoredSuratMasuk,
  saveStoredSuratMasuk,
  getStoredSuratKeluar,
  saveStoredSuratKeluar,
  getStoredSiswa,
  saveStoredSiswa,
  getStoredGuru,
  saveStoredGuru,
  getStoredTendik,
  saveStoredTendik,
  getStoredPanitiaPengawas,
  saveStoredPanitiaPengawas,
  getStoredSkpRecords,
  saveStoredSkpRecords,
  getStoredCutiRecords,
  saveStoredCutiRecords,
  getStoredSkRecords,
  saveStoredSkRecords,
  getStoredKontrakKerjaRecords,
  saveStoredKontrakKerjaRecords,
  getStoredKalenderTerpadu,
  saveStoredKalenderTerpadu,
  getStoredSuketPipRecords,
  saveStoredSuketPipRecords,
  getStoredSuratRekomendasiRecords,
  saveStoredSuratRekomendasiRecords,
  getStoredSuratPerjanjianRecords,
  saveStoredSuratPerjanjianRecords,
  getStoredAuditLogs,
  saveStoredAuditLogs,
  getStoredBackupHistory,
  saveStoredBackupHistory,
  appendAuditLog
} from '../services/storageService';
import {
  repositorySyncEngine,
  type RepositorySyncStatus
} from '../services/repositorySyncService';

interface DataReviewCleanupViewProps {
  repoStatus: RepositorySyncStatus;
  onDataChanged: () => void;
}

type ReviewModuleId =
  | 'surat_masuk'
  | 'surat_keluar'
  | 'siswa'
  | 'guru'
  | 'tendik'
  | 'panitia_pengawas'
  | 'skp_records'
  | 'cuti_records'
  | 'sk_records'
  | 'kontrak_kerja_records'
  | 'kalender_terpadu'
  | 'suket_pip_records'
  | 'surat_rekomendasi_records'
  | 'surat_perjanjian_records'
  | 'audit_logs'
  | 'backup_history';

type IssueFilter = 'ALL' | 'FLAGGED' | 'DUPLICATE' | 'INCOMPLETE' | 'DUMMY';

interface ModuleAdapter {
  id: ReviewModuleId;
  label: string;
  tombstoneKey: string;
  read: () => any[];
  write: (items: any[]) => void;
  getId: (item: any, idx: number) => string;
  getTitle: (item: any) => string;
  getSubtitle: (item: any) => string;
  getDate: (item: any) => string;
  getDuplicateKey: (item: any) => string;
  getMissingFields: (item: any) => string[];
}

interface ReviewedRow {
  rowKey: string;
  id: string;
  title: string;
  subtitle: string;
  date: string;
  raw: any;
  isDuplicate: boolean;
  missingFields: string[];
  isDummy: boolean;
  flagged: boolean;
}

interface UndoSnapshot {
  moduleId: ReviewModuleId;
  moduleLabel: string;
  tombstoneKey: string;
  deletedCount: number;
  deletedIds: string[];
  previousItems: any[];
  deletedAt: string;
}

const UNDO_STORAGE_KEY = 'sip_tu_sman9_cleanup_undo_v1';

const DUMMY_REGEX = /\b(dummy|contoh|sample|lorem|ipsum|testing|coba-coba|uji coba|xxx+|placeholder)\b/i;

const readUndoSnapshot = (): UndoSnapshot | null => {
  try {
    const raw = window.localStorage.getItem(UNDO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UndoSnapshot;
    if (!parsed || !Array.isArray(parsed.previousItems)) return null;
    return parsed;
  } catch {
    return null;
  }
};

const writeUndoSnapshot = (snap: UndoSnapshot | null): void => {
  try {
    if (!snap) {
      window.localStorage.removeItem(UNDO_STORAGE_KEY);
    } else {
      window.localStorage.setItem(UNDO_STORAGE_KEY, JSON.stringify(snap));
    }
  } catch {
    // ignore storage quota errors
  }
};

const norm = (val: unknown): string => String(val || '').trim().toLowerCase().replace(/\s+/g, ' ');

const hasDummyText = (item: any): boolean => {
  if (!item || typeof item !== 'object') return false;
  const checkStr = [
    item.nama,
    item.name,
    item.perihal,
    item.pengirim,
    item.tujuan,
    item.judul,
    item.title,
    item.catatan,
    item.keterangan,
    item.detail,
    item.nomorSurat
  ]
    .filter(Boolean)
    .join(' ');
  return DUMMY_REGEX.test(checkStr);
};

const MODULE_ADAPTERS: ModuleAdapter[] = [
  {
    id: 'surat_masuk',
    label: 'Surat Masuk',
    tombstoneKey: 'surat_masuk',
    read: () => getStoredSuratMasuk(),
    write: items => saveStoredSuratMasuk(items),
    getId: (x, i) => String(x?.id || `sm_${i}`),
    getTitle: x => String(x?.perihal || x?.nomorSurat || '(Tanpa Perihal)'),
    getSubtitle: x => `${x?.nomorSurat || '-'} • Dari: ${x?.pengirim || '-'}`,
    getDate: x => String(x?.tanggalTerima || x?.tanggalSurat || '-'),
    getDuplicateKey: x => norm(x?.nomorSurat) ? `no:${norm(x?.nomorSurat)}` : `${norm(x?.perihal)}|${norm(x?.pengirim)}`,
    getMissingFields: x => [
      ...(!norm(x?.nomorSurat) ? ['Nomor Surat'] : []),
      ...(!norm(x?.perihal) ? ['Perihal'] : []),
      ...(!norm(x?.pengirim) ? ['Pengirim'] : [])
    ]
  },
  {
    id: 'surat_keluar',
    label: 'Surat Keluar',
    tombstoneKey: 'surat_keluar',
    read: () => getStoredSuratKeluar(),
    write: items => saveStoredSuratKeluar(items),
    getId: (x, i) => String(x?.id || `sk_${i}`),
    getTitle: x => String(x?.perihal || x?.nomorSurat || '(Tanpa Perihal)'),
    getSubtitle: x => `${x?.nomorSurat || '-'} • Tujuan: ${x?.tujuan || '-'}`,
    getDate: x => String(x?.tanggalSurat || '-'),
    getDuplicateKey: x => norm(x?.nomorSurat) ? `no:${norm(x?.nomorSurat)}` : `${norm(x?.perihal)}|${norm(x?.tujuan)}`,
    getMissingFields: x => [
      ...(!norm(x?.nomorSurat) ? ['Nomor Surat'] : []),
      ...(!norm(x?.perihal) ? ['Perihal'] : []),
      ...(!norm(x?.tujuan) ? ['Tujuan'] : [])
    ]
  },
  {
    id: 'siswa',
    label: 'Data Siswa',
    tombstoneKey: 'siswa',
    read: () => getStoredSiswa(),
    write: items => saveStoredSiswa(items),
    getId: (x, i) => String(x?.id || x?.nisn || x?.nis || `sw_${i}`),
    getTitle: x => String(x?.nama || '(Tanpa Nama)'),
    getSubtitle: x => `NISN: ${x?.nisn || '-'} • Kelas: ${x?.kelas || '-'}`,
    getDate: x => String(x?.updatedAt || x?.status || 'Aktif'),
    getDuplicateKey: x => norm(x?.nisn) ? `nisn:${norm(x?.nisn)}` : norm(x?.nama) ? `nm:${norm(x?.nama)}|${norm(x?.kelas)}` : '',
    getMissingFields: x => [
      ...(!norm(x?.nama) ? ['Nama'] : []),
      ...(!norm(x?.nisn) && !norm(x?.nis) ? ['NISN/NIS'] : []),
      ...(!norm(x?.kelas) ? ['Kelas'] : [])
    ]
  },
  {
    id: 'guru',
    label: 'Data Guru',
    tombstoneKey: 'guru',
    read: () => getStoredGuru(),
    write: items => saveStoredGuru(items),
    getId: (x, i) => String(x?.id || x?.nip || `gr_${i}`),
    getTitle: x => String(x?.nama || '(Tanpa Nama)'),
    getSubtitle: x => `NIP: ${x?.nip || '-'} • ${x?.mataPelajaran || x?.jabatan || '-'}`,
    getDate: x => String(x?.statusKepegawaian || x?.status || 'Aktif'),
    getDuplicateKey: x => norm(x?.nip) && norm(x?.nip) !== '-' ? `nip:${norm(x?.nip)}` : `nm:${norm(x?.nama)}`,
    getMissingFields: x => [...(!norm(x?.nama) ? ['Nama'] : [])]
  },
  {
    id: 'tendik',
    label: 'Data Tendik',
    tombstoneKey: 'tendik',
    read: () => getStoredTendik(),
    write: items => saveStoredTendik(items),
    getId: (x, i) => String(x?.id || x?.nip || `td_${i}`),
    getTitle: x => String(x?.nama || '(Tanpa Nama)'),
    getSubtitle: x => `NIP: ${x?.nip || '-'} • ${x?.jabatan || '-'}`,
    getDate: x => String(x?.statusKepegawaian || x?.status || 'Aktif'),
    getDuplicateKey: x => norm(x?.nip) && norm(x?.nip) !== '-' ? `nip:${norm(x?.nip)}` : `nm:${norm(x?.nama)}`,
    getMissingFields: x => [...(!norm(x?.nama) ? ['Nama'] : [])]
  },
  {
    id: 'panitia_pengawas',
    label: 'Panitia & Pengawas',
    tombstoneKey: 'panitia_pengawas',
    read: () => getStoredPanitiaPengawas(),
    write: items => saveStoredPanitiaPengawas(items),
    getId: (x, i) => String(x?.id || `pn_${i}`),
    getTitle: x => String(x?.nama || '(Tanpa Nama)'),
    getSubtitle: x => `${x?.jabatanPanitia || x?.peran || '-'} • ${x?.nip || '-'}`,
    getDate: x => String(x?.ruang || '-'),
    getDuplicateKey: x => `${norm(x?.nama)}|${norm(x?.jabatanPanitia || x?.peran)}`,
    getMissingFields: x => [...(!norm(x?.nama) ? ['Nama'] : [])]
  },
  {
    id: 'skp_records',
    label: 'SKP Pegawai',
    tombstoneKey: 'skp_records',
    read: () => getStoredSkpRecords(),
    write: items => saveStoredSkpRecords(items),
    getId: (x, i) => String(x?.id || `skp_${i}`),
    getTitle: x => String(x?.pegawaiNama || x?.namaPegawai || x?.judul || '(Tanpa Nama)'),
    getSubtitle: x => `Tahun ${x?.tahun || '-'} • ${x?.nip || x?.pegawaiNip || '-'}`,
    getDate: x => String(x?.updatedAt || x?.tahun || '-'),
    getDuplicateKey: x => `${norm(x?.pegawaiNip || x?.pegawaiNama)}|${norm(x?.tahun)}|${norm(x?.periode)}`,
    getMissingFields: x => [...(!norm(x?.pegawaiNama || x?.namaPegawai) ? ['Nama Pegawai'] : [])]
  },
  {
    id: 'cuti_records',
    label: 'Data Cuti Pegawai',
    tombstoneKey: 'cuti_sk_records',
    read: () => getStoredCutiRecords(),
    write: items => saveStoredCutiRecords(items),
    getId: (x, i) => String(x?.id || `ct_${i}`),
    getTitle: x => String(x?.namaPegawai || x?.pegawaiNama || '(Tanpa Nama)'),
    getSubtitle: x => `${x?.jenisCuti || 'Cuti'} • ${x?.tanggalMulai || '-'} s.d. ${x?.tanggalSelesai || '-'}`,
    getDate: x => String(x?.tanggalMulai || '-'),
    getDuplicateKey: x => `${norm(x?.namaPegawai || x?.pegawaiNama)}|${norm(x?.tanggalMulai)}`,
    getMissingFields: x => [...(!norm(x?.namaPegawai || x?.pegawaiNama) ? ['Nama Pegawai'] : [])]
  },
  {
    id: 'sk_records',
    label: 'SK Keputusan',
    tombstoneKey: 'cuti_sk_records',
    read: () => getStoredSkRecords(),
    write: items => saveStoredSkRecords(items),
    getId: (x, i) => String(x?.id || `skk_${i}`),
    getTitle: x => String(x?.tentang || x?.judul || x?.nomorSk || '(Tanpa Judul)'),
    getSubtitle: x => `No: ${x?.nomorSk || '-'}`,
    getDate: x => String(x?.tanggalSk || x?.tanggalDitetapkan || '-'),
    getDuplicateKey: x => norm(x?.nomorSk) ? `sk:${norm(x?.nomorSk)}` : norm(x?.tentang),
    getMissingFields: x => [...(!norm(x?.nomorSk) ? ['Nomor SK'] : [])]
  },
  {
    id: 'kontrak_kerja_records',
    label: 'Kontrak Kerja',
    tombstoneKey: 'kontrak_kerja_records',
    read: () => getStoredKontrakKerjaRecords(),
    write: items => saveStoredKontrakKerjaRecords(items),
    getId: (x, i) => String(x?.id || `kk_${i}`),
    getTitle: x => String(x?.namaPegawai || x?.nama || '(Tanpa Nama)'),
    getSubtitle: x => `${x?.nomorKontrak || '-'} • ${x?.jabatan || '-'}`,
    getDate: x => String(x?.tanggalMulai || '-'),
    getDuplicateKey: x => norm(x?.nomorKontrak) ? `kk:${norm(x?.nomorKontrak)}` : `${norm(x?.namaPegawai || x?.nama)}|${norm(x?.tanggalMulai)}`,
    getMissingFields: x => [...(!norm(x?.namaPegawai || x?.nama) ? ['Nama'] : [])]
  },
  {
    id: 'kalender_terpadu',
    label: 'Kalender Kegiatan',
    tombstoneKey: 'kalender_terpadu',
    read: () => getStoredKalenderTerpadu()?.items || [],
    write: items => {
      const current = getStoredKalenderTerpadu();
      saveStoredKalenderTerpadu({
        ...current,
        items,
        updatedAt: new Date().toISOString()
      });
    },
    getId: (x, i) => String(x?.id || `kal_${i}`),
    getTitle: x => String(x?.judul || x?.namaKegiatan || '(Tanpa Judul)'),
    getSubtitle: x => `${x?.bidang || '-'} • ${x?.tanggalMulai || '-'}`,
    getDate: x => String(x?.tanggalMulai || '-'),
    getDuplicateKey: x => `${norm(x?.judul || x?.namaKegiatan)}|${norm(x?.tanggalMulai)}`,
    getMissingFields: x => [
      ...(!norm(x?.judul || x?.namaKegiatan) ? ['Judul Kegiatan'] : []),
      ...(!norm(x?.tanggalMulai) ? ['Tanggal'] : [])
    ]
  },
  {
    id: 'suket_pip_records',
    label: 'Suket PIP',
    tombstoneKey: 'suket_pip_records',
    read: () => getStoredSuketPipRecords(),
    write: items => saveStoredSuketPipRecords(items),
    getId: (x, i) => String(x?.id || `pip_${i}`),
    getTitle: x => String(x?.namaSiswa || x?.nama || '(Tanpa Nama)'),
    getSubtitle: x => `No: ${x?.nomorSurat || '-'}`,
    getDate: x => String(x?.tanggalSurat || '-'),
    getDuplicateKey: x => `${norm(x?.nomorSurat)}|${norm(x?.namaSiswa || x?.nama)}`,
    getMissingFields: x => [...(!norm(x?.namaSiswa || x?.nama) ? ['Nama Siswa'] : [])]
  },
  {
    id: 'surat_rekomendasi_records',
    label: 'Surat Rekomendasi',
    tombstoneKey: 'surat_rekomendasi_records',
    read: () => getStoredSuratRekomendasiRecords(),
    write: items => saveStoredSuratRekomendasiRecords(items),
    getId: (x, i) => String(x?.id || `rek_${i}`),
    getTitle: x => String(x?.namaSiswa || x?.nama || x?.perihal || '(Tanpa Nama)'),
    getSubtitle: x => `No: ${x?.nomorSurat || '-'}`,
    getDate: x => String(x?.tanggalSurat || '-'),
    getDuplicateKey: x => `${norm(x?.nomorSurat)}|${norm(x?.namaSiswa || x?.nama)}`,
    getMissingFields: x => [...(!norm(x?.nomorSurat) ? ['Nomor Surat'] : [])]
  },
  {
    id: 'surat_perjanjian_records',
    label: 'Surat Perjanjian',
    tombstoneKey: 'surat_perjanjian_records',
    read: () => getStoredSuratPerjanjianRecords(),
    write: items => saveStoredSuratPerjanjianRecords(items),
    getId: (x, i) => String(x?.id || `prj_${i}`),
    getTitle: x => String(x?.namaSiswa || x?.pihakKedua || x?.perihal || '(Tanpa Nama)'),
    getSubtitle: x => `No: ${x?.nomorSurat || '-'}`,
    getDate: x => String(x?.tanggalSurat || '-'),
    getDuplicateKey: x => `${norm(x?.nomorSurat)}|${norm(x?.namaSiswa || x?.pihakKedua)}`,
    getMissingFields: x => [...(!norm(x?.nomorSurat) ? ['Nomor Surat'] : [])]
  },
  {
    id: 'audit_logs',
    label: 'Log Aktivitas',
    tombstoneKey: 'audit_logs',
    read: () => getStoredAuditLogs(),
    write: items => saveStoredAuditLogs(items),
    getId: (x, i) => String(x?.id || `log_${i}`),
    getTitle: x => String(x?.action || 'AKTIVITAS'),
    getSubtitle: x => String(x?.detail || '-'),
    getDate: x => String(x?.timestamp || '-'),
    getDuplicateKey: () => '',
    getMissingFields: () => []
  },
  {
    id: 'backup_history',
    label: 'Riwayat Cadangan',
    tombstoneKey: 'backup_history',
    read: () => getStoredBackupHistory(),
    write: items => saveStoredBackupHistory(items),
    getId: (x, i) => String(x?.id || `bk_${i}`),
    getTitle: x => String(x?.label || x?.targetEmail || x?.note || 'Cadangan'),
    getSubtitle: x => String(x?.status || x?.method || '-'),
    getDate: x => String(x?.timestamp || '-'),
    getDuplicateKey: () => '',
    getMissingFields: () => []
  }
];

export const DataReviewCleanupView: React.FC<DataReviewCleanupViewProps> = ({
  repoStatus,
  onDataChanged
}) => {
  const [selectedModuleId, setSelectedModuleId] = useState<ReviewModuleId>('surat_masuk');
  const [searchQuery, setSearchQuery] = useState('');
  const [issueFilter, setIssueFilter] = useState<IssueFilter>('ALL');
  const [selectedRowKeys, setSelectedRowKeys] = useState<Set<string>>(new Set());
  const [previewRow, setPreviewRow] = useState<ReviewedRow | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [rev, setRev] = useState(0);
  const [undoSnap, setUndoSnap] = useState<UndoSnapshot | null>(() => readUndoSnapshot());
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  const adapter = useMemo(
    () => MODULE_ADAPTERS.find(m => m.id === selectedModuleId) || MODULE_ADAPTERS[0],
    [selectedModuleId]
  );

  // Module counts for quick overview pills
  const moduleSummary = useMemo(
    () =>
      MODULE_ADAPTERS.map(m => ({
        id: m.id,
        label: m.label,
        count: m.read().length
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rev, repoStatus.lastChecksum]
  );

  // Build reviewed rows with automatic duplicate / incomplete / dummy detection
  const reviewedRows = useMemo<ReviewedRow[]>(() => {
    const rawItems = adapter.read();
    const dupCounts = new Map<string, number>();
    rawItems.forEach(item => {
      const k = adapter.getDuplicateKey(item);
      if (k) dupCounts.set(k, (dupCounts.get(k) || 0) + 1);
    });

    return rawItems.map((raw, idx) => {
      const id = adapter.getId(raw, idx);
      const dKey = adapter.getDuplicateKey(raw);
      const isDuplicate = Boolean(dKey && (dupCounts.get(dKey) || 0) > 1);
      const missingFields = adapter.getMissingFields(raw);
      const isDummy = hasDummyText(raw);
      return {
        rowKey: `${adapter.id}:${idx}:${id}`,
        id,
        title: adapter.getTitle(raw),
        subtitle: adapter.getSubtitle(raw),
        date: adapter.getDate(raw),
        raw,
        isDuplicate,
        missingFields,
        isDummy,
        flagged: isDuplicate || missingFields.length > 0 || isDummy
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adapter, rev, repoStatus.lastChecksum]);

  const stats = useMemo(() => {
    let dup = 0;
    let inc = 0;
    let dum = 0;
    let flg = 0;
    reviewedRows.forEach(r => {
      if (r.isDuplicate) dup += 1;
      if (r.missingFields.length > 0) inc += 1;
      if (r.isDummy) dum += 1;
      if (r.flagged) flg += 1;
    });
    return { total: reviewedRows.length, dup, inc, dum, flg };
  }, [reviewedRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reviewedRows.filter(r => {
      if (issueFilter === 'FLAGGED' && !r.flagged) return false;
      if (issueFilter === 'DUPLICATE' && !r.isDuplicate) return false;
      if (issueFilter === 'INCOMPLETE' && r.missingFields.length === 0) return false;
      if (issueFilter === 'DUMMY' && !r.isDummy) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.subtitle.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        r.date.toLowerCase().includes(q)
      );
    });
  }, [reviewedRows, searchQuery, issueFilter]);

  const handleSwitchModule = (id: ReviewModuleId) => {
    setSelectedModuleId(id);
    setSelectedRowKeys(new Set());
    setPreviewRow(null);
    setIssueFilter('ALL');
    setSearchQuery('');
    setFeedback(null);
  };

  const toggleRow = (rowKey: string) => {
    setSelectedRowKeys(prev => {
      const next = new Set(prev);
      if (next.has(rowKey)) next.delete(rowKey);
      else next.add(rowKey);
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedRowKeys(new Set(filteredRows.map(r => r.rowKey)));
  };

  const selectAllFlagged = () => {
    setSelectedRowKeys(new Set(reviewedRows.filter(r => r.flagged).map(r => r.rowKey)));
  };

  const clearSelection = () => setSelectedRowKeys(new Set());

  const handleConfirmDelete = () => {
    if (selectedRowKeys.size === 0) {
      setConfirmOpen(false);
      return;
    }

    const previousItems = adapter.read();
    const rowIndexToDelete = new Set<number>();
    const deletedIds: string[] = [];

    reviewedRows.forEach((row, idx) => {
      if (selectedRowKeys.has(row.rowKey)) {
        rowIndexToDelete.add(idx);
        deletedIds.push(row.id);
      }
    });

    const remainingItems = previousItems.filter((_, idx) => !rowIndexToDelete.has(idx));

    // Save rollback snapshot right before deletion so operator can undo with 1 click
    const snap: UndoSnapshot = {
      moduleId: adapter.id,
      moduleLabel: adapter.label,
      tombstoneKey: adapter.tombstoneKey,
      deletedCount: deletedIds.length,
      deletedIds,
      previousItems,
      deletedAt: new Date().toISOString()
    };
    writeUndoSnapshot(snap);
    setUndoSnap(snap);

    adapter.write(remainingItems);
    appendAuditLog(
      'TINJAU_HAPUS_DATA',
      `Menghapus ${deletedIds.length} data yang tidak diperlukan dari modul ${adapter.label}.`
    );

    // Record explicit deletion tombstones so 3-way merge NEVER resurrects these items
    repositorySyncEngine.recordExplicitDeletion(adapter.tombstoneKey, deletedIds);

    setSelectedRowKeys(new Set());
    setPreviewRow(null);
    setConfirmOpen(false);
    setRev(v => v + 1);
    onDataChanged();
    setFeedback({
      text: `${deletedIds.length} data pada modul ${adapter.label} berhasil dihapus permanen dan tersimpan aman. Anda dapat memulihkannya lewat tombol Urungkan jika berubah pikiran.`
    });
  };

  const handleUndoLastDelete = () => {
    if (!undoSnap) return;
    const targetAdapter = MODULE_ADAPTERS.find(m => m.id === undoSnap.moduleId);
    if (!targetAdapter) return;

    targetAdapter.write(undoSnap.previousItems);
    repositorySyncEngine.clearTombstonesForIds(undoSnap.tombstoneKey, undoSnap.deletedIds);
    appendAuditLog(
      'PULIHKAN_DATA_HAPUS',
      `Memulihkan ${undoSnap.deletedCount} data yang sebelumnya dihapus pada modul ${undoSnap.moduleLabel}.`
    );

    writeUndoSnapshot(null);
    setUndoSnap(null);
    setSelectedModuleId(targetAdapter.id);
    setRev(v => v + 1);
    onDataChanged();
    setFeedback({
      text: `${undoSnap.deletedCount} data pada modul ${targetAdapter.label} berhasil dipulihkan kembali!`
    });
  };

  return (
    <div className="space-y-4 pb-8">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-sky-600 via-cyan-600 to-teal-600 text-white p-5 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
            <SearchCheck className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-lg md:text-xl font-bold tracking-tight">
              Tinjau &amp; Hapus Data Tidak Diperlukan
            </h1>
            <p className="text-xs text-sky-100 mt-1 max-w-2xl">
              Periksa data duplikat, belum lengkap, atau contoh/dummy sebelum menghapus. Setiap penghapusan otomatis menyimpan cadangan pemulihan (Urungkan) dan disinkronkan permanen tanpa muncul kembali.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="px-3 py-1.5 rounded-xl bg-white/15 border border-white/25 text-xs flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-200" />
            <span>Auto-Simpan: <strong>Tiap 2 Menit</strong></span>
          </div>
          {undoSnap && (
            <button
              type="button"
              onClick={handleUndoLastDelete}
              className="px-3.5 py-2 rounded-xl bg-amber-300 hover:bg-amber-200 text-slate-900 text-xs font-bold flex items-center gap-1.5 shadow cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Urungkan ({undoSnap.deletedCount} {undoSnap.moduleLabel})</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 border ${
            feedback.isError
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded hover:bg-black/5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Module Selector Grid */}
      <div className="rounded-2xl bg-white/90 border border-sky-200/80 p-4 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
          <Layers className="w-3.5 h-3.5 text-sky-600" />
          <span>Pilih Modul Data untuk Ditinjau</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {moduleSummary.map(m => {
            const active = m.id === selectedModuleId;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSwitchModule(m.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer border ${
                  active
                    ? 'bg-sky-600 text-white border-sky-700 shadow-sm'
                    : 'bg-sky-50/70 text-slate-700 border-sky-200 hover:bg-sky-100'
                }`}
              >
                <span>{m.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                    active ? 'bg-white/25 text-white' : 'bg-white text-sky-800'
                  }`}
                >
                  {m.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Strip + Issue Filter Controls */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => setIssueFilter('ALL')}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            issueFilter === 'ALL'
              ? 'bg-sky-600 text-white border-sky-700 shadow-sm'
              : 'bg-white/90 text-slate-800 border-sky-200 hover:bg-sky-50'
          }`}
        >
          <div className="text-[11px] font-medium opacity-85">Total Data</div>
          <div className="text-xl font-bold font-mono mt-0.5">{stats.total}</div>
        </button>
        <button
          type="button"
          onClick={() => setIssueFilter('FLAGGED')}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            issueFilter === 'FLAGGED'
              ? 'bg-amber-500 text-white border-amber-600 shadow-sm'
              : 'bg-amber-50/90 text-amber-900 border-amber-200 hover:bg-amber-100'
          }`}
        >
          <div className="text-[11px] font-semibold flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Perlu Ditinjau</span>
          </div>
          <div className="text-xl font-bold font-mono mt-0.5">{stats.flg}</div>
        </button>
        <button
          type="button"
          onClick={() => setIssueFilter('DUPLICATE')}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            issueFilter === 'DUPLICATE'
              ? 'bg-orange-500 text-white border-orange-600 shadow-sm'
              : 'bg-white/90 text-orange-800 border-orange-200 hover:bg-orange-50'
          }`}
        >
          <div className="text-[11px] font-semibold flex items-center gap-1">
            <Copy className="w-3.5 h-3.5" />
            <span>Duplikat</span>
          </div>
          <div className="text-xl font-bold font-mono mt-0.5">{stats.dup}</div>
        </button>
        <button
          type="button"
          onClick={() => setIssueFilter('INCOMPLETE')}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            issueFilter === 'INCOMPLETE'
              ? 'bg-rose-500 text-white border-rose-600 shadow-sm'
              : 'bg-white/90 text-rose-800 border-rose-200 hover:bg-rose-50'
          }`}
        >
          <div className="text-[11px] font-semibold flex items-center gap-1">
            <FileWarning className="w-3.5 h-3.5" />
            <span>Belum Lengkap</span>
          </div>
          <div className="text-xl font-bold font-mono mt-0.5">{stats.inc}</div>
        </button>
        <button
          type="button"
          onClick={() => setIssueFilter('DUMMY')}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            issueFilter === 'DUMMY'
              ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
              : 'bg-white/90 text-indigo-800 border-indigo-200 hover:bg-indigo-50'
          }`}
        >
          <div className="text-[11px] font-semibold flex items-center gap-1">
            <FlaskConical className="w-3.5 h-3.5" />
            <span>Dummy / Contoh</span>
          </div>
          <div className="text-xl font-bold font-mono mt-0.5">{stats.dum}</div>
        </button>
      </div>

      {/* Main Table & Preview Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 rounded-2xl bg-white/95 border border-sky-200/80 shadow-sm overflow-hidden flex flex-col">
          {/* Action Toolbar */}
          <div className="p-3.5 border-b border-sky-100 bg-sky-50/70 flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={`Cari di modul ${adapter.label}...`}
                className="w-full pl-9 pr-3 py-2 rounded-xl text-xs border border-sky-200 bg-white focus:outline-none focus:ring-2 focus:ring-sky-400"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {stats.flg > 0 && (
                <button
                  type="button"
                  onClick={selectAllFlagged}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-semibold cursor-pointer"
                >
                  Pilih Perlu Ditinjau ({stats.flg})
                </button>
              )}
              <button
                type="button"
                onClick={selectedRowKeys.size === filteredRows.length && filteredRows.length > 0 ? clearSelection : selectAllFiltered}
                className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-sky-100 border border-sky-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                {selectedRowKeys.size === filteredRows.length && filteredRows.length > 0
                  ? 'Batal Pilih'
                  : 'Pilih Semua'}
              </button>
              <button
                type="button"
                disabled={selectedRowKeys.size === 0}
                onClick={() => setConfirmOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Terpilih ({selectedRowKeys.size})</span>
              </button>
            </div>
          </div>

          {/* Rows */}
          <div className="max-h-[520px] overflow-y-auto divide-y divide-slate-100">
            {filteredRows.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Tidak ada data yang cocok dengan filter saat ini pada modul <strong>{adapter.label}</strong>.
              </div>
            ) : (
              filteredRows.map(row => {
                const checked = selectedRowKeys.has(row.rowKey);
                const isPreviewed = previewRow?.rowKey === row.rowKey;
                return (
                  <div
                    key={row.rowKey}
                    className={`px-3.5 py-2.5 flex items-center gap-3 transition-colors ${
                      checked
                        ? 'bg-rose-50/70'
                        : isPreviewed
                        ? 'bg-sky-50'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleRow(row.rowKey)}
                      className="text-slate-500 hover:text-rose-600 shrink-0 cursor-pointer"
                      aria-label={`Pilih ${row.title}`}
                    >
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-rose-600" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setPreviewRow(row)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-slate-900 truncate max-w-[320px]">
                          {row.title}
                        </span>
                        {row.isDuplicate && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-orange-100 text-orange-800">
                            Duplikat
                          </span>
                        )}
                        {row.missingFields.length > 0 && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800">
                            Kurang: {row.missingFields.join(', ')}
                          </span>
                        )}
                        {row.isDummy && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800">
                            Contoh/Dummy
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {row.subtitle}
                      </div>
                    </button>

                    <div className="hidden sm:block text-[11px] font-mono text-slate-400 shrink-0">
                      {row.date}
                    </div>

                    <button
                      type="button"
                      onClick={() => setPreviewRow(row)}
                      className="p-1.5 rounded-lg text-sky-700 hover:bg-sky-100 shrink-0 cursor-pointer"
                      title="Tinjau detail data"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Detail Preview Panel */}
        <div className="rounded-2xl bg-white/95 border border-sky-200/80 shadow-sm p-4 flex flex-col max-h-[580px]">
          <div className="flex items-center justify-between pb-2.5 border-b border-sky-100">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Rincian Data Terpilih
            </h2>
            {previewRow && (
              <button
                type="button"
                onClick={() => setPreviewRow(null)}
                className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {!previewRow ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-xs text-slate-500">
              <Eye className="w-8 h-8 text-sky-300 mb-2" />
              <p>Klik ikon mata atau salah satu baris data untuk meninjau seluruh isinya sebelum menghapus.</p>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto pt-3 space-y-2 text-xs">
              <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200">
                <div className="text-[10px] font-semibold uppercase text-sky-700">ID Rekaman</div>
                <div className="font-mono font-bold text-slate-900 break-all">{previewRow.id}</div>
              </div>
              {Object.entries(previewRow.raw || {})
                .filter(([, val]) => {
                  if (typeof val === 'string' && val.startsWith('data:') && val.length > 100) return false;
                  return val !== undefined && val !== null && val !== '';
                })
                .map(([key, val]) => (
                  <div key={key} className="border-b border-slate-100 pb-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      {key}
                    </div>
                    <div className="text-slate-800 break-words mt-0.5">
                      {typeof val === 'object' ? JSON.stringify(val) : String(val)}
                    </div>
                  </div>
                ))}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRowKeys(new Set([previewRow.rowKey]));
                    setConfirmOpen(true);
                  }}
                  className="w-full py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Data Ini</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* In-App Delete Confirmation Modal */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-rose-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Konfirmasi Hapus {selectedRowKeys.size} Data?
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Data yang dipilih pada modul <strong>{adapter.label}</strong> akan dihapus permanen dan tidak akan muncul kembali saat sinkronisasi. Cadangan pemulihan (Urungkan) tetap disimpan otomatis sebelum penghapusan.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Ya, Hapus Permanen</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
