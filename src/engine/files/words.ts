// Words in a file of notation that are not sung. Some of them stand for a sign:
// "piano" is a letter, and "cresc." a wedge. The others are printed above the
// note where they begin, "dolce" or "Solo", and a few name the speed.

import { HAIR } from '../score/ticks';
import type { Placed } from './filesong';
import { growsBy, lettersIn, type Spot } from './loud';
import type { Reading } from './reading';

/** Some words, and where they stand: on which staff of their part, counted from 1. */
export interface Worded {
  staff: number;
  spot: Spot;
  text: string;
}

/** Signs that a typist drew as pictures, for want of a better way. */
const DRAWN: Readonly<Record<string, string>> = {
  trill: 'trill',
  turn: 'turn',
  prall: 'prall',
  mordent: 'mordent',
  sforzato: 'accent',
  ufermata: 'fermata',
  segno: 'segno',
  coda: 'coda',
};

/** What is said in words of how loud it is. */
const IN_WORDS: Readonly<Record<string, string>> = {
  pianissimo: 'pp',
  piano: 'p',
  'mezzo piano': 'mp',
  mezzopiano: 'mp',
  'mezzo forte': 'mf',
  mezzoforte: 'mf',
  'poco forte': 'mf',
  'poco f': 'mf',
  pf: 'mf',
  forte: 'f',
  fortissimo: 'ff',
};
/** Words that say nothing by themselves, beside a letter. */
const FILLERS = /(?<=^| )(sempre|sub(ito|\.)?|molto|assai|ma|pi[uù])(?= |$)/gi;

/** The letters for loud and soft as a font for music has them, from this sign on. All its other signs are no words. */
const SHAPED = { from: 0xe520, letters: 'pmfrsz' };

/**
 * Two signs have names and letters of their own in other programs, and are called here as LilyPond
 * calls them. And what else such a program writes among its words, for a font or a size, goes.
 */
const withNames = (words: string) =>
  words
    .replace(/<sym>(segno|coda)\w*<\/sym>/g, ' scripts.$1 ')
    .replace(/[\ue047\ue04a\u{1d10b}]/gu, ' scripts.segno ')
    .replace(/[\ue048\ue049\u{1d10c}]/gu, ' scripts.coda ')
    .replace(/<\/?[a-z][^<>]*>/gi, '');

