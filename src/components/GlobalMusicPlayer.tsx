import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Volume2,
  VolumeX,
  Music2,
  ListMusic,
  ChevronDown,
  Minimize2,
  Upload,
  Trash2,
  X
} from 'lucide-react';
import {
  BUILTIN_MUSIC_TRACKS,
  MusicCategory,
  MusicTrack,
  musicEngine,
  pickRandomTrackIndex
} from '../services/musicEngine';

const STORAGE_MUSIC_PREFS_KEY = 'sip_tu_music_player_prefs_v1';

interface MusicPrefs {
  volume: number;
  muted: boolean;
  shuffle: boolean;
  minimized: boolean;
  lastTrackId: string;
}

const DEFAULT_PREFS: MusicPrefs = {
  volume: 0.55,
  muted: false,
  shuffle: true,
  minimized: false,
  lastTrackId: BUILTIN_MUSIC_TRACKS[0].id
};

const formatTime = (sec: number): string => {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
};

type FilterTab = 'all' | MusicCategory;

export const GlobalMusicPlayer: React.FC = () => {
  const [prefs, setPrefs] = useState<MusicPrefs>(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_MUSIC_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return { ...DEFAULT_PREFS, ...parsed };
        }
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_PREFS;
  });

  const [customTracks, setCustomTracks] = useState<MusicTrack[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterTab>('all');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [customDurationSec, setCustomDurationSec] = useState(0);

  const allTracks = useMemo<MusicTrack[]>(
    () => [...customTracks, ...BUILTIN_MUSIC_TRACKS],
    [customTracks]
  );

  // Start on a random track on initial mount if shuffle is enabled
  const [currentTrackId, setCurrentTrackId] = useState<string>(() => {
    if (DEFAULT_PREFS.shuffle) {
      const randIdx = Math.floor(Math.random() * BUILTIN_MUSIC_TRACKS.length);
      return BUILTIN_MUSIC_TRACKS[randIdx].id;
    }
    return DEFAULT_PREFS.lastTrackId;
  });

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlsRef = useRef<string[]>([]);
  const playTrackRef = useRef<(track: MusicTrack) => void>(() => {});
  const autoAdvanceRef = useRef<() => void>(() => {});

  const currentIdx = useMemo(() => {
    const idx = allTracks.findIndex(t => t.id === currentTrackId);
    return idx >= 0 ? idx : 0;
  }, [allTracks, currentTrackId]);

  const currentTrack = allTracks[currentIdx] || BUILTIN_MUSIC_TRACKS[0];

  // Persist prefs
  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_MUSIC_PREFS_KEY,
        JSON.stringify({ ...prefs, lastTrackId: currentTrackId })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [prefs, currentTrackId]);

  // Sync volume/mute to both engines
  useEffect(() => {
    musicEngine.setVolume(prefs.volume);
    musicEngine.setMuted(prefs.muted);
    if (audioRef.current) {
      audioRef.current.volume = prefs.volume;
      audioRef.current.muted = prefs.muted;
    }
  }, [prefs.volume, prefs.muted]);

  // Cleanup audio & object URLs on unmount
  useEffect(() => {
    return () => {
      musicEngine.stop();
      for (const url of objectUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      objectUrlsRef.current = [];
    };
  }, []);

  const stopBothEngines = useCallback(() => {
    musicEngine.stop();
    if (audioRef.current) {
      audioRef.current.pause();
    }
  }, []);

  const startTrack = useCallback(
    (track: MusicTrack, resetTime = true) => {
      stopBothEngines();
      setCurrentTrackId(track.id);
      if (resetTime) {
        setElapsedSec(0);
      }
      setIsPlaying(true);

      if (track.isCustom && track.objectUrl) {
        const audio = audioRef.current;
        if (audio) {
          if (audio.src !== track.objectUrl) {
            audio.src = track.objectUrl;
          }
          if (resetTime) {
            audio.currentTime = 0;
          }
          audio.volume = prefs.volume;
          audio.muted = prefs.muted;
          audio.play().catch(() => {
            setIsPlaying(false);
          });
        }
      } else {
        musicEngine.setVolume(prefs.volume);
        musicEngine.setMuted(prefs.muted);
        musicEngine.start(track);
      }
    },
    [prefs.volume, prefs.muted, stopBothEngines]
  );

  playTrackRef.current = startTrack;

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      stopBothEngines();
      setIsPlaying(false);
    } else {
      startTrack(currentTrack, false);
    }
  }, [isPlaying, stopBothEngines, startTrack, currentTrack]);

  const handleRandomTrack = useCallback(() => {
    const nextIdx = pickRandomTrackIndex(currentIdx, allTracks.length);
    const next = allTracks[nextIdx];
    if (next) startTrack(next, true);
  }, [currentIdx, allTracks, startTrack]);

  const handleNextTrack = useCallback(() => {
    if (prefs.shuffle) {
      handleRandomTrack();
      return;
    }
    const nextIdx = (currentIdx + 1) % allTracks.length;
    const next = allTracks[nextIdx];
    if (next) startTrack(next, true);
  }, [prefs.shuffle, handleRandomTrack, currentIdx, allTracks, startTrack]);

  const handlePrevTrack = useCallback(() => {
    if (elapsedSec > 4) {
      setElapsedSec(0);
      if (currentTrack.isCustom && audioRef.current) {
        audioRef.current.currentTime = 0;
      }
      return;
    }
    const prevIdx = (currentIdx - 1 + allTracks.length) % allTracks.length;
    const prev = allTracks[prevIdx];
    if (prev) startTrack(prev, true);
  }, [elapsedSec, currentTrack.isCustom, currentIdx, allTracks, startTrack]);

  autoAdvanceRef.current = handleNextTrack;

  // Progress timer for built-in synth tracks
  useEffect(() => {
    if (!isPlaying || currentTrack.isCustom) return;
    const timer = window.setInterval(() => {
      setElapsedSec(prev => {
        if (prev + 1 >= currentTrack.durationSec) {
          window.setTimeout(() => autoAdvanceRef.current(), 0);
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, currentTrack.isCustom, currentTrack.durationSec]);

  const handleAddLocalFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const added: MusicTrack[] = files.map((file, idx) => {
      const objectUrl = URL.createObjectURL(file);
      objectUrlsRef.current.push(objectUrl);
      const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
      return {
        id: `custom-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        title: cleanName || 'Lagu Lokal',
        artist: 'File Perangkat',
        genre: 'Audio Lokal',
        category: 'custom',
        bpm: 0,
        durationSec: 180,
        accent: 'from-rose-400 to-amber-400',
        isCustom: true,
        objectUrl,
        chords: [],
        bass: [],
        melody: [],
        drumPattern: 'lofi',
        chordWave: 'sine',
        leadWave: 'sine',
        filterCutoff: 2000,
        swing: 0
      };
    });

    setCustomTracks(prev => [...added, ...prev]);
    setActiveFilter('custom');
    if (added[0]) {
      playTrackRef.current(added[0]);
    }
    e.target.value = '';
  };

  const handleRemoveCustomTrack = (id: string) => {
    setCustomTracks(prev => {
      const target = prev.find(t => t.id === id);
      if (target?.objectUrl) {
        URL.revokeObjectURL(target.objectUrl);
        objectUrlsRef.current = objectUrlsRef.current.filter(u => u !== target.objectUrl);
      }
      return prev.filter(t => t.id !== id);
    });
    if (currentTrackId === id) {
      const fallback = BUILTIN_MUSIC_TRACKS[pickRandomTrackIndex(0, BUILTIN_MUSIC_TRACKS.length)];
      if (isPlaying) {
        startTrack(fallback, true);
      } else {
        setCurrentTrackId(fallback.id);
        setElapsedSec(0);
      }
    }
  };

  const filteredTracks = useMemo(() => {
    if (activeFilter === 'all') return allTracks;
    return allTracks.filter(t => t.category === activeFilter);
  }, [allTracks, activeFilter]);

  const effectiveDuration = currentTrack.isCustom
    ? customDurationSec || currentTrack.durationSec
    : currentTrack.durationSec;
  const progressPct = effectiveDuration > 0 ? Math.min(100, (elapsedSec / effectiveDuration) * 100) : 0;

  return (
    <div className="no-print print:hidden fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2 select-none max-w-[calc(100vw-2rem)]">
      {/* Hidden native audio element for user-uploaded local MP3/audio tracks */}
      <audio
        ref={audioRef}
        onTimeUpdate={e => {
          if (currentTrack.isCustom) {
            setElapsedSec(e.currentTarget.currentTime);
          }
        }}
        onLoadedMetadata={e => {
          if (currentTrack.isCustom && Number.isFinite(e.currentTarget.duration)) {
            setCustomDurationSec(e.currentTarget.duration);
          }
        }}
        onEnded={() => {
          autoAdvanceRef.current();
        }}
        className="hidden"
      />

      {/* Hidden file picker for custom local songs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="audio/*"
        onChange={handleAddLocalFiles}
        className="hidden"
      />

      {/* Expanded 3D Frosted Playlist Drawer */}
      {isExpanded && !prefs.minimized && (
        <div className="card-3d-dark w-[340px] max-w-[calc(100vw-2rem)] rounded-2xl bg-gradient-to-b from-sky-900/95 via-blue-950/95 to-teal-950/95 backdrop-blur-xl text-white border border-sky-300/30 overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 border-b border-sky-300/20 flex items-center justify-between gap-2 bg-gradient-to-r from-sky-800/70 to-teal-900/60">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-8 h-8 rounded-xl bg-gradient-to-br ${currentTrack.accent} flex items-center justify-center shrink-0 icon-tile-3d text-slate-950`}
              >
                <Music2 className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">
                  {currentTrack.title}
                </div>
                <div className="text-[10.5px] text-slate-300 truncate">
                  {currentTrack.artist} · {currentTrack.genre}
                  {currentTrack.bpm > 0 ? ` · ${currentTrack.bpm} BPM` : ''}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsExpanded(false)}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              title="Ciutkan daftar putar"
              aria-label="Ciutkan daftar putar"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>

          {/* Progress & Transport Controls */}
          <div className="px-4 pt-3 pb-2.5 space-y-3 border-b border-white/10">
            {/* Progress Bar */}
            <div className="space-y-1">
              <div
                onClick={e => {
                  if (!currentTrack.isCustom || !audioRef.current || !effectiveDuration) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  audioRef.current.currentTime = ratio * effectiveDuration;
                  setElapsedSec(ratio * effectiveDuration);
                }}
                className={`h-1.5 w-full rounded-full bg-slate-700/90 overflow-hidden ${
                  currentTrack.isCustom ? 'cursor-pointer' : ''
                }`}
              >
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${currentTrack.accent} transition-[width] duration-300`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-400">
                <span>{formatTime(elapsedSec)}</span>
                <span>{isPlaying ? 'Sedang Memutar' : 'Jeda'}</span>
                <span>{formatTime(effectiveDuration)}</span>
              </div>
            </div>

            {/* Buttons */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setPrefs(p => ({ ...p, shuffle: !p.shuffle }))}
                className={`p-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                  prefs.shuffle
                    ? 'bg-amber-400/20 border-amber-400/50 text-amber-300'
                    : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                }`}
                title={prefs.shuffle ? 'Mode Acak Aktif' : 'Aktifkan Mode Acak'}
                aria-label="Toggle mode acak"
              >
                <Shuffle className="w-3.5 h-3.5" />
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrevTrack}
                  className="p-2 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-slate-200 cursor-pointer"
                  title="Lagu sebelumnya"
                  aria-label="Lagu sebelumnya"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="btn-3d w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 hover:from-blue-400 hover:to-blue-600 text-white border border-blue-300/40 flex items-center justify-center cursor-pointer"
                  title={isPlaying ? 'Jeda musik' : 'Putar musik'}
                  aria-label={isPlaying ? 'Jeda musik' : 'Putar musik'}
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4" />
                  ) : (
                    <Play className="w-4 h-4 ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleNextTrack}
                  className="p-2 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-slate-200 cursor-pointer"
                  title="Lagu berikutnya"
                  aria-label="Lagu berikutnya"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleRandomTrack}
                className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[10.5px] flex items-center gap-1 cursor-pointer transition-colors"
                title="Ganti ke lagu acak sekarang"
              >
                <Shuffle className="w-3 h-3" />
                <span>Acak</span>
              </button>
            </div>

            {/* Volume Control */}
            <div className="flex items-center gap-2.5 pt-0.5">
              <button
                type="button"
                onClick={() => setPrefs(p => ({ ...p, muted: !p.muted }))}
                className="text-slate-300 hover:text-white cursor-pointer"
                title={prefs.muted ? 'Bunyikan' : 'Bisukan'}
                aria-label={prefs.muted ? 'Bunyikan' : 'Bisukan'}
              >
                {prefs.muted || prefs.volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-rose-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-sky-300" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={prefs.muted ? 0 : prefs.volume}
                onChange={e => {
                  const val = Number(e.target.value);
                  setPrefs(p => ({ ...p, volume: val, muted: val === 0 }));
                }}
                aria-label="Volume musik"
                className="flex-1 h-1.5 accent-amber-400 cursor-pointer"
              />
              <span className="text-[10px] font-mono tabular-nums text-slate-400 w-8 text-right">
                {Math.round((prefs.muted ? 0 : prefs.volume) * 100)}%
              </span>
            </div>
          </div>

          {/* Filter Bar + Upload Local MP3 */}
          <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between gap-1.5 overflow-x-auto">
            <div className="flex items-center gap-1 shrink-0">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'chill', label: 'Chill' },
                  { id: 'groove', label: 'Groove' },
                  { id: 'focus', label: 'Fokus' },
                  ...(customTracks.length > 0 ? [{ id: 'custom', label: 'Lokal' }] : [])
                ] as { id: FilterTab; label: string }[]
              ).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveFilter(tab.id)}
                  className={`px-2 py-1 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
                    activeFilter === tab.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-2 py-1 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[10px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
              title="Tambahkan file MP3 / audio dari perangkat Anda"
            >
              <Upload className="w-3 h-3" />
              <span>+ MP3</span>
            </button>
          </div>

          {/* Scrollable Track List */}
          <div className="max-h-52 overflow-y-auto sidebar-scroll divide-y divide-white/5">
            {filteredTracks.map(track => {
              const isActive = track.id === currentTrack.id;
              return (
                <div
                  key={track.id}
                  onClick={() => startTrack(track, true)}
                  className={`px-3.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    isActive ? 'bg-blue-600/25 text-white' : 'hover:bg-white/5 text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full bg-gradient-to-br ${track.accent} shrink-0`}
                    />
                    <div className="min-w-0">
                      <div
                        className={`text-[11.5px] font-semibold truncate ${
                          isActive ? 'text-amber-300' : 'text-white'
                        }`}
                      >
                        {track.title}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {track.genre} · {track.artist}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isActive && isPlaying ? (
                      <div className="flex items-end gap-0.5 h-3" aria-hidden="true">
                        <span className="w-0.5 h-full bg-amber-300 rounded-full eq-bar eq-bar-active" />
                        <span
                          className="w-0.5 h-full bg-amber-300 rounded-full eq-bar eq-bar-active"
                          style={{ animationDelay: '0.18s' }}
                        />
                        <span
                          className="w-0.5 h-full bg-amber-300 rounded-full eq-bar eq-bar-active"
                          style={{ animationDelay: '0.36s' }}
                        />
                      </div>
                    ) : (
                      <span className="text-[10px] font-mono tabular-nums text-slate-400">
                        {formatTime(track.durationSec)}
                      </span>
                    )}
                    {track.isCustom && (
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          handleRemoveCustomTrack(track.id);
                        }}
                        className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                        title="Hapus lagu lokal"
                        aria-label="Hapus lagu lokal"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="px-3.5 py-2 border-t border-white/10 bg-slate-950/60 flex items-center justify-between text-[10px] text-slate-400">
            <span>{allTracks.length} lagu tersedia · Berjalan di semua menu</span>
            <button
              type="button"
              onClick={() => {
                setIsExpanded(false);
                setPrefs(p => ({ ...p, minimized: true }));
              }}
              className="text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>Kecilkan</span>
            </button>
          </div>
        </div>
      )}

      {/* Compact Floating 3D Dock or Minimized Orb */}
      {prefs.minimized ? (
        <button
          type="button"
          onClick={() => setPrefs(p => ({ ...p, minimized: false }))}
          className="btn-3d w-12 h-12 rounded-full bg-gradient-to-br from-sky-500 via-blue-600 to-teal-600 hover:from-sky-400 hover:to-teal-500 text-white border border-sky-200/75 flex items-center justify-center relative cursor-pointer"
          title={
            isPlaying
              ? `Musik aktif: ${currentTrack.title} (klik untuk buka kontrol)`
              : 'Buka pemutar musik latar'
          }
          aria-label="Buka pemutar musik latar"
        >
          <Music2 className={`w-5 h-5 ${isPlaying ? 'text-amber-200' : 'text-white'}`} />
          {isPlaying && (
            <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-300 border-2 border-sky-900" />
          )}
        </button>
      ) : (
        <div className="card-3d-dark rounded-2xl bg-gradient-to-r from-sky-900/94 via-blue-900/94 to-teal-900/94 backdrop-blur-xl text-white border border-sky-300/35 px-2.5 py-2 flex items-center gap-2 max-w-[calc(100vw-2rem)]">
          {/* Play / Pause Button */}
          <button
            type="button"
            onClick={handleTogglePlay}
            className="btn-3d w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 hover:from-blue-400 hover:to-blue-600 border border-blue-300/40 text-white flex items-center justify-center shrink-0 cursor-pointer"
            title={isPlaying ? 'Jeda musik latar' : 'Putar musik latar terkini'}
            aria-label={isPlaying ? 'Jeda musik latar' : 'Putar musik latar'}
          >
            {isPlaying ? (
              <Pause className="w-4 h-4" />
            ) : (
              <Play className="w-4 h-4 ml-0.5" />
            )}
          </button>

          {/* Track Meta + Mini Equalizer */}
          <button
            type="button"
            onClick={() => setIsExpanded(v => !v)}
            className="flex items-center gap-2 min-w-0 max-w-[165px] sm:max-w-[190px] text-left cursor-pointer group"
            title="Buka daftar putar musik"
          >
            <div className="flex items-end gap-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true">
              {[0, 0.16, 0.32, 0.1].map((delay, i) => (
                <span
                  key={i}
                  className={`w-0.5 h-full rounded-full bg-gradient-to-t from-amber-400 to-cyan-300 eq-bar ${
                    isPlaying ? 'eq-bar-active' : ''
                  }`}
                  style={isPlaying ? { animationDelay: `${delay}s` } : undefined}
                />
              ))}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-white truncate group-hover:text-amber-300 transition-colors">
                {currentTrack.title}
              </div>
              <div className="text-[9.5px] text-slate-300 truncate">
                {isPlaying ? currentTrack.genre : 'Klik putar · Acak'}
              </div>
            </div>
          </button>

          {/* Quick Random Track Switch Button */}
          <button
            type="button"
            onClick={handleRandomTrack}
            className="px-2 py-1.5 rounded-lg bg-amber-400/95 hover:bg-amber-300 text-slate-950 font-bold text-[10px] flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
            title="Ganti lagu secara acak"
            aria-label="Ganti lagu secara acak"
          >
            <Shuffle className="w-3 h-3" />
            <span className="hidden sm:inline">Acak</span>
          </button>

          {/* Playlist Expand Button */}
          <button
            type="button"
            onClick={() => setIsExpanded(v => !v)}
            className={`p-1.5 rounded-lg border transition-colors shrink-0 cursor-pointer ${
              isExpanded
                ? 'bg-blue-600/40 border-blue-400/60 text-white'
                : 'bg-white/8 hover:bg-white/15 border-white/10 text-slate-300 hover:text-white'
            }`}
            title="Buka daftar lagu & volume"
            aria-label="Buka daftar lagu dan volume"
          >
            <ListMusic className="w-3.5 h-3.5" />
          </button>

          {/* Minimize to Orb Button */}
          <button
            type="button"
            onClick={() => {
              setIsExpanded(false);
              setPrefs(p => ({ ...p, minimized: true }));
            }}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-slate-400 hover:text-white transition-colors shrink-0 cursor-pointer"
            title="Kecilkan pemutar musik"
            aria-label="Kecilkan pemutar musik"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
