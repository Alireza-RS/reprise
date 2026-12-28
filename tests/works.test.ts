// How a piece works: a stretch of a piece as a piece of its own, what is
// counted of the birdsong in Vivaldi's "Spring", the questions of the game
// about its three violins, where the tune of the movement comes back, and
// the numbers that the lessons quote.

import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { lessonById } from '../src/content/lessons';
import {
  AFTER_THE_BIRDS,
  BIRDS,
  ODE,
  SPRING_POEM,
  SPRING_TUNE,
  SUBJECTS,
} from '../src/content/works';
import { readSongFile } from '../src/engine/files/read';
import type { Piece, Step } from '../src/engine/player/piece';
import { fromSlice, sliceOf } from '../src/engine/songs/pack';
import { readCatalogue } from '../src/engine/songs/pieces';
import { excerptOf } from '../src/engine/works/excerpt';
import { beginning } from '../src/engine/works/lines';
import { returnsOf } from '../src/engine/works/returns';
import { sentencesOf, sharedFrom, soundingAt, usualWait } from '../src/engine/works/sentences';
import {
  bundleSamples,
  furtherBy,
  gallopMoments,
  gallopSamples,
  GROW,
  growingSamples,
  grown,
  laterBy,
  PARTS,
  sameKeys,
  twoLines,
} from '../src/engine/works/tones';
import { KINDS, linesGame, longestRest, questionsOf } from '../src/engine/works/which';
import { hintsOf } from '../src/features/songs/libraries';
import { birdsongOf, type Birdsong } from '../src/features/works/birdsong';
import { phrasesOf, type Phrases } from '../src/features/works/phrasing';
import { shapeOf, type Shape } from '../src/features/works/returning';
import { endingsPressed, saidOf } from '../src/features/works/phrased';
import { beginHeard } from '../src/features/works/stretch';
import { lying, pressesOf, standing, toldOf } from '../src/features/works/told';
import { walkOf } from '../src/features/works/words';
import { heldAgainst, stepsOf, WAYS, type Way } from '../src/ui/demos/again';
import { rowOf } from '../src/ui/demos/longer';

/** A piece of three parts that only writes down what is asked of it. */
function madeUp(at: 'once' | 'later' = 'once') {
  const due: { at: 'once' | 'later'; later?: () => void } = { at };
  const asked: {
    from: number;
    silent: string[];
    long: number | undefined;
    fades: [string, Step[]][];
  }[] = [];
  const piece: Piece = {
    name: 'made up',
    title: 'Made up',
    parts: [
      {
        id: 'a',
        name: 'First',
        spots: [0, 1, 2, 3, 4, 5, 6, 7].map((at) => ({ at, dur: 0.9, high: 60 })),
      },
      {
        id: 'b',
        name: 'Second',
        spots: [
          { at: 1.5, dur: 1, high: 64 },
          { at: 5, dur: 1, high: 65 },
        ],
      },
      { id: 'c', name: 'Third', spots: [{ at: 3, dur: 1, high: 48 }] },
    ],
    bars: [0, 2, 4, 6].map((at, i) => ({ at, number: i + 1, beats: 4 })),
    seconds: 8,
    begin(from, how) {
      const mine = { from, silent: [...how.silent].sort(), long: how.cue?.long, fades: [] };
      asked.push(mine);
      // Its recordings are there at once, or only later.
      if (due.at === 'once') how.cue?.when(100);
      else due.later = () => how.cue?.when(100);
      return {
        stop() {},
        at: () => from + 0.5,
        turn() {},
        fade: (part, steps) => void (mine.fades as [string, Step[]][]).push([part, [...steps]]),
      };
    },
  };
  return { piece, asked, due };
}

describe('a stretch of a piece as a piece of its own', () => {
  it('begins at nought, has the parts that are asked for, and keeps what is left of a bar that it cuts', () => {
    const { piece } = madeUp();
    const cut = excerptOf(
      piece,
      { from: 3, to: 7 },
      { name: 'cut', title: 'Cut', parts: ['b', 'a'] },
    );
    expect(cut.seconds).toBe(4);
    expect(cut.parts.map(({ id, name }) => [id, name])).toEqual([
      ['b', 'Second'],
      ['a', 'First'],
    ]);
    expect(cut.parts[0]!.spots).toEqual([{ at: 2, dur: 1, high: 65 }]);
    expect(cut.parts[1]!.spots.map(({ at }) => at)).toEqual([0, 1, 2, 3]);
    expect(cut.bars).toEqual([
      { at: 0, number: 2, beats: 2 },
      { at: 1, number: 3, beats: 4 },
      { at: 3, number: 4, beats: 2 },
    ]);
  });

  it('plays the piece it is cut from, from there and so long, with everybody else silent', () => {
    const { piece, asked } = madeUp();
    const cut = excerptOf(
      piece,
      { from: 3, to: 7 },
      { name: 'cut', title: 'Cut', parts: ['a', 'b'] },
    );
    const how = { silent: new Set(['b']), onEnd() {}, onFail() {} };
    const running = cut.begin(1, how);
    expect(asked[0]).toMatchObject({ from: 4, silent: ['b', 'c'], long: 3 });
    expect(running.at()).toBe(1.5);
    // Somebody who wants less of it gets less, and never more than there is.
    cut.begin(1, { ...how, cue: { long: 2, when: (soonest) => soonest } });
    cut.begin(1, { ...how, cue: { long: 20, when: (soonest) => soonest } });
    expect(asked.slice(1).map(({ long }) => long)).toEqual([2, 3]);
  });

  it('brings one part forward by letting the others step back, at once and when it is begun again', () => {
    const { piece, asked } = madeUp();
    const cut = excerptOf(
      piece,
      { from: 0, to: 8 },
      { name: 'cut', title: 'Cut', parts: ['a', 'b'] },
    );
    const how = { silent: new Set<string>(), onEnd() {}, onFail() {} };
    cut.begin(0, how);
    cut.lean('b');
    expect(asked[0]!.fades).toEqual([
      ['a', [{ at: 0, level: 0.3 }]],
      ['b', [{ at: 0, level: 1 }]],
    ]);
    cut.begin(0, how);
    expect(asked[1]!.fades).toEqual(asked[0]!.fades);
    cut.lean(null);
    expect(asked[1]!.fades.slice(2)).toEqual([
      ['a', [{ at: 0, level: 1 }]],
      ['b', [{ at: 0, level: 1 }]],
    ]);
  });
});

