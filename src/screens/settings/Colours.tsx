// Changing the colours of a look one by one: a picture of the app in that
// look, a row for each colour, and a word about any that is hard to read.

import { useEffect, useRef, useState } from 'preact/hooks';
import {
  allMended,
  areFarApart,
  dressed,
  faultsIn,
  lyingOn,
  mended,
  paintNamed,
  PAINTS,
  toHex,
  withColour,
  type Fault,
  type OwnColours,
  type Paint,
  type Palette,
} from '../../app/colours';
import { choose, preview, shown } from '../../app/draft';
import { lookToWear, type Look } from '../../app/looks';
import { paletteOf } from '../../app/paint';
import { prefs } from '../../app/state';
import { isDark } from '../../app/theme';
import { Pick } from './Pick';

/**
 * The pipette of the browser, or of Obsidian: it takes the colour of whatever
 * is clicked next, anywhere on the screen. Computers have it, phones do not.
 */
type Pipette = new () => { open(): Promise<{ sRGBHex: string }> };

const pipetteOf = (element: Element): Pipette | undefined =>
  (element.ownerDocument.defaultView as unknown as { EyeDropper?: Pipette } | null)?.EyeDropper;

/** The coloured cards of the picture, as they lie on the home page. */
const CARDS = ['main', 'rust', 'slate', 'sage', 'moss', 'bronze', 'umber'];

