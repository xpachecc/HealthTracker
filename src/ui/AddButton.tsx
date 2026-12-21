import { forwardRef } from 'react';
import { Icon } from './Icon';

export interface AddButtonProps {
  label: string;
  onClick(): void;
  expanded?: boolean;
}

/** Centre "Add" action of the bottom nav: a raised 64 px circle that opens the Quick-add sheet (UX §3.5). */
export const AddButton = forwardRef<HTMLButtonElement, AddButtonProps>(function AddButton({ label, onClick, expanded }, ref) {
  return (
    <button ref={ref} type="button" className="ui-add-button" onClick={onClick} aria-haspopup="dialog" aria-expanded={expanded}>
      <span className="ui-add-button__circle">
        <Icon name="add" size={28} />
      </span>
      <span className="ui-bottom-nav__label">{label}</span>
    </button>
  );
});
