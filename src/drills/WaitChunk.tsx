import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { feedbackSound, playSequence, type Sequence } from '../audio/engine';
import { catalog, prefs } from '../app/state';
import { isNatural, namesIn, noteName } from '../engine/music/notes';
import { excerpt } from '../engine/score/excerpt';
import {
  melodyRange,
  performVoice,
  ticksToSeconds,
  type Score,
  type ScoreNote,
} from '../engine/score/score';
import type { Song } from '../engine/songs/library';
import { lookInside } from '../engine/session/inside';
import { WaitRun, type WrongPress } from '../engine/session/waitrun';
import { findingSkill } from '../engine/skills/catalog';
import { notes } from '../input/hub';
import { Dock } from '../ui/Dock';
import { Keyboard } from '../ui/Keyboard';
import { Notation } from '../ui/Notation';
import { Outcome } from './common';
import type { DrillProps, DrillResult } from './types';

/** On-screen keys wide enough for a whole song, from a C to a C. */
export function keysForSong(score: Score): { low: number; high: number } {
  const range = melodyRange(score);
  let low = Math.floor(range.low / 12) * 12;
  let high = Math.ceil((range.high + 1) / 12) * 12;
  if (high - low < 12) high = low + 12;
  while (!isNatural(low)) low -= 1;
  return { low, high };
}

/** Timed notes for playing a passage back. */
export function playbackEvents(score: Score, passage: readonly ScoreNote[], bpm = score.tempoBpm) {
  const origin = passage[0]?.startTick ?? 0;
  return passage.map((n) => ({
    at: ticksToSeconds(score, n.startTick - origin, bpm),
    dur: Math.max(0.12, ticksToSeconds(score, n.durTicks, bpm) * 0.92),
    midi: Math.round(n.midi),
  }));
}

/** Wait mode over a few bars of a song. */
export function WaitChunk(props: DrillProps) {
  const { def } = props;
  const song = catalog.value.song(def.params.songId as string);
  const fromBar = def.params.fromBar as number;
  const toBar = def.params.toBar as number;
  const targets = useMemo(
    () => (song ? song.score.melody.filter((n) => n.bar >= fromBar && n.bar <= toBar) : []),
    [song, fromBar, toBar],
  );
  if (!song) return <p>This song is no longer in your library.</p>;
  return (
    <WaitPassage
      {...props}
      song={song}
      targets={targets}
      fromBar={fromBar}
      toBar={toBar}
      cold={false}
    />
  );
}

/** The whole song in playing order, repeats included, with nothing heard first: the month-later test. */
export function WholeSong(props: DrillProps) {
  const song = catalog.value.song(props.def.params.songId as string);
  const targets = useMemo(
    () => (song ? performVoice(song.score, 0).map((p) => p.note) : []),
    [song],
  );
  if (!song) return <p>This song is no longer in your library.</p>;
  const bars = song.score.bars.map((b) => b.number);
  return (
    <WaitPassage
      {...props}
      song={song}
      targets={targets}
      fromBar={Math.min(...bars)}
      toBar={Math.max(...bars)}
      cold
    />
  );
}

interface PassageProps extends DrillProps {
  song: Song;
  /** The notes to play, in playing order. */
  targets: ScoreNote[];
  fromBar: number;
  toBar: number;
  /** True when the passage is played with no listen first and no help: a test of memory. */
  cold: boolean;
}

