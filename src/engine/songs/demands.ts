// What a tune asks of whoever plays it, told from its notes: how long it is,
// how far the hand has to go, how fast the notes come. It says in words what
// is hard about it, and whether it is better kept as a goal for later.

import { spelledToMidi } from '../music/notes';
import { clockOf } from '../score/pace';
import { beatTicksFor } from '../score/score';
import {
  hasPickup,
  inForce,
  inTime,
  octaveOf,
  signatureOf,
  sounding,
  type Sheet,
} from '../score/sheet';

export interface Demands {
  /** What is hard about it, each as the rest of a sentence that begins with "it": "has five sharps". */
  hard: string[];
  /** Its bars, without the notes before the first full one. */
  bars: number;
  /** The lowest and the highest note, as MIDI numbers. */
  low: number;
  high: number;
  /** Better kept for later than begun with now. */
  isForLater: boolean;
}

/** For a page that names no tempo: beats a minute at which most tunes are at home. */
const USUAL_TEMPO = 96;

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];

/** The value that a tenth of all values are under. */
function lowTenth(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 10)] ?? Infinity;
}

/** What the first voice of a sheet, its tune, asks for. */
export function demandsOf(sheet: Sheet): Demands {
  const tune = sounding(sheet).filter((note) => note.voice === 0);
  const clock = clockOf(
    inTime(sheet),
    [...sheet.bars.keys()],
    60 / (sheet.tempo ?? USUAL_TEMPO) / beatTicksFor(sheet.meter),
  );
  // One place in time after the other: of keys struck together the highest is the tune.
  const at = new Map<number, number[]>();
  for (const { start, midi } of tune) at.set(start, [...(at.get(start) ?? []), midi]);
  const places = [...at].sort((a, b) => a[0] - b[0]);
  const top = places.map(([, midis]) => Math.max(...midis));
  const [low, high] = [Math.min(...tune.map((n) => n.midi)), Math.max(...tune.map((n) => n.midi))];

  const gaps = places.slice(1).map(([start], i) => clock(start) - clock(places[i]![0]));
  const leaps = top.slice(1).filter((midi, i) => Math.abs(midi - top[i]!) > 9).length;
  const chords = places.filter(([, midis]) => midis.length > 1).length;
  const signature = signatureOf(sheet.key);
  const bars = sheet.bars.length - (hasPickup(sheet) ? 1 : 0);

  // Notes that the key signature does not have.
  const holds = inForce(sheet);
  let outside = 0;
  let all = 0;
  sheet.bars.forEach((bar, b) => {
    const { key, clefs } = holds[b]!;
    const up = octaveOf(clefs[0]!);
    for (const event of bar.voices[0]!)
      for (const pitch of event.pitches) {
        all += 1;
        // Steps of a fifth from the lowest note of the key: seven neighbours of them are its scale.
        const midi = spelledToMidi(pitch) + up;
        const step = (((midi * 7 - signatureOf(key) + 1) % 12) + 12) % 12;
        // A minor key is at home with a raised sixth and seventh too.
        if (step > 6 && !(key.mode === 'minor' && (step === 7 || step === 9))) outside += 1;
      }
  });

  const count = places.length || 1;
  const quick = 1 / lowTenth(gaps);
  const hard: string[] = [];
  const isQuick = quick > 4.5;
  if (isQuick) hard.push(`has quick notes, up to ${Math.round(quick)} in a second`);
  if (high - low > 19) hard.push('goes over more than an octave and a half');
  if (leaps / count > 0.05) hard.push('has many wide leaps');
  if (chords / count > 0.2) hard.push('often has several keys at once');
  if (Math.abs(signature) >= 4)
    hard.push(`has ${NUMBERS[Math.abs(signature)]} ${signature > 0 ? 'sharps' : 'flats'}`);
  if (outside / (all || 1) > 0.12) hard.push('has many notes that are not in its key');
  if (bars > 80) hard.push(`is long, with ${bars} bars`);
  return { hard, bars, low, high, isForLater: hard.length > 1 || quick > 6 || bars > 160 };
}

/** What is said of it before it is added. */
export function saysOf({ hard, isForLater }: Demands): string {
  if (hard.length === 0) return 'You can begin with it now, a few bars at a time.';
  const list = hard.length === 1 ? hard[0]! : `${hard.slice(0, -1).join(', ')} and ${hard.at(-1)!}`;
  return isForLater
    ? `Perhaps a goal for later: it ${list}.`
    : `You can begin with it now, a few bars at a time. What is hard about it: it ${list}.`;
}
