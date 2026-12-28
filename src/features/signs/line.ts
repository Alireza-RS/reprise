// A line of notes with signs at them, as the player of the songs plays it, and
// taken apart: when each note begins, how long it is heard and how hard it is
// struck. What a lesson shows of a sign is so what the sign does in a song.

import { useEffect, useRef, useState } from 'preact/hooks';
import { audio, playSequence, type SequenceEvent } from '../../audio/engine';
import { fetchInstrument } from '../../audio/instruments';
import { readPlaced } from '../../engine/score/abc';
import type { Place } from '../../engine/score/edit';
import type { Instrument } from '../../engine/score/players';
import { needOfLine, type Need } from '../../engine/score/room';
import { barLength, eventTicks, hasPickup, meterTicks } from '../../engine/score/sheet';
import { beatTicksFor, TICKS_PER_WHOLE } from '../../engine/score/ticks';
import type { Stage } from '../../ui/demos/kit';
import { asPlayed } from '../songs/player';

/** Something that is heard: a note, or one of the quick ones that a sign stands for. */
export interface Block {
  /** When it begins and how long it is heard, in seconds from the beginning of the line. */
  at: number;
  dur: number;
  midi: number;
  /** How hard it is struck: so many times as hard as the first note of the line. */
  hard: number;
  /** Which of the written notes it belongs to, counted from 0. */
  of: number;
  /** It comes out of the one before it, without a beginning of its own. */
  isJoined: boolean;
}

/** A note or a rest as it is written: where it stands in the text, and when it comes and how long it is. */
export interface Written {
  char: number;
  at: number;
  dur: number;
  /** When it would come if nobody waited anywhere. */
  written: number;
}

export interface Played {
  /** In the order in which they begin. */
  blocks: Block[];
  events: SequenceEvent[];
  notes: Written[];
  /** When each beat comes, and how the count goes on in each bar. */
  beats: { at: number; name: string }[];
  /** All of it, and a whole note, in seconds. */
  lasts: number;
  whole: number;
  /** What it takes to draw it on one line, and how long its bars are, in ticks. */
  need: Need;
  lengths: number[];
}

/** Beats in a minute, where a line does not say anything else. */
const TEMPO = 76;
/** Two moments that lie no further apart than this are one, in seconds. */
const HAIR = 0.01;

/** Has a line played. `who` plays it on something else than the piano. */
export function lineOf(abc: string, who: Instrument | null = null, tempo = TEMPO): Played {
  const page = readPlaced(abc);
  const sheet = { ...page.sheet, tempo };
  const beatTicks = beatTicksFor(sheet.meter);
  const tick = 60 / tempo / beatTicks;
  const notes: Written[] = [];
  const beats: Played['beats'] = [];
  const nameOf = ({ bar, event }: Omit<Place, 'voice'>) => `${bar} ${event}`;
  const numbers = new Map<string, number>();
  let now = 0;
  sheet.bars.forEach((bar, b) => {
    let at = now;
    bar.voices[0]!.forEach((one, e) => {
      numbers.set(nameOf({ bar: b, event: e }), notes.length);
      const dur = eventTicks(one) * tick;
      notes.push({ char: page.places[0]![b]![e]!, at, dur, written: at });
      at += dur;
    });
    const length = barLength(bar);
    // (A short bar at the beginning has the last beats of a whole one.)
    const missing = b === 0 && hasPickup(sheet) ? meterTicks(sheet.meter) - length : 0;
    for (let n = 0; n * beatTicks < length - 1; n += 1)
      beats.push({ at: now + n * beatTicks * tick, name: String(missing / beatTicks + n + 1) });
    now += length * tick;
  });
  const { events, marks } = asPlayed(sheet, false, [who], true);
  const first = events[0]!.how!.gain!;
  const blocks = events.flatMap(({ at, dur, midi, how }, i): Block[] => {
    // (Only one of two strokes on the same key is heard, and the other one has none.)
    if (typeof midi !== 'number') return [];
    const mark = marks[i];
    return [
      {
        ...{ at, dur, midi },
        hard: how!.gain! / first,
        // (The further strokes of a note stand behind all notes, and belong to the one they come after.)
        of: mark ? numbers.get(nameOf(mark))! : notes.findLastIndex((note) => note.at < at + HAIR),
        isJoined: how!.phrased?.isJoined === true,
      },
    ];
  });
  return {
    blocks: blocks.sort((a, b) => a.at - b.at || a.midi - b.midi),
    events,
    notes,
    beats,
    lasts: now,
    whole: TICKS_PER_WHOLE * tick,
    need: needOfLine(sheet),
    lengths: sheet.bars.map(barLength),
  };
}

/** Plays lines through a stage, one at a time, once whoever plays them has come. */
export function useLine(stage: Stage) {
  const [isComing, setIsComing] = useState(false);
  const turn = useRef(0);
  useEffect(() => () => void (turn.current += 1), []);
  return {
    isComing,
    /** Ends what sounds, and what was still to come. */
    stop: () => {
      turn.current += 1;
      setIsComing(false);
      stage.stop();
    },
    play: async (line: Pick<Played, 'blocks' | 'events' | 'lasts'>, who?: Instrument | null) => {
      const mine = (turn.current += 1);
      if (who) {
        setIsComing(true);
        // (Without a connection a plain tone stands in.)
        await fetchInstrument(who).catch(() => undefined);
        if (turn.current !== mine) return;
        setIsComing(false);
      }
      const start = audio().currentTime + 0.1;
      playSequence(line.events, { startAt: start, target: stage.open() });
      stage.light(
        start,
        line.blocks.map(({ at }) => at),
        line.lasts,
      );
    },
  };
}
