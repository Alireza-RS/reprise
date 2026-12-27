// src/engine/songs/pieces.ts
/** Letters that are not made of a plain one and a mark over it. */
const OTHER = {
	ß: "ss",
	æ: "ae",
	œ: "oe",
	ø: "o",
	ł: "l",
	đ: "d",
	ı: "i"
};
/** A text as plain words: "L’ombre des Arbres" becomes "lombre", "des", "arbres". */
function wordsOf(text) {
	return text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f'’‘`´]/g, "").replace(/[ßæœøłđı]/g, (letter) => OTHER[letter]).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}
/** Whether two words are the same but for one letter that is missing, extra, wrong or changed with its neighbour. */
function isNear(a, b) {
	if (Math.abs(a.length - b.length) > 1) return false;
	let from = 0;
	while (from < a.length && a[from] === b[from]) from += 1;
	let [endA, endB] = [a.length, b.length];
	while (endA > from && endB > from && a[endA - 1] === b[endB - 1]) {
		endA -= 1;
		endB -= 1;
	}
	const [left, right] = [a.slice(from, endA), b.slice(from, endB)];
	if (left.length <= 1 && right.length <= 1) return true;
	return left.length === 2 && right.length === 2 && left[0] === right[1] && left[1] === right[0];
}
new Set("a an and by das de der des di die du el en for from in la le les of on the to und von".split(" "));
/** Kinds of pieces are named in the language of whoever printed them. */
const SAME = [
	"minuet menuet menuett minuetto",
	"prelude praeludium preludio preludium vorspiel",
	"waltz valse walzer",
	"march marche marsch marcia",
	"study etude studie estudio",
	"lullaby wiegenlied berceuse",
	"serenade standchen serenata",
	"fugue fuga fuge",
	"sonata sonate",
	"dance danse tanz danza",
	"song lied"
].map((line) => line.split(" "));
new Map(SAME.flatMap((group) => group.map((word) => [word, group])));
// src/engine/taste/years.ts
const SITE = "https://musicbrainz.org/ws/2/recording";
/** "Blue Lamp (from the film Harbour)" is about "Blue Lamp". */
const outsideBrackets = (text) => text.replace(/\([^)]*\)|\[[^\]]*\]/g, " ").trim() || text.trim();
const quoted$1 = (text) => `"${text.replace(/["\\]/g, " ").replace(/\s+/g, " ").trim()}"`;
/** Inside quotes no word is taken for a command. */
const anyOf = (text) => `(${text.split(/\s+/).filter(Boolean).map(quoted$1).join(" ")})`;
/** Two addresses to ask. The first wants the words as they stand, the second any of them: somebody may have written the title in another way. */
function yearQuestions(title, artist) {
	const [name, by] = [outsideBrackets(title), outsideBrackets(artist)];
	return [{
		query: `recording:${quoted$1(name)} AND artist:${quoted$1(by)}`,
		limit: 50
	}, {
		query: `recording:${anyOf(name)} AND artist:${anyOf(by)}`,
		limit: 25
	}].map(({ query, limit }) => `${SITE}?query=${encodeURIComponent(query)}&limit=${limit}&fmt=json`);
}
/** Words that come and go between one sleeve and the next. */
const LOOSE = new Set("a an and the of his her with orchestra chorus choir medley".split(" "));
const telling = (text) => {
	const words = wordsOf(text.replace(/&/g, " and "));
	const kept = words.filter((word) => !LOOSE.has(word));
	return kept.length > 0 ? kept : words;
};
const isIn = (word, words) => words.some((other) => other === word || word.length > 3 && isNear(word, other));
/** The words by which a title is known. */
const titleWords = (title) => telling(outsideBrackets(title));
/** The same song: no telling word of either title is missing from the other. */
const areSameWords = (one, two) => one.every((word) => isIn(word, two)) && two.every((word) => isIn(word, one));
const isSameTitle = (a, b) => areSameWords(titleWords(a), titleWords(b));
/** The same singer: the shorter name lies in the longer one. Sleeves and catalogues name bands and partners differently. */
function isSameArtist(a, b) {
	const [short, long] = [telling(a), telling(b)].sort((x, y) => x.length - y.length);
	return short.length > 0 && short.every((word) => isIn(word, long));
}
const listIn = (value) => Array.isArray(value) ? value.filter((one) => one !== null && typeof one === "object") : [];
const textIn = (value) => typeof value === "string" ? value : "";
/** The earliest year among the recordings of this song by this singer. Null when none of them fits. */
function yearIn(answer, title, artist) {
	const years = listIn(answer?.recordings).flatMap((one) => {
		const by = listIn(one["artist-credit"]).map((credit) => `${textIn(credit.name)}${textIn(credit.joinphrase) || " "}`).join("");
		const year = Number(/^\d{4}/.exec(textIn(one["first-release-date"]))?.[0]);
		return year >= 1890 && isSameTitle(title, textIn(one.title)) && isSameArtist(artist, by) ? [year] : [];
	});
	return years.length > 0 ? Math.min(...years) : null;
}
// src/engine/next/catalogue.ts
/**
* Wikidata moves its answers to a new machine. The first address is the new
* one, open since November 2026; the second is switched off in the middle of
* 2027. Both understand the same questions, as long as these keep to the plain
* language and name every prefix they use.
*/
const WIKIDATA = ["https://query-next.wikidata.org/sparql", "https://query.wikidata.org/sparql"];
/** What goes along with the address. (As a form, a question may be of any length.) */
const asked = (question) => ({
	headers: { Accept: "application/sparql-results+json" },
	form: { query: question.replace(/\s+/g, " ") }
});
/** So many songs, or people, are asked about at a time. */
const SONGS_AT_ONCE = 25;
const WRITERS_AT_ONCE = 10;
/** Of each handful of writers, so many of the best-known songs. */
const SONGS_EACH = 250;
const PREFIXES = [
	["wd", "http://www.wikidata.org/entity/"],
	["wdt", "http://www.wikidata.org/prop/direct/"],
	["wikibase", "http://wikiba.se/ontology#"],
	["rdfs", "http://www.w3.org/2000/01/rdf-schema#"],
	["skos", "http://www.w3.org/2004/02/skos/core#"]
].map(([name, address]) => `PREFIX ${name}: <${address}>`).join(" ");
/** Names that are the same in every language are kept once, under "mul". */
const ENGLISH = "FILTER(LANG(?name) = \"en\" || LANG(?name) = \"mul\")";
const WRITTEN_BY = "wdt:P86|wdt:P676";
const nameOf = (what) => `?song ${what} ?x . ?x rdfs:label ?name . ${ENGLISH}`;
const FACTS = [
	["title", `?song rdfs:label ?name . ${ENGLISH}`],
	["writer", nameOf(WRITTEN_BY)],
	["singer", nameOf("wdt:P175")],
	["kind", nameOf("wdt:P136")],
	["is", nameOf("wdt:P31")],
	["is", nameOf("wdt:P7937")],
	["date", "?song wdt:P577 ?name ."]
];
/**
* A question for everything that is known of the songs that `which` describes.
* They are described anew beside each fact: a machine that began with the fact
* would have to go through everything that anybody ever sang.
*/
const allOf = (which) => `${PREFIXES} SELECT ?song ?links ?what ?x ?name WHERE { ${FACTS.map(([what, fact]) => `{ ${which} ${fact} BIND("${what}" AS ?what) }`).join(" UNION ")} }`;
/** Words that a title is written with in small letters, unless it begins or ends with them. */
const SMALL = new Set("a an and as at but by for from in into of on or the to with".split(" "));
/** The ways in which a catalogue may have spelled a title. It takes them letter by letter. */
function spellings(title) {
	const plain = title.trim().replace(/[’‘]/g, "'").replace(/\s+/g, " ");
	const bare = plain.replace(/\([^)]*\)|\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();
	const cased = (text) => {
		const words = text.split(" ").map((word) => {
			const low = word === word.toUpperCase() ? word.toLowerCase() : word;
			return low.charAt(0).toUpperCase() + low.slice(1);
		});
		return [words.map((word, i) => i > 0 && i < words.length - 1 && SMALL.has(word.toLowerCase()) ? word.toLowerCase() : word).join(" "), words.join(" ")];
	};
	return [.../* @__PURE__ */ new Set([
		plain,
		bare,
		...cased(plain),
		...cased(bare)
	])].filter(Boolean);
}
const quoted = (text) => `"${text.replace(/[\\"]/g, "\\$&")}"`;
/** Asks for the numbers of all songs with one of these titles. */
function songsCalled(titles) {
	const names = [...new Set(titles.flatMap(spellings))].flatMap((name) => [`${quoted(name)}@en`, `${quoted(name)}@mul`]).join(" ");
	const called = (how) => `{ VALUES ?asked { ${names} } ?song ${how} ?asked }`;
	return `${PREFIXES} SELECT DISTINCT ?song ?links WHERE {
    { ${called("rdfs:label")} UNION ${called("skos:altLabel")} }
    ?song ${WRITTEN_BY} ?any ; wikibase:sitelinks ?links } ORDER BY DESC(?links) LIMIT 400`;
}
/** Asks for all that is known of songs whose numbers one has. */
const songsNumbered = (ids) => allOf(`VALUES ?song { ${ids.map((id) => `wd:${id}`).join(" ")} } ?song wikibase:sitelinks ?links .`);
/** Asks for the best-known songs that these people wrote. `least` is the number of Wikipedias a song has to be in. */
const songsBy = (writerIds, least) => allOf(`{ SELECT DISTINCT ?song ?links WHERE { VALUES ?by { ${writerIds.map((id) => `wd:${id}`).join(" ")} }
      ?song ${WRITTEN_BY} ?by ; wikibase:sitelinks ?links . FILTER(?links >= ${least}) }
      ORDER BY DESC(?links) ?song LIMIT ${SONGS_EACH} }`);
