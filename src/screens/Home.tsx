import { useEffect, useState } from 'preact/hooks';
import { APP_NAME, APP_TAGLINE, SOURCE_URL } from '../app/brand';
import { minutesPhrase, plural, whenPhrase } from '../app/format';
import { HOST } from '../app/host';
import { go, href } from '../app/router';
import { catalog, learner, now, prefs, songs, today } from '../app/state';
import { resumeFolder, vaultStatus } from '../app/vault';
import { micState } from '../audio/mic';
import { currentSong, planSession } from '../engine/session/planner';
import { weekOf } from '../engine/skills/learner';
import { midiInputs } from '../midi/midi';
import { sessionCan } from './Session';
import { ALL_PLACES } from './Roadmap';
import { DeviceSettingsOffer, FolderOnHome } from './RecordFolder';
import { isBuilt } from './registry';
import { Logo } from '../ui/Logo';

const MONTH_MS = 30 * 86_400_000;

/** Songs whose month-later play-through has come due and has not been tried since. */
export function milestonesDue(): { songId: string; title: string }[] {
  const model = learner();
  const out: { songId: string; title: string }[] = [];
  for (const song of catalog.value.allSongs()) {
    const root = model.get(`song.${song.id}.notes.${song.plan.rootId}`);
    if (!root?.knownAt) continue;
    const dueAt = root.knownAt + MONTH_MS;
    const tried = model.get(`song.${song.id}.whole`);
    if (now().getTime() >= dueAt && (!tried || tried.lastAt < dueAt))
      out.push({ songId: song.id, title: song.title });
  }
  return out;
}

export function HomeScreen() {
  const model = learner();
  const songId = currentSong(model, catalog.value, prefs.value.songId);
  const song = songId ? catalog.value.song(songId) : null;
  const plan = planSession({
    learner: model,
    catalog: catalog.value,
    now: now(),
    minutes: prefs.value.minutes,
    songId,
    can: sessionCan,
  });
  const first = model.skills.size === 0;
  const next = model.nextReviewAt(now());
  const thisWeek = model.sessionsInWeek(weekOf(today()));
  const milestones = milestonesDue();
  const [installer, setInstaller] = useState<{ prompt: () => void } | null>(null);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstaller(event as unknown as { prompt: () => void });
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  let line: string;
  if (first) {
    line = song
      ? `Your first session: ${plural(plan.newSkills.filter((id) => id.startsWith('reading.')).length, 'note')} and the opening of “${song.title}”.`
      : 'Your first session is ready.';
  } else if (plan.reviews > 0) {
    line = `${plural(plan.reviews, 'thing')} to bring back${plan.newSkills.length > 0 ? ', then something new' : ''}.`;
  } else if (plan.newSkills.length > 0) {
    line = 'Nothing is due. Today brings something new.';
  } else {
    line = `Nothing is due right now.${next ? ` The next review falls ${whenPhrase(next, now())}.` : ''}`;
  }
  const hearing =
    midiInputs.value.length > 0
      ? `the cable (${midiInputs.value[0]})`
      : micState.value === 'on'
        ? 'the microphone'
        : 'the on-screen keys';

  const stillBuilding = ALL_PLACES.some((p) => !isBuilt(p.path));
  // Something that would be lost if the browser emptied its storage.
  const hasRecord = !first || songs.value.some((s) => s.origin === 'mine');

  const start = async () => {
    // The tap on Start is the learner's own action, which is what the browser
    // waits for before it lets the app use the folder again.
    if (vaultStatus.value.kind === 'paused') await resumeFolder();
    go('session');
  };

  return (
    <main class="page home" data-testid="home">
      <Logo size={96} />
      <div>
        <h1>{APP_NAME}</h1>
        <p class="aside muted">{APP_TAGLINE}</p>
      </div>
      <button
        type="button"
        class="primary big"
        onClick={() => void start()}
        data-testid="start-session"
      >
        Start
      </button>
      <p data-testid="due-line">
        {line}
        <br />
        <span class="small muted">
          About {minutesPhrase(Math.max(60, plan.seconds))}
          {song ? `, working on “${song.title}”` : ''}. Listening through {hearing}.
        </span>
      </p>
      {milestones.map((m) => (
        <p class="note-box" data-testid="milestone">
          It is a month since you learned “{m.title}”.{' '}
          <a href={href(`practise/song.${m.songId}.whole`)}>Play it through cold</a> to see what
          stayed.
        </p>
      ))}
      <nav class="links" aria-label="Other places">
        <a href={href('setup')} data-testid="link-setup">
          Set-up check
        </a>
        <a href={href('songs')} data-testid="link-songs">
          Songs
        </a>
        <a href={href('roadmap')} data-testid="link-roadmap">
          Roadmap
        </a>
      </nav>
      <FolderOnHome hasRecord={hasRecord} />
      {hasRecord && (
        <div class="folder-home">
          <DeviceSettingsOffer />
        </div>
      )}
      {!first && (
        <p class="small muted" data-testid="week-line">
          Sessions this week: {thisWeek}. Three makes a full week; full weeks so far:{' '}
          {model.weeksWithThreeSessions()}.
        </p>
      )}
      {installer && (
        <button type="button" class="quiet small" onClick={() => installer.prompt()}>
          Install {APP_NAME} on this device
        </button>
      )}
      {/* A visitor to the web page with no practice here yet is told whose copy this is. Its owner has a record and is not. */}
      {HOST === 'web' && !hasRecord && SOURCE_URL && (
        <p class="small muted" data-testid="own-copy-line">
          This is a personal copy of {APP_NAME}. <a href={href('about')}>How to have your own</a>.
        </p>
      )}
      {stillBuilding && (
        <p class="small muted" data-testid="building-line">
          This app is still being built. <a href={href('roadmap')}>The roadmap</a> shows which parts
          are here.
        </p>
      )}
    </main>
  );
}
