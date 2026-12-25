// All that has to be calculated for a recording, as pieces of work that can be
// done one after the other and somewhere else. In the app that somewhere is a
// worker: a program of its own that runs beside the page, on another part of
// the processor, so that the page stays quick meanwhile. Several of them share
// the longest part of the work, the reading of the stretches.

import { Live, type SoFar } from './live';
import { columnsOf, Net, type Activity } from './net';
import { notesIn, type HeardNote } from './notes';
import { readingOf, type Heard, type Reading, type Wishes } from './reading';
import { tuneIn } from './tune';
import { tuningOf } from './tuning';

/** The pieces of work: what each is given, and what comes out of it. */
export interface Works {
  /** How far a few stretches of the sound are out of tune, in cents. */
  tuning: { given: { looks: Float32Array[] }; made: number };
  /** How sure each key is at each moment of one stretch. `loudest` as in net.ts. */
  stretch: {
    given: { sound: Float32Array; loudest: number };
    made: Pick<Activity, 'sounds' | 'begins'>;
  };
  /** The notes of a whole recording. `slower` says how much slower than it is the sound was read. */
  notes: { given: { activity: Activity; slower: number }; made: Heard };
  /** The beats, the bars, the key and the chords. */
  reading: { given: { heard: Heard; wishes: Wishes }; made: Reading | null };
  /** More of a sound that is still going on. (Whoever does this has to do it for all of that sound.) */
  live: { given: { sound: Float32Array; isFirst: boolean }; made: SoFar };
}

export type Work = keyof Works;

/** With the times as they are in the recording. */
const inTime = (slower: number) => (note: HeardNote) => ({
  ...note,
  from: note.from / slower,
  to: note.to / slower,
});

export class Ear {
  private ready: Net | null = null;
  private going: Live | null = null;

  /** With the numbers of the network (see net.ts). */
  constructor(private readonly numbers: Float32Array) {}

  private get net(): Net {
    return (this.ready ??= new Net(this.numbers));
  }

  private readonly works: { [W in Work]: (given: Works[W]['given']) => Works[W]['made'] } = {
    tuning: ({ looks }) => tuningOf(looks),
    stretch: ({ sound, loudest }) => columnsOf(this.net.read(sound, loudest)),
    notes: ({ activity, slower }) => {
      // (The notes of the tune are some of all notes, and not others that are like them.)
      const own = new Map(notesIn(activity).map((note) => [note, inTime(slower)(note)]));
      const tune = tuneIn([...own.keys()], activity);
      return { notes: [...own.values()], tune: tune.map((note) => own.get(note)!) };
    },
    reading: ({ heard, wishes }) => readingOf(heard, wishes),
    live: ({ sound, isFirst }) => {
      if (isFirst || !this.going) this.going = new Live(this.net);
      return this.going.push(sound);
    },
  };

  do<W extends Work>(work: W, given: Works[W]['given']): Works[W]['made'] {
    return this.works[work](given);
  }
}
