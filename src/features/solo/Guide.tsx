// A whole avaz with somebody beside you who says what is coming: the map runs
// along with the voice, and under it stands the note that belongs to this
// moment. Below are all of them, and each can be pressed, to hear it from there on.

import { useMemo } from 'preact/hooks';
import { clock, type Both } from '../../app/farsi';
import { passageOf } from '../../engine/solo/places';
import type { Span } from '../../engine/solo/phrases';
import { Lines } from '../../ui/farsi';
import { BreathRows, breathsOfTake } from './Breaths';
import type { Daramad } from './daramad';
import { Fetched, Listen, Missing, msFrom, NONE } from './Passage';
import { PhrasePicture } from './Picture';
import { useLatest, useSounding } from './sounding';
import { useTake } from './takes';

export interface Note {
  /** From which moment on it holds, in seconds of the recording. */
  at: number;
  says: Both;
}
export function Guide(props: {
  of: Daramad;
  notes: readonly Note[];
  /** Only so much of it: then its line is drawn as large as that of a phrase. */
  span?: Span;
}) {
  const { of, notes, span } = props;
  const { take } = useTake(of);
  const voice = useSounding();
  const breaths = useMemo(() => (take && !span ? breathsOfTake(take) : []), [take]);
  const phrase = useMemo(() => take && span && passageOf(take.known, span), [take]);
  const begin = span?.[0] ?? 0;
  const breath = useLatest(
    voice,
    useMemo(() => breaths.map((one) => one.span[0]), [breaths]),
  );
  const note = useLatest(
    voice,
    useMemo(() => notes.map(({ at }) => at), [notes]),
  );
  const hear = (from: number, isHeld = false) =>
    voice.play('it', of, (all) => span ?? [0, breathsOfTake(all).at(-1)!.span[1]], {
      from,
      isHeld,
    });
  return (
    <>
      {take && phrase && (
        <PhrasePicture
          phrase={phrase}
          rungs={take.known.rungs}
          home={take.known.home}
          mine={NONE}
          at={msFrom(voice, begin)}
          isRunning={voice.isRunning}
          isHalted={voice.isHalted}
          onHear={(ms, isHeld) => hear(begin + ms / 1000, isHeld)}
          isWhole
        />
      )}
      {take && !span && (
        <BreathRows
          take={take}
          breaths={breaths}
          now={breath}
          voice={voice}
          onHear={(k, from, isHeld) => hear(from ?? breaths[k]!.span[0], isHeld)}
        />
      )}
      <Listen of={voice} hear={() => hear(begin)} />
      {/* (Where the one that holds now stands in the list, there it may be out of sight.) */}
      {note >= 0 && (
        <div class="guide-now" data-testid="guide-now">
          <Lines of={notes[note]!.says} />
        </div>
      )}
      <Missing of={voice} />
      <Fetched all={[of]} />
      <ol class="guide" data-testid="guide">
        {notes.map(({ at, says }, k) => (
          <li key={at} class={k === note ? 'now' : ''}>
            <button type="button" onClick={() => hear(at)} data-testid={`note-${k + 1}`}>
              {clock(at - begin)}
            </button>
            <div>
              <Lines of={says} />
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
