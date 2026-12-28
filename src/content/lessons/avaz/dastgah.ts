// What a dastgah is: the same singer and the same home note, and still another
// avaz. Every number was measured in the daramads of Mahur and of Shur, both sung
// by Farahnaz Sahebghalam, whose home notes lie a hundredth of a key apart.

import { NONE } from './both';
import type { LessonInFarsi } from '../types';

export const DASTGAH: LessonInFarsi = {
  id: 'avaz-dastgah',
  // ganjoor.net, Hafez, ghazal 123.
  beyt: {
    halves: ['مطرب عشق عجب ساز و نوایی دارد', 'نقـش هر نغمه که زد راه به جایی دارد'],
    en: 'What wondrous music the minstrel of love makes: every tune they have played is a way that leads somewhere.',
    by: ['حافظ', 'Hafez'],
  },
  title: ['دستگاه چیه', 'What dastgah is'],
  short: ['دستگاه', 'Dastgah'],
  gist: [
    'دستگاه دو تا چیزه با هم: نت‌هایی که فاصله‌های خودشون رو دارن، و راهی که صدا بینشون می‌ره.',
    'A dastgah is two things at once: notes that have distances of their own, and the way that the voice takes among them.',
  ],
  opening: [
    'یه خواننده دو تا آواز می‌خونه: ماهور و شور. نت اصلی هر دو درست یکیه، صدا همون صداست، و هیچ سازی هم نیست. ولی چند ثانیه بعد انگار رفتی توی یه اتاق دیگه. نه خواننده عوض شده، نه نت اصلی. پس چی عوض شده؟',
    'One singer sings two avaz: Mahur and Shur. The home note of both is exactly the same, the voice is the same voice, and there is no instrument either. But a few seconds later it is as if you had walked into another room. The singer has not changed, and the home note has not. So what has?',
  ],
  steps: [
    {
      title: ['همون نت اصلی، یه آواز دیگه', 'The same home note, another avaz'],
      text: [
        [
          'توی هر دو تیکه، صدا بالاتر از نت اصلی می‌مونه و بعد به همون نت برمی‌گرده. اول یکی رو گوش کن و یه کم صبر کن. بعد اون یکی رو. دنبال فرقشون بگرد، نه اینکه کدوم بهتره.',
          'In both of these the voice stays above the home note, and then comes back to that same note. Hear one of them first, and wait a little. Then hear the other. Listen for what is different, and not for which is better.',
        ],
      ],
      demo: 'avaz-side',
      hint: [
        'یه خواننده، یه نت اصلی. خط‌چین همون نته.',
        'One singer, one home note. The dashed line is that note.',
      ],
      after: [
        [
          'اگه یه فرقی شنیدی ولی نمی‌تونی بگی چیه، عیبی نداره. گوش همیشه همین‌طوری شروع می‌کنه: اول می‌شنوه، بعد براش اسم پیدا می‌کنه. حالا ببینیم چی شنیدی.',
          'If you heard a difference but cannot say what it is, never mind. The ear always begins like this: first it hears, and then it finds a name for it. Now let us see what it was that you heard.',
        ],
      ],
    },
    {
      title: ['همسایه‌های نت اصلی', 'The neighbours of the home note'],
      guess: {
        prompt: [
          'توی ماهور، اولین نت بالای نت اصلی ۲ کلید پیانو بالاتره. فکر می‌کنی توی شور چند کلید بالاتره؟',
          'In Mahur the first note above the home note lies 2 piano keys higher. How many keys higher do you think it is in Shur?',
        ],
        options: [
          ['۱', '1'],
          ['۳', '3'],
          ['۵', '5'],
        ],
        answer: 0,
      },
      text: [
        [
          'فقط ۱ کلید. یه نت تنها هیچی نمی‌گه. گوش هر نت رو با نت اصلی می‌سنجه: چقدر بالاتره؟ چقدر پایین‌تره؟ پس اگه نت اصلی سر جاش بمونه و فقط همسایه‌هاش یه کم جابه‌جا بشن، هر قدمی که صدا برمی‌داره یه قدم دیگه می‌شه.',
          'Only 1 key. A note alone says nothing. The ear measures every note against the home note: how much higher is it? How much lower? So if the home note stays where it is, and only its neighbours move a little, every step that the voice takes becomes another step.',
        ],
      ],
      demo: 'avaz-notes',
      hint: [
        'نت‌های ماهور و نت‌های شور، روی همون کلیدها. اول نت اصلی رو بزن، بعد نت بالاییش رو. بعد برو سراغ اون یکی دستگاه و دوباره همین.',
        'The notes of Mahur and the notes of Shur, on the same keys. Press the home note first, and then the one above it. Then go to the other dastgah and do the same again.',
      ],
      after: [
        [
          'نت دوم هم فرق داره: توی ماهور ۴ کلید بالاتر از نت اصلیه، توی شور حدود ۳ تا. همین. ۲ تا نت، هر کدوم حدود ۱ کلید پایین‌تر، و دیگه ماهور نیست.',
          'The second note is different too: in Mahur it lies 4 keys above the home note, and in Shur about 3. That is all. Take 2 notes, make each about 1 key lower, and it is no longer Mahur.',
        ],
      ],
    },
    {
      title: ['نقشه شهر، و راه رفتن توش', 'The map of a town, and the walk through it'],
      text: [
        [
          'ولی دستگاه فقط نت‌هاش نیست. به یه شهر فکر کن. نقشه‌ش رو می‌شه توی ۱ دقیقه کشید. کسی که اونجا بزرگ شده یه چیز دیگه هم بلده: از کجا راه بیفته، کجا وایسه، و از کدوم کوچه برگرده خونه. دستگاه هم اون نقشه‌ست، هم این راه رفتن.',
          'But a dastgah is not only its notes. Think of a town. A map of it can be drawn in 1 minute. Somebody who grew up there knows something more: where to set out, where to stop, and by which lane to come home. A dastgah is that map, and this walk as well.',
        ],
        [
          'راه رفتن این دو تا رو شنیدی: ماهور بعد از ۱۳ ثانیه می‌ره بالای نت اصلی، شور تا ثانیه ۳۶ پایین می‌مونه. برای همین اگه نت‌های ماهور رو برداری و هر جور که خواستی پشت سر هم بخونی، هنوز ماهور نخوندی. فقط توی کوچه‌هاش گم شدی.',
          'You have heard how these two walk: Mahur goes above the home note after 13 seconds, and Shur stays low until second 36. That is why, if you take the notes of Mahur and sing them in any order you like, you have not sung Mahur yet. You have only got lost in its lanes.',
        ],
        [
          'استادها این راه‌ها رو به شکل آهنگ‌های کوتاه نگه داشتن. به هر کدوم می‌گن *گوشه*، و درآمد اولین گوشه هر دستگاهه. به همه گوشه‌ها، با ترتیبشون، می‌گن *ردیف*. خواننده ردیف رو از استادش یاد می‌گیره، و بعد با همون راه‌ها آواز خودش رو می‌سازه.',
          'The masters have kept these ways in the form of short tunes. Each of them is called a *gusheh*, and the daramad is the first gusheh of every dastgah. All the gushehs in their order are called the *radif*. A singer learns the radif from a master, and then makes an avaz of their own with those ways.',
        ],
      ],
    },
    {
      title: ['۷ دستگاه و ۵ آواز', '7 dastgahs and 5 avazes'],
      text: [
        [
          'این موسیقی ۷ تا دستگاه داره. کنارشون ۵ تای دیگه هم هست که هر کدوم شاخه یه دستگاهه: ۴ تا شاخه شور، و اصفهان شاخه همایون. به این ۵ تا هم می‌گن *آواز*. پس این کلمه دو تا معنی داره: هم خودِ این‌جور خوندن، هم یکی از این ۵ تا. از جمله می‌فهمی کدومه.',
          'This music has 7 dastgahs. Beside them there are 5 more, each of which is a branch of a dastgah: 4 are branches of Shur, and Esfahan is a branch of Homayun. These 5 are called *avaz* too. So the word has two meanings: this way of singing itself, and one of these 5. The sentence tells you which.',
        ],
      ],
      demo: 'avaz-beginnings',
      hint: [
        'نفس اول هر کدوم. امروز همه رو گوش نکن: ۲ تا رو انتخاب کن و با هم مقایسه‌شون کن. (راست‌پنج‌گاه اینجا نیست، چون ضبطی که ازش داریم با گوشیه.)',
        'The first breath of each. Do not hear them all today: pick 2, and compare them. (Rast-Panjgah is not here, because the recording that we have of it was made on a phone.)',
      ],
      after: [
        [
          'لازم نیست اسم‌ها رو حفظ کنی. بذار یکیشون به دلت بشینه، و چند روز با همون بمون. یکی رو خوب بشناسی بهتر از اینه که ۱۲ تا رو فقط به اسم بلد باشی.',
          'There is no need to learn the names by heart. Let one of them win you over, and stay with it for a few days. To know one of them well is better than to know 12 only by name.',
        ],
      ],
    },
    {
      title: ['ماهور یا شور؟', 'Mahur or Shur?'],
      text: [
        [
          'حالا نوبت گوش‌هاته. ۶ تا جمله می‌شنوی. این‌طوری پیداش کن: آخر جمله رو بگیر، چون نت اصلیه. بعد به قدم آخر گوش کن. اگه قدم *باز* بود، ۲ کلید، ماهوره. اگه *تنگ* بود، ۱ کلید، شوره.',
          'Now it is your ears’ turn. You hear 6 phrases. This is how to find out: take the end of the phrase, for that is the home note. Then listen to the last step. If it was *wide*, 2 keys, it is Mahur. If it was *narrow*, 1 key, it is Shur.',
        ],
      ],
      demo: 'avaz-which',
    },
    {
      title: ['حالا تو', 'Now you'],
      text: [
        [
          'این همون جمله شوره که اول درس شنیدی، ۵ ثانیه. قبل از خوندن، نت اصلی رو زیر لب پیدا کن: همون نتیه که جمله باهاش تموم می‌شه. بعد کل جمله رو بخون.',
          'This is the phrase of Shur that you heard at the beginning of this lesson, 5 seconds. Before you sing, hum the home note: it is the note with which the phrase is over. Then sing the whole phrase.',
        ],
      ],
      demo: 'sing-shur',
      after: [
        [
          'سخت‌ترین جاش نت‌های بین راهه، چون نت شور درست روی هیچ کلید پیانویی نیست. اگه به عددها نگاه کنی، می‌بینی ۱.۲ کلید بالاتره، نه ۱. درس بعدی درباره همینه.',
          'The hardest part of it is the notes on the way, because the note of Shur is not exactly on any piano key. If you look at the numbers, you see that it is 1.2 keys higher, and not 1. The next lesson is about this.',
        ],
      ],
    },
  ],
  chain: [
    ['گوش هر نت رو با نت اصلی می‌سنجه.', 'The ear measures every note against the home note.'],
    [
      'پس اگه همسایه‌های نت اصلی جابه‌جا بشن، همه قدم‌ها عوض می‌شن، حتی اگه نت اصلی همون باشه.',
      'So if the neighbours of the home note move, all the steps change, even if the home note stays the same.',
    ],
    [
      'دستگاه یعنی این فاصله‌ها، و راهی که صدا بینشون می‌ره: از کجا شروع می‌کنه، کجا می‌مونه، چطور برمی‌گرده.',
      'A dastgah is these distances, and the way the voice takes among them: where it begins, where it stays, how it comes back.',
    ],
    [
      'برای شناختنش اول نت اصلی رو پیدا کن، بعد ببین اولین نت بالاش چقدر دوره.',
      'To recognise it, find the home note first, and then see how far away the first note above it is.',
    ],
  ],
  say: {
    prompt: [
      'یکی از دوست‌هات می‌پرسه: «ماهور و شور چه فرقی دارن؟ هر دو که آوازن.» چی بهش می‌گی؟',
      'A friend asks: “What is the difference between Mahur and Shur? They are both avaz, after all.” What do you say?',
    ],
    points: [
      [
        'فاصله نت‌هاشون با نت اصلی فرق داره: قدم اول بالای نت اصلی توی ماهور بازه و توی شور تنگ',
        'Their notes lie at other distances from the home note: the first step above it is wide in Mahur and narrow in Shur',
      ],
      [
        'هر کدوم یه جور راه می‌ره: یکی زود بالا می‌ره و یکی پایین صبر می‌کنه',
        'Each of them walks in its own way: one soon goes up, and the other waits below',
      ],
      [
        'خود نت اصلی مهم نیست کدوم نت باشه. فاصله‌ها مهمن',
        'It does not matter which note the home note is. The distances matter',
      ],
    ],
  },
  questions: [
    {
      prompt: [
        'خواننده‌ای سرما خورده و امروز ماهور رو ۲ کلید پایین‌تر از همیشه می‌خونه، همه‌ش رو. هنوز ماهوره؟',
        'A singer has a cold, and today sings all of a Mahur 2 keys lower than usual. Is it still Mahur?',
      ],
      options: [
        ['نه، نت‌هاش عوض شدن', 'No, its notes have changed'],
        ['نه، حالا شور شده', 'No, now it is Shur'],
        ['آره، فاصله‌ها با نت اصلی همونه', 'Yes, the distances from the home note are the same'],
        ['فقط اگه شعرش همون باشه', 'Only if the poem is the same'],
      ],
      answer: 2,
      explain: [
        'نت اصلی هم ۲ کلید پایین رفته، و گوش همه‌چی رو از روی همون می‌سنجه.',
        'The home note has gone down by 2 keys too, and the ear measures everything from there.',
      ],
      because: [
        [
          'همه با هم پایین رفتن. فاصله‌شون از هم عوض نشده.',
          'They have all gone down together. The distances between them have not changed.',
        ],
        [
          'برای شور فقط همسایه‌ها باید پایین بیان، نه نت اصلی.',
          'For Shur only the neighbours have to come down, and not the home note.',
        ],
        NONE,
        ['یه شعر رو می‌شه توی هر دستگاهی خوند.', 'One poem can be sung in any dastgah.'],
      ],
    },
    {
      prompt: [
        'یه آواز می‌شنوی و می‌خوای بدونی ماهوره یا شور. اول چی کار می‌کنی؟',
        'You hear an avaz and want to know whether it is Mahur or Shur. What do you do first?',
      ],
      options: [
        ['نت اصلی رو پیدا می‌کنم', 'I find the home note'],
        ['بالاترین نت رو پیدا می‌کنم', 'I find the highest note'],
        ['به معنی شعر گوش می‌کنم', 'I listen to what the poem means'],
        ['نفس‌ها رو می‌شمرم', 'I count the breaths'],
      ],
      answer: 0,
      explain: [
        'بدون نت اصلی نمی‌شه گفت یه قدم بازه یا تنگ: از کجا تا کجا؟',
        'Without the home note one cannot say whether a step is wide or narrow: from where to where?',
      ],
      because: [
        NONE,
        [
          'بالاترین نت به‌تنهایی نمی‌گه از چی بالاتره.',
          'The highest note alone does not say what it is higher than.',
        ],
        ['شعر می‌تونه توی هر دو یکی باشه.', 'The poem can be the same in both.'],
        [
          'تعداد نفس‌ها پیش هر خواننده‌ای فرق می‌کنه.',
          'The number of breaths differs from singer to singer.',
        ],
      ],
    },
    {
      prompt: [
        'یکی نت‌های ماهور رو روی کاغذ نوشته و با هر ترتیبی که به ذهنش می‌رسه می‌خونه. چی کم داره؟',
        'Somebody has written down the notes of Mahur, and sings them in whatever order comes to mind. What is missing?',
      ],
      options: [
        ['هیچی، این ماهوره', 'Nothing, that is Mahur'],
        ['یه ساز که باهاش بزنه', 'An instrument to play along'],
        ['یه نت دیگه', 'One more note'],
        [
          'راه ماهور: از کجا شروع کنه، کجا بمونه، چطور برگرده',
          'The way of Mahur: where to begin, where to stay, how to come back',
        ],
      ],
      answer: 3,
      explain: [
        'نقشه رو داره، ولی توی شهر راه نرفته. راه‌ها توی گوشه‌هاست.',
        'They have the map, but have not walked through the town. The ways are in the gushehs.',
      ],
      because: [
        [
          'نت‌هاش هست، ولی هر کسی از کنارش رد بشه نمی‌شناسدش.',
          'Its notes are there, but nobody who passes by would know it.',
        ],
        ['ماهور بدون ساز هم ماهوره.', 'Mahur is Mahur without an instrument too.'],
        ['نت‌ها همه هستن.', 'All of the notes are there.'],
        NONE,
      ],
    },
  ],
  limits: [
    'این عددها مال ۲ تا ضبط از یه خواننده‌ست، و بقیه یه کم جور دیگه می‌خونن. ماهور و شور بیشتر از این ۲ تا نت با هم فرق دارن. و قدم باز و تنگ فقط این دو تا رو از هم جدا می‌کنه: توی چند تا دستگاه دیگه هم قدم اول باز یا تنگه.',
    'These numbers belong to 2 recordings of one singer, and others sing a little differently. Mahur and Shur differ in more than these 2 notes. And the wide and the narrow step only tell these two apart: in some other dastgahs the first step is wide or narrow as well.',
  ],
  sources: [
    {
      text: 'During (1994), Dastgāh. Encyclopaedia Iranica VII/1',
      url: 'https://iranicaonline.org/articles/dastgah',
    },
    {
      text: 'Tsuge (1987), Āvāz. Encyclopaedia Iranica III/1',
      url: 'https://www.iranicaonline.org/articles/avaz/',
    },
    {
      text: 'Nikzat and Caro Repetto (2022), KUG Dastgahi Corpus, the recordings',
      url: 'https://phaidra.kug.ac.at/o:133467',
    },
  ],
  builds: ['avaz-daramad'],
};
