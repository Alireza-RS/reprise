import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configureHost, followKeys, listenToKeys, momentOf } from '../src/app/host';

// The app runs as a web page and as a tab inside Obsidian. These are the few
// places where the two differ and a mistake would be hard to see: whose keys
// are answered, on whose clock an event is timed, and who owns the address.

/** A window that only knows about its listeners. */
class PretendWindow extends EventTarget {
  readonly listeners = new Set<unknown>();
  override addEventListener(type: string, handler: EventListener): void {
    this.listeners.add(handler);
    super.addEventListener(type, handler);
  }
  override removeEventListener(type: string, handler: EventListener): void {
    this.listeners.delete(handler);
    super.removeEventListener(type, handler);
  }
}

const boxIn = (win: PretendWindow) =>
  ({ ownerDocument: { defaultView: win } }) as unknown as HTMLElement;

/** A key pressed in an element, seen from outside the app's box: only the path names the element. */
function press(
  win: PretendWindow,
  key: string,
  more: {
    in?: object;
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
    view?: PretendWindow;
  } = {},
): void {
  const { in: inside = { tagName: 'DIV' }, ...held } = more;
  const event = Object.assign(new Event('keydown'), { key, ...held });
  Object.defineProperty(event, 'composedPath', { value: () => [inside, { tagName: 'DIV' }, win] });
  win.dispatchEvent(event);
}

describe('the computer’s keys', () => {
  let win: PretendWindow;
  let heard: string[];
  let stop: () => void;

  beforeEach(() => {
    win = new PretendWindow();
    heard = [];
    configureHost({ root: boxIn(win), hasTheKeys: () => true });
    stop = listenToKeys((event) => heard.push(event.key));
  });
  afterEach(() => {
    stop();
    vi.unstubAllGlobals();
    vi.stubGlobal('window', new PretendWindow());
    configureHost({ root: null, hasTheKeys: () => true });
    followKeys();
    vi.unstubAllGlobals();
  });

  it('are heard while a drill listens, and not after', () => {
    press(win, 'c');
    stop();
    press(win, 'd');
    expect(heard).toEqual(['c']);
    expect(win.listeners.size).toBe(0);
  });

  it('are left alone when they are a shortcut of the program around the app', () => {
    press(win, 'c', { ctrlKey: true });
    press(win, 'c', { metaKey: true });
    press(win, 'c', { altKey: true });
    expect(heard).toEqual([]);
  });

  it('are left alone when they are typed into a field, also one inside the app’s own box', () => {
    for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) press(win, 'c', { in: { tagName } });
    press(win, 'c', { in: { tagName: 'DIV', isContentEditable: true } });
    expect(heard).toEqual([]);
    press(win, 'c', { in: { tagName: 'BUTTON' } });
    expect(heard).toEqual(['c']);
  });

  it('are left alone when they are only copies of keys pressed in another window', () => {
    press(win, 'c', { view: new PretendWindow() });
    expect(heard).toEqual([]);
    press(win, 'c', { view: win });
    expect(heard).toEqual(['c']);
  });

  it('are left alone while the learner works in another part of the program', () => {
    let working = false;
    configureHost({ hasTheKeys: () => working });
    press(win, 'c');
    expect(heard).toEqual([]);
    working = true;
    press(win, 'c');
    expect(heard).toEqual(['c']);
  });

  it('are followed into a window of its own, and no longer heard in the first one', () => {
    const second = new PretendWindow();
    configureHost({ root: boxIn(second) });
    followKeys();
    press(win, 'c');
    press(second, 'd');
    expect(heard).toEqual(['d']);
    expect(win.listeners.size).toBe(0);
    expect(second.listeners.size).toBe(1);
  });

  it('are listened for once, however many parts of a screen want them', () => {
    const also: string[] = [];
    const stopAlso = listenToKeys((event) => also.push(event.key));
    expect(win.listeners.size).toBe(1);
    press(win, 'e');
    stopAlso();
    press(win, 'f');
    expect([heard, also]).toEqual([['e', 'f'], ['e']]);
  });
});

