import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import type { LinkRenderProps } from './BottomNav';
import { labelClass, metaClass, tileClass } from './classes';

export interface ListRowProps {
  title: string;
  meta?: string;
  icon?: IconName;
  href: string;
  renderLink?: (props: LinkRenderProps) => ReactNode;
}

const defaultLink = ({ children, ...props }: LinkRenderProps) => <a {...props}>{children}</a>;

/** 56 px navigation row: title, optional meta line, chevron (UX §3.5). */
export function ListRow({ title, meta, icon, href, renderLink = defaultLink }: ListRowProps) {
  return renderLink({
    href,
    className: 'c-list-row',
    children: (
      <>
        {icon && (
          <span className={tileClass}>
            <Icon name={icon} size={20} />
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-1 wrap-anywhere">
          <span className={labelClass}>{title}</span>
          {meta && <span className={metaClass}>{meta}</span>}
        </span>
        <span className="text-muted-foreground">
          <Icon name="chevron-right" />
        </span>
      </>
    ),
  });
}
