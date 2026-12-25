// The program that runs beside the page (see ear.ts). It waits to be asked for
// a piece of work, does it, and tells what came out.

import { Ear, type Work, type Works } from './ear';

/** What the page asks. The first thing that it sends is the numbers of the network. */
export type Asked =
  | { numbers: Float32Array }
  | { [W in Work]: { id: number; work: W; given: Works[W]['given'] } }[Work];

/** What it gets for an answer. */
export type Told =
  { isReady: true } | { id: number; made: Works[Work]['made'] } | { id: number; failed: string };

/** The page, seen from here. */
const page = self as unknown as {
  onmessage: (event: MessageEvent<Asked>) => void;
  postMessage(told: Told, given: Transferable[]): void;
};

/** The memory in which a result lies, where that is much: it is handed over instead of being copied. */
function memoryOf(work: Work, made: Works[Work]['made']): Transferable[] {
  if (work !== 'stretch') return [];
  const { sounds, begins } = made as Works['stretch']['made'];
  return [sounds.buffer, begins.buffer];
}

let ear: Ear | null = null;

page.onmessage = ({ data }) => {
  if ('numbers' in data) {
    ear = new Ear(data.numbers);
    page.postMessage({ isReady: true }, []);
    return;
  }
  const { id, work, given } = data;
  try {
    const made = ear!.do(work, given as never);
    page.postMessage({ id, made }, memoryOf(work, made));
  } catch (error) {
    page.postMessage({ id, failed: error instanceof Error ? error.message : String(error) }, []);
  }
};
