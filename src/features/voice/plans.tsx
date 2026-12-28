// What each of the small singing exercises asks for, what it says while it is
// sung, and how it judges a try. Nothing here listens, sounds or draws, so all
// of it can be tried out on voices that are made up.

import type { ComponentChildren } from 'preact';
import { plural } from '../../app/format';
import type { DrillResult } from '../../drills/types';
import { noteName } from '../../engine/music/notes';
import { rules } from '../../engine/rules';
import {
  isGoodJoin,
  isGoodSlide,
  readJoined,
  readJump,
  readSlide,
} from '../../engine/voice/exercise';
import {
  hasStopped,
  heldNote,
  longestBreath,
  missBy,
  soundingFor,
  timeOn,
} from '../../engine/voice/held';
import { lengthOf, middle, smoothed, type VoicePoint } from '../../engine/voice/line';
import { heldPitches } from '../../engine/voice/range';
import { To } from '../../ui/To';
import type { Band } from './Graph';
import { Unhurt } from './Unhurt';
import { awayWords, jumpWords, offWords } from './words';

/** Notes the app sounds one after the other, each of them so many seconds long. */
export interface Sounded {
  midis: readonly number[];
  each: number;
}

/** What a look at the line shows while it is being sung. */
export interface Seen {
  /** What to do now, in a few words. */
  say: string;
  detail?: string;
  /** How far the try has got, 0 to 1, and what that is counted in. */
  share?: number;
  count?: string;
  /** There is nothing more to wait for. */
  isOver?: boolean;
}

export interface Judged {
  result: Omit<DrillResult, 'ms' | 'source'>;
  /** What happened and what to do about it. */
  says: ComponentChildren;
}

export interface ExercisePlan {
  prompt: ComponentChildren;
  /** Said the first time, before anything is sung. */
  how: ComponentChildren;
  /** The notes drawn while it is sung, and those shown only afterwards. */
  bands: readonly Band[];
  bandsAfter?: readonly Band[];
  /** The height around which it is sung: a voice in another octave is shown here. */
  about: number;
  low: number;
  high: number;
  /** What the button that sounds it says. */
  sounds: string;
  /** What is sounded before it is the learner's turn. */
  asks: Sounded;
  /** All of it, where what is sounded at first is only the beginning. */
  answer?: Sounded;
  /** The line itself stays hidden until the end: the ear has to find the note, not the eye. */
  isBlind?: boolean;
  watch: (points: readonly VoicePoint[], now: number) => Seen;
  judge: (points: readonly VoicePoint[]) => Judged;
}

/** How far from a note still counts as on it, in cents. */
const near = () => rules().onNoteWithin;
/** Off by less than this share of it is good enough for the best mark. */
const CLOSE = 0.6;

const seconds = (ms: number) => (ms / 1000).toFixed(1);
const cap = (text: string) => text[0]!.toUpperCase() + text.slice(1);
/** In so many steps, so that what is shown does not change a hundred times a second. */
const inSteps = (share: number, steps: number) => Math.round(share * steps) / steps;

/** Where the voice is right now, over the last moments. Null while it is silent. */
function placeNow(points: readonly VoicePoint[], now: number): number | null {
  const recent = points.filter((p) => p.ms > now - 260);
  return recent.length < 4 ? null : middle(recent.map((p) => p.midi));
}

/** Which way to go to reach a note. */
function wayTo(place: number, target: number): Pick<Seen, 'say' | 'detail'> {
  const off = (place - target) * 100;
  if (Math.abs(off) <= near()) return { say: 'On it. Stay there.' };
  const far =
    Math.abs(off) > 250 ? 'a good way' : Math.abs(off) > 110 ? 'a bit more' : 'just a touch';
  return { say: off < 0 ? '▲ Higher' : '▼ Lower', detail: far };
}

// ---- match a note and hold it -----------------------------------------------------------------

/** Longer than this on the way to a note, in ms, is a search. */
const QUICK = 2500;

