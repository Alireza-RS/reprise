// Where a beat came from that the search of earlier versions brought, in plain
// words: the site it lies on, and what its maker allows.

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