/** The app in small, in the look and the colours it is given. Any part of it can be clicked to change its colour. */
function Sample(props: { look: Look; colours: Palette; onPart: (paint: string) => void }) {
  const { look, colours } = props;
  const style = Object.fromEntries(
    Object.entries(colours).map(([name, colour]) => [`--${name}`, colour]),
  );
  const pick = (event: Event) => {
    const part = (event.target as Element).closest('[data-paint]')?.getAttribute('data-paint');
    if (part) props.onPart(part);
  };
  return (
    <div
      class="colour-sample"
      data-theme={look.id}
      data-paint="paper"
      style={style}
      onClick={pick}
      // For the eye and the pointer only: every colour has a row of its own below.
      aria-hidden="true"
      data-testid="colour-sample"
    >
      <div class="sample-page">
        <p class="sample-title" data-paint="ink">
          The title of a <em data-paint="accent">page</em>
        </p>
        <p class="sample-small" data-paint="muted">
          Quieter text, and{' '}
          <span class="sample-link" data-paint="link">
            a link
          </span>
        </p>
        <div class="sample-panel" data-paint="card">
          <span data-paint="ink">Text on a panel</span>
          <span class="sample-buttons">
            <span class="sample-button main" data-paint="primary">
              Main
            </span>
            <span class="sample-button" data-paint="edge">
              Another
            </span>
          </span>
          <span class="sample-signs">
            <span data-paint="good">✓ Right</span>
            <span data-paint="bad">✗ Wrong</span>
            <span data-paint="warn">! Take care</span>
          </span>
        </div>
      </div>
      <div class="sample-side">
        <div class="sample-cards">
          {CARDS.map((card) => (
            <span class={`sample-card tone-${card}`} data-paint={card}>
              <span>{paintNamed(card).name}</span>
              <span class="sample-bar">
                <span />
              </span>
            </span>
          ))}
        </div>
        <div class="sample-keys">
          {[0, 1, 2, 3, 4].map((key) => (
            <span class="sample-white" data-paint="key-white">
              {[1, 2, 4].includes(key) && <span class="sample-black" data-paint="key-black" />}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** One colour: what it is, the colour itself, its code, the pipette, and the way back. */
function PaintRow(props: {
  paint: Paint;
  look: Look;
  colour: string;
  /** Whether it is the learner's own. */
  own: boolean;
  fault: Fault | undefined;
  /** The row whose part of the picture was clicked last. */
  lit: boolean;
  pipette: boolean;
  onMove: (colour: string) => void;
  onChoose: (colour: string | null) => void;
  /** Puts the nearest colour there that is not hard to read. False when there is none. */
  onMend: () => boolean;
  /** No text can be read on the page and on the panels, so there is nothing to offer. */
  noneCan: boolean;
}) {
  const { paint, colour, fault } = props;
  const { id, name } = paint;
  const [typing, setTyping] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [noneFits, setNoneFits] = useState(false);
  const isKept = () => {
    const typed = typing === null ? null : toHex(typing);
    setTyping(null);
    if (typed && typed !== colour) props.onChoose(typed);
  };
  const take = async (from: Element) => {
    setWaiting(true);
    try {
      const { sRGBHex } = await new (pipetteOf(from)!)().open();
      const taken = toHex(sRGBHex);
      if (taken) props.onChoose(taken);
    } catch {
      // Escape was pressed: everything stays as it was.
    }
    setWaiting(false);
  };
  return (
    <div class={`paint${props.lit ? ' lit' : ''}`} data-testid={`paint-${id}`}>
      <div class="paint-words">
        <h4>{name}</h4>
        <p>{paint.text}</p>
      </div>
      <div class="paint-tools">
        <input
          type="color"
          class="swatch"
          value={colour}
          aria-label={name}
          onInput={(e) => props.onMove((e.target as HTMLInputElement).value)}
          onChange={(e) => props.onChoose((e.target as HTMLInputElement).value)}
          data-testid={`colour-${id}`}
        />
        <input
          type="text"
          class="paint-code"
          value={typing ?? colour}
          aria-label={`${name}, as a code`}
          maxLength={7}
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          onFocus={(e) => (e.target as HTMLInputElement).select()}
          onInput={(e) => setTyping((e.target as HTMLInputElement).value)}
          onChange={isKept}
          onBlur={isKept}
          data-testid={`code-${id}`}
        />
        {props.pipette && (
          <button
            type="button"
            class={`pipette${waiting ? ' on' : ''}`}
            aria-label={`Copy a colour from the screen: ${name}`}
            title="Copy a colour: press this, then click anything on your screen"
            onClick={(e) => void take(e.currentTarget as Element)}
            data-testid={`pipette-${id}`}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M13.5 6.5 4 16v4h4l9.5-9.5M11.5 4.5l8 8M15 7l2.2-2.2a2.1 2.1 0 0 1 3 3L18 10" />
            </svg>
          </button>
        )}
      </div>
      {props.own && (
        <button
          type="button"
          class="quiet paint-back"
          onClick={() => props.onChoose(null)}
          data-testid={`back-${id}`}
        >
          Back to {props.look.name}’s
        </button>
      )}
      {fault && (
        <p class="paint-fault" data-testid={`fault-${id}`}>
          <strong>{fault.says}</strong> The contrast is {fault.is.toFixed(1)}, and it should be at
          least {fault.least}.{' '}
          {props.noneCan || noneFits ? (
            'No shade of it works on the page and on the panels at once.'
          ) : (
            <button
              type="button"
              class="quiet"
              onClick={() => setNoneFits(!props.onMend())}
              data-testid={`mend-${id}`}
            >
              Use the nearest shade that works
            </button>
          )}
        </p>
      )}
    </div>
  );
}

/** The colours of the look that is worn when it is light, and of the one when it is dark. */
export function ColoursControl() {
  const all = shown.value;
  const looks = [lookToWear(all, false), lookToWear(all, true)].filter(
    (look, i, both) => both.indexOf(look) === i,
  );
  const [picked, setPicked] = useState<string | null>(null);
  const [lit, setLit] = useState<string | null>(null);
  const [pipette, setPipette] = useState(false);
  /** The colours before each change made here, the latest last. */
  const [before, setBefore] = useState<OwnColours[]>([]);
  const here = useRef<HTMLDivElement>(null);
  useEffect(() => setPipette(!!here.current && !!pipetteOf(here.current)), []);

  const look =
    looks.find(({ id }) => id === picked) ??
    looks.find(({ scheme }) => (scheme === 'dark') === isDark.value) ??
    looks[0]!;
  const palette = paletteOf(look.id);
  if (!palette) return null;
  const own = all.colours[look.id] ?? {};
  const colours = dressed(palette, look.family, own);
  const faults = faultsIn(colours);
  const apart = areFarApart(colours);
  /** Both were chosen, and it is for the learner to say which of them gives way. */
  const noneCan = apart && 'paper' in own && 'card' in own;

  const keep = (next: OwnColours) => {
    // (What is on show may be a colour on its way from one to another. What was kept is what is gone back to.)
    setBefore([...before, prefs.peek().colours]);
    void choose({ colours: next });
  };
  const set = (paint: string, colour: string | null) =>
    // A colour that is the look's own again is not kept as the learner's.
    withColour(all.colours, look.id, paint, colour === plainly(palette, paint) ? null : colour);
  const mend = (paint: string) => {
    const colour = mended(palette, look.family, own, paint);
    if (colour) keep(set(paint, colour));
    return colour !== null;
  };
  /** A part of the picture was clicked: its row comes into view and its colours open. */
  const goTo = (paint: string) => {
    setLit(paint);
    const field = here.current?.querySelector<HTMLInputElement>(`[data-testid="colour-${paint}"]`);
    field?.scrollIntoView({ block: 'nearest' });
    field?.focus({ preventScroll: true });
    try {
      field?.showPicker();
    } catch {
      // Then it opens with one more click, on the row that is marked.
    }
  };

  return (
    <div class="colours" ref={here} data-testid="colours" data-look={look.id}>
      {looks.length > 1 && (
        <div class="set-picks" role="radiogroup" aria-label="Which look to change">
          {looks.map((each) => (
            <Pick
              key={each.id}
              on={each === look}
              label={`${each.name}, when it is ${each.scheme}`}
              testId={`colours-of-${each.id}`}
              onPick={() => setPicked(each.id)}
            />
          ))}
        </div>
      )}
      <Sample look={look} colours={colours} onPart={goTo} />
      <p class="small muted">
        Click a part of the picture to change its colour, or go through them one by one.
        {pipette && ' The pipette copies the colour of anything you click, on the whole screen.'}
      </p>
      {faults.length > 0 && (
        // In the look's own colours, which can be read whatever has become of the rest.
        <div class="note-box bad" data-theme={look.id} role="status" data-testid="colour-faults">
          <p>
            Hard to read or to see like this:{' '}
            {faults.map(({ paint }) => paintNamed(paint).name).join(', ')}.
            {noneCan &&
              ' The page and the panels are so far apart, one light and one dark, that no text can be read on both. Make those two more alike.'}
          </p>
          <div class="row">
            {!noneCan && (
              <button
                type="button"
                class="primary"
                onClick={() =>
                  keep({ ...all.colours, [look.id]: allMended(palette, look.family, own) })
                }
                data-testid="mend-all"
              >
                Use the nearest shades that work
              </button>
            )}
            {before.length > 0 && <UndoButton before={before} setBefore={setBefore} />}
          </div>
        </div>
      )}
      {PAINTS.map((group) => (
        <section class="paints">
          <h3 class="set-label">{group.name}</h3>
          {group.paints.map((paint) => (
            <PaintRow
              key={`${look.id} ${paint.id}`}
              paint={paint}
              look={look}
              colour={lyingOn(colours[paint.id]!, colours.paper!)}
              own={paint.id in own}
              fault={faults.find((fault) => fault.paint === paint.id)}
              lit={lit === paint.id}
              pipette={pipette}
              onMove={(colour) => preview({ colours: set(paint.id, colour) })}
              onChoose={(colour) => keep(set(paint.id, colour))}
              onMend={() => mend(paint.id)}
              noneCan={apart}
            />
          ))}
        </section>
      ))}
      <div class="row">
        {before.length > 0 && faults.length === 0 && (
          <UndoButton before={before} setBefore={setBefore} />
        )}
        <button
          type="button"
          class="quiet"
          disabled={Object.keys(own).length === 0}
          onClick={() => keep({ ...all.colours, [look.id]: {} })}
          data-testid="colours-original"
        >
          All of {look.name}’s own colours
        </button>
      </div>
      <p class="small muted">
        Contrast says how far apart two colours are in lightness: 1 is no difference at all, 21 is
        black on white. Text is easy to read from 4.5, large signs from 3.
      </p>
    </div>
  );
}

/** A look's own colour the way a colour field shows it, with nothing seen through it. */
const plainly = (palette: Palette, paint: string) => lyingOn(palette[paint]!, palette.paper!);

function UndoButton(props: { before: OwnColours[]; setBefore: (all: OwnColours[]) => void }) {
  return (
    <button
      type="button"
      onClick={() => {
        void choose({ colours: props.before.at(-1)! });
        props.setBefore(props.before.slice(0, -1));
      }}
      data-testid="colours-undo"
    >
      Undo
    </button>
  );
}
