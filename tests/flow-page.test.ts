// What the pages of the rap flow lab say and play, without a browser.

import { describe, expect, it } from 'vitest';
import { EXAMPLE } from '../src/content/flows';
import {
  flowFrom,
  isSameRhythm,
  markAt,
  moveAll,
  readAgain,
  slotsIn,
  someBars,
  syllablesOf,
  type Bars,
  type Flow,
  type Rhyme,
} from '../src/engine/flow/flow';
import { flowAbc, perLine } from '../src/engine/flow/written';
import { parseScore } from '../src/engine/score/score';
import { exactBeat } from '../src/engine/flow/take';
import { factsOf } from '../src/features/flow/facts';
import { tappedAt } from '../src/features/flow/Grid';
import { marksOf, partAt, partName, partsOf } from '../src/features/flow/Parts';
import { layOut, toneOf, type PlayHow } from '../src/features/flow/sound';

const bare = (slots: number[], more: Partial<Bars> = {}): Bars => ({
  bpm: 90,
  cut: 4,
  bars: Math.floor((slots.at(-1) ?? 0) / 16) + 1,
  syllables: slots.map((slot) => ({ slot })),
  ...more,
});
const flow = (slots: number[], more: Partial<Flow> = {}): Flow => ({
  ...bare(slots),
  title: '',
  artist: '',
  words: '',
  made: 0,
  ...more,
});
const slotsOf = (one: Bars) => one.syllables.map(({ slot }) => slot);

describe('the flow that comes with the app', () => {
  it('has a word for every syllable, and does what its words say', () => {
    expect(syllablesOf(EXAMPLE.words)).toHaveLength(EXAMPLE.syllables.length);
    expect(slotsOf(EXAMPLE)).toEqual([...new Set(slotsOf(EXAMPLE))].sort((a, b) => a - b));
    expect(EXAMPLE.bars).toBe(4);
    // "Skip the one": the last two bars leave their first beat empty, and all of them the second.
    for (const bar of [2, 3]) expect(slotsOf(EXAMPLE)).not.toContain(16 * bar);
    for (const bar of [0, 1, 2, 3]) expect(slotsOf(EXAMPLE)).not.toContain(16 * bar + 4);
    // Each line of words is one bar.
    const inBar = [0, 1, 2, 3].map(
      (bar) => EXAMPLE.syllables.filter(({ slot }) => Math.floor(slot / 16) === bar).length,
    );
    expect(EXAMPLE.words.split('\n').map((line) => syllablesOf(line).length)).toEqual(inBar);
  });

  it('is described as it is', () => {
    expect(factsOf(EXAMPLE)).toEqual([
      '52 syllables in 4 bars, about 4.8 a second.',
      '10 of them fall on a beat. Thrown in at random it would be about 13. So it neither leans on the beat nor keeps away from it.',
      'Nothing ever falls on beat 2: the drums have it to themselves.',
      'Bars 1 and 2 have the same rhythm, and it comes back with a small change in bars 3 and 4.',
      'Rhyme A lands on “4 and” 2 times out of 5. The others come where nobody waits for them.',
      'Rhyme B lands on “4 and” both times. The ear learns to wait for it.',
      'Every bar ends on “4 and”. That closes the lines like a door.',
    ]);
  });
});

