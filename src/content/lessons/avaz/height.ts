// Why the climb needs what comes before it, and why the way back is half of it.
// Every number was measured in the daramad of Shur, sung by Farahnaz
// Sahebghalam; where the highest note lies, in all eleven recordings of hers.

import { NONE } from './both';
import type { LessonInFarsi } from '../types';

export const HEIGHT: LessonInFarsi = {
  id: 'avaz-height',
  // ganjoor.net, Rumi, Divan-e Shams, ghazal 1674.
  beyt: {
    halves: ['ما ز بالاییم و بالا می‌رویم', 'ما ز دریاییم و دریا می‌رویم'],
    en: 'We are from up there, and up we go. We are from the sea, and to the sea we go.',
    by: ['مولانا', 'Rumi'],
  },
  title: ['اوج و فرود', 'The climb and the way back'],
  short: ['اوج و فرود', 'Up and back'],
  gist: [
    'بالاترین جای آواز برای این تکونت می‌ده که قبلش مدت‌ها پایین بودی. و راه برگشت، نصف کاره.',
    'The highest place of an avaz moves you because you have been down below for so long before it. And the way back is half of the work.',
  ],
  opening: [
    'یه نفر روی قله کوه وایساده و داره عکس می‌گیره. تو هم همون‌جایی، ولی با هلیکوپتر اومدی. هر دو همون منظره رو می‌بینین. چرا مال اون یه چیز دیگه‌ست؟',
    'Somebody stands on the top of a mountain and takes a picture. You are there too, but you came by helicopter. You both see the same view. Why is theirs something else?',
  ],
  steps: [
    {
      title: ['کوه رو یه‌نفسه بالا نمی‌رن', 'Nobody climbs a mountain in one breath'],
      guess: {
        prompt: [
          'این آواز شور ۱۳ نفسه. فکر می‌کنی بالاترین نتش توی کدوم نفسه؟',
          'This avaz in Shur has 13 breaths. In which of them do you think its highest note is?',
        ],
        options: [
          ['۱', '1'],
          ['۶', '6'],
          ['۱۱', '11'],
          ['۱۳', '13'],
        ],
        answer: 2,
      },
      text: [
        [
          'توی نفس ۱۱. توی ۴ نفس اول، صدا هیچ‌جا بالاتر از نت اصلی نمی‌مونه. بعد ۶ نفس بالاتر می‌ره، ولی هیچ‌وقت بیشتر از ۵ کلید، و هر بار برمی‌گرده پایین. تازه بعد از این‌ها، نفس ۱۱ می‌ره تا نزدیک ۷ کلید.',
          'In breath 11. In the first 4 breaths the voice stays nowhere above the home note. Then for 6 breaths it goes higher, but never by more than 5 keys, and comes down again each time. Only after all that does breath 11 go up to nearly 7 keys.',
        ],
      ],
      demo: 'avaz-tops',
      hint: [
        'هر ستون یه نفسه، و عددش می‌گه صدا تا چند کلید بالاتر از نت اصلی مونده. روی هر کدوم بزن تا بشنویش.',
        'Each column is a breath, and its number says how many keys above the home note the voice has stayed. Press one to hear it.',
      ],
      after: [
        [
          'این همون درسیه که توی درآمد یاد گرفتی، فقط بزرگ‌تر. اون نت بالایی رو ۷۸ ثانیه نشنیده بودی. حالا که می‌آد، تازه‌ست. اگه نفس ۱ باهاش شروع می‌شد، فقط یه نت بود.',
          'This is what you learned about the daramad, only larger. For 78 seconds you had not heard that upper note. Now that it comes, it is new. If breath 1 had begun with it, it would have been just a note.',
        ],
      ],
    },
    {
      title: ['اوج', 'The peak'],
      text: [
        [
          'حالا ۳ نفس آخر رو پشت سر هم گوش کن. نفس ۱۱ یه‌دفعه می‌پره بالا، تا نصفه پایین می‌آد، و دوباره پله‌پله می‌ره تا بالاترین نت، و اونجا ۱.۵ ثانیه می‌مونه. به اینجا می‌گن *اوج*.',
          'Now hear the last 3 breaths in a row. Breath 11 leaps up all at once, comes halfway down, and climbs again step by step to the highest note, where it stays for 1.5 seconds. This place is called *owj*, the peak.',
        ],
      ],
      demo: 'avaz-climb',
      hint: [
        '۲۱ ثانیه. تا آخرش بمون: بعد از اوج قطعش نکن.',
        '21 seconds. Stay until the end: do not stop it after the peak.',
      ],
    },
    {
      title: ['فرود', 'The way back'],
      guess: {
        prompt: [
          'بعد از اوج، صدا چطوری به نت اصلی می‌رسه؟',
          'After the peak, how does the voice come to the home note?',
        ],
        options: [
          ['یه‌دفعه می‌افته پایین', 'It drops down all at once'],
          [
            'می‌آد پایین، دوباره می‌ره بالا، و بعد می‌رسه',
            'It comes down, goes up again, and then arrives',
          ],
          ['همون بالا تموم می‌شه', 'It ends up there'],
        ],
        answer: 1,
      },
      text: [
        [
          'نفس ۱۲ رو با دقت گوش کن. از ۶.۵ کلید بالاتر شروع می‌شه و تا نزدیک نت اصلی می‌آد. فکر می‌کنی رسید؟ نه: دوباره می‌ره تا ۴.۶. باز می‌آد پایین، این بار تا خود نت اصلی، و باز می‌ره بالا. آخرش هم یه قدم مونده به نت اصلی وایمیسه، و فقط توی یه لحظه آخر بهش می‌خوره. تازه نفس ۱۳ آروم می‌شینه.',
          'Listen to breath 12 with care. It begins 6.5 keys up and comes down until it is close to the home note. Has it arrived? No: it goes up again to 4.6. It comes down once more, this time to the home note itself, and goes up once more. And in the end it stops one step before the home note, and touches it only in the very last moment. Only breath 13 calmly settles.',
        ],
      ],
      demo: 'avaz-down',
      hint: [
        '۲ نفس آخر، ۱۴ ثانیه. بشمر چند بار فکر می‌کنی که رسید.',
        'The last 2 breaths, 14 seconds. Count how many times you think that it has arrived.',
      ],
      after: [
        [
          'به این راه برگشت می‌گن *فرود*. همون کلمه‌ایه که برای هواپیما می‌گیم، و همون هم هست: خلبان موتور رو خاموش نمی‌کنه که بیفته. دور می‌زنه، پایین می‌آد، و نرم می‌شینه روی زمین. و چون می‌دونی زمین کجاست، می‌فهمی چقدر بالا بودی.',
          'This way back is called *forud*. It is the word that Farsi has for the landing of a plane, and that is what it is: a pilot does not switch off the engine and drop. The plane turns, comes lower, and settles gently on the ground. And because you know where the ground is, you know how high you have been.',
        ],
        [
          'یادته گوش منتظر نت اصلی می‌مونه؟ خواننده با همین انتظار بازی می‌کنه: هر بار که نزدیک می‌شه و دوباره می‌ره، رسیدن واقعی شیرین‌تر می‌شه.',
          'Remember how the ear waits for the home note? The singer plays with this waiting: each time that the voice comes near and leaves again, the real arrival grows sweeter.',
        ],
      ],
    },
    {
      title: ['حالا تو: فرود رو بخون', 'Now you: sing the landing'],
      text: [
        [
          'با اوج شروع نکن. نت‌های بالا وقت می‌خوان، و اگه گلوت فشار می‌آره یعنی هنوز وقتش نیست. فرود رو بخون: این نفس ۱۳ه، ۴.۵ ثانیه، درست همون جایی که آواز می‌شینه.',
          'Do not begin with the peak. High notes take time, and if your throat has to push, their time has not come yet. Sing the landing: this is breath 13, 4.5 seconds, the very place where the avaz settles.',
        ],
        [
          'اول یه بار دیگه ۳ نفس آخر رو گوش کن، و بعد این رو جوری بخون که انگار خودت از اون بالا اومدی.',
          'Hear the last 3 breaths once more first, and then sing this as if you had come down from up there yourself.',
        ],
      ],
      demo: 'sing-down',
      after: [
        [
          'آخرش رو ول نکن. نت اصلی رو تا آخر نگه دار و بعد ساکت شو. سکوت بعدش هم مال توئه.',
          'Do not let go of the end. Hold the home note until it is over, and then be silent. The silence after it is yours too.',
        ],
      ],
    },
  ],
  chain: [
    [
      'بالا بودن از مقایسه می‌آد: یه نت فقط وقتی بالاست که پایین‌ترها رو شنیده باشی.',
      'Height comes from comparing: a note is only high once you have heard the lower ones.',
    ],
    [
      'برای همین صدا کم‌کم بالا می‌ره و بین راه بارها برمی‌گرده.',
      'That is why the voice climbs little by little, and comes back many times on the way.',
    ],
    [
      'به بالاترین جا می‌گن اوج، و به راه برگشت از اونجا فرود.',
      'The highest place is called owj, and the way back from there forud.',
    ],
    [
      'توی فرود، صدا رسیدن رو عقب می‌ندازه. هر چی بیشتر منتظر بمونی، نت اصلی بیشتر می‌چسبه.',
      'On the way back the voice puts off its arrival. The longer you wait, the better the home note is.',
    ],
  ],
  say: {
    prompt: [
      'یکی از دوست‌هات می‌گه: «فقط همون تیکه اوجش رو برام بفرست.» چی بهش می‌گی؟',
      'A friend says: “Just send me the part with the peak.” What do you say?',
    ],
    points: [
      [
        'اوج بدون راهی که بهش می‌رسه، فقط یه صدای بالاست',
        'Without the way that leads to it, a peak is only a high sound',
      ],
      [
        'صدا قبلش مدت‌ها پایین می‌مونه، تا نت بالا وقتی می‌آد تازه باشه',
        'The voice stays low for a long time before it, so that the high note is new when it comes',
      ],
      [
        'و بدون فرود هنوز تموم نشده: گوش منتظر نت اصلیه',
        'And without the way back it is not over: the ear is waiting for the home note',
      ],
    ],
  },
  questions: [
    {
      prompt: [
        'خواننده‌ای همون نفس اول می‌ره روی بالاترین نتش. چه مشکلی براش پیش می‌آد؟',
        'A singer goes to their highest note in the very first breath. What becomes a problem?',
      ],
      options: [
        ['شنونده دستگاه رو نمی‌شناسه', 'The listener does not know the dastgah'],
        ['دیگه جایی نداره که بالاتر بره', 'There is nowhere higher left to go'],
        ['شعر رو نمی‌تونه بخونه', 'The poem cannot be sung'],
        ['نت اصلی عوض می‌شه', 'The home note changes'],
      ],
      answer: 1,
      explain: [
        'بالا بودن از مقایسه می‌آد. وقتی اول از همه بیاد، چیزی نیست که باهاش مقایسه‌ش کنی، و بعدش هم همه‌چی پایین‌تره.',
        'Height comes from comparing. If it comes first of all, there is nothing to compare it with, and everything after it is lower.',
      ],
      because: [
        [
          'دستگاه رو می‌شه بعدا هم شناخت، از روی نت اصلی و همسایه‌هاش.',
          'The dastgah can still be known later, by the home note and its neighbours.',
        ],
        NONE,
        ['شعر رو روی هر نتی می‌شه خوند.', 'A poem can be sung on any note.'],
        [
          'بالاترین نت، نت اصلی نیست. جمله‌ها جای دیگه‌ای تموم می‌شن.',
          'The highest note is not the home note. The phrases end somewhere else.',
        ],
      ],
    },
    {
      prompt: [
        'صدا بعد از اوج تا نزدیک نت اصلی می‌آد و دوباره می‌ره بالا. خواننده داره چی کار می‌کنه؟',
        'After the peak the voice comes close to the home note, and goes up again. What is the singer doing?',
      ],
      options: [
        ['نفس کم آورده', 'The singer has run out of breath'],
        ['نت اصلی رو گم کرده', 'The singer has lost the home note'],
        ['داره دستگاه رو عوض می‌کنه', 'The singer is changing the dastgah'],
        [
          'رسیدن رو عقب می‌ندازه تا منتظرتر بشی',
          'The arrival is put off, so that you wait for it more',
        ],
      ],
      answer: 3,
      explain: [
        'توی این فرود، صدا ۲ بار نزدیک می‌شه و دوباره می‌ره، و توی نفس بعدی می‌رسه.',
        'In this landing the voice comes near and leaves again 2 times, and arrives in the next breath.',
      ],
      because: [
        [
          'اون‌وقت ساکت می‌شد، نه اینکه دوباره بالا بره.',
          'Then it would fall silent, and not go up again.',
        ],
        [
          'درست تا همون نت می‌آد. خیلی خوب می‌دونه کجاست.',
          'It comes down to that very note. The singer knows very well where it is.',
        ],
        [
          'نت‌ها همون نت‌ها هستن، و آخرش هم به همون نت اصلی می‌رسه.',
          'The notes are the same notes, and in the end it comes to the same home note.',
        ],
        NONE,
      ],
    },
    {
      prompt: [
        'آوازی رو درست بعد از اوجش قطع می‌کنن. چرا ناراحتت می‌کنه؟',
        'An avaz is cut off right after its peak. Why does that bother you?',
      ],
      options: [
        [
          'چون گوش‌هات هنوز منتظر نت اصلی هستن',
          'Because your ears are still waiting for the home note',
        ],
        ['چون اوجش کوتاه بود', 'Because its peak was short'],
        ['چون شعر رو نفهمیدی', 'Because you did not understand the poem'],
        ['چون صدا زیادی بلند بود', 'Because the voice was too loud'],
      ],
      answer: 0,
      explain: [
        'مثل جمله‌ایه که با «یه‌دفعه…» قطع بشه. فرود جواب همون انتظاره.',
        'It is like a sentence that is cut off at “when suddenly…”. The way back is the answer to that waiting.',
      ],
      because: [
        NONE,
        [
          'اوج طولانی‌تر هم بدون فرود نصفه می‌موند.',
          'A longer peak would be halfway too without the way back.',
        ],
        ['بدون شعر هم همین اتفاق می‌افته.', 'The same happens without a poem.'],
        [
          'بلند بودن صدا گوش رو منتظر نمی‌ذاره. نصفه موندن می‌ذاره.',
          'A loud voice does not leave the ear waiting. What is only half done does.',
        ],
      ],
    },
  ],
  limits: [
    'این ترتیب مال همین شوره، و قانون نیست. توی ۱۱ تا ضبط همین خواننده، بالاترین نت فقط توی ۵ تاش توی نصف دوم آوازه، و توی بقیه زودتر می‌آد. ولی توی یه برنامه کامل، که چند تا گوشه پشت سر هم خونده می‌شن، گوشه‌ها هم معمولا همین‌طور کم‌کم بالا می‌رن و بعد زودتر برمی‌گردن پایین.',
    'This order belongs to this Shur, and is no law. In 11 recordings of the same singer the highest note lies in the second half of the avaz in only 5, and in the others it comes sooner. But in a whole programme, in which several gushehs are sung one after the other, the gushehs too usually climb little by little like this, and then come down more quickly.',
  ],
  sources: [
    {
      text: 'During (1994), Dastgāh. Encyclopaedia Iranica VII/1',
      url: 'https://iranicaonline.org/articles/dastgah',
    },
    {
      text: 'Nikzat and Caro Repetto (2022), KUG Dastgahi Corpus, the recordings',
      url: 'https://phaidra.kug.ac.at/o:133467',
    },
  ],
  builds: ['avaz-dastgah'],
};
