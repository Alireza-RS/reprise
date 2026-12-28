// A made-up room: whatever sounds in it rings on.
//
// Six echoes that feed on themselves, no two with the same delay, and each of
// them scattered twice more. After a moment so many of them lie over each other
// that nobody can tell them apart, as between real walls (M. R. Schroeder, 1962).

/** The delays of the echoes, and of what scatters them, in seconds. */
const ECHOES = [0.0297, 0.0341, 0.0371, 0.0411, 0.0437, 0.0453];
const SCATTERED = [0.005, 0.0017];

/** `fades` is how long a sound takes to become a million times weaker, in seconds, `loud` how loud all that rings is beside the voice. */
export function inRoom(
  sound: Float32Array,
  rate: number,
  { fades, loud }: { fades: number; loud: number },
): Float32Array {
  let rings = new Float32Array(sound.length);
  for (const delay of ECHOES) {
    const by = Math.round(delay * rate);
    const keeps = 10 ** ((-3 * delay) / fades);
    const its = new Float32Array(sound.length);
    for (let i = by; i < sound.length; i += 1) its[i] = sound[i - by]! + keeps * its[i - by]!;
    for (let i = 0; i < sound.length; i += 1) rings[i] = rings[i]! + its[i]!;
  }
  for (const delay of SCATTERED) {
    const by = Math.round(delay * rate);
    const out = new Float32Array(sound.length);
    for (let i = 0; i < sound.length; i += 1)
      out[i] = -0.7 * rings[i]! + (i >= by ? rings[i - by]! + 0.7 * out[i - by]! : 0);
    rings = out;
  }
  const energyOf = (x: Float32Array) => x.reduce((sum, one) => sum + one * one, 0);
  const share = loud * Math.sqrt(energyOf(sound) / energyOf(rings));
  return sound.map((x, i) => x + share * rings[i]!);
}
