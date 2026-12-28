// What to hear next: five songs at a time that somebody has not judged yet,
// how good such guesses have been, and old favourites that have gone quiet.
//
// Before the verdict a song only says what it has in common with songs that
// are known. What the app expects comes after it, so that it cannot lean on
// the ear.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { plural } from '../../app/format';
import { useDocs } from '../../app/hooks';
import { href } from '../../app/router';
import { now, prefs, putDoc, savePrefs, store } from '../../app/state';
import { emptyListening, type Final, type TrackVerdicts } from '../../engine/listen/verdicts';
import { tryOut } from '../../engine/next/model';
import type { PlayList } from '../../engine/next/plays';
import { singerOf, tally, type Count, type Tip } from '../../engine/next/tips';
import type { PackVinylTrack } from '../../engine/songs/library';
import type { SongYear } from '../../engine/taste/years';
import { Fold } from '../../ui/Fold';
import { PageTop } from '../../ui/PageTop';
import { hitsCalled } from '../charts/book';
import { Sign } from '../taste/Strip';
import {
  asking,
  forgetLost,
  lookForSongs,
  openQuestions,
  readSaid,
  said,
  stopAsking,
} from './asking';
import {
  knownFrom,
  PLAYS,
  putForward,
  songsToChooseFrom,
  subjectOf,
  TIP,
  verdictsFrom,
  type AllKnown,
  type Docs,
} from './known';
import { Quiet } from './Quiet';
import { byLine, expectedSays, trialSays, whySays } from './words';

const enc = encodeURIComponent;
/** The page on which a song is heard and judged. */
const listenPath = (tip: Tip): string =>
  `listen/${[tip.key, tip.title, singerOf(tip)].filter(Boolean).map(enc).join('/')}`;

function useAll(): Docs | null {
  const vinyl = useDocs<PackVinylTrack>('vinyl');
  const tracks = useDocs<TrackVerdicts>('verdict');
  const years = useDocs<SongYear>('year');
  const tips = useDocs<Tip>(TIP);
  const lists = useDocs<PlayList>(PLAYS);
  return useMemo(() => {
    if (!vinyl || !tracks || !years || !tips || !lists) return null;
    const of = <T,>(docs: readonly { data: T }[]) => docs.map(({ data }) => data);
    return {
      ...{ vinyl: of(vinyl), tracks: of(tracks), years: of(years) },
      tips: of(tips).sort((a, b) => b.round - a.round || a.place - b.place),
      lists: of(lists),
    };
  }, [vinyl, tracks, years, tips, lists]);
}

/** Somebody knows the song. It gets its verdict without being played. (It may have been heard before, and only noted.) */
async function judgeFromMemory(tip: Tip, final: Final): Promise<void> {
  const before = (await store.getDoc<TrackVerdicts>('verdict', tip.key)) ?? {
    key: tip.key,
    title: tip.title,
    artist: singerOf(tip),
    source: 'other' as const,
    listenings: [],
  };
  const said = { ...emptyListening(now().getTime()), final };
  await putDoc<TrackVerdicts>('verdict', tip.key, {
    ...before,
    listenings: [...before.listenings, said],
  });
}

/** Where a song leads on to, once it is known: its chords, where the app has them, and its notes. */
function LeadsOn({ tip }: { tip: Tip }) {
  const [hit, setHit] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    hitsCalled(`${tip.title} ${singerOf(tip)}`).then(
      ([first]) => live && setHit(first?.id ?? null),
      () => undefined,
    );
    return () => void (live = false);
  }, [tip.key]);
  return (
    <div class="row">
      {hit && (
        <a class="button" href={href(`chart/${hit}`)} data-testid="tip-chords">
          Play its chords
        </a>
      )}
      <a class="button" href={href(`add/${enc(tip.title)}`)} data-testid="tip-notes">
        Look for its notes
      </a>
    </div>
  );
}

function TipCard({ tip, isLiked }: { tip: Tip; isLiked: boolean | undefined }) {
  return (
    <li class="card" data-testid="tip" data-key={tip.key}>
      <h3>{tip.title}</h3>
      <p class="small muted">{byLine(tip)}</p>
      {isLiked === undefined ? (
        <>
          <p data-testid="tip-why">{whySays(tip)}</p>
          <div class="row">
            <a class="button primary" href={href(listenPath(tip))} data-testid="tip-listen">
              Listen and judge it
            </a>
          </div>
          <div class="row">
            <span class="small muted">You know it already?</span>
            <button type="button" class="quiet" onClick={() => void judgeFromMemory(tip, 'liked')}>
              I like it
            </button>
            <button
              type="button"
              class="quiet"
              onClick={() => void judgeFromMemory(tip, 'not_liked')}
            >
              Not for me
            </button>
            <button
              type="button"
              class="quiet"
              onClick={() => void putDoc<Tip>(TIP, tip.key, { ...tip, laterAt: now().getTime() })}
            >
              Not now
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            <Sign isLiked={isLiked} /> {isLiked ? 'You like it.' : 'Not for you.'}
          </p>
          <p class="small" data-testid="tip-expected">
            {expectedSays(tip, isLiked)}
          </p>
          {isLiked && <LeadsOn tip={tip} />}
        </>
      )}
    </li>
  );
}

