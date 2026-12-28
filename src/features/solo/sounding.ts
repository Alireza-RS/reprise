// Passages of a recording as something to be heard: one at a time, as slow as
// one likes, and whatever else the page was playing makes way. What is drawn
// beside them asks here how far the voice has come.

import { useEffect, useRef, useState } from 'preact/hooks';
import { useSpace } from '../../app/space';
import { audio, audioReady, playRecorded, type Playing } from '../../audio/engine';
import { within, type Span } from '../../engine/solo/phrases';
import type { Known } from '../../engine/solo/solo';
import type { VoicePoint } from '../../engine/voice/line';
import { takeOver } from '../../ui/demos/kit';
import { heardAt } from './keep';
import { withEveryBeat } from './Picture';
import { broughtFrom, type Source, type Take } from './takes';

interface How {
  speed?: number;
  /** Goes on with something once it has come to its end. */
  then?: () => void;
  /** From this moment of the recording on, in seconds. Without it, from the beginning of the passage. */
  from?: number;
  /** Only the mark is put there, and nothing sounds: a finger is on the drawing. */
  isHeld?: boolean;
}

export interface Sounding {
  /** The name of what sounds, is about to, or was halted. Null while there is nothing. */
  on: string | null;
  /** There is a place in the recording to be shown: the voice is there, or was halted there. */
  isThere: boolean;
  isHalted: boolean;
  /** It sounds, or is about to. */
  isRunning: boolean;
  /** Its recording is not on this device. */
  isMissing: boolean;
  /** Sounds a passage. Nobody has to wait for it to be fetched: that is done on the way. What was asked for last is gone on with at once, wherever it is to begin. */
  play: (name: string, source: Source, span: Span | ((take: Take) => Span), how?: How) => void;
  halt: () => void;
  /** From where it was halted. */
  goOn: () => void;
  /** The same once more, from its beginning. */
  again: () => void;
  stop: () => void;
  /** Begins it, halts it, or goes on with it, for one of several by its name. */
  press: (name: string, begin: () => void) => void;
  /** Where the voice will be at a moment of the page's clock, or where it was halted, in seconds of the recording. Null while there is nothing. */
  at: (when: number) => number | null;
}

/** A passage made ready: heard from any place in it, and halted at any. Places are seconds of the recording. */
export class Piece {
  private playing: Playing | null = null;
  private place: number;

  constructor(
    private readonly buffer: AudioBuffer,
    /** Where in the recording it begins, and how fast it is. */
    private readonly begins: number,
    private readonly speed: number,
    private readonly ended: () => void,
    /** What comes after so many seconds of the recording is silence. */
    private readonly sounds = Infinity,
    private readonly share = 1,
  ) {
    this.place = begins;
  }

  playFrom(place: number): void {
    this.halt();
    const { buffer, begins, speed } = this;
    const into = Math.min(buffer.duration - 0.02, Math.max(0, (place - begins) / speed));
    const sounds = Math.min(buffer.duration, this.sounds / speed);
    this.place = begins + into * speed;
    this.playing = playRecorded(
      buffer,
      audio().currentTime + 0.06,
      () => {
        this.playing = null;
        this.ended();
      },
      sounds,
      this.share,
      into,
    );
  }

  halt(place = this.at(performance.now())): void {
    this.place = place;
    this.playing?.stop();
    this.playing = null;
  }

  at(when: number): number {
    if (!this.playing) return this.place;
    return Math.max(this.place, this.begins + (this.playing.position(when) / 1000) * this.speed);
  }
}

const loudest = (line: readonly VoicePoint[]): number =>
  line.reduce((most, { level }) => Math.max(most, level), 1e-6);
const known = new WeakMap<Known, number>();

/** How loud a passage is beside the loudest of its recording, 0 to 1. Half of the difference is left out: a soft one is still to be heard on a phone. */
function shareOf({ known: all }: Take, span: Span): number {
  let most = known.get(all);
  if (most === undefined) known.set(all, (most = loudest(all.line)));
  return Math.sqrt(loudest(within(all.line, span)) / most);
}

const QUIET = { on: null, isThere: false, isHalted: false, isMissing: false } as const;

