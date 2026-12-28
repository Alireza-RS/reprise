// Where there is more to learn from, once somebody has begun: the openings of
// all the dastgahs, the great singers on the radio, and music of the learner's
// own.

import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { digits, type Both } from '../../app/farsi';
import { go } from '../../app/router';
import { micSampleRate, onMicFrame, startMic } from '../../audio/mic';
import { FineEar } from '../../engine/solo/fine';
import { Lines, Named, useFarsi } from '../../ui/farsi';
import { Fold } from '../../ui/Fold';
import { useSoundFiles } from '../songs/soundfiles';
import { MicGate, SWITCH_ON } from '../voice/parts';
import { His } from './Credit';
import {
  AVAZES,
  DASTGAHS,
  isHere,
  LICENCE,
  useSilent,
  voiceFor,
  voicesIn,
  type Daramad,
} from './daramad';
import { Coming, type Fetching } from './fetching';
import { LONGEST, NAMELESS, takeLine, takeSolo } from './keep';
import { DONE, listening, roomHears } from './words';

// ---- on the radio --------------------------------------------------------------------------

const archive = (id: number): string => `https://www.golha.co.uk/fa/programme/${id}`;

/** Avaz by the great singers of the Golha programmes, with the instrument that answers them, as the archive has it. */
const WITH_ANSWERS: readonly {
  who: Both;
  /** The dastgah, and who plays. */
  with: Both;
  programme: Both;
  /** What the archive keeps the programme under. */
  id: number;
  from: string;
  to: string;
}[] = [
  {
    who: ['حمیرا', 'Homeyra'],
    with: ['شور، با ویولن پرویز یاحقی', 'Shur, with the violin of Parviz Yahaqqi'],
    programme: ['گلهای رنگارنگ ۵۷۰', 'Golha-ye Rangarang 570'],
    id: 1507,
    from: '13:18',
    to: '18:04',
  },
  {
    who: ['حمیرا', 'Homeyra'],
    with: ['همایون، با ویولن پرویز یاحقی', 'Homayoun, with the violin of Parviz Yahaqqi'],
    programme: ['گلهای رنگارنگ ۵۰۰', 'Golha-ye Rangarang 500'],
    id: 1437,
    from: '13:45',
    to: '16:32',
  },
  {
    who: ['ایرج', 'Iraj'],
    with: ['چهارگاه، با تار فرهنگ شریف', 'Chahargah, with the tar of Farhang Sharif'],
    programme: ['گلهای رنگارنگ ۵۴۹', 'Golha-ye Rangarang 549'],
    id: 1486,
    from: '11:35',
    to: '14:22',
  },
  {
    who: ['ایرج', 'Iraj'],
    with: ['همایون، با تار فرهنگ شریف', 'Homayoun, with the tar of Farhang Sharif'],
    programme: ['یک شاخه گل ۴۱۹', 'Yek Shakheh Gol 419'],
    id: 926,
    from: '35:56',
    to: '44:05',
  },
  {
    who: ['هایده', 'Hayedeh'],
    with: ['سه‌گاه، با ویولن علی تجویدی', 'Segah, with the violin of Ali Tajvidi'],
    programme: ['گلهای رنگارنگ ۴۷۰', 'Golha-ye Rangarang 470'],
    id: 1407,
    from: '15:06',
    to: '18:26',
  },
];

/** Moments of the programme Golha-ye Tazeh in which Shajarian sings and no instrument answers him. */
const ALONE: readonly {
  mode: Both;
  /** How the poem begins, and whose it is. */
  poem: string;
  poet: Both;
  number: number;
  /** What the archive keeps the programme under. */
  id: number;
  from: string;
  to: string;
}[] = [
  {
    mode: ['ماهور', 'Mahur'],
    poem: 'بر سر آنم که گر ز دست برآید',
    poet: ['حافظ', 'Hafez'],
    number: 31,
    id: 1000,
    from: '0:37',
    to: '1:16',
  },
  {
    mode: ['بیات اصفهان', 'Bayat-e Esfahan'],
    poem: 'شب چو در بستم و مست از می نابش کردم',
    poet: ['فرخی یزدی', 'Farrokhi Yazdi'],
    number: 25,
    id: 995,
    from: '10:13',
    to: '10:56',
  },
  {
    mode: ['بیات ترک', 'Bayat-e Tork'],
    poem: 'اگر تو فارغی از حال دوستان یارا',
    poet: ['سعدی', 'Saadi'],
    number: 42,
    id: 1011,
    from: '14:49',
    to: '15:35',
  },
  {
    mode: ['بیات اصفهان', 'Bayat-e Esfahan'],
    poem: 'دیده دریا کنم و صبر به صحرا فکنم',
    poet: ['حافظ', 'Hafez'],
    number: 138,
    id: 1106,
    from: '17:17',
    to: '18:27',
  },
  {
    mode: ['ابوعطا', 'Abu’ata'],
    poem: 'گر تیغ برکشد که محبان همی زنم',
    poet: ['سعدی', 'Saadi'],
    number: 142,
    id: 1110,
    from: '18:30',
    to: '19:32',
  },
];

