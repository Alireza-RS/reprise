import { useLayoutEffect, useState } from 'preact/hooks';
import { micError, micMeter, micReading, micState, startMic, stopMic } from '../audio/mic';
import { HOST } from '../app/host';
import { href } from '../app/router';
import { prefs, record, savePrefs } from '../app/state';
import { noteName } from '../engine/music/notes';
import { notes } from '../input/hub';
import {
  midiInputs,
  midiLast,
  midiOtherChannels,
  midiState,
  midiTicks,
  startMidi,
} from '../midi/midi';
import { Keyboard } from '../ui/Keyboard';
import { Title } from '../ui/Title';

const SOURCE_NAME = {
  midi: 'the cable',
  mic: 'the microphone',
  screen: 'the on-screen keys',
  keys: 'the computer keyboard',
} as const;

const IN_OBSIDIAN = HOST === 'obsidian';

const MIC_TEXT: Record<string, string> = {
  off: 'Not switched on yet.',
  asking: IN_OBSIDIAN
    ? 'Waiting for the microphone. If the device asks, allow it for Obsidian.'
    : 'Waiting for you to allow the microphone in the browser prompt.',
  on: 'Listening.',
  denied: IN_OBSIDIAN
    ? 'This device does not let Obsidian use the microphone, or it has none. On Windows, look in Settings, Privacy & security, Microphone, and allow it for desktop apps. On a phone, look at the permissions of the Obsidian app. Then press the button again.'
    : 'The browser was told not to allow the microphone. Allow it for this site in the address bar, then press the button again.',
  unavailable: IN_OBSIDIAN
    ? 'This device offers Obsidian no microphone. Check that one is plugged in and switched on.'
    : 'This browser or device offers no microphone to web pages.',
  error: 'The microphone could not be started.',
};

const MIDI_TEXT: Record<string, string> = {
  off: 'Not switched on yet.',
  asking: IN_OBSIDIAN
    ? 'Looking for the cable.'
    : 'Waiting for you to allow MIDI devices in the browser prompt.',
  on: 'Allowed.',
  denied: IN_OBSIDIAN
    ? 'The cable could not be opened. Another music program may be holding it: close that program, then press the button again.'
    : 'The browser was told not to allow MIDI devices. Allow them for this site in the address bar, then press the button again.',
  unavailable: IN_OBSIDIAN
    ? 'Obsidian cannot read a keyboard cable on this device. It can on a computer. Here, use the on-screen keys or the microphone.'
    : 'This browser has no MIDI support. Chrome and Edge do; Safari does not.',
};

