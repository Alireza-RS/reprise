import { useRef, useState } from 'preact/hooks';
import { elsewhere, leaveOut, sessionCan } from '../app/plan';
import { href } from '../app/router';
import { canRun, catalog, learner, now, sittingIsLong, sittingMinutes } from '../app/state';
import { DrillHost } from '../drills/DrillHost';
import { keepResult } from '../drills/keep';
import { hasDrill } from '../drills/registry';
import type { DrillResult } from '../drills/types';
import { alikeText } from '../content/gaps';
import { heavyDay } from '../engine/session/planner';
import { diagnose } from '../engine/skills/diagnose';
import { patternBehind } from '../engine/skills/patterns';
import { AREA_LABEL, isHeard, isStrummed, isSung } from '../engine/skills/types';
import { isBuilt } from './registry';
import { backTo, PageTop, stepBack, type Tone } from '../ui/PageTop';

/** The last try, and what it says. */
interface Last {
  result: DrillResult;
  /** Right, and without a single slip on the way. */
  isClean: boolean;
  note: string | null;
  /** Whether it looks like something underneath is missing. */
  isGap: boolean;
}

/** One skill, practised on its own from anywhere in the app. */
export function PractiseScreen(props: { skillId: string }) {
  const def = catalog.value.get(props.skillId);
  const [round, setRound] = useState(0);
  const [last, setLast] = useState<Last | null>(null);
  /** The try being written into the log. */
  const kept = useRef<Promise<void>>(Promise.resolve());
  const [wasNew] = useState(() => !learner().introduced(props.skillId));
  const [heavy] = useState(
    () =>
      wasNew &&
      heavyDay({ learner: learner(), catalog: catalog.value, now: now(), can: sessionCan }),
  );
  // The page this kind of practice belongs to.
  const [above, tone] = ((): [string, Tone] => {
    if (def?.area === 'song') return [`song/${String(def.params.songId)}`, 'rust'];
    if (def?.area === 'rhythm') return ['time', 'slate'];
    if (def?.area === 'voice') return ['voice', 'sage'];
    if (def?.area === 'ear') return ['ear', 'slate'];
    if (def?.area === 'guitar') return ['guitar', 'rust'];
    return isBuilt('skills') ? ['skills', 'sage'] : ['', 'gilt'];
  })();

  if (!def || !hasDrill(def.drill)) {
    return (
      <main class="page" data-testid="missing-practice">
        <p>This practice does not exist in this build of the app.</p>
        <a class="button" {...backTo('')}>
          Home
        </a>
      </main>
    );
  }
  // What is sung or strummed asks for the microphone itself, at the moment it wants it.
  // (A drill for several keys at once offers the microphone and the keys on the screen by itself.)
  const blocked = !isSung(def) && !isStrummed(def) && def.needs !== 'several' && !canRun(def);

  const onDone = async (result: DrillResult) => {
    // Somebody who sings of their own accord can sing where they are, and who plays by ear can hear.
    const place = elsewhere(def);
    if (place) void leaveOut(place, false);
    // The note on a miss is written with the miss itself in view.
    await kept.current;
    const isClean = result.correct && !result.wrong;
    // Who fails at more than the skill asks for has no gap.
    const pattern = isClean || result.beyond ? null : patternBehind(def.id, learner(), now());
    const diagnosis =
      result.correct || result.beyond ? null : diagnose(def.id, learner(), catalog.value);
    // A round of an ear game has said what it came to, and its button has asked for another one.
    const isSaid = isHeard(def) && !pattern && diagnosis?.kind !== 'gap';
    if (isSaid && !(result.correct && sittingIsLong())) return setRound(round + 1);
    setLast({
      result,
      isClean,
      note: pattern ? alikeText(pattern) : (diagnosis?.message ?? null),
      isGap: !!pattern || diagnosis?.kind === 'gap',
    });
  };

  const look = (
    <a
      class={`button${last?.isGap ? ' primary' : ''}`}
      href={href(`look/${def.id}`)}
      data-testid="find-gap"
    >
      Find the gap
    </a>
  );

  return (
    <main class="page" data-testid="practise">
      <PageTop title="Practise" label={AREA_LABEL[def.area]} tone={tone} above={above} brief />
      {heavy && (
        <p class="note-box" data-testid="heavy-note">
          A lot is due today already. Starting something new adds to it. Carry on if you want to; it
          is your call.
        </p>
      )}
      {blocked && (
        <p class="note-box bad" data-testid="needs-input">
          {def.needs === 'mic'
            ? 'This one listens through the microphone. Switch it on in the Set-up check first.'
            : 'This one needs the keyboard cable: it is how the app reads the chords of your left hand.'}{' '}
          <a href={href('setup')}>Open the Set-up check</a>
        </p>
      )}
      {last ? (
        <div class="card" data-testid="practise-result">
          <h2>{last.result.correct ? 'Through' : 'Not yet'}</h2>
          {last.note && <p data-testid="diagnosis">{last.note}</p>}
          {last.result.correct && sittingIsLong() && (
            <p class="note-box" data-testid="stop-suggestion">
              About {Math.round(sittingMinutes())} minutes of practice in this sitting, ending on a
              right answer. This is a good place to stop.
            </p>
          )}
          <div class="row">
            {last.isGap && look}
            <button
              type="button"
              class={last.isGap ? '' : 'primary'}
              data-testid="again"
              onClick={() => {
                setLast(null);
                setRound(round + 1);
              }}
            >
              Again
            </button>
            {!last.isGap && !last.isClean && look}
            <a class="button" {...backTo(stepBack(above))} data-testid="practise-back">
              Back
            </a>
            <a class="button" href={href(`why/${def.why}`)}>
              Why it works
            </a>
          </div>
        </div>
      ) : (
        <DrillHost
          key={round}
          def={def}
          fresh={wasNew && round === 0}
          onShown={(r) => (kept.current = keepResult(def, r))}
          onDone={(r) => void onDone(r)}
        />
      )}
    </main>
  );
}
