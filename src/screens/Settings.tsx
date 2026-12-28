import { useEffect, useRef, useState } from 'preact/hooks';
import { APP_NAME } from '../app/brand';
import { bringToTop } from '../app/scroll';
import { parse } from '../app/router';
import { GROUPS, SESSION_LENGTH, type Group, type GroupId, type Slider } from '../app/settings';
import { store } from '../app/state';
import { plural } from '../app/format';
import { DeviceSettingsOffer, FolderCard } from './RecordFolder';
import { AllSounds } from './settings/AllSounds';
import { Backup } from './settings/Backup';
import { letGo, shown } from '../app/draft';
import { EXAMPLES, NextSession } from './settings/examples';
import { DeviceMark, Row, SliderControl } from './settings/rows';
import { ThisApp } from './settings/ThisApp';
import { YourDefault } from './settings/YourDefault';
import { PageTop } from '../ui/PageTop';

const GROUP_KEY = 'reprise.settings';

const groupOf = (id: unknown): Group | undefined => GROUPS.find((group) => group.id === id);

/** The group seen last is remembered, so that coming back finds the page as it was left. */
function groupSeenLast(): GroupId {
  try {
    return groupOf(localStorage.getItem(GROUP_KEY))?.id ?? 'sessions';
  } catch {
    return 'sessions';
  }
}

function rememberGroup(id: GroupId): void {
  try {
    localStorage.setItem(GROUP_KEY, id);
  } catch {
    // Then it opens at the first one.
  }
}

/** The length of a session, which decides more than anything below it, and what comes of it. */
function Head() {
  const { minutes } = shown.value;
  return (
    <section class="card set-head" data-testid="sessions-head">
      <div class="set-head-top">
        <h2>{SESSION_LENGTH.name}</h2>
        <strong class="set-big" data-testid="minutes-value">
          {plural(minutes, 'minute')}
        </strong>
      </div>
      <SliderControl setting={SESSION_LENGTH} control={SESSION_LENGTH.control as Slider} />
      <p class="small muted">{SESSION_LENGTH.text}</p>
      <NextSession />
    </section>
  );
}

function RecordGroup() {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => void store.eventCount().then(setCount), []);
  return (
    <>
      <FolderCard hasRecord={(count ?? 0) > 0} />
      <DeviceSettingsOffer />
      <Rows group={groupOf('record')!} />
      <Backup onCount={setCount} />
    </>
  );
}

function Rows({ group }: { group: Group }) {
  const Example = EXAMPLES[group.id];
  return (
    <section class="card" data-testid={`rows-${group.id}`}>
      {Example && (
        <div class="set-example">
          <Example />
        </div>
      )}
      <div class="set-rows">
        {group.rows.map((row) => (
          <Row key={'key' in row ? row.key : row.id} row={row} />
        ))}
      </div>
    </section>
  );
}

function OneGroup({ id }: { id: GroupId }) {
  if (id === 'record') return <RecordGroup />;
  if (id === 'sound')
    return (
      <>
        <AllSounds />
        <Rows group={groupOf('sound')!} />
      </>
    );
  if (id === 'app')
    return (
      <>
        <Rows group={groupOf('app')!} />
        <ThisApp />
      </>
    );
  return <Rows group={groupOf(id)!} />;
}

/**
 * Every setting, a group at a time. `at` is the group to open at. `alone` says
 * that the page is not one of the app's own screens but stands among the
 * settings of the program the app runs in.
 */
export function SettingsPage({ at, alone = false }: { at?: string | undefined; alone?: boolean }) {
  const asked = groupOf(at)?.id;
  const [id, setId] = useState<GroupId>(() => asked ?? groupSeenLast());
  const groups = useRef<HTMLDivElement>(null);
  const show = (next: GroupId) => {
    setId(next);
    rememberGroup(next);
  };
  const bringGroups = () => {
    if (!groups.current) return;
    if (alone) groups.current.scrollIntoView();
    else bringToTop(groups.current);
  };
  useEffect(() => {
    // Sent here for one group in particular: it is what should be seen.
    if (asked) bringGroups();
    return letGo;
  }, []);
  /** A link from one group to another is answered here: the address may say that other one already. */
  const onClick = (event: MouseEvent) => {
    const link = (event.target as Element).closest('a')?.getAttribute('href');
    const to = link?.startsWith('#/settings/') && groupOf(parse(link).args[0]);
    if (!to || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    show(to.id);
    bringGroups();
  };
  return (
    <main
      class={alone ? 'settings-alone' : 'page'}
      onClick={onClick}
      data-testid="settings"
      data-group={id}
    >
      {alone ? (
        <p class="small muted">
          These are the same settings as behind the gear inside {APP_NAME}. What you change here is
          changed there.
        </p>
      ) : (
        <PageTop title="Your settings" label="The app itself" isSettings />
      )}
      <Head />
      <div class="set-groups" role="group" aria-label="Groups of settings" ref={groups}>
        {GROUPS.map((group) => (
          <button
            type="button"
            class={`chip${group.id === id ? ' on' : ''}`}
            aria-pressed={group.id === id}
            onClick={() => show(group.id)}
            data-testid={`group-${group.id}`}
          >
            {group.name}
          </button>
        ))}
      </div>
      <OneGroup key={id} id={id} />
      {id !== 'app' && id !== 'record' && (
        <p class="small muted set-legend">
          <DeviceMark /> is kept for this device only. Everything else is part of your record, and
          goes with it to your other devices.
        </p>
      )}
      <YourDefault />
    </main>
  );
}

/** The settings as one of the app's own screens. */
export const SettingsScreen = ({ at }: { at: string | undefined }) => <SettingsPage at={at} />;
