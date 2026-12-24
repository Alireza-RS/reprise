// Measuring a song from a file, for somebody who has one.

import { useRef, useState } from 'preact/hooks';
import { now, putDoc, store } from '../../app/state';
import { emptyListening, type TrackVerdicts } from '../../engine/listen/verdicts';
import { measureFile } from './file';
import { HeardCard } from './heard';

/** A file longer than this, in seconds, holds more than one song, and numbers for all of them together say nothing. */
const LONGEST = 20 * 60;

export function FileCard(props: {
  info: TrackVerdicts;
  isJudged: boolean;
  onMeasured: (info: TrackVerdicts) => void;
}) {
  const { info } = props;
  const [share, setShare] = useState<number | null>(null);
  const [said, setSaid] = useState('');
  const [isDone, setIsDone] = useState(false);
  const last = info.listenings.at(-1);
  const picker = useRef<HTMLInputElement>(null);

  const measure = async (file: File) => {
    setSaid('');
    setIsDone(false);
    setShare(0);
    try {
      const { heard, seconds } = await measureFile(file, setShare);
      if (!heard) setSaid('There is no music in this file, or too little of it to measure.');
      else if (seconds > LONGEST)
        setSaid('This file is longer than twenty minutes. Give the app one song at a time.');
      else {
        const stored = (await store.getDoc<TrackVerdicts>('verdict', info.key)) ?? info;
        const kept = {
          ...stored,
          listenings: [...stored.listenings, { ...emptyListening(now().getTime()), heard }],
        };
        await putDoc<TrackVerdicts>('verdict', info.key, kept);
        props.onMeasured(kept);
        setIsDone(true);
      }
    } catch {
      setSaid(
        'This device cannot read the file as sound. MP3, M4A, OGG, FLAC and WAV usually work.',
      );
    }
    setShare(null);
  };

  return (
    <details class="card" data-testid="file-card">
      <summary>Or measure a sound file of this song</summary>
      <p class="small muted">
        If you have the song as a file, the app can measure it without a microphone, in a few
        seconds and more exactly. The file stays where it is, and only the numbers are kept.
      </p>
      {!props.isJudged && (
        <p class="small">
          Judge the song first, if you want your verdict to come before any numbers.
        </p>
      )}
      <button
        type="button"
        disabled={share !== null}
        onClick={() => picker.current?.click()}
        data-testid="choose-sound"
      >
        {share === null ? 'Choose a file' : `Measuring: ${Math.round(share * 100)}%`}
      </button>
      <input
        ref={picker}
        type="file"
        accept="audio/*"
        hidden
        data-testid="sound-file"
        onChange={(event) => {
          const input = event.currentTarget;
          const file = input.files?.[0];
          input.value = '';
          if (file) void measure(file);
        }}
      />
      {said && (
        <p class="note-box bad" data-testid="file-said" role="alert">
          {said}
        </p>
      )}
      {isDone && last?.heard && <HeardCard heard={last.heard} title="Measured from the file" />}
    </details>
  );
}
