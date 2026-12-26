// The guitar's ear, on made-up plucked strings (tests/helpers/pluck.ts). No
// real guitar has been heard by it yet: what passes here shows that the
// reasoning holds, not that a nylon string in a room does the same.

import { describe, expect, it } from 'vitest';
import { CHORD_SHAPES, soundingOf, strayFrom, stringsGiving } from '../src/engine/guitar/chords';
import {
  ChangeCounter,
  LongEar,
  notesIn,
  StrumEar,
  Tuning,
  wasChord,
  type TunerReading,
} from '../src/engine/guitar/hear';
import {
  centsFromString,
  firstPosition,
  nearestString,
  openOf,
  placesOf,
  STRINGS,
} from '../src/engine/guitar/strings';
import { strumRhythm, swingsOf } from '../src/engine/guitar/strum';
import { midiToHz } from '../src/engine/music/pitch';
import { GUITAR_CHANGES, GUITAR_CHORDS, STRUM_PATTERNS } from '../src/engine/skills/catalog';
import { renderClick } from '../src/engine/time/clicksound';
import { patternTimeline } from '../src/engine/time/timeline';
import { hiss, lay, pluck, seeded, squeak, strum } from './helpers/pluck';

const RATE = 48000;
const CHORDS = [...GUITAR_CHORDS];

/** One strum of some notes, as the ear takes it: a third of a second from just after it began. */
function strummed(notes: readonly number[], variant: number): number[] {
  const random = seeded(variant * 13 + notes.length);
  const sound = hiss(
    strum(notes, 0.5, {
      seed: variant * 7 + 3,
      isUp: variant % 2 === 1,
      across: 0.01 + (variant % 5) * 0.012,
      off: notes.map(() => (random() * 2 - 1) * 15),
      where: 0.1 + (variant % 4) * 0.05,
    }),
    0.003,
    variant,
  );
  return notesIn(sound.subarray(0.08 * RATE, 0.38 * RATE), RATE);
}

const notesOfChord = (name: string) => soundingOf(CHORD_SHAPES[name]!).map(({ midi }) => midi);

describe('where a note lies', () => {
  it('finds a note in first position on the highest string that reaches it', () => {
    expect(firstPosition(57)).toEqual({ string: 3, fret: 2 });
    // The B of the open second string, not the fourth fret of the third.
    expect(firstPosition(59)).toEqual({ string: 2, fret: 0 });
    expect(firstPosition(40)).toEqual({ string: 6, fret: 0 });
    expect(firstPosition(39)).toBeNull();
    expect(placesOf(64)).toEqual([
      { string: 3, fret: 9 },
      { string: 2, fret: 5 },
      { string: 1, fret: 0 },
    ]);
  });

  it('names the string a pitch is nearest to, and hears a string by its second wave as itself', () => {
    const near = nearestString(midiToHz(45.3));
    expect(near.string).toBe(5);
    expect(near.cents).toBeCloseTo(30, 5);
    expect(centsFromString(2 * midiToHz(40), 6)).toBeCloseTo(0, 5);
  });
});

