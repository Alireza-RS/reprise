// Pieces shared by the timed drills: the beat lights, and the words that
// say what a run's timing showed.

import { href } from '../../app/router';
import { plural } from '../../app/format';
import { prefs } from '../../app/state';
import { nameOf } from '../../content/places';
import { calKind, type CalKind } from '../../engine/time/calibrate';
import type { RunJudgement, TimingNote } from '../../engine/time/match';
import { practiceTempo, tempoStep } from '../../engine/time/tempo';
import type { Timeline } from '../../engine/time/timeline';
import { TimingStrip, signedMs } from '../../ui/TimingStrip';
import type { RunPhase } from './run';

export const KIND_WORDS: Record<CalKind, string> = {
  touch: 'taps on the screen',
  keys: 'the computer keyboard',
  midi: 'the keyboard cable',
  mic: 'the microphone',
};

/** How long the count-in is, in words: "one bar", "2 bars". */
export function countInWords(): string {
  const { countInBars } = prefs.value;
  return countInBars === 1 ? 'one bar' : plural(countInBars, 'bar');
}

/** What the lights need to know of a passage. */
export const lightsOf = ({ beatsPerBar, countInBeats, clicksPerBeat }: Timeline) => ({
  beatsPerBar,
  countIn: countInBeats,
  clicksPerBeat,
});

/** The beat as lights, one per beat of the bar, with the count spoken in figures during the count-in. */
export function BeatLights(props: {
  beatsPerBar: number;
  /** Latest click sounded, counted from the first one of the count-in, or null. */
  beat: number | null;
  /** How many beats it is counted in for. */
  countIn: number;
  phase: RunPhase;
  /** More than one where a beat is counted in smaller parts: each has a small light of its own. */
  clicksPerBeat?: number;
}) {
  const { beatsPerBar, beat, countIn, phase, clicksPerBeat = 1 } = props;
  const inBar = beat === null ? -1 : beat % (beatsPerBar * clicksPerBeat);
  const counting = phase === 'count' && beat !== null && beat < countIn * clicksPerBeat;
  return (
    <div class="beat-lights" data-testid="beat-lights" data-beat={beat ?? ''} aria-hidden="true">
      {Array.from({ length: beatsPerBar * clicksPerBeat }, (_, i) => (
        <span
          class={`beat-light${i === inBar ? ' on' : ''}${i === 0 ? ' first' : ''}${i % clicksPerBeat ? ' between' : ''}`}
        >
          {counting && i === inBar && i % clicksPerBeat === 0 ? i / clicksPerBeat + 1 : ''}
        </span>
      ))}
    </div>
  );
}

/**
 * What a run is doing, in a word. The pill is as wide as the longest of its words, whatever
 * letters this machine has: the others stand in it unseen. So nothing beside it shifts when
 * the word changes.
 */
export function RunStatus(props: {
  demo: boolean;
  phase: RunPhase;
  doing: 'Play' | 'Tap' | 'Sing' | 'Speak' | 'Strum';
}) {
  const { demo, phase, doing } = props;
  return (
    <span class="pill steady" role="status" data-testid="run-status">
      {demo ? 'Listen' : phase === 'count' ? 'Count-in' : doing}
      {['Listen', 'Count-in', doing].map((word) => (
        <i aria-hidden="true" data-word={word} />
      ))}
    </span>
  );
}

const STEPS: Record<number, string> = { 1: 'One beat', 2: 'Two beats', 4: 'Four beats' };

/** The speed of a passage: the steps up to the marked one, and a little slower or faster than any of them. */
export function TempoRow(props: {
  ladder: readonly number[];
  bpm: number;
  target: number;
  /** The fastest it has been got through so far, or 0. */
  best: number;
  disabled: boolean;
  onPick: (bpm: number) => void;
}) {
  const { ladder, bpm, target, best, disabled, onPick } = props;
  const size = tempoStep(target);
  const by = (step: number, way: string, id: string) => (
    <button
      type="button"
      class="chip"
      disabled={disabled}
      aria-label={`${STEPS[size]} a minute ${way}`}
      onClick={() => onPick(practiceTempo(bpm + step, target))}
      data-testid={id}
    >
      {step < 0 ? '−' : '+'}
    </button>
  );
  return (
    <>
      <div class="tempo-row" role="group" aria-label="Tempo, in beats a minute">
        {ladder.map((step) => (
          <button
            type="button"
            class={`chip${step === bpm ? ' on' : ''}`}
            aria-pressed={step === bpm}
            disabled={disabled}
            onClick={() => onPick(step)}
            data-testid={`tempo-${step}`}
          >
            {step}
          </button>
        ))}
        {/* One piece: where the row is too narrow, all three go to the next line. */}
        <span class="tempo-row">
          {by(-size, 'slower', 'tempo-down')}
          <strong data-testid="tempo-now" aria-live="polite">
            {bpm}
          </strong>
          {by(size, 'faster', 'tempo-up')}
        </span>
      </div>
      <p class="small muted" data-testid="tempo-line">
        Beats a minute. The tune is marked at {target}
        {best > 0 ? `; your best so far is ${best}` : ''}.
      </p>
    </>
  );
}

