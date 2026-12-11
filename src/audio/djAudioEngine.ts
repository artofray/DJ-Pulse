import {
  CrowdPassthroughState,
  DeckId,
  DeckState,
  MixerState,
  SynthPattern,
  Track,
  VenueProfile,
} from '../types/dj';
import { VENUE_PROFILES } from '../data/djCatalog';

interface DeckAudioChannel {
  deckId: DeckId;
  inputGain: GainNode;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  colorFilter: BiquadFilterNode;
  faderGain: GainNode;
  crossfadeGain: GainNode;
  analyser: AnalyserNode;
  audioElement: HTMLAudioElement;
  mediaSource: MediaElementAudioSourceNode | null;
  loadedAudioUrl: string | null;
  useStreamAudio: boolean;
  isPlaying: boolean;
  bpm: number;
  pitchPercent: number;
  currentTime: number;
  duration: number;
  loopActive: boolean;
  loopStart: number;
  loopEnd: number;
  loopBars: 1 | 2 | 4 | 8;
  stepIndex: number;
  nextNoteTime: number;
  pattern: SynthPattern;
  stemMutes: { kick: boolean; perc: boolean; bass: boolean; synth: boolean };
  onStepCallback?: (step: number) => void;
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class DjAudioEngine {
  private ctx: AudioContext | null = null;
  private channels: Record<DeckId, DeckAudioChannel | null> = { A: null, B: null };
  private masterSum: GainNode | null = null;
  private masterCompressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;

  // Master FX nodes
  private echoDelay: DelayNode | null = null;
  private echoFeedback: GainNode | null = null;
  private echoWet: GainNode | null = null;
  private reverbConvolver: ConvolverNode | null = null;
  private reverbWet: GainNode | null = null;
  private hpfWashNode: BiquadFilterNode | null = null;

  // Venue & Crowd Passthrough bus
  private directBoothGain: GainNode | null = null;
  private venueConvolver: ConvolverNode | null = null;
  private venueBassEq: BiquadFilterNode | null = null;
  private venueAirFilter: BiquadFilterNode | null = null;
  private venueWetGain: GainNode | null = null;
  private crowdNoiseGain: GainNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  private crowdMasterGain: GainNode | null = null;
  private crowdEnergyFactor = 0.45;
  private passthroughEnabled = true;
  private roomWetMix = 0.38;
  private crowdVolume = 0.35;
  private currentVenueId = 'warehouse';

  private noiseBuffer: AudioBuffer | null = null;
  private schedulerId: number | null = null;
  private lastTickPerf = 0;

  private ensureContext(): AudioContext {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Generate shared noise buffer (2 seconds stereo pink-ish noise)
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(2, bufferSize, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = noiseBuffer.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.18) * 0.65;
      }
    }
    this.noiseBuffer = noiseBuffer;

    // Master bus
    const masterSum = ctx.createGain();
    masterSum.gain.value = 0.95;

    const hpfWashNode = ctx.createBiquadFilter();
    hpfWashNode.type = 'highpass';
    hpfWashNode.frequency.value = 20;
    hpfWashNode.Q.value = 1.2;

    // Master FX: Echo Delay
    const echoDelay = ctx.createDelay(1.5);
    echoDelay.delayTime.value = 0.35;
    const echoFeedback = ctx.createGain();
    echoFeedback.gain.value = 0.48;
    const echoWet = ctx.createGain();
    echoWet.gain.value = 0;
    const echoTone = ctx.createBiquadFilter();
    echoTone.type = 'bandpass';
    echoTone.frequency.value = 1600;
    echoTone.Q.value = 0.8;

    hpfWashNode.connect(echoDelay);
    echoDelay.connect(echoTone);
    echoTone.connect(echoFeedback);
    echoFeedback.connect(echoDelay);
    echoTone.connect(echoWet);

    // Master FX: Club Reverb
    const reverbConvolver = ctx.createConvolver();
    reverbConvolver.buffer = this.createImpulseResponse(ctx, 2.2, 2.5);
    const reverbWet = ctx.createGain();
    reverbWet.gain.value = 0;
    hpfWashNode.connect(reverbConvolver);
    reverbConvolver.connect(reverbWet);

