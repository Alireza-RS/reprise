// Where a song stands in the record box, and in which order the box is read.

import type { TrackVerdicts } from '../../engine/listen/verdicts';
import { vinylKey, type PackVinylTrack } from '../../engine/songs/library';

type Place = Pick<PackVinylTrack, 'record' | 'side' | 'track'>;

export const place = ({ record, side, track }: Place): string =>
  `Record ${record}, side ${side}, track ${track}`;

export const byPlace = (a: Place, b: Place): number =>
  a.record - b.record || a.side.localeCompare(b.side) || a.track - b.track;

/** The songs of the box, side by side, in the order in which they play. */
export function sidesOf(tracks: readonly PackVinylTrack[]): PackVinylTrack[][] {
  const sides = new Map<string, PackVinylTrack[]>();
  for (const track of [...tracks].sort(byPlace)) {
    const id = `${track.record}${track.side}`;
    sides.set(id, [...(sides.get(id) ?? []), track]);
  }
  return [...sides.values()];
}

/** A song of the list that nobody has listened to here yet. */
export const trackFrom = (track: PackVinylTrack): TrackVerdicts => ({
  key: vinylKey(track),
  title: track.title,
  artist: track.artist,
  source: 'vinyl',
  record: track.record,
  side: track.side,
  track: track.track,
  listenings: [],
});
