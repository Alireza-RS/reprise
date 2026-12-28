// The passages of the openings that the lessons and the first page speak of, in
// seconds of the recordings, and the words of two poems with the moments at
// which they are sung. What a lesson says of a passage was measured in it. The
// words were found by ear and then looked up at ganjoor.net, for nobody had
// written them down: they are those of Saadi's ghazals 86 and 366.

import type { Span } from '../../engine/solo/phrases';
import { AVAZES, DASTGAHS, MAHUR, PRAYERS, SHUR } from './daramad';
import type { Part, SungVerse } from './Passage';
import type { Said } from './Picture';
import { POEMS } from './poems';
import type { Syllable, Weight } from './Syllables';

export const DASHTI = AVAZES[3]!;
export const SEGAH = DASTGAHS[2]!;

/**
 * One breath of Segah, with which the lessons begin and end. It lasts ten and a
 * half seconds. The voice sets out from the home note, climbs, leaps some eighteen
 * times, stays six keys up, comes down with six more leaps, waits on a note that
 * no piano has, and is home. All that the lessons speak of is in it.
 */
export const ONE_BREATH: Span = [119.28, 130.14];

/** The first breath of Mahur: nearly half of it is one note. */
export const FIRST: Span = [0.17, 10.19];
/** The end of what is sung without words, the longest silence of all, and the first words. */
export const SILENCE: Span = [42.2, 52.8];
/** A phrase, and the moment at which its last step begins. */
export const PHRASE: Span = [53.86, 58.86];
export const LAST_STEP = 57.04;
/** A whole breath of tahrir, and before it the last words of the poem. */
export const LONG_TAHRIR: Span = [96.15, 106.65];
export const LAST_WORDS: Span = [84.73, LONG_TAHRIR[1]];

/**
 * After the words of a couplet Mohammad Motamedi sings one more breath: seventeen seconds, some thirty
 * leaps, up to six keys above the home note and all the way down to it.
 */
export const LONG_BREATH: Span = [59.67, 76.55];
/** A breath of his that is as long as the one of Dashti, with more than twice as many leaps. */
export const TWO_BREATHS: readonly Part[] = [
  {
    name: ['فرحناز صاحب‌قلم: ۲۰ پرش', 'Farahnaz Sahebghalam: 20 leaps'],
    of: DASHTI,
    span: LONG_TAHRIR,
  },
  {
    name: ['محمد معتمدی: ۴۵ پرش', 'Mohammad Motamedi: 45 leaps'],
    of: PRAYERS.segah,
    span: [11.7, 22.2],
  },
];

/** The same phrase without its last step, and with it. */
export const HALFWAY: readonly Part[] = [
  { name: ['نصفه', 'Halfway'], of: MAHUR, span: [PHRASE[0], LAST_STEP] },
  { name: ['تا آخر', 'To the end'], of: MAHUR, span: PHRASE },
];
/** Two notes up from the home note and back: in Mahur, and in Shur, where they lie closer together. */
export const BOTH_WAYS: readonly Part[] = [
  { name: ['ماهور', 'Mahur'], of: MAHUR, span: [63.4, 67.83] },
  { name: ['شور', 'Shur'], of: SHUR, span: [57.15, 62.26] },
];
/** A run of ten leaps, and with it a held note without any, or one on which the voice sways by 70 cents to either side, six times a second. */
const TEN_LEAPS: Pick<Part, 'of' | 'span'> = { of: DASHTI, span: [99.35, 101.6] };
export const WITH_LEAPS: readonly Part[] = [
  { name: ['بدون تحریر', 'Without tahrir'], of: DASHTI, span: [64.8, 67.6] },
  { name: ['با تحریر', 'With tahrir'], ...TEN_LEAPS },
];
export const SWAY_AND_LEAPS: readonly Part[] = [
  { name: ['صدا تاب می‌خوره', 'The voice swings'], of: SHUR, span: [58.7, 60.25] },
  { name: ['صدا می‌پره', 'The voice leaps'], ...TEN_LEAPS },
];
/** Three breaths of Segah: the notes on which it stays lie in the middle between the keys of a piano. */
export const THREE_BREATHS: Span = [87.92, 111.52];

// ---- the first line of the poem -------------------------------------------------------------

export const SUNG_LINE: SungVerse = {
  verse: POEMS[MAHUR.from]!,
  begins: [
    ...[48.52, 48.94, 49.9, 51.4, 51.62, 54.06, 54.96, 55.24, 58.06],
    ...[60.99, 63.45, 69.28, 69.47, 69.7, 71.86, 74.44],
  ],
};
/** All of it, and each half by itself. */
export const WHOLE_LINE: Span = [48.4, 75.18];
const FIRST_HALF: Span = [48.4, 58.86];
const SECOND_HALF: Span = [60.93, 75.18];

