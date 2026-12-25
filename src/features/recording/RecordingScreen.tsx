// A recording into notes: the page.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { clockText } from '../../app/format';
import { playNote } from '../../audio/engine';
import { micMeter } from '../../audio/mic';
import { noteName } from '../../engine/music/notes';
import { linesOf, type Wanted } from '../../engine/transcribe/draft';
import { THERE, type HeardNote } from '../../engine/transcribe/notes';
import type { Reading, Wishes } from '../../engine/transcribe/reading';
import { taps } from '../../input/hub';
import { PageTop } from '../../ui/PageTop';
import { usePlayer } from '../songs/player';
import { Already } from './Already';
import { BeatCard, Tapping, TAPS } from './Beat';
import { playTake, TRACKS, type Mix, type Track } from './play';
import { Roll, ZOOMS } from './Roll';
import { Start } from './Start';
import { Strip } from './Strip';
import { Whole } from './Whole';
import {
  drawn,
  dropTake,
  endLive,
  listenLive,
  nameTake,
  openRecording,
  secondsSoFar,
  take,
  wish,
  type Take,
} from './take';

const USUAL_RANGE = [40, 84] as const;
/** At least so many keys are shown, and so many beyond the highest and the lowest note. */
const LEAST = 28;
const BEYOND = 2;

/** The keys to show: from the lowest to the highest note that there is. */
function rangeOf(notes: readonly HeardNote[]): readonly [number, number] {
  let [low, high] = [Infinity, -Infinity];
  for (const { midi, sure } of notes) {
    if (sure <= THERE) continue;
    low = Math.min(low, midi);
    high = Math.max(high, midi);
  }
  if (low > high) return USUAL_RANGE;
  const missing = Math.max(0, LEAST - (high - low + 1 + 2 * BEYOND));
  return [
    Math.max(21, low - BEYOND - Math.floor(missing / 2)),
    Math.min(108, high + BEYOND + Math.ceil(missing / 2)),
  ];
}

const SAYS: Record<Take['stage'], string> = {
  opening: 'Unpacking the file …',
  live: 'Play or sing.',
  listening: 'Listening to it …',
  thinking: 'Now the notes, the beat and the bars …',
  done: '',
  failed: '',
};

const HEAR = (wanted: Wanted): Record<Track, string> => ({
  recording: 'The recording',
  notes: wanted === 'tune' ? 'The tune I heard' : 'The notes I heard',
  beat: 'The beat',
});

const NOTHING: ReadonlySet<HeardNote> = new Set();
const NONE: readonly never[] = [];

/** The recording, played with or without what was heard laid over it. */
function useMix(now: Take, reading: Reading | null, wanted: Wanted) {
  const [at, setAt] = useState(0);
  const [heard, setHeard] = useState<ReadonlySet<Track>>(new Set(['recording']));
  const [running, setRunning] = useState<(() => number) | null>(null);
  const mix = useRef<Mix | null>(null);
  const beats = useMemo(
    () =>
      reading
        ? linesOf(reading, wanted).map((beat) => ({ at: beat.at, isFirst: beat.bar !== null }))
        : [],
    [reading, wanted],
  );
  const stop = () => {
    if (!mix.current) return;
    setAt(Math.min(now.length, mix.current.position()));
    mix.current.stop();
    mix.current = null;
    setRunning(null);
  };
  const start = (from: number, tracks: ReadonlySet<Track>) => {
    mix.current?.stop();
    const notes = wanted === 'tune' ? (reading?.tune ?? []) : (reading?.notes ?? []);
    const one = playTake({ sound: now.sound!, notes, beats }, from, tracks, () => {
      mix.current = null;
      setAt(now.length);
      setRunning(null);
    });
    mix.current = one;
    setHeard(tracks);
    setRunning(() => () => one.position());
  };
  useEffect(() => () => mix.current?.stop(), []);
  // What lies over it has changed: from here on the new one is heard.
  useEffect(() => {
    if (mix.current) start(mix.current.position(), heard);
  }, [beats]);
  return {
    at,
    running,
    heard,
    mix,
    stop,
    start,
    /** When its first moment was heard, or would have been, on the page's clock. */
    startedAt() {
      const soon = performance.now() + 1000;
      return Math.round(soon - 1000 * (mix.current?.position(soon) ?? 0));
    },
    move(to: number) {
      setAt(to);
      if (mix.current) start(to, heard);
    },
    hear(track: Track) {
      const next = new Set(heard);
      if (!next.delete(track)) next.add(track);
      setHeard(next);
      mix.current?.hear(next);
    },
  };
}

