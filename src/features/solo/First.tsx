// The first page of avaz: the way it is learned, the learner's own
// recordings, and where there is a voice to learn from.

import { useEffect, useRef, useState } from 'preact/hooks';
import { digits, type Both, type Verse } from '../../app/farsi';
import { go, href } from '../../app/router';
import { solos } from '../../app/state';
import { micSampleRate, onMicFrame, startMic } from '../../audio/mic';
import { FineEar } from '../../engine/solo/fine';
import { Beyt, InFarsi, Lines, Named } from '../../ui/farsi';
import { FarsiTop } from '../../ui/PageTop';
import { NotTaken, useSoundFiles } from '../songs/soundfiles';
import { MicGate, SWITCH_ON } from '../voice/parts';
import { Unhurt } from '../voice/Unhurt';
import { AVAZES, DASTGAHS, keptAs, LICENCE, takeDaramad, type Daramad } from './daramad';
import { doneOn, LONGEST, NAMELESS, pageOf, takeLine, takeSolo } from './keep';
import { aboutOne, DONE, listening, NAME, roomHears } from './words';

/** ganjoor.net, Ferdowsi, Shahnameh, the reign of Khosrow Parviz, part 70. */
const FERDOWSI: Verse = {
  halves: ['سرودی به آواز خوش برکشید', 'که اکنون تو خوانیش داد آفرید'],
  en: 'With a lovely voice he struck up a song, the one that you now call Dad-Afarid.',
  by: [
    'فردوسی، شاهنامه: باربد در درخت سرو پنهان شده و برای شاه می‌خواند',
    'Ferdowsi, Shahnameh: Barbad, hidden in a cypress, sings to the king',
  ],
};

// ---- on the radio --------------------------------------------------------------------------

