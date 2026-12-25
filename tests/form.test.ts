// The form of a piece: made-up songs whose form is known, because a die threw
// their sections together one by one, and pages that say it themselves.

import { describe, expect, it } from 'vitest';
import { chooseLeafBars, planChunks } from '../src/engine/score/chunks';
import {
  formOf,
  lettersOf,
  SECTION_BARS,
  SECTION_NOTES,
  type Form,
} from '../src/engine/score/form';
import { parseScore, type Score } from '../src/engine/score/score';
import { longSong, shaped } from './helpers/long';

const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);

const read = (abc: string): { score: Score; form: Form; names: string } => {
  const score = parseScore(abc);
  const form = formOf(score, chooseLeafBars(score));
  const names = lettersOf(score, form.sections)
    .map(({ letter, isVaried }) => `${letter ?? '-'}${isVaried ? "'" : ''}`)
    .join(' ');
  return { score, form, names };
};

/** The bars that the parts of a shape begin with, without those that are nothing but rests. */
function beginnings(shape: string): number[] {
  let bar = 1;
  return shape.split(/\s+/).flatMap((part) => {
    const [, name, length] = /^([A-Za-z])(\d+)/.exec(part)!;
    bar += Number(length);
    return name === 'z' ? [] : bar - Number(length);
  });
}

/** A tune of so many bars, no two of them alike: each has its own place in the scale. */
const tune = (bars: number, from = 0) =>
  Array.from({ length: bars }, (_, i) => {
    const n = from + i;
    const at = (k: number) => 'CDEFGABcdefg'[(n * (k + 1) + ((n / 12) | 0) + k) % 12]!;
    return `${at(0)}2 ${at(1)}2 ${at(2)}2 ${at(3)}2`;
  });
const page = (body: string) => `X:1\nT:Test\nM:4/4\nL:1/8\nQ:1/4=120\nK:C\n${body}\n`;

describe('the form of a piece, by what comes back in it', () => {
  it.each([
    ['A8 A8 B8 A8 A8 B8 A8', 'A A B A A B A'],
    ['A12 A12 B12 A12', 'A A B A'],
    ['I4 A8 B8 A8 B8 C8 B8', 'A B C B C D C'],
    ['A7 B9 A7 C10 B9 A7', 'A B A C B A'],
    ['A10| B13| C9| D7| E12|', 'A B C D E'],
    ['A8 z4 B8 z4 A8 C8', 'A B A C'],
    ['A8 z2 B8 z2 A8 z2 B8 C8', 'A B A B C'],
    ['A8 z1 B8 A8 z6 C8 A8', 'A B A C A'],
  ])('finds the sections of %s', (shape, names) => {
    const right = SEEDS.filter((seed) => {
      const found = read(shaped(shape, seed));
      return `${found.form.sections}` === `${beginnings(shape)}` && found.names === names;
    });
    // By chance two bars of two sections are alike, and then the line between them is a bar off.
    expect(right.length).toBeGreaterThanOrEqual(SEEDS.length - 1);
  });

  it('cuts a verse of sixteen bars in two, and never across the line to the chorus', () => {
    const found = SEEDS.map((seed) => read(shaped('A16 B8 A16 B8 C8 B8', seed)));
    const right = found.filter(({ form }) => `${form.sections}` === '1,9,17,25,33,41,49,57');
    expect(right.length).toBeGreaterThanOrEqual(SEEDS.length - 1);
    expect(right[0]!.names).toBe('A B C A B C D C');
  });

  it('gives a section with another ending the same letter, and says that it is another', () => {
    const { form, names } = read(shaped('A8 A8~ B8 A8 C8 A8~', 3));
    expect(form.sections).toEqual([1, 9, 17, 25, 33, 41]);
    expect(names).toBe("A A' B A C A'");
  });

  it('begins no section in the middle of rests, unless there are too many of them for one', () => {
    for (const seed of SEEDS) {
      const { score, form } = read(shaped('A8 z3 B8 z8 A8 z5 C8 z24 B8', seed));
      const played = new Set(score.melody.map(({ bar }) => bar));
      const silent = form.sections.filter((bar) => !played.has(bar));
      expect(silent.length, `${seed}`).toBe(1);
      expect(form.sections).toEqual(expect.arrayContaining([1, 12, 28, 41, 73]));
    }
  });

  it('keeps the bars before the first note apart', () => {
    const { form, names } = read(shaped('z4 A8 B8 A8 C8', 2));
    expect(form.sections).toEqual([1, 5, 13, 21, 29]);
    expect(names).toBe('- A B A C');
  });

  it('has no letter for bars in which nothing is played', () => {
    const { score } = read(shaped('A8 z8 A8', 1));
    expect(lettersOf(score, [1, 9, 17])).toEqual([
      { letter: 'A', isVaried: false },
      { letter: null, isVaried: false },
      { letter: 'A', isVaried: false },
    ]);
  });

  it('knows a section again that has rests in the middle of it', () => {
    const its = tune(3, 2).join(' | ');
    const verse = `${its} | z8 | z8 | z8 | z8 | ${tune(1, 5).join('')}`;
    const other = `${its} | z8 | z8 | z8 | z8 | ${tune(1, 9).join('')}`;
    const score = parseScore(
      page(`${verse} | ${tune(8, 20).join(' | ')} | ${verse} | ${other} |]`),
    );
    expect(lettersOf(score, [1, 9, 17, 25])).toEqual([
      { letter: 'A', isVaried: false },
      { letter: 'B', isVaried: false },
      { letter: 'A', isVaried: false },
      { letter: 'A', isVaried: true },
    ]);
  });

  it('never cuts what comes back in two different ways', () => {
    for (const seed of SEEDS) {
      const { score, form } = read(shaped('I3 A8 B8 A8 B8 C8 B8', seed));
      const plan = planChunks(score, form);
      const learned = plan.chunks.filter((c) => c.level === 0 && !c.duplicateOf);
      const least = score.melody.filter(({ bar }) => bar <= 19 || (bar >= 36 && bar < 44));
      const notes = learned.reduce((sum, c) => sum + c.noteCount, 0);
      expect(notes, `${seed}`).toBeLessThanOrEqual(least.length + 8);
    }
  });
});

