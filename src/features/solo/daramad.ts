// The opening of every dastgah and of every avaz, sung by one voice alone. The
// music university in Graz recorded them for study and lets everybody have
// them. The app fetches one when its name is touched, straight from there to
// the learner's own device. None of them is part of the app.

import type { Both } from '../../app/farsi';
import { askFor, NoAnswer } from '../../app/host';
import { solos } from '../../app/state';
import type { Solo } from '../../engine/solo/solo';
import { NotTaken } from '../songs/soundfiles';
import { cutShort, pageOf, takeSolo } from './keep';

const SITE = 'https://phaidra.kug.ac.at';
export const LICENCE = 'https://creativecommons.org/licenses/by-nc-nd/4.0/';

const SAHEBGHALAM: Both = ['فرحناز صاحب‌قلم', 'Farahnaz Sahebghalam'];
const ZALPOUR: Both = ['رضا زال‌پور', 'Reza Zalpour'];

export interface Daramad {
  /** What the site keeps it under. */
  from: string;
  name: Both;
  /** How much is downloaded, in MB. */
  size: number;
  by: Both;
}

const sung = (from: string, name: Both, size: number, by = SAHEBGHALAM): Daramad => ({
  from,
  name,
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

/** The one that a recording of the learner's was fetched as, if it was. */
export const daramadOf = ({ from }: Solo): Daramad | undefined =>
  [...DASTGAHS, ...AVAZES].find((one) => one.from === from);

/** Where the site shows it. */
export const siteOf = ({ from }: Daramad): string => `${SITE}/${from}`;

export const keptAs = ({ from }: Daramad): string | undefined =>
  solos.value.find(({ solo }) => solo.from === from)?.id;

/** Several megabytes may take a while, in ms. */
const PATIENCE = 180_000;

/** What is on its way, and everybody who wants to know how far it has come: nothing is fetched twice at once. */
const onTheWay = new Map<string, { page: Promise<string>; tell: Set<(share: number) => void> }>();

/** Fetches one, if it is not among the learner's own already, and says which page it has. */
export function takeDaramad(one: Daramad, onFar: (share: number) => void): Promise<string> {
  const before = onTheWay.get(one.from);
  if (before) {
    before.tell.add(onFar);
    return before.page;
  }
  const tell = new Set([onFar]);
  const page = fetched(one, (share) => tell.forEach((one) => one(share))).finally(() =>
    onTheWay.delete(one.from),
  );
  onTheWay.set(one.from, { page, tell });
  return page;
}

async function fetched(one: Daramad, onFar: (share: number) => void): Promise<string> {
  const id = keptAs(one);
  if (id) {
    await cutShort(id, onFar);
    return pageOf(id);
  }
  const data = await askFor(`${SITE}/api/object/${one.from}/download`, PATIENCE).catch(
    (error: unknown) => {
      if (!(error instanceof NoAnswer)) throw error;
      throw new NotTaken([
        'دانلود نشد. اینترنتت رو چک کن و دوباره امتحان کن.',
        'The download did not work. Check your internet connection and try again.',
      ]);
    },
  );
  const title = `درآمد ${one.name[0]}`;
  const file = new File([data as Uint8Array<ArrayBuffer>], `${title}.flac`, { type: 'audio/flac' });
  return takeSolo([file], onFar, { title, from: one.from });
}
