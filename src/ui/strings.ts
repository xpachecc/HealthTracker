// User-facing strings for shared UI components (ADR-0013). Checked by `npm run lint:copy`.
export const uiStrings = {
  clear: 'Clear',
  dismiss: 'Dismiss',
  scaleWords: {
    symptom: ['None', 'Mild', 'Mild', 'Mild', 'Moderate', 'Moderate', 'Moderate', 'Severe', 'Severe', 'Very severe', 'Very severe'],
    positive: ['Very low', 'Low', 'Low', 'Low', 'OK', 'OK', 'OK', 'Good', 'Good', 'Very good', 'Very good'],
  },
  dateTime: {
    now: 'Now',
    today: 'Today',
    yesterday: 'Yesterday',
    minutesAgo30: '30 min ago',
    hourAgo1: '1 h ago',
    earlier: 'Earlier…',
    pickLabel: 'Date and time',
  },
  saveError: {
    message: "Couldn't save just now. Your entry is kept as a draft — try again.",
    repeated: 'If this keeps happening, export a backup from More → Your data.',
  },
} as const;
