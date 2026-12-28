// What the calm beginning of an avaz is for: it lets the ear get to know the
// notes before anything is told. Every number was measured in the daramads of
// Mahur and of Shur, both sung by Farahnaz Sahebghalam.

import { NONE } from './both';
import type { LessonInFarsi } from '../types';

export const BEGINNING: LessonInFarsi = {
  id: 'avaz-daramad',
  // ganjoor.net, Rumi, Masnavi, book 1, the song of the reed: its first line.
  beyt: {
    halves: ['بشنو این نی چون شکایت می‌کند', 'از جدایی‌ها حکـایت می‌کند'],
    en: 'Listen to this reed, how it complains: it is telling of separations.',
    by: ['مولانا', 'Rumi'],
  },
  title: ['درآمد چیه', 'What daramad is'],
  short: ['درآمد', 'Daramad'],
  gist: [
    'آواز یه‌راست سراغ شعر نمی‌ره. اول نت‌هاش رو یکی‌یکی نشونت می‌ده، تا گوش‌هات بدونن کجان.',
    'An avaz does not go straight to the poem. First it shows you its notes one by one, so that your ears know where they are.',
  ],
  opening: [
    '۴۸ ثانیه از آواز گذشته، و خواننده هنوز هیچ کلمه‌ای از شعر رو نخونده. توی خیلی از آهنگ‌ها تا حالا به ترجیع‌بند رسیده بودیم. اینجا انگار هنوز هیچ اتفاقی نیفتاده. پس این همه وقت داره چی کار می‌کنه؟',
    '48 seconds of the avaz have gone by, and the singer has not sung one word of the poem yet. In many songs we would have come to the chorus by now. Here it is as if nothing had happened yet. So what is the singer doing all this time?',
  ],
  steps: [
    {
      title: ['مثل مهمونی که از در می‌آد تو', 'Like a guest who comes in at the door'],
      text: [
        [
          'اینجا *درآمد* ربطی به پول نداره. یعنی مقدمه، وارد شدن. مهمونی رو تصور کن که از در می‌آد تو. یه‌راست نمی‌ره سر اصل حرف: سلام می‌کنه، می‌شینه، نفسش جا می‌آد. آواز هم قبل از شعر همین کار رو می‌کنه: آروم، از نت‌های پایین، و معمولا بدون شعر.',
          'In everyday Farsi *daramad* is what you earn. Here it has nothing to do with money: it means an introduction, a coming in. Imagine a guest who comes in at the door. They do not get to the point at once: they say hello, sit down, get their breath back. Avaz does the same before the poem: calmly, from the low notes, and usually without a poem.',
        ],
      ],
      demo: 'avaz-before-words',
      hint: [
        '۴۸ ثانیه اول درآمد ماهور: ۵ نفس، قبل از اولین کلمه شعر. یکی‌یکی گوش کن.',
        'The first 48 seconds of the daramad of Mahur: 5 breaths, before the first word of the poem. Listen to them one by one.',
      ],
      after: [
        [
          'هیچ داستانی تعریف نشد، ولی یه کاری داشت انجام می‌شد. گوش‌هات داشتن با یه جایی آشنا می‌شدن.',
          'No story was told, but something was being done. Your ears were getting to know a place.',
        ],
      ],
    },
    {
      title: ['نت‌ها یکی‌یکی می‌آن تو', 'The notes come in one by one'],
      guess: {
        prompt: [
          'صدا توی این آواز روی ۶ تا نت می‌مونه. فکر می‌کنی چند ثانیه طول می‌کشه تا هر ۶ تا رو شنیده باشی؟',
          'In this avaz the voice stays on 6 notes. How many seconds do you think it takes until you have heard all 6?',
        ],
        options: [
          ['۳', '3'],
          ['۳۰', '30'],
          ['۹۰', '90'],
        ],
        answer: 1,
      },
      text: [
        [
          '۳۰ ثانیه. نفس ۱ با نت اصلی شروع می‌شه و ۳ تا نت پایین‌ترش رو نشونت می‌ده. نفس ۲ اولین نت بالای نت اصلی رو می‌آره. نفس ۳ یه نت بالاتر از اون. همین: حالا همه نت‌ها رو شنیدی.',
          '30 seconds. Breath 1 begins with the home note and shows you the 3 notes below it. Breath 2 brings the first note above the home note. Breath 3 brings one above that. That is all: now you have heard every note.',
        ],
      ],
      demo: 'avaz-arriving',
      hint: [
        'از نفس ۱ شروع کن. هر نفس که تموم شد، می‌بینی تا اونجا چه نت‌هایی شنیدی. نت تازه دورش خط داره. روی هر نت بزن تا تنها بشنویش.',
        'Begin with breath 1. Whenever a breath is over, you see which notes you have heard so far. A new note has a line around it. Press a note to hear it by itself.',
      ],
      after: [
        [
          'مثل کسیه که قبل از بالا رفتن از پله‌ها، چراغ پله‌ها رو یکی‌یکی روشن می‌کنه. وقتی شعر شروع می‌شه، هیچ نتی برات غریبه نیست.',
          'It is like somebody who turns on the lights of a staircase one by one before climbing it. When the poem begins, no note is strange to you.',
        ],
      ],
    },
    {
      title: ['هر دستگاه یه جور سلام می‌کنه', 'Every dastgah has its own hello'],
      text: [
        [
          'ماهور یه *دستگاهه*: یه خانواده از آهنگ‌ها که نت‌های خودش رو داره. شور هم یکی دیگه‌ست. این دو تا رو یه نفر خونده، و نت اصلی هر دو درست یکیه. فقط ببین هر کدوم چطور از در می‌آد تو.',
          'Mahur is a *dastgah*: a family of tunes that has its own notes. Shur is another. One person has sung both of these, and their home note is exactly the same. Just see how each of them comes in at the door.',
        ],
      ],
      demo: 'avaz-hello',
      hint: [
        'نفس اول ماهور، و نفس اول شور.',
        'The first breath of Mahur, and the first breath of Shur.',
      ],
      after: [
        [
          'ماهور بعد از ۱۳ ثانیه روی نتی بالاتر از نت اصلی می‌مونه. شور تا ثانیه ۳۶ صبر می‌کنه: ۴ نفس کامل روی نت اصلی و پایین‌ترش. کسی که این‌ها رو زیاد شنیده باشه، از همون چند ثانیه اول می‌فهمه توی کدوم دستگاهه.',
          'After 13 seconds Mahur stays on a note above the home note. Shur waits until second 36: for 4 whole breaths it is on the home note and below it. Whoever has heard them often knows from the first few seconds in which dastgah they are.',
        ],
      ],
    },
    {
      title: ['چرا این‌قدر آروم؟', 'Why so calm?'],
      text: [
        [
          'اگه یکی بهت بگه «الان ۶ تا پله بالاتریم»، می‌پرسی: بالاتر از کجا؟ گوش هم همین رو می‌پرسه. تا نت اصلی رو نشناسه، بالا و پایین براش معنی نداره. درآمد جواب این سؤاله: این زمینه، حالا می‌تونیم راه بیفتیم.',
          'If somebody tells you “now we are 6 steps up”, you ask: up from where? The ear asks the same. As long as it does not know the home note, high and low mean nothing to it. Daramad is the answer to that question: this is the ground, and now we can set out.',
        ],
        [
          'آوازی که از همون اول بالاست، فقط بالاست. آوازی که از پایین شروع کنه، می‌تونه *بالا بره*. برای همین نزن جلو که زودتر به جای خوبش برسی: بدون این ۱ دقیقه، جای خوبش دیگه خوب نیست.',
          'An avaz that is high from the beginning is only high. An avaz that begins low can *climb*. So do not skip ahead to come to the good part sooner: without this 1 minute the good part is no longer good.',
        ],
      ],
    },
    {
      title: ['حالا تو', 'Now you'],
      text: [
        [
          'نصف اول نفس ۱ فقط یه نت بود، و توی درس نفس خوندیش. این نصف دومشه: صدا از نت اصلی پایین می‌ره و اون ۳ تا نت رو نشون می‌ده. ۲ بار فقط گوش کن. بار ۳ زیر لب باهاش بخون. بعد خودت تنها.',
          'The first half of breath 1 was only one note, and you sang it in the lesson on breath. This is its second half: the voice goes down from the home note and shows those 3 notes. Listen 2 times and do nothing else. The 3rd time hum along. Then sing it alone.',
        ],
      ],
      demo: 'sing-second',
      hint: [
        'اگه برات تنده، آهسته‌ترش کن. نت‌ها سر جاشون می‌مونن.',
        'If it is too fast for you, make it slower. The notes stay where they are.',
      ],
      after: [
        [
          'هر دو نصف رو که بلد شدی، شروع درآمد ماهور رو بلدی. آواز رو همیشه همین‌طوری یاد گرفتن: استاد یه جمله می‌خونه، شاگرد همون رو. شجریان به شاگردش می‌گفت: عین این رو باید بتونی بخونی.',
          'Once you know both halves, you know the beginning of the daramad of Mahur. This is how avaz has always been learned: the master sings a phrase, and the pupil sings the same. Shajarian used to tell his pupils: you must be able to sing exactly this.',
        ],
      ],
    },
  ],
  chain: [
    [
      'آواز با درآمد شروع می‌شه: آروم، از پایین، و معمولا بدون شعر.',
      'An avaz begins with its daramad: calmly, from below, and usually without a poem.',
    ],
    [
      'توی درآمد نت‌ها یکی‌یکی می‌آن، و نت اصلی توی گوش می‌شینه.',
      'In the daramad the notes come one by one, and the home note settles in the ear.',
    ],
    [
      'از همین نت‌ها و راه اومدنشون معلوم می‌شه توی کدوم دستگاهی.',
      'By these notes, and by the way they come, one knows in which dastgah one is.',
    ],
    [
      'حالا گوش می‌دونه هر نتی چقدر از نت اصلی دوره. آواز می‌تونه بالا بره.',
      'Now the ear knows how far every note is from the home note. The avaz can climb.',
    ],
  ],
  say: {
    prompt: [
      'یکی از دوست‌هات می‌گه: «۱ دقیقه گذشت و هنوز هیچی نخونده! بزنم جلو؟» چی بهش می‌گی؟',
      'A friend says: “It has been 1 minute and nothing has been sung yet! Shall I skip ahead?” What do you say?',
    ],
    points: [
      [
        'توی این ۱ دقیقه نت‌های آواز یکی‌یکی معرفی می‌شن',
        'In this 1 minute the notes of the avaz are introduced one by one',
      ],
      [
        'گوش نت اصلی رو یاد می‌گیره، و بعد می‌فهمه صدا چقدر بالا رفته',
        'The ear learns the home note, and can tell later how high the voice has climbed',
      ],
      ['هر دستگاه با درآمد خودش شناخته می‌شه', 'Every dastgah is known by its own daramad'],
    ],
  },
  questions: [
    {
      prompt: [
        'فرض کن یه آواز با بالاترین نتش شروع بشه. شنونده چی رو از دست می‌ده؟',
        'Suppose an avaz begins with its highest note. What does the listener lose?',
      ],
      options: [
        ['هیچی، زودتر به جای خوبش می‌رسه', 'Nothing, the good part comes sooner'],
        [
          'نمی‌فهمه این نت چقدر بالاست، چون هنوز نت اصلی رو نشنیده',
          'They cannot tell how high this note is, because they have not heard the home note yet',
        ],
        ['معنی شعر رو', 'The meaning of the poem'],
        ['صدای نفس خواننده رو', 'The sound of the singer’s breath'],
      ],
      answer: 1,
      explain: [
        'بالا یعنی بالاتر از یه جایی. درآمد اونجا رو نشون می‌ده.',
        'High means higher than some place. It is the daramad that shows this place.',
      ],
      because: [
        [
          'جای خوبش برای این خوبه که از پایین بهش رسیدی.',
          'The good part is good because you have come to it from below.',
        ],
        NONE,
        [
          'معنی شعر توی کلمه‌هاست، نه توی بالا و پایین صدا.',
          'The meaning of the poem is in its words, and not in how high the voice is.',
        ],
        ['نفس همون‌طوری شنیده می‌شه.', 'The breath is heard just the same.'],
      ],
    },
    {
      prompt: [
        'توی نفس ۲ یه نت تازه می‌شنوی که توی نفس ۱ نبود. خواننده داره چی کار می‌کنه؟',
        'In breath 2 you hear a new note that was not in breath 1. What is the singer doing?',
      ],
      options: [
        ['نت قبلی یادش رفته', 'The singer has forgotten the note before'],
        ['دستگاه رو عوض کرده', 'The dastgah has been changed'],
        ['نت اصلی رو جابه‌جا کرده', 'The home note has been moved'],
        [
          'داره نت‌های آواز رو یکی‌یکی معرفی می‌کنه',
          'The notes of the avaz are being introduced one by one',
        ],
      ],
      answer: 3,
      explain: [
        'توی این درآمد هر ۶ تا نت توی ۳۰ ثانیه می‌آن، توی ۳ تا نفس.',
        'In this daramad all 6 notes come within 30 seconds, in 3 breaths.',
      ],
      because: [
        [
          'نت‌های قبلی همه برمی‌گردن. فقط یکی بهشون اضافه شده.',
          'The notes before all come back. There is only one more.',
        ],
        [
          'یه نت بیشتر، دستگاه رو عوض نمی‌کنه: همه این نت‌ها مال همون دستگاهه.',
          'One more note does not change the dastgah: all of these notes belong to it.',
        ],
        ['صدا هنوز به همون نت برمی‌گرده.', 'The voice still comes back to the same note.'],
        NONE,
      ],
    },
    {
      prompt: [
        'اولین چیزی که توی یه درآمد باید دنبالش بگردی چیه؟',
        'What should you listen for first in a daramad?',
      ],
      options: [
        ['بلندترین کلمه شعر', 'The longest word of the poem'],
        ['تندترین تحریر', 'The fastest tahrir'],
        [
          'نتی که صدا باهاش شروع می‌کنه و مدام بهش برمی‌گرده',
          'The note with which the voice begins, and to which it keeps coming back',
        ],
        ['ضرب', 'The beat'],
      ],
      answer: 2,
      explain: [
        'نت اصلی زمین این آوازه. بقیه نت‌ها رو از روی همون می‌شنوی.',
        'The home note is the ground of this avaz. You hear all the other notes from there.',
      ],
      because: [
        ['شعر معمولا هنوز شروع نشده.', 'The poem has usually not begun yet.'],
        [
          'درآمد آرومه. توی ۳ نفس اول ماهور تحریر پشت سر هم نیست، فقط چند تا جهش تکی.',
          'A daramad is calm. In the first 3 breaths of Mahur no tahrir runs on, there are only a few single leaps.',
        ],
        NONE,
        ['توی آواز ضربی نیست که بشه شمرد.', 'In avaz there is no beat that could be counted.'],
      ],
    },
  ],
  limits: [
    'این ترتیب نت‌ها مال همین ضبطه. یه خواننده دیگه شاید ماهور رو جور دیگه‌ای باز کنه، ولی اون هم آروم و از پایین. و اسم درآمد همیشه برای یه چیز نیست: گاهی فقط به این چند نفس اول می‌گن، و گاهی، مثل ضبط‌هایی که اینجا می‌شنوی، به همه تیکه اول آواز، با شعرش.',
    'This order of the notes belongs to this recording. Another singer may open Mahur in another way, but calmly and from below as well. And the name daramad does not always stand for one thing: sometimes only these first few breaths are called so, and sometimes, as with the recordings that you hear here, the whole first part of an avaz with its poem.',
  ],
  sources: [
    {
      text: 'During (1994), Darāmad. Encyclopaedia Iranica VII/1',
      url: 'https://iranicaonline.org/articles/daramad',
    },
    {
      text: 'An interview with Mohammad-Reza Shajarian from 2014 and 2015, Tabnak',
      farsi: 'گفت‌وگوی منتشرنشده با محمدرضا شجریان (۱۳۹۳ و ۱۳۹۴)، تابناک',
      url: 'https://www.tabnak.ir/fa/news/1003872/',
    },
    {
      text: 'Nikzat and Caro Repetto (2022), KUG Dastgahi Corpus, the recordings',
      url: 'https://phaidra.kug.ac.at/o:133467',
    },
  ],
  builds: ['avaz-home'],
};
