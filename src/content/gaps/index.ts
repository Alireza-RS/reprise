// What the app says when it has found a gap: what was seen, why it happens,
// and what to do. Everything here is worked out from what was found, so that
// nothing is said that was not seen.

import { plural } from '../../app/format';
import {
  LETTERS,
  noteAtStaffStep,
  noteName,
  staffStep,
  type Clef,
  type Letter,
  type SpelledNote,
} from '../../engine/music/notes';
import type { Found, Talk } from '../../engine/session/sitting';
import type { Catalog } from '../../engine/skills/catalog';
import type { Learner, NoteAnswer } from '../../engine/skills/learner';
import { readNoteSkill, type NoteSkill } from '../../engine/skills/noteskill';
import type { Pattern } from '../../engine/skills/patterns';
import type { GapData } from '../../engine/skills/types';
import { wayToFind, wayToRead } from './notes';
import { wordsFor } from './patterns';

export type Picture =
  /** The same place on the staff in both clefs. */
  | { kind: 'clefs'; treble: SpelledNote; bass: SpelledNote; asked: Clef }
  /** The way to a note, from a place that is easy to be sure of. */
  | { kind: 'staff'; clef: Clef; way: SpelledNote[] }
  /** Keys: the ones that are meant, and the one that was pressed instead. */
  | { kind: 'keys'; right: number[]; wrong: number | null; flats: boolean };

export interface GapText {
  title: string;
  /** What was seen, in numbers where there are any. */
  seen: string;
  why: string;
  /** What to do, or what comes next. */
  todo: string;
  picture: Picture | null;
  /** The lesson that goes to the bottom of it. */
  lesson: string | null;
}

interface Known {
  catalog: Pick<Catalog, 'get'>;
  learner: Pick<Learner, 'answers'>;
}

const TIMES: Readonly<Record<number, string>> = { 2: 'twice', 3: 'three times', 4: 'four times' };
const timesOver = (n: number) => TIMES[n] ?? `${n} times`;
const small = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const letterOf = (index: number): Letter => LETTERS[index]!;
const listed = (names: readonly string[]) =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** "All 3 of your last answers here", or "3 of your last 4". */
const outOf = (fits: number, of: number, what: string) =>
  fits === of ? `All of your last ${of} ${what}` : `${fits} of your last ${of} ${what}`;

const keyName = ({ note }: NoteSkill, midi: number) => noteName(midi, { flats: note.alter < 0 });

/** What was asked for and what was given, named. */
function names(skill: string, got: number): { asked: string; given: string } {
  const asked = readNoteSkill(skill)!;
  return asked.kind === 'reading'
    ? { asked: noteName(asked.note, { octave: false }), given: letterOf(got) }
    : { asked: noteName(asked.note), given: keyName(asked, got) };
}

function stavesOf({ clef, note }: NoteSkill): Picture {
  const step = staffStep(note, clef);
  return {
    kind: 'clefs',
    treble: noteAtStaffStep(step, 'treble'),
    bass: noteAtStaffStep(step, 'bass'),
    asked: clef,
  };
}

/** The staff from a landmark to a note, place by place. */
function staffOf({ clef, note }: NoteSkill): Picture {
  const to = staffStep(note, clef);
  const { from } = wayToRead(note, clef);
  const by = Math.sign(to - from);
  const way = Array.from({ length: Math.abs(to - from) + 1 }, (_, i) =>
    noteAtStaffStep(from + i * by, clef),
  );
  way[way.length - 1] = note;
  return { kind: 'staff', clef, way };
}

const keysOf = (right: readonly NoteSkill[], wrong: number | null): Picture => ({
  kind: 'keys',
  right: right.map((note) => note.midi),
  wrong,
  flats: right.some((note) => note.note.alter < 0),
});