/** One part of a programme: it opens on the website of its archive. */
function Part(props: {
  id: number;
  name: string;
  about: ComponentChildren;
  from: string;
  to: string;
  en: string;
}) {
  const { id, name, about, from, to, en } = props;
  return (
    <li>
      <a href={archive(id)} target="_blank" rel="noopener noreferrer">
        <b>{name}</b>
        <span class="fa">{about}</span>
        <time>
          {digits(from)} تا {digits(to)}
        </time>
        <span class="cap" lang="en" dir="ltr">
          {en}
        </span>
      </a>
    </li>
  );
}

export function Golha() {
  return (
    <Fold name="golha" class="fold" data-testid="golha">
      <summary>
        <Named
          of={[
            'رادیوی قدیم: حمیرا، ایرج، هایده، شجریان',
            'The radio of old: Homeyra, Iraj, Hayedeh, Shajarian',
          ]}
        />
      </summary>
      <Lines
        of={[
          'این آوازها از برنامه «گلها» مونده، از رادیو ایران قبل از انقلاب. خواننده یه غزل می‌خونه و ساز جوابش رو می‌ده. یکی رو بزن تا سایت گلها باز بشه. اونجا کنار هر تیکه یه بلندگوی کوچیک هست: بلندگوی همون دقیقه‌ای رو بزن که اینجا نوشته.',
          'These are from the programme Golha, on Iranian radio before the revolution. The singer sings a ghazal, and an instrument answers. Press one, and the website of Golha opens. There is a small loudspeaker beside each part there: press the one at the minute that is written here.',
        ]}
      />
      <ul class="moments">
        {WITH_ANSWERS.map((one) => (
          <Part
            key={one.id}
            {...one}
            name={one.who[0]}
            about={one.with[0]}
            en={`${one.who[1]}: ${one.with[1]}, ${one.programme[1]}`}
          />
        ))}
      </ul>
      <h4>
        <Named of={['شجریان، تنها و بدون ساز', 'Shajarian, alone and without an instrument']} />
      </h4>
      <Lines
        of={[
          'شجریان جوون که بود، توی روستای رادکان معلم بود. شب‌ها تا دیروقت بیدار می‌موند تا رادیو برنامه گلها رو پخش کنه، و همون آوازها رو تمرین می‌کرد. چند سال بعد، خودش توی همون برنامه خوند.',
          'When Shajarian was young he was a teacher in the village of Radkan. At night he stayed up late for the programme Golha on the radio, and practised the avaz he heard there. A few years later he sang in that programme himself.',
        ]}
      />
      <Lines
        of={[
          'اینجاها تنها می‌خونه، پس برای تمرین هم خوبه. بالاتر، زیر «آواز خودت رو بیار»، میکروفن رو روشن کن و بعد پخشش کن.',
          'In these places he sings alone, so they are good to practise with as well. Switch the microphone on under “Bring an avaz of your own” further up, and then play it.',
        ]}
      />
      <ul class="moments">
        {ALONE.map((one) => (
          <Part
            key={one.id}
            {...one}
            name={one.mode[0]}
            about={
              <>
                «{one.poem}» <span class="muted">{one.poet[0]}</span>
              </>
            }
            en={`${one.mode[1]}, ${one.poet[1]}, Golha-ye Tazeh ${one.number}`}
          />
        ))}
      </ul>
    </Fold>
  );
}

// ---- the opening of every dastgah ----------------------------------------------------------

