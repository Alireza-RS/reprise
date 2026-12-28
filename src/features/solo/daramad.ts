// The opening of every dastgah and of every avaz, sung by one voice alone. The
// music university in Graz recorded them for study and lets everybody have
// them. The app fetches one when its name is touched, straight from there to
// the learner's own device. None of them is part of the app.
//
// In some of them a second voice sings as well: Mohammad Motamedi, who has
// given his prayers to everybody (see borrowed/motamedi). A web page cannot
// read the files on his site, so these are copies that lie beside the app.

import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import pieces from '../../../borrowed/motamedi/pieces.json';
import type { Both } from '../../app/farsi';
import { askFor, instrumentFile, NoAnswer } from '../../app/host';
import { solos, store } from '../../app/state';
import { HIS, isHis } from '../../engine/solo/his';
import type { Placed, Solo } from '../../engine/solo/solo';
import { NotTaken } from '../songs/soundfiles';
import { avazes, cutShort, isBegun, pageOf, takeSolo, type Kept } from './keep';

const SITE = 'https://phaidra.kug.ac.at';
export const LICENCE = 'https://creativecommons.org/licenses/by-nc-nd/4.0/';

const SAHEBGHALAM: Both = ['فرحناز صاحب‌قلم', 'Farahnaz Sahebghalam'];
const ZALPOUR: Both = ['رضا زال‌پور', 'Reza Zalpour'];

export interface Daramad {
  /** What the site keeps it under, what the app's own copy is called, or what the record has it under where it is the learner's own. */
  from: string;
  /** The dastgah or the avaz it is sung in. */
  name: Both;
  /** What it is of that. */
  title: Both;
  /** How much is downloaded, in MB. */
  size: number;
  by: Both;
  /** What kind of piece it is, where that has to be said. */
  about?: Both;
  /** Its home note, where the app would take another one for it. */
  home?: number;
  /** The learner has put it here: a stretch of a recording of their own. */
  isOwn?: boolean;
}

const sung = (from: string, name: Both, size: number, by = SAHEBGHALAM): Daramad => ({
  from,
  name,
  title: [`درآمد ${name[0]}`, `Daramad of ${name[1]}`],
  size,
  by,
});

/**
 * Where somebody begins who knows none of this: its notes are nearly those of
 * a piano, and its first phrase is one long note. After it comes one with a
 * note that no piano has.
 */
export const MAHUR = sung('o:127122', ['ماهور', 'Mahur'], 4.6);
export const SHUR = sung('o:127377', ['شور', 'Shur'], 3.6);

/** The seven dastgahs. */
export const DASTGAHS: readonly Daramad[] = [
  MAHUR,
  SHUR,
  sung('o:127131', ['سه‌گاه', 'Segah'], 7.7),
  sung('o:127145', ['چهارگاه', 'Chahargah'], 4.6),
  sung('o:127372', ['همایون', 'Homayun'], 2.1),
  sung('o:127154', ['نوا', 'Nava'], 5.3),
  sung('o:127138', ['راست‌پنج‌گاه', 'Rast-Panjgah'], 3.7, ZALPOUR),
];
/** The five avazes that belong to them. */
export const AVAZES: readonly Daramad[] = [
  sung('o:127368', ['ابوعطا', 'Abu’ata'], 5.5),
  sung('o:127347', ['بیات ترک', 'Bayat-e Tork'], 5.5),
  sung('o:127350', ['افشاری', 'Afshari'], 5.7),
  sung('o:127352', ['دشتی', 'Dashti'], 4.6),
  sung('o:127371', ['بیات اصفهان', 'Bayat-e Esfahan'], 8.3),
];

/** Mohammad Motamedi, by his family name, and the site of his own that these are from. */
export const MOTAMEDI = {
  name: ['محمد معتمدی', 'Mohammad Motamedi'] as Both,
  short: ['معتمدی', 'Motamedi'] as Both,
  site: 'https://mohammadmotamedi.com',
};

type Piece = keyof typeof pieces;

