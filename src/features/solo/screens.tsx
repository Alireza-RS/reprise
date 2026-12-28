// The pages of a solo voice: one recording with its phrases and its ladder,
// and one phrase to be heard and answered. Avaz is read in Farsi here, and any
// other voice in English. The first pages of the two are in First.tsx and
// AnyVoice.tsx.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { digits, type Both, type Verse } from '../../app/farsi';
import { isOn, play, stop } from '../../app/player';
import { go, goBackTo, goBackToTop, href } from '../../app/router';
import { now, solos } from '../../app/state';
import { nameOf } from '../../content/places';
import { audioReady } from '../../audio/engine';
import { ResultShown } from '../../drills/common';
import type { DrillProps } from '../../drills/types';
import { isHis } from '../../engine/solo/his';
import {
  cutInTwo,
  joined,
  lengthOf,
  movedInto,
  phraseOf,
  type Known,
  type Solo,
} from '../../engine/solo/solo';
import { Beyt, InFarsi, Lines, Named, ReadIn, spoken } from '../../ui/farsi';
import { Fold, useLeft } from '../../ui/Fold';
import { FarsiTop, PageTop } from '../../ui/PageTop';
import { SignButton } from '../../ui/Sign';
import { CARRIED } from '../songs/soundfiles';
import { MicGate, rangeOf } from '../voice/parts';
import { Unhurt } from '../voice/Unhurt';
import { SoloMap } from './Breaths';
import { Credit } from './Credit';
import {
  choose,
  daramadOf,
  isOnItsWay,
  isSilent,
  takeOthers,
  titleOf,
  useSilent,
  voicesIn,
  type Daramad,
} from './daramad';
import { Coming, useFetching } from './fetching';
import { FirstPage } from './First';
import {
  doneOn,
  dropSolo,
  goAndPlay,
  homeOf,
  keepSolo,
  latest,
  openIn,
  pageOf,
  pieceOfSolo,
  placedFrom,
  sungOn,
} from './keep';
import { useKnown, Waiting } from './known';
import { Ladder } from './Ladder';
import { SmallLine } from './Picture';
import { PhraseTry } from './PhraseTry';
import { ItsPlace, PlacePage, PutHere, WHERE } from './Place';
import { POEMS } from './poems';
import { triesOn } from './tries';
import {
  aboutLadder,
  aboutPhrase,
  aboutRecording,
  goOnWith,
  inMB,
  leapsIn,
  movedBy,
  NAME,
  NOT_HERE,
  phraseIn,
  phraseOfAll,
  STOP,
  TO_MY_VOICE,
  toMove,
} from './words';

/** ganjoor.net, Rumi, Masnavi, book 1, part 1. */
const RUMI: Verse = {
  halves: ['هر کسی کو دور ماند از اصل خویش', 'باز جوید روزگـار وصل خویش'],
  en: 'Whoever has been parted from their source seeks again the days when they were one with it.',
  by: ['مولانا، مثنوی', 'Rumi, Masnavi'],
};
/** ganjoor.net, Hafez, ghazal 380. */
const HAFEZ: Verse = {
  halves: ['در پس آینه طوطی‌صفتم داشـته‌اند', 'آن چه استاد ازل گفت بگو، می‌گویم'],
  en: 'Like a parrot they have kept me behind the mirror. What the first of all masters told me to say, I say.',
  by: ['حافظ', 'Hafez'],
};

// ---- one of them --------------------------------------------------------------------------

const NotThere = () => (
  <InFarsi isPage data-testid="no-solo">
    <Lines of={['این آواز دیگه اینجا نیست.', 'This one is not here any more.']} />
    <a class="button" href={href('avaz')}>
      <Named of={['همه آوازها', 'All of them']} />
    </a>
  </InFarsi>
);

/** What stands under the name of a recording: who sings, where that is known. */
function aboutSinger(one: Daramad | undefined): Both {
  if (!one) return NAME;
  const [title] = one.title;
  const [by, byEn] = one.by;
  if (!one.isOwn) return [`با صدای ${by}`, `${one.title[1]}, sung by ${byEn}`];
  return by === title
    ? [title, one.name[1]]
    : [`${title}، با صدای ${by}`, `${one.name[1]}, sung by ${byEn}`];
}

