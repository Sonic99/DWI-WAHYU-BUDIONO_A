import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Camera,
  CheckCircle2,
  Download,
  Edit2,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Image as ImageIcon,
  Link2,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import {
  Guru,
  PkbAttachmentItem,
  PkbGuruRecord,
  PkbJenisKegiatan,
  PkbModaKegiatan,
  PkbStatusKegiatan,
  SchoolProfile,
  User
} from '../types';
import {
  deleteMediaBlob,
  estimateAngkaKreditByJp,
  exportPkbGuruToExcel,
  formatMediaByteSize,
  formatTanggalIndonesia,
  getMediaBlob,
  getStoredPkbRecords,
  PKB_JENIS_KEGIATAN_LIST,
  saveMediaBlob,
  saveStoredPkbRecords,
  triggerBlobDownload
} from '../services/rapatPkbStorage';
import { OfficialKopSurat } from './OfficialKopSurat';
import { resolveDirectImageUrl } from './ExamCardBarcode';
import { IndexedDocPreview, IndexedImageView } from './IndexedMediaPreview';

interface PkbGuruViewProps {
  profile: SchoolProfile;
  currentUser: User | null;
  guruList: Guru[];
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
}

type PkbSubTab = 'ringkasan' | 'modul' | 'sertifikat' | 'foto' | 'laporan';

const makeId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const STATUS_STYLE: Record<PkbStatusKegiatan, string> = {
  Perencanaan: 'bg-slate-100 text-slate-700 border-slate-200',
  Berlangsung: 'bg-amber-50 text-amber-700 border-amber-200',
  Selesai: 'bg-emerald-50 text-emerald-700 border-emerald-200'
};

