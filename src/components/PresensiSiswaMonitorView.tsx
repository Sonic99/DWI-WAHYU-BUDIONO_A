import React, { useEffect, useMemo, useState } from 'react';
import { PresensiHolidayItem, SchoolProfile, Siswa, User } from '../types';
import { appendAuditLog } from '../services/storageService';
import {
  DEFAULT_HOLIDAYS_2026,
  formatDateIso,
  getDayOfWeekFromIso,
  getHolidayTypeLabel,
  getHolidayTypeShortLabel,
  getMonthHolidayStats,
  mergeOfficialHolidays2026,
  NAMA_BULAN_ID,
  NAMA_HARI_SINGKAT
} from '../utils/presensiBkd';
import {
  BK_FOLLOWUP_META,
  BK_RISK_META,
  BkFollowUpRecord,
  BkFollowUpStatus,
  BkRiskLevel,
  calculateStudentMonthlySummary,
  cycleStudentStatus,
  exportPresensiSiswaToExcel,
  getBkKey,
  getStoredPresensiSiswaBkMap,
  getStoredPresensiSiswaConfig,
  getStoredPresensiSiswaMap,
  importQrLogsIntoStudentAttendance,
  PresensiSiswaBkMap,
  PresensiSiswaConfig,
  PresensiSiswaMap,
  PresensiSiswaStatus,
  saveStoredPresensiSiswaBkMap,
  saveStoredPresensiSiswaConfig,
  saveStoredPresensiSiswaMap,
  STATUS_SISWA_META,
  StudentMonthlySummary
} from '../utils/presensiSiswa';
import { OfficialKopSurat } from './OfficialKopSurat';
import { AlignedKsSignatureStamp } from './OfficialSignatureStamp';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  HeartHandshake,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
  X
} from 'lucide-react';

interface PresensiSiswaMonitorViewProps {
  profile: SchoolProfile;
  currentUser: User;
  siswaList: Siswa[];
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
  onNavigateTab?: (tab: string) => void;
}

type SubTab = 'matriks' | 'bk' | 'rekap' | 'pengaturan';
type TingkatFilter = 'all' | 'X' | 'XI' | 'XII';
type RiskFilter = 'all' | 'flagged' | BkRiskLevel;
type PrintMode = 'matrix' | 'bk_report';
type PaperSize = 'A4' | 'F4';

