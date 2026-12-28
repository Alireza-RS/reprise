// How one finds one's way in singing that has no beat: by the breaths. What is
// said of a recording was measured in it: the daramad of Mahur, and one breath
// out of that of Segah, both sung by Farahnaz Sahebghalam, and a long breath of
// Mohammad Motamedi.

import { NONE } from './both';
import type { LessonInFarsi } from '../types';

export const ONE_PHRASE: LessonInFarsi = {
  id: 'avaz-breath',
  // ganjoor.net, Rumi, Masnavi, book 1, the song of the reed.
  beyt: {
    halves: ['آتش است این بانگ نای و نیست باد', 'هر که این آتـش ندارد نیست بـاد'],
    en: 'This cry of the reed is fire, it is not wind. Whoever does not have this fire, may they not be.',
    by: ['مولانا', 'Rumi'],
  },
  title: ['یه جمله، یه نفس', 'One phrase, one breath'],
  short: ['نفس', 'Breath'],
  gist: [
    'توی آواز ضربی نیست که باهاش بشمری. نفس خواننده نشونت می‌ده جمله کجا شروع می‌شه و کجا تموم.',
    'In avaz there is no beat to count along with. It is the singer’s breath that shows you where a phrase begins and where it is over.',
  ],
  opening: [
    'یه آهنگ رو که دوست داری پخش کن: انگشتت خودش روی میز ضرب می‌گیره. حالا یه آواز پخش کن. انگشتت توی هوا می‌مونه. نه ۱، ۲، ۳، ۴ هست، نه طبل، نه هیچ چیزی که بشه شمرد. پس شنونده از کجا می‌دونه کجای آوازه؟ و خواننده از کجا می‌دونه کی بخونه و کی ساکت بشه؟',
    'Play a song that you like: your finger taps along on the table all by itself. Now play an avaz. Your finger stays in the air. There is no 1, 2, 3, 4, no drum, nothing that could be counted. So how does a listener know where in the avaz they are? And how does the singer know when to sing and when to fall silent?',
  ],
  steps: [
    {
      title: ['اول فقط گوش کن', 'First, just listen'],
      text: [
        [
          'برای این هیچی لازم نیست بلد باشی. فرحناز صاحب‌قلم این رو توی استودیو خونده، تنها، بدون ساز. یه بار با چشم بسته گوش کن.',
          'You need to know nothing for this. Farahnaz Sahebghalam sang it in a studio, alone, without an instrument. Listen to it once with your eyes closed.',
        ],
      ],
      demo: 'avaz-one-breath',
      hint: ['۱۰.۵ ثانیه، همه‌ش با یه نفس.', '10.5 seconds, all of it on one breath.'],
      after: [
        [
          'توی همین یه نفس، صدا راه می‌افته، بالا می‌ره، بیشتر از ۲۰ بار می‌پره، اون بالا می‌مونه، برمی‌گرده و می‌شینه. شاید تو الان فقط یه موج شنیدی که اومد و رفت. همین برای امروز کافیه.',
          'In this one breath the voice sets out, climbs, leaps more than 20 times, stays up there, comes back and settles. Perhaps all you heard just now was a wave that came and went. For today that is enough.',
        ],
        [
          'توی این درس‌ها همین نفس رو تیکه‌تیکه باز می‌کنیم. توی درس آخر دوباره گوشش می‌کنی، و می‌بینی چند تا چیز توش هست که امروز نشنیدی.',
          'In these lessons we take this very breath apart, piece by piece. In the last one you will listen to it again, and see how many things there are in it that you did not hear today.',
        ],
      ],
    },
    {
      title: ['جمله یعنی یه نفس', 'A phrase is one breath'],
      guess: {
        prompt: [
          'یکی داره برات حرف می‌زنه. از کجا می‌شنوی که جمله‌ش تموم شد؟',
          'Somebody is talking to you. How do you hear that a sentence is over?',
        ],
        options: [
          ['به ۱۰ کلمه که برسه، تمومه', 'It is over when it has come to 10 words'],
          ['صداش می‌شینه و یه لحظه ساکت می‌شه', 'The voice settles, and is silent for a moment'],
          ['کلمه آخر رو بلندتر می‌گه', 'The last word is said louder'],
          ['نمی‌شه شنید، باید نوشته‌ش رو ببینی', 'You cannot hear it, you have to see it written'],
        ],
        answer: 1,
      },
      text: [
        [
          'حرف زدن هم ضرب نداره، ولی هیچ‌کس توش گم نمی‌شه. نفس می‌گیریم، یه جمله می‌گیم، صدامون می‌شینه، و دوباره نفس می‌گیریم. جمله‌ها کوتاه و بلندن و کسی نمی‌شمردشون. با این حال همیشه می‌دونیم کجای حرفیم.',
          'Talking has no beat either, and still nobody gets lost in it. We take a breath, say a sentence, let the voice settle, and take a breath again. Some sentences are short and some are long, and nobody counts them. Even so we always know where in the talk we are.',
        ],
        [
          'آواز هم همین‌طوریه. به هر چی که خواننده با یه نفس می‌خونه می‌گیم یه *جمله*. پس توی آواز دنبال ضرب نگرد: نفس‌ها رو دنبال کن.',
          'Avaz is just like that. Whatever the singer sings on one breath we call a *phrase*. So do not look for a beat in avaz: follow the breaths.',
        ],
      ],
      demo: 'avaz-breaths',
      hint: [
        'یه آواز ۲ دقیقه‌ای با ۱۵ نفس، از چپ به راست. خط همون صداست: بالا می‌ره و پایین می‌آد. نوار عمودی باریک یه حرف بی‌نته، مثل «ش». جایی که هیچی نیست، سکوته. روی یه نفس بزن، یا همه‌ش رو گوش کن.',
        'An avaz of 2 minutes with 15 breaths, from left to right. The line is the voice itself: it goes up and comes down. A narrow upright band is a sound without a note, like “sh”. Where there is nothing, there is silence. Press a breath, or hear all of it.',
      ],
      after: [
        [
          'کوتاه‌ترین نفسش ۳ ثانیه‌ست و بلندترینش نزدیک ۱۲ ثانیه. برای همین نمی‌شه شمردش. ولی می‌شه شنیدش: هر بار که صدا می‌شینه و ساکت می‌شه، یه جمله تموم شده.',
          'Its shortest breath takes 3 seconds, and its longest nearly 12. That is why it cannot be counted. But it can be heard: each time the voice settles and falls silent, a phrase is over.',
        ],
      ],
    },
    {
      title: ['یه نت، و همین کافیه', 'One note, and that is enough'],
      text: [
        [
          'حالا به یه نفس از نزدیک نگاه کن. توی نمودار، هر جا خط صافه، خواننده روی یه نت مونده. هر جا خط بالا یا پایین می‌ره، صدا داره می‌ره سراغ نت بعدی.',
          'Now look at one breath from close by. In the graph, wherever the line is level, the singer is staying on one note. Wherever it goes up or down, the voice is on its way to the next note.',
        ],
      ],
      demo: 'avaz-first',
      hint: [
        'اولین نفس همین آواز. گوش کن ببین کجا صدا می‌مونه و کجا می‌ره.',
        'The first breath of the same avaz. Listen for where the voice stays, and where it moves.',
      ],
      after: [
        [
          'از این ۱۰ ثانیه، بیشتر از ۴ ثانیه‌ش فقط یه نته. ولی این نت خالی نیست: صدا کم‌کم پُرتر می‌شه، انگار نزدیک می‌آد. آواز عجله نداره. اولین چیزی که باید یاد بگیری همینه: با خواننده بمون تا وقتی که خودش بره.',
          'Of these 10 seconds, more than 4 are just one note. But the note is not empty: little by little the voice grows fuller, as if it were coming nearer. Avaz is in no hurry. That is the first thing to learn: stay with the singer until the singer moves on.',
        ],
      ],
    },
    {
      title: ['سکوت هم جزو آوازه', 'Silence is part of it too'],
      guess: {
        prompt: [
          'فکر می‌کنی چقدر از وقت این آواز سکوته؟',
          'How much of the time of this avaz do you think is silence?',
        ],
        options: [
          ['۵٪', '5%'],
          ['۲۰٪', '20%'],
          ['۵۰٪', '50%'],
        ],
        answer: 1,
      },
      text: [
        [
          'حدود ۲۰٪ از وقت این آواز، خواننده ساکته. این وقت تلف نمی‌شه. توی سکوت، جمله قبلی هنوز توی گوش توئه، و کم‌کم منتظر بعدی می‌شی. اگه سکوت نبود، جمله‌ها به هم می‌چسبیدن، مثل حرف کسی که نفس نمی‌گیره.',
          'For about 20% of the time of this avaz the singer is silent. That time is not lost. In the silence the last phrase is still in your ear, and little by little you begin to wait for the next. Without silence the phrases would stick together, like the talk of somebody who never takes a breath.',
        ],
      ],
      demo: 'avaz-silence',
      hint: [
        'آخر یه جمله، بعد بلندترین سکوت این آواز، و بعد اولین کلمه‌های شعر. توی سکوت کاری نکن. فقط منتظر بمون.',
        'The end of a phrase, then the longest silence of this avaz, and then the first words of its poem. Do nothing in the silence. Just wait.',
      ],
      after: [
        [
          '۴ ثانیه سکوت، درست قبل از اولین کلمه شعر. هیچ‌کس نگفته «حالا خوب گوش کن»، ولی تو داری خوب گوش می‌کنی.',
          '4 seconds of silence, right before the first word of the poem. Nobody has said “now listen well”, but you are listening well.',
        ],
      ],
    },
    {
      title: ['چقدر توی یه نفس جا می‌شه؟', 'How much fits into one breath?'],
      guess: {
        prompt: [
          'کلمه‌های شعر تموم شده، و خواننده یه نفس دیگه می‌گیره. فکر می‌کنی با همین یه نفس چند ثانیه می‌خونه؟',
          'The words of the poem are over, and the singer takes one more breath. For how many seconds do you think he sings on it?',
        ],
        options: [
          ['۵ ثانیه', '5 seconds'],
          ['۱۰ ثانیه', '10 seconds'],
          ['۱۷ ثانیه', '17 seconds'],
        ],
        answer: 2,
      },
      text: [
        [
          'اول خودت یه چیزی رو امتحان کن. نفس بگیر و فقط هوا بده بیرون: «هااا»، انگار داری شیشه رو بخار می‌ندازی. بشمر چند ثانیه می‌مونه. حالا همون‌قدر نفس بگیر و «آ» بخون. خیلی بیشتر می‌مونه.',
          'First try something yourself. Take a breath, and let out nothing but air: “haaa”, as if you were fogging up a window. Count how many seconds it lasts. Now take the same breath, and sing “ah”. It lasts much longer.',
        ],
        [
          'هوا همون‌قدر بود، پس چی عوض شد؟ توی «هااا» تارهای صوتی از هم بازن و هوا یه‌سره می‌ره بیرون. توی «آ» مدام به هم می‌رسن، و هر بار فقط یه کم هوا رد می‌شه. پس نفس بلند فقط این نیست که زیاد نفس بگیری. بیشتر اینه که هدرش ندی. شجریان هم می‌گه هر چی کمتر فوت کنی بهتره.',
          'It was the same air, so what has changed? In “haaa” the vocal folds stand apart, and the air simply runs out. In “ah” they touch again and again, and each time only a little air gets through. So a long breath is not only a matter of taking in much air. It is more a matter of wasting none. Shajarian too says that the less you blow, the better.',
        ],
      ],
      demo: 'avaz-long-breath',
      hint: [
        'محمد معتمدی، توی همایون. باهاش نفس بگیر و نگهش دار، و ببین تا کجا باهاش می‌مونی.',
        'Mohammad Motamedi, in Homayun. Breathe in together with him, hold it, and see how far you get.',
      ],
      after: [
        [
          'نزدیک ۱۷ ثانیه، با یه نفس. صداش توی همین نفس نزدیک ۳۰ بار می‌پره، تا ۶ کلید بالاتر از نت اصلی می‌ره، و بعد تا خود نت اصلی پایین می‌آد. آخرش هم نفسش تموم نشده: ۱.۷ ثانیه روی نت اصلی می‌مونه، به همون بلندی که شروع کرده بود.',
          'Nearly 17 seconds, on one breath. In it his voice leaps about 30 times, goes up to 6 keys above the home note, and then comes down all the way to it. And at the end he has not run out of breath: he stays on the home note for 1.7 seconds, as loud as he began.',
        ],
      ],
    },
    {
      title: ['حالا تو', 'Now you'],
      text: [
        [
          'راحت بشین و نفس بگیر. شجریان می‌گه اگه سه‌چهارم ریه پر بشه کافیه. دهنت رو اندازه یه انگشت باز کن، و زور نزن.',
          'Sit comfortably and take a breath. Lungs that are three quarters full are enough, says Shajarian. Open your mouth by a finger’s width, and do not push.',
        ],
        [
          'این نصف اول همون نفسیه که از نزدیک دیدی: ۵ ثانیه، و تقریبا همه‌ش یه نت. اول گوش کن، بعد با «آ» بخونش. لازم نیست صدات اندازه صدای خواننده بالا باشه: هر جا راحتی بخون، خودش حساب می‌شه. این بار فقط یه چیز مهمه: صدات تا آخر بمونه و وسط راه نیفته.',
          'This is the first half of the breath that you saw from close by: 5 seconds, and nearly all of it one note. Listen first, and then sing it on “ah”. Your voice need not be as high as the singer’s: sing where it is easy, and the app allows for that. This time only one thing matters: that your voice lasts to the end, and does not drop on the way.',
        ],
      ],
      demo: 'sing-first',
      after: [
        [
          'اگه نشد، عیبی نداره. موندن روی یه نت تمرین می‌خواد. فردا دوباره همین رو بخون، و آخرش ساکت شو و بذار بشینه، درست مثل خواننده.',
          'If it did not work, never mind. Staying on one note takes practice. Sing the same again tomorrow, and at the end be silent and let it settle, just as the singer does.',
        ],
      ],
    },
  ],
  chain: [
    ['توی آواز ضربی نیست که بشه شمرد.', 'In avaz there is no beat that could be counted.'],
    [
      'به‌جاش نفس هست: هر چی با یه نفس خونده می‌شه، یه جمله‌ست.',
      'In its place there is the breath: whatever is sung on one breath is a phrase.',
    ],
    [
      'آخر جمله صدا می‌شینه و ساکت می‌شه. توی همین سکوت جمله قبلی رو می‌فهمی و منتظر بعدی می‌شی.',
      'At the end of a phrase the voice settles and falls silent. In that silence you take in the last phrase, and begin to wait for the next.',
    ],
    [
      'پس نفس به نفس گوش کن، و نفس به نفس بخون.',
      'So listen breath by breath, and sing breath by breath.',
    ],
  ],
  say: {
    prompt: [
      'یکی از دوست‌هات می‌گه: «آواز که ریتم نداره. من همیشه توش گم می‌شم.» چی بهش می‌گی؟',
      'A friend says: “Avaz has no rhythm. I always get lost in it.” What do you say?',
    ],
    points: [
      [
        'حرف زدن هم ضرب نداره، و هیچ‌کس توش گم نمی‌شه',
        'Talking has no beat either, and nobody gets lost in it',
      ],
      [
        'هر چی با یه نفس خونده می‌شه یه جمله‌ست، چه ۳ ثانیه باشه چه ۱۲ ثانیه',
        'Whatever is sung on one breath is a phrase, be it 3 seconds long or 12',
      ],
      [
        'آخر جمله رو می‌شه شنید: صدا می‌شینه و بعدش سکوته',
        'The end of a phrase can be heard: the voice settles, and then there is silence',
      ],
    ],
  },
  questions: [
    {
      prompt: [
        'داری یه آواز گوش می‌کنی و می‌خوای بدونی جمله کجا تموم می‌شه. دنبال چی می‌گردی؟',
        'You are listening to an avaz, and want to know where a phrase is over. What do you listen for?',
      ],
      options: [
        ['ضرب هشتم', 'The eighth beat'],
        ['بالاترین نت', 'The highest note'],
        [
          'جایی که صدا می‌شینه و بعدش ساکته',
          'The place where the voice settles, and is silent after it',
        ],
        ['آخر بیت', 'The end of the line of the poem'],
      ],
      answer: 2,
      explain: [
        'مثل حرف زدن: صدا می‌شینه، سکوت می‌شه، و نفس بعدی می‌آد.',
        'It is as in talking: the voice settles, there is silence, and the next breath comes.',
      ],
      because: [
        ['ضربی نیست که بشه تا ۸ شمردش.', 'There is no beat that could be counted up to 8.'],
        [
          'بالاترین نت خیلی وقت‌ها وسط جمله‌ست.',
          'The highest note is very often in the middle of a phrase.',
        ],
        NONE,
        [
          'توی یه بیت چند تا جمله جا می‌شه.',
          'There is room for several phrases in one line of a poem.',
        ],
      ],
    },
    {
      prompt: [
        'خواننده وسط آواز ۴ ثانیه ساکت می‌شه. توی این ۴ ثانیه چه اتفاقی می‌افته؟',
        'In the middle of an avaz the singer is silent for 4 seconds. What happens in these 4 seconds?',
      ],
      options: [
        [
          'جمله قبلی توی گوش تو می‌شینه و منتظر بعدی می‌شی',
          'The last phrase settles in your ear, and you begin to wait for the next',
        ],
        ['هیچی، آواز تموم شده', 'Nothing, the avaz is over'],
        ['خواننده توی دلش ضرب رو می‌شمره', 'The singer counts the beat in silence'],
        ['خواننده کلمه‌ها رو یادش رفته', 'The singer has forgotten the words'],
      ],
      answer: 0,
      explain: [
        'سکوت جمله‌ها رو از هم جدا نگه می‌داره. بدون سکوت به هم می‌چسبن.',
        'Silence keeps the phrases apart. Without it they stick together.',
      ],
      because: [
        NONE,
        [
          'توی این آواز حدود ۲۰٪ وقت سکوته، وسط همه جمله‌ها.',
          'In this avaz about 20% of the time is silence, between all of its phrases.',
        ],
        ['ضربی نیست که بشمره.', 'There is no beat to count.'],
        [
          'ساکت شدن بین جمله‌ها کار هر خواننده‌ایه.',
          'To be silent between phrases is what every singer does.',
        ],
      ],
    },
    {
      prompt: [
        'دو نفر همون جمله رو می‌خونن. یکیشون روی نت اول ۲ ثانیه می‌مونه و اون یکی ۴ ثانیه. کدوم غلطه؟',
        'Two people sing the same phrase. One stays on the first note for 2 seconds, and the other for 4. Which of them is wrong?',
      ],
      options: [
        ['اونی که ۲ ثانیه می‌مونه', 'The one who stays for 2 seconds'],
        ['اونی که ۴ ثانیه می‌مونه', 'The one who stays for 4 seconds'],
        ['هیچ‌کدوم', 'Neither'],
        ['هر دو', 'Both'],
      ],
      answer: 2,
      inOrder: true,
      explain: [
        'ضرب ثابتی نیست که ازش جلو یا عقب بیفتن. مهم اینه که نت بمونه و جمله با یه نفس به آخر برسه.',
        'There is no fixed beat that they could be ahead of or behind. What matters is that the note lasts, and that the phrase comes to its end on one breath.',
      ],
      because: [
        [
          'شاید نفسش کوتاه‌تره. جمله هنوز همونه.',
          'Perhaps the breath is shorter. The phrase is still the same.',
        ],
        ['اگه نفس داشته باشه، می‌تونه بمونه.', 'With breath enough, one may stay.'],
        NONE,
        ['پس هیچ‌کس نمی‌تونست آواز بخونه.', 'Then nobody could sing avaz.'],
      ],
    },
  ],
  limits: [
    'بعضی تیکه‌های آواز ضرب دارن: معروف‌ترینشون *کرشمه*‌ست. و بی‌ضرب یعنی بی‌نظم نیست: نظم آواز از شعر می‌آد، و این یه درس جدا داره. همه هم یه جور نفس نمی‌گیرن: یه خواننده می‌تونه جمله رو نصف کنه و وسطش یه نفس کوتاه بگیره.',
    'Some parts of avaz do have a beat: the best known is called *kereshmeh*. And to have no beat is not to have no order: the order of avaz comes from the poem, and that has a lesson of its own. Nor does everybody breathe in the same way: a singer may cut a phrase in two, and take a short breath in the middle.',
  ],
  sources: [
    {
      text: 'Tsuge (1987), Āvāz. Encyclopaedia Iranica III/1',
      url: 'https://www.iranicaonline.org/articles/avaz/',
    },
    {
      text: 'Tsuge (2016), Kereshme. Encyclopaedia Iranica XVI/3',
      url: 'http://www.iranicaonline.org/articles/kereshme-musical-term',
    },
    {
      text: 'Mohammad-Reza Shajarian (2000), The vocal techniques of the music of Iran. Honar, no. 45',
      farsi: 'محمدرضا شجریان (۱۳۷۹)، تکنیک‌های آوازی موسیقی ایران. فصلنامه هنر، شماره ۴۵',
      url: 'https://www.khabaronline.ir/news/1816945/',
    },
    {
      text: 'Stathopoulos, Hoit, Hixon, Watson and Solomon (1991), Respiratory and laryngeal function during whispering. Journal of Speech and Hearing Research 34/4',
      doi: '10.1044/jshr.3404.761',
    },
    {
      text: 'Nikzat and Caro Repetto (2022), KUG Dastgahi Corpus, the recordings',
      url: 'https://phaidra.kug.ac.at/o:133467',
    },
    {
      text: 'Mohammad Motamedi, Monajat, the recordings',
      farsi: 'محمد معتمدی، آلبوم مناجات',
      url: 'https://mohammadmotamedi.com',
    },
  ],
  builds: ['avaz-note'],
};
