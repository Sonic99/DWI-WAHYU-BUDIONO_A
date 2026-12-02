import {
  DailyPresensiRecord,
  Guru,
  PresensiBuktiIzinItem,
  PresensiConfig,
  PresensiEmployeeItem,
  PresensiMonthlyRepoItem,
  Tendik
} from '../types';
import {
  buildDefaultPresensiConfig,
  deduplicatePresensiEmployees,
  isValidIsoDateKey,
  NAMA_BULAN_ID,
  parseImportedPresensiExcel,
  remapAttendanceMapByEmployeeAliases,
  sanitizeAndCleanAttendanceMap
} from '../utils/presensiBkd';
import {
  getStoredPresensiBukti,
  getStoredPresensiConfig,
  getStoredPresensiEmployees,
  getStoredPresensiMap,
  getStoredPresensiUpdatedAtMs,
  getStoredSchoolProfile,
  markModulesDummyPurged,
  runPresensiStartupHygiene,
  runWithoutRepositoryBroadcast,
  saveStoredPresensiEmployees,
  saveStoredPresensiMap,
  touchPresensiUpdatedAt
} from './storageService';
import {
  buildPresensiMonthlyRepoItem,
  cleanupLegacyAndCorruptPresensiIdb,
  clearPresensiActiveIdbState,
  loadPresensiActiveStateFromIdb,
  loadPresensiMonthlyRepo,
  savePresensiActiveStateToIdb,
  upsertPresensiMonthlyRepoItem
} from './presensiRepoStorage';

export interface PresensiDatabaseBootstrap {
  config: PresensiConfig;
  employees: PresensiEmployeeItem[];
  attendanceMap: Record<string, Record<string, DailyPresensiRecord>>;
  buktiList: PresensiBuktiIzinItem[];
}

export const countAttendanceDateEntries = (
  map: Record<string, Record<string, DailyPresensiRecord>>
): number => {
  let total = 0;
  Object.values(map || {}).forEach(recs => {
    if (recs && typeof recs === 'object' && !Array.isArray(recs)) {
      total += Object.keys(recs).length;
    }
  });
  return total;
};

/**
 * Inisialisasi sinkron database Presensi saat membuka menu Kehadiran Guru.
 * Selalu self-healing & dijamin tidak melempar galat ke React render tree.
 */
export const bootstrapPresensiDatabase = (
  guruList: Guru[],
  tendikList: Tendik[]
): PresensiDatabaseBootstrap => {
  return runWithoutRepositoryBroadcast(() => {
    const safeGuru = Array.isArray(guruList) ? guruList : [];
    const safeTendik = Array.isArray(tendikList) ? tendikList : [];

    try {
      runPresensiStartupHygiene(false, safeGuru, safeTendik);
    } catch {
      // Abaikan jika localStorage terkunci
    }

    let cfg: PresensiConfig;
    try {
      cfg = getStoredPresensiConfig();
    } catch {
      cfg = buildDefaultPresensiConfig(getStoredSchoolProfile());
    }

    let emps: PresensiEmployeeItem[] = [];
    try {
      emps = deduplicatePresensiEmployees(
        getStoredPresensiEmployees(safeGuru, safeTendik),
        true
      ).employees;
    } catch {
      emps = [];
    }

    let map: Record<string, Record<string, DailyPresensiRecord>> = {};
    try {
      const rawMap = getStoredPresensiMap(2026, 11, cfg, emps);
      map = sanitizeAndCleanAttendanceMap(rawMap, emps, true).map;
    } catch {
      map = {};
    }

    let buktiList: PresensiBuktiIzinItem[] = [];
    try {
      buktiList = getStoredPresensiBukti();
    } catch {
      buktiList = [];
    }

    return { config: cfg, employees: emps, attendanceMap: map, buktiList };
  });
};

/**
 * Hidrasi asinkron repositori bulanan & state aktif dari IndexedDB tanpa membekukan UI.
 */
