import { useEffect, useRef, useState } from 'preact/hooks';
import { APP_NAME, APP_TAGLINE, SOURCE_URL } from '../app/brand';
import { HOST } from '../app/host';
import { nextSession } from '../app/plan';
import { go, href } from '../app/router';
import { catalog, learner, now, songs } from '../app/state';
import { resumeFolder, vaultStatus } from '../app/vault';
import { Logo } from '../ui/Logo';
import { Gear } from '../ui/Gear';
import { SchemeButton } from '../ui/SchemeButton';
import {
  ListenCard,
  RoadmapCard,
  SongCard,
  SongsCard,
  StuckCard,
  TimeCard,
  TodayCard,
  VoiceCard,
  WeekCard,
  WhyCard,
} from './board/cards';
import { SheetAt } from './board/sheets';
import { ALL_PLACES } from './Roadmap';
import { DeviceSettingsOffer, FolderOnHome, useFolderActions } from './RecordFolder';
import { isBuilt } from './registry';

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

/** The card a sheet belongs to: the way back into the board once it is closed. */
const CARD_OF: Record<string, string> = {
  today: 'today-card',
  week: 'week-card',
  stuck: 'stuck-card',
};

/**
 * The home page: a board with a card for every part of the app that has
 * something to say today. `sheet` names what is open over it, if anything is.
 */
export function HomeScreen({ sheet = '' }: { sheet?: string }) {
  const model = learner();
  const plan = nextSession();
  const first = model.skills.size === 0;
  const held = model.heldDays();
  const milestones = milestonesDue();
  const [installer, setInstaller] = useState<{ prompt: () => void } | null>(null);
  const board = useRef<HTMLElement>(null);
  const opened = useRef(sheet);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstaller(event as unknown as { prompt: () => void });
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  // Whoever closes a sheet with the keyboard goes on from the card it came out of.
  useEffect(() => {
    const from = CARD_OF[opened.current];
    if (!sheet && from)
      board.current
        ?.querySelector<HTMLElement>(`[data-testid="${from}-link"]`)
        ?.focus({ preventScroll: true });
    opened.current = sheet;
  }, [sheet]);

  const stillBuilding = ALL_PLACES.some((p) => !isBuilt(p.path));
  // Something that would be lost if the browser emptied its storage.
  const hasRecord = !first || songs.value.some((s) => s.origin === 'mine');
  // Where the record is kept is said at the foot of the board. That it cannot be kept there now is said before all else.
  const unsaved = vaultStatus.value.kind === 'trouble';
  const folder = <FolderOnHome hasRecord={hasRecord} actions={useFolderActions(hasRecord)} />;

  const start = async () => {
    // The tap on Start is the learner's own action, which is what the browser
    // waits for before it lets the app use the folder again.
    if (vaultStatus.value.kind === 'paused') await resumeFolder();
    go('session');
  };
  const onStart = () => void start();

  return (
    <>
      <main class="page board" data-testid="home" ref={board} inert={sheet !== ''}>
        <header class="board-head">
          <Logo size={58} />
          <h1>{APP_NAME}</h1>
          <p class="aside">{APP_TAGLINE}</p>
          {held > 0 && (
            <a class="points" href={href('stuck')} data-testid="points">
              <strong>{held}</strong>
              <span class="label">{held === 1 ? 'day remembered' : 'days remembered'}</span>
            </a>
          )}
          <nav aria-label="The app itself">
            <a class="button small-button" href={href('setup')} data-testid="link-setup">
              Set-up check
            </a>
            <a class="button small-button" href={href('settings')} data-testid="link-settings">
              <Gear /> Settings
            </a>
            <SchemeButton />
          </nav>
        </header>
        {milestones.map((m) => (
          <p class="note-box" data-testid="milestone">
            It is a month since you learned “{m.title}”.{' '}
            <a href={href(`practise/song.${m.songId}.whole`)}>Play it through cold</a> to see what
            stayed.
          </p>
        ))}
        {unsaved && folder}
        <div class="board-grid">
          <TodayCard plan={plan} onStart={onStart} />
          <SongCard songId={plan.songId} />
          <WeekCard />
          <StuckCard />
          <WhyCard />
          <TimeCard />
          <VoiceCard songId={plan.songId} />
          <ListenCard />
          <div class="board-pair">
            <SongsCard />
            <RoadmapCard />
          </div>
        </div>
        <footer class="board-foot">
          {!unsaved && folder}
          {hasRecord && (
            <div class="folder-home">
              <DeviceSettingsOffer />
            </div>
          )}
          {installer && (
            <button type="button" class="quiet small" onClick={() => installer.prompt()}>
              Install {APP_NAME} on this device
            </button>
          )}
          {/* A visitor to the web page with no practice here yet is told whose copy this is. Its owner has a record and is not. */}
          {HOST === 'web' && !hasRecord && SOURCE_URL && (
            <p class="small muted" data-testid="own-copy-line">
              This is a personal copy of {APP_NAME}.{' '}
              <a href={href('about')}>How to have your own</a>.
            </p>
          )}
          {stillBuilding && (
            <p class="small muted" data-testid="building-line">
              This app is still being built. <a href={href('roadmap')}>The roadmap</a> shows which
              parts are here.
            </p>
          )}
        </footer>
      </main>
      <SheetAt name={sheet} plan={plan} onStart={onStart} />
    </>
  );
}