    // Limiter / Compressor
    const masterCompressor = ctx.createDynamicsCompressor();
    masterCompressor.threshold.value = -8;
    masterCompressor.knee.value = 12;
    masterCompressor.ratio.value = 6;
    masterCompressor.attack.value = 0.004;
    masterCompressor.release.value = 0.14;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.85;

    const masterAnalyser = ctx.createAnalyser();
    masterAnalyser.fftSize = 256;
    masterAnalyser.smoothingTimeConstant = 0.78;

    masterSum.connect(hpfWashNode);
    hpfWashNode.connect(masterCompressor);
    echoWet.connect(masterCompressor);
    reverbWet.connect(masterCompressor);
    masterCompressor.connect(masterGain);

    // Split masterGain into Direct Booth Monitor + Venue Acoustic Passthrough
    const directBoothGain = ctx.createGain();
    directBoothGain.gain.value = 1.0;

    const venueConvolver = ctx.createConvolver();
    const venueBassEq = ctx.createBiquadFilter();
    venueBassEq.type = 'lowshelf';
    venueBassEq.frequency.value = 110;
    venueBassEq.gain.value = 3.5;

    const venueAirFilter = ctx.createBiquadFilter();
    venueAirFilter.type = 'lowpass';
    venueAirFilter.frequency.value = 12500;
    venueAirFilter.Q.value = 0.7;

    const venueWetGain = ctx.createGain();
    venueWetGain.gain.value = 0.35;

    masterGain.connect(directBoothGain);
    directBoothGain.connect(masterAnalyser);

    masterGain.connect(venueBassEq);
    venueBassEq.connect(venueAirFilter);
    venueAirFilter.connect(venueConvolver);
    venueConvolver.connect(venueWetGain);
    venueWetGain.connect(masterAnalyser);

    // Continuous Crowd Ambience bed (routed through venue acoustics into master output)
    const crowdSource = ctx.createBufferSource();
    crowdSource.buffer = noiseBuffer;
    crowdSource.loop = true;

    const crowdFilter = ctx.createBiquadFilter();
    crowdFilter.type = 'bandpass';
    crowdFilter.frequency.value = 720;
    crowdFilter.Q.value = 1.1;

    const crowdNoiseGain = ctx.createGain();
    crowdNoiseGain.gain.value = 0.08;

    const crowdMasterGain = ctx.createGain();
    crowdMasterGain.gain.value = 0.25;

    crowdSource.connect(crowdFilter);
    crowdFilter.connect(crowdNoiseGain);
    crowdNoiseGain.connect(crowdMasterGain);
    crowdMasterGain.connect(masterAnalyser);
    crowdSource.start();

    masterAnalyser.connect(ctx.destination);

    this.masterSum = masterSum;
    this.masterCompressor = masterCompressor;
    this.masterGain = masterGain;
    this.masterAnalyser = masterAnalyser;
    this.echoDelay = echoDelay;
    this.echoFeedback = echoFeedback;
    this.echoWet = echoWet;
    this.reverbConvolver = reverbConvolver;
    this.reverbWet = reverbWet;
    this.hpfWashNode = hpfWashNode;

    this.directBoothGain = directBoothGain;
    this.venueConvolver = venueConvolver;
    this.venueBassEq = venueBassEq;
    this.venueAirFilter = venueAirFilter;
    this.venueWetGain = venueWetGain;
    this.crowdNoiseGain = crowdNoiseGain;
    this.crowdFilter = crowdFilter;
    this.crowdMasterGain = crowdMasterGain;

    this.channels.A = this.createDeckChannel(ctx, 'A', masterSum);
    this.channels.B = this.createDeckChannel(ctx, 'B', masterSum);

    this.applyVenueProfile(this.currentVenueId);
    this.updatePassthroughGains();
    this.startScheduler();

