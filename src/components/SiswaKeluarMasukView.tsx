import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  UserX,
  GraduationCap,
  HeartHandshake,
  Plus,
  Search,
  Download,
  Printer,
  Pencil,
  Trash2,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  X,
  Save,
  Users,
  RefreshCw,
  ArrowDownLeft,
  ArrowUpRight,
  Filter,
  UploadCloud,
  FileText,
  Eye,
  Paperclip,
  Building2,
  ShieldAlert
} from 'lucide-react';
import {
  MutasiInstansiPenerbit,
  SchoolProfile,
  Siswa,
  SiswaKeluarMasukBundle,
  SiswaKohortBaseline,
  SiswaMutasiKategori,
  SiswaMutasiLampiran,
  SiswaMutasiRecord,
  SiswaMutasiTingkat,
  SuratKeluar,
  User
} from '../types';
import {
  appendAuditLog,
  getStoredSiswaKeluarMasuk,
  saveStoredSiswaKeluarMasuk
} from '../services/storageService';
import {
  deleteBerkasVaultFile,
  formatFileSizeBytes,
  getBerkasVaultFile,
  saveBerkasVaultFile
} from '../services/berkasVaultStorage';
import {
  computeKohortRows,
  countActiveSiswaByTingkat,
  countLiveSiswaByTingkat,
  detectTingkatFromKelas,
  exportSiswaMutasiAndKohortExcel,
  formatTahunAjaran,
  formatTanggalIndo,
  generateMutasiSuratHint,
  getCurrentAcademicYearStart,
  getDefaultJenisDokumenForKategori,
  getLampiranJenisLabel,
  inferTahunKohortMasuk,
  isLampiranRequiredForKategori,
  MUTASI_CATEGORY_META,
  MUTASI_INSTANSI_OPTIONS
} from '../utils/siswaKohortHelpers';
import { SiswaKohortChart } from './SiswaKohortChart';
import { OfficialKopSurat } from './OfficialKopSurat';

interface SiswaKeluarMasukViewProps {
  profile: SchoolProfile;
  currentUser: User;
  siswaList: Siswa[];
  onUpdateSiswa: (list: Siswa[]) => void;
  onSaveToSuratKeluar: (surat: SuratKeluar, isNew: boolean) => void;
}

interface MutasiFormState {
  editId?: string;
  kategori: SiswaMutasiKategori;
  inputMode: 'master' | 'manual';
  siswaId: string;
  siswaSearch: string;
  nisn: string;
  nis: string;
  nama: string;
  jenisKelamin: 'L' | 'P';
  kelas: string;
  tingkat: SiswaMutasiTingkat;
  jurusan: string;
  tahunAjaran: string;
  tahunKohortMasuk: string;
  tanggalKejadian: string;
  nomorSurat: string;
  asalSekolah: string;
  tujuanSekolah: string;
  lembagaPaketC: string;
  alasanDetail: string;
  namaOrtu: string;
  alamat: string;
  catatan: string;
  syncToMaster: boolean;
  recordToSuratKeluar: boolean;
  lampiranInstansiPenerbit: MutasiInstansiPenerbit;
  lampiranNamaInstansi: string;
  lampiranNomorDokumen: string;
  lampiranTanggalDokumen: string;
  existingLampiran?: SiswaMutasiLampiran;
  pendingFile: File | null;
  isSaving: boolean;
  error: string;
}

interface PreviewDocState {
  record: SiswaMutasiRecord;
  lampiran: SiswaMutasiLampiran;
  objectUrl: string | null;
  missingBlob: boolean;
}

const MAX_LAMPIRAN_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_EXT_REGEX = /\.(pdf|jpe?g|png|webp|doc|docx)$/i;

const getCategoryIcon = (kategori: SiswaMutasiKategori) => {
  switch (kategori) {
    case 'mutasi_masuk':
      return ArrowDownLeft;
    case 'mutasi_keluar':
      return ArrowUpRight;
    case 'meninggal':
      return HeartHandshake;
    case 'putus_sekolah':
      return UserX;
    case 'kejar_paket_c':
      return GraduationCap;
  }
};