/** A passage on the staff, the current note marked, and the app waits for each right note. */
function WaitPassage({ def, fresh, onDone, song, targets, fromBar, toBar, cold }: PassageProps) {
  const cut = useMemo(
    () => excerpt(song.score, fromBar, toBar, { alone: true }),
    [song, fromBar, toBar],
  );
  const run = useRef(new WaitRun(targets));
  const [index, setIndex] = useState(0);
  const [slip, setSlip] = useState<WrongPress | null>(null);
  const [finished, setFinished] = useState<DrillResult | null>(null);
  const [listening, setListening] = useState<number | null>(null);
  const started = useRef(performance.now());
  const lastSource = useRef('screen');
  const player = useRef<Sequence | null>(null);

  /** The key that was pressed and the note that was asked for, named as this song writes them. */
  const namesOf = ({ index: at, got }: WrongPress) => ({
    expected: noteName(targets[at]!.spelled),
    got: namesIn(song.score.signature)(got),
  });

  // Attached in the same step that draws the passage, so a note played straight away is not lost.
  useLayoutEffect(() => {
    const finish = () => {
      const r = run.current.result();
      const { wrong } = run.current;
      const played = targets.map((n) => ({
        midi: Math.round(n.midi),
        bar: n.bar,
        skill: findingSkill(song, n),
      }));
      const missedNotes = new Map(wrong.map((w) => [played[w.index]!.skill, namesOf(w)]));
      const result: DrillResult = {
        ...r,
        ...lookInside(played, wrong),
        ms: performance.now() - started.current,
        source: lastSource.current,
        ...(wrong[0] ? namesOf(wrong[0]) : {}),
        also: [...missedNotes].map(([skill, names]) => ({ skill, correct: false, ...names })),
      };
      setFinished(result);
      feedbackSound(r.correct);
    };
    const handle = (outcome: ReturnType<WaitRun['press']>) => {
      if (outcome.kind === 'right') {
        setSlip(null);
        setIndex(run.current.index);
        if (outcome.done) finish();
      } else if (outcome.kind === 'wrong') {
        setSlip(outcome);
      }
    };
    const unsubscribe = notes.subscribe((event) => {
      if (run.current.done) return;
      player.current?.stop();
      lastSource.current = event.source;
      handle(
        run.current.press({
          midi: event.midi,
          t: event.t,
          source: event.source,
          ...(event.confirm ? { confirm: true } : {}),
        }),
      );
    });
    // A wrong note from the cable is held back for a moment in case it belongs to a chord.
    const timer = window.setInterval(() => handle(run.current.flush(performance.now())), 30);
    return () => {
      unsubscribe();
      window.clearInterval(timer);
      player.current?.stop();
    };
  }, [song]);

  const charOf = (n: ScoreNote) => cut.charAt(n.startChar);
  const chars = (list: readonly ScoreNote[]) =>
    list.map(charOf).filter((c): c is number => c !== null);
  const outside = song.score.notes.filter(
    (n) => (n.bar < fromBar || n.bar > toBar) && charOf(n) !== null,
  );
  const marker = listening ?? index;
  const range = keysForSong(song.score);
  // With a repeat, a note already played comes round again: it is "done" only once it will not be needed any more.
  const ahead = new Set(targets.slice(listening === null ? index : 0));
  const done = targets.slice(0, listening === null ? index : 0).filter((n) => !ahead.has(n));

  const listen = () => {
    player.current?.stop();
    player.current = playSequence(playbackEvents(song.score, targets), {
      onNote: (i) => setListening(i),
      onEnd: () => setListening(null),
    });
  };

  return (
    <div
      class="drill"
      data-testid="drill-wait-chunk"
      data-index={index}
      data-total={targets.length}
    >
      <p class="prompt">
        {cold
          ? 'Play it from the start, without hearing it first. The app waits for each note.'
          : `${fresh ? 'New: ' : ''}Play each note in turn. The app waits for you; take your time.`}
      </p>
      <div style={{ width: '100%' }}>
        <Notation
          abc={cut.abc}
          dim={chars(outside)}
          done={chars(done)}
          current={finished ? [] : chars(targets.slice(marker, marker + 1))}
          label={`${def.title}. Note ${Math.min(index + 1, targets.length)} of ${targets.length}.`}
          follow
        />
      </div>
      <Dock playing={index > 0 && !finished}>
        <div class="row">
          {!cold && (
            <button type="button" onClick={listen} disabled={!!finished} data-testid="listen">
              Hear it
            </button>
          )}
          {slip && !finished && (
            <span class="pill bad" data-testid="slip" role="status">
              That was {namesOf(slip).got}, not {namesOf(slip).expected}.
            </span>
          )}
        </div>
        <Keyboard
          low={range.low}
          high={range.high}
          hints={prefs.value.keyLetters}
          names={prefs.value.keyNames}
          missed={slip && !finished ? slip.got : null}
          computerKeys={!finished}
        />
      </Dock>
      {finished && (
        <Outcome result={finished} onNext={() => onDone(finished)}>
          {finished.wrong === 0 ? (
            <>All {finished.total} notes, none wrong.</>
          ) : (
            <>
              {finished.total} notes with {finished.wrong} wrong key
              {finished.wrong === 1 ? '' : 's'} on the way
              {finished.correct ? ': through, with a slip.' : '. It will come round again.'}
            </>
          )}
        </Outcome>
      )}
    </div>
  );
}
