import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// When the app asks for the piano's recordings, and whom. The file itself is
// the host's business (tests/piano-file.test.ts): here the host is a stand-in
// that says what it was asked, and the browser's decoder is another.

/** What the host was asked: whether another site might be asked for the file. */
let asked: boolean[] = [];
/** What it answers: the file is there, it is not, or it takes a while to say so. */
let answer: (mayAsk: boolean) => Promise<ArrayBuffer>;

const NOTE: { when: number; dur: number; gain: number; target: AudioNode } = {
  when: 0,
  dur: 1,
  gain: 0.28,
  target: {} as AudioNode,
};
/** Nothing of it is touched while there is no piano. */
const NO_CONTEXT = {} as BaseAudioContext;

async function freshPiano() {
  vi.resetModules();
  const host = await import('../src/app/host');
  host.configureHost({
    piano: (mayAsk) => {
      asked.push(mayAsk);
      return answer(mayAsk);
    },
  });
  return import('../src/audio/piano');
}

const there = () => Promise.resolve(new ArrayBuffer(8));
const missing = () => Promise.reject(new Error('Not there'));
/** Lets everything that is waiting for an answer go on. */
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  asked = [];
  answer = there;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal(
    'OfflineAudioContext',
    class {
      async decodeAudioData() {
        // Three minutes of silence, as long as the real file.
        const samples = new Float32Array(48000 * 180);
        return { sampleRate: 48000, getChannelData: () => samples };
      }
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the piano is asked for', () => {
  it('once, however often it is wanted while it is on its way or there', async () => {
    const { fetchPiano } = await freshPiano();
    await Promise.all([fetchPiano(false), fetchPiano(), fetchPiano()]);
    await fetchPiano();
    expect(asked).toEqual([false]);
  });

  it('only where the app lies as long as nobody wants to hear a note, and of other sites after that', async () => {
    const { fetchPiano, strikePiano } = await freshPiano();
    answer = (mayAsk) => (mayAsk ? there() : missing());
    await expect(fetchPiano(false)).rejects.toThrow('Not there');
    await expect(fetchPiano(false)).rejects.toThrow('Not there');
    expect(asked).toEqual([false, false]);
    // A note is to sound. It has no piano yet, and brings it.
    expect(strikePiano(NO_CONTEXT, 440, NOTE)).toBeNull();
    await settle();
    expect(asked).toEqual([false, false, true]);
    await fetchPiano();
    expect(asked).toEqual([false, false, true]);
  });

  it('of other sites as well when a note is wanted while it is still looked for where the app lies', async () => {
    const { fetchPiano } = await freshPiano();
    let sayMissing = () => {};
    answer = (mayAsk) =>
      mayAsk
        ? there()
        : new Promise((_, reject) => (sayMissing = () => reject(new Error('Not there'))));
    const early = fetchPiano(false);
    early.catch(() => undefined);
    const wanted = fetchPiano();
    const again = fetchPiano();
    expect(asked).toEqual([false]);
    sayMissing();
    await expect(early).rejects.toThrow('Not there');
    await wanted;
    await again;
    expect(asked).toEqual([false, true]);
  });

  it('not with every note of a piece where it cannot be had: again after twenty seconds, and at once by whoever starts a piece', async () => {
    const { fetchPiano, strikePiano, withPiano } = await freshPiano();
    answer = missing;
    await expect(fetchPiano()).rejects.toThrow('Not there');
    expect(asked).toEqual([true]);
    for (let note = 0; note < 30; note += 1) {
      expect(strikePiano(NO_CONTEXT, 440, NOTE)).toBeNull();
      await vi.advanceTimersByTimeAsync(500);
    }
    // Fifteen seconds of notes, and nobody was asked again.
    expect(asked).toEqual([true]);
    await vi.advanceTimersByTimeAsync(5100);
    strikePiano(NO_CONTEXT, 440, NOTE);
    strikePiano(NO_CONTEXT, 440, NOTE);
    await settle();
    expect(asked).toEqual([true, true]);
    strikePiano(NO_CONTEXT, 440, NOTE);
    await settle();
    expect(asked).toEqual([true, true]);

    // Somebody presses "play": that is asked at once, and the piece begins when the answer is there.
    let begun = 0;
    withPiano(() => {
      begun += 1;
      return { stop: () => undefined };
    });
    expect(asked).toEqual([true, true, true]);
    expect(begun).toBe(0);
    await settle();
    expect(begun).toBe(1);
  });

  it('by the first note again where it was only not found beside the app', async () => {
    const { fetchPiano, strikePiano } = await freshPiano();
    answer = missing;
    await expect(fetchPiano(false)).rejects.toThrow('Not there');
    strikePiano(NO_CONTEXT, 440, NOTE);
    await settle();
    expect(asked).toEqual([false, true]);
  });

  it('anew after it was put away, at once', async () => {
    const { dropPiano, fetchPiano, strikePiano } = await freshPiano();
    answer = missing;
    await expect(fetchPiano()).rejects.toThrow('Not there');
    dropPiano();
    answer = there;
    strikePiano(NO_CONTEXT, 440, NOTE);
    await settle();
    expect(asked).toEqual([true, true]);
    await fetchPiano();
    expect(asked).toEqual([true, true]);
  });

  it('and a piece that waits for it begins without it after three seconds, once', async () => {
    const { withPiano } = await freshPiano();
    let arrive = () => {};
    answer = () => new Promise((resolve) => (arrive = () => resolve(new ArrayBuffer(8))));
    let begun = 0;
    withPiano(() => {
      begun += 1;
      return { stop: () => undefined };
    });
    await vi.advanceTimersByTimeAsync(2900);
    expect(begun).toBe(0);
    await vi.advanceTimersByTimeAsync(200);
    expect(begun).toBe(1);
    arrive();
    await settle();
    expect(begun).toBe(1);
  });
});
