// The pages of a solo voice: one recording with its phrases and its ladder,
// and one phrase to be heard and answered. The first page is in First.tsx.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { digits, type Both, type Verse } from '../../app/farsi';
import { elsewhere, leaveOut } from '../../app/plan';
import { isOn, play, stop } from '../../app/player';
import { go, goBackTo, goBackToTop, href } from '../../app/router';
import { catalog, now, solos } from '../../app/state';
import { audioReady } from '../../audio/engine';
import { ResultShown } from '../../drills/common';
import { keepResult } from '../../drills/keep';
import type { DrillProps, DrillResult } from '../../drills/types';
import { SOLO_SKILL } from '../../engine/skills/catalog';
import {
  cutInTwo,
  joined,
  knownOf,
  movedInto,
  phraseOf,
  type Known,
  type Solo,
} from '../../engine/solo/solo';
import type { VoicePoint } from '../../engine/voice/line';
import { Beyt, InFarsi, Lines, Named, spoken } from '../../ui/farsi';
import { Fold, useLeft } from '../../ui/Fold';
import { FarsiTop } from '../../ui/PageTop';
import { CARRIED } from '../songs/soundfiles';
import { MicGate, rangeOf } from '../voice/parts';
import { Unhurt } from '../voice/Unhurt';
import { daramadOf, LICENCE, siteOf } from './daramad';
import { FirstPage } from './First';
import {
  closeSolo,
  doneOn,
  dropSolo,
  goAndPlay,
  keepSolo,
  latest,
  lineOf,
  openIn,
  pageOf,
  pieceOfSolo,
  sungOn,
} from './keep';
import { Ladder } from './Ladder';
import { SmallLine } from './Picture';
import { PhraseTry } from './PhraseTry';
import {
  aboutLadder,
  aboutPhrase,
  aboutRecording,
  goOnWith,
  inMB,
  leapsIn,
  listening,
  movedBy,
  NAME,
  NOT_HERE,
  ONE_MOMENT,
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

type Read = (Known & { home: number }) | 'missing' | null;

/** What is known of a solo, once its line is there: how far that has come, meanwhile. */
function useKnown(id: string, solo: Solo | undefined): { known: Read; share: number } {
  const [line, setLine] = useState<readonly VoicePoint[] | 'missing' | null>(null);
  const [share, setShare] = useState(0);
  const file = solo?.file ?? solo?.line;
  useEffect(() => {
    if (!solo) return;
    let isHere = true;
    lineOf(id, solo, (far) => isHere && setShare(far))
      .then((found) => isHere && setLine(found ?? 'missing'))
      .catch(() => isHere && setLine('missing'));
    return () => {
      isHere = false;
      closeSolo();
    };
  }, [id, file]);
  const cuts = JSON.stringify([solo?.phrases, solo?.home]);
  const known = useMemo((): Read => {
    if (!solo || !line) return null;
    if (line === 'missing') return line;
    const all = knownOf(line, solo);
    // (Where no note is held anywhere there is still something to count from.)
    return { ...all, home: all.home ?? all.melody[0]?.midi ?? 60 };
  }, [line, cuts]);
  return { known, share };
}

function Waiting({ known, share }: { known: Read; share: number }) {
  return known === 'missing' ? (
    <div class="note-box bad" data-testid="solo-missing">
      <Lines of={NOT_HERE} />
    </div>
  ) : (
    <div role="status">
      <Lines of={share > 0 ? listening(share) : ONE_MOMENT} />
    </div>
  );
}

const NotThere = () => (
  <InFarsi isPage data-testid="no-solo">
    <Lines of={['این آواز دیگه اینجا نیست.', 'This one is not here any more.']} />
    <a class="button" href={href('avaz')}>
      <Named of={['همه آوازها', 'All of them']} />
    </a>
  </InFarsi>
);

/** What stands under the name of a recording: who sings, where that is known. */
function aboutSinger(solo: Solo): Both {
  const one = daramadOf(solo);
  return one ? [`با صدای ${one.by[0]}`, `Daramad of ${one.name[1]}, sung by ${one.by[1]}`] : NAME;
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
  if (!solo) return <NotThere />;
  const save = (change: Partial<Solo>) => void keepSolo(id, { ...solo, ...change });
  const { file, bytes = 0, phrases, moved = 0 } = solo;
  const daramad = daramadOf(solo);
  const isReady = known !== null && known !== 'missing';
  const next = Math.max(0, openIn(id, solo));
  const isLarge = bytes > CARRIED;
  const size = inMB((bytes / 1_000_000).toFixed(1));
  return (
    <InFarsi isPage data-testid="solo" data-ready={isReady ? 'yes' : 'no'}>
      <FarsiTop title={solo.title} under={aboutSinger(solo)} above="avaz" />
      {!isReady || !scale ? (
        <Waiting known={known} share={share} />
      ) : (
        <>
          <section class="card">
            <Lines
              of={aboutRecording(
                phrases.length,
                solo.seconds,
                phrases.some(([from], k) => from === phrases[k - 1]?.[1]),
                phrases.filter((span, k) => leapsIn(phraseOf(known, span, k).flips) > 0).length,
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
                <button
                  type="button"
                  onClick={() =>
                    isOn(pageOf(id)) ? stop() : play(pieceOfSolo(id, { ...solo, file }, known.line))
                  }
                  data-testid="play-solo"
                >
                  <Named of={isOn(pageOf(id)) ? STOP : ['همه‌ش رو پخش کن', 'Play all of it']} />
                </button>
              )}
            </div>
          </section>
          <section class="card" data-testid="phrases">
            <h2>
              <Named of={['جمله‌ها', 'Its phrases']} />
            </h2>
            <ol class="solo-phrases">
              {phrases.slice(0, shown).map((span, k) => {
                const one = phraseOf(known, span, k);
                return (
                  <li key={span[0]}>
                    <a
                      href={href(`${pageOf(id)}/${k + 1}`)}
                      aria-label={`${digits(k + 1)}. ${spoken(aboutPhrase(one.seconds, one.flips))}`}
                      data-testid={`phrase-${k + 1}`}
                    >
                      <span class="solo-number">
                        {digits(k + 1)}
                        {doneOn(id, solo, k) ? ' ✓' : ''}
                      </span>
                      <SmallLine points={one.line} seconds={one.seconds} {...scale} />
                      <span class="fa">{aboutPhrase(one.seconds, one.flips)[0]}</span>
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
              <Named of={['نت‌های این آواز', 'The notes of this avaz']} />
            </summary>
            <Beyt of={RUMI} />
            <Lines
              of={[
                'هر آواز یه نت اصلی داره: خواننده ازش دور می‌شه و آخرش بهش برمی‌گرده. عددها می‌گن هر نت چند تا کلید پیانو با نت اصلی فاصله داره، سفید و سیاه با هم. ۱.۵ یعنی درست وسط دو تا کلید، جایی که پیانو نت نداره.',
                'Every avaz has a home note: the singer moves away from it and comes back to it in the end. The numbers say how many piano keys each note lies from the home note, white and black together. 1.5 means exactly halfway between two keys, where a piano has no note.',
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
                      'نت اصلی رو اپ حدس زده. اگه به نظرت یه نت دیگه‌ست، روی همون بزن و بگو.',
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
                <Named of={['بذار اپ حدس بزنه', 'Let the app guess']} />
              </button>
            )}
          </Fold>
        )}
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
                <Named of={['برای همیشه پاک بشه؟', 'Remove it for good?']} />
                <button
                  type="button"
                  class="danger"
                  onClick={() => {
                    stop();
                    void dropSolo(id, solo).then(() => goBackTo('avaz'));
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
        {daramad && (
          <p class="credit">
            <span class="cap" lang="en" dir="ltr">
              Recorded at the{' '}
              <a href={siteOf(daramad)} target="_blank" rel="noopener noreferrer">
                KUG Graz
              </a>
              ,{' '}
              <a href={LICENCE} target="_blank" rel="noopener noreferrer">
                CC BY-NC-ND 4.0
              </a>
            </span>
          </p>
        )}
      </section>
    </InFarsi>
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

/** Nothing is moved further than this, in cents. */
const FURTHEST = 1200;

function PhraseScreen(props: { id: string; place: number }) {
  const { id } = props;
  const solo = solos.value.find((one) => one.id === id)?.solo;
  const { known, share } = useKnown(id, solo);
  // What plays in the bar would be in the learner's way.
  useEffect(stop, []);
  if (!solo) return <NotThere />;
  const { phrases, moved = 0 } = solo;
  const place = Math.min(phrases.length, Math.max(1, props.place));
  const k = place - 1;
  const isLast = place === phrases.length;
  const path = (to: number) => `${pageOf(id)}/${to}`;
  const save = (change: Partial<Solo>) => void keepSolo(id, { ...solo, ...change });
  const here = () => ({ at: k, sung: now().getTime() });
  const def = catalog.value.get(SOLO_SKILL)!;
  const keep = (result: DrillResult) => {
    // Somebody who sings of their own accord can sing where they are.
    const out = elsewhere(def);
    if (out) void leaveOut(out, false);
    if (solo.at !== k || latest()?.id !== id) save(here());
    void keepResult(def, result);
  };
  const move = (cents: number) =>
    save({ ...here(), moved: Math.max(-FURTHEST, Math.min(FURTHEST, Math.round(cents))) });
  const onward = () => goAndPlay(pageOf(id), place);
  return (
    <InFarsi isPage data-testid="solo-phrase">
      <FarsiTop title={solo.title} under={phraseOfAll(place, phrases.length)} above={pageOf(id)} />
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
                        go: () => goBackToTop('avaz'),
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
            aria-label={spoken(['کدوم جمله', 'Which phrase'])}
            value={place}
            onChange={(event) => go(path(Number(event.currentTarget.value)))}
            data-testid="phrase-choice"
          >
            {phrases.map(([from, to], i) => (
              <option key={from} value={i + 1}>
                جمله {digits(i + 1)}، {digits((to - from).toFixed(1))} ثانیه
                {doneOn(id, solo, i) ? ' ✓' : ''}
              </option>
            ))}
          </select>
          <button
            type="button"
            class="chip"
            disabled={place === 1}
            aria-label={spoken(['جمله قبلی', 'The phrase before'])}
            onClick={() => go(path(place - 1))}
            data-testid="phrase-before"
          >
            ‹
          </button>
          <button
            type="button"
            class="chip"
            disabled={isLast}
            aria-label={spoken(['جمله بعدی', 'The next phrase'])}
            onClick={() => go(path(place + 1))}
            data-testid="phrase-after"
          >
            ›
          </button>
        </div>
      </section>
      <Beyt of={HAFEZ} />
      <Unhurt />
    </InFarsi>
  );
}

/** The page of all of them, of one, or of one of its phrases. */
export function AvazScreen({ args: [id, place] }: { args: string[] }) {
  if (!id) return <FirstPage />;
  if (!place) return <SoloScreen key={id} id={id} />;
  return <PhraseScreen key={id} id={id} place={Number(place) || 1} />;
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
  if (!chosen || !solo || known === 'missing')
    return (
      <InFarsi class="drill">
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
          <a class="button" href={href('avaz')}>
            <Named of={['یکی انتخاب کن', 'Choose one']} />
          </a>
        </div>
      </InFarsi>
    );
  if (!known)
    return (
      <InFarsi>
        <Waiting known={known} share={share} />
      </InFarsi>
    );
  return (
    <InFarsi>
      <MicGate>
        <Lines class="prompt" of={phraseIn(solo.title, chosen.k + 1)} />
        <PhraseTry
          id={chosen.id}
          solo={solo}
          known={known}
          k={chosen.k}
          onMove={(moved) => void keepSolo(chosen.id, { ...solo, moved })}
          onward={() => ({ says: ['بعدی', 'Next'], go: onDone })}
        />
      </MicGate>
    </InFarsi>
  );
}
