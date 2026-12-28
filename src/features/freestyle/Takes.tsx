// What was played into a song, round by round: to be heard in its bars or in
// the whole song, on any instrument, to be kept, and to be written down as
// notes.

import { useMemo, useState } from 'preact/hooks';
import { dayPhrase, plural, timePhrase } from '../../app/format';
import { useDocs } from '../../app/hooks';
import { resumeOf, stop } from '../../app/player';
import { go } from '../../app/router';
import { docsVersion, store } from '../../app/state';
import { partnersOf, songOf } from '../../engine/files/filesong';
import { keyAround } from '../../engine/freestyle/fitting';
import { placed, roundOf } from '../../engine/freestyle/plan';
import { asFreestyle, asHeard, type Freestyle } from '../../engine/freestyle/takes';
import { blocksOf, HIGH, reachOfSpots, WIDE } from '../../engine/player/piece';
import { penAtEnd } from '../../engine/score/pen';
import { pageFor } from '../../engine/transcribe/draft';
import { More } from '../../ui/More';
import { PlayButton } from '../../ui/Sign';
import { playableOf, type Playable } from '../instruments/families';
import { keepDraft, newDraftId } from '../songs/drafts';
import { begin, change, isPlayingOn, keep, KIND, nameOn, type Desk, type Take } from './desk';
import { ChooseInstrument } from './Keys';
import { placeCalled } from './words';

/** So many of those that are not kept are shown at first. */
const SOME = 3;

/** A take out of the record as the page has it. */
export const taken = (id: string, data: Freestyle): Take => ({
  ...data,
  id,
  as: playableOf(data.as),
  manner: data.manner ?? { growth: 'stays', within: 8, sways: false },
});

