import { useScreenTitle } from './useScreenTitle';

/** The screen's h1: sets the document title and receives focus on route change. */
export function ScreenHeading({ name, text }: { name: string; text?: string }) {
  const ref = useScreenTitle(name);
  return (
    <h1 ref={ref} tabIndex={-1} className="mb-4 text-display">
      {text ?? name}
    </h1>
  );
}
