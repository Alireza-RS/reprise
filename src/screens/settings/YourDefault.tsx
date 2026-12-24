import { useEffect, useState } from 'preact/hooks';
import { plural } from '../../app/format';
import { saveDefault, savedDefault } from '../../app/defaults';
import { DEFAULT_PREFS, type Prefs } from '../../app/prefs';
import { differing, settingsOf, usable, type Setting } from '../../app/settings';
import { docsVersion, prefs } from '../../app/state';
import { choose } from '../../app/draft';

/** How many settings are named before the rest are only counted. */
const NAMED = 4;

function names(list: readonly Setting[]): string {
  const said = list.slice(0, NAMED).map((setting) => setting.name);
  if (list.length > NAMED) said.push(`and ${list.length - NAMED} more`);
  return said.join(', ');
}

/** The settings as a whole: kept as the learner's default, gone back to, or put back to how they came. */
export function YourDefault() {
  const [saved, setSaved] = useState<Partial<Prefs> | null>(null);
  /** The settings before the last change made here. */
  const [before, setBefore] = useState<Partial<Prefs> | null>(null);
  const version = docsVersion.value;
  useEffect(() => {
    let live = true;
    void savedDefault().then((found) => {
      if (live) setSaved(found && settingsOf(usable({ ...DEFAULT_PREFS, ...found })));
    });
    return () => {
      live = false;
    };
  }, [version]);

  const present = settingsOf(prefs.value);
  const original = settingsOf(DEFAULT_PREFS);
  const fromSaved = saved ? differing(present, saved) : [];
  const fromOriginal = differing(present, original);
  const putBack = (to: Partial<Prefs>) => {
    setBefore(present);
    void choose(to);
  };

  return (
    <section class="card" data-testid="your-default">
      <h2>Your default</h2>
      <p data-testid="default-state">
        {!saved
          ? 'None is saved yet. Save the settings as they are now, and you can try others and come back.'
          : fromSaved.length === 0
            ? 'Everything is as you saved it.'
            : `${plural(fromSaved.length, 'setting')} ${fromSaved.length === 1 ? 'differs' : 'differ'} from what you saved: ${names(fromSaved)}.`}
      </p>
      <div class="row">
        <button
          type="button"
          disabled={saved !== null && fromSaved.length === 0}
          onClick={() => {
            setBefore(null);
            void saveDefault();
          }}
          data-testid="default-save"
        >
          Save as my default
        </button>
        {saved && (
          <button
            type="button"
            disabled={fromSaved.length === 0}
            onClick={() => putBack(saved)}
            data-testid="default-restore"
          >
            Back to my default
          </button>
        )}
        <button
          type="button"
          class="quiet"
          disabled={fromOriginal.length === 0}
          onClick={() => putBack(original)}
          data-testid="default-original"
        >
          Original settings
        </button>
        {before && differing(present, before).length > 0 && (
          <button
            type="button"
            class="primary"
            onClick={() => {
              void choose(before);
              setBefore(null);
            }}
            data-testid="default-undo"
          >
            Undo
          </button>
        )}
      </div>
    </section>
  );
}
