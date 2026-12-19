// The metronome's brain, with no sound in it.
//
// A browser has two clocks. The page's timers (setTimeout) are loose: they
// can fire tens of milliseconds late, and much later when the tab is busy.
// The sound card's clock is exact to a single sample. A metronome that makes
// each click when a timer fires would wobble with the timer.
//
// So the timer is only used to wake up often and look a short way ahead.
// Every beat that falls inside the look-ahead is handed to the sound clock
// with its exact time, once. The timer can be early or late by a lot; as
// long as it wakes before the look-ahead runs out, every click lands on the
// sample it was meant for. (This is the pattern Chris Wilson described in
// "A Tale of Two Clocks".)
//
// This class does the handing out. It knows nothing about browsers, so it
// can be tested with a pretend timer that is as ragged as we like.

export interface Beat {
  /** 0 for the first beat. */
  index: number;
  /** When it falls, in seconds on the caller's clock. */
  time: number;
  /** Bar number from 0, and the beat's place in its bar from 0. */
  bar: number;
  inBar: number;
  /** True when the caller asked too late for this beat to be sounded on time. */
  late: boolean;
}

export class BeatClock {
  private bpmNow: number;
  /** Index and time of the beat the present tempo is counted from. */
  private anchorIndex = 0;
  private anchorTime: number;
  private nextIndex = 0;

  constructor(
    start: number,
    bpm: number,
    readonly beatsPerBar: number,
    /** Stop after this many beats. Leave out for a metronome that runs until stopped. */
    readonly limit = Infinity,
  ) {
    this.anchorTime = start;
    this.bpmNow = bpm;
  }

  get bpm(): number {
    return this.bpmNow;
  }

  /** True once every beat up to the limit has been handed out. */
  get done(): boolean {
    return this.nextIndex >= this.limit;
  }

  /** When beat `index` falls, if the tempo stays as it is. */
  timeOf(index: number): number {
    return this.anchorTime + ((index - this.anchorIndex) * 60) / this.bpmNow;
  }

  /**
   * Changes the tempo. The next beat stays where it was already promised;
   * the gap after it is the first one at the new tempo.
   */
  setTempo(bpm: number): void {
    if (bpm === this.bpmNow || !(bpm > 0)) return;
    const next = this.timeOf(this.nextIndex);
    this.anchorIndex = this.nextIndex;
    this.anchorTime = next;
    this.bpmNow = bpm;
  }

  /**
   * Every beat that falls before `now + ahead` and has not been handed out
   * yet. Each beat is returned exactly once, however unevenly this is called.
   */
  due(now: number, ahead: number): Beat[] {
    const out: Beat[] = [];
    while (this.nextIndex < this.limit) {
      const time = this.timeOf(this.nextIndex);
      if (time >= now + ahead) break;
      out.push({
        index: this.nextIndex,
        time,
        bar: Math.floor(this.nextIndex / this.beatsPerBar),
        inBar: this.nextIndex % this.beatsPerBar,
        late: time < now,
      });
      this.nextIndex += 1;
    }
    return out;
  }
}
