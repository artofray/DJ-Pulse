import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Link2,
  Loader2,
  Music,
  Sliders,
  Upload,
  X,
} from 'lucide-react';
import { DeckId, SynthPattern, Track, TrackSource } from '../types/dj';
import { generateWaveformFromPattern } from '../data/djCatalog';

interface LinkImporterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportTrack: (track: Track, loadToDeck?: DeckId) => void;
}

type ImportTab = 'link' | 'file' | 'groove';

const CAMELOT_KEYS = [
  { camelot: '7A', musical: 'D Minor', rootMidi: 38 },
  { camelot: '8A', musical: 'A Minor', rootMidi: 45 },
  { camelot: '9A', musical: 'E Minor', rootMidi: 40 },
  { camelot: '10A', musical: 'B Minor', rootMidi: 47 },
  { camelot: '8B', musical: 'C Major', rootMidi: 48 },
  { camelot: '9B', musical: 'G Major', rootMidi: 43 },
];

const STYLE_PATTERNS: Record<
  SynthPattern['timbre'],
  { label: string; genre: string; defaultBpm: number; pattern: Omit<SynthPattern, 'rootMidi'> }
> = {
  house: {
    label: 'Tech House',
    genre: 'Tech House',
    defaultBpm: 128,
    pattern: {
      scaleIntervals: [0, 2, 3, 5, 7, 8, 10, 12],
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      hat: [0, 0, 2, 0, 0, 1, 2, 0, 0, 0, 2, 1, 0, 1, 2, 0],
      bass: [0, null, 0, 2, null, 0, 4, null, 0, null, 3, null, 2, null, 0, null],
      synth: [0, null, null, 4, null, null, 2, null, null, 5, null, null, 4, null, null, null],
      timbre: 'house',
    },
  },
  techno: {
    label: 'Acid Techno',
    genre: 'Acid Techno',
    defaultBpm: 132,
    pattern: {
      scaleIntervals: [0, 1, 3, 5, 7, 8, 10, 12],
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0],
      snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      hat: [1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1],
      bass: [0, 0, 3, 0, 1, 0, 4, 0, 0, 5, 3, 0, 1, 0, 0, 4],
      synth: [0, 4, null, 7, 1, null, 5, 4, 0, null, 3, 7, null, 5, 1, null],
      timbre: 'techno',
    },
  },
  afro: {
    label: 'Afro House',
    genre: 'Afro House',
    defaultBpm: 120,
    pattern: {
      scaleIntervals: [0, 2, 3, 5, 7, 9, 10, 12],
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      snare: [0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0],
      hat: [1, 0, 1, 1, 0, 1, 2, 0, 1, 0, 1, 1, 0, 1, 2, 0],
      bass: [0, null, null, 2, null, null, 4, null, 0, null, null, 3, null, 2, null, null],
      synth: [0, null, null, 2, null, null, 4, null, null, null, 5, null, 4, null, 2, null],
      timbre: 'afro',
    },
  },
  disco: {
    label: 'Nu-Disco',
    genre: 'Nu-Disco',
    defaultBpm: 122,
    pattern: {
      scaleIntervals: [0, 2, 4, 5, 7, 9, 11, 12],
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
      hat: [1, 1, 2, 0, 1, 1, 2, 0, 1, 1, 2, 0, 1, 1, 2, 1],
      bass: [0, null, 0, 2, 4, null, 2, 4, 5, null, 4, 2, 0, null, 4, 2],
      synth: [0, null, 4, null, 2, null, 5, null, 4, null, 7, null, 5, null, 4, null],
      timbre: 'disco',
    },
  },
  dnb: {
    label: 'Liquid D&B',
    genre: 'Liquid D&B',
    defaultBpm: 136,
    pattern: {
      scaleIntervals: [0, 2, 3, 5, 7, 8, 10, 12],
      kick: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
      snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
      hat: [1, 1, 2, 1, 1, 0, 1, 1, 1, 1, 2, 1, 1, 0, 2, 1],
      bass: [0, null, null, 0, 3, null, null, 2, 4, null, 2, null, 0, null, 5, null],
      synth: [0, null, null, 4, null, 2, null, null, 5, null, null, 4, null, 2, null, null],
      timbre: 'dnb',
    },
  },
};

