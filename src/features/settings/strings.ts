// User-facing strings for the settings feature (More, Preferences, About). Checked by `npm run lint:copy`.
export const settingsStrings = {
  screens: {
    more: 'More',
    preferences: 'Preferences',
    about: 'About & disclaimer',
  },
  moreRows: {
    'more.preferences': 'Preferences',
    'more.preferences.meta': 'Units, theme, linking window',
    'more.symptoms': 'Your symptoms list',
    'more.about': 'About & disclaimer',
  } as Record<string, string>,
  /** `/more/symptoms` (spec 005 AC16). */
  symptoms: {
    title: 'Your symptoms list',
    hint: 'Hidden symptoms are left out of the symptom chips. Past entries keep showing them.',
    hide: (name: string) => `Hide ${name}`,
    show: (name: string) => `Show ${name}`,
    hidden: 'Hidden',
    rename: (name: string) => `Rename ${name}`,
    renameLabel: 'New name',
    save: 'Save',
    cancel: 'Cancel',
    delete: (name: string) => `Delete ${name}`,
    deleteTitle: 'Delete this symptom?',
    deleteConfirm: 'Delete',
    keep: 'Keep',
    inUse: 'This symptom is used in past entries, so it stays. You can hide it instead.',
    nameTaken: 'Another symptom already has this name.',
    noCustom: 'Symptoms you add while logging appear here.',
  },
  preferences: {
    linking: {
      heading: 'Linking symptoms to meals',
      lookBack: 'Look back',
      hours: (hours: number) => `${hours} h`,
    },
    unitsHeading: 'Units',
    weight: 'Weight',
    temperature: 'Temperature',
    fluids: 'Fluids',
    theme: 'Theme',
    unitLabels: { kg: 'kg', lb: 'lb', c: '°C', f: '°F', ml: 'ml', fl_oz: 'fl oz' } as Record<string, string>,
    themeLabels: { system: 'System', light: 'Light', dark: 'Dark' } as Record<string, string>,
    unitsHint: 'Changing units changes how values are shown. Your saved entries stay as they are.',
    dayCounters: {
      heading: 'Day counter shows',
      sinceSurgery: 'Days since surgery',
      atHome: 'Days at home',
    },
    tracking: {
      heading: 'Tracking sections',
      hint: 'Turning a section off hides it from check-ins. Entries you already logged stay and are still exported.',
      modules: {
        bowel: 'Bowel movements',
        ostomy: 'Ostomy output',
        exercise: 'Exercise',
        goals: 'Goals',
        reports: 'Reports',
      } as Record<string, string>,
    },
  },
  about: {
    versionLabel: 'Version',
    disclaimerHeading: 'Disclaimer',
    disclaimer: "This app is a personal journal, not a medical device. It doesn't diagnose or recommend foods or treatments.",
    privacyHeading: 'Privacy',
    privacy:
      'Everything you log stays on this phone. The app sends nothing over the internet. A later version may offer optional AI stage notes, which you would turn on yourself.',
    licensesHeading: 'Open-source licenses',
    licensesUnavailable: "The license list isn't available right now.",
  },
} as const;