/** What there is to go by, and the button that asks for more. */
function Look({ docs, known, onDone }: { docs: Docs; known: AllKnown; onDone: () => void }) {
  const state = asking.value;
  const subject = subjectOf(known, docs.tips);
  const { songs } = subject;
  const open = openQuestions(subject, said.value!);
  const lost = said.value!.origins.filter(
    ({ key, isFound }) => !isFound && songs.some((song) => song.key === key),
  ).length;
  const look = async () => {
    await lookForSongs(subject);
    if (asking.value.kind === 'idle') onDone();
  };
  if (state.kind === 'running')
    return (
      <div class="row" data-testid="asking">
        <progress max={state.of} value={state.done} aria-label="Questions answered" />
        <span>
          {state.done} of {state.of}
        </span>
        <button type="button" onClick={stopAsking}>
          Stop
        </button>
      </div>
    );
  const isNew = open.songs.length + open.writerIds.length > 0;
  return (
    <>
      {state.kind === 'stopped' && (
        <p class="note-box" role="alert">
          {state.why}
        </p>
      )}
      {isNew && (
        <>
          <div class="row">
            <button
              type="button"
              class={docs.tips.length === 0 ? 'primary' : ''}
              onClick={() => void look()}
              data-testid="look-for-songs"
            >
              {said.value!.origins.length === 0
                ? 'Look for songs'
                : said.value!.songs.length === 0
                  ? 'Go on looking'
                  : 'Look for more songs'}
            </button>
          </div>
          <p class="small muted">
            This asks Wikidata, a free catalogue that volunteers keep. It is sent{' '}
            {open.songs.length > 0
              ? `the titles of ${plural(open.songs.length, 'song')} you know, and then `
              : ''}
            the numbers under which it keeps the writers of songs you like. Your verdicts stay here.
            It takes a minute or two, and you can stop and go on later.
          </p>
        </>
      )}
      {!isNew && lost > 0 && (
        <p class="small muted">
          Wikidata did not know {plural(lost, 'song')} of the {songs.length} it was asked about.{' '}
          <button
            type="button"
            class="quiet"
            onClick={() => void forgetLost().then(() => lookForSongs(subjectOf(known, docs.tips)))}
          >
            Ask again
          </button>
        </p>
      )}
    </>
  );
}

