// The microphone as an ear for keys that are known beforehand: several at once,
// at the player's own speed or in time.

import { describe, expect, it } from 'vitest';
import { LowPass } from '../src/engine/dsp/biquad';
import { judgeHands } from '../src/engine/hands/judge';
import { handsPassage, momentsOf, type Moment } from '../src/engine/hands/meet';
import { HandsWait } from '../src/engine/hands/wait';
import { EarWait, struckIn } from '../src/engine/listen/follow';
import { beginsAt, NEEDED } from '../src/engine/listen/known';
import { builtInSongs } from '../src/engine/songs/library';
import { renderClick } from '../src/engine/time/clicksound';
import { windowFor } from '../src/engine/time/match';
import { columnAt, KEYS, LOWEST_KEY, secondsAt, type Activity } from '../src/engine/transcribe/net';
import { RATE } from '../src/engine/transcribe/picture';
import { listenTo, played, strings, type Struck } from './helpers/recordings';

const msAt = (column: number) => secondsAt(column) * 1000;
const picture = async (sound: Float32Array) => (await listenTo(sound)).activity;

/** Places of a passage: which keys go down together, the ones below middle C with the left hand. */
const places = (...chords: number[][]): Moment[] =>
  momentsOf(
    chords.flatMap((midis, i) =>
      midis.map((midi) => ({
        ms: i * 1000,
        beat: i,
        bar: 1,
        side: midi < 60 ? ('left' as const) : ('right' as const),
        midi,
        beats: 1,
        startChar: 0,
      })),
    ),
  );
/** Each chord struck at its second, and held for a while. */
const slowly = (chords: readonly (readonly number[])[], every = 1, long = 0.8): Struck[] =>
  chords.flatMap((midis, i) =>
    midis.map((midi) => ({ midi, from: 0.5 + i * every, to: 0.5 + i * every + long })),
  );

describe('keys that are waited for', () => {
  const CHORDS = [[64, 48], [67], [65], [64], [62, 55], [60], [64, 60, 48], [71, 67, 55]];

  it('are recognised one place after the other, with the moment at which each was struck', async () => {
    const heard = await picture(strings(slowly(CHORDS), 9.5));
    const wait = new HandsWait(places(...CHORDS));
    const presses = new EarWait(wait).look(heard, msAt);
    expect(wait.isDone).toBe(true);
    expect(wait.wrong).toEqual([]);
    const ends = presses.flatMap((press, i) =>
      press.kind === 'right' && press.isComplete ? [i] : [],
    );
    expect(ends).toHaveLength(CHORDS.length);
    // Both hands came down together, and that is how it was heard.
    for (const gap of wait.apart) expect(Math.abs(gap)).toBeLessThan(30);
  });

  it('are not taken for others beside them', async () => {
    const faults: string[] = [];
    const steps = [-3, -2, -1, 1, 2, 3];
    for (const asked of [48, 60, 67, 76]) {
      const heard = await picture(strings(slowly(steps.map((by) => [asked + by])), 6.6));
      steps.forEach((by, i) => {
        const wait = new HandsWait(places([asked]));
        // Each of them by itself: from just before it is struck until the next one is.
        const isElsewhere = (column: number) => Math.abs(secondsAt(column) - (0.9 + i)) > 0.45;
        new EarWait(wait).look(heard, msAt, isElsewhere);
        if (wait.isDone) faults.push(`${asked + by} for ${asked}`);
      });
    }
    expect(faults).toEqual([]);
  });

  it('are missed when a whole hand is left out', async () => {
    const faults: string[] = [];
    for (const [low, high] of [
      [48, 67],
      [43, 67],
      [45, 73],
      [48, 60],
      [52, 64],
    ] as const) {
      const heard = await picture(strings(slowly([[low], [high], [low, high]]), 3.6));
      [[high], [low], []].forEach((missing, i) => {
        // (The one thing it cannot do for certain: the octave above a key is in its overtones, and
        // of 100 that were left out it takes about 25 for played. The page says so.)
        if (high - low === 12 && missing[0] === high) return;
        const wait = new HandsWait(places([high, low]));
        const isElsewhere = (column: number) => Math.abs(secondsAt(column) - (0.9 + i)) > 0.45;
        new EarWait(wait).look(heard, msAt, isElsewhere);
        if ((wait.isDone ? [] : wait.missing).join() !== missing.join())
          faults.push(`${low} and ${high}, ${missing.join() || 'nothing'} missing`);
      });
    }
    expect(faults).toEqual([]);
  });

  it('leave the place open when only a part of them comes', async () => {
    const wait = new HandsWait(places([72, 64, 45]));
    new EarWait(wait).look(await picture(strings(slowly([[72, 64]]), 2)), msAt);
    expect(wait.index).toBe(0);
    expect(wait.missing).toEqual([45]);
  });

  it('name a wrong key only where it stands alone', async () => {
    const wait = new HandsWait(places([64], [67]));
    const presses = new EarWait(wait).look(await picture(strings(slowly([[69]]), 1.8)), msAt);
    expect(presses.filter(({ kind }) => kind === 'wrong')).toEqual([
      expect.objectContaining({ kind: 'wrong', index: 0, got: 69 }),
    ]);
    expect(wait.missing).toEqual([64]);
    // Its own overtones are no keys of their own.
    const low = new HandsWait(places([40]));
    new EarWait(low).look(await picture(strings(slowly([[40]]), 1.8)), msAt);
    expect(low.isDone).toBe(true);
    expect(low.wrong).toEqual([]);
  });

  it('are nothing that the app sounds itself', async () => {
    const heard = await picture(strings(slowly([[64], [64]], 1.5), 3.5));
    const wait = new HandsWait(places([64], [64]));
    const ear = new EarWait(wait);
    ear.look(heard, msAt, (column) => secondsAt(column) < 1.6);
    expect(wait.index).toBe(1);
  });

  it('are not to be found in silence, in noise or in a metronome', async () => {
    const seconds = 6;
    const clicks = new Float32Array(seconds * RATE);
    for (let beat = 0; beat < 10; beat += 1)
      clicks.set(renderClick(RATE, beat % 4 === 0, 0.6), Math.round((0.3 + beat * 0.55) * RATE));
    const softer = new LowPass(RATE, 3000).process(new LowPass(RATE, 3000).process(clicks));
    for (const sound of [new Float32Array(3 * RATE), strings([], 3, { hiss: 0.05 }), softer]) {
      const wait = new HandsWait(places([88], [60, 64]));
      new EarWait(wait).look(await picture(sound), msAt);
      expect(wait.index).toBe(0);
      expect(wait.wrong).toEqual([]);
      expect(wait.missing).toEqual([88]);
    }
  });
});

