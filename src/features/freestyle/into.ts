// What somebody can play into: a song of the library, a beat, a song in
// separate sound files, or a hit with its chords. Each is a piece like any
// other. Written notes can go slower, recordings cannot.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { catalog, inTracks, ownBeats, prefs } from '../../app/state';
import type { Chart } from '../../engine/charts/chart';
import type { Piece } from '../../engine/player/piece';
import type { Song } from '../../engine/songs/library';
import type { Tracks } from '../../engine/tracks/tracks';
import { chartNamed } from '../charts/book';
import { isOwn, useSheet } from '../charts/own';
import { pieceOfChart } from '../charts/piece';
import { aboutPage, beatNamed, pieceOfBeat, pieceOfVerse, type Sounding } from '../songs/beats';
import { knownOf, pieceOfSong } from '../songs/player';
import { pieceOfTracks } from '../songs/tracks';

export interface Into {
  /** The page it has: "song/x1". */
  home: string;
  title: string;
  /** Where it is itself played, by its name there. */
  name: string;
  /** All that it is made of: whether two of them are the same. */
  print: string;
  /** Recordings go at the speed at which they were made. */
  canSlow: boolean;
  /** `pace` is how many times as fast as it is written it goes. */
  piece: (pace: number) => Piece;
}

/** A song, a beat, a song in separate sound files, or a hit. */
type What = Song | Sounding | Tracks | Chart;

/** The piece that it is at so many times its speed. */
function pieceOf(home: string, id: string, what: What): Into['piece'] {
  if ('abc' in what) {
    if (what.spoken) return () => pieceOfVerse(what);
    const known = knownOf(what);
    return (pace) => pieceOfSong(what, known, pace);
  }
  if ('beat' in what) return () => pieceOfBeat(what);
  if ('tracks' in what) return () => pieceOfTracks(id, what);
  return (pace) => pieceOfChart(what, pace, aboutPage(home, what.title));
}

/** By the page it has. Undefined while it is fetched, null where there is nothing of that name any more. */
export function useInto(kind: string, id: string): Into | null | undefined {
  const home = `${kind}/${id}`;
  const song = kind === 'song' ? catalog.value.song(id) : undefined;
  const beats = kind === 'beat' ? ownBeats.value : null;
  const tracks = kind === 'tracks' ? inTracks.value.find((one) => one.id === id)?.song : undefined;
  const sheet = useSheet(kind === 'chart' && isOwn(id) ? id : '');
  const [hit, setHit] = useState<{ id: string; chart: Chart | null } | null>(null);
  const isHit = kind === 'chart' && !isOwn(id);
  useEffect(() => {
    if (!isHit) return;
    let isWanted = true;
    const end = (chart: Chart | null) => void (isWanted && setHit({ id, chart }));
    chartNamed(id).then(end, () => end(null));
    return () => {
      isWanted = false;
    };
  }, [isHit, id]);
  const what = useMemo((): What | null | undefined => {
    if (kind === 'song') return song ?? null;
    if (kind === 'beat') return beatNamed(id);
    if (kind === 'tracks') return tracks ?? null;
    if (kind !== 'chart') return null;
    return isHit ? (hit?.id === id ? hit.chart : undefined) : sheet && sheet.opened.chart;
  }, [home, song, beats, tracks, hit, sheet]);

  // Whenever anything in the record changes, the whole library is made anew. What plays
  // here must not be taken for something else by that: only another content counts.
  const { ownSounds, loudAsWritten } = prefs.value;
  const print = useMemo(
    () => what && JSON.stringify([{ ...what, score: null, plan: null }, ownSounds, loudAsWritten]),
    [what, ownSounds, loudAsWritten],
  );
  return useMemo(() => {
    if (!what || !print) return what === null ? null : undefined;
    const piece = pieceOf(home, id, what);
    const usual = piece(1);
    return {
      home,
      title: usual.title,
      name: usual.name,
      print,
      canSlow: 'abc' in what ? !what.spoken : 'parts' in what,
      piece: (pace) => (pace === 1 ? usual : piece(pace)),
    };
  }, [home, print, !what]);
}
