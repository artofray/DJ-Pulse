import { Disc, Volume2 } from 'lucide-react';
import { DeckId, DeckState, MasterFxState, MixerState } from '../types/dj';
import { RotaryKnob } from './RotaryKnob';

interface CenterMixerProps {
  deckA: DeckState;
  deckB: DeckState;
  mixer: MixerState;
  levels: { deckA: number; deckB: number; master: number };
  onDeckEqChange: (id: DeckId, band: 'eqHigh' | 'eqMid' | 'eqLow', value: number) => void;
  onDeckKillToggle: (id: DeckId, band: 'killHigh' | 'killMid' | 'killLow') => void;
  onDeckFilterChange: (id: DeckId, value: number) => void;
  onDeckVolumeChange: (id: DeckId, value: number) => void;
  onCrossfaderChange: (value: number) => void;
  onCrossfaderCurveChange: (curve: 'blend' | 'cut') => void;
  onMasterVolumeChange: (value: number) => void;
  onToggleFx: (fx: keyof MasterFxState) => void;
  onTriggerBrake: (id: DeckId) => void;
}

function VuMeter({ level, label }: { level: number; label: string }) {
  const segments = 12;
  const activeCount = Math.round(Math.min(1, level) * segments);

  return (
    <div className="flex flex-col items-center gap-1" aria-label={`${label} level meter`}>
      <div className="flex flex-col-reverse gap-0.5 rounded bg-[#0C0E12] p-1 border border-[#222730]">
        {Array.from({ length: segments }).map((_, i) => {
          const lit = i < activeCount;
          let colorClass = 'bg-[#1D222B]';
          if (lit) {
            if (i >= 10) colorClass = 'bg-red-500';
            else if (i >= 7) colorClass = 'bg-amber-400';
            else colorClass = 'bg-emerald-400';
          }
          return <span key={i} className={`h-1.5 w-2.5 rounded-[1px] ${colorClass}`} />;
        })}
      </div>
      <span className="font-mono text-[10px] text-slate-500">{label}</span>
    </div>
  );
}

