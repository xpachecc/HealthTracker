import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { screenTitle } from '../strings';

/**
 * Sets `document.title` to "HealthTracker — <name>" (static name only, never entry content) and moves focus to the
 * screen's h1 whenever the route changes (UX §8, AC23). Attach the returned ref to the h1 (tabIndex -1).
 */
export function useScreenTitle(name: string) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = screenTitle(name);
    headingRef.current?.focus();
  }, [name, pathname]);
  return headingRef;
}