    return ctx;
  }

  private createDeckChannel(ctx: AudioContext, deckId: DeckId, destination: AudioNode): DeckAudioChannel {
    const inputGain = ctx.createGain();
    inputGain.gain.value = 0.9;

    const eqLow = ctx.createBiquadFilter();
    eqLow.type = 'lowshelf';
    eqLow.frequency.value = 260;
    eqLow.gain.value = 0;

    const eqMid = ctx.createBiquadFilter();
    eqMid.type = 'peaking';
    eqMid.frequency.value = 1100;
    eqMid.Q.value = 0.9;
    eqMid.gain.value = 0;

    const eqHigh = ctx.createBiquadFilter();
    eqHigh.type = 'highshelf';
    eqHigh.frequency.value = 4200;
    eqHigh.gain.value = 0;

    const colorFilter = ctx.createBiquadFilter();
    colorFilter.type = 'allpass';
    colorFilter.frequency.value = 1000;
    colorFilter.Q.value = 1.0;

    const faderGain = ctx.createGain();
    faderGain.gain.value = 0.85;

    const crossfadeGain = ctx.createGain();
    crossfadeGain.gain.value = deckId === 'A' ? 1 : 0;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.78;

    inputGain.connect(eqLow);
    eqLow.connect(eqMid);
    eqMid.connect(eqHigh);
    eqHigh.connect(colorFilter);
    colorFilter.connect(faderGain);
    faderGain.connect(analyser);
    analyser.connect(crossfadeGain);
    crossfadeGain.connect(destination);

    const audioElement = new Audio();
    audioElement.crossOrigin = 'anonymous';
    audioElement.loop = true;
    audioElement.preload = 'auto';

    let mediaSource: MediaElementAudioSourceNode | null = null;
    try {
      mediaSource = ctx.createMediaElementSource(audioElement);
      mediaSource.connect(inputGain);
    } catch {
      mediaSource = null;
    }

    return {
      deckId,
      inputGain,
      eqLow,
      eqMid,
      eqHigh,
      colorFilter,
      faderGain,
      crossfadeGain,
      analyser,
      audioElement,
      mediaSource,
      loadedAudioUrl: null,
      useStreamAudio: false,
      isPlaying: false,
      bpm: 128,
      pitchPercent: 0,
      currentTime: 0,
      duration: 210,
      loopActive: false,
      loopStart: 0,
      loopEnd: 8,
      loopBars: 4,
      stepIndex: 0,
      nextNoteTime: ctx.currentTime + 0.05,
      pattern: {
        rootMidi: 45,
        scaleIntervals: [0, 2, 3, 5, 7, 8, 10, 12],
        kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
        snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
        hat: [0, 0, 2, 0, 0, 1, 2, 0, 0, 0, 2, 1, 0, 1, 2, 0],
        bass: [0, null, 0, 2, null, 0, null, 4, 0, null, 3, null, 2, null, 0, null],
        synth: [0, null, null, 4, null, null, 2, null, null, 5, null, null, 4, null, null, null],
        timbre: 'house',
      },
      stemMutes: { kick: false, perc: false, bass: false, synth: false },
    };
  }

  private createImpulseResponse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const channelData = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        // Subtle early reflections + smooth diffuse tail
        const early = i < ctx.sampleRate * 0.04 ? 0.5 : 1.0;
        channelData[i] = (Math.random() * 2 - 1) * env * early * 0.65;
      }
    }
    return impulse;
  }

  public initIfNeeded(): void {
    this.ensureContext();
  }

  public loadTrack(
    deckId: DeckId,
    track: Track,
    onAudioError?: (msg: string | null) => void,
    onDurationUpdate?: (dur: number) => void
  ): void {
    const ctx = this.ensureContext();
    const ch = this.channels[deckId];
    if (!ch) return;

    ch.bpm = track.bpm;
    ch.pitchPercent = 0;
    ch.currentTime = 0;
    ch.duration = track.durationSec;
    ch.pattern = track.pattern;
    ch.stepIndex = 0;
    ch.nextNoteTime = ctx.currentTime + 0.04;
    ch.loopActive = false;

    if (track.audioUrl) {
      ch.useStreamAudio = true;
      if (ch.loadedAudioUrl !== track.audioUrl) {
        ch.audioElement.pause();
        ch.audioElement.src = track.audioUrl;
        ch.audioElement.load();
        ch.loadedAudioUrl = track.audioUrl;
      }
      ch.audioElement.currentTime = 0;
      ch.audioElement.playbackRate = 1;
      ch.audioElement.onloadedmetadata = () => {
        if (Number.isFinite(ch.audioElement.duration) && ch.audioElement.duration > 1) {
          ch.duration = ch.audioElement.duration;
          onDurationUpdate?.(ch.audioElement.duration);
        }
        onAudioError?.(null);
      };
      ch.audioElement.onerror = () => {
        // Fallback gracefully to tempo-synced groove engine if remote stream blocks playback
        ch.useStreamAudio = false;
        onAudioError?.(
          'Remote audio stream unavailable — playing tempo-synced practice stem groove instead.'
        );
      };
      if (ch.isPlaying) {
        void ch.audioElement.play().catch(() => {
          ch.useStreamAudio = false;
        });
      }
    } else {
      ch.useStreamAudio = false;
      ch.audioElement.pause();
      ch.loadedAudioUrl = null;
      onAudioError?.(null);
    }
  }

  public updatePattern(deckId: DeckId, pattern: SynthPattern): void {
    const ch = this.channels[deckId];
    if (!ch) return;
    ch.pattern = pattern;
  }

  public syncDeckState(deck: DeckState): void {
    const ctx = this.ensureContext();
    const ch = this.channels[deck.id];
    if (!ch) return;

    const now = ctx.currentTime;
    ch.bpm = deck.effectiveBpm;
    ch.pitchPercent = deck.pitchPercent;
    ch.stemMutes = deck.stemMutes;
    ch.loopActive = deck.loopActive;
    ch.loopBars = deck.loopBars;

    // 3-band EQ with kills
    ch.eqLow.gain.setTargetAtTime(deck.killLow ? -42 : deck.eqLow, now, 0.02);
    ch.eqMid.gain.setTargetAtTime(deck.killMid ? -42 : deck.eqMid, now, 0.02);
    ch.eqHigh.gain.setTargetAtTime(deck.killHigh ? -42 : deck.eqHigh, now, 0.02);

    // Bipolar Color Filter
    if (Math.abs(deck.filter) < 0.04) {
      ch.colorFilter.type = 'allpass';
      ch.colorFilter.frequency.setTargetAtTime(1000, now, 0.03);
      ch.colorFilter.Q.setTargetAtTime(0.7, now, 0.03);
    } else if (deck.filter < 0) {
      // LPF sweep from 16kHz down to 180Hz
      const amt = Math.min(1, Math.abs(deck.filter));
      const freq = 16000 * Math.pow(180 / 16000, amt);
      ch.colorFilter.type = 'lowpass';
      ch.colorFilter.frequency.setTargetAtTime(freq, now, 0.03);
      ch.colorFilter.Q.setTargetAtTime(1.2 + amt * 4.5, now, 0.03);
    } else {
      // HPF sweep from 40Hz up to 4800Hz
      const amt = Math.min(1, deck.filter);
      const freq = 40 * Math.pow(4800 / 40, amt);
      ch.colorFilter.type = 'highpass';
      ch.colorFilter.frequency.setTargetAtTime(freq, now, 0.03);
      ch.colorFilter.Q.setTargetAtTime(1.2 + amt * 4.5, now, 0.03);
    }

    // Channel Fader
    ch.faderGain.gain.setTargetAtTime(deck.volume, now, 0.02);

    // Play/Pause sync
    if (deck.isPlaying && !ch.isPlaying) {
      ch.isPlaying = true;
      ch.nextNoteTime = ctx.currentTime + 0.02;
      if (ch.useStreamAudio) {
        ch.audioElement.playbackRate = 1 + deck.pitchPercent / 100;
        void ch.audioElement.play().catch(() => {
          ch.useStreamAudio = false;
        });
      }
    } else if (!deck.isPlaying && ch.isPlaying) {
      ch.isPlaying = false;
      if (ch.useStreamAudio) {
        ch.audioElement.pause();
      }
    } else if (ch.isPlaying && ch.useStreamAudio) {
      ch.audioElement.playbackRate = Math.max(0.5, Math.min(1.5, 1 + deck.pitchPercent / 100));
    }
  }

  public syncMixerState(mixer: MixerState): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(mixer.masterVolume * 0.92, now, 0.025);
    }

    // Crossfader (-1 = A, +1 = B)
    const x = (mixer.crossfader + 1) / 2; // 0..1
    let gainA = 1;
    let gainB = 1;
    if (mixer.crossfaderCurve === 'blend') {
      // Equal-power club curve
      gainA = Math.cos(x * Math.PI * 0.5);
      gainB = Math.sin(x * Math.PI * 0.5);
    } else {
      // Sharp scratch/cut curve
      gainA = x > 0.88 ? (1 - x) / 0.12 : 1;
      gainB = x < 0.12 ? x / 0.12 : 1;
    }

    this.channels.A?.crossfadeGain.gain.setTargetAtTime(gainA, now, 0.015);
    this.channels.B?.crossfadeGain.gain.setTargetAtTime(gainB, now, 0.015);

    // Master FX
    if (this.echoWet && this.echoDelay) {
      const refBpm = this.channels.A?.isPlaying
        ? this.channels.A.bpm
        : this.channels.B?.bpm || 126;
      const dottedEighth = (60 / Math.max(80, refBpm)) * 0.75;
      this.echoDelay.delayTime.setTargetAtTime(dottedEighth, now, 0.05);
      this.echoWet.gain.setTargetAtTime(mixer.fx.echo ? 0.52 : 0, now, 0.04);
    }
    if (this.reverbWet) {
      this.reverbWet.gain.setTargetAtTime(mixer.fx.reverb ? 0.48 : 0, now, 0.05);
    }
    if (this.hpfWashNode) {
      this.hpfWashNode.frequency.setTargetAtTime(mixer.fx.hpfWash ? 1100 : 20, now, 0.08);
      this.hpfWashNode.Q.setTargetAtTime(mixer.fx.hpfWash ? 2.4 : 0.7, now, 0.08);
    }
  }

  public triggerVinylBrake(deckId: DeckId): void {
    const ch = this.channels[deckId];
    if (!ch || !ch.isPlaying) return;
    if (ch.useStreamAudio) {
      const startRate = ch.audioElement.playbackRate;
      const steps = 12;
      let i = 0;
      const timer = window.setInterval(() => {
        i++;
        const frac = Math.max(0.15, startRate * (1 - i / steps));
        ch.audioElement.playbackRate = frac;
        if (i >= steps) {
          window.clearInterval(timer);
          ch.audioElement.playbackRate = startRate;
        }
      }, 45);
    } else {
      const origBpm = ch.bpm;
      let i = 0;
      const timer = window.setInterval(() => {
        i++;
        ch.bpm = Math.max(45, origBpm * (1 - i * 0.09));
        if (i >= 7) {
          window.clearInterval(timer);
          ch.bpm = origBpm;
        }
      }, 55);
    }
  }

  public seekDeck(deckId: DeckId, seconds: number): void {
    const ch = this.channels[deckId];
    if (!ch) return;
    const clamped = Math.max(0, Math.min(ch.duration, seconds));
    ch.currentTime = clamped;
    if (ch.useStreamAudio) {
      ch.audioElement.currentTime = clamped;
    }
    const beatsPerSec = ch.bpm / 60;
    ch.stepIndex = Math.floor(clamped * beatsPerSec * 4) % 16;
  }

  public nudgeDeck(deckId: DeckId, deltaSeconds: number): void {
    const ch = this.channels[deckId];
    if (!ch) return;
    this.seekDeck(deckId, ch.currentTime + deltaSeconds);
  }

  public syncPassthroughState(state: CrowdPassthroughState): void {
    const venueChanged = this.currentVenueId !== state.venueId;
    this.currentVenueId = state.venueId;
    this.passthroughEnabled = state.enabled;
    this.roomWetMix = state.roomWetMix;
    this.crowdVolume = state.crowdVolume;

    if (this.ctx) {
      if (venueChanged) {
        this.applyVenueProfile(state.venueId);
      }
      this.updatePassthroughGains();
    }
  }

  public setCrowdEnergyFactor(energy0to100: number): void {
    this.crowdEnergyFactor = Math.max(0, Math.min(1, energy0to100 / 100));
    if (this.ctx && this.crowdNoiseGain && this.crowdFilter) {
      const now = this.ctx.currentTime;
      const base = this.passthroughEnabled ? 0.03 + this.crowdEnergyFactor * 0.14 : 0;
      this.crowdNoiseGain.gain.setTargetAtTime(base, now, 0.25);
      // Higher crowd excitement brightens the room ambience spectrum
      this.crowdFilter.frequency.setTargetAtTime(480 + this.crowdEnergyFactor * 850, now, 0.3);
    }
  }

  public triggerCrowdCheer(intensity = 0.8): void {
    if (!this.ctx || !this.noiseBuffer || !this.crowdMasterGain || !this.passthroughEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Synthesized crowd roar / cheer swell
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const formant1 = ctx.createBiquadFilter();
    formant1.type = 'bandpass';
    formant1.frequency.setValueAtTime(620, now);
    formant1.frequency.exponentialRampToValueAtTime(1180, now + 0.55);
    formant1.frequency.exponentialRampToValueAtTime(700, now + 1.9);
    formant1.Q.value = 1.6;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.28 * intensity, now + 0.35);
    env.gain.exponentialRampToValueAtTime(0.001, now + 2.1);

    src.connect(formant1);
    formant1.connect(env);
    env.connect(this.crowdMasterGain);
    src.start(now);
    src.stop(now + 2.2);
  }

  private applyVenueProfile(venueId: string): void {
    if (!this.ctx || !this.venueConvolver || !this.venueBassEq || !this.venueAirFilter) return;
    const venue: VenueProfile =
      VENUE_PROFILES.find((v) => v.id === venueId) || VENUE_PROFILES[0];
    this.venueConvolver.buffer = this.createImpulseResponse(
      this.ctx,
      venue.reverbSeconds,
      venue.reverbDecay
    );
    const now = this.ctx.currentTime;
    this.venueBassEq.gain.setTargetAtTime(venue.roomBassBoostDb, now, 0.08);
    this.venueAirFilter.frequency.setTargetAtTime(venue.airRollOffHz, now, 0.08);
  }

  private updatePassthroughGains(): void {
    if (!this.ctx || !this.directBoothGain || !this.venueWetGain || !this.crowdMasterGain) return;
    const now = this.ctx.currentTime;
    if (!this.passthroughEnabled) {
      this.directBoothGain.gain.setTargetAtTime(1.0, now, 0.05);
      this.venueWetGain.gain.setTargetAtTime(0.0, now, 0.05);
      this.crowdMasterGain.gain.setTargetAtTime(0.0, now, 0.05);
      return;
    }

    const dry = 1 - this.roomWetMix * 0.42;
    const wet = this.roomWetMix * 0.85;
    this.directBoothGain.gain.setTargetAtTime(dry, now, 0.05);
    this.venueWetGain.gain.setTargetAtTime(wet, now, 0.05);
    this.crowdMasterGain.gain.setTargetAtTime(this.crowdVolume * 0.9, now, 0.05);
  }

  public getDeckTime(deckId: DeckId): number {
    const ch = this.channels[deckId];
    if (!ch) return 0;
    if (ch.useStreamAudio && ch.audioElement) {
      return ch.audioElement.currentTime;
    }
    return ch.currentTime;
  }

  public getDeckStep(deckId: DeckId): number {
    return this.channels[deckId]?.stepIndex ?? 0;
  }

  public getLevels(): { deckA: number; deckB: number; master: number } {
    const readRms = (analyser: AnalyserNode | null | undefined): number => {
      if (!analyser) return 0;
      const arr = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteTimeDomainData(arr);
      let sum = 0;
      for (let i = 0; i < arr.length; i++) {
        const v = (arr[i] - 128) / 128;
        sum += v * v;
      }
      return Math.min(1, Math.sqrt(sum / arr.length) * 3.1);
    };

    return {
      deckA: readRms(this.channels.A?.analyser),
      deckB: readRms(this.channels.B?.analyser),
      master: readRms(this.masterAnalyser),
    };
  }

  private startScheduler(): void {
    if (this.schedulerId !== null) return;
    this.lastTickPerf = performance.now();
    this.schedulerId = window.setInterval(() => {
      this.schedulerTick();
    }, 25);
  }

  private schedulerTick(): void {
    if (!this.ctx) return;
    const nowPerf = performance.now();
    const dtSec = Math.min(0.1, (nowPerf - this.lastTickPerf) / 1000);
    this.lastTickPerf = nowPerf;

    const scheduleAhead = 0.1;

    (['A', 'B'] as DeckId[]).forEach((deckId) => {
      const ch = this.channels[deckId];
      if (!ch || !ch.isPlaying) return;

      if (ch.useStreamAudio) {
        ch.currentTime = ch.audioElement.currentTime;
        if (ch.loopActive) {
          const barSec = (60 / Math.max(70, ch.bpm)) * 4;
          const loopLen = barSec * ch.loopBars;
          if (ch.currentTime >= ch.loopStart + loopLen) {
            ch.audioElement.currentTime = ch.loopStart;
          }
        }
        const beatsPerSec = ch.bpm / 60;
        ch.stepIndex = Math.floor(ch.currentTime * beatsPerSec * 4) % 16;
        return;
      }

      // Advance synthetic playback clock
      ch.currentTime += dtSec * (1 + ch.pitchPercent / 100);
      if (ch.loopActive) {
        const barSec = (60 / Math.max(70, ch.bpm)) * 4;
        const loopLen = barSec * ch.loopBars;
        if (ch.currentTime >= ch.loopStart + loopLen) {
          ch.currentTime = ch.loopStart;
        }
      } else if (ch.currentTime >= ch.duration) {
        ch.currentTime = 0;
      }

      // Lookahead 16th-note step synthesis
      const stepDuration = 60 / Math.max(70, ch.bpm) / 4;
      while (ch.nextNoteTime < this.ctx!.currentTime + scheduleAhead) {
        this.scheduleSynthStep(this.ctx!, ch, ch.stepIndex, ch.nextNoteTime, stepDuration);
        ch.nextNoteTime += stepDuration;
        ch.stepIndex = (ch.stepIndex + 1) % 16;
      }
    });
  }

  public setLoopAnchor(deckId: DeckId, active: boolean, bars: 1 | 2 | 4 | 8): void {
    const ch = this.channels[deckId];
    if (!ch) return;
    ch.loopActive = active;
    ch.loopBars = bars;
    if (active) {
      ch.loopStart = ch.currentTime;
      const barSec = (60 / Math.max(70, ch.bpm)) * 4;
      ch.loopEnd = ch.loopStart + barSec * bars;
    }
  }

  private scheduleSynthStep(
    ctx: AudioContext,
    ch: DeckAudioChannel,
    step: number,
    time: number,
    stepDur: number
  ): void {
    const p = ch.pattern;
    const dest = ch.inputGain;

    // 1. KICK DRUM
    if (!ch.stemMutes.kick && p.kick[step]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const startFreq = p.timbre === 'techno' ? 165 : p.timbre === 'dnb' ? 140 : 148;
      const endFreq = p.timbre === 'techno' ? 44 : 48;
      osc.frequency.setValueAtTime(startFreq, time);
      osc.frequency.exponentialRampToValueAtTime(endFreq, time + 0.062);

      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.75, time + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.23);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(time);
      osc.stop(time + 0.24);
    }

    // 2. SNARE / CLAP + HI-HATS
    if (!ch.stemMutes.perc && this.noiseBuffer) {
      if (p.snare[step]) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(p.timbre === 'afro' ? 1350 : 1850, time);
        bp.Q.value = 1.1;

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, time);
        g.gain.linearRampToValueAtTime(0.32, time + 0.005);
        g.gain.exponentialRampToValueAtTime(0.001, time + 0.14);

        noise.connect(bp);
        bp.connect(g);
        g.connect(dest);
        noise.start(time);
        noise.stop(time + 0.15);
      }

      const hatMode = p.hat[step];
      if (hatMode > 0) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(hatMode === 2 ? 7200 : 8800, time);

        const g = ctx.createGain();
        const peak = hatMode === 2 ? 0.19 : 0.11;
        const decay = hatMode === 2 ? 0.13 : 0.038;
        g.gain.setValueAtTime(0.001, time);
        g.gain.linearRampToValueAtTime(peak, time + 0.003);
        g.gain.exponentialRampToValueAtTime(0.001, time + decay);

        noise.connect(hp);
        hp.connect(g);
        g.connect(dest);
        noise.start(time);
        noise.stop(time + decay + 0.02);
      }
    }

    // 3. BASSLINE
    const bassDeg = p.bass[step];
    if (!ch.stemMutes.bass && bassDeg !== null && bassDeg !== undefined) {
      const interval = p.scaleIntervals[bassDeg % p.scaleIntervals.length] ?? 0;
      const freq = midiToHz(p.rootMidi + interval - 12);

      const osc = ctx.createOscillator();
      osc.type = p.timbre === 'techno' ? 'sawtooth' : p.timbre === 'disco' ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, time);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      const cutoffPeak = p.timbre === 'techno' ? 920 : p.timbre === 'disco' ? 1150 : 680;
      filter.frequency.setValueAtTime(cutoffPeak, time);
      filter.frequency.exponentialRampToValueAtTime(160, time + stepDur * 1.4);
      filter.Q.value = p.timbre === 'techno' ? 4.2 : 2.0;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, time);
      g.gain.linearRampToValueAtTime(0.38, time + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 1.55);

      osc.connect(filter);
      filter.connect(g);
      g.connect(dest);
      osc.start(time);
      osc.stop(time + stepDur * 1.65);
    }

    // 4. SYNTH CHORD STAB / MELODIC LEAD
    const synthDeg = p.synth[step];
    if (!ch.stemMutes.synth && synthDeg !== null && synthDeg !== undefined) {
      const baseInterval = p.scaleIntervals[synthDeg % p.scaleIntervals.length] ?? 0;
      const chordOffsets = p.timbre === 'techno' ? [0] : [0, 3, 7];

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(p.timbre === 'techno' ? 2400 : 1750, time);
      filter.frequency.exponentialRampToValueAtTime(420, time + stepDur * 2.2);
      filter.Q.value = p.timbre === 'techno' ? 5.0 : 1.4;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, time);
      g.gain.linearRampToValueAtTime(p.timbre === 'techno' ? 0.16 : 0.12, time + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 2.3);

      filter.connect(g);
      g.connect(dest);

      chordOffsets.forEach((semi, idx) => {
        const osc = ctx.createOscillator();
        osc.type = p.timbre === 'techno' ? 'sawtooth' : p.timbre === 'afro' ? 'sine' : 'triangle';
        const noteFreq = midiToHz(p.rootMidi + 12 + baseInterval + semi);
        osc.frequency.setValueAtTime(noteFreq * (1 + idx * 0.002), time);
        osc.connect(filter);
        osc.start(time);
        osc.stop(time + stepDur * 2.4);
      });
    }
  }

  public dispose(): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    this.channels.A?.audioElement.pause();
    this.channels.B?.audioElement.pause();
    void this.ctx?.close();
    this.ctx = null;
  }
}

export const djAudioEngine = new DjAudioEngine();
