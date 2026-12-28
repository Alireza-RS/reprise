// A pattern of chords: put together or taken from a song, heard, taken apart
// into what each chord does, and looked for in every song there is.

import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { listed, plural } from '../../app/format';
import { go, href } from '../../app/router';
import type { Sequence } from '../../audio/engine';
import {
  chordIn,
  numeral,
  ownChords,
  plainNumeral,
  type Degree,
  type SpelledName,
} from '../../engine/music/degrees';
import type { Key, Mode } from '../../engine/music/scales';
import {
  begunElsewhere,
  degreeAt,
  lettersOf,
  placesOf,
  whatUsuallyComes,
} from '../../engine/songs/walks';
import { Fold } from '../../ui/Fold';
import { PageTop } from '../../ui/PageTop';
import { addressOf, LONGEST, patternIn, plainName, readAddress, type Asked } from './address';
import { Others } from './Others';
import { ChordName, NextRows, spoken } from './parts';
import { hearPattern } from './sound';
import { useCompared, type Compared } from './walks';
import { jobInWords, nameOf, nameOfKey, patternName, symbolOf, wayHomeInWords } from './words';

const names = (text: string): SpelledName[] =>
  text.split(' ').map((name) => ({
    letter: name[0] as SpelledName['letter'],
    alter: name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0,
  }));
/** The keys to choose from, by the names that need the fewest signs. */
const TONICS: Readonly<Record<Mode, readonly SpelledName[]>> = {
  major: names('C Db D Eb E F F# G Ab A Bb B'),
  minor: names('C C# D Eb E F F# G G# A Bb B'),
};

/** Chords from outside the key that songs use all the same. In minor, the fifth chord is nearly always major. */
const GUESTS: Readonly<Record<Mode, string>> = {
  major: 'bVII-iv-II-III-VI-bVI-bIII',
  minor: 'V-IV-I-bII',
};

const KNOWN: Readonly<Record<Mode, readonly { numerals: string; name: string }[]>> = {
  major: [
    { numerals: 'I-IV-V-I', name: 'Three chords for a whole key' },
    { numerals: 'ii-V-I', name: 'The way home in jazz and in old songs' },
    { numerals: 'I-vi-IV-V', name: 'The round of the 1950s' },
    { numerals: 'I-V-vi-IV', name: 'The round of newer pop songs' },
    { numerals: 'I-IV-I-V-IV-I', name: 'Twelve bars of blues' },
  ],
  minor: [
    { numerals: 'i-VII-VI-V', name: 'Four steps down' },
    { numerals: 'i-iv-V-i', name: 'Three chords for a whole key' },
    { numerals: 'i-VI-III-VII', name: 'The round of newer songs in minor' },
  ],
};

/** How many songs are listed before the learner asks for all. */
const FEW = 6;

