// The first page of avaz. Somebody who knows none of this music finds one
// thing to do here: a short phrase to hear, and to sing. Whoever has begun goes
// on from there. What the words mean is to be heard further down, and all the
// rest is folded away.

import type { ComponentChildren } from 'preact';
import { digits, type Both, type Verse } from '../../app/farsi';
import { plural } from '../../app/format';
import { href } from '../../app/router';
import { audioReady } from '../../audio/engine';
import { lengthOf, type Solo } from '../../engine/solo/solo';
import { Beyt, InFarsi, Lines, Named } from '../../ui/farsi';
import { Fold } from '../../ui/Fold';
import { FarsiTop } from '../../ui/PageTop';
import { Unhurt } from '../voice/Unhurt';
import { ByEar } from './ByEar';
import { Course, isUnderWay } from './Course';
import { daramadOf, keptAs, MAHUR, SHUR, titleOf, voiceFor, type Daramad } from './daramad';
import { Coming, useFetching, type Fetching } from './fetching';
import { avazes, doneOn, goAndPlay, isBegun, openIn, pageOf, type Kept } from './keep';
import { Moments } from './Moments';
import { Daramads, Golha, YourOwn } from './More';
import { aboutOne, inMB, NAME } from './words';

/** ganjoor.net, Ferdowsi, Shahnameh, the reign of Khosrow Parviz, part 70. */
const FERDOWSI: Verse = {
  halves: ['بماندند یک مجلس اندر شگفت', 'همی هرکسی رای دیگر گرفت'],
  en: 'All who sat there were left in wonder, and each of them guessed at something else.',
  by: [
    'فردوسی، شاهنامه: باربد توی درخت سرو قایم شده و می‌خونه',
    'Ferdowsi, Shahnameh: Barbad sings, hidden in a cypress',
  ],
};

/** There is one large button on the page. Until all lessons are read it is that of the lessons, and then the one here. */
const large = () => (isUnderWay() ? '' : 'primary big');

/** Fetches an opening, if it is not here yet, and plays its first phrase. */
function Start(props: { fetching: Fetching; one: Daramad; children: ComponentChildren }) {
  const { fetching, one, children } = props;
  return (
    <>
      <div class="row">
        <button
          type="button"
          class={large()}
          disabled={fetching.isBusy}
          onClick={() => {
            void audioReady();
            void fetching.open(one, 'begin', (page) => goAndPlay(page, 0));
          }}
          data-testid="begin"
        >
          {children}
        </button>
      </div>
      <Coming of={fetching} place="begin" />
    </>
  );
}

// ---- for somebody who begins ---------------------------------------------------------------

const STEPS: readonly Both[] = [
  ['گوش کن: یه جمله کوتاه، ۵\u00a0ثانیه.', 'Listen: one short phrase, 5\u00a0seconds.'],
  ['همون رو بخون، فقط با «آ».', 'Sing the same, just on “ah”.'],
  ['ببین چطور شد. بعد، جمله بعدی.', 'See how it went. Then the next phrase.'],
];

