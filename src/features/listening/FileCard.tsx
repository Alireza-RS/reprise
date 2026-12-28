// Measuring a song from a file, for somebody who has one.

import { useRef, useState } from 'preact/hooks';
import { plural } from '../../app/format';
import { now, putDoc, store } from '../../app/state';
import { emptyListening, type Heard, type TrackVerdicts } from '../../engine/listen/verdicts';
import { Fold } from '../../ui/Fold';
import { measureFile } from './file';
import { HeardCard } from './heard';

/** A file longer than this, in seconds, may hold more than one song, and numbers for all of them together say nothing. */
const LONG = 20 * 60;

export function FileCard(props: {
  info: TrackVerdicts;
  isJudged: boolean;
  onMeasured: (info: TrackVerdicts) => void;
}) {
  const { info } = props;
  const [share, setShare] = useState<number | null>(null);
  const [said, setSaid] = useState('');
  const [isDone, setIsDone] = useState(false);
  /** What was measured in a long file, until it is said that it holds one song. */
  const [long, setLong] = useState<{ heard: Heard; seconds: number } | null>(null);
  const last = info.listenings.at(-1);
  const picker = useRef<HTMLInputElement>(null);

  const keep = async (heard: Heard) => {
    const stored = (await store.getDoc<TrackVerdicts>('verdict', info.key)) ?? info;
    const kept = {
      ...stored,
      listenings: [...stored.listenings, { ...emptyListening(now().getTime()), heard }],
    };
    await putDoc<TrackVerdicts>('verdict', info.key, kept);
    props.onMeasured(kept);
    setLong(null);
    setIsDone(true);
  };

  const measure = async (file: File) => {
    setSaid('');
    setIsDone(false);
    setLong(null);
    setShare(0);
    try {
      const { heard, seconds } = await measureFile(file, setShare);
      if (!heard) setSaid('There is no music in this file, or too little of it to measure.');
      else if (seconds > LONG) setLong({ heard, seconds });
      else await keep(heard);
    } catch {
      setSaid(
        'This device cannot read the file as sound. MP3, M4A, OGG, FLAC and WAV usually work.',
      );
    }
    setShare(null);
  };

  return (
    <Fold name={`file-card/${info.key}`} class="card" data-testid="file-card">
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
      {long && (
        <div class="note-box" data-testid="file-long">
          <p>
            This file is {plural(Math.round(long.seconds / 60), 'minute')} long. Is all of it one
            song? Numbers for several songs together would say nothing about any of them.
          </p>
          <div class="row">
            <button type="button" onClick={() => void keep(long.heard)} data-testid="file-one">
              Yes, keep the numbers
            </button>
            <button type="button" onClick={() => setLong(null)} data-testid="file-several">
              No, there are several
            </button>
          </div>
        </div>
      )}
      {said && (
        <p class="note-box bad" data-testid="file-said" role="alert">
          {said}
        </p>
      )}
      {isDone && last?.heard && <HeardCard heard={last.heard} title="Measured from the file" />}
    </Fold>
  );
}
