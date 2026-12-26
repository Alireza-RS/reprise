import { useEffect, useRef, useState } from 'preact/hooks';
import { APP_NAME } from '../../app/brand';
import { readFileText, saveTextFile } from '../../app/format';
import { HOST } from '../../app/host';
import { askForDurableStorage, reloadAll, store, today } from '../../app/state';
import {
  noteBackupSaved,
  stopSavingToFolder,
  vaultStatus,
  withFolderPutAside,
} from '../../app/vault';
import { BackupError, validateBackup, type ImportResult } from '../../store/store';
import { rem } from '../../ui/rem';

function mergedText(result: ImportResult): string {
  return `Merged: ${result.eventsAdded} new log entries added, ${result.eventsAlreadyPresent} were already here, ${result.docsUpdated} stored items updated, ${result.blobsAdded} recordings added.`;
}

/**
 * The backup file that carries the practice record between devices, and the
 * end of a record. `onCount` is told how many log entries there are whenever
 * that may have changed.
 */
export function Backup({ onCount }: { onCount: (count: number) => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [withRecordings, setWithRecordings] = useState(true);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [durable, setDurable] = useState<boolean | null>(null);
  const [count, setCount] = useState<number | null>(null);

  const refresh = async () => {
    const entries = await store.eventCount();
    setCount(entries);
    onCount(entries);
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
      // A text can only be so long: about thirty songs of six minutes, sung in all their parts.
      const isTooLong = error instanceof RangeError && withRecordings;
      const text = isTooLong
        ? 'With all your recordings in it the file would be too large for this device to write. Save it without them. Where your record is kept in a folder, they are files of their own there.'
        : `The backup could not be saved: ${String(error)}`;
      setMessage({ ok: false, text });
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
    <>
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
            include my recordings and my own beats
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
    </>
  );
}
