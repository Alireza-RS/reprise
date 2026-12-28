// The map of a solo: its breaths, where each comes home, how high it climbs,
// how much of it is silence, and the places by which one finds one's way. The
// made-up singer is the one of solo.test.ts, whose every note is known.

import { describe, expect, it } from 'vitest';
import { fineLine } from '../src/engine/solo/fine';
import { phrasesOf, type Span } from '../src/engine/solo/phrases';
import {
  breathsIn,
  endsAt,
  homecomingIn,
  passageOf,
  placesOf,
  roomAt,
  silenceIn,
  stretchIn,
  topOf,
  type Breath,
} from '../src/engine/solo/places';
import { knownOf } from '../src/engine/solo/solo';
import { DARAMAD, solo, type Part } from './helpers/avaz';
import { RATE } from './helpers/voice';

const HOME = 57.2;

/** A solo as the app hears it. */
function heard(parts: readonly Part[]) {
  const made = solo(parts, { home: HOME, singer: { breath: 0.2 } });
  const line = fineLine(made.sound, RATE);
  const phrases = phrasesOf(line, made.seconds);
  const known = knownOf(line, { title: 'Blue Lamp', added: 0, seconds: made.seconds, phrases });
  return { made, known, phrases, breaths: breathsIn(known, made.seconds) };
}

const { made, known, phrases, breaths } = heard(DARAMAD);
const home = known.home!;

describe('the map of a solo', () => {
  it('has every breath in it, with the notes held in it and the leaps of its tahrir', () => {
    expect(breaths.map(({ span }) => span)).toEqual(phrases);
    for (const { span, sung } of breaths) {
      expect(sung[0]).toBeGreaterThanOrEqual(span[0]);
      expect(sung[1]).toBeLessThanOrEqual(span[1]);
    }
    const flips = breaths.map(
      ({ span }) => made.flips.filter(({ at }) => at > span[0] && at < span[1]).length,
    );
    expect(flips).toEqual([0, 6, 13, 0, 0]);
    expect(breaths.map(({ leaps }) => leaps)).toEqual(flips);
  });

  it('knows which breaths come home, and from where on that is to be heard', () => {
    expect(breaths.map((one) => endsAt(one, home))).toEqual([true, false, false, false, true]);
    expect(homecomingIn(breaths[1]!, home)).toBeNull();
    // The last of them comes from the note above. It is heard from there on, and to its end.
    const [from, to] = homecomingIn(breaths[4]!, home)!;
    const last = made.held.at(-1)!;
    expect(last.at - from).toBeGreaterThan(1);
    expect(last.at - from).toBeLessThan(2);
    expect(to).toBe(breaths[4]!.span[1]);
  });

  it('finds the height of a breath in a note that is held, and not in what tahrir touches', () => {
    // The third breath stays on the fourth note over the home note, and its leaps go six keys above that.
    const top = topOf(breaths[2]!)!;
    const highest = Math.max(...made.held.map(({ midi }) => midi));
    expect(Math.abs(top.midi - highest)).toBeLessThan(1.6);
    expect(Math.max(...made.flips.map(({ midi }) => midi)) - top.midi).toBeGreaterThan(4);
  });

  it('measures the silence between the breaths, and not what comes before and after', () => {
    const pauses = DARAMAD.reduce((sum, one) => sum + ('breath' in one ? one.breath : 0), 0);
    const first = made.tones[0]!.at;
    expect(Math.abs(silenceIn(breaths) - pauses / (made.end - first))).toBeLessThan(0.03);
    expect(silenceIn([])).toBe(0);
  });

  it('names its places in the order in which they come', () => {
    const places = placesOf(breaths, home);
    expect(places.map(({ where, breath }) => [where, breath])).toEqual([
      ['first', 0],
      ['held', 1],
      ['leaps', 2],
      ['top', 2],
      ['back', 4],
    ]);
    // (The voice stays on that note while it leaps: 1.5 seconds, and then six leaps long.)
    const held = places.find(({ where }) => where === 'held')!;
    expect(held.much).toBeGreaterThan(2.2);
    expect(held.much).toBeLessThan(2.8);
    expect(places.find(({ where }) => where === 'leaps')!.much).toBe(13);
    for (const { span, breath } of places) {
      expect(span[0]).toBeGreaterThanOrEqual(breaths[breath]!.span[0]);
      expect(span[1]).toBeLessThanOrEqual(breaths[breath]!.span[1]);
    }
  });

  it('says only what there is: no tahrir where nothing leaps, no height where nothing climbs', () => {
    const plain = heard([
      { rung: 1, long: 1.2 },
      { rung: 0, long: 1.5 },
      { breath: 0.9 },
      { rung: 0, long: 2 },
    ]);
    const own = { ...plain.known, home: HOME + 2.1 };
    const named = placesOf(plain.breaths, plain.known.home ?? own.home).map(({ where }) => where);
    expect(named).toContain('first');
    expect(named).not.toContain('leaps');
    expect(placesOf([], HOME)).toEqual([]);
    // (Nor does it break on a breath in which no note was held.)
    const bare: Breath = { span: [0, 1], sung: [0, 1], notes: [], last: null, leaps: 0 };
    expect(placesOf([bare], HOME).map(({ where }) => where)).toEqual(['first']);
    expect(topOf(bare)).toBeNull();
    expect(endsAt(bare, HOME)).toBe(false);
  });

  it('cuts any stretch out as if it were a phrase, its times counted from where it begins', () => {
    const [from, to] = [breaths[2]!.span[0], breaths[3]!.span[1]] as const;
    const passage = passageOf(known, [from, to]);
    expect(passage.seconds).toBeCloseTo(to - from);
    expect(passage.line[0]!.ms).toBeGreaterThanOrEqual(0);
    expect(passage.line.at(-1)!.ms).toBeLessThanOrEqual(1000 * (to - from));
    expect(passage.flips).toHaveLength(13);
    expect(passage.notes.length).toBeGreaterThan(4);
    for (const note of passage.notes) {
      expect(note.from).toBeGreaterThanOrEqual(0);
      expect(note.to).toBeLessThanOrEqual(1000 * (to - from) + 1);
    }
    // What lies beyond the end of a recording is empty, and no reason to stop.
    expect(passageOf(known, [900, 910])).toMatchObject({ line: [], flips: [], notes: [] });
  });

  it('finds the breaths of a stretch again, and leaves room for another only where none is taken', () => {
    const span: Span = [breaths[1]!.span[0], breaths[3]!.span[1]];
    expect(stretchIn(breaths, span)).toEqual([1, 3]);
    expect(stretchIn(breaths, [900, 910])).toBeNull();
    const isTaken = [false, false, true, true, false, false, true];
    expect(isTaken.map((_, k) => roomAt(k, isTaken))).toEqual([
      [0, 1],
      [0, 1],
      null,
      null,
      [4, 5],
      [4, 5],
      null,
    ]);
    expect(roomAt(-1, isTaken)).toBeNull();
    expect(roomAt(3, [false, false, false, false])).toEqual([0, 3]);
  });
});
