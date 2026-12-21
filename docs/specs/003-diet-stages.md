# 003 — Diet stages (reference content, current stage, changes, history)
Status: Draft   ·   Milestone: v1   ·   Updated: 2026-10-24

> Inherits [000](000-application-overview.md) cross-cutting requirements and global ACs. Depends on
> [001](001-project-scaffold.md); setup step 3 is hosted by [002](002-patient-profile.md).
> Sources: grill **D1** (binding content and rules), D2, D13, D14; DATA_MODEL §2 (DietStage), §3.3, §3.12 (`stageCode`),
> §5 inv. 4; ARCH §4 (`domain/diet/`), §6.1, §7, §10, §12; ADR-0003, 0005, 0008, 0010, 0013;
> UX §3.5 `StageBadge`, F2, §6.1 `/setup/stage`, §6.2, §6.8, §6.10, `/more/stages`, §9, §10, Q-UX-9.

## Problem
After lower-abdominal surgery, the care team moves the patient through diet stages — from nothing by mouth to a regular
diet — and sometimes back again. The patient needs to see what each stage means, record which stage they are on and
when it changed, and have every meal, note and report interpreted against the stage that applied at the time. The app
records stages; it never decides them (D1).

## Goals / Non-goals
**Goals**
- Ship the 7-stage reference content and post-surgical tips verbatim from D1, shown in-app as general guidance.
- Record the current stage and a full history (start/end) where any stage may follow any stage, with backdating and
  history edits that keep a continuous, non-overlapping timeline with exactly one open entry.
- Provide `stageAt(t)` so other features use the stage open at an entry's time (meals, stage notes, reports, goals).
- Change stage in ≤ 4 taps from Today (UX F2), with Undo.

**Non-goals**
- Advancing or suggesting stages automatically; reminders about stage duration.
- Stage-check note rules (spec 004) and AI refinement (spec 011) — this spec supplies the stage they use.
- Per-stage report breakdowns and chart stage markers (specs 004 evidence, 010).
- Milestone goal evaluation (spec 009) — this spec supplies `dietStage.changed` and the stage order.

## User stories & acceptance criteria

### S1 — As the patient, I want to read what each diet stage means, so that I understand my care team's instructions
- [x] AC1: Given `/more/stages` (Diet stage guide), When opened, Then all 7 stages are listed in order ①–⑦ with name,
  D1 text and key foods exactly as in §Reference content, followed by the three post-surgical tips, under the label
  "General guidance — follow your care team's instructions."
- [x] AC2: Given the stage picker (`/setup/stage`, `/progress/stage/change`), When the user expands "About" on a row,
  Then the same reference content for that stage is shown inline without leaving the picker.
- [x] AC3: Given the reference module, When compared with grill D1 by a snapshot test, Then every stage name, key-food
  list and tip string matches character-for-character (excluding list punctuation normalization documented in the test).

### S2 — As the patient, I want to set my current stage during setup, so that notes and reports use it from day one
- [x] AC4: Given no live stage entries, When the user picks a stage and "Since" date on `/setup/stage` and taps Next,
  Then one `DietStageEntry {stageCode, startedAt, direction:'start'}` without `endedAt` is created (startedAt per the
  date→instant rule) and `dietStage.changed` is emitted after commit. No stage is preselected.
- [x] AC5: Given setup step 3 was skipped, When Today renders, Then the stage badge reads "Set diet stage ▸" with a
  dashed outline, and `/progress/stage` shows EmptyState "No diet stage set yet." with **Set stage**, which opens the
  picker and creates the first entry as in AC4.

### S3 — As the patient, I want to see my current stage at a glance
- [x] AC6: Given an open entry for `soft`, When Today renders, Then the header shows `[ ⑤ Soft foods ▸ ]` (numbered
  glyph + short name, `--surface-2`, no stage colour-coding) and tapping it opens `/progress/stage`.
- [x] AC7: Given `/progress/stage`, When rendered with open entry `soft` started 2026-10-18 and today 2026-10-24, Then
  the Current stage card shows "⑤ Soft foods", "Since Oct 18 · 6 days", the stage description, an "About this stage ▾"
  disclosure, a full-width **Change stage** button, and the footer "Stage changes are set by your care team. This app
  just keeps the record."