describe('some bars of a stretch, played for a question', () => {
  const cutOf = (piece: Piece) =>
    excerptOf(piece, { from: 0, to: 8 }, { name: 'cut', title: 'Cut', parts: ['a', 'b'] });
  const on = { onEnd() {}, onFail() {} };

  it('a line that comes in is silent until its moment on the clock of the sound, and whole from then on', () => {
    for (const when of ['once', 'later'] as const) {
      const { piece, asked, due } = madeUp(when);
      const told: number[] = [];
      beginHeard(
        cutOf(piece),
        { span: { from: 2, to: 7 }, switched: { line: 'b', at: 4.5, comes: true } },
        { ...on, onDue: (at) => told.push(at) },
      );
      expect(asked[0]).toMatchObject({ from: 2, long: 5, silent: ['c'] });
      // Silent before anything sounds, however long that takes.
      expect(asked[0]!.fades[0]).toEqual(['b', [{ at: 0, level: 0 }]]);
      due.later?.();
      expect(told).toEqual([100]);
      expect(asked[0]!.fades.at(-1)).toEqual([
        'b',
        [
          { at: 0, level: 0 },
          { at: 102.5, level: 1 },
        ],
      ]);
    }
  });

  it('a line that drops out is whole until its moment, and one that is gone is silent all through', () => {
    const { piece, asked } = madeUp();
    const cut = cutOf(piece);
    beginHeard(cut, { span: { from: 2, to: 7 }, switched: { line: 'a', at: 5, comes: false } }, on);
    expect(asked[0]!.fades).toEqual([['a', [{ at: 103, level: 0 }]]]);
    beginHeard(cut, { span: { from: 2, to: 7 }, silent: ['a'] }, on);
    expect(asked[1]).toMatchObject({ silent: ['a', 'c'], fades: [] });
  });
});

describe('the sounds of the demonstrations', () => {
  it('a part that begins early is alone until the others come in', () => {
    const rate = 8000;
    const levels = [1, 0.5, 0.25];
    const tone = bundleSamples({ hz: 200, levels, early: [0, 0, 0.1], seconds: 0.5, rate });
    expect(tone).toHaveLength(0.6 * rate);
    // Before the others there is only the third part: 600 turns a second, so three in 40 samples.
    const before = tone.slice(400, 800);
    expect(Math.max(...before)).toBeGreaterThan(0.1);
    for (let i = 0; i + 40 < before.length; i += 1)
      expect(Math.abs(before[i]! - before[i + 40]!)).toBeLessThan(1e-3);
    const together = bundleSamples({ hz: 200, levels, early: [], seconds: 0.5, rate });
    expect(together).toHaveLength(0.5 * rate);
  });

  it('two tones in turn are low, high, low and a rest', () => {
    const moments = gallopMoments({ every: 0.1, rounds: 2 });
    expect(moments.map(({ at }) => Math.round(at * 10))).toEqual([0, 1, 2, 4, 5, 6]);
    expect(moments.map(({ isHigh }) => isHigh)).toEqual([false, true, false, false, true, false]);
    const sound = gallopSamples({ low: 440, keys: 7, every: 0.1, rounds: 2, rate: 8000 });
    expect(sound).toHaveLength(0.8 * 8000);
    // The rest is silent.
    expect(Math.max(...sound.slice(0.3 * 8000, 0.4 * 8000).map(Math.abs))).toBe(0);
  });

  it('two lines begin together or in turns, and move side by side or the other way', () => {
    const begins = (how: Parameters<typeof twoLines>[0]) => {
      const { upper, lower } = twoLines(how);
      return lower.filter((mine) => upper.some((its) => Math.abs(its.at - mine.at) < 1e-9)).length;
    };
    expect(begins({ isTogether: true, isAlongside: true })).toBe(9);
    expect(begins({ isTogether: false, isAlongside: true })).toBe(0);
    const side = twoLines({ isTogether: true, isAlongside: true });
    expect(side.upper.map(({ key }, i) => key - side.lower[i]!.key)).toEqual(Array(9).fill(12));
    const other = twoLines({ isTogether: true, isAlongside: false });
    const moves = (notes: { key: number }[]) =>
      notes.slice(1).map(({ key }, i) => key - notes[i]!.key);
    expect(moves(other.lower)).toEqual(moves(other.upper).map((step) => -step));
    // A sixth, an octave and a tenth: nothing that rubs.
    expect([...new Set(other.upper.map(({ key }, i) => key - other.lower[i]!.key))].sort()).toEqual(
      [12, 16, 8],
    );
  });
});

