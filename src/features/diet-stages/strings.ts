// User-facing strings for the diet-stages feature (ADR-0013). Checked by `npm run lint:copy`.
// Stage names, key-food lines and tips are verbatim grill D1 text; descriptions and purposes are verbatim from
// docs/discovery/diet-stages-reference.md (spec 003 §Reference content). Checked by
// `src/domain/reference/diet-stages.content.test.ts`. Short names are UX §3.5. Do not reword without updating the sources.
import type { StageCode } from '../../domain/reference/diet-stages';

export const dietStageStrings = {
  stage: {
    /** Numbered glyphs ①–⑦ (UX §2: stages are not colour-coded). */
    glyph: {
      npo: '①',
      clear_liquid: '②',
      full_liquid: '③',
      pureed: '④',
      soft: '⑤',
      low_residue: '⑥',
      regular: '⑦',
    } satisfies Record<StageCode, string>,
    name: {
      npo: 'NPO (Nothing by Mouth)',
      clear_liquid: 'Clear Liquid',
      full_liquid: 'Full Liquid',
      pureed: 'Pureed',
      soft: 'Mechanical Soft / Soft Foods',
      low_residue: 'Low-Residue / Low-Fiber (when applicable)',
      regular: 'Regular / Advanced',
    } satisfies Record<StageCode, string>,
    short: {
      npo: 'NPO',
      clear_liquid: 'Clear liquid',
      full_liquid: 'Full liquid',
      pureed: 'Pureed',
      soft: 'Soft foods',
      low_residue: 'Low-residue',
      regular: 'Regular',
    } satisfies Record<StageCode, string>,
    keyFoods: {
      npo: 'no food, liquid, or oral meds; GI rest; IV hydration.',
      clear_liquid:
        'water, clear broths, plain gelatin, pulp-free juice (apple, white grape), ice pops, herbal tea, electrolyte solutions.',
      full_liquid:
        'clear liquids + milk, yogurt drinks, smooth strained soups, refined hot cereals, ice cream, pudding, milkshakes, oral supplements (Ensure/Boost).',
      pureed: 'blended cooked meats, smooth mashed potatoes, pureed veg/fruit, smooth yogurt, strained legumes.',
      soft: 'ground/chopped meats with gravy, soft fish, scrambled eggs, well-cooked soft veg, canned fruit w/o skins/seeds, soft pasta, rice, bananas.',
      low_residue:
        '<10–15 g fiber/day; refined breads/pasta, white rice, tender meats, peeled seedless cooked veg, well-cooked fruit w/o skins. Common after lower GI/colorectal surgery.',
      regular: 'balanced standard diet.',
    } satisfies Record<StageCode, string>,
    /** Verbatim from docs/discovery/diet-stages-reference.md (user approval 2026-10-25; resolves OQ-003-4). */
    description: {
      npo: 'No food, liquid, or oral medications are given by mouth.',
      clear_liquid:
        'Fluids you can see through that leave minimal residue in the GI tract and require almost no digestion.',
      full_liquid: 'Opaque or thicker liquids, along with foods that melt into liquid at room temperature.',
      pureed: 'Smooth, cohesive, pudding-like foods that require no chewing and leave no lumps or seeds.',
      soft: 'Naturally soft foods or foods chopped, ground, or mashed to require minimal chewing and easy digestion.',
      low_residue:
        'Foods that are easily digestible and low in dietary fiber (typically under 10–15g per day) to minimize stool bulk.',
      regular:
        "A well-balanced standard diet containing all food groups, tailored to the patient's long-term nutritional goals.",
    } satisfies Record<StageCode, string>,
    /** Verbatim from docs/discovery/diet-stages-reference.md (user approval 2026-10-25; resolves OQ-003-4). */
    purpose: {
      npo: 'Allows the GI tract to rest completely immediately post-surgery until bowel sounds return or anesthesia/sedation wears off. Hydration and nutrients are typically supplied via intravenous (IV) fluids during this window.',
      clear_liquid:
        "Tests the GI system's readiness to tolerate oral intake, provides initial hydration, and minimizes nausea or vomiting.",
      full_liquid:
        'Provides additional calories and protein needed for wound healing while remaining easy to digest without solid chewing.',
      pureed:
        'Ensures adequate nutrient delivery when chewing or swallowing is difficult, or when solid food cannot yet pass safely through the surgical site.',
      soft: 'Transitions the patient toward a regular diet while reducing mechanical stress on the jaw, throat, esophagus, or stomach.',
      low_residue:
        'Frequently prescribed after lower GI or colorectal cancer surgeries to reduce bowel movements and lessen strain on healing intestinal anastomoses (surgical joints).',
      regular:
        'Restores full oral intake to support long-term recovery, cancer treatment tolerance, and weight maintenance.',
    } satisfies Record<StageCode, string>,
  },
  /** D1 post-surgical tips, one bullet each (keys: `POST_SURGICAL_TIP_KEYS`). */
  tip: {
    smallMeals: '5–6 small meals/day',
    protein: 'Protein at every stage',
    fluidsBetween: 'Fluids between meals rather than during',
  },
  tipsLabel: "General guidance — follow your care team's instructions.",
  about: {
    description: 'Description',
    keyFoods: 'Key foods',
    purpose: 'Purpose',
  },
  guide: {
    title: 'Diet stage guide',
    moreRow: 'Diet stage guide',
  },
  badge: {
    setStage: 'Set diet stage',
  },
  screen: {
    currentHeading: 'Current stage',
    since: (date: string, duration: string) => `Since ${date} · ${duration}`,
    days: (n: number) => (n === 1 ? '1 day' : `${n} days`),
    today: 'today',
    aboutThisStage: 'About this stage',
    changeStage: 'Change stage',
    footer: 'Stage changes are set by your care team. This app just keeps the record.',
    empty: 'No diet stage set yet.',
    setStage: 'Set stage',
    historyHeading: 'History',
    range: (start: string, end: string) => `${start} – ${end}`,
    rangeOpen: (start: string) => `${start} – now`,
    durationShort: (n: number) => `${n} d`,
    note: (text: string) => `"${text}"`,
  },
  change: {
    title: 'Change diet stage',
    cancel: 'Cancel',
    current: (label: string) => `Current: ${label}`,
    confirmTitle: (label: string) => `Move to ${label}?`,
    starting: 'Starting',
    note: 'Note (optional)',
    notePlaceholder: 'e.g. advised at clinic visit',
    save: 'Save',
    cancelSheet: 'Cancel',
    setFromToday: (name: string) => `Diet stage set to ${name} from today.`,
    setFromDate: (name: string, date: string) => `Diet stage set to ${name} from ${date}.`,
    undo: 'Undo',
    beforeCurrent: (date: string) => `That's before your current stage began (${date}). Edit history instead?`,
    editHistory: 'Edit history',
  },
  edit: {
    title: 'Edit stage period',
    stage: 'Stage',
    startDate: 'Start date',
    note: 'Note (optional)',
    save: 'Save',
    delete: 'Delete',
    soleEntry: 'To change your stage, use Change stage.',
    deleted: 'Stage entry deleted.',
    bounds: (prevStage: string, prevDate: string, endDate: string) =>
      `Start date must be after ${prevStage} began (${prevDate}) and before this stage ended (${endDate}).`,
    boundsOpen: (prevStage: string, prevDate: string) =>
      `Start date must be after ${prevStage} began (${prevDate}) and not in the future.`,
    boundsFirst: (endDate: string) => `Start date must be before this stage ended (${endDate}).`,
    boundsFirstOpen: 'Start date must not be in the future.',
  },
  journal: {
    started: (glyph: string, name: string) => `${glyph} Started ${name}`,
    moved: (glyph: string, name: string) => `${glyph} Moved to ${name}`,
  },
  setSheet: {
    title: 'Set diet stage',
    since: 'Since',
    save: 'Save',
    cancel: 'Cancel',
    pickFirst: 'Pick a stage.',
  },
  picker: {
    label: 'Diet stage',
    current: 'current',
    about: 'About',
    aboutLabel: (stage: string) => `About ${stage}`,
  },
} as const;
