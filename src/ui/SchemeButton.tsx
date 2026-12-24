import { flipScheme, isDark } from '../app/theme';

/** Where the eight rays of the sun point, in degrees. */
const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];

/** Flips the app between light and dark. It stands in the same corner of every page. */
export function SchemeButton() {
  const words = isDark.value ? 'Switch to light' : 'Switch to dark';
  return (
    <button
      type="button"
      class="corner scheme"
      aria-label={words}
      title={words}
      onClick={() => void flipScheme()}
      data-testid="flip-scheme"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {isDark.value ? (
          <>
            <circle cx="12" cy="12" r="4.4" />
            {RAYS.map((turn) => (
              <path d="M12 1.8v2.9" transform={`rotate(${turn} 12 12)`} />
            ))}
          </>
        ) : (
          <path d="M20.3 14.6A8.7 8.7 0 0 1 9.4 3.7a8.7 8.7 0 1 0 10.9 10.9Z" />
        )}
      </svg>
    </button>
  );
}