describe('the birdsong of “Spring”', () => {
  let song: Birdsong;

  beforeAll(async () => {
    const listed = readCatalogue(readFileSync('src/content/catalogue.txt', 'utf8')).find(
      ({ id }) => id === BIRDS.piece,
    )!;
    const folder = ['borrowed/mutopia', 'borrowed/mutopia-share-alike'].find((name) =>
      readFileSync(`${name}/list.txt`, 'utf8').trim().split(/\s+/).includes(BIRDS.piece),
    )!;
    const file = readFileSync(`${folder}/${sliceOf(BIRDS.piece)}`);
    const data = (await fromSlice(new Uint8Array(file), BIRDS.piece))!;
    const read = await readSongFile(data, '', hintsOf(listed));
    if (read.kind !== 'songs') throw new Error('The file has no songs.');
    song = birdsongOf(read.songs[BIRDS.page]!.sheet, {
      title: listed.title,
      by: listed.by,
      terms: listed.terms,
    });
  });

  it('is played by three violins and nobody else, and they come in one after the other', () => {
    expect(song.lines.map(({ id }) => id)).toEqual(['0', '2', '1']);
    expect(song.resting).toHaveLength(3);
    for (const part of song.piece.parts)
      expect(beginning(part.spots, song.span).length > 0, part.name).toBe(
        song.lines.some(({ id }) => id === part.id),
      );
    const firsts = song.lines.map(({ first }) => first);
    expect(firsts).toEqual([...firsts].sort((a, b) => a - b));
    expect(new Set(firsts).size).toBe(3);
    expect(song.span.to - song.span.from).toBeGreaterThan(25);
    expect(song.players).toEqual(['violin', 'violins']);
  });

  it('has the notes that the pages and the lessons count', () => {
    const [first, second, third] = song.lines;
    expect([first!.notes, second!.notes, third!.notes]).toEqual([78, 106, 79]);
    expect([second!.withFirst, second!.moments]).toEqual([28, 106]);
    expect([third!.withFirst, third!.moments]).toEqual([27, 79]);
    // All three in the same region: between the E above the treble staff's bottom line and the E an octave higher.
    expect(song.lines.map(({ low, high }) => [low, high])).toEqual([
      [76, 88],
      [76, 83],
      [76, 88],
    ]);
    // Right after it the first and the last of them have one tune, and the other begins every note with them.
    const [, secondAfter, thirdAfter] = song.linesAfter;
    expect(song.isOneAfter).toBe(true);
    expect([thirdAfter!.withFirst, thirdAfter!.moments]).toEqual([24, 24]);
    expect([secondAfter!.withFirst, secondAfter!.moments]).toEqual([22, 22]);
    const says = (id: string, text: string) =>
      expect(
        lessonById(id)!.steps.some((step) => step.text.some((one) => one.includes(text))),
        `“${id}” says: ${text}`,
      ).toBe(true);
    says(
      'following',
      `Of the ${second!.moments} notes of the violin that comes in second, ${second!.withFirst} begin together with a note of the first`,
    );
    says('counterpoint', `the very same notes, ${thirdAfter!.moments} of them`);
    says('counterpoint', `every one of the ${secondAfter!.moments} notes of the third`);
  });

  it('is walked through in five steps, and every number in them is one', () => {
    const steps = walkOf(song);
    expect(steps.map(({ title }) => title)).toEqual([
      'One bird alone',
      'Add the second',
      'Move your attention',
      'Add the third',
      'The same three as one',
    ]);
    expect(steps.map(({ heard }) => heard.length)).toEqual([1, 2, 2, 3, 3]);
    for (const { text } of steps)
      for (const one of text) expect(one).not.toMatch(/undefined|NaN| {2}/);
    expect(steps[1]!.text.join(' ')).toContain('Of the 106 notes');
  });

  it('gives the game questions for every violin at every level, and each has one answer', () => {
    const ids = song.lines.map(({ id }) => id);
    const piece = excerptOf(song.piece, song.span, { name: 'game', title: 'Game', parts: ids });
    const game = linesGame(piece, ids)!;
    expect(game.answers).toEqual(ids);
    const all = questionsOf(piece, ids);
    for (const kind of KINDS)
      for (const id of ids)
        expect(all.filter((one) => one.kind === kind && one.right === id).length).toBeGreaterThan(
          5,
        );
    const bar = (piece.bars.at(-1)!.at - piece.bars[0]!.at) / (piece.bars.length - 1);
    const spotsOf = (id: string) => piece.parts.find((part) => part.id === id)!.spots;
    for (const { right, kind, span, change } of all) {
      expect(span.to - span.from).toBeGreaterThanOrEqual(5);
      expect(span.to - span.from).toBeLessThanOrEqual(10);
      // Nobody else falls silent for long, so nobody else can be meant.
      for (const id of ids)
        if (id !== right) expect(longestRest(spotsOf(id), span)).toBeLessThanOrEqual(0.75 * bar);
      const its = beginning(spotsOf(right), span);
      if (kind === 'gone') {
        expect(its.length).toBeGreaterThanOrEqual(6);
        continue;
      }
      // The line is switched just before one of its notes, in the middle of what is played.
      expect(change).toBeGreaterThan(span.from + 1);
      expect(change).toBeLessThan(span.to - 1);
      expect(its.some(({ at }) => Math.abs(at - change - 0.02) < 1e-6)).toBe(true);
      expect(its.filter(({ at }) => at > change).length).toBeGreaterThanOrEqual(3);
      if (kind === 'out')
        expect(its.filter(({ at }) => at < change).length).toBeGreaterThanOrEqual(3);
    }
    // The same dice ask the same question.
    const roll = () => 0.5;
    expect(game.make(1, ids[0]!, roll)).toEqual(game.make(1, ids[0]!, roll));
    expect(game.make(2, ids[1]!, roll).kind).toBe('out');
    expect(game.make(3, ids[2]!, roll)).toMatchObject({ kind: 'gone', right: ids[2] });
  });
});

