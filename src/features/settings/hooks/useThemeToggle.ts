import { useEffect, useState } from 'react';
import { useServices } from '../../../app/providers';

const isDark = () => {
  const { theme } = document.documentElement.dataset;
  if (theme !== undefined) return theme === 'dark';
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;
};

/** What is showing now (`useTheme` writes it on <html>), and a switch to the opposite, saved as the Theme setting. */
export function useThemeToggle(): { dark: boolean; toggle(): void } {
  const { services } = useServices();
  const [dark, setDark] = useState(isDark);
  useEffect(() => {
    const read = () => setDark(isDark());
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);
  // A failed save changes nothing on screen, because the colours follow the stored setting.
  const toggle = () => void services.settings.update({ theme: dark ? 'light' : 'dark' }).catch(() => undefined);
  return { dark, toggle };
}
