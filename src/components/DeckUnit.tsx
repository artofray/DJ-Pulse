import React, { useEffect, useRef } from 'react';
import {
  ExternalLink,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Sliders,
  Zap,
} from 'lucide-react';
import { DeckId, DeckState } from '../types/dj';

interface DeckUnitProps {
  deck: DeckState;
  otherDeckBpm: number;
  level: number;
  onTogglePlay: (id: DeckId) => void;
  onCue: (id: DeckId) => void;
  onSync: (id: DeckId) => void;
  onSeek: (id: DeckId, seconds: number) => void;
  onNudge: (id: DeckId, deltaSeconds: number) => void;
  onPitchChange: (id: DeckId, pitch: number) => void;
  onToggleLoop: (id: DeckId) => void;
  onLoopBarsChange: (id: DeckId, bars: 1 | 2 | 4 | 8) => void;
  onTriggerHotCue: (id: DeckId, index: number, setNew: boolean) => void;
  onOpenPatternEditor: (id: DeckId) => void;
}

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function DeckUnit({
  deck,
  otherDeckBpm,
  level,
  onTogglePlay,
  onCue,
  onSync,
  onSeek,
  onNudge,
  onPitchChange,
  onToggleLoop,
  onLoopBarsChange,
  onTriggerHotCue,
  onOpenPatternEditor,
}: DeckUnitProps) {
  const jogCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragXRef = useRef<number | null>(null);

  const isDeckA = deck.id === 'A';
  const accentHex = isDeckA ? '#F59E0B' : '#0EA5E9';
  const accentBorder = isDeckA ? 'border-amber-500/40' : 'border-sky-500/40';
  const accentText = isDeckA ? 'text-amber-400' : 'text-sky-400';
  const accentBg = isDeckA ? 'bg-amber-500' : 'bg-sky-500';

  const bpmDelta = Math.abs(deck.effectiveBpm - otherDeckBpm);
  const isBpmMatched = bpmDelta <= 0.6;

  // Draw spinning Jog Wheel
  useEffect(() => {
    const canvas = jogCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = w / 2 - 6;

    ctx.clearRect(0, 0, w, h);

    // Outer anodized bezel
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#12151B';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = deck.isPlaying ? accentHex : '#2D3440';
    ctx.stroke();

    // Vinyl concentric grooves
    for (let ring = r - 10; ring > 30; ring -= 6) {
      ctx.beginPath();
      ctx.arc(cx, cy, ring, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Rotation angle based on currentTime (33.3 RPM style)
    const angle = (deck.currentTime * 3.49) % (Math.PI * 2);

    // Beat pulse arc
    const pulseWidth = 2 + level * 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 4, angle - 0.55, angle + 0.55);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = pulseWidth;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Platter phase line
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * 26, cy + Math.sin(angle) * 26);
    ctx.lineTo(cx + Math.cos(angle) * (r - 12), cy + Math.sin(angle) * (r - 12));
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Inner spindle hub readout
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.fillStyle = '#181C24';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#334155';
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(deck.effectiveBpm.toFixed(1), cx, cy - 4);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 9px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('BPM', cx, cy + 10);
  }, [deck.currentTime, deck.effectiveBpm, deck.isPlaying, accentHex, level]);

  // Draw RGB Beat-Grid Waveform
  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0F1217';
    ctx.fillRect(0, 0, w, h);

    // Subtle bar gridlines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 8; i++) {
      const gx = (w / 8) * i;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }

    const peaks = deck.track.waveform;
    const progress = deck.duration > 0 ? Math.min(1, deck.currentTime / deck.duration) : 0;
    const barW = w / peaks.length;

    // Loop region shading
    if (deck.loopActive && deck.duration > 0) {
      const barSec = (60 / Math.max(70, deck.effectiveBpm)) * 4;
      const loopLenSec = barSec * deck.loopBars;
      const loopStartPx = progress * w;
      const loopWidthPx = Math.max(16, (loopLenSec / deck.duration) * w);
      ctx.fillStyle = isDeckA ? 'rgba(245, 158, 11, 0.16)' : 'rgba(14, 165, 233, 0.16)';
      ctx.fillRect(Math.max(0, loopStartPx - loopWidthPx * 0.2), 0, loopWidthPx, h);
    }

    // Waveform bars
    for (let i = 0; i < peaks.length; i++) {
      const amp = peaks[i];
      const barH = Math.max(4, amp * (h - 14));
      const x = i * barW;
      const y = (h - barH) / 2;
      const passed = i / peaks.length <= progress;

      if (passed) {
        ctx.fillStyle = accentHex;
      } else {
        ctx.fillStyle = amp > 0.72 ? '#64748B' : '#334155';
      }
      ctx.fillRect(x + 1, y, Math.max(1.5, barW - 1.5), barH);
    }

    // Cue markers
    deck.track.cuePoints.forEach((cueSec, idx) => {
      if (deck.duration <= 0) return;
      const cx = (cueSec / deck.duration) * w;
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(cx, 0, 1.5, 9);
      ctx.font = '600 9px "JetBrains Mono", monospace';
      ctx.fillText(String(idx + 1), cx + 3, 9);
    });

    // Playhead needle
    const px = progress * w;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(px - 1, 0, 2, h);
  }, [
    deck.track.waveform,
    deck.track.cuePoints,
    deck.currentTime,
    deck.duration,
    deck.loopActive,
    deck.loopBars,
    deck.effectiveBpm,
    accentHex,
    isDeckA,
  ]);

  const handleWaveformClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(deck.id, frac * deck.duration);
  };

  const handleJogPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragXRef.current = e.clientX;
  };

  const handleJogPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragXRef.current === null) return;
    const dx = e.clientX - dragXRef.current;
    dragXRef.current = e.clientX;
    onNudge(deck.id, dx * 0.045);
  };

  const handleJogPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragXRef.current !== null) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      dragXRef.current = null;
    }
  };

  const sourceLabelMap: Record<string, string> = {
    beatport: 'Beatport',
    soundcloud: 'SoundCloud',
    rekordbox: 'Rekordbox',
    serato: 'Serato',
    suno: 'Suno Link',
    local: 'Local Audio',
    url: 'Stream URL',
    'live-loop': 'Live Stem',
  };

  return (
    <section
      aria-label={`Deck ${deck.id}`}
      className="flex flex-col rounded-lg border border-[#242933] bg-[#14171D] p-4"
    >
      {/* Deck Header */}
      <div className="flex items-start justify-between gap-3 border-b border-[#222730] pb-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className={`font-display font-bold ${accentText}`}>Deck {deck.id}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{sourceLabelMap[deck.track.source] || 'Studio'}</span>
            {deck.track.externalUrl && (
              <>
                <span aria-hidden="true">·</span>
                <a
                  href={deck.track.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-200 transition-colors"
                >
                  Source
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </>
            )}
          </div>
          <h2 className="mt-1 truncate font-display text-base font-semibold text-slate-100">
            {deck.track.title}
          </h2>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
            <span className="truncate">{deck.track.artist}</span>
            <span aria-hidden="true">·</span>
            <span>{deck.track.genre}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-200 tabular-nums">{deck.track.camelotKey}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-300 tabular-nums">
              {formatTime(deck.currentTime)} / {formatTime(deck.duration)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenPatternEditor(deck.id)}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#2D3440] bg-[#1A1E26] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:text-white whitespace-nowrap shrink-0"
        >
          <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
          Live Pattern
        </button>
      </div>

      {deck.audioError && (
        <p className="mt-2 text-xs text-amber-300/90">{deck.audioError}</p>
      )}

      {/* Waveform Display */}
      <div className="mt-3">
        <canvas
          ref={waveCanvasRef}
          width={420}
          height={64}
          onClick={handleWaveformClick}
          className="h-16 w-full cursor-pointer rounded border border-[#242933]"
          title="Click waveform to seek"
        />
      </div>

      {/* Platter + Pitch & Hot Cues Row */}
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-[152px_1fr] gap-4 items-center">
        {/* Jog Wheel */}
        <div className="flex flex-col items-center">
          <canvas
            ref={jogCanvasRef}
            width={148}
            height={148}
            onPointerDown={handleJogPointerDown}
            onPointerMove={handleJogPointerMove}
            onPointerUp={handleJogPointerUp}
            className="h-[144px] w-[144px] cursor-grab active:cursor-grabbing touch-none"
            title="Drag left or right to nudge track phase"
          />
          <span className="mt-1 text-[11px] text-slate-400">Drag platter to nudge</span>
        </div>

        {/* Pitch + Hot Cues + Loop */}
        <div className="flex flex-col gap-3">
          {/* Pitch Control */}
          <div className="rounded-md border border-[#222730] bg-[#101318] p-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Tempo Pitch</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-slate-200 tabular-nums">
                  {deck.pitchPercent >= 0 ? '+' : ''}
                  {deck.pitchPercent.toFixed(1)}%
                </span>
                <button
                  type="button"
                  onClick={() => onPitchChange(deck.id, 0)}
                  className="text-[11px] text-slate-400 hover:text-slate-100"
                  title="Reset pitch to 0%"
                >
                  Reset
                </button>
              </div>
            </div>
            <input
              type="range"
              aria-label={`Deck ${deck.id} tempo pitch`}
              min={-10}
              max={10}
              step={0.1}
              value={deck.pitchPercent}
              onChange={(e) => onPitchChange(deck.id, Number(e.target.value))}
              onDoubleClick={() => onPitchChange(deck.id, 0)}
              className="studio-fader mt-2 w-full"
            />
          </div>

          {/* Hot Cues */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
              <span>Hot Cues</span>
              <span>Shift + click to store</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {deck.track.cuePoints.slice(0, 4).map((cueSec, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={(e) => onTriggerHotCue(deck.id, idx, e.shiftKey)}
                  className="flex flex-col items-center rounded border border-[#2C3340] bg-[#191D25] py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-[#222733]"
                >
                  <span className={`font-mono text-[11px] font-semibold ${accentText}`}>
                    C{idx + 1}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                    {formatTime(cueSec)}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Loop Controls */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onToggleLoop(deck.id)}
              className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                deck.loopActive
                  ? `${accentBorder} bg-[#1E242E] ${accentText}`
                  : 'border-[#2A303B] bg-[#181C23] text-slate-300 hover:text-white'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
              Loop {deck.loopActive ? 'On' : 'Off'}
            </button>

            <div className="flex items-center gap-1 rounded bg-[#101318] p-0.5 border border-[#222730]">
              {([1, 2, 4, 8] as const).map((bars) => (
                <button
                  key={bars}
                  type="button"
                  onClick={() => onLoopBarsChange(deck.id, bars)}
                  className={`rounded px-2 py-1 font-mono text-[11px] tabular-nums transition-colors ${
                    deck.loopBars === bars
                      ? 'bg-[#262C37] text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {bars}B
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Transport Footer */}
      <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#222730] pt-3">
        <button
          type="button"
          onClick={() => onTogglePlay(deck.id)}
          className={`inline-flex h-11 items-center justify-center gap-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
            deck.isPlaying
              ? `${accentBg} text-slate-950`
              : 'border border-[#303845] bg-[#1B2029] text-slate-100 hover:bg-[#242B37]'
          }`}
        >
          {deck.isPlaying ? (
            <>
              <Pause className="h-4 w-4" aria-hidden="true" />
              Pause
            </>
          ) : (
            <>
              <Play className="h-4 w-4" aria-hidden="true" />
              Play
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => onCue(deck.id)}
          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-md border border-[#303845] bg-[#1B2029] text-xs font-semibold text-slate-200 transition-colors hover:bg-[#242B37] whitespace-nowrap"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Cue
        </button>

        <button
          type="button"
          onClick={() => onSync(deck.id)}
          className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap ${
            isBpmMatched
              ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
              : 'border-[#303845] bg-[#1B2029] text-slate-200 hover:bg-[#242B37]'
          }`}
          title="Match this deck BPM to the opposite deck"
        >
          <Zap className="h-3.5 w-3.5" aria-hidden="true" />
          {isBpmMatched ? 'Synced' : 'Sync'}
        </button>
      </div>
    </section>
  );
}
