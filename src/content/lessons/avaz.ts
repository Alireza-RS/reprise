// The two lessons that belong to avaz, in Farsi and in English: how a note can
// lie between two keys of a piano, and what tahrir is. They are for somebody
// who grew up with the language and has never studied this music. So a word of
// the craft is explained where it first stands, how far notes lie apart is
// counted in keys of a piano, and numbers are figures in both languages. No
// Persian word takes an article in the English: it is what tahrir is, and not
// what a tahrir is.

import type { Both } from '../../app/farsi';
import type { Lesson, LessonInFarsi } from './types';

/** Where there is nothing to say of an answer: it is the right one. */
const NONE: Both = ['', ''];

/** The notes of a pattern of tahrir, a figure's width apart. No line ends inside one. */
const pattern = (notes: string) => [...notes].join('\u2007');

const BETWEEN_KEYS: LessonInFarsi = {
  id: 'between-keys',
  // ganjoor.net, Hafez, ghazal 145.
  beyt: {
    halves: ['چه راه می‌زند این مطرب مقام شناس', 'که در میان غـزل قول آشنا آورد'],
    en: 'What melody is this minstrel playing, who knows the music so well, and in the middle of the ghazal brings in a song we know?',
    by: ['حافظ', 'Hafez'],
  },
  title: ['نت‌هایی که پیانو نداره', 'The notes a piano does not have'],
  short: ['نت‌های بین کلیدها', 'Between the keys'],
  gist: [
    'نت‌های پیانو ثابته. خواننده می‌تونه بین دو تا کلید هم بخونه، و توی آواز سنتی همین کار رو می‌کنه.',
    'The notes of a piano are fixed. A singer can also sing between two keys, and in traditional avaz that is just what happens.',
  ],
  opening: [
    'یه نوازنده تارش رو برمی‌داره و یه نت می‌زنه. گوش می‌کنه، یکی از نخ‌هایی رو که دور دستهٔ ساز بسته شده یه کم جابه‌جا می‌کنه، دوباره می‌زنه و سر تکون می‌ده: حالا درست شد. ولی اگه کنارش پیانو بود، این نت رو روی هیچ کلیدی پیدا نمی‌کردی. پس از کجا می‌دونه که درسته؟',
    'A player picks up a tar and plays a note. They listen, move one of the threads that are tied around the neck a little, play it again, and nod: now it is right. But if there were a piano beside them, you would not find this note on any of its keys. So how do they know that it is right?',
  ],
  steps: [
    {
      title: ['نت‌های تار رو می‌شه جابه‌جا کرد', 'The notes of a tar can be moved'],
      text: [
        [
          'انگشتت رو بذار روی سیم: حالا فقط یه تیکهٔ کوتاه‌تر از سیم می‌لرزه. هر چی این تیکه کوتاه‌تر باشه، تندتر می‌لرزه، و هر چی تندتر بلرزه، صدا بالاتره. نخ‌هایی که دور دستهٔ تار بسته شده نشون می‌ده انگشتت کجا بره. به این نخ‌ها می‌گن *پرده*.',
          'Put a finger on the string: now only a shorter piece of it swings. The shorter this piece, the faster it swings, and the faster it swings, the higher it sounds. The threads tied around the neck of the tar show where the finger goes. They are called *parde*, frets.',
        ],
        [
          'روی تار معمولاً توی هر اکتاو ۱۷ یا ۱۸ تا پرده می‌بندن، و هیچ قانونی جای دقیقشون رو تعیین نکرده. هر نوازنده با گوش خودش می‌بنده، و بعضی‌ها وقتی می‌خوان توی یه دستگاه دیگه بزنن جابه‌جاشون می‌کنن. (دستگاه یعنی یه خانواده از آهنگ‌ها که نت‌های خودش رو داره.)',
          'On a tar there are usually 17 or 18 of them in an octave, and no law says exactly where they go. Every player ties them by ear, and some move them before playing in another dastgah. (Dastgah means a family of tunes that has its own notes.)',
        ],
        [
          'پیانو این‌طوری نیست. هر اکتاوش ۱۲ تا کلید داره، سفید و سیاه با هم، و از هر کلید تا کلید بعدی همیشه یه اندازه فاصله‌ست. این خیلی به درد می‌خوره: از هر کلیدی شروع کنی، آهنگ همون آهنگه. ولی بین دو تا کلید هیچی نیست. پیانو مثل پله‌ست: یا روی این پله‌ای یا روی اون یکی.',
          'A piano is different. Each of its octaves has 12 keys, white and black together, and from every key to the next it is always equally far. That is very useful: a tune stays the same tune from whichever key you begin. But between two keys there is nothing. A piano is like a staircase: you stand on this step or on that one.',
        ],
      ],
    },
    {
      title: ['صدای آدم نه پرده داره نه کلید', 'A voice has neither frets nor keys'],
      guess: {
        prompt: [
          'صدای آدم هر جا که بخواد می‌تونه بمونه. پس از کجا بفهمیم خواننده چه نت‌هایی می‌خونه؟',
          'A voice can stop wherever it likes. So how could we find out which notes a singer sings?',
        ],
        options: [
          [
            'برای هر لحظه نزدیک‌ترین کلید پیانو رو بنویسیم',
            'Write down the nearest piano key for every moment',
          ],
          [
            'ببینیم صدا کجا می‌مونه و به کجا برمی‌گرده',
            'See where the voice stays, and where it comes back to',
          ],
          [
            'بالاترین و پایین‌ترین نت رو بگیریم و بینشون رو مساوی تقسیم کنیم',
            'Take the highest and the lowest note, and divide the distance equally',
          ],
          [
            'نمی‌شه: کلید که نباشه، نتی هم نیست',
            'It cannot be done: without keys there are no notes',
          ],
        ],
        answer: 1,
      },
      text: [
        [
          'صدا می‌تونه نرم از پایین تا بالا بره، مثل وقتی که سوت می‌زنی. توی گلو پله‌ای نیست. ولی خواننده همین‌طوری بالا و پایین نمی‌ره: به یه نت می‌رسه، روش می‌مونه، می‌ره، و بعد درست به همون نت برمی‌گرده.',
          'A voice can glide smoothly from low to high, as when you whistle. There are no steps in a throat. But a singer does not just wander up and down: the voice arrives at a note, stays on it, leaves, and later comes back to the very same note.',
        ],
        [
          'پس بیا بشماریم. فرض کن تا وقتی صدا می‌آد شن می‌ریزه، همیشه توی همون ارتفاعی که صدا هست. جایی که صدا فقط رد می‌شه، شن زیادی جمع نمی‌شه. جایی که صدا می‌مونه یا بهش برمی‌گرده، یه تپه درست می‌شه. هر تپه یکی از نت‌های این خواننده‌ست، چه پیانو این نت رو داشته باشه چه نه.',
          'So let us count. Imagine that sand falls for as long as the voice sounds, always at the height where the voice is. Where the voice only passes through, hardly any sand piles up. Where it stays, or comes back to, a heap grows. Each heap is one of the notes of this singer, whether a piano has it or not.',
        ],
      ],
      demo: 'heaps',
      hint: [
        'به‌جای خواننده یه صدای ساده می‌شنوی. خط‌ها کلیدهای پیانو هستن. عددها می‌گن هر کلید چند تا بالاتر یا پایین‌تر از نت اصلیه، یعنی نتی که آهنگ بهش برمی‌گرده. دستگیره رو جلو ببر و ببین تپه‌ها چطور بالا می‌آن. یکیشون روی هیچ خطی نیست.',
        'You hear a plain tone in place of the singer. The lines are the keys of a piano. The numbers say how many keys above or below the home note they lie, the note to which the tune returns. Pull the slider along and see how the heaps grow. One of them is not on any line.',
      ],
      after: [
        [
          'صدا چند بار به جایی بین ۱ و ۲ برگشت، ولی روی خود ۱ یا ۲ نموند. و ببین وقتی صدا از یه نت به یه نت دیگه سُر می‌خوره چقدر کم شن می‌مونه: از همهٔ ارتفاع‌ها رد می‌شه و روی هیچ‌کدوم نمی‌مونه.',
          'The voice came back to a place between 1 and 2 several times, but never stayed on 1 or on 2. And see how little sand is left where the voice slides from one note to another: it passes through every height and stops at none.',
        ],
      ],
    },
    {
      title: ['محمود کریمی توی شور چی می‌خونه', 'What Mahmud Karimi sings in Shur'],
      guess: {
        prompt: [
          'یه نت بین دو تا کلیده. از کجا بفهمیم خواننده همین رو می‌خواسته، یا فقط خارج خونده؟',
          'A note lies between two keys. How can we tell whether the singer meant it, or was just out of tune?',
        ],
        options: [
          ['نتی که خارجه از کلید دورتره', 'A note that is out of tune lies further from the key'],
          ['نتی که خارجه زشته', 'A note that is out of tune sounds ugly'],
          [
            'اگه همین رو می‌خواسته، هر بار به همون‌جا برمی‌گرده',
            'If it was meant, the singer comes back to the same place every time',
          ],
          ['نمی‌شه فهمید', 'There is no way to tell'],
        ],
        answer: 2,
      },
      text: [
        [
          'کسی که می‌خواد نت یه کلید رو بخونه و نمی‌تونه، یه بار یه کم بالاتر می‌خونه و یه بار یه کم پایین‌تر. کسی که خودش یه نت بین دو تا کلید رو می‌خواد، هر بار همون رو می‌خونه. پس مهم نیست نت چقدر از کلید دوره. مهم اینه که هر بار همون‌جا باشه.',
          'Somebody who wants to sing the note of a key and cannot, sings a little too high one time and a little too low the next. Somebody who wants a note between two keys sings the same one every time. So it does not matter how far a note is from a key. What matters is that it is in the same place every time.',
        ],
        [
          'محمود کریمی استاد آواز بود و آواز همهٔ دستگاه‌ها رو خونده و ضبط کرده. ۱۵ تا از آوازهایی که توی شور خونده اندازه‌گیری شده. روی پیانو، اولین نت بالای نت اصلی یا ۱ کلید بالاتره یا ۲ کلید. نتی که کریمی می‌خوند به طور متوسط ۱.۴ کلید بالاتر بود، و از اونجا تا نت بعدی ۱.۵ کلید. و از یه آواز به یه آواز دیگه معمولاً کمتر از ۰.۱ کلید فرق می‌کرد. این خارج خوندن نیست. خودش همین نت رو می‌خواسته.',
          'Mahmud Karimi was a master who sang and recorded the avaz of every dastgah. Researchers have measured 15 pieces of his Shur. On a piano, the first note above the home note is either 1 key higher or 2. The one that Karimi sings was 1.4 keys higher on average, and from there it was 1.5 keys to the next. And from piece to piece it usually varied by less than 0.1 of a key. That is not singing out of tune. This is the note he wants.',
        ],
      ],
      demo: 'beside-keys',
      hint: [
        '۵ تا نت از آواز کریمی، کنار کلیدهای پیانو. روی یکی بزن تا بشنوی، بعد روی کلید کنارش.',
        '5 notes of his avaz, beside the keys of a piano. Touch one to hear it, and then the key beside it.',
      ],
      after: [
        [
          '۴ تا از این ۵ نت تقریباً روی یه کلید پیانو هستن. یکیشون نیست: ۱.۴. پیانو این نت رو نداره.',
          '4 of these 5 notes lie almost on a piano key. One does not: 1.4. A piano does not have this note.',
        ],
      ],
    },
    {
      title: ['چرا عدد دقیق نداریم', 'Why there is no exact number'],
      text: [
        [
          'علینقی وزیری برای نوشتن این نت‌ها دو تا علامت ساخت: *کُرُن* نت رو حدود نیم کلید پایین می‌آره، و *سُری* حدود نیم کلید بالا می‌بره.',
          'To write these notes down, Ali-Naqi Vaziri made two signs: *koron* lowers a note by about half a key, and *sori* raises it by about half a key.',
        ],
        [
          'ولی هیچ دو استادی این نت‌ها رو دقیقاً مثل هم نمی‌خونن. برای همون نتی که کریمی ۱.۴ کلید بالاتر می‌خونه، مهدی برکشلی ۱.۲ نوشته و خود وزیری ۱.۵. لازم نیست کسی اشتباه کرده باشه: این فاصله توی هر دستگاه و پیش هر استاد یه کم فرق می‌کنه.',
          'But no two masters sing these notes in exactly the same way. For the note that Karimi sings 1.4 keys higher, Mehdi Barkeshli wrote 1.2, and Vaziri himself 1.5. None of them need be wrong: this distance is a little different in every dastgah, and with every master.',
        ],
        [
          'برای همین اپ با جدول کار نمی‌کنه. نت‌ها رو از همون فایلی درمی‌آره که باز کردی، و صدای تو رو با همون خواننده مقایسه می‌کنه. اول کار می‌تونی تا ۰.۵ کلید باهاش فاصله داشته باشی، و این رو توی تنظیمات می‌شه عوض کرد. برای نت‌های بین دو تا کلید کمتره، وگرنه نزدیک‌ترین نت پیانو هم درست حساب می‌شد: برای ۱.۴ فقط ۰.۳ کلید.',
          'That is why the app does not work with a table. It takes the notes out of the very file that you have opened, and compares your voice with that singer. To begin with you may be up to 0.5 of a key away, and this can be changed in the settings. For notes between two keys it is less, or the nearest note of a piano would count as right too: for 1.4 it is only 0.3 of a key.',
        ],
      ],
    },
    {
      title: ['گوش هم باید عادت کنه', 'The ear has to get used to it too'],
      text: [
        [
          'انگار برای نوزاد ۶ ماهه هیچ موسیقی‌ای غریبه نیست. یه آزمایش این رو نشون داده: برای نوزادها آهنگ‌هایی با نت‌های اروپایی و آهنگ‌هایی با نت‌های جاوه پخش شد، و گاهی یه نت خارج بود. نوزادها توی هر دو تقریباً به یه اندازه متوجه می‌شدن. بزرگ‌ترها توی موسیقی‌ای بهتر متوجه می‌شدن که باهاش بزرگ شده بودن.',
          'To a baby of 6 months, it seems, no music is foreign. This has been tried: babies were played tunes with European notes and tunes with notes from Java, now and then with one that was off. The babies noticed it about equally well in both. Adults noticed it better in the music they had grown up with.',
        ],
        [
          'پس گوش با گذشت سال‌ها عادت می‌کنه. اگه بیشتر عمرت موسیقی غربی شنیده باشی، اولش این نت شور رو روی یکی از دو تا کلید کنارش می‌خونی. تقصیر گلوت نیست، گوش‌هات این‌طوری عادت کردن. و اگه بچه که بودی توی خونه‌تون آواز پخش می‌شد، شاید گوش‌هات هنوز یادشون باشه.',
          'So over the years the ear forms habits. If most of what you have heard in your life was Western music, you will at first sing this note of Shur on one of the two keys beside it. That is not your throat, it is the habit of your ear. And if avaz was played at home when you were small, perhaps your ear still remembers it.',
        ],
        [
          'عادت تازه هم می‌شه ساخت. موسیقی‌دان‌ها هم اولش فرق‌های این‌قدر کوچیک رو نمی‌شنون، ولی با تمرین زیاد می‌شنون. پس نت رو بین دو تا کلید کنارش گوش کن: کلید پایینی، خود نت، کلید بالایی، اون‌قدر که برات سه تا صدای جدا بشن. بعد همون رو با نت اصلی زیر صدا گوش کن. بعد بخون.',
          'New habits can be made too. Musicians who could not hear such small differences at first could hear them after much practice. So listen to the note between the two keys beside it: the lower key, the note itself, the upper key, until they are three separate sounds to you. Then listen to it with the home note underneath. Then sing it.',
        ],
        [
          'عددها رو فراموش کن. هیچ‌کس با فکر کردن به ۱.۴ آواز نمی‌خونه. همون چیزی رو بخون که شنیدی.',
          'Forget the numbers. Nobody sings avaz by thinking of 1.4. Sing what you heard.',
        ],
      ],
    },
  ],
  chain: [
    [
      'جای نت روی پیانو ثابته. روی تار می‌شه جابه‌جاش کرد.',
      'On a piano the place of a note is fixed. On a tar it can be moved.',
    ],
    [
      'صدای آدم نه پرده داره نه کلید. نت‌هاش همون جاهاییه که صدا می‌مونه و دوباره برمی‌گرده.',
      'A voice has neither frets nor keys. Its notes are the places where it stays, and to which it comes back.',
    ],
    [
      'اگه صدا هر بار به همون‌جا برگرده، یعنی خواننده همون رو می‌خواد، حتی اگه پیانو اون نت رو نداشته باشه.',
      'If the voice comes back to the same place every time, that is what the singer wants, even if a piano does not have this note.',
    ],
    [
      'این نت‌ها توی هر دستگاه و پیش هر استاد یه کم فرق می‌کنن. پس از خود خواننده یادشون می‌گیریم، نه از جدول.',
      'These notes differ a little in every dastgah and with every master. So they are learned from the singer, and not from a table.',
    ],
    [
      'گوش اگه به پیانو عادت کرده باشه، اولش این نت‌ها رو روی کلید کناری می‌شنوه. با گوش کردن عادت می‌کنه.',
      'An ear that is used to a piano at first hears these notes on the key beside them. It gets used to them by listening.',
    ],
  ],
  say: {
    prompt: [
      'یکی از دوست‌هات که پیانو می‌زنه آواز کریمی رو می‌شنوه و می‌گه: «این نت رو خارج می‌خونه، روی هیچ کلیدی نیست.» چه جوابی بهش می‌دی؟',
      'A friend who plays the piano hears Karimi and says: “He sings that note out of tune, it is on no key.” What do you answer?',
    ],
    points: [
      [
        'پیانو توی هر اکتاو فقط ۱۲ تا نت داره، و خواننده مجبور نیست همون‌ها رو بخونه',
        'A piano has only 12 notes in an octave, and a singer does not have to use them',
      ],
      [
        'نت‌های خواننده همون جاهاییه که صداش بهشون برمی‌گرده',
        'The notes of a singer are the places to which the voice comes back',
      ],
      [
        'توی آوازهای مختلف هر بار همون رو خونده، پس خودش همین رو می‌خواسته',
        'He sang the same one in piece after piece, so it is what he wanted',
      ],
      [
        'خارج خوندن یعنی یه بار بالاتر از نتی که می‌خوای و یه بار پایین‌تر',
        'Singing out of tune means being above the note you want one time, and below it the next',
      ],
    ],
  },
  questions: [
    {
      prompt: [
        'یه نوازنده قبل از اینکه توی یه دستگاه دیگه بزنه، یکی از پرده‌های تارش رو یه کم جابه‌جا می‌کنه. چرا؟',
        'Before playing in another dastgah, a player moves one of the frets of the tar a little. Why?',
      ],
      options: [
        ['تا صدای تار بلندتر بشه', 'To make the tar louder'],
        [
          'چون جای پرده نت رو می‌سازه، و این نت توی اون دستگاه یه جای دیگه‌ست',
          'The place of the fret makes the note, and in that dastgah this note lies elsewhere',
        ],
        ['تا نت‌ها مثل نت‌های پیانو بشن', 'To make the notes the same as those of a piano'],
        ['چون سیم شل شده', 'The string has gone slack'],
      ],
      answer: 1,
      explain: [
        'روی تار نت رو با گوش پیدا می‌کنن، نه با جدول.',
        'On a tar a note is found by ear, and not in a table.',
      ],
      because: [
        [
          'بلندی صدا به زور دست بستگی داره، نه به جای پرده.',
          'How loud it is depends on how hard you pluck, and not on the place of the fret.',
        ],
        NONE,
        [
          'برای این کار می‌شد پرده‌ها رو یه بار برای همیشه بست.',
          'For that the frets could be tied once and for all.',
        ],
        [
          'سیم شل رو از سر دسته سفت می‌کنن، نه با پرده.',
          'A slack string is tightened at the end of the neck, and not at a fret.',
        ],
      ],
    },
    {
      prompt: [
        'یه خواننده بارها ۶.۴ کلید بالاتر از نت اصلی می‌مونه، هر بار درست همون‌جا. این ۶.۴ چیه؟',
        'A singer stays 6.4 keys above the home note again and again, every time in the very same place. What is this 6.4?',
      ],
      options: [
        ['کلید ۶ که خارج خونده شده', 'Key 6, sung out of tune'],
        ['کلید ۷ که خارج خونده شده', 'Key 7, sung out of tune'],
        ['یکی از نت‌های این خواننده', 'One of the notes of this singer'],
        ['وسط سُر خوردن صدا', 'The middle of a slide'],
      ],
      answer: 2,
      explain: [
        'صدا هر بار به همون‌جا برمی‌گرده، و نت یعنی همین.',
        'The voice comes back to the same place every time, and that is what a note is.',
      ],
      because: [
        [
          'اون‌وقت گاهی بالاتر از ۶ بود و گاهی پایین‌تر از ۶.',
          'Then it would be above 6 at one time and below 6 at another.',
        ],
        [
          'اون‌وقت گاهی بالاتر از ۷ بود و گاهی پایین‌تر از ۷.',
          'Then it would be above 7 at one time and below 7 at another.',
        ],
        NONE,
        ['وقتی صدا سُر می‌خوره، جایی نمی‌مونه.', 'When a voice slides, it stays nowhere.'],
      ],
    },
    {
      prompt: [
        'وقتی صدا از یه نت به یه نت دیگه سُر می‌خوره، چرا تقریباً شنی جمع نمی‌شه؟',
        'When the voice slides from one note to another, why does hardly any sand pile up?',
      ],
      options: [
        ['چون آروم‌تر خونده می‌شه', 'It is sung more softly'],
        [
          'چون از ارتفاع‌های زیادی رد می‌شه و روی هیچ‌کدوم نمی‌مونه',
          'It passes through many heights and stays at none',
        ],
        ['چون سُر خوردن غلطه و حساب نمی‌شه', 'Sliding is a mistake and is not counted'],
        ['چون اون‌قدر تنده که شنیده نمی‌شه', 'It is too quick to be heard'],
      ],
      answer: 1,
      explain: [
        'شن نشون می‌ده صدا هر جا چقدر مونده. وقتی سُر می‌خوره، وقتش کمه و همون رو هم بین همهٔ ارتفاع‌ها پخش می‌کنه.',
        'The sand shows how much time the voice spent at each place. A slide has little time, and spreads it over all the heights.',
      ],
      because: [
        [
          'بلند یا آروم بودن صدا اینجا مهم نیست، فقط زمان مهمه.',
          'Loud or soft makes no difference here, only time does.',
        ],
        NONE,
        [
          'سُر خوردن هم جزو آواز حساب می‌شه. غلط نیست.',
          'Sliding is part of avaz. It is no mistake.',
        ],
        ['خیلی خوب شنیده می‌شه.', 'It can be heard very well.'],
      ],
    },
    {
      prompt: [
        'خواننده ۱.۴ کلید بالاتر از نت اصلی می‌خونه و تو ۱ کلید بالاتر خوندی. اجازه داری تا ۰.۵ کلید فاصله داشته باشی. اپ چی می‌گه؟',
        'The singer is 1.4 keys above the home note, and you sang 1 key above it. You may be up to 0.5 of a key away. What does the app say?',
      ],
      options: [
        ['درسته، چون ۰.۴ از ۰.۵ کمتره', 'Right, because 0.4 is less than 0.5'],
        ['پایین بود', 'Too low'],
        ['بالا بود', 'Too high'],
        ['هیچی، چون این نت‌ها حساب نمی‌شن', 'Nothing, because such notes do not count'],
      ],
      answer: 1,
      explain: [
        'برای نت‌های بین دو تا کلید اپ کمتر اجازه می‌ده: اینجا ۰.۳ کلید. وگرنه نت پیانو به‌جای نت خواننده درست حساب می‌شد.',
        'For notes between two keys the app allows less: here 0.3 of a key. Otherwise the note of a piano would count as right in place of the singer’s.',
      ],
      because: [
        ['این برای نت‌هاییه که نزدیک یه کلید هستن.', 'That holds for notes that lie near a key.'],
        NONE,
        ['۱ از ۱.۴ کمتره.', '1 is less than 1.4.'],
        ['حساب می‌شن، حتی با دقت بیشتر.', 'They do count, and with even more care.'],
      ],
    },
    {
      prompt: [
        'می‌خوای اون نت شور رو بخونی، ولی همیشه یکی از دو تا کلید کنارش رو می‌خونی. چی بیشتر کمک می‌کنه؟',
        'You want to sing that note of Shur, but you always end up on one of the two keys beside it. What helps the most?',
      ],
      options: [
        [
          'نت رو بین دو تا کلید کنارش گوش کنی، تا برات سه تا صدای جدا بشن',
          'To listen to it between the two keys beside it, until they are three separate sounds to you',
        ],
        ['بلندتر بخونی', 'To sing louder'],
        ['عدد ۱.۴ رو حفظ کنی', 'To learn the number 1.4 by heart'],
        [
          'این نت رو کنار بذاری تا بقیه درست بشن',
          'To leave this note out until all the others are right',
        ],
      ],
      answer: 0,
      explain: [
        'این گوش توئه که می‌بردت روی کلید کناری. گلوت می‌تونه هر جا بمونه.',
        'It is the ear that takes you to the key beside it. Your throat can stop anywhere.',
      ],
      because: [
        NONE,
        [
          'فقط صدات بلندتر می‌شه. گوش‌هات باز می‌برنت روی همون کلید.',
          'That only makes you louder. Your ear still takes you to the same key.',
        ],
        [
          'با عدد نمی‌شه خوند. نت رو باید شنید.',
          'Nobody can sing from a number. A note has to be heard.',
        ],
        ['اون‌وقت گوش‌هات هیچ‌وقت بهش عادت نمی‌کنن.', 'Then your ear never gets used to it.'],
      ],
    },
  ],
  limits: [
    'این‌ها نت‌های یه خواننده توی یه دستگاهه، و بقیهٔ خواننده‌ها یه کم جور دیگه می‌خونن. تپه فقط نشون می‌ده صدا به کجا برگشته، نه اینکه چرا: ممکنه کسی از روی عادت یه نت رو همیشه یه کم بالا بخونه. اینکه چی قشنگه رو استاد می‌دونه، نه اپ. و اگه یه ساز همراه خواننده بزنه، اپ نت‌ها رو درست پیدا نمی‌کنه.',
    'These are the notes of one singer in one dastgah, and other singers sing them a little differently. A heap only shows where a voice came back to, and not why: somebody may always sing one note a little high out of habit. What is beautiful a master knows, and not the app. And where an instrument plays along with the singer, the app does not find the notes properly.',
  ],
  sources: [
    {
      text: 'Shafiei (2021), An analysis of Iranian music intervals based on pitch histogram',
      doi: '10.48550/arXiv.2108.01283',
    },
    {
      text: 'Poorhaydari (2023), Empirical evaluation of intervals and fretting systems in Persian art music. Analytical Approaches to World Musics 11/2',
      url: 'https://journal.iftawm.org/previous/poorhaydari/',
    },
    {
      text: 'Lynch, Eilers, Oller and Urbano (1990), Innateness, experience, and music perception',
      doi: '10.1111/j.1467-9280.1990.tb00213.x',
    },
    {
      text: 'Burns and Ward (1978), Categorical perception: phenomenon or epiphenomenon. Evidence from experiments in the perception of melodic musical intervals',
      doi: '10.1121/1.381737',
    },
  ],
  builds: ['cents', 'voice'],
};

