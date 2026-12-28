// Moments of famous singers that leave a listener wondering what that was. A
// program cannot tell which those are, and nor can anybody who has not listened.
// So each is here because people who listen, or who know this music, say so, and
// the page says who: what they wrote, or that no other part of the film is played
// again as often (looked up in December 2026).
//
// The app keeps nothing of them. A film stays in the player of the site to which
// the singer, the label or the station gave it, and a radio programme on the
// website of its archive.

import type { Both, Verse } from '../../app/farsi';

export interface Moment {
  who: Both;
  what: Both;
  /** The film's name on YouTube. */
  film: string;
  /** Where the player begins, in seconds: a breath or two before the moment. */
  from: number;
  says: Both;
  /** What is sung there, where it is a poet of old. */
  poem?: Verse;
  /** What to listen for. Nothing is said about what is to be heard: that is for the ear, and for the lesson it leads to. */
  asks: Both;
  lesson: string;
}

const SHAJARIAN: Both = ['محمدرضا شجریان', 'Mohammad-Reza Shajarian'];
const HOMAYOUN: Both = ['همایون شجریان', 'Homayoun Shajarian'];

export const MOMENTS: readonly [Moment, ...Moment[]] = [
  {
    who: SHAJARIAN,
    what: ['توی دفتر رادیو NPR آمریکا، نوروز ۱۳۹۲', 'In the office of NPR, Nowruz 2013'],
    film: 'GnI4R9Bdl3g',
    from: 680,
    // npr.org/2013/05/20/185533273, and what listeners wrote under the film.
    says: [
      'اینجا بیشتر از ۷۰ سالشه و کنار یه میز می‌خونه، بدون صحنه. از ۱۱:۲۰ نیم دقیقه گوش کن. شنونده‌ها زیر ویدیو پشت سر هم همین ثانیه‌ها رو نوشتن: ۱۱:۲۶، ۱۱:۳۴، ۱۱:۳۵. خود NPR نوشته صداش مو به تن آدم سیخ می‌کنه.',
      'He is over 70 here and sings beside a desk, without a stage. Listen for half a minute from 11:20. Under the film one listener after another has written down these very seconds: 11:26, 11:34, 11:35. NPR itself, an American radio station, wrote that the sound gives you goosebumps.',
    ],
    // ganjoor.net, Baba Taher, 249.
    poem: {
      halves: ['رفیقان قدر یکدیگر بدانیـد', 'اجل سنگست و آدم مثل شیشه'],
      en: 'Friends, know what you are worth to one another: death is a stone, and we are glass.',
      by: [
        'باباطاهر. شجریان یه کم بعد همین رو می‌خونه',
        'Baba Taher. Shajarian sings this a little later',
      ],
    },
    asks: [
      'صداش اونجا روی یه نت می‌لرزه، یا از یه نت می‌پره به یه نت دیگه و برمی‌گرده؟',
      'Does his voice sway on one note there, or does it leap from one note to another and back?',
    ],
    lesson: 'tahrir',
  },
  {
    who: HOMAYOUN,
    what: ['صنما، با سهراب پورناظری', 'Sanama, with Sohrab Pournazeri'],
    film: 'wDES77ndVFg',
    from: 60,
    // The teacher is Emre Yücelen, and his film is called "İnanılmaz Gırtlak Oyunları".
    says: [
      'پسر شجریانه. یه استاد آواز توی ترکیه درباره همین آهنگ یه ویدیو ساخته و اسمش رو گذاشته «بازی‌های باورنکردنی حنجره». بیشتر از همه، ۱:۰۴ تا ۱:۲۴ دوباره پخش می‌شه.',
      'He is Shajarian’s son. A singing teacher in Turkey made a film about this very song and called it “Unbelievable throat play”. What is played again most is 1:04 to 1:24.',
    ],
    // ganjoor.net, Rumi, Divan-e Shams, ghazal 2095.
    poem: {
      halves: ['با من صنما دل یک دله کن', 'گر سـر ننهم آنگه گله کن'],
      en: 'Be wholehearted with me, my idol. If I do not lay down my head, then complain of me.',
      by: ['مولانا، دیوان شمس، غزل ۲۰۹۵', 'Rumi, Divan-e Shams, ghazal 2095'],
    },
    asks: [
      'سعی کن بازی‌های گلوش رو با انگشت بشماری. تندتر از اونه که بتونی؟ توی درس همین کار رو آهسته می‌کنی.',
      'Try to count on your fingers what his throat does. Is it too quick for you? In the lesson you do the same slowly.',
    ],
    lesson: 'tahrir-sung',
  },
  {
    who: ['حمیرا', 'Homeyra'],
    what: ['صبرم عطا کن', '“Grant me patience”'],
    film: 'bxq0uXtg9qk',
    from: 90,
    // golha.co.uk/en/people/19/humayra
    says: [
      'آرشیو گلها، که برنامه‌های موسیقی رادیو ایران رو جمع کرده، این رو یکی از اثرهای موندگار موسیقی ایران می‌دونه. می‌نویسه بعضی موسیقی‌دان‌ها حمیرا رو با ماریا کالاس، خواننده معروف اپرا، مقایسه می‌کنن. آوازش رو هم پایین‌تر پیدا می‌کنی، توی «رادیوی قدیم».',
      'The archive of Golha, which has gathered the music programmes of Iranian radio, calls this one of the monuments of Persian music. It says that some musicians compare Homeyra to Maria Callas, the great opera singer. You find her avaz further down too, under “The radio of old”.',
    ],
    asks: [
      'باهاش نفس بکش: هر وقت اون نفس گرفت، تو هم بگیر، و آروم بدش بیرون تا نفس بعدیش. تا کجا باهاش می‌مونی؟',
      'Breathe with her: whenever she takes a breath, take one too, and let it out slowly until her next. How far do you keep up with her?',
    ],
    lesson: 'avaz-breath',
  },
  {
    who: ['هایده', 'Hayedeh'],
    what: ['تنها با گل‌ها', '“Alone with the flowers”'],
    film: '6P-E6UuLjSs',
    from: 95,
    // en.wikipedia.org/wiki/Hayedeh
    says: [
      'این یکی آهنگه، نه آواز. ولی هایده هم از همین راه اومده: آواز رو پیش علی تجویدی یاد گرفت و توی برنامه گلها خوند. بیشتر از همه، دور و بر ۱:۵۴ دوباره پخش می‌شه.',
      'This one is a song and not avaz. But Hayedeh came the same way: she learned avaz from Ali Tajvidi and sang in the programme Golha. What is played again most lies around 1:54.',
    ],
    asks: [
      'این آهنگه، پس ضرب داره: باهاش پا بزن. بعد یه آواز پخش کن و باز پا بزن. اگه آواز ضرب نداره، نظمش از کجا می‌آد؟',
      'This is a song, so it has a beat: tap your foot to it. Then play an avaz, and tap your foot again. If avaz has no beat, where does its order come from?',
    ],
    lesson: 'avaz-poem',
  },
  {
    who: SHAJARIAN,
    what: ['ساز و آواز، از آلبوم «در خیال»', 'Saz o Avaz, from Dar Khiyal'],
    film: 'CbRRwNKazPE',
    from: 80,
    says: [
      'این دیگه خود آوازه: شعر می‌خونه، بدون ضرب، و ساز جوابش رو می‌ده. بیشتر از همه، ۱:۲۴ تا ۱:۴۷ دوباره پخش می‌شه.',
      'This is avaz itself: he sings a poem, without a beat, and an instrument answers him. What is played again most is 1:24 to 1:47.',
    ],
    asks: [
      'هر وقت شجریان ساکت شد، آخرین نتش رو زیر لب نگه دار. جمله بعدی هم روی همون نت تموم می‌شه؟',
      'Whenever Shajarian falls silent, keep humming his last note. Does the next phrase end on that note too?',
    ],
    lesson: 'avaz-home',
  },
  {
    who: HOMAYOUN,
    what: ['سیمرغ، با ارکستر و گروه کر', 'Simorgh, with orchestra and choir'],
    film: '0_UiKVdOBpE',
    from: 1345,
    // mehrnews.com/news/1352620
    says: [
      'داستان زال از شاهنامه: پسری که باباش توی کوه ولش می‌کنه و سیمرغ بزرگش می‌کنه. همایون شعر خود فردوسی رو می‌خونه. بیشتر از همه، دور و بر ۲۲:۴۰ دوباره پخش می‌شه.',
      'The story of Zal from the Shahnameh: a boy whose father leaves him in the mountains, and whom the bird Simorgh brings up. Homayoun sings Ferdowsi’s own lines. What is played again most lies around 22:40.',
    ],
    asks: [
      'بالاترین نتش رو پیدا کن. چقدر طول کشید تا برسه اونجا؟ و بعدش چطور اومد پایین؟',
      'Find his highest note. How long did it take him to get there? And how did he come down again?',
    ],
    lesson: 'avaz-height',
  },
  {
    who: SHAJARIAN,
    what: ['ربنا، ۱۳۵۸', 'Rabbana, 1979'],
    film: '6QZCa8TIZAs',
    from: 0,
    // en.wikipedia.org/wiki/Rabbana
    says: [
      'فقط صداست، بدون هیچ سازی. یه دعای عربیه، و این رو خوند تا شاگردهاش یاد بگیرن چطور بخوننش. بعد ۳۰ سال توی ماه رمضون، قبل از افطار، از رادیو و تلویزیون ایران پخش شد.',
      'Only the voice, without any instrument. It is a prayer in Arabic, and he sang it to show his pupils how it is done. Then for 30 years Iranian radio and television broadcast it in Ramadan, before the fast is broken.',
    ],
    asks: [
      'هر بار که یه نت بالاتر از همه نت‌های قبلی شنیدی، یه انگشت باز کن. بعد از ۱ دقیقه چند تا شد؟',
      'Each time you hear a note that is higher than all before it, open one finger. How many are there after 1 minute?',
    ],
    lesson: 'avaz-daramad',
  },
  {
    who: ['سهراب پورناظری', 'Sohrab Pournazeri'],
    what: ['بداهه‌خونی روی صحنه', 'Improvised, on stage'],
    film: 'RhaA9S5H6cM',
    from: 540,
    says: [
      'نوازنده‌ایه که با همایون روی صحنه می‌ره. اینجا خودش می‌خونه، اون هم بداهه: همون لحظه می‌سازتش. یکی زیر ویدیو نوشته: «از ۹:۰۵ نمی‌تونم بیام بیرون.»',
      'He is a player who goes on stage with Homayoun. Here he sings himself, and improvises: he makes it up as he goes. Somebody wrote under the film: “I cannot get out of 9:05.”',
    ],
    asks: [
      'اگه همون لحظه می‌سازتش، از کجا می‌دونه بعدش کدوم نت خوبه؟',
      'If he makes it up as he goes, how does he know which note may come next?',
    ],
    lesson: 'avaz-dastgah',
  },
];

/** Where a film can be watched by itself, from its moment on. */
export const ownPage = ({ film, from }: Moment): string =>
  `https://www.youtube.com/watch?v=${film}${from ? `&t=${from}s` : ''}`;
