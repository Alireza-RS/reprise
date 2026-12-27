// A few bars of a song with both hands: first at the player's own speed, where
// the app waits until everything that begins together has gone down, and then
// in time with the metronome.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { plural } from '../../app/format';
import { catalog, learner, prefs } from '../../app/state';
import {
  feedbackSound,
  perfTimeOf,
  playSequence,
  soundingOwn,
  type Sequence,
} from '../../audio/engine';
import type { Hearing } from '../../audio/listen';
import { Outcome } from '../../drills/common';
import type { DrillProps, DrillResult } from '../../drills/types';
import { gradeHands, judgeHands, type HandsJudgement } from '../../engine/hands/judge';
import { handsPassage, type Moment, type Passage, type Side } from '../../engine/hands/meet';
import { HandsWait, type HandsPress } from '../../engine/hands/wait';
import { EarWait, hasOctaves } from '../../engine/listen/follow';
import { isNatural, namesIn } from '../../engine/music/notes';
import { excerpt } from '../../engine/score/excerpt';
import { tempoOf } from '../../engine/score/score';
import type { Song } from '../../engine/songs/library';
import { atTarget, clampTempo, nextTempo, tempoLadder } from '../../engine/time/tempo';
import { notes } from '../../input/hub';
import { midiInputs } from '../../midi/midi';
import { Dock } from '../../ui/Dock';
import { EarStrip } from '../../ui/EarStrip';
import { Keyboard } from '../../ui/Keyboard';
import { Notation } from '../../ui/Notation';
import { BeatLights, countInWords, RunStatus, TempoRow } from '../time/parts';
import { useCurrentOnset, useTimedRun, type RunOutcome } from '../time/run';
import { Braid, BraidKey } from '../../ui/Braid';
import { struckInRun, useKeyEar, type KeyEar } from './ear';
import { HandsReport } from './Report';

type Way = 'wait' | 'time';

export function HandsChunk(props: DrillProps) {
  const { def } = props;
  const song = catalog.value.song(def.params.songId as string);
  // Until it has been right once, the app waits. After that it is played in time.
  const [way, setWay] = useState<Way>(() => (learner().get(def.id)?.right ? 'time' : 'wait'));
  if (!song) return <p>This song is no longer in your library.</p>;
  const ways = (
    <div class="tempo-row" role="group" aria-label="How it is played">
      {(['wait', 'time'] as const).map((one) => (
        <button
          type="button"
          class={`chip${way === one ? ' on' : ''}`}
          aria-pressed={way === one}
          onClick={() => setWay(one)}
          data-testid={`way-${one}`}
        >
          {one === 'wait' ? 'The app waits for you' : 'In time'}
        </button>
      ))}
    </div>
  );
  return way === 'wait' ? (
    <Waiting {...props} song={song} ways={ways} key="wait" />
  ) : (
    <InTime {...props} song={song} ways={ways} key="time" />
  );
}

interface WayProps extends DrillProps {
  song: Song;
  ways: preact.ComponentChildren;
}

/** How fast the piece goes in the bars that are practised. */
const tempoHere = ({ def, song }: Pick<WayProps, 'def' | 'song'>): number =>
  tempoOf(song.score, def.params.fromBar as number, def.params.toBar as number);

/** The bars, what is written in them for both hands, and the keys they need. */
function useBars({ def, song }: Pick<WayProps, 'def' | 'song'>, bpm: number) {
  const fromBar = def.params.fromBar as number;
  const toBar = def.params.toBar as number;
  const passage = useMemo(
    () => handsPassage(song.score, fromBar, toBar, bpm),
    [song, fromBar, toBar, bpm],
  );
  const cut = useMemo(() => excerpt(song.score, fromBar, toBar), [song, fromBar, toBar]);
  const chars = (startChars: readonly number[]) =>
    startChars.map((one) => cut.charAt(one)).filter((at): at is number => at !== null);
  const outside = chars(
    song.score.notes
      .filter(({ bar }) => bar < fromBar || bar > toBar)
      .map(({ startChar }) => startChar),
  );
  const range = useMemo(() => {
    const all = passage.moments.flatMap((moment) => moment.notes.map(({ midi }) => midi));
    let [low, high] = [Math.min(...all) - 2, Math.max(...all) + 2];
    while (!isNatural(low)) low -= 1;
    while (!isNatural(high)) high += 1;
    return { low, high };
  }, [passage]);
  const charsOf = (moments: readonly Moment[]) =>
    chars(moments.flatMap((moment) => moment.notes.map(({ startChar }) => startChar)));
  return { passage, abc: cut.abc, outside, range, charsOf };
}

