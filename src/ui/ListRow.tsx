import type { ReactNode } from 'react';
import { Icon } from './Icon';
import type { LinkRenderProps } from './BottomNav';
import { labelClass, metaClass } from './classes';

export interface ListRowProps {
  title: string;
  meta?: string;
  href: string;
  renderLink?: (props: LinkRenderProps) => ReactNode;
}

const defaultLink = ({ children, ...props }: LinkRenderProps) => <a {...props}>{children}</a>;

/** 56 px navigation row: title, optional meta line, chevron (UX §3.5). */
export function ListRow({ title, meta, href, renderLink = defaultLink }: ListRowProps) {
  return renderLink({
    href,
    className:
      'flex min-h-action items-center gap-3 border-b border-border px-4 py-2 text-foreground no-underline hover:bg-secondary',
    children: (
      <>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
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
