// User-facing strings for update and storage rows (UX §7). Checked by `npm run lint:copy`.
export const pwaStrings = {
  updateReady: 'An update is ready.',
  restart: 'Restart app',
  storageNote: 'Your browser may clear app data if the phone runs low on space. Regular backups keep it safe.',
  /** Shown only at the old address (plan 014). */
  moved: {
    title: 'This app has moved.',
    how: 'How to move',
    intro: 'Your entries stay here until you bring them over.',
    newAddress: 'The new address is:',
    steps: [
      'Finish or discard any half-filled form, because drafts stay behind. Then export a backup here and save the file.',
      "Open the new address in your phone's browser and add it to your Home Screen.",
      'Open Daily Health from its new icon, tap Restore from a backup, and pick the file.',
      'Check that your entries are there, then use only the new app.',
    ],
    later: 'If you add something here later, export again and choose Combine when you restore it.',
    backup: 'Export a backup',
  },
} as const;
