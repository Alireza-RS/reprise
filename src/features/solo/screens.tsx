// The pages of a solo voice: all solos of the learner's, one of them with its
// phrases and its ladder, and one phrase to be heard and answered.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { plural } from '../../app/format';
import { elsewhere, leaveOut } from '../../app/plan';
import { isOn, play, stop } from '../../app/player';
import { go, goBackTo, href } from '../../app/router';
import { catalog, learner, now, solos } from '../../app/state';
import { micSampleRate, onMicFrame } from '../../audio/mic';
import { ResultShown } from '../../drills/common';
import { keepResult } from '../../drills/keep';
import type { DrillProps, DrillResult } from '../../drills/types';
import { SOLO_SKILL } from '../../engine/skills/catalog';
import { FineEar } from '../../engine/solo/fine';
import { tahrirsOf } from '../../engine/solo/flips';
import {
  cutInTwo,
  joined,
  knownOf,
  movedInto,
  nameOfPhrase,
  phraseOf,
  type Known,
  type Solo,
} from '../../engine/solo/solo';
import type { VoicePoint } from '../../engine/voice/line';
import { PageTop } from '../../ui/PageTop';
import { LEFT_BEHIND, CARRIED, useSoundFiles } from '../songs/soundfiles';
import { MicGate, rangeOf } from '../voice/parts';
import { Unhurt } from '../voice/Unhurt';
import {
  closeSolo,
  dropSolo,
  keepSolo,
  lineOf,
  LONGEST,
  pageOf,
  pieceOfSolo,
  takeLine,
  takeSolo,
} from './keep';
import { Ladder } from './Ladder';
import { SmallLine } from './Picture';
import { PhraseTry } from './PhraseTry';
import { apartBy } from './words';

/** The collection of a music university: 213 recordings, and in 24 of them a voice sings alone. */
const COLLECTION = 'https://phaidra.kug.ac.at/view/o:127195';

const doneOn = (id: string, solo: Solo, k: number): boolean =>
  learner().get(SOLO_SKILL)?.on?.has(nameOfPhrase(id, solo.phrases[k]!)) ?? false;

const lengthOf = (seconds: number): string => {
  const all = Math.round(seconds);
  return `${Math.floor(all / 60)}:${String(all % 60).padStart(2, '0')}`;
};

// ---- all of them --------------------------------------------------------------------------

