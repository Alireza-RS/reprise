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
  title: ['نت‌هایی که پیانو ندارد', 'The notes a piano does not have'],
  short: ['نت‌های بین کلیدها', 'Between the keys'],
  gist: [
    'نت‌های پیانو ثابت‌اند. خواننده می‌تواند بین دو کلید هم بخواند، و در آواز سنتی همین کار را می‌کند.',
    'The notes of a piano are fixed. A singer can also sing between two keys, and in traditional avaz that is just what happens.',
  ],
  opening: [
    'نوازنده‌ای تارش را برمی‌دارد و یک نت می‌زند. گوش می‌کند، یکی از نخ‌هایی را که دور دستهٔ ساز بسته شده کمی جابه‌جا می‌کند، دوباره می‌زند و سر تکان می‌دهد: حالا درست شد. ولی اگر کنارش پیانو بود، این نت را روی هیچ کلیدی پیدا نمی‌کردی. پس از کجا می‌داند که درست است؟',
    'A player picks up a tar and plays a note. They listen, move one of the threads that are tied around the neck a little, play it again, and nod: now it is right. But if there were a piano beside them, you would not find this note on any of its keys. So how do they know that it is right?',
  ],
  steps: [
    {
      title: ['نت‌های تار را می‌شود جابه‌جا کرد', 'The notes of a tar can be moved'],
      text: [
        [
          'انگشتت را روی سیم بگذار: حالا فقط تکهٔ کوتاه‌تری از سیم می‌لرزد. هر چه این تکه کوتاه‌تر باشد، تندتر می‌لرزد، و هر چه تندتر بلرزد، صدا بالاتر است. نخ‌هایی که دور دستهٔ تار بسته‌اند نشان می‌دهند انگشت کجا برود. به این نخ‌ها می‌گویند *پرده*.',
          'Put a finger on the string: now only a shorter piece of it swings. The shorter this piece, the faster it swings, and the faster it swings, the higher it sounds. The threads tied around the neck of the tar show where the finger goes. They are called *parde*, frets.',
        ],
        [
          'روی تار معمولاً در هر اکتاو ۱۷ یا ۱۸ پرده بسته‌اند، و هیچ قانونی جای دقیقشان را تعیین نکرده. هر نوازنده با گوش خودش می‌بندد، و بعضی‌ها وقتی می‌خواهند در دستگاه دیگری بزنند جابه‌جایشان می‌کنند. (دستگاه یعنی یک خانوادهٔ آهنگ که نت‌های خودش را دارد.)',
          'On a tar there are usually 17 or 18 of them in an octave, and no law says exactly where they go. Every player ties them by ear, and some move them before playing in another dastgah. (Dastgah means a family of tunes that has its own notes.)',
        ],
        [
          'پیانو این‌طور نیست. هر اکتاوش ۱۲ کلید دارد، سفید و سیاه با هم، و از هر کلید تا کلید بعدی همیشه یک اندازه فاصله است. این خیلی به درد می‌خورد: از هر کلیدی شروع کنی، آهنگ همان آهنگ است. ولی بین دو کلید هیچ چیزی نیست. پیانو مثل پله است: یا روی این پله‌ای یا روی آن یکی.',
          'A piano is different. Each of its octaves has 12 keys, white and black together, and from every key to the next it is always equally far. That is very useful: a tune stays the same tune from whichever key you begin. But between two keys there is nothing. A piano is like a staircase: you stand on this step or on that one.',
        ],
      ],
    },
    {
      title: ['صدای آدم نه پرده دارد نه کلید', 'A voice has neither frets nor keys'],
      guess: {
        prompt: [
          'صدای آدم هر جا که بخواهد می‌ایستد. پس از کجا بفهمیم خواننده چه نت‌هایی می‌خواند؟',
          'A voice can stop wherever it likes. So how could we find out which notes a singer sings?',
        ],
        options: [
          [
            'برای هر لحظه نزدیک‌ترین کلید پیانو را بنویسیم',
            'Write down the nearest piano key for every moment',
          ],
          [
            'ببینیم صدا کجا می‌ماند و به کجا برمی‌گردد',
            'See where the voice stays, and where it comes back to',
          ],
          [
            'بالاترین و پایین‌ترین نت را بگیریم و بینشان را مساوی تقسیم کنیم',
            'Take the highest and the lowest note, and divide the distance equally',
          ],
          [
            'نمی‌شود: بدون کلید نتی در کار نیست',
            'It cannot be done: without keys there are no notes',
          ],
        ],
        answer: 1,
      },
      text: [
        [
          'صدا می‌تواند نرم از پایین تا بالا برود، مثل وقتی که سوت می‌زنی. در گلو پله‌ای نیست. ولی خواننده همین‌طوری بالا و پایین نمی‌رود: به یک نت می‌رسد، روی آن می‌ماند، می‌رود، و بعد درست به همان نت برمی‌گردد.',
          'A voice can glide smoothly from low to high, as when you whistle. There are no steps in a throat. But a singer does not just wander up and down: the voice arrives at a note, stays on it, leaves, and later comes back to the very same note.',
        ],
        [
          'پس بیا بشماریم. فرض کن تا وقتی صدا می‌آید شن می‌ریزد، همیشه در همان ارتفاعی که صدا هست. جایی که صدا فقط رد می‌شود، شن زیادی جمع نمی‌شود. جایی که صدا می‌ماند یا به آن برمی‌گردد، یک تپه درست می‌شود. هر تپه یکی از نت‌های این خواننده است، چه پیانو آن را داشته باشد چه نه.',
          'So let us count. Imagine that sand falls for as long as the voice sounds, always at the height where the voice is. Where the voice only passes through, hardly any sand piles up. Where it stays, or comes back to, a heap grows. Each heap is one of the notes of this singer, whether a piano has it or not.',
        ],
      ],
      demo: 'heaps',
      hint: [
        'به‌جای خواننده یک صدای ساده می‌شنوی. خط‌ها کلیدهای پیانو هستند. عددها می‌گویند هر کلید چند تا بالاتر یا پایین‌تر از نت اصلی است، یعنی نتی که آهنگ به آن برمی‌گردد. دستگیره را جلو ببر و ببین تپه‌ها چطور بالا می‌آیند. یکی از آن‌ها روی هیچ خطی نیست.',
        'You hear a plain tone in place of the singer. The lines are the keys of a piano. The numbers say how many keys above or below the home note they lie, the note to which the tune returns. Pull the slider along and see how the heaps grow. One of them is not on any line.',
      ],
      after: [
        [
          'صدا چند بار به جایی بین ۱ و ۲ برگشت، ولی روی خود ۱ یا ۲ نماند. و ببین وقتی صدا از نتی به نت دیگر سُر می‌خورد چقدر کم شن می‌ماند: از همهٔ ارتفاع‌ها رد می‌شود و روی هیچ‌کدام نمی‌ایستد.',
          'The voice came back to a place between 1 and 2 several times, but never stayed on 1 or on 2. And see how little sand is left where the voice slides from one note to another: it passes through every height and stops at none.',
        ],
      ],
    },
    {
      title: ['محمود کریمی در شور چه می‌خواند', 'What Mahmud Karimi sings in Shur'],
      guess: {
        prompt: [
          'نتی بین دو کلید است. از کجا بفهمیم خواننده همین را می‌خواسته، یا فقط خارج خوانده؟',
          'A note lies between two keys. How can we tell whether the singer meant it, or was just out of tune?',
        ],
        options: [
          [
            'نتی که خارج است از کلید دورتر است',
            'A note that is out of tune lies further from the key',
          ],
          ['نتی که خارج است زشت است', 'A note that is out of tune sounds ugly'],
          [
            'اگر همین را می‌خواسته، هر بار به همان‌جا برمی‌گردد',
            'If it was meant, the singer comes back to the same place every time',
          ],
          ['نمی‌شود فهمید', 'There is no way to tell'],
        ],
        answer: 2,
      },
      text: [
        [
          'کسی که می‌خواهد نت یک کلید را بخواند و نمی‌تواند، یک بار کمی بالاتر می‌خواند و یک بار کمی پایین‌تر. کسی که خودش نتی بین دو کلید را می‌خواهد، هر بار همان را می‌خواند. پس مهم نیست نت چقدر از کلید دور است. مهم این است که هر بار همان‌جا باشد.',
          'Somebody who wants to sing the note of a key and cannot, sings a little too high one time and a little too low the next. Somebody who wants a note between two keys sings the same one every time. So it does not matter how far a note is from a key. What matters is that it is in the same place every time.',
        ],
        [
          'محمود کریمی استاد آواز بود و آواز همهٔ دستگاه‌ها را خوانده و ضبط کرده. پژوهشگرها ۱۵ تکه از شور او را اندازه گرفته‌اند. روی پیانو، اولین نت بالای نت اصلی یا ۱ کلید بالاتر است یا ۲ کلید. نتی که کریمی می‌خواند به طور میانگین ۱.۴ کلید بالاتر بود، و از آنجا تا نت بعدی ۱.۵ کلید. و از تکه‌ای به تکهٔ دیگر کمتر از ۰.۱ کلید فرق می‌کرد. این خارج خواندن نیست. او همین نت را می‌خواهد.',
          'Mahmud Karimi was a master who sang and recorded the avaz of every dastgah. Researchers have measured 15 pieces of his Shur. On a piano, the first note above the home note is either 1 key higher or 2. The one that Karimi sings was 1.4 keys higher on average, and from there it was 1.5 keys to the next. And from piece to piece it varied by less than 0.1 of a key. That is not singing out of tune. This is the note he wants.',
        ],
      ],
      demo: 'beside-keys',
      hint: [
        '۵ نت از آواز او، کنار کلیدهای پیانو. روی یکی بزن تا بشنوی، بعد روی کلید کنارش.',
        '5 notes of his avaz, beside the keys of a piano. Touch one to hear it, and then the key beside it.',
      ],
      after: [
        [
          '۴ تا از این ۵ نت تقریباً روی یک کلید پیانو هستند. یکی نیست: ۱.۴. پیانو این نت را ندارد.',
          '4 of these 5 notes lie almost on a piano key. One does not: 1.4. A piano does not have this note.',
        ],
      ],
    },
    {
      title: ['چرا عدد دقیقی در کار نیست', 'Why there is no exact number'],
      text: [
        [
          'علینقی وزیری برای نوشتن این نت‌ها دو علامت ساخت: *کُرُن* نت را حدود نیم کلید پایین می‌آورد، و *سُری* حدود نیم کلید بالا می‌برد.',
          'To write these notes down, Ali-Naqi Vaziri made two signs: *koron* lowers a note by about half a key, and *sori* raises it by about half a key.',
        ],
        [
          'ولی دو استاد این نت‌ها را دقیقاً مثل هم نمی‌خوانند. برای همان نتی که کریمی ۱.۴ کلید بالاتر می‌خواند، مهدی برکشلی ۱.۲ نوشته و خود وزیری ۱.۵. لازم نیست هیچ‌کدام اشتباه کرده باشند: این فاصله در هر دستگاه و پیش هر استاد کمی فرق می‌کند.',
          'But no two masters sing these notes in exactly the same way. For the note that Karimi sings 1.4 keys higher, Mehdi Barkeshli wrote 1.2, and Vaziri himself 1.5. None of them need be wrong: this distance is a little different in every dastgah, and with every master.',
        ],
        [
          'برای همین اپ با جدول کار نمی‌کند. نت‌ها را از همان فایلی درمی‌آورد که باز کرده‌ای، و صدای تو را با همان خواننده مقایسه می‌کند. اول کار می‌توانی تا ۰.۵ کلید با او فاصله داشته باشی، و این را در تنظیمات می‌شود عوض کرد. برای نت‌های بین دو کلید کمتر است، وگرنه نزدیک‌ترین نت پیانو هم درست حساب می‌شد: برای ۱.۴ فقط ۰.۳ کلید.',
          'That is why the app does not work with a table. It takes the notes out of the very file that you have opened, and compares your voice with that singer. To begin with you may be up to 0.5 of a key away, and this can be changed in the settings. For notes between two keys it is less, or the nearest note of a piano would count as right too: for 1.4 it is only 0.3 of a key.',
        ],
      ],
    },
    {
      title: ['گوش هم باید عادت کند', 'The ear has to get used to it too'],
      text: [
        [
          'انگار برای نوزاد ۶ ماهه هیچ موسیقی‌ای غریبه نیست. این را آزمایش کرده‌اند: برای نوزادها آهنگ‌هایی با نت‌های اروپایی و آهنگ‌هایی با نت‌های جاوه پخش کردند، و گاهی یک نت را خارج زدند. نوزادها در هر دو تقریباً به یک اندازه متوجه شدند. بزرگ‌ترها در موسیقی‌ای بهتر متوجه شدند که با آن بزرگ شده بودند.',
          'To a baby of 6 months, it seems, no music is foreign. This has been tried: babies were played tunes with European notes and tunes with notes from Java, now and then with one that was off. The babies noticed it about equally well in both. Adults noticed it better in the music they had grown up with.',
        ],
        [
          'پس گوش با گذشت سال‌ها عادت می‌کند. اگر بیشتر عمرت موسیقی غربی شنیده باشی، اول این نت شور را روی یکی از دو کلید کنارش می‌خوانی. این از گلویت نیست، از عادت گوشت است. و اگر وقتی بچه بودی در خانه‌تان آواز پخش می‌شد، شاید گوشت هنوز یادش باشد.',
          'So over the years the ear forms habits. If most of what you have heard in your life was Western music, you will at first sing this note of Shur on one of the two keys beside it. That is not your throat, it is the habit of your ear. And if avaz was played at home when you were small, perhaps your ear still remembers it.',
        ],
        [
          'عادت تازه هم می‌شود ساخت. موسیقی‌دان‌هایی که اول فرق‌های این‌قدر کوچک را نمی‌شنیدند، با تمرین زیاد شنیدند. پس نت را بین دو کلید کنارش گوش کن: کلید پایینی، خود نت، کلید بالایی، آن‌قدر که برایت سه صدای جدا شوند. بعد همان را با نت اصلی زیر صدا گوش کن. بعد بخوان.',
          'New habits can be made too. Musicians who could not hear such small differences at first could hear them after much practice. So listen to the note between the two keys beside it: the lower key, the note itself, the upper key, until they are three separate sounds to you. Then listen to it with the home note underneath. Then sing it.',
        ],
        [
          'عددها را فراموش کن. هیچ‌کس با فکر کردن به ۱.۴ آواز نمی‌خواند. همان چیزی را بخوان که شنیدی.',
          'Forget the numbers. Nobody sings avaz by thinking of 1.4. Sing what you heard.',
        ],
      ],
    },
  ],
  chain: [
    [
      'جای نت روی پیانو ثابت است. روی تار می‌شود جابه‌جایش کرد.',
      'On a piano the place of a note is fixed. On a tar it can be moved.',
    ],
    [
      'صدای آدم نه پرده دارد نه کلید. نت‌هایش جاهایی است که صدا می‌ماند و به آن برمی‌گردد.',
      'A voice has neither frets nor keys. Its notes are the places where it stays, and to which it comes back.',
    ],
    [
      'اگر صدا هر بار به همان‌جا برگردد، خواننده همان را می‌خواهد، حتی اگر پیانو آن نت را نداشته باشد.',
      'If the voice comes back to the same place every time, that is what the singer wants, even if a piano does not have this note.',
    ],
    [
      'این نت‌ها در هر دستگاه و پیش هر استاد کمی فرق می‌کنند. پس آن‌ها را از خود خواننده یاد می‌گیریم، نه از جدول.',
      'These notes differ a little in every dastgah and with every master. So they are learned from the singer, and not from a table.',
    ],
    [
      'گوش اگر به پیانو عادت کرده باشد، اول این نت‌ها را روی کلید کناری می‌شنود. با گوش کردن عادت می‌کند.',
      'An ear that is used to a piano at first hears these notes on the key beside them. It gets used to them by listening.',
    ],
  ],
  say: {
    prompt: [
      'دوستی که پیانو می‌زند آواز کریمی را می‌شنود و می‌گوید: «این نت را خارج می‌خواند، روی هیچ کلیدی نیست.» چه جوابی به او می‌دهی؟',
      'A friend who plays the piano hears Karimi and says: “He sings that note out of tune, it is on no key.” What do you answer?',
    ],
    points: [
      [
        'پیانو در هر اکتاو فقط ۱۲ نت دارد، و خواننده مجبور نیست همان‌ها را بخواند',
        'A piano has only 12 notes in an octave, and a singer does not have to use them',
      ],
      [
        'نت‌های خواننده جاهایی است که صدایش به آن برمی‌گردد',
        'The notes of a singer are the places to which the voice comes back',
      ],
      [
        'او در تکه‌های مختلف هر بار همان را خوانده، پس خودش همین را می‌خواسته',
        'He sang the same one in piece after piece, so it is what he wanted',
      ],
      [
        'خارج خواندن یعنی یک بار بالاتر از نتی که می‌خواهی و یک بار پایین‌تر',
        'Singing out of tune means being above the note you want one time, and below it the next',
      ],
    ],
  },
  questions: [
    {
      prompt: [
        'نوازنده‌ای قبل از اینکه در دستگاه دیگری بزند، یکی از پرده‌های تارش را کمی جابه‌جا می‌کند. چرا؟',
        'Before playing in another dastgah, a player moves one of the frets of the tar a little. Why?',
      ],
      options: [
        ['تا صدای تار بلندتر شود', 'To make the tar louder'],
        [
          'چون جای پرده نت را می‌سازد، و این نت در آن دستگاه جای دیگری است',
          'The place of the fret makes the note, and in that dastgah this note lies elsewhere',
        ],
        ['تا نت‌ها مثل نت‌های پیانو شوند', 'To make the notes the same as those of a piano'],
        ['چون سیم شل شده', 'The string has gone slack'],
      ],
      answer: 1,
      explain: [
        'روی تار نت را با گوش پیدا می‌کنند، نه با جدول.',
        'On a tar a note is found by ear, and not in a table.',
      ],
      because: [
        [
          'بلندی صدا به زور دست بستگی دارد، نه به جای پرده.',
          'How loud it is depends on how hard you pluck, and not on the place of the fret.',
        ],
        NONE,
        [
          'برای این کار می‌شد پرده‌ها را یک بار برای همیشه بست.',
          'For that the frets could be tied once and for all.',
        ],
        [
          'سیم شل را از سر دسته سفت می‌کنند، نه با پرده.',
          'A slack string is tightened at the end of the neck, and not at a fret.',
        ],
      ],
    },
    {
      prompt: [
        'خواننده‌ای بارها ۶.۴ کلید بالاتر از نت اصلی می‌ماند، هر بار درست همان‌جا. این ۶.۴ چیست؟',
        'A singer stays 6.4 keys above the home note again and again, every time in the very same place. What is this 6.4?',
      ],
      options: [
        ['کلید ۶ که خارج خوانده شده', 'Key 6, sung out of tune'],
        ['کلید ۷ که خارج خوانده شده', 'Key 7, sung out of tune'],
        ['یکی از نت‌های این خواننده', 'One of the notes of this singer'],
        ['وسط سُر خوردن صدا', 'The middle of a slide'],
      ],
      answer: 2,
      explain: [
        'صدا هر بار به همان‌جا برمی‌گردد، و نت یعنی همین.',
        'The voice comes back to the same place every time, and that is what a note is.',
      ],
      because: [
        [
          'آن‌وقت گاهی بالاتر از ۶ بود و گاهی پایین‌تر از ۶.',
          'Then it would be above 6 at one time and below 6 at another.',
        ],
        [
          'آن‌وقت گاهی بالاتر از ۷ بود و گاهی پایین‌تر از ۷.',
          'Then it would be above 7 at one time and below 7 at another.',
        ],
        NONE,
        ['وقتی صدا سُر می‌خورد، جایی نمی‌ماند.', 'When a voice slides, it stays nowhere.'],
      ],
    },
    {
      prompt: [
        'وقتی صدا از نتی به نت دیگر سُر می‌خورد، چرا تقریباً شنی جمع نمی‌شود؟',
        'When the voice slides from one note to another, why does hardly any sand pile up?',
      ],
      options: [
        ['چون آرام‌تر خوانده می‌شود', 'It is sung more softly'],
        [
          'چون از ارتفاع‌های زیادی رد می‌شود و روی هیچ‌کدام نمی‌ماند',
          'It passes through many heights and stays at none',
        ],
        ['چون سُر خوردن غلط است و حساب نمی‌شود', 'Sliding is a mistake and is not counted'],
        ['چون آن‌قدر تند است که شنیده نمی‌شود', 'It is too quick to be heard'],
      ],
      answer: 1,
      explain: [
        'شن نشان می‌دهد صدا چقدر وقت در هر جا بوده. وقتی سُر می‌خورد، وقت کمی دارد و آن را بین همهٔ ارتفاع‌ها پخش می‌کند.',
        'The sand shows how much time the voice spent at each place. A slide has little time, and spreads it over all the heights.',
      ],
      because: [
        [
          'بلند یا آرام بودن صدا اینجا مهم نیست، فقط زمان مهم است.',
          'Loud or soft makes no difference here, only time does.',
        ],
        NONE,
        ['سُر خوردن جزو آواز است. غلط نیست.', 'Sliding is part of avaz. It is no mistake.'],
        ['خیلی خوب شنیده می‌شود.', 'It can be heard very well.'],
      ],
    },
    {
      prompt: [
        'خواننده ۱.۴ کلید بالاتر از نت اصلی می‌خواند و تو ۱ کلید بالاتر خوانده‌ای. اجازه داری تا ۰.۵ کلید فاصله داشته باشی. اپ چه می‌گوید؟',
        'The singer is 1.4 keys above the home note, and you sang 1 key above it. You may be up to 0.5 of a key away. What does the app say?',
      ],
      options: [
        ['درست است، چون ۰.۴ از ۰.۵ کمتر است', 'Right, because 0.4 is less than 0.5'],
        ['پایین بود', 'Too low'],
        ['بالا بود', 'Too high'],
        ['هیچ چیز، چون این نت‌ها حساب نمی‌شوند', 'Nothing, because such notes do not count'],
      ],
      answer: 1,
      explain: [
        'برای نت‌های بین دو کلید اپ کمتر اجازه می‌دهد: اینجا ۰.۳ کلید. وگرنه نت پیانو به‌جای نت خواننده درست حساب می‌شد.',
        'For notes between two keys the app allows less: here 0.3 of a key. Otherwise the note of a piano would count as right in place of the singer’s.',
      ],
      because: [
        ['این برای نت‌هایی است که نزدیک یک کلیدند.', 'That holds for notes that lie near a key.'],
        NONE,
        ['۱ از ۱.۴ کمتر است.', '1 is less than 1.4.'],
        ['حساب می‌شوند، حتی با دقت بیشتر.', 'They do count, and with even more care.'],
      ],
    },
    {
      prompt: [
        'می‌خواهی آن نت شور را بخوانی، ولی همیشه یکی از دو کلید کنارش را می‌خوانی. چه چیزی بیشتر کمک می‌کند؟',
        'You want to sing that note of Shur, but you always end up on one of the two keys beside it. What helps the most?',
      ],
      options: [
        [
          'نت را بین دو کلید کنارش گوش کنی، تا برایت سه صدای جدا شوند',
          'To listen to it between the two keys beside it, until they are three separate sounds to you',
        ],
        ['بلندتر بخوانی', 'To sing louder'],
        ['عدد ۱.۴ را حفظ کنی', 'To learn the number 1.4 by heart'],
        [
          'این نت را کنار بگذاری تا بقیه درست شوند',
          'To leave this note out until all the others are right',
        ],
      ],
      answer: 0,
      explain: [
        'گوش است که تو را روی کلید کناری می‌برد. گلویت می‌تواند هر جا بایستد.',
        'It is the ear that takes you to the key beside it. Your throat can stop anywhere.',
      ],
      because: [
        NONE,
        [
          'فقط صدایت بلندتر می‌شود. گوشت باز تو را به همان کلید می‌برد.',
          'That only makes you louder. Your ear still takes you to the same key.',
        ],
        [
          'با عدد نمی‌شود خواند. نت را باید شنید.',
          'Nobody can sing from a number. A note has to be heard.',
        ],
        ['آن‌وقت گوشت هیچ‌وقت به آن عادت نمی‌کند.', 'Then your ear never gets used to it.'],
      ],
    },
  ],
  limits: [
    'این‌ها نت‌های یک خواننده در یک دستگاه است، و خواننده‌های دیگر کمی جور دیگر می‌خوانند. تپه فقط نشان می‌دهد صدا به کجا برگشته، نه اینکه چرا: ممکن است کسی از روی عادت یک نت را همیشه کمی بالا بخواند. اینکه چه چیزی زیباست را استاد می‌داند، نه اپ. و اگر سازی همراه خواننده بزند، اپ نت‌ها را درست پیدا نمی‌کند.',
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
  title: ['تحریر چیست', 'What tahrir is'],
  short: ['تحریر', 'Tahrir'],
  gist: [
    'کلمه‌های شعر تمام می‌شود، ولی آواز نه: صدا روی «آ» می‌ماند و پشت سر هم یک لحظه بالا می‌پرد و برمی‌گردد.',
    'The words of the poem are over, but the avaz is not: the voice stays on “ah”, and again and again it leaps up for an instant and is back.',
  ],
  opening: [
    'شعر تمام شده، ولی خواننده هنوز می‌خواند. روی «آ» مانده و مثل بلبل چهچهه می‌زند. نه کلمه‌ای هست و نه نفس تازه‌ای، ولی تک‌تک نت‌ها را می‌شنوی. صدا در هر ثانیه چند بار می‌پرد، و آخرش درست روی همان نتی می‌نشیند که باید. چطور این‌قدر می‌پرد و گم نمی‌شود؟',
    'The poem is over, but the singer is still singing. The voice has stayed on “ah”, and warbles like a nightingale. There is no word in it and no fresh breath, but you hear every single note. The voice leaps several times a second, and in the end it settles on exactly the right one. How can it leap so much and not get lost?',
  ],
  steps: [
    {
      title: ['تحریر بعد از کلمه‌ها می‌آید', 'Tahrir comes after the words'],
      text: [
        [
          'آواز با شعر شروع می‌شود. خواننده نصف یک بیت را آرام می‌خواند، تا هر کلمه‌اش به گوش برسد. بعد کلمه‌ها تمام می‌شوند، ولی حال شعر هنوز هست. تحریر معمولاً همین‌جا می‌آید: خواننده همان حال را بدون کلمه ادامه می‌دهد.',
          'Avaz begins with a poem. The singer sings half a line of it calmly, so that every word can be heard. Then the words are over, but the feeling of the poem is still there. That is where tahrir usually comes: the singer goes on with that feeling, without words.',
        ],
        [
          'محمدرضا شجریان نوشته که نصف زیبایی آواز در تحریر است. ولی همان‌جا هشدار داده که تحریر نباید معنی شعر را بپوشاند، و زیادی‌اش از ارزش آواز کم می‌کند. عبدالقادر مراغی حدود ۶۰۰ سال پیش همین را گفته بود: تحریر برای آواز مثل نمک برای غذاست.',
          'Mohammad-Reza Shajarian wrote that half the beauty of avaz is in tahrir. But in the same place he warns that it must not cover the meaning of the poem, and that too much of it lowers the worth of the avaz. Abd al-Qadir Maraghi had said the same about 600 years ago: tahrir is to avaz what salt is to food.',
        ],
      ],
    },
    {
      title: ['پرش صدا نت‌ها را از هم جدا می‌کند', 'The leap of the voice keeps the notes apart'],
      guess: {
        prompt: [
          'تحریر روی «آ» است و وسطش نفس تازه‌ای نیست. پس وقتی یک نت دو بار پشت سر هم می‌آید، چطور دو نت شنیده می‌شود؟',
          'Tahrir is sung on “ah”, with no fresh breath in the middle. So when a note comes twice in a row, how can it be heard as two?',
        ],
        options: [
          ['دومی را بلندتر می‌خوانند', 'The second one is sung louder'],
          [
            'بینشان صدا یک لحظه بالا می‌پرد و برمی‌گردد',
            'Between them the voice leaps up for an instant and is back',
          ],
          ['دومی را کمی پایین‌تر می‌خوانند', 'The second one is sung a little lower'],
          [
            'دو نت شنیده نمی‌شود، یک نت طولانی می‌شود',
            'It is not heard as two, it becomes one long note',
          ],
        ],
        answer: 1,
      },
      text: [
        [
          'در کلمه‌ها، حرف‌ها نت‌ها را از هم جدا می‌کنند. بگو «بلبل»: لب‌هایت دو بار بسته می‌شود و دو تکه صدا می‌شنوی. ولی وقتی «آ» می‌گویی، چیزی بسته نمی‌شود. اگر یک نت را دو بار پشت سر هم روی «آ» بخوانی، مثل یک نت طولانی شنیده می‌شود.',
          'In words it is the letters that keep the notes apart. Say “bolbol”, nightingale: your lips close twice, and you hear two pieces of sound. But when you say “ah”, nothing closes. Sing one note twice in a row on “ah”, and it is heard as one long note.',
        ],
        [
          'پس باید چیزی بینشان بیاید. در تحریر، صدا یک لحظه بالا می‌پرد و روی نت بعدی پایین می‌آید. مثل تسبیح است: نت‌ها دانه‌ها هستند، و پرش آن نخی است که یک لحظه بین دو دانه دیده می‌شود.',
          'So something has to come between them. In tahrir the voice leaps up for an instant, and comes down on the next note. It is like a tasbih: the notes are the beads, and the leap is the thread that shows for an instant between two of them.',
        ],
      ],
      demo: 'flips',
      hint: [
        'یک نت کشیده، یک بار با تحریر و یک بار با ویبراتو (تاب خوردن صدا در آواز غربی). اول شکلشان را ببین، بعد آهسته‌شان کن و گوش کن.',
        'One held note, once with tahrir and once with vibrato, the swinging of the voice in Western singing. Look at their shapes first. Then slow them down and listen.',
      ],
      after: [
        [
          'ویبراتو تحریر نیست. در ویبراتو صدا نرم دور نت تاب می‌خورد. صدای ۱۰ خوانندهٔ کلاسیک غربی را اندازه گرفته‌اند: به طور میانگین ۰.۷ کلید پیانو به هر طرف می‌رفت، در هر ثانیه ۶ بار. در تحریر، صدا یک‌دفعه بالا می‌پرد و خیلی بالاتر می‌رود.',
          'Vibrato is not tahrir. In vibrato the voice swings softly around the note. The voices of 10 Western classical singers were measured: they went 0.7 of a piano key to either side on average, 6 times a second. In tahrir the voice leaps up all at once, and goes much higher.',
        ],
      ],
    },
    {
      title: ['صدا می‌پرد، سُر نمی‌خورد', 'The voice leaps, it does not slide'],
      guess: {
        prompt: [
          'فرض کن تارهای صوتی‌ات یک لحظه نازک شوند، بدون اینکه شل‌تر یا سفت‌تر شوند. صدایت چه می‌شود؟',
          'Suppose that for an instant your vocal folds become thin, without getting slacker or tighter. What happens to your voice?',
        ],
        options: [
          ['همان‌جا می‌ماند', 'It stays where it is'],
          ['بالا می‌پرد', 'It leaps up'],
          ['پایین می‌افتد', 'It drops down'],
          ['قطع می‌شود', 'It stops'],
        ],
        answer: 1,
      },
      text: [
        [
          'به سیم‌های تار نگاه کن. سیم کلفت کند می‌لرزد و صدایش پایین است. سیم نازک تند می‌لرزد و صدایش بالاست. در گلوی تو هم دو تار هست، تارهای صوتی. باز و بسته می‌شوند و هر بار کمی هوا رد می‌کنند.',
          'Look at the strings of a tar. The thick string swings slowly and sounds low. The thin string swings fast and sounds high. In your throat there are two strings as well. Farsi calls them just that, the *tars* of the voice, and English calls them vocal folds. They open and close, and each time let a little air through.',
        ],
        [
          'تارهای صوتی دو جور می‌لرزند. با صدای معمولی خودت بگو «آ»: تارها کلفت‌اند و محکم به هم می‌خورند. این صدای پُر است. حالا همان را بالا و سبک بگو، انگار داری ادای یک بچه را درمی‌آوری: تارها نازک شده‌اند و فقط لبه‌هایشان می‌لرزد. این صدای نازک است. در انگلیسی به این دو می‌گویند chest voice و falsetto.',
          'They can swing in two ways. Say “ah” in your ordinary voice: the folds are thick and meet firmly. That is the full voice. Now say it high and light, as if you were imitating a child: the folds have become thin, and only their edges swing. That is the thin voice. English calls the two chest voice and falsetto.',
        ],
        [
          'بین این دو چیزی نیست: یا این است یا آن، مثل چراغی که یا روشن است یا خاموش. برای همین صدا می‌پرد. صدای پسرها هم وقتی دورگه می‌شود همین‌طور می‌پرد، ولی دست خودشان نیست. خوانندهٔ آواز یاد گرفته که دست خودش باشد.',
          'There is nothing between the two: it is the one or the other, like a light that is either on or off. That is why the voice leaps. The voices of boys leap in the same way when they break, but they cannot help it. A singer of avaz has learned to do it at will.',
        ],
      ],
    },
    {
      title: [
        'این را در گلوی خود شجریان اندازه گرفته‌اند',
        'It was measured in Shajarian’s own throat',
      ],
      text: [
        [
          'در آزمایشگاهی در پاریس، دو صفحهٔ کوچک روی گلوی شجریان گذاشتند که نشان می‌دهد تارهای صوتی کی به هم می‌خورند. همین کار را با شاگردش سولماز بدری هم کردند. در هر پرش، تارها در ۲ یا ۳ لرزش از صدای پُر به صدای نازک می‌رفتند و بعد کمی نرم‌تر برمی‌گشتند. صدای نازک فقط ۲۵ تا ۸۰ هزارم ثانیه طول می‌کشید.',
          'In a laboratory in Paris two small plates were put on Shajarian’s throat that show when the vocal folds meet. The same was done with Solmaz Badri, who had learned from him. In every leap the folds went from the full voice to the thin one within 2 or 3 vibrations, and then came back a little more softly. The thin voice lasted only from 25 to 80 thousandths of a second.',
        ],
        [
          'پرش‌ها همه یک اندازه نبودند. بدری هر بار حدود ۴ کلید پیانو بالا می‌پرید. شجریان گاهی ۳ کلید می‌پرید و گاهی ۱۰ کلید، هر طور که آهنگ می‌خواست.',
          'The leaps were not all of the same size. Badri leapt up by about 4 piano keys each time. Shajarian went up by 3 keys at one time and by 10 at another, as the tune would have it.',
        ],
        [
          'حالا جواب سؤال اول معلوم می‌شود. نت بالا مهم نیست، هر جا که باشد. نتی مهم است که صدا روی آن پایین می‌آید، و آن را خواننده با صدای پُر می‌خواند و همیشه در گوشش دارد. صدا می‌پرد، ولی خواننده می‌داند کجا فرود می‌آید.',
          'Now the answer to the first question is clear. The high note does not matter, wherever it lies. What matters is the note on which the voice comes down, and that one the singer sings in the full voice, and has in the ear all the time. The voice leaps, but the singer knows where it will land.',
        ],
      ],
    },
    {
      title: ['تحریر هم الگو دارد', 'Tahrir has its patterns'],
      text: [
        [
          'شجریان تحریرها را با شماره توضیح می‌دهد. پایین‌ترین نت را ۱ می‌گیرد، بعدی را ۲ و بعدی را ۳. تحریرها از ۲ تا ۸ نت دارند، و خیلی‌هایشان اسم هم دارند: بلبلی، چکشی، زیر و رو، رفت و برگشت.',
          'Shajarian explains the kinds of tahrir with numbers. He calls the lowest note 1, the next one 2 and the next 3. They have from 2 to 8 notes, and many of them have names: the nightingale’s, the hammer’s, under and over, there and back.',
        ],
        [
          `چکشی را با انگشت روی میز بزن: ${pattern('۱۱۲')}، ${pattern('۱۱۲')}. حالا رفت و برگشت: ${pattern('۱۲۳۲')}، ${pattern('۱۲۳۲')}. و این یکی که از معروف‌ترین‌هاست: ${pattern('۱۲۳۲۲')}. هنوز نخوان، فقط بشمار. وقتی گوشت الگو را بشناسد، آن را در آوازهایی پیدا می‌کند که سال‌هاست می‌شنوی.`,
          `Tap the hammer’s on the table with a finger: ${pattern('112')}, ${pattern('112')}. Now there and back: ${pattern('1232')}, ${pattern('1232')}. And this one, which is among the best known: ${pattern('12322')}. Do not sing yet, only count. Once your ear knows a pattern, it will find it in avaz that you have been hearing for years.`,
        ],
        [
          'چند الگو پشت سر هم یک جمله می‌سازند، جمله‌ای بدون کلمه. ولی این هم اندازه دارد: شجریان می‌گوید اگر یک الگو بیشتر از ۳ بار تکرار شود، شنونده خسته می‌شود.',
          'A few patterns in a row make a phrase, a phrase without words. But there is a measure to this too: if a pattern comes more than 3 times, says Shajarian, the listener gets tired.',
        ],
      ],
    },
    {
      title: ['از گوش تندتر است، پس آهسته‌اش کن', 'It is faster than the ear, so slow it down'],
      text: [
        [
          'پلک زدن دست‌کم ۱۰۰ هزارم ثانیه طول می‌کشد. پرش صدا از آن هم کوتاه‌تر است: می‌شنوی که چیزی شد، ولی نمی‌شنوی چه شد. و چیزی را که نشنیده‌ای نمی‌توانی بخوانی.',
          'The blink of an eye takes at least 100 thousandths of a second. The leap of a voice is shorter still: you hear that something happened, but you do not hear what. And what you have not heard you cannot sing.',
        ],
        [
          'پس آهسته‌اش کن. اگر ۴ برابر آهسته‌تر شود، ۴۰ هزارم ثانیه می‌شود ۱۶۰ هزارم، و این را می‌شود شنید. صفحهٔ گرامافون را که آهسته‌تر بچرخانی، صدا پایین هم می‌آید. اینجا نه: جمله کش می‌آید، ولی هر نت سر جای خودش می‌ماند.',
          'So slow it down. Where it is 4 times as slow, 40 thousandths become 160, and that can be heard. Turn a gramophone record more slowly, and the voice gets lower as well. Not here: the phrase is stretched, but every note stays where it is.',
        ],
      ],
    },
    {
      title: ['از کجا شروع کنی و کی بس کنی', 'Where to begin, and when to stop'],
      text: [
        [
          'راحت بنشین. نفس خیلی عمیق لازم نیست: شجریان می‌گوید اگر سه‌چهارم ریه پر شود کافی است، و هر چه کمتر فوت کنی بهتر است. دهانت را زیاد باز نکن، به اندازهٔ یک انگشت. و زور نزن: وقتی زور می‌زنی، تارهای صوتی کلفت می‌مانند و صدا نمی‌پرد.',
          'Sit comfortably. You need no very deep breath: lungs that are three quarters full are enough, says Shajarian, and the less you blow the better. Do not open your mouth wide, a finger’s width will do. And do not push: when you push, the vocal folds stay thick, and the voice does not leap.',
        ],
        [
          'اول جایی را پیدا کن که صدایت خودش از پُر به نازک می‌رود: روی «آ» از پایین شروع کن و آرام بالا برو، تا جایی که صدا یک‌دفعه عوض شود. نزدیک همان‌جا یک نت را نگه دار و بگذار صدا دو بار بپرد. بعد استراحت کن. دو پرش راحت بهتر از بیست پرش با زور است.',
          'First find the place where your voice goes from full to thin by itself: begin low on “ah” and go up gently, until the voice suddenly changes. Near that place hold one note, and let the voice leap twice. Then rest. Two easy leaps are better than twenty forced ones.',
        ],
        [
          'اپ فقط می‌شمارد که صدای خواننده چند بار پریده و صدای تو چند بار. نمی‌گوید درست بود یا غلط، چون این را فقط گوش استاد می‌فهمد. کسی که خودش بلد است و صدای تو را می‌شنود، در یک ساعت بیشتر از هر صفحه‌ای به تو یاد می‌دهد.',
          'The app only counts how often the singer’s voice leapt, and how often yours did. It does not say whether that was right or wrong, because only the ear of a master can tell. Somebody who can do it, and hears you do it, will teach you more in an hour than any page.',
        ],
        [
          'اگر گلویت سوخت یا خراشید، برای امروز بس است.',
          'If your throat burns or scratches, that is enough for today.',
        ],
      ],
    },
  ],
  chain: [
    [
      'شعر تمام می‌شود و خواننده روی «آ» ادامه می‌دهد. تحریر همین است.',
      'The poem is over, and the singer goes on, on “ah”. That is tahrir.',
    ],
    [
      'روی «آ» حرفی نیست که نت‌ها را از هم جدا کند. پرش صدا این کار را می‌کند.',
      'On “ah” there are no letters to keep the notes apart. The leap of the voice does it.',
    ],
    [
      'تارهای صوتی دو جور می‌لرزند، پُر و نازک، و بینشان چیزی نیست. برای همین صدا می‌پرد و سُر نمی‌خورد.',
      'The vocal folds swing in two ways, full and thin, and there is nothing in between. That is why the voice leaps and does not slide.',
    ],
    [
      'نت بالا مهم نیست. نتی مهم است که روی آن پایین می‌آیی.',
      'The high note does not matter. The one on which you come down does.',
    ],
    [
      'پرش صدا از پلک زدن هم کوتاه‌تر است. پس اول آهسته گوش کن، بعد الگویش را بشمار، بعد بخوان.',
      'A leap is shorter than a blink. So first listen to it slowly, then count its pattern, then sing.',
    ],
    ['زور نزن. اگر سوخت، بس کن.', 'Do not push. If it burns, stop.'],
  ],
  say: {
    prompt: [
      'دوستی برای اولین بار آواز می‌شنود و می‌پرسد: «چرا صدایش این‌طور می‌پرد؟» چه جوابی به او می‌دهی؟',
      'A friend hears avaz for the first time and asks: “Why does the voice leap like that?” What do you answer?',
    ],
    points: [
      [
        'صدای پسرها هم وقتی دورگه می‌شود همین‌طور می‌پرد، ولی خواننده این کار را عمداً می‌کند',
        'The voices of boys leap in the same way when they break, but the singer does it on purpose',
      ],
      [
        'تارهای صوتی یک لحظه نازک می‌شوند، و تار نازک تندتر می‌لرزد. برای همین صدا بالا می‌پرد',
        'For an instant the vocal folds become thin, and what is thin swings faster. That is why the voice leaps up',
      ],
      [
        'در کمتر از ۱۰۰ هزارم ثانیه برمی‌گردد، پس آهنگ گم نمی‌شود',
        'It is back in less than 100 thousandths of a second, so the tune is not lost',
      ],
      [
        'روی «آ» حرفی نیست، و همین پرش‌ها نت‌ها را از هم جدا می‌کنند',
        'On “ah” there are no letters, and it is these leaps that keep the notes apart',
      ],
    ],
  },
  questions: [
    {
      prompt: [
        'در تحریر، چرا صدا بالا می‌پرد و پایین نمی‌افتد؟',
        'In tahrir, why does the voice leap up, and not drop down?',
      ],
      options: [
        ['چون هوای بیشتری رد می‌شود', 'More air comes through'],
        [
          'چون تارهای صوتی نازک می‌شوند، و تار نازک تندتر می‌لرزد',
          'The vocal folds become thin, and what is thin swings faster',
        ],
        ['چون دهان بازتر می‌شود', 'The mouth opens wider'],
        ['چون خود آهنگ بالا می‌رود', 'The tune itself goes up'],
      ],
      answer: 1,
      explain: [
        'مثل سیم‌های ساز: سیم نازک صدای بالا دارد و سیم کلفت صدای پایین.',
        'It is as with the strings of an instrument: the thin one sounds high, and the thick one low.',
      ],
      because: [
        ['هوای بیشتر بیش از همه صدا را بلندتر می‌کند.', 'More air above all makes a voice louder.'],
        NONE,
        [
          'دهان فقط شکل «آ» را می‌سازد. بالا و پایین بودن صدا کار تارهای صوتی است.',
          'The mouth only shapes the “ah”. High and low are made by the vocal folds.',
        ],
        [
          'آهنگ پایین می‌ماند. صدا فقط یک لحظه روی نت بالاست.',
          'The tune stays below. The voice is on the high note only for an instant.',
        ],
      ],
    },
    {
      prompt: [
        `در الگوی ${pattern('۱۲۳۲۲')}، چه چیزی دو نت آخر را از هم جدا می‌کند؟`,
        `In the pattern ${pattern('12322')}, what keeps the last two notes apart?`,
      ],
      options: [
        ['یک نفس تازه', 'A fresh breath'],
        ['پرش صدا بینشان', 'The leap of the voice between them'],
        ['یک کلمه از شعر', 'A word of the poem'],
        ['هیچ چیز، یک نت شنیده می‌شوند', 'Nothing, they are heard as one note'],
      ],
      answer: 1,
      explain: [
        'روی «آ» حرفی نیست که جدایشان کند. صدا می‌پرد و روی همان نت برمی‌گردد، پس دو نت می‌شنوی.',
        'On “ah” there is no letter to keep them apart. The voice leaps and comes back to the same note, so you hear two.',
      ],
      because: [
        ['هر ۵ نت با یک نفس خوانده می‌شوند.', 'All 5 notes are sung on one breath.'],
        NONE,
        ['کلمه‌ها قبل از تحریر تمام شده‌اند.', 'The words were over before tahrir began.'],
        ['بدون پرش همین می‌شد: یک نت طولانی.', 'Without the leap it would be so: one long note.'],
      ],
    },
    {
      prompt: [
        'یک نت کشیده در هر ثانیه ۶ بار نرم بالا و پایین می‌رود، کمتر از ۱ کلید پیانو به هر طرف. این چیست؟',
        'A held note goes softly up and down 6 times a second, by less than 1 piano key to either side. What is it?',
      ],
      options: [
        ['تحریر', 'Tahrir'],
        ['ویبراتو', 'Vibrato'],
        ['صدایی که دارد دورگه می‌شود', 'A voice that is breaking'],
        ['رفتن از یک کلید پیانو به کلید دیگر', 'Going from one piano key to another'],
      ],
      answer: 1,
      explain: [
        'تاب می‌خورد و از نت دور نمی‌شود. تحریر می‌پرد و خیلی بالاتر می‌رود.',
        'It swings, and does not go far from the note. Tahrir leaps, and goes much higher.',
      ],
      because: [
        [
          'در تحریر صدا چند کلید بالا می‌پرد و فوری برمی‌گردد.',
          'In tahrir the voice leaps up by several keys, and is back at once.',
        ],
        NONE,
        ['آن هم می‌پرد، نرم نیست.', 'That leaps too, it is not soft.'],
        [
          'آن‌وقت دست‌کم ۱ کلید می‌شد، و نرم نبود.',
          'That would be 1 key at the least, and not soft.',
        ],
      ],
    },
    {
      prompt: [
        'نت بالای یک پرش ۴۰ هزارم ثانیه طول می‌کشد. اگر ۴ برابر آهسته‌ترش کنی، چقدر طول می‌کشد؟',
        'The high note of a leap lasts 40 thousandths of a second. How long does it last when it is 4 times as slow?',
      ],
      options: [
        ['۱۰ هزارم', '10 thousandths'],
        ['۴۰ هزارم', '40 thousandths'],
        ['۸۰ هزارم', '80 thousandths'],
        ['۱۶۰ هزارم', '160 thousandths'],
      ],
      answer: 3,
      explain: [
        '۴ برابر آهسته‌تر یعنی ۴ برابر طولانی‌تر.',
        '4 times as slow means 4 times as long.',
      ],
      because: [
        ['آهسته‌تر یعنی طولانی‌تر، نه کوتاه‌تر.', 'Slower means longer, and not shorter.'],
        [
          'بالا یا پایین بودن نت عوض نمی‌شود، ولی زمانش عوض می‌شود.',
          'How high the note is does not change, but how long it lasts does.',
        ],
        ['این می‌شود ۲ برابر آهسته‌تر.', 'That would be 2 times as slow.'],
        NONE,
      ],
    },
    {
      prompt: [
        'می‌خواهی صدایت بپرد، ولی هر چه زور می‌زنی پایین می‌ماند. حالا چه کار می‌کنی؟',
        'You want your voice to leap, but however hard you push, it stays down. What do you try now?',
      ],
      options: [
        ['بیشتر زور می‌زنم', 'To push harder still'],
        ['اول یک نفس خیلی عمیق می‌گیرم', 'To take a very deep breath first'],
        [
          'آرام‌تر می‌خوانم، نزدیک جایی که صدایم خودش عوض می‌شود',
          'To sing more softly, near the place where my voice changes by itself',
        ],
        ['دهانم را می‌بندم', 'To shut my mouth'],
      ],
      answer: 2,
      explain: [
        'زور زدن تارهای صوتی را کلفت نگه می‌دارد، ولی برای پرش باید نازک شوند.',
        'Pushing keeps the vocal folds thick, and for a leap they have to become thin.',
      ],
      because: [
        [
          'با زور بیشتر، تارها باز هم کلفت می‌مانند.',
          'With more of it, the folds stay thick all the more.',
        ],
        ['هوای بیشتر یعنی فشار بیشتر روی تارها.', 'More air means more pressure on the folds.'],
        NONE,
        [
          'این اتفاق در گلو می‌افتد. دهان در آن نقشی ندارد.',
          'This happens in the throat. The mouth has no part in it.',
        ],
      ],
    },
  ],
  limits: [
    'فقط ۲ نفر را این‌طور اندازه گرفته‌اند، و شاید دیگران جور دیگری بخوانند. از روی صدا به‌تنهایی نمی‌شود با اطمینان گفت تارهای صوتی چه می‌کنند: اپ هر چیزی را که یک‌دفعه بالا برود و فوری برگردد یک پرش حساب می‌کند. شماره‌ها و اسم‌ها از شجریان است، و همه این اسم‌ها را به کار نمی‌برند.',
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
