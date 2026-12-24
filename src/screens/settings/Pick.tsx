/** One of several that exclude each other, as a button. */
export function Pick(props: { on: boolean; label: string; testId: string; onPick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      class={`chip${props.on ? ' on' : ''}`}
      aria-checked={props.on}
      onClick={props.onPick}
      data-testid={props.testId}
    >
      {props.label}
    </button>
  );
}
