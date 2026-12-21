// Last-writer-wins for import "Combine" (spec 007 AC28/B4, ADR-0003 rev 2). The incoming row wins only when its
// `updatedAt` is strictly later; a tie keeps the local row (the `deviceId` tie-break is for future sync only). Whole
// rows win — tombstones included, so a newer incoming `deletedAt` soft-deletes locally. Pure.

interface Versioned {
  updatedAt: string;
}

/** True when the incoming row wins (its `updatedAt` is strictly later). */
export function incomingWins(local: Versioned, incoming: Versioned): boolean {
  return Date.parse(incoming.updatedAt) > Date.parse(local.updatedAt);
}

export function lww<T extends Versioned>(local: T, incoming: T): T {
  return incomingWins(local, incoming) ? incoming : local;
}
