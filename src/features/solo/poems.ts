// What is sung in the openings: of every poem its first couplet. The recordings
// come without the words, so these were heard in them and then looked up at
// ganjoor.net. Homayun has none (it is sung on "friend" and "alas"). What is
// sung in Shur could not be found there, nor could what is sung in Rast-Panjgah.

import type { Both, Verse } from '../../app/farsi';

const by = (fa: string, en: string): Both => [
  `${fa}. توی همین آواز می‌شنویش`,
  `${en}. It is sung in this very avaz`,
];
const SAADI = by('سعدی', 'Saadi');
const HAFEZ = by('حافظ', 'Hafez');

/** By what the site keeps the opening under. */
export const POEMS: Readonly<Record<string, Verse>> = {
  // Mahur: ghazal 86.
  'o:127122': {
    halves: ['بخت جوان دارد آن که با تو قرین است', 'پیر نگردد که در بهشت بـرین است'],
    en: 'Whoever is close to you has a fortune that is young, and does not grow old: they are in the highest paradise.',
    by: SAADI,
  },
  // Segah: ghazal 437.
  'o:127131': {
    halves: ['بگذار تا مقابل روی تو بگذریم', 'دزدیده در شمایل خوب تو بنگریم'],
    en: 'Let us pass before your face, and steal a look at how lovely you are.',
    by: SAADI,
  },
  // Chahargah: ghazal 317.
  'o:127145': {
    halves: ['فاش می‌گویم و از گفته خود دلشادم', 'بنده عشقم و از هر دو جهان آزادم'],
    en: 'I say it openly, and am glad that I say it: I am a slave of love, and free of both worlds.',
    by: HAFEZ,
  },
  // Nava: ghazal 2.
  'o:127154': {
    halves: ['صلاح کار کجا و من خـراب کجا', 'ببین تفاوت ره کز کجاست تا به کجا'],
    en: 'Where is good sense, and where am I in my ruin? See how far the one road is from the other.',
    by: HAFEZ,
  },
  // Abu’ata: ganjoor.net/hafez/montasab/sh118.
  'o:127368': {
    halves: ['اگر ز کوی تو بویی به من رسـاند باد', 'به مژده جان و جهان را به باد خواهم داد'],
    en: 'If the wind brings me a scent of your street, I will give my life and the world to the wind for the good news.',
    by: by('از غزل‌هایی که به حافظ نسبت می‌دن', 'From a ghazal ascribed to Hafez'),
  },
  // Bayat-e Tork: ghazal 60.
  'o:127347': {
    halves: ['شب فراق که داند که تا سحر چندست', 'مگر کسی که به زندان عشق در بندست'],
    en: 'Who knows how long the night of parting is until dawn? Only one who lies bound in the prison of love.',
    by: SAADI,
  },
  // Afshari: ghazal 413.
  'o:127350': {
    halves: ['آن نه روی است که من وصف جمالش دانم', 'این حدیث از دگری پرس که من حیـرانم'],
    en: 'That is no face whose beauty I could describe. Ask somebody else about it, for I am lost in wonder.',
    by: SAADI,
  },
  // Dashti: ghazal 366.
  'o:127352': {
    halves: ['گو خلق بدانند که من عاشق و مستـم', 'آوازه درست است که من توبه شکستم'],
    en: 'Let the whole world know that I am in love, and drunk. The rumour is true: I have broken my vow.',
    by: SAADI,
  },
  // Bayat-e Esfahan: ghazal 330.
  'o:127371': {
    halves: ['تو همچو صبحی و من شـمع خلوت سحرم', 'تبسمی کن و جان بین که چون همی‌سپرم'],
    en: 'You are like the morning, and I am the candle of the lonely hour before it. Smile, and see how I give up my life.',
    by: HAFEZ,
  },
  // What Mohammad Motamedi sings. Shur: ganjoor.net/saadi/mavaez/ghazal2/sh1.
  'motamedi-shur': {
    halves: ['ثنـا و حمد بی‌پایان خدا را', 'که صنعش در وجود آورد ما را'],
    en: 'Praise and thanks without end to God, whose art has brought us into being.',
    by: SAADI,
  },
  // Homayun: ganjoor.net/saadi/mavaez/ghazal2/sh7.
  'motamedi-homayun': {
    halves: ['بودم بر آن که عشق تو پنهان کنم ولیک', 'شهـری تمام غلغله و ماجرای توست'],
    en: 'I had meant to keep my love for you hidden, but a whole town is full of it and in uproar.',
    by: SAADI,
  },
  // Bayat-e Tork: ganjoor.net/moulavi/shams/ghazalsh/sh2020.
  'motamedi-tork': {
    halves: ['ای خدا این وصل را هجران مکن', 'سرخوشان عشق را نالان مـکن'],
    en: 'O God, do not turn this being together into parting. Do not make those cry out who are drunk with love.',
    by: by('مولانا', 'Rumi'),
  },
  // Afshari: ganjoor.net/vahshi/farhad-shirin/sh1.
  'motamedi-afshari': {
    halves: ['الهی سینه‌ای ده آتـش افروز', 'در آن سینه دلی وان دل همه سوز'],
    en: 'O God, give me a breast that kindles fire, in that breast a heart, and that heart all burning.',
    by: by('وحشی بافقی', 'Vahshi Bafqi'),
  },
  // Dashti: ganjoor.net/jami/7ourang/7-4/sh5.
  'motamedi-dashti': {
    halves: ['ای حیات دل هر زنده دلی', 'سرخ رویی ده هر جا خجـلی'],
    en: 'You who are the life of every living heart, who give back the colour to every face that shame has made pale.',
    by: by('جامی', 'Jami'),
  },
};
