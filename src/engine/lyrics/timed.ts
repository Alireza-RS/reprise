// The words of a song with the second at which each line is sung, as people
// write them down to sing along with: "[01:23.45]a line of words".

export interface TimedLine {
  /** On the record, in seconds. */
  at: number;
  /** Empty where nobody sings for a while. */
  words: string;
}

const STAMP = /\[(\d+):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;

/** Reads such a text. Rows without a time say something about the text, and are left out. */
export function readTimed(text: string): TimedLine[] {
  const lines: TimedLine[] = [];
  let early = 0;
  for (const row of text.split(/\r?\n/)) {
    // All lines are to come so many milliseconds earlier.
    const moved = /^\s*\[offset:\s*([+-]?\d+)\s*\]/i.exec(row);
    if (moved) early = Number(moved[1]) / 1000;
    // (Some writers put a time before every single word as well: "<01:23.90>".)
    const words = row
      .replace(/\[[^\]]*\]|<\d+:\d+(?:\.\d+)?>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    // The same words sung several times may stand there once, with all of their times.
    for (const [, minutes = '0', seconds = '0', more = ''] of row.matchAll(STAMP))
      lines.push({ at: Number(minutes) * 60 + Number(`${seconds}.${more}`), words });
  }
  return lines
    .map(({ at, words }) => ({ at: Math.max(0, at - early), words }))
    .sort((a, b) => a.at - b.at);
}

/** A stretch of a record, such as a line of a chart, in seconds. */
export interface Stretch {
  from: number;
  to: number;
}

/** So much of a stretch before it begins, what is sung belongs to it already: singers like to come in early. */
const EARLY = 0.2;

/**
 * Which words are sung in which stretch. `late` moves all of the words, in seconds, for a text that was
 * made for another copy of the record.
 */
export function wordsIn(
  stretches: readonly (Stretch | undefined)[],
  lines: readonly TimedLine[],
  late = 0,
): string[][] {
  const out = stretches.map((): string[] => []);
  for (const { at, words } of lines) {
    if (!words) continue;
    const when = at + late;
    let home = -1;
    stretches.forEach((stretch, i) => {
      if (!stretch) return;
      const early = Math.min(1.5, EARLY * (stretch.to - stretch.from));
      if (when >= stretch.from - early && when < stretch.to) home = i;
    });
    if (home >= 0) out[home]!.push(words);
  }
  return out;
}

/** Singing, or a line of words, that comes after a rest of so many seconds begins something new. */
const REST = 4;
/** So near to each other both have to begin, in seconds, to be the same. */
const NEAR = 1.2;
/** Most singers come in a little after the beat. */
const AFTER = 0.4;
/** The text is moved in steps of so many seconds, and by no more than this. */
const STEP = 0.25;
const FAR = 10;
/** Two records whose lengths differ by less than this, in seconds, are taken to be the same one. */
const ALIKE = 1.5;

/**
 * By how many seconds a text has to be moved that was made for another copy of the record. `apart` says
 * how many seconds longer that copy is than the record of the chart, or shorter. The reason may be the
 * silence at its beginning. Then the words are late by up to so much, or early. Within that they are put
 * to where most of the singing begins that follows a rest.
 *
 * 0 where both are equally long, and where moving the text does not bring more of it to its place: then
 * the other copy is only faded out later.
 */
export function bestShift(
  sung: readonly Stretch[],
  lines: readonly TimedLine[],
  apart: number,
): number {
  const times = lines.filter(({ words }) => words).map(({ at }) => at);
  if (Math.abs(apart) < ALIKE || times.length === 0 || sung.length === 0) return 0;
  const begins = sung
    .filter(({ from }, i) => i === 0 || from - sung[i - 1]!.to >= REST)
    .map(({ from }) => from + AFTER);
  // From the beginning of one line to that of the next some of the time is sung.
  const said = times.filter((at, i) => i === 0 || at - times[i - 1]! > REST + 2);
  const fits = (late: number) =>
    begins.filter((from) => said.some((at) => Math.abs(at + late - from) <= NEAR)).length;

  const most = Math.min(FAR, Math.abs(apart) + 1);
  const steps = Array.from({ length: Math.floor(most / STEP) + 1 }, (_, i) =>
    apart > 0 ? -i * STEP : i * STEP,
  );
  const counts = steps.map(fits);
  const best = Math.max(...counts);
  if (best === counts[0] || best < begins.length / 2) return 0;
  // Several steps one after the other are equally good. The middle of them is the likeliest.
  const first = counts.indexOf(best);
  let last = first;
  while (counts[last + 1] === best) last += 1;
  return Math.round(((steps[first]! + steps[last]!) / 2) * 10) / 10;
}
