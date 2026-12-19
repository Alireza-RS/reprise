// The metronome's click, described as numbers so that the app and its tests
// make exactly the same sound.
//
// The click is a very short, high beep. It is high on purpose. The notes the
// app listens for (a keyboard, a guitar, a voice) have their main vibration
// below about 2000 a second. The click vibrates 4400 times a second, and 5500
// on the first beat of a bar. The listening code removes everything above
// 2000 before it looks for notes, so the click can come out of the speakers,
// go into the microphone, and still not be mistaken for playing.
//
// For that to work the click must not smear downwards. A sound that switches
// on abruptly spreads energy across all pitches for an instant (that spread
// is what makes a click sound like a click). So this click swells in over two
// thousandths of a second and dies away over the next twenty-three, along
// smooth S-shaped curves. That keeps its energy close to its own pitch.

/** Vibrations a second of the ordinary click and of the one on the first beat of a bar. */
export const CLICK_HZ = 4400;
export const CLICK_ACCENT_HZ = 5500;
/** How long one click lasts, in seconds. */
export const CLICK_SECONDS = 0.025;
/** How long it takes to swell to full loudness, in seconds. */
export const CLICK_ATTACK_SECONDS = 0.002;
/** Notes are looked for below this many vibrations a second. */
export const LISTEN_BELOW_HZ = 2000;

/** Loudness of the click at a moment `t` seconds after it starts, from 0 to 1. */
export function clickLevelAt(t: number): number {
  if (t <= 0 || t >= CLICK_SECONDS) return 0;
  if (t < CLICK_ATTACK_SECONDS) return 0.5 * (1 - Math.cos((Math.PI * t) / CLICK_ATTACK_SECONDS));
  return (
    0.5 *
    (1 + Math.cos((Math.PI * (t - CLICK_ATTACK_SECONDS)) / (CLICK_SECONDS - CLICK_ATTACK_SECONDS)))
  );
}

/** The click's loudness curve as evenly spaced points, first to last, scaled to a peak. */
export function clickEnvelope(points = 256, peak = 1): Float32Array {
  const curve = new Float32Array(points);
  for (let i = 0; i < points; i += 1)
    curve[i] = peak * clickLevelAt((i / (points - 1)) * CLICK_SECONDS);
  return curve;
}

/** One click as samples, for tests and for checking the filter against the real thing. */
export function renderClick(sampleRate: number, accent = false, peak = 1): Float32Array {
  const hz = accent ? CLICK_ACCENT_HZ : CLICK_HZ;
  const out = new Float32Array(Math.ceil(CLICK_SECONDS * sampleRate));
  for (let i = 0; i < out.length; i += 1) {
    const t = i / sampleRate;
    out[i] = peak * clickLevelAt(t) * Math.sin(2 * Math.PI * hz * t);
  }
  return out;
}