export function LinkImporterModal({
  isOpen,
  onClose,
  onImportTrack,
}: LinkImporterModalProps) {
  const [tab, setTab] = useState<ImportTab>('link');

  // Link tab state
  const [urlInput, setUrlInput] = useState('');
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [resolved, setResolved] = useState<{
    platform: string;
    title: string;
    artist: string;
    audioUrl: string | null;
    externalUrl: string;
    note: string;
  } | null>(null);

  // Shared editable metadata
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [bpm, setBpm] = useState(128);
  const [camelotKey, setCamelotKey] = useState('8A');
  const [style, setStyle] = useState<SynthPattern['timbre']>('house');

  // Local file tab state
  const [localFileTrack, setLocalFileTrack] = useState<{
    audioUrl: string;
    durationSec: number;
    waveform: number[];
    fileName: string;
  } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleResolveUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setResolveError(null);
    setResolved(null);
    if (!urlInput.trim()) return;

    setResolving(true);
    try {
      const resp = await fetch('/api/resolve-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlInput.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setResolveError(data.error || 'Could not resolve this URL.');
        return;
      }
      setResolved(data);
      setTitle(data.title || 'Imported Track');
      setArtist(data.artist || 'Suno Studio');
    } catch {
      setResolveError('Network error while checking link.');
    } finally {
      setResolving(false);
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const blobUrl = URL.createObjectURL(file);
      const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
      setTitle(cleanName);
      setArtist('Local Audio Crate');

      // Extract real waveform peaks + duration via Web Audio API
      const arrayBuf = await file.arrayBuffer();
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const tempCtx = new AudioCtx();
      try {
        const decoded = await tempCtx.decodeAudioData(arrayBuf.slice(0));
        const channelData = decoded.getChannelData(0);
        const bucketCount = 96;
        const bucketSize = Math.max(1, Math.floor(channelData.length / bucketCount));
        const peaks: number[] = [];
        for (let i = 0; i < bucketCount; i++) {
          let maxPeak = 0;
          const start = i * bucketSize;
          for (let j = 0; j < bucketSize; j += 16) {
            const val = Math.abs(channelData[start + j] || 0);
            if (val > maxPeak) maxPeak = val;
          }
          peaks.push(Math.max(0.1, Math.min(1, Number(maxPeak.toFixed(3)))));
        }
        setLocalFileTrack({
          audioUrl: blobUrl,
          durationSec: Math.max(10, Math.round(decoded.duration)),
          waveform: peaks,
          fileName: file.name,
        });
      } finally {
        void tempCtx.close();
      }
    } catch {
      setFileError('Could not decode this audio file. Try an MP3, WAV, or OGG file.');
    }
  };

  const commitTrack = (targetDeck?: DeckId) => {
    const keyInfo = CAMELOT_KEYS.find((k) => k.camelot === camelotKey) || CAMELOT_KEYS[1];
    const stylePreset = STYLE_PATTERNS[style];
    const pattern: SynthPattern = {
      ...stylePreset.pattern,
      rootMidi: keyInfo.rootMidi,
    };

    let source: TrackSource = 'live-loop';
    let audioUrl: string | undefined;
    let externalUrl: string | undefined;
    let durationSec = 210;
    let waveform = generateWaveformFromPattern(pattern, Math.floor(Math.random() * 50) + 1);
    let note: string | undefined;

    if (tab === 'link' && resolved) {
      if (resolved.platform === 'suno') source = 'suno';
      else if (resolved.platform === 'beatport') source = 'beatport';
      else if (resolved.platform === 'soundcloud') source = 'soundcloud';
      else source = 'url';
      audioUrl = resolved.audioUrl || undefined;
      externalUrl = resolved.externalUrl;
      note = resolved.note;
    } else if (tab === 'file' && localFileTrack) {
      source = 'local';
      audioUrl = localFileTrack.audioUrl;
      durationSec = localFileTrack.durationSec;
      waveform = localFileTrack.waveform;
    }

    const newTrack: Track = {
      id: `custom-${Date.now()}`,
      title: title.trim() || `${stylePreset.label} Sketch`,
      artist: artist.trim() || (tab === 'groove' ? 'Live Stem Builder' : 'Imported Track'),
      genre: stylePreset.genre,
      bpm: Math.max(75, Math.min(175, Number(bpm) || 128)),
      camelotKey: keyInfo.camelot,
      musicalKey: keyInfo.musical,
      durationSec,
      energy: 8,
      source,
      crateId: 'crate-suno',
      audioUrl,
      externalUrl,
      waveform,
      cuePoints: [0, Math.round(durationSec * 0.25), Math.round(durationSec * 0.5), Math.round(durationSec * 0.75)],
      pattern,
      note,
    };

    onImportTrack(newTrack, targetDeck);
    onClose();
  };

  const canCommit =
    (tab === 'link' && resolved !== null) ||
    (tab === 'file' && localFileTrack !== null) ||
    tab === 'groove';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="importer-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-xl rounded-lg border border-[#2C3340] bg-[#14171D] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#222730] px-5 py-4">
          <div>
            <h2 id="importer-modal-title" className="font-display text-base font-semibold text-white">
              Import Music Link, Audio File, or Live Groove
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Load Suno song links, direct MP3/WAV URLs, local files, or custom stem loops onto Deck A or B.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close importer"
            className="rounded p-1.5 text-slate-400 hover:bg-[#1E232D] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="border-b border-[#222730] px-5 pt-3">
          <div className="flex items-center gap-1 rounded-md bg-[#0E1116] p-1 border border-[#222730]">
            {(
              [
                { id: 'link', label: 'Suno / Music Link', Icon: Link2 },
                { id: 'file', label: 'Local Audio File', Icon: Upload },
                { id: 'groove', label: 'New Live Groove', Icon: Sliders },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  tab === id
                    ? 'bg-[#222834] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          {tab === 'link' && (
            <div className="space-y-3">
              <form onSubmit={handleResolveUrl} className="flex gap-2">
                <input
                  type="url"
                  required
                  placeholder="https://suno.com/song/... or https://.../track.mp3"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  className="flex-1 rounded-md border border-[#2C3340] bg-[#0E1116] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={resolving}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-white disabled:opacity-60 whitespace-nowrap"
                >
                  {resolving ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      Resolving
                    </>
                  ) : (
                    'Fetch Link'
                  )}
                </button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <span>Supports Suno song links, direct MP3/WAV streams, Beatport, and SoundCloud URLs.</span>
                <a
                  href="https://suno.com/create"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300"
                >
                  Open Suno Studio
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>

              {resolveError && (
                <p className="rounded border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {resolveError}
                </p>
              )}

              {resolved && (
                <div className="rounded-md border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    Link Ready ({resolved.platform.toUpperCase()})
                  </div>
                  <p className="mt-1 text-emerald-100/85">{resolved.note}</p>
                </div>
              )}
            </div>
          )}

          {tab === 'file' && (
            <div className="space-y-3">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[#364050] bg-[#0E1116] px-4 py-7 text-center transition-colors hover:border-amber-400/60">
                <Music className="h-6 w-6 text-slate-400" aria-hidden="true" />
                <span className="mt-2 text-sm font-medium text-slate-200">
                  {localFileTrack ? localFileTrack.fileName : 'Select an MP3, WAV, M4A, or OGG file'}
                </span>
                <span className="mt-1 text-xs text-slate-400">
                  Decoded locally in your browser with full 3-band EQ, Filter, FX, and Crowd Passthrough.
                </span>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={handleFilePick}
                  className="sr-only"
                />
              </label>

              {fileError && (
                <p className="rounded border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {fileError}
                </p>
              )}
            </div>
          )}

          {tab === 'groove' && (
            <div className="space-y-2">
              <span className="text-xs font-medium text-slate-300">Select Starter Stem Style</span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(Object.keys(STYLE_PATTERNS) as SynthPattern['timbre'][]).map((k) => {
                  const preset = STYLE_PATTERNS[k];
                  const active = style === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setStyle(k);
                        setBpm(preset.defaultBpm);
                        if (!title) setTitle(`${preset.label} Live Loop`);
                      }}
                      className={`rounded border px-3 py-2 text-left text-xs transition-colors ${
                        active
                          ? 'border-amber-400 bg-[#1F2530] text-white font-semibold'
                          : 'border-[#29303C] bg-[#0F1217] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <div>{preset.label}</div>
                      <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                        {preset.defaultBpm} BPM
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Track Details Form */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[#222730] pt-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Track Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Suno Midnight Synth"
                className="w-full rounded border border-[#2C3340] bg-[#0E1116] px-3 py-1.5 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Artist / Source</label>
              <input
                type="text"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder="e.g. Suno Creation"
                className="w-full rounded border border-[#2C3340] bg-[#0E1116] px-3 py-1.5 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">BPM (Tempo)</label>
              <input
                type="number"
                min={75}
                max={175}
                value={bpm}
                onChange={(e) => setBpm(Number(e.target.value))}
                className="w-full rounded border border-[#2C3340] bg-[#0E1116] px-3 py-1.5 font-mono text-sm text-slate-100 tabular-nums focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Camelot Key</label>
              <select
                value={camelotKey}
                onChange={(e) => setCamelotKey(e.target.value)}
                className="w-full rounded border border-[#2C3340] bg-[#0E1116] px-3 py-1.5 font-mono text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
              >
                {CAMELOT_KEYS.map((k) => (
                  <option key={k.camelot} value={k.camelot}>
                    {k.camelot} ({k.musical})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#222730] px-5 py-3.5">
          <button
            type="button"
            disabled={!canCommit}
            onClick={() => commitTrack(undefined)}
            className="rounded-md border border-[#303845] bg-[#1A1F28] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-[#232A36] disabled:opacity-40 whitespace-nowrap"
          >
            Save to Crate
          </button>
          <button
            type="button"
            disabled={!canCommit}
            onClick={() => commitTrack('A')}
            className="rounded-md bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40 whitespace-nowrap"
          >
            Load Deck A
          </button>
          <button
            type="button"
            disabled={!canCommit}
            onClick={() => commitTrack('B')}
            className="rounded-md bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-40 whitespace-nowrap"
          >
            Load Deck B
          </button>
        </div>
      </div>
    </div>
  );
}