export function CenterMixer({
  deckA,
  deckB,
  mixer,
  levels,
  onDeckEqChange,
  onDeckKillToggle,
  onDeckFilterChange,
  onDeckVolumeChange,
  onCrossfaderChange,
  onCrossfaderCurveChange,
  onMasterVolumeChange,
  onToggleFx,
  onTriggerBrake,
}: CenterMixerProps) {
  const formatFilter = (v: number): string => {
    if (Math.abs(v) < 0.04) return 'FLAT';
    return v < 0 ? `LP ${Math.round(Math.abs(v) * 100)}` : `HP ${Math.round(v * 100)}`;
  };

  return (
    <section
      aria-label="Club 2-Channel Mixer"
      className="flex flex-col justify-between rounded-lg border border-[#242933] bg-[#14171D] p-4"
    >
      {/* Master Volume Header */}
      <div className="flex items-center justify-between gap-3 border-b border-[#222730] pb-3">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
          <Volume2 className="h-4 w-4 text-slate-400" aria-hidden="true" />
          <span>Master Out</span>
        </div>
        <div className="flex items-center gap-2.5 w-36">
          <input
            type="range"
            aria-label="Master output volume"
            min={0}
            max={1}
            step={0.01}
            value={mixer.masterVolume}
            onChange={(e) => onMasterVolumeChange(Number(e.target.value))}
            className="studio-fader w-full"
          />
          <span className="w-9 text-right font-mono text-[11px] text-slate-300 tabular-nums">
            {Math.round(mixer.masterVolume * 100)}%
          </span>
        </div>
      </div>

      {/* 3-Band EQ + Color Filter Columns */}
      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] gap-2 items-center">
        {/* Channel A EQ */}
        <div className="flex flex-col items-center gap-2.5">
          <span className="font-mono text-[11px] font-semibold text-amber-400">CH A</span>
          {(
            [
              { key: 'eqHigh', kill: 'killHigh', label: 'High', short: 'H' },
              { key: 'eqMid', kill: 'killMid', label: 'Mid', short: 'M' },
              { key: 'eqLow', kill: 'killLow', label: 'Low', short: 'L' },
            ] as const
          ).map((band) => (
            <div key={band.key} className="flex items-center gap-1.5">
              <RotaryKnob
                label={band.label}
                value={deckA[band.key]}
                min={-24}
                max={12}
                defaultValue={0}
                unit="dB"
                size="sm"
                accentColor="#F59E0B"
                killed={deckA[band.kill]}
                onChange={(v) => onDeckEqChange('A', band.key, v)}
              />
              <button
                type="button"
                onClick={() => onDeckKillToggle('A', band.kill)}
                title={`Kill Deck A ${band.label}`}
                className={`h-6 w-6 rounded border font-mono text-[10px] font-semibold transition-colors ${
                  deckA[band.kill]
                    ? 'border-red-500/70 bg-red-500/20 text-red-300'
                    : 'border-[#2A303C] bg-[#191D25] text-slate-400 hover:text-slate-100'
                }`}
              >
                {band.short}
              </button>
            </div>
          ))}
          <RotaryKnob
            label="Filter"
            value={deckA.filter}
            min={-1}
            max={1}
            defaultValue={0}
            size="sm"
            accentColor="#F59E0B"
            formatValue={formatFilter}
            onChange={(v) => onDeckFilterChange('A', v)}
          />
        </div>

        {/* Center Stereo VU Meters */}
        <div className="flex items-center gap-1.5 px-1">
          <VuMeter level={levels.deckA} label="A" />
          <VuMeter level={levels.master} label="M" />
          <VuMeter level={levels.deckB} label="B" />
        </div>

        {/* Channel B EQ */}
        <div className="flex flex-col items-center gap-2.5">
          <span className="font-mono text-[11px] font-semibold text-sky-400">CH B</span>
          {(
            [
              { key: 'eqHigh', kill: 'killHigh', label: 'High', short: 'H' },
              { key: 'eqMid', kill: 'killMid', label: 'Mid', short: 'M' },
              { key: 'eqLow', kill: 'killLow', label: 'Low', short: 'L' },
            ] as const
          ).map((band) => (
            <div key={band.key} className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onDeckKillToggle('B', band.kill)}
                title={`Kill Deck B ${band.label}`}
                className={`h-6 w-6 rounded border font-mono text-[10px] font-semibold transition-colors ${
                  deckB[band.kill]
                    ? 'border-red-500/70 bg-red-500/20 text-red-300'
                    : 'border-[#2A303C] bg-[#191D25] text-slate-400 hover:text-slate-100'
                }`}
              >
                {band.short}
              </button>
              <RotaryKnob
                label={band.label}
                value={deckB[band.key]}
                min={-24}
                max={12}
                defaultValue={0}
                unit="dB"
                size="sm"
                accentColor="#0EA5E9"
                killed={deckB[band.kill]}
                onChange={(v) => onDeckEqChange('B', band.key, v)}
              />
            </div>
          ))}
          <RotaryKnob
            label="Filter"
            value={deckB.filter}
            min={-1}
            max={1}
            defaultValue={0}
            size="sm"
            accentColor="#0EA5E9"
            formatValue={formatFilter}
            onChange={(v) => onDeckFilterChange('B', v)}
          />
        </div>
      </div>

      {/* Channel Volume Faders */}
      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#222730] pt-3">
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="text-amber-400 font-medium">Fader A</span>
            <span className="font-mono text-slate-300 tabular-nums">{Math.round(deckA.volume * 100)}%</span>
          </div>
          <input
            type="range"
            aria-label="Deck A channel volume"
            min={0}
            max={1}
            step={0.01}
            value={deckA.volume}
            onChange={(e) => onDeckVolumeChange('A', Number(e.target.value))}
            className="studio-fader w-full"
          />
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="text-sky-400 font-medium">Fader B</span>
            <span className="font-mono text-slate-300 tabular-nums">{Math.round(deckB.volume * 100)}%</span>
          </div>
          <input
            type="range"
            aria-label="Deck B channel volume"
            min={0}
            max={1}
            step={0.01}
            value={deckB.volume}
            onChange={(e) => onDeckVolumeChange('B', Number(e.target.value))}
            className="studio-fader w-full"
          />
        </div>
      </div>

      {/* Master FX Strip */}
      <div className="mt-3 border-t border-[#222730] pt-3">
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
          <span>Master FX</span>
          <span>Live Bus</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { key: 'echo', label: 'Echo' },
              { key: 'reverb', label: 'Reverb' },
              { key: 'hpfWash', label: 'HPF Wash' },
            ] as const
          ).map((fxItem) => (
            <button
              key={fxItem.key}
              type="button"
              onClick={() => onToggleFx(fxItem.key)}
              className={`rounded border py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mixer.fx[fxItem.key]
                  ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                  : 'border-[#2A303B] bg-[#191D25] text-slate-300 hover:text-white'
              }`}
            >
              {fxItem.label}
            </button>
          ))}
        </div>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onTriggerBrake('A')}
            className="inline-flex items-center justify-center gap-1 rounded border border-[#2A303B] bg-[#191D25] py-1 text-[11px] font-medium text-slate-300 hover:border-amber-500/50 hover:text-amber-300 transition-colors"
          >
            <Disc className="h-3 w-3" aria-hidden="true" />
            Brake A
          </button>
          <button
            type="button"
            onClick={() => onTriggerBrake('B')}
            className="inline-flex items-center justify-center gap-1 rounded border border-[#2A303B] bg-[#191D25] py-1 text-[11px] font-medium text-slate-300 hover:border-sky-500/50 hover:text-sky-300 transition-colors"
          >
            <Disc className="h-3 w-3" aria-hidden="true" />
            Brake B
          </button>
        </div>
      </div>

      {/* Crossfader */}
      <div className="mt-4 border-t border-[#222730] pt-3">
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="font-mono font-semibold text-amber-400">A</span>
          <div className="flex items-center gap-1 rounded bg-[#0F1217] p-0.5 border border-[#222730]">
            {(['blend', 'cut'] as const).map((curve) => (
              <button
                key={curve}
                type="button"
                onClick={() => onCrossfaderCurveChange(curve)}
                className={`rounded px-2 py-0.5 text-[10px] font-medium capitalize transition-colors ${
                  mixer.crossfaderCurve === curve
                    ? 'bg-[#252B36] text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {curve}
              </button>
            ))}
          </div>
          <span className="font-mono font-semibold text-sky-400">B</span>
        </div>

        <input
          type="range"
          aria-label="Crossfader Deck A to Deck B"
          min={-1}
          max={1}
          step={0.01}
          value={mixer.crossfader}
          onChange={(e) => onCrossfaderChange(Number(e.target.value))}
          onDoubleClick={() => onCrossfaderChange(0)}
          className="studio-crossfader w-full"
        />
      </div>
    </section>
  );
}
