// The first page of avaz: the way it is learned, the learner's own
// recordings, and where there is a voice to learn from.

import { useEffect, useRef, useState } from 'preact/hooks';
import { digits, type Both, type Verse } from '../../app/farsi';
import { go, href } from '../../app/router';
import { solos } from '../../app/state';
import { micSampleRate, onMicFrame } from '../../audio/mic';
import { FineEar } from '../../engine/solo/fine';
import { Beyt, InFarsi, Lines, Named } from '../../ui/farsi';
import { FarsiTop } from '../../ui/PageTop';
import { NotTaken, useSoundFiles } from '../songs/soundfiles';
import { MicGate } from '../voice/parts';
import { Unhurt } from '../voice/Unhurt';
import { AVAZES, DASTGAHS, keptAs, LICENCE, takeDaramad, type Daramad } from './daramad';
import { doneOn, LONGEST, NAMELESS, pageOf, takeLine, takeSolo } from './keep';
import { aboutOne, DONE, listening, NAME, roomHears } from './words';

/** ganjoor.net, Saadi, Golestan, chapter 3, tale 27. */
const SAADI: Verse = {
  halves: ['به از روی زیباست آواز خوش', 'که آن حظ نفس است و این قوت روح'],
  en: 'A lovely voice is better than a lovely face: that one is a pleasure to the self, and this one feeds the soul.',
  by: ['سعدی، گلستان', 'Saadi, Golestan'],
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
        <Named of={['گلها', 'Golha, on the radio of Iran']} />
      </h2>
      <Lines
        of={[
          'شجریان جوان بود و در روستای رادکان درس می‌داد. شب‌ها تا دیروقت بیدار می‌ماند تا رادیو «گلها» را پخش کند، و همان آوازها را تمرین می‌کرد. چند سال بعد، صدای خودش از همان برنامه می‌آمد.',
          'Shajarian was young, and taught school in the village of Radkan. At night he stayed up late until the radio played Golha, and practised the avaz he had heard. A few years later the voice in that programme was his own.',
        ]}
      />
      <Lines
        of={[
          'در این لحظه‌ها تنها می‌خواند و سازی جوابش نمی‌دهد، پس می‌شود جمله‌به‌جمله دنبالش کرد. یکی را باز کن و همان‌جا پخشش کن، و پایین‌تر در همین صفحه «بگذار گوش کند» را بزن.',
          'In these moments he sings alone and no instrument answers him, so he can be followed phrase by phrase. Open one and play it there, and press “Let it listen” further down on this page.',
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
          : ['این آواز نگه داشته نشد.', 'This one could not be kept.'],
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
        <Named of={['درآمد هر دستگاه', 'The opening of every dastgah']} />
      </h2>
      <Lines
        of={[
          'درآمد، درِ ورود به دستگاه است. اینجا هر کدام را خواننده‌ای تنها و بی‌ساز خوانده است. یکی را انتخاب کن تا همین‌جا باز شود.',
          'The daramad is the door into a dastgah. Each one here is sung by a singer alone, with no instrument. Choose one, and it opens right here.',
        ]}
      />
      {group(DASTGAHS, ['هفت دستگاه', 'Seven dastgah'])}
      {group(AVAZES, ['پنج آواز', 'Five avaz'])}
      {coming && (
        <div role="status" data-testid="daramad-coming">
          <Lines
            of={
              coming.share === null
                ? [
                    `درآمد ${coming.one.name[0]} در راه است…`,
                    `The daramad of ${coming.one.name[1]} is on its way…`,
                  ]
                : listening(coming.share)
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
        <Named of={['از صفحهٔ گرامافون یا تایدال', 'From a record, or from Tidal']} />
      </h2>
      <Lines
        of={[
          'بگذار از بلندگو پخش شود. میکروفن گوش می‌دهد و فقط خط صدا می‌ماند، نه خود صدا. بعد همان جمله‌ها را با صدایی ساده می‌شنوی.',
          'Let it play out loud. The microphone listens, and only the line of the voice is kept, not the sound. Afterwards you hear the same phrases in a plain tone.',
        ]}
      />
      <Lines
        of={[
          'فقط یک صدا را می‌شود دنبال کرد. در بیشتر آلبوم‌ها سه‌تار یا نی به خواننده جواب می‌دهد، پس از جایی شروع کن که خواننده تنهاست.',
          'Only one voice can be followed. On most albums the setar or the ney answers the singer, so begin where the singer is alone.',
        ]}
      />
      {isOpen ? (
        <MicGate>
          <Room onClose={() => setOpen(false)} />
        </MicGate>
      ) : (
        <button type="button" onClick={() => setOpen(true)} data-testid="listen-to-room">
          <Named of={['بگذار گوش کند', 'Let it listen']} />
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
              ? ['دارد جمله‌ها را پیدا می‌کند…', 'Looking for its phrases…']
              : roomHears(seconds)
          }
        />
      </div>
      {state === 'nobody' && (
        <div class="note-box bad" data-testid="room-nobody">
          <Lines
            of={[
              'صدای خواننده‌ای نرسید. بلندترش کن یا میکروفن را نزدیک‌تر بیاور، و دوباره پخش کن.',
              'No singer was heard. Turn it up or bring the microphone nearer, and play it again.',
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
      <Beyt of={SAADI} />
      <section class="card">
        <Lines
          of={[
            'آواز سینه‌به‌سینه به ما رسیده است. استاد جمله‌ای می‌خواند، شاگرد گوش می‌دهد و همان را پس می‌دهد، آن‌قدر که جمله مال خودش شود. راهِ اینجا هم همان است: گوش کن، بخوان، صدای خودت را بشنو.',
            'Avaz has come down to us from chest to chest. The master sings a phrase, the pupil listens and gives it back, until the phrase is their own. The way here is the same: listen, sing, hear your own voice.',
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
              of={files.isBusy ? listening(files.share) : ['یک آواز باز کن', 'Open a recording']}
            />
          </button>
          <a class="button" href={href('why/tahrir')}>
            <Named of={['تحریر چیست', 'What tahrir is']} />
          </a>
          <a class="button" href={href('why/between-keys')}>
            <Named of={['پرده‌هایی که پیانو ندارد', 'The notes a piano lacks']} />
          </a>
        </div>
        {files.beside}
      </section>
      {all.length > 0 && (
        <section class="voice-parts">
          <h2>
            <Named of={['آوازهای تو', 'Yours']} />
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
      <Golha />
      <Daramads />
      <ToARecord />
      <section class="card">
        <h2>
          <Named of={['آنچه ماشین نمی‌شنود', 'What a machine cannot hear']} />
        </h2>
        <Lines
          of={[
            'ماشین می‌شنود صدایت کجا می‌نشیند و تحریرت چند تکیه دارد. اما نمی‌داند گلویت گرفته یا نه، شعر را فهمیده‌ای یا نه، آوازت حال دارد یا نه. این‌ها را فقط استاد می‌فهمد. شجریان گفته است: «آواز آموزش نیست، پرورش است.» اگر دستت به استادی می‌رسد، برو پیش او. اینجا برای ساعت‌های میان دو درس است.',
            'A machine hears where your voice settles, and how many leaps your tahrir has. It does not know whether your throat is tight, whether you have understood the poem, whether your avaz has *hal*. Only a master knows that. Shajarian said that avaz is not taught, it is nurtured. If you can get to a master, go. This is for the hours between two lessons.',
          ]}
        />
        <hr />
        <Unhurt />
      </section>
    </InFarsi>
  );
}
