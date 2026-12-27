// What the pages of avaz say of heights, of a recording and of an answer: the
// Farsi, which is read first, and the English that stands under it. A thing is
// first said in Farsi, the way one says it to somebody, and then in English,
// not the other way round. The learner is spoken to as تو and may know nothing
// of this music. Numbers are figures in both. How high something lies is
// counted in keys of a piano, which everybody has seen. No Persian word takes
// an article in the English: it is what tahrir is, and not what a tahrir is.

import { clock, digits, signed, type Both } from '../../app/farsi';
import { plural } from '../../app/format';
import type { Answer, Met } from '../../engine/solo/answer';
import type { Flip } from '../../engine/solo/flips';
import { besidePiano, centsFrom } from '../../engine/solo/heights';
import type { Phrase } from '../../engine/solo/solo';

export const NAME: Both = ['آواز سنتی', 'Traditional avaz'];
/** What the door to it says, on the page about singing. */
export const DOOR: Both = [
  'یک خواننده یک جمله می‌خواند، تو گوش می‌کنی و همان را می‌خوانی؛ هر چند بار که بخواهی، هر قدر آهسته که بخواهی. بعد می‌بینی کجا مثل او خوانده‌ای و کجا نه.',
  'A singer sings a phrase. You listen and sing the same, as often as you like and as slowly as you like. Then you see where you sang it like the singer, and where you did not.',
];
export const ONE_MOMENT: Both = ['یک لحظه…', 'One moment…'];
export const DONE: Both = ['تمام شد', 'Done'];
export const STOP: Both = ['قطعش کن', 'Stop'];
/** Moves all of it to where the learner sings. */
export const TO_MY_VOICE: Both = ['با صدای من جورش کن', 'Fit it to my voice'];
/** The recording itself is on another device. */
export const NOT_HERE: Both = [
  'فایل صوتی این آواز اینجا نیست، پس نمی‌شود بازش کرد. فایل‌های بزرگ گاهی از کامپیوتر به گوشی منتقل نمی‌شوند.',
  'The sound file of this one is not here, so it cannot be opened. Large files sometimes do not make it from a computer to a phone.',
];

/** From so many cents on a height lies between two keys of a piano. (The same as where an answer is judged.) */
export const BETWEEN = 20;
/** A whole answer that lies no further off than this was sung where it was heard, in semitones. */
export const SAME_PLACE = 0.6;
/** So much of the held notes has to be met. */
const ENOUGH = 2 / 3;

/** "3 piano keys", "0.5 piano keys", "a little": how far two heights lie apart, to the nearest half of a key. */
export function apartBy(cents: number): Both {
  const keys = Math.round(Math.abs(cents) / 50) / 2;
  if (keys === 0) return ['کمی', 'a little'];
  return [`${digits(keys)} کلید پیانو`, `${keys} piano ${keys === 1 ? 'key' : 'keys'}`];
}
/** The same with a direction to it. */
const further = (cents: number): Both => {
  const [fa, en] = apartBy(cents);
  return cents > 0 ? [`${fa} بالاتر`, `${en} higher`] : [`${fa} پایین‌تر`, `${en} lower`];
};

/** 100 seconds → 1:40 */
const minutes = (seconds: number): string => {
  const all = Math.round(seconds);
  return `${Math.floor(all / 60)}:${String(all % 60).padStart(2, '0')}`;
};
const percent = (share: number): Both => {
  const all = Math.round(100 * share);
  return [`${digits(all)}٪`, `${all}%`];
};

// ---- a recording --------------------------------------------------------------------------

/** The app goes through a recording and writes down which notes are sung in it. */
export const listening = (share: number): Both => {
  const [fa, en] = percent(share);
  return [`اپ دارد نت‌هایش را پیدا می‌کند… ${fa}`, `The app is working out its notes… ${en}`];
};

/** One of the learner's own in the list of them, with how many of its phrases were sung well. */
export function aboutOne(seconds: number, phrases: number, done: number): Both {
  const [fa, en] =
    done === 0
      ? ['', '']
      : done === phrases
        ? ['، همه را خوب خوانده‌ای', ', all sung well']
        : [`، ${digits(done)} تا را خوب خوانده‌ای`, `, ${done} sung well`];
  return [
    `${clock(seconds)}، ${digits(phrases)} جمله${fa}`,
    `${minutes(seconds)}, ${plural(phrases, 'phrase')}${en}`,
  ];
}