describe('what is said of a flow', () => {
  const says = (one: Bars, words: string) => factsOf(one).filter((fact) => fact.includes(words));

  it('nothing of one syllable, and of one bar only what one bar can show', () => {
    expect(factsOf(bare([]))).toEqual([]);
    expect(factsOf(bare([3]))).toEqual([]);
    const one = factsOf(bare([0, 4, 8, 12]));
    expect(one).toHaveLength(2);
    expect(one[0]).toBe('4 syllables in 1 bar, about 1.5 a second.');
  });

  it('whether it leans on the beat or goes around it, against what chance would do', () => {
    expect(says(bare([0, 4, 8, 12, 14]), 'leans on the beat, and sounds')).toHaveLength(1);
    expect(says(bare([1, 2, 5, 6, 9, 11, 12]), 'goes around the beat')).toHaveLength(1);
    expect(says(bare([0, 1, 2, 3, 4, 5, 6, 7]), 'neither leans')).toHaveLength(1);
    expect(says(bare([1, 4, 6]), '1 of them falls on a beat')).toHaveLength(1);
    // With three slots to a beat a third of them would fall there by chance.
    const thirds = bare([0, 1, 2, 3, 4, 5], { cut: 3, bars: 1 });
    expect(says(thirds, 'it would be about 2. So it neither')).toHaveLength(1);
  });

  it('which beats are left to the drums, unless it is all of them or none', () => {
    expect(says(bare([0, 8, 16, 24]), 'falls on beat 2 and 4')).toHaveLength(1);
    expect(says(bare([0, 4, 8, 28]), 'Nothing ever')).toHaveLength(0);
    expect(says(bare([1, 5, 18, 22]), 'Nothing ever')).toHaveLength(0);
  });

  it('which bars are alike', () => {
    const at = (...bars: number[][]) => bare(bars.flatMap((bar, b) => bar.map((s) => 16 * b + s)));
    const [a, b, c] = [
      [0, 3, 6, 10, 12],
      [2, 4, 7, 11, 14],
      [1, 5, 8, 9, 15],
    ] as const;
    expect(says(at([...a], [...b]), 'No two bars have the same rhythm.')).toHaveLength(1);
    expect(says(at([...a], [...b], [...a]), 'Bars 1 and 3 have the same rhythm.')).toHaveLength(1);
    expect(
      says(at([...a], [...b], [0, 3, 6, 10, 13]), 'Bar 1 comes back with a small change in bar 3.'),
    ).toHaveLength(1);
    // Never more than three sentences about it.
    const many = at([...a], [...b], [...c], [0, 8], [...a], [...b], [...c], [0, 8]);
    expect(says(many, 'have the same rhythm')).toHaveLength(3);
  });

  it('of a whole song where nobody raps, and where it is busy and calm', () => {
    /** Bars with so many syllables each. */
    const song = (...counts: number[]) =>
      bare(
        counts.flatMap((count, bar) =>
          Array.from({ length: count }, (_, i) => bar * 16 + Math.floor((i * 16) / count)),
        ),
        { bars: counts.length },
      );
    const four = (count: number) => Array<number>(4).fill(count);
    const [none, calm, usual, busy] = [0, 6, 8, 12].map(four) as [
      number[],
      number[],
      number[],
      number[],
    ];
    // At ninety four bars last 10.7 seconds.
    const one = song(...usual, ...calm, ...none, ...busy, 8, 0, 0, 0, ...usual);
    expect(says(one, 'Nobody raps in bars 9 to 12.')).toHaveLength(1);
    expect(
      says(
        one,
        'It is busiest in bars 13 to 16, with 4.5 syllables a second, and calmest in bars 5 to 8, with 2.3.',
      ),
    ).toHaveLength(1);
    // Two breaks are named, and of many only the longest.
    const two = song(...usual, ...none, ...usual, ...none, 0, ...usual);
    expect(says(two, 'Nobody raps in bars 5 to 8 and 13 to 17.')).toHaveLength(1);
    const many = song(
      ...Array(5)
        .fill([...usual, ...none])
        .flat(),
      0,
      0,
      ...usual,
    );
    expect(
      says(many, 'There are 5 breaks of 4 bars or more. The longest is in bars 37 to 42.'),
    ).toHaveLength(1);
    // Where it is much the same all along, and in a few bars, there is nothing to say.
    expect(says(song(...usual, ...usual, 9, 8, 8, 9), 'busiest')).toHaveLength(0);
    expect(says(song(...usual, ...busy), 'busiest')).toHaveLength(0);
  });

  it('of many bars that are alike how many there are, the most frequent rhythm first', () => {
    const [a, b, c] = [
      [0, 3, 6, 10, 12],
      [2, 4, 7, 11, 14],
      [0, 3, 6, 10, 13],
    ];
    const at = (...bars: number[][]) => bare(bars.flatMap((bar, i) => bar.map((s) => 16 * i + s)));
    const song = at(b!, b!, a!, a!, a!, a!, a!, c!, c!);
    const alike = factsOf(song).filter((fact) => /same rhythm|The rhythm of/.test(fact));
    expect(alike).toEqual([
      'The rhythm of bar 3 comes 7 times, 2 of them with a small change.',
      'Bars 1 and 2 have the same rhythm.',
    ]);
    expect(says(at(a!, a!, a!, a!, a!, a!, a!), 'The rhythm of bar 1 comes 7 times.')).toHaveLength(
      1,
    );
    expect(says(at(a!, a!, a!, a!, a!, a!), 'Bars 1, 2, 3, 4, 5 and 6 have')).toHaveLength(1);
  });

  it('where the rhymes come, and that the bars end alike', () => {
    const rhymed = (slots: number[], rhymes: Record<number, Rhyme>) =>
      Object.entries(rhymes).reduce(
        (one, [slot, rhyme]) => markAt(one, Number(slot), { rhyme }),
        bare(slots),
      );
    const all = rhymed([12, 28, 44], { 12: 'A', 28: 'A', 44: 'A' });
    expect(says(all, 'Rhyme A lands on “4” all 3 times.')).toHaveLength(1);
    const none = rhymed([12, 26, 44], { 12: 'C', 26: 'C' });
    expect(says(none, 'Rhyme C comes 2 times, and never twice on the same slot.')).toHaveLength(1);
    // One syllable that is marked rhymes with nothing.
    expect(says(rhymed([12, 28], { 12: 'D' }), 'Rhyme')).toHaveLength(0);
    expect(says(bare([4, 12, 28, 44]), 'Every bar ends on “4”')).toHaveLength(1);
    expect(says(bare([4, 12, 28, 45]), 'Every bar ends')).toHaveLength(0);
    expect(says(bare([4, 28, 44]), 'Every bar ends')).toHaveLength(0);
    // Two bars that end alike are no pattern yet.
    expect(says(bare([12, 28]), 'Every bar ends')).toHaveLength(0);
  });

  it('how far a syllable was tapped from its slot', () => {
    expect(tappedAt(0)).toBe('Tapped right on it.');
    expect(tappedAt(-5)).toBe('Tapped right on it.');
    expect(tappedAt(23)).toBe('Tapped 23 thousandths of a second after it.');
    expect(tappedAt(-31)).toBe('Tapped 31 thousandths of a second before it.');
  });
});