/** A mistake that follows a rule. */
function patternText(pattern: Pattern): GapText {
  const { rule, clef, fits, of, on, example, elsewhere } = pattern;
  if (rule === 'swapped') return swapText(pattern);
  const words = wordsFor(rule, clef)!;
  const { title, why, todo, lesson } = words;
  if (!example) {
    const seen = elsewhere
      ? `${fits} of ${of} notes after a jump went wrong. After a step it was ${elsewhere.missed} of ${elsewhere.of}.`
      : `This showed in ${fits} of your last ${of} runs.`;
    return { title, seen, why, todo, picture: null, lesson };
  }
  const note = readNoteSkill(example.skill)!;
  const { asked, given } = names(example.skill, example.got);
  const isReading = note.kind === 'reading';
  const where = clef && isReading ? `answers in the ${clef} clef` : 'answers of this kind';
  const seen =
    `${outOf(fits, of, where)} went wrong in this one way, on ${plural(on.length, 'different note')}. ` +
    `The last one was ${asked}, and you ${isReading ? 'called it' : 'pressed'} ${given}.`;
  const isClef = rule === 'bass-as-treble' || rule === 'treble-as-bass';
  const picture = isClef ? stavesOf(note) : isReading ? staffOf(note) : keysOf([note], example.got);
  return { title, seen, why, todo, picture, lesson };
}

/** Two notes, each taken for the other. */
function swapText({ on, fits, of }: Pattern): GapText {
  const [a, b] = on.map((id) => readNoteSkill(id)!) as [NoteSkill, NoteSkill];
  const isReading = a.kind === 'reading';
  const [first, second] = [a, b].map(({ note }) => noteName(note, { octave: !isReading }));
  return {
    title: `You take ${first} and ${second} for each other`,
    seen: `${outOf(fits, of, `answers about these two`)} were the other one of them.`,
    why:
      `So you know that they belong together, and what is missing is which is which. For that it is enough to be sure of one. ` +
      (isReading ? wayToRead(a.note, a.clef).text : wayToFind(a.midi, first!)),
    todo: `Learn ${first} for certain. Then ${second} is simply the other one.`,
    picture: isReading ? staffOf(a) : keysOf([a, b], null),
    lesson: isReading ? 'staff' : 'keyboard',
  };
}

/** The last wrong answers to one note, as long as they were the same. */
function lastWrong(
  skill: string,
  answers: readonly NoteAnswer[],
): { got: number; times: number } | null {
  const own = answers.filter((a) => a.skill === skill);
  const last = own.findLast((a) => a.got !== null);
  if (!last) return null;
  const same = own.filter((a) => a.got === last.got).reduce((sum, a) => sum + a.times, 0);
  return { got: last.got!, times: same };
}

/** One note that cannot be read yet, or one key that cannot be found yet. */
function noteText(found: Found, note: NoteSkill, { learner }: Known): GapText {
  const { skill, root, checked } = found;
  const last = lastWrong(root, learner.answers);
  const name = noteName(note.note);
  const letter = noteName(note.note, { octave: false });
  const given = last && names(root, last.got).given;
  const often = last && last.times > 1 ? `, ${timesOver(last.times)} now` : '';
  if (note.kind === 'reading') {
    const before = root === skill ? '' : 'It goes wrong before the hand has moved. ';
    const way = wayToRead(note.note, note.clef);
    return {
      title: `What is missing: reading ${letter} in the ${note.clef} clef`,
      seen: given
        ? `${before}You took this note for ${/^[AEF]/.test(given) ? 'an' : 'a'} ${given}${often}.`
        : before.trim(),
      why: way.text,
      todo:
        way.letters.length > 1
          ? 'Go that way once in your head and say the letters aloud. Then it is asked again.'
          : 'Look at it once more and say its name aloud. Then it is asked again.',
      picture: staffOf(note),
      lesson: 'staff',
    };
  }
  const isRead = checked.some(
    (c) => c.verdict === 'holds' && readNoteSkill(c.skill)?.kind === 'reading',
  );
  const hand = given ? `your hand went to ${given}${often}` : 'the key was not found';
  return {
    title: `What is missing: where ${name} lies`,
    seen: isRead
      ? `You read it rightly: you called it ${letter}. The way from the name to the key is what goes wrong, and ${hand}.`
      : `${hand.charAt(0).toUpperCase()}${hand.slice(1)}.`,
    why: `The white keys look all the same, and the black ones do not: they stand in twos and threes. ${wayToFind(note.midi, letter)}`,
    todo: 'Look for the group of black keys first, and only then for the key itself.',
    picture: keysOf([note], last?.got ?? null),
    lesson: 'keyboard',
  };
}