/** `places` is in how many places there is tahrir. */
export function aboutRecording(phrases: number, seconds: number, places: number): Both {
  const [fa, en] =
    places === 0
      ? ['', '']
      : [
          ` در ${digits(places)} جا تحریر دارد: صدا مثل صدای بلبل می‌پرد.`,
          ` There is tahrir in ${plural(places, 'place')}: the voice leaps like that of a nightingale.`,
        ];
  return [
    `${digits(phrases)} جمله، ${clock(seconds)}. هر جا خواننده نفس گرفته، یک جمله تمام شده.${fa}`,
    `${plural(phrases, 'phrase')}, ${minutes(seconds)}. Wherever the singer took a breath, a phrase ends.${en}`,
  ];
}

export const goOnWith = (phrase: number): Both =>
  phrase === 1
    ? ['از جملهٔ اول شروع کن', 'Begin with the first phrase']
    : [`از جملهٔ ${digits(phrase)} ادامه بده`, `Go on from phrase ${phrase}`];

export const roomHears = (seconds: number): Both => [
  `میکروفن روشن است: ${clock(seconds)}. حالا آهنگ را پخش کن. وقتی آن تکه تمام شد، «${DONE[0]}» را بزن.`,
  `The microphone is on: ${minutes(seconds)}. Now play the music. When that part is over, press “${DONE[1]}”.`,
];

// ---- a phrase -----------------------------------------------------------------------------

/** Beside the line of a phrase. */
export const aboutPhrase = (seconds: number, leaps: number): Both => [
  `${digits(seconds.toFixed(1))} ثانیه${leaps >= TAHRIR ? '، با تحریر' : ''}`,
  `${seconds.toFixed(1)} s${leaps >= TAHRIR ? ', with tahrir' : ''}`,
];

/** Where a phrase is named by itself. */
export const phraseOfAll = (phrase: number, all: number): Both => [
  `جملهٔ ${digits(phrase)} از ${digits(all)}`,
  `Phrase ${phrase} of ${all}`,
];
export const phraseIn = (title: string, phrase: number): Both => [
  `«${title}»، جملهٔ ${digits(phrase)}`,
  `“${title}”, phrase ${phrase}`,
];

export const aboutPicture = (
  notes: number,
  leaps: number,
  seconds: number,
  hasYours: boolean,
): Both => [
  `شکل صدای خواننده: ${digits(notes)} نت کشیده${leaps >= TAHRIR ? ' و تحریر' : ''} در ${digits(seconds.toFixed(1))} ثانیه${hasYours ? '، و صدای تو روی آن' : ''}.`,
  `The shape of the singer’s voice: ${plural(notes, 'held note')}${leaps >= TAHRIR ? ' and tahrir' : ''} in ${seconds.toFixed(1)} seconds${hasYours ? ', and your voice over it' : ''}.`,
];

/** Where all of it was moved to. */
export const movedBy = (cents: number): Both => {
  if (cents === 0)
    return [
      'اگر برایت زیادی بالا یا زیادی پایین است، همه‌اش را یکجا جابه‌جا کن. آهنگ همان می‌ماند. می‌توانی یک اکتاو پایین‌تر یا بالاتر از خواننده هم بخوانی: اپ این را غلط حساب نمی‌کند.',
      'If it is too high or too low for you, move all of it at once. The tune stays the same. You can also sing an octave lower or higher than the singer: the app does not count that as a mistake.',
    ];
  const [fa, en] = further(cents);
  return [`همه‌اش ${fa} رفته.`, `All of it has moved ${en}.`];
};
/** What a button that moves it says. */
export const toMove = (cents: number): Both => {
  const [fa, en] = further(cents);
  return [fa, en.replace(/^a/, 'A')];
};

// ---- heights ------------------------------------------------------------------------------

/** 137 cents → 1.4, in keys of a piano. */
export const keysIn = (cents: number): number => Math.round(cents / 10) / 10;

