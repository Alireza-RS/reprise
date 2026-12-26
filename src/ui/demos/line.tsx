// Demonstrations with a line of a song: what becomes of it when it leaves the
// beat, and where there is room in it for a breath. The band plays what it
// always plays. Only the tune is moved, and an instrument plays it.

import { useSignal } from '@preact/signals';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { viewWindow } from '../../app/host';
import { audio, audioReady, playSequence } from '../../audio/engine';
import { stage } from '../../audio/stage';
import { TO_PRACTISE_ON } from '../../content/tunes';
import { builtInSongs } from '../../engine/songs/library';
import {
  lineInTime,
  linesOf,
  wordAt,
  type SungLine,
  type TimedLine,
} from '../../engine/voice/lines';
import { homeOf, LIBERTIES, onTime, takenBy } from '../../engine/voice/phrasing';
import { bandBehind, heardAs, notesOf, playBehind, playClicks } from '../../features/voice/band';
import { LinePicture, type Loud, type Thread } from '../../features/voice/LinePicture';
import { offBy } from '../../features/voice/lineWords';
import { Choice, Play, Readout, useSwitch } from './kit';

/** One way to sing a line: from when to when each of its syllables sounds, in ms from the bar line it is counted from. */
export interface Sung {
  name: string;
  sung: { from: number; to: number }[];
  /** Where a breath is taken, in the same time. */
  breath?: { from: number; to: number };
}

/** The song that was written for this, so that no song of the learner’s has to be read. */
const song = () => builtInSongs().find(({ id }) => id === TO_PRACTISE_ON)!;

/** So many of its lines as one, from the first one on that is asked for. */
export function someOf(from: number, count: number): { line: SungLine; timed: TimedLine } {
  const { score } = song();
  const its = linesOf(score).slice(from, from + count);
  const line: SungLine = {
    syllables: its.flatMap(({ syllables }) => syllables),
    words: its.map(({ words }) => words).join(' '),
    fromBar: its[0]!.fromBar,
    toBar: its.at(-1)!.toBar,
    silence: its[0]!.silence,
  };
  return { line, timed: lineInTime(score, line, score.tempoBpm) };
}

const seconds = (ms: number) => (Math.abs(ms) / 1000).toFixed(2);

/** A line in the ways in which it can miss the beat, or leave it. */
export function freely({ due, timeline: { beatMs } }: TimedLine): Sung[] {
  const [first, home] = [due[0]!.ms, due[homeOf(due)]!.ms];
  const back = takenBy(LIBERTIES[0], due, beatMs);
  const late = back(first) - first;
  const as = (name: string, moved: (ms: number) => number): Sung => ({
    name,
    sung: due.map(({ ms, lengthMs }) => ({ from: moved(ms), to: moved(ms + lengthMs) })),
  });
  return [
    as('written', (ms) => ms),
    as('back', back),
    as('behind', (ms) => ms + late),
    as('slower', (ms) => ms + (beatMs * (ms - first)) / (home - first)),
  ];
}

/** So long a singer breathes in, in ms (Salomoni and others, 2016). */
export const BREATH_MS = 700;
/** A syllable that is broken off for a breath still sounds for so long, in ms. */
const CLIPPED = 200;

