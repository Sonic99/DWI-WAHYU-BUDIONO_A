import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DailyPresensiRecord,
  EmployeeMonthlyPresensiSummary,
  Guru,
  PresensiBuktiIzinItem,
  PresensiConfig,
  PresensiEmployeeItem,
  PresensiHolidayItem,
  PresensiMonthlyRepoItem,
  PresensiStatusType,
  SchoolProfile,
  Tendik,
  User
} from '../types';
import {
  appendAuditLog,
  markModulesDummyPurged,
  saveStoredPresensiBukti,
  saveStoredPresensiConfig
} from '../services/storageService';
import {
  applyBkdExcelImportToDatabase,
  archiveMonthToDatabase,
  bootstrapPresensiDatabase,
  clearDatabasePeriodOrAll,
  persistActivePresensiDatabase,
  repairAndCompactPresensiDb,
  resolvePresensiPeriodSwitch,
  syncPresensiDatabaseFromIdb
} from '../services/presensiDatabase';
import {
  buildNormalizedDailyRecord,
  calculateEmployeeMonthlySummary,
  deduplicatePresensiEmployees,
  downloadPresensiExcelTemplate,
  evaluateAttendancePredicate,
  evaluateEarlyLeaveMinutes,
  evaluateLatenessStatus,
  exportPresensiToCSV,
  exportPresensiToExcel,
  formatDateIso,
  getDayOfWeekFromIso,
  getDaysInMonth,
  getDefaultJamDinasForDate,
  getHolidayTypeLabel,
  getHolidayTypeShortLabel,
  getLupaAbsenSubType,
  getMonthHolidayStats,
  isZeroTimeValue,
  mergeOfficialHolidays2026,
  NAMA_BULAN_ID,
  NAMA_HARI_SINGKAT,
  normalizePresensiAtasanJabatan,
  normalizeTime24Wib,
  purgeSeededDummyAttendanceWithReport,
  recalculateAttendanceMapWithConfig,
  recalculateEmployeeRecordsWithConfig,
  reconcileHolidayChangesInAttendanceMap,
  remapAttendanceMapByEmployeeAliases,
  resolvePresensiSignatureDateLabel,
  resolvePresensiStatusMeta,
  sanitizeHolidaysInAttendanceMap,
  STATUS_PRESENSI_META,
  syncEmployeesFromGtkDatabase
} from '../utils/presensiBkd';
import { OfficialKopSurat } from './OfficialKopSurat';
import {
  OfficialMergedSignatureBlock,
  PresensiIndividualReportModal
} from './PresensiIndividualReportModal';
import { PresensiMonthlyTrendChart } from './PresensiMonthlyTrendChart';
import { Time24WibInput } from './Time24WibInput';
import { resolveDirectImageUrl } from './ExamCardBarcode';
import { PrintTypographyBar } from './PrintTypographyBar';
import {
  getPrintTypographyStyleVars,
  getScopedPrintTypographyCss,
  getStoredPrintTypography,
  PrintTypographySettings,
  saveStoredPrintTypography
} from '../utils/printTypography';
import {
  deletePresensiMonthlyRepoItem,
  downloadPresensiMonthlyRepoRawExcel,
  updatePresensiMonthlyRepoMeta
} from '../services/presensiRepoStorage';
import { PresensiMonthlyRepoModal } from './PresensiMonthlyRepoModal';
import { PresensiKsAnalysisModal } from './PresensiKsAnalysisModal';
import {
  Archive,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  FileCheck2,
  FileSpreadsheet,
  FileUp,
  Filter,
  IdCard,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Settings,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X
} from 'lucide-react';

interface KehadiranPegawaiViewProps {
  profile: SchoolProfile;
  currentUser: User;
  guruList: Guru[];
  tendikList: Tendik[];
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
}

type PrintTargetMode = 'matrix' | 'individual' | 'ks_analysis';
type PrintPaperSize = 'F4' | 'A4';

class ChartSafeBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white rounded-xl border border-slate-200 p-4 text-xs text-slate-600 print:hidden">
          Grafik tren bulanan tidak dapat dimuat sementara. Data tabel presensi tetap aktif di bawah.
        </div>
      );
    }
    return this.props.children;
  }
}

const formatRupiah = (n: number): string =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(Math.round(n || 0));

interface DayColumnMeta {
  day: number;
  dateStr: string;
  dow: number;
  dayName: string;
  isWeekend: boolean;
  holiday?: PresensiHolidayItem;
}

interface PresensiMatrixRowProps {
  idx: number;
  sum: EmployeeMonthlyPresensiSummary;
  empRecs: Record<string, DailyPresensiRecord>;
  dayColumns: DayColumnMeta[];
  onOpenCellEdit: (emp: PresensiEmployeeItem, dateStr: string) => void;
  onOpenIndividual: (empId: string) => void;
  onEditEmp: (emp: PresensiEmployeeItem) => void;
}

const PresensiMatrixRow = React.memo<PresensiMatrixRowProps>(
  ({ idx, sum, empRecs, dayColumns, onOpenCellEdit, onOpenIndividual, onEditEmp }) => {
    const emp = sum.employee;
    const pred = evaluateAttendancePredicate(sum);
    return (
      <tr className="hover:bg-slate-50/90 group">
        <td className="sticky left-0 z-10 bg-white group-hover:bg-slate-50 border border-slate-200 px-2 py-1.5 text-center font-mono font-bold text-slate-600 tabular-nums">
          {idx + 1}
        </td>
        <td className="sticky left-9 z-10 bg-white group-hover:bg-slate-50 border border-slate-200 px-2.5 py-1.5">
          <div className="font-bold text-slate-900 leading-tight truncate max-w-[215px]">
            {emp.nama}
          </div>
          <div className="text-[10px] font-mono text-slate-500 tabular-nums truncate max-w-[215px]">
            NIP. {emp.nip}
          </div>
          <div className="text-[10px] text-slate-600 truncate max-w-[215px]">
            {emp.jabatan}
          </div>
        </td>
        <td className="border border-slate-200 px-2 py-1.5 text-center">
          <div className="font-semibold text-[10px] text-slate-800">
            {emp.kategori === 'Guru' ? 'Guru' : 'Karyawan/TU'}
          </div>
          <div className="text-[9.5px] font-bold text-emerald-700">
            {emp.statusKepegawaian}
          </div>
        </td>

        {dayColumns.map(col => {
          const rec = empRecs[col.dateStr];
          const isUnrecordedWeekday = !rec && !col.isWeekend && !col.holiday;
          const status: PresensiStatusType =
            rec?.status || (col.isWeekend || col.holiday ? 'LIBUR' : 'HADIR');
          const meta = resolvePresensiStatusMeta(status);
          const isLupaAbsen = status === 'LUPA_ABSEN';
          const laSub = isLupaAbsen ? getLupaAbsenSubType(rec) : null;
          const displayDatang = isLupaAbsen
            ? laSub === 'TAD'
              ? rec?.jamPulang && !isZeroTimeValue(rec.jamPulang)
                ? rec.jamPulang
                : '00:00'
              : rec?.jamDatang && !isZeroTimeValue(rec.jamDatang)
              ? rec.jamDatang
              : '00:00'
            : rec?.jamDatang;
          const displayCode = isUnrecordedWeekday
            ? '—'
            : isLupaAbsen && laSub === 'TAD'
            ? 'TAD'
            : isLupaAbsen && laSub === 'TAP'
            ? 'TAP'
            : meta.code;
          return (
            <td
              key={`${emp.id}-${col.dateStr}`}
              onClick={() => onOpenCellEdit(emp, col.dateStr)}
              title={
                isUnrecordedWeekday
                  ? 'Belum ada data absensi (Klik untuk isi atau impor Excel)'
                  : isLupaAbsen
                  ? `${
                      laSub === 'TAD'
                        ? 'Lupa Absen Masuk (TAD · 0,5 hari)'
                        : laSub === 'TAP'
                        ? 'Lupa Absen Pulang (TAP · 0,5 hari)'
                        : 'Lupa Absen Keduanya (1 hari)'
                    } — Datang: ${rec?.jamDatang || '00:00'} · Pulang: ${rec?.jamPulang || '00:00'}${
                      rec?.keterangan ? ` (${rec.keterangan})` : ''
                    }`
                  : rec?.keterangan
                  ? `${meta.label} — ${rec.keterangan}`
                  : `${meta.label}${rec?.jamDatang ? ` (${rec.jamDatang}–${rec.jamPulang || '-'})` : ''}`
              }
              className={`border border-slate-200 px-0.5 py-1 text-center cursor-pointer hover:ring-2 hover:ring-emerald-500 hover:z-10 ${
                isUnrecordedWeekday
                  ? 'bg-slate-50/70 text-slate-400'
                  : `${meta.cellBg} ${meta.cellText}`
              }`}
            >
              <div className="font-extrabold text-[10.5px] leading-none">
                {displayCode}
              </div>
              {displayDatang && status !== 'LIBUR' && (
                <div className="text-[8.5px] font-mono tabular-nums opacity-85 mt-0.5 leading-none">
                  {displayDatang}
                </div>
              )}
              {rec?.menitTerlambat && rec.menitTerlambat > 0 ? (
                <div className="text-[8px] font-bold text-amber-700 leading-none mt-0.5">
                  +{rec.menitTerlambat}m
                </div>
              ) : null}
            </td>
          );
        })}

        <td className="border border-slate-200 px-1.5 py-1 text-center font-bold text-emerald-700 tabular-nums">
          {sum.hadirTepat}
        </td>
        <td className="border border-slate-200 px-1.5 py-1 text-center font-bold text-amber-700 tabular-nums">
          {sum.terlambatHari}
        </td>
        <td className="border border-slate-200 px-1.5 py-1 text-center font-mono font-semibold text-amber-800 tabular-nums">
          {sum.totalMenitTerlambat}
        </td>
        <td className="border border-slate-200 px-1.5 py-1 text-center font-semibold text-sky-700 tabular-nums">
          {sum.sakit + sum.izin + sum.cuti}
        </td>
        <td
          className={`border border-slate-200 px-1.5 py-1 text-center font-bold tabular-nums ${
            sum.pelanggaranSerius
              ? 'bg-rose-100 text-rose-900'
              : 'text-rose-700'
          }`}
          title={
            [
              sum.pelanggaranSerius
                ? `PELANGGARAN SERIUS: ${sum.alpa} Alpa/bulan (penalti skor -${sum.skorPenaltiAlpaSerius ?? 15} poin → skor akhir ${sum.skorDisiplinAkhir ?? 0}, predikat otomatis E)`
                : '',
              (sum.izinAlpaKonversi || 0) > 0
                ? `Termasuk ${sum.izinAlpaKonversi} hari Alpa dari konversi ≥3× Izin/Force Majeur keterangan sama: ${(sum.izinAlpaDetail || [])
                    .map(d => `${d.keterangan} (${d.jumlah}× → ${d.alpaKonversi} Alpa)`)
                    .join('; ')}`
                : ''
            ]
              .filter(Boolean)
              .join(' | ') || undefined
          }
        >
          {sum.alpa}
          {(sum.izinAlpaKonversi || 0) > 0 && (
            <span className="ml-0.5 text-[8px] font-semibold text-amber-700">*</span>
          )}
          {sum.pelanggaranSerius && (
            <span className="ml-0.5 px-0.5 rounded bg-rose-700 text-white text-[7px] font-extrabold align-middle">
              PS
            </span>
          )}
        </td>
        <td className="border border-slate-200 px-1.5 py-1 text-center font-semibold text-teal-700 tabular-nums">
          {sum.dinasLuar}
        </td>
        <td className="border border-slate-200 px-1.5 py-1 text-center font-semibold text-orange-700 tabular-nums">
          {sum.lupaAbsen}
        </td>
        <td
          className="border border-slate-200 px-1.5 py-1 text-center font-extrabold text-slate-900 tabular-nums"
          title={
            sum.pelanggaranSerius
              ? `Kehadiran murni ${sum.persentaseHadir}% · Skor disiplin akhir ${sum.skorDisiplinAkhir ?? sum.persentaseHadir} (penalti Pelanggaran Serius -${sum.skorPenaltiAlpaSerius ?? 15} poin)`
              : undefined
          }
        >
          {sum.persentaseHadir}%
          {sum.pelanggaranSerius && (
            <div className="text-[7px] font-bold text-rose-700 leading-none">
              Skor {sum.skorDisiplinAkhir ?? 0}
            </div>
          )}
        </td>
        <td
          className="border border-slate-200 px-1.5 py-1 text-center cursor-pointer"
          title={pred.title}
          onClick={() => onOpenIndividual(emp.id)}
        >
          <div
            className="text-[10px] font-bold leading-tight whitespace-nowrap"
            style={{ color: pred.colorHex }}
          >
            {pred.label}
          </div>
          <div className="text-[9px] font-mono text-slate-500 tabular-nums">
            Nilai {pred.grade}
          </div>
        </td>
        <td className="sticky right-0 z-10 bg-white group-hover:bg-slate-50 border border-slate-200 px-1.5 py-1 text-center">
          <div className="flex items-center justify-center gap-1">
            <button
              onClick={() => onOpenIndividual(emp.id)}
              className="p-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 cursor-pointer"
              title="Buka Studio Laporan Kehadiran Per Guru"
            >
              <IdCard className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onEditEmp(emp)}
              className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              title="Edit Data Pegawai & TPP"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
          </div>
        </td>
      </tr>
    );
  }
);