/**
 * The voices that sing in the dastgah of this recording, one of them chosen. Nothing where there is only
 * one. The page opens as soon as one is here, and the others come in by themselves.
 */
function Voices({ of }: { of: Daramad }) {
  const fetching = useFetching();
  useSilent();
  useEffect(() => void takeOthers(of), []);
  const all = voicesIn(of);
  if (all.length < 2) return null;
  const isIt = ({ from }: Daramad) => from === of.from;
  return (
    <section class="card">
      <div class="modes" role="group" aria-label="با صدای کی؟ / Whose voice?" data-testid="voices">
        <span class="head">
          <Named of={['با صدای کی؟', 'Whose voice?']} />
        </span>
        {all.map((one) => (
          <button
            type="button"
            class={`chip${isIt(one) ? ' on' : ''}`}
            aria-pressed={isIt(one)}
            disabled={fetching.isBusy}
            key={one.from}
            onClick={() => {
              if (isIt(one)) return;
              choose(one);
              void fetching.open(one, 'voices', go);
            }}
            data-testid={`voice-${one.from}`}
          >
            <Named
              of={
                isOnItsWay(one)
                  ? [`${one.by[0]}، داره دانلود می‌شه…`, `${one.by[1]}, downloading…`]
                  : isSilent(one)
                    ? [`${one.by[0]}، صداش اینجا نیست`, 'Your recording: its sound is not here']
                    : one.isOwn
                      ? [one.by[0], 'Your recording']
                      : one.by
              }
            />
          </button>
        ))}
      </div>
      <Coming of={fetching} place="voices" />
      {of.about && <Lines of={of.about} />}
      {of.isOwn && <PutHere id={of.from} />}
    </section>
  );
}

/** Phrases shown before the others are asked for. */
const SOME = 40;

