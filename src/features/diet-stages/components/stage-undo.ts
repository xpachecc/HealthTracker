// In-memory hand-off of a pending Undo from the change/edit screens to the Stage screen's snackbar. Router state carries
// only the opaque id (no stage names or notes in history state); the message and the undo function stay in memory.
export interface PendingStageUndo {
  id: string;
  message: string;
  undo(): Promise<void>;
}

let pending: PendingStageUndo | undefined;
let counter = 0;

/** Stores the Undo and returns the id to put in router state (`{ stageUndo: id }`). */
export function offerStageUndo(message: string, undo: () => Promise<void>): string {
  counter += 1;
  const id = `stage-undo-${counter}`;
  pending = { id, message, undo };
  return id;
}

export function pendingStageUndo(id: string | undefined): PendingStageUndo | undefined {
  return id !== undefined && pending?.id === id ? pending : undefined;
}

export function clearStageUndo(id: string): void {
  if (pending?.id === id) pending = undefined;
}

/** Router state set by the change/edit screens when navigating back to `/progress/stage`. */
export interface StageLocationState {
  stageUndo?: string;
}
