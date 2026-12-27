// A song line by line, for whoever sings it: which line, in which of the five
// ways, and a try at it. The same try is what a session asks for, there with a
// line that the app has chosen.

import type { ComponentChildren } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { elsewhere, leaveOut } from '../../app/plan';
import { go, href } from '../../app/router';
import { catalog, learner, prefs } from '../../app/state';
import { TO_PRACTISE_ON } from '../../content/tunes';
import { ResultShown } from '../../drills/common';
import { keepResult } from '../../drills/keep';
import type { DrillProps, DrillResult } from '../../drills/types';
import { tempoOf } from '../../engine/score/score';
import { currentSong } from '../../engine/session/planner';
import type { Song } from '../../engine/songs/library';
import { markedTempo } from '../../engine/time/tempo';
import { linesOf, nameOfLine, type SungLine } from '../../engine/voice/lines';
import { WAYS, type Way } from '../../engine/voice/phrasing';
import type { VoiceRange } from '../../engine/voice/range';
import { PageTop } from '../../ui/PageTop';
import { WithRange } from './Exercise';
import { useChosenKey } from './key';
import { LineTry } from './LineTry';
import { WAY_NAMES } from './lineWords';
import { MicGate, rangeOf } from './parts';
import { Unhurt } from './Unhurt';

const skillOf = (way: Way) => `voice.${way}`;
const doneIn = (way: Way, songId: string, line: SungLine): boolean =>
  learner().get(skillOf(way))?.on?.has(nameOfLine(songId, line)) ?? false;

/** Only to speak a line nobody has to know where their voice is at home. */
function Gate(props: { way: Way; children: (range: VoiceRange | null) => ComponentChildren }) {
  return props.way === 'say' ? (
    <MicGate>{props.children(rangeOf())}</MicGate>
  ) : (
    <WithRange>{props.children}</WithRange>
  );
}

/** What a line is called in a list of them: its words, or its bars. */
const lineName = ({ words, fromBar, toBar }: SungLine): string =>
  words || (fromBar === toBar ? `Bar ${fromBar}` : `Bars ${fromBar} to ${toBar}`);

function Lines(props: { song: Song; place: number; way: Way; chosen: number | null }) {
  const { song, way, chosen } = props;
  const { score, id } = song;
  const lines = useMemo(() => linesOf(score), [score]);
  const [bpm, setBpm] = useState(() => markedTempo(tempoOf(score)));
  const place = Math.min(lines.length, Math.max(1, props.place));
  const line = lines[place - 1];
  if (!line) return <p>There is no tune in this song that could be sung.</p>;
  const pathOf = (to: number, how: Way) => `line/${encodeURIComponent(id)}/${to}/${how}`;
  const def = catalog.value.get(skillOf(way))!;
  const following = WAYS[WAYS.indexOf(way) + 1];
  const keep = (result: DrillResult) => {
    // Somebody who sings of their own accord can sing where they are.
    const out = elsewhere(def);
    if (out) void leaveOut(out, false);
    void keepResult(def, result);
  };
  return (
    <section class="card line-card">
      <div class="line-picker">
        <select
          aria-label="Which line"
          value={place}
          onChange={(event) => go(pathOf(Number(event.currentTarget.value), way))}
          data-testid="line-choice"
        >
          {lines.map((one, i) => (
            <option key={i} value={i + 1}>
              {i + 1}. {lineName(one)}
              {doneIn(way, id, one) ? ' ✓' : ''}
            </option>
          ))}
        </select>
        <button
          type="button"
          class="chip"
          disabled={place === 1}
          aria-label="The line before"
          onClick={() => go(pathOf(place - 1, way))}
          data-testid="line-before"
        >
          ‹
        </button>
        <button
          type="button"
          class="chip"
          disabled={place === lines.length}
          aria-label="The line after"
          onClick={() => go(pathOf(place + 1, way))}
          data-testid="line-after"
        >
          ›
        </button>
      </div>
      <div class="row" role="group" aria-label="What to do with it">
        {WAYS.map((one) => (
          <button
            key={one}
            type="button"
            class={`chip${one === way ? ' on' : ''}`}
            aria-pressed={one === way}
            onClick={() => go(pathOf(place, one))}
            data-testid={`way-${one}`}
          >
            {WAY_NAMES[one]}
            {doneIn(one, id, line) ? ' ✓' : ''}
          </button>
        ))}
      </div>
      <Gate key={way === 'say' ? 'said' : 'sung'} way={way}>
        {(range) => (
          <ResultShown.Provider value={keep}>
            <LineTry
              key={`${place} ${way}`}
              song={song}
              line={line}
              way={way}
              range={range}
              chosen={chosen}
              bpm={bpm}
              onTempo={setBpm}
              onward={(isRight) => {
                if (!isRight) return null;
                if (following)
                  return {
                    says: `Next: ${WAY_NAMES[following].toLowerCase()}`,
                    go: () => go(pathOf(place, following)),
                  };
                if (place < lines.length)
                  return { says: 'The next line', go: () => go(pathOf(place + 1, WAYS[0])) };
                return null;
              }}
            />
          </ResultShown.Provider>
        )}
      </Gate>
    </section>
  );
}

