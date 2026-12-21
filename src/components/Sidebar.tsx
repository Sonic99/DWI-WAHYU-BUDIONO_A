import React from 'react';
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
  ShieldCheck,
  Mail,
  HardDrive,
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
  Contact2,
  MapPin,
  Award,
  FileBadge2,
  ClipboardList,
  Save,
  UserCheck,
  FileSignature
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
  };
  onSaveAllAndOpenRepository?: () => void;
  repoStatus?: RepositorySyncStatus;
  prokerTuSubActiveTarget?: 'struktur_tu' | 'tupoksi_staf' | null;
}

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
  const isAllowed = (roles: UserRole[]) => roles.includes(userRole);

  const navItems = [
    {
      id: 'dashboard',
      label: 'Ringkasan Eksekutif',
      shortLabel: 'Beranda',
      icon: LayoutDashboard,
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'surat-masuk',
      label: 'Surat Masuk & Disposisi',
      shortLabel: 'Masuk',
      icon: Inbox,
      badge: counts.disposisiPending > 0 ? `${counts.disposisiPending}` : undefined,
      badgeFull: counts.disposisiPending > 0 ? `${counts.disposisiPending} butuh disposisi` : undefined,
      badgeColor: 'text-amber-400 bg-amber-950/80 border-amber-800',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'surat-keluar',
      label: 'Surat Keluar & Draf',
      shortLabel: 'Keluar',
      icon: Send,
      badge: counts.reviewPending > 0 ? `${counts.reviewPending}` : undefined,
      badgeFull: counts.reviewPending > 0 ? `${counts.reviewPending} draf` : undefined,
      badgeColor: 'text-blue-400 bg-blue-950/80 border-blue-800',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek'] as UserRole[]
    },
    {
      id: 'template-ai',
      label: 'Template & AI Ragam Surat',
      shortLabel: 'AI Surat',
      icon: Sparkles,
      badgeFull: 'Gemini AI',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'master-data',
      label: 'Database Siswa, Guru & Tendik',
      shortLabel: 'Master Data',
      icon: GraduationCap,
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek'] as UserRole[]
    },
    {
      id: 'kartu-gtk',
      label: 'Kartu Master Guru & Tendik',
      shortLabel: 'Kartu GTK',
      icon: Contact2,
      badgeFull: 'Profil & Foto',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'struktur-organisasi',
      label: 'Struktur Organisasi Sekolah',
      shortLabel: 'Struktur Org',
      icon: Network,
      badgeFull: 'Bagan & Aturan',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'kehadiran-pegawai',
      label: 'Kehadiran Guru & Karyawan',
      shortLabel: 'Presensi GTK',
      icon: CalendarCheck,
      badgeFull: 'E-Presensi BKD',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'skp-pegawai',
      label: 'SKP & Pembaca Bukti Dukung',
      shortLabel: 'SKP & Bukti',
      icon: Award,
      badgeFull: 'e-Kinerja & Reader',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'cuti-sk',
      label: 'Form Cuti & Pembuatan SK',
      shortLabel: 'Cuti & SK',
      icon: FileBadge2,
      badgeFull: 'Aturan Dinas',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'kontrak-kerja',
      label: 'Kontrak Kerja (PKWT)',
      shortLabel: 'Kontrak',
      icon: FileSignature,
      badgeFull: 'Meterai & Pasal',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek'] as UserRole[]
    },
    {
      id: 'program-kerja-tu',
      label: 'Program Kerja Tata Usaha 2026',
      shortLabel: 'Proker TU',
      icon: ClipboardList,
      badgeFull: 'Rancangan & Agenda',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'program-kerja-tu-struktur',
      label: 'Struktur Organisasi TU',
      shortLabel: 'Struktur TU',
      icon: Network,
      badgeFull: 'Bagan & Tupoksi',
      isSubMenu: true,
      parentId: 'program-kerja-tu',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'program-kerja-tu-tupoksi',
      label: 'Detail Tupoksi Staf TU',
      shortLabel: 'Tupoksi Staf',
      icon: UserCheck,
      badgeFull: 'Sub-Menu TU',
      isSubMenu: true,
      parentId: 'program-kerja-tu',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'buku-induk',
      label: 'Buku Induk Siswa & Kurikulum',
      shortLabel: 'Buku Induk',
      icon: BookMarked,
      badgeFull: 'Kurikulum',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek'] as UserRole[]
    },
    {
      id: 'buku-induk-rapor',
      label: 'Detail Nilai Rapor Per Semester',
      shortLabel: 'Rapor Induk',
      icon: BookOpenCheck,
      badgeFull: 'Smt 1–6',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'kartu-ujian',
      label: 'Kartu Peserta Ulangan',
      shortLabel: 'Kartu Ujian',
      icon: IdCard,
      badgeFull: 'Foto & TTD',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'kartu-panitia',
      label: 'Kartu Panitia & Pengawas',
      shortLabel: 'Panitia',
      icon: BadgeCheck,
      badgeFull: 'ID Petugas',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'izin-ujian',
      label: 'Surat Ijin Masuk Ujian',
      shortLabel: 'Ijin Ujian',
      icon: FileCheck2,
      badgeFull: 'Terlambat',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'tempel-ruang',
      label: 'Tempel Nomor Ruang Ujian',
      shortLabel: 'Tempel Ruang',
      icon: DoorOpen,
      badgeFull: 'Per Tingkat',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'denah-ruang',
      label: 'Denah Ruang Kelas SMAN 9',
      shortLabel: 'Denah Ruang',
      icon: MapPin,
      badgeFull: 'R-1 s.d. R-22',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'daftar-hadir-ujian',
      label: 'Daftar Hadir Siswa & Pengawas',
      shortLabel: 'Daftar Hadir',
      icon: ClipboardCheck,
      badgeFull: 'Sesuai Jadwal',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'berita-acara-ujian',
      label: 'Berita Acara Ulangan (PSAS)',
      shortLabel: 'Berita Acara',
      icon: ScrollText,
      badgeFull: 'Form & Blanko',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'buku-agenda',
      label: 'Buku Agenda Persuratan',
      shortLabel: 'Agenda',
      icon: BookOpen,
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek'] as UserRole[]
    },
    {
      id: 'laporan-cetak',
      label: 'Pusat Pelaporan & Cetak',
      shortLabel: 'Cetak',
      icon: Printer,
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'backup-restore',
      label: 'Repositori Penyimpanan Data',
      shortLabel: 'Repositori',
      icon: Database,
      badgeFull: 'Backup & Nol',
      roles: ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as UserRole[]
    },
    {
      id: 'manajemen-pengguna',
      label: 'Manajemen Hak Akses',
      shortLabel: 'Akses',
      icon: Users,
      roles: ['admin_tu'] as UserRole[]
    },
    {
      id: 'profil-sekolah',
      label: 'Profil & Konfigurasi Kop',
      shortLabel: 'Profil',
      icon: Building2,
      roles: ['admin_tu'] as UserRole[]
    },
    {
      id: 'audit-log',
      label: 'Log Aktivitas & Keamanan',
      shortLabel: 'Audit',
      icon: FileText,
      roles: ['admin_tu'] as UserRole[]
    }
  ];

  return (
    <>
      {/* Mobile Backdrop Overlay (Strictly hidden during print) */}
      {isOpen && (
        <div 
          onClick={onToggle}
          className="no-print print:hidden fixed inset-0 z-30 bg-slate-950/60 backdrop-blur-xs md:hidden transition-opacity"
          aria-hidden="true"
        />
      )}

      {/* Main Collapsible Sidebar */}
      <aside 
        className={`no-print print:hidden relative z-30 shrink-0 bg-slate-900 border-r border-slate-800 text-slate-300 flex flex-col justify-between select-none transition-all duration-300 ease-in-out ${
          isOpen ? 'w-64' : 'w-18'
        } ${
          // On mobile: off-canvas drawer
          isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        {/* Floating Dynamic Edge Toggle Button */}
        <button
          onClick={onToggle}
          title={isOpen ? 'Ciutkan Menu Samping (B)' : 'Perluas Menu Samping (B)'}
          className="hidden md:flex absolute -right-3.5 top-5 z-40 w-7 h-7 bg-slate-800 hover:bg-slate-700 text-amber-400 hover:text-amber-300 border border-slate-700 rounded-full shadow-md items-center justify-center transition-all hover:scale-105 active:scale-95 group"
        >
          {isOpen ? (
            <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
          ) : (
            <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          )}
        </button>

        {/* Top Navigation Items */}
        <div className="py-4 px-2 space-y-4 overflow-y-auto">
          {/* Section Title (Only in Expanded Mode) */}
          {isOpen ? (
            <div className="px-3 pb-1 text-[11px] font-semibold tracking-wider uppercase text-slate-400 flex items-center justify-between">
              <span>Menu Tata Usaha</span>
              <span className="text-[9px] font-mono bg-slate-800 text-amber-400 px-1 py-0.5 rounded">
                SMANIX
              </span>
            </div>
          ) : (
            <div className="h-4 flex items-center justify-center">
              <div className="w-5 h-0.5 bg-slate-800 rounded"></div>
            </div>
          )}

          {/* Navigation Links */}
          <nav className="space-y-1">
            {onSaveAllAndOpenRepository && (
              <div className="relative group pb-1 mb-1 border-b border-slate-800/80">
                <button
                  type="button"
                  onClick={onSaveAllAndOpenRepository}
                  title="Simpan seluruh data sekarang & buka Repositori Penyimpanan Data"
                  className={`w-full flex items-center rounded-lg transition-all cursor-pointer ${
                    isOpen
                      ? 'justify-between px-3 py-2 text-xs font-bold'
                      : 'justify-center p-2.5 text-xs'
                  } bg-emerald-700/90 hover:bg-emerald-600 text-white shadow-sm`}
                >
                  <div className="flex items-center gap-3 truncate">
                    <Save className="w-4 h-4 shrink-0 text-emerald-200" />
                    {isOpen && <span className="truncate">Simpan Data Keseluruhan</span>}
                  </div>
                  {isOpen && (
                    <span className="text-[10px] font-mono text-emerald-100 pl-1 shrink-0 tabular-nums">
                      0,25 dtk
                    </span>
                  )}
                </button>
                {!isOpen && (
                  <div className="absolute left-full top-1/2 -translate-y-1/2 ml-2.5 px-2.5 py-1.5 bg-slate-950 text-white text-xs font-medium rounded-md shadow-xl border border-slate-700 whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                    Simpan Data Keseluruhan (0,25 dtk · Repo)
                  </div>
                )}
              </div>
            )}
            {navItems.filter(item => isAllowed(item.roles)).map(item => {
              const Icon = item.icon;
              const isSub = Boolean((item as { isSubMenu?: boolean }).isSubMenu);
              const isActive =
                item.id === 'program-kerja-tu-struktur'
                  ? currentTab === 'program-kerja-tu' && prokerTuSubActiveTarget === 'struktur_tu'
                  : item.id === 'program-kerja-tu-tupoksi'
                    ? currentTab === 'program-kerja-tu' && prokerTuSubActiveTarget === 'tupoksi_staf'
                    : item.id === 'program-kerja-tu'
                      ? currentTab === 'program-kerja-tu' && !prokerTuSubActiveTarget
                      : currentTab === item.id;
              return (
                <div key={item.id} className={`relative group ${isSub && isOpen ? 'pl-4' : ''}`}>
                  <button
                    onClick={() => onNavigate(item.id)}
                    className={`w-full flex items-center rounded-lg transition-all cursor-pointer ${
                      isOpen
                        ? 'justify-between px-3 py-2 text-xs font-medium'
                        : 'justify-center p-2.5 text-xs'
                    } ${
                      isActive
                        ? 'bg-blue-600 text-white font-semibold shadow-md shadow-blue-600/30'
                        : isSub
                          ? 'text-slate-300/90 hover:bg-slate-800/80 hover:text-white border border-slate-800/80'
                          : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-3 truncate">
                      <Icon className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-110 ${
                        isActive ? 'text-white' : 'text-slate-400 group-hover:text-amber-400'
                      }`} />
                      {isOpen && <span className="truncate">{item.label}</span>}
                    </div>

                    {isOpen && item.badgeFull && (
                      <span className="text-[10px] text-slate-300 font-mono pl-1 shrink-0">
                        {item.badgeFull}
                      </span>
                    )}

                    {/* Dot Badge in Collapsed Mode */}
                    {!isOpen && item.badge && (
                      <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                    )}
                  </button>

                  {/* Floating Tooltip in Collapsed Mode */}
                  {!isOpen && (
                    <div className="absolute left-full top-1/2 -translate-y-1/2 ml-2.5 px-2.5 py-1.5 bg-slate-950 text-white text-xs font-medium rounded-md shadow-xl border border-slate-700 whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50 flex items-center gap-2">
                      <span>{item.label}</span>
                      {item.badge && (
                        <span className="text-[10px] font-mono text-amber-400 bg-slate-800 px-1 rounded">
                          {item.badge}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Bottom Section: Status Indicators & Dynamic Mode Toggle */}
        <div className="p-3 border-t border-slate-800 space-y-3 bg-slate-900/50">
          {isOpen ? (
            <>
              {/* Security & Web Status in Expanded Mode */}
              <div className="space-y-1.5 text-xs text-slate-400">
                <div className="flex items-center gap-2">
                  <HardDrive
                    className={`w-3.5 h-3.5 shrink-0 ${
                      repoStatus?.isClearedZero
                        ? 'text-amber-400'
                        : repoStatus?.cloudConnected
                        ? 'text-emerald-400'
                        : 'text-emerald-400'
                    }`}
                  />
                  <span className="truncate text-[11px] tabular-nums">
                    {repoStatus?.isClearedZero
                      ? 'Repositori Kosong (0)'
                      : repoStatus?.cloudConnected
                      ? 'Repo Cloud & Lokal (0,25 dtk)'
                      : 'Repo Internal (0,25 dtk)'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <span className="truncate text-[11px]">smanixsurabaya@gmail.com</span>
                </div>
                <div className="flex items-center gap-2">
                  <Globe className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <a 
                    href="https://sman9surabaya.sch.id" 
                    target="_blank" 
                    rel="noreferrer"
                    className="truncate text-[11px] hover:text-white hover:underline text-slate-300"
                    title="Website resmi SMAN 9 Surabaya"
                  >
                    sman9surabaya.sch.id
                  </a>
                </div>
              </div>

              {/* Dynamic Collapse Button */}
              <button
                onClick={onToggle}
                className="w-full py-1.5 px-2 text-[11px] font-medium text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-800 rounded-md border border-slate-700/60 flex items-center justify-between transition-colors"
              >
                <div className="flex items-center gap-2">
                  <PanelLeftClose className="w-3.5 h-3.5 text-amber-400" />
                  <span>Sembunyikan Menu</span>
                </div>
                <span className="font-mono text-[9px] bg-slate-900 text-slate-400 px-1 rounded">
                  Ctrl+B
                </span>
              </button>
            </>
          ) : (
            // Collapsed Bottom Tooltips
            <div className="flex flex-col items-center gap-2">
              <button
                onClick={onToggle}
                title="Buka Menu Samping Penuh"
                className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors group relative"
              >
                <PanelLeftOpen className="w-4 h-4 text-amber-400" />
                <div className="absolute left-full top-1/2 -translate-y-1/2 ml-2.5 px-2 py-1 bg-slate-950 text-white text-[11px] rounded shadow-lg border border-slate-700 whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                  Perluas Menu
                </div>
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
