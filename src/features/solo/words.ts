// What the pages of avaz say of heights, of a recording and of an answer: the
// Farsi, which is read first, and the English that stands under it. A thing is
// first said in Farsi, the way one says it to somebody, and then in English,
// not the other way round. So it is written the way it is spoken, in all of it:
// سخته and not سخت است, همون رو and not همان را. The learner is spoken to as تو
// and may know nothing of this music. Numbers are figures in both. How high
// something lies is counted in keys of a piano, which everybody has seen. No
// Persian word takes an article in the English: it is what tahrir is, and not
// what a tahrir is.

import { clock, digits, signed, type Both } from '../../app/farsi';
import { plural } from '../../app/format';
import { nameOf as doorName } from '../../content/places';
import { SAME_PLACE, SAME_TUNE, type Answer, type Met } from '../../engine/solo/answer';
import { tahrirIn, type Flip } from '../../engine/solo/flips';
import { besidePiano, centsFrom } from '../../engine/solo/heights';
import type { Phrase } from '../../engine/solo/solo';

export const NAME: Both = ['آواز سنتی', doorName('avaz')];
/** What the door to it says, on the page about singing. */
export const DOOR: Both = [
  'خواننده یه جمله می‌خونه، تو گوش می‌کنی و همون رو می‌خونی؛ هر چند بار که بخوای، هر قدر آهسته که بخوای. بعد می‌بینی کجا مثل خودش خوندی و کجا نه.',
  'A singer sings a phrase. You listen and sing the same, as often as you like and as slowly as you like. Then you see where you sang it like the singer, and where you did not.',
];
export const ONE_MOMENT: Both = ['یه لحظه…', 'One moment…'];
export const DONE: Both = ['تموم شد', 'Done'];
export const STOP: Both = ['قطعش کن', 'Stop'];
export const LISTEN: Both = ['گوش کن', 'Listen'];
export const HALT: Both = ['نگهش دار', 'Pause'];
export const GO_ON: Both = ['ادامه بده', 'Go on'];
export const FROM_THE_START: Both = ['از اول', 'From the start'];
export const AGAIN: Both = ['دوباره', 'Again'];
/** Moves all of it to where the learner sings. */
export const TO_MY_VOICE: Both = ['با صدای من جورش کن', 'Fit it to my voice'];
/** The recording itself is on another device. */
export const NOT_HERE: Both = [
  'فایل صوتی این آواز اینجا نیست، پس نمی‌شه بازش کرد. فایل‌های بزرگ گاهی از کامپیوتر به گوشی منتقل نمی‌شن.',
  'The sound file of this one is not here, so it cannot be opened. Large files sometimes do not make it from a computer to a phone.',
];

export const NOT_SAVED: Both = [
  'ذخیره نشد. دوباره امتحان کن.',
  'It could not be saved. Try again.',
];

/** From so many cents on a height lies between two keys of a piano. (The same as where an answer is judged.) */
export const BETWEEN = 20;
/** So much of the held notes has to be met. */
const ENOUGH = 2 / 3;
/** And so much of the steps between them: whoever hums one single note meets it each time the tune comes by, and sings no tune. */
const STEPS = 1 / 3;

/** "3 piano keys", "0.5 piano keys", "a little": how far two heights lie apart, to the nearest half of a key. */
export function apartBy(cents: number): Both {
  const keys = Math.round(Math.abs(cents) / 50) / 2;
  if (keys === 0) return ['یه کم', 'a little'];
  return [`${digits(keys)} کلید پیانو`, `${keys} piano ${keys === 1 ? 'key' : 'keys'}`];
}
/** The same with a direction to it. */
const further = (cents: number): Both => {
  const [fa, en] = apartBy(cents);
  return cents > 0 ? [`${fa} بالاتر`, `${en} higher`] : [`${fa} پایین‌تر`, `${en} lower`];
};

/** 4.6 → "4.6 MB". The two are never torn apart at the end of a line. */
export const inMB = (size: number | string): Both => [`${digits(size)}\u00a0MB`, `${size}\u00a0MB`];

/** 100 seconds → 1:40 */
export const minutes = (seconds: number): string => {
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
  return [`داره نت‌هاش رو پیدا می‌کنه… ${fa}`, `The app is working out its notes… ${en}`];
};

