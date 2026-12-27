// What a piece lacks that plays or is about to: which instruments are still on
// their way, and for which of them the piano stands in. Without this line a
// guitar that has not come yet is just a piano to whoever listens.

import { listed } from '../app/format';
import { lacking, type Fetching, type Lacking } from '../audio/instruments';
import { CALLED } from '../engine/score/players';

/** What a piece that consists of recordings says while they are on their way. */
export function sayFetching({ of, here, failed }: Fetching): string {
  if (failed) return failed;
  return of === 1
    ? 'Fetching its sound.'
    : `Fetching its sound: ${here} of ${of} instruments are here.`;
}

/** The line itself, in words. */
export function sayLacking({ of, coming, failed, isWaiting }: Lacking): string {
  const called = [...coming, ...failed].flatMap((one) => (one === 'drums' ? [] : [CALLED[one]]));
  if (isWaiting) {
    const one = coming[0];
    if (of === 0) return 'Fetching how they sound when they play softly and loudly.';
    if (of === 1 && one) return `Fetching the ${one === 'drums' ? 'drums' : CALLED[one]}.`;
    return `Fetching the instruments: ${of - coming.length - failed.length} of ${of} are here.`;
  }
  const isFailed = failed.length > 0;
  const said: string[] = [];
  if (called.length > 0) {
    const names = listed(called.map((name) => `the ${name}`));
    said.push(
      isFailed
        ? `The piano stands in for ${names}: the recordings could not be fetched.`
        : `The piano stands in for ${names} until the recordings are here.`,
    );
  }
  if ([...coming, ...failed].includes('drums'))
    said.push(
      isFailed
        ? 'The drums are silent: their recordings could not be fetched.'
        : 'The drums are silent until their recordings are here.',
    );
  return said.join(' ');
}

/** For a page on which something plays. Nothing is shown while nothing is missing. */
export function SoundsLine() {
  const now = lacking.value;
  if (!now) return null;
  return (
    <p class="small muted sounds-line" role="status" data-testid="sounds-line">
      {'coming' in now ? sayLacking(now) : sayFetching(now)}
    </p>
  );
}
