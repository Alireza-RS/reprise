// What is heard and done in the lessons on avaz. Nearly all of it is the voice of
// one singer, and here and there that of a second, in the recordings that the
// app fetches: nothing in it is made by the app. A passage sounds, its line is drawn while it does, and most of what a
// lesson has to say is said after it was heard. (Only where notes were measured
// in recordings that nobody may pass on, a cello plays them.)

import type { ComponentType } from 'preact';
import { digits } from '../../app/farsi';
import type { Span } from '../../engine/solo/phrases';
import { AVAZES, DASTGAHS, MAHUR, PRAYERS, SHUR } from '../../features/solo/daramad';
import { breathsOfTake, SoloMap } from '../../features/solo/Breaths';
import { EarGame, type Round } from '../../features/solo/EarGame';
import { FinishIt } from '../../features/solo/FinishIt';
import { Guide, type Note } from '../../features/solo/Guide';
import { Ladder } from '../../features/solo/Ladder';
import { Letters } from '../../features/solo/Letters';
import { Beside, Fetched, Listen, Passage } from '../../features/solo/Passage';
import {
  BOTH_HALVES,
  BOTH_WAYS,
  DASHTI,
  FEET,
  FIRST,
  FREE_OF_IT,
  HALFWAY,
  HALVES,
  HEAVEN,
  HEAVEN_SAID,
  LAST_STEP,
  LAST_WORDS,
  LONG_BREATH,
  LONG_TAHRIR,
  MIRROR,
  MIRROR_SAID,
  ONE_BREATH,
  PHRASE,
  SEGAH,
  SILENCE,
  SUNG_LINE,
  SWAY_AND_LEAPS,
  THREE_BREATHS,
  TWO_BREATHS,
  WHOLE_LINE,
} from '../../features/solo/passages';
import { Sand } from '../../features/solo/Sand';
import { SingHere } from '../../features/solo/SingHere';
import { useSounding } from '../../features/solo/sounding';
import { Metre, Syllables } from '../../features/solo/Syllables';
import { useTake } from '../../features/solo/takes';
import { AllBreaths, Arriving, Beginnings, Endings, Notes, Tops } from '../../features/solo/Whole';

/** Five keys down and five keys up. */
const NEAR: Span = [-500, 500];
const SPEEDS = [1, 0.5, 0.25] as const;

const OVER: Round['because'] = ['آخرش روی نت اصلی موند.', 'In the end it stayed on the home note.'];
const over = (keys: number): Round['because'] => [
  `آخرش ${digits(keys)} کلید بالاتر از نت اصلی موند. هنوز منتظری.`,
  `In the end it stayed ${keys} keys above the home note. You are still waiting.`,
];

/** Whether a phrase is over: the last seconds of breaths of Mahur, as they come in it. */
const ENDS: readonly Round[] = [
  { of: MAHUR, span: [33.06, 36.52], answer: 0, because: OVER },
  { of: MAHUR, span: [27.5, 32.51], answer: 1, because: over(2) },
  { of: MAHUR, span: [100.11, 105.67], answer: 0, because: OVER },
  { of: MAHUR, span: [80.8, 84.74], answer: 1, because: over(2) },
  {
    of: MAHUR,
    span: [16.78, 23.64],
    answer: 1,
    because: [
      'آخرش ۱ کلید پایین‌تر از نت اصلی موند: یه قدم مونده به آخر.',
      'In the end it stayed 1 key below the home note: one step before the end.',
    ],
  },
  { of: MAHUR, span: [106.92, 112.57], answer: 0, because: OVER },
];