/** Where the keys come from, said before anything is played. */
function Input({ ear, moments }: { ear: KeyEar; moments: readonly Moment[] }) {
  const isCable = midiInputs.value.length > 0;
  const by = isCable ? 'cable' : ear.state === 'on' ? 'microphone' : 'screen';
  return (
    <div class="hands-input" data-testid="hands-input" data-by={by}>
      <p class="small muted">
        {by === 'cable'
          ? 'Every key comes down the cable, so the app knows exactly what each hand does.'
          : by === 'microphone'
            ? `The microphone is listening. The bars over the keys show what it hears, a third of a second late. Choose a piano sound: an organ sounds the octaves along with every key. It can miss a key that you did play: play that one again, or tap it on the screen.${
                hasOctaves(moments)
                  ? ' And where both hands play the same note an octave apart, it cannot always tell whether both came.'
                  : ''
              }`
            : 'The keyboard’s cable tells every key exactly. Without a cable the microphone can listen: it knows what ought to come, and that is how it can follow several keys at once. Or press the keys on the screen, one after the other.'}
      </p>
      {!isCable && (
        <button
          type="button"
          class={ear.state === 'on' ? 'quiet' : ''}
          disabled={ear.state === 'starting'}
          onClick={ear.state === 'on' ? ear.stop : ear.start}
          data-testid="hands-ear"
        >
          {ear.state === 'on'
            ? 'Stop listening'
            : ear.state === 'starting'
              ? 'One moment …'
              : 'Listen with the microphone'}
        </button>
      )}
      {ear.trouble && (
        <p class="note-box bad" data-testid="ear-trouble" role="alert">
          {ear.trouble}
        </p>
      )}
    </div>
  );
}

/** Plays the passage: both hands, or one of them. */
function usePlayback(passage: Passage, song: Song) {
  const player = useRef<Sequence | null>(null);
  const [shown, setShown] = useState<number | null>(null);
  const stop = () => {
    player.current?.stop();
    player.current = null;
    setShown(null);
  };
  useEffect(() => stop, []);
  const play = (sides: readonly Side[], startAt?: number) => {
    stop();
    const all = passage.moments.flatMap((moment, i) =>
      moment.notes
        .filter(({ side }) => sides.includes(side))
        .map(({ midi, beats }) => ({
          at: moment.ms / 1000,
          dur: Math.max(0.12, ((beats * passage.timeline.beatMs) / 1000) * 0.92),
          midi,
          moment: i,
        })),
    );
    const first = startAt === undefined ? (all[0]?.at ?? 0) : 0;
    player.current = playSequence(
      all.map(({ at, dur, midi }) => ({ at: at - first, dur, midi })),
      {
        ...(startAt === undefined ? {} : { startAt }),
        voice: song.instrument === 'guitar' ? 'pluck' : 'keys',
        onNote: (i) => setShown(all[i]!.moment),
        onEnd: () => setShown(null),
      },
    );
  };
  return { play, stop, shown };
}

const HEAR: { sides: readonly Side[]; label: string; id: string }[] = [
  { sides: ['right', 'left'], label: 'Hear both', id: 'hear-both' },
  { sides: ['left'], label: 'Left', id: 'hear-left' },
  { sides: ['right'], label: 'Right', id: 'hear-right' },
];

/** How long the app's own sound goes on in a room, in seconds. */
const ECHO = 0.35;

