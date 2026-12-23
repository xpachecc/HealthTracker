// `/alerts/:alertId` (spec 004 AC17, D8; UX §6.9): the stored message, its source, the stage at the time (the stored
// `stageCode` snapshot, never re-evaluated) and a link to the related meal. Opening it marks it read. A red flag
// (spec 005 AC28) shows the care variant with the care-team contacts as plain text.
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import { AlertCard } from '../../../ui/AlertCard';
import { stageShortLabel } from '../../diet-stages';
import { alertStrings as s } from '../strings';
import { relatedMealId } from './alert-format';
import { CareContacts } from './CareContacts';
import { metaClass } from '../../../ui/classes';

export function AlertDetail() {
  const { alertId = '' } = useParams();
  const { repos, services } = useServices();
  const alert = useLiveQuery(async () => (await repos.alerts.get(alertId)) ?? null, [repos.alerts, alertId]);

  useEffect(() => {
    // Failure leaves it unread; nothing is logged.
    void services.alerts.markRead(alertId).catch(() => undefined);
  }, [services.alerts, alertId]);

  if (alert === undefined) return null;
  if (alert === null) {
    return (
      <>
        <ScreenHeading name={s.detail.title} lead={{ parent: '/alerts' }} />
        <p>{s.detail.notFound}</p>
      </>
    );
  }
  if (alert.kind === 'red_flag') {
    return (
      <div className="flex flex-col gap-4">
        <ScreenHeading name={s.care.title} lead={{ parent: '/alerts' }} />
        <AlertCard variant="care" label={s.care.label}>
          <p>{alert.message}</p>
        </AlertCard>
        <p className={metaClass}>{s.detail.source[alert.source]}</p>
        <CareContacts />
      </div>
    );
  }
  const mealId = relatedMealId(alert);
  return (
    <div className="flex flex-col gap-4">
      <ScreenHeading name={s.detail.title} lead={{ parent: '/alerts' }} />
      <AlertCard variant="info" label={s.detail.title}>
        <p>{alert.message}</p>
      </AlertCard>
      <p className={metaClass}>{s.detail.source[alert.source]}</p>
      {alert.stageCode !== undefined && (
        <p className={metaClass}>{s.detail.stageAtTime(stageShortLabel(alert.stageCode))}</p>
      )}
      {mealId !== undefined && <Link to={`/log/meal/${mealId}`}>{s.detail.viewMeal}</Link>}
    </div>
  );
}