const prayer = (piece: Piece, name: Both, own: Partial<Daramad> = {}): Daramad => ({
  from: `${HIS}${piece}`,
  name,
  title: [`مناجات در ${name[0]}`, `A prayer in ${name[1]}`],
  size: Number((pieces[piece].bytes / 1_000_000).toFixed(1)),
  by: MOTAMEDI.name,
  about: [
    'مناجات یعنی شعری که خواننده توش با خدا حرف می‌زنه. این، اولشه.',
    'A prayer (monajat) is a poem in which the singer speaks to God. This is how it begins.',
  ],
  ...own,
});

/**
 * What he sings in the same dastgahs and avazes: how a piece begins, but of Segah a part that comes
 * later, and of Homayun a couplet from the middle. That one ends on the home note of the whole piece,
 * and so it is counted from there. Its other phrases come to rest higher up.
 */
export const PRAYERS = {
  shur: prayer('shur', SHUR.name),
  segah: prayer('segah', DASTGAHS[2]!.name, {
    title: ['مخالف سه‌گاه', 'Mokhalef of Segah'],
    about: [
      'مخالف یه تیکه از سه‌گاهه که بعد از درآمد می‌آد و بالاتر خونده می‌شه.',
      'Mokhalef is a part of Segah that comes after the daramad and is sung higher.',
    ],
    home: 61.3,
  }),
  homayun: prayer('homayun', DASTGAHS[4]!.name, {
    about: [
      'مناجات یعنی شعری که خواننده توش با خدا حرف می‌زنه. این یه بیت از وسطشه، و نفس آخرش ۱۷ ثانیه‌ست.',
      'A prayer (monajat) is a poem in which the singer speaks to God. This is a couplet from the middle of it, and its last breath takes 17 seconds.',
    ],
    home: 59.7,
  }),
  tork: prayer('tork', AVAZES[1]!.name),
  afshari: prayer('afshari', AVAZES[2]!.name),
  dashti: prayer('dashti', AVAZES[3]!.name),
};

const ALL: readonly Daramad[] = [...DASTGAHS, ...AVAZES, ...Object.values(PRAYERS)];

/** A dastgah or an avaz, by the recording for study that opens it. */
export const studied = (from: string): Daramad | undefined =>
  [...DASTGAHS, ...AVAZES].find((one) => one.from === from);

/** What the app has fetched a recording as, if it has. */
const fetchedAs = ({ from }: Pick<Solo, 'from'>): Daramad | undefined =>
  ALL.find((one) => one.from === from);

/** The recording that a stretch is from. */
export const wholeOf = ({ of }: Placed): Solo | undefined =>
  solos.value.find(({ id }) => id === of)?.solo;

/** What a recording is called wherever it stands among others. A stretch of one has the name of its dastgah in front. */
export function titleOf(solo: Solo): Both {
  const { title, placed } = solo;
  const one = placed && studied(placed.in);
  if (!one) return [title, fetchedAs(solo)?.title[1] ?? title];
  const whole = wholeOf(placed)?.title ?? title;
  return [`${one.name[0]}، ${whole}`, `${one.name[1]}, ${whole}`];
}

/** A stretch that the learner has put in a dastgah, as one more voice there. */
function ownVoice({ id, solo }: Kept): Daramad | undefined {
  const { placed } = solo;
  const one = placed && studied(placed.in);
  if (!one) return undefined;
  const title = wholeOf(placed)?.title ?? solo.title;
  const by = placed.by || title;
  return { from: id, name: one.name, title: [title, title], size: 0, by: [by, by], isOwn: true };
}

/** All who sing in the same dastgah or avaz: first the voice that was recorded for study, last what the learner has put there. */
export const voicesIn = ({ name }: Daramad): readonly Daramad[] =>
  [...ALL, ...solos.value.flatMap((kept) => ownVoice(kept) ?? [])].filter(
    (one) => one.name === name,
  );

/** As which voice of which dastgah a recording of the learner's stands there, if it does. */
export const daramadOf = (kept: Kept): Daramad | undefined =>
  kept.solo.placed ? ownVoice(kept) : fetchedAs(kept.solo);

/** A recording with the home note that is known of it, where the learner has not chosen another. */
export function withHome(solo: Solo): Solo {
  const home = solo.home ?? fetchedAs(solo)?.home;
  return home === undefined ? solo : { ...solo, home };
}

/** Where the site shows it. */
export const siteOf = ({ from }: Daramad): string => `${SITE}/${from}`;

