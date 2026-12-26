// The recorded beats as the pages of the flow lab know them: the app's own
// and the learner's, which of them was chosen last, and what is said of one.

import { useDocs } from '../../app/hooks';
import { prefs, savePrefs } from '../../app/state';
import { beatUnder, type Flow } from '../../engine/flow/flow';
import { isGroove } from '../../engine/flow/grooves';
import {
  bpmOfLoop,
  isOwn,
  loopOfOwn,
  LOOPS,
  turned,
  type Loop,
  type OwnBeat,
} from '../../engine/flow/loops';
import { BEAT } from './fetched';

/** The one that is there when nothing has been chosen yet. */
const FIRST = 'skip-the-one';

/** A speed as it is said: to a tenth of a beat a minute, and without the tenth where there is none. */
export const saidSpeed = (bpm: number): string => String(Math.round(bpm * 10) / 10);

/** The learner's own beats as the record has them, newest first. Null while they are read. */
export function useOwnBeats(): { id: string; beat: OwnBeat }[] | null {
  const kept = useDocs<OwnBeat>(BEAT);
  return (
    kept &&
    [...kept]
      .sort((a, b) => b.data.added - a.data.added)
      .map((one) => ({ id: one.id, beat: one.data }))
  );
}

export interface Loops {
  /** Every recorded beat: the app's, then the learner's own. */
  all: readonly Loop[];
  /** One of them by its id. */
  called: (id: string | undefined) => Loop | undefined;
  /** The beat that plays under a flow: a recorded one, or a drum pattern. */
  under: (flow: Pick<Flow, 'beat' | 'bpm'>) => string;
  /** The recorded beat that was chosen last, or else the first. */
  chosen: Loop;
}

export function useLoops(): Loops {
  const own = useOwnBeats();
  const all = [...LOOPS, ...(own ?? []).map(({ id, beat }) => loopOfOwn(id, beat))];
  const called = (id: string | undefined) => all.find((one) => one.id === id);
  return {
    all,
    called,
    // While the record is read, a beat of the learner's own is taken to be there still.
    under: (flow) => beatUnder(flow, (id) => !!called(id) || (own === null && isOwn(id))),
    chosen: called(prefs.value.beat.over) ?? called(FIRST) ?? LOOPS[0]!,
  };
}

/** Remembers which recorded beat was chosen. */
export const chooseLoop = (id: string) =>
  void savePrefs({ beat: { ...prefs.value.beat, over: id } });

/** How fast something is counted once a beat plays under it: a recording has a speed of its own, and what is counted follows it to the hair. */
export const speedUnder = (loop: Loop | undefined, bpm: number): number =>
  loop ? turned(loop, bpm).bpm : bpm;

/** The buttons for the recorded beats. */
export function LoopChips(props: {
  id: string | null;
  loops: readonly Loop[];
  onPick: (loop: Loop) => void;
}) {
  const { id, loops, onPick } = props;
  return (
    <div class="tempo-row beat-styles" role="group" aria-label="Which recorded beat">
      {loops.map((one) => (
        <button
          type="button"
          class={`chip${one.id === id ? ' on' : ''}`}
          aria-pressed={one.id === id}
          onClick={() => onPick(one)}
          data-testid={`loop-${one.id}`}
        >
          {one.title}
        </button>
      ))}
    </div>
  );
}

/**
 * What a recorded beat is, and how it is played here. At another speed than
 * its own it is also higher or lower: the page says so, because that is heard.
 */
export function LoopSays({ loop, bpm }: { loop: Loop; bpm?: number }) {
  const own = bpmOfLoop(loop);
  const { rate, bpm: counted } = turned(loop, bpm ?? own);
  return (
    <p class="small loop-says" data-testid="loop-says" data-rate={rate.toFixed(4)}>
      {loop.about && `${loop.about} `}
      {rate === 1
        ? `${saidSpeed(counted)} beats a minute.`
        : `It was recorded at ${saidSpeed(own)} beats a minute. Here it plays at ${saidSpeed(counted)}: ${
            rate < 1 ? 'slower, and so lower' : 'faster, and so higher'
          }, as a record does on a turntable that runs at another speed. Nothing is stretched.`}
      {loop.unsure &&
        ' The app found no steady beat in it, so its bars may not lie where the music has them.'}
    </p>
  );
}

/** Whether a beat's id names a drum pattern, which has a picture of its strokes, and not a recording. */
export const isPattern = isGroove;
