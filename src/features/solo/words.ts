// What the pages of avaz say of heights, of a recording and of an answer: the
// Farsi, which is read first, and the English that stands under it. The
// learner is spoken to as تو. No Persian word takes an article in the English:
// it is what tahrir is, and not what a tahrir is.

import { clock, digits, distance, inWords, long, nth, signed, type Both } from '../../app/farsi';
import { plural } from '../../app/format';
import type { Answer, Met } from '../../engine/solo/answer';
import type { Flip } from '../../engine/solo/flips';
import { besidePiano, centsFrom } from '../../engine/solo/heights';
import type { Phrase } from '../../engine/solo/solo';
import { middle } from '../../engine/voice/line';

export const NAME: Both = ['آواز سنتی', 'Traditional avaz'];
/** What the door to it says, on the page about singing. */
export const DOOR: Both = [
  'استاد جمله‌ای می‌خواند و تو پسش می‌دهی: هرچند بار که بخواهی، هرقدر که بخواهی آهسته. صدایت روی صدای او کشیده می‌شود، روی پرده‌های خود او، نه روی کلیدهای پیانو. هر صدایی که تنها بخواند، می‌تواند استادت باشد.',
  'The master sings a phrase and you give it back, as often as you like and as slowly as you like. Your voice is drawn over the master’s, on the master’s own steps and not on the keys of a piano. Any voice that sings alone can be the master.',
];
export const ONE_MOMENT: Both = ['یک لحظه…', 'One moment…'];
export const DONE: Both = ['تمام', 'Done'];
export const STOP: Both = ['قطعش کن', 'Stop'];

/** From so many cents on a height lies between two keys of a piano. (The same as where an answer is judged.) */
export const BETWEEN = 20;
/** A whole answer that lies no further off than this was sung where it was heard, in semitones. */
export const SAME_PLACE = 0.6;
/** So much of the held notes has to be met. */
const ENOUGH = 2 / 3;

/** "half a step", "3 half steps", "2½ half steps", "40 cents": what `distance` says in Farsi. */
export function apartBy(cents: number): string {
  const far = Math.abs(cents);
  if (far < 75) return `${Math.round(far)} cents`;
  const halves = Math.round(far / 50) / 2;
  if (halves === 1) return 'a half step';
  return `${Math.floor(halves)}${halves % 1 ? '½' : ''} half steps`;
}

/** 100 seconds → 1:40 */
const minutes = (seconds: number): string => {
  const all = Math.round(seconds);
  return `${Math.floor(all / 60)}:${String(all % 60).padStart(2, '0')}`;
};

// ---- a recording --------------------------------------------------------------------------

export const listening = (share: number): Both => {
  const percent = Math.round(100 * share);
  return percent > 0
    ? [`دارد گوش می‌دهد… ${digits(percent)} درصد`, `Listening… ${percent} percent`]
    : ['دارد گوش می‌دهد…', 'Listening…'];
};

/** One of the learner's own in the list of them, with how many of its phrases were given back well. */
export function aboutOne(seconds: number, phrases: number, done: number): Both {
  const [fa, en] =
    done === 0
      ? ['', '']
      : done === phrases
        ? ['، همه را خوب پس داده‌ای', ', all of them given back well']
        : [
            `، ${done === 1 ? 'یکی' : `${digits(done)} تا`} را خوب پس داده‌ای`,
            `, ${done} given back well`,
          ];
  return [
    `${clock(seconds)}، ${phrases === 1 ? 'یک' : digits(phrases)} جمله${fa}`,
    `${minutes(seconds)}, ${plural(phrases, 'phrase')}${en}`,
  ];
}

export function aboutRecording(
  phrases: number,
  seconds: number,
  tahrir: readonly { count: number }[],
): Both {
  const leaps = tahrir.reduce((sum, { count }) => sum + count, 0);
  const places = tahrir.length;
  const [fa, en] =
    places === 0
      ? ['', '']
      : places === 1
        ? [
            ` یک جا تحریر دارد، با ${inWords(leaps)} تکیه.`,
            ` There is tahrir in one place, with ${leaps} leaps.`,
          ]
        : [
            ` در ${inWords(places)} جا تحریر دارد، روی هم ${inWords(leaps)} تکیه.`,
            ` There is tahrir in ${places} places, ${leaps} leaps in all.`,
          ];
  return [
    `${inWords(phrases)} جمله در ${long(seconds)}؛ هر جا خواننده نفس گرفته، جمله تمام شده است.${fa}`,
    `${plural(phrases, 'phrase')} in ${minutes(seconds)}. Wherever the singer took a breath, the phrase ends.${en}`,
  ];
}