/** Two lines, and the three places in which the breath between them can be taken. */
export function breathing({ due }: TimedLine, between: number, inside: number): Sung[] {
  const plain = due.map(({ ms, lengthMs }) => ({ from: ms, to: ms + lengthMs }));
  /** What comes too late catches up over so many syllables. */
  const catchUp = (from: number, late: number, over: number) =>
    plain.map((one, i) => {
      const lag = (k: number) => (k < from ? 0 : Math.max(0, late * (1 - (k - from) / over)));
      return { from: one.from + lag(i), to: one.to + (i + 1 === from ? 0 : lag(i + 1)) };
    });
  const broken = plain[inside]!.from + CLIPPED;
  const middle = catchUp(inside + 1, broken + BREATH_MS - plain[inside + 1]!.from, 3);
  middle[inside]!.to = broken;
  const held = plain[between - 1]!.to;
  const next = catchUp(between, held + BREATH_MS - plain[between]!.from, 4);
  const early = plain[between]!.from - BREATH_MS;
  return [
    { name: 'inside', sung: middle, breath: { from: broken, to: broken + BREATH_MS } },
    { name: 'next', sung: next, breath: { from: held, to: held + BREATH_MS } },
    {
      name: 'note',
      sung: plain.map((one, i) => (i === between - 1 ? { ...one, to: early } : one)),
      breath: { from: early, to: early + BREATH_MS },
    },
  ];
}

/** Every so many seconds a point of the hill, and so long its slopes. */
const POINT = 0.02;
const SLOPE = 0.04;

function hillOf(sung: Sung['sung']): Loud[] {
  const until = sung.at(-1)!.to / 1000;
  const out: Loud[] = [];
  for (let at = sung[0]!.from / 1000; at <= until + POINT; at += POINT) {
    const now = sung.find(({ from, to }) => at >= from / 1000 && at <= to / 1000);
    const inside = now ? Math.min(at - now.from / 1000, now.to / 1000 - at) : 0;
    out.push({ at, loud: 0.85 * Math.min(1, inside / SLOPE) });
  }
  return out;
}

function LineDemo(props: {
  line: SungLine;
  timed: TimedLine;
  ways: readonly (Sung & { label: string; says: string })[];
  label: string;
}) {
  const { line, timed, ways } = props;
  const { timeline, due } = timed;
  const [name, pick] = useState(ways[0]!.name);
  const [on, turn, off] = useSwitch();
  const [isFetching, setFetching] = useState(false);
  const position = useSignal<number | null>(null);
  const grown = useSignal(0);
  const way = ways.find((one) => one.name === name)!;
  const band = useMemo(() => bandBehind(song(), timed, 0), [timed]);
  const hill = useMemo(() => hillOf(way.sung), [way]);
  const threads = useMemo(
    () =>
      way.sung.map(({ from }, i): Thread => {
        const { ms } = due[i]!;
        const off = from - ms;
        const isOff = Math.abs(off) > onTime(timeline.beatMs);
        return {
          from: ms / 1000,
          to: from / 1000,
          title: `“${wordAt(line, i)}”: ${Math.abs(off) < 10 ? 'on its moment' : offBy(off)}`,
          ...(isOff ? { off } : {}),
        };
      }),
    [way, line, due, timeline],
  );
  useEffect(() => {
    grown.value += 1;
  }, [way]);
  useEffect(() => {
    if (!on) return;
    let isOver = false;
    const playing: { stop: () => void }[] = [];
    const view = viewWindow();
    let frame = 0;
    const begin = async () => {
      void audioReady();
      setFetching(true);
      await band.fetch();
      if (isOver) return;
      setFetching(false);
      const bar = (timeline.beatsPerBar * timeline.beatMs) / 1000;
      const origin = audio().currentTime + 0.1 + bar;
      const end = timeline.lengthMs / 1000;
      const notes = notesOf(song().score, line, timed, 0).map((note, i) => {
        const { from: at, to } = way.sung[i]!;
        return { ...note, ms: at, lengthMs: to - at };
      });
      // Where the band has nothing to play before it, it is counted in.
      if (band.at < bar)
        playing.push(
          playClicks(
            origin,
            Array.from({ length: timeline.beatsPerBar }, (_, i) => ({
              ms: (i - timeline.beatsPerBar) * timeline.beatMs,
              isFirst: i === 0,
            })),
          ),
        );
      playing.push(
        playSequence(heardAs(notes), { startAt: origin, target: stage() }),
        playBehind(band, origin, bar, end),
      );
      const step = () => {
        const at = audio().currentTime - (audio().outputLatency || 0) - origin;
        if (at > end) return off();
        position.value = at;
        frame = view.requestAnimationFrame(step);
      };
      step();
    };
    void begin();
    return () => {
      isOver = true;
      setFetching(false);
      for (const one of playing) one.stop();
      view.cancelAnimationFrame(frame);
      position.value = null;
    };
  }, [on]);
  return (
    <>
      <Choice
        label={props.label}
        options={ways.map(({ name: value, label }) => ({ value, label }))}
        value={name}
        onPick={(next) => {
          off();
          pick(next);
        }}
      />
      <LinePicture
        picture={timed.picture}
        at={position}
        hill={() => hill}
        grown={grown}
        threads={threads}
        breaths={way.breath ? [(way.breath.from + way.breath.to) / 2000] : []}
        isSaid={false}
      />
      <Readout>{way.says}</Readout>
      <Play onClick={turn} disabled={isFetching}>
        {isFetching ? 'Fetching the instruments…' : on ? 'Stop' : 'Hear it with the band'}
      </Play>
    </>
  );
}