/** Listens to a record, or to anything else that sounds in the room, for as long as somebody sings there. */
function ToARecord() {
  const [isOpen, setOpen] = useState(false);
  return (
    <section class="card" data-testid="from-the-room">
      <h2>From a record, or from Tidal</h2>
      <p>
        Play it out loud, and let the app listen through the microphone. It keeps the line of the
        voice and not the sound, so a plain tone sings the phrases to you afterwards, and the record
        itself goes on being played by you.
      </p>
      <p class="small muted">
        It can follow one voice. Where an instrument answers the singer, as the setar or the ney
        does on most records, the line jumps from one to the other. A passage that is sung alone is
        the best beginning.
      </p>
      {isOpen ? (
        <MicGate>
          <Room onClose={() => setOpen(false)} />
        </MicGate>
      ) : (
        <button type="button" onClick={() => setOpen(true)} data-testid="listen-to-room">
          Listen to a record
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
    const page = await takeLine(it.ear.line(), title.trim() || 'From a record');
    if (page) return go(page);
    heard.current = null;
    setState('nobody');
  };
  return (
    <div class="stack" data-testid="room" data-state={state}>
      <label class="stacked">
        <span>What it is</span>
        <input
          type="text"
          value={title}
          maxLength={80}
          onInput={({ currentTarget }) => setTitle(currentTarget.value)}
          data-testid="room-title"
        />
      </label>
      <p role="status">
        {state === 'thinking' ? (
          'Looking for its phrases…'
        ) : (
          <>
            The app listens: <strong>{lengthOf(seconds)}</strong>. Play the record now, and press
            Done when the passage is over.
          </>
        )}
      </p>
      {state === 'nobody' && (
        <p class="note-box bad" data-testid="room-nobody">
          The app heard nobody sing. Turn the record up, or bring the microphone nearer, and play it
          again.
        </p>
      )}
      <div class="row">
        <button
          type="button"
          class="primary"
          disabled={state === 'thinking'}
          onClick={() => void done()}
          data-testid="room-done"
        >
          Done
        </button>
        <button type="button" class="quiet" onClick={props.onClose}>
          Stop
        </button>
      </div>
    </div>
  );
}

function SolosScreen() {
  const files = useSoundFiles(takeSolo, { testId: 'solo' });
  const all = solos.value;
  return (
    <main class="page" data-testid="solos">
      <PageTop title="Persian singing" label="Sing" tone="sage" above="voice" />
      <section class="card">
        <p>
          Avaz, the singing of Persian classical music, has no beat and is hardly ever written down.
          It is learned by ear: the master sings a phrase, and you sing it back, until it is yours.
          Here the master is a recording that never grows tired. It works with any voice that sings
          alone.
        </p>
        <div class="row">
          <button
            type="button"
            class="primary"
            disabled={files.isBusy}
            onClick={files.choose}
            data-testid="open-solo"
          >
            {files.isBusy ? files.busy : 'Open a recording'}
          </button>
          <a class="button" href={href('why/between-keys')}>
            The notes between the keys
          </a>
          <a class="button" href={href('why/tahrir')}>
            What a tahrir is
          </a>
        </div>
        {files.beside}
      </section>
      {all.length > 0 && (
        <section class="voice-parts">
          <h2>Yours</h2>
          <div class="tiles">
            {all.map(({ id, solo }) => {
              const done = solo.phrases.filter((_, k) => doneOn(id, solo, k)).length;
              return (
                <a class="tile" href={href(pageOf(id))} data-testid="a-solo">
                  <strong>{solo.title}</strong>
                  <span class="small muted">
                    {lengthOf(solo.seconds)}, {plural(solo.phrases.length, 'phrase')}
                    {done > 0 ? `, ${done} answered well` : ''}
                  </span>
                </a>
              );
            })}
          </div>
        </section>
      )}
      <section class="card">
        <h2>Where to find one</h2>
        <p>
          The music university in Graz has recorded solo performances for exactly this kind of
          study. In 24 of them somebody sings alone: the opening piece of each of the seven great
          modes and of five smaller ones. You can download them for your own practice.
        </p>
        <ol>
          <li>
            Open{' '}
            <a href={COLLECTION} target="_blank" rel="noopener noreferrer">
              the collection of the KUG
            </a>{' '}
            and choose a recording whose instrument is the voice.
          </li>
          <li>Press “Download” on its page.</li>
          <li>Come back here and open the file.</li>
        </ol>
      </section>
      <ToARecord />
      <section class="card">
        <h2>What no app can hear</h2>
        <p>
          The app measures where your notes lie and how your voice flips. It cannot hear whether
          your throat is tight, whether the poem is understood, or whether a phrase says anything.
          In this music a living teacher matters more than anything else. Use the app for the hours
          between two lessons.
        </p>
        <Unhurt />
      </section>
    </main>
  );
}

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
    <p class="note-box bad" data-testid="solo-missing">
      The recording is not on this device, so its line cannot be read. A record that travels between
      devices can leave large files behind.
    </p>
  ) : (
    <p role="status">
      {share > 0 ? `Listening to it: ${Math.round(100 * share)} percent` : 'One moment…'}
    </p>
  );
}

