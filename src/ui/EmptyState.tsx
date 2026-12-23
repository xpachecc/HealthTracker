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
    <div className="flex flex-col items-center gap-4 px-4 py-8 text-center text-muted-foreground">
      {icon && <Icon name={icon} size={32} />}
      <p className="max-w-[32ch] text-foreground">{message}</p>
      {action}
    </div>
  );
}
