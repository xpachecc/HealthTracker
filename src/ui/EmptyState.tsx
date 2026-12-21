import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

export interface EmptyStateProps {
  message: string;
  icon?: IconName;
  /** At most one primary action (UX §7). */
  action?: ReactNode;
}

/** One calm sentence plus at most one action (UX §3.5, §7). */
export function EmptyState({ message, icon, action }: EmptyStateProps) {
  return (
    <div className="ui-empty-state">
      {icon && <Icon name={icon} size={32} />}
      <p className="ui-empty-state__message">{message}</p>
      {action}
    </div>
  );
}
