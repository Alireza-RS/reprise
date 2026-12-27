import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { plural } from '../../app/format';
import { catalog, learner, prefs } from '../../app/state';
import { fetchDrums, hasDrums, hitDrum } from '../../audio/drums';
import { audio, feedbackSound, playSequence, type Sequence } from '../../audio/engine';
import { micState } from '../../audio/mic';
import { Outcome } from '../../drills/common';
import type { DrillProps, DrillResult } from '../../drills/types';
import { keysForSong } from '../../drills/WaitChunk';
import { chordVoicing, prettyChord, type Chord } from '../../engine/music/chords';
import { namesIn, noteName } from '../../engine/music/notes';
import { excerpt } from '../../engine/score/excerpt';
import { melodyRange, tempoOf } from '../../engine/score/score';
import { lookInside } from '../../engine/session/inside';
import { findingSkill } from '../../engine/skills/catalog';
import type { Song } from '../../engine/songs/library';
import { DRUMS, restingIn } from '../songs/player';
import { gradeWithChords, judgeChords, type ChordSpotResult } from '../../engine/time/chordplay';
import { isLoose, windowFor } from '../../engine/time/match';
import { atTarget, clampTempo, nextTempo, tempoLadder } from '../../engine/time/tempo';
import { judgeThrough, type Through } from '../../engine/time/through';
import { passageDrums, passageTimeline, type ChordSpot } from '../../engine/time/timeline';
import { midiChannel } from '../../midi/midi';
import { IslandMap } from '../../screens/skills/IslandMap';
import { mountainNow } from '../../screens/skills/now';
import { Dock } from '../../ui/Dock';
import { Keyboard } from '../../ui/Keyboard';
import { Notation } from '../../ui/Notation';
import { BeatLights, countInWords, RunReport, RunStatus, TempoRow } from './parts';
import { useCurrentOnset, useTimedRun, type RunOutcome } from './run';
import { ThroughWords } from './ThroughWords';

/** A few bars of a song played in time with the metronome. */
export function PlayTime(props: DrillProps) {
  const song = catalog.value.song(props.def.params.songId as string);
  if (!song) return <p>This song is no longer in your library.</p>;
  return <TimedPassage {...props} song={song} mode="part" />;
}

/** The same, with the left hand adding the chords. Read from the keyboard cable. */
export function ChordsChunk(props: DrillProps) {
  const song = catalog.value.song(props.def.params.songId as string);
  if (!song) return <p>This song is no longer in your library.</p>;
  return <TimedPassage {...props} song={song} mode="chords" />;
}

/** The whole song from its first note to its last. What counts is that it goes on. */
export function PlayThrough(props: DrillProps) {
  const song = catalog.value.song(props.def.params.songId as string);
  if (!song) return <p>This song is no longer in your library.</p>;
  return <TimedPassage {...props} song={song} mode="through" />;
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
  /** For the whole song: whether it was kept going. */
  through: Through | null;
  /** Whether that is the first time it has been. */
  isFirst: boolean;
}

const TEST_ID = {
  part: 'drill-play-time',
  chords: 'drill-chords-chunk',
  through: 'drill-play-through',
} as const;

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

/** The mountain of a song at the moment its flag goes up. */
function FlagGoesUp({ songId }: { songId: string }) {
  const island = mountainNow(songId);
  if (!island) return null;
  // The try that has just been made is not in the record yet.
  const fields = island.fields.map((field, i) =>
    i === island.fields.length - 1 ? { ...field, share: 1, state: 'known' as const } : field,
  );
  return (
    <div class="flag-goes-up" data-testid="flag-up">
      <IslandMap island={{ ...island, fields, isWon: true }} isPicture />
      <p>
        <strong>The flag on {island.title} is up.</strong> It stays there.
      </p>
    </div>
  );
}