export const PresensiSiswaMonitorView: React.FC<PresensiSiswaMonitorViewProps> = ({
  profile,
  currentUser,
  siswaList,
  fallbackTtdKsUrl,
  fallbackStempelUrl,
  onNavigateTab
}) => {
  const canEdit = ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'].includes(
    currentUser.role
  );

  const now = useMemo(() => new Date(), []);
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear() >= 2024 ? now.getFullYear() : 2026);
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1);
  const [activeTab, setActiveTab] = useState<SubTab>('matriks');

  const [tingkatFilter, setTingkatFilter] = useState<TingkatFilter>('all');
  const [rombelFilter, setRombelFilter] = useState<string>('all');
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [config, setConfig] = useState<PresensiSiswaConfig>(getStoredPresensiSiswaConfig);
  const [attendanceMap, setAttendanceMap] = useState<PresensiSiswaMap>(getStoredPresensiSiswaMap);
  const [bkMap, setBkMap] = useState<PresensiSiswaBkMap>(getStoredPresensiSiswaBkMap);

  const [quickFillDay, setQuickFillDay] = useState<number>(() => Math.min(28, now.getDate()));
  const [printMode, setPrintMode] = useState<PrintMode>('matrix');
  const [paperSize, setPaperSize] = useState<PaperSize>('F4');
  const [selectedCell, setSelectedCell] = useState<{ siswaId: string; isoDate: string } | null>(null);
  const [confirmClearMonth, setConfirmClearMonth] = useState<boolean>(false);

  // Add custom institutional holiday form
  const [newHolidayDate, setNewHolidayDate] = useState<string>('');
  const [newHolidayName, setNewHolidayName] = useState<string>('');
  const [newHolidayType, setNewHolidayType] = useState<PresensiHolidayItem['type']>('INSTITUSIONAL');

  const [feedback, setFeedback] = useState<{ type: 'success' | 'warning' | 'error'; message: string } | null>(
    null
  );

  // Sync automatically if another tab or scanner writes to localStorage
  useEffect(() => {
    const syncAll = () => {
      setConfig(getStoredPresensiSiswaConfig());
      setAttendanceMap(getStoredPresensiSiswaMap());
      setBkMap(getStoredPresensiSiswaBkMap());
    };
    window.addEventListener('sman9_presensi_siswa_updated', syncAll);
    window.addEventListener('storage', syncAll);
    return () => {
      window.removeEventListener('sman9_presensi_siswa_updated', syncAll);
      window.removeEventListener('storage', syncAll);
    };
  }, []);

  const showToast = (type: 'success' | 'warning' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback(prev => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const monthKey = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
  const holidayStats = useMemo(
    () => getMonthHolidayStats(config.holidays, selectedYear, selectedMonth),
    [config.holidays, selectedYear, selectedMonth]
  );
  const holidayByDate = useMemo(() => {
    const map = new Map<string, PresensiHolidayItem>();
    holidayStats.items.forEach(h => map.set(h.date, h));
    return map;
  }, [holidayStats.items]);

  const monthDays = useMemo(() => {
    const list: Array<{ day: number; iso: string; dow: number; isWeekend: boolean; holiday?: PresensiHolidayItem }> = [];
    for (let d = 1; d <= holidayStats.totalHariBulan; d++) {
      const iso = formatDateIso(selectedYear, selectedMonth, d);
      const dow = getDayOfWeekFromIso(iso);
      const isWeekend = dow === 0 || dow === 6;
      const holiday = holidayByDate.get(iso);
      list.push({ day: d, iso, dow, isWeekend, holiday });
    }
    return list;
  }, [holidayStats.totalHariBulan, selectedYear, selectedMonth, holidayByDate]);

  const activeSiswa = useMemo(
    () => siswaList.filter(s => !s.status || s.status === 'Aktif'),
    [siswaList]
  );

  const allSummaries = useMemo<StudentMonthlySummary[]>(() => {
    return activeSiswa.map(s =>
      calculateStudentMonthlySummary(s, attendanceMap[s.id], selectedYear, selectedMonth, config)
    );
  }, [activeSiswa, attendanceMap, selectedYear, selectedMonth, config]);

  const availableRombels = useMemo(() => {
    const set = new Set<string>();
    allSummaries.forEach(s => {
      if (tingkatFilter !== 'all' && s.tingkat !== tingkatFilter) return;
      if (s.rombel && s.rombel !== '-') set.add(s.rombel);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [allSummaries, tingkatFilter]);

  const filteredSummaries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allSummaries.filter(sum => {
      if (tingkatFilter !== 'all' && sum.tingkat !== tingkatFilter) return false;
      if (rombelFilter !== 'all' && sum.rombel !== rombelFilter) return false;
      if (riskFilter === 'flagged' && sum.riskLevel === 'AMAN') return false;
      if (riskFilter !== 'all' && riskFilter !== 'flagged' && sum.riskLevel !== riskFilter) return false;
      if (!q) return true;
      return (
        sum.siswa.nama.toLowerCase().includes(q) ||
        (sum.siswa.nisn || '').toLowerCase().includes(q) ||
        (sum.siswa.nipd || sum.siswa.nis || '').toLowerCase().includes(q) ||
        sum.rombel.toLowerCase().includes(q)
      );
    });
  }, [allSummaries, tingkatFilter, rombelFilter, riskFilter, searchTerm]);

  const bkPrioritizedSummaries = useMemo(() => {
    const rank: Record<BkRiskLevel, number> = { KRITIS: 3, PERINGATAN: 2, PANTAU: 1, AMAN: 0 };
    return filteredSummaries.slice().sort((a, b) => {
      const diff = rank[b.riskLevel] - rank[a.riskLevel];
      if (diff !== 0) return diff;
      if (b.alpa !== a.alpa) return b.alpa - a.alpa;
      if (b.terlambat !== a.terlambat) return b.terlambat - a.terlambat;
      if (b.sakit !== a.sakit) return b.sakit - a.sakit;
      return a.siswa.nama.localeCompare(b.siswa.nama, 'id');
    });
  }, [filteredSummaries]);

  const kpi = useMemo(() => {
    let totalHadir = 0;
    let totalTerlambat = 0;
    let totalSakit = 0;
    let totalIzin = 0;
    let totalDispen = 0;
    let totalAlpa = 0;
    let flaggedBk = 0;
    let kritisBk = 0;
    let pctSum = 0;

    filteredSummaries.forEach(s => {
      totalHadir += s.hadir;
      totalTerlambat += s.terlambat;
      totalSakit += s.sakit;
      totalIzin += s.izin;
      totalDispen += s.dispensasi;
      totalAlpa += s.alpa;
      pctSum += s.persentaseHadir;
      if (s.riskLevel !== 'AMAN') flaggedBk++;
      if (s.riskLevel === 'KRITIS') kritisBk++;
    });

    const avgPct = filteredSummaries.length > 0 ? pctSum / filteredSummaries.length : 100;
    return {
      totalSiswa: filteredSummaries.length,
      totalHadir,
      totalTerlambat,
      totalSakit,
      totalIzin,
      totalDispen,
      totalAlpa,
      flaggedBk,
      kritisBk,
      avgPct
    };
  }, [filteredSummaries]);

  const rombelStats = useMemo(() => {
    const map = new Map<
      string,
      { rombel: string; count: number; h: number; t: number; s: number; i: number; d: number; a: number; flagged: number; pctSum: number }
    >();
    filteredSummaries.forEach(sum => {
      const cur = map.get(sum.rombel) || {
        rombel: sum.rombel,
        count: 0,
        h: 0,
        t: 0,
        s: 0,
        i: 0,
        d: 0,
        a: 0,
        flagged: 0,
        pctSum: 0
      };
      cur.count++;
      cur.h += sum.hadir;
      cur.t += sum.terlambat;
      cur.s += sum.sakit;
      cur.i += sum.izin;
      cur.d += sum.dispensasi;
      cur.a += sum.alpa;
      if (sum.riskLevel !== 'AMAN') cur.flagged++;
      cur.pctSum += sum.persentaseHadir;
      map.set(sum.rombel, cur);
    });
    return Array.from(map.values()).sort((a, b) => a.rombel.localeCompare(b.rombel, 'id'));
  }, [filteredSummaries]);

  const updateCellStatus = (
    siswaId: string,
    isoDate: string,
    nextStatus: PresensiSiswaStatus,
    keterangan?: string
  ) => {
    if (!canEdit) return;
    const nextMap: PresensiSiswaMap = { ...attendanceMap };
    const studentRecs = nextMap[siswaId] ? { ...nextMap[siswaId] } : {};
    studentRecs[isoDate] = {
      ...studentRecs[isoDate],
      status: nextStatus,
      keterangan: keterangan !== undefined ? keterangan : studentRecs[isoDate]?.keterangan || '',
      sumber: 'manual',
      updatedAt: new Date().toISOString()
    };
    nextMap[siswaId] = studentRecs;
    setAttendanceMap(nextMap);
    saveStoredPresensiSiswaMap(nextMap);
  };

  const handleCycleCell = (siswaId: string, isoDate: string) => {
    if (!canEdit) return;
    const current = attendanceMap[siswaId]?.[isoDate]?.status;
    const next = cycleStudentStatus(current);
    updateCellStatus(siswaId, isoDate, next);
    setSelectedCell({ siswaId, isoDate });
  };

  const handleBulkMarkDay = (status: PresensiSiswaStatus) => {
    if (!canEdit) return;
    const iso = formatDateIso(selectedYear, selectedMonth, quickFillDay);
    const dow = getDayOfWeekFromIso(iso);
    if (dow === 0 || dow === 6 || holidayByDate.has(iso)) {
      showToast('warning', `Tanggal ${quickFillDay} ${NAMA_BULAN_ID[selectedMonth - 1]} adalah hari libur / akhir pekan.`);
      return;
    }
    const nextMap: PresensiSiswaMap = { ...attendanceMap };
    filteredSummaries.forEach(sum => {
      const studentRecs = nextMap[sum.siswa.id] ? { ...nextMap[sum.siswa.id] } : {};
      // Jangan timpa catatan Sakit/Izin/Dispensasi/Alpa yang sudah diinput manual jika status bulk Hadir
      if (status === 'HADIR' && studentRecs[iso] && studentRecs[iso].status !== 'HADIR') {
        return;
      }
      studentRecs[iso] = {
        status,
        sumber: 'manual',
        updatedAt: new Date().toISOString()
      };
      nextMap[sum.siswa.id] = studentRecs;
    });
    setAttendanceMap(nextMap);
    saveStoredPresensiSiswaMap(nextMap);
    appendAuditLog(
      'PRESENSI_SISWA_BULK',
      `Menandai ${filteredSummaries.length} siswa sebagai ${STATUS_SISWA_META[status].label} pada ${iso}.`
    );
    showToast(
      'success',
      `Berhasil mengisi ${STATUS_SISWA_META[status].shortLabel} untuk ${filteredSummaries.length} siswa pada tanggal ${quickFillDay} ${NAMA_BULAN_ID[selectedMonth - 1]}.`
    );
  };

  const handleImportQrLogs = () => {
    const res = importQrLogsIntoStudentAttendance(
      attendanceMap,
      activeSiswa,
      selectedYear,
      selectedMonth
    );
    if (res.importedCount === 0) {
      showToast(
        'warning',
        `Belum ada log scan QR kartu pelajar pada bulan ${NAMA_BULAN_ID[selectedMonth - 1]} ${selectedYear}.`
      );
      return;
    }
    setAttendanceMap(res.nextMap);
    saveStoredPresensiSiswaMap(res.nextMap);
    appendAuditLog(
      'PRESENSI_SISWA_SYNC_QR',
      `Mengimpor ${res.importedCount} log scan QR siswa ke matriks ${NAMA_BULAN_ID[selectedMonth - 1]} ${selectedYear}.`
    );
    showToast(
      'success',
      `Berhasil menarik ${res.importedCount} log scan QR kartu pelajar ke presensi bulan ini.`
    );
  };

  const handleUpdateBkField = (
    siswaId: string,
    patch: Partial<Pick<BkFollowUpRecord, 'status' | 'catatanBk' | 'tanggalTindakLanjut' | 'petugasBk'>>
  ) => {
    const key = getBkKey(monthKey, siswaId);
    const prev = bkMap[key];
    const nextRec: BkFollowUpRecord = {
      siswaId,
      monthKey,
      status: patch.status ?? prev?.status ?? 'belum_ditangani',
      catatanBk: patch.catatanBk ?? prev?.catatanBk ?? '',
      tanggalTindakLanjut: patch.tanggalTindakLanjut ?? prev?.tanggalTindakLanjut ?? '',
      petugasBk: patch.petugasBk ?? prev?.petugasBk ?? currentUser.name,
      updatedAt: new Date().toISOString()
    };
    const nextBk: PresensiSiswaBkMap = { ...bkMap, [key]: nextRec };
    setBkMap(nextBk);
    saveStoredPresensiSiswaBkMap(nextBk);
  };

  const handleSaveConfig = (nextCfg: PresensiSiswaConfig, message?: string) => {
    setConfig(nextCfg);
    saveStoredPresensiSiswaConfig(nextCfg);
    if (message) showToast('success', message);
  };

  const handleSyncSkbHolidays = () => {
    const res = mergeOfficialHolidays2026(config.holidays);
    handleSaveConfig(
      { ...config, holidays: res.merged },
      `Hari Libur Nasional & Cuti Bersama SKB 2026 disinkronkan (+${res.addedCount} baru, ${res.updatedCount} diperbarui).`
    );
  };

  const handleAddHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHolidayDate || !newHolidayName.trim()) return;
    const item: PresensiHolidayItem = {
      id: `hol-siswa-${Date.now()}`,
      date: newHolidayDate,
      name: newHolidayName.trim(),
      type: newHolidayType
    };
    const next = [...config.holidays.filter(h => h.date !== newHolidayDate), item].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    handleSaveConfig({ ...config, holidays: next }, `Hari libur "${item.name}" ditambahkan.`);
    setNewHolidayDate('');
    setNewHolidayName('');
  };

  const handleDeleteHoliday = (id: string) => {
    const next = config.holidays.filter(h => h.id !== id);
    handleSaveConfig({ ...config, holidays: next }, 'Hari libur berhasil dihapus.');
  };

  const handleClearMonthAttendance = () => {
    const prefix = `${monthKey}-`;
    const nextMap: PresensiSiswaMap = { ...attendanceMap };
    filteredSummaries.forEach(sum => {
      if (!nextMap[sum.siswa.id]) return;
      const kept: Record<string, (typeof nextMap)[string][string]> = {};
      Object.entries(nextMap[sum.siswa.id]).forEach(([d, rec]) => {
        if (!d.startsWith(prefix)) kept[d] = rec;
      });
      nextMap[sum.siswa.id] = kept;
    });
    setAttendanceMap(nextMap);
    saveStoredPresensiSiswaMap(nextMap);
    setConfirmClearMonth(false);
    appendAuditLog(
      'PRESENSI_SISWA_RESET',
      `Mengosongkan presensi bulan ${NAMA_BULAN_ID[selectedMonth - 1]} ${selectedYear} untuk ${filteredSummaries.length} siswa terfilter.`
    );
    showToast('success', `Data presensi bulan ${NAMA_BULAN_ID[selectedMonth - 1]} ${selectedYear} telah dikosongkan.`);
  };

  const handlePrint = (mode: PrintMode) => {
    setPrintMode(mode);
    setTimeout(() => window.print(), 100);
  };

  const handleExportExcel = () => {
    exportPresensiSiswaToExcel(
      filteredSummaries,
      attendanceMap,
      bkMap,
      config,
      selectedYear,
      selectedMonth,
      profile.namaSekolah
    );
    showToast('success', 'Laporan Excel Presensi Siswa & Monitor BK berhasil diunduh.');
  };

  const activeCellInfo = selectedCell
    ? {
        siswa: activeSiswa.find(s => s.id === selectedCell.siswaId),
        rec: attendanceMap[selectedCell.siswaId]?.[selectedCell.isoDate],
        isoDate: selectedCell.isoDate
      }
    : null;

  const pageCssSize =
    printMode === 'matrix'
      ? paperSize === 'F4'
        ? '330mm 215mm'
        : 'A4 landscape'
      : paperSize === 'F4'
      ? '215mm 330mm'
      : 'A4 portrait';

  return (
    <div className="space-y-4">
      <style>{`
        @media print {
          @page {
            size: ${pageCssSize};
            margin: 8mm 10mm;
          }
          html, body {
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body * {
            visibility: hidden !important;
          }
          #printable-presensi-siswa-sheet,
          #printable-presensi-siswa-sheet * {
            visibility: visible !important;
          }
          #printable-presensi-siswa-sheet {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            display: block !important;
            background: #ffffff !important;
          }
        }
      `}</style>

      {/* Top Workspace Header */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-emerald-700 shrink-0" />
              <h2 className="text-base font-bold text-slate-900">
                Presensi Siswa &amp; Monitoring BK / Kesiswaan
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Rekap kehadiran harian per rombel terintegrasi Libur Nasional &amp; Cuti Bersama SKB 2026, sinkron scan QR kartu pelajar, serta deteksi dini ketidakhadiran untuk pertimbangan BK &amp; kesiswaan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={selectedMonth}
              onChange={e => setSelectedMonth(Number(e.target.value))}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold text-slate-800"
              aria-label="Pilih Bulan"
            >
              {NAMA_BULAN_ID.map((nm, idx) => (
                <option key={nm} value={idx + 1}>
                  {nm}
                </option>
              ))}
            </select>
            <select
              value={selectedYear}
              onChange={e => setSelectedYear(Number(e.target.value))}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold text-slate-800"
              aria-label="Pilih Tahun"
            >
              {[2025, 2026, 2027].map(y => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <select
              value={paperSize}
              onChange={e => setPaperSize(e.target.value as PaperSize)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-medium text-slate-700"
              aria-label="Ukuran Kertas"
            >
              <option value="F4">Kertas F4</option>
              <option value="A4">Kertas A4</option>
            </select>

            <button
              type="button"
              onClick={handleImportQrLogs}
              className="px-3 py-1.5 rounded-lg bg-cyan-50 hover:bg-cyan-100 text-cyan-900 border border-cyan-300 font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Tarik Log QR</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filteredSummaries.length === 0}
              className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() => handlePrint('matrix')}
              disabled={filteredSummaries.length === 0}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-blue-700" />
              <span>Cetak Matriks</span>
            </button>
            <button
              type="button"
              onClick={() => handlePrint('bk_report')}
              disabled={filteredSummaries.length === 0}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Laporan BK</span>
            </button>
          </div>
        </div>

        {/* Toast feedback */}
        {feedback && (
          <div
            className={`px-3.5 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : feedback.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2 font-medium">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* KPI Summary Strip */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50/75 px-3 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Siswa Terpantau
            </div>
            <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
              {kpi.totalSiswa}{' '}
              <span className="text-[11px] font-medium text-slate-500">aktif</span>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/75 px-3 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Hari Belajar Efektif
            </div>
            <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
              {holidayStats.hariKerjaEfektif}{' '}
              <span className="text-[11px] font-medium text-slate-500">hari</span>
            </div>
            <div className="text-[10px] text-slate-500 truncate">
              {holidayStats.liburNasional} Libur Nas. &bull; {holidayStats.cutiBersama} Cuti Bersama
            </div>
          </div>

          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
              Rata-rata Kehadiran
            </div>
            <div className="text-lg font-extrabold text-emerald-800 tabular-nums mt-0.5">
              {kpi.avgPct.toFixed(1)}%
            </div>
            <div className="text-[10px] text-emerald-700">
              Target min. {config.thresholds.minKehadiranPct}%
            </div>
          </div>

          <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-900">
              S / I / A / Telat
            </div>
            <div className="text-sm font-extrabold text-slate-900 tabular-nums mt-1 flex flex-wrap gap-1.5">
              <span className="text-sky-700">S:{kpi.totalSakit}</span>
              <span className="text-indigo-700">I:{kpi.totalIzin}</span>
              <span className="text-rose-700">A:{kpi.totalAlpa}</span>
              <span className="text-amber-700">T:{kpi.totalTerlambat}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveTab('bk');
              setRiskFilter(kpi.flaggedBk > 0 ? 'flagged' : 'all');
            }}
            className={`text-left rounded-lg border px-3 py-2.5 transition-colors cursor-pointer ${
              kpi.kritisBk > 0
                ? 'border-rose-300 bg-rose-50 hover:bg-rose-100/80'
                : kpi.flaggedBk > 0
                ? 'border-amber-300 bg-amber-50 hover:bg-amber-100/80'
                : 'border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50'
            }`}
          >
            <div
              className={`text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 ${
                kpi.kritisBk > 0 ? 'text-rose-900' : kpi.flaggedBk > 0 ? 'text-amber-900' : 'text-emerald-800'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Pertimbangan BK</span>
            </div>
            <div
              className={`text-lg font-extrabold tabular-nums mt-0.5 ${
                kpi.kritisBk > 0 ? 'text-rose-800' : kpi.flaggedBk > 0 ? 'text-amber-800' : 'text-emerald-800'
              }`}
            >
              {kpi.flaggedBk}{' '}
              <span className="text-[11px] font-medium">siswa</span>
            </div>
            <div className="text-[10px] text-slate-600">
              {kpi.kritisBk > 0 ? `${kpi.kritisBk} kasus kritis / SP2–SP3` : 'Klik untuk tindak lanjut BK'}
            </div>
          </button>
        </div>

        {/* Sub-Tabs + Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="inline-flex p-1 bg-slate-100 rounded-lg border border-slate-200 text-xs font-semibold flex-wrap">
            {(
              [
                { id: 'matriks', label: 'Matriks Presensi Harian', icon: CalendarCheck },
                { id: 'bk', label: `Pertimbangan BK (${kpi.flaggedBk})`, icon: HeartHandshake },
                { id: 'rekap', label: 'Rekapitulasi & Kelas', icon: BarChart3 },
                { id: 'pengaturan', label: 'Pengaturan & Hari Libur', icon: Settings }
              ] as const
            ).map(tab => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 transition-colors cursor-pointer ${
                    active ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-emerald-700' : ''}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('kartu-pelajar')}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium flex items-center gap-1 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-emerald-700" />
                <span>Kartu Pelajar</span>
              </button>
            )}
            <div className="relative min-w-[190px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Cari siswa / NISN / rombel..."
                className="w-full pl-8 pr-2.5 py-1.5 border border-slate-300 rounded-lg bg-slate-50/50 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-600"
              />
            </div>
            <select
              value={tingkatFilter}
              onChange={e => {
                setTingkatFilter(e.target.value as TingkatFilter);
                setRombelFilter('all');
              }}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-medium text-slate-800"
            >
              <option value="all">Semua Jenjang</option>
              <option value="X">Kelas X</option>
              <option value="XI">Kelas XI</option>
              <option value="XII">Kelas XII</option>
            </select>
            <select
              value={rombelFilter}
              onChange={e => setRombelFilter(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-medium text-slate-800"
            >
              <option value="all">Semua Rombel</option>
              {availableRombels.map(r => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <select
              value={riskFilter}
              onChange={e => setRiskFilter(e.target.value as RiskFilter)}
              className="px-2.5 py-1.5 border border-amber-300 rounded-lg bg-amber-50 font-semibold text-amber-950"
            >
              <option value="all">Semua Status BK</option>
              <option value="flagged">Perlu Perhatian BK ({kpi.flaggedBk})</option>
              <option value="KRITIS">Kritis / SP2–SP3</option>
              <option value="PERINGATAN">Peringatan / SP1</option>
              <option value="PANTAU">Perlu Pantauan</option>
              <option value="AMAN">Aman / Tertib</option>
            </select>
          </div>
        </div>
      </div>

      {/* TAB 1: MATRIKS PRESENSI HARIAN */}
      {activeTab === 'matriks' && (
        <div className="no-print bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-800">Isi Cepat Tanggal:</span>
              <select
                value={quickFillDay}
                onChange={e => setQuickFillDay(Number(e.target.value))}
                className="px-2 py-1 border border-slate-300 rounded bg-white font-semibold"
              >
                {monthDays.map(d => (
                  <option key={d.day} value={d.day}>
                    {d.day} {NAMA_HARI_SINGKAT[d.dow]}
                    {d.holiday ? ` (${getHolidayTypeShortLabel(d.holiday.type)})` : d.isWeekend ? ' (Libur)' : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => handleBulkMarkDay('HADIR')}
                className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded font-semibold cursor-pointer"
              >
                Tandai Semua Hadir
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearMonth(true)}
                className="px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded font-medium flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Kosongkan Bulan Ini</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
              {(['HADIR', 'TERLAMBAT', 'SAKIT', 'IZIN', 'DISPENSASI', 'ALPA', 'LIBUR'] as PresensiSiswaStatus[]).map(
                st => (
                  <span
                    key={st}
                    className={`px-1.5 py-0.5 rounded font-bold ${STATUS_SISWA_META[st].badgeCls}`}
                    title={STATUS_SISWA_META[st].label}
                  >
                    {STATUS_SISWA_META[st].code}: {STATUS_SISWA_META[st].shortLabel}
                  </span>
                )
              )}
            </div>
          </div>

          {/* Inline Selected Cell Detail Bar */}
          {activeCellInfo && activeCellInfo.siswa && (
            <div className="px-4 py-2 bg-indigo-50/75 border-b border-indigo-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-indigo-950">{activeCellInfo.siswa.nama}</span>
                <span className="font-mono text-indigo-700">{activeCellInfo.isoDate}</span>
                {(['HADIR', 'TERLAMBAT', 'SAKIT', 'IZIN', 'DISPENSASI', 'ALPA'] as PresensiSiswaStatus[]).map(st => {
                  const active = activeCellInfo.rec?.status === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => updateCellStatus(activeCellInfo.siswa!.id, activeCellInfo.isoDate, st)}
                      className={`px-2 py-0.5 rounded font-bold border cursor-pointer ${
                        active
                          ? STATUS_SISWA_META[st].badgeCls + ' border-transparent'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {STATUS_SISWA_META[st].code}
                    </button>
                  );
                })}
                <input
                  type="text"
                  value={activeCellInfo.rec?.keterangan || ''}
                  onChange={e =>
                    updateCellStatus(
                      activeCellInfo.siswa!.id,
                      activeCellInfo.isoDate,
                      activeCellInfo.rec?.status || 'HADIR',
                      e.target.value
                    )
                  }
                  placeholder="Catatan (mis. surat dokter / dispensasi lomba)..."
                  className="px-2.5 py-1 border border-indigo-300 rounded bg-white text-[11px] min-w-[220px]"
                />
              </div>
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                className="text-indigo-700 hover:text-indigo-950 font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {filteredSummaries.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-500">
              Tidak ada siswa aktif yang sesuai filter saat ini.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[600px]">
              <table className="w-full border-collapse text-[11px]">
                <thead className="sticky top-0 z-20 bg-slate-100 text-slate-700">
                  <tr>
                    <th className="sticky left-0 z-30 bg-slate-100 border-b border-r border-slate-300 px-2 py-2 w-9 text-center">
                      No
                    </th>
                    <th className="sticky left-9 z-30 bg-slate-100 border-b border-r border-slate-300 px-2.5 py-2 min-w-[190px] text-left">
                      Nama Siswa &amp; Rombel
                    </th>
                    {monthDays.map(d => (
                      <th
                        key={d.day}
                        title={
                          d.holiday
                            ? `${getHolidayTypeLabel(d.holiday.type)}: ${d.holiday.name}`
                            : `${d.day} ${NAMA_BULAN_ID[selectedMonth - 1]} ${selectedYear} (${NAMA_HARI_SINGKAT[d.dow]})`
                        }
                        className={`border-b border-r border-slate-200 px-0.5 py-1.5 min-w-[26px] text-center font-bold ${
                          d.holiday
                            ? d.holiday.type === 'CUTI_BERSAMA'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-rose-100 text-rose-900'
                            : d.isWeekend
                            ? 'bg-slate-200/85 text-slate-500'
                            : 'bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div>{d.day}</div>
                        <div className="text-[9px] font-medium opacity-80">
                          {d.holiday ? getHolidayTypeShortLabel(d.holiday.type) : NAMA_HARI_SINGKAT[d.dow][0]}
                        </div>
                      </th>
                    ))}
                    <th className="border-b border-r border-slate-300 bg-emerald-50 px-1.5 py-2 w-8 text-center text-emerald-900">H</th>
                    <th className="border-b border-r border-slate-300 bg-amber-50 px-1.5 py-2 w-8 text-center text-amber-900">T</th>
                    <th className="border-b border-r border-slate-300 bg-sky-50 px-1.5 py-2 w-8 text-center text-sky-900">S</th>
                    <th className="border-b border-r border-slate-300 bg-indigo-50 px-1.5 py-2 w-8 text-center text-indigo-900">I</th>
                    <th className="border-b border-r border-slate-300 bg-teal-50 px-1.5 py-2 w-8 text-center text-teal-900">D</th>
                    <th className="border-b border-r border-slate-300 bg-rose-50 px-1.5 py-2 w-8 text-center text-rose-900">A</th>
                    <th className="border-b border-r border-slate-300 bg-slate-100 px-2 py-2 w-12 text-center">%</th>
                    <th className="border-b border-slate-300 bg-slate-100 px-2 py-2 min-w-[92px] text-center">
                      BK
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSummaries.map((sum, idx) => (
                    <tr
                      key={sum.siswa.id}
                      className={`hover:bg-slate-50 ${BK_RISK_META[sum.riskLevel].rowBg}`}
                    >
                      <td className="sticky left-0 z-10 bg-white border-b border-r border-slate-200 px-2 py-1.5 text-center font-mono text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="sticky left-9 z-10 bg-white border-b border-r border-slate-200 px-2.5 py-1.5">
                        <div className="font-bold text-slate-900 truncate max-w-[180px]">
                          {sum.siswa.nama}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {sum.rombel} &bull; {sum.siswa.nisn || '-'}
                        </div>
                      </td>
                      {monthDays.map(d => {
                        const isOff = d.isWeekend || Boolean(d.holiday);
                        if (isOff) {
                          return (
                            <td
                              key={d.day}
                              title={d.holiday ? `${getHolidayTypeLabel(d.holiday.type)}: ${d.holiday.name}` : 'Akhir Pekan'}
                              className={`border-b border-r border-slate-200 text-center font-bold text-[10px] ${
                                d.holiday
                                  ? d.holiday.type === 'CUTI_BERSAMA'
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'bg-rose-50 text-rose-600'
                                  : 'bg-slate-100 text-slate-400'
                              }`}
                            >
                              {d.holiday ? getHolidayTypeShortLabel(d.holiday.type) : '·'}
                            </td>
                          );
                        }
                        const rec = attendanceMap[sum.siswa.id]?.[d.iso];
                        const meta = rec ? STATUS_SISWA_META[rec.status] : null;
                        const isSelected =
                          selectedCell?.siswaId === sum.siswa.id && selectedCell?.isoDate === d.iso;
                        return (
                          <td
                            key={d.day}
                            className={`border-b border-r border-slate-200 p-0 text-center ${
                              meta ? `${meta.cellBg} ${meta.cellText}` : 'bg-white'
                            } ${isSelected ? 'ring-2 ring-inset ring-indigo-600' : ''}`}
                          >
                            <button
                              type="button"
                              onClick={() => handleCycleCell(sum.siswa.id, d.iso)}
                              title={
                                rec
                                  ? `${meta?.label}${rec.jamMasuk ? ` (${rec.jamMasuk})` : ''}${rec.keterangan ? ` — ${rec.keterangan}` : ''} (Klik untuk ganti)`
                                  : 'Klik untuk mengisi status kehadiran'
                              }
                              className="w-full h-8 font-bold text-[11px] flex items-center justify-center cursor-pointer hover:brightness-95"
                            >
                              {meta ? meta.code : ''}
                            </button>
                          </td>
                        );
                      })}
                      <td className="border-b border-r border-slate-200 text-center font-mono font-bold text-emerald-800 bg-emerald-50/40">
                        {sum.hadir}
                      </td>
                      <td className="border-b border-r border-slate-200 text-center font-mono font-bold text-amber-800 bg-amber-50/40">
                        {sum.terlambat}
                      </td>
                      <td className="border-b border-r border-slate-200 text-center font-mono font-bold text-sky-800 bg-sky-50/40">
                        {sum.sakit}
                      </td>
                      <td className="border-b border-r border-slate-200 text-center font-mono font-bold text-indigo-800 bg-indigo-50/40">
                        {sum.izin}
                      </td>
                      <td className="border-b border-r border-slate-200 text-center font-mono font-bold text-teal-800 bg-teal-50/40">
                        {sum.dispensasi}
                      </td>
                      <td className="border-b border-r border-slate-200 text-center font-mono font-bold text-rose-800 bg-rose-50/40">
                        {sum.alpa}
                      </td>
                      <td className="border-b border-r border-slate-200 text-center font-mono font-bold tabular-nums">
                        {sum.persentaseHadir.toFixed(0)}%
                      </td>
                      <td className="border-b border-slate-200 px-1.5 text-center">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${BK_RISK_META[sum.riskLevel].badgeCls}`}
                        >
                          {sum.riskLevel}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-600 flex flex-wrap justify-between gap-2">
            <span>
              Klik sel tanggal untuk mengubah status secara berurutan (<strong>H &rarr; T &rarr; S &rarr; I &rarr; D &rarr; A</strong>) atau isi keterangan di panel atas tabel.
            </span>
            <span className="font-mono font-semibold">
              Libur Nasional &amp; Cuti Bersama SKB 2026 otomatis dikecualikan dari hari efektif.
            </span>
          </div>
        </div>
      )}

      {/* TAB 2: PERTIMBANGAN BK & KESISWAAN */}
      {activeTab === 'bk' && (
        <div className="no-print bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-amber-50/55 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <HeartHandshake className="w-4 h-4 text-amber-700" />
                <span>Daftar Pertimbangan &amp; Tindak Lanjut BK / Kesiswaan</span>
              </h3>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Diurutkan otomatis dari tingkat risiko tertinggi berdasarkan ambang batas: Alpa SP1 ({config.thresholds.alpaSp1} hr), SP2 ({config.thresholds.alpaSp2} hr), SP3 ({config.thresholds.alpaSp3} hr), Terlambat ({config.thresholds.terlambatWarn}&times;), Sakit ({config.thresholds.sakitHomeVisit} hr).
              </p>
            </div>
            <button
              type="button"
              onClick={() => handlePrint('bk_report')}
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Rekap BK</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-100 text-slate-700 border-b border-slate-300">
                <tr>
                  <th className="px-3 py-2.5 text-left w-10">No</th>
                  <th className="px-3 py-2.5 text-left min-w-[180px]">Siswa &amp; Rombel</th>
                  <th className="px-3 py-2.5 text-center min-w-[140px]">Ringkasan ({NAMA_BULAN_ID[selectedMonth - 1]})</th>
                  <th className="px-3 py-2.5 text-left min-w-[210px]">Indikator &amp; Rekomendasi BK</th>
                  <th className="px-3 py-2.5 text-left min-w-[170px]">Status Tindak Lanjut</th>
                  <th className="px-3 py-2.5 text-left min-w-[220px]">Catatan BK / Wali Kelas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {bkPrioritizedSummaries.map((sum, idx) => {
                  const bkRec = bkMap[getBkKey(monthKey, sum.siswa.id)];
                  const curStatus: BkFollowUpStatus = bkRec?.status || 'belum_ditangani';
                  return (
                    <tr key={sum.siswa.id} className={BK_RISK_META[sum.riskLevel].rowBg}>
                      <td className="px-3 py-3 text-slate-500 font-mono align-top">{idx + 1}</td>
                      <td className="px-3 py-3 align-top">
                        <div className="font-bold text-slate-900">{sum.siswa.nama}</div>
                        <div className="text-[11px] text-slate-600">
                          {sum.rombel} &bull; NISN: {sum.siswa.nisn || '-'}
                        </div>
                        <span
                          className={`inline-block mt-1.5 px-2 py-0.5 rounded border text-[10px] font-bold ${BK_RISK_META[sum.riskLevel].badgeCls}`}
                        >
                          {BK_RISK_META[sum.riskLevel].label}
                        </span>
                      </td>
                      <td className="px-3 py-3 align-top text-center">
                        <div className="font-mono font-extrabold text-sm text-slate-900">
                          {sum.persentaseHadir.toFixed(1)}%
                        </div>
                        <div className="flex flex-wrap justify-center gap-1 mt-1 text-[10px] font-mono font-bold">
                          <span className="px-1 rounded bg-emerald-100 text-emerald-800">H:{sum.hadir}</span>
                          <span className="px-1 rounded bg-amber-100 text-amber-800">T:{sum.terlambat}</span>
                          <span className="px-1 rounded bg-sky-100 text-sky-800">S:{sum.sakit}</span>
                          <span className="px-1 rounded bg-indigo-100 text-indigo-800">I:{sum.izin}</span>
                          <span className="px-1 rounded bg-rose-100 text-rose-800">A:{sum.alpa}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3 align-top space-y-1">
                        {sum.riskReasons.length > 0 ? (
                          <ul className="list-disc list-inside text-[11px] font-semibold text-rose-800 space-y-0.5">
                            {sum.riskReasons.map((r, i) => (
                              <li key={i}>{r}</li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-[11px] text-emerald-700 font-medium">
                            Tidak ada pelanggaran ambang ketidakhadiran.
                          </span>
                        )}
                        <p className="text-[11px] text-slate-600 leading-snug pt-0.5">
                          <strong>Saran:</strong> {sum.rekomendasiBk}
                        </p>
                      </td>
                      <td className="px-3 py-3 align-top space-y-1.5">
                        <select
                          value={curStatus}
                          onChange={e =>
                            handleUpdateBkField(sum.siswa.id, {
                              status: e.target.value as BkFollowUpStatus
                            })
                          }
                          className={`w-full px-2 py-1 rounded border text-[11px] font-semibold ${BK_FOLLOWUP_META[curStatus].badgeCls}`}
                        >
                          {Object.entries(BK_FOLLOWUP_META).map(([k, m]) => (
                            <option key={k} value={k}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="date"
                          value={bkRec?.tanggalTindakLanjut || ''}
                          onChange={e =>
                            handleUpdateBkField(sum.siswa.id, { tanggalTindakLanjut: e.target.value })
                          }
                          className="w-full px-2 py-1 border border-slate-300 rounded text-[11px] bg-white"
                          title="Tanggal Tindak Lanjut BK"
                        />
                        <input
                          type="text"
                          value={bkRec?.petugasBk || ''}
                          onChange={e => handleUpdateBkField(sum.siswa.id, { petugasBk: e.target.value })}
                          placeholder="Nama Guru BK / Wali"
                          className="w-full px-2 py-1 border border-slate-300 rounded text-[11px] bg-white"
                        />
                      </td>
                      <td className="px-3 py-3 align-top">
                        <textarea
                          rows={3}
                          value={bkRec?.catatanBk || ''}
                          onChange={e => handleUpdateBkField(sum.siswa.id, { catatanBk: e.target.value })}
                          placeholder="Hasil konseling, konfirmasi orang tua, rencana pembinaan..."
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-[11px] bg-white resize-y focus:outline-none focus:ring-1 focus:ring-emerald-600"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: REKAPITULASI & KELAS */}
      {activeTab === 'rekap' && (
        <div className="no-print grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-700" />
              <span>Rekap Kehadiran per Rombel ({NAMA_BULAN_ID[selectedMonth - 1]} {selectedYear})</span>
            </h3>
            <div className="space-y-3">
              {rombelStats.map(r => {
                const avg = r.pctSum / Math.max(1, r.count);
                return (
                  <div key={r.rombel} className="border border-slate-200 rounded-lg p-3 space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-slate-900">{r.rombel}</span>
                        <span className="text-slate-500 ml-2">({r.count} siswa)</span>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[11px] font-bold">
                        <span className="text-sky-700">S:{r.s}</span>
                        <span className="text-indigo-700">I:{r.i}</span>
                        <span className="text-rose-700">A:{r.a}</span>
                        <span className="text-amber-700">T:{r.t}</span>
                        {r.flagged > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800">
                            {r.flagged} BK
                          </span>
                        )}
                        <span className="text-emerald-800">{avg.toFixed(1)}%</span>
                      </div>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          avg >= config.thresholds.minKehadiranPct
                            ? 'bg-emerald-500'
                            : avg >= 80
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(0, avg))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              {rombelStats.length === 0 && (
                <div className="text-xs text-slate-500 text-center py-6">
                  Belum ada data rombel untuk filter ini.
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-rose-700" />
              <span>Libur Nasional &amp; Cuti Bersama Bulan Ini</span>
            </h3>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="bg-slate-50 border border-slate-200 rounded p-2">
                <div className="text-slate-500">Akhir Pekan</div>
                <div className="text-base font-extrabold text-slate-800">{holidayStats.akhirPekan} hari</div>
              </div>
              <div className="bg-emerald-50 border border-emerald-200 rounded p-2">
                <div className="text-emerald-700">Hari Efektif</div>
                <div className="text-base font-extrabold text-emerald-800">
                  {holidayStats.hariKerjaEfektif} hari
                </div>
              </div>
            </div>
            <div className="divide-y divide-slate-100 text-xs max-h-[360px] overflow-y-auto">
              {holidayStats.items.length === 0 ? (
                <div className="py-4 text-slate-500 text-center">
                  Tidak ada hari libur nasional atau cuti bersama pada bulan ini.
                </div>
              ) : (
                holidayStats.items.map(h => (
                  <div key={h.id} className="py-2 flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900">{h.name}</div>
                      <div className="font-mono text-[10.5px] text-slate-500">{h.date}</div>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                        h.type === 'CUTI_BERSAMA'
                          ? 'bg-amber-100 text-amber-800'
                          : h.type === 'INSTITUSIONAL'
                          ? 'bg-indigo-100 text-indigo-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {getHolidayTypeLabel(h.type)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PENGATURAN & HARI LIBUR */}
      {activeTab === 'pengaturan' && (
        <div className="no-print grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              Ambang Batas Pertimbangan BK &amp; Penandatangan Laporan
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {[
                { key: 'alpaPantau', label: 'Alpa Pantauan (hari)' },
                { key: 'alpaSp1', label: 'Alpa SP1 / Panggilan (hari)' },
                { key: 'alpaSp2', label: 'Alpa SP2 (hari)' },
                { key: 'alpaSp3', label: 'Alpa SP3 / Berat (hari)' },
                { key: 'terlambatWarn', label: 'Batas Terlambat (×)' },
                { key: 'sakitHomeVisit', label: 'Batas Sakit Home Visit (hari)' },
                { key: 'minKehadiranPct', label: 'Target Min. Kehadiran (%)' }
              ].map(field => (
                <label key={field.key} className="space-y-1 block">
                  <span className="font-semibold text-slate-700">{field.label}</span>
                  <input
                    type="number"
                    min={0}
                    max={field.key === 'minKehadiranPct' ? 100 : 31}
                    value={config.thresholds[field.key as keyof typeof config.thresholds]}
                    onChange={e =>
                      handleSaveConfig({
                        ...config,
                        thresholds: {
                          ...config.thresholds,
                          [field.key]: Number(e.target.value) || 0
                        }
                      })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono font-bold text-slate-900"
                  />
                </label>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100">
              <label className="space-y-1 block">
                <span className="font-semibold text-slate-700">Nama Koordinator BK</span>
                <input
                  type="text"
                  value={config.namaGuruBk}
                  onChange={e => handleSaveConfig({ ...config, namaGuruBk: e.target.value })}
                  placeholder="Nama Guru BK"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                />
              </label>
              <label className="space-y-1 block">
                <span className="font-semibold text-slate-700">NIP Koordinator BK</span>
                <input
                  type="text"
                  value={config.nipGuruBk}
                  onChange={e => handleSaveConfig({ ...config, nipGuruBk: e.target.value })}
                  placeholder="NIP."
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
                />
              </label>
              <label className="space-y-1 block">
                <span className="font-semibold text-slate-700">Nama Waka Kesiswaan</span>
                <input
                  type="text"
                  value={config.namaWakaKesiswaan}
                  onChange={e => handleSaveConfig({ ...config, namaWakaKesiswaan: e.target.value })}
                  placeholder="Nama Waka Kesiswaan"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                />
              </label>
              <label className="space-y-1 block">
                <span className="font-semibold text-slate-700">NIP Waka Kesiswaan</span>
                <input
                  type="text"
                  value={config.nipWakaKesiswaan}
                  onChange={e => handleSaveConfig({ ...config, nipWakaKesiswaan: e.target.value })}
                  placeholder="NIP."
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
                />
              </label>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Hari Libur Nasional &amp; Cuti Bersama ({config.holidays.length})
              </h3>
              <button
                type="button"
                onClick={handleSyncSkbHolidays}
                className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-300 rounded font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sinkron SKB 2026 ({DEFAULT_HOLIDAYS_2026.length})</span>
              </button>
            </div>

            <form onSubmit={handleAddHoliday} className="grid grid-cols-1 sm:grid-cols-[135px_1fr_130px_auto] gap-2">
              <input
                type="date"
                required
                value={newHolidayDate}
                onChange={e => setNewHolidayDate(e.target.value)}
                className="px-2 py-1.5 border border-slate-300 rounded"
              />
              <input
                type="text"
                required
                value={newHolidayName}
                onChange={e => setNewHolidayName(e.target.value)}
                placeholder="Nama libur sekolah / khusus"
                className="px-2.5 py-1.5 border border-slate-300 rounded"
              />
              <select
                value={newHolidayType}
                onChange={e => setNewHolidayType(e.target.value as PresensiHolidayItem['type'])}
                className="px-2 py-1.5 border border-slate-300 rounded bg-white"
              >
                <option value="INSTITUSIONAL">Institusional</option>
                <option value="NASIONAL">Nasional</option>
                <option value="CUTI_BERSAMA">Cuti Bersama</option>
              </select>
              <button
                type="submit"
                className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah</span>
              </button>
            </form>

            <div className="max-h-[300px] overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {config.holidays.map(h => (
                <div key={h.id} className="px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{h.name}</div>
                    <div className="text-[10.5px] font-mono text-slate-500">
                      {h.date} &bull; {getHolidayTypeLabel(h.type)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteHoliday(h.id)}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    title="Hapus Hari Libur"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Clear Month Modal (no window.confirm) */}
      {confirmClearMonth && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-5 space-y-4 text-xs">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Kosongkan Presensi Bulan {NAMA_BULAN_ID[selectedMonth - 1]} {selectedYear}?
                </h3>
                <p className="text-slate-600 mt-1">
                  Tindakan ini akan menghapus catatan presensi bulan berjalan untuk{' '}
                  <strong>{filteredSummaries.length} siswa</strong> yang sedang difilter. Catatan BK tetap tersimpan.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConfirmClearMonth(false)}
                className="px-3.5 py-1.5 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleClearMonthAttendance}
                className="px-4 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-bold cursor-pointer"
              >
                Ya, Kosongkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dedicated Hidden-on-Screen Printable Sheet */}
      <div id="printable-presensi-siswa-sheet" className="hidden print:block text-black">
        <OfficialKopSurat profile={profile} dense />
        {printMode === 'matrix' ? (
          <div className="space-y-2 mt-2">
            <div className="text-center">
              <div className="text-sm font-black uppercase tracking-wide">
                Daftar Hadir &amp; Rekapitulasi Presensi Peserta Didik
              </div>
              <div className="text-[10.5px]">
                Bulan: {NAMA_BULAN_ID[selectedMonth - 1]} {selectedYear} &bull; Filter:{' '}
                {rombelFilter !== 'all' ? rombelFilter : tingkatFilter !== 'all' ? `Kelas ${tingkatFilter}` : 'Semua Rombel'}{' '}
                &bull; Hari Efektif: {holidayStats.hariKerjaEfektif} hari (Libur Nas: {holidayStats.liburNasional}, Cuti Bersama: {holidayStats.cutiBersama})
              </div>
            </div>

            <table className="w-full border-collapse text-[8pt]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-700 px-1 py-0.5">No</th>
                  <th className="border border-slate-700 px-1 py-0.5 text-left">Nama Siswa</th>
                  <th className="border border-slate-700 px-1 py-0.5">Kls</th>
                  {monthDays.map(d => (
                    <th
                      key={d.day}
                      className={`border border-slate-700 px-0.5 py-0.5 w-[5.5mm] ${
                        d.holiday ? 'bg-rose-100' : d.isWeekend ? 'bg-slate-200' : ''
                      }`}
                    >
                      {d.day}
                    </th>
                  ))}
                  <th className="border border-slate-700 px-0.5">H</th>
                  <th className="border border-slate-700 px-0.5">T</th>
                  <th className="border border-slate-700 px-0.5">S</th>
                  <th className="border border-slate-700 px-0.5">I</th>
                  <th className="border border-slate-700 px-0.5">D</th>
                  <th className="border border-slate-700 px-0.5">A</th>
                  <th className="border border-slate-700 px-1">%</th>
                </tr>
              </thead>
              <tbody>
                {filteredSummaries.map((sum, idx) => (
                  <tr key={`pr-m-${sum.siswa.id}`}>
                    <td className="border border-slate-700 px-1 py-0.5 text-center">{idx + 1}</td>
                    <td className="border border-slate-700 px-1 py-0.5 truncate max-w-[145px]">
                      {sum.siswa.nama}
                    </td>
                    <td className="border border-slate-700 px-1 py-0.5 text-center">{sum.rombel}</td>
                    {monthDays.map(d => {
                      if (d.isWeekend || d.holiday) {
                        return (
                          <td
                            key={d.day}
                            className={`border border-slate-700 text-center font-bold ${
                              d.holiday ? 'bg-rose-50' : 'bg-slate-200'
                            }`}
                          >
                            {d.holiday ? getHolidayTypeShortLabel(d.holiday.type) : ''}
                          </td>
                        );
                      }
                      const rec = attendanceMap[sum.siswa.id]?.[d.iso];
                      return (
                        <td key={d.day} className="border border-slate-700 text-center">
                          {rec ? STATUS_SISWA_META[rec.status].code : ''}
                        </td>
                      );
                    })}
                    <td className="border border-slate-700 text-center">{sum.hadir}</td>
                    <td className="border border-slate-700 text-center">{sum.terlambat}</td>
                    <td className="border border-slate-700 text-center">{sum.sakit}</td>
                    <td className="border border-slate-700 text-center">{sum.izin}</td>
                    <td className="border border-slate-700 text-center">{sum.dispensasi}</td>
                    <td className="border border-slate-700 text-center font-bold">{sum.alpa}</td>
                    <td className="border border-slate-700 text-center">{sum.persentaseHadir.toFixed(0)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-between text-[8.5pt] pt-4">
              <div className="w-1/3 text-center">
                <div>Koordinator BK,</div>
                <div className="h-12" />
                <div className="font-bold underline">{config.namaGuruBk || '..................................'}</div>
                <div>NIP. {config.nipGuruBk || '............................'}</div>
              </div>
              <div className="w-1/3 text-center">
                <div>Waka Kesiswaan,</div>
                <div className="h-12" />
                <div className="font-bold underline">{config.namaWakaKesiswaan || '..................................'}</div>
                <div>NIP. {config.nipWakaKesiswaan || '............................'}</div>
              </div>
              <div className="w-1/3 text-center">
                <div>{profile.kota || 'Surabaya'}, {new Date().getDate()} {NAMA_BULAN_ID[selectedMonth - 1]} {selectedYear}</div>
                <div>Kepala {profile.namaSekolah},</div>
                <div className="my-0.5">
                  <AlignedKsSignatureStamp
                    profile={profile}
                    fallbackTtdKsUrl={fallbackTtdKsUrl}
                    fallbackStempelUrl={fallbackStempelUrl}
                    size="xs"
                  />
                </div>
                <div className="font-bold underline">{profile.kepalaSekolah || 'TRI KURNIAWATI, M.Pd.'}</div>
                <div>NIP. {profile.nipKepalaSekolah || '197203251997032003'}</div>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3 mt-2">
            <div className="text-center">
              <div className="text-sm font-black uppercase tracking-wide">
                Laporan Monitoring Ketidakhadiran &amp; Pertimbangan BK / Kesiswaan
              </div>
              <div className="text-[10.5px]">
                Periode: {NAMA_BULAN_ID[selectedMonth - 1]} {selectedYear} &bull; Total Siswa Terpantau: {filteredSummaries.length} &bull; Perlu Perhatian BK: {kpi.flaggedBk} siswa
              </div>
            </div>

            <table className="w-full border-collapse text-[8.5pt]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-700 px-1.5 py-1">No</th>
                  <th className="border border-slate-700 px-1.5 py-1 text-left">Nama / NISN</th>
                  <th className="border border-slate-700 px-1.5 py-1">Rombel</th>
                  <th className="border border-slate-700 px-1.5 py-1">S / I / A / T</th>
                  <th className="border border-slate-700 px-1.5 py-1">%</th>
                  <th className="border border-slate-700 px-1.5 py-1 text-left">Kategori &amp; Indikator</th>
                  <th className="border border-slate-700 px-1.5 py-1 text-left">Tindak Lanjut &amp; Catatan BK</th>
                </tr>
              </thead>
              <tbody>
                {bkPrioritizedSummaries
                  .filter(s => s.riskLevel !== 'AMAN' || bkMap[getBkKey(monthKey, s.siswa.id)]?.catatanBk)
                  .map((sum, idx) => {
                    const bk = bkMap[getBkKey(monthKey, sum.siswa.id)];
                    return (
                      <tr key={`pr-bk-${sum.siswa.id}`}>
                        <td className="border border-slate-700 px-1.5 py-1 text-center">{idx + 1}</td>
                        <td className="border border-slate-700 px-1.5 py-1">
                          <div className="font-bold">{sum.siswa.nama}</div>
                          <div className="font-mono text-[7.5pt]">{sum.siswa.nisn || '-'}</div>
                        </td>
                        <td className="border border-slate-700 px-1.5 py-1 text-center">{sum.rombel}</td>
                        <td className="border border-slate-700 px-1.5 py-1 text-center font-mono">
                          {sum.sakit}/{sum.izin}/{sum.alpa}/{sum.terlambat}
                        </td>
                        <td className="border border-slate-700 px-1.5 py-1 text-center font-mono">
                          {sum.persentaseHadir.toFixed(1)}%
                        </td>
                        <td className="border border-slate-700 px-1.5 py-1">
                          <div className="font-bold">{BK_RISK_META[sum.riskLevel].label}</div>
                          <div>{sum.riskReasons.join('; ') || '-'}</div>
                        </td>
                        <td className="border border-slate-700 px-1.5 py-1">
                          <div className="font-semibold">
                            {bk ? BK_FOLLOWUP_META[bk.status].label : 'Belum Ditangani'}
                            {bk?.tanggalTindakLanjut ? ` (${bk.tanggalTindakLanjut})` : ''}
                          </div>
                          <div>{bk?.catatanBk || sum.rekomendasiBk}</div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>

            <div className="flex justify-between text-[8.5pt] pt-6">
              <div className="w-1/3 text-center">
                <div>Koordinator BK,</div>
                <div className="h-14" />
                <div className="font-bold underline">{config.namaGuruBk || '..................................'}</div>
                <div>NIP. {config.nipGuruBk || '............................'}</div>
              </div>
              <div className="w-1/3 text-center">
                <div>Waka Kesiswaan,</div>
                <div className="h-14" />
                <div className="font-bold underline">{config.namaWakaKesiswaan || '..................................'}</div>
                <div>NIP. {config.nipWakaKesiswaan || '............................'}</div>
              </div>
              <div className="w-1/3 text-center">
                <div>{profile.kota || 'Surabaya'}, {new Date().getDate()} {NAMA_BULAN_ID[selectedMonth - 1]} {selectedYear}</div>
                <div>Kepala {profile.namaSekolah},</div>
                <div className="my-0.5">
                  <AlignedKsSignatureStamp
                    profile={profile}
                    fallbackTtdKsUrl={fallbackTtdKsUrl}
                    fallbackStempelUrl={fallbackStempelUrl}
                    size="sm"
                  />
                </div>
                <div className="font-bold underline">{profile.kepalaSekolah || 'TRI KURNIAWATI, M.Pd.'}</div>
                <div>NIP. {profile.nipKepalaSekolah || '197203251997032003'}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