describe('the form of a piece, by what stands on the page', () => {
  const [a, b, c] = [tune(9), tune(7, 20), tune(20, 50)];

  it('begins a section after a double line and at a repeat', () => {
    const { form } = read(
      page([`${a.join('|')}||`, `${b.join('|')}|`, `|:${c.join('|')}:|`].join('\n')),
    );
    expect(form.sections).toContain(10);
    expect(form.sections).toContain(17);
  });

  it('leaves both endings of a repeat with the section that they end', () => {
    const { score, form } = read(
      page(
        `|:${tune(15).join('|')}|1 ${tune(1, 90)}:|2 ${tune(1, 95)}||\n${tune(18, 30).join('|')}|]`,
      ),
    );
    expect(score.bars[15]!.endings).toEqual([1]);
    expect(score.bars[16]!.endings).toEqual([2]);
    expect(form.sections).not.toContain(17);
    expect(form.sections).toContain(18);
  });

  it('lets a first bar with nothing but an upbeat in it lead in to the first section', () => {
    // The page begins with a whole bar for one note, and the tune comes three times.
    const eight = tune(8);
    const again = [eight, tune(8, 40), eight, eight].flat();
    const { score, form, names } = read(page(`z6 G2|${again.join('|')}|]`));
    expect(form.sections).toEqual([2, 10, 18, 26]);
    expect(names).toBe('A B A A');
    const plan = planChunks(score, form);
    expect(plan.tops).toEqual(['1-9', '10-17', '18-25', '26-33']);
    // Without the upbeat the later ones are the same, so they are not learned again.
    expect(plan.chunks.find(({ id }) => id === '18-25')!.duplicateOf).toBe('1-9');
    expect(plan.tuneFrom).toBe(2);
  });

  it('does the same with a pickup', () => {
    const eight = tune(8);
    const again = [eight, tune(8, 40), eight, eight, tune(4, 70)].flat();
    const { score, form } = read(page(`G2|${again.join('|')}|]`));
    expect(score.bars[0]!.number).toBe(0);
    expect(form.sections).toEqual([1, 9, 17, 25, 33]);
    const plan = planChunks(score, form);
    expect(plan.tops[0]).toBe('0-8');
    expect(plan.chunks.find(({ id }) => id === '17-24')!.duplicateOf).toBe('0-8');
  });
});

describe('the sections of long songs', () => {
  it.each([6, 10, 16])('are found in a song of %i minutes, none too long to learn', (minutes) => {
    const { score, form } = read(longSong({ minutes }));
    const { sections, cuts } = form;
    expect(sections[0]).toBe(1);
    expect(cuts).toEqual([...new Set(cuts)].sort((x, y) => x - y));
    for (const start of sections) expect(cuts).toContain(start);
    sections.forEach((from, i) => {
      const to = (sections[i + 1] ?? score.barCount + 1) - 1;
      const notes = score.melody.filter(({ bar }) => bar >= from && bar <= to).length;
      expect(to - from + 1).toBeLessThanOrEqual(SECTION_BARS);
      if (to - from >= 4) expect(notes).toBeLessThanOrEqual(SECTION_NOTES);
    });
  });

  it('are found in a moment', () => {
    const score = parseScore(longSong({ minutes: 16 }));
    const at = performance.now();
    formOf(score, 2);
    expect(performance.now() - at).toBeLessThan(500);
  });

  it('go on after Z with two letters', () => {
    const shape = Array.from({ length: 30 }, (_, i) =>
      String.fromCharCode(65 + i + (i > 25 ? 6 : 0)),
    );
    const { names } = read(shaped(shape.map((name) => `${name}8|`).join(' '), 4));
    expect(names.split(' ').slice(24)).toEqual(['Y', 'Z', 'AA', 'AB', 'AC', 'AD']);
  });
});
