import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { plural } from '../../app/format';
import { catalog, learner, prefs } from '../../app/state';
import { feedbackSound, playSequence, type Sequence } from '../../audio/engine';
import { Outcome } from '../../drills/common';
import type { DrillProps, DrillResult } from '../../drills/types';
import { keysForSong } from '../../drills/WaitChunk';
import { chordVoicing, prettyChord, type Chord } from '../../engine/music/chords';
import { noteName } from '../../engine/music/notes';
import { excerpt } from '../../engine/score/excerpt';
import { melodyRange } from '../../engine/score/score';
import type { Song } from '../../engine/songs/library';
import { gradeWithChords, judgeChords, type ChordSpotResult } from '../../engine/time/chordplay';
import { isLoose, windowFor } from '../../engine/time/match';
import { atTarget, clampTempo, nextTempo, tempoLadder } from '../../engine/time/tempo';
import { passageTimeline, type ChordSpot } from '../../engine/time/timeline';
import { midiChannel } from '../../midi/midi';
import { Dock } from '../../ui/Dock';
import { Keyboard } from '../../ui/Keyboard';
import { Notation } from '../../ui/Notation';
import { BeatLights, countInWords, RunReport } from './parts';
import { useCurrentOnset, useTimedRun, type RunOutcome } from './run';

/** A few bars of a song played in time with the metronome. */
export function PlayTime(props: DrillProps) {
  const song = catalog.value.song(props.def.params.songId as string);
  if (!song) return <p>This song is no longer in your library.</p>;
  return <TimedPassage {...props} song={song} chords={false} />;
}

/** The same, with the left hand adding the chords. Read from the keyboard cable. */
export function ChordsChunk(props: DrillProps) {
  const song = catalog.value.song(props.def.params.songId as string);
  if (!song) return <p>This song is no longer in your library.</p>;
  return <TimedPassage {...props} song={song} chords />;
}

/** The keys of a chord in close position, just under the tune's lowest note. */
export function leftHandShape(chord: Chord, split: number): number[] {
  let shape = chordVoicing(chord, split - 8);
  while (Math.max(...shape) >= split) shape = shape.map((k) => k - 12);
  return shape;
}

interface Finished {
  outcome: RunOutcome;
  result: DrillResult;
  chordResults: ChordSpotResult[];
  bpm: number;
}

const BY_WORDS: Record<NonNullable<ChordSpotResult['by']>, string> = {
  fingered: 'fingered',
  'single-finger': 'single finger',
  backing: "from the keyboard's backing",
};

function ChordReport(props: { spots: readonly ChordSpot[]; results: readonly ChordSpotResult[] }) {
  return (
    <ul class="left" data-testid="chord-report">
      {props.results.map((r) => {
        const spot = props.spots[r.spot]!;
        const name = prettyChord(spot.symbol);
        return (
          <li data-outcome={r.outcome} data-by={r.by ?? ''}>
            Bar {spot.bar}, {name}:{' '}
            {r.outcome === 'right'
              ? `right (${BY_WORDS[r.by ?? 'fingered']})`
              : r.outcome === 'wrong'
                ? `the app read ${r.got ? prettyChord(r.got) : 'something else'}`
                : 'left out'}
            {r.outcome !== 'missed' && r.error !== undefined && isLoose(Math.abs(r.error))
              ? `, ${Math.round(Math.abs(r.error))} ms ${r.error < 0 ? 'early' : 'late'}`
              : ''}
          </li>
        );
      })}
    </ul>
  );
}

