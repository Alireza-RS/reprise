// The app itself: which screen is shown, and what happens when it is opened
// and closed. It is put into a web page by main.tsx and into a tab of Obsidian
// by obsidian/app.ts.

import type { ComponentChildren } from 'preact';
import { render } from 'preact';
import { endAudio, restAudio } from '../audio/engine';
import { stopMic } from '../audio/mic';
import { midiPermission, startMidi, stopMidi } from '../midi/midi';
import { HomeScreen } from '../screens/Home';
import { PractiseScreen } from '../screens/Practise';
import { SCREENS } from '../screens/registry';
import { ALL_PLACES, RoadmapScreen } from '../screens/Roadmap';
import { SessionScreen } from '../screens/Session';
import { SettingsScreen } from '../screens/Settings';
import { SetupScreen } from '../screens/Setup';
import { SongScreen } from '../screens/Song';
import { SongsScreen } from '../screens/Songs';
import { WhyListScreen, WhyScreen } from '../screens/WhyScreens';
import { Logo } from '../ui/Logo';
import { Title } from '../ui/Title';
import { APP_NAME } from './brand';
import { HOST, recordPlace } from './host';
import { followLinksIn, href, route } from './router';
import { boot, bootError, booted, store } from './state';
import { watchLook } from './theme';
import { endVault, flushFolder, initVault, saveSoon } from './vault';
import '../features';

// What a host other than a web page needs besides the app itself.
export { show } from './router';
export { lastLook, lookAround } from './theme';
export { flushFolder, saveSoon } from './vault';

function Missing({ name }: { name: string }) {
  // A planned part that has not been built yet is said to be that, not "nothing".
  const planned = ALL_PLACES.find((p) => p.path === name);
  return (
    <main class="page" data-testid="missing" data-planned={planned ? 'yes' : 'no'}>
      <Title text={planned ? `${planned.title}: not built yet` : 'Nothing here'} />
      <p>
        {planned
          ? 'This part of the app is planned and has not been built yet.'
          : 'This address does not lead to a part of the app.'}
      </p>
      <div class="row">
        <a class="button primary" href={href('')}>
          Home
        </a>
        <a class="button" href={href('roadmap')}>
          Roadmap
        </a>
      </div>
    </main>
  );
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
    case 'setup':
      return <SetupScreen />;
    case 'songs':
      return <SongsScreen />;
    case 'song':
      return <SongScreen key={args[0]} songId={args[0] ?? ''} />;
    case 'practise':
      return <PractiseScreen key={args[0]} skillId={args[0] ?? ''} />;
    case 'settings':
      return <SettingsScreen key={args[0]} at={args[0]} />;
    case 'roadmap':
      return <RoadmapScreen />;
    case 'why':
      return args[0] ? <WhyScreen key={args[0]} lessonId={args[0]} /> : <WhyListScreen />;
    default: {
      const Extra = SCREENS[name];
      return Extra ? <Extra key={args.join('/')} args={args} /> : <Missing name={name} />;
    }
  }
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
        <p class="muted">
          {HOST === 'obsidian'
            ? 'Your record is safe in its folder in your vault. Restart Obsidian and open the app again.'
            : 'Private browsing windows often block storage. Try an ordinary window.'}
        </p>
      </main>
    );
  }
  return (
    <>
      <Screen />
      {notices}
    </>
  );
}

let opened: Promise<void> | null = null;

/** Opens the practice record: once, however often the app's tab is closed and opened again. */
function openRecord(): Promise<void> {
  opened ??= (async () => {
    const place = recordPlace();
    // On a device that holds nothing yet, what the folder holds is read in before the first screen
    // is drawn. Where there is a record already, that screen does not have to wait for the folder.
    let folderRead = false;
    await boot(async () => {
      if (!place || (await store.eventCount()) > 0) return;
      await initVault();
      folderRead = true;
    });
    // The folder chosen on an earlier visit, if any: what it holds is merged in, then saving carries on.
    if (booted.value === 'ready' && !folderRead) void initVault();
  })();
  return opened;
}

/** Draws the app in a box and wakes what it listens to. Returns the function that puts it away again. */
export function mountApp(box: HTMLElement, notices?: ComponentChildren): () => void {
  let here = true;
  const stopLook = watchLook();
  const stopLinks = HOST === 'web' ? null : followLinksIn(box);
  const again = opened !== null;
  void openRecord().then(async () => {
    // Another device may have written to the folder while the app was closed.
    if (again) saveSoon();
    // If the cable was allowed on an earlier visit, pick it up again without asking.
    if ((await midiPermission()) === 'granted' && here) void startMidi();
  });
  render(<App notices={notices} />, box);
  return () => {
    here = false;
    render(null, box);
    stopLook();
    stopLinks?.();
    // Nothing goes on listening or sounding behind a closed tab, and the cable is free for other programs.
    stopMic();
    stopMidi();
    restAudio();
    void flushFolder();
  };
}

/** Ends the app for good, for a host that takes it away without closing its own window. */
export async function endApp(): Promise<void> {
  endAudio();
  await opened;
  await endVault();
  store.db.close();
}
