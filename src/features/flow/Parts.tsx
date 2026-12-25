// A long flow is heard and learned a few bars at a time.

export interface Part {
  /** The first bar, from 0, and how many there are. */
  from: number;
  count: number;
}

/** The parts of so many bars: two bars each, or four where there would be too many. */
export function partsOf(bars: number): Part[] {
  const size = bars > 8 ? 4 : 2;
  return Array.from({ length: Math.ceil(bars / size) }, (_, i) => ({
    from: i * size,
    count: Math.min(size, bars - i * size),
  }));
}

export const partName = ({ from, count }: Part) =>
  count === 1 ? `Bar ${from + 1}` : `Bars ${from + 1} to ${from + count}`;

export function Parts(props: {
  bars: number;
  part: Part | null;
  disabled?: boolean;
  onPick: (part: Part | null) => void;
}) {
  const { bars, part, disabled = false, onPick } = props;
  const chip = (one: Part | null, words: string, id: string) => (
    <button
      type="button"
      class={`chip${one?.from === part?.from ? ' on' : ''}`}
      aria-pressed={one?.from === part?.from}
      disabled={disabled}
      onClick={() => onPick(one)}
      data-testid={id}
    >
      {words}
    </button>
  );
  return (
    <div class="tempo-row flow-parts" role="group" aria-label="Which bars">
      {chip(null, 'All of it', 'part-all')}
      {partsOf(bars).map((one) => chip(one, partName(one), `part-${one.from}`))}
    </div>
  );
}