/** The passage itself: all its parts are there, and putting them together is not. */
function passageText({ checked, bar, skill }: Found, { catalog }: Known): GapText {
  const isTimed = catalog.get(skill)?.drill !== 'wait-chunk';
  const holds = checked.length > 0 ? 'What it rests on went right just now, each by itself. ' : '';
  if (bar !== null)
    return {
      title: `Most of it goes wrong in bar ${bar}`,
      seen: `${holds}Of your last slips here, most fell into this one bar.`,
      why: 'So what is missing is the way from one note to the next, in that bar. Playing the whole again would mostly practise what goes well already. A small piece can come round three times in the same minute.',
      todo: `Next comes bar ${bar} by itself, and then the whole again.`,
      picture: null,
      lesson: null,
    };
  return {
    title: 'The parts are there, and putting them together is not',
    seen: `${holds || 'It went wrong twice running. '}The slips are spread over all of it.`,
    why: 'Doing two things one after the other without a stop is a skill of its own: the second has to be ready while the first is still going on. There is only room for that when nothing is hurried.',
    todo: isTimed
      ? 'Take it one step slower than you think you need, and only then faster.'
      : 'Nothing is timed here. Look at the next note while you are still holding this one.',
    picture: null,
    lesson: null,
  };
}

/** Everything the learner is told about a gap. */
export function gapText(found: Found, known: Known): GapText {
  const { skill, root, pattern, checked, isWide, isFine } = found;
  const { catalog } = known;
  const titleOf = (id: string) => catalog.get(id)?.title ?? id;
  const lesson = catalog.get(root)?.why ?? null;
  if (isFine)
    return {
      title: 'Nothing is missing here',
      seen:
        checked.length > 0
          ? 'This went right the last time, and what it rests on went right just now.'
          : 'This went right the last time, and nothing rests underneath it.',
      why: 'If it still feels unsure, that is a matter of time and not of a gap. It comes round again by itself, a little before you would forget it.',
      todo: 'You can leave it at that.',
      picture: null,
      lesson: null,
    };
  if (pattern && pattern.rule !== 'one-note') return patternText(pattern);
  if (isWide) {
    const others = checked.filter((c) => c.verdict === 'missing').map((c) => c.skill);
    const isReading = readNoteSkill(others[0]!)?.kind === 'reading';
    const named = others.map((id) => noteName(readNoteSkill(id)!.note, { octave: !isReading }));
    return {
      title: 'It is not this one note',
      seen: `${listed(named)} went wrong as well.`,
      why: `So it would not help to learn one of them by heart. What is missing is the way to tell any of them, and that is one thing to learn and not many.`,
      todo: `Next comes how ${isReading ? 'the staff works' : 'the keys are laid out'}, in short. Then these notes are asked again.`,
      picture: null,
      lesson,
    };
  }
  const note = readNoteSkill(root);
  if (note) return noteText(found, note, known);
  if (catalog.get(root)?.area === 'song') return passageText(found, known);
  if (root !== skill)
    return {
      title: `What is missing: ${small(titleOf(root))}`,
      seen: 'It went wrong by itself as well, with nothing else to think of.',
      why: `${titleOf(skill)}: that rests on it. As long as it is not sure, you would be practising two things at once, and could not tell which of them goes wrong.`,
      todo: 'Next comes the reason behind it, in short. Then it is tried by itself, and then the other again.',
      picture: null,
      lesson,
    };
  return {
    title: `What is missing: ${small(titleOf(root))}`,
    seen:
      checked.length > 0
        ? 'What it rests on went right just now. So it is this itself.'
        : 'Nothing rests underneath it that could be missing. So it is this itself.',
    why: 'Then it is learned once more from its beginning, and a good deal slower than the first time.',
    todo: 'Next comes the reason behind it, in short, and then another go.',
    picture: null,
    lesson,
  };
}

