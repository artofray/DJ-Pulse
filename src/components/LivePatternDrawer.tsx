import { Shuffle, Volume2, VolumeX, X } from 'lucide-react';
import { DeckId, DeckState, StemMutes, SynthPattern } from '../types/dj';

interface LivePatternDrawerProps {
  deck: DeckState;
  onClose: () => void;
  onUpdatePattern: (deckId: DeckId, pattern: SynthPattern) => void;
  onToggleStemMute: (deckId: DeckId, stem: keyof StemMutes) => void;
}

const PRESET_GROOVES: { label: string; timbre: SynthPattern['timbre']; kick: number[]; snare: number[]; hat: number[]; bass: (number | null)[]; synth: (number | null)[] }[] = [
  {
    label: 'Peak House',
    timbre: 'house',
    kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    hat: [0, 0, 2, 0, 0, 1, 2, 0, 0, 0, 2, 1, 0, 1, 2, 0],
    bass: [0, null, 0, 2, null, 0, 4, null, 0, null, 3, null, 2, null, 0, null],
    synth: [0, null, null, 4, null, null, 2, null, null, 5, null, null, 4, null, null, null],
  },
  {
    label: 'Berlin Acid',
    timbre: 'techno',
    kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    hat: [1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1],
    bass: [0, 0, 3, 0, 1, 0, 4, 0, 0, 5, 3, 0, 1, 0, 0, 4],
    synth: [0, 4, null, 7, 1, null, 5, 4, 0, null, 3, 7, null, 5, 1, null],
  },
  {
    label: 'Afro Perc',
    timbre: 'afro',
    kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    snare: [0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0],
    hat: [1, 0, 1, 1, 0, 1, 2, 0, 1, 0, 1, 1, 0, 1, 2, 0],
    bass: [0, null, null, 2, null, null, 4, null, 0, null, null, 3, null, 2, null, null],
    synth: [0, null, null, 2, null, null, 4, null, null, null, 5, null, 4, null, 2, null],
  },
  {
    label: 'Liquid Break',
    timbre: 'dnb',
    kick: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
    hat: [1, 1, 2, 1, 1, 0, 1, 1, 1, 1, 2, 1, 1, 0, 2, 1],
    bass: [0, null, null, 0, 3, null, null, 2, 4, null, 2, null, 0, null, 5, null],
    synth: [0, null, null, 4, null, 2, null, null, 5, null, null, 4, null, 2, null, null],
  },
];

