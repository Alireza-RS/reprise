// Where the order of avaz comes from: from the short and the long syllables of
// the poem. How long each is sung was measured in the daramad of Mahur, sung by
// Farahnaz Sahebghalam, and in nine others of hers with a poem in them, 412
// syllables in all.

import { NONE } from './both';
import type { LessonInFarsi } from '../types';

export const POEM: LessonInFarsi = {
  id: 'avaz-poem',
  // ganjoor.net, Saadi, ghazal 86. It is the line that is sung in the daramad of Mahur.
  beyt: {
    halves: ['بخت جوان دارد آن که با تو قرین است', 'پیر نگردد که در بهشت بـرین است'],
    en: 'Whoever is close to you has a fortune that is young, and does not grow old: they are in the highest paradise.',
    by: ['سعدی', 'Saadi'],
  },
  title: ['ضرب آواز توی شعره', 'The beat of avaz is in the poem'],
  short: ['شعر', 'The poem'],
  gist: [
    'شعر هجاهای کوتاه و بلند داره. خواننده از کوتاه‌ها زود رد می‌شه و روی بلندها می‌مونه. نظم آواز از همین می‌آد.',
    'A poem has short and long syllables. The singer passes quickly over the short ones and stays on the long ones. That is where the order of avaz comes from.',
  ],
  opening: [
    'گفتیم آواز ضرب نداره. پس خواننده می‌تونه هر جا که دلش خواست بمونه؟ امتحان کن. بگو «بختِ جوان» و «تِ» رو بکش: «بختِ‌ِ‌ِ‌ِ جوان». خنده‌داره. حالا «وان» رو بکش: «بختِ جواااان». قشنگه. هیچ قانونی بهت نگفته بود، ولی خودت فهمیدی. از کجا؟',
    'We said that avaz has no beat. So can a singer stay wherever they like? Try it. Say “bakht-e javan”, young fortune, and draw out the “te”: “bakhteeee javan”. It is laughable. Now draw out the “van”: “bakht-e javaaaan”. It is beautiful. Nobody had told you a rule, but you knew. How?',
  ],
  steps: [
    {
      title: ['اول معنی', 'First the meaning'],
      text: [
        [
          'این بیت سعدی همونیه که توی درآمد ماهور خونده می‌شه. *قرین* یعنی همنشین، کسی که کنارته. *بهشت برین* یعنی بالاترین بهشت. پس می‌گه: هر کی کنار توئه، بختش جوونه. پیر نمی‌شه، چون انگار همین حالا توی بهشته.',
          'This line of Saadi is the one that is sung in the daramad of Mahur. *Qarin* is somebody who is by your side. *Behesht-e barin* is the highest paradise. So it says: whoever is by your side has a young fortune. They do not grow old, for it is as if they were in paradise already.',
        ],
      ],
      demo: 'avaz-line',
      hint: [
        'کلمه‌ای که خونده می‌شه پررنگه. ببین خواننده روی کدوم‌ها می‌مونه.',
        'The word that is being sung is dark. See on which ones the singer stays.',
      ],
      after: [
        [
          'بیت رو توی چند ثانیه می‌شه گفت. اینجا ۲۷ ثانیه طول می‌کشه، و باز هم کلمه‌ها گم نمی‌شن. معلومه که یه نظمی توش هست.',
          'The line can be said in a few seconds. Here it takes 27 seconds, and still the words do not get lost. So there must be some order in it.',
        ],
      ],
    },
    {
      title: ['کوتاه و بلند', 'Short and long'],
      guess: {
        prompt: [
          'این بیت دو تا مصرع داره، با کلمه‌های کاملا مختلف. کوتاه و بلند بودن هجاهاشون چقدر شبیه همه؟',
          'This line has two halves, with entirely different words. How much alike are they in what is short and what is long?',
        ],
        options: [
          ['هیچی', 'Not at all'],
          ['فقط آخرشون', 'Only at the end'],
          ['درست مثل همن', 'They are exactly alike'],
        ],
        answer: 2,
        inOrder: true,
      },
      text: [
        [
          'یادته توی مدرسه کلمه‌ها رو بخش می‌کردیم و با هر بخش دست می‌زدیم؟ جَ ـ وان. به هر بخش می‌گن *هجا*. «جَ» کوتاهه: یه حرف، با یه صدای کوتاه. «وان» بلنده.',
          'In Iranian schools children take words apart, and clap for each part: ja, van. Each part is a *syllable*. “Ja” is short: one letter, with a short vowel. “Van” is long.',
        ],
        [
          'هجا وقتی بلنده که صداش کشیده باشه، مثل «دا» و «ری»، یا یه حرف دیگه هم تهش باشه، مثل «بَخ» و «گَر». بقیه کوتاهن: تِ، جَ، رَ، کِ.',
          'A syllable is long when its vowel is long, as in “da” and “ri”, or when there is one more letter at its end, as in “bakh” and “gar”. The others are short: te, ja, ra, ke.',
        ],
      ],
      demo: 'avaz-metre',
      hint: [
        'نقطه یعنی کوتاه، خط یعنی بلند. بالا مصرع اوله و پایین مصرع دوم. با انگشت بزن: خط رو یه کم نگه دار، از نقطه زود رد شو.',
        'A dot is short, a line is long. The first half stands above, and the second below. Tap it with a finger: hold on a line for a moment, and pass quickly over a dot.',
      ],
      after: [
        [
          'کلمه‌ها فرق می‌کنن، ولی زیرشون یه الگو هست، و همه بیت‌های این غزل همین الگو رو دارن. به این می‌گن *وزن* شعر. (توی مصرع دوم، «پیر» جای یه بلند و یه کوتاه رو با هم می‌گیره.)',
          'The words are different, but there is one pattern under them, and all the lines of this ghazal have it. This is called the *metre* of the poem. (In the second half, “pir” takes the place of a long one and a short one together.)',
        ],
      ],
    },
    {
      title: ['خواننده کجا می‌مونه', 'Where the singer stays'],
      guess: {
        prompt: [
          'بلندترین هجای این بیت چند ثانیه خونده می‌شه؟',
          'For how many seconds is the longest syllable of this line sung?',
        ],
        options: [
          ['۰.۵', '0.5'],
          ['۱.۵', '1.5'],
          ['۳.۶', '3.6'],
        ],
        answer: 2,
      },
      text: [
        [
          'حالا همون هجاها، ولی این بار هر خط به اندازه‌ایه که خواننده روش مونده. دنبال کوتاه‌ها بگرد.',
          'Now the same syllables, but this time every bar is as long as the singer stays on it. Look for the short ones.',
        ],
      ],
      demo: 'avaz-syllables',
      hint: [
        'عددها ثانیه هستن. گوش کن و با انگشت دنبالش برو.',
        'The numbers are seconds. Listen, and follow it with a finger.',
      ],
      after: [
        [
          'کوتاه‌ها کوتاه می‌مونن: ۰.۲ یا ۰.۳ ثانیه، همون‌قدر که توی حرف زدن. فقط یه کوتاه بلند شده، «کِ»، چون نفس همون‌جا تموم می‌شه. بلندها هر قدر که خواننده بخواد طول می‌کشن: از ۰.۲ تا ۳.۶ ثانیه.',
          'The short ones stay short: 0.2 or 0.3 seconds, about as in talking. Only one short one has grown long, “ke”, because the breath ends there. The long ones last for as long as the singer likes: from 0.2 to 3.6 seconds.',
        ],
        [
          'پس نظم آواز اینه: شعر می‌گه *کجا* می‌شه موند، و خواننده تصمیم می‌گیره *چقدر*. برای همین کشیدن «تِ» خنده‌دار بود.',
          'So this is the order of avaz: the poem says *where* one can stay, and the singer decides for *how long*. That is why it was laughable to draw out the “te”.',
        ],
      ],
    },
    {
      title: ['مثل خط نستعلیق', 'Like Nastaliq'],
      text: [
        [
          'به بیت بالای همین صفحه نگاه کن. بعضی حرف‌ها کشیده‌ن و بقیه جمع و کوتاه. خوشنویس هر حرفی رو نمی‌کشه، و همه رو با هم هم نمی‌کشه.',
          'Look at a line written in Nastaliq, such as the one at the top of this page. Some letters are drawn out long, and the others are short and close together. A calligrapher does not draw out just any letter, nor all of them at once.',
        ],
        [
          'شجریان خودش خوشنویس بود، و می‌گفت آواز هم همینه: توی نستعلیق، توی یه مصرع بیشتر از ۲ تا کشیده نباید باشه، وگرنه خط به هم می‌ریزه. توی آواز هم اگه می‌خوای معنی شعر برسه، توی یه مصرع بیشتر از ۲ بار نکش.',
          'Shajarian was a calligrapher himself, and said that avaz is the same: in Nastaliq there should be no more than 2 long strokes in half a line, or the writing falls apart. And in avaz, if the meaning of the poem is to arrive, do not draw out more than 2 syllables in half a line.',
        ],
        [
          'حالا برگرد و بشمار. توی مصرع اول، ۲ تا هجا بیشتر از ۱ ثانیه کشیده شده: «دا» و «ری». توی مصرع دوم ۴ تا. کلمه‌های کدوم مصرع زودتر بهت رسید؟ جواب درست و غلط نداره. این دیگه سلیقه‌ست، و تو هم داری سلیقه خودت رو پیدا می‌کنی.',
          'Now go back and count. In the first half 2 syllables are drawn out for more than 1 second: “da” and “ri”. In the second half there are 4. Which half reached you sooner with its words? There is no right or wrong answer. This is a matter of taste, and you are finding your own.',
        ],
      ],
    },
    {
      title: ['اول بگو، بعد بخون', 'Say it first, then sing it'],
      text: [
        [
          'هنوز نخون. ۳ بار فقط بگو: «بختِ جوان دارد آن که». با معنی بگو، انگار داری به یکی می‌گی. بعد بگو و روی «وان» و «دا» بمون. حالا داری آواز می‌خونی، فقط هنوز نت نداره.',
          'Do not sing yet. Just say it, 3 times: “bakht-e javan darad an ke”. Say it and mean it, as if you were telling somebody. Then say it and stay on “van” and “da”. Now you are singing avaz, it only has no notes yet.',
        ],
        [
          'بعد نت‌ها رو از خواننده بگیر. همین یه تیکه، ۴ ثانیه‌ست. کلمه‌ها رو بخون، نه «آ».',
          'Then take the notes from the singer. It is only this one piece, 4 seconds. Sing the words, and not “ah”.',
        ],
      ],
      demo: 'sing-line',
      after: [
        [
          'از این به بعد هر شعری رو که خواستی بخونی، همین کار رو بکن: بفهم، بگو، بعد بخون. نصف آواز قبل از اولین نت انجام شده.',
          'From now on do the same with every poem that you want to sing: understand it, say it, and then sing it. Half of the avaz is done before the first note.',
        ],
      ],
    },
  ],
  chain: [
    [
      'هر هجای شعر یا کوتاهه یا بلند، و ترتیبشون وزن شعره.',
      'Every syllable of a poem is either short or long, and their order is its metre.',
    ],
    [
      'خواننده از کوتاه‌ها زود رد می‌شه و فقط روی بلندها، یا آخر نفس، می‌مونه.',
      'The singer passes quickly over the short ones, and stays only on the long ones, or at the end of a breath.',
    ],
    [
      'شعر می‌گه کجا می‌شه موند. خواننده تصمیم می‌گیره چقدر.',
      'The poem says where one can stay. The singer decides for how long.',
    ],
    [
      'اگه همه‌چی کشیده بشه، معنی گم می‌شه. پس کم بکش، و جایی که می‌ارزه.',
      'If everything is drawn out, the meaning gets lost. So draw out little, and where it is worth it.',
    ],
    ['اول معنی، بعد گفتن، بعد خوندن.', 'First the meaning, then saying it, then singing it.'],
  ],
  say: {
    prompt: [
      'یکی از دوست‌هات می‌پرسه: «خواننده از کجا می‌دونه روی کدوم کلمه بمونه؟» چی بهش می‌گی؟',
      'A friend asks: “How does the singer know on which word to stay?” What do you say?',
    ],
    points: [
      [
        'شعر هجاهای کوتاه و بلند داره، و توی هر مصرع با همون ترتیب می‌آن',
        'A poem has short and long syllables, and they come in the same order in every half of a line',
      ],
      [
        'روی کوتاه نمی‌شه موند، مگر آخر نفس. روی بلند هر قدر بخوای می‌شه',
        'One cannot stay on a short one, except at the end of a breath. On a long one, for as long as one likes',
      ],
      [
        'خواننده انتخاب می‌کنه روی کدوم بلندها بمونه، و زیاده‌روی معنی رو گم می‌کنه',
        'The singer chooses the long ones to stay on, and with too many the meaning gets lost',
      ],
    ],
  },
  questions: [
    {
      prompt: [
        'می‌خوای «نگردد» رو توی آواز بخونی: نَ ـ گَر ـ دَد. روی «نَ» چقدر می‌مونی؟',
        'You want to sing “nagardad” in an avaz: na, gar, dad. How long do you stay on “na”?',
      ],
      options: [
        ['زود رد می‌شم، چون کوتاهه', 'I pass quickly, because it is short'],
        [
          'تا جایی که نفس دارم، چون اول کلمه‌ست',
          'As long as I have breath, because it begins the word',
        ],
        ['به اندازه «گَر» و «دَد»', 'As long as on “gar” and “dad”'],
        ['اصلا نمی‌خونمش', 'I do not sing it at all'],
      ],
      answer: 0,
      explain: [
        'توی این ضبط هم «نَ» فقط ۰.۲ ثانیه‌ست، و بعدش «دَد» ۳.۶ ثانیه.',
        'In this recording too “na” takes only 0.2 seconds, and then “dad” 3.6 seconds.',
      ],
      because: [
        NONE,
        [
          'جای هجا توی کلمه مهم نیست. کوتاه یا بلند بودنش مهمه.',
          'Where a syllable stands in the word does not matter. Whether it is short or long does.',
        ],
        [
          'اون دو تا بلندن: یه حرف دیگه هم تهشون هست.',
          'Those two are long: there is one more letter at their end.',
        ],
        ['اون‌وقت کلمه عوض می‌شه.', 'Then it would be another word.'],
      ],
    },
    {
      prompt: ['کدوم هجا بلنده؟', 'Which of these syllables is long?'],
      options: [
        ['تِ', 'te'],
        ['قَ', 'qa'],
        ['کِ', 'ke'],
        ['هِش', 'hesh'],
      ],
      answer: 3,
      explain: [
        'صداش کوتاهه، ولی یه حرف دیگه تهش هست: هِـ ـش. این بلندش می‌کنه.',
        'Its vowel is short, but there is one more letter at its end: he, sh. That makes it long.',
      ],
      because: [
        ['یه حرف، با یه صدای کوتاه.', 'One letter, with a short vowel.'],
        ['یه حرف، با یه صدای کوتاه.', 'One letter, with a short vowel.'],
        [
          'توی این آواز ۰.۹ ثانیه خونده شد، ولی فقط چون آخر نفس بود.',
          'In this avaz it was sung for 0.9 seconds, but only because the breath ended there.',
        ],
        NONE,
      ],
    },
    {
      prompt: [
        'دو تا خواننده همین بیت رو می‌خونن. کجاش پیش هر دو یکیه؟',
        'Two singers sing this same line. What is the same with both?',
      ],
      options: [
        [
          'اینکه هر هجای بلند چند ثانیه طول می‌کشه',
          'For how many seconds each long syllable lasts',
        ],
        ['نت‌هایی که می‌خونن', 'The notes that they sing'],
        ['اینکه روی کدوم هجاها نمی‌شه موند', 'On which syllables one cannot stay'],
        ['جای نفس گرفتن', 'Where they take a breath'],
      ],
      answer: 2,
      explain: [
        'وزن مال شعره، و پیش هر خواننده‌ای همونه. بقیه‌ش مال خواننده‌ست.',
        'The metre belongs to the poem, and is the same with every singer. The rest belongs to the singer.',
      ],
      because: [
        [
          'این درست همون چیزیه که خواننده خودش انتخاب می‌کنه.',
          'That is the very thing that singers choose for themselves.',
        ],
        ['یه بیت رو می‌شه توی هر دستگاهی خوند.', 'One line can be sung in any dastgah.'],
        NONE,
        [
          'یکی مصرع رو با ۱ نفس می‌خونه و یکی با ۲ تا.',
          'One sings half a line on 1 breath, and another on 2.',
        ],
      ],
    },
  ],
  limits: [
    'عددها رو ما خودمون از روی ضبط درآوردیم، با برنامه‌ای که کلمه‌ها رو توی صدا پیدا می‌کنه: هر کدوم ممکنه ۰.۱ ثانیه این‌ور یا اون‌ور باشه. توی ۱۰ تا از آوازهای همین خواننده ۴۱۲ هجا رو اندازه گرفتیم: از هر ۱۰ تا کوتاه وسط نفس، ۹ تا کمتر از ۰.۴ ثانیه بود. پس همیشه نه، ولی تقریبا همیشه. و شاعرها گاهی توی وزن دست می‌برن، مثلا دو تا کوتاه رو یه بلند می‌کنن.',
    'We took the numbers out of the recording ourselves, with a program that finds the words in the sound: each of them may be off by 0.1 of a second. In 10 avaz of the same singer we measured 412 syllables: of every 10 short ones in the middle of a breath, 9 took less than 0.4 seconds. So not always, but nearly always. And poets sometimes change the metre a little, for instance by putting one long syllable in place of two short ones.',
  ],
  sources: [
    {
      text: 'Tsuge (1987), Āvāz. Encyclopaedia Iranica III/1',
      url: 'https://www.iranicaonline.org/articles/avaz/',
    },
    {
      text: 'An interview with Mohammad-Reza Shajarian from 2014 and 2015, Tabnak',
      farsi: 'گفت‌وگوی منتشرنشده با محمدرضا شجریان (۱۳۹۳ و ۱۳۹۴)، تابناک',
      url: 'https://www.tabnak.ir/fa/news/1003872/',
    },
    {
      text: 'The poem at Ganjoor: Saadi, ghazal 86',
      farsi: 'شعر در گنجور: سعدی، غزل ۸۶',
      url: 'https://ganjoor.net/saadi/divan/ghazals/sh86',
    },
    {
      text: 'Nikzat and Caro Repetto (2022), KUG Dastgahi Corpus, the recordings',
      url: 'https://phaidra.kug.ac.at/o:133467',
    },
  ],
  builds: ['avaz-daramad'],
};