describe('the tuner', () => {
  it('reads every open string to within half a cent, from 30 cents under to 30 over', () => {
    let worst = 0;
    for (const string of STRINGS)
      for (const off of [-30, -8, 0, 4, 30]) {
        const ear = new LongEar(RATE);
        const sound = pluck(midiToHz(openOf(string) + off / 100), 0.6, { seed: string });
        let last: TunerReading | null = null;
        for (let i = 0; i + 512 <= sound.length; i += 512)
          last = ear.push(sound.subarray(i, i + 512)) ?? last;
        expect(last!.clarity).toBeGreaterThan(0.9);
        worst = Math.max(worst, Math.abs(centsFromString(last!.hz, string) - off));
      }
    expect(worst).toBeLessThan(0.5);
  });

  it('reads a string through a faint microphone, and takes the hum of a room for no string', () => {
    const ear = new LongEar(RATE);
    const tuning = new Tuning();
    // A second and a half of a room that hums at a hundred a second, as the mains do. Then the
    // fifth string, twelve hundredths flat, twenty times fainter than the other strings here.
    const sound = new Float32Array(3 * RATE);
    for (let i = 0; i < sound.length; i += 1)
      sound[i] = 0.0007 * Math.sin((2 * Math.PI * 100 * i) / RATE);
    hiss(sound, 0.0001, 3);
    lay(sound, pluck(midiToHz(openOf(5) - 0.12), 1.5, { seed: 5, level: 0.015 }), 1.5);
    const before: unknown[] = [];
    const after: { string: number; cents: number }[] = [];
    for (let i = 0; i + 512 <= sound.length; i += 512) {
      const reading = ear.push(sound.subarray(i, i + 512));
      if (!reading) continue;
      const state = tuning.take(reading, (i / RATE) * 1000);
      if (i < 1.5 * RATE) before.push(state);
      else if (state) after.push(state);
    }
    expect(before.length).toBeGreaterThan(20);
    expect(before.every((state) => state === null)).toBe(true);
    expect(after.length).toBeGreaterThan(8);
    expect(after.every((state) => state.string === 5)).toBe(true);
    expect(Math.abs(after[4]!.cents + 12)).toBeLessThan(2);
  });

  it('ticks a string once it has stayed within five cents for half a second, and not before', () => {
    const tuning = new Tuning();
    const reading = (string: number, cents: number): TunerReading => ({
      hz: midiToHz(openOf(string) + cents / 100),
      clarity: 0.97,
      level: 0.05,
    });
    // Twelve cents under: the right string, never done.
    for (let ms = 0; ms < 1000; ms += 43) {
      const state = tuning.take(reading(5, -12), ms)!;
      expect(state.string).toBe(5);
      expect(state.isInTune).toBe(false);
    }
    expect(tuning.done.size).toBe(0);
    // Three cents over: in tune at once, done after half a second.
    const news: number[] = [];
    for (let ms = 1000; ms < 2000; ms += 43)
      if (tuning.take(reading(5, 3), ms)?.isNew) news.push(ms);
    expect(news).toHaveLength(1);
    expect(news[0]! - 1000).toBeGreaterThanOrEqual(500);
    expect([...tuning.done]).toEqual([5]);
    // A string three semitones under is nearer to its neighbour, until the learner says which it is.
    expect(tuning.take(reading(4, -300), 3000)!.string).toBe(5);
    expect(tuning.take(reading(4, -300), 3043, 4)).toMatchObject({ string: 4, isInTune: false });
    // Silence, or a sound without a pitch, is nothing.
    expect(tuning.take({ hz: 110, clarity: 0.5, level: 0.05 }, 3100)).toBeNull();
    expect(tuning.isAllDone).toBe(false);
  });
});

