import { describe, expect, it } from 'vitest';
import { alikeText, asKept, gapName, gapText, saidText, type GapText } from '../src/content/gaps';
import { wayToFind, wayToRead } from '../src/content/gaps/notes';
import { NOTE_WORDS, PASS_WORDS, wordsFor } from '../src/content/gaps/patterns';
import { lessonById } from '../src/content/lessons';
import {
  diatonicIndex,
  fromDiatonicIndex,
  isNatural,
  LETTERS,
  midiToSpelled,
  noteAtStaffStep,
  noteName,
  staffPlace,
  staffStep,
  type Clef,
} from '../src/engine/music/notes';
import type { Found, Talk } from '../src/engine/session/sitting';
import { Catalog } from '../src/engine/skills/catalog';
import type { NoteAnswer } from '../src/engine/skills/learner';
import {
  LESSON_BEHIND,
  NOTE_RULES,
  PASS_RULES,
  type NoteRule,
  type Pattern,
} from '../src/engine/skills/patterns';
import { builtInSongs } from '../src/engine/songs/library';

// What the app says about a gap. Every sentence that names a note, a place or
// a key is checked against the staff and the keyboard themselves.

const catalog = new Catalog(builtInSongs());
const CLEFS: readonly Clef[] = ['treble', 'bass'];
/** From two ledger lines below the staff to two above it. */
const PLACES = Array.from({ length: 17 }, (_, i) => i - 4);
const IN_WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

const found = (more: Partial<Found> & Pick<Found, 'root'>): Found => ({
  skill: more.root,
  pattern: null,
  checked: [],
  isWide: false,
  bar: null,
  isFine: false,
  before: null,
  ...more,
});
const pattern = (more: Partial<Pattern> & Pick<Pattern, 'rule'>): Pattern => ({
  clef: 'treble',
  fits: 3,
  of: 3,
  on: [],
  example: null,
  ...more,
});
const said = (about: Found, answers: NoteAnswer[] = []) =>
  gapText(about, { catalog, learner: { answers } });
const wrong = (skill: string, want: number, got: number, times = 1): NoteAnswer => ({
  t: 0,
  skill,
  want,
  got,
  times,
});