export function LivePatternDrawer({
  deck,
  onClose,
  onUpdatePattern,
  onToggleStemMute,
}: LivePatternDrawerProps) {
  const pattern = deck.track.pattern;
  const isDeckA = deck.id === 'A';
  const activeBg = isDeckA ? 'bg-amber-500 border-amber-400' : 'bg-sky-500 border-sky-400';

  const toggleBinaryRow = (rowKey: 'kick' | 'snare', step: number) => {
    const nextRow = [...pattern[rowKey]];
    nextRow[step] = nextRow[step] ? 0 : 1;
    onUpdatePattern(deck.id, { ...pattern, [rowKey]: nextRow });
  };

  const cycleHatStep = (step: number) => {
    const nextRow = [...pattern.hat];
    nextRow[step] = (nextRow[step] + 1) % 3;
    onUpdatePattern(deck.id, { ...pattern, hat: nextRow });
  };

  const toggleMelodicStep = (rowKey: 'bass' | 'synth', step: number) => {
    const nextRow = [...pattern[rowKey]];
    const degrees = [0, 2, 4, 5, 7];
    nextRow[step] = nextRow[step] === null ? degrees[step % degrees.length] : null;
    onUpdatePattern(deck.id, { ...pattern, [rowKey]: nextRow });
  };

  const handleRandomize = () => {
    const degrees = [0, 2, 3, 4, 5, 7];
    const next: SynthPattern = {
      ...pattern,
      kick: Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? 1 : Math.random() > 0.88 ? 1 : 0)),
      snare: Array.from({ length: 16 }, (_, i) => (i === 4 || i === 12 ? 1 : Math.random() > 0.9 ? 1 : 0)),
      hat: Array.from({ length: 16 }, (_, i) => (i % 4 === 2 ? 2 : Math.random() > 0.55 ? 1 : 0)),
      bass: Array.from({ length: 16 }, () =>
        Math.random() > 0.45 ? degrees[Math.floor(Math.random() * degrees.length)] : null
      ),
      synth: Array.from({ length: 16 }, () =>
        Math.random() > 0.65 ? degrees[Math.floor(Math.random() * degrees.length)] : null
      ),
    };
    onUpdatePattern(deck.id, next);
  };

  const applyPreset = (preset: (typeof PRESET_GROOVES)[number]) => {
    onUpdatePattern(deck.id, {
      ...pattern,
      timbre: preset.timbre,
      kick: [...preset.kick],
      snare: [...preset.snare],
      hat: [...preset.hat],
      bass: [...preset.bass],
      synth: [...preset.synth],
    });
  };

  return (
    <section
      aria-label={`Deck ${deck.id} Live Pattern Sculptor`}
      className="rounded-lg border border-[#2B3240] bg-[#14171D] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222730] pb-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Deck {deck.id} Live Stem Pattern Sculptor
          </h3>
          <p className="text-xs text-slate-400">
            Click steps to reshape the live groove on the fly · Syncs directly to {deck.effectiveBpm.toFixed(1)} BPM · {deck.track.camelotKey}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {PRESET_GROOVES.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => applyPreset(preset)}
              className="rounded border border-[#2C3340] bg-[#1A1F28] px-2.5 py-1 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap"
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={handleRandomize}
            className="inline-flex items-center gap-1.5 rounded border border-[#2C3340] bg-[#1A1F28] px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-amber-400/60 transition-colors whitespace-nowrap"
          >
            <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
            Variation
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Live Pattern Sculptor"
            className="rounded border border-[#2C3340] p-1 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Stem Mute Strip */}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="text-slate-400 mr-1">Stem Isolators:</span>
        {(
          [
            { key: 'kick', label: 'Kick' },
            { key: 'perc', label: 'Percussion' },
            { key: 'bass', label: 'Bassline' },
            { key: 'synth', label: 'Chords & Lead' },
          ] as const
        ).map((stem) => {
          const muted = deck.stemMutes[stem.key];
          return (
            <button
              key={stem.key}
              type="button"
              onClick={() => onToggleStemMute(deck.id, stem.key)}
              className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                muted
                  ? 'border-red-500/50 bg-red-500/15 text-red-300'
                  : 'border-[#2C3340] bg-[#1A1F28] text-slate-200 hover:border-slate-500'
              }`}
            >
              {muted ? (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {stem.label}
            </button>
          );
        })}
      </div>

      {/* 16-Step Sequencer Grid */}
      <div className="mt-3 overflow-x-auto">
        <div className="min-w-[640px] space-y-1.5">
          {(
            [
              { label: 'Kick', key: 'kick' },
              { label: 'Snare / Clap', key: 'snare' },
              { label: 'Hi-Hat', key: 'hat' },
              { label: 'Bassline', key: 'bass' },
              { label: 'Synth / Chords', key: 'synth' },
            ] as const
          ).map((row) => (
            <div key={row.key} className="grid grid-cols-[100px_repeat(16,1fr)] gap-1 items-center">
              <span className="text-xs font-medium text-slate-400 truncate pr-2">{row.label}</span>
              {Array.from({ length: 16 }).map((_, step) => {
                const isPlayhead = deck.isPlaying && deck.activeStep === step;
                let active = false;
                let labelMark = '';
                if (row.key === 'kick' || row.key === 'snare') {
                  active = Boolean(pattern[row.key][step]);
                } else if (row.key === 'hat') {
                  active = pattern.hat[step] > 0;
                  labelMark = pattern.hat[step] === 2 ? 'O' : '';
                } else {
                  active = pattern[row.key][step] !== null;
                }
                const beatAccent = step % 4 === 0 ? 'border-slate-600/80' : 'border-[#262C37]';

                return (
                  <button
                    key={step}
                    type="button"
                    aria-label={`${row.label} step ${step + 1}`}
                    onClick={() => {
                      if (row.key === 'kick' || row.key === 'snare') toggleBinaryRow(row.key, step);
                      else if (row.key === 'hat') cycleHatStep(step);
                      else toggleMelodicStep(row.key, step);
                    }}
                    className={`h-7 rounded border font-mono text-[10px] font-semibold transition-colors ${
                      active
                        ? `${activeBg} text-slate-950`
                        : `bg-[#101318] ${beatAccent} text-slate-500 hover:bg-[#1B202A]`
                    } ${isPlayhead ? 'ring-1 ring-white/80' : ''}`}
                  >
                    {labelMark}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
