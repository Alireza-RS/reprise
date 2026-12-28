// How tahrir is learned: by its patterns, slowed down, and without pushing.

import { NONE } from './both';
import type { LessonInFarsi } from '../types';

/** The notes of a pattern of tahrir, a figure's width apart. No line ends inside one. */
const pattern = (notes: string) => [...notes].join('\u2007');

export const SINGING_TAHRIR: LessonInFarsi = {
  id: 'tahrir-sung',
  // ganjoor.net, Hafez, ghazal 3.
  beyt: {
    halves: ['غزل گفتی و در سفتی بیا و خوش بخوان حافظ', 'که بر نظـم تو افشاند فلـک عقد ثریا را'],
    en: 'You have made a ghazal, you have strung pearls: come and sing it well, Hafez, for the sky scatters the necklace of the Pleiades over your verse.',
    by: ['حافظ', 'Hafez'],
  },
  title: ['تحریر رو چطور یاد می‌گیرن', 'How tahrir is learned'],
  short: ['خوندن تحریر', 'Singing tahrir'],
  gist: [
    'تحریر الگو داره، و الگو رو می‌شه یاد گرفت: اول آهسته گوش کن، بعد بشمار، بعد بدون زور بخون.',
    'Tahrir has patterns, and a pattern can be learned: listen to it slowly first, then count it, then sing it without pushing.',
  ],
  opening: [
    'یه بچه رو دیدی که داره بند کفش بستن یاد می‌گیره؟ بزرگ‌ترها توی ۲ ثانیه می‌بندن و هیچی معلوم نیست. ولی اگه یکی یواش نشونش بده، می‌بینه فقط ۴ تا حرکته، یکی بعد از اون یکی. تحریر هم وقتی سریع خونده می‌شه مثل جادوئه. حالا یواش ببینیمش.',
    'Have you seen a child learn to tie its shoes? Grown-ups do it in 2 seconds, and nothing can be made out. But if somebody shows it slowly, the child sees that there are only 4 movements, one after the other. Tahrir too is like magic when it is sung quickly. Let us look at it slowly.',
  ],
  steps: [
    {
      title: ['از گوش تندتره، پس آهسته‌ش کن', 'It is faster than the ear, so slow it down'],
      guess: {
        prompt: [
          'یادته بعد از شعر سعدی، یه نفس کامل بدون کلمه بود؟ فکر می‌کنی صدا توی اون ۱۰ ثانیه چند بار پرید؟',
          'Do you remember the whole breath without words after the poem of Saadi? How many times do you think the voice leapt in those 10 seconds?',
        ],
        options: [
          ['۵', '5'],
          ['۱۰', '10'],
          ['۲۰', '20'],
        ],
        answer: 2,
      },
      text: [
        [
          'حدود ۲۰ بار. و احتمالا کمتر شنیدی، چون خیلی تنده.',
          'About 20 times. And you probably heard fewer, because it is very quick.',
        ],
        [
          'پلک زدن حداقل ۱۰۰ میلی‌ثانیه طول می‌کشه. پرش صدا از اون هم کوتاه‌تره: می‌شنوی که یه چیزی شد، ولی نمی‌شنوی چی شد. و چیزی رو که نشنیدی نمی‌تونی بخونی.',
          'The blink of an eye takes at least 100 milliseconds. The leap of a voice is shorter still: you hear that something happened, but you do not hear what. And what you have not heard you cannot sing.',
        ],
        [
          'پس آهسته‌ش کن. اگه ۴ برابر آهسته‌تر بشه، ۴۰ میلی‌ثانیه می‌شه ۱۶۰ میلی‌ثانیه، و این رو می‌شه شنید. صفحه گرامافون رو که آهسته‌تر بچرخونی، صدا پایین هم می‌آد. اینجا نه: جمله کش می‌آد، ولی هر نت سر جای خودش می‌مونه.',
          'So slow it down. Where it is 4 times as slow, 40 milliseconds become 160, and that can be heard. Turn a gramophone record more slowly, and the voice gets lower as well. Not here: the phrase is stretched, but every note stays where it is.',
        ],
      ],
      demo: 'tahrir-slowly',
      hint: [
        'اول همون‌طوری که خونده شده، بعد نصف سرعت، بعد ۴ برابر آهسته‌تر. پرش‌ها رو بشمر.',
        'First as it was sung, then half as fast, then 4 times as slow. Count the leaps.',
      ],
      after: [
        [
          'آهسته که می‌شه، می‌بینی چقدر مرتبه: پایین، پرش، پایین، پرش. چیزی که اول مثل لرزش بود، یه ردیف نت جداست.',
          'Slowed down, you see how orderly it is: down, leap, down, leap. What was like a trembling at first is a row of separate notes.',
        ],
      ],
    },
    {
      title: ['همون‌قدر وقت، ۴۵ تا پرش', 'The same time, and 45 leaps'],
      text: [
        [
          'اون نفس ۲۰ تا پرش داشت. حالا یکی دیگه بشنو که درست همون‌قدر طول می‌کشه، ۱۰.۵ ثانیه، ولی صدا توش ۴۵ بار می‌پره. محمد معتمدی می‌خوندش، توی مخالف سه‌گاه. مجله انگلیسی Songlines بهش گفته «استاد تحریر».',
          'That breath had 20 leaps. Now hear another that takes just as long, 10.5 seconds, but in which the voice leaps 45 times. Mohammad Motamedi sings it, in the Mokhalef of Segah. The English magazine Songlines has called him “a master in tahrir”.',
        ],
      ],
      demo: 'tahrir-two',
      hint: [
        'هر دو یه نفسن. اول همون‌طوری که خونده شدن، بعد ۴ برابر آهسته‌تر. فقط به فاصله پرش‌ها گوش کن.',
        'Both are one breath. First as they were sung, then 4 times as slow. Listen only to how far apart the leaps are.',
      ],
      after: [
        [
          'تندش که می‌شنوی، شاید فقط یه جور برق زدن باشه. آهسته که می‌شه، باز همون دونه‌های تسبیحه: پرش‌ها هر ۰.۱۶ ثانیه می‌آن، یعنی توی هر ثانیه ۶ تا، و فاصله‌هاشون تقریبا یکیه. تحریر تند یه چیز دیگه نیست. همون تحریره، با دونه‌های نزدیک‌تر.',
          'At full speed it may be no more than a shimmer. Slowed down, it is the beads of the tasbih again: the leaps come every 0.16 seconds, which makes 6 in every second, and the distances between them are nearly the same. Quick tahrir is nothing else. It is the same tahrir, with its beads closer together.',
        ],
      ],
    },
    {
      title: ['تحریر هم الگو داره', 'Tahrir has its patterns'],
      text: [
        [
          'شجریان تحریرها رو با شماره توضیح می‌ده. پایین‌ترین نت رو ۱ می‌گیره، بعدی رو ۲ و بعدی رو ۳. تحریرها از ۲ تا ۸ نت دارن، و خیلی‌هاشون اسم هم دارن: بلبلی، چکشی، زیر و رو، رفت و برگشت.',
          'Shajarian explains the kinds of tahrir with numbers. He calls the lowest note 1, the next one 2 and the next 3. They have from 2 to 8 notes, and many of them have names: the nightingale’s, the hammer’s, under and over, there and back.',
        ],
        [
          `چکشی رو با انگشت روی میز بزن: ${pattern('۱۱۲')}، ${pattern('۱۱۲')}. حالا رفت و برگشت: ${pattern('۱۲۳۲')}، ${pattern('۱۲۳۲')}. و این یکی که از معروف‌ترین‌هاست: ${pattern('۱۲۳۲۲')}. هنوز نخون، فقط بشمار. وقتی گوش‌هات الگو رو بشناسن، توی آوازهایی پیداش می‌کنن که سال‌هاست می‌شنوی.`,
          `Tap the hammer’s on the table with a finger: ${pattern('112')}, ${pattern('112')}. Now there and back: ${pattern('1232')}, ${pattern('1232')}. And this one, which is among the best known: ${pattern('12322')}. Do not sing yet, only count. Once your ear knows a pattern, it will find it in avaz that you have been hearing for years.`,
        ],
        [
          'چند تا الگو پشت سر هم یه جمله می‌سازن، یه جمله بدون کلمه. ولی این هم اندازه داره: شجریان می‌گه اگه یه الگو بیشتر از ۳ بار تکرار بشه، شنونده خسته می‌شه.',
          'A few patterns in a row make a phrase, a phrase without words. But there is a measure to this too: if a pattern comes more than 3 times, says Shajarian, the listener gets tired.',
        ],
      ],
    },
    {
      title: ['جایی که صدات خودش می‌پره', 'The place where your voice leaps by itself'],
      text: [
        [
          'راحت بشین. نفس خیلی عمیق لازم نیست: شجریان می‌گه اگه سه‌چهارم ریه پر بشه کافیه، و هر چی کمتر فوت کنی بهتره. دهنت رو زیاد باز نکن، اندازه یه انگشت. و زور نزن: وقتی زور می‌زنی، تارهای صوتی کلفت می‌مونن و صدا نمی‌پره.',
          'Sit comfortably. You need no very deep breath: lungs that are three quarters full are enough, says Shajarian, and the less you blow the better. Do not open your mouth wide, a finger’s width will do. And do not push: when you push, the vocal folds stay thick, and the voice does not leap.',
        ],
        [
          'اول جایی رو پیدا کن که صدات خودش از پُر به نازک می‌ره: روی «آ» از پایین شروع کن و آروم بالا برو، تا جایی که صدا یه‌دفعه عوض بشه. نزدیک همون‌جا یه نت رو نگه دار و بذار صدا دو بار بپره. بعد استراحت کن. دو تا پرش راحت از بیست تا پرش زورکی بهتره.',
          'First find the place where your voice goes from full to thin by itself: begin low on “ah” and go up gently, until the voice suddenly changes. Near that place hold one note, and let the voice leap twice. Then rest. Two easy leaps are better than twenty forced ones.',
        ],
      ],
    },
    {
      title: ['حالا تو، و کی بس کنی', 'Now you, and when to stop'],
      text: [
        [
          'یکی از کوتاه‌ترین تحریرهای این آوازها: ۳ تا پرش، و بعد نت اصلی. اول چند بار آهسته گوش کن. بعد فقط نت‌های پایین رو بخون، بدون پرش. وقتی اون‌ها سر جاشون بودن، بذار صدا بینشون بپره.',
          'One of the shortest tahrirs in these avaz: 3 leaps, and then the home note. Listen to it slowly a few times first. Then sing only the low notes, without the leaps. Once those are in their place, let the voice leap between them.',
        ],
      ],
      demo: 'sing-leaps',
      after: [
        [
          'اینجا فقط شمرده می‌شه که صدای خواننده چند بار پریده و صدای تو چند بار. درست بود یا غلط، این رو فقط گوش استاد می‌فهمه. کسی که خودش بلده و صدای تو رو می‌شنوه، توی یه ساعت بیشتر از هر صفحه‌ای بهت یاد می‌ده.',
          'The app only counts how often the singer’s voice leapt, and how often yours did. It does not say whether that was right or wrong, because only the ear of a master can tell. Somebody who can do it, and hears you do it, will teach you more in an hour than any page.',
        ],
        [
          'اگه گلوت سوخت یا خراشید، برای امروز بسه.',
          'If your throat burns or scratches, that is enough for today.',
        ],
      ],
    },
  ],
  chain: [
    [
      'پرش صدا از پلک زدن هم کوتاه‌تره. برای همین اول باید آهسته بشنویش.',
      'A leap is shorter than a blink. That is why you have to hear it slowly first.',
    ],
    [
      'آهسته که بشه، می‌بینی الگو داره: چند تا نت که هی تکرار می‌شن.',
      'Slowed down, it shows its pattern: a few notes that come again and again.',
    ],
    [
      'اول نت‌های پایین الگو رو بخون. پرش بعدا بینشون می‌آد.',
      'Sing the low notes of the pattern first. The leaps come between them later.',
    ],
    ['زور نزن. اگه سوخت، بس کن.', 'Do not push. If it burns, stop.'],
  ],
  say: {
    prompt: [
      'یکی از دوست‌هات می‌گه: «یه ساعته دارم زور می‌زنم که صدام بپره. گلوم می‌سوزه و هیچی نشد.» چی بهش می‌گی؟',
      'A friend says: “I have been pushing for an hour to make my voice leap. My throat burns, and nothing came of it.” What do you say?',
    ],
    points: [
      [
        'برای امروز بسه: گلویی که می‌سوزه باید استراحت کنه',
        'That is enough for today: a throat that burns needs rest',
      ],
      [
        'زور زدن تارهای صوتی رو کلفت نگه می‌داره، و پرش یعنی یه لحظه نازک شدنشون',
        'Pushing keeps the vocal folds thick, and a leap means that they become thin for an instant',
      ],
      [
        'دفعه بعد اول آهسته گوش کن و فقط نت‌های پایین رو بخون',
        'Next time listen to it slowly first, and sing only the low notes',
      ],
    ],
  },
  questions: [
    {
      prompt: [
        `توی الگوی ${pattern('۱۲۳۲۲')}، چی دو تا نت آخر رو از هم جدا می‌کنه؟`,
        `In the pattern ${pattern('12322')}, what keeps the last two notes apart?`,
      ],
      options: [
        ['یه نفس تازه', 'A fresh breath'],
        ['پرش صدا بینشون', 'The leap of the voice between them'],
        ['یه کلمه از شعر', 'A word of the poem'],
        ['هیچی، یه نت شنیده می‌شن', 'Nothing, they are heard as one note'],
      ],
      answer: 1,
      explain: [
        'روی «آ» حرفی نیست که جداشون کنه. صدا می‌پره و روی همون نت برمی‌گرده، پس دو تا نت می‌شنوی.',
        'On “ah” there is no letter to keep them apart. The voice leaps and comes back to the same note, so you hear two.',
      ],
      because: [
        ['هر ۵ نت با یه نفس خونده می‌شن.', 'All 5 notes are sung on one breath.'],
        NONE,
        ['کلمه‌ها قبل از تحریر تموم شده بود.', 'The words were over before tahrir began.'],
        ['بدون پرش همین می‌شد: یه نت طولانی.', 'Without the leap it would be so: one long note.'],
      ],
    },
    {
      prompt: [
        'نت بالای یه پرش ۴۰ میلی‌ثانیه طول می‌کشه. اگه ۴ برابر آهسته‌ترش کنی، چقدر طول می‌کشه؟',
        'The high note of a leap lasts 40 milliseconds. How long does it last when it is 4 times as slow?',
      ],
      options: [
        ['۱۰ میلی‌ثانیه', '10 milliseconds'],
        ['۴۰ میلی‌ثانیه', '40 milliseconds'],
        ['۸۰ میلی‌ثانیه', '80 milliseconds'],
        ['۱۶۰ میلی‌ثانیه', '160 milliseconds'],
      ],
      answer: 3,
      explain: [
        '۴ برابر آهسته‌تر یعنی ۴ برابر طولانی‌تر.',
        '4 times as slow means 4 times as long.',
      ],
      because: [
        ['آهسته‌تر یعنی طولانی‌تر، نه کوتاه‌تر.', 'Slower means longer, and not shorter.'],
        [
          'بالا یا پایین بودن نت عوض نمی‌شه، ولی زمانش عوض می‌شه.',
          'How high the note is does not change, but how long it lasts does.',
        ],
        ['این می‌شه ۲ برابر آهسته‌تر.', 'That would be 2 times as slow.'],
        NONE,
      ],
    },
    {
      prompt: [
        'می‌خوای صدات بپره، ولی هر چی زور می‌زنی پایین می‌مونه. حالا چی کار می‌کنی؟',
        'You want your voice to leap, but however hard you push, it stays down. What do you try now?',
      ],
      options: [
        ['بیشتر زور می‌زنم', 'To push harder still'],
        ['اول یه نفس خیلی عمیق می‌گیرم', 'To take a very deep breath first'],
        [
          'آروم‌تر می‌خونم، نزدیک جایی که صدام خودش عوض می‌شه',
          'To sing more softly, near the place where my voice changes by itself',
        ],
        ['دهنم رو می‌بندم', 'To shut my mouth'],
      ],
      answer: 2,
      explain: [
        'زور زدن تارهای صوتی رو کلفت نگه می‌داره، ولی برای پرش باید نازک بشن.',
        'Pushing keeps the vocal folds thick, and for a leap they have to become thin.',
      ],
      because: [
        [
          'با زور بیشتر، تارها باز هم کلفت می‌مونن.',
          'With more of it, the folds stay thick all the more.',
        ],
        ['هوای بیشتر یعنی فشار بیشتر روی تارها.', 'More air means more pressure on the folds.'],
        NONE,
        [
          'این اتفاق توی گلو می‌افته. دهن توش نقشی نداره.',
          'This happens in the throat. The mouth has no part in it.',
        ],
      ],
    },
  ],
  limits: [
    'شماره‌ها و اسم‌ها از خود شجریانه، و همه این اسم‌ها رو به کار نمی‌برن. و هر گلویی یه جور دیگه‌ست: یکی توی چند هفته می‌پره و یکی خیلی دیرتر.',
    'The numbers and the names are Shajarian’s, and not everybody uses them. And every throat is different: with one person it leaps after a few weeks, and with another much later.',
  ],
  sources: [
    {
      text: 'Mohammad-Reza Shajarian (2000), The vocal techniques of the music of Iran. Honar, no. 45',
      farsi: 'محمدرضا شجریان (۱۳۷۹)، تکنیک‌های آوازی موسیقی ایران. فصلنامه هنر، شماره ۴۵',
      url: 'https://www.khabaronline.ir/news/1816945/',
    },
    {
      text: 'Schiffman (2001), Sensation and Perception: the blink of an eye, 0.1 to 0.4 seconds, as given by BioNumbers',
      url: 'https://bionumbers.hms.harvard.edu/bionumber.aspx?id=100706',
    },
    {
      text: 'Castellengo, During and Henrich Bernardoni (2020), Electroglottographic assessment of tahrir, a Persian vocal technique. International Conference on Voice Physiology and Biomechanics',
      url: 'https://icvpb2020.sciencesconf.org/301552/ICVBP2020_tahrir_castellengo_final_EN_Dec.pdf',
    },
    {
      text: 'Songlines, review of Intizar: “Motamedi is a master in tahrir”',
      url: 'https://www.songlines.co.uk/review/intizar',
    },
    {
      text: 'Mohammad Motamedi, Monajat, the recordings',
      farsi: 'محمد معتمدی، آلبوم مناجات',
      url: 'https://mohammadmotamedi.com',
    },
  ],
  builds: ['tahrir'],
};