/** The place under the line, brought up to date a few times a second while it runs. */
function usePlace(at: number, running: (() => number) | null): number {
  const [place, setPlace] = useState(at);
  useEffect(() => {
    if (!running) return setPlace(at);
    const timer = window.setInterval(() => setPlace(running()), 200);
    return () => window.clearInterval(timer);
  }, [at, running]);
  return running ? place : at;
}

/** What has sounded in the last moment, in large letters. */
const JUST_NOW = 0.4;

function Sounding({ now }: { now: Take }) {
  const names = [
    ...now.soFar.filter((note) => note.sure > THERE && note.to > now.length - JUST_NOW),
  ]
    .sort((a, b) => a.midi - b.midi)
    .map((note) => noteName(note.midi));
  return (
    <p class="take-sounding" data-testid="take-sounding">
      {[...new Set(names)].join(' ')}
    </p>
  );
}

function Level() {
  return (
    <span class="take-level" aria-hidden="true">
      <i style={{ width: `${Math.min(100, micMeter.value * 260)}%` }} />
    </span>
  );
}

function Going({ now }: { now: Take }) {
  const { stage, reading, wishes, heard } = now;
  const [zoom, setZoom] = useState(1);
  const [wanted, setWanted] = useState<Wanted>('tune');
  const isDone = stage === 'done';
  const isLive = stage === 'live';
  const mix = useMix(now, reading, wanted);
  const player = usePlayer();
  const place = usePlace(mix.at, mix.running);
  const [note, setNote] = useState<HeardNote | null>(null);

  const notes = isLive || !heard ? now.soFar : heard.notes;
  const tune = useMemo(() => (heard ? new Set(heard.tune) : NOTHING), [heard]);
  // (While it is live the picture must not jump with every note: it only ever gets taller.)
  const tallest = useRef<readonly [number, number]>(USUAL_RANGE);
  const range = useMemo(() => {
    const [low, high] = rangeOf(notes);
    if (!isLive) return [low, high] as const;
    tallest.current = [Math.min(low, tallest.current[0]), Math.max(high, tallest.current[1])];
    return tallest.current;
  }, [notes, isLive]);

  // The first look is at the first notes, and not at the silence before them.
  useEffect(() => {
    if (reading && isDone) mix.move(Math.max(0, reading.notes[0]!.from - 0.5));
  }, [isDone]);

  // ---- tapping along
  const [tapped, setTapped] = useState<number[] | null>(null);
  const isTapping = tapped !== null;
  useEffect(() => {
    if (!isTapping) return;
    return taps.subscribe(({ t }) => {
      const at = mix.mix.current?.position(t);
      if (at !== undefined) setTapped((all) => (all && all.length < TAPS ? [...all, at] : all));
    });
  }, [isTapping]);
  useEffect(() => {
    if (tapped?.length !== TAPS) return;
    setTapped(null);
    mix.hear('beat');
    const { bar, parts } = wishes;
    void wish({ taps: tapped, ...(bar ? { bar } : {}), ...(parts ? { parts } : {}) });
  }, [tapped]);
  const tap = () => {
    player.stop();
    setTapped([]);
    // From where the learner is, unless there is not enough left for eight beats.
    const from = place > now.length - 12 ? 0 : Math.max(0, place - 1);
    mix.start(from, new Set(['recording']));
  };

  const run = () => (mix.running ? mix.stop() : begin());
  const begin = () => {
    player.stop();
    mix.start(place >= now.length - 0.3 ? 0 : place, mix.heard);
  };
  const beats = useMemo(() => (reading ? linesOf(reading, wanted) : NONE), [reading, wanted]);
  const isBusy = stage === 'opening' || stage === 'listening' || stage === 'thinking';
  const live = useMemo(() => (isLive ? () => secondsSoFar() : null), [isLive]);

  const picture = (names: (midi: number) => string, chords: { at: number; name: string }[]) => (
    <>
      <Roll
        activity={now.activity}
        slower={now.slower}
        drawn={drawn.value}
        notes={notes}
        tune={tune}
        certain={isLive ? now.certain : Infinity}
        beats={beats}
        chords={chords}
        range={range}
        nameOf={names}
        length={isLive ? Infinity : now.length}
        at={mix.at}
        running={isLive ? live : mix.running}
        isLive={isLive}
        zoom={zoom}
        onMove={mix.move}
        onNote={(one) => {
          setNote(one);
          playNote(one.midi, { dur: Math.min(1.2, Math.max(0.3, one.to - one.from)) });
        }}
        label={
          isLive
            ? 'The notes as they are heard, from left to right'
            : `The recording as notes, from left to right: ${notes.length} of them`
        }
      />
      {!isLive && (
        <Strip
          activity={now.activity}
          slower={now.slower}
          drawn={drawn.value}
          range={range}
          length={now.length}
          at={place}
          isBusy={isBusy}
          onMove={mix.move}
        />
      )}
    </>
  );

  return (
    <>
      <div class="take-head">
        {stage === 'opening' || isLive ? (
          <strong>{now.name || (isLive ? 'What you play' : 'A recording')}</strong>
        ) : (
          <label class="stacked take-name">
            <span class="small muted">Its name</span>
            <input
              type="text"
              value={now.name}
              placeholder="A song without a name"
              onInput={(event) => nameTake(event.currentTarget.value)}
              data-testid="take-name"
            />
          </label>
        )}
        <p role="status" data-testid="take-says">
          {SAYS[stage]}
          {stage === 'listening' &&
            ` ${clockText(now.filled * now.length)} of ${clockText(now.length)}`}
        </p>
        {isLive && <Level />}
        {isLive && (
          <button type="button" class="primary" onClick={endLive} data-testid="live-done">
            That was it
          </button>
        )}
        {(isBusy || isLive) && (
          <button type="button" class="quiet" onClick={dropTake} data-testid="take-cancel">
            Forget it
          </button>
        )}
      </div>
      {isLive && <Sounding now={now} />}
      <Already name={now.name} reading={reading} onUse={(next) => void wish(next)} />
      {reading ? (
        <Whole
          now={now}
          reading={reading}
          wanted={wanted}
          picture={picture}
          place={place}
          player={player}
          onWanted={setWanted}
          transport={
            <div class="take-transport">
              <button type="button" class="primary" onClick={run} data-testid="take-play">
                {mix.running ? 'Stop' : 'Play'}
              </button>
              <span class="take-clock" data-testid="take-clock">
                {clockText(place)} of {clockText(now.length)}
              </span>
              <span class="take-tracks" role="group" aria-label="What is heard">
                {TRACKS.map((track) => (
                  <button
                    type="button"
                    class={`chip${mix.heard.has(track) ? ' on' : ''}`}
                    aria-pressed={mix.heard.has(track)}
                    onClick={() => mix.hear(track)}
                    data-testid={`hear-${track}`}
                  >
                    {HEAR(wanted)[track]}
                  </button>
                ))}
              </span>
              <span class="take-zoom" role="group" aria-label="How close">
                <button
                  type="button"
                  class="chip"
                  disabled={zoom === 0}
                  onClick={() => setZoom(zoom - 1)}
                  aria-label="See more of it"
                  data-testid="zoom-out"
                >
                  −
                </button>
                <button
                  type="button"
                  class="chip"
                  disabled={zoom === ZOOMS.length - 1}
                  onClick={() => setZoom(zoom + 1)}
                  aria-label="See it closer"
                  data-testid="zoom-in"
                >
                  +
                </button>
              </span>
            </div>
          }
          touched={note}
          onQuiet={mix.stop}
        >
          {isTapping ? (
            <Tapping
              count={tapped.length}
              startsAt={mix.startedAt()}
              onCancel={() => {
                setTapped(null);
                mix.stop();
              }}
            />
          ) : (
            <BeatCard
              reading={reading}
              wishes={wishes}
              isBusy={now.isRereading}
              onWish={(next: Wishes) => void wish(next)}
              onTap={tap}
            />
          )}
        </Whole>
      ) : (
        picture((midi) => noteName(midi, { octave: false }), [])
      )}
      {isDone && !reading && (
        <p class="note-box" data-testid="no-notes">
          I heard too few notes to make a page of them. Is it very soft, or are there only drums in
          it?
        </p>
      )}
      {isDone && (
        <button type="button" class="quiet" onClick={dropTake} data-testid="another">
          Take another recording
        </button>
      )}
    </>
  );
}

export function RecordingScreen() {
  const now = take.value;
  const [isOver, setIsOver] = useState(false);
  // Whoever leaves the page has stopped playing. What was heard until then is kept.
  useEffect(() => endLive, []);
  return (
    <main
      class={`page recording${isOver ? ' is-over' : ''}`}
      data-testid="recording"
      data-stage={now?.stage ?? 'start'}
      onDragOver={(event) => {
        if (!event.dataTransfer?.types.includes('Files')) return;
        event.preventDefault();
        setIsOver(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setIsOver(false);
      }}
      onDrop={(event) => {
        setIsOver(false);
        const [file] = event.dataTransfer?.files ?? [];
        if (!file) return;
        event.preventDefault();
        void openRecording(file);
      }}
    >
      <PageTop title="A recording into notes" label="Songs" tone="rust" above="add" />
      {now?.trouble && (
        <p class="note-box bad" role="alert" data-testid="take-trouble">
          {now.trouble}
        </p>
      )}
      {!now || now.stage === 'failed' ? (
        <Start onListen={() => void listenLive()} />
      ) : (
        <Going key={now.id} now={now} />
      )}
    </main>
  );
}
