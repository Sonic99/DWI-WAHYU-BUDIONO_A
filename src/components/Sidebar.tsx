import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Inbox,
  Send,
  BookOpen,
  Printer,
  Database,
  Users,
  Building2,
  FileText,
  Mail,
  HardDrive,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Globe,
  Sparkles,
  GraduationCap,
  IdCard,
  BadgeCheck,
  FileCheck2,
  BookMarked,
  BookOpenCheck,
  DoorOpen,
  ClipboardCheck,
  Network,
  ScrollText,
  CalendarCheck,
  CalendarDays,
  Contact2,
  MapPin,
  Award,
  FileBadge2,
  ClipboardList,
  Save,
  UserCheck,
  FileSignature,
  Search,
  SearchCheck,
  X,
  ChevronsDownUp,
  ChevronsUpDown,
  Settings2,
  FolderKanban,
  Briefcase,
  FolderArchive,
  UserMinus,
  ArrowLeftRight,
  Medal,
  Mic,
  Radio,
  ScanLine
} from 'lucide-react';
import { UserRole } from '../types';
import type { RepositorySyncStatus } from '../services/repositorySyncService';

interface SidebarProps {
  currentTab: string;
  onNavigate: (tab: string) => void;
  userRole: UserRole;
  isOpen: boolean;
  onToggle: () => void;
  counts: {
    suratMasuk: number;
    suratKeluar: number;
    disposisiPending: number;
    reviewPending: number;
    pensiunBupAlert?: number;
  };
  onSaveAllAndOpenRepository?: () => void;
  repoStatus?: RepositorySyncStatus;
  prokerTuSubActiveTarget?: 'struktur_tu' | 'tupoksi_staf' | null;
}

interface NavItemDef {
  id: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
  badgeCount?: number;
  badgeTone?: 'amber' | 'blue';
  isSubMenu?: boolean;
  parentId?: string;
}

interface NavGroupDef {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  items: NavItemDef[];
}

const STORAGE_KEY_GROUPS = 'sip_tu_sidebar_open_groups_v1';