describe('which chord a strum was', () => {
  it('tells every one of the eight chords as itself, and never as another', () => {
    for (const name of CHORDS)
      for (let variant = 0; variant < 6; variant += 1) {
        const heard = strummed(notesOfChord(name), variant);
        expect(wasChord(heard, name, CHORDS), `${name} ${variant}`).toMatchObject({
          verdict: 'yes',
          unheard: [],
          strange: null,
        });
        for (const other of CHORDS)
          if (other !== name)
            expect(wasChord(heard, other, CHORDS), `${name} as ${other}`).toMatchObject({
              verdict: 'other',
              heardAs: name,
            });
      }
  });

  it('says what is wrong with a chord that is not quite there', () => {
    const [e2, b2, e3, g3, b3, e4] = notesOfChord('Em') as [
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    // The third string a fret too high: that is E major, and it is said so.
    expect(wasChord(strummed([e2, b2, e3, g3 + 1, b3, e4], 1), 'Em', CHORDS)).toMatchObject({
      verdict: 'other',
      heardAs: 'E',
    });
    // The third string muted: E and B alone are E minor and E major alike.
    const muted = wasChord(strummed([e2, b2, e3, b3, e4], 2), 'Em', CHORDS);
    expect(muted).toMatchObject({ verdict: 'unclear', unheard: [7] });
    expect(stringsGiving(CHORD_SHAPES.Em!, 7)).toEqual([3]);
    // The fifth string a fret too high: a C that E minor has not got.
    const stray = wasChord(strummed([e2, b2 + 1, e3, g3, b3, e4], 3), 'Em', CHORDS);
    expect(stray).toMatchObject({ verdict: 'unclear', strange: 0 });
    // (Its B is on the fifth string and on the second: one of the two.)
    expect(strayFrom(CHORD_SHAPES.Em!, 0)).toEqual({ strings: [5, 2], frets: 1 });
    // A string that the chord leaves out and that was strummed along.
    expect(strayFrom(CHORD_SHAPES.D!, 4)).toEqual({ strings: [6], frets: null });
    // A clap or a voice is no chord at all.
    const noise = hiss(new Float32Array(0.4 * RATE), 0.2, 5);
    expect(wasChord(notesIn(noise, RATE), 'Em', CHORDS).verdict).toBe('none');
  });
});

describe('strums that ring into each other', () => {
  // How much a microphone gives is anybody's guess, so everything is heard twice: as it comes
  // through a strong microphone, and through one that gives a thirtieth of that.
  it.each([1, 0.03])(
    'finds each one under the click of the metronome, and counts every change (microphone at %s)',
    (microphone) => {
      for (const [index, [a, b]] of [GUITAR_CHANGES[0]!, GUITAR_CHANGES[7]!].entries()) {
        const random = seeded(index + 5);
        const seconds = 12;
        const sound = new Float32Array(seconds * RATE);
        const at: number[] = [];
        for (let t = 0.5, n = 0; t < seconds - 2; n += 1) {
          const notes = notesOfChord(n % 2 === 0 ? a : b);
          const one = strum(notes, 2.5, {
            seed: n * 3 + index,
            across: 0.015 + random() * 0.03,
            off: notes.map(() => (random() * 2 - 1) * 10),
            where: 0.12 + random() * 0.1,
            level: (0.2 + random() * 0.15) * microphone,
          });
          lay(sound, one, t);
          at.push(t * 1000);
          // From 46 to 120 changes a minute.
          t += 0.5 + random() * 0.8;
        }
        // The click twice a second, as loud as the guitar.
        for (let c = 0; c < seconds * 2; c += 1)
          lay(sound, renderClick(RATE, c % 4 === 0, 0.3 * microphone), c / 2);
        hiss(sound, 0.003 * microphone, index);

        const ear = new StrumEar(RATE);
        const counter = new ChangeCounter([a, b]);
        const starts: number[] = [];
        for (let i = 0; i + 512 <= sound.length; i += 512) {
          const heard = ear.push(sound.subarray(i, i + 512), ((i + 512) / RATE) * 1000);
          starts.push(...heard.starts);
          for (const one of heard.strums) counter.take(one);
        }
        expect(starts).toHaveLength(at.length);
        at.forEach((want, i) => {
          expect(starts[i]! - want).toBeGreaterThan(-10);
          expect(starts[i]! - want).toBeLessThan(60);
        });
        expect(counter.changes).toBe(at.length - 1);
        expect(counter.unclear).toBe(0);
      }
    },
  );

  it('takes a squeak of fingers between two chords for no strum', () => {
    const [a, b] = GUITAR_CHANGES[2]!;
    const sound = new Float32Array(10 * RATE);
    let strums = 0;
    for (let t = 1; t < 8; t += 1, strums += 1) {
      lay(
        sound,
        strum(notesOfChord(strums % 2 === 0 ? a : b), 2.5, { seed: strums, level: 0.3 }),
        t,
      );
      // On the way to the next chord, and as loud as the strum.
      lay(sound, squeak(0.3, strums), t + 0.6);
    }
    hiss(sound, 0.003);
    const ear = new StrumEar(RATE);
    const counter = new ChangeCounter([a, b]);
    let starts = 0;
    let read = 0;
    for (let i = 0; i + 512 <= sound.length; i += 512) {
      const heard = ear.push(sound.subarray(i, i + 512), ((i + 512) / RATE) * 1000);
      starts += heard.starts.length;
      read += heard.strums.length;
      for (const one of heard.strums) counter.take(one);
    }
    // Each squeak is a sudden sound, and is found as one; none of them brought a note.
    expect(starts).toBe(strums * 2);
    expect(read).toBe(strums);
    expect(counter.changes).toBe(strums - 1);
    expect(counter.unclear).toBe(0);
  });
});

describe('strumming patterns', () => {
  it('counts the eight swings of a bar and says which touch the strings', () => {
    const swings = swingsOf('D-DU-UDU');
    expect(swings.map((swing) => swing.count).join(' ')).toBe('1 & 2 & 3 & 4 &');
    expect(swings.map((swing) => (swing.sounds ? swing.way : '-'))).toEqual([
      'down',
      '-',
      'down',
      'up',
      '-',
      'up',
      'down',
      'up',
    ]);
  });

  it('lays every pattern of the catalogue out in time', () => {
    expect(strumRhythm('D-DU-UDU', 2)).toBe('B B/2 B B/2 B/2 B/2 | B B/2 B B/2 B/2 B/2 |');
    for (const { slots } of STRUM_PATTERNS) {
      const timeline = patternTimeline('4/4', strumRhythm(slots, 4), 60);
      const eighths = [...slots].flatMap((slot, i) => (slot === '-' ? [] : [i]));
      expect(timeline.onsets.map((onset) => onset.ms)).toEqual(
        [0, 1, 2, 3].flatMap((bar) => eighths.map((i) => bar * 4000 + i * 500)),
      );
    }
    expect(() => strumRhythm('-D-D-D-D', 1)).toThrow();
  });
});
