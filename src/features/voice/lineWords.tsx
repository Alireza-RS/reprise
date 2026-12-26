// What the page about one line of a song says: what each way of singing it asks
// for, and what a try has come to.

import { plural } from '../../app/format';
import { wordAt, type SungLine } from '../../engine/voice/lines';
import {
  homeOf,
  onTime,
  type Liberty,
  type Due,
  type Phrase,
  type Verdict,
  type Way,
} from '../../engine/voice/phrasing';
import type { Bar } from './Graph';
import { noteWords } from './passage';
import { awayWords } from './words';

export const WAY_NAMES: Readonly<Record<Way, string>> = {
  say: 'Say it',
  breath: 'One breath',
  band: 'With the band',
  alone: 'Alone',
  late: 'Early or late',
};

/** Who keeps the time while somebody sings a line. */
export type With = 'band' | 'click' | 'record';

/** “home”, or "note 7" where the song has no words. */
export function calledAt(line: SungLine, i: number): string {
  const word = wordAt(line, i);
  return word ? `“${word}”` : `note ${i + 1}`;
}

const ms = (time: number) => `${Math.max(10, 10 * Math.round(Math.abs(time) / 10))} ms`;
/** "140 ms late". */
export const offBy = (time: number): string => `${ms(time)} ${time < 0 ? 'early' : 'late'}`;

/** What a way of singing a line asks for. */
export function asked(way: Way, line: SungLine, home: number, others: With | null): string {
  const isWorded = line.words !== '';
  const who = others === 'click' ? 'the click goes on' : `the ${others ?? 'band'} plays`;
  switch (way) {
    case 'say':
      return isWorded
        ? 'Say the words in time, as if you told them to somebody.'
        : 'Say the line on “la”, in time.';
    case 'breath':
      return 'Sing all of it on one breath. Breathe in while the app counts, low and without hurry.';
    case 'band':
      return others === 'band'
        ? 'Sing it while the band plays. They have everything but the tune: that is yours.'
        : `Sing it while ${who}.`;
    case 'alone':
      return 'The app counts, and then it falls silent. Keep the pace by yourself until the line is over.';
    case 'late':
      return `Take your time with it. Come in after the beat, or hurry ahead of it, while ${who}. On ${calledAt(line, home)} the two of you are together again.`;
  }
}

/** What is heard in each of the ways of taking liberties. */
export const HOW_FREE: Readonly<Record<Liberty['name'], (home: string) => string>> = {
  back: (home) =>
    `Here the tune comes in late and catches up little by little. On ${home} it is there.`,
  ahead: (home) => `Here it hurries ahead of the beat, and then it waits. On ${home} it is there.`,
  pulled: (home) =>
    `Here it begins in time, hangs back in the middle, and is there again on ${home}.`,
};

/** For a song that plays somewhere else, such as a record: what to do, and why. */
export const WITH_A_RECORD =
  'Play the record wherever you have it, from a little before this line. Tap its beat, beginning on a “one”, all through the line, and sing. The app cannot hear your record: your taps tell it where the beat is. Put headphones on, or the microphone hears the singer on the record and not you.';

export interface Told {
  way: Way;
  line: SungLine;
  due: readonly Due[];
  beatMs: number;
  verdict: Verdict;
  phrase: Phrase;
  notes: readonly Bar[];
  with: With | null;
}

