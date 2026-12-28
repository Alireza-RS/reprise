import { describe, expect, it } from 'vitest';
import { readAbc } from '../src/engine/score/abc';
import { leadersOf } from '../src/engine/score/lead';
import type { Sheet } from '../src/engine/score/sheet';
import { withNames } from '../src/engine/score/who';
import {
  firstView,
  playersIn,
  seenOf,
  staffOf,
  viewAt,
  whoIsSeen,
  type Laying,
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

/** A piece in which every line holds two bars. */
const twosOf = (bars: number, lines: number): Laying => ({
  linesFrom: (_, from) =>
    Array.from({ length: Math.ceil((bars - from) / 2) }, (__, line) => from + 2 * line),
  linesOf: () => lines,
});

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

  const laying = twosOf(20, 2);

  it('begins where the part has its first note, and ends with a full line', () => {
    expect(firstView(song, [0], laying)).toEqual({ from: 4, to: 7, voices: [0] });
    expect(firstView(song, [1], laying)).toEqual({ from: 0, to: 3, voices: [1] });
    const all = twosOf(20, Infinity);
    expect(firstView(song, [0], all)).toEqual({ from: 4, to: 19, voices: [0] });
  });

  it('is whoever plays while the singer waits, and the singer who comes in', () => {
    const rest = firstView(song, staffOf(song, 0), laying);
    const seen = seenOf(song, rest.voices);
    const at = (bar: number) => viewAt(seen, rest, bar, laying);
    expect(at(0)).toEqual({ from: 0, to: 3, voices: [1] });
    expect(at(5)).toEqual(rest);
    expect(at(8)).toEqual({ from: 8, to: 11, voices: [1] });
    expect(at(15)).toEqual({ from: 14, to: 17, voices: [1] });
    expect(at(19)).toEqual({ from: 16, to: 19, voices: [0] });
  });

  it('does not hop away for a rest of one bar', () => {
    const sheet = pageOf({
      Voice: [TUNE, TUNE, REST, TUNE, TUNE, TUNE],
      Piano: times(6, TUNE),
    });
    expect(leadersOf(sheet, { hops: 5 })).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('has the line that sounds at its top, until the last lines are reached, and is always full', () => {
    for (let long = 1; long <= 24; long += 1)
      for (const lines of [1, 2, 3, 4]) {
        const mine = [0];
        // Two bars of somebody else, and then one's own: all of them, or only the first ones at rest.
        const others: View = { from: 0, to: 1, voices: [1] };
        const own: View = { from: 2, to: Math.min(long, 2 * lines) + 1, voices: mine };
        const seen = [others.voices, others.voices, ...Array.from({ length: long }, () => mine)];
        const all = Math.ceil(long / 2);
        for (const rest of [others, own])
          for (let bar = 2; bar < seen.length; bar += 1) {
            const view = viewAt(seen, rest, bar, twosOf(seen.length, lines));
            const line = Math.min((bar - 2) >> 1, Math.max(0, all - lines));
            const from = 2 + 2 * line;
            const to = Math.min(long + 1, from + 2 * lines - 1);
            expect(view, `${long} bars, bar ${bar}`).toEqual({ from, to, voices: mine });
          }
      }
  });

  it('stays as it is where all lines are seen, and goes away from them only for somebody else', () => {
    const [mine, others] = [[0], [1]];
    const all = twosOf(20, Infinity);
    const rest: View = { from: 2, to: 19, voices: mine };
    const seen = Array.from({ length: 20 }, (_, b) => (b === 6 || b === 7 ? others : mine));
    for (const bar of [2, 5, 8, 19]) expect(viewAt(seen, rest, bar, all)).toEqual(rest);
    expect(viewAt(seen, rest, 6, all)).toEqual({ from: 6, to: 19, voices: others });
    // For a moment only, and still as many lines.
    const few: View = { from: 0, to: 3, voices: mine };
    expect(viewAt(seen, few, 7, laying)).toEqual({ from: 6, to: 9, voices: others });
    expect(viewAt(seen, few, 8, laying)).toEqual({ from: 8, to: 11, voices: mine });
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

  it('knows everybody whose notes can be chosen', () => {
    const song = readAbc(
      'X:1\nM:4/4\nL:1/4\n%%score 1 | {2 3}\nK:C\nV:1\nV:2\nV:3 clef=bass\n[V:1] C4 |]\n[V:2] E4 |]\n[V:3] C,4 |]\n',
    );
    const names = ['Voice', 'Piano, right hand', 'Piano, left hand'];
    const voices = song.voices.map((voice, v) => ({ ...voice, called: names[v]! }));
    expect(playersIn(voices)).toEqual([
      { name: 'Voice', voices: [0] },
      { name: 'Piano', voices: [1, 2] },
    ]);
    // Nobody is offered where one of them has no name, or where one plays alone.
    expect(playersIn(song.voices)).toEqual([]);
    expect(playersIn(voices.slice(0, 1))).toEqual([]);
  });
});
