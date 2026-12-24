import type { ComponentType } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useEnabledModules } from '../../../app/providers';
import { MovedNote } from '../../../app/pwa/MovedNote';
import { StorageNote } from '../../../app/pwa/StorageNote';
import { UpdateRow } from '../../../app/pwa/UpdateRow';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import { listCardClass } from '../../../ui/classes';
import type { IconName } from '../../../ui/Icon';
import { ListRow } from '../../../ui/ListRow';
import { Snackbar } from '../../../ui/Snackbar';
import { settingsStrings } from '../strings';

/** Router state another screen may pass when returning to `/more` (static copy only, never entry content). */
export interface MoreLocationState {
  snackbar?: string;
}

const ROW_ICONS: Record<string, IconName | undefined> = { preferences: 'settings', symptoms: 'symptom', about: 'info' };

/** `/more`: rows contributed by enabled modules (UX §6.12); rows for features not yet built are simply absent. */
export function MoreScreen() {
  const location = useLocation();
  const navigate = useNavigate();
  const snackbar = (location.state as MoreLocationState | null)?.snackbar;
  const rows = useEnabledModules()
    .flatMap((module) => module.moreRows ?? [])
    .sort((a, b) => a.order - b.order);
  const label = (key: string) => settingsStrings.moreRows[key] ?? key;

  return (
    <>
      <ScreenHeading name={settingsStrings.screens.more} />
      <UpdateRow />
      <MovedNote place="more" />
      <nav
        aria-label={settingsStrings.screens.more}
        className={listCardClass}
      >
        {rows.map((row) => {
          if (row.component) {
            const Row = row.component as ComponentType;
            return <Row key={row.id} />;
          }
          return (
            <ListRow
              key={row.id}
              icon={ROW_ICONS[row.id]}
              title={label(row.labelKey)}
              meta={row.metaKey ? label(row.metaKey) : undefined}
              href={row.path}
              renderLink={({ href, children, ...props }) => (
                <Link to={href} {...props}>
                  {children}
                </Link>
              )}
            />
          );
        })}
      </nav>
      <StorageNote />
      {snackbar !== undefined && (
        <Snackbar message={snackbar} onDismiss={() => navigate(location.pathname, { replace: true, state: null })} />
      )}
    </>
  );
}