export function matchPlan(target: number, holdSeconds: number): ExercisePlan {
  const name = noteName(target);
  const hold = holdSeconds * 1000;
  let reached = false;
  return {
    prompt: 'The app sounds a note. Hum it back, and hold it.',
    how: (
      <>
        <p>
          Your voice can stand at any height, also between two keys, so there is nothing to press
          and nothing to hit. You find a note by listening: hum, compare, and let the voice glide
          until the two agree. The band in the picture is the note, and the dark line is you. Inside
          the band is on the note.
        </p>
        <Unhurt />
      </>
    ),
    bands: [{ midi: target, label: name }],
    about: target,
    low: target,
    high: target,
    sounds: 'Hear the note',
    asks: { midis: [target], each: 1.6 },
    watch(points, now) {
      const on = timeOn(points, target, now);
      if (on >= hold) {
        reached = true;
        return { say: '', isOver: true };
      }
      const place = placeNow(points, now);
      return {
        ...(place === null ? { say: 'Hum it back.' } : wayTo(place, target)),
        share: inSteps(on / hold, 20),
        count: `hold ${holdSeconds} s`,
      };
    },
    judge(points) {
      if (reached) {
        const end = points.at(-1)!.ms;
        const held = smoothed(points.filter((p) => p.ms > end - hold));
        const off = middle(held.map((p) => missBy(p.midi, target)));
        const took = Math.max(0, lengthOf(points) - hold);
        const isQuick = took < QUICK && Math.abs(off) <= near() * CLOSE;
        return {
          result: {
            correct: true,
            grade: isQuick ? 3 : 2,
            cents: Math.round(off),
            expected: name,
          },
          says: (
            <>
              You held {name}, {offWords(off)}
              {Math.abs(off) < 10 ? '' : ' on average'}.
              {took >= QUICK && ` It took you ${seconds(took)} seconds to get there.`}
            </>
          ),
        };
      }
      const held = heldPitches(points, 400).at(-1);
      const place = held?.midi ?? (points.length ? middle(points.map((p) => p.midi)) : null);
      if (place !== null && Math.abs(missBy(place, target)) <= near())
        return {
          result: { correct: false, grade: 1, expected: name },
          says: (
            <>
              You found {name} and let go of it too soon. It counts once you have stayed on it for{' '}
              {plural(holdSeconds, 'second')} in one go. Breathe in first, then hum it again.
            </>
          ),
        };
      return {
        result: {
          correct: false,
          grade: 1,
          expected: name,
          ...(place === null ? {} : { got: noteName(Math.round(place)) }),
        },
        says:
          place === null ? (
            <>
              The microphone heard no voice. <To at="setup" /> shows whether it hears you at all.
            </>
          ) : (
            <>
              You were near {noteName(Math.round(place))}, and the note is {name}:{' '}
              {awayWords(target - place)}. Sound it again and hum along <em>while</em> it sounds,
              gliding slowly. Close to the note the two begin to rub against each other, and on it
              they melt into one.
            </>
          ),
      };
    },
  };
}

// ---- hold one note on one breath --------------------------------------------------------------

/** Wider than this a held note is unsteady, in cents; and so much narrower it is a steady one. */
const SHAKY = 35;
const STEADY = 20;

export function breathPlan(target: number, goal: number): ExercisePlan {
  return {
    prompt: `Hold one note on one breath, for about ${goal} seconds.`,
    how: (
      <p>
        A note is as steady as the air behind it. The folds in your throat are set swinging by the
        air that passes, and when the push of the air changes, so does the pitch. So breathe in low,
        without lifting your shoulders, sing “ah” no louder than you talk, and let the air out
        slowly and evenly. Stop before you have to press for more.
      </p>
    ),
    bands: [{ midi: target, label: noteName(target) }],
    about: target,
    low: target,
    high: target,
    sounds: 'Hear a note to begin on',
    asks: { midis: [target], each: 1.4 },
    watch(points, now) {
      const ms = lengthOf(longestBreath(points));
      if (ms >= 1000 && hasStopped(points, now)) return { say: '', isOver: true };
      return {
        say:
          ms < 300
            ? 'Breathe in, and begin.'
            : ms >= goal * 1000
              ? 'There. Let go when you like.'
              : 'Evenly…',
        share: inSteps(ms / 1000 / goal, 40),
        count: `${Math.floor(ms / 1000)} of ${goal} s`,
      };
    },
    judge(points) {
      const held = heldNote(longestBreath(points));
      if (!held)
        return {
          result: { correct: false, grade: 1 },
          says: <>That was too short to say anything about. Breathe in first, then begin.</>,
        };
      const isLong = held.ms >= goal * 970;
      const isEven = held.wobble <= SHAKY;
      const isLevel = Math.abs(held.sag) <= 50;
      const correct = isLong && isEven && isLevel;
      const grade = !correct ? 1 : held.wobble <= STEADY && Math.abs(held.sag) <= 25 ? 3 : 2;
      return {
        result: { correct, grade, level: goal, cents: Math.round(held.wobble) },
        says: (
          <>
            {seconds(held.ms)} seconds on one breath
            {held.waver
              ? `, with an even waver ${held.waver.rate.toFixed(1)} times a second. That is vibrato, and it does not count as unsteady`
              : `, straying about ${Math.round(held.wobble)} cents from the middle`}
            . {!isLong && `The aim was ${goal}. Sing softer, and the same air lasts longer.`}
            {isLong &&
              !isEven &&
              'It shook more than half a semitone from side to side. Sing it at the loudness of talking and let the air flow before the note begins.'}
            {isLong && isEven && !isLevel && (
              <>
                At the end it {held.sag < 0 ? 'sank' : 'rose'} by {Math.round(Math.abs(held.sag))}{' '}
                cents:{' '}
                {held.sag < 0
                  ? 'the air was running out. Let go a little sooner.'
                  : 'you pressed to keep it going. Let go a little sooner.'}
              </>
            )}
            {correct && grade === 3 && 'Steady from beginning to end.'}
          </>
        ),
      };
    },
  };
}