const IN_MAHUR: Round['because'] = [
  'اولین نت بالای نت اصلی ۲ کلید بالاتره. این ماهوره.',
  'The first note above the home note lies 2 keys higher. That is Mahur.',
];
const IN_SHUR: Round['because'] = [
  'اولین نت بالای نت اصلی فقط ۱ کلید بالاتره. این شوره.',
  'The first note above the home note lies only 1 key higher. That is Shur.',
];
const WHICH: readonly Round[] = [
  { of: MAHUR, span: [69.22, 75.18], answer: 0, because: IN_MAHUR },
  { of: SHUR, span: [94.26, 98.79], answer: 1, because: IN_SHUR },
  { of: SHUR, span: [35.62, 39.41], answer: 1, because: IN_SHUR },
  { of: MAHUR, span: [94.03, 98.42], answer: 0, because: IN_MAHUR },
  { of: SHUR, span: [70.54, 75.67], answer: 1, because: IN_SHUR },
  { of: MAHUR, span: [33.06, 36.52], answer: 0, because: IN_MAHUR },
];

/** What happens in the opening of Mahur, and when. */
const THROUGH_MAHUR: readonly Note[] = [
  {
    at: 0.17,
    says: [
      'نت اصلی، و بیشتر از ۴ ثانیه هیچ چیز دیگه‌ای. بعد ۳ تا نت پایین‌تر از اون.',
      'The home note, and nothing else for more than 4 seconds. Then the 3 notes below it.',
    ],
  },
  {
    at: 11.65,
    says: [
      'اولین نت بالای نت اصلی. این نفس هنوز نمی‌رسه: یه قدم مونده وایمیسه.',
      'The first note above the home note. This breath does not arrive yet: it stops one step before.',
    ],
  },
  {
    at: 24.71,
    says: [
      'یه نت بالاتر. حالا هر ۶ تا نت رو شنیدی. ولی صدا بالا می‌مونه، و تو منتظر.',
      'One note higher. Now you have heard all 6 notes. But the voice stays up, and you are waiting.',
    ],
  },
  {
    at: 33.06,
    says: [
      'یه تحریر کوتاه، و برای اولین بار یه نفس روی نت اصلی تموم می‌شه.',
      'A short tahrir, and for the first time a breath ends on the home note.',
    ],
  },
  {
    at: 37.27,
    says: [
      'از پایین تا بالا، قدم آخر، و نت اصلی. بعدش ۴ ثانیه سکوت: یه چیزی داره می‌آد.',
      'From below to above, the last step, and the home note. After it 4 seconds of silence: something is coming.',
    ],
  },
  {
    at: 48.4,
    says: [
      'شعر: «بخت جوان دارد آن که…». صدا روی «دا» می‌مونه.',
      'The poem: “bakht-e javan darad an ke…”. The voice stays on “da”.',
    ],
  },
  {
    at: 53.86,
    says: [
      '«…با تو قرین است». حالا «ری» کشیده می‌شه، و مصرع اول روی نت اصلی تموم می‌شه.',
      '“…ba to qarin ast”. Now “ri” is drawn out, and the first half of the line ends on the home note.',
    ],
  },
  {
    at: 60.93,
    says: [
      'مصرع دوم. طولانی‌ترین هجای شعر اینجاست: «دَد»، ۳.۶ ثانیه.',
      'The second half. The longest syllable of the poem is here: “dad”, 3.6 seconds.',
    ],
  },
  {
    at: 78.36,
    says: [
      'یه بیت دیگه: «آینه‌ای پیش آفتاب…». صدا بالا می‌ره و بالا می‌مونه. جمله هنوز فعل نداره.',
      'Another line: “ayene-i pish-e aftab…”, a mirror before the sun. The voice goes up and stays up. The sentence has no verb yet.',
    ],
  },
  {
    at: 85.7,
    says: [
      '«…نهادست». فعل می‌آد، و با فعل، نت اصلی. اوج این آواز هم توی همین نفسه.',
      '“…nahadast”, has been set. The verb comes, and with the verb the home note. The peak of this avaz is in this breath too.',
    ],
  },
  {
    at: 94.03,
    says: [
      'مصرع دوم همون بیت، توی ۲ نفس. هر دو روی نت اصلی می‌شینن.',
      'The second half of that line, in 2 breaths. Both of them settle on the home note.',
    ],
  },
  {
    at: 106.92,
    says: [
      'شعر تموم شده، آواز نه. مثل اول، دوباره بدون کلمه.',
      'The poem is over, and the avaz is not. As at the beginning, it is without words again.',
    ],
  },
  {
    at: 113.64,
    says: [
      'آخرین نفس، نزدیک ۱۲ ثانیه: یه بار دیگه از بالا تا پایین، قدم آخر، و نت اصلی. فرود.',
      'The last breath, nearly 12 seconds: once more from above to below, the last step, and the home note. The way back.',
    ],
  },
];
/** The breath of Segah once more. */
const THROUGH_ONE_BREATH: readonly Note[] = [
  {
    at: 119.28,
    says: ['از نت اصلی راه می‌افته و بالا می‌ره.', 'It sets out from the home note, and climbs.'],
  },
  {
    at: 120.36,
    says: ['تحریر: نزدیک ۱۸ تا پرش توی ۴.۵ ثانیه.', 'Tahrir: about 18 leaps in 4.5 seconds.'],
  },
  {
    at: 125.8,
    says: [
      'اوج: ۶.۳ کلید بالاتر از نت اصلی. ۱ ثانیه اون بالا می‌مونه.',
      'The peak: 6.3 keys above the home note. It stays up there for 1 second.',
    ],
  },
  {
    at: 126.86,
    says: ['فرود، با ۶ تا پرش دیگه.', 'The way back, with 6 more leaps.'],
  },
  {
    at: 128.38,
    says: [
      'قدم آخر: صدا روی نتی صبر می‌کنه که پیانو نداره، ۱.۵ کلید بالاتر. منتظری.',
      'The last step: the voice waits on a note that no piano has, 1.5 keys up. You are waiting.',
    ],
  },
  { at: 129.47, says: ['نت اصلی. رسید.', 'The home note. It has arrived.'] },
];