/** What a height is called beside the piano: how many keys it lies from the home note. */
export const nameOf = (cents: number): Both => {
  if (cents === 0) return ['نت اصلی', 'the home note'];
  const keys = keysIn(cents);
  return [signed(keys), `${keys > 0 ? '+' : keys < 0 ? '−' : ''}${Math.abs(keys)}`];
};
/** The same in a sentence. */
const placeOf = (cents: number): Both => {
  const keys = Math.abs(keysIn(cents));
  const [fa, en] = cents > 0 ? ['بالاتر', 'above'] : ['پایین‌تر', 'below'];
  return [
    `${digits(keys)} کلید پیانو ${fa} از نت اصلی`,
    `${keys} piano ${keys === 1 ? 'key' : 'keys'} ${en} the home note`,
  ];
};

export const aboutKey = (cents: number): Both => {
  if (cents === 0) return ['کلید پیانو برای نت اصلی', 'The piano key of the home note'];
  const [fa, en] = placeOf(cents);
  return [`کلید پیانو، ${fa}`, `A piano key, ${en}`];
};

/** Where a height lies on a piano whose key is the home note. */
export function onPiano(home: number, midi: number): Both {
  const cents = centsFrom(home, midi);
  if (cents === 0)
    return [
      'نت اصلی: خواننده آخرش به اینجا برمی‌گردد.',
      'The home note: in the end the singer comes back here.',
    ];
  const [fa, en] = placeOf(cents);
  return Math.abs(besidePiano(cents).off) < BETWEEN
    ? [`${fa}. پیانو هم همین‌جا کلید دارد.`, `${en}. A piano has a key here too.`]
    : [
        `${fa}. بین دو کلید پیانوست، پس پیانو این نت را ندارد.`,
        `${en}. It lies between two keys, so a piano does not have this note.`,
      ];
}

export const stayedFor = (share: number): Both => {
  const [fa, en] = percent(share);
  return [
    `خواننده ${fa} وقتش را روی این نت می‌گذراند.`,
    `The singer spends ${en} of the time on this note.`,
  ];
};

// ---- an answer ----------------------------------------------------------------------------

/** Which of the held notes is spoken of, counted from 0. */
const heldNote = (i: number, all: number): Both =>
  all === 1
    ? ['نت کشیده', 'The held note']
    : i === all - 1 && all > 2
      ? ['نت کشیدهٔ آخر', 'The last held note']
      : [`نت کشیدهٔ ${digits(i + 1)}`, `Held note ${i + 1}`];

/** What to say of a note that was not met. */
function aboutNote({ outcome, off, isPianos }: Met, [fa, en]: Both): Both {
  if (outcome === 'missing')
    return [
      `${fa} را نخواندی، یا روی نت کناری‌اش ماندی.`,
      `${en} was left out, or you stayed on the note beside it.`,
    ];
  if (isPianos) {
    const [far, farther] = further(-off);
    return [
      `${fa}: به‌جای نت خواننده، نزدیک‌ترین نت پیانو را خواندی. نت او ${far} است، بین دو کلید.`,
      `${en}: you sang the nearest note of a piano, and not the singer’s. The singer’s is ${farther}, between two keys.`,
    ];
  }
  const [far, farther] = apartBy(off);
  return [
    `${fa} ${far} ${off < 0 ? 'پایین' : 'بالا'} بود.`,
    `${en} was ${farther} too ${off < 0 ? 'low' : 'high'}.`,
  ];
}

/** So many of the held notes were met. */
function headOf(met: number, all: number): Both {
  if (all === 0)
    return [
      'تا آخر خواندی. در این جمله هیچ نتی کشیده نمی‌شود، پس اپ چیزی برای اندازه گرفتن ندارد.',
      'You sang it to the end. No note in this phrase is held, so there is nothing for the app to measure.',
    ];
  if (met === all)
    return all === 1
      ? ['نت کشیده را درست خواندی.', 'You sang the held note right.']
      : ['همهٔ نت‌های کشیده را درست خواندی.', 'You sang every held note right.'];
  if (met === 0)
    return all === 1
      ? ['نت کشیده هنوز درست نیست.', 'The held note is not right yet.']
      : [
          `هنوز هیچ‌کدام از ${digits(all)} نت کشیده درست نیست.`,
          `None of the ${all} held notes is right yet.`,
        ];
  return [
    `از ${digits(all)} نت کشیده، ${digits(met)} نت درست بود.`,
    `${met} of ${all} held notes ${met === 1 ? 'was' : 'were'} right.`,
  ];
}

