// Class names for shared controls, adapted from shadcn preset bMBtakqna (ADR-0015). They return names only, so callers
// keep their own elements, refs and behaviour. Changes to the preset: 48 px targets, 16 px text, a visible field edge.
// No colour fades: a half-faded label is too low in contrast to read. Each state lists its own colours in full, because
// Tailwind's order would decide between two classes for the same property.

export type ButtonVariant = 'primary' | 'secondary' | 'text' | 'danger' | 'danger-text';

const BUTTON =
  'inline-flex min-w-target cursor-pointer items-center justify-center gap-2 rounded-panel border text-base leading-5 font-semibold disabled:cursor-not-allowed disabled:opacity-50';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'min-h-action w-full border-transparent bg-primary px-5 py-2 text-primary-foreground no-underline hover:bg-primary-hover',
  secondary: 'min-h-action border-input bg-card px-5 py-2 text-foreground no-underline hover:bg-secondary',
  text: 'min-h-target border-transparent bg-transparent px-3 py-2 text-primary hover:bg-secondary',
  danger: 'min-h-action w-full border-transparent bg-destructive px-5 py-2 text-destructive-foreground no-underline',
  'danger-text': 'min-h-target border-transparent bg-transparent px-3 py-2 text-destructive hover:bg-secondary',
};

export const buttonClass = (variant: ButtonVariant): string => `${BUTTON} ${BUTTON_VARIANTS[variant]}`;

const OPTION =
  'inline-flex min-w-target cursor-pointer items-center justify-center gap-1.5 rounded-control border text-base leading-5 disabled:cursor-not-allowed disabled:opacity-50';
const OPTION_OFF = 'border-input bg-card text-foreground hover:bg-secondary';
/** Selected options are also bold and carry a ✓ in the markup: never colour alone (FR-6). */
const OPTION_ON = 'border-primary bg-primary font-semibold text-primary-foreground';

/** A chip or a segment. */
export const chipClass = (selected = false): string =>
  `${OPTION} min-h-target px-4 py-2 ${selected ? OPTION_ON : OPTION_OFF}`;

/** One 0–10 cell. */
export const scaleCellClass = (selected = false): string =>
  `${OPTION} min-h-13 px-0 ${selected ? OPTION_ON : OPTION_OFF}`;

export const chipRowClass = 'flex flex-wrap gap-2';

const FIELD =
  'min-h-target min-w-0 rounded-control border border-input bg-card px-3.5 text-base text-foreground placeholder:text-muted-foreground aria-invalid:border-2 aria-invalid:border-foreground';
export const fieldClass = `${FIELD} w-full`;
/** Same field, sized by the caller. */
export const inlineFieldClass = FIELD;

export const cardClass = 'rounded-panel bg-card p-4 text-foreground shadow-panel';

export const labelClass = 'text-base leading-5 font-semibold';
export const metaClass = 'text-base leading-5 text-muted-foreground';
export const fieldErrorClass = 'mt-1 text-base leading-6 font-semibold text-foreground';
