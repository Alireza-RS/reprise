// The notes on a song's page: of the part that is learned, or of anybody else
// who plays in it. A page has room for one of them at a time.

import type { ComponentChildren } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { href } from '../../app/router';
import type { Mark, Piece } from '../../engine/player/piece';
import { excerpt, wholeTune } from '../../engine/score/excerpt';
import type { Song } from '../../engine/songs/library';
import { playersIn, type Player } from '../../engine/songs/views';
import { inOthers } from '../../engine/songs/whole';
import type { Known } from '../../features/songs/player';
import { Whose } from '../../features/songs/Whose';
import { Notation } from '../../ui/Notation';

/**
 * Everybody whose notes are kept with a song, under the names that they have in the player: first
 * whoever plays the part that is learned. Nobody where there is no choice.
 */
function everybodyIn({ score }: Song, known: Known, { parts }: Piece): Player[] {
  const own = score.voices.length;
  const { voices } = known.score;
  if (!known.others) return [];
  const names = new Map<number, string>();
  for (const { id, name } of parts) {
    const staff = voices[Number(id)]?.staff;
    if (staff !== undefined && !names.has(staff)) names.set(staff, name);
  }
  const all = playersIn(
    voices.map(({ staff, brace }) => ({
      staff,
      ...(brace === undefined ? {} : { brace }),
      called: names.get(staff) ?? '',
    })),
  );
  const isOwn = (player: Player) => player.voices.some((v) => v < own);
  const mine = all.filter(isOwn).map(({ name }) => name);
  if (mine.length === 0) return [];
  return [
    { name: mine.join(' and '), voices: score.voices.map((_, v) => v) },
    ...all.filter((player) => !isOwn(player)),
  ];
}

export function Notes(props: {
  song: Song;
  /** The song with everybody who plays in it, and how that sounds. */
  known: Known;
  piece: Piece;
  /** The first and the last bar that are looked at, by their numbers. Null: all of them. */
  some: readonly [number, number] | null;
  follow: boolean;
  /** Stands right under the notes. */
  more: ComponentChildren;
}) {
  const { song, known, piece, some } = props;
  const [from, to] = some ?? [null, null];
  const everybody = useMemo(() => everybodyIn(song, known, piece), [song, known, piece.parts]);
  const [seen, setSeen] = useState(0);
  const other = seen > 0 ? everybody[seen] : undefined;
  const cut = useMemo(() => {
    const { score, others } = song;
    if (!other || !known.others || !others)
      return from === null ? wholeTune(score) : excerpt(score, from, to!);
    // The others may begin before the song's own first bar, and end after its last one.
    const { bars } = known.others;
    const numberOf = (own: number) =>
      bars[others.before + score.bars.findIndex(({ number }) => number === own)]!.number;
    const [first, last] =
      from === null ? [bars[0]!.number, bars.at(-1)!.number] : [numberOf(from), numberOf(to!)];
    const voices = other.voices.map((v) => v - score.voices.length);
    return excerpt(known.others, first, last, { voices });
  }, [song, known, other, from, to]);
  const lit = useMemo(() => {
    const charOf = (mark: Mark) => {
      if (typeof mark !== 'number' || mark < 0 !== !!other) return null;
      return cut.charAt(other ? inOthers(mark) : mark);
    };
    return { piece: piece.name, charOf };
  }, [piece.name, cut, other]);
  return (
    <>
      {everybody.length > 1 && (
        <Whose players={everybody} seen={seen} onSee={setSeen}>
          <span class="small muted">
            {other ? (
              <>
                To learn this part instead,{' '}
                <a
                  href={href(
                    `add/${encodeURIComponent(song.title.replace(/ \(\d+ of \d+\)$/, ''))}`,
                  )}
                >
                  add the piece once more
                </a>{' '}
                and choose it there.
              </>
            ) : (
              'the part you learn'
            )}
          </span>
        </Whose>
      )}
      <Notation
        abc={cut.abc}
        need={cut.need}
        lit={lit}
        // Whole lines are shown, also where a section begins in the middle of one.
        dim={cut.outside}
        label={other ? `The notes of ${other.name}` : `The notation of ${song.title}`}
        follow={props.follow}
        more={props.more}
      />
    </>
  );
}