export function useSounding(): Sounding {
  const [now, setNow] =
    useState<Pick<Sounding, 'on' | 'isThere' | 'isHalted' | 'isMissing'>>(QUIET);
  const live = useRef({
    /** Counts what was asked for, so that nothing sounds that is not wanted any more. */
    turn: 0,
    /** What was asked for last, and what was made of it. */
    asked: null as [string, Source, Parameters<Sounding['play']>[2], How] | null,
    key: '',
    piece: null as Piece | null,
    then: undefined as How['then'],
    /** Where a finger holds it that is not made ready yet. */
    held: null as number | null,
  }).current;
  const [stop] = useState(() => () => {
    live.turn += 1;
    live.piece?.halt();
    Object.assign(live, { asked: null, key: '', piece: null, held: null });
    setNow(QUIET);
  });
  useEffect(() => stop, []);
  const play = async (...asked: Parameters<Sounding['play']>): Promise<void> => {
    const [name, source, span, how = {}] = asked;
    const { speed = 1, then, from, isHeld = false } = how;
    const whose = 'from' in source ? source.from : source.id;
    const key = [name, whose, speed, ...(typeof span === 'function' ? [] : span)].join();
    if (key !== live.key) {
      stop();
      takeOver(stop);
    }
    Object.assign(live, { asked: [name, source, span, how], key, then });
    live.turn += 1;
    const { turn } = live;
    const isWanted = () => live.turn === turn;
    const there = { on: name, isThere: true, isMissing: false };
    if (isHeld) {
      live.held = from ?? null;
      live.piece?.halt(from);
      return setNow({ ...there, isHalted: true });
    }
    // (A browser lets a page sound only while it is being pressed: so this comes before all that takes time.)
    const ready = audioReady();
    if (!live.piece) {
      setNow({ ...there, isThere: live.held !== null, isHalted: false });
      const take = await broughtFrom(source).catch(() => null);
      if (!isWanted()) return;
      // (Why it could not be fetched is said where it stands.)
      if (!take) return stop();
      const own = typeof span === 'function' ? span(take) : span;
      const { id, solo, known: all } = take;
      const buffer = await heardAt(id, solo, all.line, own, { speed, cents: 0 }).catch(() => null);
      if (!isWanted()) return;
      if (!buffer) {
        stop();
        return setNow({ ...QUIET, isMissing: true });
      }
      const ended = () => {
        const { then: next } = live;
        stop();
        next?.();
      };
      live.piece = new Piece(buffer, own[0], speed, ended, Infinity, shareOf(take, own));
    }
    await ready;
    if (!isWanted()) return;
    live.held = null;
    live.piece.playFrom(from ?? -Infinity);
    setNow({ ...there, isHalted: false });
  };
  const more = (how: How) => {
    if (!live.asked) return;
    const [name, source, span, asked] = live.asked;
    void play(name, source, span, { ...asked, from: undefined, isHeld: false, ...how });
  };
  const at = (when: number) => live.piece?.at(when) ?? live.held;
  const halt = () => {
    // (What is still on its way is not waited for any more.)
    if (live.piece) more({ from: at(performance.now()) ?? undefined, isHeld: true });
    else stop();
  };
  const goOn = () => more({ from: at(performance.now()) ?? undefined });
  useSpace(now.on === null ? null : now.isHalted ? 'waits' : 'plays', halt, goOn);
  return {
    ...now,
    isRunning: now.on !== null && !now.isHalted,
    play: (...asked) => void play(...asked),
    halt,
    goOn,
    again: () => more({}),
    stop,
    press: (name, begin) => (now.on !== name ? begin() : now.isHalted ? goOn() : halt()),
    at,
  };
}

/** Which of some moments of the recording has come last, counted from 0: -1 before the first of them, and while all is quiet. */
export function useLatest({ at, isThere }: Sounding, moments: readonly number[]): number {
  const [latest, setLatest] = useState(-1);
  useEffect(() => {
    if (!isThere) return setLatest(-1);
    return withEveryBeat((seen) => {
      const now = at(seen) ?? -1;
      setLatest(moments.findLastIndex((moment) => moment <= now));
    });
  }, [isThere, moments]);
  return latest;
}
