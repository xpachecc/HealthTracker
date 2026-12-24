// User-facing strings for the app shell (ADR-0013). Screen names are static: titles never contain entry content.
export const appStrings = {
  appName: 'HealthTracker',
  screens: {
    today: 'Today',
    journal: 'Journal',
    progress: 'Progress',
    more: 'More',
    preferences: 'Preferences',
    about: 'About',
  },
  nav: {
    label: 'Main',
    today: 'Today',
    journal: 'Journal',
    add: 'Add',
    progress: 'Progress',
    more: 'More',
  },
  header: {
    back: 'Back',
    toDark: 'Switch to dark mode',
    toLight: 'Switch to light mode',
    menu: 'Profile and settings',
    close: 'Close',
    profile: 'Your profile',
    preferences: 'Preferences',
    careTeam: 'Care team',
    data: 'Your data',
  },
  quickAdd: {
    title: 'Add',
    titleForDay: (day: string) => `Add to ${day}`,
    close: 'Close',
    tiles: {
      'quickAdd.meal': 'Meal',
      'quickAdd.drink': 'Drink',
      'quickAdd.symptom': 'Symptom',
      'quickAdd.checkIn': 'Check-in',
    } as Record<string, string>,
  },
  progress: {
    segmentsLabel: 'Progress section',
    segments: {
      'progress.stage': 'Stage',
      'progress.foods': 'Foods',
    } as Record<string, string>,
    emptyStage: 'No diet stage set yet.',
    emptyFoods: 'Foods you log will appear here so you can keep track of how each one sits with you.',
  },
  today: {
    entries: 'Entries',
    empty: "Nothing logged yet today. Tap + when you're ready.",
  },
  journal: {
    empty: 'Your entries will appear here, grouped by day.',
    addFirst: 'Add an entry',
    days: 'Days',
    today: 'Today',
    yesterday: 'Yesterday',
    anotherDay: 'Another day',
    chooseDay: 'Choose a day',
    openDay: 'Open day',
    notAfterToday: 'Choose today or an earlier day.',
    close: 'Close',
    earlier: 'Show earlier days',
    loadFailed: "Couldn't load your entries. They are still saved.",
    tryAgain: 'Try again',
    otherDays: 'Other days',
    previousDay: (name: string) => `Previous day, ${name}`,
    nextDay: (name: string) => `Next day, ${name}`,
    dayEmpty: 'No entries on this day.',
    addToDay: 'Add to this day',
    undo: 'Undo',
    changeFailed: "Couldn't update just now. Your entry is still saved — try again.",
    undoFailed: "Couldn't restore just now. Try again.",
    savedToday: 'Saved to today.',
    savedOn: (day: string) => `Saved to ${day}.`,
  },
  placeholder: {
    comingSoon: 'This screen arrives in a later update.',
  },
  errorBoundary: {
    message: 'Something went wrong. Your saved data is safe.',
    reload: 'Reload',
  },
  recovery: {
    title: 'Your data needs attention',
    message: 'Your data is safe. Export a copy.',
    exportCopy: 'Export copy',
    exported: 'Copy saved.',
    failed: "Couldn't create the file. Your data is unchanged. Try again?",
  },
  staleTab: {
    message: 'A newer version is open. Reload to continue.',
    reload: 'Reload',
  },
  storageUnavailable: {
    title: "Storage isn't available",
    message: "This browser can't store data for the app. Try opening it from your home screen or another browser.",
  },
} as const;

/** `document.title` for a screen: "HealthTracker — <static screen name>". */
export function screenTitle(name: string): string {
  return `${appStrings.appName} — ${name}`;
}
