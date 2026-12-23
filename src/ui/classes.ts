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

export const chipRowClass = 'flex flex-wrap gap-2';
export const fieldClass = 'c-field w-full';
/** Same field, sized by the caller. */
export const inlineFieldClass = 'c-field';
export const selectClass = 'c-field c-select w-full';
export const fieldErrorClass = 'c-field-error';

export const cardClass = 'c-card';
export const noteClass = 'c-note';
export const labelClass = 'c-label';
export const metaClass = 'c-meta';
export const headingClass = 'text-heading';

export const listClass = 'flex flex-col gap-2';
/** A label with its field and message. */
export const fieldGroupClass = 'flex min-w-0 flex-col gap-2';
/** A titled part of a screen. */
export const sectionClass = 'mt-6 flex flex-col gap-2';
/** Text and buttons side by side; buttons wrap at large text sizes. */
export const actionsClass = 'flex flex-wrap items-center gap-2';
export const choiceRowClass = 'c-choice-row';
export const saveBarClass = 'c-save-bar';
/** Full-screen messages shown instead of the app. */
export const messageScreenClass = 'mx-auto flex max-w-content flex-col gap-4 px-4 py-8';
