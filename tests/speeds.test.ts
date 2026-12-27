import { describe, expect, it } from 'vitest';
import { readSongFile } from '../src/engine/files/read';
import { readAbc, writeSheet } from '../src/engine/score/abc';
import { putBarLine, setMeter, takeBarLine, takeOutBar } from '../src/engine/score/edit';
import { clockOf } from '../src/engine/score/pace';
import { parseScore, tempoOf, TICKS_PER_QUARTER as Q } from '../src/engine/score/score';
import { someBars, type Sheet } from '../src/engine/score/sheet';
import { demandsOf } from '../src/engine/songs/demands';
import { asPlayed, songAsPlayed } from '../src/features/songs/player';
import { midiOf } from './helpers/midi';
import { museScoreOf } from './helpers/musescore';
import { musicXmlOf } from './helpers/musicxml';

// A piece that changes its speed on the way: a slow beginning, then twice as
// fast from the third bar on, and a last bar that broadens in its middle.

const BARS = 'c4 | d4 | e f g a | b a g f | e d c B | c4 | G4 | c2 c2 |]';
const PLAIN = readAbc(`X:1\nT:Slow, then quick\nM:4/4\nL:1/4\nQ:1/4=60\nK:C\n${BARS}\n`);
const withPaces = (paces: Record<number, Sheet['bars'][number]['paces']>): Sheet => ({
  ...PLAIN,
  bars: PLAIN.bars.map((bar, b) => (paces[b] ? { ...bar, paces: paces[b] } : bar)),
});
const PIECE = withPaces({ 2: [{ at: 0, times: 2 }], 7: [{ at: 2 * Q, times: 0.5 }] });
/** When each bar begins: two slow ones of four seconds, five quick ones of two. */
const STARTS = [0, 4, 8, 10, 12, 14, 16, 18];

const pacesIn = (sheet: Sheet) =>
  sheet.bars.flatMap(({ paces = [] }, b) => paces.map(({ at, times }) => [b, at / Q, times]));
const known = (abc: string) => {
  const score = parseScore(abc);
  return { score, said: score.voices.map(() => ({ name: '' })), isGuitar: false };
};

describe('a piece that changes its speed', () => {
  it('is read from its file with every change, whatever kind it is, and keeps them in its text', async () => {
    const text = (it: string) => new TextEncoder().encode(it);
    for (const data of [midiOf(PIECE), text(musicXmlOf(PIECE)), text(museScoreOf(PIECE))]) {
      const got = await readSongFile(data, '');
      if (got.kind !== 'songs') throw new Error(got.kind);
      const { sheet } = got.songs[0]!;
      expect([sheet.tempo, pacesIn(sheet)]).toEqual([60, pacesIn(PIECE)]);
    }
    const { abc } = writeSheet(PIECE);
    expect(pacesIn(readAbc(abc))).toEqual(pacesIn(PIECE));
    // The bars where nothing changes say nothing, and neither does a piece with one speed.
    expect(writeSheet(PLAIN).abc).not.toContain('paces');
    const spoilt = abc.replace(/(reprise-paces )\[\[2/, '$1[["x"');
    expect(pacesIn(readAbc(spoilt))).toEqual([]);
  });

  it('is played so, as a page and as a song of the library', () => {
    for (const its of [asPlayed(PIECE), songAsPlayed(known(writeSheet(PIECE).abc))]) {
      expect(its.bars.map(({ at }) => Math.round(at * 100) / 100)).toEqual(STARTS);
      // Its last note but one takes a second, and the last one two. The page says itself how it ends.
      const last = its.events.slice(-2).map(({ at }) => Math.round(at * 10) / 10);
      expect(last).toEqual([18, 19]);
    }
    // Whoever sings a line of it does so at one speed.
    const steady = songAsPlayed(known(writeSheet(PIECE).abc), true);
    expect(steady.bars.map(({ at }) => Math.round(at))).toEqual([0, 4, 8, 12, 16, 20, 24, 28]);
  });

  it('goes as fast once it was written down, whatever time it is in', () => {
    const quarters = (abc: string) => {
      const { tempoBpm, beatTicks } = parseScore(abc);
      return (tempoBpm * beatTicks) / Q;
    };
    // (Six quarters are six beats here. The engraver's own count takes three of them for one.)
    for (const meter of ['6/4', '9/4', '12/16', '6/8', '3/8', '5/8', '2/2']) {
      const abc = `X:1\nM:${meter}\nL:1/8\nQ:1/4=90\nK:C\nc2 d2 e2 |\n`;
      const again = writeSheet(readAbc(writeSheet(readAbc(abc)).abc)).abc;
      expect([meter, quarters(abc), quarters(again)]).toEqual([meter, 90, 90]);
    }
  });

  it('begins again as it began where it is repeated', () => {
    const bars = [{ length: 4 }, { length: 4, paces: [{ at: 2, times: 2 }] }];
    const clock = clockOf(bars, [0, 1, 0, 1], 1);
    expect([4, 6, 8, 12, 14, 16].map(clock)).toEqual([4, 6, 7, 11, 13, 14]);
  });

  it('is practised in each passage at the speed that it has there', () => {
    const { score } = known(writeSheet(PIECE).abc);
    expect([tempoOf(score, 1, 2), tempoOf(score, 3, 4), tempoOf(score, 7, 7)]).toEqual([
      60, 120, 120,
    ]);
    // All of it: the quick part is the longer one.
    expect(tempoOf(score)).toBe(120);
    // The quarters of the quick part are what is hard about it, not those of the beginning.
    const quick = { ...PIECE, tempo: 160 };
    expect(demandsOf(quick).hard.join()).toContain('quick notes, up to 5 in a second');
  });

  it('keeps the changes where they are heard when its bars are changed', () => {
    const at = (bar: number, event = -1) => ({ voice: 0, bar, event });
    // The bar with which it gets faster goes: the next one is as fast.
    expect(pacesIn(takeOutBar(PIECE, at(2)).sheet)).toEqual([
      [2, 0, 2],
      [6, 2, 0.5],
    ]);
    const cut = putBarLine(PIECE, at(7, 0)).sheet;
    expect(pacesIn(cut)).toEqual([
      [2, 0, 2],
      [8, 0, 0.5],
    ]);
    expect(pacesIn(takeBarLine(cut, 7)!)).toEqual(pacesIn(PIECE));
    const inTwo = setMeter(PIECE, { num: 2, den: 4 });
    expect(pacesIn(inTwo)).toEqual([
      [4, 0, 2],
      [15, 0, 0.5],
    ]);
    // A passage by itself begins as fast as the piece goes there.
    const part = someBars(PIECE, 4, 7);
    expect([part.tempo, pacesIn(part)]).toEqual([120, [[3, 2, 0.25]]]);
  });
});