// ---- slide up to a note -----------------------------------------------------------------------

/** How long the upper note has to be stayed on, in ms. */
const LANDED = 1100;

export function slidePlan(low: number, high: number): ExercisePlan {
  const names = [noteName(low), noteName(high)] as const;
  return {
    prompt: `Start on ${names[0]}, slide up to ${names[1]} in one go, and stay there.`,
    how: (
      <p>
        On a piano there is nothing between two keys. A voice passes through everything between
        them, and to slide is to hear that way. What matters is the end of it: arrive at the note
        and stop there, not a little below it and not beyond. Between two keys lie 100 cents, and
        the picture shows you every one of them.
      </p>
    ),
    bands: [
      { midi: low, label: `from ${names[0]}` },
      { midi: high, label: `to ${names[1]}` },
    ],
    about: (low + high) / 2,
    low,
    high,
    sounds: 'Hear both notes',
    asks: { midis: [low, high], each: 1.1 },
    watch(points, now) {
      const place = placeNow(points, now);
      const stayed = timeOn(points, high, now);
      const breath = lengthOf(longestBreath(points));
      if (stayed >= LANDED || (breath >= 700 && hasStopped(points, now)))
        return { say: '', isOver: true };
      const share = inSteps(stayed / LANDED, 10);
      if (place === null) return { say: `Begin on ${names[0]}.`, share };
      if (stayed > 100) return { say: 'There. Stay.', share };
      if (Math.abs(place - low) < 1) return { say: 'Now up, in one slide.', share };
      return { say: place > high ? '▼ Too far' : '▲ Further up', share };
    },
    judge(points) {
      const slide = readSlide(points, low, high);
      const correct = isGoodSlide(slide);
      const beyond = Math.round(slide?.beyond ?? 0);
      const grade = !correct
        ? 1
        : beyond <= 50 && Math.abs(slide!.landed!) <= near() * CLOSE
          ? 3
          : 2;
      return {
        result: {
          correct,
          grade,
          expected: names[1],
          ...(slide?.landed == null ? {} : { cents: Math.round(slide.landed) }),
        },
        says: !slide ? (
          <>That was too short to be a slide. Take a breath, begin on the low note, and glide.</>
        ) : slide.landed === null ? (
          <>
            You did not come to rest up there. Slide, and then stay on {names[1]} for a moment as if
            somebody had asked you to wait.
          </>
        ) : Math.abs(slide.start) > 100 ? (
          <>
            You came in {offWords(slide.start, 'below', 'above')} {names[0]}. Hum the low note first
            until it is right, and slide from there.
          </>
        ) : correct ? (
          <>
            Landed {offWords(slide.landed)}
            {beyond > 50
              ? `, after going ${beyond} cents beyond it and coming back.`
              : ', without going past it.'}
          </>
        ) : (
          <>
            You stopped {offWords(slide.landed, 'short of', 'beyond')} {names[1]}.{' '}
            {slide.landed < 0
              ? 'Listen for the note you are going to before you leave the first one.'
              : 'Slow the slide down as you come near.'}
          </>
        ),
      };
    },
  };
}

// ---- join three notes -------------------------------------------------------------------------

