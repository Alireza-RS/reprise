// Finding the range in which a voice works with ease. The learner slides down
// and up and stays on the outer notes; what was held is what counts.

import { useRef, useState } from 'preact/hooks';
import { now, record, savePrefs } from '../../app/state';
import { noteName } from '../../engine/music/notes';
import { furthestHeld, heldPitches, NARROW, type VoiceRange } from '../../engine/voice/range';
import type { VoicePoint } from '../../engine/voice/line';
import { Dock } from '../../ui/Dock';
import { VoiceGraph } from './Graph';
import { useHearing } from './hearing';
import { MicGate, RangeStrip } from './parts';
import { Unhurt } from './Unhurt';
import { rangeWords } from './words';

type Step = 'easy' | 'down' | 'up' | 'done';

const ASKS: Record<Exclude<Step, 'done'>, { prompt: string; how: string }> = {
  easy: {
    prompt: 'Hum a note that comes by itself, and stay on it.',
    how: 'Any note, as you would hum to yourself. The dark line is your voice.',
  },
  down: {
    prompt: 'Now slide down, slowly, and stay on the lowest note that is still easy.',
    how: 'A second on it is enough. When only a creak is left you have gone past it.',
  },
  up: {
    prompt: 'And up: slide higher, and stay on the highest note that is still easy.',
    how: 'Let it get lighter as it rises. Stop where you would have to push.',
  },
};

/** Keeps a range as the learner's, and writes into the record that it was measured. */
export async function keepRange({ low, high }: VoiceRange): Promise<void> {
  await savePrefs({ voice: { low, high, measuredAt: now().getTime() } });
  await record('voice-range', { low, high });
}

function Finder(props: { onDone: (range: VoiceRange) => void }) {
  const [step, setStep] = useState<Step>('easy');
  const [easy, setEasy] = useState<number | null>(null);
  const [low, setLow] = useState<number | null>(null);
  const [high, setHigh] = useState<number | null>(null);
  const [isQuiet, setQuiet] = useState(true);
  const at = useRef({ step, low, high, looked: 0 });
  at.current = { ...at.current, step, low, high };

  const goOn = (next: Step) => {
    hearing.clear();
    setStep(next);
  };

  const hearing = useHearing((heard, t) => {
    const now_ = at.current;
    // Ten times a second is as often as anybody can read.
    if (now_.step === 'done' || t - now_.looked < 100) return;
    now_.looked = t;
    const { points } = heard;
    setQuiet(!points.length || t - points.at(-1)!.ms > 400);
    if (now_.step === 'easy') {
      const held = heldPitches(points, 900)[0];
      if (!held) return;
      const note = Math.round(held.midi);
      setEasy(note);
      setLow(note);
      setHigh(note);
      goOn('down');
      return;
    }
    const furthest = furthestHeld(points, now_.step);
    if (furthest === null) return;
    if (now_.step === 'down' && furthest < now_.low!) setLow(furthest);
    if (now_.step === 'up' && furthest > now_.high!) setHigh(furthest);
  });

  if (step === 'done') {
    const range = { low: low!, high: high! };
    const isNarrow = range.high - range.low < NARROW;
    return (
      <div class="drill" data-testid="range-done" data-low={range.low} data-high={range.high}>
        <p class="prompt">
          Your easy range: <strong data-testid="range-words">{rangeWords(range)}</strong>.
        </p>
        <RangeStrip range={range} />
        {isNarrow ? (
          <p class="note-box left" data-testid="range-narrow">
            That is narrow for a voice, so most likely the slides stopped early. Hardly any tune
            would fit. Try once more, and slide further before you stay.
          </p>
        ) : (
          <p class="small">
            Tunes are moved into it from now on, with a little air left at the top. It widens with
            practice, so measure again whenever you like.
          </p>
        )}
        <div class="row">
          <button
            type="button"
            class={isNarrow ? '' : 'primary big'}
            onClick={() => void keepRange(range).then(() => props.onDone(range))}
            data-testid="range-keep"
          >
            Use this range
          </button>
          <button
            type="button"
            class={isNarrow ? 'primary big' : ''}
            onClick={() => {
              setEasy(null);
              setLow(null);
              setHigh(null);
              goOn('easy');
            }}
            data-testid="range-again"
          >
            Measure again
          </button>
        </div>
      </div>
    );
  }

  const { prompt, how } = ASKS[step];
  const found = step === 'down' ? low : step === 'up' ? high : null;
  const middle = easy ?? 55;
  const reach = Math.max(middle + 9, high ?? 0);
  const depth = Math.min(middle - 9, low ?? 99);
  return (
    <div class="drill" data-testid="range-finder" data-step={step} data-found={found ?? ''}>
      <p class="prompt" aria-live="polite">
        {prompt}
      </p>
      <p class="small">{how}</p>
      <VoiceGraph
        label="Your voice as a line: higher notes are further up."
        bands={
          found === null
            ? []
            : [
                {
                  midi: found,
                  label: `${step === 'down' ? 'lowest' : 'highest'} so far: ${noteName(found)}`,
                },
              ]
        }
        low={easy === null ? 43 : depth}
        high={easy === null ? 67 : reach}
        points={() => hearing.points as readonly VoicePoint[]}
        now={() => performance.now()}
        isRunning
      />
      <Dock playing>
        <p class="voice-say" data-testid="range-say">
          {isQuiet ? 'Listening…' : found === null ? 'Stay on it…' : 'I can hear you.'}
        </p>
        {step !== 'easy' && (
          <div class="row">
            <button
              type="button"
              class="primary big"
              onClick={() => goOn(step === 'down' ? 'up' : 'done')}
              data-testid="range-next"
            >
              {noteName(found!)} is my {step === 'down' ? 'lowest' : 'highest'}
            </button>
          </div>
        )}
      </Dock>
      <Unhurt />
    </div>
  );
}

/** The range finder, with the microphone switched on first. */
export function RangeFinder(props: { onDone: (range: VoiceRange) => void }) {
  return (
    <MicGate>
      <Finder {...props} />
    </MicGate>
  );
}
