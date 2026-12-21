// In-memory hand-off of a pending food Undo (delete from the edit screen → snackbar on the Foods list). Router state
// carries only an opaque id, never food names (same pattern as diet-stages/stage-undo.ts).
export interface PendingFoodUndo {
  id: string;
  message: string;
  undo(): Promise<void>;
}

let pending: PendingFoodUndo | undefined;
let counter = 0;

export function offerFoodUndo(message: string, undo: () => Promise<void>): string {
  counter += 1;
  pending = { id: `food-undo-${counter}`, message, undo };
  return pending.id;
}

export function pendingFoodUndo(id: string | undefined): PendingFoodUndo | undefined {
  return id !== undefined && pending?.id === id ? pending : undefined;
}

export function clearFoodUndo(id: string): void {
  if (pending?.id === id) pending = undefined;
}

export interface FoodLocationState {
  foodUndo?: string;
}