/** The app waits at each moment for all of its keys. */
function Waiting({ def, fresh, onDone, song, ways }: WayProps) {
  const { passage, abc, outside, range, charsOf } = useBars(
    { def, song },
    tempoHere({ def, song }),
  );
  const { moments, timeline } = passage;
  const run = useRef(new HandsWait(moments));
  const follower = useRef<{ of: Hearing; ear: EarWait } | null>(null);
  const [index, setIndex] = useState(0);
  const [down, setDown] = useState<number[]>([]);
  const [slip, setSlip] = useState<number | null>(null);
  const [finished, setFinished] = useState<DrillResult | null>(null);
  const started = useRef(performance.now());
  const source = useRef('screen');
  const nameOf = namesIn(song.score.signature);
  const { play, stop, shown } = usePlayback(passage, song);

  const handle = (press: HandsPress) => {
    if (press.kind === 'ignored') return;
    if (press.kind === 'wrong') {
      setSlip(press.got);
      return;
    }
    setSlip(null);
    setIndex(run.current.index);
    const { missing } = run.current;
    const all = moments[run.current.index]?.notes.map(({ midi }) => midi) ?? [];
    setDown(all.filter((midi) => !missing.includes(midi)));
    if (!press.isDone) return;
    const result: DrillResult = {
      ...run.current.result(),
      ms: performance.now() - started.current,
      source: source.current,
    };
    setFinished(result);
    feedbackSound(result.correct);
  };
  const ear = useKeyEar((hearing) => {
    if (run.current.isDone) return;
    if (follower.current?.of !== hearing)
      follower.current = { of: hearing, ear: new EarWait(run.current) };
    const presses = follower.current.ear.look(
      hearing.picture,
      (column) => perfTimeOf(hearing.timeOf(column)),
      // What the app itself plays comes back through the microphone.
      (column) => soundingOwn(hearing.timeOf(column), undefined, ECHO),
    );
    if (presses.length > 0) source.current = 'mic';
    presses.forEach(handle);
  });

  useLayoutEffect(() => {
    const off = notes.subscribe((event) => {
      if (run.current.isDone || event.source === 'mic') return;
      stop();
      source.current = event.source;
      handle(run.current.press(event.midi, event.t));
    });
    const timer = window.setInterval(() => handle(run.current.flush(performance.now())), 30);
    return () => {
      off();
      window.clearInterval(timer);
    };
  }, [moments]);

  const now = shown ?? index;
  const missing = moments[index]?.notes.filter(({ midi }) => !down.includes(midi)) ?? [];
  const { apart } = run.current;
  const close = apart.filter((gap) => Math.abs(gap) <= 100).length;
  return (
    <div
      class="drill"
      data-testid="drill-hands-chunk"
      data-way="wait"
      data-index={index}
      data-total={moments.length}
    >
      <p class="prompt">
        {fresh ? 'New: ' : ''}
        Both hands, as slowly as you like. The app waits until every key of a tile is down.
      </p>
      {!finished && index === 0 && ways}
      {!finished && index === 0 && <Input ear={ear} moments={moments} />}
      <div class="hands-view">
        <Braid
          moments={moments}
          beats={timeline.beats}
          beatsPerBar={timeline.beatsPerBar}
          {...(finished ? {} : { current: now })}
          label="Whose turn it is"
        />
        <Notation
          abc={abc}
          dim={outside}
          done={charsOf(moments.slice(0, shown === null ? index : 0))}
          current={finished ? [] : charsOf(moments.slice(now, now + 1))}
          label={`${def.title}. ${Math.min(index + 1, moments.length)} of ${moments.length}.`}
          follow
        />
      </div>
      {fresh && index === 0 && <BraidKey />}
      <Dock playing={index > 0 && !finished}>
        {!finished && (
          <div class="row">
            {HEAR.map(({ sides, label, id }) => (
              <button type="button" onClick={() => play(sides)} data-testid={id}>
                {label}
              </button>
            ))}
            {shown !== null && (
              <button type="button" class="quiet" onClick={stop} data-testid="hear-stop">
                Stop
              </button>
            )}
            {(slip !== null || (ear.state === 'on' && down.length > 0)) && (
              <span
                class={`pill${slip === null ? '' : ' bad'}`}
                data-testid={slip === null ? 'still' : 'slip'}
                role="status"
              >
                {slip !== null && `That was ${nameOf(slip)}. `}Still to come:{' '}
                {missing.map(({ name, midi }) => name ?? nameOf(midi)).join(' and ')}.
              </span>
            )}
          </div>
        )}
        {!finished && ear.state === 'on' && (
          <EarStrip
            low={range.low}
            high={range.high}
            heard={ear.heard}
            asked={missing.map(({ midi }) => midi)}
          />
        )}
        <Keyboard
          low={range.low}
          high={range.high}
          names={prefs.value.keyNames}
          marked={down}
          missed={slip !== null && !finished ? slip : null}
          computerKeys={false}
        />
      </Dock>
      {finished && (
        <Outcome result={finished} auto={false} onNext={() => onDone(finished)}>
          {finished.wrong === 0
            ? `All ${moments.length} places right.`
            : `${moments.length} places, with ${plural(finished.wrong ?? 0, 'wrong key')} on the way.`}
          {apart.length > 0 &&
            ` In ${close} of ${apart.length} places for both hands they came down together.`}
          {finished.correct
            ? ' Next time it is played in time.'
            : ' It will come round again, and the app waits once more.'}
        </Outcome>
      )}
    </div>
  );
}