export const KehadiranPegawaiView: React.FC<KehadiranPegawaiViewProps> = ({
  profile,
  currentUser,
  guruList,
  tendikList,
  fallbackTtdKsUrl,
  fallbackStempelUrl
}) => {
  const [selectedMonth, setSelectedMonth] = useState<number>(11);
  const [selectedYear, setSelectedYear] = useState<number>(2026);

  const [initialBoot] = useState(() => bootstrapPresensiDatabase(guruList, tendikList));

  const [config, setConfig] = useState<PresensiConfig>(initialBoot.config);
  const [employees, setEmployees] = useState<PresensiEmployeeItem[]>(initialBoot.employees);
  const [attendanceMap, setAttendanceMap] = useState<
    Record<string, Record<string, DailyPresensiRecord>>
  >(initialBoot.attendanceMap);
  const [buktiList, setBuktiList] = useState<PresensiBuktiIzinItem[]>(initialBoot.buktiList);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterKategori, setFilterKategori] = useState<'ALL' | 'Guru' | 'Karyawan / Tendik'>(
    'ALL'
  );
  const [filterStatusPegawai, setFilterStatusPegawai] = useState<string>('ALL');
  const [isDashboardOpen, setIsDashboardOpen] = useState(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Modals
  const [cellEditModal, setCellEditModal] = useState<{
    isOpen: boolean;
    employee: PresensiEmployeeItem | null;
    dateStr: string;
    status: PresensiStatusType;
    jamDatang: string;
    jamPulang: string;
    keterangan: string;
    applyToAll: boolean;
  }>({
    isOpen: false,
    employee: null,
    dateStr: '',
    status: 'HADIR',
    jamDatang: '06:35',
    jamPulang: '15:20',
    keterangan: '',
    applyToAll: false
  });

  const [dateBatchModal, setDateBatchModal] = useState<{
    isOpen: boolean;
    dateStr: string;
    status: PresensiStatusType;
    jamDatang: string;
    jamPulang: string;
    keterangan: string;
    clearHours: boolean;
    targetKategori: 'ALL' | 'Guru' | 'Karyawan / Tendik';
  }>({
    isOpen: false,
    dateStr: '',
    status: 'HADIR',
    jamDatang: '06:35',
    jamPulang: '15:20',
    keterangan: '',
    clearHours: false,
    targetKategori: 'ALL'
  });

  const [isQuickCheckInOpen, setIsQuickCheckInOpen] = useState(false);
  const [quickDateStr, setQuickDateStr] = useState<string>(() =>
    formatDateIso(2026, 11, 23)
  );
  const [quickStatus, setQuickStatus] = useState<PresensiStatusType>('HADIR');
  const [quickJamDatang, setQuickJamDatang] = useState('06:35');
  const [quickJamPulang, setQuickJamPulang] = useState('15:20');
  const [quickKeterangan, setQuickKeterangan] = useState('Presensi serentak harian');
  const [quickSelectedIds, setQuickSelectedIds] = useState<string[]>([]);

  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  const [configDraft, setConfigDraft] = useState<PresensiConfig>(config);
  const [configTab, setConfigTab] = useState<'jam' | 'holidays' | 'potongan'>('jam');
  const [recalcAfterSave, setRecalcAfterSave] = useState(true);
  const [newHoliday, setNewHoliday] = useState<{
    date: string;
    name: string;
    type: PresensiHolidayItem['type'];
  }>({
    date: formatDateIso(selectedYear, selectedMonth, 24),
    name: 'Cuti Bersama / Hari Libur Sekolah',
    type: 'CUTI_BERSAMA'
  });
  const [editingHolidayId, setEditingHolidayId] = useState<string | null>(null);
  const [editingHolidayDraft, setEditingHolidayDraft] = useState<{
    date: string;
    name: string;
    type: PresensiHolidayItem['type'];
  } | null>(null);

  const [isEmployeeModalOpen, setIsEmployeeModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<PresensiEmployeeItem | null>(null);

  const [isBuktiModalOpen, setIsBuktiModalOpen] = useState(false);
  const [newBukti, setNewBukti] = useState<{
    employeeId: string;
    tanggalMulai: string;
    tanggalSelesai: string;
    kategoriIjin: PresensiBuktiIzinItem['kategoriIjin'];
    nomorSurat: string;
    keterangan: string;
    autoApplyToMatrix: boolean;
  }>({
    employeeId: employees[0]?.id || '',
    tanggalMulai: formatDateIso(2026, 11, 23),
    tanggalSelesai: formatDateIso(2026, 11, 23),
    kategoriIjin: 'Lupa Absen Datang',
    nomorSurat: '800/SPTJM/XI/2026',
    keterangan: 'Hadir mengajar penuh namun lupa rekam presensi',
    autoApplyToMatrix: true
  });

  const [isLegendOpen, setIsLegendOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isImportingExcel, setIsImportingExcel] = useState(false);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('replace');
  const [autoSaveImportToRepo, setAutoSaveImportToRepo] = useState(true);
  const [importArchiveLabel, setImportArchiveLabel] = useState('');
  const [isClearDataOpen, setIsClearDataOpen] = useState(false);
  const [clearEmployeeOption, setClearEmployeeOption] = useState<'keep' | 'empty'>('keep');

  const [isRepoModalOpen, setIsRepoModalOpen] = useState(false);
  const [monthlyRepo, setMonthlyRepo] = useState<PresensiMonthlyRepoItem[]>([]);
  const [visibleRowCount, setVisibleRowCount] = useState(25);
  const [isCleaningCache, setIsCleaningCache] = useState(false);
  const isInitialMountRef = useRef(true);

  const [isPrintReportOpen, setIsPrintReportOpen] = useState(false);
  const [isKsAnalysisOpen, setIsKsAnalysisOpen] = useState(false);
  const [isIndividualModalOpen, setIsIndividualModalOpen] = useState(false);
  const [individualEmpId, setIndividualEmpId] = useState<string>(
    initialBoot.employees[0]?.id || ''
  );

  const [printMode, setPrintMode] = useState<PrintTargetMode>('matrix');
  const [paperSize, setPaperSize] = useState<PrintPaperSize>('F4');
  const [ksAnalysisOrient, setKsAnalysisOrient] = useState<'landscape' | 'portrait'>('landscape');
  const [includeTtdStamp, setIncludeTtdStamp] = useState(true);
  const [typography, setTypography] = useState<PrintTypographySettings>(() =>
    getStoredPrintTypography('sman9_presensi_typo_v1', {
      fontFamily: 'times',
      lineSpacing: 'padat',
      fontScalePct: 100
    })
  );

  const notify = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg(prev => (prev === msg ? null : prev));
    }, 4200);
  };

  // Persist changes (debounced for heavy employee/attendance maps + mirrored to IndexedDB)
  useEffect(() => {
    if (isInitialMountRef.current) return;
    saveStoredPresensiConfig(config);
  }, [config]);

  useEffect(() => {
    if (isInitialMountRef.current) return;
    saveStoredPresensiBukti(buktiList);
  }, [buktiList]);

  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      void persistActivePresensiDatabase(employees, attendanceMap);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [employees, attendanceMap]);

  useEffect(() => {
    let active = true;
    void syncPresensiDatabaseFromIdb({
      config: initialBoot.config,
      employees: initialBoot.employees,
      attendanceMap: initialBoot.attendanceMap,
      buktiList: initialBoot.buktiList
    }).then(res => {
      if (!active) return;
      setMonthlyRepo(res.monthlyRepo);
      if (res.restoredActive) {
        setEmployees(res.restoredActive.employees);
        setAttendanceMap(res.restoredActive.attendanceMap);
      }
    });
    return () => {
      active = false;
    };
  }, [initialBoot]);

  const handleSyncFromGtkMaster = () => {
    const merged = syncEmployeesFromGtkDatabase(employees, guruList, tendikList);
    const deduped = deduplicatePresensiEmployees(merged);
    setEmployees(deduped.employees);
    if (Object.keys(deduped.idAliasMap).length > 0) {
      setAttendanceMap(prev => remapAttendanceMapByEmployeeAliases(prev, deduped.idAliasMap));
    }
    appendAuditLog(
      'SINKRON_PRESENSI_GTK',
      `${currentUser.name} menyinkronkan ${deduped.employees.length} data Guru & Tendik ke modul Kehadiran.`
    );
    notify(
      `Berhasil menyinkronkan ${deduped.employees.length} Guru & Karyawan dari Master Data GTK (bebas duplikat & tanpa data dummy).`
    );
  };

  const daysCount = useMemo(
    () => getDaysInMonth(selectedYear, selectedMonth),
    [selectedYear, selectedMonth]
  );

  const holidayMap = useMemo(() => {
    const m = new Map<string, PresensiHolidayItem>();
    (Array.isArray(config?.holidays) ? config.holidays : []).forEach(h => {
      if (h && typeof h === 'object' && typeof h.date === 'string') {
        m.set(h.date, h);
      }
    });
    return m;
  }, [config?.holidays]);

  const monthHolidayStats = useMemo(
    () => getMonthHolidayStats(config?.holidays, selectedYear, selectedMonth),
    [config?.holidays, selectedYear, selectedMonth]
  );

  const dayColumns = useMemo(() => {
    return Array.from({ length: daysCount }, (_, i) => {
      const day = i + 1;
      const dateStr = formatDateIso(selectedYear, selectedMonth, day);
      const dow = getDayOfWeekFromIso(dateStr);
      const hol = holidayMap.get(dateStr);
      return {
        day,
        dateStr,
        dow,
        dayName: NAMA_HARI_SINGKAT[dow] || '',
        isWeekend: dow === 0 || dow === 6,
        holiday: hol
      };
    });
  }, [daysCount, selectedYear, selectedMonth, holidayMap]);

  // Identifikasi bulan mana saja di tahun aktif yang memiliki data aktif atau arsip repositori
  const yearMonthStatus = useMemo(() => {
    const activeMonths = new Set<number>();
    const prefixYear = `${selectedYear}-`;
    Object.values(attendanceMap || {}).forEach(recs => {
      if (!recs || typeof recs !== 'object' || Array.isArray(recs)) return;
      Object.keys(recs).forEach(dStr => {
        if (typeof dStr === 'string' && dStr.startsWith(prefixYear)) {
          const m = Number(dStr.slice(5, 7));
          if (m >= 1 && m <= 12) activeMonths.add(m);
        }
      });
    });

    const repoMonths = new Map<number, PresensiMonthlyRepoItem>();
    (Array.isArray(monthlyRepo) ? monthlyRepo : []).forEach(item => {
      if (item && typeof item === 'object' && item.year === selectedYear && !repoMonths.has(item.month)) {
        repoMonths.set(item.month, item);
      }
    });

    return NAMA_BULAN_ID.map((name, idx) => {
      const month = idx + 1;
      const hasActive = activeMonths.has(month);
      const repoItem = repoMonths.get(month);
      return {
        month,
        name,
        shortName: name.slice(0, 3),
        hasActive,
        hasRepo: Boolean(repoItem),
        hasData: hasActive || Boolean(repoItem),
        repoItem
      };
    });
  }, [attendanceMap, monthlyRepo, selectedYear]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (Array.isArray(employees) ? employees : []).filter(e => {
      if (!e || typeof e !== 'object') return false;
      if (filterKategori !== 'ALL' && e.kategori !== filterKategori) return false;
      if (filterStatusPegawai !== 'ALL' && e.statusKepegawaian !== filterStatusPegawai)
        return false;
      if (!q) return true;
      return `${e.nama || ''} ${e.nip || ''} ${e.jabatan || ''} ${e.statusKepegawaian || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [employees, searchQuery, filterKategori, filterStatusPegawai]);

  const summaries: EmployeeMonthlyPresensiSummary[] = useMemo(
    () =>
      filteredEmployees.map(emp =>
        calculateEmployeeMonthlySummary(
          emp,
          attendanceMap[emp.id],
          config,
          selectedYear,
          selectedMonth
        )
      ),
    [filteredEmployees, attendanceMap, config, selectedYear, selectedMonth]
  );

  // Progressive chunked row rendering keeps initial paint < 16ms even with 100+ GTK
  useEffect(() => {
    setVisibleRowCount(25);
  }, [selectedMonth, selectedYear, searchQuery, filterKategori, filterStatusPegawai]);

  useEffect(() => {
    if (visibleRowCount >= summaries.length) return;
    const rafId = window.requestAnimationFrame(() => {
      setVisibleRowCount(prev => Math.min(summaries.length, prev + 40));
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [visibleRowCount, summaries.length]);

  const visibleSummaries = useMemo(
    () => summaries.slice(0, visibleRowCount),
    [summaries, visibleRowCount]
  );

  const aggregateStats = useMemo(() => {
    const total = summaries.length;
    if (total === 0) {
      return {
        total: 0,
        guruCount: 0,
        tendikCount: 0,
        avgPct: 0,
        totalHadirTepat: 0,
        totalTerlambatHari: 0,
        totalMenitTerlambat: 0,
        totalSakitIzinCuti: 0,
        totalAlpa: 0,
        totalDl: 0,
        totalPotonganRp: 0,
        totalUangMakanRp: 0
      };
    }
    const avgPct =
      Math.round(
        (summaries.reduce((acc, s) => acc + s.persentaseHadir, 0) / total) * 10
      ) / 10;
    return {
      total,
      guruCount: summaries.filter(s => s.employee.kategori === 'Guru').length,
      tendikCount: summaries.filter(s => s.employee.kategori !== 'Guru').length,
      avgPct,
      totalHadirTepat: summaries.reduce((a, s) => a + s.hadirTepat, 0),
      totalTerlambatHari: summaries.reduce((a, s) => a + s.terlambatHari, 0),
      totalMenitTerlambat: summaries.reduce((a, s) => a + s.totalMenitTerlambat, 0),
      totalSakitIzinCuti: summaries.reduce((a, s) => a + s.sakit + s.izin + s.cuti, 0),
      totalAlpa: summaries.reduce((a, s) => a + s.alpa, 0),
      totalDl: summaries.reduce((a, s) => a + s.dinasLuar, 0),
      totalPotonganRp: summaries.reduce((a, s) => a + s.potonganNominalRp, 0),
      totalUangMakanRp: summaries.reduce((a, s) => a + s.uangMakanRp, 0)
    };
  }, [summaries]);

  // Cell click handler
  const attendanceMapRef = useRef(attendanceMap);
  attendanceMapRef.current = attendanceMap;

  const handleOpenCellEdit = useCallback(
    (emp: PresensiEmployeeItem, dateStr: string) => {
      const rec = attendanceMapRef.current[emp.id]?.[dateStr];
      const st = rec?.status || 'HADIR';
      const isLupa = st === 'LUPA_ABSEN';
      const duty = getDefaultJamDinasForDate(dateStr, config);
      setCellEditModal({
        isOpen: true,
        employee: emp,
        dateStr,
        status: st,
        jamDatang: isLupa ? rec?.jamDatang || '00:00' : rec?.jamDatang || duty.jamDatang,
        jamPulang: isLupa ? rec?.jamPulang || '00:00' : rec?.jamPulang || duty.jamPulang,
        keterangan: rec?.keterangan || '',
        applyToAll: false
      });
    },
    [config]
  );

  const handleOpenIndividualForEmp = useCallback((empId: string) => {
    setIndividualEmpId(empId);
    setIsIndividualModalOpen(true);
  }, []);

  const handleOpenEditEmp = useCallback((emp: PresensiEmployeeItem) => {
    setEditingEmp({ ...emp });
    setIsEmployeeModalOpen(true);
  }, []);

  const handleSaveCellEdit = () => {
    if (!cellEditModal.employee || !cellEditModal.dateStr) return;
    const { employee, dateStr, status, jamDatang, jamPulang, keterangan, applyToAll } =
      cellEditModal;

    const buildRecForEmp = (targetEmp: PresensiEmployeeItem): DailyPresensiRecord => {
      const existing = attendanceMapRef.current[targetEmp.id]?.[dateStr];
      return buildNormalizedDailyRecord({
        dateStr,
        status,
        jamDatang,
        jamPulang,
        keterangan,
        polaKerja: targetEmp.jamKerja,
        hasBukti: existing?.hasBukti,
        kategoriBukti: existing?.kategoriBukti,
        config
      });
    };

    const previewSaved = buildRecForEmp(employee);

    setAttendanceMap(prev => {
      const next = { ...prev };
      if (applyToAll) {
        employees.forEach(e => {
          next[e.id] = { ...(next[e.id] || {}), [dateStr]: buildRecForEmp(e) };
        });
      } else {
        next[employee.id] = {
          ...(next[employee.id] || {}),
          [dateStr]: previewSaved
        };
      }
      return next;
    });

    setCellEditModal(prev => ({ ...prev, isOpen: false }));
    const metaSaved = resolvePresensiStatusMeta(previewSaved.status);
    notify(
      applyToAll
        ? `Status [${metaSaved.code}] ${metaSaved.label} tanggal ${dateStr} diterapkan ke seluruh ${employees.length} GTK.`
        : `Presensi ${employee.nama} tanggal ${dateStr} diperbarui (${metaSaved.label}${
            previewSaved.menitTerlambat ? `, telat ${previewSaved.menitTerlambat}m` : ''
          }) & predikat dihitung ulang.`
    );
  };

  const handleInlineUpdateDateForEmp = useCallback(
    (
      emp: PresensiEmployeeItem,
      dateStr: string,
      patch: {
        status: PresensiStatusType;
        jamDatang?: string;
        jamPulang?: string;
        keterangan?: string;
      }
    ) => {
      setAttendanceMap(prev => {
        const currentEmpRecs = prev[emp.id] || {};
        const existing = currentEmpRecs[dateStr];
        const nextRec = buildNormalizedDailyRecord({
          dateStr,
          status: patch.status,
          jamDatang: patch.jamDatang,
          jamPulang: patch.jamPulang,
          keterangan: patch.keterangan,
          polaKerja: emp.jamKerja,
          hasBukti: existing?.hasBukti,
          kategoriBukti: existing?.kategoriBukti,
          config
        });
        return {
          ...prev,
          [emp.id]: {
            ...currentEmpRecs,
            [dateStr]: nextRec
          }
        };
      });
    },
    [config]
  );

  const handleRecalculateEmpAttendance = useCallback(
    (emp: PresensiEmployeeItem) => {
      setAttendanceMap(prev => ({
        ...prev,
        [emp.id]: recalculateEmployeeRecordsWithConfig(prev[emp.id], config, emp.jamKerja)
      }));
    },
    [config]
  );

  const handleRecalculateAllAttendance = () => {
    setAttendanceMap(prev => {
      const recalculated = recalculateAttendanceMapWithConfig(prev, config);
      return sanitizeHolidaysInAttendanceMap(
        recalculated,
        config.holidays || [],
        employees,
        config,
        false
      );
    });
    notify(
      `Seluruh log datang/pulang, keterlambatan, dan total predikat ${employees.length} GTK berhasil dihitung ulang secara otomatis.`
    );
  };

  // Date column batch modal
  const handleOpenDateBatch = (dateStr: string) => {
    const hol = holidayMap.get(dateStr);
    const dow = getDayOfWeekFromIso(dateStr);
    const isWknd = dow === 0 || dow === 6;
    setDateBatchModal({
      isOpen: true,
      dateStr,
      status: hol || isWknd ? 'LIBUR' : 'HADIR',
      jamDatang: config.defaultJamMasuk,
      jamPulang: dow === 5 ? config.defaultJamPulangJumat : config.defaultJamPulang,
      keterangan: hol?.name || (isWknd ? 'Libur Akhir Pekan' : ''),
      clearHours: Boolean(hol || isWknd),
      targetKategori: 'ALL'
    });
  };

  const handleApplyDateBatch = () => {
    const {
      dateStr,
      status,
      jamDatang,
      jamPulang,
      keterangan,
      clearHours,
      targetKategori
    } = dateBatchModal;
    const targets = employees.filter(
      e => targetKategori === 'ALL' || e.kategori === targetKategori
    );
    setAttendanceMap(prev => {
      const next = { ...prev };
      targets.forEach(emp => {
        next[emp.id] = {
          ...(next[emp.id] || {}),
          [dateStr]: buildNormalizedDailyRecord({
            dateStr,
            status,
            jamDatang:
              clearHours || status === 'LIBUR' || status === 'ALPA' ? undefined : jamDatang,
            jamPulang:
              clearHours || status === 'LIBUR' || status === 'ALPA' ? undefined : jamPulang,
            polaKerja: emp.jamKerja,
            keterangan:
              keterangan.trim() ||
              (status === 'LIBUR' ? 'Hari Libur Resmi / Non-Kerja' : undefined),
            config
          })
        };
      });
      return next;
    });
    setDateBatchModal(prev => ({ ...prev, isOpen: false }));
    notify(`Pengaturan tanggal ${dateStr} diterapkan ke ${targets.length} pegawai.`);
  };

  const handleApplyQuickCheckIn = () => {
    const targetIds =
      quickSelectedIds.length > 0 ? quickSelectedIds : filteredEmployees.map(e => e.id);
    if (targetIds.length === 0) return;

    setAttendanceMap(prev => {
      const next = { ...prev };
      targetIds.forEach(id => {
        const emp = employees.find(e => e.id === id);
        if (!emp) return;
        const noHours =
          quickStatus === 'LIBUR' ||
          quickStatus === 'SAKIT' ||
          quickStatus === 'IZIN' ||
          quickStatus === 'CUTI' ||
          quickStatus === 'ALPA';
        next[id] = {
          ...(next[id] || {}),
          [quickDateStr]: buildNormalizedDailyRecord({
            dateStr: quickDateStr,
            status: quickStatus,
            jamDatang: noHours ? undefined : quickJamDatang,
            jamPulang: noHours ? undefined : quickJamPulang,
            polaKerja: emp.jamKerja,
            keterangan: quickKeterangan.trim() || undefined,
            config
          })
        };
      });
      return next;
    });

    setIsQuickCheckInOpen(false);
    notify(
      `Presensi cepat tanggal ${quickDateStr} berhasil dicatat untuk ${targetIds.length} GTK.`
    );
  };

  const handleSanitizeHolidays = () => {
    setAttendanceMap(prev =>
      sanitizeHolidaysInAttendanceMap(prev, config.holidays || [], employees, config, true)
    );
    notify(
      `Seluruh akhir pekan & ${(config.holidays || []).length} hari libur resmi telah diselaraskan.`
    );
  };

  const handleClearAttendanceData = async (scope: 'month' | 'all') => {
    const bln = NAMA_BULAN_ID[selectedMonth - 1] || String(selectedMonth);
    const nextState = await clearDatabasePeriodOrAll({
      scope,
      clearEmployeeOption,
      selectedYear,
      selectedMonth,
      employees,
      attendanceMap
    });
    setEmployees(nextState.employees);
    setAttendanceMap(nextState.attendanceMap);

    if (scope === 'month') {
      appendAuditLog(
        'HAPUS_ABSENSI_BULAN',
        `${currentUser.name} mengosongkan seluruh data absensi periode ${bln} ${selectedYear}.`
      );
      setIsClearDataOpen(false);
      notify(`Seluruh data absensi bulan ${bln} ${selectedYear} berhasil dikosongkan.`);
      return;
    }

    setBuktiList([]);
    appendAuditLog(
      'HAPUS_SEMUA_ABSENSI',
      `${currentUser.name} menghapus seluruh data dummy / timpa absensi guru dan tendik.`
    );
    setIsClearDataOpen(false);
    notify(
      clearEmployeeOption === 'empty'
        ? 'Seluruh data absensi dan daftar pegawai berhasil dikosongkan. Siap impor Excel BKD.'
        : 'Seluruh data absensi guru & tendik berhasil dihapus bersih.'
    );
  };

  const handlePurgePresensiDummyOnly = () => {
    markModulesDummyPurged(['presensi']);
    const purged = purgeSeededDummyAttendanceWithReport(attendanceMap, employees);
    setAttendanceMap(purged.map);
    appendAuditLog(
      'HAPUS_DUMMY_PRESENSI',
      `${currentUser.name} menghapus ${purged.removedCount} entri data dummy presensi dan mempertahankan data impor/manual.`
    );
    setIsClearDataOpen(false);
    notify(
      purged.removedCount > 0
        ? `${purged.removedCount} entri data dummy absensi dihapus. Data impor Excel & input manual tetap terjaga.`
        : 'Tidak ditemukan data dummy bawaan; seluruh data absensi Anda sudah bersih & asli.'
    );
  };

  const handleRepairAndLightenPresensiCache = async () => {
    setIsCleaningCache(true);
    try {
      const repaired = await repairAndCompactPresensiDb(
        guruList,
        tendikList,
        selectedYear,
        selectedMonth
      );
      setConfig(repaired.config);
      setEmployees(repaired.employees);
      setAttendanceMap(repaired.attendanceMap);
      setBuktiList(repaired.buktiList);
      setMonthlyRepo(repaired.monthlyRepo);
      setIsClearDataOpen(false);

      notify(
        repaired.removedCount > 0
          ? `Pembersihan selesai: ${repaired.removedCount} entri galat/dummy/cache berat dihapus. Halaman kini ringan & bersih.`
          : 'Pemeriksaan selesai: data presensi sudah bersih, bebas galat, dan ringan.'
      );
    } finally {
      setIsCleaningCache(false);
    }
  };

  const applyConfigAndReconcile = (closeModalAfter: boolean) => {
    const cleanHolidays = (Array.isArray(configDraft.holidays) ? configDraft.holidays : [])
      .filter(h => h && typeof h === 'object' && h.date && h.name?.trim())
      .map(h => ({
        ...h,
        name: h.name.trim(),
        type:
          h.type === 'INSTITUSIONAL'
            ? ('INSTITUSIONAL' as const)
            : h.type === 'CUTI_BERSAMA'
              ? ('CUTI_BERSAMA' as const)
              : ('NASIONAL' as const)
      }));

    const normalizedDraft: PresensiConfig = {
      ...configDraft,
      zonaWaktu:
        configDraft.zonaWaktu === 'WIB' ||
        configDraft.zonaWaktu === 'WITA' ||
        configDraft.zonaWaktu === 'WIT'
          ? configDraft.zonaWaktu
          : 'WIB',
      defaultJamMasuk: normalizeTime24Wib(configDraft.defaultJamMasuk, '06:45'),
      defaultJamPulang: normalizeTime24Wib(configDraft.defaultJamPulang, '15:15'),
      defaultJamPulangJumat: normalizeTime24Wib(configDraft.defaultJamPulangJumat, '11:30'),
      kotaTandaTangan: (configDraft.kotaTandaTangan || profile.kota || 'Surabaya').trim(),
      tanggalPengesahanIso: (configDraft.tanggalPengesahanIso || '').trim(),
      ttdAtasanJabatan: normalizePresensiAtasanJabatan(
        configDraft.ttdAtasanJabatan,
        profile.namaSekolah
      ),
      holidays: cleanHolidays
    };

    const prevHolidays = config.holidays || [];
    const recResult = reconcileHolidayChangesInAttendanceMap({
      currentMap: attendanceMapRef.current,
      prevHolidays,
      nextHolidays: cleanHolidays,
      employees,
      config: normalizedDraft,
      activeYear: selectedYear,
      activeMonth: selectedMonth
    });

    const withRecalc = recalcAfterSave
      ? recalculateAttendanceMapWithConfig(recResult.map, normalizedDraft)
      : recResult.map;
    const finalMap = sanitizeHolidaysInAttendanceMap(
      withRecalc,
      cleanHolidays,
      employees,
      normalizedDraft,
      false
    );

    setConfigDraft(normalizedDraft);
    setConfig(normalizedDraft);
    setAttendanceMap(finalMap);
    setEditingHolidayId(null);
    setEditingHolidayDraft(null);
    if (closeModalAfter) {
      setIsConfigModalOpen(false);
    }

    if (recResult.removedDates.length > 0) {
      notify(
        `Perubahan hari libur disimpan (${recResult.removedDates.length} tanggal libur dihapus/digeser → ${recResult.convertedCount} presensi otomatis terhitung Hadir sesuai Jam Dinas ${normalizedDraft.defaultJamMasuk}–${normalizedDraft.defaultJamPulang} ${normalizedDraft.zonaWaktu}).`
      );
    } else if (recResult.addedOrUpdatedDates.length > 0) {
      notify(
        `Daftar hari libur & pengaturan disimpan (${recResult.holidayMarkedCount} sel presensi diselaraskan).`
      );
    } else if (recalcAfterSave) {
      notify(
        'Pengaturan jam kerja 24 jam WIB & tanggal pengesahan disimpan + presensi dihitung ulang.'
      );
    } else {
      notify('Pengaturan E-Presensi berhasil disimpan.');
    }
  };

  const handleSaveConfig = () => {
    applyConfigAndReconcile(true);
  };

  const handleUpdateTanggalPengesahan = (nextIso: string) => {
    const cleanIso = nextIso.trim();
    setConfig(prev => ({ ...prev, tanggalPengesahanIso: cleanIso }));
    setConfigDraft(prev => ({ ...prev, tanggalPengesahanIso: cleanIso }));
  };

  const handleSaveEmployee = () => {
    if (!editingEmp || !editingEmp.nama.trim()) return;
    const combined = employees.some(e => e.id === editingEmp.id)
      ? employees.map(e => (e.id === editingEmp.id ? editingEmp : e))
      : [editingEmp, ...employees];
    const deduped = deduplicatePresensiEmployees(combined, true);
    setEmployees(deduped.employees);
    if (Object.keys(deduped.idAliasMap).length > 0) {
      setAttendanceMap(prev => remapAttendanceMapByEmployeeAliases(prev, deduped.idAliasMap));
    }
    setIsEmployeeModalOpen(false);
    setEditingEmp(null);
    notify(`Data pegawai "${editingEmp.nama}" disimpan.`);
  };

  const handleDeleteEmployee = (empId: string) => {
    const target = employees.find(e => e.id === empId);
    setEmployees(prev => prev.filter(e => e.id !== empId));
    setAttendanceMap(prev => {
      const copy = { ...prev };
      delete copy[empId];
      return copy;
    });
    notify(`Pegawai "${target?.nama || empId}" dihapus dari daftar presensi.`);
  };

  const handleSaveBukti = () => {
    const emp = employees.find(e => e.id === newBukti.employeeId);
    if (!emp || !newBukti.tanggalMulai) return;

    const item: PresensiBuktiIzinItem = {
      id: `bukti-${Date.now()}`,
      employeeId: emp.id,
      nip: emp.nip,
      nama: emp.nama,
      tanggalMulai: newBukti.tanggalMulai,
      tanggalSelesai: newBukti.tanggalSelesai || newBukti.tanggalMulai,
      kategoriIjin: newBukti.kategoriIjin,
      nomorSurat: newBukti.nomorSurat || '-',
      keterangan: newBukti.keterangan,
      verifiedBy: currentUser.name,
      createdAt: new Date().toISOString()
    };

    setBuktiList(prev => [item, ...prev]);

    if (newBukti.autoApplyToMatrix) {
      const mappedStatus: PresensiStatusType =
        newBukti.kategoriIjin === 'Sakit'
          ? 'SAKIT'
          : newBukti.kategoriIjin === 'Izin Khusus' ||
            newBukti.kategoriIjin === 'Force Majeure'
          ? 'IZIN'
          : newBukti.kategoriIjin === 'Dinas Luar'
          ? 'DL_PENUH'
          : 'LUPA_ABSEN';

      const start = new Date(`${item.tanggalMulai}T00:00:00`);
      const end = new Date(`${item.tanggalSelesai}T00:00:00`);
      if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
        setAttendanceMap(prev => {
          const next = { ...prev };
          const empRecs = { ...(next[emp.id] || {}) };
          const cur = new Date(start);
          let guard = 0;
          while (cur <= end && guard < 31) {
            const iso = formatDateIso(
              cur.getFullYear(),
              cur.getMonth() + 1,
              cur.getDate()
            );
            const existingRec = empRecs[iso];
            empRecs[iso] = buildNormalizedDailyRecord({
              dateStr: iso,
              status: mappedStatus,
              jamDatang:
                mappedStatus === 'LUPA_ABSEN' ? existingRec?.jamDatang || '00:00' : undefined,
              jamPulang:
                mappedStatus === 'LUPA_ABSEN' ? existingRec?.jamPulang || '00:00' : undefined,
              polaKerja: emp.jamKerja,
              hasBukti: true,
              kategoriBukti: item.kategoriIjin,
              keterangan: `${item.kategoriIjin} (${item.nomorSurat})`,
              config
            });
            cur.setDate(cur.getDate() + 1);
            guard++;
          }
          next[emp.id] = empRecs;
          return next;
        });
      }
    }

    notify(`Bukti ${item.kategoriIjin} untuk ${emp.nama} tercatat & diterapkan.`);
  };

  const handleSelectPeriod = async (targetYear: number, targetMonth: number) => {
    setSelectedYear(targetYear);
    setSelectedMonth(targetMonth);

    const switched = await resolvePresensiPeriodSwitch({
      targetYear,
      targetMonth,
      employees,
      attendanceMap,
      monthlyRepo
    });

    if (switched.monthlyRepo) {
      setMonthlyRepo(switched.monthlyRepo);
    }
    if (switched.employees && switched.attendanceMap) {
      setEmployees(switched.employees);
      setAttendanceMap(switched.attendanceMap);
      if (!individualEmpId && switched.employees[0]) {
        setIndividualEmpId(switched.employees[0].id);
      }
      if (switched.loadedArchiveLabel) {
        const bln = NAMA_BULAN_ID[targetMonth - 1] || String(targetMonth);
        notify(
          `Data presensi ${bln} ${targetYear} dimuat otomatis dari arsip "${switched.loadedArchiveLabel}" (${switched.loadedEmployeeCount || 0} GTK).`
        );
      }
    }
  };

  const handleImportExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsImportingExcel(true);
    try {
      await new Promise(resolve => window.setTimeout(resolve, 16));
      const rawBuffer = await file.arrayBuffer();
      const imported = await applyBkdExcelImportToDatabase({
        file,
        rawBuffer,
        importMode,
        autoSaveToRepo: autoSaveImportToRepo,
        archiveLabel: importArchiveLabel,
        selectedYear,
        selectedMonth,
        employees,
        attendanceMap,
        config,
        monthlyRepo,
        actorName: currentUser.name
      });

      if (!imported.ok) {
        notify(
          'Tidak ada baris pegawai valid ditemukan di file Excel. Pastikan kolom "Nama" terdeteksi di baris header.'
        );
        return;
      }

      setEmployees(imported.employees);
      setAttendanceMap(imported.attendanceMap);
      if (imported.monthlyRepo) {
        setMonthlyRepo(imported.monthlyRepo);
        appendAuditLog(
          'SIMPAN_REPO_PRESENSI',
          `${currentUser.name} mengarsipkan file Excel ${file.name} (${NAMA_BULAN_ID[imported.targetMonth - 1] || imported.targetMonth} ${imported.targetYear}) ke Repositori Bulanan.`
        );
      }

      setSelectedYear(imported.targetYear);
      setSelectedMonth(imported.targetMonth);
      if (imported.employees[0]) {
        setIndividualEmpId(imported.employees[0].id);
      }
      setImportArchiveLabel('');
      setIsImportOpen(false);
      const detectedPeriodLabel = ` (${NAMA_BULAN_ID[imported.targetMonth - 1] || imported.targetMonth} ${imported.targetYear})`;
      notify(
        `Berhasil menyimpan impor presensi BKD ${imported.importedCount} GTK${detectedPeriodLabel}${
          autoSaveImportToRepo ? ' & diarsipkan persis sesuai Excel.' : '.'
        }`
      );
    } catch {
      notify('Gagal membaca atau menyimpan file Excel. Pastikan menggunakan template Log Presensi BKD yang sesuai.');
    } finally {
      setIsImportingExcel(false);
      e.target.value = '';
    }
  };

  const handleArchiveCurrentMonthToRepo = async (
    customLabel?: string,
    customNote?: string
  ) => {
    const archived = await archiveMonthToDatabase({
      year: selectedYear,
      month: selectedMonth,
      customLabel,
      customNote,
      actorName: currentUser.name,
      employees,
      attendanceMap,
      config
    });
    setMonthlyRepo(archived.nextRepo);
    appendAuditLog(
      'ARSIP_PRESENSI_BULANAN',
      `${currentUser.name} mengarsipkan snapshot presensi ${NAMA_BULAN_ID[selectedMonth - 1]} ${selectedYear} ke Repositori Bulanan.`
    );
    notify(
      `Snapshot ${NAMA_BULAN_ID[selectedMonth - 1]} ${selectedYear} (${archived.archivedCount} GTK) berhasil diarsipkan tanpa duplikasi.`
    );
  };

  const handleLoadArchiveFromRepo = (
    item: PresensiMonthlyRepoItem,
    options: { replaceEmployees: boolean; openIndividualReport?: boolean }
  ) => {
    const monthPrefix = `${item.year}-${String(item.month).padStart(2, '0')}-`;
    const archiveDeduped = deduplicatePresensiEmployees(item.employees || [], true);
    const archiveMap = remapAttendanceMapByEmployeeAliases(
      item.monthAttendanceMap || {},
      archiveDeduped.idAliasMap
    );

    if (options.replaceEmployees) {
      setEmployees(archiveDeduped.employees.map(e => ({ ...e })));
      setAttendanceMap(prev => {
        const next: Record<string, Record<string, DailyPresensiRecord>> = {};
        const allowedIds = new Set(archiveDeduped.employees.map(e => e.id));
        Object.entries(prev).forEach(([empId, recs]) => {
          if (!allowedIds.has(empId)) return;
          const kept: Record<string, DailyPresensiRecord> = {};
          Object.entries(recs || {}).forEach(([dStr, rec]) => {
            if (typeof dStr === 'string' && !dStr.startsWith(monthPrefix)) kept[dStr] = rec;
          });
          if (Object.keys(kept).length > 0) next[empId] = kept;
        });
        Object.entries(archiveMap).forEach(([empId, monthRecs]) => {
          next[empId] = {
            ...(next[empId] || {}),
            ...monthRecs
          };
        });
        return next;
      });
    } else {
      const mergedListInfo = deduplicatePresensiEmployees(
        [...employees, ...archiveDeduped.employees.map(e => ({ ...e }))],
        true
      );
      setEmployees(mergedListInfo.employees);
      setAttendanceMap(prev => {
        const next = remapAttendanceMapByEmployeeAliases(prev, mergedListInfo.idAliasMap);
        Object.keys(next).forEach(empId => {
          const currentEmpRecs = next[empId];
          if (!currentEmpRecs) return;
          const kept: Record<string, DailyPresensiRecord> = {};
          Object.entries(currentEmpRecs).forEach(([dStr, rec]) => {
            if (typeof dStr === 'string' && !dStr.startsWith(monthPrefix)) kept[dStr] = rec;
          });
          next[empId] = kept;
        });
        const remappedArchiveMap = remapAttendanceMapByEmployeeAliases(
          archiveMap,
          mergedListInfo.idAliasMap
        );
        Object.entries(remappedArchiveMap).forEach(([empId, monthRecs]) => {
          next[empId] = {
            ...(next[empId] || {}),
            ...monthRecs
          };
        });
        return next;
      });
    }

    setSelectedYear(item.year);
    setSelectedMonth(item.month);
    if (archiveDeduped.employees[0]) {
      setIndividualEmpId(archiveDeduped.employees[0].id);
    }
    setIsRepoModalOpen(false);
    if (options.openIndividualReport) {
      window.setTimeout(() => {
        setIsIndividualModalOpen(true);
      }, 80);
    }
    const bln = NAMA_BULAN_ID[item.month - 1] || String(item.month);
    notify(
      `Arsip "${item.label}" (${bln} ${item.year}, ${archiveDeduped.employees.length} GTK) dimunculkan sesuai data arsip.`
    );
  };

  const handleMergeYearArchivesToChart = (year: number) => {
    const matching = monthlyRepo.filter(r => r && r.year === year);
    if (matching.length === 0) return;

    const combinedEmployees = [...employees];
    matching.forEach(item => {
      (item.employees || []).forEach(e => {
        if (e) combinedEmployees.push({ ...e });
      });
    });
    const deduped = deduplicatePresensiEmployees(combinedEmployees, true);
    setEmployees(deduped.employees);

    setAttendanceMap(prev => {
      let next = remapAttendanceMapByEmployeeAliases(prev, deduped.idAliasMap);
      matching.forEach(item => {
        const itemDeduped = deduplicatePresensiEmployees(item.employees || [], true);
        const itemMap = remapAttendanceMapByEmployeeAliases(
          item.monthAttendanceMap || {},
          { ...itemDeduped.idAliasMap, ...deduped.idAliasMap }
        );
        Object.entries(itemMap).forEach(([empId, recs]) => {
          next[empId] = { ...(next[empId] || {}), ...recs };
        });
      });
      return next;
    });

    setIsRepoModalOpen(false);
    setIsDashboardOpen(true);
    notify(
      `${matching.length} arsip bulanan tahun ${year} dimuat ke grafik tren & tabel pelaporan (bebas duplikat).`
    );
  };

  const handleDownloadRepoRawExcel = async (item: PresensiMonthlyRepoItem) => {
    const ok = await downloadPresensiMonthlyRepoRawExcel(item);
    if (ok) {
      notify(`Mengunduh file Excel asli: ${item.fileName || item.label}`);
    } else {
      exportPresensiToExcel(
        item.employees,
        item.monthAttendanceMap,
        config,
        item.year,
        item.month,
        buktiList
      );
      notify(`File mentah tidak tersedia, mengekspor ulang format BKD untuk ${item.label}.`);
    }
  };

  const handleRenameArchive = async (id: string, label: string, catatan: string) => {
    const nextList = await updatePresensiMonthlyRepoMeta(id, { label, catatan });
    setMonthlyRepo(nextList);
    notify('Informasi arsip bulanan berhasil diperbarui.');
  };

  const handleDeleteArchive = async (id: string) => {
    const nextList = await deletePresensiMonthlyRepoItem(id);
    setMonthlyRepo(nextList);
    notify('Arsip bulanan dihapus dari repositori.');
  };

  const triggerPrint = (mode: PrintTargetMode) => {
    setPrintMode(mode);
    window.setTimeout(() => {
      window.print();
    }, 120);
  };

  const resolvedTtdUrl = resolveDirectImageUrl(fallbackTtdKsUrl);
  const resolvedStempelUrl = resolveDirectImageUrl(fallbackStempelUrl);
  const selectedIndividualEmp = isIndividualModalOpen
    ? employees.find(e => e.id === individualEmpId) || filteredEmployees[0] || employees[0]
    : undefined;
  const selectedIndividualSummary =
    isIndividualModalOpen && selectedIndividualEmp
      ? calculateEmployeeMonthlySummary(
          selectedIndividualEmp,
          attendanceMap[selectedIndividualEmp.id],
          config,
          selectedYear,
          selectedMonth
        )
      : null;

  const bulanLabel = NAMA_BULAN_ID[selectedMonth - 1] || String(selectedMonth);
  const printPageCss =
    printMode === 'matrix'
      ? paperSize === 'F4'
        ? '330mm 215mm'
        : 'A4 landscape'
      : printMode === 'ks_analysis'
      ? ksAnalysisOrient === 'landscape'
        ? paperSize === 'F4'
          ? '330mm 215mm'
          : 'A4 landscape'
        : paperSize === 'F4'
        ? '215mm 330mm'
        : 'A4 portrait'
      : paperSize === 'F4'
      ? '215mm 330mm'
      : 'A4 portrait';

  return (
    <div className="space-y-4">
      {/* Dynamic Scoped Print Stylesheet */}
      <style>{`
        ${getScopedPrintTypographyCss('.presensi-sheet-scope')}
        @media print {
          @page {
            size: ${printPageCss};
            margin: 6mm 8mm;
          }
          html,
          body {
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          ${
            printMode === 'matrix'
              ? `
            body * { visibility: hidden !important; }
            #printable-presensi-report,
            #printable-presensi-report * {
              visibility: visible !important;
            }
            #printable-presensi-report {
              position: absolute !important;
              left: 0 !important;
              top: 0 !important;
              width: 100% !important;
              background: #ffffff !important;
              padding: 0 !important;
              margin: 0 !important;
              border: none !important;
              box-shadow: none !important;
            }
          `
              : printMode === 'ks_analysis'
              ? `
            body * { visibility: hidden !important; }
            #printable-presensi-ks-analisa,
            #printable-presensi-ks-analisa * {
              visibility: visible !important;
            }
            #printable-presensi-ks-analisa {
              position: absolute !important;
              left: 0 !important;
              top: 0 !important;
              width: 100% !important;
              background: #ffffff !important;
              padding: 0 !important;
              margin: 0 !important;
              border: none !important;
              box-shadow: none !important;
            }
          `
              : `
            body * { visibility: hidden !important; }
            #printable-presensi-individu,
            #printable-presensi-individu * {
              visibility: visible !important;
            }
            #printable-presensi-individu {
              position: absolute !important;
              left: 0 !important;
              top: 0 !important;
              width: 100% !important;
              background: #ffffff !important;
              padding: 0 !important;
              margin: 0 !important;
              border: none !important;
              box-shadow: none !important;
            }
          `
          }
          table.presensi-print-table {
            border-collapse: collapse !important;
            width: 100% !important;
            table-layout: fixed !important;
          }
          table.presensi-print-table th,
          table.presensi-print-table td {
            border: 0.6pt solid #0f172a !important;
            padding: 1.5px 2px !important;
            color: #000000 !important;
          }
          table.presensi-ks-table {
            border-collapse: collapse !important;
            width: 100% !important;
          }
          table.presensi-ks-table th,
          table.presensi-ks-table td {
            border: 0.6pt solid #334155 !important;
            padding: 2px 4px !important;
          }
        }
      `}</style>

      {/* Top Executive E-Presensi Header Card */}
      <div className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 text-white rounded-2xl p-4 sm:p-5 border border-emerald-700/60 shadow-lg print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <img
              src="/assets/aistudio/icon_330301f4.svg"
              alt="Ikon E-Presensi"
              className="w-12 h-12 rounded-xl border border-emerald-400/40 shadow-md shrink-0 bg-emerald-950"
              onError={e => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/40 text-emerald-100">
                  E-Presensi BKD &amp; Sekolah
                </span>
                <span className="text-[11px] font-medium text-emerald-200">
                  Jam Baku {config.defaultJamMasuk} – {config.defaultJamPulang} {config.zonaWaktu}
                </span>
              </div>
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight mt-1">
                Database Presensi Kehadiran Guru &amp; Karyawan
              </h1>
              <p className="text-xs text-emerald-100/85 mt-0.5">
                {config.namaSubUnit} · Periode {bulanLabel} {selectedYear} · Terhubung Master Guru &amp; Tendik ({employees.length} GTK)
                {monthlyRepo.some(r => r && r.year === selectedYear && r.month === selectedMonth) && (
                  <> · Arsip periode ini tersimpan di Repositori</>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Period Picker */}
            <div className="flex items-center gap-1.5 bg-emerald-950/70 border border-emerald-700 rounded-xl px-2.5 py-1.5">
              <Calendar className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <select
                value={selectedMonth}
                onChange={e => void handleSelectPeriod(selectedYear, Number(e.target.value))}
                className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer"
              >
                {NAMA_BULAN_ID.map((m, idx) => (
                  <option key={m} value={idx + 1} className="text-slate-900">
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={selectedYear}
                onChange={e => void handleSelectPeriod(Number(e.target.value), selectedMonth)}
                className="bg-transparent text-xs font-mono font-bold text-emerald-200 focus:outline-none cursor-pointer"
              >
                {[2025, 2026, 2027].map(y => (
                  <option key={y} value={y} className="text-slate-900">
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={handleSyncFromGtkMaster}
              className="px-3 py-2 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-emerald-950 rounded-xl flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Sinkronkan daftar Guru & Tendik terbaru dari Master Data"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Sinkron Master GTK</span>
            </button>

            <button
              onClick={() => setIsDashboardOpen(v => !v)}
              className="px-3 py-2 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{isDashboardOpen ? 'Tutup Statistik' : 'Buka Statistik'}</span>
              {isDashboardOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="mt-4 pt-3 border-t border-emerald-700/50 flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setQuickSelectedIds([]);
              setQuickJamDatang(config.defaultJamMasuk || '06:45');
              setQuickJamPulang(config.defaultJamPulang || '15:15');
              setIsQuickCheckInOpen(true);
            }}
            className="px-3 py-1.5 text-xs font-semibold bg-white text-emerald-950 hover:bg-emerald-50 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap shrink-0"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Presensi Cepat Harian</span>
          </button>

          <button
            onClick={handleRecalculateAllAttendance}
            className="px-3 py-1.5 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap shrink-0"
            title="Hitung ulang otomatis status Hadir/Terlambat sesuai jam datang & pulang serta perbarui seluruh total predikat absen"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Hitung Ulang Predikat</span>
          </button>

          <button
            onClick={() => {
              setConfigDraft(config);
              setEditingHolidayId(null);
              setEditingHolidayDraft(null);
              setConfigTab('jam');
              setIsConfigModalOpen(true);
            }}
            className="px-3 py-1.5 text-xs font-semibold bg-emerald-800/80 hover:bg-emerald-700 text-white border border-emerald-600/70 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Clock className="w-3.5 h-3.5 text-amber-300" />
            <span>Atur Jam Kerja &amp; TPP</span>
          </button>

          <button
            onClick={() => {
              setConfigDraft(config);
              setEditingHolidayId(null);
              setEditingHolidayDraft(null);
              setConfigTab('holidays');
              setIsConfigModalOpen(true);
            }}
            className="px-3 py-1.5 text-xs font-semibold bg-emerald-800/80 hover:bg-emerald-700 text-white border border-emerald-600/70 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <CalendarCheck className="w-3.5 h-3.5 text-rose-300" />
            <span>Hari Libur ({(config.holidays || []).length})</span>
          </button>

          <button
            onClick={handleSanitizeHolidays}
            className="px-3 py-1.5 text-xs font-semibold bg-emerald-800/80 hover:bg-emerald-700 text-white border border-emerald-600/70 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            title="Bersihkan jam kerja nyasar pada hari Sabtu, Minggu, dan tanggal merah"
          >
            <Sparkles className="w-3.5 h-3.5 text-sky-300" />
            <span>Bersihkan Libur</span>
          </button>

          <button
            onClick={() => setIsClearDataOpen(true)}
            className="px-3 py-1.5 text-xs font-semibold bg-rose-700/90 hover:bg-rose-600 text-white border border-rose-500/70 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            title="Kosongkan data absensi dan hapus data dummy bawaan agar database tetap murni"
          >
            <Trash2 className="w-3.5 h-3.5 text-rose-100" />
            <span>Kosongkan &amp; Hapus Dummy</span>
          </button>

          <button
            onClick={() => void handleRepairAndLightenPresensiCache()}
            disabled={isCleaningCache}
            className="px-3 py-1.5 text-xs font-semibold bg-amber-600/90 hover:bg-amber-500 text-white border border-amber-400/70 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            title="Bersihkan data korup penyebab error dan ringankan cache halaman Kehadiran Guru"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-100" />
            <span>{isCleaningCache ? 'Membersihkan...' : 'Bersihkan Galat & Cache'}</span>
          </button>

          <button
            onClick={() => {
              if (!newBukti.employeeId && employees[0]) {
                setNewBukti(p => ({ ...p, employeeId: employees[0].id }));
              }
              setIsBuktiModalOpen(true);
            }}
            className="px-3 py-1.5 text-xs font-semibold bg-emerald-800/80 hover:bg-emerald-700 text-white border border-emerald-600/70 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileCheck2 className="w-3.5 h-3.5 text-orange-300" />
            <span>Bukti Izin / SPTJM ({buktiList.length})</span>
          </button>

          <button
            onClick={() => {
              setEditingEmp({
                id: `pres-man-${Date.now()}`,
                nip: '-',
                nama: '',
                jabatan: 'Guru Mata Pelajaran',
                kategori: 'Guru',
                statusKepegawaian: 'PNS',
                pangkatGolongan: 'Penata (III/c)',
                jamKerja: `5 HK (${config.defaultJamMasuk} - ${config.defaultJamPulang})`,
                tppNominal: 3500000,
                sourceType: 'manual'
              });
              setIsEmployeeModalOpen(true);
            }}
            className="px-3 py-1.5 text-xs font-semibold bg-emerald-800/80 hover:bg-emerald-700 text-white border border-emerald-600/70 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5 text-emerald-300" />
            <span>Tambah Pegawai</span>
          </button>

          <button
            onClick={() => setIsImportOpen(true)}
            className="px-3 py-1.5 text-xs font-semibold bg-emerald-800/80 hover:bg-emerald-700 text-white border border-emerald-600/70 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileUp className="w-3.5 h-3.5 text-cyan-300" />
            <span>Impor Excel</span>
          </button>

          <button
            onClick={() => setIsRepoModalOpen(true)}
            className="px-3 py-1.5 text-xs font-semibold bg-emerald-800/80 hover:bg-emerald-700 text-white border border-emerald-600/70 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            title="Buka Repositori Arsip Data Excel Kehadiran Per Bulan"
          >
            <Archive className="w-3.5 h-3.5 text-amber-300" />
            <span>Repositori Bulanan ({monthlyRepo.length})</span>
          </button>

          <button
            onClick={() =>
              exportPresensiToExcel(
                filteredEmployees,
                attendanceMap,
                config,
                selectedYear,
                selectedMonth,
                buktiList
              )
            }
            className="px-3 py-1.5 text-xs font-semibold bg-emerald-800/80 hover:bg-emerald-700 text-white border border-emerald-600/70 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            title="Ekspor workbook Log E-Presensi BKD Pemprov Jatim + Sheet Rekap & Predikat"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-lime-300" />
            <span>Ekspor Excel BKD</span>
          </button>

          <button
            onClick={() =>
              exportPresensiToCSV(
                filteredEmployees,
                attendanceMap,
                config,
                selectedYear,
                selectedMonth
              )
            }
            className="px-3 py-1.5 text-xs font-semibold bg-emerald-800/80 hover:bg-emerald-700 text-white border border-emerald-600/70 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-emerald-200" />
            <span>CSV</span>
          </button>

          <button
            onClick={() => setIsLegendOpen(true)}
            className="px-3 py-1.5 text-xs font-semibold bg-emerald-800/80 hover:bg-emerald-700 text-white border border-emerald-600/70 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5 text-yellow-300" />
            <span>Legenda Kode</span>
          </button>

          <button
            onClick={() => setIsKsAnalysisOpen(true)}
            className="px-3 py-1.5 text-xs font-bold bg-indigo-500 hover:bg-indigo-400 text-white rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap shrink-0"
            title="Buka Analisa Bulanan Kepala Sekolah: Peringkat Terbaik–Terburuk, Acuan Nilai SKP/Sikap, dan Poin Dipertahankan/Ditingkatkan/Dinaikkan"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Analisa KS &amp; SKP</span>
          </button>

          <button
            onClick={() => {
              if (!individualEmpId && filteredEmployees[0]) {
                setIndividualEmpId(filteredEmployees[0].id);
              }
              setIsIndividualModalOpen(true);
            }}
            className="px-3 py-1.5 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap shrink-0"
          >
            <IdCard className="w-3.5 h-3.5" />
            <span>Laporan Per Guru</span>
          </button>

          <button
            onClick={() => setIsPrintReportOpen(true)}
            className="px-3 py-1.5 text-xs font-bold bg-sky-400 hover:bg-sky-300 text-slate-950 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak Laporan Resmi</span>
          </button>
        </div>
      </div>

      {/* Menu Set Presensi By Bulan Per Bulan (Januari - Desember) */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 mb-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Calendar className="w-4 h-4 text-emerald-700 shrink-0" />
            <h2 className="text-xs font-bold text-slate-900">
              Set Presensi By Bulan ({selectedYear})
            </h2>
            <span className="text-[11px] text-slate-500 tabular-nums">
              · {yearMonthStatus.filter(m => m.hasData).length}/12 bulan memiliki data
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => void handleArchiveCurrentMonthToRepo()}
              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title={`Simpan arsip presensi bulan ${bulanLabel} ${selectedYear} ke Repositori Bulanan`}
            >
              <Save className="w-3.5 h-3.5 text-emerald-700" />
              <span>Simpan Bulan {bulanLabel}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsImportOpen(true)}
              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileUp className="w-3.5 h-3.5 text-emerald-700" />
              <span>Impor Excel {bulanLabel}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
          {yearMonthStatus.map(mItem => {
            const isSelected = mItem.month === selectedMonth;
            return (
              <button
                key={mItem.month}
                type="button"
                onClick={() => void handleSelectPeriod(selectedYear, mItem.month)}
                title={
                  mItem.hasData
                    ? `${mItem.name} ${selectedYear} — Data presensi tersedia (klik untuk membuka)`
                    : `${mItem.name} ${selectedYear} — Belum ada data presensi`
                }
                className={`px-2 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                  isSelected
                    ? 'bg-emerald-700 border-emerald-700 text-white shadow-xs'
                    : mItem.hasData
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span>{mItem.shortName}</span>
                {mItem.hasData && (
                  <CheckCircle2
                    className={`w-3 h-3 shrink-0 ${
                      isSelected ? 'text-emerald-200' : 'text-emerald-600'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Ringkasan Libur Nasional, Cuti Bersama & Hari Kerja Efektif Bulan Berjalan */}
        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-slate-700 mr-1">
              E-Presensi {bulanLabel} {selectedYear}:
            </span>
            <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold tabular-nums">
              {monthHolidayStats.hariKerjaEfektif} Hari Kerja Efektif
            </span>
            <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 font-semibold tabular-nums">
              {monthHolidayStats.akhirPekan} Akhir Pekan
            </span>
            <span className="px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-800 font-bold tabular-nums">
              {monthHolidayStats.liburNasional} Libur Nasional
            </span>
            <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-300 text-amber-900 font-bold tabular-nums">
              {monthHolidayStats.cutiBersama} Cuti Bersama
            </span>
            {monthHolidayStats.liburInstitusional > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-800 font-bold tabular-nums">
                {monthHolidayStats.liburInstitusional} Libur Sekolah
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
            {monthHolidayStats.items.length > 0 ? (
              monthHolidayStats.items.map(h => (
                <span
                  key={h.id}
                  title={`${getHolidayTypeLabel(h.type)}: ${h.name}`}
                  className={`px-2 py-0.5 rounded border font-semibold ${
                    h.type === 'CUTI_BERSAMA'
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : h.type === 'INSTITUSIONAL'
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-900'
                        : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {Number(h.date.slice(8, 10))} {bulanLabel.slice(0, 3)} ({getHolidayTypeShortLabel(h.type)}):{' '}
                  {h.name.replace(/^Cuti Bersama\s+/i, '')}
                </span>
              ))
            ) : (
              <span className="italic text-slate-500">
                Tidak ada libur nasional / cuti bersama pada bulan ini
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Collapsible Dashboard Statistics */}
      {isDashboardOpen && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 print:hidden">
          <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
              <span>Total GTK Aktif</span>
              <Users className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
              {aggregateStats.total}
            </div>
            <div className="text-[11px] text-slate-600 mt-0.5">
              {aggregateStats.guruCount} Guru · {aggregateStats.tendikCount} Karyawan
            </div>
          </div>

          <div className="bg-white rounded-xl border border-emerald-200 p-3.5 shadow-2xs">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 flex items-center justify-between">
              <span>Tingkat Kehadiran</span>
              <UserCheck className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-black text-emerald-700 mt-1 tabular-nums">
              {aggregateStats.avgPct}%
            </div>
            <div className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
              {aggregateStats.totalHadirTepat} hari tepat waktu
            </div>
          </div>

          <div className="bg-white rounded-xl border border-amber-200 p-3.5 shadow-2xs">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700 flex items-center justify-between">
              <span>Keterlambatan</span>
              <Clock className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl font-black text-amber-700 mt-1 tabular-nums">
              {aggregateStats.totalTerlambatHari}
              <span className="text-xs font-semibold ml-1">hr</span>
            </div>
            <div className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
              Akumulasi {aggregateStats.totalMenitTerlambat} menit
            </div>
          </div>

          <div className="bg-white rounded-xl border border-sky-200 p-3.5 shadow-2xs">
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-700 flex items-center justify-between">
              <span>Sakit / Izin / Cuti</span>
              <FileCheck2 className="w-4 h-4 text-sky-600" />
            </div>
            <div className="text-2xl font-black text-sky-700 mt-1 tabular-nums">
              {aggregateStats.totalSakitIzinCuti}
            </div>
            <div className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
              +{aggregateStats.totalDl} hari Dinas Luar
            </div>
          </div>

          <div className="bg-white rounded-xl border border-rose-200 p-3.5 shadow-2xs">
            <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
              Tanpa Keterangan
            </div>
            <div className="text-2xl font-black text-rose-700 mt-1 tabular-nums">
              {aggregateStats.totalAlpa}
            </div>
            <div className="text-[11px] text-slate-600 mt-0.5">
              Potongan Alpa {config.potonganAlpaPersen}% / hari
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Estimasi Potongan TPP
            </div>
            <div className="text-lg font-black text-slate-900 mt-1 tabular-nums truncate">
              {formatRupiah(aggregateStats.totalPotonganRp)}
            </div>
            <div className="text-[11px] text-emerald-700 font-medium mt-0.5 tabular-nums truncate">
              Uang Makan: {formatRupiah(aggregateStats.totalUangMakanRp)}
            </div>
          </div>
        </div>
      )}

      {/* Visualisasi Tren Kehadiran Guru & Karyawan Per Bulan (Zero-Dependency SVG Chart) */}
      {isDashboardOpen && (
        <ChartSafeBoundary>
          <PresensiMonthlyTrendChart
            employees={employees}
            attendanceMap={attendanceMap}
            config={config}
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
            onSelectMonth={m => void handleSelectPeriod(selectedYear, m)}
          />
        </ChartSafeBoundary>
      )}

      {/* Filter & Search Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[210px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Cari nama guru / karyawan, NIP, jabatan..."
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <Filter className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={filterKategori}
              onChange={e =>
                setFilterKategori(e.target.value as 'ALL' | 'Guru' | 'Karyawan / Tendik')
              }
              className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-medium bg-white"
            >
              <option value="ALL">Semua Kategori (Guru &amp; Karyawan)</option>
              <option value="Guru">Khusus Guru</option>
              <option value="Karyawan / Tendik">Khusus Karyawan / Tendik</option>
            </select>

            <select
              value={filterStatusPegawai}
              onChange={e => setFilterStatusPegawai(e.target.value)}
              className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-medium bg-white"
            >
              <option value="ALL">Semua Status (PNS/PPPK/Honorer)</option>
              <option value="PNS">PNS</option>
              <option value="PPPK">PPPK</option>
              <option value="PPPK PW">PPPK PW</option>
              <option value="GTT">GTT</option>
              <option value="PTT">PTT</option>
              <option value="Honorer">Honorer</option>
            </select>
          </div>
        </div>

        <div className="text-[11px] text-slate-600 flex items-center gap-2">
          <span className="inline-block w-2.5 h-2.5 rounded-xs bg-emerald-500" />
          <span>Klik sel tanggal untuk edit presensi · Klik angka tanggal (1–{daysCount}) untuk atur jadwal masal</span>
        </div>
      </div>

      {/* Interactive Monthly Attendance Matrix Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden print:hidden">
        <div className="overflow-x-auto max-h-[68vh]">
          <table className="w-full border-collapse text-[11px]">
            <thead className="sticky top-0 z-20 bg-slate-900 text-white">
              <tr>
                <th className="sticky left-0 z-30 bg-slate-900 border border-slate-700 px-2 py-2 text-center w-9">
                  No
                </th>
                <th className="sticky left-9 z-30 bg-slate-900 border border-slate-700 px-2.5 py-2 text-left min-w-[210px] max-w-[230px]">
                  Nama / NIP / Jabatan
                </th>
                <th className="border border-slate-700 px-2 py-2 text-center min-w-[95px]">
                  Kategori &amp; Status
                </th>
                {dayColumns.map(col => (
                  <th
                    key={col.dateStr}
                    onClick={() => handleOpenDateBatch(col.dateStr)}
                    title={
                      col.holiday
                        ? `${getHolidayTypeLabel(col.holiday.type)}: ${col.holiday.name} (Klik untuk atur jadwal masal)`
                        : `${col.dayName}, ${col.dateStr} (Klik untuk atur jadwal masal)`
                    }
                    className={`border border-slate-700 px-1 py-1.5 text-center min-w-[44px] cursor-pointer transition-colors hover:bg-emerald-700 ${
                      col.holiday
                        ? col.holiday.type === 'CUTI_BERSAMA'
                          ? 'bg-amber-800 text-amber-100'
                          : col.holiday.type === 'INSTITUSIONAL'
                            ? 'bg-indigo-900 text-indigo-100'
                            : 'bg-rose-900 text-rose-100'
                        : col.isWeekend
                        ? 'bg-slate-800 text-rose-300'
                        : 'bg-slate-900 text-white'
                    }`}
                  >
                    <div className="font-extrabold tabular-nums leading-none">
                      {col.day}
                    </div>
                    <div className="text-[9px] font-medium opacity-85 mt-0.5 leading-none">
                      {col.holiday ? getHolidayTypeShortLabel(col.holiday.type) : col.dayName}
                    </div>
                  </th>
                ))}
                <th className="border border-slate-700 px-1.5 py-2 text-center bg-emerald-950 min-w-[34px]">
                  H
                </th>
                <th className="border border-slate-700 px-1.5 py-2 text-center bg-amber-950 min-w-[34px]">
                  T
                </th>
                <th className="border border-slate-700 px-1.5 py-2 text-center bg-amber-950 min-w-[42px]">
                  Mnt
                </th>
                <th className="border border-slate-700 px-1.5 py-2 text-center bg-sky-950 min-w-[44px]">
                  S/I/C
                </th>
                <th className="border border-slate-700 px-1.5 py-2 text-center bg-rose-950 min-w-[32px]">
                  A
                </th>
                <th className="border border-slate-700 px-1.5 py-2 text-center bg-teal-950 min-w-[34px]">
                  DL
                </th>
                <th
                  className="border border-slate-700 px-1.5 py-2 text-center bg-orange-950 min-w-[34px]"
                  title="Lupa Absen (jam datang & pulang 00:00)"
                >
                  LA
                </th>
                <th className="border border-slate-700 px-1.5 py-2 text-center bg-slate-900 min-w-[46px]">
                  %
                </th>
                <th className="border border-slate-700 px-2 py-2 text-center bg-slate-900 min-w-[96px]">
                  Predikat
                </th>
                <th className="sticky right-0 z-30 bg-slate-900 border border-slate-700 px-2 py-2 text-center min-w-[92px]">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody>
              {summaries.length === 0 ? (
                <tr>
                  <td
                    colSpan={dayColumns.length + 13}
                    className="py-12 text-center text-slate-500 text-xs"
                  >
                    Tidak ada data Guru atau Karyawan yang cocok dengan filter. Klik{' '}
                    <strong>Sinkron Master GTK</strong> untuk menarik data pegawai.
                  </td>
                </tr>
              ) : (
                <>
                  {visibleSummaries.map((sum, idx) => (
                    <PresensiMatrixRow
                      key={sum.employee.id}
                      idx={idx}
                      sum={sum}
                      empRecs={attendanceMap[sum.employee.id] || {}}
                      dayColumns={dayColumns}
                      onOpenCellEdit={handleOpenCellEdit}
                      onOpenIndividual={handleOpenIndividualForEmp}
                      onEditEmp={handleOpenEditEmp}
                    />
                  ))}
                  {visibleSummaries.length < summaries.length && (
                    <tr>
                      <td
                        colSpan={dayColumns.length + 13}
                        className="py-2.5 text-center text-[11px] text-slate-500 bg-slate-50"
                      >
                        Menampilkan {visibleSummaries.length} dari {summaries.length} GTK...
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal 1: Edit Sel Presensi Harian */}
      {cellEditModal.isOpen && cellEditModal.employee && (
        <div className="fixed inset-0 z-[60] bg-slate-900/60 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-3.5 bg-emerald-950 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">Edit Presensi Harian</h3>
                <p className="text-[11px] text-emerald-200">
                  {cellEditModal.employee.nama} · {cellEditModal.dateStr}
                </p>
              </div>
              <button
                onClick={() => setCellEditModal(p => ({ ...p, isOpen: false }))}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Status Kehadiran</label>
                <select
                  value={cellEditModal.status}
                  onChange={e => {
                    const nextStatus = e.target.value as PresensiStatusType;
                    setCellEditModal(p => {
                      const duty = getDefaultJamDinasForDate(p.dateStr, config);
                      const needsDutyTimes =
                        nextStatus === 'HADIR' ||
                        nextStatus === 'TERLAMBAT' ||
                        nextStatus === 'DL_MASUK' ||
                        nextStatus === 'DL_PULANG';
                      return {
                        ...p,
                        status: nextStatus,
                        jamDatang:
                          nextStatus === 'LUPA_ABSEN'
                            ? p.jamDatang || '00:00'
                            : needsDutyTimes && (!p.jamDatang || p.jamDatang === '00:00')
                            ? duty.jamDatang
                            : p.jamDatang,
                        jamPulang:
                          nextStatus === 'LUPA_ABSEN'
                            ? p.jamPulang || '00:00'
                            : needsDutyTimes && (!p.jamPulang || p.jamPulang === '00:00')
                            ? duty.jamPulang
                            : p.jamPulang
                      };
                    });
                  }}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-semibold bg-white"
                >
                  {(Object.keys(STATUS_PRESENSI_META) as PresensiStatusType[]).map(k => (
                    <option key={k} value={k}>
                      [{STATUS_PRESENSI_META[k].code}] {STATUS_PRESENSI_META[k].label}
                    </option>
                  ))}
                </select>
                {cellEditModal.status === 'LUPA_ABSEN' && (() => {
                  const duty = getDefaultJamDinasForDate(cellEditModal.dateStr, config);
                  const activeSub = getLupaAbsenSubType({
                    jamDatang: cellEditModal.jamDatang,
                    jamPulang: cellEditModal.jamPulang,
                    keterangan: cellEditModal.keterangan
                  });
                  const isAutoKet = (ket: string) =>
                    !ket.trim() ||
                    /^(LA\s+Lupa Absen|TAD\s+Tidak Absen Datang|TAP\s+Tidak Absen Pulang)/i.test(
                      ket.trim()
                    );
                  return (
                    <div className="mt-2 space-y-2 text-[11px] text-orange-950 bg-orange-50 border border-orange-200 rounded-lg px-2.5 py-2">
                      <div className="font-medium leading-snug">
                        Pilih posisi lupa absen, lalu sesuaikan Jam Datang atau Jam Pulang di bawah:
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setCellEditModal(p => ({
                              ...p,
                              jamDatang: '00:00',
                              jamPulang:
                                p.jamPulang && !isZeroTimeValue(p.jamPulang)
                                  ? p.jamPulang
                                  : duty.jamPulang,
                              keterangan: isAutoKet(p.keterangan)
                                ? 'TAD Tidak Absen Datang (Lupa Absen Masuk)'
                                : p.keterangan
                            }))
                          }
                          className={`px-2 py-1.5 rounded-md border text-[10.5px] font-bold cursor-pointer transition-colors ${
                            activeSub === 'TAD'
                              ? 'bg-orange-600 text-white border-orange-700'
                              : 'bg-white text-orange-900 border-orange-300 hover:bg-orange-100'
                          }`}
                        >
                          Lupa Masuk (TAD)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCellEditModal(p => ({
                              ...p,
                              jamDatang:
                                p.jamDatang && !isZeroTimeValue(p.jamDatang)
                                  ? p.jamDatang
                                  : duty.jamDatang,
                              jamPulang: '00:00',
                              keterangan: isAutoKet(p.keterangan)
                                ? 'TAP Tidak Absen Pulang (Lupa Absen Pulang)'
                                : p.keterangan
                            }))
                          }
                          className={`px-2 py-1.5 rounded-md border text-[10.5px] font-bold cursor-pointer transition-colors ${
                            activeSub === 'TAP'
                              ? 'bg-orange-600 text-white border-orange-700'
                              : 'bg-white text-orange-900 border-orange-300 hover:bg-orange-100'
                          }`}
                        >
                          Lupa Pulang (TAP)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCellEditModal(p => ({
                              ...p,
                              jamDatang: '00:00',
                              jamPulang: '00:00',
                              keterangan: isAutoKet(p.keterangan)
                                ? 'LA Lupa Absen (00:00 - 00:00)'
                                : p.keterangan
                            }))
                          }
                          className={`px-2 py-1.5 rounded-md border text-[10.5px] font-bold cursor-pointer transition-colors ${
                            activeSub === 'KEDUANYA'
                              ? 'bg-rose-600 text-white border-rose-700'
                              : 'bg-white text-rose-900 border-rose-200 hover:bg-rose-50'
                          }`}
                        >
                          Lupa Keduanya
                        </button>
                      </div>
                    </div>
                  );
                })()}
                {cellEditModal.status === 'IZIN' && (
                  <div className="mt-1.5 text-[11px] font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg px-2.5 py-1.5">
                    <strong>Aturan Izin / Force Majeur:</strong> Jika dalam 1 bulan tercatat <strong>3× dengan keterangan yang sama</strong>, maka <strong>1× dihitung Alpa</strong>. Jika kurang dari 3× dengan keterangan yang sama, tidak dihitung sebagai pelanggaran/alpa.
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Jam Datang ({config.zonaWaktu} · 24 Jam)
                    {cellEditModal.status === 'LUPA_ABSEN' && (
                      <span className="ml-1 font-normal text-orange-700">(00:00 = lupa)</span>
                    )}
                  </label>
                  <Time24WibInput
                    value={cellEditModal.jamDatang}
                    onChange={val => setCellEditModal(p => ({ ...p, jamDatang: val }))}
                    zonaWaktu={config.zonaWaktu}
                    allowEmpty
                    ariaLabel="Jam Datang"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Jam Pulang ({config.zonaWaktu} · 24 Jam)
                    {cellEditModal.status === 'LUPA_ABSEN' && (
                      <span className="ml-1 font-normal text-orange-700">(00:00 = lupa)</span>
                    )}
                  </label>
                  <Time24WibInput
                    value={cellEditModal.jamPulang}
                    onChange={val => setCellEditModal(p => ({ ...p, jamPulang: val }))}
                    zonaWaktu={config.zonaWaktu}
                    allowEmpty
                    ariaLabel="Jam Pulang"
                  />
                </div>
              </div>

              {(cellEditModal.status === 'HADIR' ||
                cellEditModal.status === 'TERLAMBAT' ||
                cellEditModal.status === 'LUPA_ABSEN') && (() => {
                const livePreview = buildNormalizedDailyRecord({
                  dateStr: cellEditModal.dateStr,
                  status: cellEditModal.status,
                  jamDatang: cellEditModal.jamDatang,
                  jamPulang: cellEditModal.jamPulang,
                  keterangan: cellEditModal.keterangan,
                  config
                });
                const liveMeta = resolvePresensiStatusMeta(livePreview.status);
                if (livePreview.status === 'LUPA_ABSEN') {
                  const sub = getLupaAbsenSubType(livePreview);
                  const isHalf = sub === 'TAD' || sub === 'TAP';
                  return (
                    <div
                      className={`px-3 py-2 rounded-lg border text-[11px] flex flex-wrap items-center justify-between gap-2 ${
                        isHalf
                          ? 'border-orange-300 bg-orange-50 text-orange-950'
                          : 'border-rose-300 bg-rose-50 text-rose-950'
                      }`}
                    >
                      <span>
                        <strong>Hitung Otomatis:</strong>{' '}
                        {sub === 'TAD'
                          ? 'Lupa Absen Masuk (TAD)'
                          : sub === 'TAP'
                          ? 'Lupa Absen Pulang (TAP)'
                          : 'Lupa Keduanya (LA)'}
                      </span>
                      <span className="font-mono font-bold tabular-nums">
                        {isHalf
                          ? 'Pelanggaran 0,5 hari · Hadir 0,5'
                          : 'Pelanggaran 1 hari · Hadir 0'}
                      </span>
                    </div>
                  );
                }
                return (
                  <div className="px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50/70 text-[11px] text-emerald-950 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong>Hitung Otomatis:</strong> [{liveMeta.code}] {liveMeta.label}
                    </span>
                    <span className="font-mono font-bold tabular-nums">
                      {livePreview.menitTerlambat
                        ? `Telat +${livePreview.menitTerlambat}m`
                        : 'Tepat Waktu'}
                      {livePreview.menitPulangAwal
                        ? ` · Pulang Awal -${livePreview.menitPulangAwal}m`
                        : ''}
                    </span>
                  </div>
                );
              })()}

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Keterangan / Nomor Surat Tugas
                </label>
                <textarea
                  rows={2}
                  value={cellEditModal.keterangan}
                  onChange={e =>
                    setCellEditModal(p => ({ ...p, keterangan: e.target.value }))
                  }
                  placeholder="Misal: Mengikuti MGMP Surabaya / Surat Dokter / Lupa finger..."
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cellEditModal.applyToAll}
                  onChange={e =>
                    setCellEditModal(p => ({ ...p, applyToAll: e.target.checked }))
                  }
                />
                <span className="font-semibold text-amber-900">
                  Terapkan status &amp; jam ini ke SEMUA pegawai pada tanggal {cellEditModal.dateStr}
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setCellEditModal(p => ({ ...p, isOpen: false }))}
                  className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  onClick={handleSaveCellEdit}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Simpan Presensi</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Pengaturan Jadwal Tanggal Masal */}
      {dateBatchModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">Atur Jadwal Massal Tanggal {dateBatchModal.dateStr}</h3>
                <p className="text-[11px] text-slate-300">
                  Terapkan status libur, dinas luar, atau hadir serentak pada tanggal ini
                </p>
              </div>
              <button
                onClick={() => setDateBatchModal(p => ({ ...p, isOpen: false }))}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Sasaran GTK</label>
                <select
                  value={dateBatchModal.targetKategori}
                  onChange={e =>
                    setDateBatchModal(p => ({
                      ...p,
                      targetKategori: e.target.value as 'ALL' | 'Guru' | 'Karyawan / Tendik'
                    }))
                  }
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white font-semibold"
                >
                  <option value="ALL">Seluruh Guru &amp; Karyawan ({employees.length} orang)</option>
                  <option value="Guru">Khusus Guru</option>
                  <option value="Karyawan / Tendik">Khusus Karyawan / Tendik</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Status Massal</label>
                <select
                  value={dateBatchModal.status}
                  onChange={e => {
                    const st = e.target.value as PresensiStatusType;
                    setDateBatchModal(p => ({
                      ...p,
                      status: st,
                      clearHours: st === 'LIBUR' || st === 'ALPA' || st === 'CUTI'
                    }));
                  }}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white font-semibold"
                >
                  {(Object.keys(STATUS_PRESENSI_META) as PresensiStatusType[]).map(k => (
                    <option key={k} value={k}>
                      [{STATUS_PRESENSI_META[k].code}] {STATUS_PRESENSI_META[k].label}
                    </option>
                  ))}
                </select>
              </div>

              {!dateBatchModal.clearHours && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Jam Datang ({config.zonaWaktu} · 24 Jam)
                    </label>
                    <Time24WibInput
                      value={dateBatchModal.jamDatang}
                      onChange={val => setDateBatchModal(p => ({ ...p, jamDatang: val }))}
                      zonaWaktu={config.zonaWaktu}
                      allowEmpty
                      ariaLabel="Jam Datang Massal"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Jam Pulang ({config.zonaWaktu} · 24 Jam)
                    </label>
                    <Time24WibInput
                      value={dateBatchModal.jamPulang}
                      onChange={val => setDateBatchModal(p => ({ ...p, jamPulang: val }))}
                      zonaWaktu={config.zonaWaktu}
                      allowEmpty
                      ariaLabel="Jam Pulang Massal"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Keterangan</label>
                <input
                  type="text"
                  value={dateBatchModal.keterangan}
                  onChange={e =>
                    setDateBatchModal(p => ({ ...p, keterangan: e.target.value }))
                  }
                  placeholder="Misal: Libur Sekolah / Rapat Dinas / Workshop Kurikulum"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setDateBatchModal(p => ({ ...p, isOpen: false }))}
                  className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  onClick={handleApplyDateBatch}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold cursor-pointer"
                >
                  Terapkan ke Tanggal Ini
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: Presensi Cepat Harian */}
      {isQuickCheckInOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-emerald-900 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-bold">Presensi Cepat Harian (Batch Check-In / Out)</h3>
                <p className="text-[11px] text-emerald-200">
                  Catat kehadiran serentak untuk seluruh atau beberapa Guru &amp; Karyawan terpilih
                </p>
              </div>
              <button
                onClick={() => setIsQuickCheckInOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tanggal</label>
                  <input
                    type="date"
                    value={quickDateStr}
                    onChange={e => setQuickDateStr(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Status</label>
                  <select
                    value={quickStatus}
                    onChange={e => {
                      const nextSt = e.target.value as PresensiStatusType;
                      setQuickStatus(nextSt);
                      if (nextSt !== 'LUPA_ABSEN' && quickJamDatang === '00:00') {
                        setQuickJamDatang(config.defaultJamMasuk || '06:45');
                        setQuickJamPulang(config.defaultJamPulang || '15:15');
                      }
                    }}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2 bg-white font-semibold"
                  >
                    {(Object.keys(STATUS_PRESENSI_META) as PresensiStatusType[]).map(k => (
                      <option key={k} value={k}>
                        [{STATUS_PRESENSI_META[k].code}] {STATUS_PRESENSI_META[k].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Jam Datang ({config.zonaWaktu})
                  </label>
                  <Time24WibInput
                    value={quickJamDatang}
                    onChange={setQuickJamDatang}
                    zonaWaktu={config.zonaWaktu}
                    allowEmpty
                    compact
                    ariaLabel="Jam Datang Cepat"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Jam Pulang ({config.zonaWaktu})
                  </label>
                  <Time24WibInput
                    value={quickJamPulang}
                    onChange={setQuickJamPulang}
                    zonaWaktu={config.zonaWaktu}
                    allowEmpty
                    compact
                    ariaLabel="Jam Pulang Cepat"
                  />
                </div>
              </div>

              {quickStatus === 'LUPA_ABSEN' && (
                <div className="flex flex-wrap items-center gap-2 bg-orange-50 border border-orange-200 rounded-lg px-3 py-2 text-[11px]">
                  <span className="font-semibold text-orange-900">Posisi Lupa Absen:</span>
                  <button
                    type="button"
                    onClick={() => {
                      const duty = getDefaultJamDinasForDate(quickDateStr, config);
                      setQuickJamDatang('00:00');
                      setQuickJamPulang(prev => (prev && !isZeroTimeValue(prev) ? prev : duty.jamPulang));
                      setQuickKeterangan('TAD Tidak Absen Datang (Lupa Absen Masuk)');
                    }}
                    className="px-2 py-1 rounded border border-orange-300 bg-white hover:bg-orange-100 text-orange-900 font-bold cursor-pointer"
                  >
                    Lupa Masuk (TAD · 0,5 hr)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const duty = getDefaultJamDinasForDate(quickDateStr, config);
                      setQuickJamDatang(prev => (prev && !isZeroTimeValue(prev) ? prev : duty.jamDatang));
                      setQuickJamPulang('00:00');
                      setQuickKeterangan('TAP Tidak Absen Pulang (Lupa Absen Pulang)');
                    }}
                    className="px-2 py-1 rounded border border-orange-300 bg-white hover:bg-orange-100 text-orange-900 font-bold cursor-pointer"
                  >
                    Lupa Pulang (TAP · 0,5 hr)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickJamDatang('00:00');
                      setQuickJamPulang('00:00');
                      setQuickKeterangan('LA Lupa Absen (00:00 - 00:00)');
                    }}
                    className="px-2 py-1 rounded border border-rose-200 bg-white hover:bg-rose-50 text-rose-900 font-bold cursor-pointer"
                  >
                    Lupa Keduanya (1 hr)
                  </button>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Keterangan</label>
                <input
                  type="text"
                  value={quickKeterangan}
                  onChange={e => setQuickKeterangan(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 flex items-center justify-between">
                  <span className="font-bold text-slate-700">
                    Pilih Pegawai ({quickSelectedIds.length === 0 ? `Semua (${filteredEmployees.length})` : `${quickSelectedIds.length} terpilih`})
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setQuickSelectedIds(filteredEmployees.map(e => e.id))}
                      className="text-emerald-700 font-bold hover:underline cursor-pointer"
                    >
                      Pilih Semua
                    </button>
                    <button
                      onClick={() => setQuickSelectedIds([])}
                      className="text-slate-600 font-semibold hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                </div>
                <div className="max-h-52 overflow-y-auto divide-y divide-slate-100">
                  {filteredEmployees.map(emp => {
                    const checked = quickSelectedIds.includes(emp.id);
                    return (
                      <label
                        key={emp.id}
                        className="flex items-center justify-between px-3 py-2 hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={e => {
                              setQuickSelectedIds(prev =>
                                e.target.checked
                                  ? [...prev, emp.id]
                                  : prev.filter(id => id !== emp.id)
                              );
                            }}
                          />
                          <div>
                            <div className="font-bold text-slate-900">{emp.nama}</div>
                            <div className="text-[10px] text-slate-500">
                              {emp.kategori} · {emp.statusKepegawaian} · NIP. {emp.nip}
                            </div>
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 shrink-0 text-xs">
              <button
                onClick={() => setIsQuickCheckInOpen(false)}
                className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 cursor-pointer"
              >
                Tutup
              </button>
              <button
                onClick={handleApplyQuickCheckIn}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold cursor-pointer"
              >
                Simpan Presensi Massal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 4: Konfigurasi Jam Kerja, Hari Libur, & Potongan TPP */}
      {isConfigModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-bold">Pengaturan Jam Kerja, Hari Libur &amp; Perhitungan TPP</h3>
              </div>
              <button
                onClick={() => setIsConfigModalOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex border-b border-slate-200 bg-slate-50 px-5 gap-2 pt-2 text-xs shrink-0">
              {[
                { id: 'jam', label: 'Jam Kerja & Penandatangan' },
                { id: 'holidays', label: `Kalender Libur (${(configDraft.holidays || []).length})` },
                { id: 'potongan', label: 'Aturan TPP & Uang Makan' }
              ].map(t => (
                <button
                  key={t.id}
                  onClick={() => setConfigTab(t.id as 'jam' | 'holidays' | 'potongan')}
                  className={`px-3 py-2 font-bold border-b-2 cursor-pointer ${
                    configTab === t.id
                      ? 'border-emerald-700 text-emerald-900 bg-white rounded-t-lg'
                      : 'border-transparent text-slate-600'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
              {configTab === 'jam' && (
                <>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900">
                          Standar Waktu Indonesia (Format 24 Jam)
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Pengaturan jam masuk &amp; pulang selalu menggunakan format 24 jam (00:00 – 23:59 {configDraft.zonaWaktu}) tanpa AM/PM.
                        </div>
                      </div>
                      <select
                        aria-label="Zona Waktu Indonesia"
                        value={configDraft.zonaWaktu}
                        onChange={e =>
                          setConfigDraft(p => ({
                            ...p,
                            zonaWaktu: e.target.value as 'WIB' | 'WITA' | 'WIT'
                          }))
                        }
                        className="border border-slate-300 rounded-lg px-2.5 py-1.5 font-bold bg-white text-slate-900 shrink-0"
                      >
                        <option value="WIB">WIB (Indonesia Barat · UTC+7 · 24 Jam)</option>
                        <option value="WITA">WITA (Indonesia Tengah · UTC+8 · 24 Jam)</option>
                        <option value="WIT">WIT (Indonesia Timur · UTC+9 · 24 Jam)</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Jam Masuk Baku ({configDraft.zonaWaktu})
                        </label>
                        <Time24WibInput
                          data-testid="config-jam-masuk"
                          value={configDraft.defaultJamMasuk}
                          onChange={val => setConfigDraft(p => ({ ...p, defaultJamMasuk: val }))}
                          zonaWaktu={configDraft.zonaWaktu}
                          ariaLabel="Jam Masuk Baku"
                          defaultHour="06"
                          defaultMinute="45"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Pulang Sen–Kam ({configDraft.zonaWaktu})
                        </label>
                        <Time24WibInput
                          data-testid="config-jam-pulang"
                          value={configDraft.defaultJamPulang}
                          onChange={val => setConfigDraft(p => ({ ...p, defaultJamPulang: val }))}
                          zonaWaktu={configDraft.zonaWaktu}
                          ariaLabel="Jam Pulang Senin sampai Kamis"
                          defaultHour="15"
                          defaultMinute="15"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Pulang Jumat ({configDraft.zonaWaktu})
                        </label>
                        <Time24WibInput
                          data-testid="config-jam-pulang-jumat"
                          value={configDraft.defaultJamPulangJumat}
                          onChange={val =>
                            setConfigDraft(p => ({ ...p, defaultJamPulangJumat: val }))
                          }
                          zonaWaktu={configDraft.zonaWaktu}
                          ariaLabel="Jam Pulang Jumat"
                          defaultHour="11"
                          defaultMinute="30"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Toleransi (Menit)</label>
                        <input
                          type="number"
                          min={0}
                          max={60}
                          value={configDraft.toleransiKeterlambatanMenit}
                          onChange={e =>
                            setConfigDraft(p => ({
                              ...p,
                              toleransiKeterlambatanMenit: Number(e.target.value || 0)
                            }))
                          }
                          className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono tabular-nums bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Kota Penandatanganan Laporan
                      </label>
                      <input
                        type="text"
                        value={configDraft.kotaTandaTangan}
                        placeholder="Surabaya"
                        onChange={e =>
                          setConfigDraft(p => ({ ...p, kotaTandaTangan: e.target.value }))
                        }
                        className="w-full border border-slate-300 rounded-lg px-3 py-2"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-bold text-slate-700">
                          Tanggal Pengesahan Laporan TTD
                        </label>
                        {configDraft.tanggalPengesahanIso && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfigDraft(p => ({ ...p, tanggalPengesahanIso: '' }))
                            }
                            className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                          >
                            Akhir Bulan Otomatis
                          </button>
                        )}
                      </div>
                      <input
                        type="date"
                        aria-label="Tanggal Pengesahan Laporan TTD"
                        value={configDraft.tanggalPengesahanIso || ''}
                        onChange={e =>
                          setConfigDraft(p => ({ ...p, tanggalPengesahanIso: e.target.value }))
                        }
                        className="w-full border border-slate-300 rounded-lg px-3 py-1.5 font-mono tabular-nums bg-white"
                      />
                      <div className="mt-1 text-[11px] text-slate-500">
                        Tercetak di TTD:{' '}
                        <span className="font-semibold text-slate-800">
                          {resolvePresensiSignatureDateLabel(
                            configDraft,
                            daysCount,
                            bulanLabel,
                            selectedYear
                          )}
                        </span>
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-slate-700 mb-1">
                        Jabatan Penandatangan (Kepala Sekolah)
                      </label>
                      <input
                        type="text"
                        value={configDraft.ttdAtasanJabatan}
                        placeholder={`Kepala Sekolah ${profile.namaSekolah || 'SMA Negeri 9 Surabaya'}`}
                        onChange={e =>
                          setConfigDraft(p => ({ ...p, ttdAtasanJabatan: e.target.value }))
                        }
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Nama Atasan (Kepala Sekolah)</label>
                      <input
                        type="text"
                        value={configDraft.ttdAtasanNama}
                        onChange={e =>
                          setConfigDraft(p => ({ ...p, ttdAtasanNama: e.target.value }))
                        }
                        className="w-full border border-slate-300 rounded-lg px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">NIP Kepala Sekolah</label>
                      <input
                        type="text"
                        value={configDraft.ttdAtasanNip}
                        onChange={e =>
                          setConfigDraft(p => ({ ...p, ttdAtasanNip: e.target.value }))
                        }
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Admin / Koord. Tata Usaha</label>
                      <input
                        type="text"
                        value={configDraft.ttdOperatorNama}
                        onChange={e =>
                          setConfigDraft(p => ({ ...p, ttdOperatorNama: e.target.value }))
                        }
                        className="w-full border border-slate-300 rounded-lg px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">NIP Koord. Tata Usaha</label>
                      <input
                        type="text"
                        value={configDraft.ttdOperatorNip}
                        onChange={e =>
                          setConfigDraft(p => ({ ...p, ttdOperatorNip: e.target.value }))
                        }
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recalcAfterSave}
                      onChange={e => setRecalcAfterSave(e.target.checked)}
                    />
                    <span className="font-semibold text-emerald-900">
                      Hitung ulang seluruh log keterlambatan &amp; status hadir sesuai jam masuk baru
                    </span>
                  </label>
                </>
              )}

              {configTab === 'holidays' && (() => {
                const activeMonthPrefix = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-`;
                const prevDateMap = new Map((config.holidays || []).map(x => [x.date, x]));
                const draftDateMap = new Map((configDraft.holidays || []).map(x => [x.date, x]));
                const removedDraftDates = Array.from(prevDateMap.keys()).filter(
                  d => !draftDateMap.has(d) && getDayOfWeekFromIso(d) !== 0 && getDayOfWeekFromIso(d) !== 6
                );
                const addedOrUpdatedDraftDates = Array.from(draftDateMap.entries())
                  .filter(([d, hol]) => {
                    const prev = prevDateMap.get(d);
                    return !prev || prev.name !== hol.name || prev.type !== hol.type;
                  })
                  .map(([d]) => d);
                const hasPendingHolidayDiff =
                  removedDraftDates.length > 0 || addedOrUpdatedDraftDates.length > 0;

                return (
                  <div className="space-y-3">
                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                      <div className="text-[11px] font-bold text-slate-800">
                        Tambah Hari Libur Nasional / Sekolah Baru
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <input
                          type="date"
                          aria-label="Tanggal hari libur baru"
                          value={newHoliday.date}
                          onChange={e => setNewHoliday(p => ({ ...p, date: e.target.value }))}
                          className="sm:col-span-3 border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono bg-white"
                        />
                        <input
                          type="text"
                          aria-label="Nama hari libur baru"
                          value={newHoliday.name}
                          onChange={e => setNewHoliday(p => ({ ...p, name: e.target.value }))}
                          placeholder="Nama hari libur..."
                          className="sm:col-span-4 border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                        />
                        <select
                          aria-label="Jenis hari libur baru"
                          value={newHoliday.type}
                          onChange={e =>
                            setNewHoliday(p => ({
                              ...p,
                              type: e.target.value as PresensiHolidayItem['type']
                            }))
                          }
                          className="sm:col-span-3 border border-slate-300 rounded-lg px-2 py-1.5 bg-white font-semibold"
                        >
                          <option value="NASIONAL">Libur Nasional</option>
                          <option value="CUTI_BERSAMA">Cuti Bersama</option>
                          <option value="INSTITUSIONAL">Libur Institusional</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            if (!newHoliday.date || !newHoliday.name.trim()) return;
                            setConfigDraft(p => ({
                              ...p,
                              holidays: [
                                {
                                  id: `hol-${Date.now()}`,
                                  date: newHoliday.date,
                                  name: newHoliday.name.trim(),
                                  type: newHoliday.type
                                },
                                ...p.holidays.filter(h => h.date !== newHoliday.date)
                              ]
                            }));
                          }}
                          className="sm:col-span-2 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Tambah</span>
                        </button>
                      </div>
                    </div>

                    {hasPendingHolidayDiff && (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 space-y-2">
                        <div className="text-[11px] font-bold">
                          Perubahan Kalender Libur Terdeteksi (Belum Disinkronkan ke Presensi):
                        </div>
                        <div className="text-[11px] leading-snug space-y-1">
                          {removedDraftDates.length > 0 && (
                            <p>
                              • <strong>{removedDraftDates.length} tanggal libur dihapus/digeser</strong> ({removedDraftDates.join(', ')}):
                              saat diterapkan, presensi otomatis terhitung <strong>Hadir (V)</strong> sesuai Jam Dinas{' '}
                              <span className="font-mono font-bold">
                                ({configDraft.defaultJamMasuk}–{configDraft.defaultJamPulang}, Jum&apos;at {configDraft.defaultJamPulangJumat} {configDraft.zonaWaktu})
                              </span>{' '}
                              serta tetap dapat diedit dan muncul di seluruh laporan.
                            </p>
                          )}
                          {addedOrUpdatedDraftDates.length > 0 && (
                            <p>
                              • <strong>{addedOrUpdatedDraftDates.length} tanggal libur ditambah/diubah</strong> ({addedOrUpdatedDraftDates.join(', ')}):
                              presensi akan disesuaikan menjadi <strong>Libur (L)</strong>.
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => applyConfigAndReconcile(false)}
                          className="px-3 py-1.5 bg-amber-700 hover:bg-amber-800 text-white rounded-lg font-bold text-[11px] cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Terapkan Perubahan Libur ke Presensi Sekarang</span>
                        </button>
                      </div>
                    )}

                    <div className="text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2 px-0.5">
                      <span>
                        Klik <strong>Ubah</strong> untuk mengganti tanggal/nama/jenis libur, atau{' '}
                        <strong>Hapus</strong> agar tanggal tersebut otomatis dihitung Hadir sesuai Jam Dinas.
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setConfigDraft(p => {
                              const { merged } = mergeOfficialHolidays2026(p.holidays || []);
                              return { ...p, holidays: merged };
                            });
                          }}
                          className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 rounded-md font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          title="Lengkapi 17 Hari Libur Nasional & 8 Cuti Bersama SKB 3 Menteri 2026 tanpa menghapus libur sekolah kustom"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Sinkron SKB 3 Menteri 2026</span>
                        </button>
                        <span className="font-mono font-semibold text-slate-700">
                          Total: {(configDraft.holidays || []).length} tanggal
                        </span>
                      </div>
                    </div>

                    <div className="max-h-64 overflow-y-auto divide-y divide-slate-200 border border-slate-200 rounded-xl">
                      {(configDraft.holidays || []).length === 0 ? (
                        <div className="p-4 text-center text-slate-500 text-xs">
                          Daftar hari libur kosong. Semua hari Senin–Jum&apos;at dihitung hari kerja dinas aktif.
                        </div>
                      ) : (
                        (configDraft.holidays || [])
                          .slice()
                          .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
                          .map(h => {
                            const isCurrentMonth = h.date.startsWith(activeMonthPrefix);
                            const isEditing = editingHolidayId === h.id && editingHolidayDraft !== null;
                            const dayLabel = NAMA_HARI_SINGKAT[getDayOfWeekFromIso(h.date)] || '';

                            if (isEditing && editingHolidayDraft) {
                              return (
                                <div key={h.id} className="p-2.5 bg-emerald-50/70 space-y-2">
                                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                    <input
                                      type="date"
                                      aria-label={`Ubah tanggal libur ${h.name}`}
                                      value={editingHolidayDraft.date}
                                      onChange={e =>
                                        setEditingHolidayDraft(d =>
                                          d ? { ...d, date: e.target.value } : d
                                        )
                                      }
                                      className="sm:col-span-3 border border-emerald-400 rounded-lg px-2 py-1 font-mono bg-white"
                                    />
                                    <input
                                      type="text"
                                      aria-label={`Ubah nama libur ${h.name}`}
                                      value={editingHolidayDraft.name}
                                      onChange={e =>
                                        setEditingHolidayDraft(d =>
                                          d ? { ...d, name: e.target.value } : d
                                        )
                                      }
                                      className="sm:col-span-5 border border-emerald-400 rounded-lg px-2 py-1 bg-white"
                                    />
                                    <select
                                      aria-label={`Ubah jenis libur ${h.name}`}
                                      value={editingHolidayDraft.type}
                                      onChange={e =>
                                        setEditingHolidayDraft(d =>
                                          d
                                            ? {
                                                ...d,
                                                type: e.target.value as PresensiHolidayItem['type']
                                              }
                                            : d
                                        )
                                      }
                                      className="sm:col-span-4 border border-emerald-400 rounded-lg px-2 py-1 bg-white font-semibold"
                                    >
                                      <option value="NASIONAL">Libur Nasional</option>
                                      <option value="CUTI_BERSAMA">Cuti Bersama</option>
                                      <option value="INSTITUSIONAL">Libur Institusional</option>
                                    </select>
                                  </div>
                                  <div className="flex justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingHolidayId(null);
                                        setEditingHolidayDraft(null);
                                      }}
                                      className="px-2.5 py-1 border border-slate-300 bg-white rounded-md text-[11px] font-semibold text-slate-700 cursor-pointer"
                                    >
                                      Batal
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (
                                          !editingHolidayDraft.date ||
                                          !editingHolidayDraft.name.trim()
                                        ) {
                                          return;
                                        }
                                        setConfigDraft(p => ({
                                          ...p,
                                          holidays: p.holidays
                                            .filter(
                                              x =>
                                                x.id === h.id ||
                                                x.date !== editingHolidayDraft.date
                                            )
                                            .map(x =>
                                              x.id === h.id
                                                ? {
                                                    ...x,
                                                    date: editingHolidayDraft.date,
                                                    name: editingHolidayDraft.name.trim(),
                                                    type: editingHolidayDraft.type
                                                  }
                                                : x
                                            )
                                        }));
                                        setEditingHolidayId(null);
                                        setEditingHolidayDraft(null);
                                      }}
                                      className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-md text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                                    >
                                      <Save className="w-3 h-3" />
                                      <span>Simpan Baris</span>
                                    </button>
                                  </div>
                                </div>
                              );
                            }

                            return (
                              <div
                                key={h.id}
                                className={`px-3 py-2 flex items-center justify-between gap-2 ${
                                  isCurrentMonth ? 'bg-rose-50/40 hover:bg-rose-50/70' : 'hover:bg-slate-50'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <span className="font-mono font-bold text-rose-700 mr-1.5 tabular-nums">
                                    {h.date}
                                  </span>
                                  <span className="text-[10px] font-semibold text-slate-500 mr-2">
                                    ({dayLabel})
                                  </span>
                                  <span className="font-semibold text-slate-900">{h.name}</span>
                                  <span
                                    className={`ml-2 text-[10px] px-1.5 py-0.5 rounded-xs border font-bold ${
                                      h.type === 'CUTI_BERSAMA'
                                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                                        : h.type === 'INSTITUSIONAL'
                                          ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                                          : 'bg-rose-50 border-rose-200 text-rose-800'
                                    }`}
                                  >
                                    {getHolidayTypeLabel(h.type)}
                                  </span>
                                  {isCurrentMonth && (
                                    <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded-xs bg-emerald-100 border border-emerald-300 text-emerald-900 font-bold">
                                      Bulan Aktif
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingHolidayId(h.id);
                                      setEditingHolidayDraft({
                                        date: h.date,
                                        name: h.name,
                                        type: h.type
                                      });
                                    }}
                                    title="Ubah tanggal, nama, atau jenis hari libur"
                                    className="px-2 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded flex items-center gap-1 cursor-pointer"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                    <span>Ubah</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfigDraft(p => ({
                                        ...p,
                                        holidays: p.holidays.filter(x => x.id !== h.id)
                                      }))
                                    }
                                    title="Hapus hari libur — presensi hari kerja otomatis terhitung Hadir sesuai Jam Dinas"
                                    className="px-2 py-1 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded flex items-center gap-1 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>Hapus</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })
                      )}
                    </div>
                  </div>
                );
              })()}

              {configTab === 'potongan' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Potongan TPP / Menit Telat (%)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={configDraft.potonganTppPerMenitPersen}
                      onChange={e =>
                        setConfigDraft(p => ({
                          ...p,
                          potonganTppPerMenitPersen: Number(e.target.value || 0)
                        }))
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Potongan Alpa / Hari (%)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={configDraft.potonganAlpaPersen}
                      onChange={e =>
                        setConfigDraft(p => ({
                          ...p,
                          potonganAlpaPersen: Number(e.target.value || 0)
                        }))
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Tarif Uang Makan / Hari (Rp)
                    </label>
                    <input
                      type="number"
                      step="1000"
                      value={configDraft.tarifMakanHarian}
                      onChange={e =>
                        setConfigDraft(p => ({
                          ...p,
                          tarifMakanHarian: Number(e.target.value || 0)
                        }))
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 shrink-0 text-xs">
              <button
                onClick={() => setIsConfigModalOpen(false)}
                className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={handleSaveConfig}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold cursor-pointer"
              >
                Simpan Pengaturan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 5: Tambah / Edit Pegawai */}
      {isEmployeeModalOpen && editingEmp && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">Data Pegawai &amp; Parameter TPP</h3>
              <button
                onClick={() => {
                  setIsEmployeeModalOpen(false);
                  setEditingEmp(null);
                }}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Nama Lengkap &amp; Gelar</label>
                  <input
                    type="text"
                    value={editingEmp.nama}
                    onChange={e => setEditingEmp({ ...editingEmp, nama: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">NIP / NI PPPK</label>
                  <input
                    type="text"
                    value={editingEmp.nip}
                    onChange={e => setEditingEmp({ ...editingEmp, nip: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Kategori GTK</label>
                  <select
                    value={editingEmp.kategori}
                    onChange={e =>
                      setEditingEmp({
                        ...editingEmp,
                        kategori: e.target.value as 'Guru' | 'Karyawan / Tendik'
                      })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    <option value="Guru">Guru</option>
                    <option value="Karyawan / Tendik">Karyawan / Tendik</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Status Kepegawaian</label>
                  <select
                    value={editingEmp.statusKepegawaian}
                    onChange={e =>
                      setEditingEmp({
                        ...editingEmp,
                        statusKepegawaian: e.target
                          .value as PresensiEmployeeItem['statusKepegawaian']
                      })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    <option value="PNS">PNS</option>
                    <option value="PPPK">PPPK</option>
                    <option value="PPPK PW">PPPK PW</option>
                    <option value="GTT">GTT</option>
                    <option value="PTT">PTT</option>
                    <option value="Honorer">Honorer</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">TPP / Tunjangan (Rp)</label>
                  <input
                    type="number"
                    step="50000"
                    value={editingEmp.tppNominal}
                    onChange={e =>
                      setEditingEmp({
                        ...editingEmp,
                        tppNominal: Number(e.target.value || 0)
                      })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Jabatan</label>
                  <input
                    type="text"
                    value={editingEmp.jabatan}
                    onChange={e => setEditingEmp({ ...editingEmp, jabatan: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                {employees.some(e => e.id === editingEmp.id) ? (
                  <button
                    onClick={() => {
                      handleDeleteEmployee(editingEmp.id);
                      setIsEmployeeModalOpen(false);
                      setEditingEmp(null);
                    }}
                    className="px-3 py-2 text-rose-700 hover:bg-rose-50 rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus Pegawai</span>
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setIsEmployeeModalOpen(false);
                      setEditingEmp(null);
                    }}
                    className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    onClick={handleSaveEmployee}
                    className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold cursor-pointer"
                  >
                    Simpan Data
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 6: Bukti Izin / SPTJM Lupa Absen */}
      {isBuktiModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-bold">Arsip Bukti Izin, Sakit &amp; SPTJM Lupa Absen</h3>
                <p className="text-[11px] text-slate-300">
                  Pengajuan otomatis menandai sel tanggal pada matriks presensi pegawai
                </p>
              </div>
              <button
                onClick={() => setIsBuktiModalOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">Pegawai</label>
                    <select
                      value={newBukti.employeeId}
                      onChange={e => setNewBukti(p => ({ ...p, employeeId: e.target.value }))}
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                    >
                      {employees.map(emp => (
                        <option key={emp.id} value={emp.id}>
                          {emp.nama} ({emp.kategori})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Kategori</label>
                    <select
                      value={newBukti.kategoriIjin}
                      onChange={e =>
                        setNewBukti(p => ({
                          ...p,
                          kategoriIjin: e.target.value as PresensiBuktiIzinItem['kategoriIjin']
                        }))
                      }
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                    >
                      <option value="Lupa Absen Datang">Lupa Absen Datang</option>
                      <option value="Lupa Absen Pulang">Lupa Absen Pulang</option>
                      <option value="Lupa Keduanya">Lupa Keduanya</option>
                      <option value="Sakit">Sakit (Surat Dokter)</option>
                      <option value="Izin Khusus">Izin Khusus</option>
                      <option value="Dinas Luar">Dinas Luar</option>
                      <option value="Force Majeure">Force Majeure / Kendala Mesin</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Tgl Mulai</label>
                    <input
                      type="date"
                      value={newBukti.tanggalMulai}
                      onChange={e =>
                        setNewBukti(p => ({ ...p, tanggalMulai: e.target.value }))
                      }
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Tgl Selesai</label>
                    <input
                      type="date"
                      value={newBukti.tanggalSelesai}
                      onChange={e =>
                        setNewBukti(p => ({ ...p, tanggalSelesai: e.target.value }))
                      }
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">No. Surat / SPTJM</label>
                    <input
                      type="text"
                      value={newBukti.nomorSurat}
                      onChange={e =>
                        setNewBukti(p => ({ ...p, nomorSurat: e.target.value }))
                      }
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <input
                    type="text"
                    value={newBukti.keterangan}
                    onChange={e => setNewBukti(p => ({ ...p, keterangan: e.target.value }))}
                    placeholder="Keterangan alasan..."
                    className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 bg-white"
                  />
                  <button
                    onClick={handleSaveBukti}
                    className="px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold cursor-pointer shrink-0"
                  >
                    + Simpan &amp; Terapkan ke Matriks
                  </button>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-100 text-slate-700 font-bold">
                    <tr>
                      <th className="p-2 border-b border-slate-200">Pegawai</th>
                      <th className="p-2 border-b border-slate-200">Kategori &amp; No. Surat</th>
                      <th className="p-2 border-b border-slate-200">Tanggal</th>
                      <th className="p-2 border-b border-slate-200">Keterangan</th>
                      <th className="p-2 border-b border-slate-200 text-center">Hapus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {buktiList.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-slate-500">
                          Belum ada arsip bukti izin atau SPTJM tercatat.
                        </td>
                      </tr>
                    ) : (
                      buktiList.map(b => (
                        <tr key={b.id}>
                          <td className="p-2 font-bold text-slate-900">
                            {b.nama}
                            <div className="text-[10px] font-mono text-slate-500">{b.nip}</div>
                          </td>
                          <td className="p-2">
                            <span className="font-semibold text-orange-800">{b.kategoriIjin}</span>
                            <div className="text-[10px] text-slate-500">{b.nomorSurat}</div>
                          </td>
                          <td className="p-2 font-mono text-[11px]">
                            {b.tanggalMulai}
                            {b.tanggalSelesai !== b.tanggalMulai ? ` s.d ${b.tanggalSelesai}` : ''}
                          </td>
                          <td className="p-2 text-slate-600">{b.keterangan}</td>
                          <td className="p-2 text-center">
                            <button
                              onClick={() =>
                                setBuktiList(prev => prev.filter(x => x.id !== b.id))
                              }
                              className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 7: Legenda Kode Status */}
      {isLegendOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">Legenda Kode Status E-Presensi BKD</h3>
              <button
                onClick={() => setIsLegendOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {(Object.keys(STATUS_PRESENSI_META) as PresensiStatusType[]).map(k => {
                const m = STATUS_PRESENSI_META[k];
                return (
                  <div
                    key={k}
                    className={`p-2.5 rounded-xl border flex items-start gap-2.5 ${m.cellBg} ${m.badgeBorder}`}
                  >
                    <span
                      className={`px-2 py-0.5 rounded font-black text-xs shrink-0 ${m.badgeBg}`}
                    >
                      {m.code}
                    </span>
                    <div>
                      <div className="font-bold text-slate-900">{m.label}</div>
                      <div className="text-[11px] text-slate-600">{m.shortDesc}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal 8: Impor Excel */}
      {isImportOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">Impor Data Presensi dari Excel</h3>
              <button
                onClick={() => setIsImportOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="text-slate-600 space-y-1.5">
                <p>
                  Mendukung <strong>Template Log E-Presensi BKD Pemprov Jatim</strong> (kolom{' '}
                  <strong>No, Nip, Nama, Jenis, Unit Kerja, Jenis Shift, 1/{selectedMonth}/
                  {String(selectedYear).slice(-2)} s.d {daysCount}/{selectedMonth}/
                  {String(selectedYear).slice(-2)}</strong>{' '}
                  beserta rekapitulasi potongan) maupun format legacy{' '}
                  <strong>Tgl_01 s.d Tgl_{daysCount}</strong>.
                </p>
                <p className="text-[11px] text-slate-500">
                  Kode harian terbaca otomatis: <strong>Y, T, TAP, TAD, LA, DLDK-P/S, DLLK, KFM-S, KTL, I, S, C, X</strong> beserta jam datang &amp; pulang serta periode bulan.
                </p>
              </div>

              <button
                onClick={() =>
                  downloadPresensiExcelTemplate(employees, selectedYear, selectedMonth, config)
                }
                className="w-full py-2 px-3 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Unduh Template Log BKD ({bulanLabel} {selectedYear})</span>
              </button>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Mode Impor</label>
                <select
                  value={importMode}
                  onChange={e => setImportMode(e.target.value as 'merge' | 'replace')}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                >
                  <option value="replace">Gunakan Data Excel Ini Saja (Hapus/Ganti Timpa)</option>
                  <option value="merge">Gabungkan &amp; Perbarui Tanpa Duplikat (Merge)</option>
                </select>
              </div>

              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                <label className="flex items-start gap-2 cursor-pointer text-slate-800">
                  <input
                    type="checkbox"
                    checked={autoSaveImportToRepo}
                    onChange={e => setAutoSaveImportToRepo(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>
                    <strong>Simpan otomatis ke Repositori Bulanan</strong> (beserta file Excel asli agar bisa dimunculkan &amp; dicetak kembali sewaktu-waktu)
                  </span>
                </label>
                {autoSaveImportToRepo && (
                  <input
                    type="text"
                    value={importArchiveLabel}
                    onChange={e => setImportArchiveLabel(e.target.value)}
                    placeholder={`Label arsip opsional (otomatis: Log BKD ${bulanLabel} ${selectedYear})`}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                )}
              </div>

              <label
                className={`block border-2 border-dashed rounded-xl p-5 text-center transition-colors ${
                  isImportingExcel
                    ? 'border-emerald-400 bg-emerald-50/70 cursor-wait'
                    : 'border-slate-300 hover:border-emerald-500 cursor-pointer bg-slate-50'
                }`}
              >
                {isImportingExcel ? (
                  <div className="space-y-1.5">
                    <RefreshCw className="w-7 h-7 text-emerald-700 mx-auto animate-spin" />
                    <div className="font-bold text-emerald-900">
                      Memproses &amp; Menyimpan Data Excel...
                    </div>
                    <div className="text-[11px] text-emerald-700">
                      Mohon tunggu sebentar, sedang mengurai jadwal harian dan menyinkronkan repositori.
                    </div>
                  </div>
                ) : (
                  <>
                    <FileUp className="w-7 h-7 text-emerald-700 mx-auto mb-1.5" />
                    <div className="font-bold text-slate-800">Pilih File Log BKD (.xlsx / .xls)</div>
                  </>
                )}
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  disabled={isImportingExcel}
                  onChange={handleImportExcelFile}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Modal 8A: Hapus Data Dummy / Kosongkan Absensi */}
      {isClearDataOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-3.5 bg-rose-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-rose-200" />
                <h3 className="text-sm font-bold">Hapus Data Dummy / Kosongkan Absensi</h3>
              </div>
              <button
                onClick={() => setIsClearDataOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs text-slate-700">
              <p className="leading-relaxed">
                Gunakan menu ini untuk membersihkan seluruh data dummy, sisa impor sebelumnya, atau data timpa pada tabel absensi guru dan tendik. Arsip resmi yang sudah tersimpan di <strong>Repositori Bulanan</strong> tetap aman.
              </p>

              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                <div className="font-bold text-slate-900">Daftar Pegawai Setelah Dihapus:</div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="clearEmpOpt"
                    checked={clearEmployeeOption === 'keep'}
                    onChange={() => setClearEmployeeOption('keep')}
                  />
                  <span>Pertahankan daftar nama pegawai, kosongkan catatan kehadirannya saja</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="clearEmpOpt"
                    checked={clearEmployeeOption === 'empty'}
                    onChange={() => setClearEmployeeOption('empty')}
                  />
                  <span>Kosongkan daftar pegawai &amp; catatan kehadiran (siap unggah Excel murni)</span>
                </label>
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  onClick={handlePurgePresensiDummyOnly}
                  className="w-full py-2.5 px-3 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-950 font-bold cursor-pointer"
                >
                  Hapus Data Dummy Saja (Pertahankan Data Excel &amp; Manual)
                </button>
                <button
                  onClick={() => void handleRepairAndLightenPresensiCache()}
                  disabled={isCleaningCache}
                  className="w-full py-2.5 px-3 rounded-lg border border-emerald-400 bg-emerald-50 hover:bg-emerald-100 text-emerald-950 font-bold cursor-pointer disabled:opacity-60"
                >
                  {isCleaningCache
                    ? 'Membersihkan Cache & Data Error...'
                    : 'Bersihkan Cache Error & Ringankan Halaman (Tanpa Hapus Data Valid)'}
                </button>
                <button
                  onClick={() => void handleClearAttendanceData('month')}
                  className="w-full py-2.5 px-3 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 font-bold cursor-pointer"
                >
                  Kosongkan Absensi Bulan {bulanLabel} {selectedYear} Saja
                </button>
                <button
                  onClick={() => void handleClearAttendanceData('all')}
                  className="w-full py-2.5 px-3 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-bold cursor-pointer"
                >
                  Kosongkan Seluruh Data Absensi (Semua Bulan)
                </button>
                <button
                  onClick={() => setIsClearDataOpen(false)}
                  className="w-full py-2 px-3 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 8B: Repositori Arsip Data Excel Kehadiran Per Bulan (mounted lazily when open) */}
      {isRepoModalOpen && (
        <PresensiMonthlyRepoModal
          isOpen={isRepoModalOpen}
          onClose={() => setIsRepoModalOpen(false)}
          repoList={monthlyRepo}
          selectedYear={selectedYear}
          selectedMonth={selectedMonth}
          config={config}
          buktiList={buktiList}
          onArchiveCurrentMonth={handleArchiveCurrentMonthToRepo}
          onLoadArchive={handleLoadArchiveFromRepo}
          onMergeYearArchivesToChart={handleMergeYearArchivesToChart}
          onDownloadRawExcel={handleDownloadRepoRawExcel}
          onRenameArchive={handleRenameArchive}
          onDeleteArchive={handleDeleteArchive}
          onOpenImportModal={() => setIsImportOpen(true)}
        />
      )}

      {/* Modal 9: Studio Laporan Kehadiran Per Guru (mounted lazily when open) */}
      {isIndividualModalOpen && selectedIndividualEmp && selectedIndividualSummary && (
        <PresensiIndividualReportModal
          isOpen={isIndividualModalOpen}
          onClose={() => setIsIndividualModalOpen(false)}
          profile={profile}
          config={config}
          employees={employees}
          selectedEmp={selectedIndividualEmp}
          onSelectEmp={setIndividualEmpId}
          summary={selectedIndividualSummary}
          dayColumns={dayColumns}
          empRecords={attendanceMap[selectedIndividualEmp.id] || {}}
          selectedYear={selectedYear}
          selectedMonth={selectedMonth}
          bulanLabel={bulanLabel}
          daysCount={daysCount}
          paperSize={paperSize}
          onChangePaperSize={setPaperSize}
          includeTtdStamp={includeTtdStamp}
          onChangeIncludeTtdStamp={setIncludeTtdStamp}
          resolvedTtdUrl={resolvedTtdUrl}
          resolvedStempelUrl={resolvedStempelUrl}
          onChangeTanggalPengesahan={handleUpdateTanggalPengesahan}
          onEditDate={dateStr => {
            if (selectedIndividualEmp) {
              handleOpenCellEdit(selectedIndividualEmp, dateStr);
            }
          }}
          onInlineUpdateDate={(dateStr, patch) => {
            if (selectedIndividualEmp) {
              handleInlineUpdateDateForEmp(selectedIndividualEmp, dateStr, patch);
            }
          }}
          onRecalculateEmployee={() => {
            if (selectedIndividualEmp) {
              handleRecalculateEmpAttendance(selectedIndividualEmp);
            }
          }}
          onTriggerPrint={() => triggerPrint('individual')}
        />
      )}

      {/* Modal 9B: Analisa Kehadiran Bulanan untuk Kepala Sekolah & Acuan Nilai SKP */}
      {isKsAnalysisOpen && (
        <PresensiKsAnalysisModal
          isOpen={isKsAnalysisOpen}
          onClose={() => setIsKsAnalysisOpen(false)}
          profile={profile}
          config={config}
          employees={employees}
          attendanceMap={attendanceMap}
          selectedYear={selectedYear}
          selectedMonth={selectedMonth}
          bulanLabel={bulanLabel}
          daysCount={daysCount}
          onChangePeriod={(y, m) => void handleSelectPeriod(y, m)}
          paperSize={paperSize}
          onChangePaperSize={setPaperSize}
          orientation={ksAnalysisOrient}
          onChangeOrientation={setKsAnalysisOrient}
          includeTtdStamp={includeTtdStamp}
          onChangeIncludeTtdStamp={setIncludeTtdStamp}
          resolvedTtdUrl={resolvedTtdUrl}
          resolvedStempelUrl={resolvedStempelUrl}
          onChangeTanggalPengesahan={handleUpdateTanggalPengesahan}
          typography={typography}
          onChangeTypography={next => {
            setTypography(next);
            saveStoredPrintTypography('sman9_presensi_typo_v1', next);
          }}
          onOpenIndividual={empId => {
            setIsKsAnalysisOpen(false);
            setIndividualEmpId(empId);
            setIsIndividualModalOpen(true);
          }}
          onOpenImportModal={() => {
            setIsKsAnalysisOpen(false);
            setIsImportOpen(true);
          }}
          onTriggerPrint={() => triggerPrint('ks_analysis')}
        />
      )}

      {/* Modal 10: Cetak Laporan Rekapitulasi Resmi (Landscape BKD Matrix Sheet) */}
      {isPrintReportOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-3 sm:p-5 print:static print:bg-white print:p-0">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-[96vw] w-full max-h-[94vh] flex flex-col overflow-hidden print:max-h-none print:border-none print:shadow-none">
            <div className="px-5 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 shrink-0 print:hidden">
              <div className="flex items-center gap-2">
                <Printer className="w-4 h-4 text-sky-400" />
                <span className="text-sm font-bold">
                  Pratinjau Cetak Laporan Resmi E-Presensi ({bulanLabel} {selectedYear})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <PrintTypographyBar
                  value={typography}
                  onChange={next => {
                    setTypography(next);
                    saveStoredPrintTypography('sman9_presensi_typo_v1', next);
                  }}
                />
                <select
                  value={paperSize}
                  onChange={e => setPaperSize(e.target.value as PrintPaperSize)}
                  className="bg-slate-800 border border-slate-600 text-white text-xs rounded-lg px-2.5 py-1.5"
                >
                  <option value="F4">F4 / Folio Landscape</option>
                  <option value="A4">A4 Landscape</option>
                </select>
                <label className="flex items-center gap-1.5 text-xs bg-slate-800 px-2.5 py-1.5 rounded-lg cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeTtdStamp}
                    onChange={e => setIncludeTtdStamp(e.target.checked)}
                  />
                  <span>TTD &amp; Stempel</span>
                </label>
                <div className="flex items-center gap-1.5 text-xs bg-slate-800 border border-slate-600 px-2.5 py-1 rounded-lg">
                  <Calendar className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="text-slate-300 font-semibold whitespace-nowrap">Tgl TTD:</span>
                  <input
                    type="date"
                    aria-label="Tanggal Pengesahan Laporan Matriks"
                    value={config.tanggalPengesahanIso || ''}
                    onChange={e => handleUpdateTanggalPengesahan(e.target.value)}
                    className="bg-slate-900 border border-slate-600 text-white rounded px-1.5 py-0.5 font-mono text-xs tabular-nums"
                  />
                  {config.tanggalPengesahanIso && (
                    <button
                      type="button"
                      onClick={() => handleUpdateTanggalPengesahan('')}
                      className="text-[11px] text-amber-300 hover:text-amber-200 underline cursor-pointer whitespace-nowrap"
                      title="Gunakan akhir bulan otomatis"
                    >
                      Auto
                    </button>
                  )}
                </div>
                <button
                  onClick={() => triggerPrint('matrix')}
                  className="px-3.5 py-1.5 bg-sky-400 hover:bg-sky-300 text-slate-950 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Sekarang</span>
                </button>
                <button
                  onClick={() => setIsPrintReportOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-auto flex-1 bg-slate-200 print:bg-white print:p-0">
              <div
                id="printable-presensi-report"
                className="presensi-sheet-scope bg-white text-black mx-auto p-4 border border-slate-300 shadow-lg print:border-none print:shadow-none print:p-0"
                style={{
                  width: paperSize === 'F4' ? '314mm' : '281mm',
                  ...getPrintTypographyStyleVars(typography)
                }}
              >
                <OfficialKopSurat profile={profile} compact dense />

                <div className="text-center my-1.5">
                  <h2 className="text-[13px] font-extrabold uppercase tracking-wide">
                    LAPORAN REKAPITULASI PRESENSI KEHADIRAN GURU &amp; KARYAWAN
                  </h2>
                  <div className="text-[10.5px] font-semibold">
                    Unit Kerja: {config.namaSubUnit} · Periode: {bulanLabel} {selectedYear} · Jumlah GTK: {summaries.length} Orang
                  </div>
                </div>

                <table className="presensi-print-table w-full border-collapse text-[8px] mt-2">
                  <thead>
                    <tr className="bg-slate-100 font-bold text-center">
                      <th rowSpan={2} className="border border-slate-900 py-1 px-0.5 w-6">
                        No
                      </th>
                      <th rowSpan={2} className="border border-slate-900 py-1 px-1 text-left w-36">
                        Nama Pegawai / NIP
                      </th>
                      <th rowSpan={2} className="border border-slate-900 py-1 px-0.5 w-12">
                        Status
                      </th>
                      <th colSpan={dayColumns.length} className="border border-slate-900 py-0.5">
                        Tanggal ({bulanLabel} {selectedYear})
                      </th>
                      <th colSpan={9} className="border border-slate-900 py-0.5">
                        Rekapitulasi
                      </th>
                    </tr>
                    <tr className="bg-slate-100 font-bold text-center">
                      {dayColumns.map(col => (
                        <th
                          key={col.dateStr}
                          className={`border border-slate-900 py-0.5 px-0 text-[7px] ${
                            col.isWeekend || col.holiday ? 'bg-slate-200 text-rose-800' : ''
                          }`}
                        >
                          {col.day}
                        </th>
                      ))}
                      <th className="border border-slate-900 px-0.5 w-6">H</th>
                      <th className="border border-slate-900 px-0.5 w-6">T</th>
                      <th className="border border-slate-900 px-0.5 w-7">Mnt</th>
                      <th className="border border-slate-900 px-0.5 w-6">S</th>
                      <th className="border border-slate-900 px-0.5 w-6">I/C</th>
                      <th className="border border-slate-900 px-0.5 w-6">A</th>
                      <th className="border border-slate-900 px-0.5 w-6">LA</th>
                      <th className="border border-slate-900 px-0.5 w-8">%</th>
                      <th className="border border-slate-900 px-0.5 w-11">Pred.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summaries.map((sum, idx) => {
                      const emp = sum.employee;
                      const empRecs = attendanceMap[emp.id] || {};
                      const pred = evaluateAttendancePredicate(sum);
                      return (
                        <tr key={emp.id}>
                          <td className="border border-slate-900 text-center font-mono">
                            {idx + 1}
                          </td>
                          <td className="border border-slate-900 px-1 py-0.5 leading-tight">
                            <div className="font-bold truncate">{emp.nama}</div>
                            <div className="text-[7px] font-mono">NIP. {emp.nip}</div>
                          </td>
                          <td className="border border-slate-900 text-center text-[7px]">
                            {emp.statusKepegawaian}
                          </td>
                          {dayColumns.map(col => {
                            const rec = empRecs[col.dateStr];
                            const isUnrecordedWeekday = !rec && !col.isWeekend && !col.holiday;
                            const st: PresensiStatusType =
                              rec?.status ||
                              (col.isWeekend || col.holiday ? 'LIBUR' : 'HADIR');
                            const code = isUnrecordedWeekday ? '—' : resolvePresensiStatusMeta(st).code;
                            return (
                              <td
                                key={col.dateStr}
                                onClick={() => handleOpenCellEdit(emp, col.dateStr)}
                                title={`Klik untuk ubah presensi ${emp.nama} tgl ${col.dateStr}${
                                  rec?.jamDatang ? ` (${rec.jamDatang}–${rec.jamPulang || '-'})` : ''
                                }`}
                                className={`border border-slate-900 text-center font-bold cursor-pointer hover:ring-1 hover:ring-emerald-600 ${
                                  isUnrecordedWeekday
                                    ? 'bg-slate-50 text-slate-400'
                                    : st === 'LIBUR'
                                    ? 'bg-slate-100 text-slate-500'
                                    : st === 'TERLAMBAT'
                                    ? 'bg-amber-100 text-amber-900'
                                    : st === 'ALPA'
                                    ? 'bg-rose-100 text-rose-900'
                                    : st === 'LUPA_ABSEN'
                                    ? 'bg-orange-100 text-orange-900'
                                    : ''
                                }`}
                              >
                                {code}
                              </td>
                            );
                          })}
                          <td className="border border-slate-900 text-center font-bold">
                            {sum.hadirTepat}
                          </td>
                          <td className="border border-slate-900 text-center">
                            {sum.terlambatHari}
                          </td>
                          <td className="border border-slate-900 text-center font-mono">
                            {sum.totalMenitTerlambat}
                          </td>
                          <td className="border border-slate-900 text-center">{sum.sakit}</td>
                          <td className="border border-slate-900 text-center">
                            {sum.izin + sum.cuti}
                          </td>
                          <td className={`border border-slate-900 text-center ${sum.pelanggaranSerius ? 'bg-rose-100 font-extrabold text-rose-900' : ''}`}>
                            {sum.alpa}{sum.pelanggaranSerius ? '!' : ''}
                          </td>
                          <td className="border border-slate-900 text-center">{sum.lupaAbsen}</td>
                          <td className="border border-slate-900 text-center font-bold">
                            {sum.persentaseHadir}%
                          </td>
                          <td className={`border border-slate-900 text-center font-bold text-[7px] ${sum.pelanggaranSerius ? 'bg-rose-100 text-rose-900' : ''}`}>
                            {pred.grade} ({pred.label === 'Sangat Baik' ? 'SB' : pred.label === 'Pelanggaran Serius' ? 'PS' : pred.label === 'Pembinaan Khusus' ? 'PK' : pred.label})
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <div className="mt-2 flex items-start justify-between gap-4 text-[9px]">
                  <div className="border border-slate-800 px-2.5 py-1.5 rounded-xs max-w-xl space-y-0.5">
                    <div className="font-bold uppercase">Keterangan Kode Status, Jam Dinas &amp; Predikat:</div>
                    <div>
                      <strong>V</strong> = Hadir · <strong>T</strong> = Terlambat ·{' '}
                      <strong>S</strong> = Sakit · <strong>I</strong> = Izin ·{' '}
                      <strong>C</strong> = Cuti · <strong>A</strong> = Alpa ·{' '}
                      <strong>DL</strong> = Dinas Luar · <strong>LA</strong> = Lupa Absen (SPTJM) ·{' '}
                      <strong>L</strong> = Libur
                    </div>
                    <div>
                      <strong>Jam Dinas Baku:</strong> Sen–Kam {config.defaultJamMasuk}–{config.defaultJamPulang} {config.zonaWaktu} · Jum&apos;at {config.defaultJamMasuk}–{config.defaultJamPulangJumat} {config.zonaWaktu} ·{' '}
                      <strong>Hari Kerja Efektif:</strong> {monthHolidayStats.hariKerjaEfektif} hr ({monthHolidayStats.akhirPekan} akhir pekan, {monthHolidayStats.liburNasional} Libur Nasional, {monthHolidayStats.cutiBersama} Cuti Bersama
                      {monthHolidayStats.liburInstitusional > 0 ? `, ${monthHolidayStats.liburInstitusional} Libur Sekolah` : ''}) ·{' '}
                      <strong>Rincian Libur {bulanLabel}:</strong>{' '}
                      {monthHolidayStats.items.length > 0
                        ? monthHolidayStats.items
                            .map(
                              h =>
                                `${Number(h.date.slice(8, 10))} (${getHolidayTypeShortLabel(h.type)}: ${h.name})`
                            )
                            .join(', ')
                        : 'Tidak ada libur nasional / cuti bersama'}
                    </div>
                    <div>
                      <strong>Predikat:</strong> <strong>A (SB)</strong> = Sangat Baik (≥98%) ·{' '}
                      <strong>B</strong> = Baik (92–97,9%) · <strong>C</strong> = Cukup (85–91,9%) ·{' '}
                      <strong>D</strong> = Kurang (75–84,9%) · <strong>E (PK)</strong> = Pembinaan Khusus (&lt;75%)
                    </div>
                  </div>

                  <div className="flex gap-8 items-start">
                    <OfficialMergedSignatureBlock
                      topLabel="Mengetahui,"
                      jabatan="Koordinator Tata Usaha"
                      nama={config.ttdOperatorNama}
                      nip={config.ttdOperatorNip}
                      includeStampAndTtd={false}
                      compact
                    />

                    <OfficialMergedSignatureBlock
                      topLabel={resolvePresensiSignatureDateLabel(config, daysCount, bulanLabel, selectedYear)}
                      jabatan={normalizePresensiAtasanJabatan(
                        config.ttdAtasanJabatan,
                        profile.namaSekolah
                      )}
                      nama={config.ttdAtasanNama}
                      nip={config.ttdAtasanNip}
                      schoolName={profile.namaSekolah}
                      includeStampAndTtd={includeTtdStamp}
                      resolvedTtdUrl={resolvedTtdUrl}
                      resolvedStempelUrl={resolvedStempelUrl}
                      compact
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 max-w-md bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-2xl border border-emerald-500/60 flex items-center gap-3 print:hidden">
          <div className="w-7 h-7 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0 font-black">
            ✓
          </div>
          <p className="text-xs font-medium text-slate-100 flex-1 leading-snug">
            {toastMsg}
          </p>
          <button
            onClick={() => setToastMsg(null)}
            className="text-slate-400 hover:text-white text-xs font-bold p-1 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
};