/** Moments of the programme Golha-ye Tazeh in which Shajarian sings and no instrument answers him. */
const MOMENTS: readonly {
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

function Golha() {
  return (
    <section class="card" data-testid="golha">
      <h2>
        <Named of={['گلها، برنامهٔ رادیو', 'Golha, a radio programme']} />
      </h2>
      <Lines
        of={[
          'شجریان جوان که بود، در روستای رادکان معلم بود. شب‌ها تا دیروقت بیدار می‌ماند تا برنامهٔ «گلها» از رادیو پخش شود، و همان آوازها را تمرین می‌کرد. چند سال بعد، خودش در همان برنامه خواند.',
          'When Shajarian was young he was a teacher in the village of Radkan. At night he stayed up late for the programme Golha on the radio, and practised the avaz he heard there. A few years later he sang in that programme himself.',
        ]}
      />
      <Lines
        of={[
          'اینجا جاهایی است که تنها می‌خواند، بدون ساز. یکی را بزن: سایت گلها باز می‌شود و همان‌جا می‌توانی گوش کنی. اگر می‌خواهی جمله‌هایش را تمرین کنی، پایین همین صفحه میکروفن را روشن کن و بعد پخشش کن.',
          'These are places where he sings alone, without an instrument. Press one: the website of Golha opens, and you can listen there. If you want to practise his phrases, switch the microphone on further down on this page, and then play it.',
        ]}
      />
      <ul class="moments">
        {MOMENTS.map(({ mode, poem, poet, number, id, from, to }) => (
          <li key={id}>
            <a
              href={`https://www.golha.co.uk/fa/programme/${id}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <b>{mode[0]}</b>
              <span class="fa">
                «{poem}» <span class="muted">{poet[0]}</span>
              </span>
              <time>
                {digits(from)} تا {digits(to)}
              </time>
              <span class="cap" lang="en" dir="ltr">
                {mode[1]}, {poet[1]}, Golha-ye Tazeh {number}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---- the opening of every dastgah ----------------------------------------------------------

function Daramads() {
  /** The one that is on its way, and how far it has been listened to once it is here. */
  const [coming, setComing] = useState<{ one: Daramad; share: number | null } | null>(null);
  const [said, setSaid] = useState<string | Both | null>(null);
  const isHere = useRef(true);
  useEffect(() => () => void (isHere.current = false), []);
  const open = async (one: Daramad) => {
    setSaid(null);
    setComing({ one, share: null });
    try {
      const page = await takeDaramad(one, (share) => isHere.current && setComing({ one, share }));
      if (isHere.current) go(page);
    } catch (error) {
      setSaid(
        error instanceof NotTaken
          ? error.said
          : ['ذخیره نشد. دوباره امتحان کن.', 'It could not be saved. Try again.'],
      );
    }
    setComing(null);
  };
  const group = (all: readonly Daramad[], name: Both) => (
    <div class="modes" role="group" aria-label={name.join(' / ')}>
      <span class="head">
        <Named of={name} />
      </span>
      {all.map((one) => (
        <button
          type="button"
          class={`chip${keptAs(one) ? ' kept' : ''}`}
          disabled={coming !== null}
          key={one.from}
          onClick={() => void open(one)}
          data-testid={`daramad-${one.from}`}
        >
          <Named of={one.name} />
        </button>
      ))}
    </div>
  );
  return (
    <section class="card" data-testid="daramads">
      <h2>
        <Named of={['شروع هر دستگاه', 'The beginning of every dastgah']} />
      </h2>
      <Lines
        of={[
          'هر آواز در یک دستگاه خوانده می‌شود. دستگاه یعنی یک خانوادهٔ آهنگ که نت‌های خودش و حال خودش را دارد، کمی مثل ماژور و مینور. به شروع آواز می‌گویند درآمد: چند جملهٔ آرام که گوش را با آن دستگاه آشنا می‌کند.',
          'Every avaz is sung in one dastgah. Dastgah means a family of tunes with its own notes and its own mood, a little like major and minor. The beginning of an avaz is called daramad: a few calm phrases that let the ear get to know the dastgah.',
        ]}
      />
      <Lines
        of={[
          'اینجا یک نفر هر درآمد را تنها خوانده، بدون ساز. یکی را بزن تا دانلود شود و جمله‌به‌جمله باز شود. اگر تازه شروع می‌کنی، ماهور را بزن: نت‌هایش تقریباً همان نت‌های ماژور است و زودتر به گوشت آشنا می‌آید.',
          'Here one person sings each daramad alone, without an instrument. Press one: it is downloaded and opens phrase by phrase. If you are just beginning, press Mahur: its notes are nearly those of the major scale, so your ear will find its way sooner.',
        ]}
      />
      {group(DASTGAHS, ['۷ دستگاه', '7 dastgah'])}
      {group(AVAZES, ['۵ آواز: شاخه‌های کوچک‌تر', '5 avaz: smaller branches of them'])}
      {coming && (
        <div role="status" data-testid="daramad-coming">
          <Lines
            of={
              coming.share === null
                ? [
                    `در حال دانلود درآمد ${coming.one.name[0]}… چند ثانیه طول می‌کشد.`,
                    `Downloading the daramad of ${coming.one.name[1]}… This takes a few seconds.`,
                  ]
                : [
                    `دانلود شد. حالا ${listening(coming.share)[0]}`,
                    `Downloaded. ${listening(coming.share)[1]}`,
                  ]
            }
          />
        </div>
      )}
      {said && (
        <div class="note-box bad" role="alert" data-testid="daramad-said">
          <Lines of={said} />
        </div>
      )}
      <p class="credit">
        <span class="fa">با صدای فرحناز صاحب‌قلم و رضا زال‌پور</span>
        <span class="cap" lang="en" dir="ltr">
          Sung by Farahnaz Sahebghalam and Reza Zalpour. KUG Graz,{' '}
          <a href={LICENCE} target="_blank" rel="noopener noreferrer">
            CC BY-NC-ND 4.0
          </a>
        </span>
      </p>
    </section>
  );
}

// ---- a record ------------------------------------------------------------------------------

/** Listens to a record, or to anything else that sounds in the room, for as long as somebody sings there. */
function ToARecord() {
  const [isOpen, setOpen] = useState(false);
  return (
    <section class="card" data-testid="from-the-room">
      <h2>
        <Named of={['از گرامافون یا اپ موسیقی‌ات', 'From a record, or from your streaming app']} />
      </h2>
      <Lines
        of={[
          'آهنگ را از بلندگو پخش کن تا Reprise با میکروفن گوش کند. خود صدا ضبط نمی‌شود، فقط نت‌هایش ذخیره می‌شود. بعد همان جمله‌ها را با یک صدای ساده می‌شنوی و می‌خوانی.',
          'Play the music out loud, and Reprise listens through the microphone. The sound itself is not recorded, only its notes are saved. Then you hear the same phrases in a plain tone, and sing them.',
        ]}
      />
      <Lines
        of={[
          'این‌ها را جستجو کن: «بیداد»، «نوا» و «آستان جانان» از محمدرضا شجریان، «نسیم وصل» و «شوق دوست» از همایون شجریان. فقط یک صدا را می‌شود دنبال کرد و در بیشتر آلبوم‌ها سه‌تار یا نی جواب خواننده را می‌دهد، پس جایی را پخش کن که خواننده تنهاست.',
          'Search for Bidad, Nava and Astan-e Janan by Mohammad-Reza Shajarian, or Nasim-e Vasl and Shogh-e Doust by Homayoun Shajarian. Only one voice can be followed, and on most albums the setar or the ney answers the singer, so play a part where the singer is alone.',
        ]}
      />
      {isOpen ? (
        <MicGate>
          <Room onClose={() => setOpen(false)} />
        </MicGate>
      ) : (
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
      )}
    </section>
  );
}

function Room(props: { onClose: () => void }) {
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
    const page = await takeLine(it.ear.line(), title.trim() || NAMELESS);
    if (page) return go(page);
    heard.current = null;
    setState('nobody');
  };
  return (
    <div class="stack" data-testid="room" data-state={state}>
      <label class="stacked">
        <Named of={['اسمش چیست؟', 'What is it called?']} />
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
              ? ['اپ دارد جمله‌هایش را پیدا می‌کند…', 'The app is looking for its phrases…']
              : roomHears(seconds)
          }
        />
      </div>
      {state === 'nobody' && (
        <div class="note-box bad" data-testid="room-nobody">
          <Lines
            of={[
              'صدای خواننده شنیده نشد. صدای پخش را بلندتر کن یا میکروفن را نزدیک‌تر ببر، و دوباره امتحان کن.',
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

// ---- all of it -----------------------------------------------------------------------------

export function FirstPage() {
  const files = useSoundFiles(takeSolo, { testId: 'solo' });
  const all = solos.value;
  return (
    <InFarsi isPage data-testid="solos">
      <FarsiTop title={NAME[0]} under={NAME[1]} above="voice" />
      <Beyt of={FERDOWSI} />
      <section class="card">
        <Lines
          of={[
            'آواز را همیشه این‌طور یاد گرفته‌اند: استاد یک جمله می‌خواند، شاگرد گوش می‌کند و همان را می‌خواند، تا وقتی که یاد بگیرد. اینجا هم همین کار را می‌کنی. اگر تازه شروع می‌کنی، پایین‌تر در همین صفحه ماهور را بزن.',
            'This is how avaz has always been learned: the master sings a phrase, the pupil listens and sings the same, until they know it. Here you do just that. If you are just beginning, press Mahur further down on this page.',
          ]}
        />
        <div class="row">
          <button
            type="button"
            class="primary"
            disabled={files.isBusy}
            onClick={files.choose}
            data-testid="open-solo"
          >
            <Named
              of={
                files.isBusy
                  ? listening(files.share)
                  : ['یک فایل صوتی انتخاب کن', 'Choose a sound file']
              }
            />
          </button>
          <a class="button" href={href('why/tahrir')}>
            <Named of={['تحریر چیست', 'What tahrir is']} />
          </a>
          <a class="button" href={href('why/between-keys')}>
            <Named of={['نت‌هایی که پیانو ندارد', 'The notes a piano does not have']} />
          </a>
        </div>
        {files.beside}
      </section>
      {all.length > 0 && (
        <section class="voice-parts">
          <h2>
            <Named of={['آوازهایی که یاد می‌گیری', 'What you are learning']} />
          </h2>
          <div class="tiles">
            {all.map(({ id, solo }) => (
              <a class="tile" href={href(pageOf(id))} key={id} data-testid="a-solo">
                <strong dir="auto">{solo.title}</strong>
                <Named
                  of={aboutOne(
                    solo.seconds,
                    solo.phrases.length,
                    solo.phrases.filter((_, k) => doneOn(id, solo, k)).length,
                  )}
                />
              </a>
            ))}
          </div>
        </section>
      )}
      <Daramads />
      <Golha />
      <ToARecord />
      <section class="card">
        <h2>
          <Named of={['چیزهایی که اپ نمی‌فهمد', 'What the app cannot tell']} />
        </h2>
        <Lines
          of={[
            'اپ می‌فهمد صدایت به کدام نت می‌رسد. اما نمی‌فهمد گلویت را فشار می‌دهی یا نه، شعر را فهمیده‌ای یا نه، و آوازت حال دارد یا نه. این‌ها را فقط استاد می‌فهمد. شجریان گفته: «آواز آموزش نیست، پرورش است.» اگر می‌توانی پیش استاد بروی، برو. این اپ برای تمرین بین دو جلسه است.',
            'The app can tell which note your voice reaches. It cannot tell whether you are pressing your throat, whether you have understood the poem, or whether your avaz has *hal*, the feeling that moves people. Only a master can. Shajarian said that avaz is not taught, it is nurtured. If you can go to a master, go. This app is for practising between two lessons.',
          ]}
        />
        <hr />
        <Unhurt />
      </section>
    </InFarsi>
  );
}