/** One of the learner's own in the list of them, with how many of its phrases were sung well. */
export function aboutOne(seconds: number, phrases: number, done: number): Both {
  const [fa, en] =
    done === 0
      ? ['', '']
      : done === phrases
        ? ['، همه رو خوب خوندی', ', all sung well']
        : [`، ${digits(done)} تا رو خوب خوندی`, `, ${done} sung well`];
  return [
    `${clock(seconds)}، ${digits(phrases)} جمله${fa}`,
    `${minutes(seconds)}, ${plural(phrases, 'phrase')}${en}`,
  ];
}

/** `isCut`: a long phrase was cut in two. `sung`: so many of the phrases have tahrir in them. */
export function aboutRecording(
  phrases: number,
  seconds: number,
  isCut: boolean,
  sung: number,
): Both {
  const [shorter, shorterEn] = isCut
    ? [
        ' جمله‌های طولانی نصف شدن تا راحت‌تر یاد بگیری.',
        ' The app has cut long phrases in two, so that they are easier to learn.',
      ]
    : ['', ''];
  const [fa, en] =
    sung === 0
      ? ['', '']
      : [
          ` ${sung === 1 ? 'یکیش' : `${digits(sung)} تاش`} تحریر داره: صدا مثل صدای بلبل می‌پره.`,
          ` There is tahrir in ${sung === 1 ? 'one' : sung} of them: the voice leaps like that of a nightingale.`,
        ];
  return [
    `${digits(phrases)} جمله، ${clock(seconds)}. هر جا خواننده نفس گرفته، یه جمله تموم شده. این فقط علامته: خود فایل بریده نشده.${shorter}${fa}`,
    `${plural(phrases, 'phrase')}, ${minutes(seconds)}. Wherever the singer took a breath, a phrase ends. That is only a mark: the file itself is not cut.${shorterEn}${en}`,
  ];
}

export const goOnWith = (phrase: number): Both =>
  phrase === 1
    ? ['از جمله اول شروع کن', 'Begin with the first phrase']
    : [`از جمله ${digits(phrase)} ادامه بده`, `Go on from phrase ${phrase}`];

export const roomHears = (seconds: number): Both => [
  `میکروفن روشنه: ${clock(seconds)}. حالا آهنگ رو پخش کن. وقتی اون تیکه تموم شد، «${DONE[0]}» رو بزن.`,
  `The microphone is on: ${minutes(seconds)}. Now play the music. When that part is over, press “${DONE[1]}”.`,
];

// ---- a phrase -----------------------------------------------------------------------------

/** How many leaps of tahrir there are among these. One that comes by itself is an ornament and no tahrir. */
export const leapsIn = (flips: readonly Flip[]): number =>
  tahrirIn(flips).reduce((sum, { count }) => sum + count, 0);

/** Beside the line of a phrase. */
export const aboutPhrase = (seconds: number, flips: readonly Flip[]): Both => {
  const hasTahrir = leapsIn(flips) > 0;
  return [
    `${digits(seconds.toFixed(1))} ثانیه${hasTahrir ? '، با تحریر' : ''}`,
    `${seconds.toFixed(1)} s${hasTahrir ? ', with tahrir' : ''}`,
  ];
};

/** Where a phrase is named by itself. */
export const phraseOfAll = (phrase: number, all: number): Both => [
  `جمله ${digits(phrase)} از ${digits(all)}`,
  `Phrase ${phrase} of ${all}`,
];
export const phraseIn = (title: string, phrase: number): Both => [
  `«${title}»، جمله ${digits(phrase)}`,
  `“${title}”, phrase ${phrase}`,
];

export const aboutPicture = (
  notes: number,
  hasTahrir: boolean,
  seconds: number,
  hasYours: boolean,
): Both => [
  `نمودار صدای خواننده: ${digits(notes)} نت کشیده${hasTahrir ? ' و تحریر' : ''} توی ${digits(seconds.toFixed(1))} ثانیه${hasYours ? '، و صدای تو روی اون' : ''}.`,
  `The graph of the singer’s voice: ${plural(notes, 'held note')}${hasTahrir ? ' and tahrir' : ''} in ${seconds.toFixed(1)} seconds${hasYours ? ', and your voice over it' : ''}.`,
];

/** How far the voice is in it. */
export const secondOf = (now: number, seconds: number): Both => [
  `ثانیه ${digits(now.toFixed(1))} از ${digits(seconds.toFixed(1))}`,
  `Second ${now.toFixed(1)} of ${seconds.toFixed(1)}`,
];

