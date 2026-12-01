import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface RootErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  RootErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): RootErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Terjadi gangguan saat memuat aplikasi.'
    };
  }

  handleClearPresensiAndReload = () => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (
          k &&
          (k.includes('presensi') || k.includes('sman9_presensi') || k === 'sip_tu_school_profile_v1')
        ) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach(k => localStorage.removeItem(k));
    } catch {
      // ignore storage access error
    }

    try {
      if ('indexedDB' in window) {
        window.indexedDB.deleteDatabase('sip_tu_presensi_repo_db');
        window.indexedDB.deleteDatabase('sip_tu_presensi_repo_db_v1');
      }
    } catch {
      // ignore IndexedDB error
    }

    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 font-sans text-slate-900">
          <div className="bg-white rounded-2xl border border-rose-200 shadow-lg max-w-lg w-full p-6 space-y-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-rose-700">
                Pemulihan Sistem Otomatis
              </p>
              <h1 className="text-lg font-extrabold text-slate-900 mt-1">
                Tampilan Mengalami Gangguan Data Lokal
              </h1>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Aplikasi menangkap galat runtime ({this.state.errorMessage}) agar tidak terjadi layar putih. Klik tombol pemulihan di bawah untuk membersihkan cache presensi yang korup dan memuat ulang sistem.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={this.handleClearPresensiAndReload}
                className="px-4 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg cursor-pointer"
              >
                Pulihkan Cache Presensi &amp; Muat Ulang
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg cursor-pointer"
              >
                Muat Ulang Saja
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <RootErrorBoundary>
    <App />
  </RootErrorBoundary>
);