function beatsWord(beats: number): string {
  if (Math.abs(beats - Math.round(beats)) < 0.01) return plural(Math.round(beats), 'beat');
  return `${beats} beats`;
}

/** One sentence for each thing the pattern of errors says. */
export function timingSentences(list: readonly TimingNote[]): string[] {
  return list.map((note) => {
    switch (note.kind) {
      case 'long-cut-short':
        return note.of > 1
          ? `After a long note you came in early (${note.count} of ${note.of} times). A note of ${beatsWord(note.beats)} lasts until the count has run through all of them: keep counting inside the note, then move.`
          : `You came in early after the long note. A note of ${beatsWord(note.beats)} lasts until the count has run through all of them: keep counting inside the note, then move.`;
      case 'tapped-in-rest':
        return `${plural(note.count, 'tap')} fell in a silence. A rest is counted exactly like a note; the only difference is that nothing sounds.`;
      case 'tapped-held-note':
        return `${plural(note.count, 'tap')} fell inside a note that was still sounding. A long or tied note is struck once and then held.`;
      case 'ahead':
        return `Taken together you were about ${Math.round(note.ms)} ms ahead of the click: rushing. Let the click arrive first.`;
      case 'behind':
        return `Taken together you were about ${Math.round(note.ms)} ms behind the click: dragging.`;
      case 'uneven':
        return `Your notes scattered about ${Math.round(note.spread)} ms either side of their own middle. Even matters more than fast: a slower tempo played evenly is the better run.`;
    }
  });
}

/** What the run was measured against, in a sentence. */
export function BasisLine(props: { judgement: RunJudgement }) {
  const { judgement } = props;
  const choice = judgement.offsets[judgement.source];
  if (!choice) return null;
  const kind = calKind(judgement.source);
  const measure = (
    <a href={href('time')} data-testid="measure-link">
      Measure it under “{nameOf('time')}”
    </a>
  );
  if (choice.stale) {
    return (
      <p class="small" data-testid="basis" data-basis="stale">
        Your notes sat about {Math.round(Math.abs(choice.offset))} ms{' '}
        {choice.offset < 0 ? 'before' : 'after'} the click, steadily, and that is far from what was
        last measured for {KIND_WORDS[kind]} on this device. Something in the path of the sound has
        probably changed (headphones, a different speaker). This run was marked on its evenness.{' '}
        {measure} again.
      </p>
    );
  }
  if (choice.basis === 'stored') {
    return (
      <p class="small muted" data-testid="basis" data-basis="stored">
        Marked against the click itself, after taking off the {Math.round(Math.abs(choice.offset))}{' '}
        ms by which {KIND_WORDS[kind]} usually {choice.offset < 0 ? 'run early' : 'arrive late'} on
        this device.
      </p>
    );
  }
  if (choice.basis === 'run') {
    return (
      <p class="small muted" data-testid="basis" data-basis="run">
        Nothing has been measured yet for {KIND_WORDS[kind]} on this device, so this run was marked
        on its evenness: the middle of your own notes was taken as the click. {measure} to be marked
        against the click itself.
      </p>
    );
  }
  return (
    <p class="small muted" data-testid="basis" data-basis="none">
      Too few notes landed near the beat to tell where their middle was.
    </p>
  );
}

/** A finished run in full: the strip, the numbers, and what they say. */
export function RunReport(props: { timeline: Timeline; judgement: RunJudgement }) {
  const { timeline, judgement } = props;
  const { match } = judgement;
  const sentences = timingSentences(judgement.notes);
  // Against a measured offset the middle of the run means something; against the run's own middle it is zero by construction.
  const againstTick = judgement.offsets[judgement.source]?.basis === 'stored';
  return (
    <div
      class="run-report"
      data-testid="run-report"
      data-source={judgement.source}
      data-basis={judgement.offsets[judgement.source]?.basis ?? ''}
      data-offset={judgement.offsets[judgement.source]?.offset.toFixed(1) ?? ''}
    >
      <TimingStrip timeline={timeline} match={match} />
      <p class="small muted">
        Each box is one written note with the click at its middle. A dot to the left was early, to
        the right late; an empty box was left out.
        {match.hits.length >= 3 && againstTick && match.medianError !== null && (
          <>
            {' '}
            Middle of the run: <strong>{signedMs(match.medianError)}</strong>.
          </>
        )}
        {match.spread !== null && (
          <>
            {' '}
            Your notes scattered about {Math.round(match.spread)} ms either side of their middle.
          </>
        )}
      </p>
      {sentences.length > 0 && (
        <ul class="left" data-testid="timing-notes">
          {sentences.map((s) => (
            <li>{s}</li>
          ))}
        </ul>
      )}
      <BasisLine judgement={judgement} />
    </div>
  );
}
