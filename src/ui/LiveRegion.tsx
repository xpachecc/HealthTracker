import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

type Announce = (message: string) => void;

const LiveRegionContext = createContext<Announce>(() => undefined);

/** Polite `aria-live` region for screen-reader announcements (UX §8). */
export function LiveRegionProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('');
  const announce = useCallback<Announce>((next) => {
    // Clear first so repeating the same message is announced again.
    setMessage('');
    setTimeout(() => setMessage(next), 0);
  }, []);
  return (
    <LiveRegionContext.Provider value={announce}>
      {children}
      <div className="ui-visually-hidden" aria-live="polite" role="status" data-testid="live-region">
        {message}
      </div>
    </LiveRegionContext.Provider>
  );
}

export function useAnnounce(): Announce {
  return useContext(LiveRegionContext);
}