### S4 — As the patient, I want to record a stage change in any direction
- [x] AC8: Given current stage `soft`, When the user taps Change stage, Then `/progress/stage/change` lists all 7
  stages with the current one marked "current" and not selectable; selecting any other stage — higher or lower —
  opens the confirm sheet "Move to ④ Pureed?" with Starting = Today and an optional Note (≤ 2,000 chars).
- [x] AC9: Given the confirm sheet, When the user taps Save with Starting = today, Then in one transaction the open
  entry gets `endedAt = clock.now()` and a new open entry `{stageCode:'pureed', startedAt: same instant, direction, notes?}`
  is created; `dietStage.changed {entryId, stageCode}` is emitted after commit; snackbar "Diet stage set to Pureed from
  today." with **Undo** shows ≥ 10 s. Total taps from Today = 4 (badge, Change stage, row, Save).
- [x] AC10: Given the new stage's order is higher / lower / equal to the previous entry's, When saved, Then `direction`
  is `advance` / `regress` / `change` respectively; the UI never displays the direction or words like "regressed" or
  "setback" — copy is "Moved to <stage>" for every direction.
- [x] AC11: Given the snackbar Undo is tapped, When processed, Then the new entry is soft-deleted and the previous
  entry's `endedAt` is removed (it is open again), in one transaction, and `dietStage.changed` is emitted. If the Undo
  leaves no live entry (a first stage saved through the change route), `dietStage.cleared` is emitted instead (user
  decision 2026-10-25, review 003 SF-2).

### S5 — As the patient, I want to backdate a change, so that the record matches when my doctor changed it
- [x] AC12: Given the confirm sheet, When the user picks a past date D (in `clock.tz()`), Then `startedAt` = the first
  instant of local day D in `clock.tz()` (00:00, or the first valid instant after a DST gap), and the snackbar reads
  "Diet stage set to Pureed from Oct 20."
- [x] AC13: Given a picked date whose instant would be ≤ the open entry's `startedAt`, When Save is tapped, Then nothing
  is saved and the sheet shows "That's before your current stage began (Oct 18). Edit history instead?" with an
  **Edit history** link to `/progress/stage/entry/:openEntryId`.
- [x] AC14: Given a date after today, When chosen, Then the picker does not allow it (max = today).

### S6 — As the patient, I want to review my stage history
- [x] AC15: Given live entries, When `/progress/stage` renders, Then History lists them newest first, each row with
  glyph + short name, "Mon D – Mon D" (or "– now" for the open entry), duration in calendar days ("6 d"), and the note
  in quotes if present; rows are tappable → `/progress/stage/entry/:entryId`.
- [x] AC16: Given entries with the same stage separated by another stage (e.g. Soft → Pureed → Soft), When rendered,
  Then each period is its own row (no merging).
- [ ] AC17: Given Journal (`/journal`), When a day contains a stage entry's `startedAt` local date, Then that day shows an
  entry "⑤ Moved to Soft foods" (first entry: "⑤ Started Soft foods"), and each day row shows the stage open at the end of
  that day (or now, for today).

### S7 — As the patient, I want to correct my history, so that mistakes don't distort my record
- [x] AC18: Given `/progress/stage/entry/:entryId`, When opened, Then it shows the stage (read-only), Start date, Note,
  **Save** and **Delete** (as a `--danger` text button).
- [x] AC19: Given an edit moving entry E's start to date D, When saved, Then E.`startedAt` = instant(D) (today → keep
  time if D equals the current start date; past date → first instant of D) and, if E has a predecessor P, P.`endedAt` =
  E.`startedAt`, in one transaction; directions of E and its successor are recomputed.
- [x] AC20: Given an edit where instant(D) ≤ P.`startedAt`, or ≥ E.`endedAt` (or > now for the open entry), When Save is
  tapped, Then it is blocked with "Start date must be after <P stage> began (<date>) and before this stage ended
  (<date>)." (open entry: "…and not in the future.").
