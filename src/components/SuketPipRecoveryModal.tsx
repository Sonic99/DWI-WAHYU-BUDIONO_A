import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  History,
  Cloud,
  HardDrive,
  FileSpreadsheet,
  ArchiveRestore,
  Loader2,
  CheckSquare,
  Square
} from 'lucide-react';
import { SchoolProfile, Siswa, SuketPipRecord } from '../types';
import {
  RecoveredSuketCandidate,
  RecoveryScanResult,
  scanAndRecoverSuketPipArchives
} from '../services/suketPipArchiveService';

interface SuketPipRecoveryModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentArchive: SuketPipRecord[];
  profile: SchoolProfile;
  siswaList: Siswa[];
  onRestoreSelected: (records: SuketPipRecord[]) => void;
}

const sourceBadgeStyle = (source: RecoveredSuketCandidate['source']): string => {
  switch (source) {
    case 'revision_vault':
      return 'bg-purple-100 text-purple-800 border-purple-200';
    case 'internal_backup':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'surat_keluar':
      return 'bg-blue-100 text-blue-800 border-blue-200';
    case 'audit_log_cloud':
      return 'bg-indigo-100 text-indigo-800 border-indigo-200';
    default:
      return 'bg-amber-100 text-amber-800 border-amber-200';
  }
};

