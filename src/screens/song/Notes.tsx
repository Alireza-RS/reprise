// The notes on a song's page: of the part that is learned, or of anybody else
// who plays in it. A page has room for one of them at a time.

import type { ComponentChildren } from 'preact';
import { useMemo } from 'preact/hooks';
import { href } from '../../app/router';
import type { Mark, Piece } from '../../engine/player/piece';
import {
  beginOf,
  cutOut,
  excerpt,
  linesWith,
  wholeTune,
  type Excerpt,
} from '../../engine/score/excerpt';
import type { Song } from '../../engine/songs/library';
import { playersIn, type Player } from '../../engine/songs/views';
import { inOthers } from '../../engine/songs/whole';
import { useFewLines, useFirstBars, type Text } from '../../features/songs/lines';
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
  /** Whose notes they are, by the place among everybody who plays. */
  seen: number;
  onSee: (player: number) => void;
  /**
   * The first and the last bar that are looked at, by their numbers. While it plays as many lines go along with it.
   * Null: all of them are seen.
   */
  some: readonly [number, number] | null;
  /** All of them stand in a window of their own, and are scrolled there. */
  fills?: boolean;
  /** Stands right under the notes. */
  more?: ComponentChildren;
  /** Takes what the words over them mean, where that is to stand somewhere else than under them. */
  saidIn?: (said: ComponentChildren) => void;
}) {
  const { song, known, piece, seen, some, fills = false } = props;
  const everybody = useMemo(() => everybodyIn(song, known, piece), [song, known, piece.parts]);
  const other = seen > 0 ? everybody[seen] : undefined;
  const text = useMemo((): Text => {
    const { score, others } = song;
    if (other && known.others) {
      const voices = other.voices.map((v) => v - score.voices.length);
      return { score: known.others, voices, before: 0 };
    }
    const before = known.others ? others!.before : 0;
    return { score, voices: score.voices.map((_, v) => v), before };
  }, [song, known, other]);
  const [from, to] = useMemo(() => {
    if (!some || text.score === song.score) return some ?? [null, null];
    // The others may begin before the song's own first bar, and end after its last one.
    const at = (own: number) => song.score.bars.findIndex(({ number }) => number === own);
    return some.map((own) => text.score.bars[song.others!.before + at(own)]!.number);
  }, [song, text, some?.[0], some?.[1]]) as [number, number] | [null, null];
  const rest = useMemo(
    () => (from === null ? null : linesWith(text.score, from, to)),
    [text, from, to],
  );
  const { at, plays, isLater, need, onLong } = useFewLines(text, rest, piece.name);
  const first = useFirstBars(text.score.bars.length, fills);
  const cut = useMemo((): Pick<Excerpt, 'abc' | 'charAt'> & Partial<Excerpt> => {
    const { score, voices } = text;
    if (first !== null) return cutOut(score, { from: 0, to: first - 1 }, voices);
    if (from === null || !at)
      return other
        ? cutOut(score, { from: 0, to: score.bars.length - 1 }, voices)
        : wholeTune(score);
    return plays ? cutOut(score, at, voices) : excerpt(score, from, to, { voices });
  }, [text, first, from, to, plays, at?.from, at?.to]);
  const lit = useMemo(() => {
    const charOf = (mark: Mark) => {
      if (typeof mark !== 'number' || mark < 0 !== !!other) return null;
      return cut.charAt(other ? inOthers(mark) : mark);
    };
    const { score, voices, before } = text;
    const charOfBar = (bar: number) => {
      const begins = beginOf(score, voices[0]!, bar - before);
      return begins === null ? null : cut.charAt(begins);
    };
    return { piece: piece.name, charOf, ...(fills ? { charOfBar } : {}) };
  }, [piece.name, cut, other, fills]);
  return (
    <>
      {everybody.length > 1 && (
        <Whose players={everybody} seen={seen} onSee={props.onSee}>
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
        need={need}
        onLong={onLong}
        isLater={isLater}
        fills={fills}
        lit={lit}
        // Whole lines are shown, also where a section begins in the middle of one.
        {...(cut.outside ? { dim: cut.outside } : {})}
        label={other ? `The notes of ${other.name}` : `The notation of ${song.title}`}
        more={props.more}
        {...(props.saidIn ? { saidIn: props.saidIn } : {})}
      />
    </>
  );
}
