/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import gedungSman9Watermark from './assets/images/gedung_sman9_surabaya_watermark_1798211563041.jpg';
import { GlobalMusicPlayer } from './components/GlobalMusicPlayer';
import { CollaborationModal } from './components/CollaborationModal';
import { DataReviewCleanupView } from './components/DataReviewCleanupView';
import { 
  User, 
  SuratMasuk, 
  SuratKeluar, 
  SchoolProfile, 
  AuditLog, 
  BackupRecord, 
  Disposisi,
  Siswa,
  Guru,
  Tendik,
  TemplateSurat,
  KartuUjianSettings,
  PanitiaPengawasItem,
  KartuPanitiaSettings,
  TempelRuangConfigBundle,
  StrukturOrganisasiBundle,
  SkKeputusanRecord,
  KontrakKerjaRecord,
  RegisteredEmailAccount
} from './types';
import { auth, onAuthStateChanged, signOutGoogleAccount } from './firebase';
import {
  exchangeFirebaseUserSession,
  issueMyQrLoginPass,
  revokeMyQrLoginPass
} from './services/emailAuthService';
import { EmailAuthGate } from './components/EmailAuthGate';
import { QrLoginPassModal } from './components/QrLoginPassModal';
import { getStoredSkRecords } from './services/storageService';
import { createSkIndividuFromKontrak } from './utils/cutiSkPresets';
import { 
  getStoredSchoolProfile, 
  saveStoredSchoolProfile, 
  getStoredUsers, 
  saveStoredUsers, 
  getStoredCurrentUser, 
  saveStoredCurrentUser, 
  getStoredSuratMasuk, 
  saveStoredSuratMasuk, 
  getStoredSuratKeluar, 
  saveStoredSuratKeluar, 
  getStoredAuditLogs, 
  appendAuditLog, 
  getStoredBackupHistory, 
  sendBackupToEmail, 
  exportToCSV,
  getStoredSiswa,
  saveStoredSiswa,
  getStoredGuru,
  saveStoredGuru,
  getStoredTendik,
  saveStoredTendik,
  normalizeMasterPersonNameUpper,
  getStoredTemplates,
  saveStoredTemplates,
  getStoredKartuUjianSettings,
  saveStoredKartuUjianSettings,
  getStoredPanitiaPengawas,
  saveStoredPanitiaPengawas,
  getStoredKartuPanitiaSettings,
  saveStoredKartuPanitiaSettings,
  getStoredTempelRuangConfig,
  saveStoredTempelRuangConfig,
  getStoredStrukturOrganisasi,
  saveStoredStrukturOrganisasi,
  hydrateStoredStrukturOrganisasiAsync,
  hydrateStoredGtkAsync,
  clearAllCorruptOrCachedPresensiData
} from './services/storageService';
import {
  clearPresensiActiveIdbState,
  cleanupLegacyAndCorruptPresensiIdb
} from './services/presensiRepoStorage';
import {
  repositorySyncEngine,
  type RepositorySyncStatus
} from './services/repositorySyncService';

import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { DashboardOverview } from './components/DashboardOverview';
import { SuratMasukView } from './components/SuratMasukView';
import { SuratKeluarView } from './components/SuratKeluarView';
import { DisposisiModal } from './components/DisposisiModal';
import { BukuAgendaView } from './components/BukuAgendaView';
import { LaporanCetakView } from './components/LaporanCetakView';
import { BackupRestoreView } from './components/BackupRestoreView';
import { UserManagementView } from './components/UserManagementView';
import { SchoolProfileView } from './components/SchoolProfileView';
import { AuditLogView } from './components/AuditLogView';
import { MasterDataView } from './components/MasterDataView';
import { SuratGeneratorView } from './components/SuratGeneratorView';
import { KartuUjianView } from './components/KartuUjianView';
import { KartuPanitiaPengawasView } from './components/KartuPanitiaPengawasView';
import { SuratIjinMasukUjianView } from './components/SuratIjinMasukUjianView';
import { BukuIndukSiswaView } from './components/BukuIndukSiswaView';
import { BukuIndukRaporView } from './components/BukuIndukRaporView';
import { TempelNomorRuangView } from './components/TempelNomorRuangView';
import { DaftarHadirUjianView } from './components/DaftarHadirUjianView';
import { BeritaAcaraUjianView } from './components/BeritaAcaraUjianView';
import { StrukturOrganisasiView } from './components/StrukturOrganisasiView';
import { KehadiranPegawaiView } from './components/KehadiranPegawaiView';
import { KartuMasterGtkView } from './components/KartuMasterGtkView';
import { DenahRuangView } from './components/DenahRuangView';
import { SkpPegawaiView } from './components/SkpPegawaiView';
import { AdministrasiRapatView } from './components/AdministrasiRapatView';
import { RekamanAnalisaView } from './components/RekamanAnalisaView';
import { PkbGuruView } from './components/PkbGuruView';
import { PelayananSuratAdminView } from './components/PelayananSuratAdminView';
import { PelayananSuratPortalView } from './components/PelayananSuratPortalView';
import { SurveiPelayananAdminView } from './components/SurveiPelayananAdminView';
import { SurveiPelayananPortalView } from './components/SurveiPelayananPortalView';
import { ScannerDokumenView } from './components/ScannerDokumenView';
import { GoogleDriveView } from './components/GoogleDriveView';
import { CutiSkKedinasanView } from './components/CutiSkKedinasanView';
import { KontrakKerjaView } from './components/KontrakKerjaView';
import { DirektoriKepegawaianView } from './components/DirektoriKepegawaianView';
import { PensiunSkppView } from './components/PensiunSkppView';
import { UsulanSatyalancanaView } from './components/UsulanSatyalancanaView';
import { FlyerPiagamView } from './components/FlyerPiagamView';
import { SuketPipView } from './components/SuketPipView';
import { SuratRekomendasiView } from './components/SuratRekomendasiView';
import { SuratPerjanjianView } from './components/SuratPerjanjianView';
import { SiswaKeluarMasukView } from './components/SiswaKeluarMasukView';
import { KartuPelajarView } from './components/KartuPelajarView';
import { PresensiSiswaMonitorView } from './components/PresensiSiswaMonitorView';
import { PresensiSiswaScanPortal } from './components/PresensiSiswaScanPortal';
import { PresensiGtkScanPortal } from './components/PresensiGtkScanPortal';
import { PresensiRealtimeGeoView } from './components/PresensiRealtimeGeoView';
import { getStoredKartuPelajarSettings } from './utils/kartuPelajarBridge';
import { KodeKlasifikasiView } from './components/KodeKlasifikasiView';
import { ProgramKerjaTuView } from './components/ProgramKerjaTuView';
import { KalenderTerpaduView } from './components/KalenderTerpaduView';
import { analyzeEmployeeBup } from './utils/pensiunSkppPresets';
import {
  JadwalPengawasScanPortal,
  resolveScannedProctorFromQuery
} from './components/JadwalPengawasScanPortal';
import { CardFontStudioValue, CardDimensionsStudioValue } from './components/CardDesignLayers';
import { PrintModal, PrintConfig } from './components/PrintModal';
import { UserSwitcherModal } from './components/UserSwitcherModal';
import { WebAddressModal } from './components/WebAddressModal';
import { DevicePairingModal } from './components/DevicePairingPanel';

import { 
  PanelLeftClose, 
  PanelLeftOpen, 
  Printer, 
  Plus, 
  Download, 
  Mail, 
  Sparkles,
  Maximize2,
  Minimize2,
  Globe,
  AlertTriangle,
  RotateCcw,
  Save,
  CheckCircle2,
  X,
  ArrowLeft,
  ArrowRightLeft,
  HardDrive,
  ScanLine,
  ShieldCheck
} from 'lucide-react';

interface ViewErrorBoundaryProps {
  children: React.ReactNode;
  onResetPresensiCache?: () => void;
  onBackToDashboard?: () => void;
}

interface ViewErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

const isChunkLoadMismatchError = (msg: string): boolean =>
  /dynamically imported module|loading chunk|failed to fetch|importing a module script failed/i.test(
    msg
  );

class ViewErrorBoundary extends React.Component<
  ViewErrorBoundaryProps,
  ViewErrorBoundaryState
