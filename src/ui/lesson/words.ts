// What stands around the text of a lesson, in both languages. In a lesson that
// is in English, only the English is shown.

import { digits, inWords, nth, type Both } from '../../app/farsi';
import { plural } from '../../app/format';

/** A text in both, whether or not it has a Farsi of its own. */
export const both = (text: Both | string): Both => (typeof text === 'string' ? [text, text] : text);
/** Two texts, one after the other. */
export const joined = (a: Both, b: Both): Both => [`${a[0]} ${b[0]}`, `${a[1]} ${b[1]}`];

export const LESSON: Both = ['درس', 'A lesson'];
export const stepOf = (step: number, of: number): Both => [
  `قدم ${nth(step)} از ${inWords(of)}`,
  `Step ${step} of ${of}`,
];
/** In front of its title, for a screen reader. */
export const stepIs = (step: number): Both => [`قدم ${nth(step)}: `, `Step ${step}: `];
export const stepsRead = (read: number, of: number): Both => [
  `${inWords(read)} قدم از ${inWords(of)} قدم خوانده شده`,
  `${read} of ${of} steps read`,
];
export const THE_END: Both = ['پایان درس', 'The end of the lesson'];
export const inAll = (minutes: number): Both => [
  `روی هم ${inWords(minutes)} دقیقه`,
  `${minutes} minutes in all`,
];
export const SO_FAR: Both = ['تا اینجا', 'So far'];
export const HAVE_READ: Both = ['آنچه خوانده‌ای', 'What you have read'];

export const GUESS: Both = ['تو چه حدس می‌زنی؟', 'What would you guess?'];
export const JUST_SHOW: Both = ['خودت بگو', 'Just show me'];
export const guessedRight = ([fa, en]: Both): Both => [
  `حدس تو: ${fa}. همین‌طور است.`,
  `You guessed: ${en}. That is how it is.`,
];
export const guessedWrong = (picked: Both, right: Both): Both => [
  `حدس تو: ${picked[0]}. جواب چیز دیگری است: ${right[0]}.`,
  `You guessed: ${picked[1]}. It turns out differently: ${right[1]}.`,
];

export const ONWARD: Both = ['ادامه بده', 'Go on'];
export const LAST: Both = ['قدم آخر هم تمام شد', 'That was the last step'];
export const ENOUGH: Both = ['برای امروز بس است', 'Enough for now'];
export const TO_PRACTICE: Both = ['برویم سر تمرین', 'On with the practice'];
export const READ_ON: Both = ['بقیه‌اش را هم همین حالا', 'Read on now'];

export const NOW_YOU: Both = ['حالا تو بگو', 'Now you'];
export const SAY_HOW: Both = [
  'همین‌جا بنویس یا بلند بگو، انگار برای دوستی که اسمش را هم نشنیده است. به بالای صفحه برنگرد: همین گشتن دنبال کلمه‌هاست که درس را در یادت می‌نشاند. هر جا گیر کردی، همان تکه را دوباره نگاه کن.',
  'Write it here or say it out loud, as if to a friend who has never heard of it. Do it without scrolling up: finding the words yourself is what makes it stay, and where you get stuck is the piece to look at again.',
];
export const YOUR_EXPLANATION: Both = ['توضیح تو', 'Your explanation'];
export const COMPARE: Both = ['با درس مقایسه کن', 'Compare with the lesson'];
export const SKIP: Both = ['از این بگذر', 'Skip this'];
export const YOUR_WORDS: Both = ['به زبان خودت', 'In your own words'];
export const HAS_THESE: Both = ['توضیح کامل این‌ها را دارد', 'A full explanation has these in it'];
export const TICK: Both = [
  'هر کدام را گفته بودی علامت بزن. جز خودت کسی نمره نمی‌دهد.',
  'Tick the ones that were in yours. Nobody marks this but you.',
];
export const IN_SHORT: Both = ['همهٔ حرف در چند خط', 'The whole argument in short'];
export const ASK_ME: Both = ['یک سؤال از من بپرس', 'Ask me a question about it'];

export const RIGHT: Both = ['درست است.', 'Right.'];
export const GO_OVER: Both = ['حرف درس را مرور کن', 'Go over the argument'];
export const GO_OVER_FIRST: Both = ['اول حرف درس را مرور کن', 'Go over the argument first'];
export const TAKE_APART: Both = ['بازش کن، قدم‌به‌قدم', 'Take it apart, step by step'];

export const LIMITS: Both = ['این حرف تا کجا درست است', 'Where this stops being exact'];
export const SOURCES: Both = ['این حرف‌ها از کجا آمده', 'Where this comes from'];
export const BUILDS_ON: Both = ['پیش از این درس', 'What it builds on'];

// ---- the page of a lesson, and the list of them ------------------------------------------------

export const SHOW_WHOLE: Both = ['همهٔ درس را یکجا نشان بده', 'Show the whole lesson at once'];
export const EXPLAIN_AGAIN: Both = ['دوباره بگو', 'Explain it again'];
export const STEP_BY_STEP: Both = ['قدم‌به‌قدم', 'One step at a time'];
export const IN_RECORD: Both = [
  'در کارنامه‌ات نوشته شد. سؤال دیگری از این درس، به وقتش می‌آید.',
  'That is in your record. Another of its questions will come up when it is time.',
];
export const nextIs = ([fa, en]: Both): Both => [`درس بعدی: ${fa}`, `Next: ${en}`];
export const ANOTHER: Both = ['یک سؤال دیگر', 'Another question'];
export const AGAIN: Both = ['دوباره همین درس', 'The lesson again'];
export const ALL: Both = ['همهٔ درس‌ها', 'All lessons'];
export const minutesLong = (minutes: number): Both => [
  `${digits(minutes)} دقیقه`,
  `${minutes} min`,
];
export const UNDERSTOOD: Both = ['فهمیده‌ای', 'understood'];
export const answered = (questions: number): Both => [
  `${digits(questions)} سؤال جواب داده‌ای`,
  `${plural(questions, 'question')} answered`,
];