describe('a flow as sound', () => {
  const HOW: PlayHow = {
    percent: 100,
    beat: 'boombap',
    first: 0,
    syllables: true,
    asTapped: false,
    countIn: 0,
    times: 1,
  };

  it('every syllable sounds on its slot, faster or slower, after the bars of the beat before it', () => {
    // At 120 a slot is an eighth of a second.
    const one = bare([0, 3, 18], { bpm: 120 });
    const plan = layOut(one, HOW);
    expect(plan.syllables.map(({ at }) => at)).toEqual([0, 0.375, 2.25]);
    expect(plan.end).toBe(4);
    const slow = layOut(one, { ...HOW, percent: 50, countIn: 1 });
    expect(slow.before).toBe(4);
    expect(slow.syllables.map(({ at }) => at)).toEqual([4, 4.75, 8.5]);
    expect(slow.end).toBe(12);
    const thirds = layOut(bare([0, 1, 12], { bpm: 60, cut: 3, bars: 2 }), HOW);
    expect(thirds.syllables.map(({ at }) => at)).toEqual([0, 1 / 3, 4]);
    // A tone never runs into the next slot.
    const quick = layOut(bare([0, 1], { bpm: 180 }), HOW);
    for (const { dur } of quick.syllables) expect(dur).toBeLessThan(0.08);
  });

  it('can go round and round, without the syllables or with them where the hand put them', () => {
    const one = bare([0, 8], { bpm: 120 });
    const rounds = layOut(one, { ...HOW, times: 3, countIn: 1 });
    expect(rounds.syllables.map(({ at }) => at)).toEqual([2, 3, 4, 5, 6, 7]);
    expect(rounds.end).toBe(8);
    expect(layOut(one, { ...HOW, syllables: false, times: 4, countIn: 1 })).toMatchObject({
      syllables: [],
      end: 10,
    });
    const late = {
      ...one,
      syllables: [
        { slot: 0, off: -20 },
        { slot: 8, off: 40 },
      ],
    };
    const at = (how: Partial<PlayHow>) =>
      layOut(late, { ...HOW, ...how }).syllables.map((s) => s.at);
    expect(at({})).toEqual([0, 1]);
    // Nothing can sound before the beginning.
    expect(at({ asTapped: true })).toEqual([0, 1.04]);
    // At half the speed it is twice as late.
    expect(at({ asTapped: true, percent: 50 })).toEqual([0, 2.08]);
  });

  it('the same rhyme has the same tone, and a stressed syllable is higher and louder', () => {
    const tones = (['A', 'B', 'C', 'D'] as const).map((rhyme) => toneOf({ slot: 0, rhyme }).midi);
    expect(new Set(tones).size).toBe(4);
    expect(toneOf({ slot: 3, rhyme: 'B', stress: true })).toEqual(toneOf({ slot: 9, rhyme: 'B' }));
    const [plain, heavy] = [toneOf({ slot: 0 }), toneOf({ slot: 0, stress: true })];
    expect(heavy.midi).toBeGreaterThan(plain.midi);
    expect(heavy.gain).toBeGreaterThan(plain.gain);
    for (const midi of tones) expect(midi).toBeGreaterThan(heavy.midi);
  });
});