export const keptAs = ({ from, isOwn }: Daramad): string | undefined =>
  isOwn ? from : solos.value.find(({ solo }) => solo.from === from)?.id;

/** What the learner has put in a dastgah, but its sound is not on this device: the record has come here without it. */
const silent = signal<ReadonlySet<string>>(new Set());

/** Looks which of them have no sound here. */
export function useSilent(): void {
  const all = solos.value;
  useEffect(() => {
    const own = all.filter(({ solo }) => solo.placed);
    void Promise.all(
      own.map(async ({ id, solo: { file } }) => (file && (await store.hasBlob(file)) ? [] : [id])),
    ).then((ids) => (silent.value = new Set(ids.flat())));
  }, [all]);
}
export const isSilent = ({ from }: Daramad): boolean => silent.value.has(from);

/** Whether a voice can be heard at once. */
export const isHere = (one: Daramad): boolean => keptAs(one) !== undefined && !isSilent(one);

/** The voice that somebody has chosen in a dastgah, for as long as the app is open. */
const chosen = new Map<Both, string>();
export const choose = ({ name, from }: Pick<Daramad, 'name' | 'from'>): void =>
  void chosen.set(name, from);

/** The voice that a dastgah opens with: the one chosen last, or sung from last, or else the first that is here. */
export function voiceFor(one: Daramad): Daramad {
  const all = voicesIn(one);
  const which = (its: string | undefined) => all.find(({ from }) => from === its);
  const sung = avazes().find((kept) => isBegun(kept.solo) && which(daramadOf(kept)?.from));
  return (
    which(chosen.get(one.name)) ?? (sung && which(daramadOf(sung)?.from)) ?? all.find(isHere) ?? one
  );
}

/** Several megabytes may take a while, in ms. */
const PATIENCE = 180_000;

interface Way {
  page: Promise<string>;
  /** Everybody who wants to know how far it has come. */
  tell: Set<(share: number) => void>;
}
/** What is on its way: nothing is fetched twice at once. */
const onTheWay = signal<ReadonlyMap<string, Way>>(new Map());

export const isOnItsWay = ({ from }: Daramad): boolean => onTheWay.value.has(from);

/** Fetches one, if it is not among the learner's own already, and says which page it has. */
export function takeDaramad(one: Daramad, onFar?: (share: number) => void): Promise<string> {
  const { from, isOwn } = one;
  if (isOwn) return Promise.resolve(pageOf(from));
  const before = onTheWay.peek().get(from);
  if (before) {
    if (onFar) before.tell.add(onFar);
    return before.page;
  }
  const tell = new Set(onFar && [onFar]);
  const page = fetched(one, (share) => tell.forEach((it) => it(share))).finally(
    () => (onTheWay.value = new Map([...onTheWay.peek()].filter(([its]) => its !== from))),
  );
  onTheWay.value = new Map([...onTheWay.peek(), [from, { page, tell }]]);
  return page;
}

/** Fetches whatever voice of its dastgah is not here yet. Nobody has asked for it, so nothing is said where that does not work. */
export async function takeOthers(one: Daramad): Promise<void> {
  for (const other of voicesIn(one))
    if (!keptAs(other)) await takeDaramad(other).catch(() => undefined);
}

async function fetched(one: Daramad, onFar: (share: number) => void): Promise<string> {
  const id = keptAs(one);
  if (id) {
    await cutShort(id, onFar);
    return pageOf(id);
  }
  const { from } = one;
  const [title] = one.title;
  const missing = (error: unknown): never => {
    if (!isHis(from) && !(error instanceof NoAnswer)) throw error;
    throw new NotTaken([
      'دانلود نشد. اینترنتت رو چک کن و دوباره امتحان کن.',
      'The download did not work. Check your internet connection and try again.',
    ]);
  };
  const file = isHis(from)
    ? new File([await instrumentFile(from, true).catch(missing)], `${title}.mp3`, {
        type: 'audio/mpeg',
      })
    : new File(
        [
          (await askFor(`${SITE}/api/object/${from}/download`, PATIENCE).catch(
            missing,
          )) as Uint8Array<ArrayBuffer>,
        ],
        `${title}.flac`,
        { type: 'audio/flac' },
      );
  return takeSolo([file], onFar, { title, from });
}
