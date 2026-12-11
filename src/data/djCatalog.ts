import {
  PlaylistCrate,
  ScenarioChallenge,
  SynthPattern,
  Track,
  TutorialLesson,
  VenueProfile,
} from '../types/dj';

export const VENUE_PROFILES: VenueProfile[] = [
  {
    id: 'warehouse',
    name: 'Kraftwerk Basement',
    city: 'Berlin',
    capacity: 1200,
    image: '/src/assets/images/venue_warehouse_club_1796986175592.jpg',
    reverbSeconds: 2.3,
    reverbDecay: 2.6,
    roomBassBoostDb: 4.5,
    airRollOffHz: 11500,
    crowdBaseLevel: 0.45,
    preferredBpmRange: [126, 136],
    acousticSummary: 'Long concrete reverb tail · +4.5 dB sub-bass floor resonance',
  },
  {
    id: 'rooftop',
    name: 'Skyline Terrace',
    city: 'London',
    capacity: 350,
    image: '/src/assets/images/venue_rooftop_sunset_1796986176248.jpg',
    reverbSeconds: 0.85,
    reverbDecay: 3.8,
    roomBassBoostDb: 1.0,
    airRollOffHz: 16500,
    crowdBaseLevel: 0.35,
    preferredBpmRange: [116, 125],
    acousticSummary: 'Open-air crisp highs · short glass-facade slapback',
  },
  {
    id: 'festival',
    name: 'Horizon Mainstage',
    city: 'Open-Air Arena',
    capacity: 8500,
    image: '/src/assets/images/venue_festival_mainstage_1796986177385.jpg',
    reverbSeconds: 3.1,
    reverbDecay: 2.1,
    roomBassBoostDb: 5.5,
    airRollOffHz: 13000,
    crowdBaseLevel: 0.65,
    preferredBpmRange: [124, 138],
    acousticSummary: 'Wide line-array throw · deep stadium delay & massive crowd roar',
  },
  {
    id: 'ballroom',
    name: 'Grand Conservatory',
    city: 'Reception Hall',
    capacity: 280,
    image: '/src/assets/images/venue_wedding_ballroom_1796986177705.jpg',
    reverbSeconds: 1.45,
    reverbDecay: 3.0,
    roomBassBoostDb: 2.0,
    airRollOffHz: 14200,
    crowdBaseLevel: 0.4,
    preferredBpmRange: [104, 126],
    acousticSummary: 'Warm timber hall acoustics · vocal-forward mid presence',
  },
];

export const PLAYLIST_CRATES: PlaylistCrate[] = [
  {
    id: 'crate-beatport',
    name: 'Beatport Peak-Time & Tech House',
    platform: 'Beatport',
    platformUrl: 'https://www.beatport.com/top-100',
    description: 'Rolling club-ready grooves, taut low-end percussion, and peak-hour warehouse weapons.',
    curator: 'Beatport Club Charts',
    bpmRange: '126–130 BPM',
  },
  {
    id: 'crate-soundcloud',
    name: 'SoundCloud Underground Techno',
    platform: 'SoundCloud',
    platformUrl: 'https://soundcloud.com/discover/sets/charts-top:techno:all-countries',
    description: 'Hypnotic raw acid sequences, industrial kick beds, and late-night warehouse cuts.',
    curator: 'Underground Selectors',
    bpmRange: '130–136 BPM',
  },
  {
    id: 'crate-rekordbox',
    name: 'Rekordbox Sunset & Afro House',
    platform: 'Rekordbox',
    platformUrl: 'https://rekordbox.com/en/',
    description: 'Warm percussive shakers, sunset chords, and hypnotic warm-up grooves for terrace sets.',
    curator: 'Rekordbox Performance Cloud',
    bpmRange: '118–124 BPM',
  },
  {
    id: 'crate-serato',
    name: 'Serato Open Format & Floor Anthems',
    platform: 'Serato',
    platformUrl: 'https://serato.com/playlists',
    description: 'High-impact crossover hooks, funk-disco basslines, and crowd-rescue dancefloor classics.',
    curator: 'Serato Live Crates',
    bpmRange: '108–126 BPM',
  },
  {
    id: 'crate-suno',
    name: 'Suno Imports & Live Groove Bank',
    platform: 'Suno',
    platformUrl: 'https://suno.com/explore',
    description: 'Your imported Suno links, direct audio URLs, local tracks, and live-sculpted stem loops.',
    curator: 'Personal Studio Crate',
    bpmRange: 'Custom BPM',
  },
];

