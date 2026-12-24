import { useState } from 'preact/hooks';
import { APP_NAME, APP_VERSION, BUILD_TIME } from '../../app/brand';
import { HOST, opening, type OpensIn } from '../../app/host';
import { href } from '../../app/router';

/** Where the app opens, for a host that offers a choice. */
function OpeningCard() {
  const choice = opening();
  const [value, setValue] = useState<OpensIn>(choice?.get() ?? 'tab');
  if (!choice) return null;
  const pick = (next: OpensIn) => {
    setValue(next);
    void choice.set(next);
  };
  return (
    <section class="card" data-testid="opening-card">
      <h2>Where it opens</h2>
      <div class="stack">
        <label>
          <input
            type="radio"
            name="opens-in"
            checked={value === 'tab'}
            onChange={() => pick('tab')}
            data-testid="opens-in-tab"
          />
          In a tab among your notes
        </label>
        <label>
          <input
            type="radio"
            name="opens-in"
            checked={value === 'window'}
            onChange={() => pick('window')}
            data-testid="opens-in-window"
          />
          In a window of its own
        </label>
      </div>
      <p class="small muted">
        This is what the icon in the strip on the left does from now on. Obsidian has to stay open
        behind a window of its own.
      </p>
    </section>
  );
}

/** Where the app opens, and what it is. */
export function ThisApp() {
  return (
    <>
      <OpeningCard />
      <section class="card">
        <h2>About</h2>
        <p class="small">
          {APP_NAME} version {APP_VERSION}
          {BUILD_TIME
            ? `, built ${new Date(BUILD_TIME).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}`
            : ''}
          .{' '}
          {HOST === 'obsidian'
            ? 'Everything runs inside Obsidian, and your record is kept in your vault. Nothing you play, sing or type is sent anywhere, unless you use one of the look-ups that say they fetch from another site.'
            : 'Everything runs in this browser. Nothing you play, sing or type leaves the device unless you save a file yourself, or use one of the look-ups that say they fetch from another site.'}
        </p>
        <p class="small">
          <a href={href('about')}>What this app can and cannot know</a>
        </p>
      </section>
    </>
  );
}
