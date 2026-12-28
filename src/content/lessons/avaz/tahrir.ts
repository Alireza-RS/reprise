// What tahrir is. How it is learned is a lesson of its own.

import { NONE } from './both';
import type { LessonInFarsi } from '../types';

export const TAHRIR: LessonInFarsi = {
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
          'توی شعر، اول کلمه‌ها می‌آن. خواننده نصف یه بیت رو آروم می‌خونه، تا هر کلمه‌ش به گوش برسه. بعد کلمه‌ها تموم می‌شن، ولی حال شعر هنوز هست. تحریر معمولا همین‌جا می‌آد: خواننده همون حال رو بدون کلمه ادامه می‌ده.',
          'Where there is a poem, the words come first. The singer sings half a line of it calmly, so that every word can be heard. Then the words are over, but the feeling of the poem is still there. That is where tahrir usually comes: the singer goes on with that feeling, without words.',
        ],
        [
          'اینجا سعدی می‌گه: دشمن اذیتم کنه و دوست سرزنشم کنه، برام مهم نیست بگن کی هستم. و بعد از این حرف، خواننده یه نفس کامل، ۱۰ ثانیه، بدون هیچ کلمه‌ای ادامه می‌ده.',
          'Here Saadi says: let an enemy torment me and a friend reproach me, I do not care who they say I am. And after these words the singer goes on for one whole breath, 10 seconds, without a single word.',
        ],
      ],
      demo: 'tahrir-after',
      hint: [
        'آخر شعر، و بعد نفس آخر، بدون کلمه. ۲۲ ثانیه.',
        'The end of the poem, and then the last breath, without words. 22 seconds.',
      ],
      after: [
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
      demo: 'tahrir-beside',
      hint: [
        'یه خواننده، دو بار. یه بار صداش روی نت نرم تاب می‌خوره، که بهش می‌گن *ویبراتو*. یه بار می‌پره. اول نمودارشون رو ببین، بعد آهسته‌شون کن و گوش کن.',
        'One singer, twice. Once the voice swings softly on a note, which is called *vibrato*. Once it leaps. Look at their graphs first, and then slow them down and listen.',
      ],
      after: [
        [
          'ویبراتو تحریر نیست. توی ویبراتو صدا نرم دور نت تاب می‌خوره. صدای ۱۰ تا خواننده کلاسیک غربی اندازه‌گیری شده: به طور متوسط ۰.۷ کلید پیانو به هر طرف می‌رفت، هر ثانیه ۶ بار. این خواننده هم توی این نت تقریبا همین‌قدر تاب می‌خوره. ولی توی تحریر، صدا یه‌دفعه بالا می‌پره و خیلی بالاتر می‌ره.',
          'Vibrato is not tahrir. In vibrato the voice swings softly around the note. The voices of 10 Western classical singers were measured: they went 0.7 of a piano key to either side on average, 6 times a second. On this note our singer swings about as much. But in tahrir the voice leaps up all at once, and goes much higher.',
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
          'بین این دو تا چیزی نیست: یا اینه یا اون، مثل چراغ که یا روشنه یا خاموش. برای همین صدا می‌پره. صدای پسرها هم وقتی دورگه می‌شه همین‌طوری می‌پره، ولی دست خودشون نیست. کسی که آواز می‌خونه یاد گرفته که دست خودش باشه.',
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
          'یه آزمایشگاه توی پاریس دو تا صفحه کوچیک روی گلوی شجریان گذاشت که نشون می‌ده تارهای صوتی کی به هم می‌خورن. همین کار رو با شاگردش سولماز بدری هم کرد. با هر پرش، تارها توی ۲ یا ۳ لرزش از صدای پُر به صدای نازک می‌رفتن و بعد یه کم نرم‌تر برمی‌گشتن. صدای نازک فقط ۲۵ تا ۸۰ میلی‌ثانیه طول می‌کشید (۱ ثانیه ۱۰۰۰ میلی‌ثانیه‌ست).',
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
  ],
  say: {
    prompt: [
      'یکی از دوست‌هات برای اولین بار آواز می‌شنوه و می‌پرسه: «چرا صداش این‌طوری می‌پره؟» چه جوابی بهش می‌دی؟',
      'A friend hears avaz for the first time and asks: “Why does the voice leap like that?” What do you answer?',
    ],
    points: [
      [
        'صدای پسرها هم وقتی دورگه می‌شه همین‌طوری می‌پره، ولی خواننده این کار رو عمدا می‌کنه',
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
        'توی یه پرش دو تا نت هست: یکی بالا و یکی پایین. خواننده باید کدوم رو درست بخونه؟',
        'There are two notes in a leap: a high one and a low one. Which of them does the singer have to get right?',
      ],
      options: [
        ['اونی که روش پایین می‌آد', 'The one on which the voice comes down'],
        ['نت بالا، چون بهتر شنیده می‌شه', 'The high one, because it is heard better'],
        ['هر دو رو، به یه اندازه', 'Both, just as much'],
        ['هیچ‌کدوم، صدا خودش می‌ره', 'Neither, the voice goes by itself'],
      ],
      answer: 0,
      explain: [
        'آهنگ از نت‌های پایین ساخته شده. نت بالا فقط اون‌ها رو از هم جدا می‌کنه، و کوتاه‌تر از یه پلک زدنه.',
        'The tune is made of the low notes. The high one only keeps them apart, and is shorter than a blink.',
      ],
      because: [
        NONE,
        [
          'اون‌قدر کوتاهه که گوش جاش رو نمی‌گیره. شجریان گاهی ۳ کلید می‌پرید و گاهی ۱۰ کلید.',
          'It is so short that the ear does not take in where it is. Shajarian leapt by 3 keys at one time and by 10 at another.',
        ],
        [
          'جای نت بالا از یه پرش تا پرش دیگه عوض می‌شه.',
          'Where the high note lies changes from one leap to the next.',
        ],
        [
          'خواننده همیشه می‌دونه روی کدوم نت پایین می‌آد.',
          'The singer always knows on which note the voice will come down.',
        ],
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
          'اون‌وقت حداقل ۱ کلید می‌شد، و نرم نبود.',
          'That would be 1 key at the least, and not soft.',
        ],
      ],
    },
  ],
  limits: [
    'فقط صدای ۲ نفر این‌طوری اندازه‌گیری شده، و شاید بقیه جور دیگه‌ای بخونن. فقط از روی صدا نمی‌شه با اطمینان گفت تارهای صوتی چی کار می‌کنن: اینجا هر چیزی که یه‌دفعه بالا بره و فوری برگرده یه پرش حساب می‌شه.',
    'Only 2 people were measured in this way, and others may do it differently. From the sound alone nobody can say for certain what the vocal folds do: the app counts whatever goes up all at once and is back right away as a leap.',
  ],
  sources: [
    {
      text: 'Mohammad-Reza Shajarian (2000), The vocal techniques of the music of Iran. Honar, no. 45',
      farsi: 'محمدرضا شجریان (۱۳۷۹)، تکنیک‌های آوازی موسیقی ایران. فصلنامه هنر، شماره ۴۵',
      url: 'https://www.khabaronline.ir/news/1816945/',
    },
    {
      text: 'Castellengo, During and Henrich Bernardoni (2020), Electroglottographic assessment of tahrir, a Persian vocal technique. International Conference on Voice Physiology and Biomechanics',
      url: 'https://icvpb2020.sciencesconf.org/301552/ICVBP2020_tahrir_castellengo_final_EN_Dec.pdf',
    },
    {
      text: 'Encyclopaedia of the World of Islam, Tahrir (music): the words of Maraghi',
      farsi: 'دانشنامه جهان اسلام، تحریر (موسیقی)',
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
  ],
  builds: ['avaz-poem'],
};
