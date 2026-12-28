// The signs that every player of music has. They need no word beside them. What
// a button with nothing but such a sign on it does is still said to those who
// cannot see it, and to a pointer that rests on it.

import type { ComponentChildren, JSX, Ref } from 'preact';

const SIGNS = {
  play: 'M8 5.2v13.6L19 12z',
  pause: 'M7 5.2h3.4v13.6H7zM13.6 5.2H17v13.6h-3.4z',
  stop: 'M6.6 6.6h10.8v10.8H6.6z',
  start: 'M5.4 5.2h2.7v13.6H5.4zM19.4 5.2v13.6L8.9 12z',
} as const;

export type SignName = keyof typeof SIGNS;

export const Sign = ({ of }: { of: SignName }) => (
  <svg class="play-sign" viewBox="0 0 24 24" aria-hidden="true">
    <path d={SIGNS[of]} />
  </svg>
);

type Own = Omit<JSX.IntrinsicElements['button'], 'type' | 'children' | 'title' | 'ref'> & {
  /** What is heard, where that has to be said. It stands on the button in place of the sign. */
  words?: ComponentChildren;
  /** Holds the button itself, for whoever wants to put the focus on it. */
  at?: Ref<HTMLButtonElement>;
};

/** A button that plays, holds, ends or goes back, and nothing else. `says` is what it does, in words. */
export function SignButton(props: Own & { sign: SignName; says: string }) {
  const { sign, says, words, at = null, class: own = '', ...rest } = props;
  return words ? (
    <button type="button" {...rest} ref={at} class={own}>
      {words}
    </button>
  ) : (
    <button
      type="button"
      {...rest}
      ref={at}
      class={`play-button ${own}`}
      aria-label={says}
      title={says}
    >
      <Sign of={sign} />
    </button>
  );
}

/** Plays something, and ends it while it plays. */
export const PlayButton = ({
  isOn,
  says = 'Hear it',
  words,
  ...rest
}: Own & { isOn: boolean; says?: string }) => (
  <SignButton
    {...rest}
    sign={isOn ? 'stop' : 'play'}
    says={isOn ? 'Stop' : says}
    words={!isOn && words}
  />
);