const DEFAULT_OPEN_GROUPS: Record<string, boolean> = {
  utama: true,
  persuratan: true,
  kepegawaian: true,
  tu_kurikulum: true,
  ujian: false,
  sistem: false
};

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onNavigate,
  userRole,
  isOpen,
  onToggle,
  counts,
  onSaveAllAndOpenRepository,
  repoStatus,
  prokerTuSubActiveTarget
}) => {
  const [menuQuery, setMenuQuery] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_GROUPS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return { ...DEFAULT_OPEN_GROUPS, ...parsed };
        }
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_OPEN_GROUPS;
  });

  const isAllowed = (roles: UserRole[]) => roles.includes(userRole);

  const navGroups: NavGroupDef[] = useMemo(
    () => [
      {
        id: 'utama',
        label: 'Utama',
        icon: LayoutDashboard,
        items: [
          {
            id: 'dashboard',
            label: 'Ringkasan Eksekutif',
            shortLabel: 'Beranda',
            icon: LayoutDashboard,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'scanner-dokumen-hd',
            label: 'Scanner Dokumen HD (AI)',
            shortLabel: 'Scanner HD',
            icon: ScanLine,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'google-drive',
            label: 'Google Drive Cloud',
            shortLabel: 'Drive',
            icon: HardDrive,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          }
        ]
      },
      {
        id: 'persuratan',
        label: 'Persuratan & Agenda',
        icon: Mail,
        items: [
          {
            id: 'surat-masuk',
            label: 'Surat Masuk & Disposisi',
            shortLabel: 'Masuk',
            icon: Inbox,
            badgeCount: counts.disposisiPending > 0 ? counts.disposisiPending : undefined,
            badgeTone: 'amber',
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'surat-keluar',
            label: 'Surat Keluar & Draf',
            shortLabel: 'Keluar',
            icon: Send,
            badgeCount: counts.reviewPending > 0 ? counts.reviewPending : undefined,
            badgeTone: 'blue',
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek']
          },
          {
            id: 'template-ai',
            label: 'Template & AI Ragam Surat',
            shortLabel: 'AI Surat',
            icon: Sparkles,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'suket-pip',
            label: 'Suket PIP / Siswa Aktif',
            shortLabel: 'Suket PIP',
            icon: FileText,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'surat-rekomendasi',
            label: 'Surat Rekomendasi (PTN/Lomba)',
            shortLabel: 'Rekomendasi',
            icon: Award,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'surat-perjanjian',
            label: 'Surat Perjanjian (Lampiran B)',
            shortLabel: 'Perjanjian',
            icon: FileSignature,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'kode-klasifikasi',
            label: 'Acuan Kode Penomoran Surat',
            shortLabel: 'Kode Surat',
            icon: BookOpenCheck,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'buku-agenda',
            label: 'Buku Agenda Persuratan',
            shortLabel: 'Agenda',
            icon: BookOpen,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek']
          },
          {
            id: 'pelayanan-surat',
            label: 'Pelayanan & Tiket Surat',
            shortLabel: 'Layanan Surat',
            icon: Mail,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'survei-layanan-tu',
            label: 'Survei & Saran TU (QR)',
            shortLabel: 'Survei TU',
            icon: ClipboardCheck,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          }
        ]
      },
      {
        id: 'kepegawaian',
        label: 'Kepegawaian & GTK',
        icon: Briefcase,
        items: [
          {
            id: 'master-data',
            label: 'Data Siswa, Guru & Tendik',
            shortLabel: 'Master Data',
            icon: GraduationCap,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek']
          },
          {
            id: 'kartu-gtk',
            label: 'Kartu Master Guru & Tendik',
            shortLabel: 'Kartu GTK',
            icon: Contact2,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'struktur-organisasi',
            label: 'Struktur Organisasi Sekolah',
            shortLabel: 'Struktur Org',
            icon: Network,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'presensi-realtime',
            label: 'Presensi Realtime & Lokasi',
            shortLabel: 'Realtime GPS',
            icon: Radio,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'kehadiran-pegawai',
            label: 'Kehadiran Guru & Karyawan',
            shortLabel: 'Presensi GTK',
            icon: CalendarCheck,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'skp-pegawai',
            label: 'SKP & Pembaca Bukti Dukung',
            shortLabel: 'SKP & Bukti',
            icon: Award,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'pkb-guru',
            label: 'PKB Guru (Pengembangan Diri)',
            shortLabel: 'PKB Guru',
            icon: GraduationCap,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'cuti-sk',
            label: 'Form Cuti & Pembuatan SK',
            shortLabel: 'Cuti & SK',
            icon: FileBadge2,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'kontrak-kerja',
            label: 'Kontrak Kerja (PKWT)',
            shortLabel: 'Kontrak',
            icon: FileSignature,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek']
          },
          {
            id: 'direktori-berkas',
            label: 'Direktori, Gaji & Berkas',
            shortLabel: 'Direktori',
            icon: FolderArchive,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek']
          },
          {
            id: 'pensiun-skpp',
            label: 'Usulan Pensiun & SKPP',
            shortLabel: 'Pensiun/SKPP',
            icon: UserMinus,
            badgeCount: counts.pensiunBupAlert && counts.pensiunBupAlert > 0 ? counts.pensiunBupAlert : undefined,
            badgeTone: 'amber',
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek']
          },
          {
            id: 'satyalancana',
            label: 'Usulan Satyalancana X/XX/XXX',
            shortLabel: 'Satyalancana',
            icon: Medal,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek']
          },
          {
            id: 'flyer-piagam',
            label: 'Flyer & Piagam Prestasi (AI)',
            shortLabel: 'Flyer & Piagam',
            icon: Sparkles,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          }
        ]
      },
      {
        id: 'tu_kurikulum',
        label: 'Tata Usaha & Kurikulum',
        icon: FolderKanban,
        items: [
          {
            id: 'program-kerja-tu',
            label: 'Program Kerja TU 2026',
            shortLabel: 'Proker TU',
            icon: ClipboardList,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'program-kerja-tu-struktur',
            label: 'Struktur Organisasi TU',
            shortLabel: 'Struktur TU',
            icon: Network,
            isSubMenu: true,
            parentId: 'program-kerja-tu',
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'program-kerja-tu-tupoksi',
            label: 'Detail Tupoksi Staf TU',
            shortLabel: 'Tupoksi Staf',
            icon: UserCheck,
            isSubMenu: true,
            parentId: 'program-kerja-tu',
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'kalender-terpadu',
            label: 'Kalender Kegiatan Terpadu',
            shortLabel: 'Kalender',
            icon: CalendarDays,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'administrasi-rapat',
            label: 'Notulen, Undangan & Daftar Hadir Rapat',
            shortLabel: 'Rapat',
            icon: ClipboardList,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'rekaman-analisa-ai',
            label: 'Rekaman & Analisa Suara (AI)',
            shortLabel: 'Rekam & AI',
            icon: Mic,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'buku-induk',
            label: 'Buku Induk & Kurikulum',
            shortLabel: 'Buku Induk',
            icon: BookMarked,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek']
          },
          {
            id: 'buku-induk-rapor',
            label: 'Detail Nilai Rapor (Smt 1–6)',
            shortLabel: 'Rapor Induk',
            icon: BookOpenCheck,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'siswa-keluar-masuk',
            label: 'Siswa Keluar Masuk & Kohort',
            shortLabel: 'Kohort Siswa',
            icon: ArrowLeftRight,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'kartu-pelajar',
            label: 'Kartu Pelajar (X, XI, XII & QRIS)',
            shortLabel: 'Kartu Pelajar',
            icon: IdCard,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'kehadiran-siswa',
            label: 'Presensi Siswa & Monitor BK',
            shortLabel: 'Presensi Siswa',
            icon: UserCheck,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          }
        ]
      },
      {
        id: 'ujian',
        label: 'Administrasi Ujian',
        icon: ClipboardCheck,
        items: [
          {
            id: 'kartu-ujian',
            label: 'Kartu Peserta Ulangan',
            shortLabel: 'Kartu Ujian',
            icon: IdCard,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'kartu-panitia',
            label: 'Kartu Panitia & Pengawas',
            shortLabel: 'Panitia',
            icon: BadgeCheck,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'izin-ujian',
            label: 'Surat Ijin Masuk Ujian',
            shortLabel: 'Ijin Ujian',
            icon: FileCheck2,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'tempel-ruang',
            label: 'Tempel Nomor Ruang Ujian',
            shortLabel: 'Tempel Ruang',
            icon: DoorOpen,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'denah-ruang',
            label: 'Denah Ruang Kelas SMAN 9',
            shortLabel: 'Denah Ruang',
            icon: MapPin,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'daftar-hadir-ujian',
            label: 'Daftar Hadir Siswa & Pengawas',
            shortLabel: 'Daftar Hadir',
            icon: ClipboardCheck,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'berita-acara-ujian',
            label: 'Berita Acara Ulangan (PSAS)',
            shortLabel: 'Berita Acara',
            icon: ScrollText,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          }
        ]
      },
      {
        id: 'sistem',
        label: 'Pelaporan & Sistem',
        icon: Settings2,
        items: [
          {
            id: 'laporan-cetak',
            label: 'Pusat Pelaporan & Cetak',
            shortLabel: 'Cetak',
            icon: Printer,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'backup-restore',
            label: 'Repositori Penyimpanan Data',
            shortLabel: 'Repositori',
            icon: Database,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf']
          },
          {
            id: 'tinjau-hapus-data',
            label: 'Tinjau & Hapus Data',
            shortLabel: 'Tinjau',
            icon: SearchCheck,
            roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek']
          },
          {
            id: 'manajemen-pengguna',
            label: 'Manajemen Hak Akses',
            shortLabel: 'Akses',
            icon: Users,
            roles: ['admin_tu']
          },
          {
            id: 'profil-sekolah',
            label: 'Profil & Konfigurasi Kop',
            shortLabel: 'Profil',
            icon: Building2,
            roles: ['admin_tu']
          },
          {
            id: 'audit-log',
            label: 'Log Aktivitas & Keamanan',
            shortLabel: 'Audit',
            icon: FileText,
            roles: ['admin_tu']
          }
        ]
      }
    ],
    [counts.disposisiPending, counts.reviewPending, counts.pensiunBupAlert]
  );

  // Determine whether an item is active
  const isItemActive = (id: string) =>
    id === 'program-kerja-tu-struktur'
      ? currentTab === 'program-kerja-tu' && prokerTuSubActiveTarget === 'struktur_tu'
      : id === 'program-kerja-tu-tupoksi'
        ? currentTab === 'program-kerja-tu' && prokerTuSubActiveTarget === 'tupoksi_staf'
        : id === 'program-kerja-tu'
          ? currentTab === 'program-kerja-tu' && !prokerTuSubActiveTarget
          : currentTab === id;

  // Auto-expand the group containing the active tab
  useEffect(() => {
    const activeGroup = navGroups.find(g => g.items.some(item => isItemActive(item.id)));
    if (activeGroup && !openGroups[activeGroup.id]) {
      setOpenGroups(prev => {
        const next = { ...prev, [activeGroup.id]: true };
        try {
          localStorage.setItem(STORAGE_KEY_GROUPS, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTab, prokerTuSubActiveTarget]);

  const toggleGroup = (groupId: string) => {
    setOpenGroups(prev => {
      const next = { ...prev, [groupId]: !prev[groupId] };
      try {
        localStorage.setItem(STORAGE_KEY_GROUPS, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const visibleGroups = useMemo(() => {
    const q = menuQuery.trim().toLowerCase();
    return navGroups
      .map(g => {
        const allowedItems = g.items.filter(item => isAllowed(item.roles));
        const filteredItems = q
          ? allowedItems.filter(
              item =>
                item.label.toLowerCase().includes(q) ||
                item.shortLabel.toLowerCase().includes(q) ||
                g.label.toLowerCase().includes(q)
            )
          : allowedItems;
        return { ...g, items: filteredItems };
      })
      .filter(g => g.items.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navGroups, userRole, menuQuery]);

  const allExpanded = useMemo(
    () => visibleGroups.every(g => openGroups[g.id] ?? true),
    [visibleGroups, openGroups]
  );

  const handleToggleAllGroups = () => {
    const nextVal = !allExpanded;
    const next: Record<string, boolean> = { ...openGroups };
    navGroups.forEach(g => {
      next[g.id] = nextVal;
    });
    setOpenGroups(next);
    try {
      localStorage.setItem(STORAGE_KEY_GROUPS, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleItemClick = (id: string) => {
    onNavigate(id);
    // On mobile screens, close drawer smoothly after picking a menu item
    if (typeof window !== 'undefined' && window.innerWidth < 768 && isOpen) {
      onToggle();
    }
  };

  const isSearching = menuQuery.trim().length > 0;

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {isOpen && (
        <div
          onClick={onToggle}
          className="no-print print:hidden fixed inset-0 z-30 bg-slate-950/60 backdrop-blur-[1px] md:hidden transition-opacity"
          aria-hidden="true"
        />
      )}

      {/* Full-height Sliding Sidebar */}
      <aside
        className={`no-print print:hidden fixed inset-y-0 left-0 z-40 h-screen md:relative md:inset-auto md:z-30 md:h-full min-h-0 shrink-0 bg-gradient-to-b from-sky-900/95 via-blue-950/95 to-teal-950/95 backdrop-blur-md border-r border-sky-300/25 shadow-[10px_0_28px_-14px_rgba(3,105,161,0.45)] text-sky-50 flex flex-col select-none transition-[width,transform] duration-250 ease-out ${
          isOpen ? 'w-72 md:w-[272px] translate-x-0' : 'w-72 -translate-x-full md:translate-x-0 md:w-[68px]'
        }`}
      >
        {/* Desktop Floating Edge Sliding Toggle */}
        <button
          type="button"
          onClick={onToggle}
          title={isOpen ? 'Ciutkan Menu Samping (Ctrl+B)' : 'Perluas Menu Samping (Ctrl+B)'}
          className="hidden md:flex absolute -right-3.5 top-4 z-50 w-7 h-7 bg-gradient-to-b from-sky-500 to-blue-700 hover:from-sky-400 hover:to-blue-600 text-white border border-sky-200/70 rounded-full shadow-[0_4px_12px_rgba(2,132,199,0.5),inset_0_1.5px_0_rgba(255,255,255,0.45)] items-center justify-center transition-all cursor-pointer active:translate-y-0.5"
        >
          {isOpen ? (
            <ChevronLeft className="w-4 h-4" />
          ) : (
            <ChevronRight className="w-4 h-4" />
          )}
        </button>

        {/* PINNED TOP HEADER + SEARCH + SAVE */}
        <div className="shrink-0 px-2.5 pt-3 pb-2.5 border-b border-sky-300/20 space-y-2.5 bg-sky-900/40">
          {isOpen ? (
            <>
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-bold tracking-wider uppercase text-slate-300 truncate">
                    Menu Tata Usaha
                  </span>
                  <span className="text-[9.5px] font-mono font-semibold bg-slate-800 text-amber-400 px-1.5 py-0.5 rounded border border-slate-700/80 shrink-0">
                    SMANIX
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={handleToggleAllGroups}
                    title={allExpanded ? 'Ringkas Semua Kelompok' : 'Buka Semua Kelompok'}
                    className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors cursor-pointer"
                  >
                    {allExpanded ? (
                      <ChevronsDownUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronsUpDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onToggle}
                    className="md:hidden p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded cursor-pointer"
                    aria-label="Tutup Menu"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Quick Filter Menu */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={menuQuery}
                  onChange={e => setMenuQuery(e.target.value)}
                  placeholder="Cari menu cepat..."
                  className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-800/85 border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:bg-slate-800 transition-colors"
                />
                {menuQuery && (
                  <button
                    type="button"
                    onClick={() => setMenuQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Hapus pencarian menu"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="flex justify-center py-0.5">
              <div className="w-6 h-0.5 bg-slate-700 rounded-full" />
            </div>
          )}

          {onSaveAllAndOpenRepository && (
            <div className="relative group">
              <button
                type="button"
                onClick={() => {
                  onSaveAllAndOpenRepository();
                  if (typeof window !== 'undefined' && window.innerWidth < 768 && isOpen) {
                    onToggle();
                  }
                }}
                title="Simpan seluruh data sekarang & buka Repositori Penyimpanan Data"
                className={`w-full flex items-center rounded-lg transition-all cursor-pointer ${
                  isOpen
                    ? 'justify-between px-3 py-2 text-xs font-bold'
                    : 'justify-center p-2.5 text-xs'
                } bg-emerald-700 hover:bg-emerald-600 text-white shadow-sm`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Save className="w-4 h-4 shrink-0 text-emerald-100" />
                  {isOpen && <span className="truncate">Simpan Data Keseluruhan</span>}
                </div>
                {isOpen && (
                  <span className="text-[10px] font-mono text-emerald-100/90 pl-1 shrink-0 tabular-nums">
                    0,25 dtk
                  </span>
                )}
              </button>
              {!isOpen && (
                <div className="absolute left-full top-1/2 -translate-y-1/2 ml-2.5 px-2.5 py-1.5 bg-slate-950 text-white text-xs font-medium rounded-md shadow-xl border border-slate-700 whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                  Simpan Data Keseluruhan
                </div>
              )}
            </div>
          )}
        </div>

        {/* SCROLLABLE GROUPED NAVIGATION LIST */}
        <nav className="flex-1 min-h-0 overflow-y-auto sidebar-scroll px-2 py-2.5 space-y-2">
          {visibleGroups.map((group, gIdx) => {
            const GroupIcon = group.icon;
            const isGroupExpanded = isSearching ? true : (openGroups[group.id] ?? true);
            const groupBadgeTotal = group.items.reduce(
              (acc, it) => acc + (it.badgeCount || 0),
              0
            );
            const hasActiveChild = group.items.some(it => isItemActive(it.id));

            return (
              <div
                key={group.id}
                className={
                  !isOpen && gIdx > 0
                    ? 'pt-2 mt-2 border-t border-slate-800/90 space-y-1'
                    : 'space-y-0.5'
                }
              >
                {/* Group Accordion Header (Expanded Mode) */}
                {isOpen && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    className={`w-full flex items-center justify-between px-2 py-1.5 rounded-md text-[10.5px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                      hasActiveChild && !isGroupExpanded
                        ? 'text-blue-300 bg-blue-950/40'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <GroupIcon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          hasActiveChild ? 'text-blue-400' : 'text-slate-500'
                        }`}
                      />
                      <span className="truncate">{group.label}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 shrink-0">
                      {!isGroupExpanded && groupBadgeTotal > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[9.5px] font-bold tabular-nums">
                          {groupBadgeTotal}
                        </span>
                      )}
                      {!isGroupExpanded && (
                        <span className="text-[9.5px] font-mono text-slate-500 tabular-nums">
                          {group.items.length}
                        </span>
                      )}
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${
                          isGroupExpanded ? 'rotate-0' : '-rotate-90'
                        }`}
                      />
                    </span>
                  </button>
                )}

                {/* Group Items */}
                {(!isOpen || isGroupExpanded) && (
                  <div className={isOpen ? 'space-y-0.5 pt-0.5' : 'space-y-1'}>
                    {group.items.map(item => {
                      const Icon = item.icon;
                      const active = isItemActive(item.id);
                      const isSub = Boolean(item.isSubMenu);

                      return (
                        <div
                          key={item.id}
                          className={`relative group ${
                            isSub && isOpen
                              ? 'pl-5 ml-3 border-l border-slate-700/80'
                              : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleItemClick(item.id)}
                            className={`w-full flex items-center rounded-lg transition-all cursor-pointer ${
                              isOpen
                                ? 'justify-between px-2.5 py-[7px] text-[12px]'
                                : 'justify-center p-2 text-xs'
                            } ${
                              active
                                ? 'bg-blue-600 text-white font-semibold shadow-sm shadow-blue-950/50'
                                : isSub
                                  ? 'text-slate-300/90 hover:bg-slate-800/80 hover:text-white font-medium'
                                  : 'text-slate-200/90 hover:bg-slate-800/85 hover:text-white font-medium'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Icon
                                className={`shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                                  isSub ? 'w-3.5 h-3.5' : 'w-4 h-4'
                                } ${
                                  active
                                    ? 'text-white'
                                    : 'text-slate-400 group-hover:text-amber-400'
                                }`}
                              />
                              {isOpen && (
                                <span className="truncate text-left leading-snug">
                                  {item.label}
                                </span>
                              )}
                            </div>

                            {isOpen && item.badgeCount && item.badgeCount > 0 && (
                              <span
                                className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums shrink-0 leading-none ${
                                  active
                                    ? 'bg-white/20 text-white'
                                    : item.badgeTone === 'amber'
                                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                      : 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                                }`}
                              >
                                {item.badgeCount}
                              </span>
                            )}

                            {/* Dot badge in collapsed rail */}
                            {!isOpen && item.badgeCount && item.badgeCount > 0 && (
                              <span
                                className={`absolute top-1.5 right-2 w-2 h-2 rounded-full ${
                                  item.badgeTone === 'amber' ? 'bg-amber-400' : 'bg-blue-400'
                                }`}
                              />
                            )}
                          </button>

                          {/* Floating Tooltip in Collapsed Rail Mode */}
                          {!isOpen && (
                            <div className="absolute left-full top-1/2 -translate-y-1/2 ml-2.5 px-2.5 py-1.5 bg-slate-950 text-white text-xs font-medium rounded-md shadow-xl border border-slate-700 whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50 flex items-center gap-2">
                              <span>{item.label}</span>
                              {item.badgeCount && item.badgeCount > 0 && (
                                <span className="text-[10px] font-mono text-amber-300 bg-slate-800 px-1.5 py-0.2 rounded">
                                  {item.badgeCount}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {visibleGroups.length === 0 && isOpen && (
            <div className="px-3 py-6 text-center text-xs text-slate-400 space-y-2">
              <p>Menu &ldquo;{menuQuery}&rdquo; tidak ditemukan.</p>
              <button
                type="button"
                onClick={() => setMenuQuery('')}
                className="text-blue-400 hover:underline font-semibold cursor-pointer"
              >
                Reset pencarian
              </button>
            </div>
          )}
        </nav>

        {/* PINNED BOTTOM FOOTER */}
        <div className="shrink-0 p-2.5 border-t border-slate-800/90 space-y-2 bg-slate-950/40">
          {isOpen ? (
            <>
              <div className="flex items-center justify-between gap-2 px-1 text-[10.5px] text-slate-400">
                <span className="inline-flex items-center gap-1.5 min-w-0 truncate tabular-nums">
                  <HardDrive
                    className={`w-3.5 h-3.5 shrink-0 ${
                      repoStatus?.isClearedZero ? 'text-amber-400' : 'text-emerald-400'
                    }`}
                  />
                  <span className="truncate">
                    {repoStatus?.isClearedZero
                      ? 'Repo Kosong (0)'
                      : repoStatus?.cloudConnected
                        ? 'Cloud & Lokal'
                        : 'Repo Lokal (0,25 dtk)'}
                  </span>
                </span>
                <div className="inline-flex items-center gap-1 shrink-0">
                  <a
                    href="mailto:smanixsurabaya@gmail.com"
                    className="p-1 rounded hover:bg-slate-800 text-blue-400 hover:text-blue-300"
                    title="smanixsurabaya@gmail.com"
                  >
                    <Mail className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href="https://sman9sby.sch.id/"
                    target="_blank"
                    rel="noreferrer"
                    className="p-1 rounded hover:bg-slate-800 text-amber-400 hover:text-amber-300"
                    title="https://sman9sby.sch.id/"
                  >
                    <Globe className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              <button
                type="button"
                onClick={onToggle}
                className="w-full py-1.5 px-2.5 text-[11px] font-medium text-slate-300 hover:text-white bg-slate-800/90 hover:bg-slate-800 rounded-lg border border-slate-700/70 flex items-center justify-between transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <PanelLeftClose className="w-3.5 h-3.5 text-amber-400" />
                  <span>Ciutkan Menu</span>
                </span>
                <span className="font-mono text-[9.5px] bg-slate-900 text-slate-400 px-1.5 py-0.5 rounded">
                  Ctrl+B
                </span>
              </button>
            </>
          ) : (
            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={onToggle}
                title="Perluas Menu Samping (Ctrl+B)"
                className="p-2 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors group relative cursor-pointer"
              >
                <PanelLeftOpen className="w-4 h-4 text-amber-400" />
                <div className="absolute left-full top-1/2 -translate-y-1/2 ml-2.5 px-2.5 py-1 bg-slate-950 text-white text-[11px] rounded shadow-lg border border-slate-700 whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                  Perluas Menu (Ctrl+B)
                </div>
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
