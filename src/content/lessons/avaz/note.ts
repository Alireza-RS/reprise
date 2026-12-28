// What a note is in a voice, and which sounds have one: felt on one's own throat
// first, and then seen in the line of the singer. All drawings of a voice in the
// app rest on this. What is said of the recording was measured in it: the daramad
// of Mahur, sung by Farahnaz Sahebghalam.

import { NONE } from './both';
import type { LessonInFarsi } from '../types';

export const NOTE: LessonInFarsi = {
  id: 'avaz-note',
  // ganjoor.net, Rumi, Masnavi, book 6, part 69.
  beyt: {
    halves: ['دو دهـان داریم گویـا هم‌چـو نی', 'یک دهان پنهان‌ست در لب‌های وی'],
    en: 'We have two mouths that speak, like the reed: one of them is hidden in its lips.',
    by: ['مولانا', 'Rumi'],
  },
  title: ['نت توی گلوته', 'The note is in your throat'],
  short: ['نت', 'The note'],
  gist: [
    'نت وقتی هست که تارهای صوتی توی گلو می‌لرزن. «آ» نت داره، «ش» نداره. برای همین خواننده روی «آ» می‌مونه.',
    'There is a note when the vocal folds in the throat are swinging. “Ah” has a note, and “sh” has none. That is why a singer stays on “ah”.',
  ],
  opening: [
    'یه خواننده می‌تونه ۴ ثانیه روی «آ» بمونه، و همین یه صدا کافیه که مو به تنت سیخ بشه. ولی هیچ خواننده‌ای روی «ش» نمی‌مونه. «ش» هم صداست و خوب هم شنیده می‌شه. پس چی کم داره؟',
    'A singer can stay on “ah” for 4 seconds, and that one sound is enough to give you goosebumps. But no singer ever stays on “sh”. “Sh” is a sound too, and you hear it perfectly well. So what is it missing?',
  ],
  steps: [
    {
      title: ['دستت رو بذار روی گلوت', 'Lay your hand on your throat'],
      guess: {
        prompt: [
          'همین الان امتحان کن. دستت رو بذار جلوی گلوت و بگو «سسسس». بعد، بدون اینکه دهنت تکون بخوره، بگو «زززز». زیر دستت چی عوض می‌شه؟',
          'Try it right now. Lay your hand on the front of your throat and say “ssss”. Then, without moving your mouth, say “zzzz”. What changes under your hand?',
        ],
        options: [
          ['هیچی', 'Nothing'],
          ['توی «ز» گلوم می‌لرزه', 'In “z” my throat buzzes'],
          ['توی «س» گلوم می‌لرزه', 'In “s” my throat buzzes'],
        ],
        answer: 1,
      },
      text: [
        [
          'توی گلوت دو تا لبه نرم کنار هم هست: *تارهای صوتی*. وقتی می‌گی «س»، از هم بازن. هوا آزاد رد می‌شه، و فقط پشت دندون‌هات هیس می‌کنه.',
          'In your throat there are two soft edges, side by side: the *vocal folds*. When you say “s”, they stand apart. The air runs through freely, and only hisses behind your teeth.',
        ],
        [
          'وقتی می‌گی «ز»، دهنت همونه و هیس هم سر جاشه. ولی این بار تارها به هم می‌رسن، و هوا مجبوره از لاشون رد بشه: بازشون می‌کنه، بسته می‌شن، دوباره بازشون می‌کنه، خیلی تند پشت سر هم. لرزشی که زیر دستت حس کردی همینه.',
          'When you say “z”, your mouth is the same, and the hiss is still there. But this time the folds touch, and the air has to push its way through: it opens them, they close, it opens them again, very fast. That is the buzz that you felt under your hand.',
        ],
      ],
      demo: 'throat',
      hint: [
        'میکروفن رو روشن کن و هر صدایی که خواستی دربیار: «سسس»، «ززز»، «ممم»، «آآآ». اگه تارهات بلرزن، اینجا می‌بینی توی هر ثانیه چند بار.',
        'Turn on the microphone, and make any sound you like: “sss”, “zzz”, “mmm”, “aaa”. If your folds are swinging, the app says how many times a second.',
      ],
      after: [
        [
          '«س» هیچ عددی نداره، «ز» داره. حالا یه «آ» بم بگو و یه «آ» بالا: عدد عوض می‌شه. این عدد همون *نته*. هر چی تارها تندتر باز و بسته بشن، نت بالاتره.',
          '“S” has no number at all, and “z” has one. Now say a low “ah” and a high one: the number changes. That number is the *note*. The faster the folds open and close, the higher the note.',
        ],
      ],
    },
    {
      title: ['نت، یا فقط هوا؟', 'A note, or only air?'],
      text: [
        [
          'پس صداهای زبون ما دو جورن. توی بعضیا گلو می‌لرزه: این‌ها نت دارن. بعضیا فقط هوان: یا هیس می‌کنن، مثل «ش» و «ف» و «خ»، یا راه هوا رو می‌بندن و یهو ول می‌کنن، مثل «پ» و «ت» و «ک». این‌ها نت ندارن، هر قدر هم که محکم بگیشون.',
          'So the sounds of our language come in two kinds. In some the throat buzzes: these have a note. Some are only air. They hiss, like “sh”, “f” and “kh”, or they shut the air off and let it go at once, like “p”, “t” and “k”. These have no note, however hard you say them.',
        ],
      ],
      demo: 'letters',
      hint: [
        'هر کدوم رو اول خودت بگو، دستت روی گلوت. حدس بزن، بعد روش بزن.',
        'Say each one yourself first, with your hand on your throat. Guess, and then press it.',
      ],
      after: [
        [
          'دیدی که فقط «آ» و «او» و «ای» نیستن. «م»، «ن»، «ل» و «ز» هم نت دارن: با «ممم» می‌شه یه آهنگ رو زمزمه کرد، با «ششش» نه.',
          'You will have seen that it is not only “ah”, “oo” and “ee”. “M”, “n”, “l” and “z” have a note too: a tune can be hummed on “mmm”, and not on “shhh”.',
        ],
      ],
    },
    {
      title: ['خط، شمارش همین لرزشه', 'The line counts that buzz'],
      text: [
        [
          'توی این درس‌ها صدای خواننده یه خطه. خط نشون می‌ده که تارهای صوتی خواننده هر لحظه توی ثانیه چند بار باز و بسته می‌شن: هر چی تندتر، بالاتر.',
          'In these lessons the singer’s voice is a line. At every moment the app counts how many times a second the singer’s folds open and close, and draws just that: the faster, the higher.',
        ],
        [
          'وقتی خواننده «ش» یا «پ» می‌گه، چیزی نیست که بشمره. صدا رو می‌شنوی، ولی نت نداره، پس خط هم چیزی نداره که بکشه. اونجا به‌جای خط یه نوار عمودی می‌بینی، و توش هیچی نیست.',
          'When the singer says “sh” or “p”, there is nothing to count. You do hear a sound, but it has no note, so the line has nothing to draw. There you see an upright band in place of the line, with nothing in it.',
        ],
      ],
      demo: 'avaz-letters',
      hint: [
        '«آینه‌ای پیش آفتاب…». این نمودار صداشه: زمان از چپ به راست می‌ره، و هر چی خط بالاتر، نت هم بالاتر. هر جاش رو بزنی از همون‌جا می‌شنوی، و هر وقت خواستی نگهش دار. هر ۳ تا نوار عمودی رو پیدا کن.',
        '“Ayene-i pish-e aftab…”, a mirror before the sun. This is the graph of the voice: time runs from left to right, and the higher the line, the higher the note. Press anywhere in it to hear it from there, and pause it whenever you like. Find all 3 upright bands.',
      ],
      after: [
        [
          '«پ»، «ش» و «فت»: هر سه با هم یه کم بیشتر از نیم ثانیه. خواننده نفس نگرفته: نت یه لحظه می‌ره و برمی‌گرده. نفس رو جایی می‌بینی که هیچی نیست، نه خط، نه نوار.',
          '“P”, “sh” and “ft”: a little over half a second, all three together. The singer has not taken a breath: the note is gone for an instant, and comes back. A breath is where there is nothing at all, neither line nor band.',
        ],
        [
          'آوازی که توی این درس‌ها می‌شنوی هی برمی‌گرده به یه نت: حدود ۲۵۰ بار توی ثانیه. بهش می‌گیم نت اصلی، و خودش یه درس جدا داره.',
          'The avaz that you will hear in these lessons keeps coming back to one note: about 250 times a second. We call it the home note, and it has a lesson of its own.',
        ],
      ],
    },
    {
      title: ['خواننده روی صدای باز می‌مونه', 'A singer stays on the open sounds'],
      guess: {
        prompt: [
          'توی این آواز، خواننده روی هم ۹۸ ثانیه صدا درمی‌آره. فکر می‌کنی چقدرش حرف بی‌نته؟',
          'In this avaz the singer makes 98 seconds of sound, all told. How much of it do you think is sounds without a note?',
        ],
        options: [
          ['نصفش', 'Half of it'],
          ['۲۰ ثانیه', '20 seconds'],
          ['۲ ثانیه', '2 seconds'],
        ],
        answer: 2,
        inOrder: true,
      },
      text: [
        [
          'فقط حدود ۲ ثانیه. آواز یعنی موندن روی نت، پس باید روی صدایی بمونی که نت داره. و بین اون‌ها، «آ» و «اِ» و «او» از همه بهترن، چون دهن بازه و صدا راحت بیرون می‌آد. روی «م» هم می‌شه موند، ولی دهن بسته‌ست و صدا ضعیفه.',
          'Only about 2 seconds. Avaz is staying on a note, so you have to stay on a sound that has one. And of those “ah”, “eh” and “oo” are the best, for the mouth is open, and the voice gets out easily. You can stay on an “m” too, but the mouth is shut, and the voice is weak.',
        ],
        [
          'حرف‌های بی‌نت مثل درن: خواننده زود ازشون رد می‌شه و باز می‌رسه به یه صدای باز.',
          'The sounds without a note are like doors: the singer passes through quickly, and is on an open sound again.',
        ],
      ],
      demo: 'avaz-stays',
      hint: [
        '«…که در بهشت برین». توی کلمه «بهشت» کجا می‌مونه، و از کجا زود رد می‌شه؟',
        '“…ke dar behesht-e barin”, who is in the highest heaven. Where in the word “behesht” does the voice stay, and what does it pass through quickly?',
      ],
      after: [
        [
          '۱.۸ ثانیه برای «بهِـ»، و یه‌چهارم ثانیه برای «شت». وقتی یه کلمه رو می‌کشی، همیشه صدای بازش رو می‌کشی.',
          '1.8 seconds for “behe”, and a quarter of a second for “sht”. When you draw out a word, it is always its open sound that you draw out.',
        ],
      ],
    },
    {
      title: ['بقیه نمودار', 'The rest of the graph'],
      text: [
        [
          'زیر هر نمودار نوشته چی به چیه. روی هر اسم بزن تا همون توی نمودار روشن بشه و بگه چیه.',
          'Under every graph it says what is what. Press a name: that very thing lights up in the graph, and you are told what it is.',
        ],
      ],
      demo: 'avaz-parts',
      hint: [
        'اسم‌های زیر نمودار رو یکی‌یکی بزن. بعد گوش کن و ببین نوار افقی کجا شروع می‌شه.',
        'Press the names under the graph one by one. Then listen, and see where a level band begins.',
      ],
      after: [
        [
          'نوار افقی: صدا روی یه نت مونده. خط‌چین: نت اصلی. خط‌های نازک: نت‌های دیگه همین آواز. موج‌های ریز خط هم اشتباه نیستن: صدای خواننده موقع موندن یه کم تاب می‌خوره.',
          'A level band: the voice stays on one note. The dashed line: the home note. The thin lines: the other notes of this avaz. And the small waves in the line are no mistake: while it stays, a singer’s voice swings a little.',
        ],
      ],
    },
    {
      title: ['حالا تو', 'Now you'],
      text: [
        [
          'با یه نفس بگو «آآآ شششش آآآ» و خط خودت رو ببین: وسطش قطع می‌شه و یه نوار جاش می‌آد. بعد به‌جای «ششش» بگو «ممم»: این بار خط وصل می‌مونه.',
          'On one breath, say “aaa shhh aaa”, and watch your own line: in the middle it stops, and a band stands in its place. Then say “mmm” in place of “shhh”: this time the line stays whole.',
        ],
      ],
      demo: 'throat',
      after: [
        [
          'همین کار هر خواننده‌ست: روی صدای باز بمون، و از حرف‌های بی‌نت زود رد شو.',
          'That is what every singer does: stay on the open sound, and pass quickly through those without a note.',
        ],
      ],
    },
  ],
  chain: [
    [
      'تارهای صوتی توی گلو باز و بسته می‌شن. اینکه توی ثانیه چند بار، همون نته.',
      'The vocal folds open and close in the throat. How many times a second is the note.',
    ],
    [
      'توی «س»، «ش»، «پ» و «ت» تارها نمی‌لرزن. می‌شنویشون، ولی نت ندارن.',
      'In “s”, “sh”, “p” and “t” the folds do not swing. You hear them, but they have no note.',
    ],
    [
      'خط صدا فقط نت رو نشون می‌ده. جای حرف بی‌نت یه نوار خالیه.',
      'The line of a voice shows only the note. Where there is a sound without one, there is an empty band.',
    ],
    [
      'پس خواننده روی صدای باز می‌مونه و از بقیه زود رد می‌شه.',
      'So a singer stays on the open sounds, and passes quickly through the rest.',
    ],
  ],
  say: {
    prompt: [
      'یکی ازت می‌پرسه: «چرا هیچ‌کس روی «ش» آواز نمی‌خونه؟» چی بهش می‌گی؟',
      'Somebody asks you: “Why does nobody ever sing on “sh”?” What do you say?',
    ],
    points: [
      [
        'نت یعنی تارهای صوتی توی ثانیه چند بار باز و بسته می‌شن',
        'A note is how many times a second the vocal folds open and close',
      ],
      [
        'توی «ش» تارها نمی‌لرزن، فقط هوا هیس می‌کنه',
        'In “sh” the folds do not swing, there is only the hiss of air',
      ],
      [
        'با دست روی گلو می‌شه حسش کرد: اول «س»، بعد «ز»',
        'You can feel it with a hand on your throat: first “s”, and then “z”',
      ],
    ],
  },
  questions: [
    {
      prompt: ['کدوم یکی نت داره؟', 'Which of these has a note?'],
      options: [
        ['«ف»', '“f”'],
        ['«م»', '“m”'],
        ['«خ»', '“kh”'],
        ['«ک»', '“k”'],
      ],
      answer: 1,
      explain: [
        'دستت رو بذار روی گلوت و بگو «ممم»: می‌لرزه. با همین می‌شه یه آهنگ رو زمزمه کرد.',
        'Lay your hand on your throat and say “mmm”: it buzzes. You can hum a tune on it.',
      ],
      because: [
        [
          'فقط هواست که لای لب و دندون هیس می‌کنه.',
          'It is only air, hissing between lip and teeth.',
        ],
        NONE,
        ['فقط هواست که ته دهن هیس می‌کنه.', 'It is only air, hissing at the back of the mouth.'],
        ['راه هوا بسته می‌شه و یهو باز می‌شه.', 'The air is shut off, and let go all at once.'],
      ],
    },
    {
      prompt: [
        'توی نمودار یه نفس، خط یه‌پنجم ثانیه قطع می‌شه و یه نوار عمودی جاشه، بعد ادامه پیدا می‌کنه. چه اتفاقی افتاده؟',
        'In the graph of a breath the line stops for a fifth of a second, with an upright band in its place, and then goes on. What has happened?',
      ],
      options: [
        ['خواننده نفس گرفته', 'The singer has taken a breath'],
        ['خواننده حرفی مثل «ش» گفته', 'The singer has said a sound like “sh”'],
        ['صدا خیلی پایین رفته', 'The voice has gone very low'],
        ['صدا خیلی آروم شده', 'The voice has become very soft'],
      ],
      answer: 1,
      explain: [
        'صدا هست، ولی نت نیست. خط فقط نت رو نشون می‌ده.',
        'There is a sound, and no note. The line shows nothing but the note.',
      ],
      because: [
        [
          'موقع نفس هیچی نیست، نه خط، نه نوار.',
          'While a breath is taken there is nothing, neither line nor band.',
        ],
        NONE,
        [
          'اون‌وقت خط پایین می‌رفت، ولی بود.',
          'Then the line would go down, but it would be there.',
        ],
        [
          'صدای آروم هم نت داره، پس خط هم داره.',
          'A soft voice has a note too, and so it has a line.',
        ],
      ],
    },
    {
      prompt: [
        'می‌خوای کلمه «مست» رو ۳ ثانیه بکشی. روی کدوم صداش می‌مونی؟',
        'You want to draw out the word “mast” for 3 seconds. On which of its sounds do you stay?',
      ],
      options: [
        ['«م»', '“m”'],
        ['«اَ»', '“a”'],
        ['«س»', '“s”'],
        ['«ت»', '“t”'],
      ],
      answer: 1,
      inOrder: true,
      explain: [
        'گلو می‌لرزه و دهن بازه. «مَـَـَـست»، نه «مسسست».',
        'The throat buzzes, and the mouth is open. “Maaaast”, and not “massst”.',
      ],
      because: [
        [
          'نت داره، ولی دهن بسته‌ست: صدا ضعیف می‌شه.',
          'It has a note, but the mouth is shut: the voice would be weak.',
        ],
        NONE,
        ['فقط هواست. نتی نیست که روش بمونی.', 'It is only air. There is no note to stay on.'],
        ['یه لحظه‌ست و تموم.', 'It is over in an instant.'],
      ],
    },
  ],
  limits: [
    'وقتی پچ‌پچ می‌کنی، هیچ صدایی نت نداره، حتی «آ». و مرز همیشه تیز نیست: توی «ب» و «د» دهن بسته می‌شه ولی گلو می‌تونه یه لحظه بلرزه، پس خط گاهی وصل می‌مونه و گاهی قطع می‌شه. برنامه هم گاهی اشتباه می‌شنوه، بیشتر جایی که صدا خیلی آرومه یا اتاق خیلی می‌پیچه.',
    'When you whisper, no sound has a note, not even “ah”. Nor is the border always sharp: in “b” and “d” the mouth shuts, but the throat can go on buzzing for an instant, so the line sometimes stays whole there and sometimes stops. And the app hears wrong now and then as well, mostly where a voice is very soft or a room echoes a lot.',
  ],
  sources: [
    {
      text: 'Titze (1989), Physiologic and acoustic differences between male and female voices',
      doi: '10.1121/1.397959',
    },
    {
      text: 'Majidi and Ternes (1991), Persian (Farsi). Journal of the International Phonetic Association 21/2',
      doi: '10.1017/S0025100300004461',
    },
    {
      text: 'Nikzat and Caro Repetto (2022), KUG Dastgahi Corpus, the recordings',
      url: 'https://phaidra.kug.ac.at/o:133467',
    },
  ],
  builds: ['voice'],
};
