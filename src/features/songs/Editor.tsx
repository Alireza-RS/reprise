// The editor: a page of music that is written note by note from paper, or
// that has come from somewhere else and is put right. There is no clock in it.
// A key gives the note, a tapped picture its shape, and the app counts.

import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { listenToKeys, showWhole } from '../../app/host';
import { whenLeaving } from '../../app/vault';
import { playNote, type Sequence } from '../../audio/engine';
import { readAbc, writeSheet } from '../../engine/score/abc';
import type { Place } from '../../engine/score/edit';
import {
  after,
  begun,
  countAt,
  dot,
  erase,
  furthered,
  goBy,
  hasNotes,
  moveBy,
  onto,
  pickAt,
  press,
  pressWith,
  redone,
  rest,
  shapeTo,
  undone,
  unevenBars,
  type Count,
  type History,
  type Pen,
} from '../../engine/score/pen';
import {
  barNumber,
  inForce,
  octaveOf,
  someBars,
  type Base,
  type Sheet,
  type SheetEvent,
} from '../../engine/score/sheet';
import { noteName, spelledToMidi } from '../../engine/music/notes';
import type { Song } from '../../engine/songs/library';
import { notes, type NoteEvent } from '../../input/hub';
import { Dock } from '../../ui/Dock';
import { Notation } from '../../ui/Notation';
import { PageTop } from '../../ui/PageTop';
import { dropDraft, keepDraft } from './drafts';
import { Finish } from './Finish';
import { Head } from './Head';
import { Icon } from './icons';
import { barsShown, isAtFullEnd, windowFor } from './page';
import { playPage } from './player';
import { shapeName } from './shapes';
import { SheetView } from './SheetView';
import {
  BarsTab,
  ChordsTab,
  current,
  firstOctave,
  KeysTab,
  Shapes,
  SignsTab,
  waitsForMore,
  WordsTab,
} from './tabs';

/** Keys that come down the cable this close together, in milliseconds, are one chord. */
const TOGETHER = 60;
/** How long after a change the page is kept, in milliseconds. */
const KEEP_AFTER = 1500;

const TABS = [
  ['keys', 'Keys'],
  ['signs', 'Signs'],
  ['chords', 'Chords'],
  ['words', 'Words'],
  ['bars', 'Bars'],
] as const;
type Tab = (typeof TABS)[number][0];

/** The digit that stands for a shape: the one it is called by, and 6 for a sixteenth. */
const SHAPE_KEYS: Readonly<Record<string, Base>> = { 1: 1, 2: 2, 4: 4, 8: 8, 6: 16 };

/** "G4, a dotted quarter note"; "a half rest". */
function describe(event: SheetEvent): string {
  const isRest = event.pitches.length === 0;
  const shape = shapeName(event.shape, isRest);
  const a = /^[aeiou]/.test(shape) ? 'an' : 'a';
  if (isRest) return `${a[0]!.toUpperCase()}${a.slice(1)} ${shape}`;
  return `${event.pitches.map((p) => noteName(p, { octave: false })).join(' ')}, ${a} ${shape}`;
}

const amount = (n: number, unit: string) => {
  const whole = Math.floor(n + 0.001);
  const part = n - whole;
  const fraction =
    Math.abs(part - 0.5) < 0.01
      ? '½'
      : Math.abs(part - 0.25) < 0.01
        ? '¼'
        : Math.abs(part - 0.75) < 0.01
          ? '¾'
          : part < 0.01
            ? ''
            : null;
  const text = fraction === null ? n.toFixed(1) : `${whole || !fraction ? whole : ''}${fraction}`;
  return `${text} ${unit}${n > 0 && n <= 1 ? '' : 's'}`;
};

/** What the pen is at, and what can be done next: in two lines on a small phone, so that nothing under them moves. */
function says(pen: Pen): string {
  const event = current(pen);
  if (!hasNotes(pen.sheet) && !event)
    return 'Press the key of the first note, then tap the shape it has.';
  const count = countAt(pen);
  const bar = count.bar === 0 ? 'the notes before bar 1' : `bar ${count.bar}`;
  const what = event ? `${describe(event)}. ` : '';
  if (!pen.writes) return `${what}In ${bar}. Press a key, tap a shape, or drag it.`;
  if (waitsForMore(pen)) return `${what}Go on: three of these take the time of two.`;
  if (count.has > count.of + 0.001)
    return `${what}Too much for ${bar}, by ${amount(count.has - count.of, count.unit)}.`;
  if (isAtFullEnd(pen)) return `${what}That fills ${bar}. On to bar ${count.bar + 1}.`;
  return `${what}Next key, or another shape for this one.`;
}

