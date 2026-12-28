// What a sung passage showed, said so that something can be done about it:
// what was heard, why that happens, and what to try next.

import type { ComponentChildren } from 'preact';
import { plural } from '../../app/format';
import { noteName } from '../../engine/music/notes';
import type { SungFinding } from '../../engine/voice/findings';
import type { SungTarget } from '../../engine/voice/sung';
import { To } from '../../ui/To';
import { awayWords } from './words';

const round = (cents: number, to = 5) => to * Math.round(Math.abs(cents) / to);

const nameOf = ({ midi, name }: Pick<SungTarget, 'midi' | 'name'>) => name ?? noteName(midi);

function words(finding: SungFinding, targets: readonly SungTarget[]): ComponentChildren {
  switch (finding.kind) {
    case 'faint':
      return finding.heard === 0 ? (
        <>
          <strong>The microphone heard no voice.</strong> Sing a little louder or nearer to it.{' '}
          <To at="setup" /> shows whether it hears you at all.
        </>
      ) : (
        <>
          <strong>
            Only {finding.heard} of {finding.of} notes reached the microphone.
          </strong>{' '}
          Sing a little louder, or nearer to it. What is not heard is not judged.
        </>
      );
    case 'other-key':
      return (
        <>
          <strong>You had the tune, {awayWords(finding.semitones)} than it was asked for.</strong> A
          tune is the distances between its notes, and those were yours. What was missing is the
          first note, since all the others are measured from it. It sounds during the count-in: hum
          along until the two agree.
        </>
      );
    case 'level':
      return (
        <>
          <strong>
            The tune covers {plural(Math.round(finding.asked), 'semitone')}, and your voice stayed
            within {plural(Math.max(1, Math.round(finding.sung)), 'semitone')}.
          </strong>{' '}
          Hear it once more and draw its ups and downs in the air with a hand. Then sing it and let
          the voice go as far as the hand did, further than feels right.
        </>
      );
    case 'all-off':
      return (
        <>
          <strong>
            All of it lay about {round(finding.cents)} cents {finding.cents < 0 ? 'low' : 'high'},
            evenly.
          </strong>{' '}
          So the distances are right and only the first note was not. Give it more time in the
          count-in, and {finding.cents < 0 ? 'let it rise' : 'let it sink'} until it melts into the
          one you hear.
        </>
      );
    case 'drift':
      return (
        <>
          <strong>
            Your key {finding.cents < 0 ? 'sank' : 'rose'} by about {round(finding.cents)} cents
            from the beginning to the end.
          </strong>{' '}
          Every note is measured from the one before it. When each step{' '}
          {finding.cents < 0
            ? 'down is a little too wide or each step up too small'
            : 'is a little too high'}
          , that adds up. Keep the first note in your head all the way through, and come home to it.
        </>
      );
    case 'jumps': {
      const target = targets[finding.note]!;
      const before = targets[finding.note - 1]!;
      return (
        <>
          <strong>
            {finding.count === 1 ? 'One jump' : `${finding.count} of ${finding.of} jumps`} came out
            too {finding.cents > 0 ? 'short' : 'wide'}, by about {round(finding.cents)} cents
          </strong>
          , most of all {nameOf(before)} to {nameOf(target)}. A step can be felt for. A jump has to
          be heard in the head before it is sung. Stop before it, imagine the note, then go.
        </>
      );
    }
    case 'top-low':
      return (
        <>
          <strong>
            The highest notes, around{' '}
            {nameOf(targets.find((t) => t.midi === finding.midi) ?? finding)}, stayed about{' '}
            {round(finding.cents)} cents low, and the others did not.
          </strong>{' '}
          Take a breath before the climb and do not push. If they still will not come, sing it a
          step lower: that is what singers do.
        </>
      );
    case 'slides':
      return (
        <>
          <strong>
            You slid into {finding.count} of {finding.of} notes from about{' '}
            {round(finding.cents, 10)} cents {finding.cents < 0 ? 'below' : 'above'}.
          </strong>{' '}
          The voice set off before it knew where to. Hear the note first and begin on it. A slide
          that is meant is another thing, and a good one.
        </>
      );
    case 'sags':
      return (
        <>
          <strong>
            {finding.count === 1 ? 'A long note' : `${finding.count} long notes`}{' '}
            {finding.cents < 0 ? 'sank' : 'rose'} by about {round(finding.cents)} cents towards the
            end.
          </strong>{' '}
          {finding.cents < 0
            ? 'The air was running out. Breathe earlier, and begin the phrase softer so that some is left.'
            : 'You pressed to keep it going. Let it go a moment sooner.'}
        </>
      );
    case 'unsteady':
      return (
        <>
          <strong>Held notes swayed by about {round(finding.cents)} cents.</strong> The pitch
          follows the air, so the air was uneven. Sing it as softly as you talk, and let the breath
          flow before each note begins.
        </>
      );
    case 'late':
      return (
        <>
          <strong>
            You came in about {round(finding.ms, 10)} ms {finding.ms > 0 ? 'after' : 'before'} the
            beat.
          </strong>{' '}
          {finding.ms > 0
            ? 'A voice needs a moment to get going. Breathe on the beat before, and have the vowel, not the consonant, land on the click.'
            : 'Let the click come first. Count along inwardly, and sing onto it.'}
        </>
      );
    case 'gaps':
      return (
        <>
          <strong>
            The voice stopped between notes {finding.count} times where the tune goes on.
          </strong>{' '}
          Sing it once on a single “ah”, with the air never stopping, and then put the words back.
        </>
      );
  }
}

interface Found {
  findings: readonly SungFinding[];
  targets: readonly SungTarget[];
}

/** The first thing found, which is the one that explains most of what went wrong. */
export function Finding({ findings: [first], targets }: Found) {
  if (!first) return null;
  return (
    <p data-testid="finding" data-finding={first.kind}>
      {words(first, targets)}
    </p>
  );
}

/** What was found besides. */
export function OtherFindings({ findings, targets }: Found) {
  const others = findings.slice(1);
  if (others.length === 0) return null;
  return (
    <section class="findings" data-testid="other-findings">
      <h3 class="label">What could be heard as well</h3>
      <ul>
        {others.map((finding) => (
          <li data-finding={finding.kind}>{words(finding, targets)}</li>
        ))}
      </ul>
    </section>
  );
}
