// One row of the settings page for each kind of setting. What the settings are
// is in app/settings; nothing here knows any of them by name.

import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { LOOKS } from '../../app/looks';
import { DEFAULT_PREFS, isDeviceKey, type Prefs } from '../../app/prefs';
import {
  isPreset,
  sameValue,
  shownNumber,
  storedNumber,
  type Areas,
  type Choice,
  type LookPick,
  type Preset,
  type Setting,
  type Slider,
  type Typed,
} from '../../app/settings';
import { href } from '../../app/router';
import { catalog, learner } from '../../app/state';
import { hasDrill } from '../../drills/registry';
import { AREA_LABEL, AREAS, type Area } from '../../engine/skills/types';
import { RangeInput } from '../../ui/RangeInput';
import { ColoursControl } from './Colours';
import { Pick } from './Pick';
import { choose, pointed, preview, shown } from '../../app/draft';
import { styleWith } from '../../app/paint';

const patch = (key: keyof Prefs, value: unknown) => ({ [key]: value }) as Partial<Prefs>;

/** Marks a setting that stays with this computer or phone. */
export function DeviceMark() {
  return (
    <svg
      class="device-mark"
      viewBox="0 0 20 14"
      role="img"
      aria-label="Kept for this device only"
      data-testid="device-mark"
    >
      <title>Kept for this device only</title>
      <path d="M2.5 1.5h11v8h-11z M0.7 12.3h11.5" />
      <path class="phone" d="M14.5 4.5h4v8h-4z" />
    </svg>
  );
}

/** What a stored value is called where a setting is written out in words. */
function inWords(setting: Setting, value: unknown): string {
  const { control } = setting;
  switch (control.kind) {
    case 'slider': {
      const n = shownNumber(control, value as number);
      const unit = control.unit ?? '';
      return /^[%:]/.test(unit) ? `${n}${unit}` : `${n} ${unit}`.trim();
    }
    case 'switch':
      return value ? 'on' : 'off';
    case 'choice':
      return control.options.find((option) => option.value === value)?.label ?? String(value);
    default:
      return String(value);
  }
}

/** Says what a changed setting is to begin with, and goes back to it. */
function Usual({ setting }: { setting: Setting }) {
  const { key, control } = setting;
  if (['look', 'areas', 'colours'].includes(control.kind)) return null;
  if (sameValue(shown.value[key], DEFAULT_PREFS[key])) return null;
  return (
    <button
      type="button"
      class="quiet set-usual"
      onClick={() => void choose(patch(key, DEFAULT_PREFS[key]))}
      data-testid={`${key}-usual`}
    >
      Usually {inWords(setting, DEFAULT_PREFS[key])}
    </button>
  );
}

/** A number that can be typed. What is typed counts once the field is left or Enter is pressed. */
function NumberField(props: {
  setting: Setting;
  control: Slider | Typed;
  value: number;
  testId: string;
}) {
  const { control, value } = props;
  const [typing, setTyping] = useState<string | null>(null);
  const keep = () => {
    if (typing === null) return;
    const number = Number(typing.replace(',', '.'));
    setTyping(null);
    if (typing.trim() !== '' && Number.isFinite(number))
      void choose(patch(props.setting.key, storedNumber(control, number)));
  };
  return (
    <input
      type="number"
      class="set-number"
      min={control.min}
      max={control.max}
      step={control.kind === 'slider' ? control.step : 1}
      value={typing ?? value}
      aria-label={props.setting.name}
      onInput={(e) => setTyping((e.target as HTMLInputElement).value)}
      onChange={keep}
      onBlur={keep}
      data-testid={props.testId}
    />
  );
}

