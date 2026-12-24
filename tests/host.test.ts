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
    const frames: (() => void)[] = [];
    const root = {
      scrollTop: 0,
      scrollTo: (_across: number, down: number) => void (root.scrollTop = down),
      ownerDocument: {
        defaultView: { requestAnimationFrame: (draw: () => void) => frames.push(draw) },
      },
    } as unknown as HTMLElement;
    const nextFrame = () => frames.splice(0).forEach((draw) => draw());
    // The program's own back button: how often it was asked for, and whether it can go back at all.
    const back = { asked: 0, works: true };
    const goBack = () => {
      back.asked += 1;
      return back.works;
    };
    host.configureHost({ root, onNavigate: (path) => told.push(path), goBack });
    return { router, told, root, nextFrame, back };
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
    const { router, told, root, nextFrame, back } = await routerInside();
    root.scrollTop = 400;
    router.go('week');
    nextFrame();
    expect(root.scrollTop).toBe(400);
    // Opened from the home page it closes by the program's own way back, which then shows the home page.
    router.closeOverHome();
    expect([back.asked, told]).toEqual([1, ['week']]);
    router.show('');
    nextFrame();
    expect(root.scrollTop).toBe(400);
    // Where the program has no way back, closing is a move like any other.
    back.works = false;
    router.go('stuck');
    router.closeOverHome();
    expect([back.asked, told]).toEqual([2, ['week', 'stuck', '']]);
    expect(router.pathOf(router.route.value)).toBe('');
    // Reached from another page: the way back would lead there, and not to the board.
    router.go('songs');
    router.go('today');
    router.closeOverHome();
    expect(back.asked).toBe(2);
    expect(told.slice(3)).toEqual(['songs', 'today', '']);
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
    const click = (href: string) => {
      const event = new Event('click', { cancelable: true });
      const link = { tagName: 'A', getAttribute: () => href };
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
    stop();
    expect(click('#/roadmap')).toBe(false);
    expect(router.route.value.name).toBe('');
  });
});
