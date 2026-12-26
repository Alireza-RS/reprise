// The three ways to notes: they may be there already; a file holds a
// recording; or somebody plays, and the app listens.

import { useRef, useState } from 'preact/hooks';
import { go } from '../../app/router';
import { openRecording } from './take';

/** Everything a browser may be able to read. */
const SOUND_FILES = 'audio/*,video/mp4,.mp3,.m4a,.aac,.flac,.ogg,.opus,.wav,.aif,.aiff,.webm';

/**
 * How many of ten notes were right, on 90 recordings made with sampled instruments whose notes are known
 * (see TESTLOG.md).
 */
const RIGHT: readonly [string, number][] = [
  ['One voice, one flute, one string at a time', 9],
  ['A piano or a guitar with a tune on top', 9],
  ['A song with a full piano under it', 7],
  ['A band', 6],
];

function Wave() {
  return (
    <svg viewBox="0 0 48 32" aria-hidden="true">
      <path d="M4 16h2M10 10v12M16 5v22M22 11v10M28 3v26M34 9v14M40 13v6M44 16h1" />
    </svg>
  );
}

function Mic() {
  return (
    <svg viewBox="0 0 48 32" aria-hidden="true">
      <path d="M24 3a5 5 0 0 1 5 5v7a5 5 0 0 1-10 0V8a5 5 0 0 1 5-5ZM14 14v1a10 10 0 0 0 20 0v-1M24 25v4M18 29h12" />
    </svg>
  );
}

export function Start(props: { onListen: () => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const [words, setWords] = useState('');
  return (
    <>
      <p>
        A recording goes in, and a first draft of its notes comes out: the tune, the chords, the
        beat and the bars. It is a draft. You put right what the app got wrong, and then it is a
        song like all the others.
      </p>
      <form
        class="look-first"
        onSubmit={(event) => {
          event.preventDefault();
          go(words.trim() ? `add/${encodeURIComponent(words.trim())}` : 'add');
        }}
      >
        <label class="stacked">
          <span>First of all: which song is it? Its notes or its chords may be there already.</span>
          <input
            type="search"
            value={words}
            onInput={(event) => setWords(event.currentTarget.value)}
            data-testid="look-words"
          />
        </label>
        <button type="submit" data-testid="look-first">
          Look for it
        </button>
      </form>
      <div class="take-ways">
        <button
          type="button"
          class="take-way tone-rust"
          onClick={() => picker.current!.click()}
          data-testid="open-recording"
        >
          <Wave />
          <strong>Open a recording</strong>
          <span>MP3, FLAC, M4A, WAV and the like. You can also drop it on this page.</span>
        </button>
        <button
          type="button"
          class="take-way tone-slate"
          onClick={props.onListen}
          data-testid="listen-live"
        >
          <Mic />
          <strong>Play or sing it to me</strong>
          <span>The notes appear while you play, and put themselves right as it goes on.</span>
        </button>
        <input
          ref={picker}
          type="file"
          accept={SOUND_FILES}
          class="unseen"
          tabIndex={-1}
          aria-label="A recording"
          onChange={(event) => {
            const [file] = event.currentTarget.files ?? [];
            event.currentTarget.value = '';
            if (file) void openRecording(file);
          }}
          data-testid="recording-file"
        />
      </div>
      <section class="card" data-testid="what-to-expect">
        <h2>What to expect</h2>
        <p>So many of ten notes were right when this was tried on recordings of each kind:</p>
        <ul class="right-of-ten">
          {RIGHT.map(([what, right]) => (
            <li>
              <span>{what}</span>
              <span class="of-ten">
                <span class="ten" role="img" aria-label={`${right} of 10`}>
                  {Array.from({ length: 10 }, (_, i) => (
                    <i class={i < right ? 'is-right' : ''} />
                  ))}
                </span>
                <b aria-hidden="true">{right}</b>
              </span>
            </li>
          ))}
        </ul>
        <p class="small muted">
          Those were 90 recordings made with sampled instruments, played unevenly on purpose. Real
          ones have a room, a singer and an audience in them, and may go worse. A song may last six
          minutes or twenty; there is room for half an hour. The recording stays on this device, and
          it is forgotten when you close the app: only the notes are kept.
        </p>
      </section>
    </>
  );
}
