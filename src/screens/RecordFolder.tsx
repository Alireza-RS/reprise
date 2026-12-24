// Where the practice record is kept: the line on the home page and the card in Settings.

import { useEffect, useState } from 'preact/hooks';
import { APP_NAME } from '../app/brand';
import { dayPhrase, plural } from '../app/format';
import { HOST } from '../app/host';
import { href } from '../app/router';
import {
  chooseFolder,
  describeSync,
  lastBackupAt,
  lastSync,
  resumeFolder,
  saveToFolder,
  stopSavingToFolder,
  vaultBusy,
  vaultStatus,
} from '../app/vault';
import {
  declineDeviceSettings,
  deviceSettingsOnOffer,
  docsVersion,
  now,
  adoptDeviceSettings,
  prefs,
  type DeviceSettingsOffer,
} from '../app/state';
import { rem } from '../ui/rem';
import { ChooseFolder } from './settings/ChooseFolder';

/** A backup file older than this is worth a reminder, where a folder cannot be used. */
const BACKUP_STALE_MS = 7 * 86_400_000;

interface Message {
  ok: boolean;
  text: string;
}

function timePhrase(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

/** The actions both places share, each reporting what happened in words. */
export function useFolderActions(hasRecord: boolean) {
  const [message, setMessage] = useState<Message | null>(null);

  const choose = async () => {
    setMessage(null);
    const outcome = await chooseFolder();
    if (outcome.ok)
      setMessage({
        ok: !outcome.result.setAside,
        text: describeSync(outcome.result, outcome.name, { first: true, wasEmpty: !hasRecord }),
      });
    else if (outcome.why === 'failed') setMessage({ ok: false, text: outcome.message });
  };

  const resume = async () => {
    setMessage(null);
    const name = vaultStatus.value.kind === 'paused' ? vaultStatus.value.name : '';
    if (await resumeFolder()) {
      const result = lastSync.value;
      if (result)
        setMessage({
          ok: true,
          text: describeSync(result, name, { first: false, wasEmpty: !hasRecord }),
        });
    } else if (vaultStatus.value.kind === 'paused') {
      setMessage({
        ok: false,
        text: 'The browser did not give its permission. Your practice is still kept in the browser itself.',
      });
    }
  };

  const saveNow = async () => {
    setMessage(null);
    const status = vaultStatus.value;
    const result = await saveToFolder();
    if (result && 'name' in status)
      setMessage({
        ok: !result.setAside,
        text: describeSync(result, status.name, { first: false, wasEmpty: !hasRecord }),
      });
  };

  return { message, setMessage, choose, resume, saveNow };
}

function MessageBox({ message, testId }: { message: Message | null; testId: string }) {
  if (!message) return null;
  return (
    <p class={`note-box ${message.ok ? 'good' : 'bad'}`} data-testid={testId} role="status">
      {message.text}
    </p>
  );
}

/**
 * The home page's word on where the record is. Quiet when all is well, a
 * box when the learner's practice could be lost and one tap would prevent it.
 * Its actions belong to the page: what they report stays when the word moves
 * from the foot of the page to its top, or back.
 */
export function FolderOnHome(props: {
  hasRecord: boolean;
  actions: ReturnType<typeof useFolderActions>;
}) {
  const { hasRecord } = props;
  const status = vaultStatus.value;
  const busy = vaultBusy.value;
  const { message, choose, resume, saveNow } = props.actions;
  if (status.kind === 'starting') return null;

  let body = null;
  if (status.kind === 'on') {
    body = (
      <p class="small muted">
        Your record is kept in the folder{' '}
        <a href={href('settings/record')} data-testid="folder-home-link">
          “{status.name}”
        </a>
        .
      </p>
    );
  } else if (status.kind === 'paused') {
    body = (
      <div class="note-box warn">
        <p>
          Saving to the folder “{status.name}” is waiting for your OK. The browser asks for it again
          on a new visit.
        </p>
        <div class="row center-row">
          <button
            type="button"
            class="primary"
            onClick={() => void resume()}
            data-testid="folder-resume"
          >
            Allow saving
          </button>
        </div>
        <p class="small muted">
          If the browser offers “Allow on every visit”, choose that and it stops asking.
        </p>
      </div>
    );
  } else if (status.kind === 'trouble') {
    body = (
      <div class="note-box bad">
        <p data-testid="folder-trouble">{status.reason}</p>
        <p class="small">
          Your practice is still kept {HOST === 'obsidian' ? 'in Obsidian' : 'in the browser'}{' '}
          itself.
        </p>
        <div class="row center-row">
          <button
            type="button"
            disabled={busy}
            onClick={() => void saveNow()}
            data-testid="folder-retry"
          >
            Try again
          </button>
          <a href={href('settings/record')}>
            {HOST === 'obsidian' ? 'Choose another folder' : 'Your record'}
          </a>
        </div>
      </div>
    );
  } else if (status.kind === 'none' && hasRecord) {
    body = (
      <div class="note-box warn">
        <p>
          Your practice record lives only inside this browser, and a browser can empty that storage.
        </p>
        <div class="row center-row">
          <button
            type="button"
            class="primary"
            disabled={busy}
            onClick={() => void choose()}
            data-testid="folder-choose"
          >
            Keep a copy in a folder
          </button>
          <a href={href('settings/record')} data-testid="folder-how">
            How this works
          </a>
        </div>
        <p class="small muted">
          Make a new folder for it, for instance “{APP_NAME}” inside Documents, and choose that.
        </p>
      </div>
    );
  } else if (status.kind === 'none') {
    body = (
      <p class="small muted">
        Used {APP_NAME} before?{' '}
        <button
          type="button"
          class="quiet small"
          disabled={busy}
          onClick={() => void choose()}
          data-testid="folder-restore"
        >
          Bring your record back from its folder
        </button>
      </p>
    );
  } else if (hasRecord) {
    const last = lastBackupAt.value;
    if (last === null || now().getTime() - last > BACKUP_STALE_MS)
      body = (
        <p class="small muted">
          This browser cannot save to a folder by itself, so your practice record lives only inside
          it. <a href={href('settings/record')}>Save a backup file</a> now and then.{' '}
          {last === null
            ? 'None has been saved yet.'
            : `The last one was saved on ${dayPhrase(last)}.`}
        </p>
      );
  } else {
    body = (
      <p class="small muted">
        Used {APP_NAME} before? <a href={href('settings/record')}>Bring in a backup file</a>.
      </p>
    );
  }

  if (!body && !message) return null;
  return (
    <div class="folder-home" data-testid="folder-home" data-state={status.kind}>
      {body}
      <MessageBox message={message} testId="folder-message" />
    </div>
  );
}

/** The same card inside Obsidian, where the folder is one of the learner's own vault. */
function VaultCard({ hasRecord }: { hasRecord: boolean }) {
  const status = vaultStatus.value;
  const busy = vaultBusy.value;
  const result = lastSync.value;
  const { message, setMessage, saveNow } = useFolderActions(hasRecord);
  const [choosing, setChoosing] = useState(false);
  const { historyDays } = prefs.value;
  return (
    <section class="card" data-testid="folder-card" data-state={status.kind}>
      <h2>Where your practice record is kept</h2>
      <p>
        In your vault, as ordinary files, in the folder{' '}
        <strong data-testid="folder-name">{'name' in status ? status.name : APP_NAME}</strong>. A
        moment after every piece of practice the whole record is written to the file
        “reprise-record.json” there. Beside it, “history” keeps a copy for each of the last{' '}
        {historyDays} days you practised, and “recordings” your recordings. Obsidian’s list of files
        hides the record itself, because it is not a note; your computer’s own file window shows it.
      </p>
      <p>
        The app also keeps a working copy in Obsidian’s own storage, so that it opens at once. If
        that is ever emptied, or you open this vault on another device, the files bring everything
        back: what they hold is read in before anything is written. If two devices both practise
        before the vault is copied between them, nothing is lost. Each adds what the other lacks.
      </p>
      {status.kind === 'on' && (
        <p class="note-box good" data-testid="folder-status">
          Up to date at {timePhrase(status.checkedAt)}
          {result ? `, with ${plural(result.events, 'log entry', 'log entries')}` : ''}.
          {busy && ' Saving…'}
        </p>
      )}
      {status.kind === 'trouble' && (
        <p class="note-box bad" data-testid="folder-status">
          {status.reason} Your practice is still kept in Obsidian itself.
        </p>
      )}
      <MessageBox message={message} testId="folder-message" />
      {choosing ? (
        <ChooseFolder
          onDone={(done) => {
            setMessage(done);
            setChoosing(!done.ok);
          }}
          onCancel={() => setChoosing(false)}
        />
      ) : (
        <div class="row">
          <button
            type="button"
            // Also while something is being saved: a move waits for its turn.
            disabled={status.kind === 'starting'}
            onClick={() => {
              setMessage(null);
              setChoosing(true);
            }}
            data-testid="folder-choose-other"
          >
            Choose another folder
          </button>
          <button
            type="button"
            disabled={busy || status.kind === 'starting'}
            onClick={() => void saveNow()}
            data-testid="folder-save-now"
          >
            {status.kind === 'trouble' ? 'Try again' : 'Save now'}
          </button>
        </div>
      )}
      <p class="small muted" style={{ marginTop: rem(0.6) }}>
        You can also rename or move the folder in Obsidian’s list of files. The app follows it.
      </p>
    </section>
  );
}

/** The Settings card: what the folder is for, what state the saving is in, and the few things to do about it. */
export function FolderCard(props: { hasRecord: boolean }) {
  return HOST === 'obsidian' ? <VaultCard {...props} /> : <ChosenFolderCard {...props} />;
}

function ChosenFolderCard({ hasRecord }: { hasRecord: boolean }) {
  const status = vaultStatus.value;
  const busy = vaultBusy.value;
  const result = lastSync.value;
  const { message, setMessage, choose, resume, saveNow } = useFolderActions(hasRecord);
  const [confirmStop, setConfirmStop] = useState(false);

  const stop = async () => {
    const name = 'name' in status ? status.name : '';
    await stopSavingToFolder();
    setConfirmStop(false);
    setMessage({
      ok: true,
      text: `Saving to the folder “${name}” has stopped. The files in it were left exactly as they are.`,
    });
  };

  return (
    <section class="card" data-testid="folder-card" data-state={status.kind}>
      <h2>Where your practice record is kept</h2>
      <p>
        The record of everything you practise is kept by the browser, in a storage area it sets
        aside for each website. That area is not a file you can see, and the browser can empty it:
        when “cookies and site data” are cleared, when a clean-up tool runs, when the browser is
        reset or reinstalled. A private window forgets it when it closes.
      </p>
      <p>
        A folder on your disk is out of the browser’s reach. Choose one, and a moment after every
        piece of practice the app writes the whole record there as an ordinary file, keeps a copy
        for each of the last {prefs.value.historyDays} days you practised, and puts your recordings
        beside it. If the app ever opens empty, choose the same folder again and everything is back:
        whatever the folder holds is read in before anything is written to it, so an empty app
        cannot replace a full record.
      </p>

      {status.kind === 'unsupported' && (
        <p class="note-box" data-testid="folder-unsupported">
          This browser cannot write to a folder by itself. Chrome and Edge can. Here the record can
          only leave the browser as the backup file below, so save one now and then.{' '}
          {lastBackupAt.value === null
            ? 'None has been saved from this device yet.'
            : `The last one was saved on ${dayPhrase(lastBackupAt.value)}.`}
        </p>
      )}

      {status.kind === 'none' && (
        <>
          <div class="row">
            <button
              type="button"
              class="primary"
              disabled={busy}
              onClick={() => void choose()}
              data-testid="folder-choose"
            >
              {hasRecord ? 'Choose a folder' : 'Choose a folder, or bring a record back'}
            </button>
          </div>
          <p class="small muted" style={{ marginTop: rem(0.6) }}>
            Make a new folder for it, for instance “{APP_NAME}” inside Documents, and choose that.
            Browsers do not let a website use the whole of Documents, Desktop or Downloads, only a
            folder inside them. The browser tells the app the folder’s name and not where it is, so
            remember where you put it.
          </p>
        </>
      )}

      {status.kind === 'on' && (
        <>
          <p class="note-box good" data-testid="folder-status">
            Kept in the folder “{status.name}”.
            {` Up to date at ${timePhrase(status.checkedAt)}${result ? `, with ${plural(result.events, 'log entry', 'log entries')}` : ''}.`}
            {busy && ' Saving…'}
          </p>
          <div class="row">
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveNow()}
              data-testid="folder-save-now"
            >
              Save now
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void choose()}
              data-testid="folder-change"
            >
              Choose a different folder
            </button>
            {confirmStop ? (
              <>
                <button
                  type="button"
                  class="danger"
                  onClick={() => void stop()}
                  data-testid="folder-stop-confirm"
                >
                  Stop saving to “{status.name}”
                </button>
                <button type="button" onClick={() => setConfirmStop(false)}>
                  Keep saving
                </button>
              </>
            ) : (
              <button
                type="button"
                class="quiet"
                onClick={() => setConfirmStop(true)}
                data-testid="folder-stop"
              >
                Stop saving here
              </button>
            )}
          </div>
        </>
      )}

      {status.kind === 'paused' && (
        <>
          <p class="note-box warn" data-testid="folder-status">
            The browser wants your permission again before the app may use the folder “{status.name}
            ”. Until then new practice is kept in the browser only.
          </p>
          <div class="row">
            <button
              type="button"
              class="primary"
              onClick={() => void resume()}
              data-testid="folder-resume"
            >
              Allow saving
            </button>
            <button
              type="button"
              class="quiet"
              onClick={() => void stop()}
              data-testid="folder-stop"
            >
              Stop saving here
            </button>
          </div>
          <p class="small muted" style={{ marginTop: rem(0.6) }}>
            If the browser offers “Allow on every visit”, choose that and it stops asking. In Chrome
            and Edge, installing the app has the same effect.
          </p>
        </>
      )}

      {status.kind === 'trouble' && (
        <>
          <p class="note-box bad" data-testid="folder-status">
            {status.reason} Your practice is still kept in the browser itself.
          </p>
          <div class="row">
            <button
              type="button"
              class="primary"
              disabled={busy}
              onClick={() => void saveNow()}
              data-testid="folder-retry"
            >
              Try again
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void choose()}
              data-testid="folder-change"
            >
              Choose the folder again
            </button>
            <button
              type="button"
              class="quiet"
              onClick={() => void stop()}
              data-testid="folder-stop"
            >
              Stop saving here
            </button>
          </div>
        </>
      )}

      <MessageBox message={message} testId="folder-message" />
    </section>
  );
}