/** The beats of a bar as boxes that fill up. */
function Beats({ count }: { count: Count }) {
  const boxes = Math.ceil(Math.max(count.of, count.has) - 0.001);
  const bar = count.bar === 0 ? 'Before bar 1' : `Bar ${count.bar}`;
  return (
    <span class="beats-had" data-testid="beats" data-has={count.has} data-of={count.of}>
      <span class="small">
        <span>{bar}</span>
        <span>
          : {Number(count.has.toFixed(2))} of {count.of}
        </span>
      </span>
      <span class="beat-boxes" aria-hidden="true">
        {Array.from({ length: Math.min(16, boxes) }, (_, i) => (
          <i class={i >= count.of ? 'over' : ''}>
            <b style={{ width: `${100 * Math.min(1, Math.max(0, count.has - i))}%` }} />
          </i>
        ))}
      </span>
    </span>
  );
}

function Fold(props: { title: string; testId: string; children: () => ComponentChildren }) {
  const [open, setOpen] = useState(false);
  return (
    <details
      class="fold"
      open={open}
      onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
      data-testid={props.testId}
    >
      <summary>{props.title}</summary>
      {open && props.children()}
    </details>
  );
}

/** The page as text, for whoever would sooner type. */
function AsText({ sheet, onRead }: { sheet: Sheet; onRead: (sheet: Sheet) => void }) {
  const text = useMemo(() => writeSheet(sheet).abc, [sheet]);
  const [typed, setTyped] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  // (Before anything can be typed: a moment later it could be somebody's first letters that go.)
  useLayoutEffect(() => setTyped(null), [text]);
  const read = () => {
    try {
      onRead(readAbc(typed ?? text));
      setProblem('');
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    }
  };
  return (
    <>
      <p class="small muted">
        This is ABC, a way of writing music with letters: C D E F for the notes, a number for how
        many eighths each one lasts, | for a bar line.
      </p>
      <textarea
        rows={10}
        value={typed ?? text}
        spellcheck={false}
        aria-label="The page as ABC text"
        onInput={(e) => setTyped((e.target as HTMLTextAreaElement).value)}
        data-testid="abc-text"
      />
      {problem && <p class="note-box bad">{problem}</p>}
      <button
        type="button"
        onClick={read}
        disabled={typed === null || typed === text}
        data-testid="abc-read"
      >
        Put this on the page
      </button>
    </>
  );
}

export interface EditorProps {
  draftId: string;
  /** The song that is changed, or null for a new one. */
  song: Song | null;
  start: Pen;
  /** Something to say first: that this is a page that was not finished. */
  note?: ComponentChildren;
}

