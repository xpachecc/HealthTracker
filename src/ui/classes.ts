// Class names for shared controls (ADR-0015). They return names only, so callers keep their own elements, refs and
// behaviour. The styles are in controls.css.

export type ButtonVariant = 'primary' | 'secondary' | 'text' | 'danger' | 'danger-text';

export const buttonClass = (variant: ButtonVariant): string => `c-button c-button-${variant}`;

/** Selected options are also bold and carry a ✓ in the markup: never colour alone (FR-6). */
const SELECTED = ' c-option-on font-semibold';

/** A chip or a segment. */
export const chipClass = (selected = false): string => `c-option${selected ? SELECTED : ''}`;
/** One 0–10 cell. */
export const scaleCellClass = (selected = false): string => `c-option c-option-cell${selected ? SELECTED : ''}`;

/** Free-width chips. Use an option grid for a group of choices. */
export const chipRowClass = 'flex flex-wrap gap-2';
/** Choices in equal columns: `small` for amounts, `wide` for words such as symptoms. */
export const optionGridClass = 'c-options';
export const smallOptionGridClass = 'c-options c-options-small';
export const wideOptionGridClass = 'c-options c-options-wide';
export const stepperClass = 'c-stepper';
export const fieldClass = 'c-field w-full';
/** Same field, sized by the caller. */
export const inlineFieldClass = 'c-field';
export const selectClass = 'c-field c-select w-full';
export const fieldErrorClass = 'c-field-error';

export const cardClass = 'c-card';
/** A card of rows (`rowClass`, `settingClass`, `choiceRowClass`, `ListRow`). */
export const listCardClass = 'c-list';
export const rowClass = 'c-row';
export const settingClass = 'c-setting';
/** The square behind a row's icon. */
export const tileClass = 'c-tile';
/** Stretches a link or button over its row or card, so all of it can be tapped. */
export const coverClass = 'c-cover';
export const noteClass = 'c-note';
export const labelClass = 'c-label';
export const metaClass = 'c-meta';
export const headingClass = 'text-heading';

export const listClass = 'flex flex-col gap-2';
/** A label with its field and message. */
export const fieldGroupClass = 'flex min-w-0 flex-col gap-2';
/** A titled part of a screen. */
export const sectionClass = 'c-section flex flex-col gap-2';
/** Text and buttons side by side; buttons wrap at large text sizes. */
export const actionsClass = 'flex flex-wrap items-center gap-2';
export const choiceRowClass = 'c-choice-row';
export const saveBarClass = 'c-save-bar';
/** Full-screen messages shown instead of the app. */
export const messageScreenClass = 'mx-auto flex max-w-content flex-col gap-4 px-4 py-8';

/** A square button with only an icon. It still needs an `aria-label`. */
export const iconButtonClass = 'c-icon-button';
/** The link of an entry in a list card. */
export const entryLinkClass = 'c-cover flex min-h-target min-w-0 flex-1 flex-col justify-center gap-1 py-1 text-foreground';
/** A text button that starts a line. */
export const flushTextButtonClass = 'c-button c-button-text c-flush';
/** One result in a search list. The focus ring is inside the row, because the rounded list cuts off the rest. */
export const resultRowClass =
  'min-h-action w-full border-b border-border px-4 py-2 text-start -outline-offset-3 last:border-b-0 hover:bg-secondary';
/** A label around a radio button or checkbox, without the divider of `choiceRowClass`. */
export const checkRowClass = 'flex min-h-target cursor-pointer items-center gap-3';
/** A full-screen form. Its save bar reaches both screen edges. */
export const formClass = 'flex flex-col gap-6 [&>.c-header]:-mb-2 [&>.c-save-bar]:-mx-(--gutter)';
