import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Square, Upload } from 'lucide-react';
import { detectBpm, nextBarTime } from '../stems/timing';
import { computePeaks, toMono } from '../stems/waveform';

type StemState = 'off' | 'on' | 'queued-on' | 'queued-off';

interface Stem {
  id: string;
  name: string;
  buffer: AudioBuffer;
  peaks: Float32Array;
  color: string;
  state: StemState;
  switchAt: number | null; // AudioContext time the queued change lands
  switchBar: number | null; // 1-based bar number the queued change lands on
}

const COLORS = ['#22d3ee', '#f472b6', '#f59e0b', '#34d399', '#a78bfa', '#f87171', '#60a5fa', '#facc15'];
const PEAK_BUCKETS = 1200;
const RAMP = 0.005; // seconds; avoids clicks when a stem switches
const DRUMS = /drum|beat|perc|kick/i;

export function StemStackView() {
  const ctxRef = useRef<AudioContext | null>(null);
  const nodesRef = useRef(new Map<string, { source: AudioBufferSourceNode; gain: GainNode }>());
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const startedAtRef = useRef<number | null>(null);

  const [stems, setStems] = useState<Stem[]>([]);
  const [bpm, setBpm] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0); // seconds into the song

  const getCtx = () => (ctxRef.current ??= new AudioContext());
  const duration = stems.reduce((d, s) => Math.max(d, s.buffer.duration), 0);
  const barLen = bpm ? (60 / bpm) * 4 : null;

  const loadFiles = useCallback(async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith('audio/') || /\.(wav|mp3|ogg|flac|m4a|aac)$/i.test(f.name));
    if (!list.length) return;
    setLoading(true);
    setError(null);
    try {
      const ctx = getCtx();
      const decoded = await Promise.all(
        list.map(async (f) => ({ name: f.name.replace(/\.[^.]+$/, ''), buffer: await ctx.decodeAudioData(await f.arrayBuffer()) })),
      );
      setStems((prev) => {
        const next = [
          ...prev,
          ...decoded.map((d, i) => ({
            id: `${Date.now()}-${i}-${d.name}`,
            name: d.name,
            buffer: d.buffer,
            peaks: computePeaks(toMono(d.buffer), PEAK_BUCKETS),
            color: COLORS[(prev.length + i) % COLORS.length],
            state: 'off' as StemState,
            switchAt: null,
            switchBar: null,
          })),
        ];
        return next;
      });
    } catch (e) {
      setError(`Could not read that file: ${(e as Error).message}`);
    } finally {
      setLoading(false);
    }
  }, []);

  // Detect tempo from the drums stem if there is one, else the first stem.
  const bpmSource = stems.find((s) => DRUMS.test(s.name)) ?? stems[0];
  useEffect(() => {
    if (bpmSource) setBpm(detectBpm(toMono(bpmSource.buffer), bpmSource.buffer.sampleRate));
  }, [bpmSource?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const stop = useCallback(() => {
    nodesRef.current.forEach(({ source }) => {
      try {
        source.stop();
      } catch {
        /* already stopped */
      }
    });
    nodesRef.current.clear();
    startedAtRef.current = null;
    setPlaying(false);
    setPosition(0);
    setStems((prev) => prev.map((s) => ({ ...s, state: 'off', switchAt: null, switchBar: null })));
  }, []);

  const play = () => {
    if (!stems.length) return;
    const ctx = getCtx();
    void ctx.resume();
    const t0 = ctx.currentTime + 0.1; // small lead so every stem starts on the same sample
    // Start with the beat: drums on, everything else off. With no drums stem, start the first one.
    const firstOn = stems.find((s) => DRUMS.test(s.name))?.id ?? stems[0].id;
    for (const s of stems) {
      const source = ctx.createBufferSource();
      source.buffer = s.buffer;
      const gain = ctx.createGain();
      gain.gain.value = s.id === firstOn ? 1 : 0;
      source.connect(gain).connect(ctx.destination);
      source.start(t0);
      nodesRef.current.set(s.id, { source, gain });
    }
    startedAtRef.current = t0;
    setStems((prev) => prev.map((s) => ({ ...s, state: s.id === firstOn ? 'on' : 'off', switchAt: null, switchBar: null })));
    setPlaying(true);
  };

  const toggle = (id: string) => {
    const ctx = ctxRef.current;
    const t0 = startedAtRef.current;
    const node = nodesRef.current.get(id);
    const stem = stems.find((s) => s.id === id);
    if (!ctx || t0 === null || !node || !stem || !bpm || !barLen) return;
    const g = node.gain.gain;
    let change: Partial<Stem>;
    if (stem.state === 'queued-on' || stem.state === 'queued-off') {
      // Tapping a queued stem cancels the queued change.
      const wasOn = stem.state === 'queued-off';
      g.cancelScheduledValues(ctx.currentTime);
      g.setValueAtTime(wasOn ? 1 : 0, ctx.currentTime);
      change = { state: wasOn ? 'on' : 'off', switchAt: null, switchBar: null };
    } else {
      const at = nextBarTime(ctx.currentTime + 0.02, t0, bpm);
      const target = stem.state === 'off' ? 1 : 0;
      g.setValueAtTime(1 - target, at);
      g.linearRampToValueAtTime(target, at + RAMP);
      change = {
        state: stem.state === 'off' ? 'queued-on' : 'queued-off',
        switchAt: at,
        switchBar: Math.round((at - t0) / barLen) + 1,
      };
    }
    setStems((prev) => prev.map((s) => (s.id === id ? { ...s, ...change } : s)));
  };

  // Animation loop: move the playhead and settle queued changes once their bar arrives.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const ctx = ctxRef.current;
      const t0 = startedAtRef.current;
      if (ctx && t0 !== null) {
        const pos = Math.max(0, ctx.currentTime - t0);
        if (pos >= duration) {
          stop();
          return;
        }
        setPosition(pos);
        setStems((prev) =>
          prev.some((s) => s.switchAt !== null && ctx.currentTime >= s.switchAt)
            ? prev.map((s) =>
                s.switchAt !== null && ctx.currentTime >= s.switchAt
                  ? { ...s, state: s.state === 'queued-on' ? 'on' : 'off', switchAt: null, switchBar: null }
                  : s,
              )
            : prev,
        );
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, duration, stop]);

  // Stop audio when leaving the page.
  useEffect(
    () => () =>
      nodesRef.current.forEach(({ source }) => {
        try {
          source.stop();
        } catch {
          /* already stopped */
        }
      }),
    [],
  );

  // Draw the overview waveform: full mix in grey, live stems in colour, bar grid and playhead.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = (canvas.width = canvas.clientWidth * devicePixelRatio);
    const h = (canvas.height = canvas.clientHeight * devicePixelRatio);
    const c = canvas.getContext('2d')!;
    c.clearRect(0, 0, w, h);
    if (!stems.length) return;
    const colW = w / PEAK_BUCKETS;
    for (let b = 0; b < PEAK_BUCKETS; b++) {
      const all = Math.min(1, stems.reduce((sum, s) => sum + s.peaks[b] * (s.buffer.duration / duration), 0));
      c.fillStyle = '#2F3640';
      c.fillRect(b * colW, h / 2 - (all * h) / 2, Math.max(1, colW - 0.5), all * h);
      let y = h / 2;
      for (const s of stems) {
        if (s.state !== 'on' && s.state !== 'queued-off') continue;
        const ph = (s.peaks[b] * h) / 2;
        c.fillStyle = s.color;
        c.fillRect(b * colW, y - ph / 2, Math.max(1, colW - 0.5), ph);
      }
    }
    if (barLen) {
      for (let bar = 0; bar * barLen < duration; bar++) {
        c.fillStyle = bar % 8 === 0 ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.07)';
        c.fillRect((bar * barLen * w) / duration, 0, 1, h);
      }
    }
    c.fillStyle = '#fbbf24';
    c.fillRect((position / duration) * w, 0, 2 * devicePixelRatio, h);
  }, [stems, position, duration, barLen]);

  const bar = barLen ? Math.floor(position / barLen) + 1 : null;
  const beat = barLen && bpm ? Math.floor((position % barLen) / (60 / bpm)) + 1 : null;

  return (
    <div
      className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void loadFiles(e.dataTransfer.files);
      }}
    >
      <section className="rounded-xl border border-[#242933] bg-[#12151A] p-4">
        <canvas ref={canvasRef} data-testid="stem-waveform" className="h-28 w-full rounded-md bg-[#0D0F12]" />
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={playing ? stop : play}
            disabled={!stems.length || !bpm}
            className="inline-flex items-center gap-2 rounded-md bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
          >
            {playing ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {playing ? 'Stop' : 'Play'}
          </button>
          <label className="flex items-center gap-2 text-sm text-slate-300">
            BPM
            <input
              type="number"
              step="0.01"
              value={bpm ?? ''}
              disabled={playing}
              onChange={(e) => setBpm(e.target.value ? Number(e.target.value) : null)}
              aria-label="BPM"
              className="w-24 rounded-md border border-[#2F3640] bg-[#0D0F12] px-2 py-1 font-mono text-slate-100"
            />
          </label>
          <button type="button" disabled={!bpm || playing} onClick={() => bpm && setBpm(bpm / 2)} className="rounded-md border border-[#2F3640] px-2 py-1 text-xs text-slate-300 disabled:opacity-40">
            ÷2
          </button>
          <button type="button" disabled={!bpm || playing} onClick={() => bpm && setBpm(bpm * 2)} className="rounded-md border border-[#2F3640] px-2 py-1 text-xs text-slate-300 disabled:opacity-40">
            ×2
          </button>
          <span data-testid="bar-beat" className="font-mono text-sm text-slate-400">
            {bar ? `Bar ${bar} · Beat ${beat}` : '—'}
          </span>
          <label className="ml-auto inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#2F3640] px-3 py-2 text-sm text-slate-200 hover:border-slate-500">
            <Upload className="h-4 w-4" />
            {loading ? 'Loading…' : 'Add stems'}
            <input type="file" accept="audio/*" multiple className="hidden" onChange={(e) => e.target.files && loadFiles(e.target.files)} />
          </label>
        </div>
        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
      </section>

      {!stems.length ? (
        <p className="rounded-xl border border-dashed border-[#2F3640] p-10 text-center text-sm text-slate-400">
          Drop your Suno or BandLab stems here (one song, same length). The drums stem is used to detect BPM and starts first.
        </p>
      ) : (
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {stems.map((s) => {
            const live = s.state === 'on' || s.state === 'queued-off';
            const queued = s.state === 'queued-on' || s.state === 'queued-off';
            return (
              <button
                key={s.id}
                type="button"
                data-testid="stem"
                data-state={s.state}
                disabled={!playing}
                onClick={() => toggle(s.id)}
                style={{ borderColor: live ? s.color : undefined, boxShadow: live ? `0 0 16px ${s.color}40` : undefined }}
                className={`rounded-xl border-2 border-[#242933] bg-[#12151A] p-4 text-left transition disabled:cursor-not-allowed ${queued ? 'animate-pulse' : ''}`}
              >
                <div className="font-medium text-slate-100">{s.name}</div>
                <div className="mt-1 font-mono text-xs" style={{ color: live ? s.color : '#64748b' }}>
                  {s.state === 'on' && 'LIVE'}
                  {s.state === 'off' && 'OFF'}
                  {s.state === 'queued-on' && `IN at bar ${s.switchBar}`}
                  {s.state === 'queued-off' && `OUT at bar ${s.switchBar}`}
                </div>
              </button>
            );
          })}
        </section>
      )}
    </div>
  );
}
