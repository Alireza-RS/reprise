// Choosing sound files that are kept with the record: one that goes round as a
// beat, or all those of a song at once.

import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Both } from '../../app/farsi';
import { go } from '../../app/router';
import { Lines } from '../../ui/farsi';

/** Why files were not taken, in a sentence. */
export class NotTaken extends Error {
  constructor(readonly said: string | Both) {
    super(typeof said === 'string' ? said : said[1]);
  }
}

/** How that sentence goes on for one that is no sound, as far as this device knows. */
export const UNREADABLE =
  'could not be read as sound. MP3, M4A, WAV, OGG and FLAC files are read on nearly every device.';

/** Above this a file is left behind by some ways of carrying a record between devices, in bytes. */
export const CARRIED = 5_000_000;
/** What that means for whoever has such files. */
export const LEFT_BEHIND =
  'some ways of carrying a record from one device to another leave such large files behind, and Obsidian’s own Sync does so on its standard plan.';

/** Whether a file is sound by what it says of itself, or by its name where it says nothing. */
export const isSound = ({ type, name }: Pick<File, 'type' | 'name'>): boolean =>
  type.startsWith('audio/') || /\.(mp3|m4a|aac|flac|ogg|opus|wav|aiff?)$/i.test(name);

export interface Choosing {
  isBusy: boolean;
  /** How far it has come. */
  share: number;
  /** What the button says meanwhile. */
  busy: string;
  /** Opens the list of files. */
  choose: () => void;
  /** Takes files that were dropped on the page. */
  take: (files: readonly File[]) => void;
  /** What has to stand beside the button. */
  beside: ComponentChildren;
}

/** Lets sound files be chosen, and leads to the page of what has become of them: what a button does for that. */
export function useSoundFiles(
  how: (files: readonly File[], onFar: (share: number) => void) => Promise<string>,
  { testId, areMany = false }: { testId: string; areMany?: boolean },
): Choosing {
  const picker = useRef<HTMLInputElement>(null);
  const isOpen = useRef(true);
  useEffect(() => () => void (isOpen.current = false), []);
  const [share, setShare] = useState<number | null>(null);
  const [said, setSaid] = useState<string | Both | null>(null);
  const take = async (files: readonly File[]) => {
    setSaid(null);
    setShare(0);
    try {
      const page = await how(files, setShare);
      // (Whoever has gone on to another page meanwhile finds it among the songs.)
      if (isOpen.current) go(page);
    } catch (error) {
      setSaid(
        error instanceof NotTaken
          ? error.said
          : [
              'این فایل ذخیره نشد. دوباره امتحان کن.',
              `${areMany ? 'These files' : 'This file'} could not be kept.`,
            ],
      );
    }
    setShare(null);
  };
  const percent = Math.round(100 * (share ?? 0));
  return {
    isBusy: share !== null,
    share: share ?? 0,
    busy: percent > 0 ? `Listening: ${percent} percent` : 'Listening to it',
    choose: () => picker.current?.click(),
    take: (files) => void take(files),
    beside: (
      <>
        <input
          ref={picker}
          type="file"
          accept="audio/*"
          multiple={areMany}
          hidden
          onChange={(event) => {
            const input = event.currentTarget;
            const files = [...(input.files ?? [])];
            input.value = '';
            if (files.length > 0) void take(files);
          }}
          data-testid={`${testId}-file`}
        />
        {said && (
          <div class="note-box bad" role="alert" data-testid={`${testId}-said`}>
            <Lines of={said} />
          </div>
        )}
      </>
    ),
  };
}