export const syncPresensiDatabaseFromIdb = async (
  localBootstrap: PresensiDatabaseBootstrap
): Promise<{
  monthlyRepo: PresensiMonthlyRepoItem[];
  restoredActive?: {
    employees: PresensiEmployeeItem[];
    attendanceMap: Record<string, Record<string, DailyPresensiRecord>>;
  };
}> => {
  try {
    await cleanupLegacyAndCorruptPresensiIdb();
    const [repoList, idbActive] = await Promise.all([
      loadPresensiMonthlyRepo(),
      loadPresensiActiveStateFromIdb()
    ]);

    const safeRepo = Array.isArray(repoList) ? repoList : [];
    const localDateCount = countAttendanceDateEntries(localBootstrap.attendanceMap);
    const localEmpCount = localBootstrap.employees.length;
    const localUpdatedMs = getStoredPresensiUpdatedAtMs();

    if (idbActive && Array.isArray(idbActive.employees)) {
      const idbDateCount = countAttendanceDateEntries(idbActive.attendanceMap);
      const idbUpdatedMs = idbActive.updatedAt ? Date.parse(idbActive.updatedAt) : 0;
      const validIdbUpdatedMs = Number.isFinite(idbUpdatedMs) ? idbUpdatedMs : 0;

      const shouldRestoreFromIdb =
        (localDateCount === 0 && idbDateCount > 0 && localUpdatedMs === 0) ||
        (idbActive.employees.length > 0 && localEmpCount === 0 && localUpdatedMs === 0) ||
        (validIdbUpdatedMs > localUpdatedMs && idbDateCount > 0);

      if (shouldRestoreFromIdb) {
        const dedupedIdb = deduplicatePresensiEmployees(idbActive.employees, true);
        const remappedIdb = remapAttendanceMapByEmployeeAliases(
          idbActive.attendanceMap || {},
          dedupedIdb.idAliasMap
        );
        const cleanedIdb = sanitizeAndCleanAttendanceMap(
          remappedIdb,
          dedupedIdb.employees,
          true
        );
        return {
          monthlyRepo: safeRepo,
          restoredActive: {
            employees: dedupedIdb.employees,
            attendanceMap: cleanedIdb.map
          }
        };
      }
    }

    return { monthlyRepo: safeRepo };
  } catch {
    return { monthlyRepo: [] };
  }
};

export const persistActivePresensiDatabase = async (
  employees: PresensiEmployeeItem[],
  attendanceMap: Record<string, Record<string, DailyPresensiRecord>>
): Promise<void> => {
  const deduped = deduplicatePresensiEmployees(employees, true);
  const remapped = remapAttendanceMapByEmployeeAliases(attendanceMap, deduped.idAliasMap);
  saveStoredPresensiEmployees(deduped.employees);
  saveStoredPresensiMap(remapped);
  await savePresensiActiveStateToIdb(deduped.employees, remapped);
};

