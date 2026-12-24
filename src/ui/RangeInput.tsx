interface RangeInputProps {
  min: number;
  max: number;
  step: number;
  value: number;
  class?: string;
  'aria-label'?: string;
  'aria-valuetext'?: string;
  'data-testid': string;
  /** At every step while it is moved. */
  onInput: (event: Event) => void;
  /** Once it is let go. */
  onChange?: (event: Event) => void;
}

/**
 * A slider. Its groove is filled as far as the knob, which a stylesheet cannot
 * know by itself, so it is told how far along the knob stands: from 0 to 1.
 */
export function RangeInput(props: RangeInputProps) {
  const share = (props.value - props.min) / (props.max - props.min);
  return <input {...props} type="range" style={{ '--share': share }} />;
}