function Begin({ fetching }: { fetching: Fetching }) {
  return (
    <section class="card">
      <h2>
        <Named of={['حالا خودت بخون', 'Now sing yourself']} />
      </h2>
      <Start fetching={fetching} one={MAHUR}>
        <Named of={['جمله اول رو گوش کن', 'Hear the first phrase']} />
      </Start>
      <Lines
        of={[
          'آواز یعنی یه نفر یه شعر رو بدون ضرب می‌خونه، مثلا از حافظ یا سعدی. اولش پایین و آرومه، و کم‌کم بالا می‌ره تا به اوجش برسه. به اون اول می‌گن «درآمد»، و تو هم از همون‌جا شروع می‌کنی: یه نفر تنها می‌خونه، بدون ساز، و تو جمله‌به‌جمله ازش یاد می‌گیری. یه جمله یعنی هر چی خواننده با یه نفس می‌خونه.',
          'Avaz is one person singing a poem without a beat, by Hafez or Saadi for example. It begins low and calm, and climbs little by little to its height. That beginning is called daramad, and that is where you begin too: one person sings alone, without an instrument, and you learn it phrase by phrase. A phrase is what the singer sings in one breath.',
        ]}
      />
      <ol class="first-steps">
        {STEPS.map((step) => (
          <li key={step[1]}>
            <Named of={step} isSentence />
          </li>
        ))}
      </ol>
      <Lines
        class="small muted"
        of={[
          `این درآمد ماهوره، با صدای ${MAHUR.by[0]}. ماهور یعنی چی؟ پایین‌تر هم می‌خونی، هم می‌شنوی.${keptAs(MAHUR) ? '' : ` بار اول دانلود می‌شه (${inMB(MAHUR.size)[0]}).`}`,
          `This is the daramad of ${MAHUR.name[1]}, in the voice of ${MAHUR.by[1]}. What does ${MAHUR.name[1]} mean? Further down you can read it and hear it.${keptAs(MAHUR) ? '' : ` The first time it is downloaded (${inMB(MAHUR.size)[1]}).`}`,
        ]}
      />
    </section>
  );
}

// ---- for somebody who has begun ------------------------------------------------------------

/** More phrases than this are no longer shown as a row of dots. */
const DOTS = 60;

function GoOn({ id, solo, fetching }: { id: string; solo: Solo; fetching: Fetching }) {
  const { phrases } = solo;
  const [title, titleEn] = titleOf(solo);
  const open = openIn(id, solo);
  const done = phrases.filter((_, k) => doneOn(id, solo, k)).length;
  const isAll = open < 0;
  const isNextShur = isAll && daramadOf({ id, solo }) === MAHUR;
  const all = phrases.length;
  const [fa, en]: Both =
    done === 0
      ? [
          `${digits(all)} جمله داره و تو تازه اول راهی.`,
          `there are ${plural(all, 'phrase')} in it, and you have just set out.`,
        ]
      : isAll
        ? [
            `هر ${digits(all)} تا جمله رو خوب خوندی.`,
            `you have sung all of its ${plural(all, 'phrase')} well.`,
          ]
        : [
            `از ${digits(all)} جمله، ${digits(done)} تاش رو خوب خوندی.`,
            `you have sung ${done} of its ${plural(all, 'phrase')} well.`,
          ];
  const hear = (
    <button
      type="button"
      class={isNextShur ? '' : large()}
      onClick={() => {
        void audioReady();
        goAndPlay(pageOf(id), Math.max(0, open));
      }}
      data-testid="go-on"
    >
      <Named
        of={
          isAll
            ? ['دوباره از اول گوش کن', 'Hear it from the beginning again']
            : [`جمله ${digits(open + 1)} رو گوش کن`, `Hear phrase ${open + 1}`]
        }
      />
    </button>
  );
  return (
    <section class="card" data-testid="going-on">
      <h2>
        <Named
          of={
            isAll
              ? ['آفرین، همه‌ش رو خوندی!', 'Well done, you sang all of it!']
              : ['ادامه بده', 'Go on']
          }
        />
      </h2>
      {isNextShur ? (
        <>
          <Start fetching={fetching} one={SHUR}>
            <Named of={['حالا شور رو گوش کن', 'Now hear Shur']} />
          </Start>
          <Lines
            of={[
              'شور هم یه دستگاهه. یکی از نت‌هاش بین دو تا کلید پیانو می‌افته، پس یه صدای تازه می‌شنوی.',
              'Shur is another dastgah. One of its notes lies between two keys of a piano, so you will hear something new.',
            ]}
          />
        </>
      ) : (
        <div class="row">{hear}</div>
      )}
      <p class="fa">
        <strong>
          <bdi>{title}</bdi>:
        </strong>{' '}
        {fa}
      </p>
      <p class="en" lang="en" dir="ltr">
        <strong>
          <bdi>{titleEn}</bdi>:
        </strong>{' '}
        {en}
      </p>
      {all <= DOTS && (
        <div class="phrase-dots" aria-hidden="true">
          {phrases.map((_, k) => (
            <i key={k} class={doneOn(id, solo, k) ? 'done' : k === open ? 'now' : ''} />
          ))}
        </div>
      )}
      <div class="row">
        {isNextShur && hear}
        <a class="button" href={href(pageOf(id))} data-testid="all-phrases">
          <Named of={['همه جمله‌ها', 'All its phrases']} />
        </a>
      </div>
    </section>
  );
}