function Five({ docs, known }: { docs: Docs; known: AllKnown }) {
  const [isNothing, setIsNothing] = useState(false);
  const verdicts = new Map(known.judged.map(({ key, isLiked }) => [key, isLiked]));
  const round = docs.tips[0]?.round;
  const five = docs.tips.filter((tip) => tip.round === round && !tip.laterAt);
  const earlier = docs.tips.filter((tip) => !five.includes(tip) && verdicts.has(tip.key));
  const isOpen = five.some((tip) => !verdicts.has(tip.key));
  const { isLessKnown, choice } = useMemo(() => {
    const isLessKnown = prefs.value.lessKnown;
    return { isLessKnown, choice: songsToChooseFrom(known, said.value!, docs.tips, isLessKnown) };
  }, [known, said.value, docs.tips, prefs.value.lessKnown]);
  const more = async () => {
    const count = await putForward(said.value!, prefs.value.lessKnown);
    setIsNothing(count === 0);
  };
  const liked = known.judged.filter((song) => song.isLiked).length;

  if (liked + known.played.length === 0)
    return (
      <section class="card" data-testid="nothing-to-go-by">
        <h2>Five songs to hear</h2>
        <p>
          The app looks for them among other songs by the people who wrote what you like. It does
          not know yet what that is. Judge a few songs in the{' '}
          <a href={href('listen')}>Listening lab</a>, open your private file under{' '}
          <a href={href('add')}>Add a song</a>, or give the app a list of what you play most, below.
        </p>
      </section>
    );

  return (
    <section class="stack" data-testid="five">
      <h2>Five songs to hear</h2>
      {five.length === 0 ? (
        <p>
          {known.judged.length > 0
            ? `You like ${liked} of the ${plural(known.judged.length, 'song')} you have judged. `
            : ''}
          The app can look up who wrote the songs you like and what else these people wrote, and put
          five of those songs in front of you.
        </p>
      ) : (
        <>
          <p>
            Four of them are the app’s best guesses. One is a question: the song of which it knows
            least what you will say. Which one that was, and what it expected, it tells you after
            your verdict.
          </p>
          <ol style={{ listStyle: 'none', padding: 0, margin: 0 }} class="stack">
            {five.map((tip) => (
              <TipCard key={tip.key} tip={tip} isLiked={verdicts.get(tip.key)} />
            ))}
          </ol>
        </>
      )}
      <Look docs={docs} known={known} onDone={() => five.length === 0 && void more()} />
      {choice.candidates.length > 0 && asking.value.kind !== 'running' && (
        <div class="row">
          <button
            type="button"
            class={isOpen ? '' : 'primary'}
            onClick={() => void more()}
            data-testid="five-more"
          >
            {five.length === 0 ? 'Five songs' : isOpen ? 'Five others' : 'Five more'}
          </button>
          <label>
            <input
              type="checkbox"
              checked={isLessKnown}
              onChange={(e) => void savePrefs({ lessKnown: e.currentTarget.checked })}
              data-testid="less-known"
            />
            Less known songs too
          </label>
          <span class="small muted" data-testid="to-choose-from">
            {plural(choice.candidates.length, 'song')} to choose from, each with a page in at least{' '}
            {choice.floor} Wikipedias.
          </span>
        </div>
      )}
      {isNothing && (
        <p class="note-box">
          There is nothing left that has something in common with songs you like. Judge a few more
          songs, and look again.
        </p>
      )}
      {earlier.length > 0 && (
        <Fold name="judged-tips">
          <summary>Earlier ones you have judged ({earlier.length})</summary>
          <ol style={{ listStyle: 'none', padding: 0, margin: 0 }} class="stack">
            {earlier.map((tip) => (
              <TipCard key={tip.key} tip={tip} isLiked={verdicts.get(tip.key)} />
            ))}
          </ol>
        </Fold>
      )}
    </section>
  );
}

/** How many of each are liked, as bars. Where there is nothing to count there is no bar. */
function Shares({ rows, testId }: { rows: [name: string, count: Count][]; testId?: string }) {
  return (
    <div class="shares named" data-testid={testId}>
      {rows
        .filter(([, { of }]) => of > 0)
        .map(([name, { liked, of }]) => (
          <div class="share">
            <span class="small">{name}</span>
            <span class="bar" aria-hidden="true">
              <i class="liked" style={{ width: `${(liked / of) * 100}%` }} />
            </span>
            <span class="small">
              {liked} of {of} liked
            </span>
          </div>
        ))}
    </div>
  );
}

/** How good such guesses are: tried on songs whose verdicts are known, and counted since. */
function HowGood({ docs, known }: { docs: Docs; known: AllKnown }) {
  const { trial, leftOut } = useMemo(() => {
    const told = verdictsFrom(known, said.value!, docs.tips);
    return { trial: tryOut(told), leftOut: known.judged.length - told.length };
  }, [known, said.value, docs.tips]);
  const { best, asked } = tally(docs.tips, known.judged);
  if (known.judged.length === 0) return null;
  return (
    <section class="card taste-part" data-testid="how-good">
      <h2>How good are the guesses?</h2>
      {trial ? (
        <>
          <Shares
            rows={[
              ['put forward', trial.put],
              ['all of them', trial.all],
            ]}
          />
          <p>
            {trialSays(trial, leftOut)} <a href={href('why/model')}>When to believe such a guess</a>
          </p>
        </>
      ) : (
        <p>
          That can be tried once there are ten songs you like and ten you do not. Until then, take
          them as other songs by the writers of songs you like.
        </p>
      )}
      {best.of + asked.of > 0 && (
        <>
          <h3>Since then</h3>
          <Shares
            testId="since-then"
            rows={[
              ['best guesses', best],
              ['questions', asked],
            ]}
          />
        </>
      )}
    </section>
  );
}

export function NextScreen() {
  const docs = useAll();
  useEffect(() => void readSaid(), []);
  const known = useMemo(() => (docs ? knownFrom(docs) : null), [docs]);
  if (!docs || !known || !said.value) return <main class="page" data-testid="loading" />;
  return (
    <main class="page airy" data-testid="recommend">
      <PageTop title="What to hear next" label="Listen" tone="rust" />
      <Five docs={docs} known={known} />
      <Quiet lists={docs.lists} judged={known.judged} tracks={docs.tracks} />
      <HowGood docs={docs} known={known} />
    </main>
  );
}