export const resolvePresensiPeriodSwitch = async (params: {
  targetYear: number;
  targetMonth: number;
  employees: PresensiEmployeeItem[];
  attendanceMap: Record<string, Record<string, DailyPresensiRecord>>;
  monthlyRepo: PresensiMonthlyRepoItem[];
}): Promise<{
  employees?: PresensiEmployeeItem[];
  attendanceMap?: Record<string, Record<string, DailyPresensiRecord>>;
  monthlyRepo?: PresensiMonthlyRepoItem[];
  loadedArchiveLabel?: string;
  loadedEmployeeCount?: number;
}> => {
  const { targetYear, targetMonth, employees, attendanceMap, monthlyRepo } = params;
  const monthPrefix = `${targetYear}-${String(targetMonth).padStart(2, '0')}-`;

  const hasVisibleActiveData = employees.some(emp => {
    const recs = attendanceMap[emp.id];
    return Boolean(
      recs &&
        typeof recs === 'object' &&
        Object.keys(recs).some(d => typeof d === 'string' && d.startsWith(monthPrefix))
    );
  });

  if (hasVisibleActiveData) {
    return {};
  }

  let repoSource = Array.isArray(monthlyRepo) ? monthlyRepo : [];
  let match = repoSource.find(
    r =>
      r &&
      r.year === targetYear &&
      r.month === targetMonth &&
      ((Array.isArray(r.employees) && r.employees.length > 0) ||
        Object.keys(r.monthAttendanceMap || {}).length > 0)
  );

  let updatedRepo: PresensiMonthlyRepoItem[] | undefined;
  if (!match) {
    repoSource = await loadPresensiMonthlyRepo();
    updatedRepo = repoSource;
    match = repoSource.find(
      r =>
        r &&
        r.year === targetYear &&
        r.month === targetMonth &&
        ((Array.isArray(r.employees) && r.employees.length > 0) ||
          Object.keys(r.monthAttendanceMap || {}).length > 0)
    );
  }

  if (!match) {
    return updatedRepo ? { monthlyRepo: updatedRepo } : {};
  }

  const archiveDeduped = deduplicatePresensiEmployees(match.employees || [], true);
  const archiveMap = remapAttendanceMapByEmployeeAliases(
    match.monthAttendanceMap || {},
    archiveDeduped.idAliasMap
  );
  const mergedListInfo = deduplicatePresensiEmployees(
    [...employees, ...archiveDeduped.employees.map(e => ({ ...e }))],
    true
  );
  const remappedArchive = remapAttendanceMapByEmployeeAliases(
    archiveMap,
    mergedListInfo.idAliasMap
  );
  const remappedCurrent = remapAttendanceMapByEmployeeAliases(
    attendanceMap,
    mergedListInfo.idAliasMap
  );

  const nextMap: Record<string, Record<string, DailyPresensiRecord>> = {
    ...remappedCurrent
  };
  Object.entries(remappedArchive).forEach(([empId, monthRecs]) => {
    nextMap[empId] = {
      ...(nextMap[empId] || {}),
      ...monthRecs
    };
  });

  return {
    employees: mergedListInfo.employees,
    attendanceMap: nextMap,
    monthlyRepo: updatedRepo,
    loadedArchiveLabel: match.label,
    loadedEmployeeCount: archiveDeduped.employees.length
  };
};

