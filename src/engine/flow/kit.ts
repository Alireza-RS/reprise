// The recordings the beats are played with: drums, a bass and an electric
// piano. They travel as one small file (scripts/sounds.py makes it, and
// borrowed/drums says where each of them comes from).
//
// To play a recorded note higher or lower it is simply run faster or slower,
// as a record is, and as the samplers did that rap was first made with. For
// that a value is needed between two that were stored. It is found from the
// sixteen around it, each weighed by how much of a wave through it is still
// left there, which is what gives back the smooth curve that was recorded.

export const SOUNDS = [
  'kick',
  'snare',
  'ghost',
  'hat',
  'hat2',
  'open',
  'clap',
  'tambourine',

  'kick808',
  'snare808',
  'clap808',
  'hat808',
  'open808',
  'bell808',
  'rim808',
  'bass',
  'rhodes3',
  'rhodes4',
] as const;
export type SoundName = (typeof SOUNDS)[number];

export interface Sound {
  rate: number;
  samples: Float32Array;
}
export type Kit = Readonly<Record<SoundName, Sound>>;

/** A value that was stored in eight bits: small ones finely, large ones coarsely, as the ear hears them. */
const unpressed = (byte: number): number =>
  (Math.sign(byte) * (256 ** (Math.abs(byte) / 127) - 1)) / 255;

/** Reads the file of all sounds: a list of what there is, and then one after the other. */
export function readKit(bytes: Uint8Array): Kit {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const listed = view.getUint32(0, true);
  const list = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + listed))) as [
    SoundName,
    number,
    8 | 16,
    number,
  ][];
  const kit: Partial<Record<SoundName, Sound>> = {};
  let at = 4 + listed;
  for (const [name, rate, bits, length] of list) {
    const samples = Float32Array.from({ length }, (_, i) =>
      bits === 8 ? unpressed(view.getInt8(at + i)) : view.getInt16(at + 2 * i, true) / 32767,
    );
    at += (length * bits) / 8;
    kit[name] = { rate, samples };
  }
  return kit as Kit;
}

/** So many stored values on either side of a new one are looked at. */
const REACH = 8;
/** Between two stored values there are so many places a new one can lie at. */
const FINE = 256;
/** How much a stored value counts, by how far away it is. */
const WEIGHTS = Float32Array.from({ length: 2 * REACH * FINE + 1 }, (_, i) => {
  const x = i / FINE - REACH;
  if (x === 0) return 1;
  const wave = Math.sin(Math.PI * x) / (Math.PI * x);
  return wave * Math.cos((Math.PI * x) / (2 * REACH)) ** 2;
});

/**
 * A sound as it comes out at another number of samples a second, and played so
 * much faster or slower. `speed` may change while it sounds: then the note slides.
 */
export function played(
  { rate, samples }: Sound,
  to: number,
  speed: number | ((seconds: number) => number) = 1,
  /** It is not needed for longer than this. */
  seconds = Infinity,
): Float32Array {
  const slides = typeof speed === 'function';
  const slowest = slides ? Math.min(speed(0), speed(Infinity)) : speed;
  const most = Math.ceil(((samples.length / rate) * to) / slowest);
  const out = new Float32Array(Math.min(most, Math.ceil(seconds * to)));
  let at = 0;
  for (let i = 0; i < out.length; i += 1) {
    const near = Math.floor(at);
    if (near >= samples.length) return out.subarray(0, i);
    const between = Math.round((at - near) * FINE);
    let sum = 0;
    const from = Math.max(0, near - REACH + 1);
    const end = Math.min(samples.length - 1, near + REACH);
    for (let k = from; k <= end; k += 1)
      sum += samples[k]! * WEIGHTS[(k - near + REACH) * FINE - between]!;
    out[i] = sum;
    at += ((slides ? speed(i / to) : speed) * rate) / to;
  }
  return out;
}

/** How much faster a sound has to run to be so many half steps higher. */
export const speedFor = (halfSteps: number): number => 2 ** (halfSteps / 12);