export function joinPlan(midis: readonly number[]): ExercisePlan {
  const names = midis.map((m) => noteName(m));
  const [low, high] = [Math.min(...midis), Math.max(...midis)];
  return {
    prompt: `Sing ${names[0]}, ${names[1]}, ${names[2]} on one breath, as one long sound.`,
    how: (
      <p>
        Singers call it <em>legato</em>, Italian for tied together. The air never stops: only the
        height changes, and it changes quickly, in between the notes. Sing one “ah” and move it, as
        if the three were a single note that bends. In the picture the line then has no hole in it.
      </p>
    ),
    bands: [...new Set(midis)].map((midi) => ({ midi, label: noteName(midi) })),
    about: (low + high) / 2,
    low,
    high,
    sounds: 'Hear the three notes',
    asks: { midis, each: 0.8 },
    watch(points, now) {
      const breath = lengthOf(longestBreath(points));
      // Three notes with silence between them are a try as well, and the one that is looked for here.
      const isTry = breath >= 900 || soundingFor(points) >= 1500;
      if (isTry && hasStopped(points, now, 900)) return { say: '', isOver: true };
      return { say: breath < 200 ? 'All three on one “ah”.' : 'Keep the air moving…' };
    },
    judge(points) {
      const joined = readJoined(points, midis);
      const correct = isGoodJoin(joined);
      const offs = joined.offs.map((off) => (off === null ? null : Math.round(off)));
      const worst = offs.reduce<number>((a, off) => Math.max(a, Math.abs(off ?? 0)), 0);
      const lost = offs.findIndex((off) => off === null);
      const off = offs.findIndex((o) => o !== null && Math.abs(o) > near());
      return {
        result: {
          correct,
          grade: !correct ? 1 : worst <= near() * CLOSE ? 3 : 2,
          cents: worst,
        },
        says:
          points.length === 0 ? (
            <>The microphone heard no voice.</>
          ) : lost >= 0 ? (
            <>
              {names[lost]} was not to be found in it. Give each note its time: stay on it for a
              moment before you move.
            </>
          ) : joined.breaks.length > 0 ? (
            <>
              The voice stopped {joined.breaks.length === 1 ? 'once' : 'twice or more'} on the way,
              for {Math.round(Math.max(...joined.breaks))} thousandths of a second. Do not begin
              each note anew: keep the “ah” sounding and only move it.
            </>
          ) : off >= 0 ? (
            <>
              Joined well, but {names[off]} was {offWords(offs[off]!)}.
            </>
          ) : (
            <>One line, without a break, and all three on their notes.</>
          ),
      };
    },
  };
}

// ---- a jump -----------------------------------------------------------------------------------

/** `isShown`: the note to jump to is drawn, and the line too while it is sung. */
export function jumpPlan(from: number, width: number, isShown: boolean): ExercisePlan {
  const to = from + width;
  const names = [noteName(from), noteName(to)] as const;
  const first = { midi: from, label: names[0] };
  const both = [first, { midi: to, label: names[1] }];
  const words = jumpWords(width);
  return {
    prompt: (
      <>
        Sing the note you hear, then jump <strong>{words}</strong>: {Math.abs(width)} semitones.
      </>
    ),
    how: (
      <p>
        A step can be felt for, a jump cannot: you have to hear the note you are going to before you
        sing it. So sing the first note, stop, imagine the second one, and only then sing it. This
        first time the note is drawn for you. After this only the first one is, and your line stays
        hidden until you have finished, so that your ear does the work.
      </p>
    ),
    bands: isShown ? both : [first],
    bandsAfter: both,
    about: (from + to) / 2,
    low: Math.min(from, to),
    high: Math.max(from, to),
    sounds: 'Hear the first note',
    asks: { midis: [from], each: 1.4 },
    answer: { midis: [from, to], each: 1 },
    isBlind: !isShown,
    watch(points, now) {
      const held = heldPitches(points, 300);
      const last = held.at(-1);
      const isAway = !!last && Math.abs(missBy(last.midi, from)) > 120;
      const isOver =
        held.length > 0 && hasStopped(points, now, isAway ? 700 : 2500)
          ? true
          : isAway && last.ms > 1200;
      if (isOver) return { say: '', isOver };
      return !last
        ? { say: `Sing ${names[0]}.` }
        : isAway
          ? { say: 'Hold it…' }
          : { say: `Now ${words}.`, detail: 'Hear it first, then sing it.' };
    },
    judge(points) {
      const jump = readJump(points, from, width);
      if (!jump)
        return {
          result: { correct: false, grade: 1, expected: words },
          says: <>Nothing was held long enough to read. Stay on each note for a moment.</>,
        };
      const off = (jump.width - width) * 100;
      const correct = Math.abs(off) <= near();
      const got = Math.round(jump.width);
      const isShort = Math.abs(jump.width) < Math.abs(width);
      const isOtherWay = got * width < 0;
      const [up, down] = width > 0 ? ['up', 'down'] : ['down', 'up'];
      return {
        result: {
          correct,
          grade: !correct ? 1 : Math.abs(off) <= near() * CLOSE ? 3 : 2,
          cents: Math.round(off),
          expected: words,
          got: got === 0 ? 'the same note' : jumpWords(got),
        },
        says: correct ? (
          <>
            {cap(words)}, {names[0]} to {names[1]}: {offWords(off)}.
          </>
        ) : isOtherWay ? (
          <>
            You went {down}, and it goes {up}: {jumpWords(width).replace(/ (up|down)$/, '')},{' '}
            {names[0]} to {names[1]}. Hear how it goes, and draw the way with a hand while you sing
            it.
          </>
        ) : (
          <>
            You sang {got === 0 ? 'the same note again' : jumpWords(got)}
            {Math.abs(off) < 100 && ` (nearly)`}: {Math.round(Math.abs(off))} cents too{' '}
            {isShort ? 'short' : 'wide'}. Hear how it goes, and then sing all the steps between the
            two notes a few times. Once the way is clear, leave the steps out.
          </>
        ),
      };
    },
  };
}
