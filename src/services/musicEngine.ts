/**
 * Web Audio API Contemporary Ambient & Modern Instrumental Music Engine
 * 100% browser-native stereo synthesis — zero external MP3 failures, zero CORS,
 * instant playback across all pages of SIP-TU SMA Negeri 9 Surabaya.
 */

export type MusicCategory = 'chill' | 'groove' | 'focus' | 'custom';

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  genre: string;
  category: MusicCategory;
  bpm: number;
  durationSec: number;
  accent: string; // Tailwind gradient class pair for subtle badge dot
  isCustom?: boolean;
  objectUrl?: string;
  // Synthesis blueprint (ignored when isCustom = true)
  chords: number[][]; // 4 bars of MIDI note numbers
  bass: number[]; // MIDI root per bar
  melody: number[]; // Scale MIDI notes (0 = rest)
  drumPattern: 'lofi' | 'neosoul' | 'pop' | 'synth' | 'jazz' | 'tropical' | 'ambient';
  chordWave: OscillatorType;
  leadWave: OscillatorType;
  filterCutoff: number;
  swing: number;
}

export const BUILTIN_MUSIC_TRACKS: MusicTrack[] = [
  {
    id: 'senja-surabaya',
    title: 'Senja di Surabaya',
    artist: 'Lo-Fi Chill Kolektif',
    genre: 'Lo-Fi Chill',
    category: 'chill',
    bpm: 78,
    durationSec: 112,
    accent: 'from-amber-400 to-rose-400',
    chords: [
      [53, 57, 60, 64], // Fmaj7
      [52, 55, 59, 62], // Em7
      [50, 53, 57, 60], // Dm7
      [48, 52, 55, 59]  // Cmaj7
    ],
    bass: [41, 40, 38, 36],
    melody: [72, 0, 74, 76, 0, 72, 69, 0, 71, 0, 67, 69, 0, 64, 67, 0],
    drumPattern: 'lofi',
    chordWave: 'triangle',
    leadWave: 'sine',
    filterCutoff: 1950,
    swing: 0.04
  },
  {
    id: 'kopi-pagi-kampus',
    title: 'Kopi Pagi Kampus',
    artist: 'Neo-Soul Session',
    genre: 'Neo-Soul',
    category: 'groove',
    bpm: 86,
    durationSec: 108,
    accent: 'from-emerald-400 to-cyan-400',
    chords: [
      [51, 55, 58, 62], // Ebmaj7
      [48, 51, 55, 58], // Cm7
      [53, 56, 60, 63], // Fm7
      [46, 50, 53, 56]  // Bb7
    ],
    bass: [39, 36, 41, 34],
    melody: [70, 0, 72, 0, 75, 74, 0, 70, 68, 0, 70, 72, 0, 67, 65, 0],
    drumPattern: 'neosoul',
    chordWave: 'sine',
    leadWave: 'triangle',
    filterCutoff: 2300,
    swing: 0.055
  },
  {
    id: 'langit-biru-smanix',
    title: 'Langit Biru SMANIX',
    artist: 'Indie Breeze',
    genre: 'Indie Pop',
    category: 'groove',
    bpm: 104,
    durationSec: 104,
    accent: 'from-sky-400 to-blue-500',
    chords: [
      [55, 59, 62, 66], // Gmaj7
      [50, 54, 57, 62], // D
      [52, 55, 59, 62], // Em7
      [48, 52, 55, 59]  // Cmaj7
    ],
    bass: [43, 38, 40, 36],
    melody: [74, 71, 0, 74, 76, 74, 71, 0, 72, 71, 67, 0, 69, 71, 67, 0],
    drumPattern: 'pop',
    chordWave: 'triangle',
    leadWave: 'sine',
    filterCutoff: 2900,
    swing: 0.015
  },
  {
    id: 'arus-kota-malam',
    title: 'Arus Kota Malam',
    artist: 'Sunset Synth Lab',
    genre: 'Synthwave Chill',
    category: 'groove',
    bpm: 98,
    durationSec: 116,
    accent: 'from-indigo-400 to-fuchsia-400',
    chords: [
      [57, 60, 64, 67], // Am7
      [53, 57, 60, 64], // Fmaj7
      [48, 52, 55, 59], // Cmaj7
      [55, 59, 62, 67]  // G6
    ],
    bass: [33, 41, 36, 43],
    melody: [76, 0, 72, 76, 79, 0, 76, 72, 74, 0, 71, 74, 76, 74, 72, 0],
    drumPattern: 'synth',
    chordWave: 'sawtooth',
    leadWave: 'triangle',
    filterCutoff: 1850,
    swing: 0
  },
  {
    id: 'harmoni-perpustakaan',
    title: 'Harmoni Perpustakaan',
    artist: 'Bossa Coffee Quartet',
    genre: 'Jazz Lounge',
    category: 'focus',
    bpm: 82,
    durationSec: 120,
    accent: 'from-amber-300 to-yellow-500',
    chords: [
      [50, 53, 57, 60], // Dm7
      [55, 59, 62, 65], // G7
      [48, 52, 55, 59], // Cmaj7
      [57, 61, 64, 67]  // A7
    ],
    bass: [38, 43, 36, 33],
    melody: [69, 72, 0, 74, 72, 0, 71, 67, 0, 64, 67, 72, 0, 69, 67, 64],
    drumPattern: 'jazz',
    chordWave: 'sine',
    leadWave: 'sine',
    filterCutoff: 2450,
    swing: 0.06
  },
  {
    id: 'semangat-muda',
    title: 'Semangat Muda',
    artist: 'Nusantara Tropical',
    genre: 'Tropical Lounge',
    category: 'groove',
    bpm: 112,
    durationSec: 98,
    accent: 'from-teal-400 to-emerald-500',
    chords: [
      [48, 52, 55, 60], // C
      [55, 59, 62, 67], // G
      [57, 60, 64, 67], // Am7
      [53, 57, 60, 64]  // Fmaj7
    ],
    bass: [36, 43, 33, 41],
    melody: [76, 79, 0, 76, 74, 0, 72, 74, 76, 0, 72, 69, 72, 0, 74, 72],
    drumPattern: 'tropical',
    chordWave: 'triangle',
    leadWave: 'sine',
    filterCutoff: 3200,
    swing: 0.01
  },
  {
    id: 'gerimis-sore',
    title: 'Gerimis Sore Tenang',
    artist: 'Piano Fokus Studio',
    genre: 'Ambient Piano',
    category: 'focus',
    bpm: 68,
    durationSec: 124,
    accent: 'from-slate-300 to-sky-400',
    chords: [
      [52, 55, 59, 62], // Em7
      [48, 52, 55, 59], // Cmaj7
      [55, 59, 62, 66], // Gmaj7
      [50, 54, 57, 62]  // D
    ],
    bass: [40, 36, 43, 38],
    melody: [71, 0, 0, 74, 76, 0, 71, 0, 67, 0, 0, 69, 71, 0, 66, 0],
    drumPattern: 'ambient',
    chordWave: 'sine',
    leadWave: 'sine',
    filterCutoff: 2100,
    swing: 0
  },
  {
    id: 'nostalgia-pahlawan',
    title: 'Nostalgia Kota Pahlawan',
    artist: 'Velvet City Pop',
    genre: 'City Pop',
    category: 'groove',
    bpm: 108,
    durationSec: 106,
    accent: 'from-pink-400 to-orange-400',
    chords: [
      [53, 57, 60, 64], // Fmaj7
      [55, 59, 62, 65], // G7
      [52, 55, 59, 62], // Em7
      [57, 60, 64, 67]  // Am7
    ],
    bass: [41, 43, 40, 33],
    melody: [76, 0, 77, 79, 0, 76, 74, 72, 71, 0, 74, 76, 0, 72, 71, 69],
    drumPattern: 'pop',
    chordWave: 'triangle',
    leadWave: 'triangle',
    filterCutoff: 2800,
    swing: 0.025
  },
  {
    id: 'langkah-pasti',
    title: 'Langkah Pasti Pagi',
    artist: 'Akustik Harmoni',
    genre: 'Acoustic Chill',
    category: 'chill',
    bpm: 94,
    durationSec: 110,
    accent: 'from-lime-400 to-teal-400',
    chords: [
      [50, 54, 57, 61], // Dmaj7
      [57, 61, 64, 67], // A7
      [47, 50, 54, 57], // Bm7
      [55, 59, 62, 66]  // Gmaj7
    ],
    bass: [38, 33, 35, 43],
    melody: [74, 0, 73, 71, 69, 0, 73, 74, 71, 0, 69, 66, 69, 0, 71, 0],
    drumPattern: 'lofi',
    chordWave: 'triangle',
    leadWave: 'sine',
    filterCutoff: 2500,
    swing: 0.03
  },
  {
    id: 'cahaya-bintang',
    title: 'Cahaya Bintang Timur',
    artist: 'Dreamscape Chill',
    genre: 'Chill Electronic',
    category: 'chill',
    bpm: 90,
    durationSec: 118,
    accent: 'from-cyan-400 to-indigo-400',
    chords: [
      [56, 60, 63, 67], // Abmaj7
      [53, 56, 60, 63], // Fm7
      [49, 53, 56, 60], // Dbmaj7
      [51, 55, 58, 61]  // Eb7
    ],
    bass: [44, 41, 37, 39],
    melody: [75, 0, 79, 0, 77, 75, 72, 0, 73, 0, 72, 70, 0, 68, 70, 0],
    drumPattern: 'synth',
    chordWave: 'sine',
    leadWave: 'sine',
    filterCutoff: 2150,
    swing: 0.02
  }
];

