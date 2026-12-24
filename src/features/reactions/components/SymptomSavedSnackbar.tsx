// "Symptom saved." on Today or a Journal day after a reaction save without a red-flag notice (spec 005 AC10).
import { Snackbar } from '../../../ui/Snackbar';
import { useMessageOnce } from '../../_shared';
import { reactionStrings as s } from '../strings';
import type { ReactionSavedState } from './ReactionForm';

const savedOf = (state: unknown) => (state as Partial<ReactionSavedState> | null)?.reactionSaved;

export function SymptomSavedSnackbar() {
  const [saved, dismiss] = useMessageOnce(savedOf);
  return saved === true ? <Snackbar message={s.saved} onDismiss={dismiss} /> : null;
}
