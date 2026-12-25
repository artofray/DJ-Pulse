// Audio-thread code for the jam. Loaded from a Blob so it needs no separate file or bundler setup.
const SOURCE = `
// Guest: sends 20 ms blocks of the instrument, stamped with their position in the song.
registerProcessor('jam-capture', class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.start = null;
    this.run = 0;
    this.buf = new Float32Array(960);
    this.n = 0;
    this.port.onmessage = ({ data }) => { this.start = data.start; this.run = data.run; this.n = 0; };
  }
  process([input]) {
    const len = 128;
    for (let i = 0; i < len; i++) {
      let v = 0;
      for (const ch of input) v += ch[i] / input.length;
      this.buf[this.n++] = v;
      if (this.n === this.buf.length) {
        const index = this.start === null ? null : currentFrame + i + 1 - this.buf.length - this.start;
        this.port.postMessage({ run: this.run, index, samples: this.buf.slice() });
        this.n = 0;
      }
    }
    return true;
  }
});

// Host: plays each block at its song position. NaN marks "nothing arrived for this sample".
registerProcessor('jam-player', class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ring = new Float32Array(sampleRate * 10).fill(NaN);
    this.start = null;
    this.missed = 0;
    this.newest = 0;
    this.sinceStats = 0;
    this.port.onmessage = ({ data }) => {
      if (data.reset) { this.ring.fill(NaN); this.start = null; this.missed = 0; this.newest = 0; }
      else if (data.start !== undefined) this.start = data.start;
      else {
        const played = this.start === null ? 0 : currentFrame - this.start;
        for (let i = 0; i < data.samples.length; i++) {
          const p = data.index + i;
          if (p >= played && p >= 0 && p < played + this.ring.length) this.ring[p % this.ring.length] = data.samples[i];
        }
        this.newest = Math.max(this.newest, data.index + data.samples.length);
      }
    };
  }
  process(_inputs, [output]) {
    if (this.start === null) return true;
    const out = output[0];
    const pos = currentFrame - this.start;
    for (let i = 0; i < out.length; i++) {
      const p = pos + i;
      if (p < 0) continue;
      const v = this.ring[p % this.ring.length];
      if (Number.isNaN(v)) this.missed++; else out[i] = v;
      this.ring[p % this.ring.length] = NaN;
    }
    for (let c = 1; c < output.length; c++) output[c].set(out);
    if ((this.sinceStats += out.length) >= sampleRate / 2) {
      this.sinceStats = 0;
      this.port.postMessage({ missedMs: (this.missed / sampleRate) * 1000, spareMs: ((this.newest - pos) / sampleRate) * 1000 });
    }
    return true;
  }
});
`;

const loaded = new WeakMap<AudioContext, Promise<void>>();

export function loadJamWorklets(ctx: AudioContext): Promise<void> {
  let p = loaded.get(ctx);
  if (!p) {
    const url = URL.createObjectURL(new Blob([SOURCE], { type: 'text/javascript' }));
    p = ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url));
    loaded.set(ctx, p);
  }
  return p;
}
