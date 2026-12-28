// All of it together: an avaz with somebody beside you, the breath of the first
// lesson once more, and then a map without a word on it. What is said of the
// recordings was measured in them.

import { NONE } from './both';
import type { LessonInFarsi } from '../types';

export const WHOLE: LessonInFarsi = {
  id: 'avaz-whole',
  // ganjoor.net, Hafez, ghazal 310.
  beyt: {
    halves: ['ماجرای من و معشوق مرا پایان نیست', 'هر چه آغـاز ندارد نپذیرد انجـام'],
    en: 'The story of me and my beloved has no end. What has no beginning accepts no close.',
    by: ['حافظ', 'Hafez'],
  },
  title: ['از اول تا آخر', 'From beginning to end'],
  short: ['از اول تا آخر', 'All of it'],
  gist: [
    'همه چیزهایی که یاد گرفتی، با هم، توی یه آواز کامل. بعدش خودت، بدون کمک.',
    'All that you have learned, together, in one whole avaz. And then you, without help.',
  ],
  opening: [
    'یادته توی درس اول یه نفس شنیدی، و گفتیم شاید فقط یه موج بود که اومد و رفت؟ توی اون صدا هیچی عوض نشده. اونی که عوض شده، تویی. بیا ببینیم چقدر.',
    'Do you remember hearing one breath in the first lesson, and how we said that perhaps it was only a wave that came and went? Nothing in that voice has changed. The one who has changed is you. Let us see how much.',
  ],
  steps: [
    {
      title: ['یه آواز کامل، با یه نفر کنارت', 'A whole avaz, with somebody beside you'],
      guess: {
        prompt: [
          'این ماهور ۲ دقیقه‌ست. فکر می‌کنی توی چقدر از این ۲ دقیقه شعر خونده می‌شه؟',
          'This Mahur takes 2 minutes. For how much of these 2 minutes do you think a poem is sung?',
        ],
        options: [
          ['چند ثانیه', 'A few seconds'],
          ['حدود نصفش', 'About half of it'],
          ['همه‌ش', 'All of it'],
        ],
        answer: 1,
        inOrder: true,
      },
      text: [
        [
          'حدود نصفش. بقیه‌ش هم آوازه، فقط بدون کلمه: قبل از شعر درآمده، و بعد از شعر فرود.',
          'About half of it. The rest is avaz too, only without words: before the poem there is the daramad, and after it the way back.',
        ],
        [
          'با کسی که فوتبال بلده بازی دیدی؟ وسط بازی یواش می‌گه «حالا رو نگاه کن». بازی همون بازیه، ولی تو بیشتر می‌بینی. این هم همون‌طوره: ۲ دقیقه ماهور، و زیرش نوشته که الان داره چی می‌شه.',
          'Have you ever watched football with somebody who knows the game? In the middle of it they whisper: “Now watch this.” The match is the same match, but you see more of it. This is just like that: 2 minutes of Mahur, and below it stands what is happening at this moment.',
        ],
        [
          'بار اول با نوشته‌ها گوش کن. بار دوم بدون نگاه کردن.',
          'The first time listen with the words. The second time without looking.',
        ],
      ],
      demo: 'avaz-guide',
      hint: ['روی هر ساعت بزن تا از همون‌جا بشنوی.', 'Press a time to hear it from there.'],
    },
    {
      title: ['همون یه نفس', 'That one breath'],
      text: [
        [
          'و این همون نفس درس اوله، ۱۰.۵ ثانیه. اول بدون نگاه کردن گوش کن و بشمر چند تا چیزش رو می‌شناسی. بعد با نوشته‌ها.',
          'And this is the breath of the first lesson, 10.5 seconds. Listen without looking first, and count how many things in it you know. Then with the words.',
        ],
      ],
      demo: 'avaz-again',
      after: [
        [
          'روز اول یه موج بود. حالا یه راهه با ۷ تا جا: نت اصلی، بالا رفتن، تحریر، اوج، فرود، نتی که پیانو نداره، و رسیدن. همه‌ش توی ۱ نفس.',
          'On the first day it was a wave. Now it is a way with 7 places: the home note, the climb, tahrir, the peak, the way back, the note that no piano has, and the arrival. All of it in 1 breath.',
        ],
      ],
    },
    {
      title: ['حالا بدون کمک', 'Now without help'],
      text: [
        [
          'این نقشه شوره. قبل از گوش کردن، فقط از روی شکل این ۳ تا رو پیدا کن: اوج، فرود، و تحریر. (تحریر جاییه که خط تند و پشت سر هم بالا و پایین می‌پره.) انگشتت رو بذار روشون، و بعد گوش کن.',
          'This is the map of Shur. Before you listen, find these 3 from the drawing alone: the peak, the way back, and tahrir. (Tahrir is where the line leaps up and down quickly, again and again.) Put your finger on them, and then listen.',
        ],
      ],
      demo: 'avaz-map',
      hint: [
        'اسم‌های زیر نقشه جواب رو لو می‌دن. اول خودت بگرد.',
        'The names below the map give the answer away. Look for yourself first.',
      ],
    },
    {
      title: ['حالا تو: یه جمله کامل', 'Now you: one whole phrase'],
      text: [
        [
          '«با تو قرین است». ۵ ثانیه‌ست، ولی همه‌چی توشه: کلمه‌ها، هجای بلندی که روش می‌مونی («ری»)، قدم آخر، و نت اصلی.',
          '“Ba to qarin ast”, is by your side. It takes 5 seconds, but everything is in it: words, a long syllable on which you stay (“ri”), the last step, and the home note.',
        ],
        [
          'اول معنیش رو بگو، بعد خود کلمه‌ها رو، بعد بخون. اگه کم آوردی، آهسته‌ترش کن.',
          'Say what it means first, then the words themselves, and then sing. If it is too much, make it slower.',
        ],
      ],
      demo: 'sing-whole',
      after: [
        [
          'این اولین جمله آوازته که همه‌چی توش هست. از اینجا به بعد فقط جمله‌ها بیشتر می‌شن.',
          'This is your first phrase of avaz with everything in it. From here on there are only more phrases.',
        ],
      ],
    },
    {
      title: ['هر آوازی، و یه استاد', 'Any avaz, and a master'],
      text: [
        [
          'این ۵ تا سؤال رو با خودت ببر سراغ هر آوازی که گوش می‌کنی. جمله‌ها کجا می‌شینن؟ قدم آخر بازه یا تنگ؟ خواننده روی کدوم کلمه‌ها می‌مونه؟ چقدر صبر می‌کنه تا به اوج برسه؟ از اونجا چطوری برمی‌گرده؟',
          'Take these 5 questions with you to every avaz that you listen to. Where do the phrases settle? Is the last step wide or narrow? On which words does the singer stay? How long is the wait until the peak? And how does the voice come back from there?',
        ],
        [
          'اغلب یه ساز هم کنار خواننده‌ست، و وقتی خواننده نفس می‌گیره، ساز جوابش رو می‌ده. پس سکوت‌هایی که اینجا شنیدی، اونجا پر از جوابه. حالا برگرد به لحظه‌های ماندگار، و همین ۵ تا رو از اون‌ها بپرس.',
          'Often there is an instrument beside the singer, and while the singer takes a breath, the instrument answers. So the silences that you have heard here are full of answers there. Now go back to the unforgettable moments, and ask them these 5 questions.',
        ],
        [
          'یه کار هست که هیچ اپی بلد نیست: بفهمه چی می‌خواستی بگی، و بهت بگه چرا نرسید. اون کار استاده. استاد یه جمله می‌خونه و تو همون رو می‌خونی. حالا می‌دونی توی اون جمله به چی گوش کنی، و با گوش‌های آماده می‌ری پیشش.',
          'There is one thing that no app can do: understand what you wanted to say, and tell you why it did not arrive. That is what a master does. The master sings a phrase, and you sing the same. Now you know what to listen for in that phrase, and you go there with ears that are ready.',
        ],
      ],
    },
  ],
  chain: [
    ['نفس‌ها بهت می‌گن کجای آوازی.', 'The breaths tell you where in the avaz you are.'],
    [
      'نت اصلی بهت می‌گه جمله تموم شد یا هنوز نه.',
      'The home note tells you whether a phrase is over or not yet.',
    ],
    [
      'درآمد نت‌ها رو نشونت می‌ده، و فاصله‌هاشون می‌گه توی کدوم دستگاهی.',
      'The daramad shows you the notes, and their distances say in which dastgah you are.',
    ],
    [
      'شعر می‌گه کجا می‌شه موند، و وقتی کلمه‌ها تموم می‌شن، تحریر ادامه می‌ده.',
      'The poem says where one can stay, and when the words are over, tahrir goes on.',
    ],
    [
      'صدا کم‌کم می‌ره تا اوج، و با فرود برمی‌گرده به همون نتی که ازش راه افتاد.',
      'The voice goes up to the peak little by little, and by the way back it returns to the note from which it set out.',
    ],
  ],
  say: {
    prompt: [
      'یکی از دوست‌هات تا حالا آواز گوش نکرده. ۱ دقیقه وقت داری، و بعد یه آواز براش پخش می‌کنی. بهش می‌گی به چی گوش کنه؟',
      'A friend has never listened to avaz. You have 1 minute, and then you play one. What do you tell them to listen for?',
    ],
    points: [
      ['دنبال ضرب نگرد، دنبال نفس‌ها برو', 'Do not look for a beat, follow the breaths'],
      [
        'یه نت هست که جمله‌ها بهش برمی‌گردن. وقتی پیداش کردی، بقیه رو از روی اون می‌شنوی',
        'There is a note to which the phrases come back. Once you have found it, you hear everything else from there',
      ],
      [
        'صبر کن: اول پایین می‌مونه، بعد بالا می‌ره، و برمی‌گرده',
        'Be patient: first it stays low, then it climbs, and it comes back',
      ],
    ],
  },
  questions: [
    {
      prompt: [
        'یه آواز می‌شنوی به زبونی که بلد نیستی. کدوم رو باز هم می‌تونی پیدا کنی؟',
        'You hear an avaz in a language that you do not know. Which of these can you still find?',
      ],
      options: [
        ['معنی شعر رو', 'The meaning of the poem'],
        ['اینکه خواننده کدوم کلمه رو مهم‌تر می‌دونه', 'Which word matters more to the singer'],
        ['نت اصلی و اوج رو', 'The home note and the peak'],
        ['اسم شاعر رو', 'The name of the poet'],
      ],
      answer: 2,
      explain: [
        'این‌ها توی خود صداست: کجا می‌مونه، کجا برمی‌گرده، کجا بالاست. کلمه لازم نداره.',
        'These are in the sound itself: where it stays, where it comes back to, where it is high. That needs no words.',
      ],
      because: [
        ['برای معنی باید زبونش رو بلد باشی.', 'For the meaning you have to know the language.'],
        [
          'شاید ببینی روی کدوم هجا می‌مونه، ولی نمی‌دونی چی می‌گه.',
          'You may hear on which syllable the singer stays, but you do not know what it says.',
        ],
        NONE,
        ['این رو هیچ صدایی نمی‌گه.', 'No sound tells you that.'],
      ],
    },
    {
      prompt: [
        'دو تا خواننده همون بیت رو توی ماهور می‌خونن، و آوازشون باز هم فرق داره. چی مال خودشونه؟',
        'Two singers sing the same line in Mahur, and still their avaz is different. What is their own?',
      ],
      options: [
        [
          'اینکه روی کدوم هجای بلند چقدر بمونن، و از چه راهی برن',
          'On which long syllable they stay, and for how long, and which way they take',
        ],
        ['وزن شعر', 'The metre of the poem'],
        ['فاصله نت‌ها با نت اصلی', 'The distances of the notes from the home note'],
        ['ترتیب کلمه‌ها', 'The order of the words'],
      ],
      answer: 0,
      explain: [
        'شعر و دستگاه رو از بقیه گرفتن. راه رفتن بینشون مال خودشونه.',
        'The poem and the dastgah they have from others. How they walk between them is their own.',
      ],
      because: [
        NONE,
        [
          'وزن مال شعره، و پیش هر دو یکیه.',
          'The metre belongs to the poem, and is the same with both.',
        ],
        [
          'اگه این‌ها خیلی فرق کنه، دیگه ماهور نیست.',
          'If these were very different, it would no longer be Mahur.',
        ],
        ['این رو شاعر تعیین کرده.', 'That was settled by the poet.'],
      ],
    },
    {
      prompt: [
        'توی یه نقشه، خط می‌ره تا بالاترین جا، بعد ۲ بار تا نزدیک خط‌چین می‌آد و دوباره بالا می‌ره، و آخرش روی خط‌چین می‌شینه. این تیکه آخر چیه؟',
        'On a map the line goes up to its highest place, then comes close to the dashed line 2 times and goes up again, and in the end it settles on the dashed line. What is this last part?',
      ],
      options: [
        ['یه درآمد تازه', 'A new daramad'],
        ['تحریر', 'Tahrir'],
        ['یه دستگاه دیگه', 'Another dastgah'],
        ['فرود', 'The way back, forud'],
      ],
      answer: 3,
      explain: [
        'خط‌چین نت اصلیه. صدا رسیدن رو ۲ بار عقب انداخته، و بار آخر رسیده.',
        'The dashed line is the home note. The voice has put off its arrival 2 times, and the last time it has arrived.',
      ],
      because: [
        [
          'درآمد از پایین شروع می‌شه و آروم نت‌ها رو نشون می‌ده.',
          'A daramad begins low, and shows the notes calmly.',
        ],
        [
          'تحریر خیلی تندتره: چند تا جهش توی ۱ ثانیه.',
          'Tahrir is much quicker: several leaps within 1 second.',
        ],
        [
          'برای این باید فاصله نت‌ها با خط‌چین عوض می‌شد.',
          'For that the distances of the notes from the dashed line would have to change.',
        ],
        NONE,
      ],
    },
  ],
  limits: [
    'نقشه نشون می‌ده صدا کجا رفته، نه اینکه چرا قشنگه. و همه‌چی رو نگفتیم: رنگ صدا، بلند و آروم شدنش، و اینکه هر گوشه چه راهی می‌ره. این‌ها رو با گوش کردن زیاد و پیش یه استاد یاد می‌گیرن.',
    'A map shows where the voice has gone, and not why it is beautiful. And we have not said everything: there is the colour of a voice, how it grows louder and softer, and which way each gusheh takes. These are learned by much listening, and from a master.',
  ],
  sources: [
    {
      text: 'Tsuge (1987), Āvāz. Encyclopaedia Iranica III/1',
      url: 'https://www.iranicaonline.org/articles/avaz/',
    },
    {
      text: 'Typology of Javāb-e Āvāz in Iranian Classical Music (2026). JACO 14/52, 46–53',
      url: 'https://www.jaco-sj.com/article_242611.html?lang=en',
    },
    {
      text: 'Nikzat and Caro Repetto (2022), KUG Dastgahi Corpus, the recordings',
      url: 'https://phaidra.kug.ac.at/o:133467',
    },
  ],
  builds: ['avaz-height', 'avaz-poem', 'between-keys', 'tahrir'],
};