export function PatternScreen({ args }: { args: string[] }) {
  const { key, pattern } = readAddress(args);
  const { mode } = key;
  /** What was asked for last. It is ahead of the page when somebody taps quicker than it can be drawn. */
  const asked = useRef<Asked>({ key, pattern });
  asked.current = { key, pattern };
  /** The chord that is looked at. The last one, until another is picked. */
  const [picked, setPicked] = useState<number | null>(null);
  const [sounding, setSounding] = useState<number | null>(null);
  const [isOn, setOn] = useState(false);
  const player = useRef<Sequence | null>(null);
  const compared = useCompared(mode);

  const stop = () => {
    player.current?.stop();
    player.current = null;
    setSounding(null);
    setOn(false);
  };
  const address = addressOf({ key, pattern });
  useLayoutEffect(
    // When another pattern comes, by a tap here or by the window's back button, what
    // sounds and what was picked belong to the one before. The page itself stays.
    () => () => {
      stop();
      setPicked(null);
    },
    [address],
  );
  const show = (next: Partial<Asked>) => {
    asked.current = { ...asked.current, ...next };
    go(addressOf(asked.current));
  };
  const add = (degree: Degree) =>
    show({ pattern: [...asked.current.pattern, degree].slice(0, LONGEST) });
  const canAdd = pattern.length < LONGEST ? add : null;
  const hear = () => {
    if (isOn) return stop();
    setOn(true);
    player.current = hearPattern(pattern, key, setSounding, stop);
  };

  const at = Math.min(picked ?? pattern.length - 1, pattern.length - 1);
  const looked = pattern[at];
  const guests = patternIn(GUESTS[mode], mode);
  return (
    <main class="page" data-testid="chords">
      <PageTop title="Chord patterns" label="Understand" tone="gilt" />
      <p class="muted">
        Move a song to another key, and all its chords get other letters. What they do stays the
        same. So a chord is counted here by the note of the key it stands on: a large number for a
        major chord, a small one for a minor chord.{' '}
        <a href={href('why/degree')} data-testid="to-degree-lesson">
          Why that works
        </a>
      </p>
      <section class="card">
        <div class="row spread">
          <h2>The pattern</h2>
          <KeyChoice
            chosen={key}
            onChoose={(next) => {
              // The numbers of a major key and those of a minor one stand for other chords.
              const { pattern: first } = readAddress([next.mode]);
              show({ key: next, ...(next.mode === mode ? {} : { pattern: first }) });
            }}
          />
        </div>
        <ol
          class="pattern"
          data-testid="pattern"
          data-pattern={pattern.map((degree) => plainNumeral(degree, mode)).join('-')}
          aria-label="The chords of the pattern"
        >
          {pattern.map((degree, i) => (
            <li>
              <button
                type="button"
                class={`chord ${i === at ? 'picked' : ''} ${i === sounding ? 'sounds' : ''}`}
                aria-pressed={i === at}
                aria-label={spoken(degree, key)}
                onClick={() => setPicked(i)}
                data-testid={`chord-${i}`}
              >
                <ChordName degree={degree} inKey={key} />
              </button>
            </li>
          ))}
          {pattern.length === 0 && <li class="muted">Choose the first chord below.</li>}
        </ol>
        <div class="row left">
          <button
            type="button"
            class="primary"
            onClick={hear}
            disabled={pattern.length === 0}
            data-testid="hear-pattern"
          >
            {isOn ? 'Stop' : 'Hear it'}
          </button>
          <button
            type="button"
            onClick={() => show({ pattern: asked.current.pattern.slice(0, -1) })}
            disabled={pattern.length === 0}
            data-testid="take-last"
          >
            Drop the last
          </button>
          <button
            type="button"
            class="quiet"
            onClick={() => show({ pattern: [] })}
            disabled={pattern.length === 0}
            data-testid="begin-anew"
          >
            Begin a new one
          </button>
        </div>
        <Choice
          says={
            canAdd
              ? `Go on with a chord of ${nameOfKey(key)}:`
              : `${LONGEST} chords are as many as fit here.`
          }
          chords={ownChords(mode)}
          inKey={key}
          onAdd={canAdd}
          testId="own-chords"
        />
        <Fold name="more-chords" class="fold">
          <summary data-testid="more-chords">Chords from outside the key</summary>
          <Choice says="" chords={guests} inKey={key} onAdd={canAdd} testId="guest-chords" />
        </Fold>
        <Fold name="known-patterns" class="fold">
          <summary data-testid="known-patterns">Patterns to begin with</summary>
          <ul class="known-patterns">
            {KNOWN[mode].map(({ numerals, name }) => (
              <li>
                <button
                  type="button"
                  onClick={() => show({ pattern: patternIn(numerals, mode) })}
                  data-testid={`known-${numerals}`}
                >
                  {patternName(patternIn(numerals, mode), mode)}
                </button>
                <span>{name}</span>
              </li>
            ))}
          </ul>
        </Fold>
      </section>

      {looked && <WhatItDoes degree={looked} inKey={key} />}
      {compared && pattern.length > 0 && (
        <>
          <Next compared={compared} pattern={pattern} inKey={key} onAdd={canAdd} />
          <Songs key={address} {...{ compared, pattern }} inKey={key} />
        </>
      )}
      {pattern.length > 0 && <Others pattern={pattern} inKey={key} onAdd={canAdd} />}
    </main>
  );
}

const nameInList = ({ tonic, mode }: Key) => `${plainName(tonic)} ${mode}`;