export const applyBkdExcelImportToDatabase = async (params: {
  file: File;
  rawBuffer: ArrayBuffer;
  importMode: 'merge' | 'replace';
  autoSaveToRepo: boolean;
  archiveLabel: string;
  selectedYear: number;
  selectedMonth: number;
  employees: PresensiEmployeeItem[];
  attendanceMap: Record<string, Record<string, DailyPresensiRecord>>;
  config: PresensiConfig;
  monthlyRepo: PresensiMonthlyRepoItem[];
  actorName: string;
}): Promise<{
  ok: boolean;
  targetYear: number;
  targetMonth: number;
  employees: PresensiEmployeeItem[];
  attendanceMap: Record<string, Record<string, DailyPresensiRecord>>;
  importedCount: number;
  monthlyRepo?: PresensiMonthlyRepoItem[];
}> => {
  const {
    file,
    rawBuffer,
    importMode,
    autoSaveToRepo,
    archiveLabel,
    selectedYear,
    selectedMonth,
    employees,
    attendanceMap,
    config,
    monthlyRepo,
    actorName
  } = params;

  const parsed = await parseImportedPresensiExcel(
    file,
    employees,
    config,
    selectedYear,
    selectedMonth,
    rawBuffer
  );

  if (parsed.employees.length === 0) {
    return {
      ok: false,
      targetYear: selectedYear,
      targetMonth: selectedMonth,
      employees,
      attendanceMap,
      importedCount: 0
    };
  }

  const targetYear = parsed.detectedYear || selectedYear;
  const targetMonth = parsed.detectedMonth || selectedMonth;
  const monthPrefix = `${targetYear}-${String(targetMonth).padStart(2, '0')}-`;

  const dedupedExcel = deduplicatePresensiEmployees(parsed.employees, true);
  const exactExcelEmployees = dedupedExcel.employees;
  const exactExcelMap = remapAttendanceMapByEmployeeAliases(
    parsed.attendanceMap,
    dedupedExcel.idAliasMap
  );

  let nextEmployeesState: PresensiEmployeeItem[];
  let nextAttendanceState: Record<string, Record<string, DailyPresensiRecord>>;

  if (importMode === 'replace') {
    nextEmployeesState = exactExcelEmployees;
    const nextMap: Record<string, Record<string, DailyPresensiRecord>> = {};
    Object.entries(attendanceMap || {}).forEach(([empId, recs]) => {
      const keptOtherMonths: Record<string, DailyPresensiRecord> = {};
      Object.entries(recs || {}).forEach(([dStr, rec]) => {
        if (typeof dStr === 'string' && !dStr.startsWith(monthPrefix)) {
          keptOtherMonths[dStr] = rec;
        }
      });
      if (Object.keys(keptOtherMonths).length > 0) {
        nextMap[empId] = keptOtherMonths;
      }
    });
    Object.entries(exactExcelMap).forEach(([empId, recs]) => {
      nextMap[empId] = {
        ...(nextMap[empId] || {}),
        ...recs
      };
    });
    nextAttendanceState = nextMap;
  } else {
    const mergedListInfo = deduplicatePresensiEmployees(
      [...employees, ...exactExcelEmployees],
      true
    );
    nextEmployeesState = mergedListInfo.employees;
    const remappedPrev = remapAttendanceMapByEmployeeAliases(
      attendanceMap,
      mergedListInfo.idAliasMap
    );
    const remappedExcel = remapAttendanceMapByEmployeeAliases(
      exactExcelMap,
      mergedListInfo.idAliasMap
    );
    const merged = { ...remappedPrev };
    Object.entries(remappedExcel).forEach(([id, recs]) => {
      merged[id] = { ...(merged[id] || {}), ...recs };
    });
    nextAttendanceState = merged;
  }

  saveStoredPresensiEmployees(nextEmployeesState);
  saveStoredPresensiMap(nextAttendanceState);
  await savePresensiActiveStateToIdb(nextEmployeesState, nextAttendanceState);

  let updatedRepo: PresensiMonthlyRepoItem[] | undefined;
  if (autoSaveToRepo) {
    const autoLabel = `Log BKD ${NAMA_BULAN_ID[targetMonth - 1] || targetMonth} ${targetYear}`;
    const existingSamePeriod = !archiveLabel.trim()
      ? monthlyRepo.find(
          r =>
            r &&
            r.year === targetYear &&
            r.month === targetMonth &&
            r.sourceType === 'excel_import' &&
            (r.fileName === file.name || r.label === autoLabel)
        )
      : undefined;

    const repoItem = buildPresensiMonthlyRepoItem({
      id: existingSamePeriod?.id,
      year: targetYear,
      month: targetMonth,
      label: archiveLabel.trim() || autoLabel,
      fileName: file.name,
      fileSizeBytes: file.size,
      sourceType: 'excel_import',
      importMode,
      importedBy: actorName,
      employees: exactExcelEmployees,
      attendanceMap: exactExcelMap,
      config,
      hasRawExcelFile: true
    });
    updatedRepo = await upsertPresensiMonthlyRepoItem(repoItem, {
      buffer: rawBuffer,
      fileName: file.name,
      mimeType: file.type
    });
  }

  return {
    ok: true,
    targetYear,
    targetMonth,
    employees: nextEmployeesState,
    attendanceMap: nextAttendanceState,
    importedCount: exactExcelEmployees.length,
    monthlyRepo: updatedRepo
  };
};

