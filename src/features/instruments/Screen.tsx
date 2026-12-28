// Any of the recorded instruments under the learner's own keys: the keyboard
// at the cable, the keys on the screen, or the letters of the computer. A
// note lasts for as long as its key is down, as on the instrument itself.

import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { href } from '../../app/router';
import { prefs } from '../../app/state';
import { noteName } from '../../engine/music/notes';
import { isSinger } from '../../engine/score/players';
import { Keyboard } from '../../ui/Keyboard';
import { PageTop } from '../../ui/PageTop';
import { saveChoice } from '../freestyle/desk';
import { Cable } from './Cable';
import { FAMILIES, PLAYABLE, type Playable, VOICES, wordFor } from './families';
import { HeldKey } from './HeldKey';
import { KeysTop, rangeFor, reachFor, useKeysShown } from './keys';
import { canGrow, useLive, useRecordings } from './live';

/** The instrument under the keys, for as long as the app is open. */
const chosen = signal<Playable>('piano');

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

export function InstrumentsScreen({ args }: { args: string[] }) {
  // An address can name the instrument: "instruments/cello".
  useLayoutEffect(() => {
    const named = PLAYABLE.find((name) => name === args[0]);
    if (named) chosen.value = named;
  }, [args[0]]);
  const name = chosen.value;
  const word = wordFor(name);

  const page = useRef<HTMLElement>(null);
  const shown = useKeysShown(page, name);
  const { held, delay, hands } = useLive({ box: page, plays: () => chosen.peek() });
  const { fetched, again } = useRecordings(name);
  useEffect(() => hands.letAllGo(), [name]);

  const grows = canGrow(name);
  const [bottom, top] = rangeFor(name);
  const [reachLow, reachHigh] = reachFor(name);

  return (
    <main class="page" ref={page} data-testid="instruments">
      <PageTop title="Instruments" label="Play" tone="gilt" />
      <p class="lede">
        Twenty-four instruments, five singers, a choir and the piano, all from recordings of real
        ones, under your own keys. Choose one and play it: on the keyboard at the cable, on the keys
        below, or on the letters of a computer (A S D F and on are the white keys, W E T Y U the
        black ones).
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
          ) : isSinger(name) ? (
            <>
              {VOICES[name]} This one sings from {noteName(bottom)} to {noteName(top)}, on an “ah”:
              every note is put together out of single waves of a real singer’s long ones, so that
              it can glide into the next. Up to an octave beyond, it sounds less like a voice the
              further out it lies. Further still nobody sings, and those keys are faint below.
            </>
          ) : (
            <>
              The {word} was recorded from {noteName(bottom)} to {noteName(top)}: that is what a
              real one {name === 'choir' ? 'sings' : 'plays'}. Up to an octave beyond, its nearest
              note is stretched, and sounds less like a {word} the further out it lies. Further
              still there is nothing to play, and those keys are faint below.
            </>
          )}{' '}
          {grows
            ? isSinger(name)
              ? 'A note lasts for as long as its key is down, or for as long as one breath does.'
              : 'A note lasts for as long as its key is down.'
            : 'A note fades by itself, as a struck or plucked string does.'}
        </p>
        <p class="small">
          {name !== 'piano' && 'An instrument is fetched when it is first needed. '}
          <a href={href('settings/sound')} data-testid="instruments-all">
            Fetch all of them at once
          </a>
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
            <button type="button" onClick={again} data-testid="instruments-again">
              Try again
            </button>
          </p>
        )}
      </section>

      <section class="card">
        <KeysTop shown={shown} hands={hands} />
        <Keyboard
          low={shown.from}
          high={shown.to}
          sound={false}
          hints={prefs.value.keyLetters}
          sounding={held}
          beyond={(midi) => midi < reachLow || midi > reachHigh}
          onSlide={grows ? hands.slide : undefined}
        />
        {grows && <HeldKey of={name} />}
        <p class="after-keys">
          <a
            class="button"
            href={href('freestyle')}
            onClick={() => saveChoice({ as: name })}
            data-testid="instruments-freestyle"
          >
            Play it into a song
          </a>
        </p>
      </section>

      <Cable delay={delay} />
    </main>
  );
}