function SoloScreen({ id }: { id: string }) {
  const solo = solos.value.find((one) => one.id === id)?.solo;
  const { known, share } = useKnown(id, solo);
  const [shown, setShown] = useLeft(`phrases/${id}`, SOME);
  const [asks, setAsks] = useState(false);
  const scale = useMemo(() => {
    if (!known || known === 'missing') return null;
    const heights = known.notes.flat().map(({ midi }) => midi);
    return {
      low: Math.min(...heights, known.home) - 2,
      high: Math.max(...heights, known.home) + 4,
      longest: Math.max(...(solo?.phrases ?? []).map(([from, to]) => to - from)),
    };
  }, [known]);
  const take = useMemo(
    () => (solo && known && known !== 'missing' ? { id, solo, known } : null),
    [known],
  );
  if (!solo) return <NotThere />;
  const save = (change: Partial<Solo>) => void keepSolo(id, { ...solo, ...change });
  const { file, bytes = 0, phrases, moved = 0, inEnglish = false } = solo;
  const daramad = daramadOf({ id, solo });
  const poem = daramad && POEMS[daramad.from];
  const isReady = known !== null && known !== 'missing';
  const next = Math.max(0, openIn(id, solo));
  const isLarge = bytes > CARRIED;
  const size = inMB((bytes / 1_000_000).toFixed(1));
  return (
    <ReadIn isFarsi={!inEnglish} isPage data-testid="solo" data-ready={isReady ? 'yes' : 'no'}>
      {inEnglish ? (
        <PageTop title={solo.title} label={nameOf('bring/sing')} above={homeOf(solo)} />
      ) : (
        <FarsiTop
          title={daramad?.isOwn ? daramad.name[0] : solo.title}
          under={aboutSinger(daramad)}
          above={homeOf(solo)}
        />
      )}
      {poem && <Beyt of={poem} />}
      {daramad && <Voices key={daramad.from} of={daramad} />}
      {!isReady || !scale ? (
        <Waiting known={known} share={share} />
      ) : (
        <>
          <section class="card">
            <Lines
              of={aboutRecording(
                phrases.length,
                lengthOf(solo),
                phrases.some(([from], k) => from === phrases[k - 1]?.[1]),
                inEnglish
                  ? 0
                  : phrases.filter((span, k) => leapsIn(phraseOf(known, span, k).flips) > 0).length,
              )}
            />
            <div class="row">
              <button
                type="button"
                class="primary"
                onClick={() => {
                  void audioReady();
                  goAndPlay(pageOf(id), next);
                }}
                data-testid="go-on"
              >
                <Named of={goOnWith(next + 1)} />
              </button>
              {file && (
                <SignButton
                  onClick={() =>
                    isOn(pageOf(id)) ? stop() : play(pieceOfSolo(id, { ...solo, file }, known.line))
                  }
                  sign="stop"
                  says={inEnglish ? STOP[1] : spoken(STOP)}
                  words={!isOn(pageOf(id)) && <Named of={['همه‌ش رو پخش کن', 'Play all of it']} />}
                  data-testid="play-solo"
                />
              )}
            </div>
          </section>
          {!inEnglish && (
            <section class="card" data-testid="map">
              <h2>
                <Named of={['نقشه این آواز', 'The map of this avaz']} />
              </h2>
              {take && <SoloMap take={take} />}
            </section>
          )}
          {!inEnglish && file && !daramad && <ItsPlace id={id} />}
          <section class="card" data-testid="phrases">
            <h2>
              <Named of={['جمله‌ها', 'Its phrases']} />
            </h2>
            <ol class="solo-phrases">
              {phrases.slice(0, shown).map((span, k) => {
                const one = phraseOf(known, span, k);
                const about = aboutPhrase(one.seconds, inEnglish ? [] : one.flips);
                const number = inEnglish ? String(k + 1) : digits(k + 1);
                return (
                  <li key={span[0]}>
                    <a
                      href={href(`${pageOf(id)}/${k + 1}`)}
                      aria-label={`${number}. ${inEnglish ? about[1] : spoken(about)}`}
                      data-testid={`phrase-${k + 1}`}
                    >
                      <span class="solo-number">
                        {number}
                        {doneOn(id, solo, k) ? ' ✓' : ''}
                      </span>
                      <SmallLine points={one.line} seconds={one.seconds} {...scale} />
                      {inEnglish ? (
                        <span class="small muted">{about[1]}</span>
                      ) : (
                        <span class="fa">{about[0]}</span>
                      )}
                    </a>
                  </li>
                );
              })}
            </ol>
            {phrases.length > shown && (
              <button
                type="button"
                class="quiet"
                onClick={() => setShown(shown + SOME)}
                data-testid="more-phrases"
              >
                <Named
                  of={[
                    `بقیه جمله‌ها (روی هم ${digits(phrases.length)} تا)`,
                    `More phrases (${phrases.length} in all)`,
                  ]}
                />
              </button>
            )}
          </section>
        </>
      )}
      <section class="card folds">
        {isReady && known.rungs.length > 0 && (
          <Fold name={`its-notes/${id}`} class="fold">
            <summary data-testid="its-notes">
              <Named of={['نت‌های این آواز', 'The notes that are sung in it']} />
            </summary>
            {!inEnglish && <Beyt of={RUMI} />}
            <Lines
              of={[
                'هر آواز یه نت اصلی داره: خواننده ازش دور می‌شه و آخرش بهش برمی‌گرده. عددها می‌گن هر نت چند تا کلید پیانو با نت اصلی فاصله داره، سفید و سیاه با هم. ۱.۵ یعنی درست وسط دو تا کلید، جایی که پیانو نت نداره.',
                'There is a home note: the singer moves away from it and comes back to it in the end. The numbers say how many piano keys each note lies from the home note, white and black together. 1.5 means exactly halfway between two keys, where a piano has no note.',
              ]}
            />
            <Ladder
              rungs={known.rungs}
              home={known.home}
              moved={moved}
              says={aboutLadder(!!file)}
              sing={(rung) => sungOn(id, solo, known, rung)}
              onHome={(home) => save({ home })}
            />
            <Lines
              of={
                solo.home === undefined
                  ? [
                      'نت اصلی اینجا یه حدسه. اگه به نظرت یه نت دیگه‌ست، روی همون بزن و بگو.',
                      'The app has guessed which one is the home note. If you think it is another one, touch that one and say so.',
                    ]
                  : ['نت اصلی رو خودت انتخاب کردی.', 'You have chosen the home note yourself.']
              }
            />
            {solo.home !== undefined && (
              <button
                type="button"
                onClick={() => {
                  const { home: _, ...rest } = solo;
                  void keepSolo(id, rest);
                }}
                data-testid="guess-home"
              >
                <Named of={['بذار خودش حدس بزنه', 'Let the app guess']} />
              </button>
            )}
          </Fold>
        )}
        {!solo.placed && (
          <Fold name={`its-file/${id}`} class="fold">
            <summary data-testid="its-file">
              <Named of={['اسم و فایل این آواز', 'Its name and its file']} />
            </summary>
            <label class="stacked">
              <Named of={['اسم این آواز', 'What it is called']} />
              <input
                type="text"
                dir="auto"
                value={solo.title}
                maxLength={80}
                onChange={({ currentTarget }) => {
                  const title = currentTarget.value.trim();
                  if (title) save({ title });
                }}
                data-testid="solo-title"
              />
            </label>
            <Lines
              of={
                file
                  ? [
                      `فایل همراه تمرین‌هات ذخیره شده (${size[0]}).${isLarge ? ' بزرگه: اگه تمرین‌هات رو بین کامپیوتر و گوشی جابه‌جا می‌کنی، ممکنه منتقل نشه. Sync خود Obsidian هم توی اشتراک معمولی فایل به این بزرگی رو نمی‌بره.' : ''}`,
                      `The file is saved with your practice (${size[1]}).${isLarge ? ' It is large: if you carry your practice between a computer and a phone, it may not make it across. Obsidian’s own Sync does not take files of this size either on its standard plan.' : ''}`,
                    ]
                  : [
                      'فقط نت‌هاش ذخیره شده، نه خود صدا.',
                      'Only its notes were saved, not the sound itself.',
                    ]
              }
            />
            <div class="row">
              {asks ? (
                <>
                  <Named
                    of={
                      placedFrom(id).length > 0
                        ? [
                            'برای همیشه پاک بشه؟ هر تیکه‌ش که توی یه دستگاه گذاشتی هم می‌ره.',
                            'Remove it for good? What you have put in a dastgah of it goes too.',
                          ]
                        : ['برای همیشه پاک بشه؟', 'Remove it for good?']
                    }
                  />
                  <button
                    type="button"
                    class="danger"
                    onClick={() => {
                      stop();
                      void dropSolo(id, solo).then(() => goBackTo(homeOf(solo)));
                    }}
                    data-testid="confirm-remove"
                  >
                    <Named of={['پاکش کن', 'Remove it']} />
                  </button>
                  <button type="button" onClick={() => setAsks(false)}>
                    <Named of={['نه، بمونه', 'No, keep it']} />
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setAsks(true)} data-testid="remove-solo">
                  <Named of={['این آواز رو پاک کن', 'Remove this recording']} />
                </button>
              )}
            </div>
          </Fold>
        )}
        <Credit of={daramad} />
      </section>
    </ReadIn>
  );
}