const LABELS = {
  written: 'As written',
  back: 'Late, and back',
  behind: 'Late all the way',
  slower: 'Slower and slower',
} as const;

/** The second line of the song, once in time and three times not. */
export function FreeLine() {
  const { line, timed } = useMemo(() => someOf(1, 1), []);
  const ways = useMemo(() => {
    const { due } = timed;
    const home = homeOf(due);
    const [begins, ends] = [`“${wordAt(line, 0)}”`, `“${wordAt(line, home)}”`];
    return freely(timed).map((way) => {
      const lateAt = (i: number) => way.sung[i]!.from - due[i]!.ms;
      const says = {
        written: 'Every word is on its beat.',
        back: `${begins} comes ${seconds(lateAt(0))} seconds late. From then on every word makes up for a little of it, and ${ends} is with the band.`,
        behind: `Every word comes ${seconds(lateAt(0))} seconds late, and so does ${ends}. The two never meet.`,
        slower: `It begins in time, and every word is later than the one before. At ${ends} it is ${seconds(lateAt(home))} seconds.`,
      };
      const name = way.name as keyof typeof LABELS;
      return { ...way, label: LABELS[name], says: says[name] };
    });
  }, [line, timed]);
  return <LineDemo line={line} timed={timed} ways={ways} label="How the tune goes" />;
}

/** Two lines of the song, and where the breath between them is taken. */
export function BreathRoom() {
  const { line, timed } = useMemo(() => someOf(0, 2), []);
  const ways = useMemo(() => {
    const between = linesOf(song().score)[0]!.syllables.length;
    const inside = 3;
    const { due } = timed;
    const [held, begins] = [`“${wordAt(line, between - 1)}”`, `“${wordAt(line, between)}”`];
    const [broken, torn] = [`“${wordAt(line, inside)}”`, `“${wordAt(line, inside + 1)}”`];
    const [middle, next, note] = breathing(timed, between, inside);
    const written = due[between - 1]!;
    return [
      {
        ...middle!,
        label: 'In the middle',
        says: `A breath after ${broken}: there is no room for it. ${torn} comes ${seconds(middle!.sung[inside + 1]!.from - due[inside + 1]!.ms)} seconds late, and the words after it have to run.`,
      },
      {
        ...next!,
        label: 'Out of the next word',
        says: `${held} is held as long as it is written. Then comes the breath, and ${begins} is ${seconds(next!.sung[between]!.from - due[between]!.ms)} seconds late.`,
      },
      {
        ...note!,
        label: 'Out of the long note',
        says: `${held} is let go ${seconds(written.ms + written.lengthMs - note!.sung[between - 1]!.to)} seconds early. The breath fits, and ${begins} is in time.`,
      },
    ];
  }, [line, timed]);
  return <LineDemo line={line} timed={timed} ways={ways} label="Where the breath is taken" />;
}
