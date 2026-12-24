import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { bringToTop } from '../app/host';
import { href } from '../app/router';
import { GROUPS, SESSION_LENGTH, type Group, type GroupId, type Slider } from '../app/settings';
import { store } from '../app/state';
import { plural } from '../app/format';
import { Title } from '../ui/Title';
import { DeviceSettingsOffer, FolderCard } from './RecordFolder';
import { Backup } from './settings/Backup';
import { shown } from './settings/draft';
import { EXAMPLES, NextSession } from './settings/examples';
import { DeviceMark, Row, SliderControl } from './settings/rows';
import { ThisApp } from './settings/ThisApp';
import { YourDefault } from './settings/YourDefault';

const GROUP_KEY = 'reprise.settings';

const groupOf = (id: unknown): Group | undefined => GROUPS.find((group) => group.id === id);

function groupSeenLast(): GroupId {
  try {
    return groupOf(localStorage.getItem(GROUP_KEY))?.id ?? 'sessions';
  } catch {
    return 'sessions';
  }
}

/** The group on show. It is remembered, so that coming back finds the page as it was left. */
const open = signal<GroupId | null>(null);

function show(id: GroupId): void {
  open.value = id;
  try {
    localStorage.setItem(GROUP_KEY, id);
  } catch {
    // It is remembered until the app is closed.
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
  if (id === 'app') return <ThisApp />;
  return <Rows group={groupOf(id)!} />;
}

/** Every setting, a group at a time. `at` is the group to open at, from the address. */
export function SettingsScreen({ at }: { at: string | undefined }) {
  const asked = groupOf(at)?.id;
  const [first] = useState(() => (open.value = asked ?? open.peek() ?? groupSeenLast()));
  const id = open.value ?? first;
  const groups = useRef<HTMLDivElement>(null);
  // Sent here for one group in particular: it is what should be seen.
  useEffect(() => {
    if (asked && groups.current) bringToTop(groups.current);
  }, []);
  return (
    <main class="page" data-testid="settings" data-group={id}>
      <div class="topbar">
        <a class="back" href={href('')} aria-label="Back to the start">
          ←
        </a>
        <Title text="Your settings" />
      </div>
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