/**
 * Mahmud Karimi's heights around home in shur, in cents above it (Shafiei, 2021). His table counts
 * them from C, the note under home. Home is D, 210 cents above it.
 */
export const KARIMI = [-210, 0, 137, 288, 486];
/** Any home note does: this one lies well for a cello. */
const HOME = 50;

/** The map of an opening, once it is there. */
function MapOf({ of }: { of: typeof MAHUR }) {
  const { take } = useTake(of);
  const voice = useSounding();
  if (take) return <SoloMap take={take} isInLesson />;
  return (
    <>
      <Listen of={voice} hear={() => voice.play('0', of, (all) => breathsOfTake(all)[0]!.span)} />
      <Fetched all={[of]} />
    </>
  );
}

export const AVAZ_DEMOS: Record<string, ComponentType> = {
  letters: Letters,
  'avaz-letters': () => <Passage of={MAHUR} span={MIRROR} said={MIRROR_SAID} />,
  'avaz-stays': () => <Passage of={MAHUR} span={HEAVEN} said={HEAVEN_SAID} />,
  'avaz-parts': () => <Passage of={MAHUR} span={PHRASE} />,

  'avaz-one-breath': () => <Passage of={SEGAH} span={ONE_BREATH} />,
  'avaz-breaths': () => <AllBreaths of={MAHUR} />,
  'avaz-first': () => <Passage of={MAHUR} span={FIRST} />,
  'avaz-silence': () => <Passage of={MAHUR} span={SILENCE} />,
  'avaz-long-breath': () => <Passage of={PRAYERS.homayun} span={LONG_BREATH} />,
  'sing-first': () => <SingHere of={MAHUR} at={0.3} />,

  'avaz-halfway': () => <Beside parts={HALFWAY} />,
  'avaz-endings': () => <Endings of={MAHUR} />,
  'avaz-last-step': () => <Passage of={MAHUR} span={[69.22, 75.18]} />,
  'avaz-over': () => (
    <EarGame
      options={[
        ['تموم شد', 'It is over'],
        ['هنوز نه', 'Not yet'],
      ]}
      rounds={ENDS}
    />
  ),
  'avaz-finish': () => <FinishIt of={MAHUR} span={PHRASE} end={LAST_STEP} />,

  'avaz-before-words': () => <AllBreaths of={MAHUR} count={5} />,
  'avaz-arriving': () => <Arriving of={MAHUR} count={3} reach={NEAR} />,
  'avaz-hello': () => (
    <Beside
      parts={[
        { name: ['ماهور', 'Mahur'], of: MAHUR, span: FIRST },
        { name: ['شور', 'Shur'], of: SHUR, span: [2.18, 11.11] },
      ]}
    />
  ),
  'sing-second': () => <SingHere of={MAHUR} at={5.3} />,

  'avaz-line': () => <Passage of={MAHUR} span={WHOLE_LINE} sung={SUNG_LINE} />,
  'avaz-metre': () => <Metre halves={HALVES} feet={FEET} />,
  'avaz-syllables': () => <Syllables of={MAHUR} parts={BOTH_HALVES} />,
  'sing-line': () => <SingHere of={MAHUR} at={48.6} />,

  'avaz-side': () => <Beside parts={BOTH_WAYS} />,
  'avaz-notes': () => <Notes of={[MAHUR, SHUR]} reach={NEAR} />,
  'avaz-which': () => (
    <EarGame
      options={[
        ['ماهور', 'Mahur'],
        ['شور', 'Shur'],
      ]}
      rounds={WHICH}
    />
  ),
  'avaz-beginnings': () => (
    <Beginnings
      groups={[
        { name: ['دستگاه‌ها', 'The dastgahs'], all: DASTGAHS.filter(({ by }) => by === MAHUR.by) },
        { name: ['آوازها', 'The avazes'], all: AVAZES },
        {
          name: ['۴ تاشون با صدای محمد معتمدی', '4 of them sung by Mohammad Motamedi'],
          all: [PRAYERS.shur, PRAYERS.tork, PRAYERS.afshari, PRAYERS.dashti],
        },
      ]}
    />
  ),
  'sing-shur': () => <SingHere of={SHUR} at={57.3} />,

  'avaz-sand': () => <Sand of={SEGAH} span={THREE_BREATHS} reach={[-1, 5]} />,
  'beside-keys': () => (
    <Ladder
      rungs={KARIMI.map((cents) => {
        const midi = HOME + cents / 100;
        return { midi, share: 1, spread: 0, from: midi, to: midi };
      })}
      home={HOME}
      moved={0}
      says={[
        'اونی که پررنگ‌تره بین دو تا کلید می‌افته: پیانو اون رو نداره. اینجا یه ویولن‌سل نت‌های خواننده رو می‌زنه.',
        'The stronger one lies between two keys: a piano does not have it. Here a cello plays the notes of the singer.',
      ]}
    />
  ),
  'avaz-between': () => <Notes of={[SEGAH]} reach={[-200, 700]} />,
  'avaz-two-singers': () => <Notes of={[SHUR, PRAYERS.shur]} reach={NEAR} />,

  'tahrir-after': () => <Passage of={DASHTI} span={LAST_WORDS} sung={FREE_OF_IT} />,
  'tahrir-beside': () => <Beside parts={SWAY_AND_LEAPS} speeds={SPEEDS} />,
  'tahrir-slowly': () => <Passage of={DASHTI} span={LONG_TAHRIR} speeds={SPEEDS} />,
  'tahrir-two': () => <Beside parts={TWO_BREATHS} speeds={SPEEDS} />,
  'sing-leaps': () => <SingHere of={MAHUR} at={33.3} />,

  'avaz-climb': () => <Passage of={SHUR} span={[78.05, 98.79]} />,
  'avaz-tops': () => <Tops of={SHUR} />,
  'avaz-down': () => <Passage of={SHUR} span={[84.78, 98.79]} />,
  'sing-down': () => <SingHere of={SHUR} at={94.5} />,

  'avaz-guide': () => <Guide of={MAHUR} notes={THROUGH_MAHUR} />,
  'avaz-map': () => <MapOf of={SHUR} />,
  'avaz-again': () => <Guide of={SEGAH} span={ONE_BREATH} notes={THROUGH_ONE_BREATH} />,
  'sing-whole': () => <SingHere of={MAHUR} at={54} />,
};
