// Playing a list of notes on a pretend sound card. Its clock goes only when it
// is told to, so that hours take no time, and it writes down what it is given.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { endAudio, playSequence, type SequenceEvent } from '../src/audio/engine';
import { dice } from '../src/engine/random';

class Knob {
  value = 1;
  setValueAtTime() {}
  linearRampToValueAtTime() {}
  exponentialRampToValueAtTime() {}
  setValueCurveAtTime() {}
}
class Part {
  gain = new Knob();
  frequency = new Knob();
  type = '';
  connect(to: Part) {
    return to;
  }
  disconnect() {}
}
/** The clock of a pretend page, in seconds. It wakes what waits for it, in order, and can stand still as a real page may. */
const page = {
  now: 0,
  timers: new Map<number, { at: number; every: number | null; fn: () => void }>(),
  made: 0,
  set(fn: () => void, ms: number, every: number | null = null) {
    this.made += 1;
    this.timers.set(this.made, { at: this.now + ms / 1000, every, fn });
    return this.made;
  },
  until(seconds: number) {
    for (;;) {
      const due = [...this.timers].filter(([, { at }]) => at <= seconds);
      if (due.length === 0) break;
      const [id, timer] = due.reduce((a, b) => (b[1].at < a[1].at ? b : a));
      this.now = Math.max(this.now, timer.at);
      if (timer.every === null) this.timers.delete(id);
      else timer.at = this.now + timer.every;
      timer.fn();
    }
    this.now = Math.max(this.now, seconds);
  },
};
const until = (seconds: number) => page.until(seconds);

/** What has been handed over: when it begins, and when it was handed over. */
let given: { at: number; handed: number }[] = [];
class Card {
  state = 'running';
  destination = new Part();
  get currentTime() {
    return page.now;
  }
  createGain = () => new Part();
  createWaveShaper = () => new Part();
  createConstantSource = () => Object.assign(new Part(), { offset: new Knob(), start: () => {} });
  createOscillator = () =>
    Object.assign(new Part(), {
      stop: () => {},
      start: (at: number) => given.push({ at, handed: page.now }),
    });
  close = async () => {};
}

beforeEach(() => {
  page.now = 0;
  page.timers.clear();
  given = [];
  vi.stubGlobal('window', {
    AudioContext: Card,
    setTimeout: (fn: () => void, ms: number) => page.set(fn, ms),
    setInterval: (fn: () => void, ms: number) => page.set(fn, ms, ms / 1000),
    clearTimeout: (id: number) => page.timers.delete(id),
    clearInterval: (id: number) => page.timers.delete(id),
  });
});
afterEach(() => {
  endAudio();
  vi.unstubAllGlobals();
});

/** One tone for each note: the plainest voice there is. */
const plain = { voice: 'sine' as const };
/** So many notes, one every so many seconds. */
const steady = (count: number, every: number): SequenceEvent[] =>
  Array.from({ length: count }, (_, i) => ({
    midi: 40 + (i % 40),
    at: i * every,
    dur: every * 0.9,
  }));
/** How many wait in the sound card at a moment, handed over and not begun. */
const waiting = (at: number) =>
  given.filter((one) => one.handed <= at + 1e-6 && one.at > at).length;

describe('playing a list of notes', () => {
  it('hands over what is short at once, so that nothing can hold it up', () => {
    playSequence(steady(150, 0.5), plain);
    expect(given).toHaveLength(150);
    expect(new Set(given.map(({ handed }) => handed)).size).toBe(1);
  });

  it('hands over what is long little by little: every note once, at its moment, and never many at a time', () => {
    // An hour of notes, eight a second.
    const events = steady(28_800, 0.125);
    const { end } = playSequence(events, { ...plain, startIn: 1 });
    expect(end).toBeCloseTo(1 + 28_799 * 0.125 + 0.125 * 0.9, 6);
    let most = 0;
    for (let t = 0; t < 3605; t += 5) {
      until(t);
      most = Math.max(most, waiting(t));
    }
    expect(most).toBeLessThan(165);
    expect(given).toHaveLength(events.length);
    given.forEach((one, i) => {
      expect(one.at).toBeCloseTo(1 + events[i]!.at, 6);
      // Long enough beforehand for a page that is woken only once a second.
      if (one.handed > 0) expect(one.at - one.handed).toBeGreaterThan(1.5);
    });
  });

  it('hands over the next two seconds however much is in them', () => {
    playSequence(steady(4000, 0.005), plain);
    for (let t = 0; t < 17; t += 1) {
      until(t);
      const last = Math.max(...given.map(({ at }) => at));
      expect(last - t).toBeGreaterThan(1.65);
    }
  });

  it('takes the notes in any order', () => {
    const events = steady(1000, 0.1);
    const roll = dice(3);
    const mixed = events
      .map((event) => ({ event, by: roll() }))
      .sort((a, b) => a.by - b.by)
      .map(({ event }) => event);
    const heard: number[] = [];
    playSequence(mixed, { ...plain, startIn: 0, onNote: (i) => heard.push(mixed[i]!.at) });
    until(120);
    expect(given.map(({ at }) => Math.round(at * 1000))).toEqual(
      events.map(({ at }) => Math.round(at * 1000)),
    );
    expect(heard).toEqual(events.map(({ at }) => at));
  });

  it('says of every note when it sounds, and when all is over', () => {
    const events = steady(600, 0.25);
    const told: number[] = [];
    let ended: number | null = null;
    const { end } = playSequence(events, {
      ...plain,
      startIn: 0.5,
      onNote: (i) => told.push(page.now - (0.5 + events[i]!.at)),
      onEnd: () => (ended = page.now),
    });
    until(end - 0.1);
    expect(told).toHaveLength(600);
    expect(Math.max(...told.map(Math.abs))).toBeLessThan(0.002);
    expect(ended).toBeNull();
    until(end + 1);
    expect(ended).toBeGreaterThan(end);
    expect(ended).toBeLessThan(end + 0.1);
  });

  it('after a standstill it goes on where the music is by now, and leaves out what is over', () => {
    const events = steady(2000, 0.1);
    const heard: number[] = [];
    playSequence(events, { ...plain, startIn: 0, onNote: (i) => heard.push(i) });
    until(5);
    const before = given.length;
    expect(before).toBeGreaterThan(200);
    // The page stands still for forty seconds: the music goes on, and nothing in the page does.
    page.now = 45;
    until(46);
    const since = given.slice(before);
    // Nobody hears the notes of the last half minute in one heap.
    expect(since.filter(({ at }) => at < 45.05).length).toBeLessThan(4);
    expect(since.filter(({ at }) => at > 45.05 && at < 59.95)).toHaveLength(149);
    // The cursor passes the ones that were missed all the same.
    expect(heard).toEqual(events.flatMap(({ at }, i) => (at <= 46 ? [i] : [])));
  });

  it('is silent once it is stopped, and tells nothing any more', () => {
    const told: number[] = [];
    let ended = false;
    const playing = playSequence(steady(3000, 0.1), {
      ...plain,
      onNote: (i) => told.push(i),
      onEnd: () => (ended = true),
    });
    until(20);
    const [handed, heard] = [given.length, told.length];
    playing.stop();
    playing.stop();
    until(400);
    expect(given).toHaveLength(handed);
    expect(told).toHaveLength(heard);
    expect(ended).toBe(false);
    expect(page.timers.size).toBe(0);
  });

  it('with nothing to play it is over at once', () => {
    let ended = 0;
    playSequence([], { onEnd: () => (ended += 1) });
    until(1);
    expect(ended).toBe(1);
    expect(page.timers.size).toBe(0);
  });
});
