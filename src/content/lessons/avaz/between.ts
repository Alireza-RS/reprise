// How a note can lie between two keys of a piano.

import { NONE } from './both';
import type { LessonInFarsi } from '../types';

export const BETWEEN_KEYS: LessonInFarsi = {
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
    'یه نوازنده تارش رو برمی‌داره و یه نت می‌زنه. گوش می‌کنه، یکی از نخ‌هایی رو که دور دسته ساز بسته شده یه کم جابه‌جا می‌کنه، دوباره می‌زنه و سر تکون می‌ده: حالا درست شد. ولی اگه کنارش پیانو بود، این نت رو روی هیچ کلیدی پیدا نمی‌کردی. پس از کجا می‌دونه که درسته؟',
    'A player picks up a tar and plays a note. They listen, move one of the threads that are tied around the neck a little, play it again, and nod: now it is right. But if there were a piano beside them, you would not find this note on any of its keys. So how do they know that it is right?',
  ],
  steps: [
    {
      title: ['نت‌های تار رو می‌شه جابه‌جا کرد', 'The notes of a tar can be moved'],
      text: [
        [
          'انگشتت رو بذار روی سیم: حالا فقط یه تیکه کوتاه‌تر از سیم می‌لرزه. هر چی این تیکه کوتاه‌تر باشه، تندتر می‌لرزه، و هر چی تندتر بلرزه، صدا بالاتره. نخ‌هایی که دور دسته تار بسته شده نشون می‌ده انگشتت کجا بره. به این نخ‌ها می‌گن *پرده*.',
          'Put a finger on the string: now only a shorter piece of it swings. The shorter this piece, the faster it swings, and the faster it swings, the higher it sounds. The threads tied around the neck of the tar show where the finger goes. They are called *parde*, frets.',
        ],
        [
          'روی تار معمولا توی هر اکتاو ۱۷ یا ۱۸ تا پرده می‌بندن، و هیچ قانونی جای دقیقشون رو تعیین نکرده. هر نوازنده با گوش خودش می‌بنده، و بعضی‌ها وقتی می‌خوان توی یه دستگاه دیگه بزنن جابه‌جاشون می‌کنن. (دستگاه یعنی یه خانواده از آهنگ‌ها که نت‌های خودش رو داره.)',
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
      demo: 'avaz-sand',
      hint: [
        '۳ نفس از سه‌گاه. خط‌ها کلیدهای پیانو هستن، و عددها می‌گن هر کلید چند تا بالاتر یا پایین‌تر از نت اصلیه. گوش کن و ببین شن کجا جمع می‌شه.',
        '3 breaths of Segah. The lines are the keys of a piano, and the numbers say how many keys above or below the home note they lie. Listen, and see where the sand piles up.',
      ],
      after: [
        [
          'سه تا تپه بزرگ. یکی روی نت اصلیه. دو تای دیگه روی هیچ خطی نیستن: یکی وسط ۱ و ۲، یکی وسط ۳ و ۴. صدا بارها به همون‌جاها برگشت. و جایی که سُر می‌خوره تقریبا شنی نمی‌مونه.',
          'Three large heaps. One is on the home note. The other two are not on any line: one is in the middle between 1 and 2, one in the middle between 3 and 4. The voice came back to those places again and again. And where it slides, hardly any sand is left.',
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
          'کسی که می‌خواد نت یه کلید رو بخونه و نمی‌تونه، یه بار یه کم بالاتر می‌خونه و یه بار یه کم پایین‌تر. کسی که خودش یه نت بین دو تا کلید رو می‌خواد، هر بار همون رو می‌خونه. مهم این نیست که نت چقدر از کلید دوره. مهم اینه که هر بار همون‌جا باشه.',
          'Somebody who wants to sing the note of a key and cannot, sings a little too high one time and a little too low the next. Somebody who wants a note between two keys sings the same one every time. What matters is not how far a note is from a key, but that it is in the same place every time.',
        ],
        [
          'محمود کریمی استاد آواز بود و آواز همه دستگاه‌ها رو خونده و ضبط کرده. ۱۵ تا از آوازهایی که توی شور خونده اندازه‌گیری شده. روی پیانو، اولین نت بالای نت اصلی یا ۱ کلید بالاتره یا ۲ کلید. نتی که کریمی می‌خوند به طور متوسط ۱.۴ کلید بالاتر بود، و از اونجا تا نت بعدی ۱.۵ کلید. و از یه آواز به یه آواز دیگه معمولا کمتر از ۰.۱ کلید فرق می‌کرد. خودش همین نت رو می‌خواسته.',
          'Mahmud Karimi was a master who sang and recorded the avaz of every dastgah. Researchers have measured 15 pieces of his Shur. On a piano, the first note above the home note is either 1 key higher or 2. The one that Karimi sings was 1.4 keys higher on average, and from there it was 1.5 keys to the next. And from piece to piece it usually varied by less than 0.1 of a key. This is the note he wants.',
        ],
      ],
      demo: 'beside-keys',
      hint: [
        '۵ تا نت از آواز کریمی، کنار کلیدهای پیانو. روی یکی بزن تا بشنوی، بعد روی کلید کنارش.',
        '5 notes of his avaz, beside the keys of a piano. Touch one to hear it, and then the key beside it.',
      ],
      after: [
        [
          '۴ تا از این ۵ نت تقریبا روی یه کلید پیانو هستن. یکیشون نیست: ۱.۴. پیانو این نت رو نداره.',
          '4 of these 5 notes lie almost on a piano key. One does not: 1.4. A piano does not have this note.',
        ],
      ],
    },
    {
      title: ['پرکارترین نت سه‌گاه', 'The busiest note of Segah'],
      text: [
        [
          'حالا برگرد به سه‌گاهی که شنیدی. فرحناز صاحب‌قلم توی این آواز روی یه نت بیشتر از همه می‌مونه، حتی بیشتر از نت اصلی: ۳۱٪ از وقت. و این درست همون نتیه که پیانو نداره، ۳.۵ کلید بالاتر از نت اصلی.',
          'Now go back to the Segah that you heard. In this avaz Farahnaz Sahebghalam stays on one note more than on any other, even more than on the home note: for 31% of the time. And that is the very note that a piano does not have, 3.5 keys above the home note.',
        ],
      ],
      demo: 'avaz-between',
      hint: [
        'روی ۳.۵ بزن، بعد روی کلید ۳ و کلید ۴ کنارش. چند بار پشت سر هم.',
        'Press 3.5, and then key 3 and key 4 beside it. Do it several times in a row.',
      ],
      after: [
        [
          'روی پیانو باید هر بار یا ۳ رو می‌زدی یا ۴ رو. هر کدوم رو که بزنی، دیگه سه‌گاه نیست.',
          'On a piano you would have to play either 3 or 4 each time. Whichever you play, it is no longer Segah.',
        ],
      ],
    },
    {
      title: ['چرا عدد دقیق نداریم', 'Why there is no exact number'],
      text: [
        [
          'علینقی وزیری برای نوشتن این نت‌ها دو تا علامت ساخت: *کُرُن* نت رو حدود نیم کلید پایین می‌آره، و *سُری* حدود نیم کلید بالا می‌بره.',
          'To write these notes down, Ali-Naqi Vaziri made two signs: *koron* lowers a note by about half a key, and *sori* raises it by as much.',
        ],
        [
          'ولی هیچ دو استادی این نت‌ها رو دقیقا مثل هم نمی‌خونن. برای همون نتی که کریمی ۱.۴ کلید بالاتر می‌خونه، مهدی برکشلی ۱.۲ نوشته و خود وزیری ۱.۵. توی هر دستگاه هم یه کم فرق می‌کنه.',
          'But no two masters sing these notes in exactly the same way. For the note that Karimi sings 1.4 keys higher, Mehdi Barkeshli wrote 1.2, and Vaziri himself 1.5. And it differs from dastgah to dastgah.',
        ],
        [
          'برای همین اینجا جدولی در کار نیست: نت‌ها از همون فایلی درمی‌آن که باز کردی، و صدای تو با همون خواننده مقایسه می‌شه.',
          'So the app does not work with a table: it takes the notes out of the file you have opened, and compares your voice with that singer.',
        ],
      ],
      demo: 'avaz-two-singers',
      hint: [
        'دو نفر، هر دو توی شور. نتی رو بزن که بین دو تا کلیده. بعد خواننده رو عوض کن و دوباره بزنش.',
        'Two people in Shur. Press the note between two keys, then change the singer and press it again.',
      ],
      after: [
        [
          'فرحناز صاحب‌قلم ۱.۲ کلید بالاتر از نت اصلی می‌خوندش و محمد معتمدی ۱.۳: دو تا صدا، دو تا شعر، و تقریبا همون یه جا. اگه خارج بود، هر کی یه جای دیگه می‌خوندش.',
          'With Farahnaz Sahebghalam it lies 1.2 keys above the home note, with Mohammad Motamedi 1.3: two voices, two poems, and nearly the same place. Out of tune, each would sing it somewhere else.',
        ],
      ],
    },
    {
      title: ['گوش هم باید عادت کنه', 'The ear has to get used to it too'],
      text: [
        [
          'انگار برای نوزاد ۶ ماهه هیچ موسیقی‌ای غریبه نیست. یه آزمایش این رو نشون داده: برای نوزادها آهنگ‌هایی با نت‌های اروپایی و آهنگ‌هایی با نت‌های جاوه پخش شد، و گاهی یه نت خارج بود. نوزادها توی هر دو تقریبا به یه اندازه متوجه می‌شدن. بزرگ‌ترها توی موسیقی‌ای بهتر متوجه می‌شدن که باهاش بزرگ شده بودن.',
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
        'وقتی صدا از یه نت به یه نت دیگه سُر می‌خوره، چرا تقریبا شنی جمع نمی‌شه؟',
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
        'شن نشون می‌ده صدا هر جا چقدر مونده. وقتی سُر می‌خوره، وقتش کمه و همون رو هم بین همه ارتفاع‌ها پخش می‌کنه.',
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
        'خواننده ۱.۴ کلید بالاتر از نت اصلی می‌خونه و تو ۱ کلید بالاتر خوندی. اجازه داری تا ۰.۵ کلید فاصله داشته باشی. چه جوابی می‌گیری؟',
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
        'برای نت‌های بین دو تا کلید این اجازه کمتره: اینجا ۰.۳ کلید. وگرنه نت پیانو به‌جای نت خواننده درست حساب می‌شد.',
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
    'این‌ها نت‌های یه خواننده توی یه دستگاهه، و بقیه خواننده‌ها یه کم جور دیگه می‌خونن. تپه فقط نشون می‌ده صدا به کجا برگشته، نه اینکه چرا: ممکنه کسی از روی عادت یه نت رو همیشه یه کم بالا بخونه. اینکه چی قشنگه رو استاد می‌دونه، نه برنامه. و اگه یه ساز همراه خواننده بزنه، نت‌ها درست پیدا نمی‌شن. اول کار می‌تونی تا ۰.۵ کلید با خواننده فاصله داشته باشی، و این رو توی تنظیمات می‌شه عوض کرد. برای نت‌های بین دو تا کلید کمتره، وگرنه نزدیک‌ترین نت پیانو هم درست حساب می‌شد: برای ۱.۴ فقط ۰.۳ کلید.',
    'These are the notes of one singer in one dastgah, and other singers sing them a little differently. A heap only shows where a voice came back to, and not why: somebody may always sing one note a little high out of habit. What is beautiful a master knows, and not the app. And where an instrument plays along with the singer, the app does not find the notes properly. To begin with you may be up to 0.5 of a key away from the singer, which can be changed in the settings. For notes between two keys it is less, or the nearest note of a piano would count as right too: for 1.4 it is only 0.3 of a key.',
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
    {
      text: 'Mohammad Motamedi, Monajat, the recordings',
      farsi: 'محمد معتمدی، آلبوم مناجات',
      url: 'https://mohammadmotamedi.com',
    },
  ],
  builds: ['cents', 'avaz-dastgah'],
};