export function SliderControl({ setting, control }: { setting: Setting; control: Slider }) {
  const { key, name } = setting;
  const all = shown.value;
  const value = shownNumber(control, all[key] as number);
  const phrase = control.phrase?.(value, all);
  const stored = (event: Event) =>
    patch(key, storedNumber(control, Number((event.target as HTMLInputElement).value)));
  return (
    <>
      <div class="set-line">
        <RangeInput
          min={control.min}
          max={control.max}
          step={control.step}
          value={value}
          aria-label={name}
          aria-valuetext={[inWords(setting, all[key]), phrase].filter(Boolean).join(', ')}
          onInput={(e) => preview(stored(e))}
          onChange={(e) => void choose(stored(e))}
          data-testid={key}
        />
        <span class="set-amount">
          <NumberField setting={setting} control={control} value={value} testId={`${key}-number`} />
          {control.unit && <span class="set-unit">{control.unit}</span>}
        </span>
      </div>
      {phrase && (
        <p class="set-phrase" data-testid={`${key}-phrase`}>
          {phrase}
        </p>
      )}
    </>
  );
}

function SwitchControl({ setting }: { setting: Setting }) {
  const on = shown.value[setting.key] as boolean;
  return (
    <label class="set-switch">
      <input
        type="checkbox"
        role="switch"
        checked={on}
        aria-label={setting.name}
        onChange={(e) => void choose(patch(setting.key, (e.target as HTMLInputElement).checked))}
        data-testid={setting.key}
      />
      <span aria-hidden="true">{on ? 'On' : 'Off'}</span>
    </label>
  );
}

function ChoiceControl({ setting, control }: { setting: Setting; control: Choice }) {
  const value = shown.value[setting.key];
  return (
    <div class="set-picks" role="radiogroup" aria-label={setting.name} data-testid={setting.key}>
      {control.options.map((option) => (
        <Pick
          on={option.value === value}
          label={option.label}
          testId={`${setting.key}-${option.value}`}
          onPick={() => void choose(patch(setting.key, option.value))}
        />
      ))}
    </div>
  );
}

function LookControl({ setting, control }: { setting: Setting; control: LookPick }) {
  const value = shown.value[setting.key];
  return (
    <div class="themes" role="radiogroup" aria-label={setting.name} data-testid={setting.key}>
      {LOOKS.filter((look) => look.scheme === control.scheme).map((look) => (
        <button
          type="button"
          class="theme-choice"
          role="radio"
          aria-checked={value === look.id}
          data-theme={look.id}
          style={styleWith(look, shown.value.colours)}
          data-testid={`look-${look.id}`}
          onClick={() => void choose(patch(setting.key, look.id))}
        >
          <span class="theme-sample" aria-hidden="true">
            <span class="sample-accent">Aa</span>
            <span class="sample-mark" />
            <span class="sample-good" />
            <span class="sample-bad" />
            <span class="sample-link">link</span>
          </span>
          <span class="theme-name">{look.name}</span>
          <span class="theme-blurb">{look.blurb}</span>
        </button>
      ))}
    </div>
  );
}

/** What every song brings with it: the notes to read, the keys to find, the song itself. */
const FROM_SONGS: readonly Area[] = ['song', 'reading', 'keys'];

/** The kinds of practice this build of the app has drills for. */
function areasThereAre(): Area[] {
  const others = catalog.value.fixedSkills().filter((def) => hasDrill(def.drill));
  return AREAS.filter(
    (area) => FROM_SONGS.includes(area) || others.some((def) => def.area === area),
  );
}

/**
 * Whether sessions could be made of one kind of practice alone. Singing is part of them only once
 * it has been begun, and so is the guitar, which begins on its own page.
 */
const canStandAlone = (area: Area): boolean =>
  area === 'voice'
    ? learner().introduced('voice.match')
    : area !== 'guitar' || [...learner().skills.keys()].some((id) => id.startsWith('guitar.'));