/** Three panels, each showing live proof that one way of playing reaches the app. */
export function SetupScreen() {
  const [heard, setHeard] = useState<{
    midi: number;
    source: keyof typeof SOURCE_NAME;
    cents?: number;
  } | null>(null);

  useLayoutEffect(
    () =>
      notes.subscribe((event) => {
        if (event.confirm) return;
        setHeard({
          midi: event.midi,
          source: event.source,
          ...(event.cents !== undefined ? { cents: event.cents } : {}),
        });
        if (event.source === 'mic' && !prefs.value.micOk) {
          void savePrefs({ micOk: true });
          void record('setup', { microphone: true });
        }
        if (event.source === 'midi') void record('setup', { cable: true });
      }),
    [],
  );

  const reading = micReading.value;
  const level = Math.min(1, micMeter.value * 6);

  return (
    <main class="page" data-testid="setup">
      <div class="topbar">
        <a class="back" href={href('')} aria-label="Back to the start">
          ←
        </a>
        <Title text="Set-up check" />
      </div>
      <p>
        Each panel shows live proof that the app can hear one way of playing. You need only one of
        them to work. The cable is the most dependable, the microphone works with any instrument,
        and the on-screen keys always work.
      </p>

      <section class="card" data-testid="panel-mic">
        <h2>Microphone</h2>
        <p>
          <span
            class={`pill ${micState.value === 'on' ? 'good' : micState.value === 'off' || micState.value === 'asking' ? '' : 'bad'}`}
            data-testid="mic-state"
          >
            {MIC_TEXT[micState.value]}
          </span>
        </p>
        {micState.value === 'error' && <p class="small muted">{micError.value}</p>}
        {micState.value === 'on' ? (
          <>
            <div
              class="meter"
              aria-label="Sound level"
              data-testid="mic-level"
              data-level={level.toFixed(3)}
            >
              <span style={{ width: `${level * 100}%` }} />
            </div>
            <p
              data-testid="mic-note"
              data-midi={reading?.midi ?? ''}
              data-cents={reading ? reading.cents.toFixed(1) : ''}
            >
              {reading ? (
                <>
                  Hearing <strong>{noteName(reading.midi)}</strong>,{' '}
                  {Math.abs(reading.cents) < 5
                    ? 'in tune'
                    : `${Math.abs(reading.cents).toFixed(0)} cents ${reading.cents > 0 ? 'sharp' : 'flat'}`}{' '}
                  <span class="muted">({reading.hz.toFixed(1)} Hz)</span>
                </>
              ) : (
                'Play or sing one steady note.'
              )}
            </p>
            <button type="button" onClick={() => stopMic()}>
              Switch the microphone off
            </button>
          </>
        ) : (
          <button
            type="button"
            class="primary"
            onClick={() => void startMic()}
            data-testid="mic-start"
          >
            Switch the microphone on
          </button>
        )}
        <details>
          <summary>If it mishears</summary>
          <p class="small">
            Put the device close to the instrument and keep the room quiet. On a keyboard, choose a
            piano-like voice that fades after each key: the app can then hear the same key struck
            twice. With an organ or strings voice, repeated notes run together and cannot be told
            apart. The microphone follows one note at a time, so it cannot check chords.
          </p>
        </details>
      </section>

      <section class="card" data-testid="panel-midi">
        <h2>Keyboard cable (MIDI)</h2>
        <p>
          <span
            class={`pill ${midiState.value === 'on' ? 'good' : midiState.value === 'off' || midiState.value === 'asking' ? '' : 'bad'}`}
            data-testid="midi-state"
          >
            {MIDI_TEXT[midiState.value]}
          </span>
        </p>
        {midiState.value === 'on' ? (
          <>
            <p data-testid="midi-inputs">
              {midiInputs.value.length > 0 ? (
                <>
                  Found: <strong>{midiInputs.value.join(', ')}</strong>
                </>
              ) : (
                'No MIDI device is plugged in. Plug the cable in; it is noticed without reloading.'
              )}
            </p>
            <p data-testid="midi-last">
              {midiLast.value
                ? `Last message: ${midiLast.value}`
                : 'No key has arrived yet. Press one on the keyboard.'}
            </p>
            <p class="small muted" data-testid="midi-extra">
              Timing signals seen: {midiTicks.value}. Notes on other channels (ignored):{' '}
              {midiOtherChannels.value}. Listening on channel {prefs.value.midiChannel}.
            </p>
          </>
        ) : (
          <button
            type="button"
            class="primary"
            onClick={() => void startMidi()}
            data-testid="midi-start"
          >
            Look for a keyboard
          </button>
        )}
        <details>
          <summary>If nothing arrives</summary>
          <ul class="small">
            <li>
              The keyboard sends out of its socket marked OUT. If no message appears, swap the
              cable's two round plugs: cables differ in how they are labelled.
            </li>
            <li>
              If the count of timing signals is climbing, the cable works and the keyboard is
              talking; press a key and check the channel named in the last message.
            </li>
            <li>
              Keyboards with an automatic backing band send it on other channels (drums are usually
              on channel 10). Only the channel above counts as your playing; change it in Settings
              if your keys arrive on another.
            </li>
            <li>Switch off any harmony or duet effect: it adds notes you did not play.</li>
            <li>Some keyboards send nothing while a built-in song is playing.</li>
            <li>
              On Windows a MIDI input can sometimes be used by only one program at a time. Close
              other music programs and {IN_OBSIDIAN ? 'press the button again' : 'reload this page'}
              .
            </li>
          </ul>
        </details>
      </section>

      <section class="card" data-testid="panel-keys">
        <h2>On-screen keys</h2>
        <p>Five keys, C to G. Tap them, or press A S D F G on a computer keyboard.</p>
        <Keyboard low={60} high={67} labels hints />
        <p
          data-testid="heard"
          data-midi={heard?.midi ?? ''}
          data-source={heard?.source ?? ''}
          role="status"
        >
          {heard ? (
            <>
              Heard <strong>{noteName(heard.midi)}</strong> from {SOURCE_NAME[heard.source]}
              {heard.cents !== undefined
                ? ` (${heard.cents >= 0 ? '+' : ''}${heard.cents.toFixed(0)} cents)`
                : ''}
              .
            </>
          ) : (
            'Nothing played yet.'
          )}
        </p>
      </section>
    </main>
  );
}
