// Domain events (ARCH §7, ADR-0010). Emitted only after the transaction commits. Events carry ids and dates only —
// never health payloads — so they are safe to log.
import type { StageCode } from '../../domain/reference/diet-stages';

export type DomainEvent =
  | { type: 'meal.saved' | 'meal.deleted' | 'meal.restored'; id: string; localDate: string }
  | { type: 'reaction.saved' | 'reaction.deleted' | 'reaction.restored'; id: string; localDate: string }
  | { type: 'dailyHealth.saved'; id: string; localDate: string }
  | { type: 'exercise.saved' | 'exercise.deleted' | 'exercise.restored'; id: string; localDate: string }
  /** The open entry after a stage-history mutation (spec 003 AC9, AC28). */
  | { type: 'dietStage.changed'; entryId: string; stageCode: StageCode }
  /** An Undo left the stage history empty (spec 003 AC11; user decision 2026-10-25). No payload. */
  | { type: 'dietStage.cleared' }
  | { type: 'food.toleranceChanged'; foodId: string }
  | { type: 'profile.updated' }
  | { type: 'settings.updated' }
  | { type: 'import.completed'; mode: 'replace' | 'merge' }
  | { type: 'app.started' }
  | { type: 'app.resumed' }
  | { type: 'day.rolledOver'; localDate: string }
  | { type: 'network.online' };

export type DomainEventType = DomainEvent['type'];