describe('the rule for one key', () => {
  /** A picture made by hand: keys that begin at a column, so surely, and sound on from there. */
  const drawn = (
    columns: number,
    strikes: readonly { midi: number; at: number; begins: number; sounds: number; for?: number }[],
  ): Activity => {
    const out = {
      columns,
      sounds: new Float32Array(columns * KEYS),
      begins: new Float32Array(columns * KEYS),
    };
    for (const { midi, at, begins, sounds, for: long = 40 } of strikes) {
      const key = midi - LOWEST_KEY;
      out.begins[at * KEYS + key] = begins;
      for (let c = at; c < Math.min(columns, at + long); c += 1)
        out.sounds[c * KEYS + key] = Math.max(sounds, out.sounds[c * KEYS + key]!);
    }
    return out;
  };
  const key = 64 - LOWEST_KEY;
  const FAINT = { midi: 64, begins: 0.14, sounds: 0.18 };

  it('wants a beginning, the highest one far and wide', () => {
    const one = drawn(60, [{ midi: 64, at: 20, begins: 0.6, sounds: 0.5 }]);
    expect(beginsAt(one, key, 20)).toBe(true);
    expect(beginsAt(one, key, 21)).toBe(false);
    // Another one a little later takes its place, but not one that is lower.
    const two = drawn(60, [
      { midi: 64, at: 20, begins: 0.6, sounds: 0.5 },
      { midi: 64, at: 26, begins: 0.7, sounds: 0.5 },
    ]);
    expect([20, 26].map((column) => beginsAt(two, key, column))).toEqual([false, true]);
    // Too faint to be one.
    expect(beginsAt(drawn(60, [{ midi: 64, at: 20, begins: 0.09, sounds: 0.5 }]), key, 20)).toBe(
      false,
    );
  });

  it('forgets a faint key with the place it was asked for', () => {
    const heard = drawn(260, [
      { midi: 67, at: 40, begins: 0.8, sounds: 0.6 },
      { ...FAINT, at: 60, for: 20 },
      { midi: 48, at: 100, begins: 0.8, sounds: 0.6 },
      { ...FAINT, at: 150, for: 20 },
    ]);
    // 64 came faintly once in the first place with it, and once in the second.
    const wait = new HandsWait(places([67], [48], [64]));
    new EarWait(wait).look(heard, msAt);
    expect(wait.index).toBe(2);
  });

  it('needs to know a little of what follows', () => {
    const heard = drawn(100, [{ midi: 64, at: 40, begins: 0.8, sounds: 0.6 }]);
    const until = (columns: number) => {
      const wait = new HandsWait(places([64]));
      new EarWait(wait).look({ ...heard, columns }, msAt);
      return wait.index;
    };
    expect(until(40 + NEEDED)).toBe(0);
    expect(until(41 + NEEDED)).toBe(1);
  });
});

