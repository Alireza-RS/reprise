// The recordings that the small band plays with: drums, a bass and an electric
// piano. They travel as one small file (scripts/sounds.py makes it, and
// borrowed/drums says where each of them comes from).
//
// To play a recorded note higher or lower it is simply run faster or slower,
// as a record is.

export type SoundName = 'kick' | 'snare' | 'hat' | 'open' | 'bass' | 'rhodes3' | 'rhodes4';

export interface Sound {
  rate: number;
  samples: Float32Array;
}
export type Kit = ReadonlyMap<SoundName, Sound>;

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
  const kit = new Map<SoundName, Sound>();
  let at = 4 + listed;
  for (const [name, rate, bits, length] of list) {
    const samples = Float32Array.from({ length }, (_, i) =>
      bits === 8 ? unpressed(view.getInt8(at + i)) : view.getInt16(at + 2 * i, true) / 32767,
    );
    at += (length * bits) / 8;
    kit.set(name, { rate, samples });
  }
  return kit;
}

/** How much faster a sound has to run to be so many half steps higher. */
export const speedFor = (halfSteps: number): number => 2 ** (halfSteps / 12);
