import { useId, useState, type ReactNode } from 'react';

export interface DisclosureProps {
  summary: string;
  children: ReactNode;
  defaultOpen?: boolean;
  /** Lets a form remember the state per form type (UX §3.5). */
  onToggle?(open: boolean): void;
}

/** "More details ▾" disclosure with `aria-expanded` (UX §3.5). */
export function Disclosure({ summary, children, defaultOpen = false, onToggle }: DisclosureProps) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  const toggle = () => {
    setOpen(!open);
    onToggle?.(!open);
  };
  return (
    <div className="ui-disclosure">
      <button type="button" className="ui-disclosure__toggle" aria-expanded={open} aria-controls={panelId} onClick={toggle}>
        {summary} <span aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
      <div id={panelId} hidden={!open}>
        {children}
      </div>
    </div>
  );
}