/** Its notes as a small picture of the bars in which they are. */
function Picture({ take }: { take: Take }) {
  const { path, lines } = useMemo(() => {
    const spots = take.notes.map(({ at, long, key }) => ({ at, dur: long, high: key }));
    const from = Math.floor(spots.reduce((least, { at }) => Math.min(least, at + 0.05), Infinity));
    const to = Math.ceil(spots.reduce((most, { at, dur }) => Math.max(most, at + dur - 0.05), 0));
    const bars = Math.max(1, to - from);
    return {
      path: blocksOf(spots, { from, to: from + bars }, reachOfSpots(spots)),
      lines: Array.from({ length: Math.min(bars, 64) - 1 }, (_, i) => {
        const at = (((i + 1) * WIDE) / bars).toFixed(1);
        return `M${at} 0V${HIGH}`;
      }).join(''),
    };
  }, [take]);
  return (
    <svg
      class="take-picture"
      viewBox={`0 0 ${WIDE} ${HIGH}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path class="take-lines" d={lines} />
      <path class="take-notes" d={path} />
    </svg>
  );
}

function One(props: { desk: Desk; take: Take; called: string; isKept: boolean }) {
  const { desk, take, called, isKept } = props;
  const hearing = desk.hearing.value;
  const isHeard = hearing?.take.id === take.id && isPlayingOn(desk);
  const [asks, setAsks] = useState(false);
  const base = desk.base.value;
  const [as, setAs] = useState<Playable>(take.as);
  const hear = (isWhole: boolean, by = as) => {
    desk.hearing.value = { take: { ...take, as: by }, isWhole };
    begin(desk);
  };
  const write = async () => {
    stop();
    const place = take.place && placed(take.place, base.bars.length);
    const plan = roundOf(base, place);
    const reading = asHeard(plan, take.notes, keyAround(base, desk.harmony.peek(), plan.legs));
    const isLine = reading.tune.length === reading.notes.length;
    const file = pageFor(reading, isLine ? 'tune' : 'hands', `Freestyle into ${take.title}`);
    const page = songOf(file, file.tune, isLine ? [] : partnersOf(file));
    const id = newDraftId();
    await keepDraft(id, penAtEnd(page), { source: 'Played along with a song' });
    go(`draft/${id}`);
  };
  return (
    <li class="take" data-testid="take" data-id={take.id}>
      <span class="take-said">
        <strong>{called}</strong>
        <span class="small muted">
          {plural(take.notes.length, 'note')}, {placeCalled(base, take.place)}
        </span>
      </span>
      <Picture take={take} />
      <span class="row left">
        <PlayButton
          isOn={isHeard}
          onGoOn={resumeOf(nameOn(desk))}
          class={isHeard ? '' : 'primary'}
          onClick={() => (isHeard ? stop() : hear(false))}
          data-testid="take-hear"
        />
        {take.place && !base.isRound && !isHeard && (
          <button type="button" onClick={() => hear(true)} data-testid="take-whole">
            In the whole song
          </button>
        )}
        <ChooseInstrument
          is={as}
          onIs={(next) => {
            setAs(next);
            if (isHeard) hear(hearing.isWhole, next);
          }}
          called={`Who plays ${called}`}
          testId="take-as"
        />
        {!isKept && (
          <button
            type="button"
            onClick={() => void keep(desk, { ...take, as })}
            data-testid="take-keep"
          >
            Keep it
          </button>
        )}
        <button type="button" class="quiet" onClick={() => void write()} data-testid="take-write">
          See it as notes
        </button>
        {isKept &&
          (asks ? (
            <button
              type="button"
              class="danger"
              onClick={() => {
                if (isHeard) stop();
                void store.deleteDoc(KIND, take.id).then(() => (docsVersion.value += 1));
              }}
              data-testid="take-remove-now"
            >
              Remove it for good
            </button>
          ) : (
            <button
              type="button"
              class="quiet"
              onClick={() => setAsks(true)}
              data-testid="take-remove"
            >
              Remove
            </button>
          ))}
      </span>
    </li>
  );
}

/** Those of today are counted, and those that are kept have the moment at which they were played. */
const calledOf = ({ number, made }: Take): string =>
  number ? `Take ${number}` : `${dayPhrase(made)}, ${timePhrase(made)}`;

export function Takes({ desk }: { desk: Desk }) {
  const { home } = desk.into.value;
  const docs = useDocs<unknown>(KIND);
  const kept = useMemo(
    () =>
      (docs ?? []).flatMap(({ id, data }) => {
        const one = asFreestyle(data);
        return one?.into === home ? [taken(id, one)] : [];
      }),
    [docs, home],
  );
  const loose = desk.takes.value;
  const [showsAll, setShowsAll] = useState(false);
  const shown = showsAll ? loose : loose.slice(0, SOME);
  const hearing = desk.hearing.value;
  return (
    <section class="card" data-testid="takes">
      <h2>What you played</h2>
      {hearing && (
        <p class="note-box" data-testid="hearing">
          You hear {hearing.isWhole ? 'the whole song with ' : ''}one of your takes.{' '}
          <button
            type="button"
            class="quiet"
            onClick={() => change(desk, () => void (desk.hearing.value = null))}
            data-testid="hearing-over"
          >
            Play again yourself
          </button>
        </p>
      )}
      {loose.length === 0 && kept.length === 0 && (
        <p class="muted" data-testid="no-takes">
          Whatever you play while the song runs is written down as notes, each round as a take of
          its own. Keep those you like. The song itself is never changed.
        </p>
      )}
      {loose.length > 0 && (
        <>
          <ol class="takes" data-testid="takes-loose">
            {shown.map((take) => (
              <One desk={desk} take={take} called={calledOf(take)} isKept={false} key={take.id} />
            ))}
          </ol>
          {loose.length > SOME && !showsAll && (
            <More onMore={() => setShowsAll(true)}>Show all {loose.length} takes</More>
          )}
          <p class="small muted">What you do not keep is gone when you close the app.</p>
        </>
      )}
      {kept.length > 0 && (
        <>
          <h3>Kept</h3>
          <ol class="takes" data-testid="takes-kept">
            {kept.map((take) => (
              <One desk={desk} take={take} called={calledOf(take)} isKept key={take.id} />
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
