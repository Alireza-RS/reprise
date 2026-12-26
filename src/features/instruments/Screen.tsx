// Any of the recorded instruments under the learner's own keys: the keyboard
// at the cable, the keys on the screen, or the letters of the computer. A
// note lasts for as long as its key is down, as on the instrument itself.

import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { href } from '../../app/router';
import { prefs } from '../../app/state';
import { heardAfter, holdHz, playNote } from '../../audio/engine';
import { fetchInstrument, hasInstrument, isHeld, rangeOf, reachOf } from '../../audio/instruments';
import { fetchPiano, hasPiano } from '../../audio/piano';
import { isNatural, noteName } from '../../engine/music/notes';
import { midiToHz } from '../../engine/music/pitch';
import { lifts, notes, pedal } from '../../input/hub';
import { midiInputs, midiState, startMidi } from '../../midi/midi';
import { Keyboard } from '../../ui/Keyboard';
import { PageTop } from '../../ui/PageTop';
import { RangeInput } from '../../ui/RangeInput';
import { FAMILIES, PIANO_KEYS, PLAYABLE, type Playable, wordFor } from './families';
import { gainOf, growing, makeHands, type Growth } from './hands';

/** The instrument under the keys, for as long as the app is open. */
const chosen = signal<Playable>('piano');
/** What a held key does by itself where it can, and within how many seconds. */
const growth = signal<Growth>('stays');
const within = signal(8);

const GROWTHS: readonly [Growth, string][] = [
  ['stays', 'Stays as it is'],
  ['grows', 'Grows louder'],
  ['swells', 'Grows and fades'],
];

/** Between which keys it was recorded, and between which it sounds at all. */
const rangeFor = (name: Playable) => (name === 'piano' ? PIANO_KEYS : rangeOf(name));
const reachFor = (name: Playable) => (name === 'piano' ? PIANO_KEYS : reachOf(name));

const cAtOrBelow = (midi: number) => midi - (((midi % 12) + 12) % 12);

/** The key that is so many white keys above a white one, counting both. */
function whiteAbove(low: number, count: number): number {
  let midi = low;
  for (let seen = 1; seen < count;) {
    midi += 1;
    if (isNatural(midi)) seen += 1;
  }
  return midi;
}

/** The lowest and the highest C that the keys on the screen may begin at, so that all it sounds on can be reached and no more. */
function limitsOf(name: Playable, whites: number): [number, number] {
  const [from, to] = reachFor(name);
  const lowest = cAtOrBelow(from);
  let highest = lowest;
  while (whiteAbove(highest, whites) < to) highest += 12;
  return [lowest, highest];
}

/** Where the keys on the screen begin when an instrument is chosen: around the middle of what was recorded of it. */
function beginsAt(name: Playable, whites: number): number {
  const [from, to] = rangeFor(name);
  const [lowest, highest] = limitsOf(name, whites);
  const wanted = cAtOrBelow(Math.round((from + to) / 2 - (whites * 12) / 14 + 5));
  return Math.min(highest, Math.max(lowest, wanted));
}

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

type Fetched = 'there' | 'coming' | 'missing';