export function Daramads({ fetching }: { fetching: Fetching }) {
  useSilent();
  /** In so many of them there is a choice of voices. */
  const many = [...DASTGAHS, ...AVAZES].filter((one) => voicesIn(one).length > 1).length;
  const group = (all: readonly Daramad[], name: Both) => (
    <div class="modes" role="group" aria-label={name.join(' / ')}>
      <span class="head">
        <Named of={name} />
      </span>
      {all.map((one) => (
        <button
          type="button"
          class={`chip${voicesIn(one).every(isHere) ? ' kept' : ''}`}
          disabled={fetching.isBusy}
          key={one.from}
          onClick={() => void fetching.open(voiceFor(one), 'list', go)}
          data-testid={`daramad-${one.from}`}
        >
          <Named of={one.name} />
        </button>
      ))}
    </div>
  );
  return (
    <Fold name="daramads" class="fold" data-testid="daramads">
      <summary>
        <Named of={['همه دستگاه‌ها', 'Every dastgah']} />
      </summary>
      <Lines
        of={[
          'اینجا درآمد هر دستگاه رو یه نفر تنها می‌خونه، بدون ساز. یکی رو بزن تا دانلود بشه (هر صدا ۲ تا ۸ MB) و جمله‌به‌جمله باز بشه. بعد از ماهور، شور رو امتحان کن. راست‌پنج‌گاه رو خواننده خودش با گوشی ضبط کرده، بقیه توی استودیو ضبط شدن.',
          'Here one person sings the daramad of each dastgah alone, without an instrument. Press one: it is downloaded (2 to 8 MB for each voice) and opens phrase by phrase. After Mahur, try Shur. The singer of Rast-Panjgah recorded it himself on a phone; all the others were recorded in a studio.',
        ]}
      />
      <Lines
        of={[
          `${digits(many)} تاشون بیشتر از یه صدا داره. توی صفحه خودش انتخاب می‌کنی با صدای کی گوش کنی. ✓ یعنی همه صداهاش دیگه اینجاست.`,
          `In ${many} of them more than one voice sings. You choose whose voice you hear on the page that opens. A ✓ means that all its voices are here.`,
        ]}
      />
      {group(DASTGAHS, ['۷ دستگاه', '7 dastgah'])}
      {group(AVAZES, ['۵ آواز: شاخه‌های کوچیک‌تر', '5 avaz: smaller branches of them'])}
      <Coming of={fetching} place="list" />
      <p class="credit">
        <span class="fa">با صدای فرحناز صاحب‌قلم و رضا زال‌پور</span>
        <span class="cap" lang="en" dir="ltr">
          Sung by Farahnaz Sahebghalam and Reza Zalpour. KUG Graz,{' '}
          <a href={LICENCE} target="_blank" rel="noopener noreferrer">
            CC BY-NC-ND 4.0
          </a>
        </span>
      </p>
      <His />
    </Fold>
  );
}

// ---- music of the learner's own ------------------------------------------------------------

/** It stands on the page itself, and is not folded away: whoever has a recording wants to open it. */
export function YourOwn() {
  const files = useSoundFiles(takeSolo, { testId: 'solo' });
  return (
    <section class="card" data-testid="your-own">
      <h2>
        <Named of={['آواز خودت رو بیار', 'Bring an avaz of your own']} />
      </h2>
      <Lines
        of={[
          'فایل هر آوازی که داری رو باز کن. هر جا که خواننده نفس گرفته یه جمله تموم می‌شه، پس جمله‌به‌جمله یادش می‌گیری. نقشه‌ش هم کشیده می‌شه: نفس‌ها، اوج، تحریر، و کنار هر کدوم درسی که توضیحش می‌ده. بعد می‌تونی همه‌ش یا یه تیکه‌ش رو بذاری توی دستگاه خودش. فایلت پیش خودت می‌مونه: بریده نمی‌شه و هیچ‌جا فرستاده نمی‌شه.',
          'Open any recording that you have. Wherever the singer takes a breath, a phrase ends, so you learn it phrase by phrase. You also get a map of it: the breaths, the peak, the tahrir, and beside each of them the lesson that explains it. After that you can put all of it, or a stretch of it, in the dastgah where it belongs. Your file stays with you: it is not cut, and it is sent nowhere.',
        ]}
      />
      <Lines
        class="small muted"
        of={[
          'MP3، M4A، FLAC یا WAV. فعلا باید جایی باشه که خواننده تنهاست: اگه هم‌زمان ساز بزنه، صداها با هم قاطی می‌شن.',
          'MP3, M4A, FLAC or WAV. For now it has to be a part where the singer is alone: if an instrument plays at the same time, the app mixes the two up.',
        ]}
      />
      <div class="row">
        <button
          type="button"
          class="big"
          disabled={files.isBusy}
          onClick={files.choose}
          data-testid="open-solo"
        >
          <Named
            of={files.isBusy ? listening(files.share) : ['یه فایل باز کن', 'Open a sound file']}
          />
        </button>
      </div>
      {files.beside}
      <Fold name="from-a-record" class="fold" data-testid="from-a-record">
        <summary>
          <Named of={['فایلش رو نداری؟ از بلندگو پخشش کن', 'No file? Play it out loud']} />
        </summary>
        <Lines
          of={[
            'از گرامافون یا گوشیت پخشش کن تا Reprise با میکروفن گوش کنه. خود صدا ضبط نمی‌شه، فقط نت‌هاش ذخیره می‌شه. بعد همون جمله‌ها رو با یه صدای ساده می‌شنوی و می‌خونی.',
            'Play it from a record or from your streaming app, and Reprise listens through the microphone. The sound itself is not recorded, only its notes are saved. Then you hear the same phrases in a plain tone, and sing them.',
          ]}
        />
        <Lines
          of={[
            'دنبال این‌ها بگرد: «بیداد»، «نوا» و «آستان جانان» از محمدرضا شجریان، «نسیم وصل» و «شوق دوست» از همایون شجریان. توی بیشتر آلبوم‌ها سه‌تار یا نی جواب خواننده رو می‌ده، پس جایی رو پخش کن که خواننده تنهاست.',
            'Look for Bidad, Nava and Astan-e Janan by Mohammad-Reza Shajarian, or Nasim-e Vasl and Shogh-e Doust by Homayoun Shajarian. On most albums the setar or the ney answers the singer, so play a part where the singer is alone.',
          ]}
        />
        <OutLoud />
      </Fold>
    </section>
  );
}

