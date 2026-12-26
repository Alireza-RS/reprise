// Looking for a beat that its maker shares, and keeping one that was found.
// Openverse is asked for the pieces that fit some words (see
// ../../engine/flow/freebeats), and the sound file of the one that is wanted
// is fetched from the site it lies on. Neither is asked before somebody
// presses a button.

import { askFor, NoAnswer } from '../../app/host';
import { decodeText } from '../../engine/files/xml';
import {
  kindOfSound,
  questionFor,
  readAnswer,
  sourceOf,
  type Answer,
  type FreeBeat,
} from '../../engine/flow/freebeats';
import { addBeat, LARGEST, LONGEST, NotTaken } from './own';

/**
 * Why nothing came. `spent`: Openverse answers a visitor without a key a few
 * times a day, and those are used up. `kept back`: the site a sound file lies
 * on did not give it to the app. On a web page that is mostly because the site
 * lets pages play its music but not copy it.
 */
export class Trouble extends Error {
  constructor(readonly why: 'offline' | 'spent' | 'refused' | 'kept back') {
    super(why);
  }
}

/** "Too many requests", as a site says it. */
const TOO_MANY = 429;

function troubleOf(error: unknown, refused: 'refused' | 'kept back'): Trouble {
  if (error instanceof Trouble) return error;
  if (!(error instanceof NoAnswer)) return new Trouble(refused);
  if (error.why === 'offline') return new Trouble('offline');
  return new Trouble(error.status === TOO_MANY ? 'spent' : refused);
}

/** What was asked in this sitting, so that the same words are not asked twice. */
const asked = new Map<string, Promise<Answer>>();

/** The pieces that fit some words, twenty at a time. */
export function findBeats(words: string, page = 1): Promise<Answer> {
  const url = questionFor(words, page);
  let answer = asked.get(url);
  if (!answer) {
    answer = askFor(url).then(
      (data) => {
        try {
          return readAnswer(JSON.parse(decodeText(data)));
        } catch {
          throw new Trouble('refused');
        }
      },
      (error: unknown) => {
        throw troubleOf(error, 'refused');
      },
    );
    asked.set(url, answer);
    answer.catch(() => asked.delete(url));
  }
  return answer;
}

/** How long a sound file may take to come, in milliseconds: a whole song over a slow line. */
const PATIENCE = 90_000;

/** Fetches a found beat's sound file and keeps it as a beat of the learner's own. Gives what it is kept under. */
export async function keepFound(beat: FreeBeat): Promise<string> {
  if ((beat.bytes ?? 0) > LARGEST)
    throw new NotTaken(
      `This file has ${Math.round((beat.bytes ?? 0) / 1_000_000)} MB, and files of up to ${LARGEST / 1_000_000} MB are taken.`,
    );
  if ((beat.seconds ?? 0) > LONGEST)
    throw new NotTaken(
      `This recording is ${Math.round((beat.seconds ?? 0) / 60)} minutes long, and up to ${LONGEST / 60} are taken.`,
    );
  const data = await askFor(beat.file, PATIENCE).catch((error: unknown) => {
    throw troubleOf(error, 'kept back');
  });
  const file = new File([data as Uint8Array<ArrayBuffer>], `${beat.title}.${beat.kind || 'mp3'}`, {
    type: kindOfSound(beat.kind),
  });
  return addBeat(file, { title: beat.title.slice(0, 80), source: sourceOf(beat) });
}
