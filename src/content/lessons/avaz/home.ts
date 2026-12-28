// The note to which the phrases of an avaz come back: how the ear learns it
// without being told, and why it waits for it. Every number was measured in the
// daramad of Mahur, sung by Farahnaz Sahebghalam.

import { NONE } from './both';
import type { LessonInFarsi } from '../types';

export const COMING_HOME: LessonInFarsi = {
  id: 'avaz-home',
  // ganjoor.net, Rumi, Divan-e Shams, ghazal 463.
  beyt: {
    halves: ['ما به فلک بوده‌ایم یار ملک بوده‌ایم', 'باز همان جا رویم جمله که آن شهر ماست'],
    en: 'We have been in heaven, we were companions of the angels. There we all go back again, for that is our city.',
    by: ['مولانا', 'Rumi'],
  },
  title: ['برگشتن به نت اصلی', 'Coming back to the home note'],
  short: ['نت اصلی', 'The home note'],
  gist: [
    'بیشتر جمله‌های آواز می‌رن و به یه نت برمی‌گردن. گوش اون نت رو یاد می‌گیره و منتظرش می‌مونه.',
    'Most phrases of an avaz go away and come back to one note. The ear learns that note, and waits for it.',
  ],
  opening: [
    'یکی داره برات تعریف می‌کنه: «دیشب داشتم می‌اومدم خونه که یه‌دفعه…» و ساکت می‌شه. نمی‌تونی تحمل کنی: خب؟ یه‌دفعه چی؟ همه کلمه‌ها رو فهمیدی، ولی جمله هنوز تموم نشده. آواز هم می‌تونه همین کار رو باهات بکنه، حتی بدون کلمه. ولی «آ» که معنی نداره. پس گوش از کجا می‌دونه که هنوز تموم نشده؟',
    'Somebody is telling you: “Last night I was on my way home, when suddenly…” and falls silent. You cannot bear it: well? Suddenly what? You have understood all the words, but the sentence is not over yet. Avaz can do the same to you, even without words. But “ah” has no meaning. So how does the ear know that it is not over?',
  ],
  steps: [
    {
      title: ['نصفه، و تا آخر', 'Halfway, and to the end'],
      text: [
        [
          'این یه جمله‌ست، دو بار. بار اول درست قبل از قدم آخر قطع می‌شه. بار دوم تا آخر می‌ره.',
          'This is one phrase, twice. The first time it is cut off right before its last step. The second time it goes to the end.',
        ],
      ],
      demo: 'avaz-halfway',
      hint: [
        'اول «نصفه» رو بزن و بعدش یه کم صبر کن: دلت می‌خواد چی بشنوی؟ بعد «تا آخر» رو بزن.',
        'Press “Halfway” first, and then wait a little: what would you like to hear? Then press “To the end”.',
      ],
      after: [
        [
          'بار اول یه چیزی کم بود. هیچ‌کس نگفته بود چی، ولی گوش‌هات می‌دونستن. به اون نتی که جمله باهاش تموم شد می‌گیم *نت اصلی*. توی نمودارها همون خط‌چینه.',
          'The first time something was missing. Nobody had said what, but your ears knew. The note with which the phrase was over we call the *home note*. In the graphs it is the dashed line.',
        ],
      ],
    },
    {
      title: ['بیشتر جمله‌ها برمی‌گردن', 'Most phrases come back'],
      guess: {
        prompt: [
          'این آواز ۱۵ نفسه. فکر می‌کنی چند تاش روی نت اصلی تموم می‌شه؟',
          'This avaz has 15 breaths. How many of them do you think end on the home note?',
        ],
        options: [
          ['۳', '3'],
          ['۷', '7'],
          ['۱۱', '11'],
          ['۱۵', '15'],
        ],
        answer: 2,
      },
      text: [
        [
          '۱۱ تاش. ۴ تای دیگه جای دیگه‌ای می‌مونن: ۲ تا پایین‌تر از نت اصلی و ۲ تا بالاتر. و درست بعد از همین ۴ تاست که بیشتر از همیشه منتظری.',
          '11 of them. The other 4 stop somewhere else: 2 below the home note and 2 above it. And it is right after these 4 that you wait the most.',
        ],
      ],
      demo: 'avaz-endings',
      hint: [
        'نفسی که نقطه داره، روی نت اصلی تموم می‌شه. دکمه رو بزن: فقط آخر اون ۱۱ نفس رو می‌شنوی، پشت سر هم.',
        'A breath with a dot ends on the home note. Press the button: you hear only the ends of those 11, one after the other.',
      ],
      after: [
        [
          'یه نت، ۱۱ بار. حالا می‌شناسیش، با اینکه هیچ‌کس نه اسمش رو بهت گفته و نه برات زده.',
          'One note, 11 times. Now you know it, though nobody has told you its name or played it to you.',
        ],
      ],
    },
    {
      title: ['قدم آخر', 'The last step'],
      guess: {
        prompt: [
          'صدا قبل از اینکه به نت اصلی برسه، بیشتر وقت‌ها کجاست؟',
          'Where is the voice most of the time, right before it comes to the home note?',
        ],
        options: [
          ['روی نت بعدی، یه کم بالاتر', 'On the next note, a little higher'],
          ['روی بالاترین نت آواز', 'On the highest note of the avaz'],
          ['روی پایین‌ترین نت آواز', 'On the lowest note of the avaz'],
          ['هر بار یه جای دیگه', 'Somewhere else every time'],
        ],
        answer: 0,
      },
      text: [
        [
          'از اون ۱۱ بار، ۹ بارش از یه جا می‌آد: از نتی که ۲ کلید پیانو بالاتره، یعنی درست بغل نت اصلی. و ۷ بار، خواننده نزدیک ۱ ثانیه یا بیشتر همون‌جا می‌مونه و بعد می‌آد پایین.',
          '9 of those 11 times it comes from one place: from the note that lies 2 piano keys higher, right beside the home note. And 7 times the singer stays there for nearly 1 second or longer, and only then comes down.',
        ],
        [
          'مثل کسی که روی آخرین پله وایساده. می‌دونی که می‌آد پایین، و هر چی بیشتر صبر کنه، رسیدنش شیرین‌تره.',
          'It is like somebody standing on the last step of the stairs. You know that they will come down, and the longer they wait, the sweeter it is when they arrive.',
        ],
      ],
      demo: 'avaz-last-step',
      hint: [
        'یکی از همون‌ها. ببین کجا صبر می‌کنه.',
        'One of them. Listen for where the singer waits.',
      ],
    },
    {
      title: ['چی یه نت رو اصلی می‌کنه؟', 'What makes a note the home note?'],
      text: [
        [
          'خود این نت هیچ فرقی با بقیه نداره. یه خواننده دیگه همین آواز رو شاید از یه جای دیگه بخونه، و اون‌وقت نت اصلیش هم یه نت دیگه‌ست. پس چیزی توی خود صدا نیست. خواننده اصلیش می‌کنه، و با سه تا کار.',
          'There is nothing special about this note itself. Another singer may sing the same avaz from another place, and then the home note is another one too. So it is nothing in the sound. The singer makes it the home note, and does so in three ways.',
        ],
        [
          'اول: آواز باهاش شروع می‌شه، و ۴ ثانیه اول فقط همونه. دوم: بیشتر از هر نت دیگه‌ای خونده می‌شه، ۳۷٪ از همه وقتی که صدا روی نتی مونده. سوم: جمله‌ها یکی بعد از اون یکی همون‌جا تموم می‌شن. گوش حساب همه این‌ها رو داره، بدون اینکه خودت بفهمی.',
          'First, the avaz begins with it, and the first 4 seconds are nothing else. Second, it is sung more than any other note, for 37% of all the time that the voice stays on notes. Third, one phrase after another ends on it. The ear keeps count of all that, without your noticing.',
        ],
        [
          'این رو امتحان کردن: برای آدم‌هایی که موسیقی هندی نمی‌شناختن، موسیقی هندی پخش شد، و بعد پرسیدن هر نت چقدر بهش می‌خوره. جواب‌هاشون بیشتر به این ربط داشت که هر نت چقدر طول کشیده بود، درست مثل جواب‌های خود هندی‌ها. پس لازم نیست با آواز بزرگ شده باشی. کافیه گوش کنی.',
          'This has been tried: people who did not know Indian music were played Indian music, and then asked how well each note fitted it. Their answers went above all by how long each note had sounded, just like the answers of the Indian listeners. So you need not have grown up with avaz. It is enough to listen.',
        ],
      ],
    },
    {
      title: ['تموم شد یا هنوز نه؟', 'Is it over, or not yet?'],
      text: [
        [
          'حالا ببین گوش‌هات چی یاد گرفتن. ۶ تا جمله می‌شنوی، از جاهای مختلف همین آواز. به کلمه‌ها کاری نداشته باش. فقط آخرش مهمه: صدا رسید، یا هنوز منتظری؟',
          'Now see what your ears have learned. You hear 6 phrases, from different places in the same avaz. Never mind the words. Only the end matters: has the voice arrived, or are you still waiting?',
        ],
      ],
      demo: 'avaz-over',
    },
    {
      title: ['حالا تو تمومش کن', 'Now you finish it'],
      text: [
        [
          'این بار خواننده قبل از قدم آخر ساکت می‌شه، و اون نت آخر رو تو می‌خونی. اگه صدات بالاتر یا پایین‌تر از صدای خواننده‌ست، عیبی نداره: یه زن و یه مرد هم وقتی یه آهنگ رو با هم می‌خونن، همون نت رو از دو جای مختلف می‌خونن.',
          'This time the singer falls silent before the last step, and the last note is yours to sing. If your voice is higher or lower than the singer’s, that is fine: when a woman and a man sing a song together, they too sing the same note at two different places.',
        ],
      ],
      demo: 'avaz-finish',
      hint: [
        'فکر نکن. همون نتی رو بخون که دلت می‌خواد بشنوی.',
        'Do not think. Sing the very note that you would like to hear.',
      ],
      after: [
        [
          'کسی که نت اصلی رو توی گوشش داره، توی هیچ آوازی گم نمی‌شه. صدا هر جا بره، می‌دونه چقدر از اونجا دوره.',
          'Whoever has the home note in the ear does not get lost in any avaz. Wherever the voice goes, they know how far from it they are.',
        ],
      ],
    },
  ],
  chain: [
    [
      'خواننده با یه نت شروع می‌کنه، بیشتر از همه روی همون می‌مونه، و جمله‌ها رو روی همون تموم می‌کنه.',
      'The singer begins with one note, stays on it more than on any other, and ends phrases on it.',
    ],
    [
      'گوش حساب این‌ها رو نگه می‌داره. اون نت می‌شه نت اصلی.',
      'The ear keeps count of that. The note becomes the home note.',
    ],
    [
      'از اون به بعد، هر جمله‌ای که جای دیگه‌ای بمونه، نصفه‌ست و منتظرت می‌ذاره.',
      'From then on every phrase that stops elsewhere is unfinished, and keeps you waiting.',
    ],
    [
      'خواننده معمولا روی نت بغلی صبر می‌کنه و بعد می‌رسه. همین صبر، رسیدن رو شیرین می‌کنه.',
      'The singer mostly waits on the note beside it, and then arrives. It is this waiting that makes the arrival sweet.',
    ],
  ],
  say: {
    prompt: [
      'یکی از دوست‌هات می‌پرسه: «از کجا می‌دونی جمله تموم شد؟ اون که فقط «آ» خوند.» چی بهش می‌گی؟',
      'A friend asks: “How do you know that the phrase was over? It was only an ‘ah’.” What do you say?',
    ],
    points: [
      ['یه نت هست که جمله‌ها بهش برمی‌گردن', 'There is one note to which the phrases come back'],
      [
        'گوش این نت رو خودش پیدا می‌کنه، چون بیشتر از بقیه شنیده می‌شه و جمله‌ها روش تموم می‌شن',
        'The ear finds this note by itself, because it is heard more than the others, and phrases end on it',
      ],
      [
        'تا صدا به اون نت نرسیده، منتظری، مثل جمله‌ای که وسطش قطع شده',
        'Until the voice comes to that note you are waiting, as after a sentence that broke off in the middle',
      ],
    ],
  },
  questions: [
    {
      prompt: [
        'یه جمله آواز ۲ کلید بالاتر از نت اصلی می‌مونه و بعدش سکوته. چه حسی داری؟',
        'A phrase of an avaz stops 2 keys above the home note, and then there is silence. How does it feel?',
      ],
      options: [
        ['آواز تموم شد', 'The avaz is over'],
        ['خواننده خارج خونده', 'The singer was out of tune'],
        ['نت اصلی عوض شده', 'The home note has changed'],
        ['هنوز یه چیزی مونده، منتظری', 'There is something still to come, and you are waiting'],
      ],
      answer: 3,
      explain: [
        'صدا درست بغل نت اصلی مونده، و گوش می‌دونه قدم بعدی کجاست.',
        'The voice has stopped right beside the home note, and the ear knows where the next step goes.',
      ],
      because: [
        [
          'توی این آواز بیشتر جمله‌ها روی خود نت اصلی تموم می‌شن.',
          'In this avaz most phrases end on the home note itself.',
        ],
        [
          'این هم یکی از نت‌های همین آوازه، و خواننده عمدا اونجا مونده.',
          'This is one of the notes of the avaz too, and the singer stopped there on purpose.',
        ],
        [
          'برای این باید مدت زیادی روی یه نت دیگه بمونه و جمله‌هاش رو اونجا تموم کنه.',
          'For that the singer would have to stay on another note for long, and end phrases there.',
        ],
        NONE,
      ],
    },
    {
      prompt: [
        'یه خواننده دیگه همین آواز رو ۳ کلید بالاتر می‌خونه، از اول تا آخر. نت اصلیش چی می‌شه؟',
        'Another singer sings the same avaz 3 keys higher, from beginning to end. What happens to the home note?',
      ],
      options: [
        [
          'همون‌جا می‌مونه، چون نت اصلی یه نت ثابته',
          'It stays where it was, because the home note is a fixed note',
        ],
        [
          'اون هم ۳ کلید بالاتر می‌ره، چون همون کارها رو با اون نت می‌کنه',
          'It goes 3 keys higher too, because the singer does the same things with that note',
        ],
        ['دیگه نت اصلی نداره', 'There is no home note any more'],
        ['می‌شه بالاترین نت', 'It becomes the highest note'],
      ],
      answer: 1,
      explain: [
        'نت اصلی رو خواننده می‌سازه: باهاش شروع می‌کنه، روش می‌مونه و بهش برمی‌گرده. همه این‌ها ۳ کلید بالاتر هم هست.',
        'It is the singer who makes the home note: by beginning with it, staying on it and coming back to it. All of that is there 3 keys higher as well.',
      ],
      because: [
        [
          'هیچ نتی خودش اصلی نیست. جاش پیش هر خواننده‌ای فرق می‌کنه.',
          'No note is a home note by itself. It lies elsewhere with every singer.',
        ],
        NONE,
        ['جمله‌ها هنوز به یه نت برمی‌گردن.', 'The phrases still come back to one note.'],
        [
          'بالا بودن کافی نیست. مهم اینه که جمله‌ها کجا تموم می‌شن.',
          'It is not enough to be high. What matters is where the phrases end.',
        ],
      ],
    },
    {
      prompt: [
        'یه آواز ناآشنا گوش می‌کنی. نت اصلیش رو چطور پیدا می‌کنی؟',
        'You are listening to an avaz that you do not know. How do you find its home note?',
      ],
      options: [
        [
          'همون نتی که جمله‌ها بیشتر از همه روش تموم می‌شن',
          'It is the note on which most phrases end',
        ],
        ['بلندترین صدا، هر جا که باشه', 'It is the loudest one, wherever that is'],
        ['پایین‌ترین نت', 'It is the lowest note'],
        ['باید اسم دستگاهش رو بدونی', 'You need to know the name of its dastgah'],
      ],
      answer: 0,
      explain: [
        'آخر جمله‌ها رو گوش کن، و جایی رو که صدا آروم می‌گیره. خود تو هم می‌تونی زیر لب بخونیش.',
        'Listen to the ends of the phrases, and to where the voice comes to rest. You can even hum it yourself.',
      ],
      because: [
        NONE,
        [
          'صدا همون بالا که می‌ره هم بلند می‌شه، و از نت اصلی دوره.',
          'A voice gets loud when it goes up too, far from the home note.',
        ],
        [
          'توی این آواز، صدا ۵ کلید پایین‌تر از نت اصلی هم می‌ره.',
          'In this avaz the voice goes as far as 5 keys below the home note.',
        ],
        ['گوش اسم لازم نداره. جمله‌ها نشونش می‌دن.', 'The ear needs no name. The phrases show it.'],
      ],
    },
  ],
  limits: [
    'این عددها مال یه درآمد ماهوره. توی بعضی آوازها، صدا یه مدت سراغ یه نت دیگه می‌ره و جمله‌ها رو اونجا تموم می‌کنه، و نت اصلی برای اون مدت عوض می‌شه. استادها به نتی که بیشتر از همه خونده می‌شه می‌گن *شاهد*. اینجا شاهد همون نتیه که جمله‌ها روش تموم می‌شن، ولی همه‌جا این‌طوری نیست.',
    'These numbers belong to one daramad of Mahur. In some avaz the voice turns to another note for a while and ends its phrases there, and for that time the home note changes. The note that is sung the most is called *shahed* by the masters. Here the shahed is also the note on which the phrases end, but it is not so everywhere.',
  ],
  sources: [
    {
      text: 'Castellano, Bharucha and Krumhansl (1984), Tonal hierarchies in the music of North India',
      doi: '10.1037/0096-3445.113.3.394',
    },
    {
      text: 'During (1994), Dastgāh. Encyclopaedia Iranica VII/1',
      url: 'https://iranicaonline.org/articles/dastgah',
    },
    {
      text: 'Nikzat and Caro Repetto (2022), KUG Dastgahi Corpus, the recordings',
      url: 'https://phaidra.kug.ac.at/o:133467',
    },
  ],
  builds: ['avaz-breath'],
};