/** Takes in what is played out loud in the room. */
export function OutLoud() {
  const [isOpen, setOpen] = useState(false);
  return isOpen ? (
    <MicGate>
      <Room onClose={() => setOpen(false)} />
    </MicGate>
  ) : (
    <div class="row">
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          void startMic();
        }}
        data-testid="listen-to-room"
      >
        <Named of={SWITCH_ON} />
      </button>
    </div>
  );
}

function Room(props: { onClose: () => void }) {
  const inEnglish = !useFarsi();
  const [title, setTitle] = useState('');
  const [state, setState] = useState<'listening' | 'thinking' | 'nobody'>('listening');
  const [seconds, setSeconds] = useState(0);
  const heard = useRef<{ ear: FineEar; samples: number; isOver: boolean } | null>(null);
  useEffect(
    () =>
      onMicFrame(({ samples }) => {
        const rate = micSampleRate();
        const it = (heard.current ??= { ear: new FineEar(rate), samples: 0, isOver: false });
        if (it.isOver) return;
        it.ear.push(samples);
        it.samples += samples.length;
        const all = it.samples / rate;
        setSeconds(Math.floor(all));
        if (all >= LONGEST) void done();
      }),
    [],
  );
  const done = async () => {
    const it = heard.current;
    if (!it || it.isOver) return;
    it.isOver = true;
    setState('thinking');
    // (The page says so first.)
    await new Promise((resolve) => window.setTimeout(resolve, 30));
    const page = await takeLine(it.ear.line(), {
      title: title.trim() || NAMELESS[inEnglish ? 1 : 0],
      ...(inEnglish && { inEnglish }),
    });
    if (page) return go(page);
    heard.current = null;
    setState('nobody');
  };
  return (
    <div class="stack" data-testid="room" data-state={state}>
      <label class="stacked">
        <Named of={['اسمش چیه؟', 'What is it called?']} />
        <input
          type="text"
          dir="auto"
          value={title}
          maxLength={80}
          onInput={({ currentTarget }) => setTitle(currentTarget.value)}
          data-testid="room-title"
        />
      </label>
      <div role="status">
        <Lines
          of={
            state === 'thinking'
              ? ['داره جمله‌هاش رو پیدا می‌کنه…', 'The app is looking for its phrases…']
              : roomHears(seconds)
          }
        />
      </div>
      {state === 'nobody' && (
        <div class="note-box bad" data-testid="room-nobody">
          <Lines
            of={[
              'صدای خواننده نیومد. صداش رو بلندتر کن یا میکروفن رو نزدیک‌تر ببر، و دوباره امتحان کن.',
              'No singer was heard. Turn the music up or bring the microphone nearer, and try again.',
            ]}
          />
        </div>
      )}
      <div class="row">
        <button
          type="button"
          class="primary"
          disabled={state === 'thinking'}
          onClick={() => void done()}
          data-testid="room-done"
        >
          <Named of={DONE} />
        </button>
        <button type="button" class="quiet" onClick={props.onClose}>
          <Named of={['ببند', 'Close']} />
        </button>
      </div>
    </div>
  );
}
