import type { ComponentChildren } from 'preact';
import { render } from 'preact';
import { useEffect } from 'preact/hooks';
import { APP_NAME } from './app/brand';
import { applyUpdate, initPwa, offlineReady, updateReady } from './app/pwa';
import { href, route } from './app/router';
import { boot, bootError, booted } from './app/state';
import { watchLook } from './app/theme';
import { initVault } from './app/vault';
import { midiPermission, startMidi } from './midi/midi';
import { ALL_PLACES, RoadmapScreen } from './screens/Roadmap';
import { HomeScreen } from './screens/Home';
import { PractiseScreen } from './screens/Practise';
import { SCREENS } from './screens/registry';
import { SessionScreen } from './screens/Session';
import { SettingsScreen } from './screens/Settings';
import { SetupScreen } from './screens/Setup';
import { SongScreen } from './screens/Song';
import { SongsScreen } from './screens/Songs';
import { WhyListScreen, WhyScreen } from './screens/WhyScreens';
import { Logo } from './ui/Logo';
import { Title } from './ui/Title';
import './features';
import './styles/fonts.css';
import './styles/base.css';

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
      return <HomeScreen />;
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
      return <SettingsScreen />;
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

function App() {
  if (booted.value === 'loading') {
    return (
      <main class="boot">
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
        <p class="muted">Private browsing windows often block storage. Try an ordinary window.</p>
      </main>
    );
  }
  // Notices wait for a calm screen: nothing pops up over a drill.
  const calm = ['', 'roadmap', 'settings', 'about'].includes(route.value.name);
  return (
    <>
      <Screen />
      {calm && updateReady.value && (
        <div class="toast" role="status" data-testid="update-toast">
          A newer version is ready.
          <button type="button" onClick={() => applyUpdate()}>
            Use it now
          </button>
        </div>
      )}
      {calm && offlineReady.value && !updateReady.value && <OfflineNotice />}
    </>
  );
}

/** A passing notice: it leaves by itself after a few seconds. */
function OfflineNotice() {
  useEffect(() => {
    const id = window.setTimeout(() => (offlineReady.value = false), 5000);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div class="toast" role="status" data-testid="offline-toast">
      Ready to work without a connection.
      <button type="button" onClick={() => (offlineReady.value = false)}>
        Fine
      </button>
    </div>
  );
}

document.title = APP_NAME;
initPwa();
watchLook();
void boot().then(async () => {
  // The folder chosen on an earlier visit, if any: what it holds is merged in, then saving carries on.
  if (booted.value === 'ready') void initVault();
  // If the cable was allowed on an earlier visit, pick it up again without asking.
  if ((await midiPermission()) === 'granted') void startMidi();
});
render(<App />, document.getElementById('app')!);
