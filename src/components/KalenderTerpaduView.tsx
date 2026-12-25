import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  KalenderBidangId,
  KalenderBrainstormingNote,
  KalenderKegiatanItem,
  KalenderPrioritasLevel,
  KalenderStatus,
  KalenderTerpaduBundle,
  SchoolProfile,
  User
} from '../types';
import {
  appendAuditLog,
  getStoredKalenderTerpadu,
  getStoredProgramKerjaTu,
  saveStoredKalenderTerpadu
} from '../services/storageService';
import {
  buildItemsByDateForYear,
  formatIsoDateLocal,
  formatTanggalIndoShort,
  getPriorityScore,
  hasTimeOverlap,
  inferBidangFromText,
  isActiveForConflict,
  KALENDER_BIDANG_LIST,
  KALENDER_BIDANG_MAP,
  KALENDER_BULAN_NAMES,
  KALENDER_HARI_NAMES,
  KALENDER_PRIORITAS_META,
  pad2,
  sortKegiatanByPriority,
  suggestPriorityFromScore
} from '../utils/kalenderTerpaduPresets';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit2,
  FileSpreadsheet,
  Filter,
  Lightbulb,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Users,
  X
} from 'lucide-react';

interface KalenderTerpaduViewProps {
  profile: SchoolProfile;
  currentUser: User;
}

type ViewMode = 'harian' | 'bulanan' | 'tahunan' | 'bentrok';

const STATUS_BADGE: Record<KalenderStatus, string> = {
  Terjadwal: 'bg-slate-100 text-slate-700 border-slate-200',
  Berjalan: 'bg-blue-50 text-blue-700 border-blue-200',
  Selesai: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Ditunda: 'bg-amber-50 text-amber-800 border-amber-200',
  Didelegasikan: 'bg-purple-50 text-purple-800 border-purple-200'
};

interface EventModalState {
  editingId: string | null;
  judul: string;
  bidang: KalenderBidangId;
  tanggalMulai: string;
  tanggalSelesai: string;
  jamMulai: string;
  jamSelesai: string;
  lokasi: string;
  penanggungJawab: string;
  pesertaUnsur: string;
  deskripsi: string;
  status: KalenderStatus;
  prioritas: KalenderPrioritasLevel;
  urgensiSkor: number;
  dampakSkor: number;
  isRecurringAnnual: boolean;
  error: string;
}

interface BrainstormModalState {
  tanggal: string;
  orderedIds: string[];
  topik: string;
  pesertaRapat: string;
  catatanDiskusi: string;
  keputusanAkhir: string;
  draftScores: Record<
    string,
    {
      urgensiSkor: number;
      dampakSkor: number;
      prioritas: KalenderPrioritasLevel;
      status: KalenderStatus;
      tanggalMulai: string;
      tanggalSelesai: string;
    }
  >;
}

