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
  | {
      kind: 'add';
      id: string;
      label: string;
      onActivate(): void;
      expanded?: boolean;
      buttonRef?: Ref<HTMLButtonElement>;
    };

export interface BottomNavProps {
  label: string;
  items: BottomNavItem[];
  /** Renders a navigation link (e.g. react-router's Link); defaults to a plain anchor. */
  renderLink?: (props: LinkRenderProps) => ReactNode;
}

const LINK =
  'relative flex min-h-nav min-w-target flex-1 flex-col items-center justify-center gap-0.5 py-1 no-underline';
const NOT_CURRENT = `${LINK} font-medium text-muted-foreground`;
/** Bold label plus a 3 px bar at the top: never colour alone (FR-6). */
const CURRENT = `${LINK} font-bold text-primary before:absolute before:inset-x-[20%] before:top-0 before:h-[3px] before:rounded-b-[3px] before:bg-primary`;

const defaultLink = ({ children, ...props }: LinkRenderProps) => <a {...props}>{children}</a>;

/** Fixed bottom navigation (UX §3.5): labels always shown, active = icon + label colour + 3 px top indicator. */
export function BottomNav({ label, items, renderLink = defaultLink }: BottomNavProps) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-card pb-[env(safe-area-inset-bottom,0px)]"
      aria-label={label}
    >
      <ul className="mx-auto grid max-w-content grid-cols-5">
        {items.map((item) => (
          <li key={item.id} className="flex min-w-0">
            {item.kind === 'add' ? (
              <AddButton ref={item.buttonRef} label={item.label} onClick={item.onActivate} expanded={item.expanded} />
            ) : (
              renderLink({
                href: item.href,
                className: item.current ? CURRENT : NOT_CURRENT,
                ...(item.current ? { 'aria-current': 'page' as const } : {}),
                children: (
                  <>
                    <Icon name={item.icon} />
                    <span className="text-sm leading-4.5 whitespace-nowrap">{item.label}</span>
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
