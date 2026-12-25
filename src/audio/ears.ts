// Those who do the calculating for a recording: small programs that run beside
// the page, one on each part of the processor that is free (see
// engine/transcribe/ear.ts). The page hands them the work and draws what comes
// back, and nothing on it gets stuck meanwhile. Where a browser does not allow
// such programs, the page does the work itself, piece by piece, and draws in
// between: slower, with the same result.

import { inflate } from '../engine/files/zip';
import { Ear, type Work, type Works } from '../engine/transcribe/ear';
import type { Asked, Told } from '../engine/transcribe/worker';

/** Whoever waits for a result when the work is called off gets this. */
export class CalledOff extends Error {
  constructor() {
    super('This is not wanted any more.');
  }
}

/** They cannot be called, because the part of the app that they need is not here. */
export class NoEars extends Error {
  constructor() {
    super(
      'A part of this app could not be fetched. Is this device connected? Load the page anew and try once more.',
    );
  }
}

export interface Ears {
  /** So many of them listen at the same time. */
  readonly count: number;
  do<W extends Work>(work: W, given: Works[W]['given']): Promise<Works[W]['made']>;
  /** Calls everything off. */
  end(): void;
}

/** More of them than this would only wait for each other: they share the memory. */
const MOST = 6;
/** So long one may take to say that it is there, in milliseconds. */
const PATIENCE = 8000;

let numbers: Promise<Float32Array> | null = null;

/** The numbers of the network, unpacked when the first recording is there. */
function theNumbers(): Promise<Float32Array> {
  numbers ??= import('../../borrowed/basic-pitch/numbers.f32?packed').then(
    async ({ default: packed }) => {
      const bytes = Uint8Array.from(atob(packed), (letter) => letter.charCodeAt(0));
      return new Float32Array((await inflate(bytes, 'deflate-raw', 'numbers')).slice().buffer);
    },
  );
  // (A web page fetches them from its own site, which can fail.)
  return numbers.catch(() => {
    numbers = null;
    throw new NoEars();
  });
}

/** One piece of work, and who waits for it. */
interface Job {
  asked: Extract<Asked, { id: number }>;
  done: (made: never) => void;
  failed: (error: Error) => void;
}

/** Starts one and waits until it has its numbers. Null where that does not work. */
async function start(raw: Float32Array): Promise<Worker | null> {
  try {
    const { default: Beside } = await import('../engine/transcribe/worker?worker&inline');
    const one = new Beside({ name: 'ear' });
    const isThere = await new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), PATIENCE);
      const told = (isIt: boolean) => {
        clearTimeout(timer);
        resolve(isIt);
      };
      one.onmessage = () => told(true);
      one.onerror = () => told(false);
      one.postMessage({ numbers: raw } satisfies Asked);
    });
    if (isThere) return one;
    one.terminate();
  } catch {
    // (No such programs here, or not for this page.)
  }
  return null;
}

/** The page itself, for want of helpers. */
function onThisPage(raw: Float32Array): Ears {
  const ear = new Ear(raw);
  let isEnded = false;
  let last: Promise<unknown> = Promise.resolve();
  return {
    count: 1,
    do(work, given) {
      const made = last.then(async () => {
        // The page gets its turn before each piece.
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (isEnded) throw new CalledOff();
        return ear.do(work, given);
      });
      last = made.catch(() => undefined);
      return made;
    },
    end: () => (isEnded = true),
  };
}

/** Calls them together: as many as asked for, or as many as there is room for. */
export async function theEars(wanted?: number): Promise<Ears> {
  const raw = await theNumbers();
  const room = Math.max(1, Math.min(MOST, (navigator.hardwareConcurrency || 2) - 1));
  const count = wanted ?? room;
  const all = (await Promise.all(Array.from({ length: count }, () => start(raw)))).filter(
    (one): one is Worker => one !== null,
  );
  if (all.length === 0) return onThisPage(raw);

  const waiting: Job[] = [];
  const free = [...all];
  const busy = new Map<Worker, Job>();
  let made = 0;
  let isEnded = false;

  const next = () => {
    while (free.length > 0 && waiting.length > 0) {
      const one = free.shift()!;
      const job = waiting.shift()!;
      busy.set(one, job);
      one.postMessage(job.asked);
    }
  };
  const over = (one: Worker, tell: (job: Job) => void) => {
    const job = busy.get(one);
    busy.delete(one);
    free.push(one);
    if (job) tell(job);
    next();
  };
  for (const one of all) {
    one.onmessage = ({ data }: MessageEvent<Told>) =>
      over(one, (job) => {
        if ('failed' in data) job.failed(new Error(data.failed));
        else if ('made' in data) job.done(data.made as never);
      });
    one.onerror = (event) => over(one, (job) => job.failed(new Error(event.message)));
  }
  return {
    count: all.length,
    do: (work, given) =>
      new Promise((done, failed) => {
        if (isEnded) return failed(new CalledOff());
        const asked = { id: (made += 1), work, given } as Job['asked'];
        waiting.push({ asked, done, failed });
        next();
      }),
    end() {
      isEnded = true;
      for (const one of all) one.terminate();
      for (const job of [...busy.values(), ...waiting.splice(0)]) job.failed(new CalledOff());
      busy.clear();
    },
  };
}