function AreasControl({ setting }: { setting: Setting; control: Areas }) {
  const off = shown.value[setting.key] as readonly Area[];
  const areas = areasThereAre();
  const on = areas.filter((area) => !off.includes(area));
  const holding = on.filter(canStandAlone);
  return (
    <>
      <div class="set-picks" role="group" aria-label={setting.name} data-testid={setting.key}>
        {areas.map((area) => {
          const isOn = on.includes(area);
          return (
            <button
              type="button"
              class={`chip${isOn ? ' on' : ''}`}
              aria-pressed={isOn}
              // A session has to be made of something.
              disabled={holding.length === 1 && holding[0] === area}
              onClick={() =>
                void choose(
                  patch(setting.key, isOn ? [...off, area] : off.filter((a) => a !== area)),
                )
              }
              data-testid={`area-${area}`}
            >
              {AREA_LABEL[area]}
            </button>
          );
        })}
      </div>
      {holding.length === 1 && (
        <p class="set-phrase">{AREA_LABEL[holding[0]!]} stays on: a session needs something.</p>
      )}
    </>
  );
}

function Control({ setting }: { setting: Setting }): ComponentChildren {
  const { control } = setting;
  switch (control.kind) {
    case 'slider':
      return <SliderControl setting={setting} control={control} />;
    case 'typed':
      return (
        <NumberField
          setting={setting}
          control={control}
          value={shown.value[setting.key] as number}
          testId={setting.key}
        />
      );
    case 'switch':
      return <SwitchControl setting={setting} />;
    case 'choice':
      return <ChoiceControl setting={setting} control={control} />;
    case 'look':
      return <LookControl setting={setting} control={control} />;
    case 'areas':
      return <AreasControl setting={setting} control={control} />;
    case 'colours':
      return <ColoursControl />;
  }
}

function Words(props: {
  name: string;
  text: string;
  device?: boolean;
  more?: Setting['more'] | undefined;
}) {
  return (
    <div class="set-words">
      <h3>
        {props.name}
        {props.device && <DeviceMark />}
      </h3>
      <p>
        {props.text}
        {props.more && (
          <>
            {' '}
            <a href={href(props.more.at)}>{props.more.words}</a>
          </>
        )}
      </p>
    </div>
  );
}

function PresetRow({ preset }: { preset: Preset }) {
  const all = shown.value;
  const fits = preset.options.find((option) =>
    Object.entries(option.sets).every(([key, value]) => all[key as keyof Prefs] === value),
  );
  return (
    <div class="set-row preset" data-testid={`row-${preset.id}`}>
      <Words name={preset.name} text={preset.text} />
      <div class="set-control">
        <div class="set-picks" role="radiogroup" aria-label={preset.name}>
          {preset.options.map((option) => (
            <Pick
              on={option === fits}
              label={option.label}
              testId={`${preset.id}-${option.label.toLowerCase()}`}
              onPick={() => void choose(option.sets)}
            />
          ))}
        </div>
        {!fits && (
          <p class="set-phrase" data-testid={`${preset.id}-own`}>
            your own
          </p>
        )}
      </div>
    </div>
  );
}

export function Row({ row }: { row: Setting | Preset }) {
  // Leaves nothing lit when the row goes away under the pointer.
  useEffect(() => () => void (pointed.value = null), []);
  if (isPreset(row)) return <PresetRow preset={row} />;
  if (row.when && !row.when(shown.value)) return null;
  const { control, marks } = row;
  const small = control.kind === 'switch' || control.kind === 'typed';
  const tall = control.kind === 'look' || control.kind === 'colours';
  const point = () => void (pointed.value = marks ?? null);
  const leave = () => void (pointed.value = null);
  return (
    <div
      class={`set-row${small ? ' short' : ''}${tall ? ' tall' : ''}`}
      onPointerEnter={point}
      onPointerLeave={leave}
      onFocusCapture={point}
      onBlurCapture={leave}
      data-testid={`row-${row.key}`}
    >
      <Words name={row.name} text={row.text} device={isDeviceKey(row.key)} more={row.more} />
      <div class="set-control">
        <Control setting={row} />
        <Usual setting={row} />
      </div>
    </div>
  );
}
