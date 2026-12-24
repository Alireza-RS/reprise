import { href } from '../app/router';

/** A wheel with eight teeth. */
export function Gear() {
  return (
    <svg class="gear" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M10.1 4.9L10.3 1.7L13.7 1.7L13.9 4.9L15.7 5.6L18 3.5L20.5 6L18.4 8.3L19.1 10.1L22.3 10.3L22.3 13.7L19.1 13.9L18.4 15.7L20.5 18L18 20.5L15.7 18.4L13.9 19.1L13.7 22.3L10.3 22.3L10.1 19.1L8.3 18.4L6 20.5L3.5 18L5.6 15.7L4.9 13.9L1.7 13.7L1.7 10.3L4.9 10.1L5.6 8.3L3.5 6L6 3.5L8.3 5.6Z" />
      <circle cx="12" cy="12" r="3.1" />
    </svg>
  );
}

/** The way to the settings, in the same corner of every page. */
export function SettingsButton() {
  return (
    <a
      class="button corner"
      href={href('settings')}
      aria-label="Settings"
      title="Settings"
      data-testid="to-settings"
    >
      <Gear />
    </a>
  );
}
