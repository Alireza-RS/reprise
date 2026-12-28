import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { madeUpBeat, madeUpFlow } from '../e2e/madeup';
import { EXAMPLE, EXAMPLE_ID } from '../src/content/verses';
import {
  beatOfFile,
  beatOfOwn,
  BEATS,
  bpmOf,
  fileOf,
  turned,
  type OwnBeat,
} from '../src/engine/beats/beats';
import { beginsOf, cutToBars, findBeat } from '../src/engine/beats/find';
import { abcOfFlow, inHalves, recordOfFlow, type Flow } from '../src/engine/beats/flows';
import { performAllNotes } from '../src/engine/score/score';
import { builtInSongs, loadSong } from '../src/engine/songs/library';
import { beatUnder, pieceOfBeat, pieceOfVerse } from '../src/features/songs/beats';

const RATE = 22_050;
const verse = (flow: Flow, id = 'a') => loadSong(recordOfFlow(id, flow, 'mine'));
const EXAMPLE_SONG = verse(EXAMPLE, EXAMPLE_ID);

describe('the beats that come with the app', () => {
  it('have a file for every instrument, and strokes that lie within their round', () => {
    for (const beat of BEATS)
      for (const { id, spots } of beat.parts) {
        const file = fileOf(beat.id, id);
        expect(existsSync(`borrowed/beats/${file.replace('beat-', '')}.mp3`), file).toBe(true);
        expect(beatOfFile(file)).toBe(beat);
        expect(spots.length, file).toBeGreaterThan(0);
        expect(
          spots.every(({ at }, i) => at >= (spots[i - 1]?.at ?? 0)),
          file,
        ).toBe(true);
        expect(spots.at(-1)!.at, file).toBeLessThan(beat.long);
      }
    // None of them is called as a song is, or two would have one address.
    const songs = builtInSongs().map(({ id }) => id);
    expect(BEATS.filter(({ id }) => songs.includes(id))).toEqual([]);
  });

  it('go round at their own speed, and faster or slower only as far as counting asks for', () => {
    const skip = BEATS.find(({ id }) => id === 'skip-the-one')!;
    expect(turned(skip, 88)).toEqual({ rate: 1, bars: 8 });
    expect(turned(skip, 44)).toEqual({ rate: 1, bars: 4 });
    expect(turned(skip, 96).rate).toBeCloseTo(96 / bpmOf(skip), 9);
    const piece = pieceOfBeat({ beat: skip });
    expect(piece.bars.map(({ number }) => number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(piece).toMatchObject({ isRound: true, seconds: skip.long, home: 'beat/skip-the-one' });
  });
});

describe('a sound file of one’s own', () => {
  it('goes round from bar line to bar line, for the app hears how fast it goes and where its bars begin', () => {
    const sound = new Float32Array(Math.round(0.4 * RATE) + madeUpBeat(91).length);
    sound.set(madeUpBeat(91), Math.round(0.4 * RATE));
    const seconds = sound.length / RATE;
    const found = cutToBars(findBeat(beginsOf(sound, RATE))!, seconds);
    expect(found.bpm).toBeCloseTo(91, 1);
    expect(Math.abs(found.first - 0.4)).toBeLessThan(0.015);
    const own: OwnBeat = { title: 'Loop', file: 'x', seconds, bytes: 9, added: 1, ...found };
    const beat = beatOfOwn('k', own);
    expect(beat.bars).toBe(8);
    expect(beat.long).toBeCloseTo((32 * 60) / 91, 1);
    // Without a steady beat all of it goes round.
    expect(beatOfOwn('k', { ...own, sure: 0 })).toMatchObject({ from: 0, long: seconds });
  });
});

describe('a verse that an earlier version kept', () => {
  it('is a song with every syllable where it was, its words under it, and what was said of them', () => {
    const { score, spoken } = EXAMPLE_SONG;
    const slots = performAllNotes(score, 0).map(
      ({ startTick }) => (16 * startTick) / score.barTicks,
    );
    expect(slots).toEqual(EXAMPLE.syllables.map(({ slot }) => slot));
    expect(
      performAllNotes(score, 0)
        .map(({ note }) => note.lyric)
        .slice(0, 13)
        .join(' '),
    ).toBe('Four beats cut in four, that is a floor with six teen doors.');
    expect(score.tempoBpm).toBe(88);
    expect(spoken).toMatchObject({ beat: 'skip-the-one' });
    // In threes too, without words, and with a name that would break the notation if it were taken as it is.
    const odd = madeUpFlow(2, {
      ...{ cut: 3, words: '', title: 'One\nK:G' },
      syllables: [{ slot: 1 }, { slot: 5 }, { slot: 6 }, { slot: 13 }],
    });
    const { score: threes } = verse(odd);
    expect(
      performAllNotes(threes, 0).map(({ startTick }) => (12 * startTick) / threes.barTicks),
    ).toEqual([1, 5, 6, 13]);
    expect(abcOfFlow(odd)).toContain('T:One K:G\n');
  });

  it('is written in half bars for a narrow page, and every note is found again there', () => {
    const { score } = EXAMPLE_SONG;
    const { abc, charAt } = inHalves(score)!;
    expect(abc.split('\n').filter((line) => /\|\]?$/.test(line))).toHaveLength(4);
    const places = score.notes.map(({ startChar }) => charAt(startChar)!);
    expect(places.every((at, i) => abc[at] === 'B' && at > (places[i - 1] ?? 0))).toBe(true);
    const long = verse(madeUpFlow(40)).score;
    const some = inHalves(long, { from: 16, many: 16 })!;
    expect(some.abc.match(/\|/g)).toHaveLength(16);
    expect(some.abc).not.toContain('|]');
    const inSome = long.notes.filter(({ startChar }) => some.charAt(startChar) !== null);
    expect([...new Set(inSome.map(({ bar }) => bar))]).toEqual(
      long.bars.slice(16, 32).map(({ number }) => number),
    );
    // What lies on no such place stays as it is written.
    expect(inHalves(loadSong(builtInSongs()[0]!).score)).toBeNull();
  });

  it('goes round over its beat, both in step, and lights up syllable by syllable', () => {
    const piece = pieceOfVerse(EXAMPLE_SONG);
    // Four bars over a beat of eight: it is said twice.
    const slot = piece.seconds / (8 * 16);
    expect(piece.words!.map(({ at }) => Math.round(at / slot))).toEqual(
      [0, 64].flatMap((later) => EXAMPLE.syllables.map((one) => one.slot + later)),
    );
    expect(piece.bars.map(({ number }) => number)).toEqual([1, 2, 3, 4, 1, 2, 3, 4]);
    expect(piece.words![0]).toMatchObject({ word: 'Four', isStressed: true, rhyme: 'A' });
    // The snare of the beat falls on two and four of the verse.
    const snare = piece.parts.find(({ id }) => id === 'snare')!.spots.map(({ at }) => at / slot);
    for (const place of [4, 12, 20])
      expect(Math.min(...snare.map((at) => Math.abs(at - place)))).toBeLessThan(0.35);
  });

  it('longer than its beat has the beat go round under it, from the bar on that it was begun on', () => {
    const song = verse(madeUpFlow(18, { beat: 'soul-sample', beatBar: 2, bpm: 73.1 }));
    const piece = pieceOfVerse(song);
    const { beat } = beatUnder(song);
    expect(piece.bars).toHaveLength(24);
    expect(piece.words).toHaveLength(song.score.notes.length);
    const kick = (id: string) => piece.parts.find((part) => part.id === id)!.spots;
    const bar = beat.long / beat.bars;
    const first = beat.parts
      .find(({ id }) => id === 'kick')!
      .spots.filter(({ at }) => at >= 2 * bar);
    expect(kick('kick')[0]!.at).toBeCloseTo((first[0]!.at - 2 * bar) / turned(beat, 73.1).rate, 6);
    expect(kick('kick').at(-1)!.at).toBeGreaterThan(23 * bar);
  });

  it('whose beat is gone gets the one of the app that is nearest to its speed', () => {
    for (const [bpm, beat] of [
      [null, 'boombap'],
      [90, undefined],
      [76, 'own-gone'],
    ] as const) {
      const flow = madeUpFlow(4, { ...(bpm ? { bpm } : {}), ...(beat ? { beat } : {}) });
      const near = beatUnder(verse(flow)).beat;
      expect(near.id).toBe(bpm === 76 ? 'hard-piano' : 'skip-the-one');
    }
  });
});
