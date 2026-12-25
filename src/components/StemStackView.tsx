import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Square, Upload } from 'lucide-react';
import { detectBpm, nextBarTime } from '../stems/timing';
import { computePeaks, toMono } from '../stems/waveform';
import { JamMessage, packAudio, SAMPLE_RATE, unpackAudio } from '../jam/protocol';
import { loadJamWorklets } from '../jam/worklets';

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
const JAM_BUFFER = 0.3; // seconds of the player's audio in hand before the DJ's copy starts
const JAM_LEAD = 0.75; // the player hears the song ahead of the DJ, so changes must land far enough out to reach them
const GUEST_ROOM = new URLSearchParams(window.location.search).get('jam');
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

  // Jam: the DJ hosts, the remote player joins as guest through ?jam=CODE.
  const isGuest = GUEST_ROOM !== null;
  const [room, setRoom] = useState<string | null>(GUEST_ROOM);
  const [peer, setPeer] = useState(false);
  const [guestReady, setGuestReady] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);
  const [hostStems, setHostStems] = useState<string[] | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [plugged, setPlugged] = useState(false);
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([]);
  const [inputId, setInputId] = useState('');
  const [level, setLevel] = useState(0);
  const [nudge, setNudge] = useState(0); // ms
  const [liveFor, setLiveFor] = useState<{ id: string; bar: number } | null>(null);
  const [liveVolume, setLiveVolume] = useState(1);
  const [stats, setStats] = useState<{ missedMs: number; spareMs: number } | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const runRef = useRef(0);
  const nudgeRef = useRef(0);
  const pendingFirstRef = useRef<string | null>(null);
  const captureRef = useRef<{ node: AudioWorkletNode; source: MediaStreamAudioSourceNode; stream: MediaStream } | null>(null);
  const playerRef = useRef<{ node: AudioWorkletNode; gate: GainNode; volume: GainNode } | null>(null);

  const send = (msg: JamMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) wsRef.current.send(JSON.stringify(msg));
  };

  const getCtx = () => (ctxRef.current ??= new AudioContext({ sampleRate: SAMPLE_RATE }));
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
    if (bpmSource && !isGuest) setBpm(detectBpm(toMono(bpmSource.buffer), bpmSource.buffer.sampleRate));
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
    pendingFirstRef.current = null;
    captureRef.current?.node.port.postMessage({ start: null, run: 0 });
    playerRef.current?.node.port.postMessage({ reset: true });
    const gate = playerRef.current?.gate.gain;
    if (gate && ctxRef.current) {
      gate.cancelScheduledValues(ctxRef.current.currentTime);
      gate.setValueAtTime(0, ctxRef.current.currentTime);
    }
    setWaiting(false);
    setLiveFor(null);
    setPlaying(false);
    setPosition(0);
    setStems((prev) => prev.map((s) => ({ ...s, state: 'off', switchAt: null, switchBar: null })));
  }, []);

  const startAll = (firstOn: string, lead = 0.1) => {
    const ctx = getCtx();
    void ctx.resume();
    // Small lead so every stem starts together, on a whole sample so jam audio lines up exactly.
    const t0 = Math.round((ctx.currentTime + lead) * ctx.sampleRate) / ctx.sampleRate;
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
    return Math.round(t0 * ctx.sampleRate);
  };

  const play = () => {
    if (!stems.length) return;
    // Start with the beat: drums on, everything else off. With no drums stem, start the first one.
    const first = stems.find((s) => DRUMS.test(s.name)) ?? stems[0];
    if (!peer || !guestReady) {
      startAll(first.id);
      return;
    }
    // Jam: the player starts first; our copy starts once enough of their audio is in hand.
    void getCtx().resume();
    playerRef.current?.node.port.postMessage({ reset: true });
    runRef.current++;
    pendingFirstRef.current = first.id;
    setStats(null);
    setWaiting(true);
    send({ type: 'start', run: runRef.current, first: first.name });
  };

  const scheduleStem = (id: string, on: boolean, at: number, switchBar: number) => {
    const g = nodesRef.current.get(id)?.gain.gain;
    if (!g) return;
    g.setValueAtTime(on ? 0 : 1, at);
    g.linearRampToValueAtTime(on ? 1 : 0, at + RAMP);
    setStems((prev) => prev.map((s) => (s.id === id ? { ...s, state: on ? 'queued-on' : 'queued-off', switchAt: at, switchBar } : s)));
  };

  /** The next bar line that both sides can still make. */
  const nextChange = () => {
    const ctx = ctxRef.current;
    const t0 = startedAtRef.current;
    if (!ctx || t0 === null || !bpm || !barLen) return null;
    const at = nextBarTime(ctx.currentTime + (peer ? JAM_LEAD : 0.02), t0, bpm);
    return { at, bar: Math.round((at - t0) / barLen) + 1 };
  };

  const setStemOn = (stem: Stem, on: boolean, when: { at: number; bar: number }) => {
    scheduleStem(stem.id, on, when.at, when.bar);
    send({ type: 'stem', name: stem.name, on, bar: when.bar });
  };

  const toggle = (id: string) => {
    const ctx = ctxRef.current;
    const node = nodesRef.current.get(id);
    const stem = stems.find((s) => s.id === id);
    const when = nextChange();
    if (!ctx || !node || !stem || !when) return;
    if (stem.state === 'queued-on' || stem.state === 'queued-off') {
      if (peer) return; // the player may already have reached that bar
      // Tapping a queued stem cancels the queued change.
      const wasOn = stem.state === 'queued-off';
      const g = node.gain.gain;
      g.cancelScheduledValues(ctx.currentTime);
      g.setValueAtTime(wasOn ? 1 : 0, ctx.currentTime);
      setStems((prev) => prev.map((s) => (s.id === id ? { ...s, state: wasOn ? 'on' : 'off', switchAt: null, switchBar: null } : s)));
      return;
    }
    setStemOn(stem, stem.state === 'off', when);
  };

  /** Swap a stem for the live player, or back again, on one bar line. */
  const swap = (stem: Stem) => {
    const gate = playerRef.current?.gate.gain;
    const when = nextChange();
    if (!gate || !when) return;
    const goLive = liveFor?.id !== stem.id;
    gate.setValueAtTime(goLive ? 0 : 1, when.at);
    gate.linearRampToValueAtTime(goLive ? 1 : 0, when.at + RAMP);
    if (!goLive || stem.state === 'on') setStemOn(stem, !goLive, when);
    setLiveFor(goLive ? { id: stem.id, bar: when.bar } : null);
  };

  const onJamAudio = (data: ArrayBuffer) => {
    const packet = unpackAudio(data);
    if (packet.run !== runRef.current || !playerRef.current) return;
    playerRef.current.node.port.postMessage({ index: packet.index, samples: packet.samples });
    const first = pendingFirstRef.current;
    if (first && packet.index + packet.samples.length >= JAM_BUFFER * SAMPLE_RATE) {
      pendingFirstRef.current = null;
      setWaiting(false);
      playerRef.current.node.port.postMessage({ start: startAll(first, 0.05) });
    }
  };

  const onJamMessage = (msg: JamMessage) => {
    if (msg.type === 'peer') {
      setPeer(msg.present);
      setGuestReady(false);
      if (msg.present) return;
      const ctx = ctxRef.current;
      if (isGuest || pendingFirstRef.current) stop();
      else if (liveFor && ctx && playerRef.current) {
        // The player dropped out while live: bring the recorded stem straight back.
        const gate = playerRef.current.gate.gain;
        gate.cancelScheduledValues(ctx.currentTime);
        gate.setValueAtTime(0, ctx.currentTime);
        const g = nodesRef.current.get(liveFor.id)?.gain.gain;
        g?.cancelScheduledValues(ctx.currentTime);
        g?.setValueAtTime(1, ctx.currentTime);
        setStems((prev) => prev.map((s) => (s.id === liveFor.id ? { ...s, state: 'on', switchAt: null, switchBar: null } : s)));
        setLiveFor(null);
      }
    } else if (msg.type === 'full') setError('That jam room already has two people in it.');
    else if (msg.type === 'ready' && !isGuest) {
      setGuestReady(msg.ready);
      setMissing(msg.missing);
    } else if (!isGuest) return;
    else if (msg.type === 'song') {
      setHostStems(msg.stems);
      setBpm(msg.bpm);
    } else if (msg.type === 'stop') stop();
    else if (msg.type === 'start') {
      const first = stems.find((s) => s.name === msg.first);
      if (!first) return;
      stop();
      captureRef.current?.node.port.postMessage({ start: startAll(first.id), run: msg.run });
    } else if (msg.type === 'stem') {
      const stem = stems.find((s) => s.name === msg.name);
      const ctx = ctxRef.current;
      const t0 = startedAtRef.current;
      if (stem && ctx && t0 !== null && barLen) scheduleStem(stem.id, msg.on, Math.max(ctx.currentTime, t0 + (msg.bar - 1) * barLen), msg.bar);
    }
  };
  const handlersRef = useRef({ onJamMessage, onJamAudio });
  handlersRef.current = { onJamMessage, onJamAudio };

  useEffect(() => {
    if (!room) return;
    const ws = new WebSocket(`${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/jam?room=${room}`);
    ws.binaryType = 'arraybuffer';
    ws.onmessage = (e) => {
      if (typeof e.data === 'string') handlersRef.current.onJamMessage(JSON.parse(e.data) as JamMessage);
      else handlersRef.current.onJamAudio(e.data as ArrayBuffer);
    };
    ws.onclose = () => {
      if (wsRef.current !== ws) return;
      handlersRef.current.onJamMessage({ type: 'peer', present: false });
      setError((prev) => prev ?? 'Jam connection closed. Reload the page to rejoin.');
    };
    wsRef.current = ws;
    return () => {
      wsRef.current = null;
      ws.close();
    };
  }, [room]);

  // Host tells the player which stems and tempo to match; the player reports back when set.
  const names = stems.map((s) => s.name).join('\n');
  useEffect(() => {
    if (peer && !isGuest) send({ type: 'song', stems: names ? names.split('\n') : [], bpm });
  }, [peer, names, bpm]); // eslint-disable-line react-hooks/exhaustive-deps
  const guestMissing = hostStems?.filter((n) => !stems.some((s) => s.name === n)) ?? [];
  const guestMissingKey = guestMissing.join('\n');
  useEffect(() => {
    if (peer && isGuest) send({ type: 'ready', ready: plugged && !!hostStems?.length && !guestMissing.length, missing: guestMissing });
  }, [peer, plugged, hostStems, guestMissingKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const invite = async () => {
    try {
      const ctx = getCtx();
      void ctx.resume();
      await loadJamWorklets(ctx);
      const node = new AudioWorkletNode(ctx, 'jam-player', { numberOfInputs: 0, outputChannelCount: [2] });
      const gate = ctx.createGain();
      gate.gain.value = 0;
      const volume = ctx.createGain();
      node.connect(gate).connect(volume).connect(ctx.destination);
      node.port.onmessage = (e) => setStats(e.data);
      playerRef.current = { node, gate, volume };
      const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      setRoom(Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => letters[b % letters.length]).join(''));
    } catch (e) {
      setError(`Could not open a jam room: ${(e as Error).message}`);
    }
  };

  const plugIn = async (deviceId: string) => {
    try {
      const ctx = getCtx();
      void ctx.resume();
      await loadJamWorklets(ctx);
      // Voice-call processing would mangle an instrument, so all of it is off.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { ...(deviceId ? { deviceId: { exact: deviceId } } : {}), echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      captureRef.current?.stream.getTracks().forEach((t) => t.stop());
      captureRef.current?.source.disconnect();
      const track = stream.getAudioTracks()[0];
      const settings = track.getSettings() as MediaTrackSettings & { latency?: number };
      const source = ctx.createMediaStreamSource(stream);
      const node = captureRef.current?.node ?? new AudioWorkletNode(ctx, 'jam-capture', { numberOfOutputs: 0 });
      source.connect(node);
      node.port.onmessage = ({ data }) => {
        let peak = 0;
        for (const v of data.samples as Float32Array) peak = Math.max(peak, Math.abs(v));
        setLevel(peak);
        if (data.index === null || wsRef.current?.readyState !== WebSocket.OPEN) return;
        // What we capture now was played to what was heard a moment ago; shift it back by that delay.
        const delay = (ctx.outputLatency || 0) + (settings.latency ?? 0) + nudgeRef.current / 1000;
        wsRef.current.send(packAudio(data.run, data.index - Math.round(delay * SAMPLE_RATE), data.samples));
      };
      captureRef.current = { node, source, stream };
      setInputId(settings.deviceId ?? deviceId);
      setInputs((await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput'));
      setPlugged(true);
      setError(null);
    } catch (e) {
      setError(`Could not open that input: ${(e as Error).message}`);
    }
  };

  useEffect(() => () => captureRef.current?.stream.getTracks().forEach((t) => t.stop()), []);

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
            onClick={() => {
              if (!playing && !waiting) return play();
              send({ type: 'stop' });
              stop();
            }}
            disabled={isGuest || !stems.length || !bpm}
            className="inline-flex items-center gap-2 rounded-md bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
          >
            {playing || waiting ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {waiting ? 'Starting…' : playing ? 'Stop' : 'Play'}
          </button>
          <label className="flex items-center gap-2 text-sm text-slate-300">
            BPM
            <input
              type="number"
              step="0.01"
              value={bpm ?? ''}
              disabled={playing || waiting || isGuest}
              onChange={(e) => setBpm(e.target.value ? Number(e.target.value) : null)}
              aria-label="BPM"
              className="w-24 rounded-md border border-[#2F3640] bg-[#0D0F12] px-2 py-1 font-mono text-slate-100"
            />
          </label>
          <button type="button" disabled={!bpm || playing || waiting || isGuest} onClick={() => bpm && setBpm(bpm / 2)} className="rounded-md border border-[#2F3640] px-2 py-1 text-xs text-slate-300 disabled:opacity-40">
            ÷2
          </button>
          <button type="button" disabled={!bpm || playing || waiting || isGuest} onClick={() => bpm && setBpm(bpm * 2)} className="rounded-md border border-[#2F3640] px-2 py-1 text-xs text-slate-300 disabled:opacity-40">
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

      <section data-testid="jam" className="flex flex-wrap items-center gap-4 rounded-xl border border-[#242933] bg-[#12151A] p-4 text-sm text-slate-300">
        {!isGuest && !room && (
          <button type="button" onClick={() => void invite()} disabled={playing} className="rounded-md border border-[#2F3640] px-3 py-2 text-slate-200 hover:border-slate-500 disabled:opacity-40">
            Invite a player
          </button>
        )}
        {!isGuest && room && (
          <>
            <label className="flex items-center gap-2">
              Player link
              <input readOnly data-testid="jam-link" value={`${window.location.origin}/?jam=${room}`} onFocus={(e) => e.target.select()} className="w-72 rounded-md border border-[#2F3640] bg-[#0D0F12] px-2 py-1 font-mono text-xs text-slate-100" />
            </label>
            <span data-testid="jam-status">
              {!peer ? 'Waiting for player to join' : guestReady ? 'Player ready' : missing.length ? `Player needs: ${missing.join(', ')}` : 'Player joined, not plugged in yet'}
            </span>
            <label className="flex items-center gap-2">
              Player level
              <input
                type="range"
                min="0"
                max="4"
                step="0.05"
                value={liveVolume}
                onChange={(e) => {
                  setLiveVolume(Number(e.target.value));
                  if (playerRef.current) playerRef.current.volume.gain.value = Number(e.target.value);
                }}
              />
            </label>
            {playing && stats && (
              <span data-testid="jam-stats" className="font-mono text-xs text-slate-400">
                buffer {Math.round(stats.spareMs)} ms · dropped {Math.round(stats.missedMs)} ms
              </span>
            )}
          </>
        )}
        {isGuest && (
          <>
            <button type="button" onClick={() => void plugIn(inputId)} disabled={plugged} className="rounded-md bg-amber-500 px-3 py-2 font-semibold text-slate-950 disabled:opacity-40">
              {plugged ? 'Plugged in' : 'Plug in'}
            </button>
            {inputs.length > 0 && (
              <select aria-label="Input" value={inputId} disabled={playing} onChange={(e) => void plugIn(e.target.value)} className="rounded-md border border-[#2F3640] bg-[#0D0F12] px-2 py-1">
                {inputs.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>{d.label || 'Audio input'}</option>
                ))}
              </select>
            )}
            <meter aria-label="Input level" min={0} max={1} high={0.95} value={level} className="w-32" />
            <label className="flex items-center gap-2">
              Timing {nudge} ms
              <input
                type="range"
                min="-100"
                max="100"
                value={nudge}
                onChange={(e) => {
                  setNudge(Number(e.target.value));
                  nudgeRef.current = Number(e.target.value);
                }}
              />
            </label>
            <span data-testid="jam-status">
              {!peer ? 'Waiting for the DJ' : !hostStems?.length ? 'The DJ has no stems loaded yet' : guestMissing.length ? `Add these stems: ${guestMissing.join(', ')}` : plugged ? 'Ready. Use wired headphones.' : 'Plug in to get ready'}
            </span>
          </>
        )}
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
            const isLive = liveFor?.id === s.id;
            const liveSoon = isLive && (bar ?? 0) < liveFor.bar;
            return (
              <div key={s.id} className="flex flex-col gap-2">
              <button
                type="button"
                data-testid="stem"
                data-state={s.state}
                disabled={!playing || isGuest || isLive}
                onClick={() => toggle(s.id)}
                style={{ borderColor: live ? s.color : undefined, boxShadow: live ? `0 0 16px ${s.color}40` : undefined }}
                className={`rounded-xl border-2 border-[#242933] bg-[#12151A] p-4 text-left transition disabled:cursor-not-allowed ${queued ? 'animate-pulse' : ''}`}
              >
                <div className="font-medium text-slate-100">{s.name}</div>
                <div className="mt-1 font-mono text-xs" style={{ color: live ? s.color : '#64748b' }}>
                  {s.state === 'on' && 'LIVE'}
                  {s.state === 'off' && (isLive ? (liveSoon ? `PLAYER IN at bar ${liveFor.bar}` : 'PLAYER LIVE') : 'OFF')}
                  {s.state === 'queued-on' && `IN at bar ${s.switchBar}`}
                  {s.state === 'queued-off' && `OUT at bar ${s.switchBar}`}
                </div>
              </button>
              {!isGuest && peer && guestReady && (
                <button
                  type="button"
                  disabled={!playing || queued || liveSoon || (liveFor !== null && !isLive)}
                  onClick={() => swap(s)}
                  className="rounded-md border border-[#2F3640] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-amber-400 disabled:opacity-40"
                >
                  {isLive ? `Swap ${s.name} back` : `Swap ${s.name} → player`}
                </button>
              )}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