describe('a few bars at a time', () => {
  it('two by two, and four by four where there are many', () => {
    expect(partsOf(4).map(partName)).toEqual(['Bars 1 to 2', 'Bars 3 to 4']);
    expect(partsOf(5).map(partName)).toEqual(['Bars 1 to 2', 'Bars 3 to 4', 'Bar 5']);
    expect(partsOf(8)).toHaveLength(4);
    expect(partsOf(9).map(partName)).toEqual(['Bars 1 to 4', 'Bars 5 to 8', 'Bar 9']);
    expect(partsOf(32)).toHaveLength(8);
    expect(partsOf(135)).toHaveLength(34);
    expect(partsOf(135).at(-1)).toEqual({ from: 132, count: 3 });
    expect(partsOf(1)).toEqual([{ from: 0, count: 1 }]);
    expect(partsOf(6, 4).map(partName)).toEqual(['Bars 1 to 4', 'Bars 5 to 6']);
  });

  it('each bar belongs to one of them', () => {
    for (const bars of [1, 5, 8, 9, 135])
      for (let bar = 0; bar < bars; bar += 1) {
        const its = partsOf(bars).filter(({ from, count }) => bar >= from && bar < from + count);
        expect(its).toEqual([partAt(bars, bar)]);
      }
    // A bar that is not there leads to the nearest one that is.
    expect(partAt(135, 400)).toEqual(partAt(135, 134));
    expect(partAt(135, -3)).toEqual(partAt(135, 0));
  });

  it('and is drawn with a line for every syllable, taller where it is stressed', () => {
    expect(marksOf(markAt(bare([0, 5, 9]), 5, { stress: true }))).toEqual([
      { at: 0 },
      { at: 5, isTall: true },
      { at: 9 },
    ]);
  });

  it('with the words that belong to them', () => {
    const part = someBars(EXAMPLE, 2, 2);
    expect(part.bars).toBe(2);
    expect(slotsOf(part)[0]).toBe(1);
    expect(syllablesOf(part.words)).toEqual(
      syllablesOf(EXAMPLE.words.split('\n').slice(2).join('\n')),
    );
    expect(part.syllables[0]).toEqual({ ...EXAMPLE.syllables[26], slot: 1 });
    // Fewer words than syllables: what is missing is missing at the end.
    const few = someBars(flow([0, 16, 20], { words: 'one two' }), 1, 1);
    expect(slotsOf(few)).toEqual([0, 4]);
    expect(syllablesOf(few.words)).toEqual(['two']);
    // Only as many bars as there are, and nothing of the bar after them.
    expect(someBars(flow([0, 16, 32]), 2, 2).bars).toBe(1);
    expect(slotsOf(someBars(flow([0, 15, 16, 32]), 0, 1))).toEqual([0, 15]);
  });
});