export const goOnWith = (phrase: number): Both =>
  phrase === 1
    ? ['از جملهٔ اول شروع کن', 'Begin with the first phrase']
    : [`از جملهٔ ${nth(phrase)} ادامه بده`, `Go on from phrase ${phrase}`];

export const roomHears = (seconds: number): Both => [
  `دارد گوش می‌دهد: ${clock(seconds)}. حالا پخشش کن، و وقتی آن تکه تمام شد «تمام» را بزن.`,
  `Listening: ${minutes(seconds)}. Play it now, and press Done when the passage is over.`,
];

// ---- a phrase -----------------------------------------------------------------------------

/** Beside the line of a phrase. */
export const aboutPhrase = (seconds: number, leaps: number): Both => [
  `${digits(seconds.toFixed(1))} ثانیه${leaps >= TAHRIR ? `، ${digits(leaps)} تکیه` : ''}`,
  `${seconds.toFixed(1)} s${leaps >= TAHRIR ? `, ${leaps} leaps` : ''}`,
];

/** Where a phrase is named by itself. */
export const phraseOfAll = (phrase: number, all: number): Both => [
  `جملهٔ ${digits(phrase)} از ${digits(all)}`,
  `Phrase ${phrase} of ${all}`,
];
export const phraseIn = (title: string, phrase: number): Both => [
  `«${title}»، جملهٔ ${nth(phrase)}`,
  `“${title}”, phrase ${phrase}`,
];

export const aboutPicture = (
  notes: number,
  leaps: number,
  seconds: number,
  hasYours: boolean,
): Both => [
  `خط صدای خواننده: ${inWords(notes)} نت کشیده${leaps ? ` و ${inWords(leaps)} تکیه` : ''} در ${digits(seconds.toFixed(1))} ثانیه${hasYours ? '، و خط صدای تو روی آن' : ''}.`,
  `The singer’s line: ${plural(notes, 'held note')}${leaps ? ` and ${plural(leaps, 'leap')}` : ''} in ${seconds.toFixed(1)} seconds${hasYours ? ', and yours over it' : ''}.`,
];

/** Where all of it was moved to. زیر is high and بم is low, as on the tar. */
export const movedBy = (cents: number): Both =>
  cents === 0
    ? [
        'همان‌جایی است که خوانده شده. اگر به صدای تو نمی‌خورد، همه‌اش را جابه‌جا کن: فاصلهٔ نت‌ها از هم عوض نمی‌شود. اکتاو مهم نیست، همیشه در اکتاو خودت بخوان.',
        'It lies where it was sung. If that does not suit your voice, move all of it: the steps between the notes stay as they are. The octave does not matter, always sing in your own.',
      ]
    : [
        `همه‌اش ${distance(cents)} ${cents > 0 ? 'زیرتر' : 'بم‌تر'} شده است.`,
        `All of it is moved ${cents > 0 ? 'up' : 'down'} by ${apartBy(cents)}.`,
      ];
export const toMove = (cents: number): Both => [
  `${distance(cents)} ${cents > 0 ? 'زیرتر' : 'بم‌تر'}`,
  `${apartBy(cents)} ${cents > 0 ? 'higher' : 'lower'}`,
];

// ---- heights ------------------------------------------------------------------------------

/** What a height is called on a picture: how many cents it lies from the home note. */
export const nameOf = (home: number, midi: number): string => {
  const cents = centsFrom(home, midi);
  return cents === 0 ? 'خانه' : signed(cents);
};

export const aboutKey = (cents: number): Both =>
  cents === 0
    ? ['کلید پیانو روی خانه: بشنو', 'The key of a piano at home: hear it']
    : [
        `کلید پیانو، ${digits(Math.abs(cents))} سِنت ${cents > 0 ? 'بالاتر' : 'پایین‌تر'} از خانه: بشنو`,
        `The key of a piano ${Math.abs(cents)} cents ${cents > 0 ? 'above' : 'below'} home: hear it`,
      ];

