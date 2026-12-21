// Red-flag care notice (spec 005 AC27, AC29, AC32; UX §3.5 care AlertCard, §6.6): one static line per rule in rule
// order, "Saved to Notes & prompts.", a "Details" link and a ✕ "Dismiss note". Non-modal and polite: `role="status"`,
// no focus move, no scrim, no auto-dismiss, no `tel:` link or call button. Dismiss or Details marks every alert of the
// notice read.
import { Link } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import { RED_FLAG_RULE_IDS } from '../../../domain/alerts/red-flag-rules';
import type { Alert } from '../../../domain/schemas/alert';
import { AlertCard } from '../../../ui/AlertCard';
import { alertStrings as s } from '../strings';

const ruleOrder = (alert: Alert) => {
  const index = (RED_FLAG_RULE_IDS as readonly string[]).indexOf(alert.ruleId ?? '');
  return index === -1 ? RED_FLAG_RULE_IDS.length : index;
};

/** Alerts in notice order (bleeding, severe pain, fever, vomiting, …), oldest first within a rule. */
export function inNoticeOrder(alerts: readonly Alert[]): Alert[] {
  return [...alerts].sort((a, b) => ruleOrder(a) - ruleOrder(b) || a.createdAt.localeCompare(b.createdAt));
}

export function RedFlagNotice({ alerts }: { alerts: readonly Alert[] }) {
  const { services } = useServices();
  const ordered = inNoticeOrder(alerts);
  const first = ordered[0];
  if (first === undefined) return null;
  // A failure leaves them unread (the notice stays); nothing is logged.
  const markRead = () => void services.alerts.markRead(ordered.map((alert) => alert.id)).catch(() => undefined);
  return (
    <div className="alerts-care-notice" role="status" aria-live="polite">
      <AlertCard variant="care" label={s.care.label}>
        {ordered.map((alert) => (
          <p key={alert.id}>{alert.message}</p>
        ))}
        <p className="t-meta">
          {s.care.meta}{' '}
          <Link to={`/alerts/${first.id}`} onClick={markRead}>
            {s.care.details}
          </Link>
        </p>
      </AlertCard>
      <button
        type="button"
        className="ui-chip alerts-care-notice__dismiss"
        aria-label={s.care.dismiss}
        onClick={markRead}
      >
        <span aria-hidden="true">✕</span>
      </button>
    </div>
  );
}
