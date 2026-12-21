// `/alerts` Notes & prompts (spec 004 D8; UX §6.9): Unread / All, grouped Care prompts / Stage notes, Mark all as read.
// No individual delete in v1.
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import type { Alert } from '../../../domain/schemas/alert';
import { AlertCard } from '../../../ui/AlertCard';
import { EmptyState } from '../../../ui/EmptyState';
import { SegmentedControl } from '../../../ui/SegmentedControl';
import { alertStrings as s } from '../strings';
import { alertWhen } from './alert-format';

type Filter = 'unread' | 'all';

export function AlertsInbox() {
  const { repos, services, clock, env } = useServices();
  const [filter, setFilter] = useState<Filter>('unread');
  const alerts = useLiveQuery(async () => {
    const live = (await repos.alerts.all()).filter((a) => a.status !== 'dismissed');
    return live.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }, [repos.alerts]);
  if (alerts === undefined) return null;

  const unread = alerts.filter((a) => a.status === 'unread');
  const shown = filter === 'unread' ? unread : alerts;
  const groups: { title: string; items: Alert[] }[] = [
    { title: s.inbox.carePrompts, items: shown.filter((a) => a.kind === 'red_flag') },
    { title: s.inbox.stageNotes, items: shown.filter((a) => a.kind === 'stage_note') },
  ];
  const now = clock.now();
  return (
    <div className="alerts-inbox">
      <ScreenHeading name={s.inbox.title} />
      <SegmentedControl<Filter>
        label={s.inbox.filter}
        options={[
          { value: 'unread', label: s.inbox.unread(unread.length) },
          { value: 'all', label: s.inbox.all },
        ]}
        value={filter}
        onChange={setFilter}
      />
      {shown.length === 0 && <EmptyState message={filter === 'unread' ? s.inbox.empty : s.inbox.emptyAll} />}
      {groups
        .filter((group) => group.items.length > 0)
        .map((group) => (
          <section key={group.title} aria-label={group.title}>
            <h2 className="t-heading">{group.title}</h2>
            <ul className="meal-entries">
              {group.items.map((alert) => (
                <li key={alert.id}>
                  <Link to={`/alerts/${alert.id}`} className="alerts-row">
                    <AlertCard variant="info" label={s.detail.title}>
                      <p>
                        <span className="t-meta">{alertWhen(alert, now, env.locale)} · </span>
                        {alert.message}
                      </p>
                    </AlertCard>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      {unread.length > 0 && (
        <button
          type="button"
          className="ui-button ui-button--secondary"
          onClick={() => void services.alerts.markAllRead().catch(() => undefined)}
        >
          {s.inbox.markAllRead}
        </button>
      )}
    </div>
  );
}
