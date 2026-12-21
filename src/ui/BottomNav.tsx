import type { ReactNode, Ref } from 'react';
import { AddButton } from './AddButton';
import { Icon, type IconName } from './Icon';

export interface LinkRenderProps {
  href: string;
  className: string;
  'aria-current'?: 'page';
  children: ReactNode;
}

export type BottomNavItem =
  | { kind: 'link'; id: string; label: string; icon: IconName; href: string; current: boolean }
  | { kind: 'add'; id: string; label: string; onActivate(): void; expanded?: boolean; buttonRef?: Ref<HTMLButtonElement> };

export interface BottomNavProps {
  label: string;
  items: BottomNavItem[];
  /** Renders a navigation link (e.g. react-router's Link); defaults to a plain anchor. */
  renderLink?: (props: LinkRenderProps) => ReactNode;
}

const defaultLink = ({ children, ...props }: LinkRenderProps) => <a {...props}>{children}</a>;

/** Fixed bottom navigation (UX §3.5): labels always shown, active = icon + label colour + 3 px top indicator. */
export function BottomNav({ label, items, renderLink = defaultLink }: BottomNavProps) {
  return (
    <nav className="ui-bottom-nav" aria-label={label}>
      <ul className="ui-bottom-nav__list">
        {items.map((item) => (
          <li key={item.id} className="ui-bottom-nav__item">
            {item.kind === 'add' ? (
              <AddButton ref={item.buttonRef} label={item.label} onClick={item.onActivate} expanded={item.expanded} />
            ) : (
              renderLink({
                href: item.href,
                className: item.current ? 'ui-bottom-nav__link ui-bottom-nav__link--current' : 'ui-bottom-nav__link',
                ...(item.current ? { 'aria-current': 'page' as const } : {}),
                children: (
                  <>
                    <Icon name={item.icon} />
                    <span className="ui-bottom-nav__label">{item.label}</span>
                  </>
                ),
              })
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