/** What stands in the way of reading words: brackets, pictures, and spaces. */
export const tidy = (words: string) =>
  words
    .replace(/[\ue000-\uf8ff]/g, (sign) => SHAPED.letters[sign.charCodeAt(0) - SHAPED.from] ?? ' ')
    .replace(/[[\]()\\]/g, ' ')
    // (A word that is drawn out under the notes it goes for, and the dashes behind one.)
    .replace(/\bcre[\s–-]+scen[\s–-]+do/gi, 'crescendo')
    .replace(/\b(di[\s–-]*mi|dim)[\s–-]+(nu|in)[\s–-]*u?en[\s–-]+do/gi, 'diminuendo')
    .replace(/\b(d\. ?[cs]\.) ?al ?(?=coda|fine|segno)/gi, '$1 al ')
    .replace(/([\s–_-]*[–_-])+$/, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Fingers, strings and places on a neck: nobody says them. And remarks of the typist's own. */
const isNoWord = (words: string) =>
  !/\p{L}/u.test(words) ||
  /^[bc]?[ _.]?[ivx]+$/i.test(words) ||
  /^[bc]_/i.test(words) ||
  /https?:|\w\.\w+_|^(custodes|clefs|accidentals|noteheads|rests|timesig|pedal)\./.test(words) ||
  words.length > 60;

/** What words above a staff ask for: letters, louder or softer from there on, a sign at the note, and what is left to be printed. */
export function meaning(words: string): {
  names?: string[];
  grows?: boolean;
  sign?: string;
  says?: string;
} {
  // ("D.C. al" and then the sign itself, drawn. Any other one behind words says what they say already.)
  const plain = tidy(
    withNames(words)
      .replace(/([^\s[(]\s+)scripts\.(segno|coda)/g, '$1$2')
      .replace(/([^\s[(]\s+)scripts\.\w+/g, '$1'),
  ).replace(/\b(segno|coda) \1\b/gi, '$1');
  const [, drawn, more = ''] = /^scripts\.(\w+) ?(.*)$/.exec(plain) ?? [];
  if (drawn) {
    const sign = DRAWN[drawn];
    return sign ? { sign, ...(more && /segno|coda/.test(sign) ? { says: more } : {}) } : {};
  }
  if (isNoWord(plain)) return {};
  const whole = plain.toLowerCase().replace(/[.:;,]+$/, '');
  const grows = growsBy(plain);
  if (grows !== null) return { grows };
  const named = IN_WORDS[whole] ?? IN_WORDS[whole.replace(FILLERS, ' ').trim()];
  if (named) return { names: [named] };
  // "p dolce", "sempre pp", "f. marcato": the letter is one, and the words behind it are words. (In
  // old editions it is a capital.)
  const parts = plain.split(' ');
  const bare = parts.map((one) => one.replace(/[.:;,]+$/, ''));
  if (/^(M?[PF]|PP|FF)$/.test(bare[0]!)) bare[0] = bare[0]!.toLowerCase();
  const found = bare.map((one) => (/^[mpfsrz]+$/.test(one) ? lettersIn(one) : []));
  if (found.flat().length === 0) return { says: plain };
  const rest = parts.filter((_, i) => found[i]!.length === 0).join(' ');
  const left = rest.replace(FILLERS, ' ').trim();
  const its = growsBy(left);
  return {
    names: found.flat(),
    ...(its === null ? {} : { grows: its }),
    ...(left && its === null ? { says: rest } : {}),
  };
}

/** How fast something goes, in the words that composers have for it. */
const SPEED =
  /^((un |poco |molto |assai |sehr |ziemlich |nicht |etwas |très |assez |pas |trop |moins |plus |very |not |too |rather |tempo |più |meno |zu )*)(allegr|andant|adagi|larg|lent|prest|viva|vivo|vite|moder|grave|maesto|sosten|slow|quick|lively|[li]angsam|m(ä|ae)(ß|ss)ig|massig|geschwind|schnell|rasch|lebhaft|bewegt|ruhig|feierlich|innig|einfach|gemächlich|munter|di |vif|anim|modér|valse|walzer|marcia|marsch|menuett?o|allemande|scherz)/i;
export const isSpeed = (words: string): boolean => SPEED.test(words);

/** Puts each of the words above the nearest thing that is printed on its staff. `starts` says where each bar begins. */
export function standWords(
  words: readonly Worded[],
  voices: readonly Reading[],
  starts: readonly number[],
): void {
  if (words.length === 0) return;
  const staves = new Map<number, { placed: Placed; from: number }[]>();
  for (const { staff, bars } of voices) {
    const own = staves.get(staff) ?? [];
    staves.set(staff, own);
    for (const [b, list] of bars)
      for (const placed of list)
        if (!placed.event.unseen) own.push({ placed, from: starts[b]! + placed.at });
  }
  for (const all of staves.values()) all.sort((a, b) => a.from - b.from);
  for (const { staff, spot, text } of words) {
    const all = staves.get(staff) ?? [];
    const moment = (starts[spot[0]] ?? 0) + spot[1];
    const isNearer = (a: { from: number }, b: { from: number }) =>
      Math.abs(a.from - moment) < Math.abs(b.from - moment) - HAIR;
    const its = all.reduce<(typeof all)[number] | undefined>(
      (best, one) => (!best || isNearer(one, best) ? one : best),
      undefined,
    )?.placed;
    if (!its) continue;
    const { says } = its.event;
    if (says?.split(', ').includes(text)) continue;
    its.event = { ...its.event, says: says ? `${says}, ${text}` : text };
  }
}
