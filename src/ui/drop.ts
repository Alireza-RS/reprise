// Files that are dropped on a page, or on a part of it.

import { useState } from 'preact/hooks';

/** What makes an element take the files that are dropped on it. One that lies around it leaves alone what was taken there. */
export function useDrop(take: (files: readonly File[]) => void) {
  const [isOver, setIsOver] = useState(false);
  return {
    /** Files are held over it. */
    isOver,
    onto: {
      onDragOver(event: DragEvent) {
        if (event.defaultPrevented || !event.dataTransfer?.types.includes('Files')) return;
        event.preventDefault();
        setIsOver(true);
      },
      onDragLeave({ currentTarget, relatedTarget }: DragEvent) {
        // (From one thing on it to the next it is not left.)
        if (!(currentTarget as Element).contains(relatedTarget as Node | null)) setIsOver(false);
      },
      onDrop(event: DragEvent) {
        setIsOver(false);
        const files = [...(event.dataTransfer?.files ?? [])];
        if (event.defaultPrevented || files.length === 0) return;
        // (Otherwise the browser leaves the app and opens the file itself.)
        event.preventDefault();
        take(files);
      },
    },
  };
}