export interface Told {
  head: Both;
  more: readonly Both[];
  isRight: boolean;
  isClean: boolean;
  /** The steps were right, or nearly, and all of it lay somewhere else. */
  isElsewhere: boolean;
}

/** What an answer came to, in words. The note that is worth the most is named, and no more than one. */
export function toldOf(phrase: Phrase, answer: Answer): Told {
  const { notes, met, by, breaths, lengthMs } = answer;
  const all = notes.length;
  const share = all > 0 ? met / all : 1;
  const isElsewhere = Math.abs(by) > SAME_PLACE;
  const [fa, en] = further(by * 100);
  const more: Both[] = [];
  const longest = notes
    .map((note, i) => ({ note, i, long: phrase.notes[i]!.to - phrase.notes[i]!.from }))
    .filter(({ note }) => note.outcome !== 'met')
    .sort((a, b) => b.long - a.long)[0];
  if (isElsewhere)
    more.push(
      met === all
        ? ['فاصلهٔ نت‌ها از هم درست بود.', 'The distances between the notes were right.']
        : met === 0
          ? [
              'فاصلهٔ نت‌ها از هم هم هنوز درست نیست.',
              'The distances between the notes are not right yet either.',
            ]
          : [
              `فاصلهٔ نت‌ها از هم در ${digits(met)} نت از ${digits(all)} نت درست بود.`,
              `The distances between the notes were right for ${met} of ${all}.`,
            ],
    );
  else {
    if (longest) more.push(aboutNote(longest.note, heldNote(longest.i, all)));
    if (Math.abs(by) >= 0.2)
      more.push([
        `همه‌اش ${fa} بود. اشکالی ندارد: مهم فاصلهٔ نت‌ها از هم است.`,
        `All of it was ${en}. That is fine: what counts is the distance between the notes.`,
      ]);
  }
  if (breaths > 0 && !isElsewhere)
    more.push([
      `${digits(breaths)} بار جایی نفس گرفتی که خواننده نگرفته.`,
      `You took ${plural(breaths, 'breath')} where the singer takes none.`,
    ]);
  const [yours, singers] = [lengthMs / 1000, phrase.seconds - 0.34];
  if (yours > 1.5 * singers || yours < 0.6 * singers)
    more.push([
      `تو ${digits(yours.toFixed(1))} ثانیه طول دادی، خواننده ${digits(singers.toFixed(1))}. هر طور راحتی.`,
      `It took you ${yours.toFixed(1)} seconds, and the singer ${singers.toFixed(1)}. Take the time you like.`,
    ]);
  return {
    head: isElsewhere
      ? [`همان آهنگ را خواندی، ولی همه‌اش ${fa}.`, `You sang the same tune, but all of it ${en}.`]
      : headOf(met, all),
    more,
    isRight: share >= ENOUGH && !isElsewhere,
    isClean: share >= 0.9 && !isElsewhere,
    isElsewhere,
  };
}

// ---- tahrir -------------------------------------------------------------------------------

/** From so many leaps on they are tahrir, and are spoken of. */
export const TAHRIR = 3;

/** The leaps of the singer, and those of the learner beside them. Never right or wrong. */
export function aboutLeaps(singers: readonly Flip[], own: readonly Flip[] | null): Both | null {
  if (singers.length < TAHRIR) return null;
  const [fa, en]: Both = [
    `این جمله تحریر دارد: صدای خواننده ${digits(singers.length)} بار یک لحظه بالا می‌پرد و برمی‌گردد.`,
    `There is tahrir in this phrase: ${singers.length} times the singer’s voice leaps up for an instant and is back.`,
  ];
  if (!own) return [fa, en];
  return own.length === 0
    ? [
        `${fa} تو بدون تحریر خواندی. اشکالی ندارد: اول آهنگ، بعد تحریر.`,
        `${en} You sang it without tahrir. That is fine: the tune first, and tahrir later.`,
      ]
    : [
        `${fa} صدای تو ${digits(own.length)} بار پرید.`,
        `${en} Yours leapt ${own.length === 1 ? 'once' : `${own.length} times`}.`,
      ];
}
