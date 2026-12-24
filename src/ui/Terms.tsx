import type { SongTerms } from '../engine/songs/library';

/** Where a song came from and what may be done with it, as its library asks to be told. */
export function Terms({ terms }: { terms: SongTerms }) {
  return (
    <p class="small muted" data-testid="terms">
      From {terms.library}, {terms.licence}.{terms.credit ? ` Typed in by ${terms.credit}.` : ''}{' '}
      {terms.url && (
        <a href={terms.url} target="_blank" rel="noreferrer">
          Its page there
        </a>
      )}
    </p>
  );
}
