// User-facing strings for the onboarding feature (ADR-0013). Checked by `npm run lint:copy`.
export const onboardingStrings = {
  screens: {
    welcome: 'Welcome',
    setup: 'Setup',
  },
  welcome: {
    title: 'Welcome',
    intro: 'A private journal for your recovery: meals, how you feel, and what you learn about foods along the way.',
    statements: [
      'Everything stays on this phone. No account, no cloud.',
      "It records — it doesn't give medical advice. Follow your care team's guidance.",
      'You can export your data any time.',
    ],
    getStarted: 'Get started',
    restore: 'Restore from a backup',
  },
  layout: {
    back: 'Back',
    step: (n: number, total: number) => `Step ${n} of ${total}`,
    skip: 'Skip for now',
    next: 'Next',
    finish: 'Finish',
  },
  stage: {
    heading: 'Your current diet stage',
    intro: 'Pick the stage your care team has you on now.',
    since: 'Since',
    pickFirst: 'Pick a stage, or skip for now.',
  },
  done: {
    title: "You're set up",
    stage: (label: string) => `Diet stage: ${label}`,
    tip: 'A tip: your data lives only on this phone. Export a backup now and then from More → Your data.',
    goToToday: 'Go to Today',
  },
} as const;
