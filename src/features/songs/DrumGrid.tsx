// The drums of a song, to be put right: one bar at a time, as a grid. Each row
// is a drum and each column a step, sixteen to a bar of four quarters. A stroke
// that a file has between two steps, as a roll or a triplet has, is shown on
// the nearer one and marked, and stays where it was until it is touched.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { listed, plural } from '../../app/format';
import { isOn, play, stop } from '../../app/player';
import { href } from '../../app/router';
import { catalog, changeSong, prefs } from '../../app/state';
import { DRUM_KIT, hitDrum } from '../../audio/drums';
import { audio, playSequence, type SequenceEvent } from '../../audio/engine';
import { withInstruments } from '../../audio/instruments';
import { BESIDE_DRUMS, stageWithDrums } from '../../audio/stage';
import {
  ACCENT,
  DRUM_KEYS,
  drumName,
  drumsUsed,
  FIRM,
  GHOST,
  isOnStep,
  rowOf,
  STEP,
  stepsIn,
  withDrums,
  withStep,
  type DrumHit,
} from '../../engine/drums/kit';
import { timeOfBar } from '../../engine/player/piece';
import { barIndexAt, tempoOf, ticksToSeconds, type Score } from '../../engine/score/score';
import type { Song } from '../../engine/songs/library';
import { PageTop } from '../../ui/PageTop';
import { SoundsLine } from '../../ui/SoundsLine';
import { pieceNameOf, pieceOfSong } from './player';

type Bars = readonly (readonly DrumHit[] | undefined)[];

/** The drums of a kit in the order in which a drummer names them: the feet and the snare, the hi-hat, the toms, the cymbals, and then the rest. */
const KIT_ORDER = [
  36, 35, 38, 40, 37, 42, 44, 46, 41, 43, 45, 47, 48, 50, 49, 57, 55, 52, 51, 59, 53,
];
const inKitOrder = (keys: readonly number[]): number[] =>
  [...keys].sort((a, b) => {
    const [x, y] = [KIT_ORDER.indexOf(a), KIT_ORDER.indexOf(b)];
    return (x < 0 ? 100 + a : x) - (y < 0 ? 100 + b : y);
  });
/** The three that nearly every beat is made of: they have a row in every grid. */
const ALWAYS = [36, 38, 42];

const STRENGTHS = [
  { loud: GHOST, name: 'Soft', word: 'soft' },
  { loud: FIRM, name: 'Firm', word: 'firm' },
  { loud: ACCENT, name: 'Hard', word: 'hard' },
] as const;
/** How a stroke is drawn: by which of the three strengths it is nearest to. */
const strengthOf = (loud: number) => (loud < 70 ? 'soft' : loud < 112 ? 'firm' : 'hard');

const same = (a: readonly DrumHit[] | undefined, b: readonly DrumHit[] | undefined): boolean =>
  JSON.stringify(a ?? []) === JSON.stringify(b ?? []);

/** What is written over each step: the number of a beat where one begins, and a sign at its half. */
function stepNames(steps: number, perBeat: number): string[] {
  return Array.from({ length: steps }, (_, step) => {
    if (step % perBeat === 0) return String(step / perBeat + 1);
    return perBeat % 2 === 0 && step % perBeat === perBeat / 2 ? '&' : '';
  });
}

/** One bar as it sounds: its drums, and with them its notes, struck plainly. */
function barAsPlayed(score: Score, index: number, hits: readonly DrumHit[]): SequenceEvent[] {
  const bar = score.bars[index]!;
  const pace = ticksToSeconds(score, 1, tempoOf(score, bar.number, bar.number));
  const notes = score.notes
    .filter(({ startTick }) => barIndexAt(score, startTick) === index)
    .map(({ startTick, durTicks, midi }) => ({
      at: (startTick - bar.startTick) * pace,
      dur: Math.max(0.12, durTicks * pace * 0.94),
      midi: Math.round(midi),
      how: { gain: 0.22 },
    }));
  const strokes = hits
    .filter(({ at }) => at < bar.lengthTicks)
    .map((hit): SequenceEvent => ({
      at: hit.at * pace,
      dur: 0.2,
      midi: [],
      play: (when, into) =>
        void hitDrum(audio(), hit, when, into, prefs.value.drumVolume / BESIDE_DRUMS),
    }));
  return [...notes, ...strokes];
}