describe('what this part of the app says it has', () => {
  it('names the three subjects that are built, and the others as still to come', () => {
    expect(SUBJECTS.filter(({ isBuilt }) => isBuilt).map(({ id }) => id)).toEqual([
      'lines',
      'sentences',
      'shape',
    ]);
    expect(SUBJECTS).toHaveLength(8);
    expect(AFTER_THE_BIRDS.from).toEqual(BIRDS.to);
  });
});

describe('what comes back in “Spring”', () => {
  let shape: Shape;

  beforeAll(async () => {
    const listed = readCatalogue(readFileSync('src/content/catalogue.txt', 'utf8')).find(
      ({ id }) => id === SPRING_TUNE.piece,
    )!;
    const folder = ['borrowed/mutopia', 'borrowed/mutopia-share-alike'].find((name) =>
      readFileSync(`${name}/list.txt`, 'utf8').trim().split(/\s+/).includes(SPRING_TUNE.piece),
    )!;
    const file = readFileSync(`${folder}/${sliceOf(SPRING_TUNE.piece)}`);
    const data = (await fromSlice(new Uint8Array(file), SPRING_TUNE.piece))!;
    const read = await readSongFile(data, '', hintsOf(listed));
    if (read.kind !== 'songs') throw new Error('The file has no songs.');
    shape = shapeOf(read.songs[SPRING_TUNE.page]!.sheet, {
      title: listed.title,
      by: listed.by,
      terms: listed.terms,
    });
  });

  it('finds the tune seven times: the same, moved as a whole, with other steps, and most of it', () => {
    expect([shape.notes, shape.parts]).toEqual([24, 6]);
    expect(
      shape.times.map(({ again, bars }) => [bars[0], again.kind, again.moved, again.kept]),
    ).toEqual([
      [7, 'same', 0, 24],
      [10, 'same', 0, 24],
      [28, 'same', 0, 24],
      [41, 'moved', -5, 24],
      [56, 'changed', -3, 18],
      [76, 'mostly', 0, 21],
      [79, 'same', 0, 24],
    ]);
    // Everybody plays it every time, and the second time at the beginning it stands half a bar later.
    for (const time of shape.times) expect(time.playing, `bar ${time.bars[0]}`).toBe(shape.parts);
    expect(shape.times.slice(0, 2).map(({ first }) => [first.bar, first.beats])).toEqual([
      [7, 0],
      [10, 2],
    ]);
    // The first half of the opening tune is there twice and never again.
    expect(shape.firstTimes).toBe(2);
    expect([shape.firstAgain?.kind, shape.firstAgain?.kept, shape.firstAgain?.of]).toEqual([
      'mostly',
      22,
      24,
    ]);
  });

  it('comes back four times after the opening, and only the three violins play in the first stretch between', () => {
    expect(shape.opening.bars).toEqual([7, 13]);
    expect(shape.comings.map(({ bars, times }) => [...bars, times.length])).toEqual([
      [28, 31, 1],
      [41, 44, 1],
      [56, 59, 1],
      [76, 82, 2],
    ]);
    expect(shape.gaps.map(({ bars, resting }) => [...bars, resting.length])).toEqual([
      [1, 6, 0],
      [13, 27, 3],
      [31, 40, 0],
      [44, 55, 0],
      [59, 75, 0],
    ]);
    // As many stretches between as the poem has pictures, and they lie one after the other.
    expect(shape.gaps).toHaveLength(SPRING_POEM.length + 1);
    const edges = [...shape.times, ...shape.gaps]
      .map(({ span }) => span)
      .sort((a, b) => a.from - b.from);
    edges.forEach(({ from, to }, i) => {
      expect(to).toBeGreaterThan(from);
      if (i > 0) expect(from).toBeGreaterThanOrEqual(edges[i - 1]!.to - 1e-6);
    });
    expect(shape.secondHalf.from).toBeLessThan(shape.times[0]!.span.from);
    expect(shape.firstHalf.to).toBe(shape.secondHalf.from);
  });

  it('says of the plan only what is counted, on the page and in the lesson', () => {
    const told = toldOf(shape)!;
    expect(told.titles).toHaveLength(5);
    const all = [
      ...told.opening,
      told.halves,
      ...told.back,
      told.wasSecond,
      ...told.plan,
      ...told.blind,
      ...told.held.flatMap(({ hear, counted }) => [hear, counted]),
      ...shape.times.map(standing),
      ...shape.gaps.map((gap, place) => lying(gap, place, shape)),
    ];
    for (const text of all) expect(text).not.toMatch(/NaN|undefined|null|Infinity/);
    expect(told.halves).toContain('the first half has 22 of its 24 notes');
    expect(told.halves).toContain(
      'begins on beat 1 of bar 7, and its second time on beat 3 of bar 10',
    );
    expect(told.wasSecond).toContain('once and not twice');
    expect(told.wasSecond).toContain('after bar 6 it never comes again');
    expect(told.held.map(({ hear }) => hear)).toEqual([
      'The first time (bars 7 to 10)',
      'Bars 41 to 44',
      'Bars 56 to 59',
    ]);
    expect(told.held[1]!.counted).toContain('every one of its 24 notes is 5 keys lower');
    expect(told.held[2]!.counted).toContain('18 of its 24 notes are 3 keys lower');
    expect(lying(shape.gaps[1]!, 1, shape)).toMatch(
      /^Something else: only .+ play in it\. In the poem: the birds greet the spring\.$/,
    );
    const says = (text: string) =>
      expect(
        lessonById('returns')!.steps.some((step) => step.text.some((one) => one.includes(text))),
        `the lesson says: ${text}`,
      ).toBe(true);
    const [, again, back, moved, changed, mostly] = shape.times;
    says(
      `Of the ${shape.firstAgain!.of} notes of the first half, ${shape.firstAgain!.kept} are there again the second time, and of the ${again!.again.of} of the second half all ${again!.again.kept}`,
    );
    says('comes back four times, each time with all six parts playing');
    expect([shape.comings.length, shape.parts]).toEqual([4, 6]);
    says(`After the birds the tune has the same ${back!.again.kept} notes`);
    says(`After the streams every note is ${-moved!.again.moved} keys lower`);
    says(
      `${changed!.again.kept} of its notes are ${-changed!.again.moved} keys lower and the other ${changed!.again.of - changed!.again.kept} are not`,
    );
    says(
      `At the end come ${mostly!.again.kept} of its ${mostly!.again.of} notes, and then all 24 once more`,
    );
  });

  it('holds presses against the places where the tune came back', () => {
    const [first, second] = shape.comings;
    const between = (first!.span.to + second!.span.from) / 2;
    const { caught, elsewhere } = pressesOf(
      shape,
      [first!.span.from - 0.2, first!.span.from + 2, between, second!.span.to + 0.5],
      second!.span.to + 1,
    );
    expect(caught.map(({ after, wasReached }) => [after === null, wasReached])).toEqual([
      [false, true],
      [true, true],
      [true, false],
      [true, false],
    ]);
    // (A press a moment before the first note counts as on it.)
    expect(caught[0]!.after).toBe(0);
    expect(elsewhere).toEqual([between, second!.span.to + 0.5]);
  });
});

