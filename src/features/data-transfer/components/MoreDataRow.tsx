// More → "Your data" with the passive "Last backup: …" line (spec 007 AC4, UX §6.12; informational text only).
import { Link } from 'react-router-dom';
import { ListRow } from '../../../ui/ListRow';
import { useLastBackupLine } from '../hooks/useLastBackup';
import { dataTransferStrings as s } from '../strings';

export function MoreDataRow() {
  return (
    <ListRow
      icon="data"
      title={s.more.title}
      meta={useLastBackupLine()}
      href="/more/data"
      renderLink={({ href, children, ...props }) => (
        <Link to={href} {...props}>
          {children}
        </Link>
      )}
    />
  );
}
