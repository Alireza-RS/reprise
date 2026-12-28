import { describe, expect, it } from 'vitest';
import { readAbc } from '../src/engine/score/abc';
import { leadersOf } from '../src/engine/score/lead';
import type { Sheet } from '../src/engine/score/sheet';
import { withNames } from '../src/engine/score/who';
import {
  firstView,
  seenOf,
  staffOf,
  viewAt,
  whoIsSeen,
  type View,
} from '../src/engine/songs/views';

// What is seen of a piece in a few bars of print: the notes of whoever has the
// tune, and never the rests of somebody who waits.

const TUNE = 'G A B c';
const REST = 'z4';

/** A page of several players, each with one word for every bar. */
function pageOf(players: Record<string, readonly string[]>): Sheet {
  const names = Object.keys(players);
  const voices = names.map((_, v) => `V:${v + 1} clef=treble`).join('\n');
  const lines = Object.values(players).map((bars, v) => `[V:${v + 1}] ${bars.join(' | ')} |]`);
  const sheet = readAbc(
    `X:1\nM:4/4\nL:1/4\n%%score ${names.map((_, v) => v + 1).join(' | ')}\nK:C\n${voices}\n${lines.join('\n')}\n`,
  );
  return withNames({
    ...sheet,
    voices: sheet.voices.map((voice, v) => ({ ...voice, name: names[v]! })),
  });
}

const times = (count: number, bar: string) => Array.from({ length: count }, () => bar);

describe('who has the tune', () => {
  it('goes from one player to the other', () => {
    const sheet = pageOf({
      Flute: [...times(4, TUNE), ...times(4, REST)],
      Violin: [...times(4, 'C4'), ...times(4, TUNE)],
    });
    expect(leadersOf(sheet)).toEqual([0, 0, 0, 0, 1, 1, 1, 1]);
  });

  it('is somebody else once a player is switched off', () => {
    const sheet = pageOf({ Flute: times(4, TUNE), Violin: times(4, 'C4') });
    expect(leadersOf(sheet, { silent: [0] })).toEqual([1, 1, 1, 1]);
  });
});

describe('what is seen', () => {
  const song = pageOf({
    Voice: [...times(4, REST), ...times(4, TUNE), ...times(8, REST), ...times(4, TUNE)],
    Piano: [...times(4, TUNE), ...times(4, 'C4'), ...times(8, TUNE), ...times(4, 'C4')],
  });

  it('begins where the part has its first note', () => {
    expect(firstView(song, [0], 4)).toEqual({ from: 4, to: 7, voices: [0] });
    expect(firstView(song, [1], 4)).toEqual({ from: 0, to: 3, voices: [1] });
    // Notes before the first full bar are not counted.
    const early = readAbc('X:1\nM:4/4\nL:1/4\nK:C\nG | c d e f | g4 | c4 | d4 | c4 |]\n');
    expect(firstView(early, [0], 4)).toEqual({ from: 0, to: 4, voices: [0] });
  });

  it('is whoever plays while the singer waits, and the singer who comes in', () => {
    const rest = firstView(song, staffOf(song, 0), 4);
    const seen = seenOf(song, rest);
    const at = (bar: number) => viewAt(seen, rest, bar, 4);
    expect(at(0)).toEqual({ from: 0, to: 3, voices: [1] });
    expect(at(5)).toBe(rest);
    expect(at(8)).toEqual({ from: 8, to: 11, voices: [1] });
    expect(at(15)).toEqual({ from: 12, to: 15, voices: [1] });
    expect(at(19)).toEqual({ from: 16, to: 19, voices: [0] });
  });

  it('does not hop away for a rest of one bar', () => {
    const sheet = pageOf({
      Voice: [TUNE, TUNE, REST, TUNE, TUNE, TUNE],
      Piano: times(6, TUNE),
    });
    expect(leadersOf(sheet, { hops: 5 })).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('stays with the part that somebody looks at closely while it plays', () => {
    const sheet = pageOf({
      Violin: times(8, TUNE),
      Cello: [...times(4, 'C2 E2'), ...times(4, REST)],
    });
    const rest = firstView(sheet, [1], 8);
    expect(seenOf(sheet, rest).at(0)).toEqual([0]);
    const looked = seenOf(sheet, rest, { isLookedAt: true });
    expect(looked.slice(0, 4)).toEqual(times(4, '').map(() => [1]));
    expect(looked.at(-1)).toEqual([0]);
  });

  it('turns pages that are full enough, whatever the length', () => {
    for (let long = 1; long <= 40; long += 1)
      for (const turns of [4, 8]) {
        const mine = [0];
        const rest: View = { from: 0, to: 1, voices: [1] };
        const seen = [rest.voices, rest.voices, ...Array.from({ length: long }, () => mine)];
        let last: View = { from: 0, to: 1, voices: mine };
        for (let bar = 2; bar < seen.length; bar += 1) {
          const view = viewAt(seen, rest, bar, turns);
          expect(view.from <= bar && bar <= view.to, `${long} bars, bar ${bar}`).toBe(true);
          expect(view.to - view.from).toBeLessThan(turns);
          if (view.from !== last.from) expect(view.from).toBe(last.to + 1);
          last = view;
        }
        expect(last.to).toBe(long + 1);
      }
  });

  it('says whose notes they are', () => {
    const many = pageOf({ 'Violin I': [TUNE], 'Violin II': [TUNE] });
    expect(whoIsSeen(many, [1])).toBe('Violin 2');
    const alone = readAbc('X:1\nM:4/4\nL:1/4\nK:C\nC4 |]\n');
    expect(whoIsSeen(alone, [0])).toBe('');
    const piano = {
      voices: ['Voice', 'Piano, right hand', 'Piano, left hand'].map((called, staff) => ({
        ...alone.voices[0]!,
        staff,
        called,
      })),
    };
    expect(whoIsSeen(piano, [1, 2])).toBe('Piano');
    expect(whoIsSeen(piano, [2])).toBe('Piano, left hand');
  });
});