const midiToFreq = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

export function pickRandomTrackIndex(currentIndex: number, total: number): number {
  if (total <= 1) return 0;
  let next = Math.floor(Math.random() * total);
  if (next === currentIndex) {
    next = (currentIndex + 1 + Math.floor(Math.random() * (total - 1))) % total;
  }
  return next;
}

class AmbientMusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private delaySend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private schedulerTimer: number | null = null;
  private currentTrack: MusicTrack | null = null;
  private step = 0; // 16th-note step counter
  private volume = 0.55;
  private muted = false;
  private playing = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.filterNode = this.ctx.createBiquadFilter();
      this.filterNode.type = 'lowpass';
      this.filterNode.frequency.value = 2200;
      this.filterNode.Q.value = 0.65;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;

      // Soft stereo-like feedback delay for warm room atmosphere
      const delay = this.ctx.createDelay(1.0);
      delay.delayTime.value = 0.28;
      const delayFeedback = this.ctx.createGain();
      delayFeedback.gain.value = 0.26;
      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 1400;
      this.delaySend = this.ctx.createGain();
      this.delaySend.gain.value = 0.22;

      this.filterNode.connect(this.masterGain);
      this.delaySend.connect(delay);
      delay.connect(delayFilter);
      delayFilter.connect(delayFeedback);
      delayFeedback.connect(delay);
      delayFilter.connect(this.masterGain);

      this.masterGain.connect(this.ctx.destination);

      // Reusable short white noise buffer for snare / hi-hat
      const bufferSize = this.ctx.sampleRate * 0.4;
      this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return this.ctx;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.applyMasterGain();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMasterGain();
  }

  private applyMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.playing && !this.muted ? this.volume * 0.34 : 0;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(target, now, 0.08);
  }

  public start(track: MusicTrack): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    this.stopScheduler();
    this.currentTrack = track;
    this.step = 0;
    this.playing = true;

    if (this.filterNode) {
      this.filterNode.frequency.setTargetAtTime(track.filterCutoff, ctx.currentTime, 0.12);
    }

    this.applyMasterGain();

    const stepMs = (60 / track.bpm / 4) * 1000;
    // Play first beat immediately for instant responsive feel
    this.triggerStep();
    this.schedulerTimer = window.setInterval(() => {
      if (!this.playing || !this.currentTrack) return;
      this.triggerStep();
    }, stepMs);
  }

  public stop(): void {
    this.playing = false;
    this.stopScheduler();
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0, now, 0.06);
    }
  }

  private stopScheduler(): void {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  private triggerStep(): void {
    const ctx = this.ctx;
    const track = this.currentTrack;
    const out = this.filterNode;
    if (!ctx || !track || !out) return;

    const beatInBar = this.step % 16;
    const barIndex = Math.floor(this.step / 16) % track.chords.length;
    const stepDurSec = 60 / track.bpm / 4;
    const isOffSixteenth = beatInBar % 2 === 1;
    const now = ctx.currentTime + (isOffSixteenth ? track.swing * stepDurSec : 0);

    // 1. Warm Chord Pad / Rhodes hit at start of bar (and gentle re-articulation on beat 3)
    const chord = track.chords[barIndex];
    if (beatInBar === 0) {
      this.playChord(chord, now, stepDurSec * 15.2, track.chordWave, 0.11);
    } else if (
      (track.drumPattern === 'neosoul' || track.drumPattern === 'jazz') &&
      beatInBar === 10
    ) {
      this.playChord(chord, now, stepDurSec * 5.2, track.chordWave, 0.065);
    }

    // 2. Warm Sub-Bass
    const bassMidi = track.bass[barIndex];
    if (beatInBar === 0) {
      this.playBass(bassMidi, now, stepDurSec * 7.5, 0.24);
    } else if (beatInBar === 8 && track.drumPattern !== 'ambient') {
      this.playBass(
        track.drumPattern === 'pop' || track.drumPattern === 'tropical'
          ? bassMidi + 12
          : bassMidi,
        now,
        stepDurSec * 5.5,
        0.16
      );
    } else if (beatInBar === 14 && (track.drumPattern === 'neosoul' || track.drumPattern === 'synth')) {
      this.playBass(bassMidi + 7, now, stepDurSec * 2, 0.11);
    }

    // 3. Melodic Lead / Gentle Arpeggio
    const melodyNote = track.melody[beatInBar % track.melody.length];
    if (melodyNote > 0) {
      // Shift octave slightly every 2nd loop for organic non-repetitive musicality
      const cycleShift = Math.floor(this.step / 64) % 2 === 1 && beatInBar % 4 === 0 ? 12 : 0;
      const playNote = Math.min(88, melodyNote + cycleShift);
      const leadVol = track.drumPattern === 'ambient' ? 0.09 : 0.075;
      this.playLead(playNote, now, stepDurSec * 3.4, track.leadWave, leadVol);
    }

    // 4. Percussion Groove
    if (track.drumPattern !== 'ambient') {
      const p = track.drumPattern;
      // Kick
      const isKick =
        p === 'pop' || p === 'tropical' || p === 'synth'
          ? beatInBar === 0 || beatInBar === 4 || beatInBar === 8 || beatInBar === 12
          : p === 'jazz'
          ? beatInBar === 0 || beatInBar === 10
          : beatInBar === 0 || beatInBar === 7 || beatInBar === 10;
      if (isKick) this.playKick(now, p === 'jazz' ? 0.16 : 0.28);

      // Soft Brushed Snare / Clap
      const isSnare =
        p === 'jazz'
          ? beatInBar === 6 || beatInBar === 12
          : beatInBar === 4 || beatInBar === 12;
      if (isSnare) this.playSnare(now, p === 'lofi' || p === 'jazz' ? 0.07 : 0.1);

      // Soft Hi-Hat / Shaker
      const isHat =
        p === 'tropical' || p === 'pop'
          ? beatInBar % 2 === 0 || beatInBar === 15
          : beatInBar % 2 === 0;
      if (isHat) {
        const hatAccent = beatInBar % 4 === 2 ? 0.045 : 0.025;
        this.playHat(now, hatAccent);
      }
    }

    this.step += 1;
  }

  private playChord(
    midiNotes: number[],
    time: number,
    duration: number,
    type: OscillatorType,
    volume: number
  ): void {
    const ctx = this.ctx;
    const out = this.filterNode;
    if (!ctx || !out) return;

    const perNote = volume / Math.max(1, midiNotes.length);
    for (const midi of midiNotes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(midiToFreq(midi), time);
      // Slight subtle warmth detune
      osc.detune.value = (Math.random() - 0.5) * 6;

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(perNote, time + 0.045);
      gain.gain.exponentialRampToValueAtTime(perNote * 0.62, time + duration * 0.45);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

      osc.connect(gain);
      gain.connect(out);
      if (this.delaySend) gain.connect(this.delaySend);

      osc.start(time);
      osc.stop(time + duration + 0.05);
    }
  }

  private playBass(midi: number, time: number, duration: number, volume: number): void {
    const ctx = this.ctx;
    const out = this.filterNode;
    if (!ctx || !out) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(midiToFreq(midi), time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc.connect(gain);
    gain.connect(out);
    osc.start(time);
    osc.stop(time + duration + 0.04);
  }

  private playLead(
    midi: number,
    time: number,
    duration: number,
    type: OscillatorType,
    volume: number
  ): void {
    const ctx = this.ctx;
    const out = this.filterNode;
    if (!ctx || !out) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(midiToFreq(midi), time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc.connect(gain);
    gain.connect(out);
    if (this.delaySend) gain.connect(this.delaySend);

    osc.start(time);
    osc.stop(time + duration + 0.06);
  }

  private playKick(time: number, volume: number): void {
    const ctx = this.ctx;
    const out = this.filterNode;
    if (!ctx || !out) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(128, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);

    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.18);

    osc.connect(gain);
    gain.connect(out);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  private playSnare(time: number, volume: number): void {
    const ctx = this.ctx;
    const out = this.filterNode;
    if (!ctx || !out || !this.noiseBuffer) return;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, time);
    bp.Q.value = 1.1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.13);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(out);
    noise.start(time);
    noise.stop(time + 0.15);
  }

  private playHat(time: number, volume: number): void {
    const ctx = this.ctx;
    const out = this.filterNode;
    if (!ctx || !out || !this.noiseBuffer) return;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6400, time);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);

    noise.connect(hp);
    hp.connect(gain);
    gain.connect(out);
    noise.start(time);
    noise.stop(time + 0.055);
  }
}

export const musicEngine = new AmbientMusicEngine();