/** What every text has to keep to, whatever it is about. */
function isSound(text: GapText, about: string) {
  const { title, seen, why, todo, lesson } = text;
  for (const [name, part] of Object.entries({ title, seen, why, todo })) {
    const where = `${about}: ${name}`;
    expect(part, where).not.toMatch(/undefined|null|NaN|\$\{|\b[a-z]+\.[a-z0-9]/);
    expect(part, where).not.toMatch(/ {2}|\s$|^\s| ,| \.|\.\.|[—–]/);
    if (name !== 'title' && part) expect(part, where).toMatch(/[.?”]$/);
    if (part) expect(part[0], where).toBe(part[0]!.toUpperCase());
  }
  expect(title.length, about).toBeGreaterThan(8);
  expect(title.length, about).toBeLessThan(75);
  expect(title, about).not.toMatch(/\.$/);
  expect(why.length, about).toBeGreaterThan(40);
  if (lesson !== null) expect(lessonById(lesson), `${about}: lesson ${lesson}`).toBeTruthy();
}

describe('the way to a note on the staff', () => {
  it('starts at a landmark that is where it is said to be, and arrives at the note', () => {
    for (const clef of CLEFS)
      for (const step of PLACES) {
        const note = noteAtStaffStep(step, clef);
        const { from, letters, text } = wayToRead(note, clef);
        const where = `${clef} ${step}`;
        const start = noteAtStaffStep(from, clef);
        // One letter for each place, line or space, counted from the landmark.
        const by = Math.sign(step - from);
        expect(letters, where).toEqual(
          Array.from(
            { length: Math.abs(step - from) + 1 },
            (_, i) => fromDiatonicIndex(diatonicIndex(start) + i * by).letter,
          ),
        );
        expect(letters.at(-1), where).toBe(note.letter);
        if (letters.length === 1) continue;
        expect(text, where).toContain(letters.join(', '));
        expect(text, where).toContain(by > 0 ? ' up, and' : ' down, and');
        expect(text, where).toContain(`the note ${staffPlace(step)} is ${note.letter}.`);
        const away = letters.length - 1;
        expect(text, where).toContain(`${IN_WORDS[away]} ${away === 1 ? 'place' : 'places'} `);
        // Never far: from two ledger lines away it is four places at the most.
        expect(letters.length, where).toBeLessThanOrEqual(5);
      }
    // Further out than any song of the app goes, and still in words.
    for (const [clef, top] of [
      ['treble', 8],
      ['bass', 10],
    ] as const)
      for (let away = 1; away <= 8; away += 1) {
        const { text } = wayToRead(noteAtStaffStep(top + away, clef), clef);
        expect(text).toContain(`From there it is ${IN_WORDS[away]} place`);
      }
  });

  it('names landmarks that really are what they are called', () => {
    /** The place each landmark is said to be on, by hand: 0 is the bottom line, 1 the space above it. */
    const byHand: [Clef, number, RegExp, string][] = [
      ['treble', 2, /^G is the line that the clef curls round\./, 'G4'],
      ['treble', -2, /^This is middle C, on a short line of its own just below the staff\./, 'C4'],
      ['treble', 5, /^C is the third space from below\./, 'C5'],
      ['treble', 8, /^F is the top line\./, 'F5'],
      ['treble', 0, /^E is the bottom line\./, 'E4'],
      ['bass', 6, /^F is the line between the two dots of the clef\./, 'F3'],
      ['bass', 10, /^This is middle C, on a short line of its own just above the staff\./, 'C4'],
      ['bass', 3, /^C is the second space from below\./, 'C3'],
      ['bass', 0, /^G is the bottom line\./, 'G2'],
      ['bass', 8, /^A is the top line\./, 'A3'],
    ];
    for (const [clef, step, says, name] of byHand) {
      const note = noteAtStaffStep(step, clef);
      expect(noteName(note)).toBe(name);
      expect(wayToRead(note, clef).text).toMatch(says);
    }
    // From middle C it does not say "C is middle C".
    const text = wayToRead(noteAtStaffStep(-1, 'treble'), 'treble').text;
    expect(text).toMatch(/^Start from middle C, .* one place up, and each .*: C, D\./);
  });
});

describe('the way to a key', () => {
  it('says beside which black keys it lies, for each of the twelve', () => {
    for (let midi = 21; midi <= 108; midi += 1) {
      const text = wayToFind(midi, 'X');
      const isBlack = (key: number) => !isNatural(key);
      // The black keys of the group it belongs to: C to E lie around two, F to B around three.
      const inGroup = midi % 12 <= 4 ? 'two' : 'three';
      expect(text, `${midi}`).toMatch(new RegExp(`the ${inGroup} black (ones|keys)`));
      if (isBlack(midi)) {
        const left = isBlack(midi - 2);
        const right = isBlack(midi + 2);
        const says = left && right ? 'the middle one' : left ? 'the right one' : 'the left one';
        expect(text, `${midi}`).toContain(`${says} of the`);
      } else if (!isBlack(midi - 1)) expect(text, `${midi}`).toContain('just left of the');
      else if (!isBlack(midi + 1)) expect(text, `${midi}`).toContain('just right of the');
      else expect(text, `${midi}`).toMatch(/between the (two|first|second)/);
    }
  });

  it('and how far from middle C', () => {
    expect(wayToFind(60, 'C')).toContain('in the stretch of keys that begins with middle C.');
    expect(wayToFind(71, 'B')).toContain('in the stretch of keys that begins with middle C.');
    expect(wayToFind(72, 'C')).toContain('an octave above the stretch that begins with middle C.');
    expect(wayToFind(59, 'B')).toContain('an octave below the stretch');
    expect(wayToFind(36, 'C')).toContain('two octaves below the stretch');
    expect(wayToFind(108, 'C')).toContain('four octaves above the stretch');
  });
});

describe('the words for mistakes that follow a rule', () => {
  it('are there for every rule, with a name for the middle of a sentence and a lesson that exists', () => {
    for (const rule of [...NOTE_RULES, ...PASS_RULES]) {
      if (rule === 'one-note' || rule === 'swapped') {
        expect(wordsFor(rule)).toBeNull();
        continue;
      }
      for (const clef of [null, ...CLEFS]) {
        const { name, title, why, todo, lesson } = wordsFor(rule, clef)!;
        expect(name[0], rule).toBe(name[0]!.toLowerCase());
        expect(name, rule).not.toMatch(/\.$/);
        isSound({ title, seen: 'Seen.', why, todo, lesson, picture: null }, rule);
      }
    }
    expect(wordsFor('no-such-rule')).toBeNull();
    expect(Object.keys(NOTE_WORDS).length + Object.keys(PASS_WORDS).length).toBe(
      NOTE_RULES.length + PASS_RULES.length - 2,
    );
  });

  it('link to the lesson under which the gap is kept as well', () => {
    for (const rule of Object.keys(NOTE_WORDS) as (keyof typeof NOTE_WORDS)[]) {
      const kind = /place|line|bass|treble/.test(rule) ? 'staff' : 'keyboard';
      expect(wordsFor(rule)!.lesson, rule).toBe(LESSON_BEHIND[rule as NoteRule] ?? kind);
    }
  });

  it('say of the two clefs what is so', () => {
    const [line, G, F] = [0, 2, 6].map((step) =>
      CLEFS.map((clef) => noteAtStaffStep(step, clef).letter),
    );
    expect(line).toEqual(['E', 'G']);
    expect([G![0], F![1]]).toEqual(['G', 'F']);
    expect(wordsFor('bass-as-treble')!.why).toContain('E in the treble and G in the bass');
    expect(wordsFor('treble-as-bass')!.why).toContain('G in the bass and E in the treble');
    // Always two letters further on in the bass.
    for (const step of PLACES) {
      const [high, low] = CLEFS.map((clef) =>
        LETTERS.indexOf(noteAtStaffStep(step, clef).letter),
      ) as [number, number];
      expect((low - high + 7) % 7).toBe(2);
    }
    // "The second line from the top", "the second line from the bottom".
    expect(staffPlace(6)).toContain('fourth line');
    expect(staffPlace(2)).toContain('second line');
    expect(wordsFor('line-above')!.todo).toContain('It is F, the second line from the top.');
    expect(wordsFor('line-below')!.todo).toContain('It is G, the second line from the bottom.');
  });
});

describe('what is said about a pattern', () => {
  it('gives the numbers, the last example and a picture of it', () => {
    const text = said(
      found({
        root: 'theory.staff',
        skill: 'reading.bass.50',
        pattern: pattern({
          rule: 'bass-as-treble',
          clef: 'bass',
          fits: 4,
          of: 5,
          on: ['reading.bass.50', 'reading.bass.48', 'reading.bass.43'],
          example: { skill: 'reading.bass.43', want: 4, got: 2 },
        }),
      }),
    );
    isSound(text, 'bass-as-treble');
    expect(text.seen).toBe(
      '4 of your last 5 answers in the bass clef went wrong in this one way, on 3 different notes. The last one was G, and you called it E.',
    );
    // The same place, the bottom line, in both clefs.
    expect(text.picture).toEqual({
      kind: 'clefs',
      treble: { letter: 'E', octave: 4, alter: 0 },
      bass: { letter: 'G', octave: 2, alter: 0 },
      asked: 'bass',
    });
  });

  it('names keys as they are written, with sharps or with flats', () => {
    const flat = said(
      found({
        root: 'theory.semitone',
        pattern: pattern({
          rule: 'no-black',
          on: ['keys.treble.70-B', 'keys.treble.75-E'],
          example: { skill: 'keys.treble.70-B', want: 70, got: 71 },
        }),
      }),
    );
    expect(flat.seen).toContain('All of your last 3 answers of this kind');
    expect(flat.seen).toContain('The last one was B♭4, and you pressed B4.');
    expect(flat.picture).toEqual({ kind: 'keys', right: [70], wrong: 71, flats: true });
    const sharp = said(
      found({
        root: 'theory.semitone',
        pattern: pattern({
          rule: 'no-black',
          on: ['keys.treble.66', 'keys.treble.61'],
          example: { skill: 'keys.treble.66', want: 66, got: 65 },
        }),
      }),
    );
    expect(sharp.seen).toContain('F♯4, and you pressed F4.');
    expect(sharp.picture).toMatchObject({ flats: false });
    // A black key pressed for a white one: named by its sharp, as on most pages.
    const [natural, bent] = ['keys.treble.64', 'keys.treble.70-B'].map((root) =>
      said(found({ root }), [wrong(root, 64, 66)]),
    );
    expect(natural!.seen).toBe('Your hand went to F♯4.');
    expect(bent!.seen).toBe('Your hand went to G♭4.');
  });

  it('counts jumps against steps, and runs against runs', () => {
    const jump = said(
      found({
        root: 'song.small-waltz.notes.1-4',
        pattern: pattern({
          rule: 'after-jump',
          clef: null,
          fits: 4,
          of: 7,
          elsewhere: { missed: 1, of: 20 },
        }),
      }),
    );
    expect(jump.seen).toBe('4 of 7 notes after a jump went wrong. After a step it was 1 of 20.');
    const ahead = said(
      found({ root: 'rhythm.pulse', pattern: pattern({ rule: 'ahead', clef: null, of: 5 }) }),
    );
    expect(ahead.seen).toBe('This showed in 3 of your last 5 runs.');
    isSound(jump, 'after-jump');
    isSound(ahead, 'ahead');
  });

  it('says of two that are swapped how to be sure of one', () => {
    const keys = said(
      found({
        root: 'theory.keyboard',
        pattern: pattern({ rule: 'swapped', on: ['keys.treble.62', 'keys.treble.71'] }),
      }),
    );
    isSound(keys, 'swapped keys');
    expect(keys.title).toBe('You take D4 and B4 for each other');
    expect(keys.why).toContain('D4 is the white key between the two black ones.');
    expect(keys.picture).toMatchObject({ kind: 'keys', right: [62, 71], wrong: null });
    const staff = said(
      found({
        root: 'theory.staff',
        pattern: pattern({ rule: 'swapped', on: ['reading.treble.64', 'reading.treble.65'] }),
      }),
    );
    isSound(staff, 'swapped notes');
    expect(staff.title).toBe('You take E and F for each other');
  });
});

describe('what is said about a single note', () => {
  it('is sound for every note in both clefs, read and found', () => {
    for (const clef of CLEFS)
      for (const step of PLACES) {
        const note = noteAtStaffStep(step, clef);
        for (const alter of [0, 1, -1]) {
          const spelled = { ...note, alter };
          const midi =
            12 * (note.octave + 1) +
            [0, 2, 4, 5, 7, 9, 11]['CDEFGAB'.indexOf(note.letter)]! +
            alter;
          const usual = midiToSpelled(midi).letter === note.letter ? '' : `-${note.letter}`;
          for (const kind of ['reading', 'keys'] as const) {
            const root = `${kind}.${clef}.${midi}${usual}`;
            if (!catalog.get(root)) continue;
            const want = kind === 'reading' ? LETTERS.indexOf(note.letter) : midi;
            const got = kind === 'reading' ? (want + 1) % 7 : midi + 1;
            const text = said(found({ root }), [wrong(root, want, got, 2)]);
            isSound(text, root);
            expect(text.title).toContain(noteName(spelled, { octave: kind === 'keys' }));
            expect(text.seen).toContain('twice now');
            const { picture } = text;
            if (kind === 'keys') {
              expect(picture).toEqual({
                kind: 'keys',
                right: [midi],
                wrong: got,
                flats: alter < 0,
              });
            } else {
              const { way } = picture as Extract<GapText['picture'], { kind: 'staff' }>;
              expect(way.at(-1)).toEqual(spelled);
              // Place by place from the landmark to the note, without a turn.
              const from = wayToRead(spelled, clef).from;
              const by = Math.sign(step - from);
              expect(way.map((n) => staffStep(n, clef))).toEqual(
                Array.from({ length: Math.abs(step - from) + 1 }, (_, i) => from + i * by),
              );
              // There is only a way to go where it is not a landmark itself.
              expect(text.todo).toMatch(step === from ? /^Look at it/ : /^Go that way/);
            }
          }
        }
      }
  });

  it('says what the search has shown: read rightly, or wrong before the hand moved', () => {
    const root = 'keys.treble.62';
    const holds = { is: 'beneath', asked: 1, right: 1, verdict: 'holds' } as const;
    const read = said(found({ root, checked: [{ skill: 'reading.treble.62', ...holds }] }), [
      wrong(root, 62, 64),
      wrong(root, 62, 64),
    ]);
    expect(read.seen).toBe(
      'You read it rightly: you called it D. The way from the name to the key is what goes wrong, and your hand went to E4, twice now.',
    );
    expect(said(found({ root }), [wrong(root, 62, 64)]).seen).toBe('Your hand went to E4.');
    expect(said(found({ root })).seen).toBe('The key was not found.');
    const reading = said(found({ skill: root, root: 'reading.treble.62' }), [
      wrong('reading.treble.62', 1, 5),
    ]);
    expect(reading.seen).toBe(
      'It goes wrong before the hand has moved. You took this note for an A.',
    );
  });
});

describe('what is said about everything else', () => {
  const passage = 'song.five-finger-walk.notes.1-4';
  it('a passage whose parts all hold', () => {
    const checked = [
      { skill: 'keys.treble.62', is: 'beneath', asked: 1, right: 1, verdict: 'holds' },
    ] as const;
    const all = said(found({ root: passage, checked }));
    isSound(all, 'passage');
    expect(all.seen).toContain('What it rests on went right just now');
    expect(all.todo).toContain('Nothing is timed here');
    const timed = said(found({ root: 'song.five-finger-walk.time.1-4' }));
    isSound(timed, 'passage in time');
    expect(timed.todo).toContain('one step slower');
    // What has not been looked at is not said to have gone well.
    expect(timed.seen).toBe('It went wrong twice running. The slips are spread over all of it.');
    const bar = said(found({ root: passage, bar: 3 }));
    isSound(bar, 'one bar');
    expect(bar.title).toBe('Most of it goes wrong in bar 3');
    expect(bar.seen).toBe('Of your last slips here, most fell into this one bar.');
    expect(bar.todo).toContain('bar 3 by itself');
  });

  it('others of the same kind that went wrong as well', () => {
    const missing = { is: 'beside', asked: 2, right: 0, verdict: 'missing' } as const;
    const text = said(
      found({
        skill: 'keys.treble.62',
        root: 'theory.keyboard',
        isWide: true,
        checked: [{ skill: 'keys.treble.65', ...missing }],
      }),
    );
    isSound(text, 'wide');
    expect(text.seen).toBe('F4 went wrong as well.');
    expect(text.lesson).toBe('keyboard');
    const seen = (...others: string[]) =>
      said(
        found({
          root: 'theory.keyboard',
          isWide: true,
          checked: others.map((skill) => ({ skill, ...missing })),
        }),
      ).seen;
    expect(seen('keys.treble.65', 'keys.treble.60')).toBe('F4 and C4 went wrong as well.');
    expect(seen('keys.treble.65', 'keys.treble.60', 'keys.treble.67')).toBe(
      'F4, C4 and G4 went wrong as well.',
    );
  });

  it('something underneath, and the thing itself', () => {
    const under = said(found({ skill: 'rhythm.eighths', root: 'rhythm.pulse' }));
    isSound(under, 'underneath');
    expect(under.title).toMatch(/^What is missing: [a-z]/);
    isSound(said(found({ root: 'rhythm.pulse' })), 'itself');
    isSound(said(found({ root: 'theory.octave' })), 'a lesson');
  });

  it('nothing at all', () => {
    const fine = said(found({ root: 'keys.treble.62', isFine: true }));
    isSound(fine, 'fine');
    expect(fine.title).toBe('Nothing is missing here');
    expect(fine.seen).toContain('nothing rests underneath it');
    const holds = { is: 'beneath', asked: 1, right: 1, verdict: 'holds' } as const;
    const looked = said(
      found({ root: 'keys.treble.62', isFine: true, checked: [{ skill: 'theory.x', ...holds }] }),
    );
    expect(looked.seen).toContain('what it rests on went right just now');
  });

  it('is sound for everything the app can look into', () => {
    const songs = catalog.allSongs().flatMap((song) => {
      const path = catalog.path(song.id)!;
      return [path.whole, path.through, ...path.steps.flatMap((s) => [s.notes, s.time, s.sing!])];
    });
    for (const root of [...catalog.fixedSkills().map((def) => def.id), ...songs]) {
      isSound(said(found({ root })), root);
      isSound(said(found({ root, skill: passage })), `${root} beneath a passage`);
      isSound(said(found({ root, isFine: true })), `${root}, fine`);
    }
  });
});

describe('what is said in between', () => {
  const known = { catalog, learner: { answers: [] } };
  const alone = pattern({
    rule: 'one-note',
    fits: 2,
    of: 2,
    on: ['keys.treble.62'],
    example: { skill: 'keys.treble.62', want: 62, got: 64 },
  });

  it('has a title and a text for every kind', () => {
    const about = found({ root: 'keys.treble.62', pattern: alone });
    const talks: Exclude<Talk, { kind: 'found' }>[] = [
      { kind: 'slip', message: 'Most likely a slip.' },
      { kind: 'hint', message: 'A hint.' },
      { kind: 'gap', message: 'Two misses.' },
      { kind: 'again', pattern: alone },
      { kind: 'again', pattern: pattern({ rule: 'key-right', on: ['keys.treble.62'] }) },
      { kind: 'reminder', found: about },
      { kind: 'enough', found: about },
      { kind: 'enough', found: null },
    ];
    for (const talk of talks) {
      const { title, text } = saidText(talk, known);
      expect(title.length).toBeGreaterThan(8);
      expect(text).toMatch(/[.]$/);
      expect(text).not.toMatch(/undefined|null|\$\{| {2}/);
    }
    expect(saidText(talks[3]!, known).text).toMatch(/^You have pressed E4 for D4 twice now\./);
    expect(saidText(talks[5]!, known).text).toContain(
      'It is the same thing once more: where D4 lies.',
    );
  });

  it('says the same wrong answer in words that fit how often it was', () => {
    const read = { skill: 'reading.treble.64', want: 2, got: 4 };
    const times = (fits: number, of: number) =>
      alikeText({ ...alone, fits, of, example: read }).split('.')[0];
    expect(times(2, 2)).toBe('You have called E G twice now');
    expect(times(3, 4)).toBe('You have called E G three times now');
    expect(times(4, 4)).toBe('You have called E G four times now');
    expect(times(5, 5)).toBe('You have called E G 5 times running now');
    expect(times(5, 6)).toBe('You have called E G 5 times now');
    expect(times(6, 6)).toBe('You have called E G 6 times running now');
    expect(times(6, 7)).toBe('You have called E G 6 times now');
    expect(alikeText(pattern({ rule: 'groups' }))).toContain('“Find the gap”');
  });
});

describe('the name of a gap', () => {
  it('fits into the middle of a sentence, for every kind of gap', () => {
    const name = (gap: Parameters<typeof gapName>[0]) => gapName(gap, catalog);
    expect(name({ root: 'keys.treble.70-B' })).toBe('where B♭4 lies');
    expect(name({ root: 'reading.bass.43' })).toBe('reading G in the bass clef');
    expect(name({ root: 'theory.octave' })).toMatch(/^the reason behind it, “.+”$/);
    expect(name({ root: 'rhythm.pulse' })[0]).toMatch(/[a-z]/);
    expect(name({ root: 'theory.staff', rule: 'bass-as-treble', on: [] })).toBe(
      'the bass clef read as if it were the treble',
    );
    const two = {
      root: 'theory.keyboard',
      rule: 'swapped',
      on: ['keys.treble.62', 'keys.treble.71'],
    };
    expect(name(two)).toBe('D4 and B4 taken for each other');
    // A skill the app no longer has keeps at least its id.
    expect(name({ root: 'gone.from.the.app' })).toBe('gone.from.the.app');
  });

  it('is the same from what is kept as from what was found', () => {
    const swapped = pattern({ rule: 'swapped', on: ['keys.treble.62', 'keys.treble.71'] });
    const about = found({ root: 'theory.keyboard', pattern: swapped });
    expect(gapName(asKept(about), catalog)).toBe('D4 and B4 taken for each other');
    expect(asKept(found({ root: 'rhythm.pulse' }))).toEqual({ root: 'rhythm.pulse' });
  });
});
