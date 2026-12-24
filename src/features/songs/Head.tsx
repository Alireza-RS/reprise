// What stands at the beginning of the page: its name, the clef, the sharps or
// flats, the time signature and the tempo. Copied from paper it is said once.
// Of a song that is there already it is folded away until it is wanted.

import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { setClef, setKey, setMeter } from '../../engine/score/edit';
import {
  inForce,
  keyWith,
  nameAtFifth,
  signatureOf,
  type Sheet,
  type SheetClef,
  type SheetKey,
} from '../../engine/score/sheet';
import { Notation } from '../../ui/Notation';

const CLEFS: readonly { clef: SheetClef; name: string }[] = [
  { clef: 'treble', name: 'Treble' },
  { clef: 'bass', name: 'Bass' },
  { clef: 'treble-8', name: 'Guitar' },
];

const METERS = ['4/4', '3/4', '2/4', '6/8', '2/2', '3/8', '9/8', '12/8', '5/4', '6/4', '7/8'];

const spelled = ({ letter, alter }: SheetKey['tonic']) =>
  letter + (alter > 0 ? '♯' : alter < 0 ? '♭' : '');

/** "E minor". */
export const keyName = (key: SheetKey) => `${spelled(key.tonic)} ${key.mode}`;

/** "2 sharps", "1 flat", "no sharps or flats". */
export function signatureName(signature: number): string {
  const count = Math.abs(signature);
  if (count === 0) return 'no sharps or flats';
  return `${count} ${signature > 0 ? 'sharp' : 'flat'}${count === 1 ? '' : 's'}`;
}

/** The names of the sharps or flats, in the order they are printed. */
function namesOf(signature: number): string {
  const order = signature > 0 ? 'FCGDAEB' : 'BEADGCF';
  const sign = signature > 0 ? '♯' : '♭';
  return [...order.slice(0, Math.abs(signature))].map((letter) => letter + sign).join(' ');
}

function Field(props: { name: string; why?: string; children: ComponentChildren }) {
  return (
    <div class="head-field">
      <p class="head-name">{props.name}</p>
      {props.children}
      {props.why && <p class="small muted">{props.why}</p>}
    </div>
  );
}

export interface HeadProps {
  sheet: Sheet;
  voice: number;
  /** True for a page that is being copied from paper: then each thing is explained. */
  isNew: boolean;
  isOpen: boolean;
  onOpen: (open: boolean) => void;
  onChange: (sheet: Sheet) => void;
}