// ---- one phrase ---------------------------------------------------------------------------

/** By how many cents all of it can be moved at a touch. */
const MOVES = [-100, -20, 20, 100] as const;

function Moving(props: {
  known: Known & { home: number };
  moved: number;
  onMove: (cents: number) => void;
}) {
  const { known, moved, onMove } = props;
  const range = rangeOf();
  const fits = range && movedInto(range, known);
  return (
    <>
      <h4>
        <Named of={['بالاتر یا پایین‌تر', 'Higher or lower']} />
      </h4>
      <div data-testid="moved" data-cents={moved}>
        <Lines of={movedBy(moved)} />
      </div>
      <div class="row">
        {MOVES.map((by) => (
          <button
            type="button"
            class="chip"
            onClick={() => onMove(moved + by)}
            data-testid={`move-${by}`}
          >
            <Named of={toMove(by)} />
          </button>
        ))}
        {fits !== null && fits !== moved && (
          <button
            type="button"
            class="chip"
            onClick={() => onMove(fits)}
            data-testid="move-to-voice"
          >
            <Named of={TO_MY_VOICE} />
          </button>
        )}
        {moved !== 0 && (
          <button type="button" class="chip" onClick={() => onMove(0)} data-testid="move-back">
            <Named of={['مثل اولش', 'Back to how it was']} />
          </button>
        )}
      </div>
    </>
  );
}