/** Where all of it was moved to. */
export const movedBy = (cents: number): Both => {
  if (cents === 0)
    return [
      'اگه برات زیادی بالا یا زیادی پایینه، همه‌ش رو با هم جابه‌جا کن. آهنگ همون می‌مونه. می‌تونی همون رو یه اکتاو پایین‌تر یا بالاتر هم بخونی، مثل وقتی که یه زن و یه مرد یه آهنگ رو با هم می‌خونن: این غلط حساب نمی‌شه.',
      'If it is too high or too low for you, move all of it together. The tune stays the same. You can also sing the same an octave lower or higher, the way a woman and a man sing one song together: the app does not count that as a mistake.',
    ];
  const [fa, en] = further(cents);
  return [`همه‌ش ${fa} رفته.`, `All of it has moved ${en}.`];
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
/** The same beside a line or on a rung, where there is little room. */
export const shortOf = (cents: number, isFarsi: boolean): string =>
  isFarsi ? nameOf(cents)[0] : cents === 0 ? 'home' : nameOf(cents)[1];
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
      'نت اصلی: خواننده آخرش برمی‌گرده اینجا.',
      'The home note: in the end the singer comes back here.',
    ];
  const [fa, en] = placeOf(cents);
  return Math.abs(besidePiano(cents).off) < BETWEEN
    ? [`${fa}. پیانو هم همین‌جا کلید داره.`, `${en}. A piano has a key here too.`]
    : [
        `${fa}. بین دو تا کلید می‌افته، پس پیانو این نت رو نداره.`,
        `${en}. It lies between two keys, so a piano does not have this note.`,
      ];
}

/** What there is to know of the ladder of a recording, or of one of which only the notes were kept. */
export const aboutLadder = (isRecorded: boolean): Both => {
  const [fa, en] = isRecorded
    ? [
        'روی هر نت بزن تا با صدای خود خواننده بشنوی، و روی هر کلید تا با پیانو بشنوی.',
        'Touch a note to hear it in the singer’s own voice, and a key to hear it on a piano.',
      ]
    : [
        'روی هر نت بزن تا بشنوی، و روی هر کلید تا با پیانو بشنوی. صدای خواننده اینجا ذخیره نشده، برای همین ویولن‌سل به جاش می‌زنه.',
        'Touch a note to hear it, and a key to hear it on a piano. The singer’s voice was not kept here, so a cello plays instead.',
      ];
  return [
    `${fa} هر چی خطش بلندتره، خواننده بیشتر روش مونده. پررنگ‌ترها بین دو تا کلید می‌افتن: پیانو اون‌ها رو نداره.`,
    `${en} The longer its bar, the longer the singer stays on it. The stronger ones lie between two keys: a piano does not have them.`,
  ];
};

export const stayedFor = (share: number): Both => {
  const [fa, en] = percent(share);
  return [
    `خواننده ${fa} وقتش رو روی این نت می‌گذرونه.`,
    `The singer spends ${en} of the time on this note.`,
  ];
};

// ---- an answer ----------------------------------------------------------------------------

/** Which of the held notes is spoken of, counted from 0. */
const heldNote = (i: number, all: number): Both =>
  i === all - 1 && all > 2
    ? ['نت کشیده آخر', 'The last held note']
    : [`نت کشیده ${digits(i + 1)}`, `Held note ${i + 1}`];

/** What to say of a note that was not met, where there are others beside it. */
function aboutNote({ outcome, off, isPianos }: Met, [fa, en]: Both): Both {
  if (outcome === 'missing')
    return [
      `${fa} رو نخوندی، یا روی نت کناریش موندی.`,
      `${en} was left out, or you stayed on the note beside it.`,
    ];
  if (isPianos) {
    const [far, farther] = further(-off);
    return [
      `${fa}: به‌جای نت خواننده، نت پیانوی کنارش رو خوندی. نت خودش ${far}ه، بین دو تا کلید.`,
      `${en}: you sang the note of a piano beside it, and not the singer’s. The singer’s is ${farther}, between two keys.`,
    ];
  }
  const [far, farther] = further(off);
  // (The number of the note and how far it was off must not stand next to each other.)
  return [`${fa} رو ${far} از خواننده خوندی.`, `${en} was ${farther} than the singer’s.`];
}