export const archiveMonthToDatabase = async (params: {
  year: number;
  month: number;
  customLabel?: string;
  customNote?: string;
  actorName: string;
  employees: PresensiEmployeeItem[];
  attendanceMap: Record<string, Record<string, DailyPresensiRecord>>;
  config: PresensiConfig;
}): Promise<{ nextRepo: PresensiMonthlyRepoItem[]; archivedCount: number }> => {
  const { year, month, customLabel, customNote, actorName, employees, attendanceMap, config } =
    params;
  const deduped = deduplicatePresensiEmployees(employees, true);
  const remappedMap = remapAttendanceMapByEmployeeAliases(attendanceMap, deduped.idAliasMap);
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}-`;

  const activeMonthEmployees = deduped.employees.filter(emp => {
    const empRecs = remappedMap[emp.id];
    return Boolean(
      empRecs &&
        typeof empRecs === 'object' &&
        Object.keys(empRecs).some(d => typeof d === 'string' && d.startsWith(monthPrefix))
    );
  });
  const employeesToArchive =
    activeMonthEmployees.length > 0 ? activeMonthEmployees : deduped.employees;

  const repoItem = buildPresensiMonthlyRepoItem({
    year,
    month,
    label: customLabel,
    sourceType: 'manual_snapshot',
    importedBy: actorName,
    employees: employeesToArchive,
    attendanceMap: remappedMap,
    config,
    catatan: customNote,
    hasRawExcelFile: false
  });
  const nextRepo = await upsertPresensiMonthlyRepoItem(repoItem);
  return { nextRepo, archivedCount: employeesToArchive.length };
};

export const clearDatabasePeriodOrAll = async (params: {
  scope: 'month' | 'all';
  clearEmployeeOption: 'keep' | 'empty';
  selectedYear: number;
  selectedMonth: number;
  employees: PresensiEmployeeItem[];
  attendanceMap: Record<string, Record<string, DailyPresensiRecord>>;
}): Promise<{
  employees: PresensiEmployeeItem[];
  attendanceMap: Record<string, Record<string, DailyPresensiRecord>>;
}> => {
  const { scope, clearEmployeeOption, selectedYear, selectedMonth, employees, attendanceMap } =
    params;

  if (scope === 'month') {
    const prefix = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-`;
    const nextMap: Record<string, Record<string, DailyPresensiRecord>> = {};
    Object.entries(attendanceMap || {}).forEach(([empId, recs]) => {
      const kept: Record<string, DailyPresensiRecord> = {};
      Object.entries(recs || {}).forEach(([dStr, rec]) => {
        if (typeof dStr === 'string' && isValidIsoDateKey(dStr) && !dStr.startsWith(prefix)) {
          kept[dStr] = rec;
        }
      });
      if (Object.keys(kept).length > 0) nextMap[empId] = kept;
    });
    const nextEmployees = clearEmployeeOption === 'empty' ? [] : employees;
    saveStoredPresensiEmployees(nextEmployees);
    saveStoredPresensiMap(nextMap);
    touchPresensiUpdatedAt();
    await savePresensiActiveStateToIdb(nextEmployees, nextMap);
    return { employees: nextEmployees, attendanceMap: nextMap };
  }

  if (clearEmployeeOption === 'empty') {
    markModulesDummyPurged(['presensi']);
  }
  const nextEmployees = clearEmployeeOption === 'empty' ? [] : employees;
  saveStoredPresensiEmployees(nextEmployees);
  saveStoredPresensiMap({});
  touchPresensiUpdatedAt();
  if (clearEmployeeOption === 'empty') {
    await clearPresensiActiveIdbState();
  } else {
    await savePresensiActiveStateToIdb(nextEmployees, {});
  }
  return { employees: nextEmployees, attendanceMap: {} };
};

export const repairAndCompactPresensiDb = async (
  guruList: Guru[],
  tendikList: Tendik[],
  selectedYear: number,
  selectedMonth: number
): Promise<{
  config: PresensiConfig;
  employees: PresensiEmployeeItem[];
  attendanceMap: Record<string, Record<string, DailyPresensiRecord>>;
  buktiList: PresensiBuktiIzinItem[];
  monthlyRepo: PresensiMonthlyRepoItem[];
  removedCount: number;
}> => {
  const lsRes = runPresensiStartupHygiene(true, guruList, tendikList);
  const idbRemoved = await cleanupLegacyAndCorruptPresensiIdb();
  const freshConfig = getStoredPresensiConfig();
  const freshEmployees = getStoredPresensiEmployees(guruList, tendikList);
  const freshMap = getStoredPresensiMap(selectedYear, selectedMonth, freshConfig, freshEmployees);
  const freshBukti = getStoredPresensiBukti();
  const freshRepo = await loadPresensiMonthlyRepo();
  touchPresensiUpdatedAt();

  return {
    config: freshConfig,
    employees: freshEmployees,
    attendanceMap: freshMap,
    buktiList: freshBukti,
    monthlyRepo: Array.isArray(freshRepo) ? freshRepo : [],
    removedCount: (lsRes.removedRecords || 0) + (idbRemoved || 0)
  };
};
