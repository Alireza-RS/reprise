// A phrase of an opening to be sung in the middle of a lesson, the same way as
// on the page of that phrase, and it counts there as well.

import { solos } from '../../app/state';
import { ResultShown } from '../../drills/common';
import type { Solo } from '../../engine/solo/solo';
import { Named } from '../../ui/farsi';
import type { Daramad } from './daramad';
import { useKnown, Waiting } from './known';
import { Fetched } from './Passage';
import { PhraseTry } from './PhraseTry';
import { bring, useTake } from './takes';
import { triesOn } from './tries';

/** `at`: a moment in the phrase, in seconds of the recording. (The learner may have cut it in another way.) */
export function SingHere({ of, at }: { of: Daramad; at: number }) {
  const { take } = useTake(of);
  const solo = take && solos.value.find(({ id }) => id === take.id)?.solo;
  if (take && solo) return <Phrase id={take.id} solo={solo} at={at} />;
  return (
    <>
      <button
        type="button"
        class="primary"
        onClick={() => void bring(of).catch(() => undefined)}
        data-testid="demo-play"
      >
        <Named of={['بیار که بخونیم', 'Fetch it, and let us sing']} />
      </button>
      <Fetched all={[of]} />
    </>
  );
}

function Phrase({ id, solo, at }: { id: string; solo: Solo; at: number }) {
  const { known, share } = useKnown(id, solo);
  const k = Math.max(
    0,
    solo.phrases.findLastIndex(([from]) => from <= at),
  );
  if (!known || known === 'missing') return <Waiting known={known} share={share} />;
  const { keep, move } = triesOn(id, solo, k);
  return (
    <ResultShown.Provider value={keep}>
      <PhraseTry
        key={solo.phrases[k]!.join()}
        id={id}
        solo={solo}
        known={known}
        k={k}
        onMove={move}
        onward={() => null}
      />
    </ResultShown.Provider>
  );
}
