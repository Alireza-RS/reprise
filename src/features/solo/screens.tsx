// The pages of a solo voice: one recording with its phrases and its ladder,
// and one phrase to be heard and answered. The first page is in First.tsx.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { digits, signed, type Both, type Verse } from '../../app/farsi';
import { elsewhere, leaveOut } from '../../app/plan';
import { isOn, play, stop } from '../../app/player';
import { go, goBackTo, href } from '../../app/router';
import { catalog, now, solos } from '../../app/state';
import { ResultShown } from '../../drills/common';
import { keepResult } from '../../drills/keep';
import type { DrillProps, DrillResult } from '../../drills/types';
import { SOLO_SKILL } from '../../engine/skills/catalog';
import { tahrirIn } from '../../engine/solo/flips';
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
import { FarsiTop } from '../../ui/PageTop';
import { CARRIED } from '../songs/soundfiles';
import { MicGate, rangeOf } from '../voice/parts';
import { Unhurt } from '../voice/Unhurt';
import { daramadOf, LICENCE, siteOf } from './daramad';
import { FirstPage } from './First';
import { closeSolo, doneOn, dropSolo, keepSolo, lineOf, pageOf, pieceOfSolo } from './keep';
import { Ladder } from './Ladder';
import { SmallLine } from './Picture';
import { PhraseTry } from './PhraseTry';
import {
  aboutPhrase,
  aboutRecording,
  goOnWith,
  listening,
  movedBy,
  NAME,
  ONE_MOMENT,
  phraseIn,
  phraseOfAll,
  STOP,
  toMove,
} from './words';

/** ganjoor.net, Rumi, Masnavi, book 1, part 1. */
const RUMI: Verse = {
  halves: ['هر کسی کو دور ماند از اصل خویش', 'باز جوید روزگار وصل خویش'],
  en: 'Whoever has been parted from their source seeks again the days when they were one with it.',
  by: ['مولانا، مثنوی', 'Rumi, Masnavi'],
};
/** ganjoor.net, Hafez, ghazal 380. */
const HAFEZ: Verse = {
  halves: ['در پس آینه طوطی‌صفتم داشته‌اند', 'آن چه استاد ازل گفت بگو، می‌گویم'],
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
      <Lines
        of={[
          'صدای این آواز روی این دستگاه نیست، پس خطش را هم نمی‌شود کشید. فایل‌های بزرگ گاهی در راهِ دستگاهی به دستگاه دیگر جا می‌مانند.',
          'The sound of this one is not on this device, so its line cannot be drawn either. Large files are sometimes left behind on the way from one device to another.',
        ]}
      />
    </div>
  ) : (
    <div role="status">
      <Lines of={share > 0 ? listening(share) : ONE_MOMENT} />
    </div>
  );
}