export function generateWaveformFromPattern(pattern: SynthPattern, seed: number): number[] {
  const peaks: number[] = [];
  for (let i = 0; i < 96; i++) {
    const step = i % 16;
    const phrase = Math.floor(i / 16);
    const introFactor = phrase === 0 ? 0.58 : phrase === 5 ? 0.62 : 1.0;
    const dropFactor = phrase === 3 ? 1.12 : 1.0;
    const kickHit = pattern.kick[step] ? 0.42 : 0;
    const snareHit = pattern.snare[step] ? 0.28 : 0;
    const bassHit = pattern.bass[step] !== null ? 0.22 : 0;
    const synthHit = pattern.synth[step] !== null ? 0.2 : 0;
    const hatHit = pattern.hat[step] ? 0.1 : 0;
    const jitter = Math.abs(Math.sin((i + seed * 7) * 1.37)) * 0.14;
    const raw = (0.14 + kickHit + snareHit + bassHit + synthHit + hatHit + jitter) * introFactor * dropFactor;
    peaks.push(Math.min(1, Math.max(0.1, Number(raw.toFixed(3)))));
  }
  return peaks;
}

const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10, 12];
const DORIAN_SCALE = [0, 2, 3, 5, 7, 9, 10, 12];
const PHRYGIAN_SCALE = [0, 1, 3, 5, 7, 8, 10, 12];
const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11, 12];

function buildTrack(
  partial: Omit<Track, 'waveform' | 'cuePoints'>,
  seed: number
): Track {
  return {
    ...partial,
    waveform: generateWaveformFromPattern(partial.pattern, seed),
    cuePoints: [0, Math.round(partial.durationSec * 0.25), Math.round(partial.durationSec * 0.5), Math.round(partial.durationSec * 0.75)],
  };
}

