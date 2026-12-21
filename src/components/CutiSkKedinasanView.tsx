import React, { useEffect, useMemo, useState } from 'react';
import {
  CutiJenis,
  CutiKeputusanStatus,
  CutiModeHitungHari,
  CutiPegawaiRecord,
  Guru,
  SchoolProfile,
  SkIndividuKontrakDetail,
  SkKategoriPresetId,
  SkKeputusanRecord,
  SkPersonelItem,
  SuratKeluar,
  Tendik,
  User
} from '../types';
import {
  appendAuditLog,
  getStoredCutiRecords,
  getStoredKontrakKerjaRecords,
  getStoredPresensiConfig,
  getStoredSkRecords,
  saveStoredCutiRecords,
  saveStoredKontrakKerjaRecords,
  saveStoredSkRecords
} from '../services/storageService';
import {
  buildCutiNomorSurat,
  buildSkNomorSurat,
  computeMasaKerjaApproximate,
  computeWorkingDaysBetween,
  createBlankCutiRecord,
  createSkIndividuFromKontrak,
  createSkRecordFromPreset,
  CUTI_REGULATION_META,
  CUTI_STATUS_LABELS,
  DEFAULT_SK_INDIVIDU_CHECKLIST,
  evaluateCutiCompliance,
  formatPegawaiTempatTanggalLahir,
  formatTanggalIndoPanjang,
  mapGtkToSkPersonel,
  SK_PRESETS,
  syncSkIndividuWording
} from '../utils/cutiSkPresets';
import { CutiOfficialPrintSheet, SkOfficialPrintSheet } from './CutiSkOfficialPrint';
import { resolveDirectImageUrl } from './ExamCardBarcode';
import {
  compressGtkPhotoFileToDataUrl,
  loadGtkPhotoMapFromIdb
} from '../services/gtkPhotoStorage';
import { PrintTypographyBar } from './PrintTypographyBar';
import {
  getPrintTypographyStyleVars,
  getScopedPrintTypographyCss,
  getStoredPrintTypography,
  PrintTypographySettings,
  saveStoredPrintTypography
} from '../utils/printTypography';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Copy,
  Eye,
  FileBadge2,
  FileCheck2,
  FileSpreadsheet,
  Info,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Scale,
  Search,
  Send,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X
} from 'lucide-react';

interface CutiSkKedinasanViewProps {
  profile: SchoolProfile;
  currentUser: User;
  guruList: Guru[];
  tendikList: Tendik[];
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
  onSaveToSuratKeluar: (surat: SuratKeluar, isNew: boolean) => void;
  initialSkToOpen?: SkKeputusanRecord | null;
  onInitialSkConsumed?: () => void;
}

type WorkspaceTab = 'form_cuti' | 'pembuatan_sk' | 'arsip';
type PaperSizeOption = 'F4' | 'A4';
type CutiSheetMode = 'formulir_bkn' | 'surat_izin_cuti' | 'keduanya';

