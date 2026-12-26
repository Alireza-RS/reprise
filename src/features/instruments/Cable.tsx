// What there is to know about the learner's own keyboard at the cable, where it
// plays the app's instruments.

import type { ComponentChildren } from 'preact';
import { href } from '../../app/router';
import { midiInputs, midiState, startMidi } from '../../midi/midi';

export function Cable(props: {
  /** How long it takes from a key to its sound, in seconds. Nothing before the first one. */
  delay: number;
  children?: ComponentChildren;
}) {
  const { delay } = props;
  return (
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
        Turn the keyboard's own sound right down, or its own voice plays on top of this one. A pedal
        that holds notes works here too.
        {delay > 0 && (
          <span data-testid="instruments-delay">
            {' '}
            On this device a note is heard about {Math.round(delay * 1000)} thousandths of a second
            after its key goes down, as far as the browser can tell: the sound has to pass through
            the sound card. Loudspeakers or headphones on a wire are quicker than wireless ones.
          </span>
        )}
      </p>
      {props.children}
    </section>
  );
}
