// A Wikidata that does not exist: six invented people, eight songs by each of
// them, and a shelf of records with some of these songs on it.

export const WRITERS = ['Ada Vale', 'Ben Lind', 'Cora Marsh', 'Dov Reed', 'Eva Moss', 'Finn Hale'];
const WORDS = 'Lamp Harbour River Window Lantern Meadow Bridge Garden'.split(' ');

/** Eight songs by each of them. The first four stand on the shelf, the others only in the catalogue. */
const SONGS = WRITERS.flatMap((writer, w) =>
  WORDS.map((word, i) => ({
    id: `Q${100 + w * 10 + i}`,
    title: `${writer.split(' ')[1]}’s ${word}`,
    writer: `Q${w + 1}`,
    fame: 30 - i,
  })),
);

const line = (song: (typeof SONGS)[number], what: string, name: string, x = '') => ({
  song: { value: `http://www.wikidata.org/entity/${song.id}` },
  links: { value: String(song.fame) },
  what: { value: what },
  name: { value: name },
  ...(x ? { x: { value: `http://www.wikidata.org/entity/${x}` } } : {}),
});

/** What Wikidata would say, if these songs were real. */
export function wikidata(question: string): string {
  const numbers = new Set(question.match(/wd:Q\d+/g)?.map((one) => one.slice(3)));
  const isAsked = (song: (typeof SONGS)[number]) =>
    question.includes('VALUES ?by')
      ? numbers.has(song.writer)
      : question.includes('VALUES ?song')
        ? numbers.has(song.id)
        : question.includes(`"${song.title.replace('’', "'")}"@en`);
  const bindings = SONGS.filter(isAsked).flatMap((song) => [
    line(song, 'title', song.title),
    line(song, 'writer', WRITERS[Number(song.writer.slice(1)) - 1]!, song.writer),
    line(song, 'singer', 'Mira Stone', 'Q900'),
    line(song, 'is', 'song'),
    line(song, 'date', `19${50 + (song.fame % 20)}-01-01T00:00:00Z`),
  ]);
  return JSON.stringify({ results: { bindings } });
}

/** The shelf: what the first three wrote is liked, and one song by the fourth. One song of each waits for a verdict. */
export const shelf = SONGS.filter((_, i) => i % 8 < 5).map((song, i) => ({
  kind: 'vinyl',
  id: `${1 + Math.floor(i / 5)}A${1 + (i % 5)}`,
  data: {
    record: 1 + Math.floor(i / 5),
    side: 'A',
    track: 1 + (i % 5),
    title: song.title,
    artist: 'The Quiet Five',
    writers: WRITERS[Number(song.writer.slice(1)) - 1]!.split(' ')[1]!,
    label: i % 5 === 4 ? 'unheard' : i <= 15 ? 'liked' : 'not_liked',
    dagger: false,
    recordTitle: '',
  },
}));
