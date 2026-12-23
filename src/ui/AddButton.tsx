import { forwardRef } from 'react';
import { Icon } from './Icon';

export interface AddButtonProps {
  label: string;
  onClick(): void;
  expanded?: boolean;
}

/** Centre "Add" action of the bottom nav: a raised 64 px circle that opens the Quick-add sheet (UX §3.5). */
export const AddButton = forwardRef<HTMLButtonElement, AddButtonProps>(function AddButton(
  { label, onClick, expanded },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      className="relative flex min-h-nav min-w-target flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 py-1 text-foreground"
      onClick={onClick}
      aria-haspopup="dialog"
      aria-expanded={expanded}
    >
      <span className="-mt-6 flex size-nav items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg">
        <Icon name="add" size={28} />
      </span>
      <span className="text-sm leading-4.5 font-medium whitespace-nowrap">{label}</span>
    </button>
  );
});