export function Head({ sheet, voice, isNew, isOpen, onOpen, onChange }: HeadProps) {
  const clef = inForce(sheet)[0]!.clefs[voice]!;
  const signature = signatureOf(sheet.key);
  const meter = `${sheet.meter.num}/${sheet.meter.den}`;
  const [own, setOwn] = useState(false);
  if (!isOpen) {
    const says = [
      CLEFS.find((c) => c.clef === clef)!.name,
      meter,
      signature === 0 ? signatureName(0) : `${signatureName(signature)} (${namesOf(signature)})`,
      ...(sheet.tempo ? [`${Math.round(sheet.tempo)} beats a minute`] : []),
    ];
    return (
      <div class="head-line" data-testid="page-head">
        <span class="small muted">{says.join(', ')}</span>
        <button type="button" class="quiet" onClick={() => onOpen(true)} data-testid="head-open">
          Change
        </button>
      </div>
    );
  }
  const signatures = Array.from({ length: 15 }, (_, i) => i - 7);
  const isUsual = METERS.includes(meter) && !own;
  const beats = (num: number, den: number) => {
    if (num >= 1 && num <= 32 && [1, 2, 4, 8, 16].includes(den))
      onChange(setMeter(sheet, { num, den }));
  };
  return (
    <section class="card head-card" data-testid="page-head">
      <Field name="What is it called?">
        <input
          type="text"
          class="head-title"
          value={sheet.title}
          aria-label="The name of the tune"
          onChange={(e) =>
            onChange({ ...sheet, title: (e.target as HTMLInputElement).value.trim() })
          }
          data-testid="head-name"
        />
      </Field>
      <Field
        name="Which sign stands at the beginning of the line?"
        {...(isNew
          ? {
              why: 'It says which line is which note. The curl of the treble clef goes round the line of G; the two dots of the bass clef stand on either side of the line of F.',
            }
          : {})}
      >
        <div class="clefs" role="radiogroup" aria-label="Clef">
          {CLEFS.map((one) => (
            <button
              type="button"
              role="radio"
              aria-checked={clef === one.clef}
              class={`clef-button${clef === one.clef ? ' on' : ''}`}
              onClick={() => onChange(setClef(sheet, voice, one.clef))}
              data-testid={`clef-${one.clef}`}
            >
              <span aria-hidden="true">
                <Notation abc={`X:1\nL:1/4\nK:C clef=${one.clef}\nx`} single size={0.45} />
              </span>
              {one.name}
            </button>
          ))}
        </div>
      </Field>
      <Field
        name="How many sharps or flats stand behind it?"
        {...(isNew
          ? {
              why: 'Each of them holds for every note of that name, all the way through, so that it need not be printed again each time.',
            }
          : {})}
      >
        <select
          value={signature}
          aria-label="Sharps or flats at the beginning"
          onChange={(e) => {
            const wanted = Number((e.target as HTMLSelectElement).value);
            onChange(setKey(sheet, keyWith(wanted, sheet.key.mode)));
          }}
          data-testid="head-key"
        >
          {signatures.map((n) => (
            <option value={n}>{n === 0 ? 'None' : `${signatureName(n)}: ${namesOf(n)}`}</option>
          ))}
        </select>
      </Field>
      <Field
        name="Which two numbers stand there?"
        {...(isNew
          ? {
              why: 'The upper one is how many beats a bar has. The lower one says which shape lasts one beat: 4 is a quarter note, 8 an eighth note. A big C means 4/4, and a C with a stroke through it 2/2.',
            }
          : {})}
      >
        <div class="row">
          <select
            value={isUsual ? meter : 'other'}
            aria-label="Time signature"
            onChange={(e) => {
              const wanted = (e.target as HTMLSelectElement).value;
              setOwn(wanted === 'other');
              const [num, den] = wanted.split('/').map(Number);
              if (num && den) beats(num, den);
            }}
            data-testid="head-meter"
          >
            {METERS.map((m) => (
              <option value={m}>{m}</option>
            ))}
            <option value="other">Others</option>
          </select>
          {!isUsual && (
            <>
              <input
                type="number"
                class="set-number"
                min={1}
                max={32}
                value={sheet.meter.num}
                aria-label="Upper number"
                onChange={(e) =>
                  beats(Number((e.target as HTMLInputElement).value), sheet.meter.den)
                }
                data-testid="head-beats"
              />
              <select
                value={sheet.meter.den}
                aria-label="Lower number"
                onChange={(e) =>
                  beats(sheet.meter.num, Number((e.target as HTMLSelectElement).value))
                }
                data-testid="head-unit"
              >
                {[1, 2, 4, 8, 16].map((n) => (
                  <option value={n}>{n}</option>
                ))}
              </select>
            </>
          )}
        </div>
      </Field>
      <Field name="How fast? (Beats a minute, if it says.)">
        <input
          type="number"
          class="set-number"
          min={20}
          max={300}
          value={sheet.tempo ?? ''}
          aria-label="Beats a minute"
          onChange={(e) => {
            const { value } = e.target as HTMLInputElement;
            const { tempo: _, ...rest } = sheet;
            const bpm = Math.min(300, Math.max(20, Number(value)));
            onChange(value === '' ? rest : { ...rest, tempo: bpm });
          }}
          data-testid="head-tempo"
        />
      </Field>
      <button type="button" onClick={() => onOpen(false)} data-testid="head-close">
        That is how it begins
      </button>
    </section>
  );
}

/** The home notes of the two keys that share a signature, for the question which of them it is. */
export const twoKeys = (key: SheetKey): [SheetKey, SheetKey] => {
  const signature = signatureOf(key);
  return [{ tonic: nameAtFifth(signature), mode: 'major' }, keyWith(signature, 'minor')];
};
