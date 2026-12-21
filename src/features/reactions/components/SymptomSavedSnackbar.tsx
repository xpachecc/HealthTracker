// "Symptom saved." on Today after a reaction save without a red-flag notice (spec 005 AC10).
import { useLocation, useNavigate } from 'react-router-dom';
import { Snackbar } from '../../../ui/Snackbar';
import { reactionStrings as s } from '../strings';
import type { ReactionSavedState } from './ReactionForm';

export function SymptomSavedSnackbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const saved = (location.state as Partial<ReactionSavedState> | null)?.reactionSaved === true;
  if (!saved) return null;
  return <Snackbar message={s.saved} onDismiss={() => navigate(location.pathname, { replace: true, state: null })} />;
}
