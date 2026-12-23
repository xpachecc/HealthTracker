// User-facing strings for shared UI components (ADR-0013). Checked by `npm run lint:copy`.
export const uiStrings = {
  clear: 'Clear',
  dismiss: 'Dismiss',
  notSet: 'Not set',
  scaleWords: {
    symptom: [
      'None',
      'Mild',
      'Mild',
      'Mild',
      'Moderate',
      'Moderate',
      'Moderate',
      'Severe',
      'Severe',
      'Very severe',
      'Very severe',
    ],
    positive: ['Very low', 'Low', 'Low', 'Low', 'OK', 'OK', 'OK', 'Good', 'Good', 'Very good', 'Very good'],
  },
  dateTime: {
    now: 'Now',
    today: 'Today',
    yesterday: 'Yesterday',
    minutesAgo30: '30 min ago',
    minutesAgo30Short: '30 min',
    hourAgo1: '1 h ago',
    hourAgo1Short: '1 h',
    earlier: 'Earlier…',
    /** With the ✓ there is no room for the dots. */
    earlierShort: 'Earlier',
    pickLabel: 'Date and time',
  },
  saveError: {
    message: "Couldn't save just now. Your entry is kept as a draft — try again.",
    repeated: 'If this keeps happening, export a backup from More → Your data.',
  },
} as const;