function KeyChoice(props: { chosen: Key; onChoose: (key: Key) => void }) {
  const { chosen } = props;
  const groups = (['major', 'minor'] as const).map((mode) => {
    const keys = TONICS[mode].map((tonic) => ({ tonic, mode }));
    // A song may be at home in a key that goes by another name in this list.
    const isThere = mode !== chosen.mode || keys.some((k) => nameInList(k) === nameInList(chosen));
    return { mode, keys: isThere ? keys : [...keys, chosen] };
  });
  return (
    <label class="key-choice">
      In
      <select
        value={nameInList(chosen)}
        onChange={(e) => {
          const name = (e.target as HTMLSelectElement).value;
          props.onChoose(groups.flatMap((g) => g.keys).find((k) => nameInList(k) === name)!);
        }}
        aria-label="The key"
        data-testid="chords-key"
      >
        {groups.map(({ mode, keys }) => (
          <optgroup label={mode === 'major' ? 'Major' : 'Minor'}>
            {keys.map((key) => (
              <option value={nameInList(key)}>{nameOfKey(key)}</option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

function Choice(props: {
  says: string;
  chords: readonly Degree[];
  inKey: Key;
  onAdd: ((degree: Degree) => void) | null;
  testId: string;
}) {
  const { inKey, onAdd } = props;
  return (
    <>
      {props.says && <p class="small muted chord-choice-says">{props.says}</p>}
      <div class="chord-choice" data-testid={props.testId}>
        {props.chords.map((degree) => (
          <button
            type="button"
            class="chord"
            disabled={!onAdd}
            onClick={() => onAdd?.(degree)}
            aria-label={`Add ${spoken(degree, inKey)}`}
            data-chord={numeral(degree, inKey.mode)}
          >
            <ChordName degree={degree} inKey={inKey} />
          </button>
        ))}
      </div>
    </>
  );
}

function WhatItDoes({ degree, inKey: key }: { degree: Degree; inKey: Key }) {
  const { notes } = chordIn(degree, key);
  return (
    <section class="card" data-testid="what-it-does">
      <h2>What the chord {numeral(degree, key.mode)} does</h2>
      <p>
        In {nameOfKey(key)} it is <strong>{symbolOf(degree, key)}</strong>, made of{' '}
        {listed(notes.map(nameOf))}. {jobInWords(degree, key)}
      </p>
      {wayHomeInWords(degree, key) && (
        <p class="small" data-testid="way-home">
          {wayHomeInWords(degree, key)}
        </p>
      )}
    </section>
  );
}

/** How the songs that are counted are named: "607 hits, 148 old songs that anybody may have, and 4 of your library". */
function countedSongs({ own, hits, free }: Compared): string {
  const parts = [
    hits.length > 0 ? plural(hits.length, 'hit') : '',
    free.length > 0 ? `${plural(free.length, 'old song')} that anybody may have` : '',
    own.length > 0 ? `${own.length} of your library` : '',
  ].filter(Boolean);
  const last = parts.pop() ?? '';
  return parts.length > 0 ? `${parts.join(', ')}, and ${last}` : last;
}

interface Told {
  compared: Compared;
  pattern: readonly Degree[];
  inKey: Key;
}

const walksOf = ({ own, hits, free }: Compared) =>
  [...own, ...hits, ...free].map((one) => one.walk);

/** What comes after the pattern in the songs there are. */
function Next({
  compared,
  pattern,
  inKey: key,
  onAdd,
}: Told & { onAdd: ((d: Degree) => void) | null }) {
  const all = walksOf(compared);
  const letters = lettersOf(pattern);
  const after = whatUsuallyComes(all, letters);
  const isAll = after.pattern === letters;
  const has = isAll ? after.songs : all.filter((walk) => walk.letters.includes(letters)).length;
  const rest = patternName([...after.pattern].map(degreeAt), key.mode);
  if (all.length === 0) return null;
  return (
    <section class="card" data-testid="what-next" data-songs={after.songs}>
      <h2>What usually comes next</h2>
      <p class="small muted">
        Counted in {countedSongs(compared)}, all of them in {key.mode}.{' '}
        {!isAll &&
          `${has === 0 ? 'None' : `Only ${has}`} of them ${has > 1 ? 'have' : 'has'} the whole pattern, so this goes by its end: `}
        {after.songs === 0 ? (
          <>No song here has a {rest}.</>
        ) : (
          <>
            {rest} is in {after.songs} of them.
            {after.ends > 0 && ` ${after.ends === 1 ? 'One ends' : `${after.ends} end`} with it.`}
          </>
        )}
      </p>
      <NextRows
        rows={after.next.slice(0, 5).map(({ degree, songs }) => ({
          degree,
          share: songs / after.songs,
          says: `in ${songs} of ${after.songs}`,
        }))}
        inKey={key}
        onAdd={onAdd}
        testId="next-chords"
      />
    </section>
  );
}

/** The lists that have been opened whole: they still are when the learner comes back from one of their songs. */
const listedWhole = new Set<string>();

const often = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

/** A song that goes this way, and how often it does. */
interface Goes {
  title: string;
  to: string;
  by: string;
  times: number;
}

/** Songs of one kind. Those that go this way most often come first, and only a few of them at once. */
function Group(props: { name: string; says: string; songs: readonly Goes[]; testId: string }) {
  const { name, says, testId } = props;
  const [showsAll, setShowsAll] = useState(listedWhole.has(name));
  const songs = [...props.songs].sort(
    (a, b) => b.times - a.times || (a.title < b.title ? -1 : a.title > b.title ? 1 : 0),
  );
  if (songs.length === 0) return null;
  return (
    <>
      <p class="small muted">{says}</p>
      <ul class="song-names" data-testid={testId}>
        {songs.slice(0, showsAll ? undefined : FEW).map(({ title, to, by, times }) => (
          <li>
            <a href={href(to)}>{title}</a>{' '}
            <span class="small muted">
              {by}, {often(times)}
            </span>
          </li>
        ))}
      </ul>
      {songs.length > FEW && !showsAll && (
        <button
          type="button"
          class="quiet"
          onClick={() => {
            listedWhole.add(name);
            setShowsAll(true);
          }}
          data-testid={`all-${testId}`}
        >
          Show all {songs.length}
        </button>
      )}
    </>
  );
}

/** The songs that go this way, each with how often it does. */
function Songs({ compared, pattern, inKey: key }: Told) {
  const address = addressOf({ key, pattern });
  const letters = lettersOf(pattern);
  const times = (walk: string) => placesOf(walk, letters).length;
  const own = compared.own
    .map((one) => ({ ...one, times: times(one.walk.letters) }))
    .filter((one) => one.times > 0);
  const hits = compared.hits
    .map(({ entry, walk }) => ({
      title: entry.title,
      to: `chart/${entry.id}`,
      by: `${entry.by}, ${entry.year}`,
      times: times(walk.letters),
    }))
    .filter((one) => one.times > 0);
  const free = compared.free
    .map(({ title, by, walk }) => ({
      title,
      to: `add/${encodeURIComponent(title)}`,
      by,
      times: times(walk.letters),
    }))
    .filter((one) => one.times > 0);
  const elsewhere = begunElsewhere(letters)
    .map((round) => ({
      round,
      songs: walksOf(compared).filter((walk) => walk.letters.includes(round)).length,
    }))
    .filter((one) => one.songs > 0);
  const numerals = pattern.map((degree) => plainNumeral(degree, key.mode)).join('-');
  return (
    <section
      class="card"
      data-testid="same-way"
      data-own={own.length}
      data-hits={hits.length}
      data-free={free.length}
    >
      <h2>Songs that go this way</h2>
      {own.length + hits.length + free.length === 0 && (
        <p>None of the songs that are here goes {patternName(pattern, key.mode)}.</p>
      )}
      {own.length > 0 && (
        <>
          <h3>In your library</h3>
          <ul class="song-names" data-testid="own-songs">
            {own.map(({ song, times: n }) => (
              <li>
                <a href={href(`walk/${song.id}/${encodeURIComponent(numerals)}`)}>{song.title}</a>{' '}
                <span class="small muted">{often(n)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {hits.length > 0 && <h3>Hits of 1958 to 1991</h3>}
      <Group
        name={`hits ${address}`}
        says="Open one to play it with a band, or along with the record."
        songs={hits}
        testId="hit-songs"
      />
      {free.length > 0 && <h3>Old songs that are free</h3>}
      <Group
        name={`free ${address}`}
        says="Look one up to see it, hear it, and add it."
        songs={free}
        testId="free-songs"
      />
      {elsewhere.length > 0 && (
        <p class="small" data-testid="elsewhere">
          The same round, only begun at another chord of it:{' '}
          {elsewhere.map(({ round, songs }, i) => (
            <>
              {i > 0 && ', '}
              <a href={href(addressOf({ key, pattern: [...round].map(degreeAt) }))}>
                {patternName([...round].map(degreeAt), key.mode)}
              </a>{' '}
              (in {songs})
            </>
          ))}
          .
        </p>
      )}
    </section>
  );
}