export const CutiSkKedinasanView: React.FC<CutiSkKedinasanViewProps> = ({
  profile,
  currentUser,
  guruList,
  tendikList,
  fallbackTtdKsUrl,
  fallbackStempelUrl,
  onSaveToSuratKeluar,
  initialSkToOpen,
  onInitialSkConsumed
}) => {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(
    initialSkToOpen ? 'pembuatan_sk' : 'form_cuti'
  );
  const [cutiRecords, setCutiRecords] = useState<CutiPegawaiRecord[]>(() =>
    getStoredCutiRecords()
  );
  const [skRecords, setSkRecords] = useState<SkKeputusanRecord[]>(() =>
    getStoredSkRecords()
  );

  const holidays = useMemo(() => getStoredPresensiConfig().holidays || [], []);

  const allGtk = useMemo(
    () => [
      ...guruList.map(g => ({ ...g, _category: 'guru' as const })),
      ...tendikList.map(t => ({ ...t, _category: 'tendik' as const }))
    ],
    [guruList, tendikList]
  );

  // Active drafts
  const [activeCutiId, setActiveCutiId] = useState<string>(
    () => getStoredCutiRecords()[0]?.id || ''
  );
  const [cutiDraft, setCutiDraft] = useState<CutiPegawaiRecord>(() => {
    const existing = getStoredCutiRecords()[0];
    return (
      existing ||
      createBlankCutiRecord(
        profile,
        1,
        guruList[0] ? { ...guruList[0], _category: 'guru' } : undefined,
        holidays
      )
    );
  });

  const [activeSkId, setActiveSkId] = useState<string>(
    () => (initialSkToOpen ? '' : getStoredSkRecords()[0]?.id || '')
  );
  const [skDraft, setSkDraft] = useState<SkKeputusanRecord>(() => {
    if (initialSkToOpen) return initialSkToOpen;
    const existing = getStoredSkRecords()[0];
    return (
      existing ||
      createSkRecordFromPreset('pembagian_tugas_mengajar', profile, 1, guruList, tendikList)
    );
  });
  const kontrakList = useMemo(() => getStoredKontrakKerjaRecords(), [activeTab, skDraft.presetId]);

  useEffect(() => {
    if (!initialSkToOpen) return;
    setActiveTab('pembuatan_sk');
    setActiveSkId('');
    setSkDraft(initialSkToOpen);
    showToast(
      'info',
      `Draf SK Individu perpanjangan kontrak untuk ${initialSkToOpen.skIndividuDetail?.pegawaiNama || 'pegawai'} siap diperiksa dan disimpan.`
    );
    onInitialSkConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSkToOpen]);

  // Preview / Print Preferences
  const [cutiSheetMode, setCutiSheetMode] = useState<CutiSheetMode>('formulir_bkn');
  const [paperSize, setPaperSize] = useState<PaperSizeOption>('F4');
  const [previewZoomPct, setPreviewZoomPct] = useState<number>(82);
  const [isFullscreenPreview, setIsFullscreenPreview] = useState<boolean>(false);
  const [typography, setTypography] = useState<PrintTypographySettings>(() =>
    getStoredPrintTypography('sman9_cuti_sk_print_typo', {
      fontFamily: 'arial',
      lineSpacing: 'nyaman',
      fontScalePct: 100
    })
  );

  useEffect(() => {
    saveStoredPrintTypography('sman9_cuti_sk_print_typo', typography);
  }, [typography]);

  // Helper UI state
  const [banner, setBanner] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(
    null
  );
  const [archiveSearch, setArchiveSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [gtkSearchForSk, setGtkSearchForSk] = useState('');
  const [showGtkPickerModal, setShowGtkPickerModal] = useState(false);

  const showToast = (type: 'success' | 'info' | 'error', text: string) => {
    setBanner({ type, text });
    window.setTimeout(() => {
      setBanner(prev => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const [gtkPhotoMap, setGtkPhotoMap] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    loadGtkPhotoMapFromIdb()
      .then(map => {
        if (active && map && Object.keys(map).length > 0) {
          setGtkPhotoMap(map);
        }
      })
      .catch(() => {
        // ignore IndexedDB fallback
      });
    return () => {
      active = false;
    };
  }, [guruList, tendikList]);

  const getGtkFotoUrl = (item?: { id: string; fotoUrl?: string } | null): string => {
    if (!item) return '';
    return (item.fotoUrl || gtkPhotoMap[item.id] || '').trim();
  };

  const linkedMasterPegawai = useMemo(() => {
    if (cutiDraft.pegawaiSourceId) {
      const byId = allGtk.find(
        item =>
          item._category === cutiDraft.pegawaiSourceType &&
          item.id === cutiDraft.pegawaiSourceId
      );
      if (byId) return byId;
    }
    const cleanNip = (cutiDraft.pegawaiNip || '').replace(/[\s.-]/g, '');
    if (cleanNip.length >= 8) {
      const byNip = allGtk.find(
        item => (item.nip || '').replace(/[\s.-]/g, '') === cleanNip
      );
      if (byNip) return byNip;
    }
    const cleanNama = (cutiDraft.pegawaiNama || '').split(',')[0].trim().toLowerCase();
    if (cleanNama) {
      return allGtk.find(
        item => (item.nama || '').split(',')[0].trim().toLowerCase() === cleanNama
      );
    }
    return undefined;
  }, [
    allGtk,
    cutiDraft.pegawaiSourceType,
    cutiDraft.pegawaiSourceId,
    cutiDraft.pegawaiNip,
    cutiDraft.pegawaiNama
  ]);

  const linkedMasterFotoUrl = getGtkFotoUrl(linkedMasterPegawai);
  const effectiveCutiFotoUrl = (cutiDraft.pegawaiFotoUrl || linkedMasterFotoUrl || '').trim();

  useEffect(() => {
    if (!cutiDraft.pegawaiFotoUrl && linkedMasterFotoUrl) {
      setCutiDraft(prev =>
        prev.pegawaiFotoUrl ? prev : { ...prev, pegawaiFotoUrl: linkedMasterFotoUrl }
      );
    }
  }, [cutiDraft.pegawaiSourceId, cutiDraft.pegawaiFotoUrl, linkedMasterFotoUrl]);

  const cutiPrintRecord = useMemo(
    () =>
      effectiveCutiFotoUrl === cutiDraft.pegawaiFotoUrl
        ? cutiDraft
        : { ...cutiDraft, pegawaiFotoUrl: effectiveCutiFotoUrl },
    [cutiDraft, effectiveCutiFotoUrl]
  );

  // ==================== HANDLERS: FORM CUTI ====================
  const cutiCompliance = useMemo(() => evaluateCutiCompliance(cutiDraft), [cutiDraft]);
  const cutiMeta = CUTI_REGULATION_META[cutiDraft.jenisCuti];

  const updateCutiDatesAndDuration = (patch: Partial<CutiPegawaiRecord>) => {
    setCutiDraft(prev => {
      const next = { ...prev, ...patch };
      if (next.satuanLamaCuti === 'hari' && next.tanggalMulai && next.tanggalSelesai) {
        const days = computeWorkingDaysBetween(
          next.tanggalMulai,
          next.tanggalSelesai,
          next.modeHitungHari,
          holidays
        );
        if (days > 0) {
          next.lamaCutiHari = days;
        }
      }
      return next;
    });
  };

  const handleSelectPegawaiForCuti = (selectedKey: string) => {
    if (!selectedKey) return;
    const [cat, id] = selectedKey.split('::');
    const found = allGtk.find(item => item._category === cat && item.id === id);
    if (!found) return;
    const mk = computeMasaKerjaApproximate(found);
    const masterFoto = getGtkFotoUrl(found);
    setCutiDraft(prev => ({
      ...prev,
      pegawaiSourceType: found._category,
      pegawaiSourceId: found.id,
      pegawaiNama: `${(found.nama || '').trim().toUpperCase()}${found.gelar ? `, ${found.gelar}` : ''}`,
      pegawaiTempatTanggalLahir: formatPegawaiTempatTanggalLahir(found),
      pegawaiFotoUrl: masterFoto,
      pegawaiNip: found.nip || '-',
      pegawaiPangkatGol: found.pangkatGolongan || '-',
      pegawaiJabatan: found.jabatan || (found._category === 'guru' ? 'Guru' : 'Tendik'),
      pegawaiStatusKepegawaian: found.statusKepegawaian || found.status || 'PNS',
      pegawaiMasaKerjaTahun: mk.tahun,
      pegawaiMasaKerjaBulan: mk.bulan,
      pegawaiUnitKerja: profile.namaSekolah || 'SMA NEGERI 9 SURABAYA',
      alamatSelamaCuti: found.alamatJalan
        ? `${found.alamatJalan}, ${profile.kota || 'Surabaya'}`
        : prev.alamatSelamaCuti,
      teleponSelamaCuti: found.noHp || found.hp || prev.teleponSelamaCuti
    }));
  };

  const handleUploadCutiPegawaiFoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressGtkPhotoFileToDataUrl(file);
      setCutiDraft(prev => ({ ...prev, pegawaiFotoUrl: compressed }));
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setCutiDraft(prev => ({ ...prev, pegawaiFotoUrl: reader.result as string }));
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleChangeJenisCuti = (jenis: CutiJenis) => {
    const reg = CUTI_REGULATION_META[jenis];
    setCutiDraft(prev => {
      const next: CutiPegawaiRecord = {
        ...prev,
        jenisCuti: jenis,
        halSurat: reg.shortLabel,
        modeHitungHari: reg.modeDefault,
        satuanLamaCuti: reg.satuanDefault
      };
      if (reg.satuanDefault === 'bulan') {
        next.lamaCutiHari = jenis === 'cuti_alasan_penting' ? 1 : 3;
      } else if (next.tanggalMulai && next.tanggalSelesai) {
        next.lamaCutiHari =
          computeWorkingDaysBetween(
            next.tanggalMulai,
            next.tanggalSelesai,
            next.modeHitungHari,
            holidays
          ) || 1;
      }
      return next;
    });
  };

  const CUTI_PEJABAT_DEFAULT_KEY = 'sman9_cuti_pejabat_default';

  const handleSaveDefaultPejabatCuti = () => {
    try {
      localStorage.setItem(
        CUTI_PEJABAT_DEFAULT_KEY,
        JSON.stringify({
          atasanJabatan: cutiDraft.atasanJabatan,
          atasanNama: cutiDraft.atasanNama,
          atasanNip: cutiDraft.atasanNip,
          pejabatJabatan: cutiDraft.pejabatJabatan,
          pejabatNama: cutiDraft.pejabatNama,
          pejabatNip: cutiDraft.pejabatNip
        })
      );
      showToast('success', 'Nama & NIP Pejabat Yang Berwenang disimpan sebagai default form cuti baru.');
    } catch {
      showToast('error', 'Gagal menyimpan default pejabat.');
    }
  };

  const handleNewCutiDraft = () => {
    const nextSeq = cutiRecords.length + 1;
    const fresh = createBlankCutiRecord(
      profile,
      nextSeq,
      allGtk[0],
      holidays
    );
    if (allGtk[0] && !fresh.pegawaiFotoUrl) {
      fresh.pegawaiFotoUrl = getGtkFotoUrl(allGtk[0]);
    }
    try {
      const savedRaw = localStorage.getItem(CUTI_PEJABAT_DEFAULT_KEY);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw);
        if (parsed && typeof parsed === 'object') {
          if (typeof parsed.atasanJabatan === 'string') fresh.atasanJabatan = parsed.atasanJabatan;
          if (typeof parsed.atasanNama === 'string') fresh.atasanNama = parsed.atasanNama;
          if (typeof parsed.atasanNip === 'string') fresh.atasanNip = parsed.atasanNip;
          if (typeof parsed.pejabatJabatan === 'string') fresh.pejabatJabatan = parsed.pejabatJabatan;
          if (typeof parsed.pejabatNama === 'string') fresh.pejabatNama = parsed.pejabatNama;
          if (typeof parsed.pejabatNip === 'string') fresh.pejabatNip = parsed.pejabatNip;
        }
      }
    } catch {
      // ignore storage fallback
    }
    setActiveCutiId('');
    setCutiDraft(fresh);
    showToast('info', 'Formulir pengajuan cuti baru siap diisi.');
  };

  const handleSaveCuti = () => {
    if (!cutiDraft.pegawaiNama.trim()) {
      showToast('error', 'Nama pegawai pemohon cuti wajib diisi.');
      return;
    }
    const nowIso = new Date().toISOString();
    const savedItem: CutiPegawaiRecord = {
      ...cutiDraft,
      id: activeCutiId || cutiDraft.id || `cuti-${Date.now()}`,
      updatedAt: nowIso
    };
    const exists = cutiRecords.some(c => c.id === savedItem.id);
    const updatedList = exists
      ? cutiRecords.map(c => (c.id === savedItem.id ? savedItem : c))
      : [savedItem, ...cutiRecords];

    saveStoredCutiRecords(updatedList);
    setCutiRecords(updatedList);
    setActiveCutiId(savedItem.id);
    setCutiDraft(savedItem);
    appendAuditLog(
      exists ? 'EDIT_CUTI_PEGAWAI' : 'TAMBAH_CUTI_PEGAWAI',
      `Menyimpan formulir ${CUTI_REGULATION_META[savedItem.jenisCuti].shortLabel} atas nama ${savedItem.pegawaiNama} (${savedItem.nomorSuratIzinCuti}).`
    );
    showToast('success', 'Data pengajuan & izin cuti berhasil disimpan ke repositori.');
  };

  const handleRegisterCutiToSuratKeluar = () => {
    if (!cutiDraft.pegawaiNama.trim()) {
      showToast('error', 'Lengkapi data pegawai terlebih dahulu.');
      return;
    }
    const nomorFinal = cutiDraft.nomorSuratIzinCuti || cutiDraft.nomorSuratPermohonan;
    const newSurat: SuratKeluar = {
      id: `sk-cuti-${Date.now()}`,
      nomorAgenda: `SKL-CUTI-${String(cutiRecords.length + 1).padStart(3, '0')}`,
      nomorSurat: nomorFinal,
      tanggalSurat: cutiDraft.tanggalSurat,
      tujuan: `${cutiDraft.pegawaiNama} / ${cutiDraft.kepadaYth}`,
      perihal: `Surat Izin ${cutiMeta.shortLabel} a.n. ${cutiDraft.pegawaiNama} (${cutiDraft.lamaCutiHari} ${cutiDraft.satuanLamaCuti})`,
      isiRingkas: `${cutiMeta.shortLabel} terhitung mulai ${formatTanggalIndoPanjang(
        cutiDraft.tanggalMulai
      )} s.d. ${formatTanggalIndoPanjang(cutiDraft.tanggalSelesai)}. Alasan: ${cutiDraft.alasanCuti}`,
      sifat: 'Penting',
      kodeKlasifikasi: '800.1.11.4',
      penandatangan: cutiDraft.pejabatNama,
      nipPenandatangan: cutiDraft.pejabatNip,
      status: cutiDraft.keputusanPejabat === 'disetujui' ? 'Disetujui Kepsek' : 'Draf',
      lampiran: [],
      tembusan: cutiDraft.tembusan.filter(Boolean),
      lokasiFisikArsip: 'Map Kepegawaian - Cuti Pegawai',
      createdAt: new Date().toISOString(),
      createdBy: currentUser.name
    };
    onSaveToSuratKeluar(newSurat, true);
    const updatedDraft = { ...cutiDraft, recordedToSuratKeluar: true };
    setCutiDraft(updatedDraft);
    if (cutiRecords.some(c => c.id === updatedDraft.id)) {
      const nextList = cutiRecords.map(c => (c.id === updatedDraft.id ? updatedDraft : c));
      saveStoredCutiRecords(nextList);
      setCutiRecords(nextList);
    }
    showToast('success', `Surat Cuti ${nomorFinal} berhasil dicatat ke Buku Surat Keluar.`);
  };

  // ==================== HANDLERS: PEMBUATAN SK ====================
  const handleSelectSkPreset = (presetId: SkKategoriPresetId) => {
    const seq = skRecords.length + 1;
    const built = createSkRecordFromPreset(presetId, profile, seq, guruList, tendikList);
    setActiveSkId('');
    setSkDraft(built);
    showToast('info', `Template ${SK_PRESETS.find(p => p.id === presetId)?.nama || 'SK'} diterapkan.`);
  };

  const handleSaveSk = () => {
    if (!skDraft.tentang.trim() || !skDraft.nomorSk.trim()) {
      showToast('error', 'Nomor SK dan judul Tentang wajib diisi.');
      return;
    }
    const nowIso = new Date().toISOString();
    const savedItem: SkKeputusanRecord = {
      ...skDraft,
      id: activeSkId || skDraft.id || `sk-${Date.now()}`,
      updatedAt: nowIso
    };
    const exists = skRecords.some(s => s.id === savedItem.id);
    const updatedList = exists
      ? skRecords.map(s => (s.id === savedItem.id ? savedItem : s))
      : [savedItem, ...skRecords];

    saveStoredSkRecords(updatedList);
    setSkRecords(updatedList);
    setActiveSkId(savedItem.id);
    setSkDraft(savedItem);

    // Sync source PKWT contract status to 'Diperpanjang' when SK Individu is finalized
    if (
      savedItem.presetId === 'sk_individu_kontrak' &&
      savedItem.statusSk === 'Ditetapkan' &&
      savedItem.skIndividuDetail?.sourceKontrakId
    ) {
      const existingKontrak = getStoredKontrakKerjaRecords();
      const targetId = savedItem.skIndividuDetail.sourceKontrakId;
      if (existingKontrak.some(k => k.id === targetId && k.status !== 'Diperpanjang')) {
        saveStoredKontrakKerjaRecords(
          existingKontrak.map(k =>
            k.id === targetId
              ? {
                  ...k,
                  status: 'Diperpanjang',
                  catatanInternal: `Diperpanjang melalui SK Individu Nomor ${savedItem.nomorSk} (TA ${savedItem.skIndividuDetail?.tahunAnggaranBaru}).`,
                  updatedAt: nowIso
                }
              : k
          )
        );
      }
    }

    appendAuditLog(
      exists ? 'EDIT_SK_DINAS' : 'TAMBAH_SK_DINAS',
      `Menyimpan SK Kepala Sekolah Nomor ${savedItem.nomorSk} tentang ${savedItem.tentang}.`
    );
    showToast('success', 'Surat Keputusan (SK) resmi berhasil disimpan ke repositori.');
  };

  const ensureSkIndividuDetail = (prev: SkKeputusanRecord): SkIndividuKontrakDetail =>
    prev.skIndividuDetail || {
      pegawaiNama: '',
      pegawaiNip: '',
      pegawaiTempatTanggalLahir: '-',
      pegawaiJenisKelamin: 'Laki - Laki',
      pegawaiPendidikan: '',
      pegawaiJabatan: 'Guru Kontrak Sekolah',
      pegawaiAlamat: '-',
      pegawaiNoHp: '-',
      unitTugas: profile.namaSekolah || 'SMA Negeri 9 Surabaya',
      tahunAnggaranBaru: new Date().getFullYear() + 1,
      masaMulaiBaru: `${new Date().getFullYear() + 1}-01-01`,
      masaSelesaiBaru: `${new Date().getFullYear() + 1}-12-31`,
      predikatEvaluasi: 'Cakap & Memenuhi Persyaratan (Baik)',
      dasarEvaluasi: 'Evaluasi Kinerja dan Analisis Kebutuhan Guru/Pegawai',
      keteranganHonorarium: 'Dibayarkan setiap bulan sesuai anggaran sekolah dan ketentuan perjanjian kerja',
      checklistPersyaratan: DEFAULT_SK_INDIVIDU_CHECKLIST()
    };

  const updateSkIndividuDetail = (
    updater: (detail: SkIndividuKontrakDetail) => SkIndividuKontrakDetail
  ) => {
    setSkDraft(prev => ({
      ...prev,
      skIndividuDetail: updater(ensureSkIndividuDetail(prev))
    }));
  };

  const handleSyncSkIndividuWording = () => {
    setSkDraft(prev => {
      const detail = ensureSkIndividuDetail(prev);
      const synced = syncSkIndividuWording(detail, profile);
      return {
        ...prev,
        ...synced,
        skIndividuDetail: detail,
        personelList: detail.pegawaiNama
          ? [
              {
                id: prev.personelList[0]?.id || `skp-ind-${Date.now()}`,
                sourceType: detail.pegawaiSourceType || 'manual',
                sourceId: detail.pegawaiSourceId,
                nama: detail.pegawaiNama.toUpperCase(),
                nip: detail.pegawaiNip || '-',
                pangkatGol: '-',
                jabatanAsal: detail.pegawaiJabatan,
                jabatanDalamSk: `Perpanjangan ${detail.pegawaiJabatan}`,
                uraianTugas: `Masa berlaku ${formatTanggalIndoPanjang(detail.masaMulaiBaru)} s.d. ${formatTanggalIndoPanjang(detail.masaSelesaiBaru)}`
              }
            ]
          : prev.personelList
      };
    });
    showToast('success', 'Redaksi Menimbang, Memperhatikan & Diktum SK Individu disinkronkan.');
  };

  const handlePickKontrakForSkIndividu = (kontrakId: string) => {
    const found = kontrakList.find(k => k.id === kontrakId);
    if (!found) return;
    const built = createSkIndividuFromKontrak(found, profile, skRecords.length + 1);
    setActiveSkId('');
    setSkDraft({
      ...built,
      nomorSk: skDraft.nomorSk || built.nomorSk
    });
    showToast('success', `Data kontrak atas nama ${found.pihakKedua.nama} dimuat ke SK Individu.`);
  };

  const handlePickGtkForSkIndividu = (val: string) => {
    if (!val) return;
    const [cat, id] = val.split('::');
    const person =
      cat === 'guru' ? guruList.find(g => g.id === id) : tendikList.find(t => t.id === id);
    if (!person) return;
    const fullName = `${person.nama}${person.gelar ? `, ${person.gelar}` : ''}`.toUpperCase();
    setSkDraft(prev => {
      const nextDetail: SkIndividuKontrakDetail = {
        ...ensureSkIndividuDetail(prev),
        sourceKontrakId: undefined,
        pegawaiSourceType: cat as 'guru' | 'tendik',
        pegawaiSourceId: person.id,
        pegawaiNama: fullName,
        pegawaiNip: person.nip || person.nuptk || '',
        pegawaiTempatTanggalLahir: formatPegawaiTempatTanggalLahir(person),
        pegawaiJenisKelamin: person.jenisKelamin === 'P' ? 'Perempuan' : 'Laki - Laki',
        pegawaiJabatan:
          cat === 'tendik'
            ? person.jabatan || 'Tenaga Kependidikan Kontrak Sekolah'
            : 'Guru Kontrak Sekolah',
        pegawaiAlamat:
          [person.alamatJalan, person.desaKelurahan, person.kecamatan]
            .filter(Boolean)
            .join(', ') || `${profile.kota || 'Surabaya'}`,
        pegawaiNoHp: person.noHp || person.hp || '-'
      };
      const synced = syncSkIndividuWording(nextDetail, profile);
      return { ...prev, ...synced, skIndividuDetail: nextDetail };
    });
    showToast('info', `Biodata ${fullName} dimuat dari Master Data.`);
  };

  const handleRegisterSkToSuratKeluar = () => {
    if (!skDraft.nomorSk.trim() || !skDraft.tentang.trim()) {
      showToast('error', 'Lengkapi Nomor SK dan Tentang terlebih dahulu.');
      return;
    }
    const newSurat: SuratKeluar = {
      id: `sk-dinas-${Date.now()}`,
      nomorAgenda: `SK-KEPSEK-${String(skRecords.length + 1).padStart(3, '0')}`,
      nomorSurat: skDraft.nomorSk,
      tanggalSurat: skDraft.tanggalDitetapkan,
      tujuan: `Seluruh Pegawai / Unit Terkait (${skDraft.personelList.length} personel)`,
      perihal: `Keputusan Kepala Sekolah tentang ${skDraft.tentang}`,
      isiRingkas: `Penetapan SK Nomor ${skDraft.nomorSk} (${skDraft.tahunAnggaranAtauPelajaran}) oleh ${skDraft.penandatanganNama}.`,
      sifat: 'Penting',
      kodeKlasifikasi: skDraft.kodeKlasifikasi,
      penandatangan: skDraft.penandatanganNama,
      nipPenandatangan: skDraft.penandatanganNip,
      status: skDraft.statusSk === 'Ditetapkan' ? 'Disetujui Kepsek' : 'Draf',
      lampiran: [],
      tembusan: skDraft.tembusan.filter(Boolean),
      lokasiFisikArsip: 'Ordner SK Kepala Sekolah',
      createdAt: new Date().toISOString(),
      createdBy: currentUser.name
    };
    onSaveToSuratKeluar(newSurat, true);
    const updatedDraft = { ...skDraft, recordedToSuratKeluar: true };
    setSkDraft(updatedDraft);
    if (skRecords.some(s => s.id === updatedDraft.id)) {
      const nextList = skRecords.map(s => (s.id === updatedDraft.id ? updatedDraft : s));
      saveStoredSkRecords(nextList);
      setSkRecords(nextList);
    }
    showToast('success', `SK Nomor ${skDraft.nomorSk} berhasil dicatat ke Buku Surat Keluar.`);
  };

  const togglePersonelInSk = (person: Guru | Tendik, cat: 'guru' | 'tendik') => {
    setSkDraft(prev => {
      const exists = prev.personelList.some(
        p => p.sourceType === cat && p.sourceId === person.id
      );
      if (exists) {
        return {
          ...prev,
          personelList: prev.personelList.filter(
            p => !(p.sourceType === cat && p.sourceId === person.id)
          )
        };
      }
      return {
        ...prev,
        personelList: [...prev.personelList, mapGtkToSkPersonel(person, cat)]
      };
    });
  };

  const addManualPersonelToSk = () => {
    const newItem: SkPersonelItem = {
      id: `skp-man-${Date.now()}`,
      sourceType: 'manual',
      nama: '',
      nip: '-',
      pangkatGol: '-',
      jabatanAsal: 'Guru / Pegawai',
      jabatanDalamSk: 'Anggota',
      uraianTugas: 'Melaksanakan tugas sesuai keputusan'
    };
    setSkDraft(prev => ({
      ...prev,
      sertakanLampiran: true,
      personelList: [...prev.personelList, newItem]
    }));
  };

  // ==================== ARCHIVE & DELETE HANDLERS ====================
  const handleDeleteArchiveRecord = (kind: 'cuti' | 'sk', id: string) => {
    if (kind === 'cuti') {
      const next = cutiRecords.filter(c => c.id !== id);
      saveStoredCutiRecords(next);
      setCutiRecords(next);
      if (activeCutiId === id) setActiveCutiId('');
      showToast('info', 'Catatan pengajuan cuti dihapus dari arsip.');
    } else {
      const next = skRecords.filter(s => s.id !== id);
      saveStoredSkRecords(next);
      setSkRecords(next);
      if (activeSkId === id) setActiveSkId('');
      showToast('info', 'Dokumen SK dihapus dari arsip.');
    }
    setConfirmDeleteId(null);
  };

  // ==================== PRINT DIMENSION STYLES ====================
  const pageWidthMm = paperSize === 'F4' ? 215 : 210;
  const pageHeightMm = paperSize === 'F4' ? 330 : 297;
  const printCssSize = paperSize === 'F4' ? '215mm 330mm' : 'A4 portrait';
  const typoVars = getPrintTypographyStyleVars(typography);

  const filteredGtkForPicker = useMemo(() => {
    const q = gtkSearchForSk.trim().toLowerCase();
    if (!q) return allGtk;
    return allGtk.filter(
      item =>
        item.nama.toLowerCase().includes(q) ||
        (item.nip || '').toLowerCase().includes(q) ||
        (item.jabatan || '').toLowerCase().includes(q)
    );
  }, [allGtk, gtkSearchForSk]);

  const filteredCutiArchive = useMemo(() => {
    const q = archiveSearch.trim().toLowerCase();
    if (!q) return cutiRecords;
    return cutiRecords.filter(
      c =>
        c.pegawaiNama.toLowerCase().includes(q) ||
        c.nomorSuratIzinCuti.toLowerCase().includes(q) ||
        c.alasanCuti.toLowerCase().includes(q) ||
        CUTI_REGULATION_META[c.jenisCuti].shortLabel.toLowerCase().includes(q)
    );
  }, [cutiRecords, archiveSearch]);

  const filteredSkArchive = useMemo(() => {
    const q = archiveSearch.trim().toLowerCase();
    if (!q) return skRecords;
    return skRecords.filter(
      s =>
        s.tentang.toLowerCase().includes(q) ||
        s.nomorSk.toLowerCase().includes(q) ||
        s.kodeKlasifikasi.toLowerCase().includes(q)
    );
  }, [skRecords, archiveSearch]);

  return (
    <div className="space-y-4 print:space-y-0">
      <style>{`
        ${getScopedPrintTypographyCss('.cuti-sk-sheet-scope')}
        @media print {
          @page {
            size: ${printCssSize};
            margin: 12mm 14mm 14mm 14mm;
          }
          .cuti-sk-preview-zoom {
            zoom: 1 !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .cuti-sk-paper {
            width: 100% !important;
            min-height: ${pageHeightMm - 26}mm !important;
            padding: 0 !important;
            margin: 0 !important;
            border: none !important;
            box-shadow: none !important;
          }
        }
      `}</style>

      {/* Top Header & Navigation Tabs (Hidden when printing) */}
      <div className="no-print print:hidden bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 font-medium">
            Administrasi Kepegawaian &amp; Tata Naskah Dinas
          </p>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">
            Form Cuti Pegawai &amp; Pembuatan SK Kedinasan
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            Mengacu pada PP No. 11/2017 jo. PP No. 17/2020, Perban BKN No. 24/2017, 7/2021, 7/2022,
            serta Tata Naskah Dinas Permendagri No. 1/2023.
          </p>
        </div>

        {/* Segmented Control */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('form_cuti')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'form_cuti'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5 text-emerald-700" />
            <span>Form Cuti Resmi</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pembuatan_sk')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'pembuatan_sk'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileBadge2 className="w-3.5 h-3.5 text-blue-700" />
            <span>Pembuatan SK Dinas</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('arsip')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'arsip'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Archive className="w-3.5 h-3.5 text-slate-700" />
            <span className="tabular-nums">
              Arsip ({cutiRecords.length + skRecords.length})
            </span>
          </button>
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {banner && (
        <div
          className={`no-print print:hidden rounded-lg border px-4 py-2.5 text-xs flex items-center gap-2 ${
            banner.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : banner.type === 'info'
              ? 'bg-blue-50 border-blue-200 text-blue-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          {banner.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
          ) : banner.type === 'info' ? (
            <Info className="w-4 h-4 shrink-0 text-blue-600" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          )}
          <span className="font-medium">{banner.text}</span>
        </div>
      )}

      {/* ==================== TAB 1 & 2 WORKSPACE (EDITOR + LIVE OFFICIAL PREVIEW) ==================== */}
      {activeTab !== 'arsip' && (
        <div
          className={`grid gap-5 ${
            isFullscreenPreview ? 'grid-cols-1' : 'grid-cols-1 xl:grid-cols-12'
          } print:block`}
        >
          {/* LEFT: EDITOR PANEL */}
          {!isFullscreenPreview && (
            <div className="no-print print:hidden xl:col-span-5 space-y-4">
              {activeTab === 'form_cuti' ? (
                /* ---------- EDITOR: FORM CUTI KEDINASAN ---------- */
                <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Penyusun Formulir &amp; Izin Cuti
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        Lampiran II Perban BKN 24/2017 · 7/2021 · 7/2022
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleNewCutiDraft}
                      className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Baru</span>
                    </button>
                  </div>

                  {/* Pilih Pegawai dari Master Data */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Ambil Otomatis dari Master Guru &amp; Tendik
                    </label>
                    <select
                      value={
                        cutiDraft.pegawaiSourceId
                          ? `${cutiDraft.pegawaiSourceType}::${cutiDraft.pegawaiSourceId}`
                          : ''
                      }
                      onChange={e => handleSelectPegawaiForCuti(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">-- Pilih Guru / Tenaga Kependidikan --</option>
                      {guruList.map(g => (
                        <option key={`g-${g.id}`} value={`guru::${g.id}`}>
                          [Guru] {g.nama} {g.gelar ? `, ${g.gelar}` : ''} · NIP {g.nip || '-'}
                        </option>
                      ))}
                      {tendikList.map(t => (
                        <option key={`t-${t.id}`} value={`tendik::${t.id}`}>
                          [Tendik] {t.nama} · NIP {t.nip || '-'}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Identitas Pegawai Pemohon */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Nama Lengkap
                      </label>
                      <input
                        type="text"
                        value={cutiDraft.pegawaiNama}
                        onChange={e =>
                          setCutiDraft(p => ({ ...p, pegawaiNama: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        NIP / NI PPPK
                      </label>
                      <input
                        type="text"
                        value={cutiDraft.pegawaiNip}
                        onChange={e =>
                          setCutiDraft(p => ({ ...p, pegawaiNip: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Pangkat / Gol. Ruang
                      </label>
                      <input
                        type="text"
                        value={cutiDraft.pegawaiPangkatGol}
                        onChange={e =>
                          setCutiDraft(p => ({ ...p, pegawaiPangkatGol: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Status Kepegawaian
                      </label>
                      <select
                        value={cutiDraft.pegawaiStatusKepegawaian}
                        onChange={e =>
                          setCutiDraft(p => ({
                            ...p,
                            pegawaiStatusKepegawaian: e.target.value
                          }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="PNS">PNS</option>
                        <option value="PPPK">PPPK</option>
                        <option value="GTT/PTT">GTT / PTT Non-ASN</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Tempat / Tanggal Lahir
                      </label>
                      <input
                        type="text"
                        value={cutiDraft.pegawaiTempatTanggalLahir || ''}
                        placeholder="Contoh: Surabaya, 06 Desember 1989"
                        onChange={e =>
                          setCutiDraft(p => ({
                            ...p,
                            pegawaiTempatTanggalLahir: e.target.value
                          }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block text-[11px] font-semibold text-slate-700">
                          Pas Foto Pegawai (3 × 4)
                        </label>
                        {linkedMasterFotoUrl && effectiveCutiFotoUrl !== linkedMasterFotoUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setCutiDraft(p => ({ ...p, pegawaiFotoUrl: linkedMasterFotoUrl }))
                            }
                            className="text-[10px] font-semibold text-blue-700 hover:underline cursor-pointer"
                          >
                            Ambil dari Master GTK
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {effectiveCutiFotoUrl && (
                          <img
                            src={resolveDirectImageUrl(effectiveCutiFotoUrl)}
                            alt="Foto Pegawai"
                            className="w-8 h-10 object-cover rounded border border-slate-300 shrink-0"
                          />
                        )}
                        <label className="flex-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer">
                          <Upload className="w-3.5 h-3.5 text-blue-700" />
                          <span>{effectiveCutiFotoUrl ? 'Ganti Foto' : 'Unggah Foto'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleUploadCutiPegawaiFoto}
                            className="hidden"
                          />
                        </label>
                        {effectiveCutiFotoUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setCutiDraft(p => ({ ...p, pegawaiFotoUrl: '' }))
                            }
                            title="Hapus Foto"
                            className="p-1.5 text-rose-600 hover:bg-rose-50 border border-slate-200 rounded-lg cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 mt-1">
                        {linkedMasterFotoUrl
                          ? effectiveCutiFotoUrl === linkedMasterFotoUrl
                            ? 'Terhubung otomatis dengan pas foto Data Master Guru & Tendik.'
                            : 'Menggunakan foto khusus formulir ini (Master GTK tersedia).'
                          : 'Belum ada foto di Master Guru & Tendik; dapat diunggah langsung di sini.'}
                      </p>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Jabatan Terakhir
                      </label>
                      <input
                        type="text"
                        value={cutiDraft.pegawaiJabatan}
                        onChange={e =>
                          setCutiDraft(p => ({ ...p, pegawaiJabatan: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          MKG (Thn)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={50}
                          value={cutiDraft.pegawaiMasaKerjaTahun}
                          onChange={e =>
                            setCutiDraft(p => ({
                              ...p,
                              pegawaiMasaKerjaTahun: Math.max(0, Number(e.target.value) || 0)
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Bulan
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={11}
                          value={cutiDraft.pegawaiMasaKerjaBulan}
                          onChange={e =>
                            setCutiDraft(p => ({
                              ...p,
                              pegawaiMasaKerjaBulan: Math.max(
                                0,
                                Math.min(11, Number(e.target.value) || 0)
                              )
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Unit Kerja Lengkap (Format BKD Jatim)
                      </label>
                      <input
                        type="text"
                        value={cutiDraft.cabdinUnitKerja || ''}
                        placeholder="DINAS PENDIDIKAN - CABANG DINAS ... - SMAN 9 SURABAYA"
                        onChange={e =>
                          setCutiDraft(p => ({ ...p, cabdinUnitKerja: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  {/* Jenis Cuti Resmi + Panduan Regulasi */}
                  <div className="pt-2 border-t border-slate-100 space-y-2.5">
                    <label className="block text-xs font-semibold text-slate-800">
                      II. Jenis Cuti Sesuai Aturan Kedinasan
                    </label>
                    <select
                      value={cutiDraft.jenisCuti}
                      onChange={e => handleChangeJenisCuti(e.target.value as CutiJenis)}
                      className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg"
                    >
                      {(Object.keys(CUTI_REGULATION_META) as CutiJenis[]).map(k => (
                        <option key={k} value={k}>
                          {CUTI_REGULATION_META[k].label}
                        </option>
                      ))}
                    </select>

                    {/* Ringkasan Aturan Jenis Cuti */}
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-[11px] text-slate-700 space-y-1 leading-relaxed">
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <Scale className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                        <span>Ketentuan {cutiMeta.shortLabel}</span>
                      </div>
                      <p>
                        <span className="font-semibold">Dasar:</span> {cutiMeta.dasarHukum}
                      </p>
                      <p>
                        <span className="font-semibold">Hak Maksimal:</span> {cutiMeta.hakMaksimal}
                      </p>
                      <p>
                        <span className="font-semibold">Dokumen Wajib:</span> {cutiMeta.dokumenWajib}
                      </p>
                    </div>
                  </div>

                  {/* Tanggal, Durasi, Mode Hitung Hari */}
                  <div className="pt-2 border-t border-slate-100 space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Tanggal Mulai Cuti
                        </label>
                        <input
                          type="date"
                          value={cutiDraft.tanggalMulai}
                          onChange={e =>
                            updateCutiDatesAndDuration({ tanggalMulai: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Tanggal Selesai Cuti
                        </label>
                        <input
                          type="date"
                          value={cutiDraft.tanggalSelesai}
                          onChange={e =>
                            updateCutiDatesAndDuration({ tanggalSelesai: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Perhitungan Hari
                        </label>
                        <select
                          value={cutiDraft.modeHitungHari}
                          onChange={e =>
                            updateCutiDatesAndDuration({
                              modeHitungHari: e.target.value as CutiModeHitungHari
                            })
                          }
                          className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="5_hari_kerja">5 Hari Kerja</option>
                          <option value="6_hari_kerja">6 Hari Kerja</option>
                          <option value="hari_kalender">Hari Kalender</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Lama Cuti
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={1000}
                          value={cutiDraft.lamaCutiHari}
                          onChange={e =>
                            setCutiDraft(p => ({
                              ...p,
                              lamaCutiHari: Math.max(1, Number(e.target.value) || 1)
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Satuan
                        </label>
                        <select
                          value={cutiDraft.satuanLamaCuti}
                          onChange={e =>
                            setCutiDraft(p => ({
                              ...p,
                              satuanLamaCuti: e.target.value as 'hari' | 'bulan'
                            }))
                          }
                          className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="hari">Hari</option>
                          <option value="bulan">Bulan</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Alasan Mengajukan Cuti
                      </label>
                      <textarea
                        rows={2}
                        value={cutiDraft.alasanCuti}
                        onChange={e =>
                          setCutiDraft(p => ({ ...p, alasanCuti: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Dokumen / Lampiran Pendukung
                      </label>
                      <input
                        type="text"
                        value={cutiDraft.dokumenPendukung}
                        onChange={e =>
                          setCutiDraft(p => ({ ...p, dokumenPendukung: e.target.value }))
                        }
                        placeholder="Misal: Surat Keterangan Dokter RSUD / HPL Bidan / Undangan"
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  {/* Catatan Saldo Cuti Tahunan */}
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800">
                        V. Catatan Saldo Cuti Tahunan (Hari Kerja)
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-600">
                        Total Tersedia: {cutiCompliance.totalHakTahunanTersedia} hr
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-600 mb-0.5">
                          Sisa N-2
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={12}
                          value={cutiDraft.sisaN2}
                          onChange={e =>
                            setCutiDraft(p => ({
                              ...p,
                              sisaN2: Math.max(0, Number(e.target.value) || 0)
                            }))
                          }
                          className="w-full px-2 py-1 text-xs font-mono tabular-nums border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-600 mb-0.5">
                          Sisa N-1
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={12}
                          value={cutiDraft.sisaN1}
                          onChange={e =>
                            setCutiDraft(p => ({
                              ...p,
                              sisaN1: Math.max(0, Number(e.target.value) || 0)
                            }))
                          }
                          className="w-full px-2 py-1 text-xs font-mono tabular-nums border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-600 mb-0.5">
                          Tahun Berjalan (N)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={12}
                          value={cutiDraft.sisaN}
                          onChange={e =>
                            setCutiDraft(p => ({
                              ...p,
                              sisaN: Math.max(0, Number(e.target.value) || 0)
                            }))
                          }
                          className="w-full px-2 py-1 text-xs font-mono tabular-nums border border-slate-300 rounded"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Hasil Validasi Aturan Kedinasan Otomatis */}
                  {(cutiCompliance.warnings.length > 0 || cutiCompliance.notes.length > 0) && (
                    <div
                      className={`rounded-lg border p-3 text-[11px] space-y-1 ${
                        cutiCompliance.warnings.length > 0
                          ? 'bg-amber-50 border-amber-200 text-amber-950'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      }`}
                    >
                      <div className="font-bold flex items-center gap-1.5">
                        {cutiCompliance.warnings.length > 0 ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        )}
                        <span>
                          {cutiCompliance.warnings.length > 0
                            ? 'Pemeriksaan Aturan Kedinasan (Perlu Perhatian)'
                            : 'Memenuhi Ketentuan Kedinasan'}
                        </span>
                      </div>
                      {cutiCompliance.warnings.map((w, i) => (
                        <p key={`w-${i}`} className="text-amber-900">
                          • {w}
                        </p>
                      ))}
                      {cutiCompliance.notes.map((n, i) => (
                        <p key={`n-${i}`} className="text-slate-700">
                          • {n}
                        </p>
                      ))}
                    </div>
                  )}

                  {/* Alamat, Nomor Surat & Pejabat */}
                  <div className="pt-2 border-t border-slate-100 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Nomor Surat Izin Cuti
                        </label>
                        <div className="flex gap-1">
                          <input
                            type="text"
                            value={cutiDraft.nomorSuratIzinCuti}
                            onChange={e =>
                              setCutiDraft(p => ({
                                ...p,
                                nomorSuratIzinCuti: e.target.value,
                                nomorSuratPermohonan: e.target.value
                              }))
                            }
                            className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const nextNo = buildCutiNomorSurat(
                                cutiRecords.length + 1,
                                cutiDraft.tanggalSurat
                              );
                              setCutiDraft(p => ({
                                ...p,
                                nomorSuratIzinCuti: nextNo,
                                nomorSuratPermohonan: nextNo
                              }));
                            }}
                            title="Generate Nomor Otomatis"
                            className="px-2 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5 text-slate-600" />
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Tanggal Surat
                        </label>
                        <input
                          type="date"
                          value={cutiDraft.tanggalSurat}
                          onChange={e =>
                            setCutiDraft(p => ({ ...p, tanggalSurat: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Alamat Selama Cuti
                        </label>
                        <input
                          type="text"
                          value={cutiDraft.alamatSelamaCuti}
                          onChange={e =>
                            setCutiDraft(p => ({ ...p, alamatSelamaCuti: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Telepon / HP Aktif
                        </label>
                        <input
                          type="text"
                          value={cutiDraft.teleponSelamaCuti}
                          onChange={e =>
                            setCutiDraft(p => ({ ...p, teleponSelamaCuti: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Sifat
                        </label>
                        <select
                          value={cutiDraft.sifatSurat || 'Terbatas'}
                          onChange={e =>
                            setCutiDraft(p => ({ ...p, sifatSurat: e.target.value }))
                          }
                          className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="Terbatas">Terbatas</option>
                          <option value="Biasa">Biasa</option>
                          <option value="Penting">Penting</option>
                          <option value="Segera">Segera</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Lampiran
                        </label>
                        <input
                          type="text"
                          value={cutiDraft.lampiranSurat || '-'}
                          onChange={e =>
                            setCutiDraft(p => ({ ...p, lampiranSurat: e.target.value }))
                          }
                          className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Hal
                        </label>
                        <input
                          type="text"
                          value={cutiDraft.halSurat || cutiMeta.shortLabel}
                          onChange={e =>
                            setCutiDraft(p => ({ ...p, halSurat: e.target.value }))
                          }
                          className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[11px] font-bold text-slate-800">
                            VII. Pertimbangan Atasan Langsung
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setCutiDraft(p => ({
                                ...p,
                                atasanNama: profile.kepalaSekolah || p.atasanNama,
                                atasanNip: profile.nipKepalaSekolah || p.atasanNip
                              }))
                            }
                            className="text-[10px] font-semibold text-blue-700 hover:underline cursor-pointer"
                          >
                            Isi Profil KS
                          </button>
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            Status Pertimbangan
                          </label>
                          <select
                            value={cutiDraft.pertimbanganAtasan}
                            onChange={e =>
                              setCutiDraft(p => ({
                                ...p,
                                pertimbanganAtasan: e.target.value as CutiKeputusanStatus
                              }))
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                          >
                            {Object.entries(CUTI_STATUS_LABELS).map(([val, lbl]) => (
                              <option key={val} value={val}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            Pilih Cepat dari GTK (Opsional)
                          </label>
                          <select
                            value=""
                            onChange={e => {
                              const [cat, id] = e.target.value.split('::');
                              const found = allGtk.find(g => g._category === cat && g.id === id);
                              if (!found) return;
                              setCutiDraft(p => ({
                                ...p,
                                atasanNama: `${found.nama}${found.gelar ? `, ${found.gelar}` : ''}`,
                                atasanNip: found.nip || '-'
                              }));
                            }}
                            className="w-full px-2 py-1 text-[11px] border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="">-- Ambil Nama &amp; NIP Atasan dari GTK --</option>
                            {allGtk.map(item => (
                              <option
                                key={`ats-${item._category}-${item.id}`}
                                value={`${item._category}::${item.id}`}
                              >
                                {item.nama}
                                {item.gelar ? `, ${item.gelar}` : ''} ({item.nip || 'Non-NIP'})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            Jabatan TTD
                          </label>
                          <input
                            type="text"
                            value={cutiDraft.atasanJabatan}
                            placeholder="Atasan Langsung"
                            onChange={e =>
                              setCutiDraft(p => ({ ...p, atasanJabatan: e.target.value }))
                            }
                            className="w-full px-2.5 py-1 text-[11px] border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            Nama Atasan Langsung
                          </label>
                          <input
                            type="text"
                            value={cutiDraft.atasanNama}
                            placeholder="Nama Atasan Langsung"
                            onChange={e =>
                              setCutiDraft(p => ({ ...p, atasanNama: e.target.value }))
                            }
                            className="w-full px-2.5 py-1 text-[11px] border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            NIP Atasan Langsung
                          </label>
                          <input
                            type="text"
                            value={cutiDraft.atasanNip}
                            placeholder="NIP Atasan Langsung"
                            onChange={e =>
                              setCutiDraft(p => ({ ...p, atasanNip: e.target.value }))
                            }
                            className="w-full px-2.5 py-1 text-[11px] font-mono border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            Alasan Ditangguhkan / Tidak Disetujui
                          </label>
                          <input
                            type="text"
                            value={cutiDraft.catatanAtasan || ''}
                            placeholder="Kosongkan jika disetujui"
                            onChange={e =>
                              setCutiDraft(p => ({ ...p, catatanAtasan: e.target.value }))
                            }
                            className="w-full px-2.5 py-1 text-[11px] border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                      </div>

                      <div className="p-2.5 rounded-lg border border-blue-200 bg-blue-50/40 space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <label className="text-[11px] font-bold text-slate-800">
                            VIII. Pejabat Yang Berwenang
                          </label>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setCutiDraft(p => ({
                                  ...p,
                                  pejabatNama: profile.kepalaSekolah || p.pejabatNama,
                                  pejabatNip: profile.nipKepalaSekolah || p.pejabatNip
                                }))
                              }
                              className="text-[10px] font-semibold text-blue-700 hover:underline cursor-pointer"
                            >
                              Isi Profil KS
                            </button>
                            <button
                              type="button"
                              onClick={handleSaveDefaultPejabatCuti}
                              className="text-[10px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                            >
                              Jadikan Default
                            </button>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            Status Keputusan
                          </label>
                          <select
                            value={cutiDraft.keputusanPejabat}
                            onChange={e =>
                              setCutiDraft(p => ({
                                ...p,
                                keputusanPejabat: e.target.value as CutiKeputusanStatus
                              }))
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                          >
                            {Object.entries(CUTI_STATUS_LABELS).map(([val, lbl]) => (
                              <option key={val} value={val}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            Pilih Cepat dari GTK (Opsional)
                          </label>
                          <select
                            value=""
                            onChange={e => {
                              const [cat, id] = e.target.value.split('::');
                              const found = allGtk.find(g => g._category === cat && g.id === id);
                              if (!found) return;
                              setCutiDraft(p => ({
                                ...p,
                                pejabatNama: `${found.nama}${found.gelar ? `, ${found.gelar}` : ''}`,
                                pejabatNip: found.nip || '-'
                              }));
                            }}
                            className="w-full px-2 py-1 text-[11px] border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="">-- Ambil Nama &amp; NIP Pejabat dari GTK --</option>
                            {allGtk.map(item => (
                              <option
                                key={`pjb-${item._category}-${item.id}`}
                                value={`${item._category}::${item.id}`}
                              >
                                {item.nama}
                                {item.gelar ? `, ${item.gelar}` : ''} ({item.nip || 'Non-NIP'})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            Jabatan TTD
                          </label>
                          <input
                            type="text"
                            value={cutiDraft.pejabatJabatan}
                            placeholder="Pejabat Yang Berwenang"
                            onChange={e =>
                              setCutiDraft(p => ({ ...p, pejabatJabatan: e.target.value }))
                            }
                            className="w-full px-2.5 py-1 text-[11px] border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            Nama Pejabat Yang Berwenang
                          </label>
                          <input
                            type="text"
                            value={cutiDraft.pejabatNama}
                            placeholder="Contoh: Dr. KISWANTO, S.Pd., M.Pd."
                            onChange={e =>
                              setCutiDraft(p => ({ ...p, pejabatNama: e.target.value }))
                            }
                            className="w-full px-2.5 py-1 text-[11px] border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            NIP Pejabat Yang Berwenang
                          </label>
                          <input
                            type="text"
                            value={cutiDraft.pejabatNip}
                            placeholder="Contoh: 19690711 199304 1 001"
                            onChange={e =>
                              setCutiDraft(p => ({ ...p, pejabatNip: e.target.value }))
                            }
                            className="w-full px-2.5 py-1 text-[11px] font-mono border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            Alasan Ditangguhkan / Tidak Disetujui
                          </label>
                          <input
                            type="text"
                            value={cutiDraft.catatanPejabat || ''}
                            placeholder="Kosongkan jika disetujui"
                            onChange={e =>
                              setCutiDraft(p => ({ ...p, catatanPejabat: e.target.value }))
                            }
                            className="w-full px-2.5 py-1 text-[11px] border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Kepada Yth. (Pejabat Tujuan Surat)
                      </label>
                      <input
                        type="text"
                        value={cutiDraft.kepadaYth}
                        onChange={e =>
                          setCutiDraft(p => ({ ...p, kepadaYth: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-700">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cutiDraft.tampilkanTtdStempel}
                          onChange={e =>
                            setCutiDraft(p => ({
                              ...p,
                              tampilkanTtdStempel: e.target.checked
                            }))
                          }
                        />
                        <span>Sertakan TTD &amp; Stempel Basah KS</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cutiDraft.tampilkanQrVerifikasi}
                          onChange={e =>
                            setCutiDraft(p => ({
                              ...p,
                              tampilkanQrVerifikasi: e.target.checked
                            }))
                          }
                        />
                        <span>Sertakan QR Verifikasi</span>
                      </label>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="pt-3 border-t border-slate-200 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleSaveCuti}
                      className="px-3.5 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Simpan Data Cuti</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRegisterCutiToSuratKeluar}
                      className="px-3 py-2 text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Catat ke Surat Keluar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-3.5 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer ml-auto"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Cetak {paperSize}</span>
                    </button>
                  </div>
                </div>
              ) : (
                /* ---------- EDITOR: PEMBUATAN SK KEDINASAN ---------- */
                <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Penyusun Keputusan Kepala Sekolah (SK)
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        Tata Naskah Dinas Resmi (Permendagri No. 1 Tahun 2023)
                      </p>
                    </div>
                  </div>

                  {/* Preset Template Selector */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Pilih Template Jenis SK Kedinasan
                    </label>
                    <select
                      value={skDraft.presetId}
                      onChange={e =>
                        handleSelectSkPreset(e.target.value as SkKategoriPresetId)
                      }
                      className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg"
                    >
                      {SK_PRESETS.map(p => (
                        <option key={p.id} value={p.id}>
                          [{p.kodeKlasifikasi}] {p.nama}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Panel Khusus: SK Individu Perpanjangan Kontrak Kerja */}
                  {skDraft.presetId === 'sk_individu_kontrak' && (() => {
                    const detail = ensureSkIndividuDetail(skDraft);
                    const chkList = detail.checklistPersyaratan || [];
                    const terpenuhiCount = chkList.filter(c => c.terpenuhi).length;
                    const semuaTerpenuhi = chkList.length > 0 && terpenuhiCount === chkList.length;

                    return (
                      <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-xs font-bold text-blue-950">
                              Data Pegawai &amp; Kelayakan Perpanjangan Kontrak (SK Individu)
                            </h3>
                            <p className="text-[10.5px] text-blue-800/80">
                              Dasar perpanjangan PKWT apabila dinyatakan cakap &amp; memenuhi persyaratan (Pasal 2 ayat 4).
                            </p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              semuaTerpenuhi
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {semuaTerpenuhi
                              ? `Memenuhi Syarat (${terpenuhiCount}/${chkList.length})`
                              : `Belum Lengkap (${terpenuhiCount}/${chkList.length})`}
                          </span>
                        </div>

                        {/* Quick Auto-fill from PKWT or Master GTK */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <select
                            value=""
                            onChange={e => {
                              if (e.target.value) handlePickKontrakForSkIndividu(e.target.value);
                            }}
                            className="w-full px-2.5 py-1.5 text-[11px] font-semibold bg-white border border-blue-300 rounded-lg text-blue-900"
                          >
                            <option value="">Tarik dari Arsip Kontrak (PKWT)...</option>
                            {kontrakList.map(k => (
                              <option key={k.id} value={k.id}>
                                {k.pihakKedua.nama} — TA {k.tahunAnggaran} ({k.status})
                              </option>
                            ))}
                          </select>
                          <select
                            value=""
                            onChange={e => handlePickGtkForSkIndividu(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-[11px] font-semibold bg-white border border-slate-300 rounded-lg text-slate-700"
                          >
                            <option value="">Atau tarik dari Master Guru/Tendik...</option>
                            {guruList.map(g => (
                              <option key={`ind-g-${g.id}`} value={`guru::${g.id}`}>
                                [GURU] {g.nama}{g.gelar ? `, ${g.gelar}` : ''}
                              </option>
                            ))}
                            {tendikList.map(t => (
                              <option key={`ind-t-${t.id}`} value={`tendik::${t.id}`}>
                                [TENDIK] {t.nama}{t.gelar ? `, ${t.gelar}` : ''}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Individual Biodata Inputs */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          <div className="sm:col-span-2">
                            <label className="block text-[10.5px] font-semibold text-slate-700 mb-0.5">
                              Nama Lengkap &amp; Gelar
                            </label>
                            <input
                              type="text"
                              value={detail.pegawaiNama}
                              onChange={e =>
                                updateSkIndividuDetail(d => ({ ...d, pegawaiNama: e.target.value }))
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold uppercase"
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-semibold text-slate-700 mb-0.5">
                              NIP / NUPTK / NIK (opsional)
                            </label>
                            <input
                              type="text"
                              value={detail.pegawaiNip || ''}
                              onChange={e =>
                                updateSkIndividuDetail(d => ({ ...d, pegawaiNip: e.target.value }))
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-semibold text-slate-700 mb-0.5">
                              Pendidikan Terakhir (opsional)
                            </label>
                            <input
                              type="text"
                              value={detail.pegawaiPendidikan || ''}
                              onChange={e =>
                                updateSkIndividuDetail(d => ({
                                  ...d,
                                  pegawaiPendidikan: e.target.value
                                }))
                              }
                              placeholder="Contoh: S-2 / M.A."
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-semibold text-slate-700 mb-0.5">
                              Tempat / Tgl. Lahir
                            </label>
                            <input
                              type="text"
                              value={detail.pegawaiTempatTanggalLahir}
                              onChange={e =>
                                updateSkIndividuDetail(d => ({
                                  ...d,
                                  pegawaiTempatTanggalLahir: e.target.value
                                }))
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-semibold text-slate-700 mb-0.5">
                              Jabatan / Penugasan
                            </label>
                            <input
                              type="text"
                              value={detail.pegawaiJabatan}
                              onChange={e =>
                                updateSkIndividuDetail(d => ({
                                  ...d,
                                  pegawaiJabatan: e.target.value
                                }))
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[10.5px] font-semibold text-slate-700 mb-0.5">
                              Alamat Tempat Tinggal
                            </label>
                            <input
                              type="text"
                              value={detail.pegawaiAlamat}
                              onChange={e =>
                                updateSkIndividuDetail(d => ({ ...d, pegawaiAlamat: e.target.value }))
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-semibold text-slate-700 mb-0.5">
                              Tahun Anggaran Perpanjangan
                            </label>
                            <input
                              type="number"
                              value={detail.tahunAnggaranBaru}
                              onChange={e => {
                                const yr = Number(e.target.value) || new Date().getFullYear() + 1;
                                updateSkIndividuDetail(d => ({
                                  ...d,
                                  tahunAnggaranBaru: yr,
                                  masaMulaiBaru: `${yr}-01-01`,
                                  masaSelesaiBaru: `${yr}-12-31`
                                }));
                              }}
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-semibold text-slate-700 mb-0.5">
                              Predikat Evaluasi Kinerja
                            </label>
                            <select
                              value={detail.predikatEvaluasi}
                              onChange={e =>
                                updateSkIndividuDetail(d => ({
                                  ...d,
                                  predikatEvaluasi: e.target.value
                                }))
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold"
                            >
                              <option value="Sangat Baik & Sangat Direkomendasikan">
                                Sangat Baik &amp; Sangat Direkomendasikan
                              </option>
                              <option value="Cakap & Memenuhi Persyaratan (Baik)">
                                Cakap &amp; Memenuhi Persyaratan (Baik)
                              </option>
                              <option value="Memenuhi Syarat dengan Pembinaan">
                                Memenuhi Syarat dengan Pembinaan
                              </option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-semibold text-slate-700 mb-0.5">
                              Berlaku Mulai
                            </label>
                            <input
                              type="date"
                              value={detail.masaMulaiBaru}
                              onChange={e =>
                                updateSkIndividuDetail(d => ({
                                  ...d,
                                  masaMulaiBaru: e.target.value
                                }))
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-semibold text-slate-700 mb-0.5">
                              Berlaku Sampai
                            </label>
                            <input
                              type="date"
                              value={detail.masaSelesaiBaru}
                              onChange={e =>
                                updateSkIndividuDetail(d => ({
                                  ...d,
                                  masaSelesaiBaru: e.target.value
                                }))
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[10.5px] font-semibold text-slate-700 mb-0.5">
                              Nomor Kontrak Sebelumnya (opsional)
                            </label>
                            <input
                              type="text"
                              value={detail.nomorKontrakRujukan || ''}
                              onChange={e =>
                                updateSkIndividuDetail(d => ({
                                  ...d,
                                  nomorKontrakRujukan: e.target.value
                                }))
                              }
                              placeholder="Kosongkan jika kontrak sebelumnya tanpa nomor"
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                            />
                          </div>
                        </div>

                        {/* Checklist Persyaratan */}
                        <div className="space-y-1.5 pt-2 border-t border-blue-200/70">
                          <div className="text-[10.5px] font-bold text-blue-950 uppercase tracking-wide">
                            Checklist Persyaratan Kelayakan Perpanjangan
                          </div>
                          <div className="space-y-1">
                            {chkList.map((chk, idx) => (
                              <label
                                key={chk.id}
                                className="flex items-center gap-2 text-[11px] text-slate-800 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={chk.terpenuhi}
                                  onChange={e =>
                                    updateSkIndividuDetail(d => ({
                                      ...d,
                                      checklistPersyaratan: d.checklistPersyaratan.map((c, i) =>
                                        i === idx ? { ...c, terpenuhi: e.target.checked } : c
                                      )
                                    }))
                                  }
                                />
                                <span className={chk.terpenuhi ? 'font-medium' : 'text-slate-500'}>
                                  {chk.label}
                                </span>
                              </label>
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleSyncSkIndividuWording}
                          className="w-full px-3 py-2 text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Sinkronkan Data ke Redaksi Menimbang &amp; Diktum SK</span>
                        </button>
                      </div>
                    );
                  })()}

                  {/* Identitas & Nomor SK */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Nomor SK Resmi
                      </label>
                      <div className="flex gap-1">
                        <input
                          type="text"
                          value={skDraft.nomorSk}
                          onChange={e =>
                            setSkDraft(p => ({ ...p, nomorSk: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setSkDraft(p => ({
                              ...p,
                              nomorSk: buildSkNomorSurat(
                                p.kodeKlasifikasi,
                                skRecords.length + 1,
                                p.tanggalDitetapkan
                              )
                            }))
                          }
                          title="Buat Nomor SK Otomatis"
                          className="px-2 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5 text-slate-600" />
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Kode Klasifikasi Arsip
                      </label>
                      <input
                        type="text"
                        value={skDraft.kodeKlasifikasi}
                        onChange={e =>
                          setSkDraft(p => ({ ...p, kodeKlasifikasi: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Tanggal Penetapan
                      </label>
                      <input
                        type="date"
                        value={skDraft.tanggalDitetapkan}
                        onChange={e =>
                          setSkDraft(p => ({ ...p, tanggalDitetapkan: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Status SK
                      </label>
                      <select
                        value={skDraft.statusSk}
                        onChange={e =>
                          setSkDraft(p => ({
                            ...p,
                            statusSk: e.target.value as 'Draf' | 'Ditetapkan' | 'Diarsipkan'
                          }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="Draf">Draf</option>
                        <option value="Ditetapkan">Ditetapkan</option>
                        <option value="Diarsipkan">Diarsipkan</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Tentang (Judul Pokok SK)
                    </label>
                    <textarea
                      rows={2}
                      value={skDraft.tentang}
                      onChange={e => {
                        const val = e.target.value;
                        setSkDraft(p => ({
                          ...p,
                          tentang: val,
                          menetapkanJudul: `KEPUTUSAN ${p.pejabatPenetapJudul} TENTANG ${val.toUpperCase()}.`
                        }));
                      }}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg uppercase"
                    />
                  </div>

                  {/* Konsiderans: Menimbang & Mengingat */}
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-800">
                        Menimbang (Huruf a, b, c ...)
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setSkDraft(p => ({ ...p, menimbang: [...p.menimbang, 'bahwa ...'] }))
                        }
                        className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        + Tambah Poin
                      </button>
                    </div>
                    {skDraft.menimbang.map((item, idx) => (
                      <div key={idx} className="flex gap-1.5 items-start">
                        <span className="text-[11px] font-mono text-slate-500 pt-1.5 w-5">
                          {String.fromCharCode(97 + idx)}.
                        </span>
                        <textarea
                          rows={2}
                          value={item}
                          onChange={e => {
                            const next = [...skDraft.menimbang];
                            next[idx] = e.target.value;
                            setSkDraft(p => ({ ...p, menimbang: next }));
                          }}
                          className="flex-1 px-2 py-1 text-xs border border-slate-300 rounded-lg"
                        />
                        {skDraft.menimbang.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setSkDraft(p => ({
                                ...p,
                                menimbang: p.menimbang.filter((_, i) => i !== idx)
                              }))
                            }
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                            title="Hapus poin"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-800">
                        Mengingat (Dasar Hukum / Peraturan)
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setSkDraft(p => ({
                            ...p,
                            mengingat: [...p.mengingat, 'Peraturan terkait ...']
                          }))
                        }
                        className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        + Tambah Dasar Hukum
                      </button>
                    </div>
                    {skDraft.mengingat.map((item, idx) => (
                      <div key={idx} className="flex gap-1.5 items-start">
                        <span className="text-[11px] font-mono tabular-nums text-slate-500 pt-1.5 w-5">
                          {idx + 1}.
                        </span>
                        <input
                          type="text"
                          value={item}
                          onChange={e => {
                            const next = [...skDraft.mengingat];
                            next[idx] = e.target.value;
                            setSkDraft(p => ({ ...p, mengingat: next }));
                          }}
                          className="flex-1 px-2 py-1 text-xs border border-slate-300 rounded-lg"
                        />
                        {skDraft.mengingat.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setSkDraft(p => ({
                                ...p,
                                mengingat: p.mengingat.filter((_, i) => i !== idx)
                              }))
                            }
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                            title="Hapus dasar hukum"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Diktum MEMUTUSKAN */}
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-800">
                        Diktum Keputusan (KESATU, KEDUA, ...)
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const labels = [
                            'KESATU',
                            'KEDUA',
                            'KETIGA',
                            'KEEMPAT',
                            'KELIMA',
                            'KEENAM',
                            'KETUJUH'
                          ];
                          const nextLabel =
                            labels[skDraft.diktumList.length] ||
                            `DIKTUM ${skDraft.diktumList.length + 1}`;
                          setSkDraft(p => ({
                            ...p,
                            diktumList: [
                              ...p.diktumList,
                              { id: `dik-${Date.now()}`, label: nextLabel, isi: '' }
                            ]
                          }));
                        }}
                        className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        + Tambah Diktum
                      </button>
                    </div>
                    {skDraft.diktumList.map((dik, idx) => (
                      <div key={dik.id} className="space-y-1 p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="text"
                            value={dik.label}
                            onChange={e => {
                              const next = [...skDraft.diktumList];
                              next[idx] = { ...dik, label: e.target.value.toUpperCase() };
                              setSkDraft(p => ({ ...p, diktumList: next }));
                            }}
                            className="w-28 px-2 py-0.5 text-[11px] font-bold bg-white border border-slate-300 rounded"
                          />
                          {skDraft.diktumList.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setSkDraft(p => ({
                                  ...p,
                                  diktumList: p.diktumList.filter((_, i) => i !== idx)
                                }))
                              }
                              className="text-rose-600 hover:text-rose-800 text-[11px] cursor-pointer"
                            >
                              Hapus
                            </button>
                          )}
                        </div>
                        <textarea
                          rows={2}
                          value={dik.isi}
                          onChange={e => {
                            const next = [...skDraft.diktumList];
                            next[idx] = { ...dik, isi: e.target.value };
                            setSkDraft(p => ({ ...p, diktumList: next }));
                          }}
                          className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                        />
                      </div>
                    ))}
                  </div>

                  {/* Lampiran Personel SK */}
                  <div className="pt-2 border-t border-slate-100 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={skDraft.sertakanLampiran}
                          onChange={e =>
                            setSkDraft(p => ({ ...p, sertakanLampiran: e.target.checked }))
                          }
                        />
                        <span>Sertakan Halaman Lampiran Personel ({skDraft.personelList.length})</span>
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowGtkPickerModal(true)}
                          className="px-2.5 py-1 text-[11px] font-semibold bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 rounded-md flex items-center gap-1 cursor-pointer"
                        >
                          <Users className="w-3 h-3" />
                          <span>Pilih Guru / Tendik</span>
                        </button>
                        <button
                          type="button"
                          onClick={addManualPersonelToSk}
                          className="px-2 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md cursor-pointer"
                        >
                          + Manual
                        </button>
                      </div>
                    </div>

                    {skDraft.sertakanLampiran && (
                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        {skDraft.personelList.map((pItem, idx) => (
                          <div
                            key={pItem.id}
                            className="p-2 border border-slate-200 rounded-lg bg-slate-50/70 space-y-1.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                                #{idx + 1}
                              </span>
                              <input
                                type="text"
                                value={pItem.nama}
                                placeholder="Nama Pegawai"
                                onChange={e => {
                                  const next = [...skDraft.personelList];
                                  next[idx] = { ...pItem, nama: e.target.value };
                                  setSkDraft(s => ({ ...s, personelList: next }));
                                }}
                                className="flex-1 px-2 py-1 text-xs font-semibold bg-white border border-slate-300 rounded"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setSkDraft(s => ({
                                    ...s,
                                    personelList: s.personelList.filter((_, i) => i !== idx)
                                  }))
                                }
                                className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              <input
                                type="text"
                                value={pItem.jabatanDalamSk}
                                placeholder="Jabatan dalam Tim / SK"
                                onChange={e => {
                                  const next = [...skDraft.personelList];
                                  next[idx] = { ...pItem, jabatanDalamSk: e.target.value };
                                  setSkDraft(s => ({ ...s, personelList: next }));
                                }}
                                className="px-2 py-1 text-[11px] bg-white border border-slate-300 rounded"
                              />
                              <input
                                type="text"
                                value={pItem.uraianTugas}
                                placeholder="Uraian tugas / mapel / keterangan"
                                onChange={e => {
                                  const next = [...skDraft.personelList];
                                  next[idx] = { ...pItem, uraianTugas: e.target.value };
                                  setSkDraft(s => ({ ...s, personelList: next }));
                                }}
                                className="px-2 py-1 text-[11px] bg-white border border-slate-300 rounded"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* TTD & QR Options */}
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-700">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={skDraft.tampilkanTtdStempel}
                        onChange={e =>
                          setSkDraft(p => ({ ...p, tampilkanTtdStempel: e.target.checked }))
                        }
                      />
                      <span>TTD &amp; Stempel Basah KS</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={skDraft.tampilkanQrVerifikasi}
                        onChange={e =>
                          setSkDraft(p => ({ ...p, tampilkanQrVerifikasi: e.target.checked }))
                        }
                      />
                      <span>QR Verifikasi Resmi</span>
                    </label>
                  </div>

                  {/* Action Buttons */}
                  <div className="pt-3 border-t border-slate-200 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleSaveSk}
                      className="px-3.5 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Simpan SK Resmi</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRegisterSkToSuratKeluar}
                      className="px-3 py-2 text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Catat ke Surat Keluar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-3.5 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer ml-auto"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Cetak {paperSize}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* RIGHT: OFFICIAL PRINT PREVIEW SHEET */}
          <div
            className={`${
              isFullscreenPreview ? 'col-span-1' : 'xl:col-span-7'
            } space-y-3 print:block print:w-full`}
          >
            {/* Preview Toolbar */}
            <div className="no-print print:hidden bg-white border border-slate-200 rounded-xl p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {activeTab === 'form_cuti' && (
                    <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setCutiSheetMode('formulir_bkn')}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                          cutiSheetMode === 'formulir_bkn'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600'
                        }`}
                      >
                        Formulir Cuti BKD
                      </button>
                      <button
                        type="button"
                        onClick={() => setCutiSheetMode('surat_izin_cuti')}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                          cutiSheetMode === 'surat_izin_cuti'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600'
                        }`}
                      >
                        Surat Izin Cuti
                      </button>
                      <button
                        type="button"
                        onClick={() => setCutiSheetMode('keduanya')}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                          cutiSheetMode === 'keduanya'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600'
                        }`}
                      >
                        Keduanya (2 Hal)
                      </button>
                    </div>
                  )}

                  <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                    {(['F4', 'A4'] as PaperSizeOption[]).map(sz => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setPaperSize(sz)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                          paperSize === sz
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600'
                        }`}
                      >
                        {sz === 'F4' ? 'Folio / F4' : 'A4'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={previewZoomPct}
                    onChange={e => setPreviewZoomPct(Number(e.target.value))}
                    className="px-2 py-1 text-[11px] bg-white border border-slate-300 rounded-md font-mono tabular-nums"
                  >
                    <option value={65}>Zoom 65%</option>
                    <option value={75}>Zoom 75%</option>
                    <option value={82}>Zoom 82%</option>
                    <option value={95}>Zoom 95%</option>
                    <option value={100}>Zoom 100%</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setIsFullscreenPreview(v => !v)}
                    className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{isFullscreenPreview ? 'Tutup Layar Penuh' : 'Pratinjau Penuh'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-3 py-1 text-[11px] font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-md flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Cetak</span>
                  </button>
                </div>
              </div>

              <PrintTypographyBar value={typography} onChange={setTypography} compact />
            </div>

            {/* Paper Canvas Container */}
            <div className="bg-slate-200/80 border border-slate-300 rounded-xl p-4 sm:p-6 overflow-auto max-h-[84vh] print:max-h-none print:overflow-visible print:bg-white print:border-0 print:p-0">
              <div
                className="cuti-sk-preview-zoom mx-auto flex justify-center print:block"
                style={{ zoom: previewZoomPct / 100 }}
              >
                <div
                  className="cuti-sk-paper cuti-sk-sheet-scope bg-white text-black shadow-lg border border-slate-300 print:border-0 print:shadow-none"
                  style={{
                    width: `${pageWidthMm}mm`,
                    minHeight: `${pageHeightMm}mm`,
                    padding: '13mm 15mm 15mm 15mm',
                    ...typoVars
                  }}
                >
                  {activeTab === 'form_cuti' ? (
                    <CutiOfficialPrintSheet
                      record={cutiPrintRecord}
                      profile={profile}
                      fallbackTtdKsUrl={fallbackTtdKsUrl}
                      fallbackStempelUrl={fallbackStempelUrl}
                      sheetMode={cutiSheetMode}
                    />
                  ) : (
                    <SkOfficialPrintSheet
                      sk={skDraft}
                      profile={profile}
                      fallbackTtdKsUrl={fallbackTtdKsUrl}
                      fallbackStempelUrl={fallbackStempelUrl}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: ARSIP CUTI & SK ==================== */}
      {activeTab === 'arsip' && (
        <div className="no-print print:hidden space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Arsip Pengajuan Cuti &amp; Surat Keputusan (SK)
              </h2>
              <p className="text-xs text-slate-500">
                Tersimpan otomatis ke repositori internal (0,25 dtk) dan sinkron cloud bila terhubung.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={archiveSearch}
                onChange={e => setArchiveSearch(e.target.value)}
                placeholder="Cari nama pegawai, nomor surat, tentang..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Arsip Form Cuti */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                Daftar Pengajuan &amp; Izin Cuti Pegawai ({filteredCutiArchive.length})
              </h3>
              <button
                type="button"
                onClick={() => {
                  handleNewCutiDraft();
                  setActiveTab('form_cuti');
                }}
                className="px-2.5 py-1 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Buat Pengajuan Cuti</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Pegawai Pemohon</th>
                    <th className="px-4 py-2.5 font-semibold">Jenis &amp; Nomor Cuti</th>
                    <th className="px-4 py-2.5 font-semibold">Periode &amp; Lama</th>
                    <th className="px-4 py-2.5 font-semibold">Keputusan</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCutiArchive.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                        Belum ada data pengajuan cuti tersimpan.
                      </td>
                    </tr>
                  ) : (
                    filteredCutiArchive.map(item => (
                      <tr key={item.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-900">{item.pegawaiNama}</div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            NIP. {item.pegawaiNip || '-'} · {item.pegawaiStatusKepegawaian}
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-800">
                            {CUTI_REGULATION_META[item.jenisCuti].shortLabel}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {item.nomorSuratIzinCuti}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-slate-700 tabular-nums">
                          <div>
                            {formatTanggalIndoPanjang(item.tanggalMulai)} s.d.{' '}
                            {formatTanggalIndoPanjang(item.tanggalSelesai)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {item.lamaCutiHari} {item.satuanLamaCuti}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-800">
                          {CUTI_STATUS_LABELS[item.keputusanPejabat]}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveCutiId(item.id);
                              setCutiDraft(item);
                              setActiveTab('form_cuti');
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold bg-blue-50 hover:bg-blue-100 text-blue-800 rounded cursor-pointer"
                          >
                            Buka / Cetak
                          </button>
                          {confirmDeleteId === item.id ? (
                            <button
                              type="button"
                              onClick={() => handleDeleteArchiveRecord('cuti', item.id)}
                              className="px-2 py-1 text-[11px] font-bold bg-rose-600 text-white rounded cursor-pointer"
                            >
                              Konfirmasi Hapus
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              className="px-2 py-1 text-[11px] text-rose-700 hover:bg-rose-50 rounded cursor-pointer"
                            >
                              Hapus
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Arsip SK Kedinasan */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                Daftar Surat Keputusan (SK) Kepala Sekolah ({filteredSkArchive.length})
              </h3>
              <button
                type="button"
                onClick={() => {
                  handleSelectSkPreset('pembagian_tugas_mengajar');
                  setActiveTab('pembuatan_sk');
                }}
                className="px-2.5 py-1 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded-md flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Buat SK Baru</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Nomor &amp; Tanggal SK</th>
                    <th className="px-4 py-2.5 font-semibold">Tentang</th>
                    <th className="px-4 py-2.5 font-semibold">Personel Lampiran</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSkArchive.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                        Belum ada dokumen SK tersimpan.
                      </td>
                    </tr>
                  ) : (
                    filteredSkArchive.map(sk => (
                      <tr key={sk.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-2.5">
                          <div className="font-mono font-semibold text-slate-900 tabular-nums">
                            {sk.nomorSk}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatTanggalIndoPanjang(sk.tanggalDitetapkan)} · Kode{' '}
                            {sk.kodeKlasifikasi}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 max-w-md">
                          <div className="font-semibold text-slate-800 line-clamp-2">
                            {sk.tentang}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-slate-700 tabular-nums">
                          {sk.sertakanLampiran ? `${sk.personelList.length} orang` : 'Tanpa Lampiran'}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-800">
                          {sk.statusSk}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSkId(sk.id);
                              setSkDraft(sk);
                              setActiveTab('pembuatan_sk');
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold bg-blue-50 hover:bg-blue-100 text-blue-800 rounded cursor-pointer"
                          >
                            Buka / Cetak
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const copy: SkKeputusanRecord = {
                                ...sk,
                                id: `sk-copy-${Date.now()}`,
                                nomorSk: buildSkNomorSurat(
                                  sk.kodeKlasifikasi,
                                  skRecords.length + 1,
                                  new Date().toISOString().split('T')[0]
                                ),
                                statusSk: 'Draf',
                                recordedToSuratKeluar: false,
                                updatedAt: new Date().toISOString()
                              };
                              setActiveSkId('');
                              setSkDraft(copy);
                              setActiveTab('pembuatan_sk');
                              showToast('info', 'Salinan SK dibuka sebagai draf baru.');
                            }}
                            className="px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-100 rounded cursor-pointer"
                            title="Duplikasi SK"
                          >
                            <Copy className="w-3.5 h-3.5 inline" />
                          </button>
                          {confirmDeleteId === sk.id ? (
                            <button
                              type="button"
                              onClick={() => handleDeleteArchiveRecord('sk', sk.id)}
                              className="px-2 py-1 text-[11px] font-bold bg-rose-600 text-white rounded cursor-pointer"
                            >
                              Konfirmasi Hapus
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(sk.id)}
                              className="px-2 py-1 text-[11px] text-rose-700 hover:bg-rose-50 rounded cursor-pointer"
                            >
                              Hapus
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: PILIH GURU & TENDIK UNTUK LAMPIRAN SK */}
      {showGtkPickerModal && (
        <div className="no-print print:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[82vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Pilih Personel Guru &amp; Tendik untuk Lampiran SK
                </h3>
                <p className="text-[11px] text-slate-500">
                  Terpilih saat ini: {skDraft.personelList.length} personel
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGtkPickerModal(false)}
                className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg cursor-pointer"
              >
                Selesai
              </button>
            </div>
            <div className="p-3 border-b border-slate-100">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={gtkSearchForSk}
                  onChange={e => setGtkSearchForSk(e.target.value)}
                  placeholder="Cari nama, NIP, atau jabatan..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {filteredGtkForPicker.map(person => {
                const isSelected = skDraft.personelList.some(
                  p => p.sourceType === person._category && p.sourceId === person.id
                );
                return (
                  <label
                    key={`${person._category}-${person.id}`}
                    className="flex items-center justify-between px-4 py-2.5 hover:bg-slate-50 cursor-pointer text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => togglePersonelInSk(person, person._category)}
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {person.nama}
                          {person.gelar ? `, ${person.gelar}` : ''}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums truncate">
                          {person._category === 'guru' ? 'Guru' : 'Tendik'} · NIP.{' '}
                          {person.nip || '-'} · {person.pangkatGolongan || '-'}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-500 shrink-0 pl-2">
                      {person.jabatan || '-'}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