function TimedPassage({
  def,
  fresh,
  onDone,
  song,
  chords,
}: DrillProps & { song: Song; chords: boolean }) {
  const fromBar = def.params.fromBar as number;
  const toBar = def.params.toBar as number;
  const target = clampTempo(song.score.tempoBpm);
  const ladder = useMemo(() => tempoLadder(target), [target]);
  const state = learner().get(def.id);
  const best = state?.level ?? 0;
  const [bpm, setBpm] = useState(() => nextTempo(best, target, state?.missesInARow ?? 0));
  const timeline = useMemo(
    () => passageTimeline(song.score, fromBar, toBar, bpm),
    [song, fromBar, toBar, bpm],
  );
  const cut = useMemo(() => excerpt(song.score, fromBar, toBar), [song, fromBar, toBar]);
  /** Everything below the tune's lowest note is taken to be the left hand. */
  const split = Math.round(melodyRange(song.score).low);
  const [finished, setFinished] = useState<Finished | null>(null);
  const [demoKeys, setDemoKeys] = useState<number[]>([]);
  const startedAt = useRef(performance.now());
  const player = useRef<Sequence | null>(null);
  const startButton = useRef<HTMLButtonElement>(null);

  const onRunDone = (outcome: RunOutcome) => {
    const { judgement } = outcome;
    const { match } = judgement;
    let { correct, grade } = judgement;
    let wrong = match.wrong;
    let total = match.total;
    let chordResults: ChordSpotResult[] = [];
    if (chords) {
      // The cable's usual lateness, as used for the melody, comes off the chord keys too.
      const late = judgement.offsets.midi?.offset ?? prefs.value.timing.midi?.offset ?? 0;
      chordResults = judgeChords(
        outcome.timeline.chords,
        outcome.keys.map((k) => ({ ...k, ms: k.ms - late })),
        {
          windowMs: windowFor(outcome.timeline.chords),
          beatMs: outcome.timeline.beatMs,
          playedChannel: midiChannel(),
          split,
        },
      );
      const both = gradeWithChords({ wrong: match.wrong, total: match.total }, chordResults);
      const loose = isLoose(match.spread);
      correct = both.correct && match.total > 0;
      grade = !correct ? 1 : both.grade === 3 && loose ? 2 : both.grade;
      wrong = both.wrong;
      total = both.total;
    }
    // A pass below the marked speed is a step on the way, not the finished thing.
    if (correct && grade === 3 && !atTarget(outcome.timeline.bpm, target)) grade = 2;

    const firstWrong = match.wrongPitch[0];
    const wrongNotes = new Map<number, number>();
    for (const w of match.wrongPitch) {
      const expected = outcome.timeline.onsets[w.onset]!.midi;
      if (expected !== null) wrongNotes.set(expected, w.got);
    }
    const guitar = song.instrument === 'guitar';
    const also: NonNullable<DrillResult['also']> = [...wrongNotes].map(([expected, got]) => {
      const written = song.score.melody.find((n) => Math.round(n.midi) === expected)!;
      return {
        skill: guitar ? `guitar.note.${expected}` : `keys.${written.clef}.${expected}`,
        correct: false,
        expected: noteName(expected),
        got: noteName(got),
      };
    });
    // A long note cut short says something about counting, apart from this passage.
    const model = learner();
    for (const note of judgement.notes) {
      const skill =
        note.kind === 'long-cut-short'
          ? note.beats >= 3
            ? 'rhythm.three-four'
            : 'rhythm.one-two'
          : note.kind === 'tapped-in-rest'
            ? 'rhythm.rest'
            : null;
      if (skill && model.introduced(skill) && !also.some((a) => a.skill === skill))
        also.push({ skill, correct: false });
    }

    const result: DrillResult = {
      correct,
      grade,
      ms: performance.now() - startedAt.current,
      source: judgement.source,
      wrong,
      total,
      level: outcome.timeline.bpm,
      ...(firstWrong
        ? {
            expected: noteName(outcome.timeline.onsets[firstWrong.onset]!.midi ?? 0),
            got: noteName(firstWrong.got),
          }
        : {}),
      ...(also.length > 0 ? { also } : {}),
    };
    setFinished({ outcome, result, chordResults, bpm: outcome.timeline.bpm });
    feedbackSound(correct);
  };

  const run = useTimedRun({ accept: 'notes', ignoreBelow: split, onDone: onRunDone });
  const tuneTotal = finished?.outcome.judgement.match.total ?? 0;
  const tuneRight = Math.max(0, tuneTotal - (finished?.outcome.judgement.match.wrong ?? 0));
  const chordsRight = finished?.chordResults.filter((c) => c.outcome === 'right').length ?? 0;
  const current = useCurrentOnset(run, timeline);
  useEffect(() => {
    startButton.current?.focus({ preventScroll: true });
    return () => player.current?.stop();
  }, []);

  const active = run.phase === 'count' || run.phase === 'play';
  const charOf = (startChar: number) => cut.charAt(startChar);
  const chars = (list: readonly number[]) =>
    list.map(charOf).filter((c): c is number => c !== null);
  const outside = song.score.notes
    .filter((n) => (n.bar < fromBar || n.bar > toBar) && charOf(n.startChar) !== null)
    .map((n) => n.startChar);
  const range = keysForSong(song.score);
  const shapes = useMemo(() => {
    const seen = new Map<string, { chord: Chord; keys: number[] }>();
    for (const spot of timeline.chords)
      if (!seen.has(spot.chord.symbol))
        seen.set(spot.chord.symbol, { chord: spot.chord, keys: leftHandShape(spot.chord, split) });
    return [...seen.values()];
  }, [timeline, split]);

  const hear = () => {
    const melody = timeline.onsets.map((o) => ({
      at: o.ms / 1000,
      dur: Math.max(0.12, ((o.beats * timeline.beatMs) / 1000) * 0.92),
      midi: o.midi ?? 60,
    }));
    const under = chords
      ? timeline.chords.map((spot, i) => ({
          at: spot.ms / 1000,
          dur: Math.max(
            0.3,
            ((timeline.chords[i + 1]?.ms ?? timeline.lengthMs) - spot.ms) / 1000 - 0.05,
          ),
          midi: leftHandShape(spot.chord, split),
        }))
      : [];
    void run.start(timeline, {
      demo: true,
      sound: (origin) => {
        player.current = playSequence([...melody, ...under], {
          startAt: origin,
          voice: song.instrument === 'guitar' ? 'pluck' : 'keys',
          onNote: (i) => setDemoKeys(i < melody.length ? [melody[i]!.midi] : []),
          onEnd: () => setDemoKeys([]),
        });
      },
    });
  };

  const next = nextTempo(Math.max(best, finished?.result.correct ? finished.bpm : 0), target);
  const label = `${def.title}, at ${bpm} beats a minute`;
  return (
    <div
      class="drill"
      data-testid={chords ? 'drill-chords-chunk' : 'drill-play-time'}
      data-phase={run.phase}
      data-demo={run.demo ? 'yes' : 'no'}
      data-bpm={bpm}
      data-target={target}
      data-split={split}
      data-start={run.origin ? run.origin.perf.toFixed(1) : ''}
      data-origin-audio={run.origin ? run.origin.audio.toFixed(5) : ''}
    >
      <p class="prompt">
        {fresh ? 'New: ' : ''}
        {chords
          ? 'Play the tune in time and add each chord with the left hand, on the beat where it changes.'
          : prefs.value.clickThrough
            ? `Play it in time with the click. First, ${countInWords()} of clicks to count you in.`
            : `Play it in time. You hear ${countInWords()} of clicks, and then you keep the beat yourself.`}
      </p>
      {fresh && !finished && !chords && (
        <p class="small left" data-testid="time-how">
          Until now the app waited for each note. Now the beat does not wait: every note has its own
          moment, and the aim is to land on it. Start slowly. A slow tempo played evenly is worth
          more than a fast one played raggedly, and the speed is raised a step at a time once the
          slow one is steady.
        </p>
      )}
      {chords && !finished && (
        <div class="small left" data-testid="chords-how">
          <p>
            The left hand plays below {noteName(split)}, the tune's lowest note. Any of these
            counts: the chord's own notes; the single-finger style of a Yamaha home keyboard (the
            key that names the chord, alone for a major chord, with a black key to its left for a
            minor one); or the keyboard's own backing, which follows the chord you give it.
          </p>
          <p>
            {shapes.map(({ chord, keys }, i) => (
              <span>
                {i > 0 ? ' · ' : ''}
                <strong>{prettyChord(chord.symbol)}</strong>:{' '}
                {keys.map((k) => noteName(k)).join(' ')}
              </span>
            ))}
          </p>
        </div>
      )}
      <div style={{ width: '100%' }}>
        <Notation
          abc={cut.abc}
          dim={chars(outside)}
          done={
            active && !run.demo
              ? chars(timeline.onsets.slice(0, Math.max(0, current)).map((o) => o.startChar))
              : []
          }
          current={
            active && current >= 0 && timeline.onsets[current]
              ? chars([timeline.onsets[current]!.startChar])
              : []
          }
          label={label}
          follow
        />
      </div>
      {!finished && (
        <div class="tempo-row" role="group" aria-label="Tempo, in beats a minute">
          {ladder.map((step) => (
            <button
              type="button"
              class={`chip${step === bpm ? ' on' : ''}`}
              aria-pressed={step === bpm}
              disabled={active}
              onClick={() => setBpm(step)}
              data-testid={`tempo-${step}`}
            >
              {step}
            </button>
          ))}
          <button
            type="button"
            class="chip"
            disabled={active}
            aria-label="Four beats a minute slower"
            onClick={() => setBpm(clampTempo(bpm - 4))}
            data-testid="tempo-down"
          >
            −
          </button>
          <strong data-testid="tempo-now" aria-live="polite">
            {bpm}
          </strong>
          <button
            type="button"
            class="chip"
            disabled={active}
            aria-label="Four beats a minute faster"
            onClick={() => setBpm(clampTempo(bpm + 4))}
            data-testid="tempo-up"
          >
            +
          </button>
        </div>
      )}
      {!finished && (
        <p class="small muted" data-testid="tempo-line">
          Beats a minute. The tune is marked at {target}
          {best > 0 ? `; your best so far is ${best}` : ''}.
        </p>
      )}
      {!finished && (
        <Dock playing={active}>
          {run.phase === 'ready' && (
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
              <button type="button" onClick={hear} data-testid="hear-run">
                Hear it
              </button>
            </div>
          )}
          {active && (
            <div class="row">
              <BeatLights
                beatsPerBar={timeline.beatsPerBar}
                beat={run.beat}
                countIn={timeline.countInBeats}
                phase={run.phase}
              />
              <span class="pill" role="status" data-testid="run-status">
                {run.demo ? 'Listen' : run.phase === 'count' ? 'Count-in' : 'Play'}
              </span>
              <button
                type="button"
                class="quiet"
                onClick={() => {
                  player.current?.stop();
                  setDemoKeys([]);
                  run.stop();
                }}
                data-testid="stop-run"
              >
                Stop
              </button>
            </div>
          )}
          {!chords && (
            <Keyboard
              low={range.low}
              high={range.high}
              hints={prefs.value.keyLetters}
              names={prefs.value.keyNames}
              marked={demoKeys}
              computerKeys={!run.demo}
            />
          )}
        </Dock>
      )}
      {finished && (
        <>
          <RunReport timeline={finished.outcome.timeline} judgement={finished.outcome.judgement} />
          {chords && (
            <ChordReport spots={finished.outcome.timeline.chords} results={finished.chordResults} />
          )}
          <Outcome result={finished.result} auto={false} onNext={() => onDone(finished.result)}>
            {finished.result.correct ? (
              atTarget(finished.bpm, target) ? (
                finished.result.wrong === 0 ? (
                  <>All of it in time at {finished.bpm}, the speed the tune is marked at.</>
                ) : (
                  <>
                    Through at {finished.bpm}, the marked speed, with{' '}
                    {plural(finished.result.wrong ?? 0, 'slip')}.
                  </>
                )
              ) : (
                <>
                  Through at {finished.bpm}
                  {finished.result.wrong ? ` with ${plural(finished.result.wrong, 'slip')}` : ''}.
                  The tune is marked at {target}; the next step is {next}.
                </>
              )
            ) : chords ? (
              <>
                At {finished.bpm}: {tuneRight} of {tuneTotal} notes of the tune in time, and{' '}
                {chordsRight} of {finished.chordResults.length} chords right. Each hand has to pass
                on its own. It will come round again.
              </>
            ) : (
              <>
                {tuneRight > 0
                  ? `${tuneRight} of ${tuneTotal} in time at ${finished.bpm}.`
                  : `Not in time yet at ${finished.bpm}.`}{' '}
                It will come round again.
              </>
            )}
          </Outcome>
        </>
      )}
    </div>
  );
}