/**
 * After a record is brought back: the measurements that belong to a computer
 * and not to the learner are in the record too, under the old installation.
 * Whether this is that same computer only the learner knows, so the app asks, once.
 */
export function DeviceSettingsOffer() {
  const [offer, setOffer] = useState<DeviceSettingsOffer | null>(null);
  const version = docsVersion.value;
  useEffect(() => {
    let live = true;
    void deviceSettingsOnOffer().then((found) => {
      if (live) setOffer(found);
    });
    return () => {
      live = false;
    };
  }, [version]);
  if (!offer) return null;
  return (
    <div class="note-box" data-testid="device-offer">
      <p>
        This record also holds one computer’s own settings
        {offer.measured > 0
          ? `: how late its keys, taps or microphone run (${plural(offer.measured, 'kind')} measured), its cable channel and its click loudness`
          : ': its cable channel, its click loudness and whether its microphone worked'}
        , last changed on {dayPhrase(offer.changedAt)}. They belong to a computer and the program
        the app runs in, not to you. If this is that same computer and program, they still hold.
      </p>
      <div class="row center-row">
        <button
          type="button"
          class="primary"
          onClick={() => void adoptDeviceSettings(offer.from)}
          data-testid="device-offer-use"
        >
          Use them here
        </button>
        <button
          type="button"
          onClick={() => void declineDeviceSettings()}
          data-testid="device-offer-decline"
        >
          This is a different computer
        </button>
      </div>
    </div>
  );
}