// ---- all of it -----------------------------------------------------------------------------

const WORDS: Both = ['چهار تا کلمه که لازمت می‌شه', 'Four words that you will need'];

/** Of several voices in one dastgah those that somebody has sung from, or else the one that it opens with. A stretch of a recording stands there already as a part of that. */
function isOfTheirOwn(kept: Kept): boolean {
  const one = daramadOf(kept);
  return !one || isBegun(kept.solo) || (!one.isOwn && voiceFor(one) === one);
}

export function FirstPage() {
  const fetching = useFetching();
  const [last] = avazes();
  // (One that was fetched and never sung from is no beginning yet.)
  const hasBegun = !!last && isBegun(last.solo);
  const others = avazes().filter(
    (kept) => (!hasBegun || kept.id !== last?.id) && isOfTheirOwn(kept),
  );
  return (
    <InFarsi isPage class="way-in" data-testid="solos">
      <FarsiTop title={NAME[0]} under={NAME[1]} above="" />
      <Beyt of={FERDOWSI} />
      <Moments />
      <Course />
      {hasBegun ? <GoOn {...last} fetching={fetching} /> : <Begin fetching={fetching} />}
      <YourOwn />
      {others.length > 0 && (
        <section class="voice-parts">
          <h2>
            <Named
              of={
                hasBegun
                  ? ['بقیه آوازهات', 'Your other recordings']
                  : ['آوازهایی که اینجا داری', 'The recordings you have here']
              }
            />
          </h2>
          <div class="tiles">
            {others.map(({ id, solo }) => (
              <a class="tile" href={href(pageOf(id))} key={id} data-testid="a-solo">
                <strong dir="auto">{titleOf(solo)[0]}</strong>
                <Named
                  of={aboutOne(
                    lengthOf(solo),
                    solo.phrases.length,
                    solo.phrases.filter((_, k) => doneOn(id, solo, k)).length,
                  )}
                />
              </a>
            ))}
          </div>
        </section>
      )}
      {!hasBegun && (
        <section class="card">
          <h2>
            <Named of={WORDS} />
          </h2>
          <ByEar />
        </section>
      )}
      <section class="card folds">
        <h2>
          <Named of={['وقتی راه افتادی', 'Once you have got going']} />
        </h2>
        {hasBegun && (
          <Fold name="four-words" class="fold">
            <summary>
              <Named of={WORDS} />
            </summary>
            <ByEar />
          </Fold>
        )}
        <Daramads fetching={fetching} />
        <Golha />
        <Fold name="cannot-tell" class="fold">
          <summary>
            <Named of={['چیزهایی که فقط استاد می‌فهمه', 'What only a master can tell']} />
          </summary>
          <Lines
            of={[
              'اینجا می‌بینی صدات به کدوم نت می‌رسه. ولی به گلوت فشار می‌آری یا نه، شعر رو فهمیدی یا نه، آوازت حال داره یا نه: این‌ها رو فقط استاد می‌فهمه. شجریان گفته: «آواز آموزش نیست، پرورش است.» اگه می‌تونی بری پیش استاد، حتما برو. این برنامه برای تمرین بین دو جلسه‌ست.',
              'The app can tell which note your voice reaches. It cannot tell whether you are pressing your throat, whether you have understood the poem, or whether your avaz has *hal*, the feeling that moves people. Only a master can. Shajarian said that avaz is not taught, it is nurtured. If you can go to a master, do go. This app is for practising between two lessons.',
            ]}
          />
        </Fold>
      </section>
      <Unhurt />
    </InFarsi>
  );
}
