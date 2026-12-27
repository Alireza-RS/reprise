// The rungs of one singer beside the keys of a piano whose key is the home
// note. Everything in it can be touched, and sounds.

import { useState } from 'preact/hooks';
import { audio, audioReady, playNote } from '../../audio/engine';
import { besidePiano, centsFrom, type Rung } from '../../engine/solo/heights';
import { rem } from '../../ui/rem';
import { nameOf } from './Picture';
import { BETWEEN, onPiano } from './words';

/** A half step is so high, in rem, and this much is left over at both ends. */
const STEP = 1.45;
const SPARE = 0.9;
/** How long a rung sounds, and the pause before the key beside it, in seconds. */
const LONG = 1.3;
const PAUSE = 0.15;

export function Ladder(props: {
  rungs: readonly Rung[];
  home: number;
  /** How far everything is moved, in cents. */
  moved: number;
  /** Takes a rung for the home note. Without it the ladder is only looked at, and nothing is said of how long each is sung. */
  onHome?: (midi: number) => void;
}) {
  const { rungs, home, moved, onHome } = props;
  const [chosen, setChosen] = useState<number | null>(null);
  const all = rungs.map(({ midi }) => centsFrom(home, midi));
  const low = Math.min(0, ...all);
  const high = Math.max(0, ...all);
  const keys: number[] = [];
  for (let key = 100 * Math.floor(low / 100); key <= 100 * Math.ceil(high / 100); key += 100)
    keys.push(key);
  const [bottom, top] = [keys[0]!, keys.at(-1)!];
  const place = (cents: number) => rem(SPARE + ((top - cents) / 100) * STEP - STEP / 2);
  const most = Math.max(...rungs.map(({ share }) => share));

  /** Sounds some heights one after the other, in cents above the home note. */
  const hear = async (...heights: number[]) => {
    await audioReady();
    let when = audio().currentTime + 0.05;
    for (const cents of heights) {
      playNote(home + (cents + moved) / 100, { when, dur: LONG, voice: 'hum', gain: 0.3 });
      when += LONG + PAUSE;
    }
  };
  const rung = chosen === null ? null : rungs[chosen];
  const cents = rung ? centsFrom(home, rung.midi) : 0;
  const { key } = besidePiano(cents);
  return (
    <div class="ladder-box" data-testid="ladder">
      <div class="ladder" style={{ height: rem(2 * SPARE + ((top - bottom) / 100) * STEP) }}>
        <span class="ladder-head small muted">Piano</span>
        <span class="ladder-head small muted is-singer">Singer</span>
        {keys.map((one) => (
          <button
            type="button"
            class="ladder-key"
            style={{ top: place(one) }}
            aria-label={`The key of a piano ${one} cents from the home note: hear it`}
            onClick={() => void hear(one)}
          >
            {one < 0 ? `−${-one}` : one}
          </button>
        ))}
        {rungs.map(({ midi, share }, i) => {
          const at = centsFrom(home, midi);
          const isBetween = Math.abs(besidePiano(at).off) >= BETWEEN;
          return (
            <button
              type="button"
              class={`ladder-rung${isBetween ? ' between' : ''}${at === 0 ? ' home' : ''}`}
              aria-pressed={chosen === i}
              style={{ top: place(at), '--share': String(Math.round((100 * share) / most)) }}
              onClick={() => {
                setChosen(i);
                void hear(at);
              }}
              data-testid="rung"
              data-cents={at}
            >
              <span>{nameOf(home, midi)}</span>
            </button>
          );
        })}
      </div>
      {rung ? (
        <div class="ladder-says" data-testid="rung-says">
          <p>
            {onPiano(home, rung.midi)}
            {onHome &&
              ` ${Math.round(100 * rung.share)} percent of the time on held notes is spent on it.`}
          </p>
          <div class="row">
            <button type="button" onClick={() => void hear(cents, key)} data-testid="beside-key">
              Hear it, then the nearest key
            </button>
            {onHome && cents !== 0 && (
              <button
                type="button"
                onClick={() => {
                  onHome(rung.midi);
                  setChosen(null);
                }}
                data-testid="make-home"
              >
                This is the home note
              </button>
            )}
          </div>
        </div>
      ) : (
        <p class="small muted">
          Touch anything to hear it.
          {onHome && ' The longer a rung, the longer this singer stays on it.'} A gold one lies
          between two keys, where a piano has nothing.
        </p>
      )}
    </div>
  );
}