/** So many of the held notes were met. */
function headOf(met: number, all: number): Both {
  if (all === 0)
    return [
      'تا آخر خوندی. توی این جمله هیچ نتی کشیده نمی‌شه، پس چیزی برای اندازه گرفتن نیست.',
      'You sang it to the end. No note in this phrase is held, so there is nothing for the app to measure.',
    ];
  if (met === all)
    return all === 1
      ? ['آفرین! نت رو درست خوندی.', 'Well done! You sang the note right.']
      : ['آفرین! همه نت‌های کشیده رو درست خوندی.', 'Well done! You sang every held note right.'];
  if (met === 0)
    return [
      `هنوز هیچ‌کدوم از ${digits(all)} نت کشیده درست نیست.`,
      `None of the ${all} held notes is right yet.`,
    ];
  return [
    `از ${digits(all)} نت کشیده، ${digits(met)} تاش درست بود.`,
    `${met} of ${all} held notes ${met === 1 ? 'was' : 'were'} right.`,
  ];
}

/** The one note of a phrase in which nothing else is held. */
function aboutOnly({ outcome, off }: Met): Both {
  if (outcome === 'missing')
    return ['نت کشیده رو نخوندی.', 'You did not sing the note that is held.'];
  const [fa, en] = further(off);
  return [`${fa} از خواننده خوندی.`, `You sang it ${en} than the singer.`];
}

export interface Told {
  head: Both;
  more: readonly Both[];
  isRight: boolean;
  isClean: boolean;
  /** The steps were right, or nearly, and all of it lay somewhere else. */
  isElsewhere: boolean;
  /** By how many cents the singer has to be moved to be where the learner sang. Null where that is near enough. */
  fit: number | null;
}

