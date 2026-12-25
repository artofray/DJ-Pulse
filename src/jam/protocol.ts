// Wire format shared by the DJ (host) and the remote player (guest). Pure, so it can be tested in Node.

export const SAMPLE_RATE = 48000;

export type JamMessage =
  | { type: 'peer'; present: boolean } // sent by the server
  | { type: 'full' } // sent by the server
  | { type: 'song'; stems: string[]; bpm: number | null }
  | { type: 'ready'; ready: boolean; missing: string[] }
  | { type: 'start'; run: number; first: string }
  | { type: 'stop' }
  | { type: 'stem'; name: string; on: boolean; bar: number };

/** `index` is the song position of the first sample, so the host can place audio exactly however late it arrives. */
export function packAudio(run: number, index: number, samples: Float32Array): ArrayBuffer {
  const out = new ArrayBuffer(8 + samples.length * 2);
  const view = new DataView(out);
  view.setUint32(0, run, true);
  view.setInt32(4, index, true);
  for (let i = 0; i < samples.length; i++) {
    view.setInt16(8 + i * 2, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), true);
  }
  return out;
}

export function unpackAudio(data: ArrayBuffer): { run: number; index: number; samples: Float32Array } {
  const view = new DataView(data);
  const samples = new Float32Array((data.byteLength - 8) / 2);
  for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(8 + i * 2, true) / 32767;
  return { run: view.getUint32(0, true), index: view.getInt32(4, true), samples };
}
