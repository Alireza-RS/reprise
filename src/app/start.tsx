// The app itself: which screen is shown, and what happens when it is opened
// and closed. It is put into a web page by main.tsx and into a tab of Obsidian
// by obsidian/app.ts.

import { effect } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { render } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { endAudio, restAudio } from '../audio/engine';
import { stopMic } from '../audio/mic';
import { dropDrums } from '../audio/drums';
import { dropInstruments } from '../audio/instruments';
import { dropLayers } from '../audio/layers';
import { dropPiano, fetchPiano } from '../audio/piano';
import { dropTracks } from '../audio/tracks';
import { midiPermission, startMidi, stopMidi } from '../midi/midi';
import { dropTake } from '../features/recording/take';
import { VersePage } from '../features/songs/BeatPage';
import { bring } from '../features/songs/brought';
import { HomeScreen } from '../screens/Home';
import { PractiseScreen } from '../screens/Practise';
import { SCREENS } from '../screens/registry';
import { SessionScreen } from '../screens/Session';
import { SkillsScreen } from '../screens/skills/Skills';
import { SettingsPage, SettingsScreen } from '../screens/Settings';
import { SetupScreen } from '../screens/Setup';
import { SongScreen } from '../screens/Song';
import { BeatsScreen, SongsScreen } from '../screens/Songs';
import { WhyListScreen, WhyScreen } from '../screens/WhyScreens';
import { Logo } from '../ui/Logo';
import { backTo } from '../ui/back';
import { useDrop } from '../ui/drop';
import { isBeside, isMenuOpen, MenuSheet, SideMenu } from '../ui/Menu';
import { Hung } from '../ui/Over';
import { PageBar } from '../ui/PlayerBar';
import { Title } from '../ui/Title';
import { APP_NAME } from './brand';
import { useBoxSize } from './hooks';
import { HOST, recordPlace } from './host';
import { followPages, stop } from './player';
import { styledBox } from './paint';
import { followLinksIn, route, STAYS } from './router';
import { followSpace } from './space';
import { boot, bootError, booted, prefs, store, verses } from './state';
import { isDarkAround, watchLook } from './theme';
import { endVault, flushFolder, initVault, saveSoon } from './vault';
import '../features';

// What a host other than a web page needs besides the app itself.
export { show } from './router';
export { lookAround, wearLastLook } from './theme';
export { flushFolder, saveSoon } from './vault';

function Missing() {
  return (
    <main class="page" data-testid="missing">
      <Title text="Nothing here" />
      <p>This address does not lead to a part of the app. All of them are on the home page.</p>
      <div class="row">
        <a class="button primary" {...backTo('')}>
          Home
        </a>
      </div>
    </main>
  );
}

/** A song that is played, or one that is spoken. */
function SongPage({ id }: { id: string }) {
  const verse = verses.value.find((song) => song.id === id);
  return verse ? <VersePage song={verse} /> : <SongScreen songId={id} />;
}

function Screen(): ComponentChildren {
  const { name, args } = route.value;
  switch (name) {
    case '':
    case 'today':
    case 'week':
    case 'stuck':
      // The last three open over the home page, so it is the same page each time and stays as it is.
      return <HomeScreen sheet={name} />;
    case 'session':
      return <SessionScreen key={args[0] ?? 'session'} />;
    case 'look':
      return args[0] ? (
        <SessionScreen key={`look ${args[0]}`} look={args[0]} />
      ) : (
        <HomeScreen sheet="" />
      );
    case 'setup':
      return <SetupScreen />;
    case 'songs':
      return <SongsScreen />;
    case 'beats':
      return <BeatsScreen />;
    case 'song':
      return <SongPage key={args[0]} id={args[0] ?? ''} />;
    case 'practise':
      return <PractiseScreen key={args[0]} skillId={args[0] ?? ''} />;
    case 'skills':
      // A field opens over the map, which stays as it is.
      return <SkillsScreen at={args[0]} />;
    case 'settings':
      return <SettingsScreen key={args[0]} at={args[0]} />;
    case 'why':
      return args[0] ? <WhyScreen key={args[0]} lessonId={args[0]} /> : <WhyListScreen />;
    default: {
      const Extra = SCREENS[name];
      return Extra ? (
        <Extra key={STAYS.includes(name) ? name : args.join('/')} args={args} />
      ) : (
        <Missing />
      );
    }
  }
}

/** What to do when the storage on this device does not open. */
function StorageAdvice() {
  return (
    <p class="muted">
      {HOST === 'obsidian'
        ? 'Your record is safe in its folder in your vault. Restart Obsidian and open the app again.'
        : 'Private browsing windows often block storage. Try an ordinary window.'}
    </p>
  );
}

/** Pages on which nothing should lead away from what is played. */
const PLAYING: readonly string[] = ['session', 'practise'];
/** They have no menu, and neither have those that show the whole app themselves. */
const NO_MENU: readonly string[] = ['', 'today', 'week', 'stuck', 'look', ...PLAYING];

/** A file that is dropped while one plays is left alone: the browser would leave the app and open it. */
const TAKES_NONE = {
  onDragOver(event: DragEvent) {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
  },
  onDrop: (event: DragEvent) => event.preventDefault(),
};

/** From this width on there is room for a page and the menu beside it, in rem. */
const BOTH = 56;