export function Editor({ draftId, song, start, note }: EditorProps) {
  const [history, setHistory] = useState<History>(() => begun(start));
  const live = useRef(history);
  const pen = history.now;
  const { sheet } = pen;
  const isNew = song === null;

  const [tab, setTab] = useState<Tab>('keys');
  const [said, setSaid] = useState('');
  const [from, setFrom] = useState(() => windowFor(sheet, pen.at.bar, 0));
  const [low, setLow] = useState(() => firstOctave(sheet, pen.at.voice));
  const [adds, setAdds] = useState(false);
  const [listens, setListens] = useState(false);
  const [headOpen, setHeadOpen] = useState(isNew && !hasNotes(sheet));
  const [playing, setPlaying] = useState<Place | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isFinishing, setFinishing] = useState(false);
  const player = useRef<Sequence | null>(null);

  const put = (next: History) => {
    live.current = next;
    setHistory(next);
    const { now } = next;
    setFrom((old) => windowFor(now.sheet, now.at.bar + (isAtFullEnd(now) ? 1 : 0), old));
  };
  const stop = () => {
    player.current?.stop();
    player.current = null;
    setPlaying(null);
    setIsPlaying(false);
  };
  const act = (change: (pen: Pen) => Pen | null, whyNot = 'That does not go here.') => {
    stop();
    const next = change(live.current.now);
    setSaid(next ? '' : whyNot);
    if (next) put(after(live.current, next));
  };
  const back = () => {
    stop();
    setSaid('');
    put(undone(live.current));
  };
  const forth = () => {
    stop();
    setSaid('');
    put(redone(live.current));
  };

  /** Lets the note at the pen be heard. */
  const sound = ({ sheet: page, at }: Pen) => {
    const event = page.bars[at.bar]?.voices[at.voice]?.[at.event];
    const up = octaveOf(inForce(page)[at.bar]!.clefs[at.voice]!);
    for (const pitch of event?.pitches ?? []) playNote(spelledToMidi(pitch) + up, { dur: 0.5 });
  };
  const pick = (at: Place, index: number | undefined) => {
    act((p) => pickAt(p, at, index));
    sound(live.current.now);
    if (at.voice !== pen.at.voice) setLow(firstOctave(live.current.now.sheet, at.voice));
  };

  /** While a note is dragged, the page is shown with it at its new place. It counts once it is let go. */
  const held = useRef<History | null>(null);
  const moveNote = (steps: number, isOver: boolean) => {
    held.current ??= live.current;
    const base = held.current;
    const moved = steps === 0 ? base.now : moveBy(base.now, steps);
    if (moved && moved.sheet !== live.current.now.sheet) {
      if (steps !== 0) sound(moved);
      put(steps === 0 ? base : after(base, moved));
    }
    if (isOver) held.current = null;
  };

  // What the instrument, the keys on the screen or the microphone play.
  const lastKey = useRef(-Infinity);
  const hear = (event: NoteEvent) => {
    if (event.confirm || isFinishing || (event.source === 'mic' && !listens)) return;
    const isWithLast = event.source === 'midi' && event.t - lastKey.current < TOGETHER;
    if (event.source === 'midi') lastKey.current = event.t;
    setHeadOpen(false);
    if (isWithLast) put(furthered(live.current, pressWith(live.current.now, event.midi)));
    else act((p) => (adds ? pressWith(p, event.midi) : press(p, event.midi)));
  };
  const hearing = useRef(hear);
  hearing.current = hear;
  useLayoutEffect(() => notes.subscribe((event) => hearing.current(event)), []);

  // The computer's keyboard: arrows go along and move the note, digits are shapes.
  const typed = (event: KeyboardEvent) => {
    if (isFinishing) return;
    const shape = SHAPE_KEYS[event.key];
    const does: Record<string, () => void> = {
      ArrowLeft: () => act((p) => goBy(p, -1)),
      ArrowRight: () => act((p) => goBy(p, 1)),
      ArrowUp: () => moveNote(1, true),
      ArrowDown: () => moveNote(-1, true),
      Backspace: () => act(erase),
      Delete: () => act(erase),
      '.': () => act(dot),
      '0': () => act(rest),
    };
    const it = shape ? () => act((p) => shapeTo(p, shape)) : does[event.key];
    if (!it) return;
    event.preventDefault();
    it();
  };
  const shortcut = (event: KeyboardEvent) => {
    const key = event.key.toLowerCase();
    if (isFinishing || (key !== 'z' && key !== 'y')) return;
    event.preventDefault();
    if (key === 'y' || event.shiftKey) forth();
    else back();
  };
  const typing = useRef({ typed, shortcut });
  typing.current = { typed, shortcut };
  useLayoutEffect(() => {
    const ends = [
      listenToKeys((event) => typing.current.typed(event)),
      listenToKeys((event) => typing.current.shortcut(event), 'with Ctrl'),
    ];
    return () => ends.forEach((end) => end());
  }, []);

  // The page is kept as it goes, and when it or the whole app is left.
  const kept = useRef(start.sheet);
  const isSaved = useRef(false);
  const keep = () => {
    const { now } = live.current;
    if (isSaved.current || kept.current === now.sheet) return;
    kept.current = now.sheet;
    void keepDraft(draftId, now, song?.id);
  };
  useEffect(() => {
    const id = window.setTimeout(keep, KEEP_AFTER);
    return () => window.clearTimeout(id);
  }, [sheet]);
  useEffect(() => {
    const isNotLeaving = whenLeaving(keep);
    return () => {
      isNotLeaving();
      player.current?.stop();
      keep();
    };
  }, []);

  const play = () => {
    if (isPlaying) return stop();
    // From the note that is picked, or what has been written last.
    const first = pen.writes ? Math.max(0, (Math.floor(pen.at.bar / 4) - 1) * 4) : pen.at.bar;
    setIsPlaying(true);
    player.current = playPage(sheet, first, (at) => {
      setPlaying(at);
      if (!at) setIsPlaying(false);
      else setFrom((old) => windowFor(live.current.now.sheet, at.bar, old));
    });
  };

  // Once it is said how the page begins, the notes and the keys are on the screen together, as far
  // as there is room for both. (A page that is opened begins at its top, like every other.)
  const desk = useRef<HTMLDivElement>(null);
  const wasHeadOpen = useRef(false);
  useLayoutEffect(() => {
    if (wasHeadOpen.current && !headOpen)
      showWhole(desk.current!.querySelector('.sheet-view')!, desk.current!);
    wasHeadOpen.current = headOpen;
  }, [headOpen]);

  const count = countAt(pen);
  const uneven = useMemo(() => unevenBars(sheet), [sheet]);
  const shown = barsShown(sheet);
  const last = Math.min(sheet.bars.length, from + shown);
  const goToBar = (bar: number) => {
    const events = sheet.bars[bar]?.voices[pen.at.voice];
    if (events?.length) act((p) => pickAt(p, { ...p.at, bar, event: 0 }));
    setFrom(windowFor(sheet, bar, from));
  };
  const hand = { pen, act };
  const first = song && (song.original ?? song.abc);
  const isOther = useMemo(
    () =>
      !!first &&
      writeSheet(readAbc(first), { bare: true }).abc !== writeSheet(sheet, { bare: true }).abc,
    [first, sheet],
  );

  const head = (
    <Head
      sheet={sheet}
      voice={pen.at.voice}
      isNew={isNew}
      isOpen={headOpen}
      onOpen={setHeadOpen}
      onChange={(next) => act((p) => onto(p, next))}
    />
  );

  return (
    <main class="page editor" data-testid="editor" data-notes={hasNotes(sheet) ? 'yes' : 'no'}>
      <PageTop
        title={isNew ? sheet.title || 'Write a tune' : sheet.title}
        label={isNew ? 'From paper' : 'Change the notes'}
        tone="rust"
        above={song ? `song/${song.id}` : 'add'}
        brief
      />
      {note}
      <div ref={desk} class={headOpen ? '' : 'desk'}>
        <div class="desk-top">
          {sheet.bars.length > shown && (
            <div class="row bar-window">
              <button
                type="button"
                class="corner"
                disabled={from === 0}
                onClick={() => setFrom(Math.max(0, from - shown + 4))}
                aria-label="Earlier bars"
                title="Earlier bars"
                data-testid="bars-earlier"
              >
                <Icon name="back" />
              </button>
              <span class="small muted" data-testid="bars-shown">
                Bars {barNumber(sheet, from)} to {barNumber(sheet, last - 1)} of{' '}
                {barNumber(sheet, sheet.bars.length - 1)}
              </span>
              <button
                type="button"
                class="corner"
                disabled={last >= sheet.bars.length}
                onClick={() => setFrom(Math.min(sheet.bars.length - 1, from + shown - 4))}
                aria-label="Later bars"
                title="Later bars"
                data-testid="bars-later"
              >
                <Icon name="on" />
              </button>
            </div>
          )}
          {!headOpen && head}
        </div>
        <SheetView pen={pen} from={from} playing={playing} onPick={pick} onMove={moveNote} />
        {headOpen && head}
        {uneven.length > 0 && !pen.writes && (
          <p class="small uneven-line" data-testid="uneven">
            {uneven.length === 1 ? 'One bar does' : `${uneven.length} bars do`} not add up:{' '}
            {uneven.slice(0, 8).map(({ bar }, i) => (
              <>
                {i > 0 && ', '}
                <button
                  type="button"
                  class="quiet"
                  onClick={() =>
                    goToBar(sheet.bars.findIndex((_, b) => barNumber(sheet, b) === bar))
                  }
                >
                  {bar}
                </button>
              </>
            ))}
            {uneven.length > 8 && ' and more'}
          </p>
        )}
        {!headOpen && (
          <Dock playing={false}>
            <p class="pen-says" role="status" data-testid="pen-says">
              {said || says(pen)}
            </p>
            <div class="pen-bar">
              <div class="pen-tools">
                <button
                  type="button"
                  class="corner"
                  onClick={back}
                  disabled={history.past.length === 0}
                  aria-label="Undo"
                  title="Undo"
                  data-testid="undo"
                >
                  <Icon name="undo" />
                </button>
                <button
                  type="button"
                  class="corner"
                  onClick={forth}
                  disabled={history.future.length === 0}
                  aria-label="Do it again"
                  title="Do it again"
                  data-testid="redo"
                >
                  <Icon name="redo" />
                </button>
                <button
                  type="button"
                  class="corner"
                  onClick={play}
                  disabled={!hasNotes(sheet)}
                  aria-label={isPlaying ? 'Stop' : 'Hear it'}
                  title={isPlaying ? 'Stop' : 'Hear it'}
                  data-testid="hear"
                >
                  <Icon name={isPlaying ? 'stop' : 'play'} />
                </button>
                <Beats count={count} />
                <button
                  type="button"
                  class="primary"
                  onClick={() => {
                    stop();
                    setFinishing(true);
                  }}
                  disabled={!hasNotes(sheet)}
                  data-testid="finish"
                >
                  Done
                </button>
              </div>
              <Shapes {...hand} />
            </div>
            <div class="pen-tabs" role="tablist" aria-label="What to put on the page">
              {TABS.map(([id, name]) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  class={tab === id ? 'on' : ''}
                  onClick={() => setTab(id)}
                  data-testid={`tab-${id}`}
                >
                  {name}
                </button>
              ))}
            </div>
            <div class="pen-panel" role="tabpanel" data-testid={`panel-${tab}`}>
              {tab === 'keys' && (
                <KeysTab
                  {...hand}
                  low={low}
                  onOctave={(by) => setLow(low + 12 * by)}
                  adds={adds}
                  listens={listens}
                  onListen={setListens}
                />
              )}
              {tab === 'signs' && (
                <SignsTab
                  {...hand}
                  adds={adds}
                  onAdds={(on) => {
                    setAdds(on);
                    if (on) setTab('keys');
                  }}
                />
              )}
              {tab === 'chords' && <ChordsTab {...hand} />}
              {tab === 'words' && <WordsTab {...hand} />}
              {tab === 'bars' && <BarsTab {...hand} />}
              {tab === 'keys' && adds && (
                <p class="row pen-row small" data-testid="adds">
                  Each key is added to this note.
                  <button type="button" onClick={() => setAdds(false)}>
                    That is all
                  </button>
                </p>
              )}
            </div>
          </Dock>
        )}
      </div>
      {first && isOther && (
        <Fold title="The notes as they first arrived" testId="fold-original">
          {() => (
            <>
              <Notation
                abc={writeSheet(someBars(readAbc(first), from, last - 1), { bare: true }).abc}
                label="The notes as they first arrived"
              />
              <button
                type="button"
                onClick={() => act((p) => onto(p, { ...readAbc(first), title: p.sheet.title }))}
                data-testid="from-original"
              >
                Start again from these
              </button>
            </>
          )}
        </Fold>
      )}
      <Fold title="The page as text" testId="fold-text">
        {() => <AsText sheet={sheet} onRead={(next) => act((p) => onto(p, next))} />}
      </Fold>
      {isFinishing && (
        <Finish
          pen={pen}
          song={song}
          onClose={() => setFinishing(false)}
          onBar={(bar) => {
            setFinishing(false);
            goToBar(bar);
          }}
          onSaved={() => {
            isSaved.current = true;
            return dropDraft(draftId);
          }}
        />
      )}
    </main>
  );
}
