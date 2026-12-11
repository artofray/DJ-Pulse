import { useEffect, useRef } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Headphones,
  Radio,
  Sparkles,
  Users,
  Volume2,
} from 'lucide-react';
import {
  CrowdPassthroughState,
  CrowdTelemetry,
  VenueProfile,
} from '../types/dj';
import { VENUE_PROFILES } from '../data/djCatalog';

interface CrowdPassthroughStageProps {
  passthrough: CrowdPassthroughState;
  telemetry: CrowdTelemetry;
  masterLevel: number;
  activeBpm: number;
  isAnyDeckPlaying: boolean;
  onUpdatePassthrough: (patch: Partial<CrowdPassthroughState>) => void;
  onTestCrowdCheer: () => void;
}

interface DancerDot {
  x: number;
  y: number;
  phase: number;
  size: number;
  row: number;
}

export function CrowdPassthroughStage({
  passthrough,
  telemetry,
  masterLevel,
  activeBpm,
  isAnyDeckPlaying,
  onUpdatePassthrough,
  onTestCrowdCheer,
}: CrowdPassthroughStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dancersRef = useRef<DancerDot[]>([]);
  const venue: VenueProfile =
    VENUE_PROFILES.find((v) => v.id === passthrough.venueId) || VENUE_PROFILES[0];

  // Seed deterministic floor dancers
  useEffect(() => {
    const list: DancerDot[] = [];
    const rows = 5;
    for (let r = 0; r < rows; r++) {
      const count = 16 + r * 5;
      for (let i = 0; i < count; i++) {
        const jitterX = (Math.sin(r * 31 + i * 17) * 0.5 + 0.5) * 0.035;
        const jitterY = (Math.cos(r * 19 + i * 23) * 0.5 + 0.5) * 0.04;
        list.push({
          x: 0.06 + (i / Math.max(1, count - 1)) * 0.88 + jitterX - 0.017,
          y: 0.56 + (r / rows) * 0.36 + jitterY,
          phase: (i * 0.61 + r * 1.13) % (Math.PI * 2),
          size: 4.5 + r * 1.25,
          row: r,
        });
      }
    }
    dancersRef.current = list;
  }, []);

  // Animate live crowd dancefloor canvas synchronized to active BPM & energy
  useEffect(() => {
    let rafId = 0;
    const render = (nowMs: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const beatsPerSec = activeBpm / 60;
      const beatPhase = (nowMs / 1000) * beatsPerSec * Math.PI * 2;
      const energyFrac = telemetry.energy / 100;
      const bounceAmp = isAnyDeckPlaying ? (2 + energyFrac * 7.5 + masterLevel * 6) : 0.8;

      // Subtle dynamic stage light beams
      const beamAlpha = isAnyDeckPlaying ? 0.08 + masterLevel * 0.16 : 0.04;
      const sweep = Math.sin(nowMs / 1400) * 65;
      const gradLeft = ctx.createLinearGradient(w * 0.2, 0, w * 0.35 + sweep, h);
      gradLeft.addColorStop(0, `rgba(245, 158, 11, ${beamAlpha})`);
      gradLeft.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = gradLeft;
      ctx.beginPath();
      ctx.moveTo(w * 0.18, 0);
      ctx.lineTo(w * 0.25, 0);
      ctx.lineTo(w * 0.45 + sweep, h);
      ctx.lineTo(w * 0.15 + sweep, h);
      ctx.closePath();
      ctx.fill();

      const gradRight = ctx.createLinearGradient(w * 0.8, 0, w * 0.65 - sweep, h);
      gradRight.addColorStop(0, `rgba(14, 165, 233, ${beamAlpha})`);
      gradRight.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = gradRight;
      ctx.beginPath();
      ctx.moveTo(w * 0.75, 0);
      ctx.lineTo(w * 0.82, 0);
      ctx.lineTo(w * 0.85 - sweep, h);
      ctx.lineTo(w * 0.55 - sweep, h);
      ctx.closePath();
      ctx.fill();

      // Floor dancers reacting to BPM & Crowd Energy
      const activeDensity = Math.max(0.32, Math.min(1, 0.25 + energyFrac * 0.85));
      dancersRef.current.forEach((d, idx) => {
        if ((idx % 10) / 10 > activeDensity) return;

        const bounce = Math.abs(Math.sin(beatPhase * 0.5 + d.phase * 0.35)) * bounceAmp;
        const sway = Math.sin(beatPhase * 0.25 + d.phase) * (isAnyDeckPlaying ? 2.5 : 0.4);
        const px = d.x * w + sway;
        const py = d.y * h - bounce;

        // Silhouette head & shoulders
        ctx.fillStyle =
          energyFrac > 0.75 && isAnyDeckPlaying
            ? 'rgba(248, 250, 252, 0.82)'
            : 'rgba(203, 213, 225, 0.65)';
        ctx.beginPath();
        ctx.arc(px, py - d.size * 1.15, d.size * 0.52, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.ellipse(px, py + d.size * 0.35, d.size * 0.95, d.size * 0.9, 0, Math.PI, Math.PI * 2);
        ctx.fill();

        // Hands up when energy is high
        if (isAnyDeckPlaying && energyFrac > 0.68 && (idx + Math.floor(nowMs / 700)) % 3 === 0) {
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.78)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(px - d.size * 0.55, py - d.size * 0.4);
          ctx.lineTo(px - d.size * 0.9, py - d.size * 2.2 - bounce * 0.35);
          ctx.moveTo(px + d.size * 0.55, py - d.size * 0.4);
          ctx.lineTo(px + d.size * 0.9, py - d.size * 2.2 - bounce * 0.35);
          ctx.stroke();
        }
      });

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [activeBpm, isAnyDeckPlaying, masterLevel, telemetry.energy]);

  const harmonicLabel: Record<CrowdTelemetry['harmonicStatus'], { text: string; tone: string }> = {
    matched: { text: 'Key Matched', tone: 'text-emerald-400' },
    compatible: { text: 'Harmonic Blend', tone: 'text-emerald-300' },
    clash: { text: 'Key Clash', tone: 'text-amber-400' },
    solo: { text: 'Single Deck', tone: 'text-slate-300' },
  };

  const bassState =
    telemetry.bassBalance >= 75
      ? { text: 'Clean', tone: 'text-emerald-400', Icon: CheckCircle2 }
      : telemetry.bassBalance >= 50
        ? { text: 'Warm', tone: 'text-amber-300', Icon: Activity }
        : { text: 'Bass Clash', tone: 'text-red-400', Icon: AlertTriangle };

  return (
    <section
      aria-label="Simulated Crowd Passthrough Stage"
      className="overflow-hidden rounded-lg border border-[#242933] bg-[#14171D]"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr]">
        {/* Left: Live Venue Visual & Animated Crowd Canvas */}
        <div className="relative min-h-[210px] overflow-hidden bg-[#0E1116]">
          <img
            src={venue.image}
            alt={`${venue.name} dancefloor view from DJ booth`}
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-55"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0D0F12] via-[#0D0F12]/55 to-[#0D0F12]/35"
          />

          <canvas
            ref={canvasRef}
            width={760}
            height={230}
            className="relative z-10 h-full w-full min-h-[210px]"
          />

          {/* Top-left venue title & acoustics */}
          <div className="absolute left-4 top-3 z-20 right-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <span className="font-display font-semibold text-white">{venue.name}</span>
                <span aria-hidden="true">·</span>
                <span>{venue.city}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {venue.capacity.toLocaleString()} cap
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-300/90">{venue.acousticSummary}</p>
            </div>

            <div className="flex items-center gap-2 text-xs font-medium text-slate-200 bg-[#0D0F12]/75 px-2.5 py-1 rounded border border-white/10">
              <Radio className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              <span>
                {passthrough.enabled ? 'Room Passthrough Active' : 'Direct Booth Monitor'}
              </span>
            </div>
          </div>

          {/* Bottom live crowd reaction ticker */}
          <div className="absolute inset-x-4 bottom-3 z-20 flex items-center justify-between gap-4">
            <div className="min-w-0">
              {telemetry.reactions.length > 0 ? (
                <p className="truncate text-xs font-medium text-slate-100">
                  <span className="font-mono text-slate-400 mr-2 tabular-nums">
                    {telemetry.reactions[0].timestamp}
                  </span>
                  {telemetry.reactions[0].message}
                </p>
              ) : (
                <p className="text-xs text-slate-300">
                  Press Play on Deck A or B to route your mix through the simulated crowd floor.
                </p>
              )}
            </div>
            <span className="font-mono text-xs font-semibold text-amber-300 tabular-nums shrink-0">
              {telemetry.floorMood}
            </span>
          </div>
        </div>

        {/* Right: Acoustic Passthrough Controls + Crowd Telemetry */}
        <div className="flex flex-col justify-between border-t lg:border-t-0 lg:border-l border-[#242933] p-4">
          {/* Venue Selector Row */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">
                Simulated Venue &amp; Crowd Passthrough
              </span>
              <button
                type="button"
                onClick={() => onUpdatePassthrough({ enabled: !passthrough.enabled })}
                className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  passthrough.enabled
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-[#2D3440] bg-[#191D25] text-slate-400 hover:text-slate-100'
                }`}
              >
                <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                {passthrough.enabled ? 'Passthrough On' : 'Bypassed'}
              </button>
            </div>

            <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-1.5">
              {VENUE_PROFILES.map((v) => {
                const selected = v.id === passthrough.venueId;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onUpdatePassthrough({ venueId: v.id })}
                    className={`rounded border px-2.5 py-1.5 text-left text-xs transition-colors ${
                      selected
                        ? 'border-amber-400/70 bg-[#1F242E] text-white font-medium'
                        : 'border-[#252B36] bg-[#101318] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="truncate">{v.name}</div>
                    <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                      {v.preferredBpmRange[0]}–{v.preferredBpmRange[1]} BPM
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Passthrough Sliders */}
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[#222730] pt-3">
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Room Acoustics</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {Math.round(passthrough.roomWetMix * 100)}%
                </span>
              </div>
              <input
                type="range"
                aria-label="Room acoustic passthrough wet mix"
                min={0}
                max={1}
                step={0.01}
                value={passthrough.roomWetMix}
                onChange={(e) => onUpdatePassthrough({ roomWetMix: Number(e.target.value) })}
                className="studio-fader w-full"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Crowd Ambience</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-slate-200 tabular-nums">
                    {Math.round(passthrough.crowdVolume * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={onTestCrowdCheer}
                    className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-400 hover:text-amber-300"
                    title="Audition crowd reaction cheer"
                  >
                    <Volume2 className="h-3 w-3" aria-hidden="true" />
                    Cheer
                  </button>
                </div>
              </div>
              <input
                type="range"
                aria-label="Simulated crowd ambience level"
                min={0}
                max={1}
                step={0.01}
                value={passthrough.crowdVolume}
                onChange={(e) => onUpdatePassthrough({ crowdVolume: Number(e.target.value) })}
                className="studio-fader w-full"
              />
            </div>
          </div>

          {/* Unboxed Crowd Telemetry Readout Row */}
          <div className="mt-3 grid grid-cols-4 gap-2 border-t border-[#222730] pt-3 text-xs">
            <div>
              <div className="text-[11px] text-slate-400">Energy</div>
              <div className="mt-0.5 flex items-center gap-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
                <Users className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                {Math.round(telemetry.energy)}%
              </div>
            </div>

            <div>
              <div className="text-[11px] text-slate-400">Groove Lock</div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100 tabular-nums">
                {Math.round(telemetry.grooveLock)}%
              </div>
            </div>

            <div>
              <div className="text-[11px] text-slate-400">Low-End</div>
              <div className={`mt-0.5 flex items-center gap-1 text-xs font-semibold ${bassState.tone}`}>
                <bassState.Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{bassState.text}</span>
              </div>
            </div>

            <div>
              <div className="text-[11px] text-slate-400">Harmonic</div>
              <div className={`mt-0.5 flex items-center gap-1 text-xs font-semibold ${harmonicLabel[telemetry.harmonicStatus].tone}`}>
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{harmonicLabel[telemetry.harmonicStatus].text}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