function PhraseScreen(props: { id: string; place: number }) {
  const { id } = props;
  const solo = solos.value.find((one) => one.id === id)?.solo;
  const { known, share } = useKnown(id, solo);
  // What plays in the bar would be in the learner's way.
  useEffect(stop, []);
  if (!solo) return <NotThere />;
  const { phrases, moved = 0, inEnglish = false } = solo;
  const daramad = daramadOf({ id, solo });
  const place = Math.min(phrases.length, Math.max(1, props.place));
  const k = place - 1;
  const isLast = place === phrases.length;
  const path = (to: number) => `${pageOf(id)}/${to}`;
  const { save, keep, move } = triesOn(id, solo, k);
  const onward = () => goAndPlay(pageOf(id), place);
  const here = phraseOfAll(place, phrases.length);
  const said = (of: Both) => (inEnglish ? of[1] : spoken(of));
  return (
    <ReadIn isFarsi={!inEnglish} isPage data-testid="solo-phrase">
      {inEnglish ? (
        <PageTop title={solo.title} label={here[1]} above={pageOf(id)} />
      ) : (
        <FarsiTop
          title={daramad?.isOwn ? daramad.name[0] : solo.title}
          under={here}
          above={pageOf(id)}
        />
      )}
      <section class="card line-card">
        {!known || known === 'missing' ? (
          <Waiting known={known} share={share} />
        ) : (
          <ResultShown.Provider value={keep}>
            <PhraseTry
              key={phrases[k]!.join()}
              id={id}
              solo={solo}
              known={known}
              k={k}
              onMove={move}
              onSkip={isLast ? undefined : onward}
              onward={(isRight) =>
                !isRight
                  ? null
                  : isLast
                    ? {
                        says: ['این آخری بود، برگردیم', 'That was the last one, go back'],
                        go: () => goBackToTop(homeOf(solo)),
                      }
                    : { says: ['جمله بعدی', 'The next phrase'], go: onward }
              }
            >
              <Moving known={known} moved={moved} onMove={move} />
              <h4>
                <Named of={['کوتاه‌تر یا بلندتر', 'Shorter or longer']} />
              </h4>
              <Lines
                of={[
                  'اگه این جمله برات بلنده، نصفش کن. اگه نصفه مونده، به جمله بعدی وصلش کن.',
                  'If this phrase is too long for you, cut it in two. If it stops halfway, join it to the next.',
                ]}
              />
              <div class="row">
                <button
                  type="button"
                  disabled={cutInTwo(phrases, k, known.line).length === phrases.length}
                  onClick={() => save({ phrases: cutInTwo(phrases, k, known.line) })}
                  data-testid="cut-phrase"
                >
                  <Named of={['نصفش کن', 'Cut it in two']} />
                </button>
                <button
                  type="button"
                  disabled={isLast}
                  onClick={() => save({ phrases: joined(phrases, k) })}
                  data-testid="join-phrase"
                >
                  <Named of={['به جمله بعدی وصلش کن', 'Join it to the next']} />
                </button>
              </div>
            </PhraseTry>
          </ResultShown.Provider>
        )}
        <div class="line-picker">
          <select
            aria-label={said(['کدوم جمله', 'Which phrase'])}
            value={place}
            onChange={(event) => go(path(Number(event.currentTarget.value)))}
            data-testid="phrase-choice"
          >
            {phrases.map(([from, to], i) => (
              <option key={from} value={i + 1}>
                {inEnglish
                  ? `Phrase ${i + 1}, ${(to - from).toFixed(1)} s`
                  : `جمله ${digits(i + 1)}، ${digits((to - from).toFixed(1))} ثانیه`}
                {doneOn(id, solo, i) ? ' ✓' : ''}
              </option>
            ))}
          </select>
          <button
            type="button"
            class="chip"
            disabled={place === 1}
            aria-label={said(['جمله قبلی', 'The phrase before'])}
            onClick={() => go(path(place - 1))}
            data-testid="phrase-before"
          >
            ‹
          </button>
          <button
            type="button"
            class="chip"
            disabled={isLast}
            aria-label={said(['جمله بعدی', 'The next phrase'])}
            onClick={() => go(path(place + 1))}
            data-testid="phrase-after"
          >
            ›
          </button>
        </div>
      </section>
      {!inEnglish && <Beyt of={HAFEZ} />}
      {isHis(solo.from) && <Credit of={daramad} />}
      <Unhurt />
    </ReadIn>
  );
}