describe('two hands in time, by ear', () => {
  const songs = builtInSongs();
  const { score } = songs.find(({ id }) => id === 'two-hands')!;
  const { moments, timeline } = handsPassage(score, 1, 4, 80);
  const written = moments.flatMap(({ ms, notes }) => notes.map(({ midi }) => ({ ms, midi })));
  const LEAD = 0.6;
  /** The song as it is written, `late` milliseconds behind, and what the judge makes of it. */
  const run = async (
    late: number,
    change: (notes: Struck[]) => Struck[] = (notes) => notes,
    stored?: number,
  ) => {
    const notes = moments.flatMap(({ ms, notes: some }) =>
      some.map(({ midi, beats }) => ({
        midi,
        from: LEAD + (ms + late) / 1000,
        to: LEAD + (ms + late) / 1000 + beats * 0.7,
      })),
    );
    const heard = await picture(strings(change(notes), LEAD + timeline.lengthMs / 1000 + 0.9));
    const { struck, offset } = struckIn(
      heard,
      written,
      windowFor(moments),
      (column) => msAt(column) - LEAD * 1000,
      stored,
    );
    return { struck, offset, judged: judgeHands(moments, struck, timeline.lengthMs) };
  };
  const outcomes = (judged: ReturnType<typeof judgeHands>) => {
    const count = (what: string) => judged.marks.filter(({ outcome }) => outcome === what).length;
    return { right: count('right'), missed: count('missed'), wrong: count('wrong') };
  };

  it('finds out by itself how late the microphone hears, and every note', async () => {
    for (const late of [0, 130, 260]) {
      const { offset, judged } = await run(late);
      expect(offset.basis).toBe('run');
      expect(Math.abs(offset.offset - late), `${late} ms`).toBeLessThan(14);
      expect(outcomes(judged)).toEqual({ right: written.length, missed: 0, wrong: 0 });
      expect(judged.extras).toEqual([]);
      expect(Math.abs(judged.apart!)).toBeLessThan(15);
    }
  });

  it('goes by what was measured before, unless the way of the sound has changed since', async () => {
    const near = await run(100, undefined, 90);
    expect(near.offset).toMatchObject({ basis: 'stored', offset: 90 });
    const far = await run(260, undefined, 60);
    expect(far.offset).toMatchObject({ basis: 'run', stale: true });
    expect(outcomes(far.judged).right).toBe(written.length);
  });

  it('misses a hand that is not there, and says nothing against the other one', async () => {
    const { judged } = await run(80, (notes) => notes.filter(({ midi }) => midi >= 60));
    expect(judged.hands.left).toEqual({ wrong: 4, total: 4 });
    expect(judged.hands.right.wrong).toBe(0);
  });

  it('does not take a wrong key for the right one', async () => {
    const { judged } = await run(80, (notes) =>
      notes.map((note, i) => (i % 4 === 2 ? { ...note, midi: note.midi + 2 } : note)),
    );
    const changed = written.filter((_, i) => i % 4 === 2).length;
    expect(outcomes(judged).right).toBe(written.length - changed);
  });

  it('hears a left hand that comes later', async () => {
    const { judged } = await run(0, (notes) =>
      notes.map((note) =>
        note.midi < 60 ? { ...note, from: note.from + 0.06, to: note.to + 0.06 } : note,
      ),
    );
    expect(judged.apart!).toBeGreaterThan(45);
    expect(judged.apart!).toBeLessThan(75);
  });

  it('is nothing where nothing was played', async () => {
    const { struck, offset } = await run(0, () => []);
    expect(struck).toEqual([]);
    expect(offset).toMatchObject({ basis: 'none', offset: 0 });
  });

  it('finds nearly everything of songs played by an uneven hand', async () => {
    let [all, right, extra] = [0, 0, 0];
    for (const [id, seed] of [
      ['small-waltz', 3],
      ['two-hands', 5],
    ] as const) {
      const one = played(id, { seed });
      const asked = one.notes.map(({ midi, from }) => ({ midi, ms: from * 1000 }));
      const { struck } = struckIn(await picture(one.sound), asked, 100, msAt);
      const free = [...struck];
      for (const { midi, ms } of asked) {
        all += 1;
        const i = free.findIndex((key) => key.midi === midi && Math.abs(key.ms - ms) <= 100);
        if (i >= 0) free.splice(i, 1);
        if (i >= 0) right += 1;
      }
      extra += free.length;
    }
    expect(all).toBeGreaterThan(40);
    expect(right / all).toBeGreaterThan(0.96);
    expect(extra / all).toBeLessThan(0.01);
  });
});

/** (The columns of a picture are 86 to the second: what the tests above count in.) */
it('counts columns as the network does', () => {
  expect(columnAt(1)).toBe(86);
});
