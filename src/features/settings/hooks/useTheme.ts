import { useEffect } from 'react';
import { useSettings } from './useSettings';

const DARK_QUERY = '(prefers-color-scheme: dark)';

/**
 * Applies the theme as `data-theme="light" | "dark"` on <html> (AC27): Light/Dark override the system; System follows
 * `prefers-color-scheme` live. Until settings load, tokens.css falls back to the system preference.
 */
export function useTheme(): void {
  const theme = useSettings()?.theme;

  useEffect(() => {
    if (theme === undefined) return;
    const root = document.documentElement;
    if (theme !== 'system') {
      root.dataset.theme = theme;
      return;
    }
    if (typeof window.matchMedia !== 'function') {
      // No media queries available: leave it to the CSS prefers-color-scheme fallback.
      delete root.dataset.theme;
      return;
    }
    const media = window.matchMedia(DARK_QUERY);
    const apply = () => {
      root.dataset.theme = media.matches ? 'dark' : 'light';
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
}
