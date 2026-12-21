// Screen-reader announcement when a new note appears under an item (UX §8: "Note: not typical for the Soft foods
// stage. You can still save.").
import { useEffect, useRef } from 'react';
import type { ItemNote } from '../../../application/meals/build-notes';
import { useAnnounce } from '../../../ui/LiveRegion';
import { mealStrings as s } from '../strings';

export function useNoteAnnouncements(notes: readonly ItemNote[], loaded: boolean): void {
  const announce = useAnnounce();
  const seen = useRef<Set<string> | undefined>(undefined);
  useEffect(() => {
    if (!loaded) return;
    const keys = new Set(
      notes.flatMap((n) => n.notes.map((note) => `${note.dedupKey}|${JSON.stringify(note.messageParams)}`)),
    );
    // Notes present when the form opens (a restored draft) are not announced.
    if (seen.current !== undefined) {
      const fresh = notes
        .flatMap((n) => n.notes)
        .find((note) => !seen.current?.has(`${note.dedupKey}|${JSON.stringify(note.messageParams)}`));
      if (fresh !== undefined) {
        const stage = fresh.messageKey === 'stage.npo' ? 'NPO' : fresh.messageParams.stageName;
        announce(stage === undefined ? s.notes.announceConstraint : s.notes.announceStage(stage));
      }
    }
    seen.current = keys;
  }, [notes, loaded, announce]);
}
