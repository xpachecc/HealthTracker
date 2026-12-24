import { useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { dayOfPath, useToday } from '../../features/_shared';
import { BottomNav, type BottomNavItem } from '../../ui/BottomNav';
import { appStrings } from '../strings';
import { QuickAddSheet } from './QuickAddSheet';

const isUnder = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/** The fixed five-slot nav: Today · Journal · Add · Progress · More (UX §4.1). Add opens the sheet, not a route. */
export function BottomNavContainer() {
  const { pathname } = useLocation();
  const [sheetOpen, setSheetOpen] = useState(false);
  const addRef = useRef<HTMLButtonElement>(null);
  const { nav } = appStrings;
  const today = useToday();
  // While a Journal day is open, + adds to that day (spec 016 FR-13).
  const openDay = dayOfPath(pathname);
  const day = openDay !== undefined && openDay <= today ? openDay : undefined;

  const items: BottomNavItem[] = [
    { kind: 'link', id: 'today', label: nav.today, icon: 'home', href: '/today', current: isUnder(pathname, '/today') },
    { kind: 'link', id: 'journal', label: nav.journal, icon: 'journal', href: '/journal', current: isUnder(pathname, '/journal') },
    { kind: 'add', id: 'add', label: nav.add, onActivate: () => setSheetOpen(true), expanded: sheetOpen, buttonRef: addRef },
    { kind: 'link', id: 'progress', label: nav.progress, icon: 'progress', href: '/progress', current: isUnder(pathname, '/progress') },
    { kind: 'link', id: 'more', label: nav.more, icon: 'more', href: '/more', current: isUnder(pathname, '/more') },
  ];

  return (
    <>
      <BottomNav
        label={nav.label}
        items={items}
        renderLink={({ href, children, ...props }) => (
          <Link to={href} {...props}>
            {children}
          </Link>
        )}
      />
      <QuickAddSheet open={sheetOpen} day={day} onClose={() => setSheetOpen(false)} />
    </>
  );
}
