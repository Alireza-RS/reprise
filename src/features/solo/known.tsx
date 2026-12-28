// What is known of a recording of the learner's, on whatever page it is needed,
// and what is said until that is there.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { knownOf, type Known, type Solo } from '../../engine/solo/solo';
import type { VoicePoint } from '../../engine/voice/line';
import { Lines } from '../../ui/farsi';
import { withHome } from './daramad';
import { closeSolo, lineOf } from './keep';
import { takeOf } from './takes';
import { listening, NOT_HERE, ONE_MOMENT } from './words';

export type Read = (Known & { home: number }) | 'missing' | null;

/** What is known of a solo, once its line is there: how far that has come, meanwhile. */
export function useKnown(id: string, solo: Solo | undefined): { known: Read; share: number } {
  const [line, setLine] = useState<readonly VoicePoint[] | 'missing' | null>(null);
  const [share, setShare] = useState(0);
  const file = [solo?.file ?? solo?.line, solo?.placed?.span].join();
  useEffect(() => {
    if (!solo) return;
    let isHere = true;
    lineOf(id, solo, (far) => isHere && setShare(far))
      .then((found) => isHere && setLine(found ?? 'missing'))
      .catch(() => isHere && setLine('missing'));
    return () => {
      isHere = false;
      closeSolo();
    };
  }, [id, file]);
  const cuts = JSON.stringify([solo?.phrases, solo?.home]);
  const known = useMemo((): Read => {
    if (!solo || !line) return null;
    if (line === 'missing') return line;
    return takeOf(id, solo, knownOf(line, withHome(solo))).known;
  }, [line, cuts]);
  return { known, share };
}

export function Waiting({ known, share }: { known: Read; share: number }) {
  return known === 'missing' ? (
    <div class="note-box bad" data-testid="solo-missing">
      <Lines of={NOT_HERE} />
    </div>
  ) : (
    <div role="status">
      <Lines of={share > 0 ? listening(share) : ONE_MOMENT} />
    </div>
  );
}