/** Where a height lies on a piano whose key is the home note. */
export function onPiano(home: number, midi: number): Both {
  const cents = centsFrom(home, midi);
  if (cents === 0)
    return ['خانه: جمله‌ها اینجا آرام می‌گیرند.', 'Home: here the phrases come to rest.'];
  const { off } = besidePiano(cents);
  const [fa, en] = [
    `${digits(Math.abs(cents))} سِنت ${cents > 0 ? 'بالاتر' : 'پایین‌تر'} از خانه.`,
    `${Math.abs(cents)} cents ${cents > 0 ? 'above' : 'below'} home.`,
  ];
  if (Math.abs(off) < BETWEEN)
    return [
      `${fa} پیانو هم همین‌جا کلیدی دارد.`,
      `${en} A piano has a key here too, as near as makes no difference.`,
    ];
  const above = off > 0 ? off : 100 + off;
  return [
    `${fa} میان دو کلید پیانوست: ${digits(above)} سِنت بالاتر از یکی و ${digits(100 - above)} سِنت پایین‌تر از دیگری.`,
    `${en} It lies between two keys of a piano: ${above} above the one, and ${100 - above} below the other.`,
  ];
}

export const stayedFor = (share: number): Both => {
  const percent = Math.round(100 * share);
  return [
    `از هر صد ثانیه‌ای که خواننده روی نتی مانده، ${inWords(percent)} ثانیه‌اش همین‌جا بوده است.`,
    `Of every hundred seconds that the singer stays on a note, ${percent} are spent here.`,
  ];
};

// ---- an answer ----------------------------------------------------------------------------

const PLACES = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
/** Which of the held notes is spoken of, counted from 0. */
const heldNote = (i: number, all: number): Both =>
  all === 1
    ? ['نت کشیده', 'The held note']
    : i === all - 1 && all > 2
      ? ['نت کشیدهٔ آخر', 'The last held note']
      : [`نت کشیدهٔ ${nth(i + 1)}`, `The ${PLACES[i] ?? `${i + 1}th`} held note`];

/** What to say of a note that was not met. */
function aboutNote({ outcome, off, isPianos }: Met, [fa, en]: Both): Both {
  if (outcome === 'missing')
    return [
      `${fa} را نخواندی، یا روی همسایه‌اش ماندی.`,
      `${en} was left out, or you stayed on its neighbour.`,
    ];
  const [far, farther] = [distance(off), apartBy(off)];
  if (isPianos)
    return [
      `${fa}: نتِ پیانو را خواندی. نتِ خواننده ${far} ${off < 0 ? 'بالاتر' : 'پایین‌تر'} است، میان دو کلید.`,
      `${en}: you sang the note of a piano. The singer’s lies ${farther} ${off < 0 ? 'higher' : 'lower'}, between two keys.`,
    ];
  return [
    `${fa} ${far} ${off < 0 ? 'پایین' : 'بالا'} بود.`,
    `${en} was ${farther} too ${off < 0 ? 'low' : 'high'}.`,
  ];
}

