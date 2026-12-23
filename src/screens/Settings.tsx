import { useEffect, useRef, useState } from 'preact/hooks';
import { APP_NAME, APP_VERSION, BUILD_TIME } from '../app/brand';
import { readFileText, saveTextFile } from '../app/format';
import { HOST, opening, type OpensIn } from '../app/host';
import { href } from '../app/router';
import { askForDurableStorage, prefs, reloadAll, savePrefs, store, today } from '../app/state';
import { LOOKS, lookOf } from '../app/looks';
import { noteBackupSaved, stopSavingToFolder, vaultStatus, withFolderPutAside } from '../app/vault';
import { BackupError, validateBackup, type ImportResult } from '../store/store';
import { DeviceSettingsOffer, FolderCard } from './RecordFolder';
import { Title } from '../ui/Title';
import { rem } from '../ui/rem';

function mergedText(result: ImportResult): string {
  return `Merged: ${result.eventsAdded} new log entries added, ${result.eventsAlreadyPresent} were already here, ${result.docsUpdated} stored items updated, ${result.blobsAdded} recordings added.`;
}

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

/** Settings, and the backup file that carries the practice record between devices. */
export function SettingsScreen() {
  const picker = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [withRecordings, setWithRecordings] = useState(true);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [durable, setDurable] = useState<boolean | null>(null);
  const [count, setCount] = useState<number | null>(null);

  const refresh = async () => {
    setCount(await store.eventCount());
    try {
      setDurable((await navigator.storage?.persisted?.()) ?? null);
    } catch {
      setDurable(null);
    }
  };
  useEffect(() => void refresh(), []);

  const exportBackup = async () => {
    const file = await store.exportBackup({ includeRecordings: withRecordings });
    let where: string;
    try {
      where = await saveTextFile(`reprise-backup-${today()}.json`, JSON.stringify(file));
    } catch (error) {
      setMessage({ ok: false, text: `The backup could not be saved: ${String(error)}` });
      return;
    }
    await noteBackupSaved();
    setMessage({
      ok: true,
      text: `Saved a backup${where ? ` as ${where},` : ''} with ${file.events.length} log entries, ${file.docs.length} stored items and ${file.blobs.length} recordings.`,
    });
  };

  const onPick = async (event: Event) => {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await readFileText(file));
      if (HOST === 'obsidian') {
        setMessage({ ok: true, text: await bringIn(parsed) });
        return;
      }
      // The folder still holds the record that is being replaced, and would merge it straight back in.
      const folder = mode === 'replace' ? await leaveFolder() : '';
      const result: ImportResult = await store.importBackup(parsed, mode);
      await reloadAll();
      await refresh();
      setMessage({
        ok: true,
        text:
          mode === 'replace'
            ? `Replaced everything here with the backup: ${result.eventsAdded} log entries.${
                folder
                  ? ` Saving to the folder “${folder}” has stopped, because that folder still holds the earlier record and would merge it back in. Its files were left as they are. To save this record, choose a new, empty folder.`
                  : ''
              }`
            : mergedText(result),
      });
    } catch (error) {
      setMessage({
        ok: false,
        text:
          error instanceof BackupError
            ? error.message
            : error instanceof SyntaxError
              ? 'This file is damaged: it is not complete JSON.'
              : String(error),
      });
    }
  };

  /** Merges a backup in, or puts it in place of the record, where the record's folder is always in use. */
  const bringIn = async (parsed: unknown): Promise<string> => {
    if (mode === 'merge') {
      const result = await store.importBackup(parsed, 'merge');
      await reloadAll();
      await refresh();
      return mergedText(result);
    }
    // Checked before anything is moved, so that a damaged file changes nothing.
    validateBackup(parsed);
    let added = 0;
    const aside = await withFolderPutAside(async () => {
      added = (await store.importBackup(parsed, 'replace')).eventsAdded;
      await reloadAll();
    });
    await refresh();
    return `Replaced everything here with the backup: ${added} log entries.${aside ? ` The earlier record was moved to ${aside}.` : ''}`;
  };

  /** Stops saving to the folder, if one is in use. Returns its name, or '' when there was none. */
  const leaveFolder = async (): Promise<string> => {
    const status = vaultStatus.value;
    if (!('name' in status)) return '';
    await stopSavingToFolder();
    return status.name;
  };

  const wipe = async () => {
    if (HOST === 'obsidian') {
      const aside = await withFolderPutAside(async () => {
        await store.wipe();
        await reloadAll();
      });
      await refresh();
      setConfirmWipe(false);
      setMessage({
        ok: true,
        text: aside
          ? `Erased. The record you had was moved to ${aside} in your vault: delete that folder yourself if it should go too. If you use ${APP_NAME} on another device, erase it there as well, or its copy will come back.`
          : 'Everything on this device was erased.',
      });
      return;
    }
    // First, so that the folder's copy is not read straight back in.
    const folder = await leaveFolder();
    await store.wipe();
    await reloadAll();
    await refresh();
    setConfirmWipe(false);
    setMessage({
      ok: true,
      text: folder
        ? `Everything on this device was erased. The folder “${folder}” is no longer connected, and its files were left as they are: delete that folder yourself if they should go too.`
        : 'Everything on this device was erased.',
    });
  };

  return (
    <main class="page" data-testid="settings">
      <div class="topbar">
        <a class="back" href={href('')} aria-label="Back to the start">
          ←
        </a>
        <Title text="Settings and backup" />
      </div>

      <section class="card">
        <h2>Sessions</h2>
        <label class="stack">
          <span>
            Session length:{' '}
            <strong data-testid="minutes-value">{prefs.value.minutes} minutes</strong>
          </span>
          <input
            type="range"
            min={2}
            max={15}
            value={prefs.value.minutes}
            data-testid="minutes"
            onInput={(e) =>
              void savePrefs({ minutes: Number((e.target as HTMLInputElement).value) })
            }
          />
        </label>
        <p class="small muted">
          Short is fine. Five minutes most days does more than an hour once a week, because each
          skill is asked for just as it starts to fade.
        </p>
        <label>
          <input
            type="checkbox"
            checked={prefs.value.keyLetters}
            data-testid="key-letters"
            onChange={(e) => void savePrefs({ keyLetters: (e.target as HTMLInputElement).checked })}
          />
          Print the computer’s letters on the on-screen keys
        </label>
        <p class="small muted">
          A computer keyboard can play them too: A S D F G and on for the white keys, W E T Y U for
          the black ones. Those letters are not the names of the notes, so they stay hidden unless
          you want them.
        </p>
      </section>

      <OpeningCard />

      <section class="card" data-testid="look-card">
        <h2>Look</h2>
        <div class="themes" role="radiogroup" aria-label="The look of the app">
          {LOOKS.map((look) => (
            <button
              type="button"
              class="theme-choice"
              role="radio"
              aria-checked={lookOf(prefs.value.look).id === look.id}
              data-theme={look.id}
              data-testid={`look-${look.id}`}
              onClick={() => void savePrefs({ look: look.id })}
            >
              <span class="theme-sample" aria-hidden="true">
                <span class="sample-accent">Aa</span>
                <span class="sample-mark" />
                <span class="sample-good" />
                <span class="sample-bad" />
                <span class="sample-link">link</span>
              </span>
              <span class="theme-name">{look.name}</span>
              <span class="theme-blurb">{look.blurb}</span>
            </button>
          ))}
        </div>
        <p class="small muted">
          Folio and Nocturne are set in three typefaces that come with the app. The choice is part
          of your practice record, so it comes along to another device with the record.
        </p>
      </section>

      <section class="card">
        <h2>Keyboard cable</h2>
        <label>
          Your playing arrives on channel{' '}
          <input
            type="number"
            min={1}
            max={16}
            value={prefs.value.midiChannel}
            style={{ width: rem(4.5) }}
            data-testid="midi-channel"
            onChange={(e) =>
              void savePrefs({
                midiChannel: Math.min(
                  16,
                  Math.max(1, Number((e.target as HTMLInputElement).value) || 1),
                ),
              })
            }
          />
        </label>
        <p class="small muted">
          Most keyboards use channel 1 for the keys you press. The Set-up check shows the channel of
          every message that arrives.
        </p>
      </section>

      <FolderCard hasRecord={(count ?? 0) > 0} />
      <DeviceSettingsOffer />

      <section class="card">
        <h2>A backup file, and moving between devices</h2>
        {HOST === 'obsidian' ? (
          <p>
            The app has no account and no server. If your vault is copied between your devices, your
            record goes with it. If it is not, this file carries it across: save it here, take it to
            the other device, and bring it in there with “merge”. That is also how to bring in what
            you practised on the web page. Merging the same file twice adds nothing twice.
          </p>
        ) : (
          <p>
            The app has no account and no server. Each device keeps its own practice record, and
            this file carries it across: save it here, open the app on the other device, and bring
            the file in with “merge”. Merging the same file twice adds nothing twice.
          </p>
        )}
        <p class="small muted" data-testid="log-count">
          Log entries on this device: {count ?? '…'}
        </p>
        <div class="row">
          <button
            type="button"
            class="primary"
            onClick={() => void exportBackup()}
            data-testid="export"
          >
            Save a backup file
          </button>
          <label>
            <input
              type="checkbox"
              checked={withRecordings}
              onChange={(e) => setWithRecordings((e.target as HTMLInputElement).checked)}
            />
            include my recordings
          </label>
        </div>
        <hr style={{ border: 0, borderTop: '1px solid var(--line)', margin: `${rem(1)} 0` }} />
        <div class="stack">
          <label>
            <input
              type="radio"
              name="mode"
              checked={mode === 'merge'}
              onChange={() => setMode('merge')}
              data-testid="mode-merge"
            />
            Merge the file with what is here (safe)
          </label>
          <label>
            <input
              type="radio"
              name="mode"
              checked={mode === 'replace'}
              onChange={() => setMode('replace')}
              data-testid="mode-replace"
            />
            Replace everything here with the file
          </label>
          <div>
            <button type="button" onClick={() => picker.current?.click()} data-testid="import">
              Bring in a backup file
            </button>
          </div>
          <input
            ref={picker}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={onPick}
            data-testid="backup-file"
          />
        </div>
        {message && (
          <p
            class={`note-box ${message.ok ? 'good' : 'bad'}`}
            style={{ marginTop: rem(0.8) }}
            data-testid="backup-message"
          >
            {message.text}
          </p>
        )}
      </section>

      <section class="card">
        <h2>{HOST === 'obsidian' ? 'Starting again from nothing' : 'Storage on this device'}</h2>
        {HOST === 'web' && (
          <>
            <p data-testid="durable">
              {durable === true
                ? 'The browser has agreed to keep this app’s data even when the device runs short of space.'
                : durable === false
                  ? 'The browser may clear this app’s data if the device runs very short of space. Installing the app, or using it regularly, usually makes the browser agree to keep it. A folder on disk (above) or a backup file is the sure way.'
                  : 'This browser does not say whether it will keep the data. A folder on disk (above) or a backup file is the sure way.'}
            </p>
            {durable === false && (
              <button type="button" onClick={async () => setDurable(await askForDurableStorage())}>
                Ask the browser to keep it
              </button>
            )}
            <hr style={{ border: 0, borderTop: '1px solid var(--line)', margin: `${rem(1)} 0` }} />
          </>
        )}
        {confirmWipe ? (
          <div class="row">
            <span>
              {HOST === 'obsidian'
                ? 'Erase the practice record, your songs and your recordings? The files in your vault are moved aside, not deleted.'
                : 'Erase the practice record, your songs and your recordings from this device? This cannot be undone without a backup file or a folder that holds the record.'}
            </span>
            <button
              type="button"
              class="danger"
              onClick={() => void wipe()}
              data-testid="confirm-wipe"
            >
              Erase everything
            </button>
            <button type="button" onClick={() => setConfirmWipe(false)}>
              Keep it
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmWipe(true)} data-testid="wipe">
            Erase everything on this device
          </button>
        )}
      </section>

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
    </main>
  );
}
