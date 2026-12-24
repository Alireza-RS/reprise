// Where one song of a record side ends and the next begins.
//
// Between two songs the needle runs through a second or two of silence. It is
// never quite silent: dust crackles, and a room has its own hum. So the app
// does not look for silence. It knows from the list how many songs there are,
// looks for the quietest stretches of about a second, and takes as many of
// them as there have to be, the deepest together, no two of them close to each
// other.

export interface Stretch {
  /** Seconds since the app began to listen. */
  from: number;
  to: number;
}

/** Looks in a second at how loud it is. */
const LOOKS = 10;
/** So many looks in a row have to be quiet: 1.2 seconds. */
const QUIET = 12;
/** No song is shorter than this, in seconds. */
export const SHORTEST = 45;
/** A gap has to be so many decibels below the middle of the music to be believed. */
const DEEP = 12;

/** The middle value of each tenth of a second, in decibels. A speck of dust is gone too soon to count. */
function looks(loud: Float32Array, slices: number): number[] {
  const size = Math.round(slices / LOOKS);
  const out: number[] = [];
  for (let from = 0; from + size <= loud.length; from += size) {
    const some = [...loud.subarray(from, from + size)].sort((a, b) => a - b);
    out.push(20 * Math.log10(Math.max(1e-6, some[size >> 1]!)));
  }
  return out;
}

/** The value that so large a share of all of them stays below. */
const below = (values: readonly number[], share: number): number =>
  [...values].sort((a, b) => a - b)[Math.floor(share * (values.length - 1))] ?? 0;

/** Whatever is so many decibels below the loud parts is a pause, however long it lasts. */
const PAUSE = 25;
/** However quiet a gap is, no more than this counts of it: some microphones give nothing at all when it is quiet. */
const DEEPEST = 40;

export interface Side {
  songs: Stretch[];
  /** How far below the music the shallowest of the gaps lies, in decibels. Null with one song. */
  depth: number | null;
}

/**
 * Cuts what was heard into so many songs. `loud` holds how loud each slice
 * was, `slices` of them to the second. Null when no such cut makes sense.
 */
export function songsOn(loud: Float32Array, slices: number, count: number): Side | null {
  const db = looks(loud, slices);
  const loudParts = below(db, 0.9);
  const music = below(
    db.filter((x) => x > loudParts - PAUSE),
    0.5,
  );
  const top = Math.max(...db);
  // The loudest of each second or so: low only where all of that second is quiet.
  const quiet = db.map((_, i) => Math.max(...db.slice(i, i + QUIET)));
  const floor = Math.max(Math.min(...quiet), music - DEEPEST);
  if (db.length < QUIET || top - floor < DEEP) {
    // It never became quiet. That is one song, if one was asked for.
    return count === 1 && db.length > 0 && top > -66
      ? { songs: [{ from: 0, to: db.length / LOOKS }], depth: null }
      : null;
  }
  // Music is what lies clearly above the quietest second there was.
  const isMusic = db.map((x) => x > floor + (music - floor) / 3);
  const first = isMusic.findIndex((_, i) => isMusic.slice(i, i + 5).every(Boolean));
  const last = isMusic.findLastIndex(
    (_: boolean, i: number) => i >= 4 && isMusic.slice(i - 4, i + 1).every(Boolean),
  );
  if (first < 0 || last <= first) return null;

  // The best cuts together. `best[i]` is the most depth so many cuts can have, the last of them at i or before.
  const apart = SHORTEST * LOOKS;
  const depthAt = (i: number) => Math.max(0, Math.min(DEEPEST, music - quiet[i]!));
  type Step = { depth: number; at: number }[];
  const steps: Step[] = [];
  for (let cut = 0; cut + 1 < count; cut += 1) {
    const before = steps[cut - 1];
    const step: Step = [];
    for (let i = 0; i + QUIET <= last; i += 1) {
      const so = before
        ? (before[i - apart]?.depth ?? -Infinity)
        : i - first >= apart
          ? 0
          : -Infinity;
      const here = { depth: so + depthAt(i), at: i };
      const old = step[i - 1];
      step.push(old && old.depth >= here.depth ? old : here);
    }
    steps.push(step);
  }
  const cuts: number[] = [];
  let until = last - apart;
  for (let cut = count - 2; cut >= 0; cut -= 1) {
    const found = steps[cut]![until];
    if (!found || !Number.isFinite(found.depth)) return null;
    cuts.unshift(found.at);
    until = found.at - apart;
  }
  if (cuts.some((i) => depthAt(i) < DEEP)) return null;

  // From the middle of each gap outwards to where the music is.
  const songs: Stretch[] = [];
  let from = first;
  for (const cut of cuts) {
    const middle = cut + (QUIET >> 1);
    let [end, begin] = [middle, middle];
    while (end > from && !isMusic[end - 1]) end -= 1;
    while (begin < last && !isMusic[begin]) begin += 1;
    songs.push({ from: from / LOOKS, to: end / LOOKS });
    from = begin;
  }
  songs.push({ from: from / LOOKS, to: (last + 1) / LOOKS });
  return { songs, depth: cuts.length ? Math.min(...cuts.map(depthAt)) : null };
}
