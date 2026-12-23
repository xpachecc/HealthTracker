// User-facing strings for the alerts feature (ADR-0013). Checked by `npm run lint:copy`.
import type { AlertKind } from '../../domain/schemas/alert';

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const alertStrings = {
  /** Alert kind labels (spec 007 CSV `kind_label`). */
  kind: { stage_note: 'Stage note', red_flag: 'Care prompt' } satisfies Record<AlertKind, string>,
  inbox: {
    title: 'Notes & prompts',
    filter: 'Show',
    unread: (count: number) => `Unread (${count})`,
    all: 'All',
    carePrompts: 'Care prompts',
    stageNotes: 'Stage notes',
    markAllRead: 'Mark all as read',
    empty: 'Nothing new here.',
    emptyAll: 'Notes about your entries will appear here.',
  },
  detail: {
    title: 'Note',
    back: 'Back',
    source: { rules: 'Basic note', ai: 'Refined with AI', static: 'Care prompt' },
    stageAtTime: (label: string) => `Stage at the time: ${label}`,
    viewMeal: 'View meal',
    notFound: 'This note is no longer available.',
  },
  /** Red-flag care notice and detail (spec 005 AC27–AC29, AC32; UX §6.6). */
  care: {
    label: 'Care note',
    meta: 'Saved to Notes & prompts.',
    details: 'Details',
    dismiss: 'Dismiss note',
    title: 'Care note',
    contactsHeading: 'Your care team',
    noContactsLead: "You haven't added care team contacts. You can add them in ",
    noContactsLink: 'More → Care team',
    noContactsEnd: '.',
  },
  today: {
    notes: (count: number) => `${count} ${plural(count, 'note', 'notes')}`,
    /** Read out for the link above. */
    card: (count: number) => `${count} ${plural(count, 'note', 'notes')} to look at`,
  },
};
