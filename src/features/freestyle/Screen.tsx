// Freestyle: a song plays, and the learner plays their own part into it, over
// some of its bars or in a gap that is opened between two of them.

import { useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { useDocs } from '../../app/hooks';
import { uncover } from '../../app/scroll';
import { plural } from '../../app/format';
import { resumeOf, isOn, position, stop, useLights } from '../../app/player';
import { href } from '../../app/router';
import { inTracks, songs } from '../../app/state';
import { HITS, nameOf, type Door } from '../../content/places';
import { asFreestyle } from '../../engine/freestyle/takes';
import { PageTop } from '../../ui/PageTop';
import { PlayButton } from '../../ui/Sign';
import { NotHere } from '../songs/BeatPage';
import { allBeats } from '../songs/beats';
import { begin, change, deskOf, isPlayingOn, KIND, nameOn, type Desk } from './desk';
import { useInto, type Into } from './into';
import { Keys } from './Keys';
import { Strip } from './Strip';
import { Takes } from './Takes';
import { pageOf, ToFreestyle, wasAsked } from './way';
import { Where, WhoseTurn } from './Where';

/** Its address: what is played into, by its own page: "freestyle/song/x1". Without that: all that was kept. */
export function FreestyleScreen({ args: [kind = '', id = ''] }: { args: string[] }) {
  return kind ? <Named kind={kind} id={id} key={`${kind}/${id}`} /> : <Begin />;
}

function Named({ kind, id }: { kind: string; id: string }) {
  const into = useInto(kind, id);
  if (into) return <Opened into={into} />;
  if (into === null) return <NotHere what="This is not in your library any more." />;
  return (
    <main class="page" data-testid="loading">
      <PageTop title="…" label="Freestyle" above="freestyle" />
    </main>
  );
}

function Opened({ into }: { into: Into }) {
  const desk = useMemo(() => deskOf(into), [into]);
  const page = useRef<HTMLElement>(null);
  useLights();
  useLayoutEffect(() => {
    if (!wasAsked(into.home)) return;
    // What plays already goes on from where it is.
    begin(desk, isOn(into.name) ? position.peek() : undefined);
    // (A page that has just been opened is first shown from its top.)
    const timer = window.setTimeout(() => page.current && showKeys(page.current), 200);
    return () => window.clearTimeout(timer);
  }, [desk]);
  return (
    <main class="page freestyle" ref={page} data-testid="freestyle" data-home={into.home}>
      <PageTop title={into.title} label="Freestyle" above={into.home} />
      <section class="card">
        <Turn desk={desk} />
        <Strip desk={desk} />
        <Where desk={desk} />
      </section>
      <Keys desk={desk} page={page}>
        <Takes desk={desk} />
      </Keys>
    </main>
  );
}

/** Where the window has room for the bars and for the keys, both are seen from the beginning. */
function showKeys(page: HTMLElement): void {
  const root = page.getRootNode() as Document | ShadowRoot;
  const [bars, keys, bar] = ['.strip-box', '.keys', '.now-playing'].map((one) =>
    root.querySelector<HTMLElement>(one),
  );
  if (!bars || !keys || !bar) return;
  const long = keys.getBoundingClientRect().bottom - bars.getBoundingClientRect().top;
  if (long < bar.getBoundingClientRect().top) uncover(keys, bar);
}

/** Starts it and stops it, and says whose turn it is. */
function Turn({ desk }: { desk: Desk }) {
  const plays = isPlayingOn(desk);
  return (
    <div class="free-turn">
      <PlayButton
        isOn={plays}
        onGoOn={resumeOf(nameOn(desk))}
        says="Play"
        class="primary"
        onClick={() => {
          if (plays) return stop();
          // Whoever wants to play does not want to hear their last take.
          change(desk, () => void (desk.hearing.value = null));
          begin(desk);
        }}
        data-testid="free-play"
      />
      <strong class="free-whose" data-testid="whose-turn">
        {plays ? <WhoseTurn desk={desk} /> : 'Press Play, and play along'}
      </strong>
    </div>
  );
}

// ---- without a song ------------------------------------------------------------------------

const WAYS: readonly { path: Door; says: string }[] = [
  { path: 'songs', says: 'your own, and those that come with the app' },
  { path: 'hits', says: `${HITS} songs from the charts, played by a small band` },
  { path: 'add', says: 'from the free libraries' },
  { path: 'bring', says: 'from a sound file or a file of notes' },
];
/** So many of the songs that were added last are offered. */
const LAST = 6;

/** What can be played into at once, and what was kept so far. */
function Begin() {
  const docs = useDocs<unknown>(KIND);
  const kept = useMemo(() => {
    const all = new Map<string, { title: string; count: number }>();
    for (const { data } of docs ?? []) {
      const one = asFreestyle(data);
      if (one) all.set(one.into, { title: one.title, count: (all.get(one.into)?.count ?? 0) + 1 });
    }
    return [...all];
  }, [docs]);
  const own = [
    ...songs.value
      .filter(({ origin }) => origin === 'mine')
      .map(({ id, title, addedAt = 0 }) => ({ home: `song/${id}`, title, addedAt })),
    ...inTracks.value.map(({ id, song }) => ({
      home: `tracks/${id}`,
      title: song.title,
      addedAt: song.added,
    })),
  ]
    .sort((a, b) => b.addedAt - a.addedAt)
    .slice(0, LAST);
  return (
    <main class="page" data-testid="freestyle-begin">
      <PageTop />
      <p class="lede">
        A song plays, and you play your own part into it: over some of its bars while the rest steps
        back, or in a gap that you open between two of them. The keys that fit are marked.
      </p>
      <section class="card">
        <h2>Start at once</h2>
        <div class="row left" data-testid="freestyle-now">
          {[
            ...allBeats().map(({ beat }) => ({ home: `beat/${beat.id}`, title: beat.title })),
            ...own,
          ].map(({ home, title }) => (
            <ToFreestyle home={home} key={home}>
              {title}
            </ToFreestyle>
          ))}
        </div>
      </section>
      {kept.length > 0 && (
        <section class="card" data-testid="freestyle-kept">
          <h2>What you have kept</h2>
          <ul class="free-ways">
            {kept.map(([home, { title, count }]) => (
              <li key={home}>
                <a class="button" href={href(pageOf(home))}>
                  {title}
                </a>
                <span class="muted">{plural(count, 'take')}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section class="card">
        <h2>Into any other song</h2>
        <p class="muted">Open it and press Freestyle.</p>
        <ul class="free-ways">
          {WAYS.map(({ path, says }) => (
            <li key={path}>
              <a class="button" href={href(path)}>
                {nameOf(path)}
              </a>
              <span class="muted">{says}</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