/** So many of the held notes were met. */
function headOf(met: number, all: number): Both {
  if (all === 0)
    return [
      'تا آخر خواندی. در این جمله هیچ نتی آن‌قدر کشیده نشده که بشود سنجیدش.',
      'You sang it to the end. No note in this phrase is held for long enough to be measured.',
    ];
  if (met === all)
    return all === 1
      ? ['نت کشیده سر جایش بود.', 'The held note was where the singer has it.']
      : ['همهٔ نت‌های کشیده سر جایشان بود.', 'Every held note was where the singer has it.'];
  if (met === 0)
    return all === 1
      ? ['نت کشیده هنوز سر جایش نیست.', 'The held note is not in its place yet.']
      : [
          `هنوز هیچ‌کدام از ${inWords(all)} نت کشیده سر جایش نیست.`,
          `None of the ${all} held notes is in its place yet.`,
        ];
  return [
    `از ${inWords(all)} نت کشیده، ${met === 1 ? 'یکی' : `${inWords(met)} تا`} سر جایش بود.`,
    `${met} of ${all} held notes ${met === 1 ? 'was where the singer has it' : 'were where the singer has them'}.`,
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
  const cents = by * 100;
  const more: Both[] = [];
  const longest = notes
    .map((note, i) => ({ note, i, long: phrase.notes[i]!.to - phrase.notes[i]!.from }))
    .filter(({ note }) => note.outcome !== 'met')
    .sort((a, b) => b.long - a.long)[0];
  if (isElsewhere)
    more.push([
      `همه‌اش ${distance(cents)} ${by > 0 ? 'زیرتر' : 'بم‌تر'} از جایی بود که شنیدی. ${
        met === all
          ? 'نت‌ها نسبت به هم درست بودند.'
          : met === 0
            ? 'نت‌ها هنوز نسبت به هم جا نیفتاده‌اند.'
            : `نسبت به هم، از ${inWords(all)} نت ${met === 1 ? 'یکی' : `${inWords(met)} تا`} درست بود.`
      }`,
      `All of it lay ${apartBy(cents)} ${by > 0 ? 'higher' : 'lower'} than you heard it. ${
        met === all
          ? 'Among themselves the notes were right.'
          : met === 0
            ? 'Among themselves the notes are not in their places yet either.'
            : `Among themselves ${met} of the ${all} notes ${met === 1 ? 'was' : 'were'} right.`
      }`,
    ]);
  else {
    if (longest) more.push(aboutNote(longest.note, heldNote(longest.i, all)));
    if (Math.abs(by) >= 0.2)
      more.push([
        `همه‌اش ${distance(cents)} ${by > 0 ? 'زیرتر' : 'بم‌تر'} نشست. اینجا فاصلهٔ نت‌ها از هم مهم است، پس این غلط نیست.`,
        `All of it lay ${apartBy(cents)} ${by > 0 ? 'higher' : 'lower'}. The steps between the notes count here, so that is no mistake.`,
      ]);
  }
  if (breaths > 0 && !isElsewhere)
    more.push([
      `${inWords(breaths)} بار جایی نفس گرفتی که خواننده هنوز ادامه می‌دهد.`,
      `You breathed ${breaths === 1 ? 'once' : `${breaths} times`} where the singer goes on.`,
    ]);
  const [yours, singers] = [lengthMs / 1000, phrase.seconds - 0.34];
  if (yours > 1.5 * singers || yours < 0.6 * singers)
    more.push([
      `تو ${digits(yours.toFixed(1))} ثانیه وقت گذاشتی، خواننده ${digits(singers.toFixed(1))}. اختیارش با توست.`,
      `You took ${yours.toFixed(1)} seconds over it, the singer ${singers.toFixed(1)}. That is up to you.`,
    ]);
  return {
    head: isElsewhere
      ? ['همان جمله بود، ولی جای دیگری.', 'The same phrase, but in another place.']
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

/** How far the voice leaps, and for how many hundredths of a second it stays there: nobody knows a thousandth. */
const leapsOf = (flips: readonly Flip[]) => ({
  up: 100 * middle(flips.map(({ up }) => up)),
  long: Math.max(1, Math.round(middle(flips.map(({ lengthMs }) => lengthMs)) / 10)),
});

/** The leaps of the singer, and those of the learner beside them. Never right or wrong. */
export function aboutLeaps(singers: readonly Flip[], own: readonly Flip[] | null): Both | null {
  if (singers.length < TAHRIR) return null;
  const theirs = leapsOf(singers);
  const says: Both = [
    `تحریر این جمله ${inWords(singers.length)} تکیه دارد. صدا هر بار نزدیک ${distance(theirs.up)} بالا می‌پرد و ${inWords(theirs.long)} صدم ثانیه همان‌جا می‌ماند.`,
    `The tahrir in this phrase has ${singers.length} leaps. Each time the voice jumps up by about ${apartBy(theirs.up)}, and stays there for ${theirs.long} hundredths of a second.`,
  ];
  if (!own) return says;
  if (own.length === 0)
    return [
      `${says[0]} تو بی‌تحریر خواندی. عیبی ندارد: اول نغمه، بعد تحریر.`,
      `${says[1]} You sang it without tahrir. That is no mistake: the tune comes first, and tahrir after it.`,
    ];
  const yours = leapsOf(own);
  const isOne = own.length === 1;
  return [
    `${says[0]} مال تو ${inWords(own.length)} تکیه داشت:${isOne ? '' : ' هر بار'} نزدیک ${distance(yours.up)} بالا، ${inWords(yours.long)} صدم ثانیه.`,
    `${says[1]} Yours had ${plural(own.length, 'leap')}: about ${apartBy(yours.up)} up, for ${yours.long} hundredths of a second${isOne ? '' : ' each time'}.`,
  ];
}