const syllables = (all: readonly [string, Weight, at: number, seconds: number][]): Syllable[] =>
  all.map(([text, weight, at, seconds]) => ({ text, weight, at, seconds }));

/** Its syllables: when each begins, and for how long it is sung. */
export const HALVES: readonly [Syllable[], Syllable[]] = [
  syllables([
    ['بَخ', 'long', 48.52, 0.21],
    ['تِ', 'short', 48.73, 0.21],
    ['جَ', 'short', 48.94, 0.18],
    ['وان', 'long', 49.12, 0.78],
    ['دا', 'long', 49.9, 1.15],
    ['رَ', 'short', 51.05, 0.21],
    ['دان', 'long', 51.26, 0.36],
    ['کِ', 'short', 51.62, 0.93],
    ['با', 'long', 54.06, 0.9],
    ['تُ', 'short', 54.96, 0.28],
    ['قَ', 'short', 55.24, 0.2],
    ['ری', 'long', 55.44, 2.46],
    ['نَست', 'long', 57.9, 0.73],
  ]),
  syllables([
    ['پیر', 'both', 60.99, 2.46],
    ['نَ', 'short', 63.45, 0.18],
    ['گَر', 'long', 63.63, 0.34],
    ['دَد', 'long', 63.97, 3.64],
    ['کِ', 'short', 69.28, 0.19],
    ['دَر', 'long', 69.47, 0.23],
    ['بِ', 'short', 69.7, 0.22],
    ['هِش', 'long', 69.92, 1.74],
    ['تِ', 'short', 71.66, 0.2],
    ['بَ', 'short', 71.86, 0.16],
    ['ری', 'long', 72.02, 2.17],
    ['نَست', 'long', 74.19, 0.77],
  ]),
];
/** Both halves, to be heard one at a time. */
export const BOTH_HALVES = [
  { name: ['مصرع اول', 'The first half'], span: FIRST_HALF, syllables: HALVES[0] },
  { name: ['مصرع دوم', 'The second half'], span: SECOND_HALF, syllables: HALVES[1] },
] as const;
/** How much room each of its feet has, counted in short syllables. */
export const FEET = [6, 6, 6, 2] as const;

// ---- the sounds of two of its words -----------------------------------------------------------

/** The words of a passage by its consonants without a note: where each of those is, and what comes between them. */
const saidIn = (
  span: Span,
  all: readonly [string, from: number, to: number, isAir?: true][],
): Said[] =>
  all.map(([text, from, to, isAir = false]) => ({
    text,
    from: 1000 * (from - span[0]),
    to: 1000 * (to - span[0]),
    isAir,
  }));

/** “Ayene-i pish-e aftab”: three times the note is gone for an instant. */
export const MIRROR: Span = [78.36, 84.74];
export const MIRROR_SAID = saidIn(MIRROR, [
  ['آینه‌ای', 78.5, 80.87],
  ['پ', 80.87, 80.97, true],
  ['ی', 80.97, 81.53],
  ['ش', 81.53, 81.68, true],
  ['آ', 81.68, 82.37],
  ['فت', 82.37, 82.62, true],
  ['اب', 82.62, 84.36],
]);
/** “Ke dar behesht-e barin ast”: a second and a half on one vowel, and a quarter of one for the consonants after it. */
export const HEAVEN: Span = [69.22, 75.18];
export const HEAVEN_SAID = saidIn(HEAVEN, [
  ['که در', 69.22, 69.7],
  ['بِهِـ', 69.7, 71.46],
  ['شت', 71.46, 71.72, true],
  ['بَرینَست', 71.72, 74.96],
]);

// ---- the end of another poem ------------------------------------------------------------------

export const FREE_OF_IT: SungVerse = {
  verse: {
    // ganjoor.net, Saadi, ghazal 366.
    halves: ['گر دشمنم ایذا کند و دوست ملامت', 'من فارغم از هر چه بگویند که هستم'],
    en: 'Let an enemy torment me and a friend reproach me: I am free of whatever they say that I am.',
    by: ['سعدی', 'Saadi'],
  },
  begins: [64.4, 64.7, 65.4, 67.4, 72.5, 72.9, 73.6, 78, 78.4, 81.3, 84.8, 85, 85.2, 86.3, 86.5],
};