/** Where to go on in a song: the first line that has not gone right in all the ways, and the next one of them. */
function whereToGoOn({ id, score }: Song): { place: number; way: Way } {
  for (const [i, line] of linesOf(score).entries())
    for (const way of WAYS) if (!doneIn(way, id, line)) return { place: i + 1, way };
  return { place: 1, way: WAYS.at(-1)! };
}

export function LineScreen({ args: [songId = '', place, asked] }: { args: string[] }) {
  const song = catalog.value.song(songId);
  const chosen = useChosenKey(songId);
  // (Looked up once: what goes right on this page is not to turn it over.)
  const goOn = useMemo(() => (song ? whereToGoOn(song) : null), [songId, !song]);
  const way = WAYS.find((one) => one === asked) ?? (place ? WAYS[0] : (goOn?.way ?? WAYS[0]));
  return (
    <main class="page" data-testid="line">
      <PageTop
        title={song?.title ?? 'Line by line'}
        label="Line by line"
        tone="sage"
        above={song ? `song/${songId}` : 'voice'}
      />
      {song ? (
        chosen !== undefined && (
          <Lines
            key={songId}
            song={song}
            place={Number(place) || goOn!.place}
            way={way}
            chosen={chosen}
          />
        )
      ) : (
        <p>This song is no longer in your library.</p>
      )}
      <Unhurt />
    </main>
  );
}

/** The song whose lines a session asks for: the one in hand, if it has words. */
function songInHand(): Song {
  const inHand = currentSong(learner(), catalog.value, prefs.value.songId);
  const song = inHand ? catalog.value.song(inHand) : undefined;
  return song?.score.hasLyrics && song.instrument !== 'guitar'
    ? song
    : catalog.value.song(TO_PRACTISE_ON)!;
}

/** The same as a drill: a line that has not gone right in this way yet, or else the one after the last. */
export function SingLine({ def, onDone }: DrillProps) {
  const way = def.params.way as Way;
  const [{ song, line, place }] = useState(() => {
    const its = songInHand();
    const lines = linesOf(its.score);
    const open = lines.findIndex((one) => !doneIn(way, its.id, one));
    const at = open >= 0 ? open : (learner().get(def.id)?.attempts ?? 0) % lines.length;
    return { song: its, line: lines[at]!, place: at + 1 };
  });
  const [bpm, setBpm] = useState(() => markedTempo(tempoOf(song.score, line.fromBar, line.toBar)));
  const chosen = useChosenKey(song.id);
  if (chosen === undefined) return null;
  return (
    <Gate way={way}>
      {(range) => (
        <>
          <p class="small muted">
            Line {place} of “{song.title}”.{' '}
            <a href={href(`line/${encodeURIComponent(song.id)}/${place}/${way}`)}>
              The whole song, line by line
            </a>
          </p>
          <LineTry
            song={song}
            line={line}
            way={way}
            range={range}
            chosen={chosen}
            bpm={bpm}
            onTempo={setBpm}
            onward={() => ({ says: 'Next', go: onDone })}
          />
        </>
      )}
    </Gate>
  );
}