export const KalenderTerpaduView: React.FC<KalenderTerpaduViewProps> = ({
  profile,
  currentUser
}) => {
  const today = useMemo(() => new Date(), []);
  const todayIso = formatIsoDateLocal(today.getFullYear(), today.getMonth(), today.getDate());

  const [bundle, setBundle] = useState<KalenderTerpaduBundle>(() => getStoredKalenderTerpadu());
  const [viewMode, setViewMode] = useState<ViewMode>('bulanan');
  const [selectedYear, setSelectedYear] = useState<number>(today.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(today.getMonth()); // 0..11
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [activeBidangs, setActiveBidangs] = useState<Set<KalenderBidangId>>(
    () => new Set(KALENDER_BIDANG_LIST.map(b => b.id))
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyConflicts, setOnlyConflicts] = useState<boolean>(false);
  const [eventModal, setEventModal] = useState<EventModalState | null>(null);
  const [brainstormModal, setBrainstormModal] = useState<BrainstormModalState | null>(null);
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<KalenderKegiatanItem | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(
    null
  );

  const showToast = (type: 'success' | 'info' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast(prev => (prev?.text === text ? null : prev));
    }, 3600);
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveStoredKalenderTerpadu(bundle);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [bundle]);

  const updateBundle = (updater: (prev: KalenderTerpaduBundle) => KalenderTerpaduBundle) => {
    setBundle(prev => ({
      ...updater(prev),
      updatedAt: new Date().toISOString()
    }));
  };

  const toggleBidang = (id: KalenderBidangId) => {
    setActiveBidangs(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        if (next.size > 1) next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const selectOnlyAllBidangs = () => {
    setActiveBidangs(new Set(KALENDER_BIDANG_LIST.map(b => b.id)));
  };

  // Filtered items matching search
  const searchedItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return bundle.items;
    return bundle.items.filter(it => {
      const bLabel = KALENDER_BIDANG_MAP[it.bidang]?.label || '';
      return (
        (it.judul || '').toLowerCase().includes(q) ||
        (it.penanggungJawab || '').toLowerCase().includes(q) ||
        (it.lokasi || '').toLowerCase().includes(q) ||
        (it.deskripsi || '').toLowerCase().includes(q) ||
        bLabel.toLowerCase().includes(q)
      );
    });
  }, [bundle.items, searchQuery]);

  // All dates -> items map for the selected year (using ALL bidangs for true cross-domain conflict detection)
  const fullItemsByDate = useMemo(
    () => buildItemsByDateForYear(searchedItems, selectedYear),
    [searchedItems, selectedYear]
  );

  // Filtered by selected bidang pills for visual display
  const itemsByDate = useMemo(
    () => buildItemsByDateForYear(searchedItems, selectedYear, activeBidangs),
    [searchedItems, selectedYear, activeBidangs]
  );

  // Conflict dates (>= 2 active items on the same day across ANY bidang)
  const conflictDatesMap = useMemo(() => {
    const conflicts = new Map<
      string,
      { items: KalenderKegiatanItem[]; hasTimeCollision: boolean; isCrossBidang: boolean }
    >();
    fullItemsByDate.forEach((dayItems, iso) => {
      const activeItems = dayItems.filter(isActiveForConflict);
      if (activeItems.length >= 2) {
        let hasTimeCollision = false;
        for (let i = 0; i < activeItems.length; i += 1) {
          for (let j = i + 1; j < activeItems.length; j += 1) {
            if (hasTimeOverlap(activeItems[i], activeItems[j])) {
              hasTimeCollision = true;
              break;
            }
          }
          if (hasTimeCollision) break;
        }
        const uniqueBidangs = new Set(activeItems.map(i => i.bidang));
        conflicts.set(iso, {
          items: sortKegiatanByPriority(activeItems, bundle.brainstormingLogs[iso]),
          hasTimeCollision,
          isCrossBidang: uniqueBidangs.size >= 2
        });
      }
    });
    return conflicts;
  }, [fullItemsByDate, bundle.brainstormingLogs]);

  // Bidang counts for selected year
  const bidangCounts = useMemo(() => {
    const counts: Record<KalenderBidangId, number> = {
      kepegawaian: 0,
      kurikulum: 0,
      kesiswaan: 0,
      kehumasan: 0,
      aset_sarpras: 0
    };
    const seen = new Set<string>();
    fullItemsByDate.forEach(list => {
      list.forEach(it => {
        if (!seen.has(it.id)) {
          seen.add(it.id);
          counts[it.bidang] += 1;
        }
      });
    });
    return counts;
  }, [fullItemsByDate]);

  const yearStats = useMemo(() => {
    const total = Object.values(bidangCounts).reduce((a, b) => a + b, 0);
    const conflictDays = conflictDatesMap.size;
    const resolvedDays = Array.from(conflictDatesMap.keys()).filter(
      iso => Boolean(bundle.brainstormingLogs[iso]?.keputusanAkhir?.trim())
    ).length;
    const busiest = KALENDER_BIDANG_LIST.reduce(
      (best, cur) => (bidangCounts[cur.id] > bidangCounts[best.id] ? cur : best),
      KALENDER_BIDANG_LIST[0]
    );
    return {
      total,
      conflictDays,
      resolvedDays,
      busiestLabel: bidangCounts[busiest.id] > 0 ? `${busiest.shortLabel} (${bidangCounts[busiest.id]})` : '-'
    };
  }, [bidangCounts, conflictDatesMap, bundle.brainstormingLogs]);

  // Keep selectedDate inside selectedYear when year switches
  const handleSelectYear = (yr: number) => {
    setSelectedYear(yr);
    const mmdd = selectedDate.slice(5) || '01-05';
    setSelectedDate(`${yr}-${mmdd}`);
  };

  const shiftDay = (deltaDays: number) => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + deltaDays);
    setSelectedYear(dt.getFullYear());
    setSelectedMonth(dt.getMonth());
    setSelectedDate(formatIsoDateLocal(dt.getFullYear(), dt.getMonth(), dt.getDate()));
  };

  const shiftMonth = (deltaMonths: number) => {
    const dt = new Date(selectedYear, selectedMonth + deltaMonths, 1);
    setSelectedYear(dt.getFullYear());
    setSelectedMonth(dt.getMonth());
  };

  const openAddModal = (defaultDate?: string) => {
    const iso = defaultDate || selectedDate || todayIso;
    setEventModal({
      editingId: null,
      judul: '',
      bidang: 'kepegawaian',
      tanggalMulai: iso,
      tanggalSelesai: iso,
      jamMulai: '08:00',
      jamSelesai: '11:00',
      lokasi: '',
      penanggungJawab: currentUser.name,
      pesertaUnsur: '',
      deskripsi: '',
      status: 'Terjadwal',
      prioritas: 'P2_TINGGI',
      urgensiSkor: 4,
      dampakSkor: 4,
      isRecurringAnnual: false,
      error: ''
    });
  };

  const openEditModal = (item: KalenderKegiatanItem) => {
    setEventModal({
      editingId: item.id,
      judul: item.judul,
      bidang: item.bidang,
      tanggalMulai: item.tanggalMulai,
      tanggalSelesai: item.tanggalSelesai || item.tanggalMulai,
      jamMulai: item.jamMulai || '',
      jamSelesai: item.jamSelesai || '',
      lokasi: item.lokasi || '',
      penanggungJawab: item.penanggungJawab,
      pesertaUnsur: item.pesertaUnsur || '',
      deskripsi: item.deskripsi || '',
      status: item.status,
      prioritas: item.prioritas,
      urgensiSkor: item.urgensiSkor,
      dampakSkor: item.dampakSkor,
      isRecurringAnnual: Boolean(item.isRecurringAnnual),
      error: ''
    });
  };

  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventModal) return;
    if (!eventModal.judul.trim()) {
      setEventModal(prev => (prev ? { ...prev, error: 'Judul kegiatan wajib diisi.' } : prev));
      return;
    }
    if (!eventModal.tanggalMulai) {
      setEventModal(prev => (prev ? { ...prev, error: 'Tanggal mulai wajib dipilih.' } : prev));
      return;
    }
    const endDate =
      eventModal.tanggalSelesai && eventModal.tanggalSelesai >= eventModal.tanggalMulai
        ? eventModal.tanggalSelesai
        : eventModal.tanggalMulai;
    const nowIso = new Date().toISOString();
    const record: KalenderKegiatanItem = {
      id: eventModal.editingId || `kal-${Date.now()}`,
      judul: eventModal.judul.trim(),
      bidang: eventModal.bidang,
      tanggalMulai: eventModal.tanggalMulai,
      tanggalSelesai: endDate,
      jamMulai: eventModal.jamMulai || undefined,
      jamSelesai: eventModal.jamSelesai || undefined,
      lokasi: eventModal.lokasi.trim() || undefined,
      penanggungJawab: eventModal.penanggungJawab.trim() || currentUser.name,
      pesertaUnsur: eventModal.pesertaUnsur.trim() || undefined,
      deskripsi: eventModal.deskripsi.trim() || undefined,
      status: eventModal.status,
      prioritas: eventModal.prioritas,
      urgensiSkor: eventModal.urgensiSkor,
      dampakSkor: eventModal.dampakSkor,
      isRecurringAnnual: eventModal.isRecurringAnnual,
      createdAt:
        eventModal.editingId
          ? bundle.items.find(i => i.id === eventModal.editingId)?.createdAt || nowIso
          : nowIso,
      updatedAt: nowIso
    };

    updateBundle(prev => ({
      ...prev,
      items: eventModal.editingId
        ? prev.items.map(it => (it.id === eventModal.editingId ? record : it))
        : [record, ...prev.items]
    }));

    const startYr = Number(record.tanggalMulai.slice(0, 4));
    const startMo = Number(record.tanggalMulai.slice(5, 7)) - 1;
    if (Number.isFinite(startYr)) setSelectedYear(startYr);
    if (Number.isFinite(startMo) && startMo >= 0 && startMo <= 11) setSelectedMonth(startMo);
    setSelectedDate(record.tanggalMulai);

    // Check immediate conflict to inform user
    const existingSameDay = (fullItemsByDate.get(record.tanggalMulai) || []).filter(
      it => it.id !== record.id && isActiveForConflict(it)
    );
    appendAuditLog(
      eventModal.editingId ? 'EDIT_KALENDER_TERPADU' : 'TAMBAH_KALENDER_TERPADU',
      `${eventModal.editingId ? 'Memperbarui' : 'Menambahkan'} kegiatan kalender (${KALENDER_BIDANG_MAP[record.bidang].label}): ${record.judul} (${record.tanggalMulai}).`
    );
    setEventModal(null);
    if (existingSameDay.length > 0 && record.status !== 'Ditunda') {
      showToast(
        'info',
        `Kegiatan tersimpan. Terdeteksi ${existingSameDay.length + 1} kegiatan bentrok pada ${formatTanggalIndoShort(record.tanggalMulai)} — klik "Brainstorming Prioritas" untuk menentukan urutan.`
      );
    } else {
      showToast('success', `Kegiatan "${record.judul}" berhasil disimpan ke Kalender Terpadu.`);
    }
  };

  const handleConfirmDeleteEvent = () => {
    if (!deleteConfirmItem) return;
    updateBundle(prev => ({
      ...prev,
      items: prev.items.filter(it => it.id !== deleteConfirmItem.id)
    }));
    appendAuditLog(
      'HAPUS_KALENDER_TERPADU',
      `Menghapus kegiatan kalender: ${deleteConfirmItem.judul}.`
    );
    showToast('info', `Kegiatan "${deleteConfirmItem.judul}" dihapus dari kalender.`);
    setDeleteConfirmItem(null);
  };

  const openBrainstormModal = (isoDate: string) => {
    const rawItems = (fullItemsByDate.get(isoDate) || []).slice();
    const existingNote = bundle.brainstormingLogs[isoDate];
    const sorted = sortKegiatanByPriority(rawItems, existingNote);
    const draftScores: BrainstormModalState['draftScores'] = {};
    sorted.forEach(it => {
      draftScores[it.id] = {
        urgensiSkor: it.urgensiSkor,
        dampakSkor: it.dampakSkor,
        prioritas: it.prioritas,
        status: it.status,
        tanggalMulai: it.tanggalMulai,
        tanggalSelesai: it.tanggalSelesai
      };
    });
    setBrainstormModal({
      tanggal: isoDate,
      orderedIds: sorted.map(i => i.id),
      topik:
        existingNote?.topik ||
        `Brainstorming Skala Prioritas Kegiatan — ${formatTanggalIndoShort(isoDate)}`,
      pesertaRapat: existingNote?.pesertaRapat || 'Kepala Sekolah, Koordinator TU & Para Waka',
      catatanDiskusi: existingNote?.catatanDiskusi || '',
      keputusanAkhir: existingNote?.keputusanAkhir || '',
      draftScores
    });
  };

  const moveBrainstormOrder = (idx: number, delta: -1 | 1) => {
    setBrainstormModal(prev => {
      if (!prev) return prev;
      const target = idx + delta;
      if (target < 0 || target >= prev.orderedIds.length) return prev;
      const next = [...prev.orderedIds];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return { ...prev, orderedIds: next };
    });
  };

  const sortBrainstormByScore = () => {
    setBrainstormModal(prev => {
      if (!prev) return prev;
      const next = [...prev.orderedIds].sort((aId, bId) => {
        const da = prev.draftScores[aId];
        const db = prev.draftScores[bId];
        const sa = getPriorityScore(da?.urgensiSkor || 1, da?.dampakSkor || 1);
        const sb = getPriorityScore(db?.urgensiSkor || 1, db?.dampakSkor || 1);
        return sb - sa;
      });
      return { ...prev, orderedIds: next };
    });
  };

  const handleSaveBrainstorm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!brainstormModal) return;
    const nowIso = new Date().toISOString();
    const topItemId = brainstormModal.orderedIds[0];
    const topItem = bundle.items.find(i => i.id === topItemId);

    const autoKeputusan =
      brainstormModal.keputusanAkhir.trim() ||
      (topItem
        ? `Didahulukan #1: "${topItem.judul}" (${KALENDER_BIDANG_MAP[topItem.bidang].shortLabel}).`
        : '');

    const note: KalenderBrainstormingNote = {
      id: `bs-${brainstormModal.tanggal}`,
      tanggal: brainstormModal.tanggal,
      topik: brainstormModal.topik.trim(),
      pesertaRapat: brainstormModal.pesertaRapat.trim(),
      catatanDiskusi: brainstormModal.catatanDiskusi.trim(),
      keputusanAkhir: autoKeputusan,
      peringkatKegiatanIds: brainstormModal.orderedIds,
      updatedAt: nowIso,
      updatedBy: currentUser.name
    };

    updateBundle(prev => ({
      ...prev,
      items: prev.items.map(it => {
        const draft = brainstormModal.draftScores[it.id];
        if (!draft) return it;
        const safeEnd =
          draft.tanggalSelesai && draft.tanggalSelesai >= draft.tanggalMulai
            ? draft.tanggalSelesai
            : draft.tanggalMulai;
        return {
          ...it,
          urgensiSkor: draft.urgensiSkor,
          dampakSkor: draft.dampakSkor,
          prioritas: draft.prioritas,
          status: draft.status,
          tanggalMulai: draft.tanggalMulai,
          tanggalSelesai: safeEnd,
          updatedAt: nowIso
        };
      }),
      brainstormingLogs: {
        ...prev.brainstormingLogs,
        [brainstormModal.tanggal]: note
      }
    }));

    appendAuditLog(
      'BRAINSTORMING_PRIORITAS_KALENDER',
      `Menyimpan keputusan brainstorming skala prioritas tanggal ${brainstormModal.tanggal}: ${autoKeputusan}`
    );
    showToast(
      'success',
      `Keputusan brainstorming prioritas tanggal ${formatTanggalIndoShort(brainstormModal.tanggal)} tersimpan.`
    );
    setBrainstormModal(null);
  };

  const handleImportFromProkerTu = () => {
    const proker = getStoredProgramKerjaTu();
    if (!proker || !proker.agendaTahunanList?.length) {
      showToast('info', 'Belum ada agenda Program Kerja TU yang dapat disinkronkan.');
      return;
    }
    const existingSources = new Set(bundle.items.map(i => i.sourceId).filter(Boolean));
    const imported: KalenderKegiatanItem[] = [];
    const nowIso = new Date().toISOString();

    proker.agendaTahunanList.forEach(ag => {
      const srcId = `proker-${proker.tahun}-${ag.id}`;
      if (existingSources.has(srcId)) return;
      const monthStr = pad2(Math.min(12, Math.max(1, ag.bulanIndex)));
      const dayNum = ag.id.startsWith('ag-harian-tupoksi-') ? 5 : 15;
      const iso = `${proker.tahun}-${monthStr}-${pad2(dayNum)}`;
      const bidang = inferBidangFromText(`${ag.bidangUrusan} ${ag.uraianKegiatan}`);
      imported.push({
        id: `kal-imp-${Date.now()}-${imported.length}`,
        sourceId: srcId,
        judul: ag.uraianKegiatan.slice(0, 120),
        bidang,
        tanggalMulai: iso,
        tanggalSelesai: iso,
        jamMulai: '08:00',
        jamSelesai: '11:00',
        lokasi: profile.namaSekolah,
        penanggungJawab: ag.penanggungJawab || 'Koordinator TU',
        deskripsi: `Disinkronkan dari Program Kerja TU ${proker.tahun} (${ag.bidangUrusan} · ${ag.mingguTanggal}). Output: ${ag.targetDokumen}`,
        status: ag.status === 'Terlaksana' ? 'Selesai' : ag.status === 'Proses' ? 'Berjalan' : 'Terjadwal',
        prioritas: ag.id.startsWith('ag-harian-tupoksi-') ? 'P4_RUTIN' : 'P3_SEDANG',
        urgensiSkor: ag.id.startsWith('ag-harian-tupoksi-') ? 2 : 3,
        dampakSkor: 3,
        isRecurringAnnual: true,
        createdAt: nowIso,
        updatedAt: nowIso
      });
    });

    if (imported.length === 0) {
      showToast('info', 'Semua agenda Program Kerja TU sudah ada di Kalender Terpadu.');
      return;
    }

    updateBundle(prev => ({ ...prev, items: [...imported, ...prev.items] }));
    appendAuditLog(
      'SINKRON_PROKER_KE_KALENDER',
      `Mengimpor ${imported.length} agenda Program Kerja TU ${proker.tahun} ke Kalender Kegiatan Terpadu.`
    );
    showToast(
      'success',
      `${imported.length} kegiatan dari Program Kerja TU ${proker.tahun} berhasil masuk ke Kalender Terpadu.`
    );
  };

  const handleExportExcel = () => {
    const rows: Record<string, string | number>[] = [];
    bundle.items
      .slice()
      .sort((a, b) => a.tanggalMulai.localeCompare(b.tanggalMulai))
      .forEach((it, idx) => {
        rows.push({
          No: idx + 1,
          Bidang: KALENDER_BIDANG_MAP[it.bidang]?.label || it.bidang,
          'Judul Kegiatan': it.judul,
          'Tanggal Mulai': it.tanggalMulai,
          'Tanggal Selesai': it.tanggalSelesai,
          Waktu: it.jamMulai ? `${it.jamMulai} - ${it.jamSelesai || ''}` : 'Seharian',
          Lokasi: it.lokasi || '-',
          'Penanggung Jawab': it.penanggungJawab,
          Prioritas: KALENDER_PRIORITAS_META[it.prioritas]?.shortLabel || it.prioritas,
          'Urgensi (1-5)': it.urgensiSkor,
          'Dampak (1-5)': it.dampakSkor,
          'Skor (U×D)': getPriorityScore(it.urgensiSkor, it.dampakSkor),
          Status: it.status,
          'Berulang Tahunan': it.isRecurringAnnual ? 'Ya' : 'Tidak'
        });
      });

    const conflictRows = Array.from(conflictDatesMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([iso, info], idx) => {
        const note = bundle.brainstormingLogs[iso];
        return {
          No: idx + 1,
          Tanggal: iso,
          'Jumlah Kegiatan Bentrok': info.items.length,
          'Lintas Bidang': info.isCrossBidang ? 'Ya' : 'Tidak',
          'Bentrok Jam': info.hasTimeCollision ? 'Ya' : 'Tidak',
          'Daftar Kegiatan': info.items
            .map((it, i) => `${i + 1}. [${KALENDER_BIDANG_MAP[it.bidang].shortLabel}] ${it.judul}`)
            .join(' | '),
          'Keputusan Brainstorming': note?.keputusanAkhir || 'Belum Diputuskan'
        };
      });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), `Kalender_${selectedYear}`);
    if (conflictRows.length > 0) {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(conflictRows),
        `Bentrok_Prioritas_${selectedYear}`
      );
    }
    XLSX.writeFile(wb, `Kalender_Kegiatan_Terpadu_${selectedYear}.xlsx`);
    showToast('success', `Kalender Kegiatan Terpadu ${selectedYear} berhasil diekspor ke Excel.`);
  };

  // Monthly calendar cells (Monday-first grid)
  const monthCells = useMemo(() => {
    const firstDay = new Date(selectedYear, selectedMonth, 1);
    const startWeekday = (firstDay.getDay() + 6) % 7; // Mon=0..Sun=6
    const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
    const cells: { iso: string; day: number; inMonth: boolean }[] = [];

    for (let i = startWeekday - 1; i >= 0; i -= 1) {
      const dt = new Date(selectedYear, selectedMonth, -i);
      cells.push({
        iso: formatIsoDateLocal(dt.getFullYear(), dt.getMonth(), dt.getDate()),
        day: dt.getDate(),
        inMonth: false
      });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({
        iso: formatIsoDateLocal(selectedYear, selectedMonth, d),
        day: d,
        inMonth: true
      });
    }
    while (cells.length % 7 !== 0) {
      const nextIdx = cells.length - startWeekday - daysInMonth + 1;
      const dt = new Date(selectedYear, selectedMonth + 1, nextIdx);
      cells.push({
        iso: formatIsoDateLocal(dt.getFullYear(), dt.getMonth(), dt.getDate()),
        day: dt.getDate(),
        inMonth: false
      });
    }
    return cells;
  }, [selectedYear, selectedMonth]);

  // Selected day detail items
  const selectedDayItems = useMemo(() => {
    const raw = itemsByDate.get(selectedDate) || [];
    return sortKegiatanByPriority(raw, bundle.brainstormingLogs[selectedDate]);
  }, [itemsByDate, selectedDate, bundle.brainstormingLogs]);

  const selectedDayConflict = conflictDatesMap.get(selectedDate);
  const selectedDayNote = bundle.brainstormingLogs[selectedDate];

  // Conflict warning inside Add/Edit modal
  const modalConflicts = useMemo(() => {
    if (!eventModal?.tanggalMulai) return [];
    return bundle.items.filter(it => {
      if (it.id === eventModal.editingId || !isActiveForConflict(it)) return false;
      const endA =
        eventModal.tanggalSelesai && eventModal.tanggalSelesai >= eventModal.tanggalMulai
          ? eventModal.tanggalSelesai
          : eventModal.tanggalMulai;
      const endB = it.tanggalSelesai || it.tanggalMulai;
      return eventModal.tanggalMulai <= endB && it.tanggalMulai <= endA;
    });
  }, [eventModal, bundle.items]);

  const yearOptions = useMemo(() => {
    const base = today.getFullYear();
    const set = new Set<number>([base - 1, base, base + 1, base + 2, selectedYear]);
    return Array.from(set).sort((a, b) => a - b);
  }, [today, selectedYear]);

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-xs font-semibold flex items-center justify-between gap-3 ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : toast.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-current opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Header & Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Agenda Terpadu Lintas Bidang · {profile.namaSekolah}
            </p>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5 flex items-center gap-2">
              <CalendarDays className="w-5 h-5 text-blue-600 shrink-0" />
              <span>Kalender Kegiatan Terpadu {selectedYear}</span>
            </h1>
            <p className="text-xs text-slate-600 mt-1">
              Menyatukan jadwal <strong>Kepegawaian</strong>, <strong>Kurikulum</strong>,{' '}
              <strong>Kesiswaan</strong>, <strong>Kehumasan</strong>, serta{' '}
              <strong>Aset &amp; Sarana Prasarana</strong> beserta deteksi bentrok &amp; brainstorming
              skala prioritas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={selectedYear}
              onChange={e => handleSelectYear(Number(e.target.value))}
              className="px-2.5 py-1.5 border border-blue-200 bg-blue-50 text-blue-900 rounded-lg text-xs font-bold cursor-pointer"
              aria-label="Pilih Tahun Kalender"
            >
              {yearOptions.map(yr => (
                <option key={yr} value={yr}>
                  Tahun {yr}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleImportFromProkerTu}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg cursor-pointer"
              title="Tarik agenda Program Kerja TU ke Kalender Terpadu"
            >
              <RefreshCw className="w-3.5 h-3.5 text-blue-600" />
              Tarik Proker TU
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-lg cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              Ekspor Excel
            </button>

            <button
              type="button"
              onClick={() => openAddModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-lg shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Kegiatan
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/60">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Total Kegiatan {selectedYear}
            </div>
            <div className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
              {yearStats.total}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setViewMode('bentrok')}
            className={`text-left border rounded-lg p-3 transition-colors cursor-pointer ${
              yearStats.conflictDays > 0
                ? 'border-amber-300 bg-amber-50 hover:bg-amber-100/70'
                : 'border-slate-200 bg-slate-50/60'
            }`}
          >
            <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-800 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              Hari Bentrok Kegiatan
            </div>
            <div className="text-xl font-extrabold text-amber-900 tabular-nums mt-0.5">
              {yearStats.conflictDays}{' '}
              <span className="text-xs font-semibold text-amber-700">hari</span>
            </div>
          </button>
          <div className="border border-emerald-200 rounded-lg p-3 bg-emerald-50/60">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800 flex items-center gap-1">
              <Lightbulb className="w-3.5 h-3.5 shrink-0" />
              Sudah Brainstorming
            </div>
            <div className="text-xl font-extrabold text-emerald-900 tabular-nums mt-0.5">
              {yearStats.resolvedDays} / {yearStats.conflictDays}
            </div>
          </div>
          <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/60">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Bidang Paling Padat
            </div>
            <div className="text-sm font-bold text-slate-900 mt-1.5 truncate">
              {yearStats.busiestLabel}
            </div>
          </div>
        </div>

        {/* View Mode Switcher + Bidang Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
          <div className="inline-flex p-1 bg-slate-100 rounded-lg border border-slate-200 text-xs font-semibold self-start flex-wrap">
            {(
              [
                { id: 'harian', label: 'Harian' },
                { id: 'bulanan', label: 'Bulanan' },
                { id: 'tahunan', label: 'Tahunan' },
                {
                  id: 'bentrok',
                  label: `Bentrok & Prioritas (${yearStats.conflictDays})`
                }
              ] as const
            ).map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === tab.id
                    ? tab.id === 'bentrok'
                      ? 'bg-amber-600 text-white shadow-2xs'
                      : 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Cari kegiatan, PJ, lokasi..."
                className="pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs w-48 sm:w-56 bg-slate-50/60"
              />
            </div>

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white cursor-pointer font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={onlyConflicts}
                onChange={e => setOnlyConflicts(e.target.checked)}
                className="rounded border-slate-300 text-amber-600"
              />
              <span>Sorot Bentrok</span>
            </label>
          </div>
        </div>

        {/* Bidang Pills */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
            <Filter className="w-3 h-3" />
            Bidang:
          </span>
          <button
            type="button"
            onClick={selectOnlyAllBidangs}
            className={`px-2.5 py-1 rounded-md border font-semibold cursor-pointer ${
              activeBidangs.size === KALENDER_BIDANG_LIST.length
                ? 'bg-slate-800 text-white border-slate-800'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Semua ({yearStats.total})
          </button>
          {KALENDER_BIDANG_LIST.map(b => {
            const active = activeBidangs.has(b.id);
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => toggleBidang(b.id)}
                className={`px-2.5 py-1 rounded-md border font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active ? b.pillClass : 'bg-white text-slate-400 border-slate-200 opacity-65'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${b.dotClass}`} />
                <span>{b.shortLabel}</span>
                <span className="font-mono text-[10px] opacity-80">({bidangCounts[b.id]})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================= VIEW 1: HARIAN ================= */}
      {viewMode === 'harian' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => shiftDay(-1)}
                className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                aria-label="Hari sebelumnya"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <input
                type="date"
                value={selectedDate}
                onChange={e => {
                  const val = e.target.value;
                  if (!val) return;
                  setSelectedDate(val);
                  setSelectedYear(Number(val.slice(0, 4)));
                  setSelectedMonth(Number(val.slice(5, 7)) - 1);
                }}
                className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-bold text-slate-900"
              />
              <button
                type="button"
                onClick={() => shiftDay(1)}
                className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                aria-label="Hari berikutnya"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedYear(today.getFullYear());
                  setSelectedMonth(today.getMonth());
                  setSelectedDate(todayIso);
                }}
                className="px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Hari Ini
              </button>
            </div>
            <div className="flex items-center gap-2">
              {selectedDayConflict && (
                <button
                  type="button"
                  onClick={() => openBrainstormModal(selectedDate)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  Brainstorming Prioritas ({selectedDayConflict.items.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => openAddModal(selectedDate)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah di Tanggal Ini
              </button>
            </div>
          </div>

          {selectedDayConflict && (
            <div className="bg-amber-50 border border-amber-300 rounded-lg p-3.5 text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>
                    Terdeteksi {selectedDayConflict.items.length} kegiatan pada tanggal{' '}
                    {formatTanggalIndoShort(selectedDate)}
                    {selectedDayConflict.isCrossBidang ? ' (lintas bidang)' : ''}
                    {selectedDayConflict.hasTimeCollision ? ' — jam beririsan!' : ''}
                  </span>
                </div>
                {selectedDayNote?.keputusanAkhir ? (
                  <p className="text-[11.5px] text-emerald-900 font-medium">
                    Keputusan brainstorming: {selectedDayNote.keputusanAkhir}
                  </p>
                ) : (
                  <p className="text-[11.5px] text-amber-800">
                    Belum ada keputusan brainstorming. Klik tombol di samping untuk menentukan urutan
                    skala prioritas kegiatan mana yang didahulukan.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => openBrainstormModal(selectedDate)}
                className="px-3 py-1.5 rounded-lg bg-white border border-amber-400 text-amber-900 font-bold hover:bg-amber-100 shrink-0 cursor-pointer"
              >
                {selectedDayNote ? 'Ubah Keputusan' : 'Tentukan Prioritas'}
              </button>
            </div>
          )}

          {selectedDayItems.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Tidak ada kegiatan terjadwal pada {formatTanggalIndoShort(selectedDate)}.
            </div>
          ) : (
            <div className="space-y-2.5">
              {selectedDayItems.map((item, idx) => {
                const bMeta = KALENDER_BIDANG_MAP[item.bidang];
                const pMeta = KALENDER_PRIORITAS_META[item.prioritas];
                const score = getPriorityScore(item.urgensiSkor, item.dampakSkor);
                return (
                  <div
                    key={item.id}
                    className={`border border-slate-200 border-l-4 ${bMeta.borderClass} rounded-lg p-3.5 bg-white flex flex-col sm:flex-row sm:items-start justify-between gap-3`}
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {selectedDayConflict && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-900 text-white">
                            #{idx + 1}
                          </span>
                        )}
                        <span className={`px-2 py-0.5 rounded border text-[10.5px] font-bold ${bMeta.pillClass}`}>
                          {bMeta.label}
                        </span>
                        <span className={`px-2 py-0.5 rounded border text-[10.5px] font-bold ${pMeta.badgeClass}`}>
                          {pMeta.shortLabel} · Skor {score}/25
                        </span>
                        <span className={`px-2 py-0.5 rounded border text-[10.5px] font-semibold ${STATUS_BADGE[item.status]}`}>
                          {item.status}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">{item.judul}</h3>
                      {item.deskripsi && (
                        <p className="text-xs text-slate-600 leading-relaxed">{item.deskripsi}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {item.jamMulai
                            ? `${item.jamMulai} – ${item.jamSelesai || 'Selesai'} WIB`
                            : 'Seharian'}
                        </span>
                        {item.lokasi && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            {item.lokasi}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          PJ: <strong className="text-slate-700">{item.penanggungJawab}</strong>
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="p-1.5 border border-slate-200 rounded-lg text-slate-600 hover:text-blue-700 hover:bg-blue-50 cursor-pointer"
                        title="Edit Kegiatan"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmItem(item)}
                        className="p-1.5 border border-slate-200 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                        title="Hapus Kegiatan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= VIEW 2: BULANAN ================= */}
      {viewMode === 'bulanan' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  className="p-1.5 border border-slate-200 bg-white rounded-lg hover:bg-slate-50 cursor-pointer"
                  aria-label="Bulan sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <select
                  value={selectedMonth}
                  onChange={e => setSelectedMonth(Number(e.target.value))}
                  className="px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-bold text-slate-900 cursor-pointer"
                >
                  {KALENDER_BULAN_NAMES.map((nm, idx) => (
                    <option key={nm} value={idx}>
                      {nm} {selectedYear}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  className="p-1.5 border border-slate-200 bg-white rounded-lg hover:bg-slate-50 cursor-pointer"
                  aria-label="Bulan berikutnya"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedYear(today.getFullYear());
                    setSelectedMonth(today.getMonth());
                    setSelectedDate(todayIso);
                  }}
                  className="px-2.5 py-1.5 text-xs font-semibold border border-slate-200 bg-white rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Bulan Ini
                </button>
              </div>
              <span className="text-[11px] text-slate-500">
                Klik tanggal untuk melihat detail kegiatan atau memulai brainstorming prioritas.
              </span>
            </div>

            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600 text-center">
              {KALENDER_HARI_NAMES.map(h => (
                <div key={h} className="py-2 border-r last:border-r-0 border-slate-200">
                  {h}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 divide-x divide-y divide-slate-200">
              {monthCells.map(cell => {
                const rawList = itemsByDate.get(cell.iso) || [];
                const conflict = conflictDatesMap.get(cell.iso);
                const note = bundle.brainstormingLogs[cell.iso];
                const isToday = cell.iso === todayIso;
                const isSelected = cell.iso === selectedDate;
                const dimForOnlyConflict = onlyConflicts && !conflict;
                const ordered = sortKegiatanByPriority(rawList, note);

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => setSelectedDate(cell.iso)}
                    className={`min-h-[96px] sm:min-h-[112px] p-1.5 text-left align-top flex flex-col gap-1 transition-colors cursor-pointer ${
                      !cell.inMonth
                        ? 'bg-slate-50/70 text-slate-400'
                        : conflict
                        ? note?.keputusanAkhir
                          ? 'bg-emerald-50/40 hover:bg-emerald-50/70'
                          : 'bg-amber-50/60 hover:bg-amber-50'
                        : 'bg-white hover:bg-slate-50/80'
                    } ${isSelected ? 'ring-2 ring-inset ring-blue-500' : ''} ${
                      dimForOnlyConflict ? 'opacity-30' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span
                        className={`text-[11px] font-bold w-6 h-6 rounded-full inline-flex items-center justify-center ${
                          isToday ? 'bg-blue-600 text-white' : cell.inMonth ? 'text-slate-800' : 'text-slate-400'
                        }`}
                      >
                        {cell.day}
                      </span>
                      {conflict && (
                        <span
                          className={`px-1 py-0.5 rounded text-[9px] font-bold leading-none ${
                            note?.keputusanAkhir
                              ? 'bg-emerald-600 text-white'
                              : 'bg-amber-500 text-white'
                          }`}
                          title={
                            note?.keputusanAkhir
                              ? `Sudah brainstorming (${conflict.items.length} kegiatan)`
                              : `Bentrok ${conflict.items.length} kegiatan — perlu brainstorming prioritas`
                          }
                        >
                          {note?.keputusanAkhir ? 'OK' : '!'}{' '}
                          {conflict.items.length}
                        </span>
                      )}
                    </div>
                    <div className="space-y-0.5 w-full overflow-hidden">
                      {ordered.slice(0, 3).map(it => {
                        const bMeta = KALENDER_BIDANG_MAP[it.bidang];
                        return (
                          <div
                            key={`${cell.iso}-${it.id}`}
                            className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold truncate border ${bMeta.pillClass}`}
                            title={`${bMeta.label}: ${it.judul}`}
                          >
                            {it.jamMulai ? `${it.jamMulai} ` : ''}
                            {it.judul}
                          </div>
                        );
                      })}
                      {ordered.length > 3 && (
                        <div className="text-[9.5px] font-bold text-slate-500 px-1">
                          +{ordered.length - 3} lainnya
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Date Detail Drawer */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Detail Tanggal: {formatTanggalIndoShort(selectedDate)}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedDayItems.length} kegiatan tampil
                  {selectedDayConflict
                    ? ` · ${selectedDayConflict.items.length} kegiatan aktif beririsan`
                    : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedDayConflict && (
                  <button
                    type="button"
                    onClick={() => openBrainstormModal(selectedDate)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    {selectedDayNote?.keputusanAkhir
                      ? 'Ubah Brainstorming Prioritas'
                      : 'Brainstorming Skala Prioritas'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openAddModal(selectedDate)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Kegiatan
                </button>
              </div>
            </div>

            {selectedDayNote?.keputusanAkhir && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5 text-xs text-emerald-950">
                <strong className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  Keputusan Brainstorming Prioritas:
                </strong>{' '}
                {selectedDayNote.keputusanAkhir}
              </div>
            )}

            {selectedDayItems.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">
                Belum ada kegiatan pada tanggal ini.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {selectedDayItems.map((item, idx) => {
                  const bMeta = KALENDER_BIDANG_MAP[item.bidang];
                  const pMeta = KALENDER_PRIORITAS_META[item.prioritas];
                  return (
                    <div
                      key={item.id}
                      className={`border border-slate-200 border-l-4 ${bMeta.borderClass} rounded-lg p-3 space-y-1.5 text-xs`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1">
                          {selectedDayConflict && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-900 text-white">
                              #{idx + 1}
                            </span>
                          )}
                          <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${bMeta.pillClass}`}>
                            {bMeta.shortLabel}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${pMeta.badgeClass}`}>
                            {pMeta.shortLabel}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="p-1 text-slate-500 hover:text-blue-600 cursor-pointer"
                            title="Edit"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmItem(item)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Hapus"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="font-bold text-slate-900">{item.judul}</div>
                      <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5">
                        <span>{item.jamMulai ? `${item.jamMulai}–${item.jamSelesai || ''}` : 'Seharian'}</span>
                        <span>PJ: {item.penanggungJawab}</span>
                        <span>Skor: {getPriorityScore(item.urgensiSkor, item.dampakSkor)}/25</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= VIEW 3: TAHUNAN (12 BULAN) ================= */}
      {viewMode === 'tahunan' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {KALENDER_BULAN_NAMES.map((bulanNama, mIdx) => {
            const firstDay = new Date(selectedYear, mIdx, 1);
            const offset = (firstDay.getDay() + 6) % 7;
            const daysInMonth = new Date(selectedYear, mIdx + 1, 0).getDate();
            let monthEventCount = 0;
            let monthConflictCount = 0;
            for (let d = 1; d <= daysInMonth; d += 1) {
              const iso = formatIsoDateLocal(selectedYear, mIdx, d);
              monthEventCount += (itemsByDate.get(iso) || []).length;
              if (conflictDatesMap.has(iso)) monthConflictCount += 1;
            }
            return (
              <div
                key={bulanNama}
                className="bg-white border border-slate-200 rounded-xl p-3 space-y-2 shadow-xs hover:border-blue-300 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMonth(mIdx);
                      setViewMode('bulanan');
                    }}
                    className="text-xs font-bold text-slate-900 hover:text-blue-700 cursor-pointer"
                  >
                    {bulanNama} {selectedYear}
                  </button>
                  <div className="flex items-center gap-1">
                    {monthConflictCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[9.5px] font-bold">
                        {monthConflictCount} bentrok
                      </span>
                    )}
                    <span className="text-[10px] font-mono text-slate-500">{monthEventCount}</span>
                  </div>
                </div>
                <div className="grid grid-cols-7 gap-0.5 text-center text-[9.5px] font-bold text-slate-400">
                  {KALENDER_HARI_NAMES.map(h => (
                    <div key={h}>{h[0]}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-0.5 text-center text-[10px]">
                  {Array.from({ length: offset }).map((_, i) => (
                    <div key={`pad-${i}`} className="h-6" />
                  ))}
                  {Array.from({ length: daysInMonth }).map((_, i) => {
                    const d = i + 1;
                    const iso = formatIsoDateLocal(selectedYear, mIdx, d);
                    const list = itemsByDate.get(iso) || [];
                    const conflict = conflictDatesMap.get(iso);
                    const note = bundle.brainstormingLogs[iso];
                    const isToday = iso === todayIso;
                    return (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => {
                          setSelectedMonth(mIdx);
                          setSelectedDate(iso);
                          if (conflict) {
                            openBrainstormModal(iso);
                          } else {
                            setViewMode('harian');
                          }
                        }}
                        title={
                          list.length > 0
                            ? `${formatTanggalIndoShort(iso)}: ${list.map(x => x.judul).join(', ')}`
                            : formatTanggalIndoShort(iso)
                        }
                        className={`h-6 rounded flex flex-col items-center justify-center cursor-pointer transition-colors ${
                          isToday
                            ? 'bg-blue-600 text-white font-bold'
                            : conflict
                            ? note?.keputusanAkhir
                              ? 'bg-emerald-100 text-emerald-900 font-bold'
                              : 'bg-amber-200 text-amber-950 font-bold'
                            : list.length > 0
                            ? 'bg-slate-100 text-slate-900 font-semibold hover:bg-blue-100'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span className="leading-none">{d}</span>
                        {list.length > 0 && !isToday && (
                          <span className="flex items-center gap-0.5 mt-0.5">
                            {Array.from(new Set(list.map(x => x.bidang)))
                              .slice(0, 3)
                              .map(bid => (
                                <span
                                  key={bid}
                                  className={`w-1 h-1 rounded-full ${KALENDER_BIDANG_MAP[bid].dotClass}`}
                                />
                              ))}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================= VIEW 4: DAFTAR BENTROK & BRAINSTORMING PRIORITAS ================= */}
      {viewMode === 'bentrok' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Lightbulb className="w-4 h-4 text-amber-600" />
                Pusat Deteksi Bentrok &amp; Brainstorming Skala Prioritas ({selectedYear})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Daftar seluruh tanggal yang memiliki 2 atau lebih kegiatan beririsan agar tim dapat
                berdiskusi menentukan kegiatan mana yang didahulukan, didelegasikan, atau digeser.
              </p>
            </div>
          </div>

          {conflictDatesMap.size === 0 ? (
            <div className="py-12 text-center text-xs text-emerald-700 font-semibold">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              Tidak ada bentrok kegiatan pada Tahun {selectedYear}.
            </div>
          ) : (
            <div className="space-y-3">
              {Array.from(conflictDatesMap.entries())
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([iso, info]) => {
                  const note = bundle.brainstormingLogs[iso];
                  const winner = info.items[0];
                  return (
                    <div
                      key={iso}
                      className={`border rounded-xl p-4 space-y-3 text-xs ${
                        note?.keputusanAkhir
                          ? 'border-emerald-200 bg-emerald-50/40'
                          : 'border-amber-300 bg-amber-50/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-slate-900">
                              {formatTanggalIndoShort(iso)}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-white border border-slate-300 text-[10.5px] font-bold text-slate-700">
                              {info.items.length} kegiatan
                            </span>
                            {info.hasTimeCollision && (
                              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200 text-[10.5px] font-bold">
                                Jam Beririsan
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded border text-[10.5px] font-bold ${
                                note?.keputusanAkhir
                                  ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                  : 'bg-amber-100 text-amber-900 border-amber-300'
                              }`}
                            >
                              {note?.keputusanAkhir ? 'Sudah Brainstorming' : 'Perlu Brainstorming'}
                            </span>
                          </div>
                          {note?.keputusanAkhir && (
                            <p className="text-xs text-emerald-900 font-medium mt-1">
                              Keputusan: {note.keputusanAkhir}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => openBrainstormModal(iso)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer shrink-0"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                          {note?.keputusanAkhir ? 'Edit Prioritas' : 'Brainstorming Sekarang'}
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                        {info.items.map((it, idx) => {
                          const bMeta = KALENDER_BIDANG_MAP[it.bidang];
                          return (
                            <div
                              key={it.id}
                              className={`bg-white border border-slate-200 border-l-4 ${bMeta.borderClass} rounded-lg p-2.5 space-y-1`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${idx === 0 && winner.id === it.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`}>
                                  #{idx + 1} {idx === 0 ? 'Didahulukan' : ''}
                                </span>
                                <span className="font-mono text-[10.5px] font-bold text-slate-600">
                                  Skor {getPriorityScore(it.urgensiSkor, it.dampakSkor)}/25
                                </span>
                              </div>
                              <div className="font-bold text-slate-900 leading-snug">{it.judul}</div>
                              <div className="text-[10.5px] text-slate-500">
                                {bMeta.shortLabel} · {it.jamMulai ? `${it.jamMulai}–${it.jamSelesai || ''}` : 'Seharian'} · {it.status}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* ================= MODAL TAMBAH / EDIT KEGIATAN ================= */}
      {eventModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden text-xs">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold text-slate-900">
                {eventModal.editingId ? 'Edit Kegiatan Kalender' : 'Tambah Kegiatan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setEventModal(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="overflow-y-auto p-5 space-y-3.5">
              {modalConflicts.length > 0 && (
                <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 text-amber-950 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>
                      Peringatan Bentrok: sudah ada {modalConflicts.length} kegiatan pada tanggal
                      yang sama!
                    </span>
                  </div>
                  <ul className="list-disc pl-5 text-[11px] space-y-0.5">
                    {modalConflicts.slice(0, 4).map(c => (
                      <li key={c.id}>
                        <strong>[{KALENDER_BIDANG_MAP[c.bidang].shortLabel}]</strong> {c.judul} (
                        {c.tanggalMulai}
                        {c.jamMulai ? `, ${c.jamMulai}` : ''})
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Judul Kegiatan (Wajib)
                </label>
                <input
                  type="text"
                  value={eventModal.judul}
                  onChange={e =>
                    setEventModal(prev => (prev ? { ...prev, judul: e.target.value, error: '' } : prev))
                  }
                  placeholder="Contoh: Rapat Evaluasi Kurikulum / Stock Opname Aset"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Bidang Kalender</label>
                  <select
                    value={eventModal.bidang}
                    onChange={e =>
                      setEventModal(prev =>
                        prev ? { ...prev, bidang: e.target.value as KalenderBidangId } : prev
                      )
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                  >
                    {KALENDER_BIDANG_LIST.map(b => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={eventModal.status}
                    onChange={e =>
                      setEventModal(prev =>
                        prev ? { ...prev, status: e.target.value as KalenderStatus } : prev
                      )
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {(['Terjadwal', 'Berjalan', 'Selesai', 'Ditunda', 'Didelegasikan'] as KalenderStatus[]).map(
                      st => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tanggal Mulai</label>
                  <input
                    type="date"
                    value={eventModal.tanggalMulai}
                    onChange={e => {
                      const val = e.target.value;
                      setEventModal(prev =>
                        prev
                          ? {
                              ...prev,
                              tanggalMulai: val,
                              tanggalSelesai:
                                prev.tanggalSelesai < val ? val : prev.tanggalSelesai
                            }
                          : prev
                      );
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tanggal Selesai</label>
                  <input
                    type="date"
                    value={eventModal.tanggalSelesai}
                    min={eventModal.tanggalMulai}
                    onChange={e =>
                      setEventModal(prev =>
                        prev ? { ...prev, tanggalSelesai: e.target.value } : prev
                      )
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jam Mulai</label>
                  <input
                    type="time"
                    value={eventModal.jamMulai}
                    onChange={e =>
                      setEventModal(prev => (prev ? { ...prev, jamMulai: e.target.value } : prev))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jam Selesai</label>
                  <input
                    type="time"
                    value={eventModal.jamSelesai}
                    onChange={e =>
                      setEventModal(prev => (prev ? { ...prev, jamSelesai: e.target.value } : prev))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">Skala Prioritas Kegiatan</span>
                  <span className="font-mono font-bold text-blue-800">
                    Skor {getPriorityScore(eventModal.urgensiSkor, eventModal.dampakSkor)} / 25
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Urgensi (1–5)
                    </label>
                    <select
                      value={eventModal.urgensiSkor}
                      onChange={e => {
                        const u = Number(e.target.value);
                        setEventModal(prev => {
                          if (!prev) return prev;
                          const sc = getPriorityScore(u, prev.dampakSkor);
                          return { ...prev, urgensiSkor: u, prioritas: suggestPriorityFromScore(sc) };
                        });
                      }}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                    >
                      {[1, 2, 3, 4, 5].map(v => (
                        <option key={v} value={v}>
                          {v} {v === 5 ? '(Sangat Mendesak)' : v === 1 ? '(Fleksibel)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Dampak (1–5)
                    </label>
                    <select
                      value={eventModal.dampakSkor}
                      onChange={e => {
                        const d = Number(e.target.value);
                        setEventModal(prev => {
                          if (!prev) return prev;
                          const sc = getPriorityScore(prev.urgensiSkor, d);
                          return { ...prev, dampakSkor: d, prioritas: suggestPriorityFromScore(sc) };
                        });
                      }}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                    >
                      {[1, 2, 3, 4, 5].map(v => (
                        <option key={v} value={v}>
                          {v} {v === 5 ? '(Sangat Besar)' : v === 1 ? '(Kecil)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Level Prioritas
                    </label>
                    <select
                      value={eventModal.prioritas}
                      onChange={e =>
                        setEventModal(prev =>
                          prev
                            ? { ...prev, prioritas: e.target.value as KalenderPrioritasLevel }
                            : prev
                        )
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-semibold"
                    >
                      {(['P1_UTAMA', 'P2_TINGGI', 'P3_SEDANG', 'P4_RUTIN'] as KalenderPrioritasLevel[]).map(
                        lvl => (
                          <option key={lvl} value={lvl}>
                            {KALENDER_PRIORITAS_META[lvl].shortLabel}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Penanggung Jawab</label>
                  <input
                    type="text"
                    value={eventModal.penanggungJawab}
                    onChange={e =>
                      setEventModal(prev =>
                        prev ? { ...prev, penanggungJawab: e.target.value } : prev
                      )
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Lokasi / Tempat</label>
                  <input
                    type="text"
                    value={eventModal.lokasi}
                    onChange={e =>
                      setEventModal(prev => (prev ? { ...prev, lokasi: e.target.value } : prev))
                    }
                    placeholder="Aula / Ruang Rapat / Lab"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Deskripsi / Catatan Kegiatan
                </label>
                <textarea
                  rows={2}
                  value={eventModal.deskripsi}
                  onChange={e =>
                    setEventModal(prev => (prev ? { ...prev, deskripsi: e.target.value } : prev))
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={eventModal.isRecurringAnnual}
                  onChange={e =>
                    setEventModal(prev =>
                      prev ? { ...prev, isRecurringAnnual: e.target.checked } : prev
                    )
                  }
                  className="rounded border-slate-300"
                />
                <span>Ulangi kegiatan ini otomatis setiap tahun</span>
              </label>

              {eventModal.error && (
                <div className="text-rose-700 font-semibold">{eventModal.error}</div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEventModal(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold cursor-pointer"
                >
                  Simpan Kegiatan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL BRAINSTORMING & SKALA PRIORITAS ================= */}
      {brainstormModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden text-xs">
            <div className="px-5 py-4 border-b border-amber-200 bg-amber-50 flex items-center justify-between gap-2 shrink-0">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Lightbulb className="w-4 h-4 text-amber-600" />
                  Brainstorming Skala Prioritas — {formatTanggalIndoShort(brainstormModal.tanggal)}
                </h3>
                <p className="text-[11px] text-amber-900 mt-0.5">
                  Urutkan kegiatan dari #1 (didahulukan) hingga terakhir, nilai Urgensi × Dampak,
                  atau geser tanggal kegiatan yang berbenturan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBrainstormModal(null)}
                className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBrainstorm} className="overflow-y-auto p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-800">
                  Urutan Prioritas ({brainstormModal.orderedIds.length} kegiatan)
                </span>
                <button
                  type="button"
                  onClick={sortBrainstormByScore}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                  Urutkan Otomatis dari Skor U×D
                </button>
              </div>

              <div className="space-y-2.5">
                {brainstormModal.orderedIds.map((id, idx) => {
                  const item = bundle.items.find(x => x.id === id);
                  const draft = brainstormModal.draftScores[id];
                  if (!item || !draft) return null;
                  const bMeta = KALENDER_BIDANG_MAP[item.bidang];
                  const score = getPriorityScore(draft.urgensiSkor, draft.dampakSkor);
                  return (
                    <div
                      key={id}
                      className={`border rounded-lg p-3 space-y-2.5 ${
                        idx === 0
                          ? 'border-slate-900 bg-slate-50/90 ring-1 ring-slate-200'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                idx === 0
                                  ? 'bg-slate-900 text-white'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              #{idx + 1} {idx === 0 ? 'DIDAHULUKAN' : ''}
                            </span>
                            <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${bMeta.pillClass}`}>
                              {bMeta.shortLabel}
                            </span>
                            <span className="font-mono text-[10.5px] font-bold text-blue-800">
                              Skor {score}/25
                            </span>
                          </div>
                          <div className="font-bold text-slate-900 text-xs">{item.judul}</div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveBrainstormOrder(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 border border-slate-300 rounded hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            title="Naikkan prioritas"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveBrainstormOrder(idx, 1)}
                            disabled={idx === brainstormModal.orderedIds.length - 1}
                            className="p-1 border border-slate-300 rounded hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            title="Turunkan prioritas"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-500 font-semibold">
                            Urgensi (1–5)
                          </label>
                          <select
                            value={draft.urgensiSkor}
                            onChange={e => {
                              const u = Number(e.target.value);
                              setBrainstormModal(prev => {
                                if (!prev) return prev;
                                const sc = getPriorityScore(u, draft.dampakSkor);
                                return {
                                  ...prev,
                                  draftScores: {
                                    ...prev.draftScores,
                                    [id]: {
                                      ...draft,
                                      urgensiSkor: u,
                                      prioritas: suggestPriorityFromScore(sc)
                                    }
                                  }
                                };
                              });
                            }}
                            className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                          >
                            {[1, 2, 3, 4, 5].map(v => (
                              <option key={v} value={v}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 font-semibold">
                            Dampak (1–5)
                          </label>
                          <select
                            value={draft.dampakSkor}
                            onChange={e => {
                              const d = Number(e.target.value);
                              setBrainstormModal(prev => {
                                if (!prev) return prev;
                                const sc = getPriorityScore(draft.urgensiSkor, d);
                                return {
                                  ...prev,
                                  draftScores: {
                                    ...prev.draftScores,
                                    [id]: {
                                      ...draft,
                                      dampakSkor: d,
                                      prioritas: suggestPriorityFromScore(sc)
                                    }
                                  }
                                };
                              });
                            }}
                            className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                          >
                            {[1, 2, 3, 4, 5].map(v => (
                              <option key={v} value={v}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 font-semibold">
                            Tindak Lanjut
                          </label>
                          <select
                            value={draft.status}
                            onChange={e =>
                              setBrainstormModal(prev =>
                                prev
                                  ? {
                                      ...prev,
                                      draftScores: {
                                        ...prev.draftScores,
                                        [id]: {
                                          ...draft,
                                          status: e.target.value as KalenderStatus
                                        }
                                      }
                                    }
                                  : prev
                              )
                            }
                            className="w-full px-2 py-1 border border-slate-300 rounded bg-white font-semibold"
                          >
                            <option value="Terjadwal">Didahulukan / Paralel</option>
                            <option value="Berjalan">Sedang Berjalan</option>
                            <option value="Didelegasikan">Delegasikan</option>
                            <option value="Ditunda">Tunda / Geser</option>
                            <option value="Selesai">Selesai</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 font-semibold">
                            Geser Tanggal
                          </label>
                          <input
                            type="date"
                            value={draft.tanggalMulai}
                            onChange={e => {
                              const newStart = e.target.value;
                              setBrainstormModal(prev =>
                                prev
                                  ? {
                                      ...prev,
                                      draftScores: {
                                        ...prev.draftScores,
                                        [id]: {
                                          ...draft,
                                          tanggalMulai: newStart,
                                          tanggalSelesai:
                                            draft.tanggalSelesai < newStart
                                              ? newStart
                                              : draft.tanggalSelesai
                                        }
                                      }
                                    }
                                  : prev
                              );
                            }}
                            className="w-full px-2 py-1 border border-slate-300 rounded font-mono bg-white"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-slate-200 pt-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Topik Brainstorming
                    </label>
                    <input
                      type="text"
                      value={brainstormModal.topik}
                      onChange={e =>
                        setBrainstormModal(prev =>
                          prev ? { ...prev, topik: e.target.value } : prev
                        )
                      }
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Peserta Rapat / Brainstorming
                    </label>
                    <input
                      type="text"
                      value={brainstormModal.pesertaRapat}
                      onChange={e =>
                        setBrainstormModal(prev =>
                          prev ? { ...prev, pesertaRapat: e.target.value } : prev
                        )
                      }
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Catatan Pertimbangan / Diskusi
                  </label>
                  <textarea
                    rows={2}
                    value={brainstormModal.catatanDiskusi}
                    onChange={e =>
                      setBrainstormModal(prev =>
                        prev ? { ...prev, catatanDiskusi: e.target.value } : prev
                      )
                    }
                    placeholder="Contoh: Pertimbangan tenggat pelaporan dinas, ketersediaan ruang & SDM..."
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Keputusan Akhir Skala Prioritas
                  </label>
                  <textarea
                    rows={2}
                    value={brainstormModal.keputusanAkhir}
                    onChange={e =>
                      setBrainstormModal(prev =>
                        prev ? { ...prev, keputusanAkhir: e.target.value } : prev
                      )
                    }
                    placeholder="Contoh: Kegiatan #1 didahulukan di Aula Utama; kegiatan #2 didelegasikan ke staf atau digeser ke minggu depan."
                    className="w-full px-3 py-1.5 border border-emerald-300 bg-emerald-50/40 rounded-lg font-medium"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setBrainstormModal(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Simpan Keputusan Prioritas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL KONFIRMASI HAPUS ================= */}
      {deleteConfirmItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900">Hapus Kegiatan?</h3>
            <p className="text-slate-600">
              Kegiatan <strong>"{deleteConfirmItem.judul}"</strong> ({deleteConfirmItem.tanggalMulai})
              akan dihapus dari Kalender Kegiatan Terpadu.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmItem(null)}
                className="px-3.5 py-1.5 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteEvent}
                className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold cursor-pointer"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