describe('a tune that is looked for in a line', () => {
  /** Notes one after the other, each a quarter of a beat or more: [when, which key]. */
  const row = (notes: readonly (readonly [number, number])[], from = 0) =>
    notes.map(([at, high]) => ({ at: from + at, dur: 0.5, high }));
  const tune = row([
    [0, 60],
    [1, 62],
    [1.5, 64],
    [2, 60],
    [3, 67],
    [4, 65],
  ]);

  it('finds it the same, moved, with other steps, and where most of it is there', () => {
    const line = [
      ...tune,
      // Half a beat later than a bar line would have it, and the same notes.
      ...row(
        tune.map(({ at, high }) => [at, high] as const),
        10.5,
      ),
      // Seven keys higher.
      ...row(
        tune.map(({ at, high }) => [at, high + 7] as const),
        20,
      ),
      // The same ups and downs, other steps.
      ...row(
        [
          [0, 60],
          [1, 61],
          [1.5, 65],
          [2, 59],
          [3, 63],
          [4, 62],
        ],
        30,
      ),
      // Five of its six notes, and one that goes the other way.
      ...row(
        [
          [0, 60],
          [1, 62],
          [1.5, 64],
          [2, 66],
          [3, 67],
          [4, 65],
        ],
        40,
      ),
      // Its rhythm with other ups and downs: not the tune.
      ...row(
        [
          [0, 60],
          [1, 58],
          [1.5, 57],
          [2, 62],
          [3, 55],
          [4, 58],
        ],
        50,
      ),
    ];
    expect(
      returnsOf(line, tune, 0.01).map(({ at, kind, moved, kept }) => [at, kind, moved, kept]),
    ).toEqual([
      [0, 'same', 0, 6],
      [10.5, 'same', 0, 6],
      [20, 'moved', 7, 6],
      [30, 'changed', -1, 2],
      [40, 'mostly', 0, 5],
    ]);
  });

  it('does not take the tune with a note between its notes for the tune itself, and finds nothing in an empty line', () => {
    const busy = [...tune, { at: 0.5, dur: 0.25, high: 72 }].sort((a, b) => a.at - b.at);
    expect(returnsOf(busy, tune, 0.01).map(({ kind }) => kind)).toEqual(['mostly']);
    expect(returnsOf([], tune, 0.01)).toEqual([]);
    expect(returnsOf(tune, tune.slice(0, 1), 0.01)).toEqual([]);
  });
});