export const INITIAL_TRACKS: Track[] = [
  // BEATPORT PEAK-TIME & TECH HOUSE
  buildTrack(
    {
      id: 'bp-1',
      title: 'Midnight Telemetry',
      artist: 'Klangwerk & Solis',
      genre: 'Tech House',
      bpm: 128,
      camelotKey: '8A',
      musicalKey: 'A Minor',
      durationSec: 216,
      energy: 8,
      source: 'beatport',
      crateId: 'crate-beatport',
      externalUrl: 'https://www.beatport.com/top-100',
      pattern: {
        rootMidi: 45, // A2
        scaleIntervals: MINOR_SCALE,
        kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
        snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
        hat: [0, 0, 2, 0, 0, 1, 2, 0, 0, 0, 2, 1, 0, 1, 2, 0],
        bass: [0, null, 0, 2, null, 0, null, 4, 0, null, 3, null, 2, null, 0, null],
        synth: [0, null, null, 4, null, null, 2, null, null, 5, null, null, 4, null, null, null],
        timbre: 'house',
      },
    },
    1
  ),
  buildTrack(
    {
      id: 'bp-2',
      title: 'Concrete Velvet',
      artist: 'Maren Voss',
      genre: 'Tech House',
      bpm: 128,
      camelotKey: '9A',
      musicalKey: 'E Minor',
      durationSec: 224,
      energy: 8,
      source: 'beatport',
      crateId: 'crate-beatport',
      externalUrl: 'https://www.beatport.com/top-100',
      pattern: {
        rootMidi: 40, // E2
        scaleIntervals: DORIAN_SCALE,
        kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0],
        snare: [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0],
        hat: [1, 0, 2, 0, 1, 0, 2, 1, 1, 0, 2, 0, 1, 1, 2, 0],
        bass: [0, null, 0, null, 2, 0, 4, null, 0, null, 0, 5, null, 4, 2, null],
        synth: [null, null, 4, null, null, 2, null, 6, null, null, 4, null, 2, null, null, null],
        timbre: 'house',
      },
    },
    2
  ),
  buildTrack(
    {
      id: 'bp-3',
      title: 'Subfloor Protocol',
      artist: 'Dario Nera',
      genre: 'Peak House',
      bpm: 130,
      camelotKey: '8A',
      musicalKey: 'A Minor',
      durationSec: 208,
      energy: 9,
      source: 'beatport',
      crateId: 'crate-beatport',
      externalUrl: 'https://www.beatport.com/top-100',
      pattern: {
        rootMidi: 45,
        scaleIntervals: MINOR_SCALE,
        kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1],
        snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
        hat: [1, 1, 2, 0, 1, 0, 2, 1, 1, 1, 2, 0, 1, 0, 2, 1],
        bass: [0, 0, null, 0, 4, null, 3, 2, 0, 0, null, 5, 4, null, 2, 0],
        synth: [0, null, 2, null, 4, null, 7, null, 5, null, 4, null, 2, null, null, null],
        timbre: 'house',
      },
    },
    3
  ),

  // SOUNDCLOUD UNDERGROUND TECHNO
  buildTrack(
    {
      id: 'sc-1',
      title: 'Spree Tunnel 04',
      artist: 'Kaltstrom',
      genre: 'Hypnotic Techno',
      bpm: 132,
      camelotKey: '8A',
      musicalKey: 'A Minor',
      durationSec: 240,
      energy: 9,
      source: 'soundcloud',
      crateId: 'crate-soundcloud',
      externalUrl: 'https://soundcloud.com/discover/sets/charts-top:techno:all-countries',
      pattern: {
        rootMidi: 45,
        scaleIntervals: PHRYGIAN_SCALE,
        kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
        snare: [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0],
        hat: [1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1],
        bass: [0, 0, 1, 0, 0, 0, 4, 0, 0, 0, 1, 0, 3, 0, 2, 1],
        synth: [0, null, 1, 4, null, 0, 7, null, 4, null, 1, 0, null, 5, null, 1],
        timbre: 'techno',
      },
    },
    4
  ),
  buildTrack(
    {
      id: 'sc-2',
      title: 'Acid Foundry',
      artist: 'Nora Vekt',
      genre: 'Acid Techno',
      bpm: 134,
      camelotKey: '9A',
      musicalKey: 'E Minor',
      durationSec: 232,
      energy: 10,
      source: 'soundcloud',
      crateId: 'crate-soundcloud',
      externalUrl: 'https://soundcloud.com/discover/sets/charts-top:techno:all-countries',
      pattern: {
        rootMidi: 40,
        scaleIntervals: PHRYGIAN_SCALE,
        kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0],
        snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
        hat: [0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1],
        bass: [0, 0, 3, 0, 1, 0, 4, 0, 0, 5, 3, 0, 1, 0, 0, 4],
        synth: [0, 4, null, 7, 1, null, 5, 4, 0, null, 3, 7, null, 5, 1, null],
        timbre: 'techno',
      },
    },
    5
  ),
  buildTrack(
    {
      id: 'sc-3',
      title: 'Strobe Meridian',
      artist: 'Lukas Brandt',
      genre: 'Peak Techno',
      bpm: 132,
      camelotKey: '7A',
      musicalKey: 'D Minor',
      durationSec: 228,
      energy: 9,
      source: 'soundcloud',
      crateId: 'crate-soundcloud',
      externalUrl: 'https://soundcloud.com/discover/sets/charts-top:techno:all-countries',
      pattern: {
        rootMidi: 38,
        scaleIntervals: MINOR_SCALE,
        kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
        snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
        hat: [1, 0, 2, 1, 1, 0, 2, 1, 1, 0, 2, 1, 1, 0, 2, 1],
        bass: [0, null, 0, 0, 3, null, 4, 0, 0, null, 5, 4, 2, null, 0, null],
        synth: [null, 4, null, 0, null, 5, null, 7, null, 4, null, 2, null, 0, null, null],
        timbre: 'techno',
      },
    },
    6
  ),

  // REKORDBOX SUNSET & AFRO HOUSE
  buildTrack(
    {
      id: 'rb-1',
      title: 'Golden Hour Terrace',
      artist: 'Soraia & Kofi',
      genre: 'Afro House',
      bpm: 120,
      camelotKey: '8A',
      musicalKey: 'A Minor',
      durationSec: 248,
      energy: 6,
      source: 'rekordbox',
      crateId: 'crate-rekordbox',
      externalUrl: 'https://rekordbox.com/en/',
      pattern: {
        rootMidi: 45,
        scaleIntervals: DORIAN_SCALE,
        kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
        snare: [0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0],
        hat: [1, 0, 1, 1, 0, 1, 2, 0, 1, 0, 1, 1, 0, 1, 2, 0],
        bass: [0, null, null, 2, null, null, 4, null, 0, null, null, 3, null, 2, null, null],
        synth: [0, null, null, 2, null, null, 4, null, null, null, 5, null, 4, null, 2, null],
        timbre: 'afro',
      },
    },
    7
  ),
  buildTrack(
    {
      id: 'rb-2',
      title: 'Amber Horizon',
      artist: 'Celine DuBois',
      genre: 'Deep House',
      bpm: 122,
      camelotKey: '9A',
      musicalKey: 'E Minor',
      durationSec: 236,
      energy: 7,
      source: 'rekordbox',
      crateId: 'crate-rekordbox',
      externalUrl: 'https://rekordbox.com/en/',
      pattern: {
        rootMidi: 40,
        scaleIntervals: DORIAN_SCALE,
        kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
        snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
        hat: [0, 0, 2, 0, 0, 0, 2, 1, 0, 0, 2, 0, 0, 1, 2, 0],
        bass: [0, null, 0, null, null, 2, 4, null, 0, null, 3, null, 2, null, null, null],
        synth: [0, null, null, null, 4, null, null, 2, null, null, 5, null, null, 4, null, null],
        timbre: 'afro',
      },
    },
    8
  ),
  buildTrack(
    {
      id: 'rb-3',
      title: 'Dusk Percussion',
      artist: 'Tarek & Alma',
      genre: 'Organic House',
      bpm: 118,
      camelotKey: '8B',
      musicalKey: 'C Major',
      durationSec: 254,
      energy: 5,
      source: 'rekordbox',
      crateId: 'crate-rekordbox',
      externalUrl: 'https://rekordbox.com/en/',
      pattern: {
        rootMidi: 48,
        scaleIntervals: MAJOR_SCALE,
        kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
        snare: [0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0],
        hat: [1, 0, 1, 0, 1, 0, 2, 0, 1, 0, 1, 0, 1, 1, 2, 0],
        bass: [0, null, null, 4, null, null, 2, null, 0, null, null, 5, null, 4, null, null],
        synth: [0, null, 2, null, null, 4, null, null, 0, null, 4, null, null, 2, null, null],
        timbre: 'afro',
      },
    },
    9
  ),

  // SERATO OPEN FORMAT & FLOOR ANTHEMS
  buildTrack(
    {
      id: 'sr-1',
      title: 'Velvet Funk Express',
      artist: 'Studio 79 Collective',
      genre: 'Nu-Disco',
      bpm: 122,
      camelotKey: '8B',
      musicalKey: 'C Major',
      durationSec: 204,
      energy: 8,
      source: 'serato',
      crateId: 'crate-serato',
      externalUrl: 'https://serato.com/playlists',
      pattern: {
        rootMidi: 48,
        scaleIntervals: MAJOR_SCALE,
        kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
        snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
        hat: [1, 1, 2, 0, 1, 1, 2, 0, 1, 1, 2, 0, 1, 1, 2, 1],
        bass: [0, null, 0, 2, 4, null, 2, 4, 5, null, 4, 2, 0, null, 4, 2],
        synth: [0, null, 4, null, 2, null, 5, null, 4, null, 7, null, 5, null, 4, null],
        timbre: 'disco',
      },
    },
    10
  ),
  buildTrack(
    {
      id: 'sr-2',
      title: 'Champagne Groove',
      artist: 'The Riviera Cut',
      genre: 'Funk House',
      bpm: 118,
      camelotKey: '9B',
      musicalKey: 'G Major',
      durationSec: 198,
      energy: 8,
      source: 'serato',
      crateId: 'crate-serato',
      externalUrl: 'https://serato.com/playlists',
      pattern: {
        rootMidi: 43,
        scaleIntervals: MAJOR_SCALE,
        kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0],
        snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
        hat: [1, 0, 2, 1, 1, 0, 2, 0, 1, 0, 2, 1, 1, 0, 2, 0],
        bass: [0, null, 2, 4, null, 4, 5, null, 0, null, 4, 2, 5, null, 4, null],
        synth: [null, 2, null, 4, null, 5, null, 4, null, 2, null, 7, null, 5, null, null],
        timbre: 'disco',
      },
    },
    11
  ),
  buildTrack(
    {
      id: 'sr-3',
      title: 'Midnight Breakbeat',
      artist: 'Juno & Eastside',
      genre: 'Liquid D&B',
      bpm: 136,
      camelotKey: '8A',
      musicalKey: 'A Minor',
      durationSec: 192,
      energy: 9,
      source: 'serato',
      crateId: 'crate-serato',
      externalUrl: 'https://serato.com/playlists',
      pattern: {
        rootMidi: 45,
        scaleIntervals: MINOR_SCALE,
        kick: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
        snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
        hat: [1, 1, 2, 1, 1, 0, 1, 1, 1, 1, 2, 1, 1, 0, 2, 1],
        bass: [0, null, null, 0, 3, null, null, 2, 4, null, 2, null, 0, null, 5, null],
        synth: [0, null, null, 4, null, 2, null, null, 5, null, null, 4, null, 2, null, null],
        timbre: 'dnb',
      },
    },
    12
  ),

  // SUNO IMPORTS & LIVE GROOVE BANK
  buildTrack(
    {
      id: 'suno-1',
      title: 'Custom Suno Sketch #01 (Deep Pulse)',
      artist: 'Live Stem Builder',
      genre: 'Melodic Techno',
      bpm: 126,
      camelotKey: '8A',
      musicalKey: 'A Minor',
      durationSec: 180,
      energy: 8,
      source: 'live-loop',
      crateId: 'crate-suno',
      externalUrl: 'https://suno.com/explore',
      pattern: {
        rootMidi: 45,
        scaleIntervals: MINOR_SCALE,
        kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
        snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
        hat: [0, 1, 2, 0, 0, 1, 2, 0, 0, 1, 2, 0, 0, 1, 2, 1],
        bass: [0, 0, null, 0, 2, null, 4, 2, 0, 0, null, 3, 2, null, 0, null],
        synth: [0, null, 4, null, 7, null, 5, null, 4, null, 2, null, 4, null, null, null],
        timbre: 'house',
      },
    },
    13
  ),
];

