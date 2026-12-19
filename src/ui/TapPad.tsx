import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { taps } from '../input/hub';

/** Keys of the computer keyboard that tap: the space bar, and F and J for two fingers taking turns on quick rhythms. */
const TAP_KEYS = new Set([' ', 'f', 'j']);

/**
 * A big button for marking moments in time. A tap is stamped with the time
 * the finger or key went down as the device reported it, not the (later)
 * moment the page got round to hearing about it.
 */
export function TapPad(props: { disabled?: boolean; label?: string }) {
  const [down, setDown] = useState(false);
  const timer = useRef(0);
  const flash = () => {
    setDown(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setDown(false), 90);
  };

  useLayoutEffect(() => {
    if (props.disabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (!TAP_KEYS.has(event.key.toLowerCase())) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      // Without this the space bar would also press whichever button has the focus, and scroll the page.
      event.preventDefault();
      taps.emit({ t: event.timeStamp || performance.now(), source: 'keys' });
      flash();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [props.disabled]);

  useLayoutEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <button
      type="button"
      class={`tap-pad${down ? ' down' : ''}`}
      data-testid="tap-pad"
      disabled={props.disabled}
      onPointerDown={(event) => {
        event.preventDefault();
        taps.emit({ t: event.timeStamp || performance.now(), source: 'pad' });
        flash();
      }}
    >
      {props.label ?? 'Tap'}
    </button>
  );
}