describe('the taps read anew', () => {
  const taken = { beat: exactBeat(0, 600), taps: [0, 150, 300, 600, 1200, 1500, 2100, 2400] };
  const made = { ...flow([]), ...flowFrom(taken)!, words: 'a b c', title: 'Mine' };

  it('cut or counted in another way, with its name and its words', () => {
    expect(slotsOf(made)).toEqual([0, 1, 2, 4, 8, 10, 14, 16]);
    const thirds = readAgain(made, { cut: 3 });
    expect(thirds.cut).toBe(3);
    expect(thirds.syllables).toHaveLength(8);
    expect([thirds.title, thirds.words]).toEqual(['Mine', 'a b c']);
    const fast = readAgain(made, { faster: 2 });
    expect(fast.bpm).toBeCloseTo(200, 0);
    expect(slotsOf(fast)).toEqual([0, 2, 4, 8, 16, 20, 28, 32]);
    const slow = readAgain(fast, { faster: 0.5 });
    expect(slotsOf(slow)).toEqual(slotsOf(made));
    expect(slow.bpm).toBeCloseTo(100, 0);
  });

  it('drops what no longer holds, and leaves alone what was never tapped', () => {
    const best = { percent: 60, hits: 8, of: 8, at: 1 };
    const again = readAgain(
      { ...made, isUnsure: true, doubts: [{ from: 0, by: 4 }], looseFrom: 0, best },
      { cut: 3 },
    );
    expect(again).not.toHaveProperty('best');
    expect(again).not.toHaveProperty('isUnsure');
    expect(again).not.toHaveProperty('doubts');
    expect(again).not.toHaveProperty('looseFrom');
    expect(readAgain(EXAMPLE, { faster: 2 })).toBe(EXAMPLE);
  });

  it('two flows have the same rhythm when their slots are the same, whatever is marked', () => {
    expect(isSameRhythm(made, markAt(made, 4, { stress: true }))).toBe(true);
    expect(isSameRhythm(made, moveAll(made, 1))).toBe(false);
    expect(isSameRhythm(made, { ...made, syllables: made.syllables.slice(1) })).toBe(false);
    expect(isSameRhythm(bare([0, 4]), bare([0, 4], { cut: 3 }))).toBe(false);
  });
});

describe('the page of notes', () => {
  it('has two bars on a line, one, or half a one, as there is room', () => {
    expect([1000, 700, 699, 340, 339, 0].map((width) => perLine(width, false))).toEqual([
      2, 2, 1, 1, 0.5, 0.5,
    ]);
    expect([1088, 620, 619, 340].map((width) => perLine(width, true))).toEqual([1, 1, 0.5, 0.5]);
  });

  it('says the same however its lines are broken', () => {
    const notes = (abc: string) => abc.split('\n').filter((line) => /^[Bz(]/.test(line));
    const words = (abc: string) => abc.split('\n').filter((line) => line.startsWith('w:'));
    const heard = (abc: string) => {
      const score = parseScore(abc);
      expect(score.warnings).toEqual([]);
      expect(score.bars).toHaveLength(4);
      return score.melody.map(({ startTick, lyric }) => [startTick, lyric]);
    };
    const [wide, plain, narrow] = ([2, 1, 0.5] as const).map((bars) => flowAbc(EXAMPLE, bars));
    expect([wide, plain, narrow].map((abc) => notes(abc!).length)).toEqual([2, 4, 8]);
    expect([wide, plain, narrow].map((abc) => words(abc!).length)).toEqual([2, 4, 8]);
    expect(heard(plain!)).toEqual(heard(wide!));
    expect(heard(narrow!)).toEqual(heard(wide!));
    // A bar line stands at the end of every other line, and the double one at the very end.
    expect(notes(narrow!).map((line) => line.replace(/[^|\]]/g, ''))).toEqual([
      '',
      '|',
      '',
      '|',
      '',
      '|',
      '',
      '|]',
    ]);
    expect(notes(plain!).map((line) => line.replace(/[^|\]]/g, ''))).toEqual(['|', '|', '|', '|]']);
  });

  it('an empty bar is one rest, and an empty half of one half a rest', () => {
    const one = bare([0, 40], { bars: 3 });
    expect(flowAbc(one, 1).split('\n').slice(6, 9)).toEqual(['B z z z |', 'z4 |', 'z z B z |]']);
    expect(flowAbc(one, 0.5).split('\n').slice(6, 12)).toEqual([
      'B z',
      'z2 |',
      'z2',
      'z2 |',
      'z2',
      'B z |]',
    ]);
    // A flow in three goes to four beats a bar like any other.
    const thirds = bare([0, 4, 12], { cut: 3, bars: 2 });
    expect(slotsIn(thirds.cut)).toBe(12);
    expect(flowAbc(thirds, 0.5).split('\n')).toContain('B (3:2:2z/2B');
  });
});