const TAHRIR: LessonInFarsi = {
  id: 'tahrir',
  // ganjoor.net, Hafez, ghazal 486.
  beyt: {
    halves: ['بلبل ز شاخ سرو به گلبانگ پهلوی', 'می‌خواند دوش درس مقامات معنوی'],
    en: 'Last night the nightingale on the cypress branch, in its Pahlavi song, was reciting the lesson of the spirit’s stations.',
    by: ['حافظ', 'Hafez'],
  },
  title: ['تحریر چیه', 'What tahrir is'],
  short: ['تحریر', 'Tahrir'],
  gist: [
    'کلمه‌های شعر تموم می‌شه، ولی آواز نه: صدا روی «آ» می‌مونه و پشت سر هم یه لحظه بالا می‌پره و برمی‌گرده.',
    'The words of the poem are over, but the avaz is not: the voice stays on “ah”, and again and again it leaps up for an instant and is back.',
  ],
  opening: [
    'شعر تموم شده، ولی خواننده هنوز می‌خونه. روی «آ» مونده و مثل بلبل چهچهه می‌زنه. نه کلمه‌ای هست و نه نفس تازه‌ای، ولی تک‌تک نت‌ها رو می‌شنوی. صدا هر ثانیه چند بار می‌پره، و آخرش درست روی همون نتی می‌شینه که باید. چطور این‌قدر می‌پره و گم نمی‌شه؟',
    'The poem is over, but the singer is still singing. The voice has stayed on “ah”, and warbles like a nightingale. There is no word in it and no fresh breath, but you hear every single note. The voice leaps several times a second, and in the end it settles on exactly the right one. How can it leap so much and not get lost?',
  ],
  steps: [
    {
      title: ['تحریر بعد از کلمه‌ها می‌آد', 'Tahrir comes after the words'],
      text: [
        [
          'آواز با شعر شروع می‌شه. خواننده نصف یه بیت رو آروم می‌خونه، تا هر کلمه‌ش به گوش برسه. بعد کلمه‌ها تموم می‌شن، ولی حال شعر هنوز هست. تحریر معمولاً همین‌جا می‌آد: خواننده همون حال رو بدون کلمه ادامه می‌ده.',
          'Avaz begins with a poem. The singer sings half a line of it calmly, so that every word can be heard. Then the words are over, but the feeling of the poem is still there. That is where tahrir usually comes: the singer goes on with that feeling, without words.',
        ],
        [
          'محمدرضا شجریان نوشته که نصف قشنگی آواز به تحریره. ولی همون‌جا هشدار داده که تحریر نباید معنی شعر رو بپوشونه، و زیادیش از ارزش آواز کم می‌کنه. عبدالقادر مراغی حدود ۶۰۰ سال پیش همین رو گفته بود: تحریر برای آواز مثل نمک برای غذاست.',
          'Mohammad-Reza Shajarian wrote that half the beauty of avaz is in tahrir. But in the same place he warns that it must not cover the meaning of the poem, and that too much of it lowers the worth of the avaz. Abd al-Qadir Maraghi had said the same about 600 years ago: tahrir is to avaz what salt is to food.',
        ],
      ],
    },
    {
      title: ['پرش صدا نت‌ها رو از هم جدا می‌کنه', 'The leap of the voice keeps the notes apart'],
      guess: {
        prompt: [
          'تحریر روی «آ» خونده می‌شه و وسطش نفس تازه‌ای نیست. پس وقتی یه نت دو بار پشت سر هم می‌آد، چطور دو تا نت شنیده می‌شه؟',
          'Tahrir is sung on “ah”, with no fresh breath in the middle. So when a note comes twice in a row, how can it be heard as two?',
        ],
        options: [
          ['دومی رو بلندتر می‌خونن', 'The second one is sung louder'],
          [
            'بینشون صدا یه لحظه بالا می‌پره و برمی‌گرده',
            'Between them the voice leaps up for an instant and is back',
          ],
          ['دومی رو یه کم پایین‌تر می‌خونن', 'The second one is sung a little lower'],
          [
            'دو تا نت شنیده نمی‌شه، یه نت طولانی می‌شه',
            'It is not heard as two, it becomes one long note',
          ],
        ],
        answer: 1,
      },
      text: [
        [
          'توی کلمه‌ها، حرف‌ها نت‌ها رو از هم جدا می‌کنن. بگو «بلبل»: لب‌هات دو بار بسته می‌شه و دو تیکه صدا می‌شنوی. ولی وقتی «آ» می‌گی، چیزی بسته نمی‌شه. اگه یه نت رو دو بار پشت سر هم روی «آ» بخونی، مثل یه نت طولانی شنیده می‌شه.',
          'In words it is the letters that keep the notes apart. Say “bolbol”, nightingale: your lips close twice, and you hear two pieces of sound. But when you say “ah”, nothing closes. Sing one note twice in a row on “ah”, and it is heard as one long note.',
        ],
        [
          'پس باید یه چیزی بینشون بیاد. توی تحریر، صدا یه لحظه بالا می‌پره و روی نت بعدی پایین می‌آد. مثل تسبیحه: نت‌ها دونه‌هاش هستن، و پرش اون نخیه که یه لحظه بین دو تا دونه دیده می‌شه.',
          'So something has to come between them. In tahrir the voice leaps up for an instant, and comes down on the next note. It is like a tasbih: the notes are the beads, and the leap is the thread that shows for an instant between two of them.',
        ],
      ],
      demo: 'flips',
      hint: [
        'یه نت کشیده، یه بار با تحریر و یه بار با ویبراتو (تاب خوردن صدا توی آواز غربی). اول شکلشون رو ببین، بعد آهسته‌شون کن و گوش کن.',
        'One held note, once with tahrir and once with vibrato, the swinging of the voice in Western singing. Look at their shapes first. Then slow them down and listen.',
      ],
      after: [
        [
          'ویبراتو تحریر نیست. توی ویبراتو صدا نرم دور نت تاب می‌خوره. صدای ۱۰ تا خوانندهٔ کلاسیک غربی اندازه‌گیری شده: به طور متوسط ۰.۷ کلید پیانو به هر طرف می‌رفت، هر ثانیه ۶ بار. توی تحریر، صدا یه‌دفعه بالا می‌پره و خیلی بالاتر می‌ره.',
          'Vibrato is not tahrir. In vibrato the voice swings softly around the note. The voices of 10 Western classical singers were measured: they went 0.7 of a piano key to either side on average, 6 times a second. In tahrir the voice leaps up all at once, and goes much higher.',
        ],
      ],
    },
    {
      title: ['صدا می‌پره، سُر نمی‌خوره', 'The voice leaps, it does not slide'],
      guess: {
        prompt: [
          'فرض کن تارهای صوتیت یه لحظه نازک بشن، بدون اینکه شل‌تر یا سفت‌تر بشن. صدات چی می‌شه؟',
          'Suppose that for an instant your vocal folds become thin, without getting slacker or tighter. What happens to your voice?',
        ],
        options: [
          ['همون‌جا می‌مونه', 'It stays where it is'],
          ['بالا می‌پره', 'It leaps up'],
          ['پایین می‌افته', 'It drops down'],
          ['قطع می‌شه', 'It stops'],
        ],
        answer: 1,
      },
      text: [
        [
          'به سیم‌های تار نگاه کن. سیم کلفت کُند می‌لرزه و صداش پایینه. سیم نازک تند می‌لرزه و صداش بالاست. توی گلوی تو هم دو تا تار هست، تارهای صوتی. باز و بسته می‌شن و هر بار یه کم هوا رد می‌کنن.',
          'Look at the strings of a tar. The thick string swings slowly and sounds low. The thin string swings fast and sounds high. In your throat there are two strings as well. Farsi calls them just that, the *tars* of the voice, and English calls them vocal folds. They open and close, and each time let a little air through.',
        ],
        [
          'تارهای صوتی دو جور می‌لرزن. با صدای معمولی خودت بگو «آ»: تارها کلفت می‌شن و محکم به هم می‌خورن. به این می‌گن صدای پُر. حالا همون رو بالا و سبک بگو، انگار داری ادای یه بچه رو درمی‌آری: تارها نازک می‌شن و فقط لبه‌هاشون می‌لرزه. به این می‌گن صدای نازک. توی انگلیسی به این دو تا می‌گن chest voice و falsetto.',
          'They can swing in two ways. Say “ah” in your ordinary voice: the folds are thick and meet firmly. That is the full voice. Now say it high and light, as if you were imitating a child: the folds have become thin, and only their edges swing. That is the thin voice. English calls the two chest voice and falsetto.',
        ],
        [
          'بین این دو تا چیزی نیست: یا اینه یا اون، مثل چراغ که یا روشنه یا خاموش. برای همین صدا می‌پره. صدای پسرها هم وقتی دورگه می‌شه همین‌طوری می‌پره، ولی دست خودشون نیست. خوانندهٔ آواز یاد گرفته که دست خودش باشه.',
          'There is nothing between the two: it is the one or the other, like a light that is either on or off. That is why the voice leaps. The voices of boys leap in the same way when they break, but they cannot help it. A singer of avaz has learned to do it at will.',
        ],
      ],
    },
    {
      title: [
        'این توی گلوی خود شجریان اندازه‌گیری شده',
        'It was measured in Shajarian’s own throat',
      ],
      text: [
        [
          'یه آزمایشگاه توی پاریس دو تا صفحهٔ کوچیک روی گلوی شجریان گذاشت که نشون می‌ده تارهای صوتی کی به هم می‌خورن. همین کار رو با شاگردش سولماز بدری هم کرد. با هر پرش، تارها توی ۲ یا ۳ لرزش از صدای پُر به صدای نازک می‌رفتن و بعد یه کم نرم‌تر برمی‌گشتن. صدای نازک فقط ۲۵ تا ۸۰ میلی‌ثانیه طول می‌کشید (۱ ثانیه ۱۰۰۰ میلی‌ثانیه‌ست).',
          'In a laboratory in Paris two small plates were put on Shajarian’s throat that show when the vocal folds meet. The same was done with Solmaz Badri, who had learned from him. In every leap the folds went from the full voice to the thin one within 2 or 3 vibrations, and then came back a little more softly. The thin voice lasted only 25 to 80 milliseconds (1 second is 1000 milliseconds).',
        ],
        [
          'پرش‌ها همه یه اندازه نبودن. بدری هر بار حدود ۴ کلید پیانو بالا می‌پرید. شجریان گاهی ۳ کلید می‌پرید و گاهی ۱۰ کلید، هر جور که آهنگ می‌خواست.',
          'The leaps were not all of the same size. Badri leapt up by about 4 piano keys each time. Shajarian went up by 3 keys at one time and by 10 at another, as the tune would have it.',
        ],
        [
          'حالا جواب سؤال اول معلوم می‌شه. نت بالا مهم نیست، هر جا که باشه. نتی مهمه که صدا روش پایین می‌آد، و خواننده اون رو با صدای پُر می‌خونه و همیشه توی گوششه. صدا می‌پره، ولی خواننده می‌دونه کجا فرود می‌آد.',
          'Now the answer to the first question is clear. The high note does not matter, wherever it lies. What matters is the note on which the voice comes down, and that one the singer sings in the full voice, and has in the ear all the time. The voice leaps, but the singer knows where it will land.',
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
          'چند تا الگو پشت سر هم یه جمله می‌سازن، یه جملهٔ بدون کلمه. ولی این هم اندازه داره: شجریان می‌گه اگه یه الگو بیشتر از ۳ بار تکرار بشه، شنونده خسته می‌شه.',
          'A few patterns in a row make a phrase, a phrase without words. But there is a measure to this too: if a pattern comes more than 3 times, says Shajarian, the listener gets tired.',
        ],
      ],
    },
    {
      title: ['از گوش تندتره، پس آهسته‌ش کن', 'It is faster than the ear, so slow it down'],
      text: [
        [
          'پلک زدن دست‌کم ۱۰۰ میلی‌ثانیه طول می‌کشه. پرش صدا از اون هم کوتاه‌تره: می‌شنوی که یه چیزی شد، ولی نمی‌شنوی چی شد. و چیزی رو که نشنیدی نمی‌تونی بخونی.',
          'The blink of an eye takes at least 100 milliseconds. The leap of a voice is shorter still: you hear that something happened, but you do not hear what. And what you have not heard you cannot sing.',
        ],
        [
          'پس آهسته‌ش کن. اگه ۴ برابر آهسته‌تر بشه، ۴۰ میلی‌ثانیه می‌شه ۱۶۰ میلی‌ثانیه، و این رو می‌شه شنید. صفحهٔ گرامافون رو که آهسته‌تر بچرخونی، صدا پایین هم می‌آد. اینجا نه: جمله کش می‌آد، ولی هر نت سر جای خودش می‌مونه.',
          'So slow it down. Where it is 4 times as slow, 40 milliseconds become 160, and that can be heard. Turn a gramophone record more slowly, and the voice gets lower as well. Not here: the phrase is stretched, but every note stays where it is.',
        ],
      ],
    },
    {
      title: ['از کجا شروع کنی و کی بس کنی', 'Where to begin, and when to stop'],
      text: [
        [
          'راحت بشین. نفس خیلی عمیق لازم نیست: شجریان می‌گه اگه سه‌چهارم ریه پر بشه کافیه، و هر چی کمتر فوت کنی بهتره. دهنت رو زیاد باز نکن، اندازهٔ یه انگشت. و زور نزن: وقتی زور می‌زنی، تارهای صوتی کلفت می‌مونن و صدا نمی‌پره.',
          'Sit comfortably. You need no very deep breath: lungs that are three quarters full are enough, says Shajarian, and the less you blow the better. Do not open your mouth wide, a finger’s width will do. And do not push: when you push, the vocal folds stay thick, and the voice does not leap.',
        ],
        [
          'اول جایی رو پیدا کن که صدات خودش از پُر به نازک می‌ره: روی «آ» از پایین شروع کن و آروم بالا برو، تا جایی که صدا یه‌دفعه عوض بشه. نزدیک همون‌جا یه نت رو نگه دار و بذار صدا دو بار بپره. بعد استراحت کن. دو تا پرش راحت از بیست تا پرش زورکی بهتره.',
          'First find the place where your voice goes from full to thin by itself: begin low on “ah” and go up gently, until the voice suddenly changes. Near that place hold one note, and let the voice leap twice. Then rest. Two easy leaps are better than twenty forced ones.',
        ],
        [
          'اپ فقط می‌شمره که صدای خواننده چند بار پریده و صدای تو چند بار. نمی‌گه درست بود یا غلط، چون این رو فقط گوش استاد می‌فهمه. کسی که خودش بلده و صدای تو رو می‌شنوه، توی یه ساعت بیشتر از هر صفحه‌ای بهت یاد می‌ده.',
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
      'شعر تموم می‌شه و خواننده روی «آ» ادامه می‌ده. تحریر همینه.',
      'The poem is over, and the singer goes on, on “ah”. That is tahrir.',
    ],
    [
      'روی «آ» حرفی نیست که نت‌ها رو از هم جدا کنه. پرش صدا این کار رو می‌کنه.',
      'On “ah” there are no letters to keep the notes apart. The leap of the voice does it.',
    ],
    [
      'تارهای صوتی دو جور می‌لرزن، پُر و نازک، و بینشون چیزی نیست. برای همین صدا می‌پره و سُر نمی‌خوره.',
      'The vocal folds swing in two ways, full and thin, and there is nothing in between. That is why the voice leaps and does not slide.',
    ],
    [
      'نت بالا مهم نیست. نتی مهمه که روش پایین می‌آی.',
      'The high note does not matter. The one on which you come down does.',
    ],
    [
      'پرش صدا از پلک زدن هم کوتاه‌تره. پس اول آهسته گوش کن، بعد الگوش رو بشمار، بعد بخون.',
      'A leap is shorter than a blink. So first listen to it slowly, then count its pattern, then sing.',
    ],
    ['زور نزن. اگه سوخت، بس کن.', 'Do not push. If it burns, stop.'],
  ],
  say: {
    prompt: [
      'یکی از دوست‌هات برای اولین بار آواز می‌شنوه و می‌پرسه: «چرا صداش این‌طوری می‌پره؟» چه جوابی بهش می‌دی؟',
      'A friend hears avaz for the first time and asks: “Why does the voice leap like that?” What do you answer?',
    ],
    points: [
      [
        'صدای پسرها هم وقتی دورگه می‌شه همین‌طوری می‌پره، ولی خواننده این کار رو عمداً می‌کنه',
        'The voices of boys leap in the same way when they break, but the singer does it on purpose',
      ],
      [
        'تارهای صوتی یه لحظه نازک می‌شن، و تار نازک تندتر می‌لرزه. برای همین صدا بالا می‌پره',
        'For an instant the vocal folds become thin, and what is thin swings faster. That is why the voice leaps up',
      ],
      [
        'توی کمتر از ۱۰۰ میلی‌ثانیه برمی‌گرده، پس آهنگ گم نمی‌شه',
        'It is back in less than 100 milliseconds, so the tune is not lost',
      ],
      [
        'روی «آ» حرفی نیست، و همین پرش‌ها نت‌ها رو از هم جدا می‌کنن',
        'On “ah” there are no letters, and it is these leaps that keep the notes apart',
      ],
    ],
  },
  questions: [
    {
      prompt: [
        'توی تحریر، چرا صدا بالا می‌پره و پایین نمی‌افته؟',
        'In tahrir, why does the voice leap up, and not drop down?',
      ],
      options: [
        ['چون هوای بیشتری رد می‌شه', 'More air comes through'],
        [
          'چون تارهای صوتی نازک می‌شن، و تار نازک تندتر می‌لرزه',
          'The vocal folds become thin, and what is thin swings faster',
        ],
        ['چون دهن بازتر می‌شه', 'The mouth opens wider'],
        ['چون خود آهنگ بالا می‌ره', 'The tune itself goes up'],
      ],
      answer: 1,
      explain: [
        'مثل سیم‌های ساز: سیم نازک صدای بالا داره و سیم کلفت صدای پایین.',
        'It is as with the strings of an instrument: the thin one sounds high, and the thick one low.',
      ],
      because: [
        [
          'هوای بیشتر قبل از هر چیز صدا رو بلندتر می‌کنه.',
          'More air above all makes a voice louder.',
        ],
        NONE,
        [
          'دهن فقط شکل «آ» رو می‌سازه. بالا و پایین بودن صدا کار تارهای صوتیه.',
          'The mouth only shapes the “ah”. High and low are made by the vocal folds.',
        ],
        [
          'آهنگ پایین می‌مونه. صدا فقط یه لحظه روی نت بالاست.',
          'The tune stays below. The voice is on the high note only for an instant.',
        ],
      ],
    },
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
        'یه نت کشیده هر ثانیه ۶ بار نرم بالا و پایین می‌ره، کمتر از ۱ کلید پیانو به هر طرف. این چیه؟',
        'A held note goes softly up and down 6 times a second, by less than 1 piano key to either side. What is it?',
      ],
      options: [
        ['تحریر', 'Tahrir'],
        ['ویبراتو', 'Vibrato'],
        ['صدایی که داره دورگه می‌شه', 'A voice that is breaking'],
        ['رفتن از یه کلید پیانو به یه کلید دیگه', 'Going from one piano key to another'],
      ],
      answer: 1,
      explain: [
        'تاب می‌خوره و از نت دور نمی‌شه. تحریر می‌پره و خیلی بالاتر می‌ره.',
        'It swings, and does not go far from the note. Tahrir leaps, and goes much higher.',
      ],
      because: [
        [
          'توی تحریر صدا چند تا کلید بالا می‌پره و فوری برمی‌گرده.',
          'In tahrir the voice leaps up by several keys, and is back at once.',
        ],
        NONE,
        ['اون هم می‌پره، نرم نیست.', 'That leaps too, it is not soft.'],
        [
          'اون‌وقت دست‌کم ۱ کلید می‌شد، و نرم نبود.',
          'That would be 1 key at the least, and not soft.',
        ],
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
    'فقط صدای ۲ نفر این‌طوری اندازه‌گیری شده، و شاید بقیه جور دیگه‌ای بخونن. فقط از روی صدا نمی‌شه با اطمینان گفت تارهای صوتی چی کار می‌کنن: اپ هر چیزی رو که یه‌دفعه بالا بره و فوری برگرده یه پرش حساب می‌کنه. شماره‌ها و اسم‌ها از خود شجریانه، و همه این اسم‌ها رو به کار نمی‌برن.',
    'Only 2 people were measured in this way, and others may do it differently. From the sound alone nobody can say for certain what the vocal folds do: the app counts whatever goes up all at once and is back right away as a leap. The numbers and the names are Shajarian’s, and not everybody uses them.',
  ],
  sources: [
    {
      text: 'Mohammad-Reza Shajarian (2000), The vocal techniques of the music of Iran. Honar, no. 45',
      farsi: 'محمدرضا شجریان (۱۳۷۹)، تکنیک‌های آوازی موسیقی ایران. فصلنامهٔ هنر، شمارهٔ ۴۵',
      url: 'https://www.khabaronline.ir/news/1816945/',
    },
    {
      text: 'Castellengo, During and Henrich Bernardoni (2020), Electroglottographic assessment of tahrir, a Persian vocal technique. International Conference on Voice Physiology and Biomechanics',
      url: 'https://icvpb2020.sciencesconf.org/301552/ICVBP2020_tahrir_castellengo_final_EN_Dec.pdf',
    },
    {
      text: 'Encyclopaedia of the World of Islam, Tahrir (music): the words of Maraghi',
      farsi: 'دانشنامهٔ جهان اسلام، تحریر (موسیقی)',
      url: 'https://fa.wikifeqh.ir/%D8%AA%D8%AD%D8%B1%DB%8C%D8%B1_(%D9%85%D9%88%D8%B3%DB%8C%D9%82%DB%8C)',
    },
    {
      text: 'Roubeau, Henrich and Castellengo (2009), Laryngeal vibratory mechanisms: the notion of vocal register revisited',
      doi: '10.1016/j.jvoice.2007.10.014',
    },
    {
      text: 'Prame (1994), Measurements of the vibrato rate of ten singers',
      doi: '10.1121/1.410141',
    },
    {
      text: 'Prame (1997), Vibrato extent and intonation in professional Western lyric singing',
      doi: '10.1121/1.419735',
    },
    {
      text: 'Schiffman (2001), Sensation and Perception: the blink of an eye, 0.1 to 0.4 seconds, as given by BioNumbers',
      url: 'https://bionumbers.hms.harvard.edu/bionumber.aspx?id=100706',
    },
  ],
  builds: ['voice'],
};

const inEnglish = ([, en]: Both): string => en;

/** The English of a lesson, for whatever reads its texts and shows none of them in Farsi. */
function ofBoth(farsi: LessonInFarsi): Lesson {
  const { id, steps, say, questions, limits, sources, builds } = farsi;
  const all = (texts: readonly Both[]) => texts.map(inEnglish);
  return {
    id,
    title: inEnglish(farsi.title),
    short: inEnglish(farsi.short),
    gist: inEnglish(farsi.gist),
    opening: inEnglish(farsi.opening),
    steps: steps.map(({ title, guess, text, demo, hint, after }) => ({
      title: inEnglish(title),
      ...(guess && {
        guess: { ...guess, prompt: inEnglish(guess.prompt), options: all(guess.options) },
      }),
      text: all(text),
      ...(demo && { demo }),
      ...(hint && { hint: inEnglish(hint) }),
      ...(after && { after: all(after) }),
    })),
    chain: all(farsi.chain),
    say: { prompt: inEnglish(say.prompt), points: all(say.points) },
    questions: questions.map(({ prompt, options, answer, explain, because }) => ({
      prompt: inEnglish(prompt),
      options: all(options),
      answer,
      explain: inEnglish(explain),
      ...(because && { because: all(because) }),
    })),
    ...(limits && { limits: inEnglish(limits) }),
    ...(sources && { sources }),
    builds,
    farsi,
  };
}

export const AVAZ_LESSONS: readonly Lesson[] = [BETWEEN_KEYS, TAHRIR].map(ofBoth);