/** What an answer came to, in words. The note that is worth the most is named, and no more than one. */
export function toldOf(phrase: Phrase, answer: Answer): Told {
  const { notes, met, steps, taken, isFlat, by, breaths, lengthMs, stopped } = answer;
  const all = notes.length;
  const isEnough = all === 0 || met / all >= ENOUGH;
  const hasTune = taken >= STEPS * steps;
  const isAway = Math.abs(by) > SAME_PLACE;
  const isElsewhere = isAway && all > 0 && met >= SAME_TUNE * all && hasTune;
  const isRight = isEnough && hasTune && !isAway && stopped === null;
  /** How many of the steps from one note to the next were right. */
  const rightSteps: Both =
    taken === steps
      ? ['فاصله نت‌ها از هم درست بود', 'The distances between the notes were right']
      : [
          `از ${digits(steps)} فاصله بین نت‌ها، ${digits(taken)} تاش درست بود`,
          `${taken} of the ${steps} distances between the notes ${taken === 1 ? 'was' : 'were'} right`,
        ];
  const [fa, en] = further(by * 100);
  const more: Both[] = [];
  /** Where only one note is held, and it was not met. */
  const missed = all === 1 && met === 0 && !isAway ? notes[0]! : null;
  const off = isAway ? 100 * by : (missed?.off ?? 0);
  const fit = Math.abs(off) > 100 * SAME_PLACE ? Math.round(off) : null;
  const longest = notes
    .map((note, i) => ({ note, i, long: phrase.notes[i]!.to - phrase.notes[i]!.from }))
    .filter(({ note, i }) => note.outcome !== 'met' && i < (stopped ?? all))
    .sort((a, b) => b.long - a.long)[0];
  if (stopped !== null)
    more.push(
      stopped === 0
        ? [
            'قبل از اولین نت کشیده تموم کردی، ولی جمله ادامه داره.',
            'You stopped before the first held note, and the phrase goes on.',
          ]
        : [
            `بعد از نت کشیده ${digits(stopped)} تموم کردی، ولی جمله ادامه داره.`,
            `You stopped after held note ${stopped}, and the phrase goes on.`,
          ],
    );
  if (isElsewhere)
    more.push([
      `${rightSteps[0]}، و مهم همینه. «${TO_MY_VOICE[0]}» رو بزن تا خواننده هم همون‌جا بخونه.`,
      `${rightSteps[1]}, and that is what counts. Press “${TO_MY_VOICE[1]}”, and the singer sings there too.`,
    ]);
  else if (isFlat && steps > 0 && stopped === null && !isRight)
    more.push([
      'همه رو روی یه نت خوندی، ولی خواننده بالا و پایین می‌ره. یه بار دیگه گوش کن، این بار فقط به همین بالا و پایین رفتنش.',
      'You sang all of it on one note, but the singer goes up and down. Listen once more, this time only for that.',
    ]);
  else if (isAway && steps > 0)
    more.push(
      taken === 0
        ? [
            'فاصله بین نت‌ها هم هنوز درست نیست.',
            'The distances between the notes are not right yet either.',
          ]
        : [`${rightSteps[0]}.`, `${rightSteps[1]}.`],
    );
  else if (!isAway) {
    if (missed && fit !== null)
      more.push([
        `اگه اونجا راحت‌تری، «${TO_MY_VOICE[0]}» رو بزن تا خواننده هم همون‌جا بخونه. اگه نه، یه بار دیگه گوش کن.`,
        `If you are more at ease there, press “${TO_MY_VOICE[1]}”, and the singer sings there too. If not, listen once more.`,
      ]);
    else if (longest && !missed) more.push(aboutNote(longest.note, heldNote(longest.i, all)));
    if (Math.abs(by) >= 0.2)
      more.push([
        `همه‌ش ${fa} بود. عیبی نداره: مهم اینه که فاصله نت‌ها از هم درست باشه.`,
        `All of it was ${en}. That is fine: what counts is that the distances between the notes are right.`,
      ]);
  }
  if (breaths > 0 && !isAway)
    more.push([
      `${digits(breaths)} بار جایی نفس گرفتی که خواننده نگرفته.`,
      `You took ${plural(breaths, 'breath')} where the singer takes none.`,
    ]);
  const [yours, singers] = [lengthMs / 1000, phrase.seconds - 0.34];
  if (stopped === null && (yours > 1.5 * singers || yours < 0.6 * singers))
    more.push([
      `تو ${digits(yours.toFixed(1))} ثانیه خوندی، خواننده ${digits(singers.toFixed(1))}. هر جور راحتی.`,
      `You sang for ${yours.toFixed(1)} seconds, and the singer for ${singers.toFixed(1)}. Take the time you like.`,
    ]);
  return {
    head: isElsewhere
      ? [`همون آهنگ رو خوندی، ولی همه‌ش ${fa}.`, `You sang the same tune, but all of it ${en}.`]
      : isAway
        ? [`همه‌ش ${fa} از خواننده بود.`, `All of it was ${en} than the singer.`]
        : missed
          ? aboutOnly(missed)
          : headOf(met, all),
    more,
    isRight,
    isClean: isRight && (all === 0 || met / all >= 0.9),
    isElsewhere,
    fit,
  };
}

/** Somebody was heard, for so many seconds of a phrase that takes so many, and that is too little to say anything about. */
export const tooShort = (sung: number, phrase: number): Both => [
  `فقط ${digits(sung.toFixed(1))} ثانیه خوندی، ولی این جمله ${digits(phrase.toFixed(1))} ثانیه‌ست. یه بار دیگه گوش کن و تا آخر بخون.`,
  `You sang for only ${sung.toFixed(1)} seconds, but this phrase takes ${phrase.toFixed(1)}. Listen once more, and sing it to the end.`,
];

// ---- tahrir -------------------------------------------------------------------------------

/** The leaps of the singer, and those of the learner beside them. Never right or wrong. */
export function aboutLeaps(singers: readonly Flip[], own: readonly Flip[] | null): Both | null {
  const leaps = leapsIn(singers);
  if (leaps === 0) return null;
  const [fa, en]: Both = [
    `این جمله تحریر داره: صدای خواننده ${digits(leaps)} بار یه لحظه بالا می‌پره و برمی‌گرده.`,
    `There is tahrir in this phrase: ${leaps} times the singer’s voice leaps up for an instant and is back.`,
  ];
  if (!own) return [fa, en];
  return own.length === 0
    ? [
        `${fa} تو بدون تحریر خوندی. عیبی نداره: اول آهنگ، بعد تحریر.`,
        `${en} You sang it without tahrir. That is fine: the tune first, and tahrir later.`,
      ]
    : [
        `${fa} صدای تو ${digits(own.length)} بار پرید.`,
        `${en} Yours leapt ${own.length === 1 ? 'once' : `${own.length} times`}.`,
      ];
}