/** What a try has come to: the thing itself, and what to do about it. */
export function told(tried: Told): { head: string; more: string } {
  const { way, line, due, beatMs, verdict, phrase, notes } = tried;
  const { syllables, sung, breaths, onOneBreath, slower } = phrase;
  const { said, about, base } = verdict;
  const free = onTime(beatMs);
  const offs = syllables.flatMap(({ late }) => (late === null ? [] : [late - base]));
  const onBeat = offs.filter((off) => Math.abs(off) <= free).length;
  const it = about === undefined ? '' : calledAt(line, about);
  const byIt = about === undefined ? 0 : (syllables[about]!.late ?? base) - base;
  const lag = phrase.lag ?? 0;
  const who = tried.with === 'band' ? 'the band' : 'the beat';
  const right = sung ? `${sung.right} of ${plural(sung.total, 'note')}` : '';
  const strayed = sung?.notes.findIndex(({ outcome }) => outcome !== 'right') ?? -1;
  const first =
    sung && strayed >= 0
      ? `The first that strayed is ${noteWords(notes[strayed]!, sung.notes[strayed]!)}.`
      : '';
  const home = calledAt(line, homeOf(due));
  switch (said) {
    case 'unheard':
      return {
        head: 'The app heard too little to say anything about it.',
        more: 'Come nearer to the microphone, or be a little louder. If you did, look whether this is the right line: the words above are the ones it waits for.',
      };
    case 'together':
      return {
        head: 'Every syllable came with its beat.',
        more: 'The moment of a syllable is where its vowel begins. That is what a band hears as well.',
      };
    case 'off':
      return verdict.correct
        ? { head: 'In time, nearly all of it.', more: `Only ${it} strayed: ${offBy(byIt)}.` }
        : {
            head: `${onBeat} of ${plural(due.length, 'syllable')} came at their moment.`,
            more: `Furthest away was ${it}, ${offBy(byIt)}. Take it slower first, and knock the beat on the table while you speak.`,
          };
    case 'dragged':
      return {
        head: `All of it came about ${ms(lag)} late.`,
        more: 'What belongs on the beat is the vowel. The consonants before it, the “str” in “street”, have to begin earlier. (Wireless headphones make the click itself late. Then it was not you.)',
      };
    case 'rushed':
      return {
        head: `All of it came about ${ms(lag)} early.`,
        more: 'Let the click come first, and answer it.',
      };
    case 'one-breath':
      return {
        head: `All on one breath: ${onOneBreath.toFixed(1)} seconds.`,
        more: verdict.isClean
          ? `And ${right} on pitch.`
          : `Now listen to the notes as well: ${right} were on pitch. ${first}`,
      };
    case 'breathed':
      return {
        head: `You breathed before ${it}.`,
        more: `${breaths.length > 1 ? 'And once more after that. ' : ''}So far your breath reaches for ${onOneBreath.toFixed(1)} seconds. Take the next one lower and wider, and begin the line more gently: what you spend on the first words is missing at the last. A little faster is easier too.`,
      };
    case 'let-go':
      return {
        head: 'You let go of the last note early.',
        more: 'It belongs to the line for as long as it is written. Begin more gently, and some air is left for it.',
      };
    case 'with-band':
      return {
        head: `Together with ${who}, and ${right} on pitch.`,
        more: verdict.isClean ? '' : first,
      };
    case 'other-key':
      return {
        head: `You sang it ${awayWords(sung!.moved)} than the band plays it.`,
        more: 'By yourself that is no mistake at all. With others it is, but here all of them can come to where you are.',
      };
    case 'pitch':
      return { head: `${right} were on pitch.`, more: `${first} Look at your notes below.` };
    case 'kept':
      return {
        head: 'You kept the pace by yourself.',
        more: `By the end you were within ${Math.max(1, Math.round(100 * Math.abs(slower ?? 0)))} per cent of the count, and ${right} on pitch.`,
      };
    case 'slower':
    case 'faster':
      return {
        head: `You went ${Math.round(100 * Math.abs(slower ?? 0))} per cent ${said} than the count.`,
        more:
          said === 'slower'
            ? 'Keep the beat somewhere in your body, in a foot or a finger, and count on through the long notes.'
            : 'Keep the beat somewhere in your body, in a foot or a finger, and give the long notes all of their time.',
      };
    case 'free': {
      const far = offs.reduce((most, off) => (Math.abs(off) > Math.abs(most) ? off : most), 0);
      return {
        head: `Up to ${offBy(far)} on the way, and back on ${home}.`,
        more: `That is the whole art of it: ${who} keeps the time, and you may leave it because you come back.`,
      };
    }
    case 'not-free':
      return {
        head: 'You sang it nearly as it is written.',
        more: `Let ${who} go ahead before you begin. Then say the small words closer together, so that ${home} comes in time again.`,
      };
    case 'not-back':
      return {
        head:
          way === 'late'
            ? `You were free, but ${home} came ${offBy(byIt)}.`
            : `By ${home} you had lost ${who}: ${offBy(byIt)}.`,
        more: `The line leads to that word, and there the two of you meet again. Hurry the small words before it, not the word itself.`,
      };
  }
}