- [x] AC21: Given Delete on entry E that is not the only live entry, When tapped, Then E is soft-deleted and, if E has a
  predecessor P, P.`endedAt` = E.`endedAt` (absent if E was open, so P becomes current); if E was the first entry, its
  successor's `direction` becomes `start`; snackbar "Stage entry deleted. [Undo]"; Undo restores the prior state exactly.
- [x] AC22: Given E is the only live entry, When the user opens its edit screen, Then Delete is not offered and a `meta`
  line reads "To change your stage, use Change stage."
- [x] AC23: Given any history mutation (set, change, undo, edit, delete), When it commits, Then
  `checkHistoryInvariants(liveEntries)` holds: (a) if ≥ 1 live entry exists, exactly one has no `endedAt`; (b) sorted by
  `startedAt`, each non-last entry's `endedAt` equals the next entry's `startedAt`; (c) every `endedAt > startedAt`;
  (d) no two live entries share `startedAt`; (e) no `startedAt` is in the future. A mutation that would violate them is
  rejected and nothing is written.

### S8 — As the patient, I want entries judged against the stage I was on at the time
- [x] AC24: Given history `clear_liquid [10-07 00:00, 10-09 00:00)`, `full_liquid [10-09 00:00, open)`, When
  `stageAt(entries, t)` is called, Then it returns `clear_liquid` for `t = 10-08T23:59:59.999` local, `full_liquid` for
  `t = 10-09T00:00:00.000` local, and `undefined` for any `t` before 10-07 00:00.
- [ ] AC25: Given a meal saved with `eatenAt` in a past stage period, When spec 004's stage check runs, Then it receives
  the stage from `stageAt(eatenAt)` (not the current stage), and the resulting Alert stores that `stageCode`.
- [x] AC26: Given existing stage-note Alerts, When the stage history is later changed or edited, Then no existing Alert is
  modified or re-evaluated and no new Alert is created retroactively.
- [ ] AC27: Given a meal detail or food evidence row (spec 004), When it displays "stage at the time", Then it is computed
  from current history via `stageAt(meal.eatenAt)` (meals store no stage), so history corrections are reflected.
- [x] AC28: Given a successful history mutation, When the event fires, Then the goal runner (v2, spec 009) re-evaluates
  milestone goals using `diet.stageOrder`; in v1 no handler is registered and the emit is a no-op.

### S9 — As the patient, I want a merged backup not to corrupt my history
- [ ] AC29: Given an import in merge mode (spec 007) that results in live entries violating AC23, When `import.completed`
  triggers reconcile, Then `repairHistory` sorts live entries by `startedAt` (tie → newer `updatedAt` last), soft-deletes
  any entry sharing a `startedAt` with a later-sorted one, sets each remaining non-last entry's `endedAt` to the next
  `startedAt`, clears `endedAt` on the last, recomputes `direction`s, and writes change rows; it never changes
  `stageCode` or `notes`.

## Reference content (verbatim from grill D1 — `domain/reference/diet-stages.ts` + `features/diet-stages/strings.ts`)
Codes and order are persistent contracts (ADR-0013). Names and key foods below are D1 text; short names are UX §3.5.

| Order | `code` | Name (D1) | Short name (UX) | Key foods / description (D1, verbatim) |
|---|---|---|---|---|
| 1 | `npo` | NPO (Nothing by Mouth) | NPO | no food, liquid, or oral meds; GI rest; IV hydration. |
| 2 | `clear_liquid` | Clear Liquid | Clear liquid | water, clear broths, plain gelatin, pulp-free juice (apple, white grape), ice pops, herbal tea, electrolyte solutions. |
| 3 | `full_liquid` | Full Liquid | Full liquid | clear liquids + milk, yogurt drinks, smooth strained soups, refined hot cereals, ice cream, pudding, milkshakes, oral supplements (Ensure/Boost). |
| 4 | `pureed` | Pureed | Pureed | blended cooked meats, smooth mashed potatoes, pureed veg/fruit, smooth yogurt, strained legumes. |
| 5 | `soft` | Mechanical Soft / Soft Foods | Soft foods | ground/chopped meats with gravy, soft fish, scrambled eggs, well-cooked soft veg, canned fruit w/o skins/seeds, soft pasta, rice, bananas. |
| 6 | `low_residue` | Low-Residue / Low-Fiber (when applicable) | Low-residue | <10–15 g fiber/day; refined breads/pasta, white rice, tender meats, peeled seedless cooked veg, well-cooked fruit w/o skins. Common after lower GI/colorectal surgery. |
| 7 | `regular` | Regular / Advanced | Regular | balanced standard diet. |