/** Both hands with the metronome. */
function InTime({ def, fresh, onDone, song, ways }: WayProps) {
  const target = clampTempo(tempoHere({ def, song }));
  const state = learner().get(def.id);
  const best = state?.level ?? 0;
  const [bpm, setBpm] = useState(() => nextTempo(best, target, state?.missesInARow ?? 0));
  const { passage, abc, outside, range, charsOf } = useBars({ def, song }, bpm);
  const { moments, timeline } = passage;
  const { play, stop } = usePlayback(passage, song);
  const [finished, setFinished] = useState<{
    judgement: HandsJudgement;
    result: DrillResult;
    bpm: number;
    byEar: boolean;
  } | null>(null);
  const startedAt = useRef(performance.now());
  const startButton = useRef<HTMLButtonElement>(null);
  const ear = useKeyEar();
  /** The run is over, and the last of it is still on its way through the microphone. */
  const [isReading, setIsReading] = useState(false);
  const isHere = useRef(true);
  useEffect(() => () => void (isHere.current = false), []);

  const onRunDone = async ({ played, judgement: one, timeline: at, origin }: RunOutcome) => {
    let events = played.flatMap(({ ms, source, midi }) =>
      midi === undefined || source === 'mic'
        ? []
        : [{ ms: ms - (one.offsets[source]?.offset ?? 0), midi }],
    );
    const hearing = ear.hearing();
    const byEar = events.length === 0 && hearing !== null;
    if (byEar) {
      setIsReading(true);
      events = await struckInRun(hearing, moments, at, origin);
      if (!isHere.current) return;
      setIsReading(false);
    }
    const judgement = judgeHands(moments, events, at.lengthMs);
    const { correct, grade, wrong, total } = gradeHands(judgement);
    const result: DrillResult = {
      correct,
      grade: grade === 3 && !atTarget(at.bpm, target) ? 2 : grade,
      ms: performance.now() - startedAt.current,
      source: byEar ? 'mic' : one.source,
      wrong,
      total,
      level: at.bpm,
    };
    setFinished({ judgement, result, bpm: at.bpm, byEar });
    feedbackSound(correct);
  };
  const run = useTimedRun({ accept: 'notes', onDone: (outcome) => void onRunDone(outcome) });
  const current = useCurrentOnset(run, timeline);
  useEffect(() => startButton.current?.focus({ preventScroll: true }), []);
  const active = run.phase === 'count' || run.phase === 'play';
  const isAt = active && current >= 0;
  const ladder = useMemo(() => tempoLadder(target), [target]);
  return (
    <div
      class="drill"
      data-testid="drill-hands-chunk"
      data-way="time"
      data-phase={run.phase}
      data-demo={run.demo ? 'yes' : 'no'}
      data-bpm={bpm}
      data-target={target}
      data-start={run.origin ? run.origin.perf.toFixed(1) : ''}
      data-origin-audio={run.origin ? run.origin.audio.toFixed(5) : ''}
    >
      <p class="prompt">
        {fresh ? 'New: ' : ''}
        Both hands in time. First, {countInWords()} of clicks to count you in.
      </p>
      {!finished && !active && !isReading && ways}
      {!finished && !active && !isReading && <Input ear={ear} moments={moments} />}
      <div class="hands-view">
        {!finished && (
          <Braid
            moments={moments}
            beats={timeline.beats}
            beatsPerBar={timeline.beatsPerBar}
            {...(isAt ? { current } : {})}
            label="Whose turn it is"
          />
        )}
        <Notation
          abc={abc}
          dim={outside}
          done={active && !run.demo ? charsOf(moments.slice(0, Math.max(0, current))) : []}
          current={isAt ? charsOf(moments.slice(current, current + 1)) : []}
          label={`${def.title}, at ${bpm} beats a minute`}
          follow
        />
      </div>
      {isReading && (
        <p class="pill" role="status" data-testid="reading-run">
          One moment: the last notes are still being heard.
        </p>
      )}
      {!finished && !isReading && (
        <>
          <TempoRow
            ladder={ladder}
            bpm={bpm}
            target={target}
            best={best}
            disabled={active}
            onPick={setBpm}
          />
          <Dock playing={active}>
            {run.phase === 'ready' ? (
              <div class="row">
                <button
                  type="button"
                  class="primary big"
                  ref={startButton}
                  onClick={() => void run.start(timeline)}
                  data-testid="start-run"
                >
                  Start
                </button>
                {HEAR.map(({ sides, label, id }) => (
                  <button
                    type="button"
                    onClick={() =>
                      void run.start(timeline, {
                        demo: true,
                        sound: (origin) => play(sides, origin),
                      })
                    }
                    data-testid={id}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : (
              <div class="row">
                <BeatLights
                  beatsPerBar={timeline.beatsPerBar}
                  beat={run.beat}
                  countIn={timeline.countInBeats}
                  phase={run.phase}
                />
                <RunStatus demo={run.demo} phase={run.phase} doing="Play" />
                <button
                  type="button"
                  class="quiet"
                  onClick={() => {
                    stop();
                    run.stop();
                  }}
                  data-testid="stop-run"
                >
                  Stop
                </button>
              </div>
            )}
            {ear.state === 'on' && (
              <EarStrip
                low={range.low}
                high={range.high}
                heard={ear.heard}
                asked={
                  isAt && !run.demo ? (moments[current]?.notes.map(({ midi }) => midi) ?? []) : []
                }
              />
            )}
            <Keyboard
              low={range.low}
              high={range.high}
              names={prefs.value.keyNames}
              computerKeys={false}
            />
          </Dock>
        </>
      )}
      {finished && (
        <>
          <HandsReport
            judgement={finished.judgement}
            byEar={finished.byEar}
            moments={moments}
            beats={timeline.beats}
            beatsPerBar={timeline.beatsPerBar}
          />
          <Outcome result={finished.result} auto={false} onNext={() => onDone(finished.result)}>
            {finished.result.correct
              ? atTarget(finished.bpm, target)
                ? `Both hands through at ${finished.bpm}, the speed the song is marked at.`
                : `Both hands through at ${finished.bpm}. The song is marked at ${target}, and the next step is ${nextTempo(finished.bpm, target)}.`
              : `Not yet at ${finished.bpm}. Each hand has to get through by itself. It will come round again; a slower speed, or letting the app wait, is no step back.`}
          </Outcome>
        </>
      )}
    </div>
  );
}
