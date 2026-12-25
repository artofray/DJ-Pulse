export type DeckId = 'A' | 'B';

export type TrackSource =
  | 'beatport'
  | 'soundcloud'
  | 'rekordbox'
  | 'serato'
  | 'suno'
  | 'local'
  | 'url'
  | 'live-loop';

export interface StemMutes {
  kick: boolean;
  perc: boolean;
  bass: boolean;
  synth: boolean;
}

export interface SynthPattern {
  rootMidi: number;
  scaleIntervals: number[];
  kick: number[]; // 16 steps (0 or 1)
  snare: number[]; // 16 steps (0 or 1)
  hat: number[]; // 16 steps (0 = off, 1 = closed, 2 = open)
  bass: (number | null)[]; // 16 steps (scale degree index or null)
  synth: (number | null)[]; // 16 steps (chord/arp trigger)
  timbre: 'house' | 'techno' | 'afro' | 'disco' | 'dnb';
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  genre: string;
  bpm: number;
  camelotKey: string;
  musicalKey: string;
  durationSec: number;
  energy: number; // 1 to 10
  source: TrackSource;
  crateId: string;
  audioUrl?: string;
  externalUrl?: string;
  waveform: number[]; // 96 normalized peaks (0.08..1)
  cuePoints: number[]; // 4 cue points in seconds
  pattern: SynthPattern;
  note?: string;
}

export interface PlaylistCrate {
  id: string;
  name: string;
  platform: 'Beatport' | 'SoundCloud' | 'Rekordbox' | 'Serato' | 'Suno';
  platformUrl: string;
  description: string;
  curator: string;
  bpmRange: string;
}

export interface DeckState {
  id: DeckId;
  track: Track;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  pitchPercent: number; // -10 to +10
  effectiveBpm: number;
  volume: number; // 0 to 1
  eqHigh: number; // -24 to +12 dB
  eqMid: number; // -24 to +12 dB
  eqLow: number; // -24 to +12 dB
  killHigh: boolean;
  killMid: boolean;
  killLow: boolean;
  filter: number; // -1 (LPF) to +1 (HPF), 0 = flat
  loopActive: boolean;
  loopBars: 1 | 2 | 4 | 8;
  cueTime: number;
  activeStep: number;
  stemMutes: StemMutes;
  audioMode: 'synth' | 'stream';
  audioError: string | null;
}

export interface MasterFxState {
  echo: boolean;
  reverb: boolean;
  hpfWash: boolean;
  brake: boolean;
}

export interface MixerState {
  crossfader: number; // -1 (Full A) to +1 (Full B)
  crossfaderCurve: 'blend' | 'cut';
  masterVolume: number; // 0 to 1
  fx: MasterFxState;
}

export interface VenueProfile {
  id: string;
  name: string;
  city: string;
  capacity: number;
  image: string;
  reverbSeconds: number;
  reverbDecay: number;
  roomBassBoostDb: number;
  airRollOffHz: number;
  crowdBaseLevel: number;
  preferredBpmRange: [number, number];
  acousticSummary: string;
}

export interface CrowdPassthroughState {
  venueId: string;
  enabled: boolean;
  roomWetMix: number; // 0 to 1 (0 = direct booth, 1 = deep floor)
  crowdVolume: number; // 0 to 1
}

export interface CrowdReactionEvent {
  id: string;
  timestamp: string;
  message: string;
  tone: 'positive' | 'neutral' | 'warning';
}

export interface CrowdTelemetry {
  energy: number; // 0 to 100
  grooveLock: number; // 0 to 100
  bassBalance: number; // 0 to 100
  harmonicStatus: 'matched' | 'compatible' | 'clash' | 'solo';
  floorMood: 'Electric' | 'Locked In' | 'Warming Up' | 'Restless' | 'Idle';
  reactions: CrowdReactionEvent[];
}

export interface TutorialStep {
  id: string;
  instruction: string;
  hint: string;
  targetControl: string;
}

export interface TutorialLesson {
  id: string;
  number: string;
  title: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  durationMin: number;
  summary: string;
  recommendedDeckAId: string;
  recommendedDeckBId: string;
  recommendedVenueId: string;
  steps: TutorialStep[];
}

export interface ScenarioObjective {
  id: string;
  label: string;
  detail: string;
}

export interface ScenarioChallenge {
  id: string;
  title: string;
  venueId: string;
  difficulty: 'Warm-Up' | 'Peak Hour' | 'Emergency';
  durationLabel: string;
  briefing: string;
  startingEnergy: number;
  deckATrackId: string;
  deckBTrackId: string;
  twistAtSeconds?: number;
  twistEvent?: 'bpm-drift' | 'energy-dip' | 'bass-surge';
  twistMessage?: string;
  objectives: ScenarioObjective[];
}

export type AppSection = 'studio' | 'stems' | 'vr' | 'playlists' | 'tutorials' | 'scenarios';
