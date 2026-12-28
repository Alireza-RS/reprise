// A whole piece on one line, from left to right: what stands where in it,
// where it plays now, and where somebody pressed a button. How something
// stands on the line is told by its filling, and in words beside the line.

import type { Span } from '../../engine/works/excerpt';

export function Strip(props: {
  /** How long the piece is, in seconds. */
  seconds: number;
  /** What stands on the line, and the name of its filling. */
  marks: readonly { span: Span; kind: string }[];
  /** The numbers under the line, and at which second each stands. */
  scale: readonly { at: number; says: string }[];
  /** Where it plays now, in seconds. Null while it does not. */
  where: number | null;
  presses?: readonly number[];
  /** What the line shows, for somebody who cannot see it. */
  label: string;
}) {
  const { seconds, presses = [], where } = props;
  const left = (at: number) => `${(100 * at) / seconds}%`;
  return (
    <div class="plan-box">
      <div
        class="plan"
        role="img"
        aria-label={props.label}
        data-testid="plan"
        data-times={props.marks.length}
      >
        {props.marks.map(({ span, kind }) => (
          <span
            class={`plan-time ${kind}`}
            style={{ left: left(span.from), width: left(span.to - span.from) }}
          />
        ))}
        {presses.map((at) => (
          <span class="plan-press" style={{ left: left(at) }} data-testid="plan-press" />
        ))}
        {where !== null && (
          <span class="plan-now" style={{ left: left(where) }} data-testid="plan-now" />
        )}
      </div>
      <div class="plan-bars small muted" aria-hidden="true">
        {props.scale.map(({ at, says }) => (
          <span style={{ left: left(at) }}>{says}</span>
        ))}
      </div>
    </div>
  );
}
