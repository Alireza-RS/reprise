// The two lessons that belong to avaz, in Farsi and in English. Both are told
// from inside this music: the one begins with the frets of a tar, the other
// where the words of a poem stop. No Persian word takes an article in the
// English: it is what tahrir is, and not what a tahrir is.

import type { Both } from '../../app/farsi';
import type { Lesson, LessonInFarsi } from './types';

/** Where there is nothing to say of an answer: it is the right one. */
const NONE: Both = ['', ''];

const FRETS: LessonInFarsi = {
  id: 'between-keys',
  // ganjoor.net, Hafez, ghazal 145.
  beyt: {
    halves: ['چه راه می‌زند این مطرب مقام شناس', 'که در میان غزل قول آشنا آورد'],
    en: 'What melody is this minstrel playing, who knows the maqams so well, and in the middle of the ghazal brings in a song we know?',
    by: ['حافظ', 'Hafez'],
  },
  title: ['پرده‌هایی که پیانو ندارد', 'The notes a piano lacks'],
  short: ['پرده‌ها', 'Between the keys'],
  gist: [
    'پردهٔ تار را می‌شود جابه‌جا کرد، و صدا اصلاً پرده ندارد. نت‌های آواز جاهایی‌اند که صدا به آن‌ها برمی‌گردد.',
    'The frets of a tar can be moved, and a voice has none at all. The notes of avaz are the places to which the voice comes back.',
  ],
  opening: [
    'روی دستهٔ تار، پرده‌ها را با نخ بسته‌اند. نوازنده می‌نشیند، مضرابی می‌زند، گوش می‌دهد، یکی از پرده‌ها را به اندازهٔ یک مو سُر می‌دهد، دوباره می‌زند و سر تکان می‌دهد: حالا درست شد. با چه چیزی درست شد؟ اگر پیانویی آنجا بود، این نت را اصلاً نداشت.',
    'On the neck of a tar the frets are tied on with thread. The player sits down, plucks a string, listens, pushes one of the frets by a hair’s breadth, plucks again, and nods: now it is right. Right by what? If there were a piano in the room, it would not have this note at all.',
  ],
  steps: [
    {
      title: ['جای پرده، خود نت است', 'The place of a fret is the note itself'],
      text: [
        [
          'انگشتت را پشت پرده‌ای بگذار: حالا سیم فقط از آنجا تا خرک می‌لرزد. هرچه این تکه کوتاه‌تر، لرزشش تندتر، و هرچه تندتر، صدا زیرتر. پس جای پرده یعنی خود نت، و برای همین موسیقی‌دان‌های ما به خود نت هم *پرده* می‌گویند.',
          'Put a finger behind a fret: now the string swings only from there to the bridge. The shorter this piece, the faster it swings, and the faster it swings, the higher it sounds. So the place of a fret is the note itself, and that is why musicians of this tradition call the note, too, *parde*, a fret.',
        ],
        [
          'روی تار و سه‌تار معمولاً در هر اکتاو هفده یا هجده پرده بسته‌اند، و هیچ قانونی جایشان را تعیین نکرده است. هر کس با گوش خودش می‌بندد، و بعضی‌ها برای دستگاهی دیگر جابه‌جایشان می‌کنند.',
          'On a tar or a setar there are usually seventeen or eighteen of them in an octave, and no law says where they go. Everybody ties them by ear, and some move them for another dastgah.',
        ],
        [
          'پیانو تصمیمش را یک بار برای همیشه گرفته است: اکتاو به دوازده فاصلهٔ برابر بریده شده، هر کدام صد سِنت. معاملهٔ بدی نیست، چون از هر کلیدی شروع کنی آهنگ همان آهنگ است. بهایش هر چیزی است که میان دو کلید مانده. پیانو پلکان است: روی این پله می‌ایستی یا روی آن یکی، و میانشان جایی نیست.',
          'A piano has made up its mind once and for all: its octave is cut into twelve equal steps of a hundred cents each. That is no bad bargain, because a tune stays the same tune from whichever key you begin. The price is everything that lies between two keys. A piano is a staircase: you stand on this step or on that one, and there is no place in between.',
        ],
      ],
    },
    {
      title: ['صدا هیچ پرده‌ای ندارد', 'A voice has no frets at all'],
      guess: {
        prompt: [
          'صدا هر جا که بخواهد می‌ایستد. از کجا بفهمیم خواننده چه نت‌هایی دارد؟',
          'A voice can stop wherever it likes. How could we find out which notes a singer has?',
        ],
        options: [
          [
            'برای هر لحظه نزدیک‌ترین کلید پیانو را بنویسیم',
            'Write down the nearest key of a piano for every moment',
          ],
          [
            'ببینیم صدا کجا می‌ماند و به کجا برمی‌گردد',
            'See where the voice stays, and to where it comes back',
          ],
          [
            'بم‌ترین و زیرترین را بگیریم و میانشان را برابر تقسیم کنیم',
            'Take the lowest and the highest, and cut the distance into equal parts',
          ],
          ['نمی‌شود: بی‌پرده نتی در کار نیست', 'There is no way: without frets there are no notes'],
        ],
        answer: 1,
      },
      text: [
        [
          'تارهای صوتی را هر اندازه که بخواهی می‌شود کشید. توی گلو نه پرده‌ای هست و نه پله‌ای، فقط یک سراشیبی. ولی خواننده روی این سراشیبی پرسه نمی‌زند. می‌لغزد، می‌رسد، می‌ماند، می‌رود، و بعد درست به همان‌جا برمی‌گردد.',
          'The folds in a throat can be stretched by any amount. There are no frets in there and no steps, only a slope. But a singer does not stroll about on it. The voice slides, arrives, stays, goes, and later it comes back to the very same place.',
        ],
        [
          'پس بشمار. فرض کن تا وقتی صدا می‌آید، شن می‌ریزد، همیشه روی همان بلندی که صدا آنجاست. جایی که صدا فقط رد می‌شود، چیزی جمع نمی‌شود. جایی که می‌ماند و به آن برمی‌گردد، تپه‌ای بالا می‌آید. هر تپه یک پردهٔ این خواننده است، هر جا که باشد.',
          'So count. Let sand fall for as long as the voice sounds, always at the height where it is. Where the voice only passes through, hardly any sand comes down. Where it stays, and comes back to, a heap grows. Each heap is a note of this singer, wherever it stands.',
        ],
      ],
      demo: 'heaps',
      hint: [
        'به جای خواننده صدایی ساده می‌شنوی. خط‌ها کلیدهای پیانو هستند، به سِنت از خانه. دستگیره را جلو ببر و بالا آمدن تپه‌ها را تماشا کن. یکی از آن‌ها روی هیچ خطی نیست.',
        'A plain tone stands in for the voice. The lines are the keys of a piano, in cents from home. Pull the slider along and watch the heaps grow. One of them does not stand on a line.',
      ],
      after: [
        [
          'صدا بارها به جایی میان ۱۰۰ و ۲۰۰ برگشت، و هیچ‌وقت روی دو خط کنارش نماند. و ببین لغزش‌ها چه کم به جا گذاشته‌اند: لغزش از همهٔ بلندی‌ها رد می‌شود و روی هیچ‌کدام نمی‌ماند.',
          'The voice came back to a place between 100 and 200 again and again, and never stayed on the two lines beside it. And look how little the slides leave behind: a slide goes through every height there is and stays at none.',
        ],
      ],
    },
    {
      title: ['شور، به روایت محمود کریمی', 'Shur, as Mahmud Karimi sang it'],
      guess: {
        prompt: [
          'نتی را که میان دو کلید است از نتی که خارج خوانده شده چطور می‌شود شناخت؟',
          'How can you tell a note between two keys from a note that was sung off?',
        ],
        options: [
          ['آن‌که خارج است از کلید دورتر است', 'The one that is off lies further from the key'],
          ['آن‌که خارج است زشت است', 'The one that is off sounds ugly'],
          [
            'آن‌که عمدی است هر بار به همان‌جا برمی‌گردد',
            'The one that is meant comes back to the same place each time',
          ],
          ['نمی‌شود شناخت', 'You cannot tell them apart'],
        ],
        answer: 2,
      },
      text: [
        [
          'کسی که کلیدی را نشانه گرفته و به آن نمی‌رسد، یک بار بالای آن می‌افتد و یک بار پایینش. کسی که جایی میان دو کلید را نشانه گرفته، همان‌جا می‌نشیند، و بار بعد باز همان‌جا. دوری از کلید چیزی نمی‌گوید. جمع‌وجور بودن تپه است که حرف می‌زند.',
          'Somebody who aims at a key and misses it lands above it one time and below it the next. Somebody who aims at a place between two keys settles there, and the next time settles there again. How far a note is from a key says nothing. It is the narrowness of the heap that speaks.',
        ],
        [
          'محمود کریمی همهٔ ردیف آوازی را خوانده و ضبط کرده است، و پانزده گوشه از شورِ او را اندازه گرفته‌اند. روی پیانو، اولین نتِ بالای خانه یا ۱۰۰ سِنت بالاتر است یا ۲۰۰. نزد او به طور میانگین ۱۳۷ بود، و از آنجا تا نتِ بعدی ۱۵۱. هر دو نزدیک سه‌ربع پرده‌اند: از یک کلید بیشتر و از دو کلید کمتر. و از گوشه‌ای به گوشهٔ دیگر فقط ۷ تا ۸ سِنت فرق می‌کردند. این خارج خواندن نیست. او آنجا پرده‌ای دارد.',
          'Mahmud Karimi sang and recorded the whole vocal radif, and fifteen pieces of his shur have been measured. On a piano the first note above home lies at 100 cents or at 200. With him it was 137 on average, and from there it was 151 to the next. Both steps are close to three quarters of a whole tone: more than one key, and less than two. And from piece to piece they varied by only 7 to 8 cents. That is not singing off. He has a fret there.',
        ],
      ],
      demo: 'beside-keys',
      hint: [
        'پنج پردهٔ او از دور و بر خانه، کنار کلیدهای پیانو. یکی را لمس کن تا بشنوی، بعد کلید کنارش را.',
        'Five of his notes, from around home, beside the keys of a piano. Touch one to hear it, and then the key next to it.',
      ],
      after: [
        [
          'چهارتایشان حداکثر ۱۵ سِنت با نزدیک‌ترین کلید فاصله دارند. یکی نه: ۱۳۷. پیانو برای این یکی چیزی ندارد.',
          'Four of the five lie within 15 cents of a key. One does not: 137. For that one a piano has nothing to offer.',
        ],
      ],
    },
    {
      title: ['کُرُن و سُری، و چرا جدولی در کار نیست', 'Koron and sori, and why there is no table'],
      text: [
        [
          'علینقی وزیری برای نوشتن این پرده‌ها دو نشانه ساخت. *کُرُن* نت را نزدیک یک ربع پرده پایین می‌آورد، و *سُری* همان‌قدر بالا می‌برد.',
          'To write these notes down, Ali-Naqi Vaziri made two signs. *Koron* lowers a note by about a quarter tone, and *sori* raises it by as much.',
        ],
        [
          'ولی این ربع، ربعِ دقیق نیست. همان فاصله‌ای را که نزد کریمی ۱۳۷ بود، مهدی برکشلی ۱۲۰ نوشته است، هرمز فرهت ۱۳۵، مجید کیانی ۱۴۴ و خود وزیری ۱۵۰. لازم نیست هیچ‌کدام اشتباه کرده باشند: این فاصله از دستگاهی به دستگاه دیگر، و از استادی به استاد دیگر، اندازهٔ دیگری دارد.',
          'But this quarter is no exact quarter. The step that was 137 with Karimi is given as 120 by Mehdi Barkeshli, as 135 by Hormoz Farhat, as 144 by Majid Kiani, and as 150 by Vaziri himself. None of them need be wrong: this step has another size from dastgah to dastgah, and from master to master.',
        ],
        [
          'در خود شور هم یکی از پرده‌ها سر جایش نمی‌ماند: پنجمی، اگر خانه را یک بشماریم. آواز که پایین می‌آید، آن را نزدیک یک ربع پرده بم‌تر می‌خوانند. به این پرده *متغیر* می‌گویند.',
          'In shur itself one of the notes does not stay in its place either: the fifth, if home is counted as one. When the avaz comes down, it is sung about a quarter tone lower. This note is called *motaghayyer*, the changing one.',
        ],
        [
          'پس اینجا جدولی نیست که تو را با آن بسنجند. پرده‌ها از همان آوازی درمی‌آید که باز کرده‌ای، از خانهٔ همان خواننده شمرده می‌شود، و صدای تو کنار همان‌ها می‌نشیند. چقدر حق داری دور باشی، با خودت است: اولش ۵۰ سِنت. میان دو کلید کمتر است، وگرنه کلید پیانو هم قبول می‌شد: روی ۱۳۷ فقط ۲۷ سِنت جا داری، و تا ۱۰۰ سی و هفت سِنت راه است.',
          'So there is no table here for you to be held against. The notes are taken out of the avaz that you opened, they are counted from the home of that singer, and your voice is laid beside those. How far off you may be is up to you, and it is 50 cents to begin with. Between two keys the app allows less than that, or the key of a piano would do as well: at 137 cents it allows 27, and 100 is 37 away.',
        ],
      ],
    },
    {
      title: ['گوش کشو دارد', 'The ear has drawers'],
      text: [
        [
          'برای نوزاد شش‌ماهه انگار هیچ موسیقی‌ای غریبه نیست. این را آزمایش کرده‌اند: گام‌های اروپایی و گامی از جاوه را برای نوزادها زدند و گاهی نتی را خارج کردند. نوزادها در هر دو به یک اندازه می‌فهمیدند. آدم‌بزرگ‌ها در گام‌هایی بهتر می‌فهمیدند که با آن‌ها بزرگ شده بودند.',
          'To a child of six months, it seems, no music is foreign. This has been tried: European scales and one from Java were played to infants, now and then with a note that was off. The infants noticed it about equally well in both. Adults noticed it better in the scales with which they had grown up.',
        ],
        [
          'پس گوش با سال‌ها شنیدن کشو می‌سازد، و هر نتی را در یکی از آن‌ها می‌گذارد. اگر بیشترِ عمرت موسیقیِ دوازده‌کلیدی شنیده باشی، پردهٔ شور را اول روی یکی از دو کلیدِ کنارش می‌خوانی. این از گلویت نیست، از گوشت است. و اگر از بچگی آواز توی خانه‌تان بوده، شاید کشویش هنوز همان‌جا باشد و فقط خاک گرفته باشد.',
          'So an ear builds drawers in years of listening, and puts every note into one of them. If most of what you have heard in your life was music of twelve keys, you will at first sing the note of shur on one of the two keys beside it. That is not your throat, it is your ear. And if there was avaz at home when you were small, perhaps its drawer is still there, and has only gathered dust.',
        ],
        [
          'کشوی تازه هم می‌شود ساخت. نوازنده‌هایی که همه‌چیز را در کشوهای خودشان می‌شنیدند، با تمرین زیاد توانستند توی کشو را هم بشنوند. پس این پرده را میان دو همسایه‌اش بشنو: کلید پایینی، خودش، کلید بالایی، آن‌قدر که برایت سه چیز جدا شوند. بعد روی واخوان بشنو. بعد بخوان.',
          'A new drawer can be built, too. Musicians who heard everything in the drawers they had could hear inside them as well, after enough practice. So hear this note between its two neighbours: the key below, the note, the key above, until they are three different things to you. Then hear it over a home note that keeps sounding. Then sing it.',
        ],
        [
          'دنبال عدد نگرد. هیچ‌کس ۱۳۷ سِنت نمی‌خواند. همان را بخوان که شنیدی، و شمردن را بگذار برای ماشین.',
          'Do not look for a number. Nobody sings 137 cents. Sing what you heard, and leave the counting to the machine.',
        ],
      ],
    },
  ],
  chain: [
    [
      'جای پرده یعنی خود نت. روی تار می‌شود جابه‌جایش کرد، روی پیانو نه.',
      'The place of a fret is the note itself. On a tar it can be moved, on a piano it cannot.',
    ],
    [
      'صدا هیچ پرده‌ای ندارد. نت‌هایش جاهایی‌اند که در آن‌ها می‌ماند و به آن‌ها برمی‌گردد.',
      'A voice has no frets at all. Its notes are the places where it stays and to which it comes back.',
    ],
    [
      'جایی که صدا بارها به آن برگردد عمدی است، چه کلیدی آنجا باشد چه نباشد.',
      'A place to which the voice comes back again and again is meant, whether there is a key for it or not.',
    ],
    [
      'اندازهٔ این فاصله‌ها از دستگاهی به دستگاه دیگر و از استادی به استاد دیگر فرق می‌کند. پس پرده‌ها را از خود خواننده می‌گیریم، نه از جدول.',
      'How large these steps are differs from dastgah to dastgah, and from master to master. So the notes are taken from the singer, and not from a table.',
    ],
    [
      'گوش هر نتی را در کشویی می‌گذارد که می‌شناسد. کشوی تازه با شنیدن ساخته می‌شود، کنار همسایه‌ها.',
      'The ear puts every note into a drawer that it knows. A new drawer is built by hearing, beside the neighbours.',
    ],
  ],
  say: {
    prompt: [
      'دوستی که پیانو می‌زند صدای کریمی را می‌شنود و می‌گوید: «این نت را خارج می‌خواند، روی هیچ کلیدی نیست.» چه جوابش می‌دهی؟',
      'A friend who plays the piano hears Karimi and says: “He sings that note off, it is on no key.” What do you answer?',
    ],
    points: [
      [
        'کلیدهای پیانو دوازده جایی‌اند که یک بار برای همیشه انتخاب شده‌اند، و صدا مجبور نیست همان‌ها را بخواند',
        'The keys of a piano are twelve places that were chosen once and for all, and a voice does not have to use them',
      ],
      [
        'نت‌های صدا جاهایی‌اند که صدا به آن‌ها برمی‌گردد',
        'The notes of a voice are the places to which it keeps coming back',
      ],
      [
        'او در گوشه‌های مختلف به همان‌جا برگشته، پس عمدی است',
        'He came back to the same place in piece after piece, so he meant it',
      ],
      [
        'خارج یعنی یک بار بالاتر از جایی که می‌خواستی و یک بار پایین‌تر از آن',
        'Off would be to miss the place, above it one time and below it the next',
      ],
    ],
  },
  questions: [
    {
      prompt: [
        'نوازنده‌ای پیش از آن‌که دستگاهی دیگر بزند، یکی از پرده‌های تارش را کمی جابه‌جا می‌کند. چرا؟',
        'Before playing in another dastgah, a player pushes one of the frets of the tar a little. What for?',
      ],
      options: [
        ['تا صدای تار بلندتر شود', 'To make the tar louder'],
        [
          'چون جای پرده خود نت است، و این فاصله در دستگاه تازه اندازهٔ دیگری دارد',
          'The place of the fret is the note, and in the new dastgah this step has another size',
        ],
        ['تا نت‌ها با کلیدهای پیانو یکی شوند', 'To bring the notes onto the keys of a piano'],
        ['چون سیم شل شده است', 'The string has gone slack'],
      ],
      answer: 1,
      explain: [
        'روی تار نت را با گوش می‌سازند، نه با جدول.',
        'On a tar a note is made by ear, and not by a table.',
      ],
      because: [
        [
          'بلندی به زور مضراب است، نه به جای پرده.',
          'How loud it is depends on the plectrum, and not on the place of the fret.',
        ],
        NONE,
        [
          'اگر این را می‌خواست، پرده‌ها را یک بار برای همیشه می‌بست.',
          'For that the frets could be tied once and for all.',
        ],
        [
          'سیم شل را با گوشی سفت می‌کنند، نه با پرده.',
          'A slack string is tightened at its peg, and not at a fret.',
        ],
      ],
    },
    {
      prompt: [
        'خواننده‌ای بارها روی ۶۴۰ سِنت می‌ماند، و تپهٔ آنجا جمع‌وجور است. ۶۴۰ چیست؟',
        'A singer stays at 640 cents again and again, and the heap there is narrow. What is 640?',
      ],
      options: [
        ['۶۰۰ است که خارج خوانده شده', 'A 600 that was missed'],
        ['۷۰۰ است که خارج خوانده شده', 'A 700 that was missed'],
        ['یکی از پرده‌های این خواننده', 'One of this singer’s notes'],
        ['وسط یک لغزش', 'The middle of a slide'],
      ],
      answer: 2,
      explain: [
        'صدا به آن برمی‌گردد، و همین است که از یک بلندی، نت می‌سازد.',
        'The voice comes back to it, and that is what makes a note of a height.',
      ],
      because: [
        [
          'آن‌وقت تپه پهن می‌شد، دو طرف ۶۰۰.',
          'Then the heap would be wide, and spread to both sides of 600.',
        ],
        [
          'آن‌وقت تپه پهن می‌شد، دو طرف ۷۰۰.',
          'Then the heap would be wide, and spread to both sides of 700.',
        ],
        NONE,
        ['لغزش رد می‌شود و تپه‌ای نمی‌سازد.', 'A slide passes through and leaves no heap.'],
      ],
    },
    {
      prompt: [
        'چرا لغزش از نتی به نت دیگر میان تپه‌ها تقریباً ردی نمی‌گذارد؟',
        'Why does a slide between two notes leave hardly any trace among the heaps?',
      ],
      options: [
        ['چون از نت‌ها آرام‌تر است', 'It is softer than the notes'],
        [
          'چون از بلندی‌های زیادی رد می‌شود و روی هیچ‌کدام نمی‌ماند',
          'It goes through many heights and stays at none',
        ],
        ['چون لغزش غلط است و بریده می‌شود', 'It is cut out, because a slide is a mistake'],
        ['چون آن‌قدر تند است که شنیده نمی‌شود', 'It is too quick to be heard'],
      ],
      answer: 1,
      explain: [
        'آنچه روی هم جمع می‌شود زمان است، و لغزش زمانِ کمش را روی همهٔ راه پخش می‌کند.',
        'What piles up is time, and a slide spreads its little time over the whole way.',
      ],
      because: [
        [
          'می‌تواند به همان بلندی باشد. اینجا فقط زمان شمرده می‌شود.',
          'It may be just as loud. Only the time is counted here.',
        ],
        NONE,
        [
          'لغزش جزو آواز است. کسی آن را بیرون نمی‌اندازد.',
          'Slides belong to singing. Nobody takes them out.',
        ],
        ['خیلی خوب شنیده می‌شود.', 'You hear it very well.'],
      ],
    },
    {
      prompt: [
        'نتِ خواننده ۱۳۷ سِنت است و تو ۱۰۰ خوانده‌ای. اجازه داری ۵۰ سِنت دور باشی. چه می‌شنوی؟',
        'The singer has 137 cents, and you sang 100. Your setting allows you to be 50 cents off. What are you told?',
      ],
      options: [
        ['درست است، چون ۳۷ از ۵۰ کمتر است', 'Right, because 37 is less than 50'],
        ['پایین بود', 'Too low'],
        ['بالا بود', 'Too high'],
        ['هیچ، چون این نت‌ها سنجیده نمی‌شوند', 'Nothing, because such notes are not judged'],
      ],
      answer: 1,
      explain: [
        'میان دو کلید جا کمتر است، اینجا ۲۷ سِنت، تا کلید پیانو جای این پرده را نگیرد.',
        'Between two keys less is allowed, here 27 cents, so that the key of a piano does not pass for the note.',
      ],
      because: [
        [
          'این برای نت‌هایی است که نزدیک یک کلیدند. اینجا کلید پیانو را به جای پرده قبول می‌کرد.',
          'That holds for notes that lie near a key. Here it would make the key as good as the note.',
        ],
        NONE,
        ['۱۰۰ از ۱۳۷ کمتر است.', '100 is less than 137.'],
        ['سنجیده می‌شوند، فقط با دقت بیشتر.', 'They are judged, only with more care.'],
      ],
    },
    {
      prompt: [
        'می‌خواهی آن پردهٔ شور را بخوانی و همیشه سر از ۱۰۰ یا ۲۰۰ درمی‌آوری. چه چیزی بیشتر کمک می‌کند؟',
        'You want to sing that note of shur, and always end up on 100 or on 200. What helps the most?',
      ],
      options: [
        [
          'کنار دو همسایه‌اش بشنوی، آن‌قدر که برایت سه چیز جدا شوند',
          'To hear it beside its two neighbours until all three are different things to you',
        ],
        ['بلندتر بخوانی', 'To sing it louder'],
        ['عدد ۱۳۷ را از بر کنی', 'To learn the number 137 by heart'],
        ['کنارش بگذاری تا بقیه درست شوند', 'To leave it out until all the others are right'],
      ],
      answer: 0,
      explain: [
        'گوش است که آن را در کشوی دیگری می‌گذارد. گلویت هر جا که بخواهی می‌ایستد.',
        'It is the ear that puts it into another drawer. Your throat can stop anywhere.',
      ],
      because: [
        NONE,
        [
          'این فقط بلندترش می‌کند، و گوش باز تو را سر همان کلید می‌برد.',
          'That changes how loud it is, and the ear still sends you to the key.',
        ],
        [
          'عدد صدا ندارد، و گلو نمی‌تواند نشانه‌اش بگیرد.',
          'A number has no sound, and your throat cannot aim at it.',
        ],
        ['آن‌وقت گوش هیچ‌وقت با آن آشنا نمی‌شود.', 'Then the ear never gets to know it.'],
      ],
    },
  ],
  limits: [
    'این‌ها پرده‌های یک خواننده در یک دستگاه است، و دیگران جور دیگری می‌خوانند. تپهٔ جمع‌وجور می‌گوید که صدا به جایی برگشته است، نه این‌که چرا: آدم از روی عادت هم می‌تواند نتی را همیشه کمی بالا بخواند. این‌که چه چیزی در این موسیقی خوب است، استاد می‌گوید و هیچ شمردنی نمی‌گوید. اگر سازی همراه باشد، یا همهٔ آواز کم‌کم بالا برود، تپه‌ها هم پهن می‌شوند.',
    'These are the notes of one singer in one dastgah, and others sing them differently. A narrow heap shows that a voice came back to a place, and not why: somebody may also sing one note a little high out of habit. What is good in this music a master can tell you, and no count can. The heaps also grow wide where an instrument plays along, and where a whole avaz slowly climbs.',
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
    'شعر تمام می‌شود و آواز نه: صدا روی «آ» می‌ماند، یک دم بالا می‌پرد و برمی‌گردد، و باز می‌پرد.',
    'The poem stops and the avaz does not: the voice stays on “ah”, leaps up for an instant and is back, and leaps again.',
  ],
  opening: [
    'مصراع تمام شده است، ولی آواز نه. خواننده روی «آ» مانده و صدایش مثل بلبل به چهچهه افتاده است. نه کلمه‌ای در کار است و نه نفس تازه‌ای، و باز هم تک‌تک نت‌ها را می‌شنوی. صدا ثانیه‌ای چند بار می‌پرد، و آخر سر درست همان‌جا می‌نشیند که باید. چطور این‌همه می‌پرد و گم نمی‌شود؟',
    'The half-line is over, but the avaz is not. The singer has stayed on “ah”, and the voice has broken into the song of a nightingale. There is no word in it and no fresh breath, and still you hear every single note. Several times a second the voice leaps, and in the end it settles exactly where it should. How can it leap so often and never get lost?',
  ],
  steps: [
    {
      title: ['تحریر از جایی شروع می‌شود که کلمه تمام شده', 'Tahrir begins where the words stop'],
      text: [
        [
          'آواز با شعر شروع می‌شود. خواننده یک مصراع را می‌خواند، شمرده، که هر کلمه‌اش به گوش برسد. بعد کلمه‌ها تمام می‌شوند و حالشان می‌ماند. تحریر معمولاً همان‌جا می‌آید: همان حرف است، بی‌کلمه.',
          'Avaz begins with a poem. The singer sings one half-line, unhurried, so that every word reaches the ear. Then the words are over, and what they stirred up is still there. That is where tahrir usually comes: the same thing, said on without words.',
        ],
        [
          'محمدرضا شجریان نوشته است که نیمی از لطف آواز در تحریر است. و همان‌جا هشدار داده است که تحریر نباید معنی شعر را بپوشاند، و زیادش از ارزش کار کم می‌کند. عبدالقادر مراغی همین را نزدیک ششصد سال پیش گفته بود: تحریر در آواز مثل نمک در غذاست.',
          'Mohammad-Reza Shajarian wrote that half of the charm of avaz lies in tahrir. In the same place he warns that it must not cover the meaning of the poem, and that too much of it lowers the worth of the whole. Abd al-Qadir Maraghi had said the same nearly six hundred years ago: tahrir in avaz is like salt in food.',
        ],
      ],
    },
    {
      title: ['تکیه نت‌ها را از هم جدا می‌کند', 'The leap tells the notes apart'],
      guess: {
        prompt: [
          'تحریر روی «آ» است، و وسطش نفس تازه نمی‌شود. پس دو نتِ یکسان پشت سر هم چطور دو تا شنیده می‌شوند؟',
          'Tahrir is sung on “ah”, and in the middle of it there is no fresh breath. So how can two notes of the same height, one after the other, be heard as two?',
        ],
        options: [
          ['دومی را بلندتر می‌خوانند', 'The second one is sung louder'],
          [
            'میانشان صدا یک دم بالا می‌پرد و برمی‌گردد',
            'Between them the voice leaps up for an instant and is back',
          ],
          ['دومی را کمی پایین‌تر می‌خوانند', 'The second one is sung a little lower'],
          ['دو تا شنیده نمی‌شوند، یکی می‌شوند', 'They are not heard as two, they become one'],
        ],
        answer: 1,
      },
      text: [
        [
          'توی کلمه، حرف‌ها نت‌ها را از هم جدا می‌کنند. بگو «بلبل»: لب‌هایت دو بار بسته می‌شود، و خودبه‌خود دو تکه صدا داری. ولی «آ» دری است که باز مانده. اگر یک نت را دو بار پشت سر هم روی آن نگه داری، یک نت بلند شنیده می‌شود، نه دو تا.',
          'Inside a word it is the letters that tell the notes apart. Say “bolbol”, the nightingale: your lips close twice, and there you have two pieces of sound. But “ah” is a door that has been left open. Hold one note on it twice in a row, and what is heard is one long note, not two.',
        ],
        [
          'پس باید چیزی میانشان بیاید. در تحریر، صدا یک دم بالا می‌پرد و روی نت بعدی پایین می‌آید. به این پرش *تکیه* می‌گویند. نت‌ها مثل دانه‌های تسبیح‌اند، پُر و گرد، و تکیه نخ است که یک لحظه میان دو دانه پیدا می‌شود.',
          'So something has to come between them. In tahrir the voice leaps up for an instant, and comes down on the next note. This leap is called *tekye*. The notes are like the beads of a tasbih, full and round, and the leap is the thread that shows for an instant between two beads.',
        ],
      ],
      demo: 'flips',
      hint: [
        'یک نتِ کشیده، یک بار با تحریر و یک بار با ویبراتو. اول شکلشان را نگاه کن، بعد آهسته‌شان کن و گوش بده.',
        'One held note, once with tahrir and once with vibrato. Look at their shapes first. Then slow them down and listen.',
      ],
      after: [
        [
          'ویبراتو تحریر نیست. آنجا صدا آرام دور و بر نت تاب می‌خورد. ده خوانندهٔ کلاسیک اروپایی را اندازه گرفته‌اند: صدایشان به طور میانگین ۷۱ سِنت به هر طرف تاب می‌خورد، ثانیه‌ای شش بار. تکیه دیوارهٔ تیز دارد و خیلی بالاتر می‌رود.',
          'Vibrato is no tahrir. There the voice swings gently around the note. Ten singers of European classical music were measured: with them it went 71 cents to either side on average, six times a second. A leap has steep sides, and goes much higher.',
        ],
      ],
    },
    {
      title: ['صدا می‌پرد و نمی‌لغزد', 'The voice leaps, and does not glide'],
      guess: {
        prompt: [
          'فرض کن تارهای صوتی‌ات یک دم نازک شوند و کشششان همان بماند که بود. نت چه می‌شود؟',
          'Suppose that for an instant the folds in your throat become thin, and the pull on them stays as it was. What becomes of the note?',
        ],
        options: [
          ['همان‌جا می‌ماند', 'It stays where it is'],
          ['بالا می‌پرد', 'It jumps up'],
          ['پایین می‌افتد', 'It drops down'],
          ['خاموش می‌شود', 'It dies away'],
        ],
        answer: 1,
      },
      text: [
        [
          'سیم‌های یک تار را نگاه کن. سیمِ بم کلفت است و کُند می‌لرزد، سیمِ زیر نازک است و تند. زیر و بمی همین است و بس: در یک ثانیه چند بار. در گلوی تو هم دو تار هست، تارهای صوتی، که باز و بسته می‌شوند و هر بار یک پُف هوا رد می‌کنند.',
          'Look at the strings of a tar. The bass string is thick and swings slowly, the high one is thin and swings fast. High and low are nothing more than that: how many times in a second. In your throat there are two strings as well. Farsi calls them just that, the *tars* of the voice, and English calls them folds. They open and close, and each time let a puff of air through.',
        ],
        [
          'این‌ها دو جور می‌لرزند. بگو «آ»، به همان بمیِ حرف زدنت: کلفت‌اند و با همهٔ ضخامتشان به هم می‌خورند. این صدای پُر است. حالا همان را زیر و سبک بگو، انگار بچه‌ای را صدا می‌زنی: نازک شده‌اند و فقط لبه‌هایشان می‌لرزد. این صدای نازک است. در غرب به این دو صدای سینه و فالستو می‌گویند.',
          'They can swing in two ways. Say “ah” as low as you speak: they are thick, and meet over their whole depth. That is the full voice. Now say it high and light, as if you were calling a child: they have become thin, and only their edges swing. That is the thin voice. In the West they are called chest voice and falsetto.',
        ],
        [
          'میان این دو جایی برای ایستادن نیست. یا این است یا آن، مثل چراغ که یا روشن است یا خاموش. برای همین صدا می‌پرد. پسری که صدایش دورگه می‌شود همین پرش را دارد، ولی اختیارش دست خودش نیست. خوانندهٔ آواز اختیارش را به دست آورده است.',
          'Between the two there is no place to stand. It is the one or the other, as a light is either on or off. That is why the voice leaps. A boy whose voice is changing has the very same leap, only he is not in command of it. A singer of avaz has come to be.',
        ],
      ],
    },
    {
      title: ['این را در گلوی خود شجریان دیده‌اند', 'It was seen in Shajarian’s own throat'],
      text: [
        [
          'در آزمایشگاهی در پاریس، دو صفحهٔ کوچک دو طرف گلوی شجریان گذاشتند که می‌فهمد تارهای صوتی کِی به هم می‌خورند. همین کار را با شاگردش سولماز بدری هم کردند. در هر تکیه، تارها ظرف دو سه لرزش از صدای پُر به صدای نازک می‌پریدند و کمی نرم‌تر برمی‌گشتند. صدای نازک از ۲۵ تا ۸۰ هزارم ثانیه می‌ماند.',
          'In a laboratory in Paris two small plates were put to the two sides of Shajarian’s throat, which feel when the folds meet. The same was done with Solmaz Badri, who had learned from him. In every leap the folds jumped from the full voice to the thin one within two or three vibrations, and came back a little more gently. The thin voice lasted from 25 to 80 thousandths of a second.',
        ],
        [
          'و پرش همیشه یک اندازه نبود. بدری هر بار نزدیک یک فاصلهٔ سوم بالا می‌پرید، مثل از «دو» تا «می». شجریان گاهی یک پرده و نیم می‌پرید و گاهی پنج پرده، هر طور که نغمه می‌خواست.',
          'And the leap was not always of the same size. Badri jumped up by about a third each time, as from C to E. Shajarian went up by 3 half steps at one time and by 10 at another, as the tune would have it.',
        ],
        [
          'از اینجا جواب آن سؤال پیداست. نتِ بالا هدف نیست؛ هر جا که باشد، باشد. آنچه باید درست باشد نتی است که صدا رویش پایین می‌آید، و آن نت در صدای پُر است، همان‌جا که گوش خواننده نگهش داشته. صدا می‌پرد، ولی خانه‌اش پایین است.',
          'And here is the answer to our question. The high note is not what is aimed at: wherever it lies, it lies. What has to be right is the note on which the voice comes down, and that one is sung in the full voice, where the singer’s ear has kept hold of it all along. The voice leaps, but its home is below.',
        ],
      ],
    },
    {
      title: ['دانه‌ها را چطور نخ می‌کنند', 'How the beads are strung'],
      text: [
        [
          'شجریان تحریرها را با شماره می‌شناساند. نت‌ها را از پایین می‌شمارد: یک، دو، سه. دوتایی و سه‌تایی و چهارتایی دارد، تا هشت‌تایی، و خیلی‌هایشان اسم دارند: بلبلی، چکشی، زیر و رو، رفت و برگشت، مخفی.',
          'Shajarian tells the kinds of tahrir by numbers. He counts the notes from the lowest one: one, two, three. There are twos and threes and fours, up to eights, and many of them have names: the nightingale’s, the hammer’s, under and over, there and back, the hidden one.',
        ],
        [
          'چکشی را با انگشت روی میز بزن: یک یک دو، یک یک دو. حالا رفت و برگشت: یک دو سه دو، یک دو سه دو. و این پنج‌تایی را، که از مشهورترین‌هاست: یک دو سه دو دو. هنوز نخوان، فقط بشمار. گوشت که الگو را شناخت، در آوازهایی پیدایش می‌کند که سال‌هاست شنیده‌ای.',
          'Tap the hammer’s on the table with your fingers: one one two, one one two. Now there and back: one two three two, one two three two. And this five, which is among the best known: one two three two two. Do not sing yet, only count. Once your ear knows the pattern, it will find it in avaz that you have been hearing for years.',
        ],
        [
          'چند الگو که کنار هم بنشینند، یک جمله می‌شوند، جمله‌ای که هیچ کلمه‌ای ندارد. این هم اندازه دارد: به گفتهٔ شجریان، یک الگو که بیش از سه بار تکرار شود شنونده را خسته می‌کند.',
          'A few patterns side by side make a phrase, a phrase that has no word in it. There is a measure to this too: a pattern that comes more than three times, says Shajarian, tires the listener.',
        ],
      ],
    },
    {
      title: ['از گوش تندتر است، پس آهسته‌اش کن', 'It is faster than the ear, so slow it down'],
      text: [
        [
          'یک پلک زدن دست‌کم صد هزارم ثانیه طول می‌کشد. تکیه از آن هم کوتاه‌تر است: می‌شنوی که چیزی شد، ولی نمی‌شنوی چه شد. و چیزی را که نشنیده‌ای نمی‌توانی پس بدهی.',
          'The blink of an eye takes a hundred thousandths of a second at the least. A leap is shorter still: you hear that something happened, and you do not hear what. And what you have not heard you cannot give back.',
        ],
        [
          'پس آهسته‌اش کن. با یک‌چهارم سرعت، ۴۰ هزارم می‌شود ۱۶۰ هزارم، و این دیگر یک نت است. صفحهٔ گرامافون را که کُندتر بچرخانی صدا بم هم می‌شود. اینجا نمی‌شود: صدا به تک‌تکِ لرزش‌هایش باز می‌شود، و هر لرزش چند بار پشت سر هم می‌آید. جمله کش می‌آید، ولی هر نت سر جای خودش می‌ماند، و پرش هنوز پرش است.',
          'So slow it down. At a quarter of the speed 40 thousandths become 160, and that is a note. Turn a gramophone record more slowly, and the voice gets lower as well. Here it does not: the voice is taken apart into its single vibrations, and each of them comes several times in a row. The phrase is stretched, but every note stays where it is, and a leap is still a leap.',
        ],
      ],
    },
    {
      title: ['از کجا شروع کنی، کجا بس کنی', 'Where to begin, and where to stop'],
      text: [
        [
          'راحت بنشین، سینه‌ات آزاد. نفس عمیق لازم نیست: شجریان می‌گوید سه‌چهارم ریه که پر شود بس است، و هرچه کمتر بدمی بهتر. دهانت را زیاد باز نکن، به اندازهٔ یک انگشت. و زور نزن. زور تارها را کلفت و بسته نگه می‌دارد، و این درست همان چیزی است که در تکیه نباید باشد.',
          'Sit at ease, with your chest free. You need no deep breath: lungs that are three quarters full are enough, says Shajarian, and the less you blow the better. Do not open your mouth wide, about a finger’s width will do. And do not push. Pushing keeps the folds thick and shut, and that is just what they must not be in a leap.',
        ],
        [
          'اول جایی را پیدا کن که صدایت خودش از پُر به نازک می‌رود: از بم شروع کن و روی «آ» آرام بالا بلغز، تا یک جا صدا ول شود. نزدیک همان‌جا یک نت را نگه دار و بگذار دو بار بپرد. بعد استراحت کن. دو تکیهٔ آرام بهتر از بیست تکیهٔ زورکی است.',
          'First find the place where your voice goes over from full to thin by itself: begin low, and slide up gently on “ah”, until somewhere the voice lets go. Hold one note near that place, and let it leap twice. Then rest. Two easy leaps are better than twenty forced ones.',
        ],
        [
          'اینجا فقط می‌بینی خواننده کجا پریده و تو کجا: چند بار، چقدر بالا، چقدر طولانی. درست و غلط ندارد، چون آن را گوش استاد می‌فهمد، نه ماشین. کسی که خودش می‌تواند و صدای تو را می‌شنود، در یک ساعت بیشتر از هر صفحه‌ای یادت می‌دهد.',
          'Here you only see where the singer leapt and where you did: how often, how high, for how long. None of it is called right or wrong, because that is for a master’s ear and not for a machine. Somebody who can do it, and hears you do it, will teach you more in an hour than any page.',
        ],
        [
          'اگر سوخت یا خراش داد، برای امروز بس است. بلبل هم همهٔ سال نمی‌خواند.',
          'If it burns or scratches, that is enough for today. Not even the nightingale sings all year round.',
        ],
      ],
    },
  ],
  chain: [
    [
      'شعر که تمام می‌شود، آواز روی «آ» ادامه پیدا می‌کند. تحریر همین است.',
      'When the poem stops, the avaz goes on, on “ah”. That is tahrir.',
    ],
    [
      'روی «آ» حرفی نیست که نت‌ها را از هم جدا کند. تکیه جدایشان می‌کند: صدا یک دم بالا می‌پرد و روی نت بعدی پایین می‌آید.',
      'On “ah” there are no letters to tell the notes apart. The leap does it: for an instant the voice jumps up, and it comes down on the next note.',
    ],
    [
      'تارهای صوتی دو جور می‌لرزند، پُر و نازک، و میانشان جایی نیست. برای همین صدا می‌پرد و نمی‌لغزد.',
      'The folds in the throat swing in two ways, full and thin, and there is nothing in between. That is why the voice leaps and does not glide.',
    ],
    [
      'نتِ بالا هدف نیست. نتی که رویش پایین می‌آیی باید درست باشد.',
      'The high note is not what is aimed at. The note on which you come down has to be right.',
    ],
    [
      'تکیه از پلک زدن کوتاه‌تر است. پس اول آهسته بشنو، بعد الگویش را بشمار، بعد بخوان.',
      'A leap is shorter than a blink. So first hear it slowly, then count its pattern, then sing.',
    ],
    ['زور نزن. اگر سوخت، بس کن.', 'Do not push. If it burns, stop.'],
  ],
  say: {
    prompt: [
      'دوستی برای اولین بار آواز می‌شنود و می‌پرسد: «صدایش دارد می‌شکند؟» چه جوابش می‌دهی؟',
      'A friend hears avaz for the first time and asks: “Is that voice breaking?” What do you answer?',
    ],
    points: [
      [
        'همان پرشی است که صدای پسرها موقع دورگه شدن دارد، ولی اینجا اختیارش دست خواننده است',
        'It is the same leap that the voice of a boy has when it changes, but here the singer is in command of it',
      ],
      [
        'تارهای صوتی یک دم نازک می‌شوند، و نازک تندتر می‌لرزد. برای همین صدا بالا می‌پرد',
        'For an instant the folds become thin, and what is thin swings faster. That is why the voice jumps up',
      ],
      [
        'در کمتر از یک‌دهم ثانیه برمی‌گردد، پس نغمه گم نمی‌شود',
        'It is back in less than a tenth of a second, so the tune is not lost',
      ],
      [
        'روی «آ» حرفی نیست، و همین پرش‌هاست که نت‌ها را از هم جدا می‌کند',
        'On “ah” there are no letters, and it is these leaps that tell the notes apart',
      ],
    ],
  },
  questions: [
    {
      prompt: [
        'چرا صدا در تکیه بالا می‌پرد و پایین نمی‌افتد؟',
        'Why does the voice jump up in a leap, and not down?',
      ],
      options: [
        ['چون هوای بیشتری رد می‌شود', 'More air comes through'],
        [
          'چون تارهای صوتی نازک می‌شوند، و نازک تندتر می‌لرزد',
          'The folds become thin, and what is thin swings faster',
        ],
        ['چون دهان بازتر می‌شود', 'The mouth opens wider'],
        ['چون نغمه خودش بالا رفته است', 'The tune itself has gone up'],
      ],
      answer: 1,
      explain: [
        'به همان دلیل که سیم زیرِ تار نازک است و سیم بمش کلفت.',
        'It is for the same reason that the high string of a tar is thin and its bass string thick.',
      ],
      because: [
        [
          'هوای بیشتر اول از همه صدا را بلندتر می‌کند.',
          'More air makes a voice louder first of all.',
        ],
        NONE,
        [
          'دهان «آ» را می‌سازد. زیر و بمی کار تارهای صوتی است.',
          'The mouth makes the “ah”. High and low are made by the folds.',
        ],
        [
          'نغمه پایین می‌ماند. نتِ بالا فقط سر راه است.',
          'The tune stays below. The high note is only passed on the way.',
        ],
      ],
    },
    {
      prompt: [
        'در تحریرِ «یک دو سه دو دو»، دو تا «دو»ی آخر را چه چیزی از هم جدا می‌کند؟',
        'In the pattern “one two three two two”, what tells the last two notes apart?',
      ],
      options: [
        ['یک نفس تازه', 'A fresh breath'],
        ['تکیه‌ای که میانشان می‌پرد', 'The leap between them'],
        ['یک کلمه از شعر', 'A word of the poem'],
        ['هیچ‌چیز، یکی شنیده می‌شوند', 'Nothing, they are heard as one'],
      ],
      answer: 1,
      explain: [
        'روی «آ» حرفی نیست که جدایشان کند. صدا می‌پرد و روی همان نت برمی‌گردد، و گوش دو تا می‌شنود.',
        'On “ah” there is no letter to tell them apart. The voice leaps and comes back to the same note, and the ear hears two.',
      ],
      because: [
        ['همهٔ این پنج نت روی یک نفس می‌آیند.', 'All five of these notes come on one breath.'],
        NONE,
        ['کلمه‌ها پیش از تحریر تمام شده‌اند.', 'The words were over before tahrir began.'],
        ['بی‌تکیه همین می‌شد: یک نت بلند.', 'Without the leap it would be so: one long note.'],
      ],
    },
    {
      prompt: [
        'نتی کشیده، نرم، ثانیه‌ای شش بار ۷۰ سِنت بالا و پایین می‌رود. این چیست؟',
        'A held note goes up and down by 70 cents, smoothly, six times a second. What is it?',
      ],
      options: [
        ['تحریر', 'Tahrir'],
        ['ویبراتو', 'Vibrato'],
        ['صدایی که دارد دورگه می‌شود', 'A voice that is changing'],
        ['پریدن از کلیدی به کلید دیگر پیانو', 'A quick change between two keys of a piano'],
      ],
      answer: 1,
      explain: [
        'تاب می‌خورد و از نیم‌پرده بیرون نمی‌رود. تکیه می‌پرد و خیلی بالاتر می‌رود.',
        'It swings, and stays within a half step. A leap jumps, and goes much further.',
      ],
      because: [
        [
          'آنجا صدا چند نیم‌پرده می‌پرد و در کمتر از یک‌دهم ثانیه برمی‌گردد.',
          'There the voice jumps by several half steps, and is back in less than a tenth of a second.',
        ],
        NONE,
        ['آن هم می‌پرد، نرم نیست.', 'That one jumps too, it is not smooth.'],
        [
          'از کلیدی به کلید دیگر دست‌کم ۱۰۰ سِنت است، و پله‌پله.',
          'From key to key it would be 100 cents or more, and in steps.',
        ],
      ],
    },
    {
      prompt: [
        'نتِ بالای یک تکیه ۴۰ هزارم ثانیه طول می‌کشد. با یک‌چهارم سرعت چقدر می‌شود؟',
        'A high note lasts 40 thousandths of a second. How long at a quarter of the speed?',
      ],
      options: [
        ['۱۰ هزارم', '10 thousandths'],
        ['۴۰ هزارم', '40 thousandths'],
        ['۸۰ هزارم', '80 thousandths'],
        ['۱۶۰ هزارم', '160 thousandths'],
      ],
      answer: 3,
      explain: [
        'یک‌چهارم سرعت یعنی چهار برابرِ زمان.',
        'A quarter of the speed is four times the time.',
      ],
      because: [
        ['آهسته‌تر یعنی بلندتر، نه کوتاه‌تر.', 'Slower makes everything longer.'],
        ['آنچه عوض نمی‌شود زیر و بمی است، نه زمان.', 'What stays the same is its height.'],
        ['این نصف سرعت است.', 'That would be half the speed.'],
        NONE,
      ],
    },
    {
      prompt: [
        'می‌خواهی صدایت بپرد، و هرچه زور می‌زنی پایین می‌ماند. حالا چه می‌کنی؟',
        'You want your voice to leap, and however hard you push, it stays down. What do you try next?',
      ],
      options: [
        ['بیشتر زور می‌زنم', 'To push harder still'],
        ['اول یک نفس خیلی عمیق می‌گیرم', 'To breathe in as deeply as possible first'],
        [
          'آرام‌تر می‌خوانم، نزدیک جایی که صدایم خودش ول می‌شود',
          'To sing more softly, and nearer to the place where my voice lets go',
        ],
        ['دهانم را می‌بندم', 'To shut my mouth'],
      ],
      answer: 2,
      explain: [
        'زور تارها را کلفت نگه می‌دارد، و در تکیه باید نازک باشند.',
        'Pushing keeps the folds thick, and in a leap they have to be thin.',
      ],
      because: [
        [
          'زورِ بیشتر آن‌ها را بیشتر در صدای پُر نگه می‌دارد.',
          'That holds them in the full voice all the more.',
        ],
        ['هوای بیشتر یعنی فشار بیشتر از زیر.', 'More air is more push from below.'],
        NONE,
        [
          'همه‌اش در گلو می‌گذرد. دهان در آن کاری ندارد.',
          'All of it happens in the throat. The mouth has no part in it.',
        ],
      ],
    },
  ],
  limits: [
    'فقط دو نفر را این‌طور اندازه گرفته‌اند، و دیگران شاید جور دیگری بخوانند. از روی صدا به تنهایی نمی‌شود با اطمینان گفت که تارهای صوتی چطور می‌لرزند: اینجا هر چیزی که تند بالا برود و درجا برگردد تکیه شمرده می‌شود. شماره‌ها و اسم‌ها از شجریان است، و همه به همین اسم‌ها صدایشان نمی‌زنند.',
    'Only two people were measured in this way, and others may do it differently. From the sound alone nobody can say for certain how the folds swing: whatever goes up steeply and is back at once is counted as a leap here. The numbers and the names are Shajarian’s, and not everybody uses the same ones.',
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

export const AVAZ_LESSONS: readonly Lesson[] = [FRETS, TAHRIR].map(ofBoth);