describe('the moment of an event', () => {
  const eventAt = (timeStamp: number, timeOrigin?: number) =>
    ({
      timeStamp,
      ...(timeOrigin === undefined ? {} : { view: { performance: { timeOrigin } } }),
    }) as unknown as Event;

  it('is its own time stamp in the window the app’s code runs in', () => {
    expect(momentOf(eventAt(1234.5, performance.timeOrigin))).toBe(1234.5);
    expect(momentOf(eventAt(1234.5))).toBe(1234.5);
  });

  it('is moved over from the clock of a second window, which began later', () => {
    // That window opened 60 seconds after the first. Its 500 is the first window's 60500.
    expect(momentOf(eventAt(500, performance.timeOrigin + 60_000))).toBeCloseTo(60_500, 6);
  });

  it('is now for an event that carries no time', () => {
    const before = performance.now();
    const moment = momentOf(eventAt(0));
    expect(moment).toBeGreaterThanOrEqual(before);
    expect(moment).toBeLessThanOrEqual(performance.now());
  });
});

describe('the address inside another program', () => {
  /** The router as it is in the plugin, where the address bar belongs to Obsidian. */
  async function routerInside() {
    vi.resetModules();
    vi.doMock('../src/app/host', async (original) => ({
      ...(await original<typeof import('../src/app/host')>()),
      HOST: 'obsidian',
    }));
    const host = await import('../src/app/host');
    const router = await import('../src/app/router');
    const told: string[] = [];
    // The box the app is drawn in, in a window that draws its next frame when it is told to.
    const frames = new Map<number, () => void>();
    const view = Object.assign(new EventTarget(), {
      requestAnimationFrame(draw: () => void) {
        frames.set(frames.size + 1, draw);
        return frames.size;
      },
      cancelAnimationFrame: (id: number) => void frames.set(id, () => {}),
    });
    /** How far the screen can be scrolled: its length, less what is seen of it at once. */
    const page = { room: 5000 };
    const root = {
      scrollTop: 0,
      scrollTo: (_: number, down: number) => void (root.scrollTop = Math.min(down, page.room)),
      ownerDocument: { defaultView: view },
    } as unknown as HTMLElement;
    const nextFrame = () => {
      const due = [...frames.values()];
      frames.clear();
      due.forEach((draw) => draw());
    };
    // The program's own history, as Obsidian keeps one for a tab: each step with the trail it was given to keep.
    const steps = [{ path: '', trail: [] as readonly string[] }];
    /** The program's back button, or the app asking for the same. */
    const programBack = () => {
      steps.pop();
      const { path, trail } = steps.at(-1)!;
      router.show(path, trail);
    };
    host.configureHost({
      root,
      onNavigate(path, trail) {
        told.push(path);
        steps.push({ path, trail });
      },
      goBack(path) {
        if (steps.at(-2)?.path !== path) return false;
        programBack();
        return true;
      },
    });
    const here = () => router.pathOf(router.route.value);
    return { router, told, root, page, view, nextFrame, steps, programBack, here };
  }
  afterEach(() => {
    vi.doUnmock('../src/app/host');
    vi.resetModules();
  });

  it('starts at the first screen and tells the program about each move, with the top of the screen in view', async () => {
    const { router, told, root } = await routerInside();
    expect(router.pathOf(router.route.value)).toBe('');
    root.scrollTop = 400;
    router.go('song/twinkle');
    expect(router.route.value).toEqual({ name: 'song', args: ['twinkle'] });
    expect(root.scrollTop).toBe(0);
    router.go('/roadmap');
    router.go('');
    expect(told).toEqual(['song/twinkle', 'roadmap', '']);
  });

  it('is at the top of a new screen even when the one before was still scrolling', async () => {
    const { router, root, nextFrame } = await routerInside();
    router.go('settings');
    router.go('songs');
    // One more step of the scrolling that was under way, after the new screen has come.
    root.scrollTop = 37;
    nextFrame();
    expect(root.scrollTop).toBe(0);
    // From then on the scrolling is the learner's.
    root.scrollTop = 200;
    nextFrame();
    expect(root.scrollTop).toBe(200);
  });

  it('opens and closes a sheet over the home page without moving that page', async () => {
    const { router, told, root, nextFrame, steps, here } = await routerInside();
    root.scrollTop = 400;
    router.go('week');
    nextFrame();
    expect(root.scrollTop).toBe(400);
    // Opened from the home page it closes by the program's own way back, which then shows the home page.
    router.goBackTo('');
    expect([here(), told, steps.length]).toEqual(['', ['week'], 1]);
    nextFrame();
    expect(root.scrollTop).toBe(400);
    // Reached from another page: the way back would lead there, and not to the home page.
    router.go('songs');
    router.go('today');
    router.goBackTo('');
    expect(here()).toBe('');
    expect(told.slice(1)).toEqual(['songs', 'today', '']);
  });

  it('knows the pages gone through, and goes back over them one at a time or home in one', async () => {
    const { router, told, root, nextFrame, steps, here } = await routerInside();
    root.scrollTop = 250;
    for (const page of ['songs', 'song/waltz', 'practise/waltz.1', 'why/beat']) router.go(page);
    expect(router.trail.value).toEqual(['', 'songs', 'song/waltz', 'practise/waltz.1']);
    router.goBackTo('practise/waltz.1');
    expect([here(), router.trail.value]).toEqual(['practise/waltz.1', ['', 'songs', 'song/waltz']]);
    // The step was taken back, not made anew: nothing leads into the lesson again.
    expect(steps.map((step) => step.path)).toEqual(['', 'songs', 'song/waltz', 'practise/waltz.1']);
    router.goBackTo('song/waltz');
    // Two steps in one, to a page further back, are not a step the program can take back, so it is a new one. It still leads back.
    router.go('practise/waltz.1');
    router.goBackTo('songs');
    expect([here(), router.trail.value, told.at(-1)]).toEqual(['songs', [''], 'songs']);
    // Home from anywhere, and then nothing is left of the way there. The home page is shown from its top.
    router.go('song/waltz');
    root.scrollTop = 300;
    router.goBackTo('');
    nextFrame();
    expect([here(), router.trail.value, root.scrollTop]).toEqual(['', [], 0]);
  });

  it('leads one step back to where the learner came from, also from a page they had been to before', async () => {
    const { router, root, nextFrame, here } = await routerInside();
    // From the second lesson a link leads to the first again, to look something up.
    for (const page of ['why', 'why/octave', 'why/fifth']) router.go(page);
    root.scrollTop = 700;
    router.go('why/octave');
    expect(root.scrollTop).toBe(0);
    expect(router.trail.value).toEqual(['', 'why', 'why/octave', 'why/fifth']);
    router.goBackTo('why/fifth');
    nextFrame();
    expect([here(), root.scrollTop]).toEqual(['why/fifth', 700]);
    // And so on, back over every step in turn.
    const gone = [];
    while (router.trail.value.length > 0) {
      router.goBackTo(router.trail.value.at(-1)!);
      gone.push(here());
    }
    expect(gone).toEqual(['why/octave', 'why', '']);
    // The same where the program has no such steps, as in a tab that it has put back: the last time counts, not the first.
    router.show('time', ['', 'why/octave', 'why', 'why/octave']);
    router.goBackTo('why/octave');
    expect([here(), router.trail.value]).toEqual(['why/octave', ['', 'why/octave', 'why']]);
  });

  it('finds the trail again when the program itself goes back, and when a tab is opened where it was', async () => {
    const { router, programBack, here } = await routerInside();
    for (const page of ['roadmap', 'about', '', 'songs', 'song/waltz']) router.go(page);
    programBack();
    programBack();
    expect([here(), router.trail.value]).toEqual(['', []]);
    // Beyond the home page lie the pages from before it, with the trail they had.
    programBack();
    expect([here(), router.trail.value]).toEqual(['about', ['', 'roadmap']]);
    expect(router.show('song/waltz', ['', 'stuck'])).toEqual(['', 'stuck']);
    expect(router.show('song/waltz', ['', 'songs'])).toEqual(['', 'songs']);
    // What an earlier version kept, or nothing at all: then it is a step like any other.
    expect(router.show('time', undefined)).toEqual(['', 'songs', 'song/waltz']);
    expect(router.show('about', [7, null])).toEqual(['', 'songs', 'song/waltz', 'time']);
  });

  it('leads back to a page that was never gone through without making a step on of it', async () => {
    const { router, here } = await routerInside();
    // Opened at a song by its address: nothing is known of how the learner came there.
    router.show('song/waltz', []);
    router.goBackTo('songs');
    expect([here(), router.trail.value]).toEqual(['songs', []]);
  });

  it('shows a page that is gone back to where it was left, as soon as it is long enough', async () => {
    const { router, root, page, view, nextFrame } = await routerInside();
    router.go('songs');
    root.scrollTop = 900;
    router.go('song/waltz');
    expect(root.scrollTop).toBe(0);
    root.scrollTop = 120;
    // At first there is only a little of it to be seen.
    page.room = 300;
    router.goBackTo('songs');
    nextFrame();
    expect(root.scrollTop).toBe(300);
    page.room = 5000;
    nextFrame();
    expect(root.scrollTop).toBe(900);
    // When it has come to rest, or the learner does something, it is theirs to scroll.
    for (let i = 0; i < 8; i += 1) nextFrame();
    root.scrollTop = 40;
    nextFrame();
    expect(root.scrollTop).toBe(40);
    router.go('song/waltz');
    router.goBackTo('songs');
    view.dispatchEvent(new Event('wheel'));
    root.scrollTop = 11;
    nextFrame();
    expect(root.scrollTop).toBe(11);
    // On the way back to one page the learner is off to another: that one is shown from its top.
    router.go('song/waltz');
    root.scrollTop = 50;
    router.goBackTo('songs');
    router.go('about');
    for (let i = 0; i < 3; i += 1) nextFrame();
    expect(root.scrollTop).toBe(0);
  });

  it('always ends at the page the learner came from, and never at the page itself or a session that is over', async () => {
    const { trailTo } = await import('../src/app/router');
    const pages = [
      ...['', 'session', 'songs', 'song/a', 'song/b', 'why', 'why/beat', 'stuck', 'time'],
      ...['flow', 'flow/record', 'flow/drums', 'flow/on/x', 'flow/on/x/tap', 'flow/on/x/tap/4'],
      ...['flow/beats', 'flow/beats/trap', 'hits', 'chart/hit-3', 'chart/hit-3/-2/plain'],
    ];
    /** What is over once it has been left. */
    const over = ['session', 'flow/record', 'flow/drums'];
    let seed = 7;
    const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let [here, trail]: [string, readonly string[]] = ['', []];
    for (let i = 0; i < 4000; i += 1) {
      const next = pages[roll(pages.length)]!;
      if (next === here) continue;
      const before = trail;
      trail = trailTo(next, here, before);
      for (const page of over) expect(trail).not.toContain(page);
      expect(trail.at(-1)).not.toBe(next);
      expect(trail.lastIndexOf('')).toBeLessThanOrEqual(0);
      if (next === '') expect(trail).toEqual([]);
      else if (before.length < 49) expect(trail[0]).toBe('');
      if (next !== '' && !over.includes(here)) expect(trail.at(-1)).toBe(here);
      here = next;
    }
    // Of a way that never comes home again, the last part is remembered.
    trail = [];
    for (let i = 0; i < 200; i += 1) trail = trailTo(`why/${i + 1}`, `why/${i}`, trail);
    expect([trail.length, trail[0], trail.at(-1)]).toEqual([50, 'why/150', 'why/199']);
  });

  it('takes one search after another for one page, and forgets how a song was added once it is there', async () => {
    const { router, here } = await routerInside();
    for (const page of ['songs', 'add', 'add/entert', 'add/entertainer']) router.go(page);
    expect(router.trail.value).toEqual(['', 'songs']);
    // From a search one can go to the notes that were begun and back to what was found.
    router.go('draft/new-1');
    expect(router.trail.value).toEqual(['', 'songs', 'add/entertainer']);
    router.go('song/the-entertainer');
    expect(router.trail.value).toEqual(['', 'songs']);
    // The same after its notes have been changed: the page before is the one the song was opened from.
    router.go('edit/the-entertainer');
    expect(router.trail.value).toEqual(['', 'songs', 'song/the-entertainer']);
    router.go('song/the-entertainer');
    expect([here(), router.trail.value]).toEqual(['song/the-entertainer', ['', 'songs']]);
    // Whoever only looks and goes somewhere else can come back to it.
    router.go('edit/the-entertainer');
    router.go('settings');
    expect(router.trail.value.at(-1)).toBe('edit/the-entertainer');
    // The chords of a hit that a search found are looked at, and the search goes on.
    for (const page of ['songs', 'add/bad', 'chart/hit-3']) router.go(page);
    expect(router.trail.value.slice(-2)).toEqual(['songs', 'add/bad']);
    // What was pasted has become a song: neither the text nor the search before it is a step back.
    for (const page of ['songs', 'add/bad', 'sheet/new/bad', 'chart/own-1']) router.go(page);
    expect(router.trail.value.at(-1)).toBe('songs');
    // On the way to somewhere else the text stays where it was.
    for (const page of ['sheet', 'hits']) router.go(page);
    expect(router.trail.value.slice(-2)).toEqual(['chart/own-1', 'sheet']);
  });

  it('is not told of a move it asked for itself, which would send it in circles', async () => {
    const { router, told } = await routerInside();
    router.go('songs');
    router.show('settings');
    expect(router.route.value.name).toBe('settings');
    router.go('settings');
    expect(told).toEqual(['songs']);
  });

  it('keeps names with unusual characters whole', async () => {
    const { router, told } = await routerInside();
    router.go(`practise/${encodeURIComponent('song.a/b.notes 1')}`);
    expect(router.route.value.args).toEqual(['song.a/b.notes 1']);
    expect(router.parse(told[0]!)).toEqual(router.route.value);
  });

  it('answers a click on one of the app’s own links, and leaves every other link to the program', async () => {
    const { router } = await routerInside();
    const root = new EventTarget() as HTMLElement;
    const stop = router.followLinksIn(root);
    const click = (href: string, tagName = 'A') => {
      const event = new Event('click', { cancelable: true });
      const link = { tagName, getAttribute: () => href };
      Object.defineProperty(event, 'composedPath', {
        value: () => [{ tagName: 'SPAN' }, link, root],
      });
      root.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(click('#/song/twinkle')).toBe(true);
    expect(router.route.value).toEqual({ name: 'song', args: ['twinkle'] });
    expect(click('https://example.org/')).toBe(false);
    expect(router.route.value.name).toBe('song');
    expect(click('#')).toBe(true);
    expect(router.route.value.name).toBe('');
    // A link inside a drawing, as on the map of what is known, is written small.
    expect(click('#/skills/keys.treble.62', 'a')).toBe(true);
    expect(router.route.value).toEqual({ name: 'skills', args: ['keys.treble.62'] });
    expect(click('#')).toBe(true);
    stop();
    expect(click('#/roadmap')).toBe(false);
    expect(router.route.value.name).toBe('');
  });
});