export const SiswaKeluarMasukView: React.FC<SiswaKeluarMasukViewProps> = ({
  profile,
  currentUser,
  siswaList,
  onUpdateSiswa,
  onSaveToSuratKeluar
}) => {
  const [bundle, setBundle] = useState<SiswaKeluarMasukBundle>(getStoredSiswaKeluarMasuk);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterKategori, setFilterKategori] = useState<'all' | SiswaMutasiKategori>('all');
  const [filterTahunAjaran, setFilterTahunAjaran] = useState<string>('all');
  const [filterKohort, setFilterKohort] = useState<string>('all');
  const [filterTingkat, setFilterTingkat] = useState<'all' | SiswaMutasiTingkat>('all');
  const [formState, setFormState] = useState<MutasiFormState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SiswaMutasiRecord | null>(null);
  const [banner, setBanner] = useState<{ text: string; isError?: boolean } | null>(null);
  const [showPrintMode, setShowPrintMode] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<PreviewDocState | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewDoc?.objectUrl) {
        URL.revokeObjectURL(previewDoc.objectUrl);
      }
    };
  }, [previewDoc]);

  const closePreviewModal = () => {
    if (previewDoc?.objectUrl) {
      URL.revokeObjectURL(previewDoc.objectUrl);
    }
    setPreviewDoc(null);
  };

  const handleOpenLampiranPreview = async (record: SiswaMutasiRecord) => {
    const lampiran = record.lampiranSurat;
    if (!lampiran) return;
    if (previewDoc?.objectUrl) {
      URL.revokeObjectURL(previewDoc.objectUrl);
    }
    const stored = await getBerkasVaultFile(lampiran.id);
    if (!stored) {
      setPreviewDoc({ record, lampiran, objectUrl: null, missingBlob: true });
      return;
    }
    const blob = new Blob([stored.buffer], { type: stored.mimeType || lampiran.mimeType });
    const url = URL.createObjectURL(blob);
    setPreviewDoc({ record, lampiran, objectUrl: url, missingBlob: false });
  };

  const handleDownloadLampiran = async (lampiran: SiswaMutasiLampiran) => {
    const stored = await getBerkasVaultFile(lampiran.id);
    if (!stored) {
      setBanner({
        text: `File "${lampiran.fileName}" tidak ditemukan di penyimpanan perangkat ini. Silakan unggah ulang pada tombol Edit.`,
        isError: true
      });
      return;
    }
    const blob = new Blob([stored.buffer], { type: stored.mimeType || lampiran.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = lampiran.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handlePickLampiranFile = (file: File | null | undefined) => {
    if (!file) return;
    if (!ALLOWED_EXT_REGEX.test(file.name)) {
      setFormState(prev =>
        prev
          ? {
              ...prev,
              error: 'Format file tidak didukung. Unggah file PDF, JPG, PNG, WebP, DOC, atau DOCX.'
            }
          : prev
      );
      return;
    }
    if (file.size > MAX_LAMPIRAN_BYTES) {
      setFormState(prev =>
        prev
          ? {
              ...prev,
              error: `Ukuran file terlalu besar (${formatFileSizeBytes(file.size)}). Maksimal 10 MB.`
            }
          : prev
      );
      return;
    }
    setFormState(prev => (prev ? { ...prev, pendingFile: file, error: '' } : prev));
  };

  const persistBundle = (next: SiswaKeluarMasukBundle) => {
    const stamped: SiswaKeluarMasukBundle = {
      ...next,
      updatedAt: new Date().toISOString()
    };
    saveStoredSiswaKeluarMasuk(stamped);
    setBundle(stamped);
  };

  const kohortRows = useMemo(
    () => computeKohortRows(bundle.records, bundle.kohortBaselines, siswaList),
    [bundle.records, bundle.kohortBaselines, siswaList]
  );

  const activeSiswaCounts = useMemo(() => countActiveSiswaByTingkat(siswaList), [siswaList]);
  const totalActiveSiswa =
    activeSiswaCounts.X + activeSiswaCounts.XI + activeSiswaCounts.XII;

  const summaryCounts = useMemo(() => {
    const out = {
      mutasi_masuk: 0,
      mutasi_keluar: 0,
      meninggal: 0,
      putus_sekolah: 0,
      kejar_paket_c: 0
    };
    bundle.records.forEach(r => {
      out[r.kategori] = (out[r.kategori] || 0) + 1;
    });
    return out;
  }, [bundle.records]);

  const unlinkedMasterExitedCount = useMemo(() => {
    const linkedSiswaIds = new Set(bundle.records.map(r => r.siswaId).filter(Boolean));
    return siswaList.filter(s => {
      const st = String(s.status || 'Aktif').trim().toLowerCase();
      if (st === 'aktif' || st === 'alumni' || st === 'lulus') return false;
      return !linkedSiswaIds.has(s.id);
    }).length;
  }, [siswaList, bundle.records]);

  const availableTahunAjaran = useMemo(() => {
    const set = new Set<string>();
    const currStart = getCurrentAcademicYearStart();
    set.add(formatTahunAjaran(currStart));
    set.add(formatTahunAjaran(currStart - 1));
    bundle.records.forEach(r => {
      if (r.tahunAjaran) set.add(r.tahunAjaran);
    });
    return Array.from(set).sort().reverse();
  }, [bundle.records]);

  const availableKohortYears = useMemo(
    () => kohortRows.map(r => r.tahunMasuk).sort((a, b) => b - a),
    [kohortRows]
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...bundle.records]
      .filter(r => {
        if (filterKategori !== 'all' && r.kategori !== filterKategori) return false;
        if (filterTahunAjaran !== 'all' && r.tahunAjaran !== filterTahunAjaran) return false;
        if (filterKohort !== 'all' && String(r.tahunKohortMasuk) !== filterKohort) return false;
        if (filterTingkat !== 'all' && r.tingkat !== filterTingkat) return false;
        if (!q) return true;
        return (
          r.nama.toLowerCase().includes(q) ||
          r.nisn.toLowerCase().includes(q) ||
          r.nis.toLowerCase().includes(q) ||
          r.kelas.toLowerCase().includes(q) ||
          (r.nomorSurat || '').toLowerCase().includes(q) ||
          (r.asalSekolah || '').toLowerCase().includes(q) ||
          (r.tujuanSekolah || '').toLowerCase().includes(q) ||
          (r.lembagaPaketC || '').toLowerCase().includes(q) ||
          (r.alasanDetail || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const dt = (b.tanggalKejadian || '').localeCompare(a.tanggalKejadian || '');
        if (dt !== 0) return dt;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }, [bundle.records, searchQuery, filterKategori, filterTahunAjaran, filterKohort, filterTingkat]);

  const filteredMasterOptions = useMemo(() => {
    if (!formState) return [];
    const q = formState.siswaSearch.trim().toLowerCase();
    const list = siswaList.filter(s => {
      if (formState.kategori === 'mutasi_masuk') return true;
      const st = String(s.status || 'Aktif').trim().toLowerCase();
      return st === 'aktif' || s.id === formState.siswaId;
    });
    if (!q) return list.slice(0, 60);
    return list
      .filter(
        s =>
          s.nama.toLowerCase().includes(q) ||
          (s.nisn || '').toLowerCase().includes(q) ||
          (s.nis || '').toLowerCase().includes(q) ||
          (s.kelas || '').toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [formState, siswaList]);

  const openActionModal = (kategori: SiswaMutasiKategori, editRecord?: SiswaMutasiRecord) => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const defaultStartYear = getCurrentAcademicYearStart(todayIso);
    const defaultTa = formatTahunAjaran(defaultStartYear);
    const nextSeq = bundle.records.filter(r => r.kategori === kategori).length + 1;
    const yearNum = new Date().getFullYear();

    if (editRecord) {
      setFormState({
        editId: editRecord.id,
        kategori: editRecord.kategori,
        inputMode: editRecord.siswaId ? 'master' : 'manual',
        siswaId: editRecord.siswaId || '',
        siswaSearch: editRecord.nama,
        nisn: editRecord.nisn,
        nis: editRecord.nis,
        nama: editRecord.nama,
        jenisKelamin: editRecord.jenisKelamin,
        kelas: editRecord.kelas,
        tingkat: editRecord.tingkat,
        jurusan: editRecord.jurusan || '',
        tahunAjaran: editRecord.tahunAjaran,
        tahunKohortMasuk: String(editRecord.tahunKohortMasuk),
        tanggalKejadian: editRecord.tanggalKejadian,
        nomorSurat: editRecord.nomorSurat || '',
        asalSekolah: editRecord.asalSekolah || '',
        tujuanSekolah: editRecord.tujuanSekolah || '',
        lembagaPaketC: editRecord.lembagaPaketC || '',
        alasanDetail: editRecord.alasanDetail || '',
        namaOrtu: editRecord.namaOrtu || '',
        alamat: editRecord.alamat || '',
        catatan: editRecord.catatan || '',
        syncToMaster: Boolean(editRecord.syncedToMaster),
        recordToSuratKeluar: false,
        lampiranInstansiPenerbit: editRecord.lampiranSurat?.instansiPenerbit || 'Sekolah',
        lampiranNamaInstansi: editRecord.lampiranSurat?.namaInstansi || '',
        lampiranNomorDokumen: editRecord.lampiranSurat?.nomorDokumen || '',
        lampiranTanggalDokumen:
          editRecord.lampiranSurat?.tanggalDokumen || editRecord.tanggalKejadian || todayIso,
        existingLampiran: editRecord.lampiranSurat,
        pendingFile: null,
        isSaving: false,
        error: ''
      });
      return;
    }

    setFormState({
      kategori,
      inputMode: kategori === 'mutasi_masuk' ? 'manual' : 'master',
      siswaId: '',
      siswaSearch: '',
      nisn: '',
      nis: '',
      nama: '',
      jenisKelamin: 'L',
      kelas: '',
      tingkat: 'X',
      jurusan: '',
      tahunAjaran: defaultTa,
      tahunKohortMasuk: String(inferTahunKohortMasuk(defaultTa, 'X')),
      tanggalKejadian: todayIso,
      nomorSurat: generateMutasiSuratHint(kategori, nextSeq, yearNum),
      asalSekolah: '',
      tujuanSekolah: '',
      lembagaPaketC: '',
      alasanDetail: '',
      namaOrtu: '',
      alamat: '',
      catatan: '',
      syncToMaster: true,
      recordToSuratKeluar: false,
      lampiranInstansiPenerbit: 'Sekolah',
      lampiranNamaInstansi: '',
      lampiranNomorDokumen: '',
      lampiranTanggalDokumen: todayIso,
      existingLampiran: undefined,
      pendingFile: null,
      isSaving: false,
      error: ''
    });
  };

  const handleSelectMasterSiswa = (s: Siswa) => {
    setFormState(prev => {
      if (!prev) return prev;
      const tingkat = detectTingkatFromKelas(s.kelas || s.rombelSaatIni);
      const kohortYear = inferTahunKohortMasuk(prev.tahunAjaran, tingkat);
      return {
        ...prev,
        siswaId: s.id,
        siswaSearch: s.nama,
        nisn: s.nisn || '',
        nis: s.nis || '',
        nama: s.nama || '',
        jenisKelamin: s.jenisKelamin === 'P' ? 'P' : 'L',
        kelas: s.kelas || s.rombelSaatIni || '',
        tingkat,
        jurusan: s.jurusan || '',
        tahunKohortMasuk: String(kohortYear),
        namaOrtu: s.namaOrtu || s.namaAyah || s.namaIbu || '',
        alamat: s.alamat || '',
        error: ''
      };
    });
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState || formState.isSaving) return;

    const cleanNama = formState.nama.trim().toUpperCase();
    if (!cleanNama) {
      setFormState(prev =>
        prev ? { ...prev, error: 'Nama siswa wajib diisi atau dipilih dari Master Data.' } : prev
      );
      return;
    }
    if (!formState.tanggalKejadian) {
      setFormState(prev =>
        prev ? { ...prev, error: 'Tanggal kejadian wajib diisi.' } : prev
      );
      return;
    }
    if (formState.kategori === 'mutasi_keluar' && !formState.tujuanSekolah.trim()) {
      setFormState(prev =>
        prev ? { ...prev, error: 'Sekolah tujuan mutasi keluar wajib diisi.' } : prev
      );
      return;
    }
    if (formState.kategori === 'mutasi_masuk' && !formState.asalSekolah.trim()) {
      setFormState(prev =>
        prev ? { ...prev, error: 'Sekolah asal mutasi masuk wajib diisi.' } : prev
      );
      return;
    }
    if (
      isLampiranRequiredForKategori(formState.kategori) &&
      !formState.pendingFile &&
      !formState.existingLampiran
    ) {
      const docName =
        formState.kategori === 'mutasi_keluar'
          ? 'Surat Diterima di Sekolah Lain'
          : 'Surat Keluar dari Sekolah Lain';
      setFormState(prev =>
        prev
          ? {
              ...prev,
              error: `Wajib melampirkan file ${docName} (diterbitkan oleh Sekolah, Cabdin, atau Dinas Provinsi).`
            }
          : prev
      );
      return;
    }
    if (formState.kategori === 'kejar_paket_c' && !formState.lembagaPaketC.trim()) {
      setFormState(prev =>
        prev ? { ...prev, error: 'Nama PKBM / SKB penyelenggara Kejar Paket C wajib diisi.' } : prev
      );
      return;
    }
    if (formState.kategori === 'putus_sekolah' && !formState.alasanDetail.trim()) {
      setFormState(prev =>
        prev ? { ...prev, error: 'Alasan putus sekolah wajib diisi.' } : prev
      );
      return;
    }

    setFormState(prev => (prev ? { ...prev, isSaving: true, error: '' } : prev));

    // Persist attachment file binary to IndexedDB first
    let nextLampiran: SiswaMutasiLampiran | undefined = formState.existingLampiran
      ? {
          ...formState.existingLampiran,
          jenisDokumen: getDefaultJenisDokumenForKategori(formState.kategori),
          instansiPenerbit: formState.lampiranInstansiPenerbit,
          namaInstansi: formState.lampiranNamaInstansi.trim() || undefined,
          nomorDokumen: formState.lampiranNomorDokumen.trim() || undefined,
          tanggalDokumen: formState.lampiranTanggalDokumen || undefined
        }
      : undefined;

    if (formState.pendingFile) {
      const newLampiranId = `mutasi_doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      try {
        const saved = await saveBerkasVaultFile(newLampiranId, formState.pendingFile);
        const oldId = formState.existingLampiran?.id;
        nextLampiran = {
          id: newLampiranId,
          jenisDokumen: getDefaultJenisDokumenForKategori(formState.kategori),
          instansiPenerbit: formState.lampiranInstansiPenerbit,
          namaInstansi:
            formState.lampiranNamaInstansi.trim() ||
            (formState.lampiranInstansiPenerbit === 'Sekolah'
              ? formState.kategori === 'mutasi_masuk'
                ? formState.asalSekolah.trim()
                : formState.tujuanSekolah.trim()
              : undefined) ||
            undefined,
          nomorDokumen: formState.lampiranNomorDokumen.trim() || undefined,
          tanggalDokumen: formState.lampiranTanggalDokumen || undefined,
          fileName: saved.fileName,
          mimeType: saved.mimeType,
          sizeBytes: saved.sizeBytes,
          hasBinaryBlob: saved.storedInIdb,
          uploadedAt: new Date().toISOString()
        };
        if (oldId && oldId !== newLampiranId) {
          void deleteBerkasVaultFile(oldId);
        }
      } catch {
        setFormState(prev =>
          prev
            ? {
                ...prev,
                isSaving: false,
                error: 'Gagal menyimpan file lampiran. Coba pilih file kembali.'
              }
            : prev
        );
        return;
      }
    }

    const kohortYearNum =
      Number(formState.tahunKohortMasuk) ||
      inferTahunKohortMasuk(formState.tahunAjaran, formState.tingkat);

    const meta = MUTASI_CATEGORY_META[formState.kategori];
    const nowIso = new Date().toISOString();
    const isEdit = Boolean(formState.editId);
    const existingRecord = isEdit
      ? bundle.records.find(r => r.id === formState.editId)
      : undefined;

    let linkedSiswaId = formState.siswaId || undefined;
    let syncedToMaster = false;

    // Sync with Master Data Siswa if checked
    if (formState.syncToMaster) {
      if (formState.kategori === 'mutasi_masuk' && !linkedSiswaId) {
        const newSiswaId = `siswa-mm-${Date.now()}`;
        const newSiswa: Siswa = {
          id: newSiswaId,
          nisn: formState.nisn.trim(),
          nis: formState.nis.trim(),
          nama: cleanNama,
          kelas: formState.kelas.trim() || `${formState.tingkat}-1`,
          jurusan: formState.jurusan.trim() || undefined,
          jenisKelamin: formState.jenisKelamin,
          namaOrtu: formState.namaOrtu.trim() || undefined,
          alamat: formState.alamat.trim() || undefined,
          sekolahAsal: formState.asalSekolah.trim() || undefined,
          status: 'Aktif'
        };
        onUpdateSiswa([newSiswa, ...siswaList]);
        linkedSiswaId = newSiswaId;
        syncedToMaster = true;
      } else if (linkedSiswaId) {
        const updatedMaster = siswaList.map(s => {
          if (s.id !== linkedSiswaId) return s;
          if (formState.kategori === 'mutasi_masuk') {
            return {
              ...s,
              status: 'Aktif',
              jenisKeluar: undefined,
              sekolahAsal: formState.asalSekolah.trim() || s.sekolahAsal
            };
          }
          const tujuanValue =
            formState.kategori === 'kejar_paket_c'
              ? formState.lembagaPaketC.trim()
              : formState.kategori === 'mutasi_keluar'
                ? formState.tujuanSekolah.trim()
                : undefined;
          return {
            ...s,
            status: meta.masterStatus,
            jenisKeluar: meta.masterJenisKeluar,
            tanggalKeluar: formState.tanggalKejadian,
            tujuanMutasi: tujuanValue,
            alasanKeluar:
              formState.alasanDetail.trim() ||
              (formState.kategori === 'meninggal'
                ? 'Meninggal Dunia'
                : formState.kategori === 'kejar_paket_c'
                  ? `Pindah ke pendidikan kesetaraan ${formState.lembagaPaketC.trim()}`
                  : undefined),
            nomorSuratMutasi: formState.nomorSurat.trim() || s.nomorSuratMutasi
          };
        });
        onUpdateSiswa(updatedMaster);
        syncedToMaster = true;
      }
    }

    const record: SiswaMutasiRecord = {
      id: existingRecord?.id || `mut-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      siswaId: linkedSiswaId,
      nisn: formState.nisn.trim(),
      nis: formState.nis.trim(),
      nama: cleanNama,
      jenisKelamin: formState.jenisKelamin,
      kelas: formState.kelas.trim() || formState.tingkat,
      tingkat: formState.tingkat,
      jurusan: formState.jurusan.trim() || undefined,
      tahunAjaran: formState.tahunAjaran,
      tahunKohortMasuk: kohortYearNum,
      kategori: formState.kategori,
      tanggalKejadian: formState.tanggalKejadian,
      nomorSurat: formState.nomorSurat.trim() || undefined,
      asalSekolah: formState.asalSekolah.trim() || undefined,
      tujuanSekolah: formState.tujuanSekolah.trim() || undefined,
      lembagaPaketC: formState.lembagaPaketC.trim() || undefined,
      alasanDetail: formState.alasanDetail.trim() || meta.label,
      namaOrtu: formState.namaOrtu.trim() || undefined,
      alamat: formState.alamat.trim() || undefined,
      statusSebelum: existingRecord?.statusSebelum || (linkedSiswaId ? 'Aktif' : undefined),
      syncedToMaster: syncedToMaster || existingRecord?.syncedToMaster,
      recordedToSuratKeluar:
        formState.recordToSuratKeluar || existingRecord?.recordedToSuratKeluar,
      lampiranSurat: nextLampiran,
      catatan: formState.catatan.trim() || undefined,
      createdAt: existingRecord?.createdAt || nowIso,
      createdBy: existingRecord?.createdBy || currentUser.name,
      updatedAt: nowIso
    };

    // Optionally record to Agenda Surat Keluar
    if (formState.recordToSuratKeluar && !isEdit && record.nomorSurat) {
      const agendaNo = `SK-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
      const tujuanSurat =
        formState.kategori === 'mutasi_keluar'
          ? formState.tujuanSekolah.trim()
          : formState.kategori === 'kejar_paket_c'
            ? formState.lembagaPaketC.trim()
            : formState.kategori === 'mutasi_masuk'
              ? formState.asalSekolah.trim()
              : `Orang Tua / Wali ${cleanNama}`;
      const newSurat: SuratKeluar = {
        id: `sk-mut-${Date.now()}`,
        nomorAgenda: agendaNo,
        nomorSurat: record.nomorSurat,
        tanggalSurat: record.tanggalKejadian,
        tujuan: tujuanSurat || 'Arsip Kesiswaan',
        perihal: `Surat Keterangan ${meta.label} a.n. ${cleanNama} (${record.kelas})`,
        isiRingkas: `${meta.label} peserta didik ${cleanNama} (NISN: ${record.nisn || '-'}, Kelas ${record.kelas}) — ${record.alasanDetail}`,
        sifat: 'Biasa',
        kodeKlasifikasi: '400.3.8',
        namaKlasifikasi: 'Kesiswaan / Mutasi',
        penandatangan: profile.kepalaSekolah,
        nipPenandatangan: profile.nipKepalaSekolah,
        status: 'Diarsipkan',
        lampiran: [],
        tembusan: ['Arsip Buku Induk & Kesiswaan'],
        lokasiFisikArsip: 'Map Mutasi Siswa / Kohort',
        createdAt: nowIso,
        createdBy: currentUser.name
      };
      onSaveToSuratKeluar(newSurat, true);
    }

    const nextRecords = isEdit
      ? bundle.records.map(r => (r.id === record.id ? record : r))
      : [record, ...bundle.records];

    persistBundle({ ...bundle, records: nextRecords });
    appendAuditLog(
      isEdit ? 'EDIT_SISWA_MUTASI' : `CATAT_${record.kategori.toUpperCase()}`,
      `${isEdit ? 'Memperbarui' : 'Mencatat'} ${meta.label} siswa ${cleanNama} (${record.kelas}, Kohort ${record.tahunKohortMasuk}/${record.tahunKohortMasuk + 3}).`
    );

    setBanner({
      text: `${meta.label} atas nama ${cleanNama} berhasil disimpan${syncedToMaster ? ' & disinkronkan ke Master Data Siswa' : ''}.`
    });
    setFormState(null);
  };

  const handleConfirmDelete = (restoreMasterToActive: boolean) => {
    if (!deleteTarget) return;
    if (deleteTarget.lampiranSurat?.id) {
      void deleteBerkasVaultFile(deleteTarget.lampiranSurat.id);
    }
    const nextRecords = bundle.records.filter(r => r.id !== deleteTarget.id);
    persistBundle({ ...bundle, records: nextRecords });

    if (restoreMasterToActive && deleteTarget.siswaId) {
      const updatedMaster = siswaList.map(s => {
        if (s.id !== deleteTarget.siswaId) return s;
        return {
          ...s,
          status: 'Aktif',
          jenisKeluar: undefined,
          tanggalKeluar: undefined,
          tujuanMutasi: undefined,
          alasanKeluar: undefined,
          nomorSuratMutasi: undefined
        };
      });
      onUpdateSiswa(updatedMaster);
    }

    appendAuditLog(
      'HAPUS_SISWA_MUTASI',
      `Menghapus catatan ${MUTASI_CATEGORY_META[deleteTarget.kategori].label} atas nama ${deleteTarget.nama}${restoreMasterToActive ? ' (status dikembalikan ke Aktif)' : ''}.`
    );
    setBanner({
      text: `Catatan ${deleteTarget.nama} dihapus${restoreMasterToActive ? ' dan status siswa dikembalikan ke Aktif' : ''}.`
    });
    setDeleteTarget(null);
  };

  const handleSaveBaseline = (baseline: SiswaKohortBaseline) => {
    const exists = bundle.kohortBaselines.some(
      b => b.id === baseline.id || b.tahunMasuk === baseline.tahunMasuk
    );
    const nextBaselines = exists
      ? bundle.kohortBaselines.map(b =>
          b.id === baseline.id || b.tahunMasuk === baseline.tahunMasuk ? baseline : b
        )
      : [...bundle.kohortBaselines, baseline];
    persistBundle({ ...bundle, kohortBaselines: nextBaselines });
    setBanner({
      text: `Data awal ${baseline.labelAngkatan} (${baseline.jumlahAwalX} siswa) berhasil disimpan.`
    });
  };

  const handleDeleteBaseline = (id: string) => {
    const nextBaselines = bundle.kohortBaselines.filter(b => b.id !== id);
    persistBundle({ ...bundle, kohortBaselines: nextBaselines });
    setBanner({ text: 'Pengaturan baseline angkatan dihapus (kembali otomatis).' });
  };

  const handleQuickSyncBaselinesFromMaster = () => {
    const live = countLiveSiswaByTingkat(siswaList);
    const currStart = getCurrentAcademicYearStart();
    const nowIso = new Date().toISOString();

    const targets: Array<{ tahunMasuk: number; count: number; note: string }> = [
      { tahunMasuk: currStart, count: live.X, note: 'Disinkronkan dari Master Data Kelas X' },
      { tahunMasuk: currStart - 1, count: live.XI, note: 'Disinkronkan dari Master Data Kelas XI' },
      { tahunMasuk: currStart - 2, count: live.XII, note: 'Disinkronkan dari Master Data Kelas XII' }
    ];

    const merged = [...bundle.kohortBaselines];
    targets.forEach(t => {
      const idx = merged.findIndex(b => b.tahunMasuk === t.tahunMasuk);
      const item: SiswaKohortBaseline = {
        id: idx >= 0 ? merged[idx].id : `kht-${t.tahunMasuk}`,
        tahunMasuk: t.tahunMasuk,
        labelAngkatan: `Angkatan ${t.tahunMasuk}/${t.tahunMasuk + 3}`,
        jumlahAwalX: t.count,
        overrideAwalXI: idx >= 0 ? merged[idx].overrideAwalXI : undefined,
        overrideAwalXII: idx >= 0 ? merged[idx].overrideAwalXII : undefined,
        jumlahLulus: idx >= 0 ? merged[idx].jumlahLulus : undefined,
        catatan: t.note,
        updatedAt: nowIso
      };
      if (idx >= 0) merged[idx] = item;
      else merged.push(item);
    });

    persistBundle({ ...bundle, kohortBaselines: merged });
    setBanner({
      text: `Jumlah awal kohort aktif disinkronkan dari Master Data Siswa (X: ${live.X}, XI: ${live.XI}, XII: ${live.XII}).`
    });
  };

  const handlePullUnlinkedFromMaster = () => {
    const linkedSiswaIds = new Set(bundle.records.map(r => r.siswaId).filter(Boolean));
    const currStart = getCurrentAcademicYearStart();
    const nowIso = new Date().toISOString();
    const imported: SiswaMutasiRecord[] = [];

    siswaList.forEach(s => {
      const st = String(s.status || 'Aktif').trim().toLowerCase();
      if (st === 'aktif' || st === 'alumni' || st === 'lulus') return;
      if (linkedSiswaIds.has(s.id)) return;

      let kategori: SiswaMutasiKategori = 'mutasi_keluar';
      if (st.includes('meninggal') || s.jenisKeluar === 'Meninggal Dunia') kategori = 'meninggal';
      else if (st.includes('paket') || s.jenisKeluar === 'Kejar Paket C') kategori = 'kejar_paket_c';
      else if (
        st.includes('putus') ||
        st.includes('berhenti') ||
        s.jenisKeluar === 'Putus Sekolah' ||
        s.jenisKeluar === 'Berhenti Sekolah'
      ) {
        kategori = 'putus_sekolah';
      }

      const tingkat = detectTingkatFromKelas(s.kelas || s.rombelSaatIni);
      const tgl = s.tanggalKeluar || nowIso.slice(0, 10);
      const taStart = getCurrentAcademicYearStart(tgl) || currStart;
      const ta = formatTahunAjaran(taStart);

      imported.push({
        id: `mut-sync-${s.id}-${Date.now()}`,
        siswaId: s.id,
        nisn: s.nisn || '',
        nis: s.nis || '',
        nama: s.nama,
        jenisKelamin: s.jenisKelamin === 'P' ? 'P' : 'L',
        kelas: s.kelas || s.rombelSaatIni || tingkat,
        tingkat,
        jurusan: s.jurusan,
        tahunAjaran: ta,
        tahunKohortMasuk: inferTahunKohortMasuk(ta, tingkat),
        kategori,
        tanggalKejadian: tgl,
        nomorSurat: s.nomorSuratMutasi,
        tujuanSekolah: kategori === 'mutasi_keluar' ? s.tujuanMutasi : undefined,
        lembagaPaketC: kategori === 'kejar_paket_c' ? s.tujuanMutasi : undefined,
        alasanDetail: s.alasanKeluar || MUTASI_CATEGORY_META[kategori].label,
        namaOrtu: s.namaOrtu,
        alamat: s.alamat,
        statusSebelum: 'Aktif',
        syncedToMaster: true,
        createdAt: nowIso,
        createdBy: 'Sinkronisasi Master Data',
        updatedAt: nowIso
      });
    });

    if (imported.length === 0) {
      setBanner({ text: 'Tidak ada data siswa keluar baru di Master Data untuk ditarik.' });
      return;
    }

    persistBundle({ ...bundle, records: [...imported, ...bundle.records] });
    appendAuditLog(
      'SINKRON_SISWA_MUTASI',
      `Menarik ${imported.length} riwayat siswa keluar dari Master Data ke buku mutasi & kohort.`
    );
    setBanner({
      text: `Berhasil menarik ${imported.length} data siswa keluar dari Master Data ke register & bagan kohort.`
    });
  };

  const handleTriggerPrint = () => {
    setShowPrintMode(true);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  return (
    <div className="space-y-5">
      {/* Main Screen UI (hidden when print sheet is active and printing) */}
      <div className={showPrintMode ? 'space-y-5 print:hidden' : 'space-y-5'}>
        {/* Header Card + 4 Required Action Buttons */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10.5px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                  Kesiswaan &amp; Kohort
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  {profile.namaSekolah}
                </span>
              </div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
                Siswa Keluar Masuk &amp; Bagan Kohort
              </h1>
              <p className="text-xs text-slate-600 mt-0.5">
                Pencatatan resmi mutasi masuk/keluar, meninggal dunia, putus sekolah, dan perpindahan ke Kejar Paket C yang terhubung ke bagan kohort tahun ke tahun.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {unlinkedMasterExitedCount > 0 && (
                <button
                  type="button"
                  onClick={handlePullUnlinkedFromMaster}
                  className="px-3 py-2 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Tarik {unlinkedMasterExitedCount} dari Master</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  exportSiswaMutasiAndKohortExcel(
                    filteredRecords,
                    kohortRows,
                    profile.namaSekolah
                  )
                }
                className="px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Ekspor Excel</span>
              </button>
              <button
                type="button"
                onClick={handleTriggerPrint}
                className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-blue-700" />
                <span>Cetak Laporan</span>
              </button>
            </div>
          </div>

          {/* Primary Action Buttons: Mutasi, Meninggal, Putus Sekolah, Ikut Kejar Paket C */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => openActionModal('mutasi_keluar')}
              className="px-4 py-2.5 text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white rounded-lg shadow-xs flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
              <span>Mutasi (Masuk / Keluar)</span>
            </button>

            <button
              type="button"
              onClick={() => openActionModal('meninggal')}
              className="px-4 py-2.5 text-xs font-bold bg-slate-800 hover:bg-slate-900 text-white rounded-lg shadow-xs flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
            >
              <HeartHandshake className="w-4 h-4" />
              <span>Meninggal</span>
            </button>

            <button
              type="button"
              onClick={() => openActionModal('putus_sekolah')}
              className="px-4 py-2.5 text-xs font-bold bg-rose-700 hover:bg-rose-800 text-white rounded-lg shadow-xs flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
            >
              <UserX className="w-4 h-4" />
              <span>Putus Sekolah</span>
            </button>

            <button
              type="button"
              onClick={() => openActionModal('kejar_paket_c')}
              className="px-4 py-2.5 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-lg shadow-xs flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
            >
              <GraduationCap className="w-4 h-4" />
              <span>Ikut Kejar Paket C</span>
            </button>

            <button
              type="button"
              onClick={() => openActionModal('mutasi_masuk')}
              className="px-3.5 py-2.5 text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Catat Mutasi Masuk</span>
            </button>
          </div>
        </div>

        {/* Status Banner */}
        {banner && (
          <div
            className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-2 ${
              banner.isError
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {banner.isError ? (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              )}
              <span className="font-medium">{banner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* KPI Summary Cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span>Siswa Aktif</span>
              <Users className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
              {totalActiveSiswa.toLocaleString('id-ID')}
            </div>
            <div className="text-[10.5px] text-slate-500 mt-0.5 tabular-nums">
              X:{activeSiswaCounts.X} · XI:{activeSiswaCounts.XI} · XII:{activeSiswaCounts.XII}
            </div>
          </div>

          {(
            [
              'mutasi_masuk',
              'mutasi_keluar',
              'meninggal',
              'putus_sekolah',
              'kejar_paket_c'
            ] as SiswaMutasiKategori[]
          ).map(cat => {
            const meta = MUTASI_CATEGORY_META[cat];
            const Icon = getCategoryIcon(cat);
            const isSelected = filterKategori === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterKategori(isSelected ? 'all' : cat)}
                className={`text-left bg-white border rounded-xl p-3.5 shadow-2xs transition-all cursor-pointer ${
                  isSelected
                    ? 'border-blue-600 ring-2 ring-blue-100'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                  <span className="truncate">{meta.shortLabel}</span>
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                </div>
                <div
                  className="text-2xl font-extrabold mt-1 tabular-nums"
                  style={{ color: meta.colorHex }}
                >
                  {summaryCounts[cat].toLocaleString('id-ID')}
                </div>
                <div className="text-[10.5px] text-slate-500 mt-0.5">
                  {isSelected ? 'Filter aktif (klik reset)' : 'Klik untuk filter tabel'}
                </div>
              </button>
            );
          })}
        </div>

        {/* Year-to-Year Cohort Diagram, Chart & Matrix */}
        <SiswaKohortChart
          kohortRows={kohortRows}
          baselines={bundle.kohortBaselines}
          onSaveBaseline={handleSaveBaseline}
          onDeleteBaseline={handleDeleteBaseline}
          onQuickSyncFromMaster={handleQuickSyncBaselinesFromMaster}
        />

        {/* Register Table of Recorded Events */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-slate-600" />
              <h2 className="text-sm font-bold text-slate-900">
                Buku Register Siswa Keluar Masuk
              </h2>
              <span className="text-[10.5px] font-mono px-2 py-0.5 rounded bg-slate-200/80 text-slate-700 tabular-nums">
                {filteredRecords.length} / {bundle.records.length} data
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Cari nama, NISN, sekolah, surat..."
                  className="pl-8 pr-3 py-1.5 border border-slate-300 rounded-lg bg-white w-56 focus:outline-none focus:border-blue-600"
                />
              </div>

              <select
                value={filterKategori}
                onChange={e => setFilterKategori(e.target.value as 'all' | SiswaMutasiKategori)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-medium text-slate-700"
              >
                <option value="all">Semua Kategori</option>
                <option value="mutasi_masuk">Mutasi Masuk</option>
                <option value="mutasi_keluar">Mutasi Keluar</option>
                <option value="meninggal">Meninggal Dunia</option>
                <option value="putus_sekolah">Putus Sekolah</option>
                <option value="kejar_paket_c">Ikut Kejar Paket C</option>
              </select>

              <select
                value={filterTahunAjaran}
                onChange={e => setFilterTahunAjaran(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-medium text-slate-700"
              >
                <option value="all">Semua TA</option>
                {availableTahunAjaran.map(ta => (
                  <option key={ta} value={ta}>
                    TA {ta}
                  </option>
                ))}
              </select>

              <select
                value={filterKohort}
                onChange={e => setFilterKohort(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-medium text-slate-700"
              >
                <option value="all">Semua Kohort</option>
                {availableKohortYears.map(yr => (
                  <option key={yr} value={String(yr)}>
                    Angkatan {yr}/{yr + 3}
                  </option>
                ))}
              </select>

              <select
                value={filterTingkat}
                onChange={e => setFilterTingkat(e.target.value as 'all' | SiswaMutasiTingkat)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-medium text-slate-700"
              >
                <option value="all">Semua Tingkat</option>
                <option value="X">Kelas X</option>
                <option value="XI">Kelas XI</option>
                <option value="XII">Kelas XII</option>
              </select>
            </div>
          </div>

          {filteredRecords.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2">
              <Users className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-semibold text-slate-700">
                Belum ada catatan siswa keluar masuk yang sesuai filter
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Gunakan tombol <strong>Mutasi</strong>, <strong>Meninggal</strong>,{' '}
                <strong>Putus Sekolah</strong>, atau <strong>Ikut Kejar Paket C</strong> di bagian atas untuk menambahkan catatan baru.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 text-[11px] uppercase tracking-wide border-b border-slate-200">
                    <th className="px-3 py-2.5 text-left">Tanggal</th>
                    <th className="px-3 py-2.5 text-left">Kategori</th>
                    <th className="px-3 py-2.5 text-left">Siswa (NISN / NIS)</th>
                    <th className="px-3 py-2.5 text-left">Kelas / Kohort</th>
                    <th className="px-3 py-2.5 text-left">Asal / Tujuan / PKBM &amp; Alasan</th>
                    <th className="px-3 py-2.5 text-left">Lampiran Surat</th>
                    <th className="px-3 py-2.5 text-left">No. Surat</th>
                    <th className="px-3 py-2.5 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredRecords.map(r => {
                    const meta = MUTASI_CATEGORY_META[r.kategori];
                    const Icon = getCategoryIcon(r.kategori);
                    const institutionLabel =
                      r.kategori === 'mutasi_masuk'
                        ? r.asalSekolah
                          ? `Dari: ${r.asalSekolah}`
                          : ''
                        : r.kategori === 'kejar_paket_c'
                          ? r.lembagaPaketC
                            ? `PKBM/SKB: ${r.lembagaPaketC}`
                            : ''
                          : r.tujuanSekolah
                            ? `Ke: ${r.tujuanSekolah}`
                            : '';

                    return (
                      <tr key={r.id} className="hover:bg-slate-50/80 align-top">
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="font-semibold text-slate-900">
                            {formatTanggalIndo(r.tanggalKejadian)}
                          </div>
                          <div className="text-[10.5px] text-slate-500">TA {r.tahunAjaran}</div>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-bold ${meta.badgeBg} ${meta.badgeText} ${meta.badgeBorder}`}
                          >
                            <Icon className="w-3 h-3" />
                            <span>{meta.shortLabel}</span>
                          </span>
                          {r.syncedToMaster && (
                            <div className="text-[10px] text-emerald-700 mt-0.5">
                              Sinkron Master
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-bold text-slate-900">{r.nama}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {r.nisn || '-'} / {r.nis || '-'} · {r.jenisKelamin}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="font-semibold text-slate-800">
                            {r.kelas}{' '}
                            <span className="text-slate-400 font-normal">({r.tingkat})</span>
                          </div>
                          <div className="text-[10.5px] text-blue-700 font-medium">
                            Kohort {r.tahunKohortMasuk}/{r.tahunKohortMasuk + 3}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 max-w-[260px]">
                          {institutionLabel && (
                            <div className="font-semibold text-slate-800">{institutionLabel}</div>
                          )}
                          <div className="text-slate-600">{r.alasanDetail || '-'}</div>
                        </td>
                        <td className="px-3 py-2.5 max-w-[220px]">
                          {r.lampiranSurat ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1 flex-wrap">
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-800 text-[10px] font-bold">
                                  <Building2 className="w-2.5 h-2.5" />
                                  <span>{r.lampiranSurat.instansiPenerbit}</span>
                                </span>
                                <span className="text-[10px] text-slate-400 font-mono">
                                  {formatFileSizeBytes(r.lampiranSurat.sizeBytes)}
                                </span>
                              </div>
                              <div
                                className="text-[11px] font-medium text-slate-700 truncate flex items-center gap-1"
                                title={r.lampiranSurat.fileName}
                              >
                                <Paperclip className="w-3 h-3 text-slate-400 shrink-0" />
                                <span className="truncate">{r.lampiranSurat.fileName}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleOpenLampiranPreview(r)}
                                  className="text-[10.5px] font-semibold text-blue-700 hover:text-blue-900 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>Lihat</span>
                                </button>
                                <span className="text-slate-300">·</span>
                                <button
                                  type="button"
                                  onClick={() => void handleDownloadLampiran(r.lampiranSurat!)}
                                  className="text-[10.5px] font-semibold text-emerald-700 hover:text-emerald-900 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>Unduh</span>
                                </button>
                              </div>
                            </div>
                          ) : isLampiranRequiredForKategori(r.kategori) ? (
                            <button
                              type="button"
                              onClick={() => openActionModal(r.kategori, r)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-[10.5px] font-bold cursor-pointer"
                              title="Unggah file surat diterima / surat keluar dari Sekolah, Cabdin, atau Dinas Provinsi"
                            >
                              <ShieldAlert className="w-3 h-3 text-amber-700 shrink-0" />
                              <span>Wajib Unggah</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">-</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap font-mono text-[11px] text-slate-700">
                          {r.nomorSurat || '-'}
                        </td>
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openActionModal(r.kategori, r)}
                              className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                              title="Edit catatan"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(r)}
                              className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded cursor-pointer"
                              title="Hapus / pulihkan status siswa"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* PRINT-ONLY OFFICIAL REPORT SHEET */}
      <div className={`${showPrintMode ? 'hidden print:block' : 'hidden'} bg-white text-black p-4 space-y-5`}>
        <OfficialKopSurat profile={profile} compact />
        <div className="text-center space-y-0.5">
          <h2 className="text-sm font-black uppercase underline">
            LAPORAN SISWA KELUAR MASUK &amp; BAGAN KOHORT TAHUNAN
          </h2>
          <p className="text-[11px]">
            Dicetak pada {formatTanggalIndo(new Date().toISOString().slice(0, 10))} · Total Data Tercatat:{' '}
            {filteredRecords.length} siswa
          </p>
        </div>

        {/* Ringkasan Bagan Kohort */}
        <div>
          <div className="text-[11px] font-bold uppercase mb-1.5">
            I. Ringkasan Bagan Kohort Peserta Didik (Tahun ke Tahun)
          </div>
          <table className="w-full text-[9.5px] border-collapse border border-black">
            <thead>
              <tr className="bg-slate-200">
                <th className="border border-black px-1.5 py-1 text-left">Angkatan</th>
                <th className="border border-black px-1 py-1 text-right">Awal X</th>
                <th className="border border-black px-1 py-1 text-right">Akhir X</th>
                <th className="border border-black px-1 py-1 text-right">Akhir XI</th>
                <th className="border border-black px-1 py-1 text-right">Akhir XII / Lulus</th>
                <th className="border border-black px-1 py-1 text-right">Masuk</th>
                <th className="border border-black px-1 py-1 text-right">Mutasi Klr</th>
                <th className="border border-black px-1 py-1 text-right">Meninggal</th>
                <th className="border border-black px-1 py-1 text-right">Putus</th>
                <th className="border border-black px-1 py-1 text-right">Paket C</th>
                <th className="border border-black px-1 py-1 text-right">Retensi</th>
              </tr>
            </thead>
            <tbody>
              {kohortRows.map(row => (
                <tr key={row.tahunMasuk}>
                  <td className="border border-black px-1.5 py-1 font-semibold">
                    {row.labelAngkatan}
                  </td>
                  <td className="border border-black px-1 py-1 text-right">{row.kelasX.awal}</td>
                  <td className="border border-black px-1 py-1 text-right">{row.kelasX.akhir}</td>
                  <td className="border border-black px-1 py-1 text-right">{row.kelasXI.akhir}</td>
                  <td className="border border-black px-1 py-1 text-right font-bold">
                    {row.siswaLulus}
                  </td>
                  <td className="border border-black px-1 py-1 text-right">
                    {row.totalMutasiMasuk}
                  </td>
                  <td className="border border-black px-1 py-1 text-right">
                    {row.totalMutasiKeluar}
                  </td>
                  <td className="border border-black px-1 py-1 text-right">
                    {row.totalMeninggal}
                  </td>
                  <td className="border border-black px-1 py-1 text-right">
                    {row.totalPutusSekolah}
                  </td>
                  <td className="border border-black px-1 py-1 text-right">
                    {row.totalKejarPaketC}
                  </td>
                  <td className="border border-black px-1 py-1 text-right font-semibold">
                    {row.angkaBertahanPersen}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Rincian Register Mutasi */}
        <div>
          <div className="text-[11px] font-bold uppercase mb-1.5">
            II. Daftar Siswa Keluar Masuk
          </div>
          <table className="w-full text-[9.5px] border-collapse border border-black">
            <thead>
              <tr className="bg-slate-200">
                <th className="border border-black px-1 py-1">No</th>
                <th className="border border-black px-1.5 py-1 text-left">Tanggal</th>
                <th className="border border-black px-1.5 py-1 text-left">Kategori</th>
                <th className="border border-black px-1.5 py-1 text-left">Nama Siswa</th>
                <th className="border border-black px-1 py-1 text-left">NISN</th>
                <th className="border border-black px-1 py-1 text-left">Kelas</th>
                <th className="border border-black px-1.5 py-1 text-left">Asal / Tujuan / PKBM</th>
                <th className="border border-black px-1.5 py-1 text-left">Lampiran &amp; Penerbit</th>
                <th className="border border-black px-1.5 py-1 text-left">Alasan / No. Surat</th>
              </tr>
            </thead>
            <tbody>
              {filteredRecords.map((r, i) => (
                <tr key={r.id}>
                  <td className="border border-black px-1 py-1 text-center">{i + 1}</td>
                  <td className="border border-black px-1.5 py-1">
                    {formatTanggalIndo(r.tanggalKejadian)}
                  </td>
                  <td className="border border-black px-1.5 py-1">
                    {MUTASI_CATEGORY_META[r.kategori].label}
                  </td>
                  <td className="border border-black px-1.5 py-1 font-semibold">{r.nama}</td>
                  <td className="border border-black px-1 py-1">{r.nisn || '-'}</td>
                  <td className="border border-black px-1 py-1">{r.kelas}</td>
                  <td className="border border-black px-1.5 py-1">
                    {r.asalSekolah || r.lembagaPaketC || r.tujuanSekolah || '-'}
                  </td>
                  <td className="border border-black px-1.5 py-1">
                    {r.lampiranSurat
                      ? `${r.lampiranSurat.instansiPenerbit}: ${r.lampiranSurat.fileName}`
                      : isLampiranRequiredForKategori(r.kategori)
                        ? 'Belum dilampirkan'
                        : '-'}
                  </td>
                  <td className="border border-black px-1.5 py-1">
                    {r.alasanDetail}
                    {r.nomorSurat ? ` (${r.nomorSurat})` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Tanda Tangan Kepala Sekolah */}
        <div className="flex justify-end pt-6 text-[11px]">
          <div className="text-left min-w-[240px]">
            <div>
              {profile.kota}, {formatTanggalIndo(new Date().toISOString().slice(0, 10))}
            </div>
            <div className="mt-0.5">Kepala {profile.namaSekolah},</div>
            <div className="h-16" />
            <div className="font-bold underline">{profile.kepalaSekolah}</div>
            <div>NIP. {profile.nipKepalaSekolah}</div>
          </div>
        </div>
      </div>

      {/* ACTION MODAL (Mutasi / Meninggal / Putus Sekolah / Kejar Paket C) */}
      {formState && (
        <div className="no-print print:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded border text-[10.5px] font-bold ${MUTASI_CATEGORY_META[formState.kategori].badgeBg} ${MUTASI_CATEGORY_META[formState.kategori].badgeText} ${MUTASI_CATEGORY_META[formState.kategori].badgeBorder}`}
                  >
                    {MUTASI_CATEGORY_META[formState.kategori].label}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900">
                    {formState.editId ? 'Edit Catatan Siswa' : 'Catat Peristiwa Siswa'}
                  </h3>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {MUTASI_CATEGORY_META[formState.kategori].description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormState(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Category Switcher (especially handy for Mutasi Keluar <-> Mutasi Masuk) */}
            {!formState.editId && (
              <div className="px-5 py-2.5 bg-white border-b border-slate-100 flex flex-wrap gap-1.5 shrink-0">
                {(
                  [
                    'mutasi_keluar',
                    'mutasi_masuk',
                    'meninggal',
                    'putus_sekolah',
                    'kejar_paket_c'
                  ] as SiswaMutasiKategori[]
                ).map(cat => {
                  const active = formState.kategori === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        setFormState(prev =>
                          prev
                            ? {
                                ...prev,
                                kategori: cat,
                                inputMode: cat === 'mutasi_masuk' ? 'manual' : prev.inputMode,
                                nomorSurat: generateMutasiSuratHint(
                                  cat,
                                  bundle.records.filter(r => r.kategori === cat).length + 1,
                                  new Date().getFullYear()
                                ),
                                error: ''
                              }
                            : prev
                        )
                      }
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {MUTASI_CATEGORY_META[cat].shortLabel}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Form Body */}
            <form
              onSubmit={handleSubmitForm}
              className="p-5 overflow-y-auto flex-1 space-y-4 text-xs"
            >
              {formState.error && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-medium flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formState.error}</span>
                </div>
              )}

              {/* Input source toggle */}
              <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-lg w-fit">
                <button
                  type="button"
                  onClick={() =>
                    setFormState(prev => (prev ? { ...prev, inputMode: 'master' } : prev))
                  }
                  className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                    formState.inputMode === 'master'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  Pilih dari Master Data Siswa
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFormState(prev =>
                      prev ? { ...prev, inputMode: 'manual', siswaId: '' } : prev
                    )
                  }
                  className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                    formState.inputMode === 'manual'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  Input Manual
                </button>
              </div>

              {/* Searchable Master Siswa Picker */}
              {formState.inputMode === 'master' && (
                <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200 space-y-2">
                  <label className="block font-bold text-blue-950">
                    Cari &amp; Pilih Siswa dari Master Data ({siswaList.length} siswa)
                  </label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={formState.siswaSearch}
                      onChange={e =>
                        setFormState(prev =>
                          prev ? { ...prev, siswaSearch: e.target.value } : prev
                        )
                      }
                      placeholder="Ketik nama, NISN, atau kelas..."
                      className="w-full pl-8 pr-3 py-2 bg-white border border-blue-200 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div className="max-h-36 overflow-y-auto divide-y divide-blue-100 bg-white border border-blue-200 rounded-lg">
                    {filteredMasterOptions.length === 0 ? (
                      <div className="p-2.5 text-center text-slate-500">
                        Siswa tidak ditemukan. Gunakan mode <strong>Input Manual</strong>.
                      </div>
                    ) : (
                      filteredMasterOptions.map(s => {
                        const selected = s.id === formState.siswaId;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => handleSelectMasterSiswa(s)}
                            className={`w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 hover:bg-blue-50 cursor-pointer ${
                              selected ? 'bg-blue-100/80 font-bold' : ''
                            }`}
                          >
                            <span className="truncate text-slate-900">{s.nama}</span>
                            <span className="text-[10.5px] font-mono text-slate-500 shrink-0">
                              {s.kelas} · {s.nisn || s.nis || '-'}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* Student Identity Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama Lengkap Siswa *
                  </label>
                  <input
                    type="text"
                    value={formState.nama}
                    onChange={e =>
                      setFormState(prev =>
                        prev ? { ...prev, nama: e.target.value, error: '' } : prev
                      )
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg uppercase focus:outline-none focus:border-blue-600"
                    placeholder="NAMA LENGKAP SISWA"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NISN</label>
                  <input
                    type="text"
                    value={formState.nisn}
                    onChange={e =>
                      setFormState(prev => (prev ? { ...prev, nisn: e.target.value } : prev))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                    placeholder="009xxxxxxx"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    NIS / Induk &amp; Jenis Kelamin
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={formState.nis}
                      onChange={e =>
                        setFormState(prev => (prev ? { ...prev, nis: e.target.value } : prev))
                      }
                      className="flex-1 px-3 py-2 border border-slate-300 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                      placeholder="NIS"
                    />
                    <select
                      value={formState.jenisKelamin}
                      onChange={e =>
                        setFormState(prev =>
                          prev ? { ...prev, jenisKelamin: e.target.value as 'L' | 'P' } : prev
                        )
                      }
                      className="w-20 px-2 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="L">L</option>
                      <option value="P">P</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Class, Grade, Academic Year & Cohort */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tingkat *</label>
                  <select
                    value={formState.tingkat}
                    onChange={e => {
                      const nextT = e.target.value as SiswaMutasiTingkat;
                      setFormState(prev =>
                        prev
                          ? {
                              ...prev,
                              tingkat: nextT,
                              tahunKohortMasuk: String(
                                inferTahunKohortMasuk(prev.tahunAjaran, nextT)
                              )
                            }
                          : prev
                      );
                    }}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                  >
                    <option value="X">Kelas X</option>
                    <option value="XI">Kelas XI</option>
                    <option value="XII">Kelas XII</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kelas / Rombel</label>
                  <input
                    type="text"
                    value={formState.kelas}
                    onChange={e =>
                      setFormState(prev => (prev ? { ...prev, kelas: e.target.value } : prev))
                    }
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    placeholder="mis. XI-F2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tahun Ajaran</label>
                  <input
                    type="text"
                    value={formState.tahunAjaran}
                    onChange={e => {
                      const nextTa = e.target.value;
                      setFormState(prev =>
                        prev
                          ? {
                              ...prev,
                              tahunAjaran: nextTa,
                              tahunKohortMasuk: String(
                                inferTahunKohortMasuk(nextTa, prev.tingkat)
                              )
                            }
                          : prev
                      );
                    }}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                    placeholder="2026/2027"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kohort Masuk
                  </label>
                  <input
                    type="number"
                    min={2000}
                    max={2100}
                    value={formState.tahunKohortMasuk}
                    onChange={e =>
                      setFormState(prev =>
                        prev ? { ...prev, tahunKohortMasuk: e.target.value } : prev
                      )
                    }
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                    placeholder="2025"
                  />
                </div>
              </div>

              {/* Event Date & Letter Number */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tanggal Kejadian *
                  </label>
                  <input
                    type="date"
                    value={formState.tanggalKejadian}
                    onChange={e =>
                      setFormState(prev =>
                        prev ? { ...prev, tanggalKejadian: e.target.value } : prev
                      )
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nomor Surat Keterangan / Mutasi
                  </label>
                  <input
                    type="text"
                    value={formState.nomorSurat}
                    onChange={e =>
                      setFormState(prev => (prev ? { ...prev, nomorSurat: e.target.value } : prev))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                    placeholder="400.3.8.5/001/101.8.1.9/2026"
                  />
                </div>
              </div>

              {/* Category-specific fields */}
              {formState.kategori === 'mutasi_masuk' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Sekolah Asal *
                  </label>
                  <input
                    type="text"
                    value={formState.asalSekolah}
                    onChange={e =>
                      setFormState(prev =>
                        prev ? { ...prev, asalSekolah: e.target.value, error: '' } : prev
                      )
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    placeholder="mis. SMA Negeri 1 Sidoarjo"
                    required
                  />
                </div>
              )}

              {formState.kategori === 'mutasi_keluar' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Sekolah Tujuan *
                  </label>
                  <input
                    type="text"
                    value={formState.tujuanSekolah}
                    onChange={e =>
                      setFormState(prev =>
                        prev ? { ...prev, tujuanSekolah: e.target.value, error: '' } : prev
                      )
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    placeholder="mis. SMA Negeri 5 Surabaya"
                    required
                  />
                </div>
              )}

              {formState.kategori === 'kejar_paket_c' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama PKBM / SKB Kejar Paket C *
                  </label>
                  <input
                    type="text"
                    value={formState.lembagaPaketC}
                    onChange={e =>
                      setFormState(prev =>
                        prev ? { ...prev, lembagaPaketC: e.target.value, error: '' } : prev
                      )
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    placeholder="mis. PKBM Harapan Bangsa Surabaya / SKB Kota Surabaya"
                    required
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {formState.kategori === 'putus_sekolah'
                    ? 'Alasan Putus Sekolah *'
                    : 'Alasan / Keterangan'}
                </label>
                <textarea
                  rows={2}
                  value={formState.alasanDetail}
                  onChange={e =>
                    setFormState(prev =>
                      prev ? { ...prev, alasanDetail: e.target.value, error: '' } : prev
                    )
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  placeholder={
                    formState.kategori === 'meninggal'
                      ? 'mis. Meninggal dunia karena sakit (dilampiri surat kematian)'
                      : formState.kategori === 'kejar_paket_c'
                        ? 'mis. Beralih ke pendidikan kesetaraan karena bekerja / alasan keluarga'
                        : formState.kategori === 'putus_sekolah'
                          ? 'mis. Faktor ekonomi / tidak aktif sekolah lebih dari 1 semester'
                          : 'mis. Ikut kepindahan dinas orang tua'
                  }
                />
              </div>

              {/* Mandatory / Optional Letter Attachment Section */}
              {(() => {
                const isRequired = isLampiranRequiredForKategori(formState.kategori);
                const docLabel = getLampiranJenisLabel(
                  getDefaultJenisDokumenForKategori(formState.kategori)
                );
                const hasAttachment = Boolean(formState.pendingFile || formState.existingLampiran);

                return (
                  <div
                    className={`p-3.5 rounded-xl border space-y-3 ${
                      isRequired && !hasAttachment
                        ? 'bg-amber-50/70 border-amber-300'
                        : 'bg-blue-50/40 border-blue-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Paperclip className="w-4 h-4 text-blue-700 shrink-0" />
                        <span className="font-bold text-slate-900">
                          Lampiran: {docLabel}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${
                          isRequired
                            ? 'bg-rose-100 text-rose-800 border border-rose-200'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {isRequired ? 'Wajib Dilampirkan' : 'Opsional'}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      {formState.kategori === 'mutasi_keluar'
                        ? 'Wajib mengunggah bukti Surat Diterima di Sekolah Lain yang diterbitkan oleh Sekolah tujuan, Cabdin, atau Dinas Pendidikan Provinsi.'
                        : formState.kategori === 'mutasi_masuk'
                          ? 'Wajib mengunggah bukti Surat Keluar / Pindah dari Sekolah Lain yang diterbitkan oleh Sekolah asal, Cabdin, atau Dinas Pendidikan Provinsi.'
                          : 'Anda dapat melampirkan surat keterangan pendukung (mis. surat kematian, surat PKBM, atau dokumen terkait).'}
                    </p>

                    {/* Instansi Penerbit Selector: Sekolah / Cabdin / Dinas Provinsi */}
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1.5">
                        Instansi Penerbit Surat {isRequired ? '*' : ''}
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {MUTASI_INSTANSI_OPTIONS.map(opt => {
                          const active = formState.lampiranInstansiPenerbit === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() =>
                                setFormState(prev =>
                                  prev
                                    ? { ...prev, lampiranInstansiPenerbit: opt.value, error: '' }
                                    : prev
                                )
                              }
                              className={`px-2.5 py-2 rounded-lg border text-left transition-all cursor-pointer ${
                                active
                                  ? 'bg-blue-700 text-white border-blue-700 shadow-2xs'
                                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                              }`}
                            >
                              <div className="text-[11.5px] font-bold">{opt.shortLabel}</div>
                              <div
                                className={`text-[9.5px] leading-tight mt-0.5 ${
                                  active ? 'text-blue-100' : 'text-slate-500'
                                }`}
                              >
                                {opt.value === 'Sekolah'
                                  ? formState.kategori === 'mutasi_masuk'
                                    ? 'Sekolah asal'
                                    : 'Sekolah tujuan'
                                  : opt.value === 'Cabdin'
                                    ? 'Cabang Dinas'
                                    : 'Dispendik Prov.'}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Optional Metadata for the Letter */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                          Nama Instansi Penerbit
                        </label>
                        <input
                          type="text"
                          value={formState.lampiranNamaInstansi}
                          onChange={e =>
                            setFormState(prev =>
                              prev ? { ...prev, lampiranNamaInstansi: e.target.value } : prev
                            )
                          }
                          className="w-full px-2.5 py-1.5 text-[11.5px] bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                          placeholder={
                            formState.lampiranInstansiPenerbit === 'Cabdin'
                              ? 'Cabdin Wilayah Surabaya'
                              : formState.lampiranInstansiPenerbit === 'Dinas Provinsi'
                                ? 'Dispendik Prov. Jatim'
                                : 'Nama sekolah'
                          }
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                          Nomor Surat Lampiran
                        </label>
                        <input
                          type="text"
                          value={formState.lampiranNomorDokumen}
                          onChange={e =>
                            setFormState(prev =>
                              prev ? { ...prev, lampiranNomorDokumen: e.target.value } : prev
                            )
                          }
                          className="w-full px-2.5 py-1.5 text-[11.5px] font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                          placeholder="421.3/..."
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                          Tanggal Surat Lampiran
                        </label>
                        <input
                          type="date"
                          value={formState.lampiranTanggalDokumen}
                          onChange={e =>
                            setFormState(prev =>
                              prev ? { ...prev, lampiranTanggalDokumen: e.target.value } : prev
                            )
                          }
                          className="w-full px-2.5 py-1.5 text-[11.5px] bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                        />
                      </div>
                    </div>

                    {/* Hidden File Input */}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                      className="hidden"
                      onChange={e => {
                        handlePickLampiranFile(e.target.files?.[0]);
                        e.currentTarget.value = '';
                      }}
                    />

                    {/* Current / Pending File Preview Card */}
                    {formState.pendingFile ? (
                      <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-300 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-[11.5px] font-bold text-emerald-950 truncate">
                              {formState.pendingFile.name}
                            </div>
                            <div className="text-[10px] text-emerald-700">
                              Siap disimpan · {formatFileSizeBytes(formState.pendingFile.size)}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="px-2 py-1 text-[10.5px] font-semibold text-blue-700 bg-white border border-blue-200 rounded hover:bg-blue-50 cursor-pointer"
                          >
                            Ganti
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setFormState(prev => (prev ? { ...prev, pendingFile: null } : prev))
                            }
                            className="p-1 text-slate-500 hover:text-rose-700 rounded cursor-pointer"
                            title="Batalkan file terpilih"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : formState.existingLampiran ? (
                      <div className="p-2.5 rounded-lg bg-white border border-emerald-200 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-[11.5px] font-bold text-slate-900 truncate">
                              {formState.existingLampiran.fileName}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Tersimpan · {formState.existingLampiran.instansiPenerbit} ·{' '}
                              {formatFileSizeBytes(formState.existingLampiran.sizeBytes)}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleDownloadLampiran(formState.existingLampiran!)}
                            className="px-2 py-1 text-[10.5px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 cursor-pointer"
                          >
                            Unduh
                          </button>
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="px-2 py-1 text-[10.5px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 cursor-pointer"
                          >
                            Ganti File
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full py-4 px-3 rounded-lg border-2 border-dashed border-slate-300 hover:border-blue-500 bg-white hover:bg-blue-50/40 transition-colors flex flex-col items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <UploadCloud className="w-6 h-6 text-blue-600" />
                        <span className="text-xs font-bold text-slate-800">
                          Klik untuk Unggah {docLabel}
                        </span>
                        <span className="text-[10.5px] text-slate-500">
                          Format PDF, JPG, PNG, WebP, DOC, DOCX · Maksimal 10 MB
                        </span>
                      </button>
                    )}
                  </div>
                );
              })()}

              {/* Integration Options */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.syncToMaster}
                    onChange={e =>
                      setFormState(prev =>
                        prev ? { ...prev, syncToMaster: e.target.checked } : prev
                      )
                    }
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <span>
                    <strong className="text-slate-900">
                      {formState.kategori === 'mutasi_masuk' && !formState.siswaId
                        ? 'Tambahkan siswa ini ke Master Data Siswa sebagai Aktif'
                        : `Perbarui status siswa di Master Data menjadi "${MUTASI_CATEGORY_META[formState.kategori].masterStatus}"`}
                    </strong>
                    <span className="block text-[11px] text-slate-500">
                      Memastikan jumlah siswa aktif pada seluruh menu lain tetap akurat.
                    </span>
                  </span>
                </label>

                {!formState.editId && (
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formState.recordToSuratKeluar}
                      onChange={e =>
                        setFormState(prev =>
                          prev ? { ...prev, recordToSuratKeluar: e.target.checked } : prev
                        )
                      }
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <span>
                      <strong className="text-slate-900">
                        Catat otomatis ke Buku Agenda Surat Keluar
                      </strong>
                      <span className="block text-[11px] text-slate-500">
                        Nomor surat akan langsung terekam di menu Surat Keluar &amp; Dashboard.
                      </span>
                    </span>
                  </label>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setFormState(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={formState.isSaving}
                  className={`px-4 py-2 text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${MUTASI_CATEGORY_META[formState.kategori].buttonBg} ${MUTASI_CATEGORY_META[formState.kategori].buttonHover} ${MUTASI_CATEGORY_META[formState.kategori].buttonText}`}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{formState.isSaving ? 'Menyimpan...' : 'Simpan Catatan'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* INLINE DELETE / RESTORE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div className="no-print print:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Hapus Catatan {MUTASI_CATEGORY_META[deleteTarget.kategori].label}?
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Anda akan menghapus catatan atas nama <strong>{deleteTarget.nama}</strong> ({deleteTarget.kelas}). Bagan kohort akan diperbarui otomatis.
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleConfirmDelete(false)}
                className="px-3.5 py-2 text-xs font-bold text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer"
              >
                Hapus Catatan Saja
              </button>
              {deleteTarget.siswaId && deleteTarget.kategori !== 'mutasi_masuk' && (
                <button
                  type="button"
                  onClick={() => handleConfirmDelete(true)}
                  className="px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Hapus &amp; Aktifkan Siswa</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {/* IN-APP ATTACHMENT PREVIEW MODAL */}
      {previewDoc && (
        <div className="no-print print:hidden fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-900 border border-blue-200 text-[10.5px] font-bold">
                    {previewDoc.lampiran.instansiPenerbit}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 truncate">
                    {getLampiranJenisLabel(previewDoc.lampiran.jenisDokumen)} — {previewDoc.record.nama}
                  </h3>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                  {previewDoc.lampiran.fileName} ({formatFileSizeBytes(previewDoc.lampiran.sizeBytes)})
                  {previewDoc.lampiran.namaInstansi ? ` · ${previewDoc.lampiran.namaInstansi}` : ''}
                  {previewDoc.lampiran.nomorDokumen ? ` · No: ${previewDoc.lampiran.nomorDokumen}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {!previewDoc.missingBlob && (
                  <button
                    type="button"
                    onClick={() => void handleDownloadLampiran(previewDoc.lampiran)}
                    className="px-3 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh File</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={closePreviewModal}
                  className="p-1.5 text-slate-500 hover:text-slate-900 bg-white border border-slate-300 rounded-lg cursor-pointer"
                  title="Tutup pratinjau"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-[360px] bg-slate-100 overflow-auto p-4 flex items-center justify-center">
              {previewDoc.missingBlob || !previewDoc.objectUrl ? (
                <div className="bg-white border border-amber-200 rounded-xl p-6 max-w-md text-center space-y-2.5">
                  <AlertTriangle className="w-8 h-8 text-amber-600 mx-auto" />
                  <div className="text-sm font-bold text-slate-900">
                    File tidak tersimpan di perangkat ini
                  </div>
                  <p className="text-xs text-slate-600">
                    Metadata lampiran tercatat, namun berkas fisiknya tersimpan lokal pada perangkat tempat unggah awal. Silakan unggah ulang melalui tombol Edit jika ingin menyimpan di perangkat ini.
                  </p>
                </div>
              ) : previewDoc.lampiran.mimeType.startsWith('image/') ? (
                <img
                  src={previewDoc.objectUrl}
                  alt={previewDoc.lampiran.fileName}
                  className="max-w-full max-h-[70vh] object-contain rounded-lg shadow-md bg-white"
                />
              ) : previewDoc.lampiran.mimeType === 'application/pdf' ||
                /\.pdf$/i.test(previewDoc.lampiran.fileName) ? (
                <iframe
                  src={previewDoc.objectUrl}
                  title={previewDoc.lampiran.fileName}
                  className="w-full h-[70vh] rounded-lg border border-slate-300 bg-white"
                />
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-md text-center space-y-3">
                  <FileText className="w-10 h-10 text-blue-600 mx-auto" />
                  <div className="text-sm font-bold text-slate-900">
                    {previewDoc.lampiran.fileName}
                  </div>
                  <p className="text-xs text-slate-600">
                    Format dokumen ini tidak dapat dipratinjau langsung di peramban. Klik tombol <strong>Unduh File</strong> di kanan atas untuk membukanya.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