export const SuketPipRecoveryModal: React.FC<SuketPipRecoveryModalProps> = ({
  isOpen,
  onClose,
  currentArchive,
  profile,
  siswaList,
  onRestoreSelected
}) => {
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<RecoveryScanResult | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [showAlreadyExists, setShowAlreadyExists] = useState(false);

  const runScan = async () => {
    setScanning(true);
    try {
      const scan = await scanAndRecoverSuketPipArchives(currentArchive, profile, siswaList);
      setResult(scan);
      // Pre-select only records not yet present in current archive
      const initial = new Set<string>();
      scan.candidates.forEach(c => {
        if (!c.alreadyInArchive) initial.add(c.candidateKey);
      });
      setSelectedKeys(initial);
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      void runScan();
    } else {
      setResult(null);
      setSelectedKeys(new Set());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const missingCandidates = useMemo(
    () => (result?.candidates || []).filter(c => !c.alreadyInArchive),
    [result]
  );

  const existingCandidates = useMemo(
    () => (result?.candidates || []).filter(c => c.alreadyInArchive),
    [result]
  );

  const visibleCandidates = useMemo(
    () => (showAlreadyExists ? result?.candidates || [] : missingCandidates),
    [showAlreadyExists, result, missingCandidates]
  );

  if (!isOpen) return null;

  const toggleKey = (key: string) => {
    setSelectedKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleSelectAllMissing = () => {
    const allSelected =
      missingCandidates.length > 0 &&
      missingCandidates.every(c => selectedKeys.has(c.candidateKey));
    if (allSelected) {
      setSelectedKeys(new Set());
    } else {
      setSelectedKeys(new Set(missingCandidates.map(c => c.candidateKey)));
    }
  };

  const handleConfirmRestore = () => {
    if (!result) return;
    const toRestore = result.candidates
      .filter(c => selectedKeys.has(c.candidateKey))
      .map(c => c.reconstructed);
    if (toRestore.length === 0) return;
    onRestoreSelected(toRestore);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
              <ArchiveRestore className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold leading-snug">
                Pulihkan Arsip Suket PIP yang Tertimpa / Terhapus
              </h2>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Memindai Log Audit Cloud, Log Lokal, Buku Agenda Surat Keluar, Backup Internal, dan Riwayat Revisi tanpa menimpa arsip yang sudah ada.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4 text-xs">
          {/* Source Summary Strip */}
          {result && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div className="p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200">
                <div className="flex items-center gap-1 text-[10px] font-bold text-indigo-800 uppercase">
                  <Cloud className="w-3 h-3" />
                  <span>Log Cloud</span>
                </div>
                <div className="text-sm font-black text-indigo-950 mt-0.5">
                  {result.checkedSources.cloudLogs.checked
                    ? `${result.checkedSources.cloudLogs.count} log`
                    : 'Offline'}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200">
                <div className="flex items-center gap-1 text-[10px] font-bold text-amber-800 uppercase">
                  <History className="w-3 h-3" />
                  <span>Log Lokal</span>
                </div>
                <div className="text-sm font-black text-amber-950 mt-0.5">
                  {result.checkedSources.localLogs.count} log
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-200">
                <div className="flex items-center gap-1 text-[10px] font-bold text-blue-800 uppercase">
                  <FileSpreadsheet className="w-3 h-3" />
                  <span>Surat Keluar</span>
                </div>
                <div className="text-sm font-black text-blue-950 mt-0.5">
                  {result.checkedSources.suratKeluar.count} surat
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-800 uppercase">
                  <HardDrive className="w-3 h-3" />
                  <span>Backup Int.</span>
                </div>
                <div className="text-sm font-black text-emerald-950 mt-0.5">
                  {result.checkedSources.internalBackup.checked
                    ? `${result.checkedSources.internalBackup.count} data`
                    : '-'}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-purple-50/70 border border-purple-200 col-span-2 sm:col-span-1">
                <div className="flex items-center gap-1 text-[10px] font-bold text-purple-800 uppercase">
                  <ArchiveRestore className="w-3 h-3" />
                  <span>Riwayat Rev.</span>
                </div>
                <div className="text-sm font-black text-purple-950 mt-0.5">
                  {result.checkedSources.revisionVault.count} versi
                </div>
              </div>
            </div>
          )}

          {result?.checkedSources.cloudLogs.error && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2 text-[11px]">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Log Audit Cloud belum dapat dipindai ({result.checkedSources.cloudLogs.error}). Pastikan Anda masuk dengan akun Google agar riwayat lama dari cloud ikut dipulihkan.
              </span>
            </div>
          )}

          {scanning ? (
            <div className="py-12 text-center space-y-2 text-slate-600">
              <Loader2 className="w-7 h-7 animate-spin text-blue-600 mx-auto" />
              <p className="font-semibold">Memindai seluruh sumber arsip &amp; log aktivitas...</p>
            </div>
          ) : result ? (
            <>
              {/* Filter / Action Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900">
                    {missingCandidates.length} arsip hilang siap dipulihkan
                  </span>
                  {existingCandidates.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowAlreadyExists(v => !v)}
                      className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                    >
                      {showAlreadyExists
                        ? 'Sembunyikan yang sudah ada'
                        : `Tampilkan juga ${existingCandidates.length} yang sudah ada`}
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {missingCandidates.length > 0 && (
                    <button
                      type="button"
                      onClick={toggleSelectAllMissing}
                      className="px-2.5 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg cursor-pointer"
                    >
                      {missingCandidates.every(c => selectedKeys.has(c.candidateKey))
                        ? 'Batalkan Semua'
                        : 'Pilih Semua yg Hilang'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void runScan()}
                    className="px-2.5 py-1 text-[11px] font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Pindai Ulang</span>
                  </button>
                </div>
              </div>

              {visibleCandidates.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                  <p className="font-bold text-slate-800">
                    Tidak ditemukan arsip Suket PIP tambahan yang hilang.
                  </p>
                  <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                    Seluruh jejak yang masih tercatat di Log Audit, Surat Keluar, Backup Internal, maupun Riwayat Revisi sudah ada di arsip Anda. Mulai sekarang, setiap klik <strong>Simpan Arsip Baru</strong> akan selalu menyimpan entri terpisah tanpa pernah menimpa arsip sebelumnya.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {visibleCandidates.map(cand => {
                    const checked = selectedKeys.has(cand.candidateKey);
                    return (
                      <div
                        key={cand.candidateKey}
                        onClick={() => toggleKey(cand.candidateKey)}
                        className={`p-3 flex items-start gap-3 cursor-pointer transition-colors ${
                          checked
                            ? 'bg-emerald-50/60 hover:bg-emerald-50'
                            : cand.alreadyInArchive
                              ? 'bg-slate-50/70 hover:bg-slate-100/70 opacity-75'
                              : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="pt-0.5 text-emerald-700 shrink-0">
                          {checked ? (
                            <CheckSquare className="w-4 h-4" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded uppercase border ${sourceBadgeStyle(
                                cand.source
                              )}`}
                            >
                              {cand.sourceLabel}
                            </span>
                            <span
                              className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded uppercase ${
                                cand.mode === 'siswa_aktif'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-blue-100 text-blue-800'
                              }`}
                            >
                              {cand.mode === 'siswa_aktif' ? 'Siswa Aktif' : 'PIP / Bank'}
                            </span>
                            {cand.alreadyInArchive && (
                              <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                                Sudah Ada
                              </span>
                            )}
                            <span className="font-bold text-slate-900 truncate">
                              {cand.studentName || '(Blanko Kosong)'}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono text-slate-700">
                            <span className="font-bold text-blue-800">{cand.nomorSuratDisplay}</span>
                            <span className="text-slate-500">{cand.timestampDisplay}</span>
                          </div>
                          {(cand.reconstructed.kelas || cand.reconstructed.nisn) && (
                            <div className="text-[10.5px] text-emerald-800">
                              Data siswa otomatis dicocokkan: Kelas {cand.reconstructed.kelas || '-'} · NISN {cand.reconstructed.nisn || '-'}
                            </div>
                          )}
                          <div className="text-[10px] text-slate-400 truncate">
                            {cand.rawDetail}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Honest info note */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 leading-relaxed">
                <strong>Catatan Pemulihan:</strong> Arsip yang dipulihkan dari <em>Log Audit</em> atau <em>Surat Keluar</em> secara otomatis dilengkapi data identitas dari Master Siswa bila nama/NISN cocok (nominal dana, ID PIP, atau nomor rekening mungkin perlu dicek ulang jika belum tersimpan sebelumnya). Data yang sebelumnya tertimpa tanpa sempat dikirim ke Surat Keluar atau di luar riwayat log yang tersimpan tidak dapat direkonstruksi ulang secara otomatis, namun sistem kini menyimpan setiap surat sebagai arsip baru tanpa menimpa.
              </div>
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate-600">
            {selectedKeys.size} arsip dipilih untuk dipulihkan
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={selectedKeys.size === 0 || scanning}
              onClick={handleConfirmRestore}
              className="px-4 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArchiveRestore className="w-3.5 h-3.5" />
              <span>Pulihkan {selectedKeys.size > 0 ? `(${selectedKeys.size} Arsip)` : ''}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