> {
  constructor(props: ViewErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ViewErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Terjadi kesalahan saat menampilkan halaman.'
    };
  }

  componentDidCatch(error: Error) {
    if (typeof window !== 'undefined' && isChunkLoadMismatchError(error?.message || '')) {
      try {
        const key = 'sip_tu_chunk_autoreload_ts';
        const prevTs = Number(window.sessionStorage.getItem(key) || '0');
        if (!prevTs || Date.now() - prevTs > 15000) {
          window.sessionStorage.setItem(key, String(Date.now()));
          window.location.reload();
        }
      } catch {
        // Ignore sessionStorage restrictions
      }
    }
  }

  render() {
    if (this.state.hasError) {
      const isChunkErr = isChunkLoadMismatchError(this.state.errorMessage);
      return (
        <div className="bg-white rounded-2xl border border-rose-200 shadow-sm p-6 max-w-2xl mx-auto my-8 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Gagal Memuat Tampilan Menu
              </h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                {isChunkErr
                  ? 'Versi aplikasi terbaru telah tersedia di server, sementara peramban masih membuka berkas versi lama. Klik Muat Ulang Aplikasi untuk menyegarkan tampilan terbaru (data Anda tetap aman tersimpan).'
                  : `Terjadi ketidaksesuaian data lokal saat membuka halaman ini (${this.state.errorMessage}). Anda dapat mencoba memuat ulang atau memulihkan cache tampilan di bawah.`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                if (isChunkErr) {
                  window.location.reload();
                } else {
                  this.setState({ hasError: false, errorMessage: '' });
                }
              }}
              className="px-3.5 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isChunkErr ? 'Muat Ulang Aplikasi Sekarang' : 'Coba Muat Ulang'}</span>
            </button>
            {this.props.onResetPresensiCache && (
              <button
                type="button"
                onClick={() => {
                  this.props.onResetPresensiCache?.();
                  if (isChunkErr) {
                    window.location.reload();
                  } else {
                    this.setState({ hasError: false, errorMessage: '' });
                  }
                }}
                className="px-3.5 py-2 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg cursor-pointer"
              >
                Pulihkan Cache Presensi &amp; Muat Ulang
              </button>
            )}
            {this.props.onBackToDashboard && (
              <button
                type="button"
                onClick={() => {
                  this.props.onBackToDashboard?.();
                  this.setState({ hasError: false, errorMessage: '' });
                }}
                className="px-3.5 py-2 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg cursor-pointer"
              >
                Kembali ke Beranda
              </button>
            )}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  // Navigation State
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [pendingDirektoriFolderId, setPendingDirektoriFolderId] = useState<string | null>(null);
  const [isPairingModalOpen, setIsPairingModalOpen] = useState<boolean>(false);
  const [incomingPairingCode, setIncomingPairingCode] = useState<string | null>(null);

  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const pairParam = url.searchParams.get('pair');
      if (pairParam && pairParam.trim()) {
        setIncomingPairingCode(pairParam.trim());
        setIsPairingModalOpen(true);
        url.searchParams.delete('pair');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // ignore invalid URL
    }
  }, []);

  // Sidebar Collapsible Slide State (Default expanded on desktop)
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('sip_tu_sidebar_open_v1');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });

  // Full viewport document focus mode
  const [isFocusMode, setIsFocusMode] = useState<boolean>(false);

  // Closeable Sub-Toolbar state (persisted)
  const [isSubToolbarOpen, setIsSubToolbarOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('sip_tu_subtoolbar_open_v1');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });

  const toggleSubToolbar = () => {
    setIsSubToolbarOpen(prev => {
      const next = !prev;
      try {
        localStorage.setItem('sip_tu_subtoolbar_open_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Core Data States
  const [schoolProfile, setSchoolProfile] = useState<SchoolProfile>(getStoredSchoolProfile);
  const [users, setUsers] = useState<User[]>(getStoredUsers);
  const [currentUser, setCurrentUser] = useState<User>(getStoredCurrentUser);
  const [suratMasukList, setSuratMasukList] = useState<SuratMasuk[]>(getStoredSuratMasuk);
  const [suratKeluarList, setSuratKeluarList] = useState<SuratKeluar[]>(getStoredSuratKeluar);
  const [siswaList, setSiswaList] = useState<Siswa[]>(getStoredSiswa);
  const [guruList, setGuruList] = useState<Guru[]>(getStoredGuru);
  const [tendikList, setTendikList] = useState<Tendik[]>(getStoredTendik);
  const [templates, setTemplates] = useState<TemplateSurat[]>(getStoredTemplates);
  const [kartuUjianSettings, setKartuUjianSettings] = useState<KartuUjianSettings>(getStoredKartuUjianSettings);
  const [panitiaPengawasList, setPanitiaPengawasList] = useState<PanitiaPengawasItem[]>(getStoredPanitiaPengawas);
  const [kartuPanitiaSettings, setKartuPanitiaSettings] = useState<KartuPanitiaSettings>(getStoredKartuPanitiaSettings);
  const [tempelRuangBundle, setTempelRuangBundle] = useState<TempelRuangConfigBundle>(getStoredTempelRuangConfig);
  const [strukturBundle, setStrukturBundle] = useState<StrukturOrganisasiBundle>(getStoredStrukturOrganisasi);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(getStoredAuditLogs);
  const [backupHistory, setBackupHistory] = useState<BackupRecord[]>(getStoredBackupHistory);

  // Pre-selection bridge from Master Data to Letter Generator
  const [letterPreSelection, setLetterPreSelection] = useState<{ type: 'siswa' | 'guru' | 'tendik'; data: Siswa | Guru | Tendik } | null>(null);
  const [selectedKartuGtkId, setSelectedKartuGtkId] = useState<string | null>(null);
  const [prokerTuRequestedSubMenu, setProkerTuRequestedSubMenu] = useState<{
    target: 'struktur_tu' | 'tupoksi_bidang' | 'tupoksi_staf';
    nonce: number;
  } | null>(null);
  const [pendingSkIndividu, setPendingSkIndividu] = useState<SkKeputusanRecord | null>(null);

  // Modals
  const [disposisiSurat, setDisposisiSurat] = useState<SuratMasuk | null>(null);
  const [printConfig, setPrintConfig] = useState<PrintConfig | null>(null);
  const [isSwitchUserOpen, setIsSwitchUserOpen] = useState(false);
  const [switchUserFocusAdmin, setSwitchUserFocusAdmin] = useState(false);
  const [adminRoleToken, setAdminRoleToken] = useState<string | null>(null);
  const [isWebAddressModalOpen, setIsWebAddressModalOpen] = useState(false);
  const [isCollabModalOpen, setIsCollabModalOpen] = useState(false);

  // Email & QR Authentication Gate State (Bearer token kept in React memory only)
  const [authSessionToken, setAuthSessionToken] = useState<string | null>(null);
  const [authAccount, setAuthAccount] = useState<RegisteredEmailAccount | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [isMyQrModalOpen, setIsMyQrModalOpen] = useState<boolean>(false);
  const [myQrPayload, setMyQrPayload] = useState<string | null>(null);
  const [myQrLoading, setMyQrLoading] = useState<boolean>(false);
  const [myQrError, setMyQrError] = useState<string | null>(null);

  const hasEditedStrukturRef = React.useRef(false);
  const hasEditedGtkRef = React.useRef(false);
  const [dbRevision, setDbRevision] = useState(0);
  const [repoStatus, setRepoStatus] = useState<RepositorySyncStatus>(() =>
    repositorySyncEngine.getStatus()
  );
  const [repoScrollTrigger, setRepoScrollTrigger] = useState(0);
  const [isSavingAllRepo, setIsSavingAllRepo] = useState(false);
  const [appBannerMessage, setAppBannerMessage] = useState<{
    text: string;
    isError?: boolean;
  } | null>(null);

  // Refresh helper
  const reloadAllData = () => {
    setDbRevision(v => v + 1);
    setSchoolProfile(getStoredSchoolProfile());
    setUsers(getStoredUsers());
    setCurrentUser(getStoredCurrentUser());
    setSuratMasukList(getStoredSuratMasuk());
    setSuratKeluarList(getStoredSuratKeluar());
    setSiswaList(getStoredSiswa());
    setGuruList(getStoredGuru());
    setTendikList(getStoredTendik());
    setTemplates(getStoredTemplates());
    setKartuUjianSettings(getStoredKartuUjianSettings());
    setPanitiaPengawasList(getStoredPanitiaPengawas());
    setKartuPanitiaSettings(getStoredKartuPanitiaSettings());
    setTempelRuangBundle(getStoredTempelRuangConfig());
    setStrukturBundle(getStoredStrukturOrganisasi());
    setAuditLogs(getStoredAuditLogs());
    setBackupHistory(getStoredBackupHistory());
    void hydrateStoredStrukturOrganisasiAsync().then(hydrated => {
      if (hydrated && !hasEditedStrukturRef.current) {
        setStrukturBundle(hydrated);
      }
    });
    void hydrateStoredGtkAsync().then(hydrated => {
      if (hydrated && !hasEditedGtkRef.current) {
        if (hydrated.guru) setGuruList(hydrated.guru);
        if (hydrated.tendik) setTendikList(hydrated.tendik);
      }
    });
  };

  // Synchronize on load & start 0.25s Repository Auto-Save + Cross-Device Cloud Sync
  useEffect(() => {
    reloadAllData();
    const unsubStatus = repositorySyncEngine.subscribe(setRepoStatus);
    const stopEngine = repositorySyncEngine.start(() => {
      reloadAllData();
    });

    // Auto-restore authenticated session if a verified Firebase user is already signed in
    const unsubAuth = onAuthStateChanged(auth, fbUser => {
      if (!fbUser) {
        setAuthChecking(false);
        return;
      }
      void exchangeFirebaseUserSession(fbUser).then(res => {
        if (res.ok && res.token && res.account) {
          applyAuthenticatedSession(res.token, res.account, 'firebase');
        }
        setAuthChecking(false);
      });
    });

    return () => {
      unsubStatus();
      stopEngine();
      unsubAuth();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep live presence context synchronized with active operator & menu tab
  useEffect(() => {
    repositorySyncEngine.setPresenceContext(currentUser.name, currentUser.role, currentTab);
  }, [currentUser.name, currentUser.role, currentTab]);

  // Save sidebar preference
  const toggleSidebar = () => {
    setIsSidebarOpen(prev => {
      const next = !prev;
      try {
        localStorage.setItem('sip_tu_sidebar_open_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Keyboard shortcut listener for sidebar toggle (Ctrl+B or 'b' when not in inputs)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // If typing in input, textarea, or select, don't trigger shortcut
      const target = e.target as HTMLElement;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName)) {
        return;
      }

      if ((e.ctrlKey && (e.key === 'b' || e.key === 'B')) || e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        toggleSidebar();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Handlers for Surat Masuk
  const handleSaveSuratMasuk = (surat: SuratMasuk, isNew: boolean) => {
    let updatedList: SuratMasuk[];
    if (isNew) {
      updatedList = [surat, ...suratMasukList];
      appendAuditLog('TAMBAH_SURAT_MASUK', `Mendaftarkan surat masuk baru ${surat.nomorAgenda} dari ${surat.pengirim}.`);
    } else {
      updatedList = suratMasukList.map(s => s.id === surat.id ? surat : s);
      appendAuditLog('EDIT_SURAT_MASUK', `Memperbarui data surat masuk ${surat.nomorAgenda}.`);
    }
    saveStoredSuratMasuk(updatedList);
    setSuratMasukList(updatedList);
    setAuditLogs(getStoredAuditLogs());
  };

  const handleDeleteSuratMasuk = (id: string) => {
    const target = suratMasukList.find(s => s.id === id);
    const updatedList = suratMasukList.filter(s => s.id !== id);
    saveStoredSuratMasuk(updatedList);
    setSuratMasukList(updatedList);
    if (target) {
      appendAuditLog('HAPUS_SURAT_MASUK', `Menghapus surat masuk ${target.nomorAgenda} (${target.nomorSurat}).`);
    }
    setAuditLogs(getStoredAuditLogs());
  };

  // Handlers for Surat Keluar
  const handleSaveSuratKeluar = (surat: SuratKeluar, isNew: boolean) => {
    let updatedList: SuratKeluar[];
    if (isNew) {
      updatedList = [surat, ...suratKeluarList];
      appendAuditLog('TAMBAH_SURAT_KELUAR', `Menerbitkan draf surat keluar ${surat.nomorAgenda} tujuan ${surat.tujuan}.`);
    } else {
      updatedList = suratKeluarList.map(s => s.id === surat.id ? surat : s);
      appendAuditLog('EDIT_SURAT_KELUAR', `Memperbarui status/isi surat keluar ${surat.nomorAgenda} (${surat.status}).`);
    }
    saveStoredSuratKeluar(updatedList);
    setSuratKeluarList(updatedList);
    setAuditLogs(getStoredAuditLogs());
  };

  const handleDeleteSuratKeluar = (id: string) => {
    const target = suratKeluarList.find(s => s.id === id);
    const updatedList = suratKeluarList.filter(s => s.id !== id);
    saveStoredSuratKeluar(updatedList);
    setSuratKeluarList(updatedList);
    if (target) {
      appendAuditLog('HAPUS_SURAT_KELUAR', `Menghapus surat keluar ${target.nomorAgenda} (${target.nomorSurat}).`);
    }
    setAuditLogs(getStoredAuditLogs());
  };

  // Disposisi Handler
  const handleSaveDisposisi = (suratId: string, disposisi: Disposisi, newStatus: string) => {
    const updatedList = suratMasukList.map(s => {
      if (s.id === suratId) {
        return {
          ...s,
          status: newStatus as any,
          disposisiList: [disposisi, ...s.disposisiList.filter(d => d.id !== disposisi.id)]
        };
      }
      return s;
    });

    saveStoredSuratMasuk(updatedList);
    setSuratMasukList(updatedList);

    const targetSurat = suratMasukList.find(s => s.id === suratId);
    appendAuditLog('INPUT_DISPOSISI', `Membuat lembar disposisi untuk ${targetSurat?.nomorAgenda} diteruskan kepada ${disposisi.diteruskanKepada.join(', ')}.`);
    setAuditLogs(getStoredAuditLogs());
  };

  // User Switcher & Management
  const handleSwitchUser = (user: User, roleToken?: string | null) => {
    saveStoredCurrentUser(user);
    setCurrentUser(user);
    if (user.role === 'admin_tu') {
      if (roleToken !== undefined) {
        setAdminRoleToken(roleToken);
      }
      // Keep stored admin user record synced if username was set during initial claim
      const matched = users.find(u => u.id === user.id);
      if (matched && matched.username !== user.username) {
        const nextUsers = users.map(u => (u.id === user.id ? { ...u, username: user.username } : u));
        saveStoredUsers(nextUsers);
        setUsers(nextUsers);
      }
    } else {
      setAdminRoleToken(null);
    }
    appendAuditLog('LOGIN_SISTEM', `Beralih sesi login sebagai ${user.name} (${user.jabatan}).`);
    setAuditLogs(getStoredAuditLogs());
  };

  const applyAuthenticatedSession = (
    token: string,
    account: RegisteredEmailAccount,
    method: 'password' | 'firebase' | 'qr'
  ) => {
    setAuthSessionToken(token);
    setAuthAccount(account);
    if (account.role === 'admin_tu') {
      setAdminRoleToken(token);
    } else {
      setAdminRoleToken(null);
    }

    const storedUsers = getStoredUsers();
    const matched = storedUsers.find(
      u => u.email.trim().toLowerCase() === account.email.trim().toLowerCase()
    );
    const resolvedUser: User = matched
      ? {
          ...matched,
          name: account.name || matched.name,
          nip: account.nip || matched.nip,
          jabatan: account.jabatan || matched.jabatan,
          role: account.role,
          email: account.email,
          approvalStatus: account.approvalStatus,
          emailVerified: account.emailVerified,
          auditScore: account.audit?.score,
          auditRisk: account.audit?.riskLevel
        }
      : {
          id: account.id,
          username: account.email.split('@')[0] || account.id,
          name: account.name,
          nip: account.nip,
          role: account.role,
          jabatan: account.jabatan,
          email: account.email,
          isActive: true,
          pin: '',
          approvalStatus: account.approvalStatus,
          emailVerified: account.emailVerified,
          auditScore: account.audit?.score,
          auditRisk: account.audit?.riskLevel
        };

    saveStoredCurrentUser(resolvedUser);
    setCurrentUser(resolvedUser);
    const methodLabel = method === 'qr' ? 'Kode QR Masuk' : method === 'firebase' ? 'Google/Firebase' : 'Email & Sandi';
    appendAuditLog('LOGIN_SISTEM', `Masuk aplikasi via ${methodLabel} sebagai ${resolvedUser.name} (${account.email}).`);
    setAuditLogs(getStoredAuditLogs());
  };

  const handleLogoutApp = async () => {
    setAuthSessionToken(null);
    setAuthAccount(null);
    setAdminRoleToken(null);
    setMyQrPayload(null);
    setIsMyQrModalOpen(false);
    try {
      await signOutGoogleAccount();
    } catch {
      // best effort
    }
  };

  const handleIssueMyQr = async () => {
    if (!authSessionToken) return;
    setMyQrLoading(true);
    setMyQrError(null);
    const res = await issueMyQrLoginPass(authSessionToken);
    setMyQrLoading(false);
    if (res.ok && res.qrLoginPayload && res.account) {
      setMyQrPayload(res.qrLoginPayload);
      setAuthAccount(res.account);
      appendAuditLog('TERBIT_QR_PRIBADI', `Membuat ulang Kode QR Masuk pribadi untuk ${res.account.email}.`);
      setAuditLogs(getStoredAuditLogs());
    } else {
      setMyQrError(res.message || 'Gagal menerbitkan Kode QR.');
    }
  };

  const handleRevokeMyQr = async () => {
    if (!authSessionToken) return;
    setMyQrLoading(true);
    setMyQrError(null);
    const res = await revokeMyQrLoginPass(authSessionToken);
    setMyQrLoading(false);
    if (res.ok && res.account) {
      setMyQrPayload(null);
      setAuthAccount(res.account);
      appendAuditLog('CABUT_QR_PRIBADI', `Mencabut Kode QR Masuk pribadi untuk ${res.account.email}.`);
      setAuditLogs(getStoredAuditLogs());
    } else {
      setMyQrError(res.message || 'Gagal mencabut Kode QR.');
    }
  };

  const handleSaveUser = (user: User, isNew: boolean) => {
    let updatedUsers: User[];
    if (isNew) {
      updatedUsers = [...users, user];
      appendAuditLog('TAMBAH_PENGGUNA', `Menambahkan akun baru ${user.username} (${user.name}) peran ${user.role}.`);
    } else {
      updatedUsers = users.map(u => u.id === user.id ? user : u);
      appendAuditLog('EDIT_PENGGUNA', `Memperbarui akun ${user.username} (${user.name}).`);
    }
    saveStoredUsers(updatedUsers);
    setUsers(updatedUsers);
    if (currentUser.id === user.id) {
      saveStoredCurrentUser(user);
      setCurrentUser(user);
    }
    setAuditLogs(getStoredAuditLogs());
  };

  // School Profile Update
  const handleSaveSchoolProfile = (profile: SchoolProfile) => {
    saveStoredSchoolProfile(profile);
    setSchoolProfile(profile);
    appendAuditLog('KONFIGURASI_PROFIL', `Memperbarui konfigurasi instansi & kop surat ${profile.namaSekolah}.`);
    setAuditLogs(getStoredAuditLogs());
  };

  // Master Data & Templates Handlers
  const handleUpdateSiswa = (list: Siswa[]) => {
    const normalized = list.map(s => ({ ...s, nama: normalizeMasterPersonNameUpper(s.nama) }));
    saveStoredSiswa(normalized);
    setSiswaList(normalized);
  };

  const handleUpdateGuru = (list: Guru[]) => {
    hasEditedGtkRef.current = true;
    const normalized = list.map(g => ({ ...g, nama: normalizeMasterPersonNameUpper(g.nama) }));
    saveStoredGuru(normalized);
    setGuruList(normalized);
  };

  const handleUpdateTendik = (list: Tendik[]) => {
    hasEditedGtkRef.current = true;
    const normalized = list.map(t => ({ ...t, nama: normalizeMasterPersonNameUpper(t.nama) }));
    saveStoredTendik(normalized);
    setTendikList(normalized);
  };

  const handleUpdateTemplates = (list: TemplateSurat[]) => {
    saveStoredTemplates(list);
    setTemplates(list);
  };

  const handleUpdateKartuUjianSettings = (settings: KartuUjianSettings) => {
    saveStoredKartuUjianSettings(settings);
    setKartuUjianSettings(settings);
  };

  const handleUpdatePanitiaPengawas = (list: PanitiaPengawasItem[]) => {
    saveStoredPanitiaPengawas(list);
    setPanitiaPengawasList(list);
  };

  const handleUpdateKartuPanitiaSettings = (settings: KartuPanitiaSettings) => {
    saveStoredKartuPanitiaSettings(settings);
    setKartuPanitiaSettings(settings);
  };

  const handleUpdateTempelRuangBundle = (nextBundle: TempelRuangConfigBundle) => {
    saveStoredTempelRuangConfig(nextBundle);
    setTempelRuangBundle(nextBundle);
  };

  const handleUpdateStrukturBundle = (nextBundle: StrukturOrganisasiBundle) => {
    hasEditedStrukturRef.current = true;
    setStrukturBundle(nextBundle);
    saveStoredStrukturOrganisasi(nextBundle);
  };

  const handleSyncCardTypographyToAll = (typo: CardFontStudioValue) => {
    const sharedPatch = {
      desainFont: typo.headingFont,
      desainFontBody: typo.bodyFont,
      desainFontScale: typo.fontScale ?? 100,
      desainFontWeight: typo.fontWeight || 'tebal',
      desainLetterSpacing: typo.letterSpacing || 'standar',
      desainJudulKapital: typo.uppercaseTitle !== false
    };
    const nextUjian: KartuUjianSettings = {
      ...kartuUjianSettings,
      ...sharedPatch
    };
    const nextPanitia: KartuPanitiaSettings = {
      ...kartuPanitiaSettings,
      ...sharedPatch,
      desainFontPanitia: typo.panitiaFont,
      desainFontPengawas: typo.pengawasFont
    };
    saveStoredKartuUjianSettings(nextUjian);
    setKartuUjianSettings(nextUjian);
    saveStoredKartuPanitiaSettings(nextPanitia);
    setKartuPanitiaSettings(nextPanitia);
    appendAuditLog(
      'SINKRON_FONT_KARTU',
      `Menyeragamkan pengaturan tipografi (${typo.headingFont || 'default'}, skala ${sharedPatch.desainFontScale}%) ke Kartu Panitia, Pengawas, dan Peserta.`
    );
  };

  const handleSyncCardDimensionsToAll = (dims: CardDimensionsStudioValue) => {
    const siswaWidthMm = dims.sharedWidthMm ?? dims.panitiaWidthMm ?? dims.pengawasWidthMm;
    const siswaHeightMm = dims.sharedHeightMm ?? dims.panitiaHeightMm ?? dims.pengawasHeightMm;
    const nextUjian: KartuUjianSettings = {
      ...kartuUjianSettings,
      lebarKartuMm: siswaWidthMm,
      tinggiKartuMm: siswaHeightMm
    };
    const nextPanitia: KartuPanitiaSettings = {
      ...kartuPanitiaSettings,
      lebarKartuMm: siswaWidthMm,
      tinggiKartuMm: siswaHeightMm,
      lebarKartuPanitiaMm: dims.panitiaWidthMm,
      tinggiKartuPanitiaMm: dims.panitiaHeightMm,
      lebarKartuPengawasMm: dims.pengawasWidthMm,
      tinggiKartuPengawasMm: dims.pengawasHeightMm
    };
    saveStoredKartuUjianSettings(nextUjian);
    setKartuUjianSettings(nextUjian);
    saveStoredKartuPanitiaSettings(nextPanitia);
    setKartuPanitiaSettings(nextPanitia);
    appendAuditLog(
      'SINKRON_UKURAN_KARTU',
      `Menyeragamkan dimensi kartu (${siswaWidthMm ? `${siswaWidthMm}×${siswaHeightMm || '-'} mm` : 'Otomatis Grid'}) ke Kartu Panitia, Pengawas, dan Peserta.`
    );
    setAuditLogs(getStoredAuditLogs());
  };

  const handleSelectForLetter = (target: { type: 'siswa' | 'guru' | 'tendik'; data: Siswa | Guru | Tendik }) => {
    setLetterPreSelection(target);
    setCurrentTab('template-ai');
  };

  // Direct Email Backup Trigger (inline status banner instead of window.alert)
  const handleQuickEmailBackup = async () => {
    const targetEmail = schoolProfile.emailBackupDefault || 'smanixsurabaya@gmail.com';
    const res = await sendBackupToEmail(targetEmail, 'Pencadangan cepat dari bilah menu utama');
    if (res.success) {
      setAppBannerMessage({
        text: `Cadangan database berhasil dikirimkan ke surel: ${targetEmail}`,
        isError: false
      });
      reloadAllData();
    }
  };

  // Menu "Simpan Data Keseluruhan" -> simpan langsung & buka Repositori Penyimpanan Data
  const handleSaveAllToRepositoryAndOpenRepo = async () => {
    setIsSavingAllRepo(true);
    try {
      const res = await repositorySyncEngine.saveAllToRepositoryNow();
      setCurrentTab('backup-restore');
      setRepoScrollTrigger(v => v + 1);
      setAppBannerMessage({
        text: res.backupUpdated
          ? `Simpan Data Keseluruhan selesai (${res.totalRecords} entri) di repositori internal.`
          : `Data repositori sudah tersimpan sepenuhnya (${res.totalRecords} entri, tanpa duplikasi backup).`,
        isError: false
      });
    } catch (err: any) {
      setCurrentTab('backup-restore');
      setRepoScrollTrigger(v => v + 1);
      setAppBannerMessage({
        text: err?.message || 'Gagal menyimpan keseluruhan data ke repositori.',
        isError: true
      });
    } finally {
      setIsSavingAllRepo(false);
    }
  };

  const handleSignInGoogle = async () => {
    try {
      await repositorySyncEngine.signInGoogle();
      setAppBannerMessage({
        text: 'Berhasil masuk akun Google. Seluruh data repositori tersinkronisasi aman antar perangkat PC & HP.',
        isError: false
      });
    } catch (err: any) {
      setAppBannerMessage({
        text: err?.message || 'Login Google dibatalkan atau gagal.',
        isError: true
      });
    }
  };

  const handleSignOutGoogle = async () => {
    try {
      await repositorySyncEngine.signOutGoogle();
      setAppBannerMessage({
        text: 'Berhasil keluar dari sinkronisasi akun Google.',
        isError: false
      });
    } catch (err: any) {
      setAppBannerMessage({
        text: err?.message || 'Gagal keluar dari akun Google.',
        isError: true
      });
    }
  };

  const handleClearAllDataToZero = async () => {
    const res = await repositorySyncEngine.clearAllDataToZeroEverywhere();
    reloadAllData();
    return res;
  };

  // Pending counts for sidebar (including live BUP <= 12 bulan / sudah BUP alert)
  const pensiunBupAlert = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    let n = 0;
    guruList.forEach(g => {
      if (g.statusAktif && g.statusAktif !== 'Aktif') return;
      const a = analyzeEmployeeBup(g, 'guru', todayIso);
      if (a.urgensi === 'sudah_bup' || a.urgensi === 'kritis_12') n++;
    });
    tendikList.forEach(t => {
      if (t.statusAktif && t.statusAktif !== 'Aktif') return;
      const a = analyzeEmployeeBup(t, 'tendik', todayIso);
      if (a.urgensi === 'sudah_bup' || a.urgensi === 'kritis_12') n++;
    });
    return n;
  }, [guruList, tendikList]);

  const counts = {
    suratMasuk: suratMasukList.length,
    suratKeluar: suratKeluarList.length,
    disposisiPending: suratMasukList.filter(s => s.status === 'Baru' || s.status === 'Menunggu Disposisi').length,
    reviewPending: suratKeluarList.filter(s => s.status === 'Draf' || s.status === 'Review KTU').length,
    pensiunBupAlert
  };

  // Handle Letter Selection from Global Search
  const handleSelectLetterFromSearch = (
    type: 'masuk' | 'keluar',
    surat: SuratMasuk | SuratKeluar,
    action: 'view' | 'disposisi' | 'print' = 'view'
  ) => {
    if (type === 'masuk') {
      setCurrentTab('surat-masuk');
      if (action === 'disposisi') {
        setDisposisiSurat(surat as SuratMasuk);
      } else if (action === 'print') {
        setPrintConfig({ type: 'lembar-disposisi', surat: surat as SuratMasuk });
      }
    } else {
      setCurrentTab('surat-keluar');
      if (action === 'print') {
        setPrintConfig({ type: 'surat-resmi', surat: surat as SuratKeluar });
      }
    }
  };

  const scannedProctorMatch =
    typeof window !== 'undefined' && window.location.search.includes('jadwal-pengawas')
      ? resolveScannedProctorFromQuery(
          panitiaPengawasList,
          kartuPanitiaSettings.jadwalPengawasSlots || [],
          window.location.search
        )
      : { proctor: null, allProctors: [] };

  const [activeScannedProctor, setActiveScannedProctor] = useState<PanitiaPengawasItem | null>(
    null
  );

  if (scannedProctorMatch.proctor) {
    const displayedProctor = activeScannedProctor || scannedProctorMatch.proctor;
    return (
      <JadwalPengawasScanPortal
        proctor={displayedProctor}
        allProctors={scannedProctorMatch.allProctors}
        slots={kartuPanitiaSettings.jadwalPengawasSlots || []}
        profile={schoolProfile}
        settings={kartuPanitiaSettings}
        isStandalone
        onSelectProctor={item => {
          setActiveScannedProctor(item);
          if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.set('no', item.nomorTugas);
            url.searchParams.set('nama', item.nama);
            url.searchParams.delete('s');
            window.history.replaceState({}, '', url.toString());
          }
        }}
      />
    );
  }

  const standalonePortalInfo =
    typeof window !== 'undefined'
      ? (() => {
          const p = new URLSearchParams(window.location.search);
          const ps = p.get('ps');
          if (ps) {
            return {
              type: 'presensi-siswa' as const,
              id: p.get('id') || '',
              nisn: p.get('nisn') || '',
              kode: ps
            };
          }
          const pg = p.get('pg');
          if (pg) {
            return {
              type: 'presensi-gtk' as const,
              id: p.get('id') || '',
              nip: p.get('nip') || '',
              kode: pg
            };
          }
          const portal = (p.get('portal') || '').toLowerCase();
          if (portal === 'presensi-siswa') {
            return {
              type: 'presensi-siswa' as const,
              id: p.get('id') || '',
              nisn: p.get('nisn') || '',
              kode: p.get('kode') || ''
            };
          }
          if (portal === 'presensi-gtk') {
            return {
              type: 'presensi-gtk' as const,
              id: p.get('id') || '',
              nip: p.get('nip') || '',
              kode: p.get('kode') || ''
            };
          }
          if (portal === 'layanan-surat' || portal === 'pelayanan-surat') {
            return {
              type: 'layanan-surat' as const,
              tiket: p.get('tiket') || p.get('kode') || '',
              pin: p.get('pin') || ''
            };
          }
          if (portal === 'survei-tu' || portal === 'survei') {
            return {
              type: 'survei-tu' as const,
              tiket: p.get('tiket') || p.get('kode') || ''
            };
          }
          if (portal === 'scanner' || portal === 'scanner-hd' || portal === 'scanner-dokumen-hd') {
            return {
              type: 'scanner' as const
            };
          }
          return null;
        })()
      : null;

  if (standalonePortalInfo?.type === 'presensi-siswa') {
    return (
      <PresensiSiswaScanPortal
        profile={schoolProfile}
        siswaList={siswaList}
        settings={getStoredKartuPelajarSettings()}
        isStandalone
        initialSiswaParam={{
          id: standalonePortalInfo.id,
          nisn: standalonePortalInfo.nisn,
          kode: standalonePortalInfo.kode
        }}
        onBackToApp={() => {
          if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.search = '';
            window.history.replaceState({}, '', url.toString());
            window.location.reload();
          }
        }}
      />
    );
  }

  if (standalonePortalInfo?.type === 'presensi-gtk') {
    return (
      <PresensiGtkScanPortal
        profile={schoolProfile}
        guruList={guruList}
        tendikList={tendikList}
        settings={getStoredKartuPelajarSettings()}
        isStandalone
        initialParam={{
          id: standalonePortalInfo.id,
          nip: standalonePortalInfo.nip,
          kode: standalonePortalInfo.kode
        }}
        onBackToApp={() => {
          if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.search = '';
            window.history.replaceState({}, '', url.toString());
            window.location.reload();
          }
        }}
      />
    );
  }

  if (standalonePortalInfo?.type === 'layanan-surat') {
    return (
      <PelayananSuratPortalView
        profile={schoolProfile}
        isStandalone
        initialTicketCode={standalonePortalInfo.tiket}
        initialPin={standalonePortalInfo.pin}
        onBackToApp={() => {
          if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.search = '';
            window.history.replaceState({}, '', url.toString());
            window.location.reload();
          }
        }}
      />
    );
  }

  if (standalonePortalInfo?.type === 'survei-tu') {
    return (
      <SurveiPelayananPortalView
        profile={schoolProfile}
        isStandalone
        initialTicketCode={standalonePortalInfo.tiket}
        onBackToApp={() => {
          if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.search = '';
            window.history.replaceState({}, '', url.toString());
            window.location.reload();
          }
        }}
      />
    );
  }

  if (standalonePortalInfo?.type === 'scanner') {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col">
        <div className="no-print print:hidden bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between gap-3 border-b border-slate-800 sticky top-0 z-30">
          <div className="flex items-center gap-2.5 min-w-0">
            <ScanLine className="w-4 h-4 text-cyan-400 shrink-0" />
            <span className="text-xs sm:text-sm font-bold truncate">
              Scanner Dokumen HD (AI) · {schoolProfile.namaSekolah || 'SMAN 9 Surabaya'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                const url = new URL(window.location.href);
                url.search = '';
                window.history.replaceState({}, '', url.toString());
                window.location.reload();
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Aplikasi</span>
          </button>
        </div>
        <main className="flex-1 p-3 sm:p-5 max-w-[1600px] w-full mx-auto">
          <ScannerDokumenView profile={schoolProfile} />
        </main>
      </div>
    );
  }

  const isStandaloneIjinUjian =
    typeof window !== 'undefined' &&
    (() => {
      const p = new URLSearchParams(window.location.search);
      const v = (p.get('view') || p.get('tab') || '').toLowerCase();
      return v === 'izin-ujian' || v === 'ijin-ujian';
    })();

  if (isStandaloneIjinUjian) {
    return (
      <SuratIjinMasukUjianView
        profile={schoolProfile}
        currentUser={currentUser}
        siswaList={siswaList}
        settings={kartuUjianSettings}
        panitiaPengawasList={panitiaPengawasList}
        onUpdateSiswa={handleUpdateSiswa}
        isStandalone
      />
    );
  }

  const isStandaloneStrukturOrg =
    typeof window !== 'undefined' &&
    (() => {
      const p = new URLSearchParams(window.location.search);
      const v = (p.get('view') || p.get('tab') || '').toLowerCase();
      return v === 'struktur-organisasi' || v === 'struktur';
    })();

  const defaultTtdKsUrl = schoolProfile.ttdKsUrl || kartuUjianSettings.ttdKsUrl;
  const defaultStempelUrl = schoolProfile.stempelUrl || kartuUjianSettings.stempelUrl;

  if (isStandaloneStrukturOrg) {
    return (
      <div className="min-h-screen bg-slate-100 p-3 sm:p-6 print:bg-white print:p-0">
        <div className="max-w-7xl mx-auto print:max-w-none print:w-full">
          <StrukturOrganisasiView
            profile={schoolProfile}
            currentUser={currentUser}
            guruList={guruList}
            tendikList={tendikList}
            bundle={strukturBundle}
            fallbackTtdKsUrl={defaultTtdKsUrl}
            fallbackStempelUrl={defaultStempelUrl}
            isStandalone
            onUpdateBundle={handleUpdateStrukturBundle}
          />
        </div>
      </div>
    );
  }

  // Email & QR Login Gate (only for main workspace — standalone public scan portals above remain accessible)
  if (authChecking) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-sky-950 to-slate-900 flex items-center justify-center p-6 text-white">
        <div className="text-center space-y-2.5">
          <div className="w-10 h-10 border-4 border-amber-400/30 border-t-amber-400 rounded-full animate-spin mx-auto" />
          <div className="text-xs font-semibold text-slate-200">
            Memeriksa sesi autentikasi {schoolProfile.namaSekolah || 'SMAN 9 Surabaya'}...
          </div>
        </div>
      </div>
    );
  }

  if (!authAccount || !authSessionToken) {
    return (
      <EmailAuthGate
        schoolName={schoolProfile.namaSekolah || 'SMA Negeri 9 Surabaya'}
        logoUrl={schoolProfile.logoUrl}
        onAuthenticated={applyAuthenticatedSession}
      />
    );
  }

  return (
    <div className="h-screen overflow-hidden bg-gradient-to-br from-sky-100/80 via-cyan-50/70 to-amber-50/60 flex flex-col text-slate-800 font-sans print:bg-white print:bg-none print:h-auto print:min-h-0 print:overflow-visible">
      {/* Top Header Bar */}
      {!isFocusMode && (
        <Header
          currentTab={currentTab}
          onNavigate={setCurrentTab}
          currentUser={currentUser}
          onOpenSwitchUser={() => {
            setSwitchUserFocusAdmin(false);
            setIsSwitchUserOpen(true);
          }}
          onQuickAdd={() => setCurrentTab('surat-masuk')}
          profile={schoolProfile}
          isSidebarOpen={isSidebarOpen}
          onToggleSidebar={toggleSidebar}
          suratMasukList={suratMasukList}
          suratKeluarList={suratKeluarList}
          onSelectLetter={handleSelectLetterFromSearch}
          repoStatus={repoStatus}
          onSignInGoogle={() => void handleSignInGoogle()}
          onSignOutGoogle={() => void handleSignOutGoogle()}
          onOpenRepository={() => {
            setCurrentTab('backup-restore');
            setRepoScrollTrigger(v => v + 1);
          }}
          onOpenCollaboration={() => setIsCollabModalOpen(true)}
          isSubToolbarOpen={isSubToolbarOpen}
          onToggleSubToolbar={toggleSubToolbar}
          onOpenMyQrPass={() => {
            setMyQrError(null);
            setIsMyQrModalOpen(true);
          }}
          onLogoutApp={() => void handleLogoutApp()}
        />
      )}

      {/* Dynamic Sub-Toolbar Strip */}
      {!isFocusMode && isSubToolbarOpen && (
      <div className="no-print print:hidden glass-toolbar px-4 md:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs select-none sticky top-0 md:static z-20">
        {/* Left: Dynamic Sliding Toggle & Breadcrumb */}
        <div className="flex items-center gap-3">
          <button
            onClick={toggleSidebar}
            title={isSidebarOpen ? 'Sembunyikan menu samping' : 'Buka menu samping'}
            className="flex items-center gap-2 px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-300 transition-all active:scale-95"
          >
            {isSidebarOpen ? (
              <>
                <PanelLeftClose className="w-3.5 h-3.5 text-blue-600" />
                <span>Geser Tutup Samping</span>
              </>
            ) : (
              <>
                <PanelLeftOpen className="w-3.5 h-3.5 text-amber-600" />
                <span className="font-semibold text-blue-900">Buka Menu Samping</span>
              </>
            )}
            <span className="text-[10px] font-mono text-slate-500 bg-white px-1 py-0.2 rounded border border-slate-200">
              B
            </span>
          </button>

          {/* Breadcrumb Indicator */}
          <div className="hidden sm:flex items-center gap-1.5 text-slate-500 text-xs">
            <span>SMAN 9 Surabaya</span>
            <span>/</span>
            <span className="font-semibold text-slate-900 capitalize">
              {currentTab.replace('-', ' ')}
            </span>
          </div>
        </div>

        {/* Right: Dynamic Contextual Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Dynamic Action depending on active tab */}
          {currentTab === 'surat-masuk' && (
            <button
              onClick={() => exportToCSV('masuk')}
              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-md flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>Ekspor CSV</span>
            </button>
          )}

          {currentTab === 'surat-keluar' && (
            <button
              onClick={() => exportToCSV('keluar')}
              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-md flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-amber-600" />
              <span>Ekspor CSV</span>
            </button>
          )}

          {/* Quick Scanner Dokumen HD (AI) Trigger */}
          <button
            type="button"
            onClick={() => setCurrentTab('scanner-dokumen-hd')}
            className={`px-2.5 py-1 text-xs font-bold rounded-md flex items-center gap-1.5 border transition-colors cursor-pointer ${
              currentTab === 'scanner-dokumen-hd'
                ? 'bg-cyan-700 text-white border-cyan-700 shadow-xs'
                : 'bg-cyan-50 text-cyan-900 border-cyan-300 hover:bg-cyan-100'
            }`}
            title="Buka Scanner Dokumen HD (AI) — Export PDF & Word (.DOC)"
          >
            <ScanLine className={`w-3.5 h-3.5 ${currentTab === 'scanner-dokumen-hd' ? 'text-amber-300' : 'text-cyan-700'}`} />
            <span>Scanner HD</span>
          </button>

          {/* Quick Google Drive Trigger */}
          <button
            type="button"
            onClick={() => setCurrentTab('google-drive')}
            className={`px-2.5 py-1 text-xs font-bold rounded-md flex items-center gap-1.5 border transition-colors cursor-pointer ${
              currentTab === 'google-drive'
                ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                : 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100'
            }`}
            title="Buka Google Drive Cloud — Berkas, Folder & Cadangan Sekolah"
          >
            <HardDrive className={`w-3.5 h-3.5 ${currentTab === 'google-drive' ? 'text-amber-300' : 'text-emerald-700'}`} />
            <span>Google Drive</span>
          </button>

          {/* Quick Print Center Trigger */}
          <button
            onClick={() => setPrintConfig({ type: 'rekapitulasi', periodText: 'Bulan Berjalan 2026' })}
            className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-300 rounded-md flex items-center gap-1.5 transition-colors"
            title="Cetak Cepat Dokumen Rekapitulasi"
          >
            <Printer className="w-3.5 h-3.5 text-blue-600" />
            <span className="hidden sm:inline">Cetak Rekap</span>
          </button>

          {/* Menu Cepat Simpan Data Keseluruhan -> Repositori Penyimpanan Data */}
          <button
            type="button"
            onClick={handleSaveAllToRepositoryAndOpenRepo}
            disabled={isSavingAllRepo}
            className="px-2.5 py-1 text-xs font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-md flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
            title="Simpan seluruh data sekarang (auto-save 0,25 detik) dan buka Repositori Penyimpanan Data"
          >
            <Save className="w-3.5 h-3.5 text-emerald-700" />
            <span>Simpan Data Keseluruhan</span>
            <span className="hidden lg:inline font-mono text-[10px] text-emerald-700 tabular-nums">
              {repoStatus.isClearedZero
                ? '0 Data'
                : `${repoStatus.totalOperationalRecords} · 0,25 dtk`}
            </span>
          </button>

          {/* Kode Penyandingan HP <-> Laptop / Komputer */}
          <button
            type="button"
            onClick={() => setIsPairingModalOpen(true)}
            className="px-2.5 py-1 text-xs font-bold text-slate-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-md flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
            title="Kode Penyandingan untuk transfer data antar HP dan Laptop / Komputer"
          >
            <ArrowRightLeft className="w-3.5 h-3.5 text-amber-700" />
            <span>Kode Penyandingan</span>
          </button>

          {/* Web Address Button */}
          <button
            onClick={() => setIsWebAddressModalOpen(true)}
            className="px-2.5 py-1 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
            title="Lihat & Salin Alamat Web Aplikasi & Portal SMAN 9 Surabaya"
          >
            <Globe className="w-3.5 h-3.5 text-blue-600" />
            <span>Alamat Web</span>
          </button>

          {/* Quick Email Backup Button */}
          <button
            onClick={handleQuickEmailBackup}
            className="px-2.5 py-1 text-xs font-medium text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-md flex items-center gap-1.5 transition-colors"
            title="Kirim Snapshot Database ke surel smanixsurabaya@gmail.com"
          >
            <Mail className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Backup Email TU</span>
          </button>

          {/* Dynamic Focus Mode Toggle */}
          <button
            onClick={() => setIsFocusMode(!isFocusMode)}
            className={`p-1.5 rounded-md border transition-colors ${
              isFocusMode 
                ? 'bg-amber-100 text-amber-900 border-amber-300' 
                : 'text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-50 border-slate-300'
            }`}
            title={isFocusMode ? 'Keluar Mode Fokus' : 'Mode Layar Penuh Fokus Dokumen'}
          >
            {isFocusMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          {/* Close Sub-Toolbar Mode */}
          <button
            type="button"
            onClick={toggleSubToolbar}
            className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-rose-700 bg-white hover:bg-rose-50 border border-slate-300 hover:border-rose-300 rounded-md flex items-center gap-1 transition-colors cursor-pointer"
            title="Tutup bilah toolbar atas"
            aria-label="Tutup toolbar"
          >
            <X className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Tutup Toolbar</span>
          </button>
        </div>
      </div>
      )}

      {/* Main Container */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative print:block print:overflow-visible">
        {/* Sidebar with slide toggle */}
        {!isFocusMode && (
          <Sidebar
            currentTab={currentTab}
            onNavigate={tab => {
              if (tab === 'program-kerja-tu-struktur') {
                setCurrentTab('program-kerja-tu');
                setProkerTuRequestedSubMenu({ target: 'struktur_tu', nonce: Date.now() });
                return;
              }
              if (tab === 'program-kerja-tu-tupoksi') {
                setCurrentTab('program-kerja-tu');
                setProkerTuRequestedSubMenu({ target: 'tupoksi_staf', nonce: Date.now() });
                return;
              }
              if (tab === 'program-kerja-tu') {
                setProkerTuRequestedSubMenu(null);
              }
              setCurrentTab(tab);
            }}
            userRole={currentUser.role}
            isOpen={isSidebarOpen}
            onToggle={toggleSidebar}
            counts={counts}
            onSaveAllAndOpenRepository={() => void handleSaveAllToRepositoryAndOpenRepo()}
            repoStatus={repoStatus}
            prokerTuSubActiveTarget={
              currentTab === 'program-kerja-tu' &&
              (prokerTuRequestedSubMenu?.target === 'struktur_tu' ||
                prokerTuRequestedSubMenu?.target === 'tupoksi_staf')
                ? prokerTuRequestedSubMenu.target
                : null
            }
          />
        )}

        {/* Watermark Gedung SMA Negeri 9 Surabaya (Full-Screen Architectural Backdrop) */}
        <div
          aria-hidden="true"
          className="campus-watermark-layer no-print print:hidden pointer-events-none select-none absolute inset-0 z-0 overflow-hidden"
        >
          <img
            src={gedungSman9Watermark}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="campus-watermark-img w-full h-full object-cover object-center opacity-[0.22]"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-sky-50/58 via-white/25 to-amber-50/48" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgba(224,242,254,0.68)_100%)]" />
        </div>

        {/* Content Area */}
        <main className="relative z-10 flex-1 min-h-0 overflow-y-auto main-scroll p-4 md:p-6 lg:p-8 pb-24 transition-all duration-300 print:overflow-visible print:p-0 print:bg-white">
          <div className="max-w-7xl mx-auto perspective-stage print:max-w-none print:w-full print:m-0">
            {appBannerMessage && (
              <div
                className={`no-print print:hidden mb-4 p-3 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                  appBannerMessage.isError
                    ? 'bg-rose-50 border-rose-200 text-rose-900'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}
              >
                <div className="flex items-center gap-2">
                  {appBannerMessage.isError ? (
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  )}
                  <span className="font-medium">{appBannerMessage.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setAppBannerMessage(null)}
                  className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <ViewErrorBoundary
              key={currentTab}
              onBackToDashboard={() => setCurrentTab('dashboard')}
              onResetPresensiCache={() => {
                clearAllCorruptOrCachedPresensiData();
                void clearPresensiActiveIdbState();
                void cleanupLegacyAndCorruptPresensiIdb();
              }}
            >
            {/* View 1: Dashboard Overview */}
            {currentTab === 'dashboard' && (
              <DashboardOverview
                suratMasuk={suratMasukList}
                suratKeluar={suratKeluarList}
                currentUser={currentUser}
                schoolProfile={schoolProfile}
                onNavigate={setCurrentTab}
                onOpenInputMasuk={() => setCurrentTab('surat-masuk')}
                onOpenInputKeluar={() => setCurrentTab('surat-keluar')}
                onTriggerEmailBackup={handleQuickEmailBackup}
                onOpenPrintDisposisi={(surat) => setPrintConfig({ type: 'lembar-disposisi', surat })}
              />
            )}

            {/* View 2: Surat Masuk & Disposisi */}
            {currentTab === 'surat-masuk' && (
              <SuratMasukView
                suratList={suratMasukList}
                currentUser={currentUser}
                onSaveSurat={handleSaveSuratMasuk}
                onDeleteSurat={handleDeleteSuratMasuk}
                onOpenDisposisiModal={setDisposisiSurat}
                onPrintLembarDisposisi={(surat) => setPrintConfig({ type: 'lembar-disposisi', surat })}
                onExportCSV={() => exportToCSV('masuk')}
              />
            )}

            {/* View 3: Surat Keluar & Pengesahan */}
            {currentTab === 'surat-keluar' && (
              <SuratKeluarView
                suratList={suratKeluarList}
                currentUser={currentUser}
                schoolProfile={schoolProfile}
                onSaveSurat={handleSaveSuratKeluar}
                onDeleteSurat={handleDeleteSuratKeluar}
                onPrintSuratKeluar={(surat) => setPrintConfig({ type: 'surat-resmi', surat })}
                onExportCSV={() => exportToCSV('keluar')}
              />
            )}

            {/* View: Template & Generator Surat AI */}
            {currentTab === 'template-ai' && (
              <SuratGeneratorView
                profile={schoolProfile}
                currentUser={currentUser}
                siswaList={siswaList}
                guruList={guruList}
                tendikList={tendikList}
                templates={templates}
                onSaveTemplate={handleUpdateTemplates}
                onSaveToSuratKeluar={(surat) => handleSaveSuratKeluar(surat, true)}
                onOpenPrint={(surat) => setPrintConfig({ type: 'surat-resmi', surat })}
                initialSelection={letterPreSelection}
              />
            )}

            {/* View: Database Induk Siswa, Guru & Tendik */}
            {currentTab === 'master-data' && (
              <MasterDataView
                siswaList={siswaList}
                guruList={guruList}
                tendikList={tendikList}
                currentUser={currentUser}
                onUpdateSiswa={handleUpdateSiswa}
                onUpdateGuru={handleUpdateGuru}
                onUpdateTendik={handleUpdateTendik}
                onSelectForLetter={handleSelectForLetter}
                onOpenProfileCard={(gtkId) => {
                  setSelectedKartuGtkId(gtkId);
                  setCurrentTab('kartu-gtk');
                }}
              />
            )}

            {/* View: Kartu Master Data & Profil Guru dan Tendik */}
            {currentTab === 'kartu-gtk' && (
              <KartuMasterGtkView
                profile={schoolProfile}
                currentUser={currentUser}
                guruList={guruList}
                tendikList={tendikList}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
                initialSelectedGtkId={selectedKartuGtkId}
                onUpdateGuru={handleUpdateGuru}
                onUpdateTendik={handleUpdateTendik}
                onSelectForLetter={handleSelectForLetter}
              />
            )}

            {/* View: Struktur Organisasi Sekolah & Aturan Urutan */}
            {currentTab === 'struktur-organisasi' && (
              <StrukturOrganisasiView
                profile={schoolProfile}
                currentUser={currentUser}
                guruList={guruList}
                tendikList={tendikList}
                bundle={strukturBundle}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
                onUpdateBundle={handleUpdateStrukturBundle}
              />
            )}

            {/* View: Buku Induk Siswa & Repositori Kurikulum */}
            {currentTab === 'buku-induk' && (
              <BukuIndukSiswaView
                profile={schoolProfile}
                currentUser={currentUser}
                siswaList={siswaList}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
                onUpdateSiswa={handleUpdateSiswa}
              />
            )}

            {/* View: Detail Nilai Rapor Buku Induk Per Semester */}
            {currentTab === 'buku-induk-rapor' && (
              <BukuIndukRaporView
                profile={schoolProfile}
                currentUser={currentUser}
                siswaList={siswaList}
                guruList={guruList}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
              />
            )}

            {/* View: Siswa Keluar Masuk & Bagan Kohort Tahunan */}
            {currentTab === 'siswa-keluar-masuk' && (
              <SiswaKeluarMasukView
                key={`siswa-keluar-masuk-${dbRevision}`}
                profile={schoolProfile}
                currentUser={currentUser}
                siswaList={siswaList}
                onUpdateSiswa={handleUpdateSiswa}
                onSaveToSuratKeluar={handleSaveSuratKeluar}
              />
            )}

            {/* View: Kartu Pelajar per Jenjang (X Hijau, XI Kuning, XII Merah), Presensi QR & QRIS */}
            {currentTab === 'kartu-pelajar' && (
              <KartuPelajarView
                profile={schoolProfile}
                currentUser={currentUser}
                siswaList={siswaList}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
                onUpdateSiswa={handleUpdateSiswa}
              />
            )}

            {/* View: Presensi Siswa & Monitoring BK / Kesiswaan */}
            {currentTab === 'kehadiran-siswa' && (
              <PresensiSiswaMonitorView
                key={`kehadiran-siswa-${dbRevision}`}
                profile={schoolProfile}
                currentUser={currentUser}
                siswaList={siswaList}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
                onNavigateTab={setCurrentTab}
              />
            )}

            {/* View: Kartu Peserta Ulangan */}
            {currentTab === 'kartu-ujian' && (
              <KartuUjianView
                siswaList={siswaList}
                profile={schoolProfile}
                settings={kartuUjianSettings}
                currentUser={currentUser}
                onUpdateSiswa={handleUpdateSiswa}
                onUpdateSettings={handleUpdateKartuUjianSettings}
                onSyncTypographyToAllCards={handleSyncCardTypographyToAll}
                onSyncDimensionsToAllCards={handleSyncCardDimensionsToAll}
              />
            )}

            {/* View: Kartu Panitia & Pengawas */}
            {currentTab === 'kartu-panitia' && (
              <KartuPanitiaPengawasView
                items={panitiaPengawasList}
                guruList={guruList}
                tendikList={tendikList}
                profile={schoolProfile}
                settings={kartuPanitiaSettings}
                currentUser={currentUser}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
                onUpdateItems={handleUpdatePanitiaPengawas}
                onUpdateSettings={handleUpdateKartuPanitiaSettings}
                onSyncTypographyToAllCards={handleSyncCardTypographyToAll}
                onSyncDimensionsToAllCards={handleSyncCardDimensionsToAll}
              />
            )}

            {/* View: Surat Ijin Masuk Ujian (siswa terlambat) */}
            {currentTab === 'izin-ujian' && (
              <SuratIjinMasukUjianView
                profile={schoolProfile}
                currentUser={currentUser}
                siswaList={siswaList}
                settings={kartuUjianSettings}
                panitiaPengawasList={panitiaPengawasList}
                onUpdateSiswa={handleUpdateSiswa}
              />
            )}

            {/* View: Setting Tempel Nomor Ruang Ujian per Kelompok Tingkat */}
            {currentTab === 'tempel-ruang' && (
              <TempelNomorRuangView
                profile={schoolProfile}
                currentUser={currentUser}
                siswaList={siswaList}
                ujianSettings={kartuUjianSettings}
                bundle={tempelRuangBundle}
                onUpdateBundle={handleUpdateTempelRuangBundle}
                onUpdateSiswa={handleUpdateSiswa}
                onUpdateUjianSettings={handleUpdateKartuUjianSettings}
              />
            )}

            {/* View: Denah Ruang Kelas & Ujian SMAN 9 Surabaya */}
            {currentTab === 'denah-ruang' && (
              <DenahRuangView
                profile={schoolProfile}
                currentUser={currentUser}
                siswaList={siswaList}
                ujianSettings={kartuUjianSettings}
                panitiaList={panitiaPengawasList}
              />
            )}

            {/* View: Daftar Hadir Ulangan Siswa & Pengawas Ruang */}
            {currentTab === 'daftar-hadir-ujian' && (
              <DaftarHadirUjianView
                profile={schoolProfile}
                currentUser={currentUser}
                siswaList={siswaList}
                ujianSettings={kartuUjianSettings}
                panitiaList={panitiaPengawasList}
                panitiaSettings={kartuPanitiaSettings}
                onUpdateSiswa={handleUpdateSiswa}
              />
            )}

            {/* View: Berita Acara Ulangan PSAS (Form Kosongan & Form Isian) */}
            {currentTab === 'berita-acara-ujian' && (
              <BeritaAcaraUjianView
                profile={schoolProfile}
                currentUser={currentUser}
                siswaList={siswaList}
                guruList={guruList}
                ujianSettings={kartuUjianSettings}
                panitiaList={panitiaPengawasList}
                panitiaSettings={kartuPanitiaSettings}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
              />
            )}

            {/* View: Presensi Realtime & Geolocation (SMAN 9 Surabaya) */}
            {currentTab === 'presensi-realtime' && (
              <PresensiRealtimeGeoView
                key={`presensi-realtime-${dbRevision}`}
                profile={schoolProfile}
                currentUser={currentUser}
                guruList={guruList}
                tendikList={tendikList}
                siswaList={siswaList}
                onNavigateTab={setCurrentTab}
              />
            )}

            {/* View: Kehadiran Guru & Karyawan (E-Presensi BKD) */}
            {currentTab === 'kehadiran-pegawai' && (
              <KehadiranPegawaiView
                key={`kehadiran-${dbRevision}`}
                profile={schoolProfile}
                currentUser={currentUser}
                guruList={guruList}
                tendikList={tendikList}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
              />
            )}

            {/* View: SKP & Pembaca Bukti Dukung */}
            {currentTab === 'skp-pegawai' && (
              <SkpPegawaiView
                key={`skp-${dbRevision}`}
                profile={schoolProfile}
                currentUser={currentUser}
                guruList={guruList}
                tendikList={tendikList}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
              />
            )}

            {/* View: PKB Guru (Pengembangan Diri) */}
            {currentTab === 'pkb-guru' && (
              <PkbGuruView
                key={`pkb-guru-${dbRevision}`}
                profile={schoolProfile}
                currentUser={currentUser}
                guruList={guruList}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
              />
            )}

            {/* View: Administrasi & Dokumentasi Rapat */}
            {currentTab === 'administrasi-rapat' && (
              <AdministrasiRapatView
                key={`rapat-${dbRevision}`}
                profile={schoolProfile}
                currentUser={currentUser}
                guruList={guruList}
                tendikList={tendikList}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
              />
            )}

            {/* View: Studio Rekaman & Analisa Suara (AI) */}
            {currentTab === 'rekaman-analisa-ai' && (
              <RekamanAnalisaView
                key={`rekaman-ai-${dbRevision}`}
                profile={schoolProfile}
                currentUser={currentUser}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
                onNavigateToRapat={() => setCurrentTab('administrasi-rapat')}
              />
            )}

            {/* View: Form Cuti & Pembuatan SK Kedinasan */}
            {currentTab === 'cuti-sk' && (
              <CutiSkKedinasanView
                key={`cuti-sk-${dbRevision}`}
                profile={schoolProfile}
                currentUser={currentUser}
                guruList={guruList}
                tendikList={tendikList}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
                onSaveToSuratKeluar={handleSaveSuratKeluar}
                initialSkToOpen={pendingSkIndividu}
                onInitialSkConsumed={() => setPendingSkIndividu(null)}
              />
            )}

            {/* View: Surat Perjanjian Kontrak Kerja Tertentu (PKWT) */}
            {currentTab === 'kontrak-kerja' && (
              <KontrakKerjaView
                key={`kontrak-kerja-${dbRevision}`}
                profile={schoolProfile}
                currentUser={currentUser}
                guruList={guruList}
                tendikList={tendikList}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
                onSaveToSuratKeluar={handleSaveSuratKeluar}
                onIssueSkIndividu={(kontrak: KontrakKerjaRecord) => {
                  const seq = getStoredSkRecords().length + 1;
                  const skDraft = createSkIndividuFromKontrak(kontrak, schoolProfile, seq);
                  setPendingSkIndividu(skDraft);
                  setCurrentTab('cuti-sk');
                }}
              />
            )}

            {/* View: Direktori Kepegawaian, Gaji & Berkas Penting */}
            {currentTab === 'direktori-berkas' && (
              <DirektoriKepegawaianView
                key={`direktori-berkas-${dbRevision}`}
                profile={schoolProfile}
                currentUser={currentUser}
                guruList={guruList}
                tendikList={tendikList}
                initialFolderId={pendingDirektoriFolderId}
                onInitialFolderConsumed={() => setPendingDirektoriFolderId(null)}
              />
            )}

            {/* View: Usulan Pensiun, Kelengkapan Berkas & SKPP */}
            {currentTab === 'pensiun-skpp' && (
              <PensiunSkppView
                key={`pensiun-skpp-${dbRevision}`}
                profile={schoolProfile}
                currentUser={currentUser}
                guruList={guruList}
                tendikList={tendikList}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
                onOpenPensiunFolder={() => {
                  setPendingDirektoriFolderId('fld-kepeg-pensiun');
                  setCurrentTab('direktori-berkas');
                }}
              />
            )}

            {/* View: Usulan Satyalancana Karya Satya (X, XX, XXX) */}
            {currentTab === 'satyalancana' && (
              <UsulanSatyalancanaView
                key={`satyalancana-${dbRevision}`}
                profile={schoolProfile}
                currentUser={currentUser}
                guruList={guruList}
                tendikList={tendikList}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
              />
            )}

            {/* View: Flyer & Piagam Penghargaan (Guru, Tendik & Siswa) */}
            {currentTab === 'flyer-piagam' && (
              <FlyerPiagamView
                key={`flyer-piagam-${dbRevision}`}
                profile={schoolProfile}
                currentUser={currentUser}
                guruList={guruList}
                tendikList={tendikList}
                siswaList={siswaList}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
              />
            )}

            {/* View: Surat Keterangan (Suket) Aktivasi Bank / PIP */}
            {currentTab === 'suket-pip' && (
              <SuketPipView
                key={`suket-pip-${dbRevision}`}
                profile={schoolProfile}
                currentUser={currentUser}
                siswaList={siswaList}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
                onSaveToSuratKeluar={handleSaveSuratKeluar}
                onOpenPiagamPipFolder={() => {
                  setPendingDirektoriFolderId('fld-penting-piagam-pip');
                  setCurrentTab('direktori-berkas');
                }}
              />
            )}

            {/* View: Surat Rekomendasi (Eligible / PTN & Kolektif Lomba) */}
            {currentTab === 'surat-rekomendasi' && (
              <SuratRekomendasiView
                key={`surat-rekomendasi-${dbRevision}`}
                profile={schoolProfile}
                currentUser={currentUser}
                siswaList={siswaList}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
                onSaveToSuratKeluar={handleSaveSuratKeluar}
              />
            )}

            {/* View: Surat Perjanjian (Lampiran B — Tanpa Kop Sekolah) */}
            {currentTab === 'surat-perjanjian' && (
              <SuratPerjanjianView
                key={`surat-perjanjian-${dbRevision}`}
                profile={schoolProfile}
                currentUser={currentUser}
                siswaList={siswaList}
              />
            )}

            {/* View: Acuan Kode Klasifikasi Penomoran Surat */}
            {currentTab === 'kode-klasifikasi' && (
              <KodeKlasifikasiView profile={schoolProfile} />
            )}

            {/* View: Program Kerja Tata Usaha Tahun 2026 */}
            {currentTab === 'program-kerja-tu' && (
              <ProgramKerjaTuView
                key={`proker-tu-${dbRevision}`}
                profile={schoolProfile}
                currentUser={currentUser}
                guruList={guruList}
                tendikList={tendikList}
                fallbackTtdKsUrl={defaultTtdKsUrl}
                fallbackStempelUrl={defaultStempelUrl}
                onSaveToSuratKeluar={handleSaveSuratKeluar}
                requestedSubMenu={prokerTuRequestedSubMenu}
              />
            )}

            {/* View: Kalender Kegiatan Terpadu & Skala Prioritas */}
            {currentTab === 'kalender-terpadu' && (
              <KalenderTerpaduView
                key={`kalender-terpadu-${dbRevision}`}
                profile={schoolProfile}
                currentUser={currentUser}
              />
            )}

            {/* View 4: Buku Agenda Persuratan */}
            {currentTab === 'buku-agenda' && (
              <BukuAgendaView
                suratMasuk={suratMasukList}
                suratKeluar={suratKeluarList}
                schoolProfile={schoolProfile}
                onPrintAgenda={(type, year, month) => {
                  setPrintConfig({
                    type: type === 'masuk' ? 'agenda-masuk' : 'agenda-keluar',
                    periodText: `Tahun ${year} (${month === 'all' ? 'Semua Bulan' : `Bulan ${month}`})`
                  });
                }}
                onExportCSV={(type) => exportToCSV(type)}
              />
            )}

            {/* View: Pelayanan Persuratan, Tiket Online & Live Chat TU */}
            {currentTab === 'pelayanan-surat' && (
              <PelayananSuratAdminView
                profile={schoolProfile}
                currentUser={currentUser}
              />
            )}

            {/* View: Survei Kepuasan, Saran & Reaksi Pelayanan TU (QR) */}
            {currentTab === 'survei-layanan-tu' && (
              <SurveiPelayananAdminView
                profile={schoolProfile}
                currentUser={currentUser}
              />
            )}

            {/* View: Scanner Dokumen Dinas HD & Perapihan AI */}
            {currentTab === 'scanner-dokumen-hd' && (
              <ScannerDokumenView
                profile={schoolProfile}
              />
            )}

            {/* View: Integrasi Google Drive Cloud */}
            {currentTab === 'google-drive' && (
              <GoogleDriveView
                profile={schoolProfile}
                onExportBackupJson={() => {
                  const stamp = new Date().toISOString().slice(0, 10);
                  const payload = {
                    app: 'SIP-TU SMAN 9 Surabaya',
                    exportedAt: new Date().toISOString(),
                    schoolProfile,
                    suratMasuk: suratMasukList,
                    suratKeluar: suratKeluarList,
                    siswa: siswaList,
                    guru: guruList,
                    tendik: tendikList,
                    templates
                  };
                  return {
                    fileName: `Backup_SIPTU_SMAN9_${stamp}.json`,
                    content: JSON.stringify(payload, null, 2)
                  };
                }}
              />
            )}

            {/* View 5: Pusat Laporan & Percetakan */}
            {currentTab === 'laporan-cetak' && (
              <LaporanCetakView
                suratMasuk={suratMasukList}
                suratKeluar={suratKeluarList}
                schoolProfile={schoolProfile}
                currentUser={currentUser}
                onOpenPrintModal={setPrintConfig}
                onExportCSV={(type) => exportToCSV(type)}
              />
            )}

            {/* View 6: Backup, Export, Email Sync & Repositori Penyimpanan Data */}
            {currentTab === 'backup-restore' && (
              <BackupRestoreView
                schoolProfile={schoolProfile}
                currentUser={currentUser}
                backupHistory={backupHistory}
                onRefreshData={reloadAllData}
                onUpdateSchoolProfile={handleSaveSchoolProfile}
                repoStatus={repoStatus}
                repoScrollTrigger={repoScrollTrigger}
                onSaveAllToRepository={() => repositorySyncEngine.saveAllToRepositoryNow()}
                onPullFromCloud={() => repositorySyncEngine.pullFromCloudNow()}
                onClearAllDataToZero={handleClearAllDataToZero}
                onSignInGoogle={handleSignInGoogle}
                onSignOutGoogle={handleSignOutGoogle}
                onOpenReviewCleanup={() => setCurrentTab('tinjau-hapus-data')}
              />
            )}

            {/* View 6b: Tinjau & Hapus Data yang Tidak Diperlukan */}
            {currentTab === 'tinjau-hapus-data' && (
              <DataReviewCleanupView
                repoStatus={repoStatus}
                onDataChanged={reloadAllData}
              />
            )}

            {/* View 7: Manajemen Hak Akses Pengguna (RBAC Server-Verified Admin) */}
            {currentTab === 'manajemen-pengguna' &&
              (currentUser.role === 'admin_tu' && adminRoleToken ? (
                <UserManagementView
                  users={users}
                  currentUser={currentUser}
                  adminRoleToken={adminRoleToken || authSessionToken}
                  schoolName={schoolProfile.namaSekolah || 'SMA Negeri 9 Surabaya'}
                  onAdminTokenChange={setAdminRoleToken}
                  onSaveUser={handleSaveUser}
                  onSwitchUser={u => handleSwitchUser(u)}
                />
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-lg mx-auto my-8 text-center space-y-4 shadow-xs">
                  <div className="w-12 h-12 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center mx-auto">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-slate-900">
                      Akses Terbatas — Khusus Administrator
                    </h2>
                    <p className="text-xs text-slate-600">
                      Menu <strong>Manajemen Hak Akses</strong> memerlukan sesi peran <strong>Admin (admin_tu)</strong> yang terverifikasi di server.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSwitchUserFocusAdmin(true);
                      setIsSwitchUserOpen(true);
                    }}
                    className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-2"
                  >
                    <ShieldCheck className="w-4 h-4 text-amber-400" />
                    <span>Verifikasi / Aktivasi Akses Admin</span>
                  </button>
                </div>
              ))}

            {/* View 8: Profil Sekolah & Konfigurasi Kop Surat (Admin Only) */}
            {currentTab === 'profil-sekolah' &&
              (currentUser.role === 'admin_tu' && adminRoleToken ? (
                <SchoolProfileView
                  profile={schoolProfile}
                  currentUser={currentUser}
                  onSaveProfile={handleSaveSchoolProfile}
                />
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-lg mx-auto my-8 text-center space-y-4 shadow-xs">
                  <div className="w-12 h-12 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center mx-auto">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-slate-900">
                      Akses Terbatas — Khusus Administrator
                    </h2>
                    <p className="text-xs text-slate-600">
                      Menu <strong>Profil &amp; Konfigurasi Kop</strong> memerlukan verifikasi peran <strong>Admin (admin_tu)</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSwitchUserFocusAdmin(true);
                      setIsSwitchUserOpen(true);
                    }}
                    className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-2"
                  >
                    <ShieldCheck className="w-4 h-4 text-amber-400" />
                    <span>Verifikasi / Aktivasi Akses Admin</span>
                  </button>
                </div>
              ))}

            {/* View 9: Log Aktivitas Audit (Admin Only) */}
            {currentTab === 'audit-log' &&
              (currentUser.role === 'admin_tu' && adminRoleToken ? (
                <AuditLogView
                  logs={auditLogs}
                  currentUser={currentUser}
                />
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-lg mx-auto my-8 text-center space-y-4 shadow-xs">
                  <div className="w-12 h-12 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center mx-auto">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-slate-900">
                      Akses Terbatas — Khusus Administrator
                    </h2>
                    <p className="text-xs text-slate-600">
                      Menu <strong>Log Aktivitas &amp; Keamanan</strong> memerlukan verifikasi peran <strong>Admin (admin_tu)</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSwitchUserFocusAdmin(true);
                      setIsSwitchUserOpen(true);
                    }}
                    className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-2"
                  >
                    <ShieldCheck className="w-4 h-4 text-amber-400" />
                    <span>Verifikasi / Aktivasi Akses Admin</span>
                  </button>
                </div>
              ))}
            </ViewErrorBoundary>
          </div>
        </main>
      </div>

      {/* Disposisi Sheet Modal */}
      {disposisiSurat && (
        <DisposisiModal
          surat={disposisiSurat}
          currentUser={currentUser}
          onClose={() => setDisposisiSurat(null)}
          onSaveDisposisi={handleSaveDisposisi}
          onPrintDisposisi={(surat) => {
            setDisposisiSurat(null);
            setPrintConfig({ type: 'lembar-disposisi', surat });
          }}
        />
      )}

      {/* Official Government Print Modal */}
      {printConfig && (
        <PrintModal
          config={printConfig}
          profile={schoolProfile}
          currentUser={currentUser}
          suratMasukList={suratMasukList}
          suratKeluarList={suratKeluarList}
          onClose={() => setPrintConfig(null)}
        />
      )}

      {/* User Switcher Modal with Server-Verified Admin Role Access */}
      {isSwitchUserOpen && (
        <UserSwitcherModal
          users={users}
          currentUser={currentUser}
          focusAdmin={switchUserFocusAdmin}
          adminRoleToken={adminRoleToken}
          onSelectUser={handleSwitchUser}
          onAdminUsernameSynced={newUsername => {
            const adminAcc = users.find(u => u.role === 'admin_tu');
            if (adminAcc && adminAcc.username !== newUsername) {
              handleSaveUser({ ...adminAcc, username: newUsername }, false);
            }
          }}
          onClose={() => {
            setIsSwitchUserOpen(false);
            setSwitchUserFocusAdmin(false);
          }}
        />
      )}

      {/* Web Address & Access Modal */}
      <WebAddressModal
        isOpen={isWebAddressModalOpen}
        onClose={() => setIsWebAddressModalOpen(false)}
        profile={schoolProfile}
      />

      {/* Device Pairing Modal (HP <-> Laptop / Komputer) */}
      <DevicePairingModal
        isOpen={isPairingModalOpen}
        onClose={() => setIsPairingModalOpen(false)}
        cloudConnected={repoStatus.cloudConnected}
        cloudUserEmail={repoStatus.cloudUserEmail}
        onSignInGoogle={handleSignInGoogle}
        onDataReceived={reloadAllData}
        initialIncomingCode={incomingPairingCode}
        onInitialCodeConsumed={() => setIncomingPairingCode(null)}
      />
      {/* Multi-User Parallel Collaboration Modal (10+ Concurrent Users) */}
      <CollaborationModal
        isOpen={isCollabModalOpen}
        onClose={() => setIsCollabModalOpen(false)}
        repoStatus={repoStatus}
        onSignInGoogle={() => void handleSignInGoogle()}
        onDataMerged={reloadAllData}
        schoolNameDefault={schoolProfile.namaSekolah || 'SMA Negeri 9 Surabaya'}
      />
      {/* Personal QR Login Pass Modal for Approved Users */}
      <QrLoginPassModal
        open={isMyQrModalOpen}
        onClose={() => setIsMyQrModalOpen(false)}
        account={authAccount}
        schoolName={schoolProfile.namaSekolah || 'SMA Negeri 9 Surabaya'}
        qrPayload={myQrPayload}
        isLoading={myQrLoading}
        errorText={myQrError}
        isSelfService
        onRegenerate={() => void handleIssueMyQr()}
        onRevoke={() => void handleRevokeMyQr()}
      />
      {/* Persistent Global Ambient & Random Music Player (All Pages) */}
      <GlobalMusicPlayer />
    </div>
  );
}