function Grid({ song }: { song: Song }) {
  const { score } = song;
  const [bars, setBars] = useState<Bars>(() =>
    score.bars.map((_, b) => (score.drums?.[b]?.length ? score.drums[b] : undefined)),
  );
  const [past, setPast] = useState<Bars[]>([]);
  const [at, setAt] = useState(() =>
    Math.max(
      0,
      bars.findIndex((hits) => hits?.length),
    ),
  );
  const [loud, setLoud] = useState<number>(FIRM);
  const [extra, setExtra] = useState<number[]>([]);
  const [alike, setAlike] = useState(true);
  const [state, setState] = useState<'same' | 'changed' | 'saving' | 'saved'>('same');
  const [problem, setProblem] = useState('');
  /** One bar is played by itself. From there on it is a piece like any other, and the page's bar holds it. */
  const [isBarOn, setIsBarOn] = useState(false);
  const playing = useRef<{ stop: () => void } | null>(null);
  const turn = useRef(0);
  const name = pieceNameOf(song.id);
  const stopAll = () => {
    turn.current += 1;
    playing.current?.stop();
    playing.current = null;
    setIsBarOn(false);
    if (isOn(name)) stop();
  };
  const leave = useRef(stopAll);
  leave.current = stopAll;
  useEffect(() => () => leave.current(), []);

  const bar = score.bars[at]!;
  const hits = bars[at] ?? [];
  const steps = stepsIn(bar.lengthTicks);
  const perBeat = Math.max(1, Math.round(score.beatTicks / STEP));
  const names = stepNames(steps, perBeat);
  const rows = useMemo(
    () => inKitOrder([...new Set([...ALWAYS, ...drumsUsed(bars), ...extra])]),
    [bars, extra],
  );
  const others = inKitOrder(DRUM_KEYS.filter((key) => !rows.includes(key)));
  /** The other bars that are beaten just like this one, and are as long. */
  const twins = bars.flatMap((other, b) =>
    b !== at &&
    hits.length > 0 &&
    same(other, hits) &&
    score.bars[b]!.lengthTicks === bar.lengthTicks
      ? [b]
      : [],
  );
  const between = hits.filter(({ at: place }) => !isOnStep(place)).length;

  const change = (next: Bars) => {
    setPast([...past.slice(-49), bars]);
    setBars(next);
    setState('changed');
    setProblem('');
  };
  /** Changes this bar, and with it the bars that are its twins, where that is wanted. */
  const changeBar = (edit: (hits: readonly DrumHit[]) => readonly DrumHit[]) => {
    const too = new Set(alike ? twins : []);
    change(
      bars.map((other, b) => {
        if (b !== at && !too.has(b)) return other;
        const edited = edit(other ?? []);
        return edited.length > 0 ? edited : undefined;
      }),
    );
  };
  const undo = () => {
    const before = past.at(-1);
    if (!before) return;
    setPast(past.slice(0, -1));
    setBars(before);
    setState('changed');
  };

  const hearBar = () => {
    stopAll();
    const mine = turn.current;
    const events = barAsPlayed(score, at, hits);
    if (events.length === 0) return;
    audio();
    playing.current = withInstruments(
      [null],
      () =>
        playSequence(events, {
          target: stageWithDrums(),
          onEnd: () => {
            if (turn.current !== mine) return;
            playing.current = null;
            setIsBarOn(false);
          },
        }),
      DRUM_KIT,
    );
    setIsBarOn(true);
  };
  const hearOn = () => {
    stopAll();
    const piece = pieceOfSong({ ...song, score: { ...score, drums: [...bars] } });
    play(piece, timeOfBar(piece.bars, bar.number));
  };

  const save = async () => {
    stopAll();
    setState('saving');
    try {
      await changeSong(song.id, { abc: withDrums(song.abc, bars) });
      setState('saved');
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
      setState('changed');
    }
  };

  const barName = (b: number) =>
    score.bars[b]!.number === 0 ? 'the notes before bar 1' : `bar ${score.bars[b]!.number}`;
  const empty = bars.filter((other) => !other?.length).length;

  return (
    <main class="page" data-testid="drum-grid" data-state={state}>
      <PageTop title={song.title} label="Its drums" tone="rust" above={`song/${song.id}`} />
      <p>
        Each row is a drum and each column a step of the bar. Touch a step to put a stroke there,
        and touch it again to take it away. The drums are heard when the song plays, and are not
        printed.
      </p>

      <div class="drum-bars" data-testid="drum-bars">
        <div class="row">
          <button
            type="button"
            disabled={at === 0}
            onClick={() => setAt(at - 1)}
            aria-label="The bar before"
            data-testid="drum-bar-before"
          >
            ‹
          </button>
          <strong data-testid="drum-bar-name">
            {barName(at).replace(/^./, (first) => first.toUpperCase())} of {score.barCount}
          </strong>
          <button
            type="button"
            disabled={at === bars.length - 1}
            onClick={() => setAt(at + 1)}
            aria-label="The next bar"
            data-testid="drum-bar-next"
          >
            ›
          </button>
        </div>
        <div class="drum-strip" role="group" aria-label="All bars of the song">
          {bars.map((other, b) => (
            <button
              type="button"
              class={[
                'drum-dot',
                other?.length ? 'has' : '',
                b === at ? 'is-at' : twins.includes(b) ? 'is-twin' : '',
              ].join(' ')}
              onClick={() => setAt(b)}
              aria-label={`${barName(b)}: ${other?.length ? plural(other.length, 'stroke') : 'no drums'}`}
              aria-current={b === at ? 'true' : undefined}
              data-testid={`drum-dot-${b}`}
            />
          ))}
        </div>
      </div>

      <div class="row drum-strength" role="group" aria-label="How hard the next stroke is">
        <span class="small muted">A stroke that you put in is</span>
        {STRENGTHS.map((one) => (
          <button
            type="button"
            class={`chip ${loud === one.loud ? 'on' : ''}`}
            aria-pressed={loud === one.loud}
            onClick={() => setLoud(one.loud)}
            data-testid={`drum-strength-${one.word}`}
          >
            {one.name}
          </button>
        ))}
      </div>

      <div class="drum-scroll">
        <table
          class="drum-table"
          style={{ '--steps': steps }}
          data-testid="drum-table"
          data-steps={steps}
        >
          <thead>
            <tr>
              <th scope="col" class="drum-name">
                <span class="unseen">Drum</span>
              </th>
              {names.map((name, step) => (
                <th scope="col" class={step % perBeat === 0 ? 'is-beat' : ''}>
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((key) => (
              <tr data-testid={`drum-row-${key}`}>
                <th scope="row" class="drum-name">
                  {drumName(key)}
                </th>
                {rowOf(hits, key, steps).map((hit, step) => {
                  const kind = hit ? strengthOf(hit.loud) : 'none';
                  const isBetween = !!hit && !isOnStep(hit.at);
                  return (
                    <td class={step % perBeat === 0 ? 'is-beat' : ''}>
                      <button
                        type="button"
                        class={`drum-step ${kind}${isBetween ? ' between' : ''}`}
                        onClick={() =>
                          changeBar((before) => withStep(before, key, step, steps, loud))
                        }
                        aria-label={`${drumName(key)}, step ${step + 1}: ${
                          hit
                            ? `a ${kind} stroke${isBetween ? ', a little beside the step' : ''}`
                            : 'no stroke'
                        }`}
                        aria-pressed={!!hit}
                        data-testid={`drum-step-${key}-${step}`}
                        data-loud={hit?.loud ?? 0}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {between > 0 && (
        <p class="small muted" data-testid="drum-between">
          {plural(between, 'stroke')} of this bar {between === 1 ? 'lies' : 'lie'} between two
          steps, as in a roll or in threes. {between === 1 ? 'It is' : 'They are'} drawn as a square
          on its corner, and played where the file has {between === 1 ? 'it' : 'them'}.
        </p>
      )}

      <div class="row">
        {others.length > 0 && (
          <label class="drum-more">
            <span class="small muted">Another drum</span>
            <select
              value=""
              onChange={(event) => {
                const key = Number(event.currentTarget.value);
                if (key) setExtra([...extra, key]);
                event.currentTarget.value = '';
              }}
              data-testid="drum-add-row"
            >
              <option value="">Choose…</option>
              {others.map((key) => (
                <option value={key}>{drumName(key)}</option>
              ))}
            </select>
          </label>
        )}
        {twins.length > 0 && (
          <label class="drum-alike">
            <input
              type="checkbox"
              checked={alike}
              onChange={(event) => setAlike(event.currentTarget.checked)}
              data-testid="drum-alike"
            />
            <span>
              Change the {plural(twins.length, 'other bar')} that{' '}
              {twins.length === 1 ? 'is' : 'are'} beaten just like this one as well
            </span>
          </label>
        )}
      </div>

      {isBarOn && <SoundsLine />}
      <div class="row">
        <button
          type="button"
          onClick={() => (isBarOn ? stopAll() : hearBar())}
          data-testid="drum-hear-bar"
        >
          {isBarOn ? 'Stop' : 'Hear this bar'}
        </button>
        <button
          type="button"
          onClick={() => (isOn(name) ? stop() : hearOn())}
          data-testid="drum-hear-on"
        >
          {isOn(name) ? 'Stop' : 'Hear it from here'}
        </button>
        <button
          type="button"
          class="quiet"
          disabled={past.length === 0}
          onClick={undo}
          data-testid="drum-undo"
        >
          Undo
        </button>
        <button
          type="button"
          class="quiet"
          disabled={hits.length === 0}
          onClick={() => changeBar(() => [])}
          data-testid="drum-clear"
        >
          Empty this bar
        </button>
        {hits.length > 0 && empty > 0 && (
          <button
            type="button"
            class="quiet"
            onClick={() =>
              change(
                bars.map((other, b) =>
                  !other?.length && score.bars[b]!.lengthTicks === bar.lengthTicks ? hits : other,
                ),
              )
            }
            data-testid="drum-fill"
          >
            Beat the bars without drums like this one
          </button>
        )}
      </div>

      {problem && (
        <p class="note-box bad" data-testid="drum-problem">
          {problem}
        </p>
      )}
      <div class="row drum-save">
        <button
          type="button"
          class="primary"
          disabled={state !== 'changed'}
          onClick={() => void save()}
          data-testid="drum-save"
        >
          {state === 'saving' ? 'Keeping them…' : 'Keep these drums'}
        </button>
        <a class="button" href={href(`song/${song.id}`)} data-testid="drum-back">
          {state === 'changed' ? 'Leave without keeping them' : 'Back to the song'}
        </a>
        {state === 'saved' && (
          <span class="pill good" data-testid="drum-saved">
            kept
          </span>
        )}
      </div>
      <p class="small muted">
        The song has{' '}
        {listed(drumsUsed(bars).map((key) => drumName(key).toLowerCase())) || 'no drums yet'}
        {drumsUsed(bars).length > 0 ? ` in ${plural(bars.length - empty, 'bar')}` : ''}. What you
        have learned of its notes stays as it is.
      </p>
    </main>
  );
}

/** The drums of a song, to be changed or begun. */
export function DrumsScreen({ args }: { args: string[] }) {
  const song = catalog.value.song(args[0] ?? '');
  if (!song)
    return (
      <main class="page" data-testid="missing-page">
        <PageTop title="Not here" label="Songs" tone="rust" above="songs" />
        <p>This song is not in your library.</p>
        <a class="button" href={href('songs')}>
          Back to the songs
        </a>
      </main>
    );
  return <Grid key={song.id} song={song} />;
}
