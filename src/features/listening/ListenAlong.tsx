// The switch that lets the app listen along with a record, and what it needs
// for that: a microphone that hears the record well enough.

import { useEffect } from 'preact/hooks';
import { MIC_TEXT } from '../../app/micwords';
import { prefs, savePrefs } from '../../app/state';
import { micMeter, micState, startMic } from '../../audio/mic';

/** How loud it is in the room, as a bar. */
export function LevelBar() {
  const level = Math.min(1, micMeter.value * 6);
  return (
    <div
      class="meter"
      role="img"
      aria-label="How loudly the app hears it"
      data-testid="along-level"
    >
      <span style={{ width: `${level * 100}%` }} />
    </div>
  );
}

export const FAINT_WORDS =
  'The app hardly hears the record. Turn it up a little, or move this device closer to it.';

/** Whether the app may listen along, and whether it hears anything. */
export function ListenAlong() {
  const isWanted = prefs.value.listenAlong;
  const state = micState.value;
  // Where it has worked before, the device most likely lets it without asking again.
  useEffect(() => {
    if (isWanted && prefs.value.micOk) void startMic();
  }, []);
  const change = async (on: boolean) => {
    await savePrefs({ listenAlong: on });
    if (on && (await startMic())) await savePrefs({ micOk: true });
  };
  return (
    <div class="stack" data-testid="listen-along" data-mic={state}>
      <label class="set-switch">
        <input
          type="checkbox"
          role="switch"
          checked={isWanted}
          onChange={(e) => void change((e.target as HTMLInputElement).checked)}
          data-testid="along-switch"
        />
        Let the app listen along
      </label>
      <p class="small muted">
        Through the microphone it measures how fast and how busy the music is, how bright it sounds,
        how much its loudness swings, and which key it may be in. It shows you its numbers after
        your verdict, so that they do not lean on it.{' '}
        {prefs.value.keepClips
          ? 'As you have asked for in the settings, it keeps the first twenty seconds of the sound, on this device alone.'
          : 'It keeps the numbers and not the sound.'}{' '}
        Nothing is sent anywhere.
      </p>
      {isWanted &&
        (state === 'on' ? (
          <LevelBar />
        ) : (
          <div class="row">
            {state !== 'off' && <p class="note-box bad left">{MIC_TEXT[state]}</p>}
            <button
              type="button"
              disabled={state === 'asking'}
              onClick={() => void change(true)}
              data-testid="along-mic"
            >
              Switch the microphone on
            </button>
          </div>
        ))}
    </div>
  );
}
