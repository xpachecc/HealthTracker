import type { ReactNode } from 'react';
import { Icon } from './Icon';
import type { LinkRenderProps } from './BottomNav';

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
    className: 'ui-list-row',
    children: (
      <>
        <span className="ui-list-row__text">
          <span className="ui-list-row__title t-label">{title}</span>
          {meta && <span className="ui-list-row__meta t-meta">{meta}</span>}
        </span>
        <Icon name="chevron-right" />
      </>
    ),
  });
}