export const PkbGuruView: React.FC<PkbGuruViewProps> = ({
  profile,
  currentUser,
  guruList,
  fallbackTtdKsUrl,
  fallbackStempelUrl
}) => {
  const [records, setRecords] = useState<PkbGuruRecord[]>(() => getStoredPkbRecords());
  const [selectedId, setSelectedId] = useState<string>(() => {
    const init = getStoredPkbRecords();
    return init[0]?.id || '';
  });
  const [activeTab, setActiveTab] = useState<PkbSubTab>('ringkasan');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTahun, setFilterTahun] = useState<'ALL' | string>('ALL');
  const [filterJenis, setFilterJenis] = useState<'ALL' | PkbJenisKegiatan>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | PkbStatusKegiatan>('ALL');

  // UI states
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showTtdStempel, setShowTtdStempel] = useState(true);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [previewItem, setPreviewItem] = useState<PkbAttachmentItem | null>(null);

  // Create / Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<PkbGuruRecord | null>(null);

  // Attachment inputs
  const [modulJudul, setModulJudul] = useState('');
  const [modulLink, setModulLink] = useState('');
  const [sertJudul, setSertJudul] = useState('');
  const [sertNomor, setSertNomor] = useState('');
  const [sertTanggal, setSertTanggal] = useState('');
  const [fotoCaption, setFotoCaption] = useState('');

  const modulInputRef = useRef<HTMLInputElement>(null);
  const sertifikatInputRef = useRef<HTMLInputElement>(null);
  const fotoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    saveStoredPkbRecords(records);
  }, [records]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(prev => (prev === msg ? null : prev)), 3200);
  };

  const selected = useMemo(
    () => records.find(r => r.id === selectedId) || records[0] || null,
    [records, selectedId]
  );

  const yearsAvailable = useMemo(() => {
    const s = new Set<string>();
    records.forEach(r => s.add(String(r.tahun)));
    return Array.from(s).sort((a, b) => Number(b) - Number(a));
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter(r => {
      if (filterTahun !== 'ALL' && String(r.tahun) !== filterTahun) return false;
      if (filterJenis !== 'ALL' && r.jenisKegiatan !== filterJenis) return false;
      if (filterStatus !== 'ALL' && r.status !== filterStatus) return false;
      if (!q) return true;
      return (
        r.namaKegiatan.toLowerCase().includes(q) ||
        r.guruNama.toLowerCase().includes(q) ||
        r.penyelenggara.toLowerCase().includes(q) ||
        (r.nomorSertifikat || '').toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, filterTahun, filterJenis, filterStatus]);

  const kpi = useMemo(() => {
    const totalJp = filteredRecords.reduce((acc, r) => acc + (Number(r.jumlahJp) || 0), 0);
    const totalAk = filteredRecords.reduce((acc, r) => acc + (Number(r.angkaKredit) || 0), 0);
    let totalModul = 0;
    let totalSertifikat = 0;
    let totalFoto = 0;
    filteredRecords.forEach(r => {
      r.lampiranList.forEach(l => {
        if (l.tipe === 'modul') totalModul++;
        if (l.tipe === 'sertifikat') totalSertifikat++;
        if (l.tipe === 'foto') totalFoto++;
      });
    });
    return {
      totalKegiatan: filteredRecords.length,
      totalJp,
      totalAk: Number(totalAk.toFixed(2)),
      totalModul,
      totalSertifikat,
      totalFoto
    };
  }, [filteredRecords]);

  const updateSelected = (updater: (prev: PkbGuruRecord) => PkbGuruRecord) => {
    if (!selected) return;
    setRecords(prev =>
      prev.map(r =>
        r.id === selected.id
          ? { ...updater(r), updatedAt: new Date().toISOString() }
          : r
      )
    );
  };

  const openCreateModal = () => {
    const today = new Date().toISOString().slice(0, 10);
    const firstGuru = guruList[0];
    setEditingRecord({
      id: makeId('pkb'),
      guruId: firstGuru?.id,
      guruNama: firstGuru?.nama || currentUser?.name || '',
      guruNip: firstGuru?.nip || '',
      guruPangkatGol: firstGuru?.pangkatGolongan || '',
      guruJabatan: firstGuru?.jabatan || 'Guru',
      mataPelajaran: firstGuru?.mapel || '',
      tahun: new Date().getFullYear(),
      jenisKegiatan: 'Diklat Fungsional',
      namaKegiatan: '',
      penyelenggara: '',
      moda: 'Luring',
      tempat: '',
      tanggalMulai: today,
      tanggalSelesai: today,
      jumlahJp: 32,
      angkaKredit: 1,
      nomorSertifikat: '',
      tanggalSertifikat: '',
      peran: 'Peserta',
      status: 'Selesai',
      ringkasanMateri: '',
      dampakPembelajaran: '',
      tindakLanjut: '',
      lampiranList: [],
      updatedAt: new Date().toISOString()
    });
    setFormOpen(true);
  };

  const openEditModal = (record: PkbGuruRecord) => {
    setEditingRecord({ ...record });
    setFormOpen(true);
  };

  const handleSaveForm = () => {
    if (!editingRecord || !editingRecord.guruNama.trim() || !editingRecord.namaKegiatan.trim()) {
      showToast('Nama guru dan nama kegiatan wajib diisi.');
      return;
    }
    const exists = records.some(r => r.id === editingRecord.id);
    const updated: PkbGuruRecord = {
      ...editingRecord,
      updatedAt: new Date().toISOString()
    };
    if (exists) {
      setRecords(prev => prev.map(r => (r.id === updated.id ? updated : r)));
      showToast('Data PKB guru diperbarui.');
    } else {
      setRecords(prev => [updated, ...prev]);
      setSelectedId(updated.id);
      showToast('Kegiatan PKB baru ditambahkan.');
    }
    setFormOpen(false);
    setEditingRecord(null);
  };

  const handleDeleteRecord = async (id: string) => {
    const target = records.find(r => r.id === id);
    if (target) {
      for (const l of target.lampiranList) {
        if (l.hasBinaryBlob) {
          await deleteMediaBlob(l.id);
        }
      }
    }
    const next = records.filter(r => r.id !== id);
    setRecords(next);
    setConfirmDeleteId(null);
    if (selectedId === id) {
      setSelectedId(next[0]?.id || '');
    }
    showToast('Kegiatan PKB dihapus.');
  };

  const handleSelectGuruInForm = (guruId: string) => {
    if (!editingRecord) return;
    const g = guruList.find(item => item.id === guruId);
    if (!g) {
      setEditingRecord({ ...editingRecord, guruId: undefined });
      return;
    }
    setEditingRecord({
      ...editingRecord,
      guruId: g.id,
      guruNama: g.nama,
      guruNip: g.nip || '',
      guruPangkatGol: g.pangkatGolongan || '',
      guruJabatan: g.jabatan || 'Guru',
      mataPelajaran: g.mapel || ''
    });
  };

  const handleUploadAttachment = async (
    files: FileList | null,
    tipe: PkbAttachmentItem['tipe']
  ) => {
    if (!files || files.length === 0 || !selected) return;
    const newItems: PkbAttachmentItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const attId = makeId(`pkb-${tipe}`);
      const meta = await saveMediaBlob(attId, f);
      newItems.push({
        id: attId,
        tipe,
        judul:
          tipe === 'modul'
            ? modulJudul.trim() || f.name.replace(/\.[^.]+$/, '')
            : tipe === 'sertifikat'
            ? sertJudul.trim() || f.name.replace(/\.[^.]+$/, '')
            : fotoCaption.trim() || f.name.replace(/\.[^.]+$/, ''),
        nomorDokumen: tipe === 'sertifikat' ? sertNomor.trim() || selected.nomorSertifikat : undefined,
        tanggalDokumen:
          tipe === 'sertifikat'
            ? sertTanggal || selected.tanggalSertifikat || new Date().toISOString().slice(0, 10)
            : new Date().toISOString().slice(0, 10),
        fileName: meta.fileName,
        mimeType: meta.mimeType,
        sizeBytes: meta.sizeBytes,
        caption: tipe === 'foto' ? fotoCaption.trim() || f.name.replace(/\.[^.]+$/, '') : undefined,
        hasBinaryBlob: true,
        uploadedAt: new Date().toISOString()
      });
    }
    updateSelected(r => ({
      ...r,
      nomorSertifikat:
        tipe === 'sertifikat' && sertNomor.trim() ? sertNomor.trim() : r.nomorSertifikat,
      tanggalSertifikat:
        tipe === 'sertifikat' && sertTanggal ? sertTanggal : r.tanggalSertifikat,
      lampiranList: [...r.lampiranList, ...newItems]
    }));
    if (tipe === 'modul') setModulJudul('');
    if (tipe === 'sertifikat') {
      setSertJudul('');
      setSertNomor('');
      setSertTanggal('');
    }
    if (tipe === 'foto') setFotoCaption('');
    showToast(`${newItems.length} ${tipe} berhasil diunggah.`);
  };

  const handleAddModulLink = () => {
    if (!modulLink.trim() || !selected) return;
    const item: PkbAttachmentItem = {
      id: makeId('pkb-mlink'),
      tipe: 'modul',
      judul: modulJudul.trim() || 'Tautan Modul / Materi Pelatihan',
      externalUrl: modulLink.trim(),
      tanggalDokumen: new Date().toISOString().slice(0, 10),
      hasBinaryBlob: false,
      uploadedAt: new Date().toISOString()
    };
    updateSelected(r => ({ ...r, lampiranList: [...r.lampiranList, item] }));
    setModulJudul('');
    setModulLink('');
    showToast('Tautan modul berhasil ditambahkan.');
  };

  const handleDownloadAttachment = async (item: PkbAttachmentItem) => {
    if (item.hasBinaryBlob) {
      const rec = await getMediaBlob(item.id);
      if (rec) {
        triggerBlobDownload(rec);
        return;
      }
      showToast('Berkas tidak ditemukan di penyimpanan lokal.');
      return;
    }
    if (item.externalUrl) {
      const a = document.createElement('a');
      a.href = item.externalUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  };

  const handleDeleteAttachment = async (item: PkbAttachmentItem) => {
    if (item.hasBinaryBlob) {
      await deleteMediaBlob(item.id);
    }
    updateSelected(r => ({
      ...r,
      lampiranList: r.lampiranList.filter(l => l.id !== item.id)
    }));
    showToast('Berkas dihapus.');
  };

  const ttdSrc = resolveDirectImageUrl(profile.ttdKsUrl || fallbackTtdKsUrl);
  const stempelSrc = resolveDirectImageUrl(profile.stempelUrl || fallbackStempelUrl);

  const renderLaporanA4 = (r: PkbGuruRecord) => {
    const modulItems = r.lampiranList.filter(l => l.tipe === 'modul');
    const sertItems = r.lampiranList.filter(l => l.tipe === 'sertifikat');
    const fotoItems = r.lampiranList.filter(l => l.tipe === 'foto');

    return (
      <div className="bg-white text-black p-8 sm:p-10 print:p-0 w-full max-w-[210mm] mx-auto font-serif text-[11.5px] leading-relaxed">
        <OfficialKopSurat profile={profile} compact />

        <div className="text-center mt-3 mb-5">
          <h2 className="text-[14px] font-bold uppercase tracking-wide underline">
            Laporan Pengembangan Diri (PKB Guru)
          </h2>
          <div className="text-[12px] font-semibold mt-0.5">Tahun {r.tahun}</div>
        </div>

        {/* I. Identitas Guru */}
        <div className="font-bold uppercase text-[11.5px] mb-1">I. Identitas Guru</div>
        <table className="w-full border-collapse border border-black text-[11px] mb-4">
          <tbody>
            <tr>
              <td className="border border-black px-2.5 py-1 w-44 bg-slate-50 font-semibold">
                Nama Lengkap
              </td>
              <td className="border border-black px-2.5 py-1 font-bold">{r.guruNama}</td>
            </tr>
            <tr>
              <td className="border border-black px-2.5 py-1 bg-slate-50 font-semibold">NIP</td>
              <td className="border border-black px-2.5 py-1">{r.guruNip || '-'}</td>
            </tr>
            <tr>
              <td className="border border-black px-2.5 py-1 bg-slate-50 font-semibold">
                Pangkat / Golongan Ruang
              </td>
              <td className="border border-black px-2.5 py-1">{r.guruPangkatGol || '-'}</td>
            </tr>
            <tr>
              <td className="border border-black px-2.5 py-1 bg-slate-50 font-semibold">
                Jabatan / Mata Pelajaran
              </td>
              <td className="border border-black px-2.5 py-1">
                {r.guruJabatan || '-'} / {r.mataPelajaran || '-'}
              </td>
            </tr>
            <tr>
              <td className="border border-black px-2.5 py-1 bg-slate-50 font-semibold">
                Unit Kerja
              </td>
              <td className="border border-black px-2.5 py-1">
                {profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya'}
              </td>
            </tr>
          </tbody>
        </table>

        {/* II. Identitas Kegiatan */}
        <div className="font-bold uppercase text-[11.5px] mb-1">
          II. Pelaksanaan Kegiatan Pengembangan Diri
        </div>
        <table className="w-full border-collapse border border-black text-[11px] mb-4">
          <tbody>
            <tr>
              <td className="border border-black px-2.5 py-1 w-44 bg-slate-50 font-semibold">
                Jenis Kegiatan PKB
              </td>
              <td className="border border-black px-2.5 py-1">{r.jenisKegiatan}</td>
            </tr>
            <tr>
              <td className="border border-black px-2.5 py-1 bg-slate-50 font-semibold">
                Nama Kegiatan
              </td>
              <td className="border border-black px-2.5 py-1 font-bold">{r.namaKegiatan}</td>
            </tr>
            <tr>
              <td className="border border-black px-2.5 py-1 bg-slate-50 font-semibold">
                Penyelenggara
              </td>
              <td className="border border-black px-2.5 py-1">{r.penyelenggara || '-'}</td>
            </tr>
            <tr>
              <td className="border border-black px-2.5 py-1 bg-slate-50 font-semibold">
                Waktu & Moda / Tempat
              </td>
              <td className="border border-black px-2.5 py-1">
                {formatTanggalIndonesia(r.tanggalMulai)} s.d.{' '}
                {formatTanggalIndonesia(r.tanggalSelesai)} ({r.moda} — {r.tempat || '-'})
              </td>
            </tr>
            <tr>
              <td className="border border-black px-2.5 py-1 bg-slate-50 font-semibold">
                Peran / Durasi / AK
              </td>
              <td className="border border-black px-2.5 py-1">
                {r.peran} · <strong>{r.jumlahJp} JP</strong> · Estimasi Angka Kredit:{' '}
                <strong>{r.angkaKredit} AK</strong>
              </td>
            </tr>
            <tr>
              <td className="border border-black px-2.5 py-1 bg-slate-50 font-semibold">
                Nomor & Tgl Sertifikat
              </td>
              <td className="border border-black px-2.5 py-1">
                {r.nomorSertifikat || '-'}{' '}
                {r.tanggalSertifikat ? `(${formatTanggalIndonesia(r.tanggalSertifikat)})` : ''}
              </td>
            </tr>
          </tbody>
        </table>

        {/* III. Materi & Dampak */}
        <div className="font-bold uppercase text-[11.5px] mb-1">
          III. Ringkasan Materi & Dampak Pembelajaran
        </div>
        <div className="border border-black p-3 mb-4 space-y-2 text-[11px]">
          <div>
            <div className="font-bold">A. Ringkasan Materi</div>
            <div className="whitespace-pre-line text-justify mt-0.5">
              {r.ringkasanMateri || '-'}
            </div>
          </div>
          <div>
            <div className="font-bold">B. Dampak Terhadap Pembelajaran / Sekolah</div>
            <div className="whitespace-pre-line text-justify mt-0.5">
              {r.dampakPembelajaran || '-'}
            </div>
          </div>
          {r.tindakLanjut && (
            <div>
              <div className="font-bold">C. Rencana Tindak Lanjut</div>
              <div className="whitespace-pre-line text-justify mt-0.5">{r.tindakLanjut}</div>
            </div>
          )}
        </div>

        {/* IV. Modul & Sertifikat */}
        <div className="font-bold uppercase text-[11.5px] mb-1">
          IV. Daftar Modul Materi & Sertifikat Pencapaian
        </div>
        <table className="w-full border-collapse border border-black text-[11px] mb-5">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-black px-2 py-1 w-9 text-center">No</th>
              <th className="border border-black px-2 py-1 w-24 text-center">Jenis</th>
              <th className="border border-black px-2 py-1 text-left">Judul Dokumen</th>
              <th className="border border-black px-2 py-1 text-left w-40">Nomor / Nama File</th>
            </tr>
          </thead>
          <tbody>
            {modulItems.length + sertItems.length === 0 ? (
              <tr>
                <td colSpan={4} className="border border-black px-2 py-3 text-center italic">
                  Belum ada modul atau sertifikat terlampir.
                </td>
              </tr>
            ) : (
              [...modulItems, ...sertItems].map((doc, idx) => (
                <tr key={doc.id}>
                  <td className="border border-black px-2 py-1 text-center">{idx + 1}</td>
                  <td className="border border-black px-2 py-1 text-center uppercase text-[10px] font-semibold">
                    {doc.tipe}
                  </td>
                  <td className="border border-black px-2 py-1">{doc.judul}</td>
                  <td className="border border-black px-2 py-1 break-all">
                    {doc.nomorDokumen || doc.fileName || doc.externalUrl || '-'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {/* TTD */}
        <div className="mt-8 grid grid-cols-2 gap-8 text-center">
          <div>
            <div>Mengetahui,</div>
            <div>Kepala {profile.namaSekolah || 'UPT SMA Negeri 9 Surabaya'}</div>
            <div className="h-20 relative flex items-center justify-center">
              {showTtdStempel && stempelSrc && (
                <img
                  src={stempelSrc}
                  alt="Stempel"
                  className="w-20 h-20 object-contain opacity-80 absolute left-8 pointer-events-none"
                />
              )}
              {showTtdStempel && ttdSrc && (
                <img
                  src={ttdSrc}
                  alt="TTD KS"
                  className="h-16 w-auto object-contain relative z-10 pointer-events-none"
                />
              )}
            </div>
            <div className="font-bold underline">
              {profile.kepalaSekolah || 'TRI KURNIAWATI, M.Pd.'}
            </div>
            <div>NIP. {profile.nipKepalaSekolah || '197203251997032003'}</div>
          </div>
          <div>
            <div>
              Surabaya, {formatTanggalIndonesia(r.tanggalSertifikat || r.tanggalSelesai)}
            </div>
            <div>Guru yang Melaporkan</div>
            <div className="h-20" />
            <div className="font-bold underline">{r.guruNama}</div>
            <div>NIP. {r.guruNip || '-'}</div>
          </div>
        </div>

        {/* Lampiran Foto & Sertifikat Gambar */}
        {(sertItems.some(s => (s.mimeType || '').startsWith('image/')) || fotoItems.length > 0) && (
          <div className="mt-8 pt-4 print:break-before-page">
            <OfficialKopSurat profile={profile} compact />
            <div className="text-center mt-2 mb-4">
              <h3 className="text-[13px] font-bold uppercase underline">
                Lampiran Sertifikat & Dokumentasi Foto Kegiatan
              </h3>
              <div className="text-[11px]">{r.namaKegiatan}</div>
            </div>

            {sertItems
              .filter(s => (s.mimeType || '').startsWith('image/'))
              .map(s => (
                <div key={s.id} className="border border-black/60 p-2 mb-4 break-inside-avoid">
                  <div className="text-[11px] font-bold mb-1">
                    Sertifikat: {s.judul}{' '}
                    {s.nomorDokumen ? `(${s.nomorDokumen})` : ''}
                  </div>
                  <IndexedImageView
                    mediaId={s.id}
                    hasBinaryBlob={s.hasBinaryBlob}
                    externalUrl={s.externalUrl}
                    alt={s.judul}
                    className="w-full max-h-80 object-contain"
                  />
                </div>
              ))}

            {fotoItems.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                {fotoItems.map((f, i) => (
                  <div key={f.id} className="border border-black/60 p-2 break-inside-avoid">
                    <IndexedImageView
                      mediaId={f.id}
                      hasBinaryBlob={f.hasBinaryBlob}
                      externalUrl={f.externalUrl}
                      alt={f.caption || f.judul}
                      className="w-full h-44 object-cover"
                    />
                    <div className="text-[10.5px] text-center mt-1 font-medium">
                      Foto {i + 1}: {f.caption || f.judul}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                PKB Guru — Pengembangan Diri
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Portofolio Pengembangan Keprofesian Berkelanjutan dilengkapi Modul/Materi, Sertifikat Pencapaian, Dokumentasi Foto, dan Laporan A4 siap cetak.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => exportPkbGuruToExcel(filteredRecords)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              Rekap Excel
            </button>
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah Kegiatan PKB
            </button>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mt-4">
          {[
            { label: 'Total Kegiatan', value: kpi.totalKegiatan, cls: 'bg-slate-50 text-slate-900 border-slate-200' },
            { label: 'Total JP', value: `${kpi.totalJp} JP`, cls: 'bg-blue-50 text-blue-900 border-blue-200' },
            { label: 'Total AK', value: `${kpi.totalAk} AK`, cls: 'bg-indigo-50 text-indigo-900 border-indigo-200' },
            { label: 'Modul Materi', value: kpi.totalModul, cls: 'bg-violet-50 text-violet-900 border-violet-200' },
            { label: 'Sertifikat', value: kpi.totalSertifikat, cls: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
            { label: 'Foto Kegiatan', value: kpi.totalFoto, cls: 'bg-amber-50 text-amber-900 border-amber-200' }
          ].map(card => (
            <div key={card.label} className={`rounded-xl border px-3 py-2.5 ${card.cls}`}>
              <div className="text-[11px] font-medium opacity-75">{card.label}</div>
              <div className="text-base font-bold mt-0.5">{card.value}</div>
            </div>
          ))}
        </div>
      </div>

      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-xs font-medium flex items-center gap-2 print:hidden">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {toastMsg}
        </div>
      )}

      {/* Workspace Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 print:hidden">
        {/* Left List */}
        <div className="lg:col-span-4 xl:col-span-3 space-y-3">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Cari kegiatan, guru, nomor..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={filterTahun}
                onChange={e => setFilterTahun(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
              >
                <option value="ALL">Semua Tahun</option>
                {yearsAvailable.map(y => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <select
                value={filterStatus}
                onChange={e => setFilterStatus(e.target.value as 'ALL' | PkbStatusKegiatan)}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
              >
                <option value="ALL">Semua Status</option>
                <option value="Perencanaan">Perencanaan</option>
                <option value="Berlangsung">Berlangsung</option>
                <option value="Selesai">Selesai</option>
              </select>
            </div>

            <select
              value={filterJenis}
              onChange={e => setFilterJenis(e.target.value as 'ALL' | PkbJenisKegiatan)}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
            >
              <option value="ALL">Semua Jenis PKB</option>
              {PKB_JENIS_KEGIATAN_LIST.map(j => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>

            <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
              {filteredRecords.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400">
                  Tidak ada kegiatan PKB yang sesuai filter.
                </div>
              ) : (
                filteredRecords.map(r => {
                  const active = selected?.id === r.id;
                  return (
                    <div
                      key={r.id}
                      onClick={() => setSelectedId(r.id)}
                      className={`p-3 rounded-xl border cursor-pointer transition-all ${
                        active
                          ? 'bg-indigo-50/80 border-indigo-400 shadow-sm'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600">
                          {r.jumlahJp} JP · {r.angkaKredit} AK
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${STATUS_STYLE[r.status]}`}
                        >
                          {r.status}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-900 mt-2 line-clamp-2">
                        {r.namaKegiatan}
                      </div>
                      <div className="text-[11px] font-medium text-indigo-700 mt-1 truncate">
                        {r.guruNama}
                      </div>
                      <div className="text-[10.5px] text-slate-500 mt-0.5 truncate">
                        {r.jenisKegiatan} · {r.tahun}
                      </div>
                      <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-[10px] text-slate-500">
                        <span>
                          {r.lampiranList.filter(l => l.tipe === 'modul').length} modul ·{' '}
                          {r.lampiranList.filter(l => l.tipe === 'sertifikat').length} sert ·{' '}
                          {r.lampiranList.filter(l => l.tipe === 'foto').length} foto
                        </span>
                        {confirmDeleteId === r.id ? (
                          <span
                            className="inline-flex items-center gap-1"
                            onClick={e => e.stopPropagation()}
                          >
                            <button
                              onClick={() => handleDeleteRecord(r.id)}
                              className="text-rose-600 font-bold hover:underline cursor-pointer"
                            >
                              Hapus
                            </button>
                            <button
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-slate-500 hover:underline cursor-pointer"
                            >
                              Batal
                            </button>
                          </span>
                        ) : (
                          <button
                            onClick={e => {
                              e.stopPropagation();
                              setConfirmDeleteId(r.id);
                            }}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Detail Panel */}
        <div className="lg:col-span-8 xl:col-span-9">
          {!selected ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <GraduationCap className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-600">
                Pilih kegiatan PKB atau klik &ldquo;Tambah Kegiatan PKB&rdquo; untuk memulai.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              {/* Banner Info */}
              <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                      {selected.jenisKegiatan}
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${STATUS_STYLE[selected.status]}`}
                    >
                      {selected.status}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-600">
                      {selected.jumlahJp} JP · {selected.angkaKredit} AK
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-slate-900 mt-1.5">
                    {selected.namaKegiatan}
                  </h2>
                  <div className="text-xs text-slate-600 mt-0.5">
                    <strong>{selected.guruNama}</strong>
                    {selected.guruNip ? ` (NIP. ${selected.guruNip})` : ''} · {selected.penyelenggara || '-'}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => openEditModal(selected)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    onClick={() => setShowPrintModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Cetak Laporan A4
                  </button>
                </div>
              </div>

              {/* Sub-tabs */}
              <div className="border-b border-slate-200 px-4 pt-2 flex flex-wrap gap-1 bg-white">
                {[
                  { id: 'ringkasan' as PkbSubTab, label: 'Ringkasan & Dampak', icon: FileText },
                  {
                    id: 'modul' as PkbSubTab,
                    label: `Modul & Materi (${selected.lampiranList.filter(l => l.tipe === 'modul').length})`,
                    icon: BookOpen
                  },
                  {
                    id: 'sertifikat' as PkbSubTab,
                    label: `Sertifikat (${selected.lampiranList.filter(l => l.tipe === 'sertifikat').length})`,
                    icon: Award
                  },
                  {
                    id: 'foto' as PkbSubTab,
                    label: `Foto (${selected.lampiranList.filter(l => l.tipe === 'foto').length})`,
                    icon: Camera
                  },
                  { id: 'laporan' as PkbSubTab, label: 'Pratinjau A4', icon: Printer }
                ].map(t => {
                  const Icon = t.icon;
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setActiveTab(t.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                        active
                          ? 'text-indigo-700 border-indigo-600'
                          : 'text-slate-500 border-transparent hover:text-slate-800'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              <div className="p-5 space-y-5">
                {/* Tab: Ringkasan */}
                {activeTab === 'ringkasan' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                        <div className="text-[11px] text-slate-500">Pelaksanaan</div>
                        <div className="font-semibold text-slate-800 mt-0.5">
                          {formatTanggalIndonesia(selected.tanggalMulai)} –{' '}
                          {formatTanggalIndonesia(selected.tanggalSelesai)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                        <div className="text-[11px] text-slate-500">Moda & Tempat</div>
                        <div className="font-semibold text-slate-800 mt-0.5">
                          {selected.moda} · {selected.tempat || '-'}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                        <div className="text-[11px] text-slate-500">Peran & Sertifikat</div>
                        <div className="font-semibold text-slate-800 mt-0.5">
                          {selected.peran} · {selected.nomorSertifikat || 'Belum diinput'}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Ringkasan Materi Pengembangan Diri
                      </label>
                      <textarea
                        rows={4}
                        value={selected.ringkasanMateri}
                        onChange={e =>
                          updateSelected(r => ({ ...r, ringkasanMateri: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 leading-relaxed"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Dampak Terhadap Pembelajaran / Kompetensi Guru
                      </label>
                      <textarea
                        rows={3}
                        value={selected.dampakPembelajaran}
                        onChange={e =>
                          updateSelected(r => ({ ...r, dampakPembelajaran: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 leading-relaxed"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Tindak Lanjut / Rencana Diseminasi
                      </label>
                      <textarea
                        rows={2}
                        value={selected.tindakLanjut || ''}
                        onChange={e =>
                          updateSelected(r => ({ ...r, tindakLanjut: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 leading-relaxed"
                      />
                    </div>
                  </div>
                )}

                {/* Tab: Modul & Materi */}
                {activeTab === 'modul' && (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2.5">
                      <div className="text-xs font-bold text-slate-800">
                        Unggah Modul / Bahan Tayang / Ringkasan PDF
                      </div>
                      <input
                        type="text"
                        value={modulJudul}
                        onChange={e => setModulJudul(e.target.value)}
                        placeholder="Judul modul / materi (mis. Modul Ajar Berdiferensiasi Pertemuan 1)..."
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                      />
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="url"
                          value={modulLink}
                          onChange={e => setModulLink(e.target.value)}
                          placeholder="Atau tempel tautan Google Drive / LMS (https://...)"
                          className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                        />
                        <button
                          onClick={handleAddModulLink}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          Simpan Tautan
                        </button>
                        <input
                          ref={modulInputRef}
                          type="file"
                          multiple
                          className="hidden"
                          onChange={e => {
                            handleUploadAttachment(e.target.files, 'modul');
                            e.target.value = '';
                          }}
                        />
                        <button
                          onClick={() => modulInputRef.current?.click()}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Unggah File Modul
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {selected.lampiranList.filter(l => l.tipe === 'modul').length === 0 ? (
                        <div className="border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-400">
                          Belum ada modul / materi yang dilampirkan.
                        </div>
                      ) : (
                        selected.lampiranList
                          .filter(l => l.tipe === 'modul')
                          .map(m => (
                            <div
                              key={m.id}
                              className="rounded-xl border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                <BookOpen className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-slate-800">{m.judul}</div>
                                  <div className="text-[11px] text-slate-500 truncate">
                                    {m.externalUrl
                                      ? m.externalUrl
                                      : m.fileName
                                      ? `${m.fileName} · ${formatMediaByteSize(m.sizeBytes)}`
                                      : m.caption || 'Catatan modul'}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {(m.hasBinaryBlob || m.externalUrl) && (
                                  <>
                                    {m.hasBinaryBlob && (
                                      <button
                                        onClick={() => setPreviewItem(m)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                        Lihat
                                      </button>
                                    )}
                                    <button
                                      onClick={() => handleDownloadAttachment(m)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
                                    >
                                      {m.externalUrl ? (
                                        <>
                                          <ExternalLink className="w-3.5 h-3.5" />
                                          Buka
                                        </>
                                      ) : (
                                        <>
                                          <Download className="w-3.5 h-3.5" />
                                          Unduh
                                        </>
                                      )}
                                    </button>
                                  </>
                                )}
                                <button
                                  onClick={() => handleDeleteAttachment(m)}
                                  className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))
                      )}
                    </div>
                  </div>
                )}

                {/* Tab: Sertifikat */}
                {activeTab === 'sertifikat' && (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
                      <div className="text-xs font-bold text-emerald-900">
                        Unggah Sertifikat Pencapaian (Gambar JPG/PNG atau PDF)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={sertJudul}
                          onChange={e => setSertJudul(e.target.value)}
                          placeholder="Judul sertifikat..."
                          className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                        />
                        <input
                          type="text"
                          value={sertNomor}
                          onChange={e => setSertNomor(e.target.value)}
                          placeholder="Nomor sertifikat..."
                          className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                        />
                        <input
                          type="date"
                          value={sertTanggal}
                          onChange={e => setSertTanggal(e.target.value)}
                          className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                        />
                      </div>
                      <div>
                        <input
                          ref={sertifikatInputRef}
                          type="file"
                          accept="image/*,application/pdf"
                          multiple
                          className="hidden"
                          onChange={e => {
                            handleUploadAttachment(e.target.files, 'sertifikat');
                            e.target.value = '';
                          }}
                        />
                        <button
                          onClick={() => sertifikatInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Unggah Sertifikat
                        </button>
                      </div>
                    </div>

                    {selected.lampiranList.filter(l => l.tipe === 'sertifikat').length === 0 ? (
                      <div className="border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-400">
                        Belum ada sertifikat yang diunggah.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {selected.lampiranList
                          .filter(l => l.tipe === 'sertifikat')
                          .map(s => (
                            <div
                              key={s.id}
                              className="rounded-xl border border-slate-200 overflow-hidden bg-white shadow-sm"
                            >
                              {(s.mimeType || '').startsWith('image/') ? (
                                <div
                                  className="cursor-pointer bg-slate-100"
                                  onClick={() => setPreviewItem(s)}
                                >
                                  <IndexedImageView
                                    mediaId={s.id}
                                    hasBinaryBlob={s.hasBinaryBlob}
                                    externalUrl={s.externalUrl}
                                    alt={s.judul}
                                    className="w-full h-44 object-contain bg-slate-50"
                                  />
                                </div>
                              ) : (
                                <div
                                  onClick={() => setPreviewItem(s)}
                                  className="h-36 bg-emerald-50/50 flex flex-col items-center justify-center gap-1 cursor-pointer hover:bg-emerald-50"
                                >
                                  <Award className="w-8 h-8 text-emerald-600" />
                                  <span className="text-[11px] font-semibold text-emerald-800">
                                    Klik untuk pratinjau PDF
                                  </span>
                                </div>
                              )}
                              <div className="p-3 space-y-1">
                                <div className="text-xs font-bold text-slate-900">{s.judul}</div>
                                <div className="text-[11px] text-slate-500">
                                  No: {s.nomorDokumen || '-'} ·{' '}
                                  {s.tanggalDokumen ? formatTanggalIndonesia(s.tanggalDokumen) : '-'}
                                </div>
                                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                                  <span className="text-[10px] text-slate-400">
                                    {formatMediaByteSize(s.sizeBytes)}
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <button
                                      onClick={() => setPreviewItem(s)}
                                      className="text-xs text-indigo-600 hover:underline cursor-pointer"
                                    >
                                      Pratinjau
                                    </button>
                                    <button
                                      onClick={() => handleDownloadAttachment(s)}
                                      className="text-slate-500 hover:text-blue-600 cursor-pointer"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      onClick={() => handleDeleteAttachment(s)}
                                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Tab: Foto Dokumentasi */}
                {activeTab === 'foto' && (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={fotoCaption}
                        onChange={e => setFotoCaption(e.target.value)}
                        placeholder="Keterangan foto kegiatan (opsional)..."
                        className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200"
                      />
                      <input
                        ref={fotoInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={e => {
                          handleUploadAttachment(e.target.files, 'foto');
                          e.target.value = '';
                        }}
                      />
                      <button
                        onClick={() => fotoInputRef.current?.click()}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-amber-600 text-white hover:bg-amber-700 cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        Unggah Foto
                      </button>
                    </div>

                    {selected.lampiranList.filter(l => l.tipe === 'foto').length === 0 ? (
                      <div className="border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-400">
                        <ImageIcon className="w-8 h-8 mx-auto text-slate-300 mb-1" />
                        Belum ada dokumentasi foto kegiatan PKB.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {selected.lampiranList
                          .filter(l => l.tipe === 'foto')
                          .map(f => (
                            <div
                              key={f.id}
                              className="rounded-xl border border-slate-200 overflow-hidden bg-white shadow-sm"
                            >
                              <div
                                className="cursor-pointer"
                                onClick={() => setPreviewItem(f)}
                              >
                                <IndexedImageView
                                  mediaId={f.id}
                                  hasBinaryBlob={f.hasBinaryBlob}
                                  externalUrl={f.externalUrl}
                                  alt={f.caption || f.judul}
                                  className="w-full h-40 object-cover"
                                />
                              </div>
                              <div className="p-2.5 space-y-1.5">
                                <input
                                  type="text"
                                  value={f.caption || f.judul}
                                  onChange={e =>
                                    updateSelected(r => ({
                                      ...r,
                                      lampiranList: r.lampiranList.map(l =>
                                        l.id === f.id
                                          ? { ...l, caption: e.target.value, judul: e.target.value }
                                          : l
                                      )
                                    }))
                                  }
                                  className="w-full text-xs font-medium text-slate-800 border-b border-transparent focus:border-indigo-400 focus:outline-none"
                                />
                                <div className="flex items-center justify-between text-[10px] text-slate-400">
                                  <span>{formatMediaByteSize(f.sizeBytes)}</span>
                                  <div className="flex items-center gap-2">
                                    <button
                                      onClick={() => handleDownloadAttachment(f)}
                                      className="hover:text-blue-600 cursor-pointer"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      onClick={() => handleDeleteAttachment(f)}
                                      className="hover:text-rose-600 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Tab: Pratinjau Laporan A4 */}
                {activeTab === 'laporan' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showTtdStempel}
                          onChange={e => setShowTtdStempel(e.target.checked)}
                        />
                        Tampilkan TTD & Stempel Kepala Sekolah
                      </label>
                      <button
                        onClick={() => setShowPrintModal(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
                      >
                        <Printer className="w-4 h-4" />
                        Buka Layar Cetak A4
                      </button>
                    </div>
                    <div className="border border-slate-200 rounded-xl bg-slate-100 p-4 overflow-x-auto">
                      {renderLaporanA4(selected)}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal Form Tambah / Edit Kegiatan PKB */}
      {formOpen && editingRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {records.some(r => r.id === editingRecord.id)
                  ? 'Edit Kegiatan PKB Guru'
                  : 'Tambah Kegiatan PKB Guru'}
              </h3>
              <button
                onClick={() => setFormOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Pilih dari Data Guru Sekolah (Opsional)
                  </label>
                  <select
                    value={editingRecord.guruId || ''}
                    onChange={e => handleSelectGuruInForm(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="">-- Input Manual --</option>
                    {guruList.map(g => (
                      <option key={g.id} value={g.id}>
                        {g.nama} {g.nip ? `(${g.nip})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Nama Guru *
                  </label>
                  <input
                    type="text"
                    value={editingRecord.guruNama}
                    onChange={e =>
                      setEditingRecord({ ...editingRecord, guruNama: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    NIP Guru
                  </label>
                  <input
                    type="text"
                    value={editingRecord.guruNip}
                    onChange={e =>
                      setEditingRecord({ ...editingRecord, guruNip: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Pangkat / Golongan
                  </label>
                  <input
                    type="text"
                    value={editingRecord.guruPangkatGol}
                    onChange={e =>
                      setEditingRecord({ ...editingRecord, guruPangkatGol: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Mata Pelajaran
                  </label>
                  <input
                    type="text"
                    value={editingRecord.mataPelajaran}
                    onChange={e =>
                      setEditingRecord({ ...editingRecord, mataPelajaran: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Nama Kegiatan Pengembangan Diri *
                  </label>
                  <input
                    type="text"
                    value={editingRecord.namaKegiatan}
                    onChange={e =>
                      setEditingRecord({ ...editingRecord, namaKegiatan: e.target.value })
                    }
                    placeholder="Contoh: Diklat Implementasi Pembelajaran Mendalam & Asesmen"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Jenis PKB
                  </label>
                  <select
                    value={editingRecord.jenisKegiatan}
                    onChange={e => {
                      const jenis = e.target.value as PkbJenisKegiatan;
                      setEditingRecord({
                        ...editingRecord,
                        jenisKegiatan: jenis,
                        angkaKredit: estimateAngkaKreditByJp(jenis, editingRecord.jumlahJp)
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                  >
                    {PKB_JENIS_KEGIATAN_LIST.map(j => (
                      <option key={j} value={j}>
                        {j}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Penyelenggara
                  </label>
                  <input
                    type="text"
                    value={editingRecord.penyelenggara}
                    onChange={e =>
                      setEditingRecord({ ...editingRecord, penyelenggara: e.target.value })
                    }
                    placeholder="BBGP Jatim / Dinas Pendidikan / MGMP..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tanggal Mulai
                  </label>
                  <input
                    type="date"
                    value={editingRecord.tanggalMulai}
                    onChange={e =>
                      setEditingRecord({
                        ...editingRecord,
                        tanggalMulai: e.target.value,
                        tahun: Number(e.target.value.slice(0, 4)) || editingRecord.tahun
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tanggal Selesai
                  </label>
                  <input
                    type="date"
                    value={editingRecord.tanggalSelesai}
                    onChange={e =>
                      setEditingRecord({ ...editingRecord, tanggalSelesai: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Moda & Tempat
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={editingRecord.moda}
                      onChange={e =>
                        setEditingRecord({
                          ...editingRecord,
                          moda: e.target.value as PkbModaKegiatan
                        })
                      }
                      className="px-2 py-2 rounded-xl border border-slate-200 bg-white"
                    >
                      <option value="Luring">Luring</option>
                      <option value="Daring">Daring</option>
                      <option value="Hybrid">Hybrid</option>
                    </select>
                    <input
                      type="text"
                      value={editingRecord.tempat}
                      onChange={e =>
                        setEditingRecord({ ...editingRecord, tempat: e.target.value })
                      }
                      placeholder="Tempat / LMS"
                      className="col-span-2 px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Peran & Status
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={editingRecord.peran}
                      onChange={e =>
                        setEditingRecord({
                          ...editingRecord,
                          peran: e.target.value as PkbGuruRecord['peran']
                        })
                      }
                      className="px-2 py-2 rounded-xl border border-slate-200 bg-white"
                    >
                      <option value="Peserta">Peserta</option>
                      <option value="Narasumber">Narasumber</option>
                      <option value="Fasilitator">Fasilitator</option>
                      <option value="Moderator">Moderator</option>
                      <option value="Panitia">Panitia</option>
                    </select>
                    <select
                      value={editingRecord.status}
                      onChange={e =>
                        setEditingRecord({
                          ...editingRecord,
                          status: e.target.value as PkbStatusKegiatan
                        })
                      }
                      className="px-2 py-2 rounded-xl border border-slate-200 bg-white"
                    >
                      <option value="Perencanaan">Perencanaan</option>
                      <option value="Berlangsung">Berlangsung</option>
                      <option value="Selesai">Selesai</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Jumlah JP (Jam Pelajaran)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingRecord.jumlahJp}
                    onChange={e => {
                      const jp = Number(e.target.value) || 0;
                      setEditingRecord({
                        ...editingRecord,
                        jumlahJp: jp,
                        angkaKredit: estimateAngkaKreditByJp(editingRecord.jenisKegiatan, jp)
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Estimasi Angka Kredit (AK — dapat diedit)
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min={0}
                    value={editingRecord.angkaKredit}
                    onChange={e =>
                      setEditingRecord({
                        ...editingRecord,
                        angkaKredit: Number(e.target.value) || 0
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Nomor Sertifikat (Opsional)
                  </label>
                  <input
                    type="text"
                    value={editingRecord.nomorSertifikat || ''}
                    onChange={e =>
                      setEditingRecord({ ...editingRecord, nomorSertifikat: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tanggal Terbit Sertifikat
                  </label>
                  <input
                    type="date"
                    value={editingRecord.tanggalSertifikat || ''}
                    onChange={e =>
                      setEditingRecord({ ...editingRecord, tanggalSertifikat: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={handleSaveForm}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
              >
                Simpan Kegiatan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pratinjau Dokumen / Sertifikat / Foto */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 print:hidden"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="text-xs font-bold text-slate-900 truncate">
                {previewItem.judul}
                {previewItem.nomorDokumen ? ` — ${previewItem.nomorDokumen}` : ''}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleDownloadAttachment(previewItem)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Unduh
                </button>
                <button
                  onClick={() => setPreviewItem(null)}
                  className="text-slate-400 hover:text-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-4">
              <IndexedDocPreview
                mediaId={previewItem.id}
                hasBinaryBlob={previewItem.hasBinaryBlob}
                mimeType={previewItem.mimeType}
                externalUrl={previewItem.externalUrl}
                title={previewItem.judul}
              />
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Print Modal A4 */}
      {showPrintModal && selected && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 flex flex-col print:static print:bg-white print:block">
          <div className="bg-white border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div className="text-sm font-bold text-slate-900">
              Cetak Laporan Pengembangan Diri (PKB Guru) — A4
            </div>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showTtdStempel}
                  onChange={e => setShowTtdStempel(e.target.checked)}
                />
                TTD & Stempel KS
              </label>
              <button
                onClick={() => setTimeout(() => window.print(), 150)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Cetak / Simpan PDF
              </button>
              <button
                onClick={() => setShowPrintModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-6 bg-slate-200/70 print:p-0 print:bg-white print:overflow-visible">
            <div className="shadow-lg print:shadow-none max-w-[210mm] mx-auto bg-white">
              {renderLaporanA4(selected)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
