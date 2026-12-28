// The page of the signs: every one of them with what it asks, by the lesson that
// says why, and a round of practice that takes them in turn.

import { useState } from 'preact/hooks';
import { href } from '../../app/router';
import { scrollToTop } from '../../app/scroll';
import { catalog, learner, now } from '../../app/state';
import { sessionCan } from '../../app/plan';
import { CHAPTERS } from '../../content/lessons';
import {
  ALL_SIGNS,
  isWaySign,
  lineWith,
  pageText,
  type Sign,
  type WaySign,
} from '../../content/signs';
import { DrillHost } from '../../drills/DrillHost';
import { keepResult } from '../../drills/keep';
import { Notation } from '../../ui/Notation';
import { PageTop } from '../../ui/PageTop';
import { roundOf } from './round';

// (From the list of all lessons: that is the one that the plugin carries packed.)
const GROUPS = CHAPTERS.find(({ id }) => id === 'signs')!.lessons.map((lesson) => ({
  lesson,
  signs: ALL_SIGNS.filter((sign) => sign.lesson === lesson.id),
}));

const pictureOf = (sign: Sign | WaySign) =>
  isWaySign(sign) ? pageText(sign.pages.at(-1)!) : lineWith(sign);

function Tile({ sign }: { sign: Sign | WaySign }) {
  const id = `signs.${sign.id}`;
  const model = learner();
  return (
    <a class="tile sign-tile" href={href(`practise/${id}`)} data-testid={`sign-${sign.id}`}>
      <Notation
        abc={pictureOf(sign)}
        label={sign.name}
        size={isWaySign(sign) ? 1.15 : 1.8}
        untold
      />
      <strong>{sign.name}</strong>
      <span class="small">{sign.asks}</span>
      <span class="small muted">
        {sign.book}
        {model.introduced(id) && (
          <span class={`pill${model.known(id) ? ' good' : ''}`}>
            {model.known(id) ? 'known' : 'on the way'}
          </span>
        )}
      </span>
    </a>
  );
}

function Round() {
  const [turns, setTurns] = useState(() =>
    roundOf({ learner: learner(), catalog: catalog.value, now: now(), can: sessionCan }),
  );
  const [at, setAt] = useState(0);
  const [right, setRight] = useState(0);
  const turn = turns[at];
  if (!turn)
    return (
      <div class="card" data-testid="round-over">
        <h2>
          {right} of {turns.length} right
        </h2>
        <p>What went wrong comes back sooner, here and in the sessions.</p>
        <div class="row">
          <button
            type="button"
            class="primary"
            onClick={() => {
              setTurns(
                roundOf({
                  learner: learner(),
                  catalog: catalog.value,
                  now: now(),
                  can: sessionCan,
                }),
              );
              setAt(0);
              setRight(0);
            }}
          >
            One more round
          </button>
          <a class="button" href={href('signs')}>
            All signs
          </a>
        </div>
      </div>
    );
  const def = catalog.value.get(turn.skill)!;
  return (
    <>
      <p class="small muted center" data-testid="round-place">
        {at + 1} of {turns.length}
      </p>
      <DrillHost
        key={at}
        def={def}
        fresh={turn.fresh}
        onShown={(result) => void keepResult(def, result, { practice: turn.practice })}
        onDone={(result) => {
          if (result.correct) setRight(right + 1);
          setAt(at + 1);
          scrollToTop();
        }}
      />
    </>
  );
}

export function SignsScreen({ args: [what] }: { args: string[] }) {
  return (
    <main class="page" data-testid={what === 'round' ? 'sign-round' : 'signs'}>
      <PageTop {...(what ? { above: 'signs' } : {})} />
      {what === 'round' ? (
        <Round />
      ) : (
        <>
          <p class="muted">
            Dots, curves, waves and small words stand around the notes and say how they are played.
            Each of them can be seen, heard and practised here. The sessions bring them in as well,
            first of all those in the song that you are learning.
          </p>
          <a class="button primary" href={href('signs/round')} data-testid="start-round">
            Practise the signs
          </a>
          {GROUPS.map(({ lesson, signs }) => (
            <section class="chapter" data-testid={`signs-${lesson.id}`}>
              <div class="section-title">
                <h2>{lesson.short}</h2>
                <a class="button" href={href(`why/${lesson.id}`)}>
                  Lesson
                </a>
              </div>
              <div class="sign-tiles">
                {signs.map((sign) => (
                  <Tile sign={sign} />
                ))}
              </div>
            </section>
          ))}
        </>
      )}
    </main>
  );
}
