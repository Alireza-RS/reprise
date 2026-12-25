// Listening to a recording of oneself, with the line the voice drew.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { dayPhrase } from '../../app/format';
import { docsVersion, store } from '../../app/state';
import { playRecording, type Playing } from '../../audio/engine';
import { noteName } from '../../engine/music/notes';
import { VoiceGraph, type Bar, type Mark } from './Graph';
import { allTakes, dropTake, lineOfTake, pairsOf, type Take, type TakeNotes } from './takes';
import { OUTCOME_WORDS } from './words';

/** Plays one recording at a time, and stops it when the page is left. */
export function useRecording() {
  const [playing, setPlaying] = useState<string | null>(null);
  const [isBroken, setBroken] = useState(false);
  const now = useRef<{ sound: Playing | null; turn: number }>({ sound: null, turn: 0 });
  const stop = () => {
    now.current.turn += 1;
    now.current.sound?.stop();
    now.current.sound = null;
    setPlaying(null);
  };
  useEffect(
    () => () => {
      now.current.turn += 1;
      now.current.sound?.stop();
    },
    [],
  );
  const play = async (name: string, load: () => Promise<Blob | null>) => {
    stop();
    const turn = now.current.turn;
    setBroken(false);
    setPlaying(name);
    try {
      const recording = await load();
      if (!recording) throw new Error('This recording is not here.');
      const sound = await playRecording(recording, () => {
        if (now.current.turn === turn) stop();
      });
      // Somebody who has pressed Stop meanwhile, or something else, does not want to hear it any more.
      if (now.current.turn !== turn) sound.stop();
      else now.current.sound = sound;
    } catch {
      if (now.current.turn !== turn) return;
      setBroken(true);
      setPlaying(null);
    }
  };
  return {
    /** The name of what is playing, or null. */
    playing,
    isBroken,
    play,
    stop,
    position: () => now.current.sound?.position() ?? null,
  };
}

const barsOf = ({ notes }: TakeNotes): Bar[] =>
  notes.map(([ms, lengthMs, midi, , name]) => ({ ms, lengthMs, midi, ...(name ? { name } : {}) }));

const marksOf = ({ notes }: TakeNotes): Mark[] =>
  notes.map(([, , midi, outcome, name]) => ({
    outcome,
    title: `${name ?? noteName(midi)}: ${OUTCOME_WORDS[outcome]}`,
  }));

const scoreOf = ({ notes }: Take) => `${notes.right} of ${notes.total}`;

const heights = (bars: readonly Bar[]) => bars.map((b) => b.midi);

/** The first and the latest recording of a passage: seen one at a time, and heard. */
export function ThenAndNow(props: { first: Take; latest: Take | null }) {
  const { first, latest } = props;
  const [isLatest, setLatest] = useState(!!latest);
  const [isSure, setSure] = useState(false);
  const recording = useRecording();
  const take = isLatest && latest ? latest : first;
  const { notes } = take;
  const bars = useMemo(() => barsOf(notes), [take.id]);
  const marks = useMemo(() => marksOf(notes), [take.id]);
  const line = useMemo(() => lineOfTake(notes), [take.id]);
  const load = async ({ id }: Take) => (await store.getBlob(id))?.blob ?? null;
  const pick = (which: boolean) => {
    recording.stop();
    setSure(false);
    setLatest(which);
  };
  const tab = (one: Take, which: boolean, name: string) => (
    <button
      type="button"
      class={`chip${which === (take === latest) ? ' on' : ''}`}
      aria-pressed={which === (take === latest)}
      onClick={() => pick(which)}
      data-testid={which ? 'take-latest' : 'take-first'}
    >
      {name}, {dayPhrase(one.at)}: {scoreOf(one)}
    </button>
  );
  return (
    <section class="take" data-testid="take" data-take={take.id}>
      <h3>
        {notes.title}, {notes.bars}
      </h3>
      {latest ? (
        <div class="row" role="group" aria-label="Which recording">
          {tab(first, false, 'The first')}
          {tab(latest, true, 'The latest')}
        </div>
      ) : (
        <p class="small muted">
          The first, {dayPhrase(first.at)}: {scoreOf(first)} notes on pitch, at {notes.bpm} beats a
          minute. Sing it again, and the latest one is kept beside it.
        </p>
      )}
      <VoiceGraph
        label={`${scoreOf(take)} notes on pitch, at ${notes.bpm} beats a minute.`}
        bars={bars}
        marks={marks}
        within={notes.within}
        low={Math.min(...heights(bars))}
        high={Math.max(...heights(bars))}
        points={() => line}
        now={() => {
          const at = recording.position();
          return at === null ? null : at - notes.lead;
        }}
        isRunning={recording.playing !== null}
      />
      <div class="row">
        <button
          type="button"
          onClick={() =>
            recording.playing ? recording.stop() : void recording.play(take.id, () => load(take))
          }
          data-testid="take-play"
          data-playing={recording.playing ? 'yes' : 'no'}
        >
          {recording.playing ? 'Stop' : 'Listen to it'}
        </button>
        {isSure ? (
          <>
            <button
              type="button"
              class="danger"
              onClick={() => {
                recording.stop();
                // Asked again for the other one, which is what is shown next.
                setSure(false);
                void dropTake(take.id);
              }}
              data-testid="take-remove-sure"
            >
              Delete this recording for good
            </button>
            <button type="button" onClick={() => setSure(false)}>
              Keep it
            </button>
          </>
        ) : (
          <button
            type="button"
            class="quiet"
            onClick={() => setSure(true)}
            data-testid="take-remove"
          >
            Delete it
          </button>
        )}
      </div>
      {recording.isBroken && (
        <p class="note-box bad" data-testid="take-broken">
          This recording could not be played on this device. Its line is still here.
        </p>
      )}
    </section>
  );
}

/** Every recording there is, a passage at a time, or null while they are being looked up. */
export function usePairs(): ReturnType<typeof pairsOf> | null {
  const [pairs, setPairs] = useState<ReturnType<typeof pairsOf> | null>(null);
  const version = docsVersion.value;
  useEffect(() => {
    let isHere = true;
    void allTakes().then((takes) => {
      if (isHere) setPairs(pairsOf(takes));
    });
    return () => {
      isHere = false;
    };
  }, [version]);
  return pairs;
}