const numberIn = (address) => /Q\d+$/.exec(address)?.[0] ?? "";
/** The lines of an answer. Null when it is no such answer. */
function linesOf(text) {
	try {
		const lines = JSON.parse(text.replace(/[\u0000-\u001f]/g, " "))?.results?.bindings;
		if (!Array.isArray(lines)) return null;
		return lines.map((line) => (name) => {
			const value = line[name]?.value;
			return typeof value === "string" ? value.trim() : "";
		});
	} catch {
		return null;
	}
}
/** The numbers of the songs in an answer. */
const numbersIn = (text) => linesOf(text)?.flatMap((said) => numberIn(said("song")) || []) ?? null;
/** An answer put together into songs. */
function songsIn(text) {
	const songs = /* @__PURE__ */ new Map();
	const lines = linesOf(text);
	if (!lines) return null;
	for (const said of lines) {
		const [id, what, name] = [
			numberIn(said("song")),
			said("what"),
			said("name")
		];
		if (!id || !name) continue;
		const song = songs.get(id) ?? {
			id,
			title: "",
			fame: Number(said("links")) || 0,
			writers: [],
			writerIds: [],
			singers: [],
			kinds: [],
			is: [],
			year: null
		};
		songs.set(id, song);
		const add = (list) => list.includes(name) ? [...list] : [...list, name];
		if (what === "title") song.title ||= name;
		else if (what === "writer") {
			song.writers = add(song.writers);
			const person = numberIn(said("x"));
			if (person && !song.writerIds.includes(person)) song.writerIds.push(person);
		} else if (what === "singer") song.singers = add(song.singers);
		else if (what === "kind") song.kinds = add(song.kinds);
		else if (what === "is") song.is = add(song.is);
		else if (what === "date") {
			const year = Number(/^\d{4}/.exec(name)?.[0]);
			if (year > 0) song.year = Math.min(year, song.year ?? year);
		}
	}
	return [...songs.values()].filter((song) => song.title);
}
const SONGS = /\b(song|single|hymn|carol|ballad|anthem|spiritual|lullaby|chanson|standard|aria)\b/i;
const MORE_THAN_A_SONG = /\b(album|film|opera|operetta|musical(?! work)|symphony|concerto|ballet|suite|oratorio|cantata|soundtrack|series|play|ep)\b/i;
/** Whether it is one song, and no opera, album or film by the same people. */
const isOneSong = ({ is, singers }) => !is.some((one) => MORE_THAN_A_SONG.test(one)) && (is.some((one) => SONGS.test(one)) || is.length > 0 && singers.length > 0);
const lastOf = (name) => wordsOf(name).at(-1) ?? "";
/**
* Finds a judged song among the answers. Songs of one title are many, so one of
* the writers on the sleeve has to agree, or the singer where no writer is
* named. (Song and single often have an entry each: then both count.)
*/
function originOf(song, answers) {
	const fitting = answers.filter((one) => spellings(song.title).some((name) => isSameTitle(name, one.title)) && (song.writers.length > 0 ? song.writers.some((on) => one.writers.some((name) => lastOf(name) === lastOf(on))) : one.singers.some((name) => isSameArtist(name, song.artist))));
	const all = (of) => [...new Set(fitting.flatMap(of))];
	const writers = all((one) => one.writers);
	const years = fitting.flatMap((one) => one.year ?? []);
	return {
		key: song.key,
		writers: [...writers, ...song.writers.filter((on) => !writers.some((name) => lastOf(name) === lastOf(on)))],
		writerIds: all((one) => one.writerIds),
		kinds: all((one) => one.kinds),
		year: years.length > 0 ? Math.min(...years) : null,
		isFound: fitting.length > 0
	};
}
export { SONGS_AT_ONCE, WIKIDATA, WRITERS_AT_ONCE, areSameWords, asked, isOneSong, isSameArtist, isSameTitle, numbersIn, originOf, songsBy, songsCalled, songsIn, songsNumbered, spellings, titleWords, yearIn, yearQuestions };