/** The page, with the menu beside it where there is room for both. */
function Frame() {
  const rule = useRef<HTMLDivElement>(null);
  const { width, unit } = useBoxSize(rule);
  const { name } = route.value;
  const isWide = width >= BOTH * unit && !NO_MENU.includes(name);
  // A file that is dropped where no page takes it is music of the learner's own.
  const { isOver, onto } = useDrop(bring);
  useLayoutEffect(() => {
    isBeside.value = isWide;
  }, [isWide]);
  return (
    <>
      <div class="frame-rule" ref={rule} aria-hidden="true" />
      <div
        class={`frame${isWide ? ' has-menu' : ''}${isOver ? ' is-over' : ''}`}
        inert={isMenuOpen.value}
        {...(PLAYING.includes(name) ? TAKES_NONE : onto)}
      >
        {isWide && <SideMenu />}
        <Screen />
      </div>
    </>
  );
}

function App({ notices }: { notices?: ComponentChildren }) {
  if (booted.value === 'loading') {
    return (
      <main class="boot" data-testid="opening">
        <Logo size={96} />
        <h1>{APP_NAME}</h1>
        <p class="muted">Opening your practice record…</p>
      </main>
    );
  }
  if (booted.value === 'error') {
    return (
      <main class="boot" data-testid="boot-error">
        <h1>{APP_NAME} could not open its storage</h1>
        <p>{bootError.value}</p>
        <StorageAdvice />
      </main>
    );
  }
  return (
    <>
      <Frame />
      {isMenuOpen.value && <MenuSheet />}
      <Hung />
      <PageBar />
      {notices}
    </>
  );
}

/** The settings by themselves, among the host's own. */
function SettingsAlone() {
  if (booted.value === 'loading') return <p class="muted">Opening your practice record…</p>;
  if (booted.value === 'error')
    return (
      <div data-testid="boot-error">
        <p>
          {APP_NAME} could not open its storage: {bootError.value}
        </p>
        <StorageAdvice />
      </div>
    );
  return <SettingsPage alone />;
}

let opened: Promise<void> | null = null;

/** Opens the practice record: once, however often the app's tab is closed and opened again. */
function openRecord(): Promise<void> {
  opened ??= (async () => {
    const place = recordPlace();
    // On a device that holds nothing yet, what the folder holds is read in before the first screen
    // is drawn. Where there is a record already, or nothing to read in, that screen does not have to
    // wait for the folder: Obsidian may have a great deal to read before it comes to that.
    let folderRead = false;
    await boot(async () => {
      if (!place || !(await store.isEmpty()) || !(await place.hasRecord())) return;
      await initVault();
      folderRead = true;
    });
    // The folder chosen on an earlier visit, if any: what it holds is merged in, then saving carries on.
    if (booted.value === 'ready' && !folderRead) void initVault();
  })();
  return opened;
}

/** Opens the record. When it is open already, what another device has written to its folder since is read in. */
async function openAgain(): Promise<void> {
  const again = opened !== null;
  await openRecord();
  if (again) saveSoon();
}

/** How many boxes of ours are on the screen: the app, and the settings when the host shows those by themselves. */
let boxes = 0;

/** Draws something of ours in a box. Returns the function that takes it out again. */
function draw(what: ComponentChildren, box: HTMLElement): () => void {
  boxes += 1;
  const stopBox = styledBox(box);
  render(what, box);
  return () => {
    boxes -= 1;
    render(null, box);
    stopBox();
    // Nothing goes on sounding behind a closed tab.
    if (boxes === 0) {
      stop();
      restAudio();
      dropPiano();
      dropInstruments();
      dropDrums();
      dropLayers();
      dropTracks();
    }
    void flushFolder();
  };
}

/** When the piano is fetched, after the app has been opened: before anybody wants to hear a note, and after the first screen stands. */
const PIANO_AFTER_MS = 1200;

/** Draws the app in a box and wakes what it listens to. Returns the function that puts it away again. */

export function mountApp(box: HTMLElement, notices?: ComponentChildren): () => void {
  let here = true;
  const stopLinks = HOST === 'web' ? null : followLinksIn(box);
  void openAgain().then(async () => {
    // If the cable was allowed on an earlier visit, pick it up again without asking.
    if ((await midiPermission()) === 'granted' && here) void startMidi();
  });
  const takeOut = draw(<App notices={notices} />, box);
  const stopLook = watchLook();
  const stopFollowing = followPages();
  const stopSpace = followSpace();
  // Everything that has to be there at once is on its way by then.
  // (Only from where the app itself lies. Another site is asked when somebody wants to hear a note.)
  const piano = window.setTimeout(
    () => void fetchPiano(false).catch(() => undefined),
    PIANO_AFTER_MS,
  );
  return () => {
    here = false;
    window.clearTimeout(piano);
    // Nothing goes on listening either, and the cable is free for other programs. A recording that was
    // turned into notes takes a lot of room, which the host may need for something else.
    dropTake();
    stopMic();
    stopMidi();
    stopLook();
    stopFollowing();
    stopSpace();
    stopLinks?.();
    takeOut();
  };
}

/**
 * Draws the settings by themselves, for a host that has a place of its own for
 * them. They are the same ones that the app shows and not a copy: whatever is
 * changed in one place shows in the other at once. `onLink` is told where a
 * link leads that is not to another setting.
 */
export function mountSettings(box: HTMLElement, onLink: (path: string) => void): () => void {
  void openAgain();
  const stopLinks = followLinksIn(box, onLink);
  const takeOut = draw(<SettingsAlone />, box);
  const stopLook = watchLook(false);
  const stopFollowing = effect(() => {
    // The browser's own sliders and lists come in light and in dark.
    box.style.colorScheme = isDarkAround.value ? 'dark' : 'light';
    box.dataset.calm = prefs.value.calm ? 'yes' : 'no';
  });
  return () => {
    stopFollowing();
    stopLook();
    stopLinks();
    takeOut();
  };
}

/** Ends the app for good, for a host that takes it away without closing its own window. */
export async function endApp(): Promise<void> {
  endAudio();
  await opened;
  await endVault();
  store.db.close();
}
