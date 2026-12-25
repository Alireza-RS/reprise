// Notes out of a sound that is still going on.
//
// To be sure of a moment the network needs to know a little of what comes after
// it, as somebody who writes down what is said needs the end of a word. So two
// things happen each time more of the sound has come in. Every stretch that is
// complete by now is read for good. And the last two seconds are read as they
// are, up to this moment. That gives notes at once, of which some will turn out
// wrong: they are put right as soon as their stretch is complete.

import {
  beginOf,
  columnsOf,
  KEPT,
  KEYS,
  loudestIn,
  secondsAt,
  type Activity,
  type Net,
} from './net';
import { notesIn, type HeardNote } from './notes';
import { COLUMNS, HOP, SAMPLES } from './picture';

/** Notes are looked for anew in so many of the last columns: about ten seconds. */
const BACK = 860;
/** What begins this close to where that starts, within about two seconds, was found better before. */
const NEAR = 172;
/** The newest columns are left out, a few hundredths of a second: they know nothing yet of what follows. */
const NEWEST = 6;

/** Columns that lie one behind the other, from one of them on. */
export interface Columns {
  from: number;
  sounds: Float32Array;
  begins: Float32Array;
}

/** What a piece of sound has brought. */
export interface SoFar {
  /** Stretches that are read for good now, by their numbers. */
  certain: { index: number; sounds: Float32Array; begins: Float32Array }[];
  /** What comes after them, as it seems at the moment. */
  guess: Columns;
  /** The notes that begin from this second on, in place of all that were told for that time before. */
  since: number;
  notes: HeardNote[];
}

/** A picture that gets longer as it goes on. What is only a guess is written over by what is certain. */
export class Growing implements Activity {
  columns = 0;
  sounds = new Float32Array(0);
  begins = new Float32Array(0);

  private write({ from, sounds, begins }: Columns): void {
    const end = from * KEYS + sounds.length;
    if (end > this.sounds.length) {
      // (Twice as much room as is needed now, so that this seldom happens.)
      const more = (old: Float32Array) => {
        const out = new Float32Array(2 * end);
        out.set(old);
        return out;
      };
      this.sounds = more(this.sounds);
      this.begins = more(this.begins);
    }
    this.sounds.set(sounds, from * KEYS);
    this.begins.set(begins, from * KEYS);
    this.columns = end / KEYS;
  }

  take({ certain, guess }: SoFar): void {
    for (const { index, sounds, begins } of certain)
      this.write({ from: index * KEPT, sounds, begins });
    this.write(guess);
  }
}

const joined = (a: Float32Array, b: Float32Array) => {
  const out = new Float32Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
};

export class Live {
  /** The end of the sound, as much of it as is still needed, and which sample of the whole it begins with. */
  private sound = new Float32Array(0);
  private first = 0;
  /** So many stretches are read for good, and these are the last columns of them. */
  private done = 0;
  private loudest = 0;
  private known: Columns = { from: 0, sounds: new Float32Array(0), begins: new Float32Array(0) };

  constructor(private readonly net: Net) {}

  /** So much of the sound as fits into a stretch, from a sample of the whole on. */
  private piece(from: number): Float32Array {
    const out = new Float32Array(SAMPLES);
    const at = from - this.first;
    out.set(this.sound.subarray(Math.max(0, at), Math.max(0, at + SAMPLES)), Math.max(0, -at));
    return out;
  }

  push(samples: Float32Array): SoFar {
    this.sound = joined(this.sound, samples);
    this.loudest = Math.max(this.loudest, loudestIn(samples));
    const total = this.first + this.sound.length;
    const certain: SoFar['certain'] = [];
    for (; beginOf(this.done) + SAMPLES <= total; this.done += 1) {
      const read = columnsOf(this.net.read(this.piece(beginOf(this.done)), this.loudest));
      certain.push({ index: this.done, ...read });
      const { from, sounds, begins } = this.known;
      const drop = Math.max(0, sounds.length / KEYS + KEPT - BACK);
      this.known = {
        from: from + drop,
        sounds: joined(sounds.subarray(drop * KEYS), read.sounds),
        begins: joined(begins.subarray(drop * KEYS), read.begins),
      };
    }

    // The last stretch that is full of sound, wherever it begins.
    const start = Math.floor((total - SAMPLES) / HOP);
    const next = this.done * KEPT;
    const read = this.net.read(this.piece(start * HOP), this.loudest);
    const guess = { from: next, ...columnsOf(read, next - start, COLUMNS - NEWEST) };

    const { from } = this.known;
    const activity: Activity = {
      columns: next - from + guess.sounds.length / KEYS,
      sounds: joined(this.known.sounds, guess.sounds),
      begins: joined(this.known.begins, guess.begins),
    };
    const since = from === 0 ? 0 : secondsAt(from + NEAR);
    const notes = notesIn(activity)
      .map((note) => ({
        ...note,
        from: note.from + secondsAt(from),
        to: note.to + secondsAt(from),
      }))
      .filter((note) => note.from >= since);

    const keep = Math.max(0, Math.min(beginOf(this.done), total - SAMPLES - HOP) - this.first);
    this.sound = this.sound.slice(keep);
    this.first += keep;
    return { certain, guess, since, notes };
  }
}