/** The page of one recording, or of one of its phrases, whichever language it is read in. */
export function SoloPages({ id, place }: { id: string; place: string | undefined }) {
  if (!place) return <SoloScreen key={id} id={id} />;
  if (place === WHERE) return <PlacePage key={id} id={id} />;
  return <PhraseScreen key={id} id={id} place={Number(place) || 1} />;
}

export function AvazScreen({ args: [id, place] }: { args: string[] }) {
  return id ? <SoloPages id={id} place={place} /> : <FirstPage />;
}

/** In a session: the solo that was worked on last, and in it the first phrase that has not been answered well yet. */
export function SoloDrill({ onDone }: DrillProps) {
  const [chosen] = useState(() => {
    const it = latest();
    if (!it) return null;
    const open = openIn(it.id, it.solo);
    return { id: it.id, k: open >= 0 ? open : (it.solo.at ?? 0) };
  });
  const solo = solos.value.find(({ id }) => id === chosen?.id)?.solo;
  const { known, share } = useKnown(chosen?.id ?? '', solo);
  const [began] = useState(() => now().getTime());
  const leave = () =>
    onDone({ correct: false, grade: 1, ms: now().getTime() - began, unmarked: true });
  const isFarsi = !solo?.inEnglish;
  if (!chosen || !solo || known === 'missing')
    return (
      <ReadIn isFarsi={isFarsi} class="drill">
        <Lines
          of={
            solo
              ? NOT_HERE
              : [
                  'برای این تمرین یه فایل صوتی لازم داری که یه نفر توش تنها می‌خونه.',
                  'For this you need a sound file in which one person sings alone.',
                ]
          }
        />
        <div class="row">
          <button type="button" class="primary" onClick={leave} data-testid="next">
            <Named of={['بعدی', 'Next']} />
          </button>
          <a class="button" href={href(solo ? homeOf(solo) : 'avaz')}>
            <Named of={['یکی انتخاب کن', 'Choose one']} />
          </a>
        </div>
      </ReadIn>
    );
  if (!known)
    return (
      <ReadIn isFarsi={isFarsi}>
        <Waiting known={known} share={share} />
      </ReadIn>
    );
  return (
    <ReadIn isFarsi={isFarsi}>
      <MicGate>
        <Lines class="prompt" of={phraseIn(titleOf(solo)[0], chosen.k + 1)} />
        <PhraseTry
          id={chosen.id}
          solo={solo}
          known={known}
          k={chosen.k}
          onMove={(moved) => void keepSolo(chosen.id, { ...solo, moved })}
          onward={() => ({ says: ['بعدی', 'Next'], go: onDone })}
        />
      </MicGate>
    </ReadIn>
  );
}