**Post-surgical tips (D1, verbatim):** "5–6 small meals/day; protein at every stage; fluids between meals rather than
during." Rendered as three bullets: "5–6 small meals/day" · "Protein at every stage" · "Fluids between meals rather than
during".

Per DATA_MODEL §2 each stage has `nameKey`, `descriptionKey`, `keyFoodsKey`, `purposeKey`. D1 supplies one line per stage
(above), which populates `keyFoodsKey` (unchanged, AC3). Every stage's `descriptionKey` and `purposeKey` text is the
user's own full answer, verbatim from `docs/discovery/diet-stages-reference.md` ("Description:" / "Purpose:" bullets;
user approval 2026-10-25, resolves OQ-003-4); the content test compares them with that file character-for-character.
The UX example "Soft, moist, easy-to-chew foods." is **not** shipped. No other content is invented.

```ts
// domain/reference/diet-stages.ts (illustrative)
export const STAGE_CODES = ['npo','clear_liquid','full_liquid','pureed','soft','low_residue','regular'] as const;
export type StageCode = typeof STAGE_CODES[number];
export interface DietStage { code: StageCode; order: 1|2|3|4|5|6|7; nameKey: string; shortKey: string;
  keyFoodsKey: string; descriptionKey: string; purposeKey: string; }
export const DIET_STAGES: readonly DietStage[];            // ordered by `order`
export const stageOrder = (c: StageCode): number => /* 1–7 */;
export const POST_SURGICAL_TIP_KEYS = ['tip.smallMeals','tip.protein','tip.fluidsBetween'] as const;
```

