import { useId, useState, type ReactNode } from 'react';
import { buttonClass } from './classes';
import { Icon } from './Icon';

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
    <div className="flex flex-col items-start">
      <button
        type="button"
        className={`${buttonClass('text')} ms-[-12px]`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={toggle}
      >
        {summary} <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} />
      </button>
      <div id={panelId} hidden={!open} className="w-full">
        {children}
      </div>
    </div>
  );
}