export function InstrumentsScreen({ args }: { args: string[] }) {
  // An address can name the instrument: "instruments/cello".
  useLayoutEffect(() => {
    const named = PLAYABLE.find((name) => name === args[0]);
    if (named) chosen.value = named;
  }, [args[0]]);
  const name = chosen.value;
  const word = wordFor(name);

  // As many white keys as there is room for: on a phone an octave, on a desk three.
  const page = useRef<HTMLElement>(null);
  const [whites, setWhites] = useState(15);
  useLayoutEffect(() => {
    const box = page.current;
    if (!box) return;
    const fit = () => {
      const em = parseFloat(getComputedStyle(box).fontSize) || 16;
      setWhites(Math.min(22, Math.max(8, Math.floor(box.clientWidth / (2.4 * em)))));
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(fit);
    watch.observe(box);
    return () => watch.disconnect();
  }, []);

  // Where the keys on the screen begin: for each instrument where it was left.
  const [lows, setLows] = useState<Partial<Record<Playable, number>>>({});
  const setLow = (low: number) => setLows({ ...lows, [name]: low });
  const [lowest, highest] = limitsOf(name, whites);
  const from = Math.min(highest, Math.max(lowest, lows[name] ?? beginsAt(name, whites)));
  const to = whiteAbove(from, whites);

  const [held, setHeld] = useState<readonly number[]>([]);
  const [delay, setDelay] = useState(0);
  const hands = useMemo(() => {
    const made = makeHands(
      (midi, velocity) => {
        const plays = chosen.peek();
        const gain = gainOf(velocity);
        const hz = midiToHz(midi);
        if (plays !== 'piano') {
          const [bottom, top] = reachOf(plays);
          // Beyond what it sounds on there is nothing to play.
          if (midi < bottom || midi > top) return null;
          const { begins, swell } = growing(growth.peek(), within.peek());
          const begun = holdHz(
            hz,
            plays,
            isHeld(plays) ? { gain: gain * begins, swell } : { gain },
          );
          if (begun) return begun;
          // Its recordings are not there yet: the piano plays until they are.
        }
        const struck = holdHz(hz, 'piano', { gain });
        if (!struck) playNote(midi, { dur: 0.5, gain });
        return struck;
      },
      () => {
        setHeld(made.keys());
        setDelay(heardAfter());
      },
    );
    return made;
  }, []);

  useEffect(() => {
    const stops = [
      notes.subscribe((e) => {
        if (e.source !== 'mic') hands.press(e.midi, e.velocity);
      }),
      lifts.subscribe((e) => hands.lift(e.midi)),
      pedal.subscribe((isDown) => hands.pedal(isDown)),
    ];
    // A key that comes up while another window has the keys is never heard of again.
    const view = page.current?.ownerDocument.defaultView ?? window;
    const quiet = () => hands.letAllGo();
    view.addEventListener('blur', quiet);
    return () => {
      for (const stop of stops) stop();
      view.removeEventListener('blur', quiet);
      hands.letAllGo();
    };
  }, []);

  // What became of fetching its recordings: known for one instrument and one attempt, and until then by whether they are there.
  const [tries, setTries] = useState(0);
  const [ended, setEnded] = useState<{ of: Playable; tries: number; as: Fetched } | null>(null);
  const isThere = name === 'piano' ? hasPiano() : hasInstrument(name);
  const fetched: Fetched =
    ended?.of === name && ended.tries === tries ? ended.as : isThere ? 'there' : 'coming';
  useEffect(() => {
    hands.letAllGo();
    let isHere = true;
    const end = (as: Fetched) => () => {
      if (isHere) setEnded({ of: name, tries, as });
    };
    (name === 'piano' ? fetchPiano() : fetchInstrument(name)).then(end('there'), end('missing'));
    return () => {
      isHere = false;
    };
  }, [name, tries]);

  const canGrow = name !== 'piano' && isHeld(name);
  const [bottom, top] = rangeFor(name);
  const [reachLow, reachHigh] = reachFor(name);

  return (
    <main class="page" ref={page} data-testid="instruments">
      <PageTop title="Instruments" label="Play" tone="gilt" />
      <p class="lede">
        Twenty-four instruments and the piano, each recorded note by note, under your own keys.
        Choose one and play it: on the keyboard at the cable, on the keys below, or on the letters
        of a computer (A S D F and on are the white keys, W E T Y U the black ones).
      </p>

      <section class="card" data-testid="instruments-choice" data-state={fetched}>
        {FAMILIES.map((family) => (
          <div class="family" key={family.name}>
            <span class="family-name">{family.name}</span>
            <span class="row">
              {family.of.map((one) => (
                <button
                  type="button"
                  key={one}
                  class={`chip${one === name ? ' on' : ''}`}
                  aria-pressed={one === name}
                  onClick={() => (chosen.value = one)}
                  data-testid={`instrument-${one}`}
                >
                  {capital(wordFor(one))}
                </button>
              ))}
            </span>
          </div>
        ))}
        <p data-testid="instruments-range">
          {name === 'piano' ? (
            <>The concert grand that the whole app plays on. All of its 88 keys are here.</>
          ) : (
            <>
              The {word} was recorded from {noteName(bottom)} to {noteName(top)}: that is what a
              real one plays. Up to an octave beyond, its nearest note is stretched, and sounds less
              like a {word} the further out it lies. Further still there is nothing to play, and
              those keys are faint below.
            </>
          )}{' '}
          {canGrow
            ? 'A note lasts for as long as its key is down.'
            : 'A note fades by itself, as a struck or plucked string does.'}
        </p>
        {fetched === 'coming' && (
          <p>
            <span class="pill" data-testid="instruments-coming">
              Fetching the recordings of the {word}. The piano plays until they are here.
            </span>
          </p>
        )}
        {fetched === 'missing' && (
          <p data-testid="instruments-missing">
            <span class="pill bad">The recordings of the {word} could not be fetched.</span>{' '}
            {name === 'piano' ? 'Plain tones play' : 'The piano plays'} instead until there is a
            connection.{' '}
            <button
              type="button"
              onClick={() => setTries(tries + 1)}
              data-testid="instruments-again"
            >
              Try again
            </button>
          </p>
        )}
      </section>

      <section class="card">
        <div class="row spread keys-top">
          <span data-testid="keys-shown">
            Keys {noteName(from)} to {noteName(to)}
          </span>
          <span class="row">
            <button
              type="button"
              class="chip"
              disabled={from <= lowest}
              onClick={() => setLow(from - 12)}
              data-testid="keys-lower"
            >
              Lower
            </button>
            <button
              type="button"
              class="chip"
              disabled={from >= highest}
              onClick={() => setLow(from + 12)}
              data-testid="keys-higher"
            >
              Higher
            </button>
            <button
              type="button"
              class="chip"
              onClick={() => hands.letAllGo()}
              data-testid="keys-quiet"
            >
              Silence
            </button>
          </span>
        </div>
        <Keyboard
          low={from}
          high={to}
          sound={false}
          hints={prefs.value.keyLetters}
          sounding={held}
          beyond={(midi) => midi < reachLow || midi > reachHigh}
          onSlide={canGrow ? hands.slide : undefined}
        />
        {canGrow && <HeldKey />}
      </section>

      <section class="card" data-testid="instruments-cable">
        <h2>Your own keyboard</h2>
        {midiState.value === 'on' ? (
          <p data-testid="instruments-heard">
            {midiInputs.value.length > 0 ? (
              <>
                Heard at the cable: <strong>{midiInputs.value.join(', ')}</strong>. Every key of it
                plays, whatever the screen shows.
              </>
            ) : (
              'No keyboard is plugged in at the moment. It is noticed when one comes.'
            )}
          </p>
        ) : (
          <p>
            <button type="button" onClick={() => void startMidi()} data-testid="instruments-look">
              Look for a keyboard
            </button>{' '}
            If none is found, the <a href={href('setup')}>set-up check</a> shows what the cable
            carries.
          </p>
        )}
        <p class="small">
          Turn the keyboard's own sound right down, or its own voice plays on top of this one. A
          pedal that holds notes works here too.
          {delay > 0 && (
            <span data-testid="instruments-delay">
              {' '}
              On this device a note is heard about {Math.round(delay * 1000)} thousandths of a
              second after its key goes down, as far as the browser can tell: the sound has to pass
              through the sound card. Loudspeakers or headphones on a wire are quicker than wireless
              ones.
            </span>
          )}
        </p>
        <p class="small muted">
          No singers and no mandolin: nobody has given away recordings of them without conditions.
        </p>
      </section>
    </main>
  );
}

/** What a key does for as long as it is held, on an instrument whose player can make a note grow. */
function HeldKey() {
  const seconds = within.value;
  return (
    <div class="held-key" data-testid="held-key">
      <div class="family">
        <span class="family-name">A held key</span>
        <span class="row">
          {GROWTHS.map(([one, name]) => (
            <button
              type="button"
              key={one}
              class={`chip${one === growth.value ? ' on' : ''}`}
              aria-pressed={one === growth.value}
              onClick={() => (growth.value = one)}
              data-testid={`held-${one}`}
            >
              {name}
            </button>
          ))}
        </span>
      </div>
      {growth.value !== 'stays' && (
        <label class="held-within">
          <span>within {seconds === 1 ? 'one second' : `${seconds} seconds`}</span>
          <RangeInput
            min={1}
            max={30}
            step={1}
            value={seconds}
            onInput={(event) => (within.value = Number((event.target as HTMLInputElement).value))}
            data-testid="held-within"
          />
        </label>
      )}
      <p class="small">
        On the keys above you can do it by hand: slide your finger up while it holds a key, and the
        note gets louder. Slide it down, and it gets softer.
      </p>
    </div>
  );
}
