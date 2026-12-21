// User-facing strings for the daily-health feature (ADR-0013). Checked by `npm run lint:copy`. Bristol descriptions
// are verbatim from spec 006 B4; sleep-quality labels from AC9 (DM-006-1); scale anchors from AC4; form copy from AC1
// and UX §6.7.
import type { BristolType } from '../../domain/reference/bristol';

export const dailyHealthStrings = {
  /** Scale anchors (AC4), in the ScalePicker anchor format. Positive scales: overall, energy, mood, appetite. */
  anchors: {
    positive: { low: '0 = Very low', high: '10 = Very good' },
    pain: { low: '0 = No pain', high: '10 = Worst imaginable' },
  },
  /** Sleep quality chips (AC9): stored 1–4. */
  sleepQuality: {
    1: 'Poor',
    2: 'Fair',
    3: 'Good',
    4: 'Very good',
  } satisfies Record<1 | 2 | 3 | 4, string>,
  /** Bristol stool type descriptions (B4, AC11). */
  bristol: {
    1: 'Separate hard lumps',
    2: 'Lumpy and sausage-shaped',
    3: 'Sausage-shaped with cracks',
    4: 'Smooth, soft, sausage-shaped',
    5: 'Soft blobs with clear edges',
    6: 'Mushy, fluffy pieces',
    7: 'Watery, no solid pieces',
  } satisfies Record<BristolType, string>,
  /** Check-in screen (AC1, UX §6.7). */
  form: {
    title: 'Check-in',
    /** "Check-in · Oct 24". */
    heading: (monthDay: string) => `Check-in · ${monthDay}`,
    intro: 'Everything is optional. Saves as you go.',
    done: 'Done',
    saveError: "Couldn't save the last change. It's still here — try again.",
    /** Accessible name of a collapsed section summary. */
    editSection: (summary: string) => `${summary}, edit`,
  },
  /** Shown for a value outside its range; nothing is saved (AC8, AC16, AC17). */
  checkValue: 'Check the value',
  stepper: {
    less: (label: string) => `Less: ${label}`,
    more: (label: string) => `More: ${label}`,
    unset: 'Not set',
  },
  /** Sleep section (AC8, AC9). */
  sleep: {
    heading: 'Sleep',
    hours: 'Hours',
    hoursUnit: 'h',
    sameAsLast: (hours: string) => `Same as last (${hours} h)`,
    quality: 'Quality',
    /** Summary: "7.5 h". */
    hoursSummary: (hours: string) => `${hours} h`,
  },
  /** Bowel section (AC10–AC12). */
  bowel: {
    heading: 'Bowel',
    movements: 'Bowel movements today',
    stoolType: 'Stool type (most typical today)',
    choose: 'Choose',
    /** "Type 4 — Smooth, soft, sausage-shaped". */
    typeOption: (type: number, description: string) => `Type ${type} — ${description}`,
    close: 'Close',
    gas: 'Passed gas?',
    yes: 'Yes',
    no: 'No',
    /** Summary parts. */
    movementsSummary: (count: number) => (count === 1 ? '1 movement' : `${count} movements`),
    typeSummary: (type: number) => `Type ${type}`,
    gasSummary: (passed: boolean) => (passed ? 'Gas: yes' : 'Gas: no'),
  },
  /** Body section (AC16, AC17). */
  body: {
    heading: 'Body',
    weight: 'Weight',
    weightUnit: 'Weight unit',
    temperature: 'Temperature',
    temperatureUnit: 'Temperature unit',
    /** `meta` hint, never prefilled: "last: 68.2 kg". */
    last: (amount: string) => `last: ${amount}`,
    units: { kg: 'kg', lb: 'lb', c: '°C', f: '°F' },
  },
  /** Fluids section (AC18–AC20, B6). */
  fluids: {
    heading: 'Fluids',
    /** "900 ml from 5 drinks". */
    auto: (amount: string, drinks: number) => `${amount} from ${drinks} ${drinks === 1 ? 'drink' : 'drinks'}`,
    edit: 'Edit',
    /** "1,200 ml · edited (auto: 900 ml)". */
    edited: (amount: string, auto: string) => `${amount} · edited (auto: ${auto})`,
    reset: 'Reset to auto',
    overrideLabel: (unit: string) => `Fluids today (${unit})`,
    save: 'Use this total',
    cancel: 'Cancel',
    notCounted: (count: number) =>
      count === 1 ? '1 item not counted (no volume)' : `${count} items not counted (no volume)`,
    /** Summary when an override is set. */
    editedSummary: (amount: string) => `${amount} · edited`,
    units: { ml: 'ml', fl_oz: 'fl oz' },
  },
  /** Notes section (AC21). */
  notes: {
    heading: 'Notes',
    label: 'Notes',
  },
  /** Today card and Quick-add tile (AC6, UX §6.2, §6.3). No missed-day language anywhere (AC33). */
  today: {
    prompt: 'How are you today?',
    checkIn: 'Check in',
    checkedIn: 'Checked in',
    edit: 'Edit',
    /** "Overall 6". */
    field: (label: string, value: number) => `${label} ${value}`,
    tileDone: 'Done',
  },
  /** Journal day (AC30, AC33): marker only when a check-in exists; entry under "Add entry for this day". */
  journal: {
    marker: 'Check-in',
    add: 'Check-in',
  },
  /** Feelings section (AC2, AC4). */
  feelings: {
    heading: 'How you feel',
    overall: 'Overall',
    energy: 'Energy',
    pain: 'Pain',
    mood: 'Mood',
    appetite: 'Appetite',
  },
} as const;
