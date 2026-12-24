// Shared feature hooks (any feature may import src/features/_shared — see .eslintrc.cjs).
export { useDraft, DRAFT_DEBOUNCE_MS, type UseDraftResult } from './useDraft';
export { useToday } from './useToday';
export {
  dayOfPath,
  homeOf,
  journalDayPath,
  savedElsewhere,
  savedOnOf,
  useMessageOnce,
  startOn,
  useEntryDay,
  type EntryDayState,
} from './entry-day';