export const TUTORIAL_LESSONS: TutorialLesson[] = [
  {
    id: 'tut-beatmatch',
    number: '01',
    title: 'Beatmatching & Tempo Sync',
    level: 'Beginner',
    durationMin: 4,
    summary: 'Align two decks to the exact same BPM and blend them smoothly without rhythmic drift.',
    recommendedDeckAId: 'rb-1',
    recommendedDeckBId: 'bp-1',
    recommendedVenueId: 'rooftop',
    steps: [
      {
        id: 'bm-1',
        instruction: 'Start playback on Deck A to establish the master dancefloor groove.',
        hint: 'Press Play on Deck A.',
        targetControl: 'Deck A Play',
      },
      {
        id: 'bm-2',
        instruction: 'Match Deck B tempo within 1.0 BPM of Deck A using the Sync button or Pitch Fader.',
        hint: 'Press Sync on Deck B (or slide Deck B pitch fader until BPM matches Deck A).',
        targetControl: 'Deck B Sync / Pitch',
      },
      {
        id: 'bm-3',
        instruction: 'Start Deck B and bring the Crossfader near the center (-0.25 to +0.25) to hear both grooves locked together.',
        hint: 'Press Play on Deck B, then slide the Crossfader to center.',
        targetControl: 'Crossfader Center',
      },
    ],
  },
  {
    id: 'tut-bass-swap',
    number: '02',
    title: 'Clean EQ Bass-Swap Transition',
    level: 'Beginner',
    durationMin: 5,
    summary: 'Avoid muddy double-kick clashes by cutting Deck B lows before blending, then swapping basslines on phrase.',
    recommendedDeckAId: 'bp-1',
    recommendedDeckBId: 'bp-2',
    recommendedVenueId: 'warehouse',
    steps: [
      {
        id: 'eq-1',
        instruction: 'Play Deck A with full bass while cutting Deck B LOW EQ below -12 dB (or toggle LOW Kill).',
        hint: 'Press Play on Deck A, then turn Deck B LOW EQ down or press its L Kill switch.',
        targetControl: 'Deck B Low EQ',
      },
      {
        id: 'eq-2',
        instruction: 'Start Deck B and move the Crossfader to the center so both mids and highs layer cleanly.',
        hint: 'Press Play on Deck B and place Crossfader near center.',
        targetControl: 'Deck B Play + Crossfader',
      },
      {
        id: 'eq-3',
        instruction: 'Execute the bass swap: restore Deck B LOW EQ to 0 dB and cut Deck A LOW EQ below -12 dB.',
        hint: 'Restore Deck B Low to 0 dB and cut Deck A Low below -12 dB (or kill Deck A Low).',
        targetControl: 'Swap Low EQs',
      },
    ],
  },
  {
    id: 'tut-filter-drop',
    number: '03',
    title: 'Filter Sweeps & Mainstage Drops',
    level: 'Intermediate',
    durationMin: 5,
    summary: 'Build floor anticipation using a High-Pass Filter sweep + Echo/Reverb, then drop cleanly back to full sub-bass.',
    recommendedDeckAId: 'sc-1',
    recommendedDeckBId: 'sc-2',
    recommendedVenueId: 'festival',
    steps: [
      {
        id: 'fx-1',
        instruction: 'Play Deck A through the Festival Mainstage passthrough with Room Acoustics enabled.',
        hint: 'Press Play on Deck A and confirm Crowd Passthrough is On.',
        targetControl: 'Deck A Play + Passthrough',
      },
      {
        id: 'fx-2',
        instruction: 'Sweep Deck A Color Filter above +0.45 (HPF) and engage Reverb or Echo to build tension.',
        hint: 'Turn Deck A Filter clockwise (right of center) and press Echo or Reverb in the FX Rack.',
        targetControl: 'Deck A Filter + FX',
      },
      {
        id: 'fx-3',
        instruction: 'Slam the drop: return Deck A Filter back to center (within ±0.12) and disengage FX for full sub-bass impact.',
        hint: 'Double-click Deck A Filter knob to snap to 0 and turn off Echo/Reverb.',
        targetControl: 'Reset Filter + FX Off',
      },
    ],
  },
  {
    id: 'tut-harmonic',
    number: '04',
    title: 'Harmonic Mixing & Crowd Acoustic Passthrough',
    level: 'Intermediate',
    durationMin: 4,
    summary: 'Pair Camelot-compatible tracks (e.g., 8A to 9A) and audition how the blend carries through room acoustics.',
    recommendedDeckAId: 'bp-1',
    recommendedDeckBId: 'bp-2',
    recommendedVenueId: 'warehouse',
    steps: [
      {
        id: 'hm-1',
        instruction: 'Ensure Deck A and Deck B hold harmonically compatible Camelot keys and start both decks.',
        hint: 'Midnight Telemetry (8A) and Concrete Velvet (9A) are already loaded — press Play on both decks and Sync BPM.',
        targetControl: 'Play Both + Sync',
      },
      {
        id: 'hm-2',
        instruction: 'Raise Room Acoustic Passthrough above 55% to hear your blend from the middle of the dancefloor.',
        hint: 'Drag the Room Passthrough slider in the Venue Stage panel above 55%.',
        targetControl: 'Room Passthrough Slider',
      },
      {
        id: 'hm-3',
        instruction: 'Complete the handoff to Deck B by pushing the Crossfader past +0.75.',
        hint: 'Slide the Crossfader to the right (Deck B).',
        targetControl: 'Crossfader to Deck B',
      },
    ],
  },
  {
    id: 'tut-live-sculpt',
    number: '05',
    title: 'On-the-Fly Live Stem Layering',
    level: 'Advanced',
    durationMin: 6,
    summary: 'Open the Live Pattern Sculptor on Deck B to customize a 16-step beat and layer it over Deck A.',
    recommendedDeckAId: 'bp-1',
    recommendedDeckBId: 'suno-1',
    recommendedVenueId: 'warehouse',
    steps: [
      {
        id: 'ls-1',
        instruction: 'Play Deck A and Sync Deck B so your live stem groove locks to the main beat.',
        hint: 'Press Play on Deck A and Sync + Play on Deck B.',
        targetControl: 'Deck A + B Synced',
      },
      {
        id: 'ls-2',
        instruction: 'Open the Live Pattern editor on Deck B and toggle at least one step or stem mute.',
        hint: 'Click "Live Pattern" on Deck B and click steps in the 16-step grid.',
        targetControl: 'Deck B Live Pattern',
      },
      {
        id: 'ls-3',
        instruction: 'Blend the live-sculpted Deck B layer into the room using the Crossfader.',
        hint: 'Move the Crossfader toward center (-0.3 to +0.3).',
        targetControl: 'Blend Crossfader',
      },
    ],
  },
];