function TimedPassage({
  def,
  fresh,
  onDone,
  song,
  mode,
}: DrillProps & { song: Song; mode: keyof typeof TEST_ID }) {
  const chords = mode === 'chords';
  const fromBar = def.params.fromBar as number;
  const toBar = def.params.toBar as number;
  const target = clampTempo(tempoOf(song.score, fromBar, toBar));
  const ladder = useMemo(() => tempoLadder(target), [target]);
  const state = learner().get(def.id);
  const best = state?.level ?? 0;
  const [bpm, setBpm] = useState(() => {
    // The first time through everything: at the tempo that has been reached in practice, in all of its parts.
    const { all } = catalog.value.path(song.id)!;
    const reached = Math.min(...all.map((step) => learner().get(step.time)?.level ?? 0));
    return mode === 'through' && !best && reached > 0
      ? reached
      : nextTempo(best, target, state?.missesInARow ?? 0);
  });
  const timeline = useMemo(
    () => passageTimeline(song.score, fromBar, toBar, bpm),
    [song, fromBar, toBar, bpm],
  );
  const cut = useMemo(
    () => excerpt(song.score, fromBar, toBar, { alone: true }),
    [song, fromBar, toBar],
  );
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
    const through =
      mode === 'through' ? judgeThrough(outcome.timeline, judgement, outcome.played, target) : null;
    if (through) {
      correct = through.isThrough;
      grade = through.grade;
      wrong = through.total - through.right;
    }
    // A pass below the marked speed is a step on the way, not the finished thing.
    if (correct && grade === 3 && !atTarget(outcome.timeline.bpm, target)) grade = 2;

    const written = new Map(song.score.melody.map((n) => [n.startChar, n]));
    const nameOf = namesIn(song.score.signature);
    const played = outcome.timeline.onsets.map((onset) => ({
      midi: onset.midi!,
      bar: onset.bar,
      skill: findingSkill(song, written.get(onset.startChar)!),
      name: onset.name!,
    }));
    const [firstWrong] = match.wrongPitch;
    const wrongNotes = new Map(
      match.wrongPitch.map((w) => [
        played[w.onset]!.skill,
        { expected: played[w.onset]!.name, got: nameOf(w.got) },
      ]),
    );
    const also: NonNullable<DrillResult['also']> = [...wrongNotes].map(([skill, names]) => ({
      skill,
      correct: false,
      ...names,
    }));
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
      ...lookInside(played, [
        ...match.wrongPitch.map((w) => ({ index: w.onset, got: w.got })),
        ...match.missed.map((index) => ({ index, got: null })),
      ]),
      seen: judgement.notes.map((note) => note.kind),
      ...(firstWrong ? wrongNotes.get(played[firstWrong.onset]!.skill)! : {}),
      ...(also.length > 0 ? { also } : {}),
    };
    const isFirst = !!through?.isThrough && !state?.knownAt;
    setFinished({ outcome, result, chordResults, bpm: outcome.timeline.bpm, through, isFirst });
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

  // A song that has drums is practised in time to them, where the learner wants that and they are not resting.
  const beaten = useMemo(
    () => passageDrums(song.score, fromBar, toBar, bpm),
    [song, fromBar, toBar, bpm],
  );
  const { drumsKeepTime } = prefs.value;
  const drumsWanted =
    beaten.length > 0 &&
    !restingIn(song.id).includes(DRUMS) &&
    (drumsKeepTime === 'always' || (drumsKeepTime === 'cable' && micState.value !== 'on'));
  useEffect(() => {
    if (drumsWanted) void fetchDrums().catch(() => undefined);
  }, [drumsWanted]);
  /** (Where their recordings could not be fetched, the click keeps the beat as before.) */
  const drumsNow = () => drumsWanted && hasDrums();
  const strokes = () =>
    beaten.map(({ ms, hit }) => ({
      at: ms / 1000,
      dur: 0.2,
      midi: [],
      play: (when: number, into: AudioNode) =>
        void hitDrum(audio(), hit, when, into, prefs.value.drumVolume),
    }));
  const begin = () =>
    void run.start(
      timeline,
      drumsNow()
        ? {
            clickThrough: false,
            sound: (origin) => {
              player.current = playSequence(strokes(), { startAt: origin });
            },
          }
        : {},
    );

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
    const withDrums = drumsNow();
    void run.start(timeline, {
      demo: true,
      ...(withDrums ? { clickThrough: false } : {}),
      sound: (origin) => {
        player.current = playSequence([...melody, ...under, ...(withDrums ? strokes() : [])], {
          startAt: origin,
          voice: song.instrument === 'guitar' ? 'pluck' : 'keys',
          onNote: (i) => {
            // (A stroke on a drum is no key.)
            if (i < melody.length + under.length)
              setDemoKeys(i < melody.length ? [melody[i]!.midi] : []);
          },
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
      data-testid={TEST_ID[mode]}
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
        {mode === 'through'
          ? `All of it, from the first note to the last, after ${countInWords()} of clicks.`
          : chords
            ? 'Play the tune in time and add each chord with the left hand, on the beat where it changes.'
            : drumsWanted
              ? `Play it in time with its drums. First, ${countInWords()} of clicks to count you in.`
              : prefs.value.clickThrough
                ? `Play it in time with the click. First, ${countInWords()} of clicks to count you in.`
                : `Play it in time. You hear ${countInWords()} of clicks, and then you keep the beat yourself.`}
      </p>
      {mode === 'through' && !finished && (
        <p class="small left" data-testid="through-how">
          Here one thing is judged strictly: that you go on. A wrong note is over as soon as it has
          sounded, and nobody goes back for it. If you lose your place, let the notes run by and
          come in again where you are sure. Seven of ten notes are enough.
        </p>
      )}
      {fresh && !finished && mode === 'part' && (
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
        <TempoRow
          ladder={ladder}
          bpm={bpm}
          target={target}
          best={best}
          disabled={active}
          onPick={setBpm}
        />
      )}
      {!finished && (
        <Dock playing={active}>
          {run.phase === 'ready' && (
            <div class="row">
              <button
                type="button"
                class="primary big"
                ref={startButton}
                onClick={begin}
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
              <RunStatus demo={run.demo} phase={run.phase} doing="Play" />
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
          {finished.isFirst && <FlagGoesUp songId={song.id} />}
          <RunReport timeline={finished.outcome.timeline} judgement={finished.outcome.judgement} />
          {chords && (
            <ChordReport spots={finished.outcome.timeline.chords} results={finished.chordResults} />
          )}
          <Outcome result={finished.result} auto={false} onNext={() => onDone(finished.result)}>
            {finished.through ? (
              <ThroughWords
                through={finished.through}
                bpm={finished.bpm}
                target={target}
                title={song.title}
              />
            ) : finished.result.correct ? (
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
