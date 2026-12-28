// An opening on its way to the learner's device, and what is said meanwhile.

import { useEffect, useRef, useState } from 'preact/hooks';
import type { Both } from '../../app/farsi';
import { Lines } from '../../ui/farsi';
import { NotTaken } from '../songs/soundfiles';
import { takeDaramad, type Daramad } from './daramad';
import { inMB, listening, NOT_SAVED } from './words';

/** Where on the page it was asked for: what is said of it stands there. */
type Place = 'begin' | 'list';

export interface Fetching {
  isBusy: boolean;
  /** Fetches one, if it is not here yet, and goes on with its page. */
  open: (one: Daramad, place: Place, then: (page: string) => void) => Promise<void>;
  /** What is on its way, and how far it has been listened to once it is here. */
  coming: { one: Daramad; place: Place; share: number | null } | null;
  /** Why it did not work. */
  said: { place: Place; what: string | Both } | null;
}

export function useFetching(): Fetching {
  const [coming, setComing] = useState<Fetching['coming']>(null);
  const [said, setSaid] = useState<Fetching['said']>(null);
  const isHere = useRef(true);
  useEffect(() => () => void (isHere.current = false), []);
  return {
    isBusy: coming !== null,
    coming,
    said,
    async open(one, place, then) {
      setSaid(null);
      setComing({ one, place, share: null });
      try {
        const page = await takeDaramad(
          one,
          (share) => isHere.current && setComing({ one, place, share }),
        );
        // (Whoever has left the page meanwhile finds it there the next time.)
        if (isHere.current) then(page);
      } catch (error) {
        setSaid({
          place,
          what: error instanceof NotTaken ? error.said : NOT_SAVED,
        });
      }
      setComing(null);
    },
  };
}

/** What is said while an opening is on its way, and then while its notes are worked out. */
export function OnItsWay({ one, share }: { one: Daramad; share: number | null }) {
  const [fa, en] = inMB(one.size);
  return (
    <div role="status" data-testid="daramad-coming">
      <Lines
        of={
          share === null
            ? [
                `درآمد ${one.name[0]} داره دانلود می‌شه (${fa})… چند ثانیه طول می‌کشه.`,
                `Downloading the daramad of ${one.name[1]} (${en})… This takes a few seconds.`,
              ]
            : [`دانلود شد. حالا ${listening(share)[0]}`, `Downloaded. ${listening(share)[1]}`]
        }
      />
    </div>
  );
}

export function DidNotWork({ said }: { said: string | Both }) {
  return (
    <div class="note-box bad" role="alert" data-testid="daramad-said">
      <Lines of={said} />
    </div>
  );
}

export function Coming({ of: { coming, said }, place }: { of: Fetching; place: Place }) {
  return (
    <>
      {coming?.place === place && <OnItsWay one={coming.one} share={coming.share} />}
      {said?.place === place && <DidNotWork said={said.what} />}
    </>
  );
}
