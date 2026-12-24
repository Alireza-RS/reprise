import { namesIn } from '../engine/music/notes';
import { isLoose, type MatchResult } from '../engine/time/match';
import type { Timeline } from '../engine/time/timeline';

/** "1", "2", "+" for the half beat, "e" and "a" for the quarters of a beat: how a musician counts. */
export function countLabel(beatInBar: number): string {
  const whole = Math.floor(beatInBar + 1e-6);
  const part = beatInBar - whole;
  if (part < 0.01) return String(whole + 1);
  if (Math.abs(part - 0.5) < 0.01) return '+';
  if (Math.abs(part - 0.25) < 0.01) return 'e';
  if (Math.abs(part - 0.75) < 0.01) return 'a';
  return '·';
}

export function signedMs(ms: number): string {
  const rounded = Math.round(ms);
  if (rounded === 0) return 'on the click';
  return `${Math.abs(rounded)} ms ${rounded < 0 ? 'early' : 'late'}`;
}

/**
 * One run, note by note. Each note is a box with the click at its middle: a
 * dot left of the middle was early, right of it late, and the box is as wide
 * as the room the note had. An empty box is a note that was left out.
 */
export function TimingStrip(props: { timeline: Timeline; match: MatchResult }) {
  const { timeline, match } = props;
  const nameOf = namesIn(timeline.hasFlats ? -1 : 0);
  const hit = new Map(match.hits.map((h) => [h.onset, h]));
  const wrong = new Map(match.wrongPitch.map((w) => [w.onset, w]));
  const extraAfter = new Map<number, number>();
  for (const x of match.extras) {
    const key = x.onset ?? -1;
    extraAfter.set(key, (extraAfter.get(key) ?? 0) + 1);
  }
  const summary =
    `${match.hits.length} of ${match.total} notes in time` +
    (match.missed.length > 0 ? `, ${match.missed.length} left out` : '') +
    (match.wrongPitch.length > 0 ? `, ${match.wrongPitch.length} wrong` : '') +
    (match.extras.length > 0 ? `, ${match.extras.length} extra` : '');

  return (
    <div
      class="timing-strip"
      role="img"
      aria-label={summary}
      data-testid="timing-strip"
      data-hits={match.hits.length}
      data-missed={match.missed.length}
      data-wrong-pitch={match.wrongPitch.length}
      data-extras={match.extras.length}
      data-total={match.total}
      data-window={Math.round(match.windowMs)}
      data-median={match.medianError === null ? '' : match.medianError.toFixed(1)}
      data-spread={match.spread === null ? '' : match.spread.toFixed(1)}
    >
      {timeline.onsets.map((onset, i) => {
        const h = hit.get(i);
        const w = wrong.get(i);
        const error = h?.error ?? w?.error ?? null;
        const firstOfBar = i === 0 || timeline.onsets[i - 1]!.bar !== onset.bar;
        const inBar =
          ((onset.beat % timeline.beatsPerBar) + timeline.beatsPerBar) % timeline.beatsPerBar;
        const state = h ? (isLoose(Math.abs(h.error)) ? 'far' : 'hit') : w ? 'wrong' : 'missed';
        const title = h
          ? signedMs(h.error)
          : w
            ? `${nameOf(w.got)} played; the note is ${onset.name ?? ''}`
            : 'left out';
        return (
          <span
            class={`timing-cell ${state}${firstOfBar ? ' bar-start' : ''}`}
            title={title}
            data-state={state}
            data-error={error === null ? '' : error.toFixed(1)}
          >
            <span class="timing-track">
              {error !== null && (
                <span
                  class="timing-dot"
                  style={{
                    left: `${50 + Math.max(-1, Math.min(1, error / match.windowMs)) * 46}%`,
                  }}
                />
              )}
            </span>
            <span class="timing-label">
              {/* A wrong note shows what was played, with a cross: the colour is not the only sign. */}
              {w ? `✗${nameOf(w.got, { octave: false })}` : countLabel(inBar)}
            </span>
            {(extraAfter.get(i) ?? 0) > 0 && (
              <span class="timing-extra" title="A tap that belongs to no note">
                +{extraAfter.get(i)}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}