## Data
### DietStageEntry (DATA_MODEL §3.3) — table `dietStageEntries`
| Field | Type | Req | Validation / notes |
|---|---|---|---|
| `stageCode` | `StageCode` | ✔ | immutable after creation in v1 UI (OQ-003-2) |
| `startedAt` | `Instant` | ✔ | ≤ now; date→instant rule below; indexed |
| `endedAt` | `Instant` | – | > `startedAt`; absent = open/current; maintained by the service (= successor's `startedAt`) |
| `direction` | `start|advance|regress|change` | ✔ | always derived (v1 has no override UI — OQ-003-3) |
| `notes` | string ≤ 2,000 | – | trimmed |
| common fields | DATA_MODEL §1.2 | ✔ | `tz` = zone at creation / at edit of `startedAt` |

Indexes (existing v1): `startedAt`, `updatedAt`. No new index.

### Effects on other entities
| Entity | Effect | Stored? |
|---|---|---|
| `Meal` (004) | stage at `eatenAt` via `stageAt` for display, evidence and breakdowns | **Not stored** (derived; DATA_MODEL §3.5 has no stage field — OQ-003-5) |
| `Alert` (004/011) | `stageCode` = stage used for the check at save time | Stored snapshot (DATA_MODEL §3.12) |
| `Food.earliestStage` (004) | compared by `stageOrder` | — |
| `Goal` milestone (009) | metric `diet.stageOrder` (point) = order of stage open at time t | — |
| Reports (010) | stage bands/markers from history | — |

### Export/migration impact
- No Dexie bump, no new fields; `exportVersion` 1 already includes `dietStageEntries` (with tombstones).
- CSV (spec 007): `diet_stage_entries.csv` columns `id, stage_code, stage_name, started_at, started_local_date, ended_at,
  ended_local_date, direction, notes` (deleted rows excluded).
- Stage codes are a persistent contract: renaming/removing a code requires a migration + import upgrade step.
- Fixtures: `src/test/fixtures/export/v1-stage-history.json` (incl. a regress, a same-stage repeat, a tombstone).

## Behavior & rules
- **Date → instant** (`domain/diet/start-instant.ts`): `startInstantFor(date: LocalDate, now: Date, tz: IanaTz)`:
  `date === today(now,tz)` → `now`; `date < today` → first instant of `date` in `tz` (via `@date-fns/tz`; if 00:00 doesn't
  exist due to DST, the first existing instant); `date > today` → invalid. Edit exception: if the edited date equals the
  entry's current start local date, keep the existing instant (AC19).
- **Direction** (`domain/diet/direction.ts`): `deriveDirection(prev?: StageCode, next: StageCode)` → no prev `start`;
  `order(next) > order(prev)` `advance`; `<` `regress`; `=` `change`. Recomputed for the affected entry and its
  successor after every mutation.
- **Change rules**: target ≠ open stage; `newStart > open.startedAt`; `newStart ≤ now`. If no open entry exists (no
  history), change behaves as `setInitialStage`.
- **Contiguity** is maintained by construction (closing the open entry at the new start; edits move the predecessor's
  `endedAt`; deletes extend the predecessor). Gaps are never created; the only "no stage" time is before the first entry.
- **Delete rules**: soft delete; the only live entry can't be deleted (keeps "exactly one open once set").
- **Undo**: snackbar Undo reverts the whole mutation (all touched rows) using captured previous versions; implemented as a
  new write (change rows `put`/`restore`), not a hard rollback.
- **`stageAt(entries, t)`** (`domain/diet/stage-at.ts`): binary search over live entries sorted by `startedAt`; returns the
  entry with `startedAt ≤ t < (endedAt ?? +∞)`; instants compared as UTC ms (DST-safe).
- **`stageOnDate(entries, date, tz, now)`**: `stageAt(min(endOfLocalDay(date,tz), now))` — used by Journal day rows.
- **Durations** shown as `calendarDaysBetween(localDateOf(startedAt, clock.tz()), localDateOf(endedAt ?? now, clock.tz()))`
  ("0 d" allowed for same-day periods; displayed "today" for the open entry started today).
- **Repair** (AC29) runs from reconcile after `import.completed` and on `app.started` (user decision 2026-10-25,
  review 003 SF-1: durable if the post-import run was missed); idempotent — no writes when the history is valid.
  Normal services never produce violations.
- **Edge cases**: same-day multiple changes (allowed; each needs a strictly later instant — "today" uses `now`, so two
  changes in a day are ordered by time); backdated change to a date that already has a later meal → the meal's derived
  stage changes, its stored alerts don't (AC26–27); timezone travel → instants unaffected, display in current zone;
  offline — no difference; soft-deleted entries ignored by `stageAt`.

## UX notes
- Screens/copy: UX §6.10 (`/progress/stage`, `/progress/stage/change`, confirm sheet), §6.1 `/setup/stage`,
  `StageBadge` §3.5, Journal §6.8, F2 tap counts. Stage guide `/more/stages` (UX §4.2) uses the same content component as
  "About this stage".
- Neutral treatment for every direction (UX §2 principle 3, §9 "Moved to Pureed."). No colour coding per stage; glyphs ①–⑦.
- Entry edit screen (`/progress/stage/entry/:entryId`) is a delta: UX names it but has no wireframe; layout = title
  "Edit stage period", read-only stage row, Start date field, Note field, sticky Save, Delete text button.
- Resolves UX Q-UX-9 (neighbor adjustment) as specified in AC19–AC21.
- Accessibility: picker rows are a `radiogroup`, 56 px rows; "About" disclosures are buttons with `aria-expanded`;
  snackbar `role="status"`.

## Safety & privacy
- The app records stages set by the care team; it never proposes or automates a change (D1; health-data-privacy
  "Diet stages are set by the user as advanced by their physician").
- Reference content is labeled general guidance; no additional nutritional claims (privacy rule "never invent
  nutritional facts"); description/purpose text is the user-approved reference text only (OQ-003-4).
- The current `stageCode` is one of the four allowlisted fields sent to the AI in v3 (spec 011); stage history and dates
  are never sent.
- Events carry `entryId` and `stageCode` only; `dietStage.cleared` carries nothing (user decision 2026-10-25).

## Technical Design
- **Domain** (pure, ARCH §4 `domain/diet/`, `domain/reference/`): `diet-stages.ts` (reference), `stage-at.ts`
  (`stageAt`, `stageOnDate`), `history-invariants.ts` (`checkHistoryInvariants`, `repairHistory` → planned writes),
  `direction.ts`, `start-instant.ts`, `history-ops.ts` (pure planners returning the full set of row changes for
  `planInitial`, `planChange`, `planEdit`, `planDelete`, `planUndo`, each validated by `checkHistoryInvariants` on the
  resulting set); `domain/schemas/diet-stage-entry.ts` (`DietStageEntrySchema`, refinement `endedAt > startedAt`).
- **Repository**: `DietStageEntriesRepository extends Repository<DietStageEntry>` with `listLive(): Promise<DietStageEntry[]>`
  (by `startedAt`, live only) and `getOpen()`; history is small (< 100 rows), so ops load all live entries.
- **Application** (`application/services/diet-stage-service.ts`):
  ```ts
  interface DietStageService {
    setInitialStage(code: StageCode, date: LocalDate, notes?: string): Promise<DietStageEntry>;
    changeStage(code: StageCode, date: LocalDate, notes?: string): Promise<{ entry: DietStageEntry; undo(): Promise<void> }>;
    editEntry(id: string, patch: { date?: LocalDate; notes?: string | null }): Promise<void>;
    deleteEntry(id: string): Promise<{ undo(): Promise<void> }>;
    repairAfterImport(): Promise<number>;   // returns rows changed; registered as a reconcile job on import.completed and app.started
  }
  ```
  Each method: load live entries → pure planner → `uow.run(['dietStageEntries','changes'], …)` writing every planned row
  through the base repository → emit `dietStage.changed { entryId: openEntry.id, stageCode: openEntry.stageCode }` after
  commit (ADR-0010), or `dietStage.cleared` (no payload) when the mutation left no live entry — only an Undo of a first
  stage can (user decision 2026-10-25, review 003 SF-2).
- **Module**: `diet` `ModuleDefinition` (required) contributes routes `/progress/stage`, `/progress/stage/change`,
  `/progress/stage/entry/:entryId`, `/more/stages`, the Progress segment "Stage" (order 1), the More row "Diet stage guide",
  the Today header badge slot, and a reconcile job `diet.repairHistory` (triggers `import.completed` and `app.started`, user decision 2026-10-25).
- **Reads**: `useStageHistory()` = `useLiveQuery(() => repos.dietStages.listLive())`; `useCurrentStage()` derives the open
  entry; other features import `stageAt` from `domain/diet` (not from this feature).
- **Consumers**: `MealService.logMeal` (004) calls `stageAt(entries, eatenAt)` before `RulesStageNoteProvider` (ARCH §6.1,
  §10); `GoalRunner` (009) handles `dietStage.changed`; report builder (010) reads history for markers.
- **Feature UI** (`features/diet-stages/`): `StageBadge` wiring, `StageScreen`, `StagePicker` (shared by setup and change),
  `ChangeStageSheet`, `StageEntryEdit`, `StageGuide`, `StageAbout`, `strings.ts` (all D1 text); `index.ts` exports
  `StagePicker`, `StageBadgeContainer` and routes for 002/registry use.

## Test plan
| AC | Level | Test |
|---|---|---|
| AC1, AC2 | RTL | `StageGuide.test.tsx`, `StagePicker.test.tsx` (About disclosure, `aria-expanded`) |
| AC3 | Unit (snapshot) | `diet-stages.content.test.ts` — strings vs D1 fixture copied from grill notes |
| AC4, AC5 | Service + RTL | `diet-stage-service.test.ts` `setInitialStage` (direction `start`, event after commit, FixedClock); `StageScreen.empty.test.tsx`, `StageBadge.test.tsx` |
| AC6, AC7 | RTL | `StageBadge.test.tsx`, `StageScreen.test.tsx` ("Since Oct 18 · 6 days" with FixedClock 2026-10-24) |
| AC8–AC11 | Service + RTL + E2E | `diet-stage-service.test.ts` `changeStage` (one tx: 2 entity rows + 2 change rows; direction table for all 7×7 pairs in `direction.test.ts`; undo restores); `ChangeStageSheet.test.tsx` (current not selectable, identical copy up/down, no "regress" text); `e2e/stage-change.spec.ts` (4 taps, snackbar Undo) |
| AC12–AC14 | Domain + RTL | `start-instant.test.ts` (today → now; past → 00:00 in `America/Chicago`; DST-gap day in `America/Sao_Paulo` historical rule or synthetic tz fixture; future rejected); `ChangeStageSheet.test.tsx` (before-current message + Edit history link; picker max) |
| AC15–AC17 | RTL | `StageHistory.test.tsx` (order, durations, same-stage repeat rows); `features/journal` stage-row test using `stageOnDate` (owned here as a domain test `stage-on-date.test.ts`) |
| AC18–AC22 | Domain + service + RTL | `history-ops.test.ts` (`planEdit`, `planDelete` incl. first/open/middle, only-entry refusal); `StageEntryEdit.test.tsx` (validation copy, Delete hidden for sole entry, undo) |
| AC23 | Domain (property) | `history-invariants.test.ts` — seeded random sequences of set/change/edit/delete/undo (fast generator, 1,000 runs) always satisfy invariants; invalid plans rejected with no writes (service test with forced invalid input) |
| AC24 | Domain | `stage-at.test.ts` (boundaries, before first entry, deleted entries ignored, DST night) |
| AC25–AC27 | Service (with 004) | `meal-service.stage.test.ts` (backdated meal uses historical stage; alert `stageCode` snapshot) — co-owned with spec 004; `diet-stage-service.test.ts` asserts no alert writes on mutations |
| AC28 | Service | `diet-stage-service.test.ts` emits `dietStage.changed`; v2 `goal-runner.test.ts` handles it (spec 009) |
| AC29 | Domain + service | `history-invariants.test.ts` `repairHistory` (two open entries, duplicate `startedAt`, overlapping ranges); `reconcile.diet.test.ts` triggered by `import.completed` |
| 000 G-AC5/G-AC7 | Integration | change rows per mutation; undo paths |

## Open questions
| # | Question | Owner | Resolution |
|---|---|---|---|
| OQ-003-1 | DATA_MODEL §5 inv. 4 "exactly one open entry once onboarding completes" conflicts with skippable setup step 3 and UX "No diet stage set yet". | Architect | **Architect ruling:** accepted; DATA_MODEL §3.3 / §5 inv. 4 updated. |
| OQ-003-2 | Can the user change an entry's `stageCode` (wrong stage picked)? UX edit screen lists only start date and note. | UX / user | v1: no — delete + change instead; revisit after use |
| OQ-003-3 | DATA_MODEL says `direction` "user may override to `change`"; UX says direction is derived silently and never shown. | Architect | **Architect ruling:** accepted — always derived, override dropped. |
| OQ-003-4 | D1 provides one line per stage; `descriptionKey`/`purposeKey` text for most stages (and UX's sample "Soft, moist, easy-to-chew foods.") is unreviewed. | User + care team | **Resolved (user approval 2026-10-25):** description and purpose for all 7 stages = verbatim `docs/discovery/diet-stages-reference.md`; key foods stay D1; UX sample not shipped |
| OQ-003-5 | The brief asked for the stage to be "stamped on meals"; DATA_MODEL §3.5 has no stage field and UX §10 leaves "derived or snapshot" to the architect. | Architect | **Architect ruling:** accepted — derived via `stageAt`; Alerts snapshot `stageCode` (ARCH §12, ADR-0007). |
| OQ-003-6 | Past-date stage starts use local 00:00, so meals earlier that day count toward the new stage. Offer an optional start time? | User | v1: date only (00:00); add a time field later if the user wants it |
| OQ-003-7 | Merge-import repair soft-deletes entries that share a `startedAt` with a newer entry — acceptable? | User / spec 007 | Proposed; tombstones remain in export so nothing is lost |
| OQ-003-8 | Should a change to `npo` or `clear_liquid` show any extra prompt? | User | No (D1: app records only); listed for confirmation |
