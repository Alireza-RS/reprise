import { describe, expect, it } from 'vitest';
import { alikeText, asKept, gapName, gapText, type GapText } from '../src/content/gaps';
import { wayToFind, wayToRead } from '../src/content/gaps/notes';
import { NOTE_WORDS, wordsFor } from '../src/content/gaps/patterns';
import { lessonById } from '../src/content/lessons';
import {
  LETTERS,
  midiToSpelled,
  noteAtStaffStep,
  noteName,
  staffStep,
  type Clef,
} from '../src/engine/music/notes';
import type { Found } from '../src/engine/session/sitting';
import { Catalog } from '../src/engine/skills/catalog';
import type { NoteAnswer } from '../src/engine/skills/learner';
import { LESSON_BEHIND, type NoteRule, type Pattern } from '../src/engine/skills/patterns';
import { builtInSongs } from '../src/engine/songs/library';

// What the app says about a gap. Every sentence that names a note, a place or
// a key is checked against the staff and the keyboard themselves.

const catalog = new Catalog(builtInSongs());
const CLEFS: readonly Clef[] = ['treble', 'bass'];
/** From two ledger lines below the staff to two above it. */
const PLACES = Array.from({ length: 17 }, (_, i) => i - 4);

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

describe('the way to a key', () => {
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
  it('link to the lesson under which the gap is kept as well', () => {
    for (const rule of Object.keys(NOTE_WORDS) as (keyof typeof NOTE_WORDS)[]) {
      const kind = /place|line|bass|treble/.test(rule) ? 'staff' : 'keyboard';
      expect(wordsFor(rule)!.lesson, rule).toBe(LESSON_BEHIND[rule as NoteRule] ?? kind);
    }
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
});

describe('what is said about everything else', () => {
  const passage = 'song.five-finger-walk.notes.1-4';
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
  const alone = pattern({
    rule: 'one-note',
    fits: 2,
    of: 2,
    on: ['keys.treble.62'],
    example: { skill: 'keys.treble.62', want: 62, got: 64 },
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
  it('is the same from what is kept as from what was found', () => {
    const swapped = pattern({ rule: 'swapped', on: ['keys.treble.62', 'keys.treble.71'] });
    const about = found({ root: 'theory.keyboard', pattern: swapped });
    expect(gapName(asKept(about), catalog)).toBe('D4 and B4 taken for each other');
    expect(asKept(found({ root: 'rhythm.pulse' }))).toEqual({ root: 'rhythm.pulse' });
  });
});