const NotThere = () => (
  <InFarsi isPage data-testid="no-solo">
    <Lines of={['این آواز دیگر اینجا نیست.', 'This one is not here any more.']} />
    <a class="button" href={href('avaz')}>
      <Named of={['همهٔ آوازها', 'All of them']} />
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
  const [shown, setShown] = useState(SOME);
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
  const next = phrases.findIndex((_, k) => !doneOn(id, solo, k));
  const isLarge = bytes > CARRIED;
  const megabytes = (bytes / 1_000_000).toFixed(1);
  return (
    <InFarsi isPage data-testid="solo" data-ready={isReady ? 'yes' : 'no'}>
      <FarsiTop title={solo.title} under={aboutSinger(solo)} above="avaz" />
      {!isReady || !scale ? (
        <Waiting known={known} share={share} />
      ) : (
        <>
          <section class="card">
            <Lines of={aboutRecording(phrases.length, solo.seconds, tahrirIn(known.flips))} />
            <div class="row">
              <a
                class="button primary"
                href={href(`${pageOf(id)}/${(next < 0 ? 0 : next) + 1}`)}
                data-testid="go-on"
              >
                <Named of={goOnWith((next < 0 ? 0 : next) + 1)} />
              </a>
              {file && (
                <button
                  type="button"
                  onClick={() =>
                    isOn(pageOf(id)) ? stop() : play(pieceOfSolo(id, { ...solo, file }, known.line))
                  }
                  data-testid="play-solo"
                >
                  <Named of={isOn(pageOf(id)) ? STOP : ['همه‌اش را پخش کن', 'Play all of it']} />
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
                      aria-label={`${digits(k + 1)}. ${spoken(aboutPhrase(one.seconds, one.flips.length))}`}
                      data-testid={`phrase-${k + 1}`}
                    >
                      <span class="solo-number">
                        {digits(k + 1)}
                        {doneOn(id, solo, k) ? ' ✓' : ''}
                      </span>
                      <SmallLine points={one.line} seconds={one.seconds} {...scale} />
                      <span class="fa">{aboutPhrase(one.seconds, one.flips.length)[0]}</span>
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
                    `بقیهٔ ${digits(phrases.length)} جمله را نشان بده`,
                    `Show more of the ${phrases.length}`,
                  ]}
                />
              </button>
            )}
          </section>
          {known.rungs.length > 0 && (
            <section class="card">
              <h2>
                <Named of={['پرده‌های این صدا', 'The steps of this voice']} />
              </h2>
              <Beyt of={RUMI} />
              <Lines
                of={[
                  'آواز هم خانه‌ای دارد: نتی که جمله‌ها از آن راه می‌افتند و به آن برمی‌گردند. بقیهٔ پرده‌ها را از خانه می‌شمریم، با سِنت. هر صد سِنت یک کلید پیانوست.',
                  'Avaz has a home too: the note from which the phrases set out, and to which they return. The other steps are counted from home, in cents. A hundred cents are one key of a piano.',
                ]}
              />
              <Ladder
                rungs={known.rungs}
                home={known.home}
                moved={moved}
                onHome={(home) => save({ home })}
              />
              <Lines
                of={
                  solo.home === undefined
                    ? [
                        'این خانه حدس است: جایی که جمله‌ها آرام می‌گیرند. اگر گوش تو خانه را جای دیگری می‌شنود، همان پله را لمس کن و بگو.',
                        'This home is a guess: the place where the phrases come to rest. If your ear hears home somewhere else, touch that step and say so.',
                      ]
                    : ['خانه را خودت نشان داده‌ای.', 'You have shown where home is.']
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
                  <Named of={['دوباره حدس بزن', 'Guess again']} />
                </button>
              )}
            </section>
          )}
        </>
      )}
      <section class="card">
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
                  `این ضبط کنار کارنامه‌ات می‌ماند و کسی دستش نمی‌زند (${digits(megabytes)} مگابایت).${isLarge ? ' بزرگ است: بعضی راه‌هایی که کارنامه را از دستگاهی به دستگاه دیگر می‌برند، فایل به این بزرگی را جا می‌گذارند. Sync خود Obsidian هم در اشتراک معمولی‌اش همین کار را می‌کند.' : ''}`,
                  `The recording is kept beside your record, and nothing touches it (${megabytes} MB).${isLarge ? ' It is large: some ways of carrying a record from one device to another leave such large files behind, and Obsidian’s own Sync does so on its standard plan.' : ''}`,
                ]
              : [
                  'فقط خط صدا مانده، نه خود صدا.',
                  'Only the line of the voice was kept, not the sound.',
                ]
          }
        />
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
        <div class="row">
          {asks ? (
            <>
              <Named
                of={['برای همیشه از کارنامه‌ات پاک شود؟', 'Remove it from your record for good?']}
              />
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
                <Named of={['بماند', 'Keep it']} />
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setAsks(true)} data-testid="remove-solo">
              <Named of={['این آواز را پاک کن', 'Remove this recording']} />
            </button>
          )}
        </div>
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
    <details class="fold" open={moved !== 0}>
      <summary data-testid="higher-lower">
        <Named of={['زیرتر یا بم‌تر', 'Higher or lower']} />
      </summary>
      <div data-testid="moved" data-cents={moved}>
        <Lines of={movedBy(moved)} />
      </div>
      <div class="row">
        {MOVES.map((by) => (
          <button
            type="button"
            class="chip"
            aria-label={spoken(toMove(by))}
            onClick={() => onMove(moved + by)}
            data-testid={`move-${by}`}
          >
            <span class="fa">{signed(by)}</span>
          </button>
        ))}
        {fits !== null && fits !== moved && (
          <button
            type="button"
            class="chip"
            onClick={() => onMove(fits)}
            data-testid="move-to-voice"
          >
            <Named of={['بیاورش وسط صدای من', 'Into the middle of my voice']} />
          </button>
        )}
        {moved !== 0 && (
          <button type="button" class="chip" onClick={() => onMove(0)} data-testid="move-back">
            <Named of={['همان‌جا که خوانده شده', 'As it was sung']} />
          </button>
        )}
      </div>
    </details>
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
  const path = (to: number) => `${pageOf(id)}/${to}`;
  const save = (change: Partial<Solo>) => void keepSolo(id, { ...solo, ...change });
  const move = (cents: number) =>
    save({ moved: Math.max(-FURTHEST, Math.min(FURTHEST, Math.round(cents))) });
  const def = catalog.value.get(SOLO_SKILL)!;
  const keep = (result: DrillResult) => {
    // Somebody who sings of their own accord can sing where they are.
    const out = elsewhere(def);
    if (out) void leaveOut(out, false);
    if (solo.at !== k) save({ at: k });
    void keepResult(def, result);
  };
  return (
    <InFarsi isPage data-testid="solo-phrase">
      <FarsiTop title={solo.title} under={phraseOfAll(place, phrases.length)} above={pageOf(id)} />
      <Beyt of={HAFEZ} />
      <section class="card line-card">
        <div class="line-picker">
          <select
            aria-label={spoken(['کدام جمله', 'Which phrase'])}
            value={place}
            onChange={(event) => go(path(Number(event.currentTarget.value)))}
            data-testid="phrase-choice"
          >
            {phrases.map(([from, to], i) => (
              <option key={from} value={i + 1}>
                جملهٔ {digits(i + 1)}، {digits((to - from).toFixed(1))} ثانیه
                {doneOn(id, solo, i) ? ' ✓' : ''}
              </option>
            ))}
          </select>
          <button
            type="button"
            class="chip"
            disabled={place === 1}
            aria-label={spoken(['جملهٔ قبلی', 'The phrase before'])}
            onClick={() => go(path(place - 1))}
            data-testid="phrase-before"
          >
            ‹
          </button>
          <button
            type="button"
            class="chip"
            disabled={place === phrases.length}
            aria-label={spoken(['جملهٔ بعدی', 'The next phrase'])}
            onClick={() => go(path(place + 1))}
            data-testid="phrase-after"
          >
            ›
          </button>
        </div>
        {!known || known === 'missing' ? (
          <Waiting known={known} share={share} />
        ) : (
          <>
            <ResultShown.Provider value={keep}>
              <PhraseTry
                key={`${phrases[k]!.join()} ${moved}`}
                id={id}
                solo={solo}
                known={known}
                k={k}
                onMove={move}
                onward={(isRight) =>
                  isRight && place < phrases.length
                    ? {
                        says: ['جملهٔ بعدی', 'The next phrase'],
                        go: () => go(path(place + 1)),
                      }
                    : null
                }
              />
            </ResultShown.Provider>
            <Moving known={known} moved={moved} onMove={move} />
            <details class="fold">
              <summary>
                <Named of={['سر و ته جمله', 'Where it begins and ends']} />
              </summary>
              <Lines
                of={[
                  'هر جا صدا یک لحظه خاموش شده، جمله بریده شده است. اگر جمله‌ای آن‌قدر بلند است که در یادت نمی‌ماند، دو تکه‌اش کن. اگر وسط حرف بریده شده، به جملهٔ بعدی بچسبانش.',
                  'A phrase is cut where the voice falls silent for a moment. If one is too long to stay in your memory, cut it in two. If it was cut in the middle of a thought, join it to the next.',
                ]}
              />
              <div class="row">
                <button
                  type="button"
                  disabled={cutInTwo(phrases, k, known.line).length === phrases.length}
                  onClick={() => save({ phrases: cutInTwo(phrases, k, known.line) })}
                  data-testid="cut-phrase"
                >
                  <Named of={['دو تکه‌اش کن', 'Cut it in two']} />
                </button>
                <button
                  type="button"
                  disabled={place === phrases.length}
                  onClick={() => save({ phrases: joined(phrases, k) })}
                  data-testid="join-phrase"
                >
                  <Named of={['به جملهٔ بعدی بچسبان', 'Join it to the next']} />
                </button>
              </div>
            </details>
          </>
        )}
      </section>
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
    const it = [...solos.peek()].sort(
      (a, b) =>
        Number(b.solo.at !== undefined) - Number(a.solo.at !== undefined) ||
        b.solo.added - a.solo.added,
    )[0];
    if (!it) return null;
    const open = it.solo.phrases.findIndex((_, k) => !doneOn(it.id, it.solo, k));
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
              ? [
                  'صدای این آواز روی این دستگاه نیست.',
                  'The sound of this one is not on this device.',
                ]
              : [
                  'برای این تمرین یک آواز لازم است که کسی تنها خوانده باشد.',
                  'This needs a recording of somebody who sings alone.',
                ]
          }
        />
        <div class="row">
          <button type="button" class="primary" onClick={leave} data-testid="next">
            <Named of={['برو جلو', 'Go on']} />
          </button>
          <a class="button" href={href('avaz')}>
            <Named of={['یکی باز کن', 'Open one']} />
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