describe('five notes said again in a demonstration', () => {
  it('counts what stays the same in each way of saying them again', () => {
    const counted = (way: Way) => {
      const { sameWay, sameSize, sameKeys } = heldAgainst(WAYS[way].keys);
      return [sameWay, sameSize, sameKeys];
    };
    expect(counted('same')).toEqual([4, 4, 5]);
    expect(counted('moved')).toEqual([4, 4, 0]);
    // Other steps: every step goes the same way, and two of the four are of another size.
    expect(counted('steps')).toEqual([4, 2, 4]);
    expect(counted('turns')[0]).toBeLessThan(4);
    // It is the phrase of the lesson on moving a tune, moved by as much as the tune of “Spring” is.
    expect(stepsOf(WAYS.same.keys)).toEqual([2, 2, -4, 7]);
    expect(new Set(WAYS.moved.keys.map((key, i) => key - WAYS.same.keys[i]!))).toEqual(
      new Set([-5]),
    );
  });
});

describe('the sentences of the “Ode to Joy”', () => {
  let ode: Phrases;

  beforeAll(async () => {
    const listed = readCatalogue(readFileSync('src/content/catalogue.txt', 'utf8')).find(
      ({ id }) => id === ODE.piece,
    )!;
    const folder = ['borrowed/mutopia', 'borrowed/mutopia-share-alike'].find((name) =>
      readFileSync(`${name}/list.txt`, 'utf8').trim().split(/\s+/).includes(ODE.piece),
    )!;
    const file = readFileSync(`${folder}/${sliceOf(ODE.piece)}`);
    const data = (await fromSlice(new Uint8Array(file), ODE.piece))!;
    const read = await readSongFile(data, '', hintsOf(listed));
    if (read.kind !== 'songs') throw new Error('The file has no songs.');
    ode = phrasesOf(read.songs[ODE.page]!.sheet, {
      title: listed.title,
      by: listed.by,
      terms: listed.terms,
    });
  });

  it('cuts the tune into four sentences of four bars at its long notes', () => {
    expect(ode.title).toMatch(/Ode to Joy/i);
    expect([ode.bars, ode.voices, ode.home, ode.mode]).toEqual([16, 4, 'G', 'major']);
    expect(ode.phrases.map(({ bars }) => bars)).toEqual([
      [1, 4],
      [5, 8],
      [9, 12],
      [13, 16],
    ]);
    expect(ode.phrases.map(({ notes }) => notes)).toEqual([15, 15, 17, 15]);
    // A long note: the tune usually waits one beat, and each last note lasts two.
    expect(ode.usual).toBe(1);
    expect(ode.phrases.map(({ last }) => last.beats)).toEqual([2, 2, 2, 2]);
    // The sentences follow one another without a gap, and each last note lies in its sentence.
    ode.phrases.forEach(({ span, lastAt }, place) => {
      expect(span.from).toBeCloseTo(place === 0 ? 0 : ode.phrases[place - 1]!.span.to, 1);
      expect(lastAt).toBeGreaterThan(span.from);
      expect(lastAt).toBeLessThan(span.to);
    });
    // The tune alone takes as long as all four voices, bar for bar.
    expect(ode.tune.seconds).toBeCloseTo(ode.whole.seconds, 3);
    expect(ode.tune.bars).toHaveLength(ode.whole.bars.length);
    expect(ode.tune.parts).toHaveLength(1);
    expect(ode.players).toContain('choir');
  });

  it('counts how each sentence ends, and which sentences are alike', () => {
    expect(ode.phrases.map(({ last }) => [last.name, last.step])).toEqual([
      ['A', 2],
      ['G', 1],
      ['D', 5],
      ['G', 1],
    ]);
    expect(ode.phrases.map(({ under }) => under.name)).toEqual(['D', 'G', 'D', 'G']);
    expect(ode.phrases[2]!.last.key).toBe(ode.lowest);
    expect(ode.phrases.map(({ likeFirst }) => likeFirst)).toEqual([15, 12, 0, 12]);
    expect(ode.phrases.map(({ sameAs }) => sameAs)).toEqual([-1, -1, -1, 1]);
  });

  it('says it in words that hold only what was counted, in the page and in the lesson', () => {
    const said = saidOf(ode)!;
    expect(said.titles).toEqual([
      'Where does it breathe?',
      'Four sentences',
      'Two endings',
      'Question and answer',
      'With all four voices',
    ]);
    const all = Object.values(said).flat().join(' ');
    expect(all).not.toMatch(/NaN|undefined|null|\[object/);
    expect(said.found).toContain('It found four of them, in bars 4, 8, 12 and 16');
    expect(said.counted).toContain('usually waits 1 beat');
    expect(said.counted).toContain('the last note of every sentence lasts 2 beats');
    expect(said.two[0]).toContain('begin with the same 12 notes. Only the last 3 are different');
    expect(said.told).toContain('sentence 1 ends on A, and sentence 2 on G');
    expect(said.told).toContain('written in G major, so G is its home note');
    expect(said.told).toContain('A is the 2nd note of the scale');
    expect(said.pair[1]).toContain('It ends open, on D, the lowest note of the whole tune');
    expect(said.pair[1]).toContain('Sentence 4 has the very same 15 notes as sentence 2');
    expect(said.all[1]).toContain(
      'D under sentence 1, G under sentence 2, D under sentence 3 and G under sentence 4',
    );
    expect(said.all[1]).toContain('comes home under sentences 2 and 4');
    // A tune that the page does not know gets no words at all.
    expect(saidOf({ ...ode, phrases: ode.phrases.slice(0, 3) })).toBeNull();

    const says = (text: string) =>
      expect(
        lessonById('sentences')!.steps.some((step) =>
          [...step.text, ...(step.after ?? [])].some((one) => one.includes(text)),
        ),
        `the lesson says: ${text}`,
      ).toBe(true);
    const [first, second, , fourth] = ode.phrases;
    says(`written in ${ode.home} ${ode.mode}, so ${ode.home} is its home note`);
    says(
      `its four sentences end on ${ode.phrases
        .slice(0, 2)
        .map(({ last }) => last.name)
        .join(
          ', ',
        )}, ${ode.phrases[2]!.last.name} and ${fourth!.last.name}: open, closed, open, closed`,
    );
    says(
      `Of the ${second!.notes} notes of its second sentence, the first ${second!.likeFirst} are those of the first, and the last ${second!.notes - second!.likeFirst} lead home`,
    );
    expect(first!.notes).toBe(second!.notes);
    says('ends open, on the lowest note of the tune');
    says(`The fourth has the very same ${fourth!.notes} notes as the second`);
    says(
      'Under the two closed endings of the “Ode to Joy” the lowest voice is on G as well, and under the two open ones it is on D',
    );
    says('cuts the “Ode to Joy” at nothing but its long notes, and counts four sentences');
    expect(
      lessonById('sentences')!.steps[3]!.guess!.prompt,
      'the question of the lesson has the counted number',
    ).toContain(`begins with the same ${second!.likeFirst} notes as the first`);
  });

  it('holds presses against the endings of the sentences', () => {
    const [first, second] = ode.phrases;
    const { caught, elsewhere } = endingsPressed(
      ode,
      [first!.span.from + 2, first!.lastAt + 0.1, second!.span.to + 0.9],
      second!.span.to + 2,
    );
    // The first press came in the middle of a sentence. The last came a little late, and still counts.
    expect(elsewhere).toBe(1);
    expect(caught.map(({ wasPressed, wasReached }) => [wasPressed, wasReached])).toEqual([
      [true, true],
      [true, true],
      [false, false],
      [false, false],
    ]);
  });
});

describe('a tune cut into sentences at its long notes', () => {
  /** Notes one after the other: [how long, which key]. */
  const row = (notes: readonly (readonly [number, number])[]) => {
    let at = 0;
    return notes.map(([dur, high]) => {
      const note = { at, dur, high };
      at += dur;
      return note;
    });
  };
  const tune = row([
    [1, 60],
    [1, 62],
    [1, 64],
    [2, 62],
    [1, 60],
    [1, 62],
    [1, 64],
    [2, 60],
  ]);

  it('ends a sentence where the next note comes at least twice as late as usual', () => {
    expect(usualWait(tune, 0.01)).toBe(1);
    const cut = sentencesOf(tune, 0.01);
    expect(cut.map(({ from, to, notes }) => [from, to, notes.length])).toEqual([
      [0, 5, 4],
      [5, 10, 4],
    ]);
    // Alike for three notes, and then no more.
    expect(sharedFrom(cut[0]!, cut[1]!, 0.01)).toBe(3);
    expect(sharedFrom(cut[0]!, cut[0]!, 0.01)).toBe(4);
    // A note of one and a half beats is not long enough, unless less is asked for.
    const shorter = row(tune.map(({ dur, high }) => [dur === 2 ? 1.5 : dur, high] as const));
    expect(sentencesOf(shorter, 0.01)).toHaveLength(1);
    expect(sentencesOf(shorter, 0.01, 1.5)).toHaveLength(2);
    // A rest does what a long note does: the next note comes late.
    const rested = tune.map((note) => (note.dur === 2 ? { ...note, dur: 1 } : note));
    expect(sentencesOf(rested, 0.01).map(({ to }) => to)).toEqual([4, 9]);
    // Notes that are all alike make one sentence, and a tune of one note has no usual wait.
    expect(sentencesOf(row(tune.map(({ high }) => [1, high] as const)), 0.01)).toHaveLength(1);
    expect(usualWait(tune.slice(0, 1), 0.01)).toBe(0);
    expect(sentencesOf([], 0.01)).toEqual([]);
  });

  it('says what sounds at a moment, lowest first, and not what has just ended', () => {
    const below = row([
      [4, 48],
      [1, 43],
      [5, 36],
    ]);
    expect(soundingAt([tune, below], 3, 0.01).map(({ high }) => high)).toEqual([48, 62]);
    expect(soundingAt([tune, below], 4, 0.01).map(({ high }) => high)).toEqual([43, 62]);
    expect(soundingAt([tune, below], 5, 0.01).map(({ high }) => high)).toEqual([36, 60]);
    expect(soundingAt([tune, below], 10, 0.01)).toEqual([]);
  });
});

describe('two lines that differ only in their side, in a demonstration', () => {
  it('reaches the far ear later by what the lesson says', () => {
    // Straight ahead is as far from one ear as from the other.
    expect(laterBy(0)).toBe(0);
    expect(furtherBy(90)).toBeCloseTo(0.2, 9);
    // "A little more than half a thousandth of a second" from ear to ear.
    expect(laterBy(90)).toBeGreaterThan(0.0005);
    expect(laterBy(90)).toBeLessThan(0.0006);
    expect(laterBy(30)).toBeCloseTo(laterBy(90) / 2, 9);
  });

  it('has two lines on the same keys that never begin a note together', () => {
    const { one, other, seconds } = sameKeys();
    const keys = (line: typeof one) => [...new Set(line.map(({ key }) => key))].sort();
    expect(keys(one)).toEqual(keys(other));
    expect(one.filter((mine) => other.some((its) => Math.abs(its.at - mine.at) < 0.1))).toEqual([]);
    expect(Math.max(...[...one, ...other].map(({ at, dur }) => at + dur))).toBeCloseTo(seconds, 9);
  });
});

describe('a tone in which one part after another grows louder, in a demonstration', () => {
  /** How strong one part of the tone is around a moment. */
  const strength = (samples: Float32Array, hz: number, at: number, rate: number) => {
    // (So long that every part of the tone goes round a whole number of times.)
    const long = Math.round((10 / 220) * rate);
    const from = Math.round(at * rate);
    let [a, b] = [0, 0];
    for (let i = 0; i < long; i += 1) {
      const turn = (2 * Math.PI * hz * (from + i)) / rate;
      a += samples[from + i]! * Math.sin(turn);
      b += samples[from + i]! * Math.cos(turn);
    }
    return Math.hypot(a, b) / long;
  };

  it('grows as fast as it is told to, one part after the other, and by the same amount', () => {
    const rate = 22_000;
    const tone = (parts: [number, number], rise: number) =>
      growingSamples({ hz: 220, levels: PARTS, parts, rise, rate });
    for (const rise of [0.01, 0.4]) {
      const [first, second] = [tone([4, 6], rise), tone([6, 4], rise)];
      // Before anything grows the two orders are one and the same sound.
      expect(strength(first, 880, 0.4, rate)).toBeCloseTo(strength(second, 880, 0.4, rate), 6);
      const [then, later] = GROW.moments.map((moment) => moment + 0.5);
      for (const [samples, early, late] of [
        [first, 880, 1320],
        [second, 1320, 880],
      ] as const) {
        const before = strength(samples, early, 0.4, rate);
        expect(strength(samples, early, then!, rate) / before).toBeCloseTo(3.5, 1);
        expect(strength(samples, early, later!, rate) / before).toBeCloseTo(1, 1);
        expect(
          strength(samples, late, later!, rate) / strength(samples, late, 0.4, rate),
        ).toBeCloseTo(3.5, 1);
      }
      expect(Math.max(...first.map(Math.abs))).toBeLessThanOrEqual(1);
    }
    // A tenth of a second in, the sudden one is there and the slow one has hardly begun.
    expect(grown(0.8, 0.7, 0.01)).toBe(1);
    expect(grown(0.8, 0.7, 0.4)).toBeLessThan(0.2);
  });
});

describe('twelve notes with some held longer, in a demonstration', () => {
  it('begins each note when the one before it ends', () => {
    const plain = rowOf(4, 1);
    expect(plain).toHaveLength(12);
    expect(new Set(plain.map(({ dur }) => dur)).size).toBe(1);
    const fours = rowOf(4, 2);
    expect(fours.map(({ dur }) => Math.round(dur / plain[0]!.dur))).toEqual([
      1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2,
    ]);
    fours.slice(1).forEach(({ at }, i) => expect(at).toBeCloseTo(fours[i]!.at + fours[i]!.dur, 9));
    expect(rowOf(3, 3).filter(({ dur }) => dur > plain[0]!.dur)).toHaveLength(4);
  });
});
