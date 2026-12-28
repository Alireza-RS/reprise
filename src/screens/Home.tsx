import { useEffect, useRef, useState } from 'preact/hooks';
import { APP_NAME, APP_TAGLINE, SOURCE_URL } from '../app/brand';
import { HOST } from '../app/host';
import { minutesPhrase } from '../app/format';
import { longOnesHere, nextSession } from '../app/plan';
import { go, href } from '../app/router';
import { scrollToTop } from '../app/scroll';
import { catalog, learner, now, songs } from '../app/state';
import { resumeFolder, vaultStatus } from '../app/vault';
import { nameOf, THE_APP } from '../content/places';
import { chunkLabel } from '../engine/score/chunks';
import { milestonesDue, type Milestone } from '../engine/progress';
import type { SkillDef } from '../engine/skills/types';
import { Logo } from '../ui/Logo';
import { Gear } from '../ui/Gear';
import { MenuButton } from '../ui/Menu';
import { SchemeButton } from '../ui/SchemeButton';
import { To } from '../ui/To';
import {
  ListenPart,
  PlayPart,
  ProgressPart,
  SingPart,
  SongsPart,
  TodayCard,
  UnderstandPart,
} from './board/cards';
import { SheetAt } from './board/sheets';
import { DeviceSettingsOffer, FolderOnHome, useFolderActions } from './RecordFolder';

/** A song that was learned a month ago: two things show whether it stayed. */
function MilestoneNote({ milestone }: { milestone: Milestone }) {
  const { songId, title, play, sing, played, sung } = milestone;
  // Of a long song a section is sung, the one that comes back most often.
  const { fromBar, toBar } = (sing && catalog.value.get(sing)?.params) || {};
  const isAll = catalog.value.path(songId)!.all.length === 1;
  return (
    <p class="note-box" data-testid="milestone">
      It is a month since you learned “{title}”. To see what stayed, sit down with no warm-up and{' '}
      <a href={href(`practise/${play}`)}>play it through</a>
      {played && ' ✓'}
      {sing && (
        <>
          , and then{' '}
          <a href={href(`practise/${sing}`)} data-testid="milestone-sing">
            {isAll
              ? 'sing it'
              : `sing ${chunkLabel({ fromBar: Number(fromBar), toBar: Number(toBar) })}`}
          </a>
          {sung && ' ✓'}
        </>
      )}
      .
    </p>
  );
}

/** All of a long song in one go: no session has room for it, so it waits here until there is time. */
function LongNote({ def }: { def: SkillDef }) {
  const { title } = catalog.value.song(def.params.songId as string)!;
  const isAgain = learner().introduced(def.id);
  return (
    <p class="note-box" data-testid="long-one" data-skill={def.id}>
      {isAgain
        ? `It is time to play all of “${title}” again, from the first note to the last.`
        : `You can play every part of “${title}” in time. What is left is all of it, from the first note to the last.`}{' '}
      That takes about {minutesPhrase(def.seconds)}, more than a session has room for.{' '}
      <a href={href(`practise/${def.id}`)}>Play it when you have the time</a>.
    </p>
  );
}

/** What a sheet is opened from: the way back into the board once it is closed. */
const OPENED_BY: Record<string, string> = {
  today: 'today-card-link',
  week: 'door-week',
  stuck: 'door-stuck',
};

/**
 * The home page: what is planned for today, and every part of the app with the
 * doors that lead into it. `sheet` names what is open over it, if anything is.
 */
export function HomeScreen({ sheet = '' }: { sheet?: string }) {
  const model = learner();
  const plan = nextSession();
  const first = model.skills.size === 0;
  const held = model.heldDays();
  const milestones = milestonesDue(model, catalog.value, now());
  // One at a time, and not what is asked for a line above it.
  const [long] = longOnesHere().filter(({ id }) => !milestones.some(({ play }) => play === id));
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

  // Whoever closes a sheet with the keyboard goes on from the door it came out of.
  useEffect(() => {
    const from = OPENED_BY[opened.current];
    if (!sheet && from)
      board.current
        ?.querySelector<HTMLElement>(`[data-testid="${from}"]`)
        ?.focus({ preventScroll: true });
    opened.current = sheet;
  }, [sheet]);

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
          {/* The name leads home on every page, and here to the top of it. */}
          <a class="board-name" href={href('')} onClick={() => scrollToTop()}>
            <Logo size={44} />
            <h1>{APP_NAME}</h1>
          </a>
          <p class="aside">{APP_TAGLINE}</p>
          {held > 0 && (
            <a class="points" href={href('stuck')} data-testid="points">
              <strong>{held}</strong>
              <span class="label">{held === 1 ? 'day remembered' : 'days remembered'}</span>
            </a>
          )}
          <nav aria-label={THE_APP}>
            <a class="button small-button roomy" href={href('setup')} data-testid="link-setup">
              {nameOf('setup')}
            </a>
            <a
              class="button small-button roomy"
              href={href('settings')}
              data-testid="link-settings"
            >
              <Gear /> {nameOf('settings')}
            </a>
            <MenuButton />
            <SchemeButton />
          </nav>
        </header>
        {milestones.map((milestone) => (
          <MilestoneNote key={milestone.songId} milestone={milestone} />
        ))}
        {long && <LongNote def={long} />}
        {unsaved && folder}
        <div class="board-grid">
          <TodayCard plan={plan} onStart={onStart} />
          <SongsPart />
          <PlayPart />
          <SingPart />
          <ListenPart />
          <UnderstandPart />
          <ProgressPart />
        </div>
        <footer class="board-foot">
          {!unsaved && folder}
          <p class="small">
            <To at="about" />
          </p>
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
        </footer>
      </main>
      <SheetAt name={sheet} plan={plan} onStart={onStart} />
    </>
  );
}