export const SCENARIO_CHALLENGES: ScenarioChallenge[] = [
  {
    id: 'scen-rooftop-sunset',
    title: 'Golden Hour Terrace Escalation',
    venueId: 'rooftop',
    difficulty: 'Warm-Up',
    durationLabel: '3–5 min set',
    briefing:
      'Sunset drinks are wrapping up on Skyline Terrace. Ease the crowd from chilled 120 BPM afro house into a locked-in 128 BPM tech house groove without jarring the room.',
    startingEnergy: 54,
    deckATrackId: 'rb-1',
    deckBTrackId: 'bp-1',
    objectives: [
      {
        id: 'rooftop-1',
        label: 'Lock tempo within 1.5 BPM before blending',
        detail: 'Match Deck B BPM to Deck A (or nudge Deck A upward smoothly).',
      },
      {
        id: 'rooftop-2',
        label: 'Keep Bass Balance clean during transition',
        detail: 'Cut incoming Low EQ before pushing the crossfader to center.',
      },
      {
        id: 'rooftop-3',
        label: 'Lift Crowd Energy to 78%+',
        detail: 'Complete the transition onto Deck B and hold the floor energized.',
      },
    ],
  },
  {
    id: 'scen-warehouse-peak',
    title: 'Berlin Basement 3:00 AM Peak',
    venueId: 'warehouse',
    difficulty: 'Peak Hour',
    durationLabel: '4–6 min set',
    briefing:
      'Kraftwerk Basement is at full 1,200 capacity with heavy concrete sub-bass resonance. Maintain peak 132 BPM intensity, use a filter sweep tension build, and execute a seamless bass swap.',
    startingEnergy: 76,
    deckATrackId: 'sc-1',
    deckBTrackId: 'sc-2',
    twistAtSeconds: 20,
    twistEvent: 'bass-surge',
    twistMessage: 'Concrete floor resonance peaking — tighten Low EQ during your blend so the room stays crisp.',
    objectives: [
      {
        id: 'wh-1',
        label: 'Enable Venue Crowd Passthrough (40%+)',
        detail: 'Monitor how your mix carries through concrete room acoustics.',
      },
      {
        id: 'wh-2',
        label: 'Perform an HPF Filter Sweep & Drop',
        detail: 'Sweep Deck A or B Filter above +0.4 then snap back to 0.',
      },
      {
        id: 'wh-3',
        label: 'Reach 86%+ Crowd Energy with Harmonic Blend',
        detail: 'Transition cleanly from Spree Tunnel 04 (8A) to Acid Foundry (9A).',
      },
    ],
  },
  {
    id: 'scen-wedding-rescue',
    title: 'Ballroom Floor Rescue',
    venueId: 'ballroom',
    difficulty: 'Emergency',
    durationLabel: '3–4 min set',
    briefing:
      'Guests drifted to the bar after speeches and the dancefloor is sitting at 38% energy. Switch crossfader to Cut mode or perform a punchy groove switch to bring the entire room back onto the wood floor.',
    startingEnergy: 38,
    deckATrackId: 'rb-3',
    deckBTrackId: 'sr-1',
    twistAtSeconds: 18,
    twistEvent: 'energy-dip',
    twistMessage: 'Tables are emptying toward the patio — bring in Velvet Funk Express (Deck B) immediately!',
    objectives: [
      {
        id: 'wed-1',
        label: 'Launch Deck B floor anthem (Velvet Funk Express)',
        detail: 'Start Deck B and move the crossfader across to Deck B (> +0.65).',
      },
      {
        id: 'wed-2',
        label: 'Match Tempo or Cut Cleanly',
        detail: 'Avoid tempo trainwreck by either syncing BPM or using a fast crossfade cut.',
      },
      {
        id: 'wed-3',
        label: 'Recover Crowd Energy above 75%',
        detail: 'Hold strong groove lock until the ballroom is packed.',
      },
    ],
  },
  {
    id: 'scen-festival-recovery',
    title: 'Mainstage Tempo Drift Recovery',
    venueId: 'festival',
    difficulty: 'Emergency',
    durationLabel: '4–5 min set',
    briefing:
      'In front of 8,500 people at Horizon Mainstage, Deck A pitch begins drifting mid-set. Re-sync Deck B, wash the transition with Reverb or Echo, and hand over smoothly without losing the crowd.',
    startingEnergy: 78,
    deckATrackId: 'bp-3',
    deckBTrackId: 'sc-1',
    twistAtSeconds: 14,
    twistEvent: 'bpm-drift',
    twistMessage: 'Deck A platter pitch drifted +4.5%! Sync Deck B and transition cleanly with FX wash.',
    objectives: [
      {
        id: 'fest-1',
        label: 'Engage Echo or Reverb FX during recovery',
        detail: 'Smooth the deck handover using the Master FX rack.',
      },
      {
        id: 'fest-2',
        label: 'Sync BPM & Transition to Deck B (> +0.7)',
        detail: 'Take over cleanly on Deck B with BPM aligned.',
      },
      {
        id: 'fest-3',
        label: 'Keep Crowd Energy above 80%',
        detail: 'Prevent a crowd drop during the technical save.',
      },
    ],
  },
];

export function checkCamelotCompatibility(keyA: string, keyB: string): 'matched' | 'compatible' | 'clash' {
  const parseKey = (k: string): { num: number; letter: string } | null => {
    const m = k.trim().toUpperCase().match(/^(\d{1,2})([AB])$/);
    if (!m) return null;
    return { num: Number(m[1]), letter: m[2] };
  };
  const a = parseKey(keyA);
  const b = parseKey(keyB);
  if (!a || !b) return 'compatible';
  if (a.num === b.num && a.letter === b.letter) return 'matched';
  if (a.num === b.num && a.letter !== b.letter) return 'compatible';
  const diff = Math.abs(a.num - b.num);
  const adjacent = diff === 1 || diff === 11;
  if (adjacent && a.letter === b.letter) return 'compatible';
  return 'clash';
}