/** What a gap is called, in a list or in the middle of a sentence. */
export function gapName(
  { rule, on = [], root }: Pick<GapData, 'rule' | 'on' | 'root'>,
  catalog: Pick<Catalog, 'get'>,
): string {
  const words = rule ? wordsFor(rule) : null;
  if (words) return words.name;
  if (rule === 'swapped' && on.length === 2) {
    const [a, b] = on.map((id) => {
      const note = readNoteSkill(id);
      return note ? noteName(note.note, { octave: note.kind === 'keys' }) : id;
    });
    return `${a} and ${b} taken for each other`;
  }
  const note = readNoteSkill(root);
  if (note?.kind === 'reading')
    return `reading ${noteName(note.note, { octave: false })} in the ${note.clef} clef`;
  if (note) return `where ${noteName(note.note)} lies`;
  const def = catalog.get(root);
  if (def?.area === 'theory') return `the reason behind it, “${def.title}”`;
  return small(def?.title ?? root);
}

/** A gap as it is found, in the shape in which it is kept. */
export const asKept = ({ pattern, root }: Pick<Found, 'pattern' | 'root'>) => ({
  root,
  ...(pattern ? { rule: pattern.rule, on: pattern.on } : {}),
});

const NO_SLIP =
  'A finger that slips lands somewhere else each time. The same wrong answer each time has a reason';

/** "You have pressed E4 for D4 twice now." */
function sameAgain({ example, fits, of }: Pattern): string {
  const { asked, given } = names(example!.skill, example!.got);
  const isReading = readNoteSkill(example!.skill)!.kind === 'reading';
  const often = fits === of && fits > 4 ? `${fits} times running` : timesOver(fits);
  return `${isReading ? `You have called ${asked} ${given}` : `You have pressed ${given} for ${asked}`} ${often} now.`;
}

/** Said where a skill is practised by itself, when the last wrong answers are alike: "Find the gap" says the rest. */
export const alikeText = (pattern: Pattern): string =>
  pattern.rule === 'one-note'
    ? `${sameAgain(pattern)} ${NO_SLIP}.`
    : 'Your last slips have something in common. “Find the gap” says what it is.';

/** What is said between two drills, besides a gap that was found. */
export function saidText(
  talk: Exclude<Talk, { kind: 'found' }>,
  known: Known,
): { title: string; text: string } {
  switch (talk.kind) {
    case 'slip':
      return { title: 'A slip, most likely', text: talk.message };
    case 'hint':
      return { title: 'A closer look', text: talk.message };
    case 'gap':
      return { title: 'Looking for the gap', text: talk.message };
    case 'again':
      return talk.pattern.rule === 'one-note'
        ? {
            title: 'The same wrong answer again',
            text: `${sameAgain(talk.pattern)} ${NO_SLIP}, and a few quick questions will show it.`,
          }
        : {
            title: 'The last wrong keys have something in common',
            text: 'Before the app says what, one thing has to be ruled out: whoever reads a note wrongly presses the wrong key for it, however well the keys are known. So first a quick question about the reading alone.',
          };
    case 'reminder': {
      const { found } = talk;
      return {
        title: 'This is the one from before',
        text: `It is the same thing once more: ${gapName(asKept(found), known.catalog)}. ${gapText(found, known).todo} It comes round again in a moment.`,
      };
    }
    case 'enough': {
      const { found } = talk;
      return {
        title: 'Enough of this one for today',
        text: found
          ? `It is still the same: ${gapName(asKept(found), known.catalog)}. You have been over that, and it is not there yet. That is fine. It comes round again another day, and the sleep in between does part of the work.`
          : 'This went wrong twice running, so something underneath may be missing. There has been enough to answer in this session, though. When it comes round again and does not go well, the app starts by looking there.',
      };
    }
  }
}
