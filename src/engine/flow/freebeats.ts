// Beats that their makers share with everybody, as Openverse lists them.
//
// Openverse is a catalogue of works under open licences, kept by the people
// of WordPress. Of a piece of sound it knows what it is called, who made it,
// on which site it lies and on what terms it is shared. This file knows how
// it is asked and how its answer is read. Nothing here fetches anything.
//
// It answers a visitor without a key a few times a day, and gives twenty
// pieces in one answer. So nothing is asked before somebody presses a button,
// and what was asked once in a sitting is not asked again.

/** Where sound is looked for there. */
export const LIBRARY = 'https://api.openverse.org/v1/audio/';
/** How many pieces come in one answer to a visitor without a key. */
export const IN_ONE_ANSWER = 20;

/** Where a beat was found: who made it, where it lies, and on what terms it is shared. */
export interface Source {
  /** Who made it. Empty where nobody is named. */
  by: string;
  /** The site it lies on, as Openverse calls it: "jamendo", "freesound". */
  from: string;
  /** Its page there. Empty where none is given. */
  page: string;
  /** Its terms, as Creative Commons abbreviates them: "by", "by-nc-sa", "cc0". */
  terms: string;
  /** Where those terms are written out. Empty where that is not said. */
  termsAt: string;
}

export interface FreeBeat extends Source {
  id: string;
  title: string;
  /** The sound file itself. */
  file: string;
  /** How long it is, in seconds, and how large, in bytes, where that is known. */
  seconds: number | null;
  bytes: number | null;
  /** What kind of file it is: "mp3", "ogg". Empty where that is not said. */
  kind: string;
}

export interface Answer {
  /** How many pieces fit the words in all, and how many answers they fill. */
  all: number;
  pages: number;
  found: FreeBeat[];
}

/** The address that asks for the pieces that fit some words. */
export function questionFor(words: string, page = 1): string {
  const question = new URLSearchParams({
    q: words.trim().replace(/\s+/g, ' '),
    // Music, and single sounds, among which the loops are. No talk: podcasts, read books and news.
    category: 'music,sound_effect',
    page_size: String(IN_ONE_ANSWER),
    page: String(page),
  });
  return `${LIBRARY}?${question.toString()}`;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const amount = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
/** A page of the app is fetched securely, and may fetch nothing that is not. A link may lead anywhere on the web. */
const fetched = (address: string): string => (/^https:\/\/\S+$/i.test(address) ? address : '');
const linked = (address: string): string => (/^https?:\/\/\S+$/i.test(address) ? address : '');

/**
 * Reads an answer. Whatever in it is not a piece with a name of its own and a
 * sound file that can be fetched is left out, and nothing in it is trusted to
 * be there.
 */
export function readAnswer(json: unknown): Answer {
  const answer = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>;
  const found: FreeBeat[] = [];
  for (const one of Array.isArray(answer.results) ? answer.results : []) {
    if (!one || typeof one !== 'object') continue;
    const it = one as Record<string, unknown>;
    const id = text(it.id);
    const file = fetched(text(it.url));
    if (!id || !file) continue;
    // Openverse gives the length in thousandths of a second.
    const long = amount(it.duration);
    found.push({
      id,
      title: text(it.title) || 'Untitled',
      by: text(it.creator),
      from: text(it.source) || text(it.provider),
      page: linked(text(it.foreign_landing_url)),
      file,
      seconds: long === null ? null : long / 1000,
      bytes: amount(it.filesize),
      kind: text(it.filetype).toLowerCase(),
      terms: text(it.license).toLowerCase(),
      termsAt: linked(text(it.license_url)),
    });
  }
  return {
    all: amount(answer.result_count) ?? found.length,
    pages: amount(answer.page_count) ?? 1,
    found,
  };
}

/** What only the source of a beat is: that is kept with it. */
export const sourceOf = ({ by, from, page, terms, termsAt }: Source): Source => ({
  by,
  from,
  page,
  terms,
  termsAt,
});

const SITES: Readonly<Record<string, string>> = {
  jamendo: 'Jamendo',
  freesound: 'Freesound',
  wikimedia_audio: 'Wikimedia Commons',
  ccmixter: 'ccMixter',
};
/** What the site a beat lies on is called. */
export function siteName(from: string): string {
  const known = SITES[from];
  if (known) return known;
  const plain = from.replace(/_/g, ' ').trim();
  return plain ? plain[0]!.toUpperCase() + plain.slice(1) : 'its own site';
}

/**
 * What the maker of a beat allows, in a sentence. To play it and to rap over
 * it at home is free with every one of these. They differ in what may be done
 * with it in front of others.
 */
export function plainTerms(terms: string): string {
  const parts = terms.split('-');
  const has = (part: string) => parts.includes(part);
  if (terms === 'cc0' || terms === 'pdm')
    return 'Its maker has given it away. It is free for anything, and nobody has to be named.';
  if (!has('by')) return 'It is shared on terms of its own, which its page says.';
  if (has('nd'))
    return `It is free to use for yourself. It may be passed on only as it is, with its maker named${has('nc') ? ', and not for money' : ''}. What is made with it may not be published.`;
  const asked = [
    'name its maker',
    ...(has('nc') ? ['take no money for it'] : []),
    ...(has('sa') ? ['share it on the same terms'] : []),
  ];
  const listed =
    asked.length === 1 ? asked[0]! : `${asked.slice(0, -1).join(', ')} and ${asked.at(-1)!}`;
  return `It is free to use. If you publish something made with it, ${listed}.`;
}

/** The same search on Openverse's own site, where nobody counts how often a visitor asks. */
export const sameSearchThere = (words: string): string =>
  `https://openverse.org/search/audio?q=${encodeURIComponent(words.trim())}`;

/** A search for the instrumental of a song on Tidal. Such music is sold and streamed, and given away nowhere. */
export function tidalSearch(words: string): string {
  const asked = words.trim().replace(/\s+/g, ' ');
  const whole = /\binstrumental\b/i.test(asked) ? asked : `${asked} instrumental`.trim();
  return `https://tidal.com/search?q=${encodeURIComponent(whole)}`;
}

/** What kind of sound a file is said to be, by the ending of its name. */
const KINDS: Readonly<Record<string, string>> = {
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  flac: 'audio/flac',
};
export const kindOfSound = (kind: string): string => KINDS[kind] ?? '';
