// What is said about a whole song that was played without going back.

import { plural } from '../../app/format';
import { atTarget } from '../../engine/time/tempo';
import type { Through } from '../../engine/time/through';

export function ThroughWords(props: {
  through: Through;
  bpm: number;
  /** The tempo the song is marked at. */
  target: number;
  title: string;
}) {
  const { through, bpm, target, title } = props;
  const { right, total, needed, stop } = through;
  const notes = `${right} of ${total} notes were right and in time`;
  if (through.isThrough)
    return (
      <>
        <strong>{title}, from the first note to the last, without stopping.</strong> At {bpm}
        {atTarget(bpm, target)
          ? ', the speed it is marked at'
          : `, and it is marked at ${target}`}.{' '}
        {right === total ? 'Every note was right and in time.' : `${notes}.`}
      </>
    );
  if (stop)
    return (
      <>
        {stop.isEnd
          ? `It broke off in bar ${stop.bar} and was not taken up again.`
          : `It stopped in bar ${stop.bar}: for ${plural(stop.beats, 'beat')} nothing was played.`}{' '}
        When something goes wrong, leave it behind. Read on along with the beat, and come in at the
        next note you are sure of.
      </>
    );
  return (
    <>
      You kept going to the end, and that is the hard part. {notes}. From {needed} on it counts. A
      slower tempo gives each of them more room.
    </>
  );
}