const NotThere = () => (
  <main class="page" data-testid="no-solo">
    <p>This recording is not here any more.</p>
    <a class="button" href={href('avaz')}>
      All recordings
    </a>
  </main>
);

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
  const isReady = known !== null && known !== 'missing';
  const next = phrases.findIndex((_, k) => !doneOn(id, solo, k));
  const tahrirs = isReady ? tahrirsOf(known.flips) : [];
  return (
    <main class="page" data-testid="solo" data-ready={isReady ? 'yes' : 'no'}>
      <PageTop title={solo.title} label="Persian singing" tone="sage" above="avaz" />
      {!isReady || !scale ? (
        <Waiting known={known} share={share} />
      ) : (
        <>
          <section class="card">
            <p>
              {plural(phrases.length, 'phrase')} in {lengthOf(solo.seconds)}, cut where the singer
              breathes.
              {tahrirs.length > 0 &&
                ` ${tahrirs.length === 1 ? 'One tahrir is' : `${tahrirs.length} tahrirs are`} in it, with ${tahrirs.reduce((sum, { count }) => sum + count, 0)} flips.`}
            </p>
            <div class="row">
              <a
                class="button primary"
                href={href(`${pageOf(id)}/${(next < 0 ? 0 : next) + 1}`)}
                data-testid="go-on"
              >
                {next <= 0 ? 'Begin with the first phrase' : `Go on with phrase ${next + 1}`}
              </a>
              {file && (
                <button
                  type="button"
                  onClick={() =>
                    isOn(pageOf(id)) ? stop() : play(pieceOfSolo(id, { ...solo, file }, known.line))
                  }
                  data-testid="play-solo"
                >
                  {isOn(pageOf(id)) ? 'Stop' : 'Play all of it'}
                </button>
              )}
            </div>
          </section>
          <section class="card" data-testid="phrases">
            <h2>Its phrases</h2>
            <ol class="solo-phrases">
              {phrases.slice(0, shown).map((span, k) => {
                const one = phraseOf(known, span, k);
                return (
                  <li key={span[0]}>
                    <a
                      href={href(`${pageOf(id)}/${k + 1}`)}
                      aria-label={`Phrase ${k + 1}, ${one.seconds.toFixed(1)} seconds`}
                      data-testid={`phrase-${k + 1}`}
                    >
                      <span class="solo-number">
                        {k + 1}
                        {doneOn(id, solo, k) ? ' ✓' : ''}
                      </span>
                      <SmallLine points={one.line} seconds={one.seconds} {...scale} />
                      <span class="small muted">
                        {one.seconds.toFixed(1)} s
                        {one.flips.length > 2 ? `, ${one.flips.length} flips` : ''}
                      </span>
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
                Show more of the {phrases.length}
              </button>
            )}
          </section>
          {known.rungs.length > 0 && (
            <section class="card">
              <h2>The ladder of this singer</h2>
              <p>
                These are the heights on which the voice comes to rest, measured in this recording
                and counted in cents from the home note. A hundred cents are one key of a piano.
              </p>
              <Ladder
                rungs={known.rungs}
                home={known.home}
                moved={moved}
                onHome={(home) => save({ home })}
              />
              <p class="small muted">
                {solo.home === undefined
                  ? 'The home note is a guess: the height at which the phrases come to rest. If you hear it somewhere else, touch that rung and say so.'
                  : 'You have said which note is home.'}{' '}
                {solo.home !== undefined && (
                  <button
                    type="button"
                    class="quiet"
                    onClick={() => {
                      const { home: _, ...rest } = solo;
                      void keepSolo(id, rest);
                    }}
                    data-testid="guess-home"
                  >
                    Let the app guess again
                  </button>
                )}
              </p>
            </section>
          )}
        </>
      )}
      <section class="card">
        <label class="stacked">
          <span>What it is called</span>
          <input
            type="text"
            value={solo.title}
            maxLength={80}
            onChange={({ currentTarget }) => {
              const title = currentTarget.value.trim();
              if (title) save({ title });
            }}
            data-testid="solo-title"
          />
        </label>
        <p class="small muted">
          {file
            ? `The recording is kept with your record and never changed (${(bytes / 1_000_000).toFixed(1)} MB).${bytes > CARRIED ? ` It is large: ${LEFT_BEHIND}` : ''}`
            : 'Only the line of the voice was kept, not the sound.'}
        </p>
        <div class="row">
          {asks ? (
            <>
              <span>Remove it from your record for good?</span>
              <button
                type="button"
                class="danger"
                onClick={() => {
                  stop();
                  void dropSolo(id, solo).then(() => goBackTo('avaz'));
                }}
                data-testid="confirm-remove"
              >
                Remove it
              </button>
              <button type="button" onClick={() => setAsks(false)}>
                Keep it
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setAsks(true)} data-testid="remove-solo">
              Remove this recording
            </button>
          )}
        </div>
      </section>
    </main>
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
      <summary>Higher or lower</summary>
      <p class="small left" data-testid="moved" data-cents={moved}>
        {moved === 0
          ? 'It sounds where it was sung. If that does not suit your voice, move all of it: the steps between the notes stay as they are. An octave makes no difference, you can always sing in your own.'
          : `All of it is moved ${apartBy(moved)} ${moved > 0 ? 'up' : 'down'}, ${moved > 0 ? '+' : '−'}${Math.abs(moved)} cents.`}
      </p>
      <div class="row">
        {MOVES.map((by) => (
          <button
            type="button"
            class="chip"
            aria-label={`${apartBy(by)} ${by > 0 ? 'higher' : 'lower'}`}
            onClick={() => onMove(moved + by)}
            data-testid={`move-${by}`}
          >
            {by > 0 ? '+' : '−'}
            {Math.abs(by)}
          </button>
        ))}
        {fits !== null && fits !== moved && (
          <button
            type="button"
            class="chip"
            onClick={() => onMove(fits)}
            data-testid="move-to-voice"
          >
            Into the middle of my voice
          </button>
        )}
        {moved !== 0 && (
          <button type="button" class="chip" onClick={() => onMove(0)} data-testid="move-back">
            As it was sung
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
    <main class="page" data-testid="solo-phrase">
      <PageTop
        title={solo.title}
        label={`Phrase ${place} of ${phrases.length}`}
        tone="sage"
        above={pageOf(id)}
      />
      <section class="card line-card">
        <div class="line-picker">
          <select
            aria-label="Which phrase"
            value={place}
            onChange={(event) => go(path(Number(event.currentTarget.value)))}
            data-testid="phrase-choice"
          >
            {phrases.map(([from, to], i) => (
              <option key={from} value={i + 1}>
                Phrase {i + 1}, {(to - from).toFixed(1)} s{doneOn(id, solo, i) ? ' ✓' : ''}
              </option>
            ))}
          </select>
          <button
            type="button"
            class="chip"
            disabled={place === 1}
            aria-label="The phrase before"
            onClick={() => go(path(place - 1))}
            data-testid="phrase-before"
          >
            ‹
          </button>
          <button
            type="button"
            class="chip"
            disabled={place === phrases.length}
            aria-label="The phrase after"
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
                    ? { says: 'The next phrase', go: () => go(path(place + 1)) }
                    : null
                }
              />
            </ResultShown.Provider>
            <Moving known={known} moved={moved} onMove={move} />
            <details class="fold">
              <summary>Where it begins and ends</summary>
              <p class="small left">
                The app cuts where the voice is silent for a moment. If a phrase is too long to be
                remembered, cut it in two. If it stops in the middle of a thought, join it with the
                next.
              </p>
              <div class="row">
                <button
                  type="button"
                  disabled={cutInTwo(phrases, k, known.line).length === phrases.length}
                  onClick={() => save({ phrases: cutInTwo(phrases, k, known.line) })}
                  data-testid="cut-phrase"
                >
                  Cut it in two
                </button>
                <button
                  type="button"
                  disabled={place === phrases.length}
                  onClick={() => save({ phrases: joined(phrases, k) })}
                  data-testid="join-phrase"
                >
                  Join it with the next
                </button>
              </div>
            </details>
          </>
        )}
      </section>
      <Unhurt />
    </main>
  );
}

/** The page of all of them, of one, or of one of its phrases. */
export function AvazScreen({ args: [id, place] }: { args: string[] }) {
  if (!id) return <SolosScreen />;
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
      <div class="drill">
        <p>
          {solo
            ? 'The recording for this is not on this device.'
            : 'This needs a recording of a voice that sings alone.'}{' '}
          <a href={href('avaz')}>Open one</a>
        </p>
        <button type="button" class="primary" onClick={leave} data-testid="next">
          Go on
        </button>
      </div>
    );
  if (!known) return <Waiting known={known} share={share} />;
  return (
    <MicGate>
      <p class="prompt">
        “{solo.title}”, phrase {chosen.k + 1}
      </p>
      <PhraseTry
        id={chosen.id}
        solo={solo}
        known={known}
        k={chosen.k}
        onMove={(moved) => void keepSolo(chosen.id, { ...solo, moved })}
        onward={() => ({ says: 'Next', go: onDone })}
      />
    </MicGate>
  );
}
