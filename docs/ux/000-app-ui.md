# 000 — HealthTracker App UI (master UX document, v1–v3)
Status: Draft · Owner: `agent-ux-designer` · Updated: 2026-11-03 (spec 004–006 deltas applied)
Sources: `CLAUDE.md`, `.claude/rules/*` (esp. `ux-accessibility.md`, `health-data-privacy.md`, `data-model.md`),
`docs/discovery/grill-notes.md` (D1–D16, binding), `docs/ROADMAP.md` (specs 001–011).

This is the umbrella UI definition for the whole app. Per-feature UX docs (`docs/ux/002-…` to `011-…`) should
**reference sections here** and only add detail or deltas; they must not change navigation, tokens, or core
components without updating this doc.

Contents
1. Goals & the person we design for
2. Design principles
3. Design system (tokens, type, spacing, touch, components)
4. Information architecture (navigation, routes, release map)
5. Key flows with tap counts
6. Screens — wireframes, copy, defaults, states
7. Global states (empty, error, offline, drafts, undo, storage)
8. Accessibility specifics
9. UX copy guidelines
10. Capture → report alignment
11. Decisions the spec-writer / architect must honor (and rule conflicts)
12. Open questions

---

## 1. Goals & the person we design for

**Who:** one person, recently home after lower-abdominal cancer surgery. Often tired, sore, lying down or
reclined, phone in one hand (usually the thumb only), logging 6–12 times a day. Some days they feel well and want
detail; most days they want to log in seconds and put the phone down. They may be anxious about symptoms.

**Jobs & moments**

| Moment | Job | Primary screen |
|---|---|---|
| Right after eating/drinking (often in bed) | Record what and how much, in ≤ 30 s | Log meal / Log drink |
| 20 min – 6 h after eating, mid-symptom | Note a symptom and which meal it might follow | Log symptom |
| Bedtime or morning | Daily check-in (how I feel, sleep, bowel/ostomy, weight, temp) | Check-in |
| After a follow-up appointment | Record the diet stage the doctor set | Change stage |
| Deciding whether to try a food again | See my own history with that food; set its status | Food detail |
| Before an appointment | Export data / look at trends (v3) | Data, Reports |
| After a walk or PT (v2) | Record activity | Log exercise |
| Weekly (v2) | See goals, confirm ones the app thinks are met | Goals |

**UX goals (measurable)**
- G1 Repeat-a-food meal log: ≤ 3 taps, ≤ 10 s. Any meal with known foods: ≤ 30 s (non-negotiable).
- G2 Symptom log linked to a recent meal: ≤ 5 taps.
- G3 Minimal daily check-in (5 scales): ≤ 7 taps.
- G4 Every primary action reachable in the bottom 40% of the screen.
- G5 v2/v3 add features without moving any v1 tab or route.
- G6 Zero data loss: drafts autosave; deletes are undoable.

---

## 2. Design principles

1. **Seconds, not minutes.** Default everything (time = now, meal type by time of day, last-used prep/qty/unit
   per food). Recents first, typing last.
2. **Thumb zone.** Primary actions are bottom-anchored (sticky Save bar, bottom nav, center Add button, sheets
   that rise from the bottom). Top of screen is for reading, not doing.
3. **Calm by default.** Warm neutral palette; no red for any health value; no streak-breaking drama; no
   exclamation marks in health contexts. Advancing or moving back a diet stage get the same neutral treatment.
4. **Observations, not verdicts.** The app shows what *was logged*, with sample sizes. The user decides what it
   means (tolerance status, goal confirmation, stage). The app never decides, advises, or diagnoses.
5. **Nothing blocks saving.** Stage notes and red-flag prompts appear *after* or *beside* the entry; Save always
   works.
6. **Forgiving.** Everything is editable later. Autosaved drafts. Undo for deletes. Backdating everywhere.
7. **Progressive detail.** The quick path is short; optional detail (brand, protein, fiber, duration, notes)
   lives behind a single "More details" disclosure that remembers its open/closed state per user.
8. **Stable skeleton.** Five-slot bottom nav fixed from v1; later releases fill existing hubs (Today cards,
   Progress segments, Add-sheet items, More rows).
9. **Private by construction.** No health content in URLs, titles, or notifications (there are none — D15).

---

## 3. Design system

### 3.1 Color tokens

Calm palette: neutral white and gray surfaces, a green primary, soft blue for stage notes, and a soft plum "care"
style for red-flag prompts, deliberately not red, orange, or flashing. Red is used **only** for destructive buttons
(delete), never for health metrics, goals, or symptoms.

All text/background pairs below target WCAG 2.2 AA (≥ 4.5:1 normal text, ≥ 3:1 large text and UI component
boundaries). Values are starting points; the developer must verify with a contrast checker and adjust lightness
only (not hue) if any pair fails.

| Token | Use | Light | Dark |
|---|---|---|---|
| `--bg` | App background | `#F5F5F5` | `#0A0A0A` |
| `--surface` | Cards, sheets | `#FFFFFF` | `#171717` |
| `--surface-2` | Inset areas, chips (unselected), nav | `#F5F5F5` | `#262626` |
| `--text` | Primary text | `#0A0A0A` | `#FAFAFA` |
| `--text-muted` | Secondary text, meta | `#636363` | `#A1A1A1` |
| `--border` | Dividers (decorative) | `#E5E5E5` | `#2E2E2E` |
| `--border-strong` | Input/chip outlines (≥ 3:1) | `#808080` | `#808080` |
| `--primary` | Buttons, selected states, links | `#007A55` | `#00BC7D` |
| `--on-primary` | Text on primary | `#ECFDF5` | `#002C22` |
| `--primary-soft` | Selected chip bg, today highlight | `#D0FAE5` | `#004F3B` |
| `--info-bg` | Stage-check note bg | `#EAF1F8` | `#1A2633` |
| `--info-fg` | Stage-check note text/icon | `#234E73` | `#B9D3EE` |
| `--info-border` | Stage-check note left rule | `#7FA3C6` | `#5D86AE` |
| `--care-bg` | Red-flag prompt bg | `#F3EDF7` | `#251D2E` |
| `--care-fg` | Red-flag prompt text/icon | `#4B2C63` | `#D9C6EA` |
| `--care-border` | Red-flag prompt left rule / outline | `#7A5A92` | `#9C7FB6` |
| `--met` | Goal met / confirmed (paired with ✓ icon) | `#007A55` | `#00BC7D` |
| `--neutral-status` | Paused / ended goals, "Not tried" | `#636363` | `#A1A1A1` |
| `--danger` | **Destructive actions only** | `#C10007` | `#FF6467` |
| `--on-danger` | Text on danger | `#FFFFFF` | `#0A0A0A` |
| `--focus` | Focus ring (3 px, 2 px offset) | `#007A55` | `#00BC7D` |
| `--scrim` | Behind sheets | `rgba(0,0,0,.45)` | `rgba(0,0,0,.6)` |

**Tolerance status styling** (user-set; never color-only, always icon + word):

| Status | Icon | Style |
|---|---|---|
| Tolerated | ✓ check-circle | `--primary` outline chip |
| Caution | ◐ half-circle | `--info-fg` outline chip |
| Avoid for now | ⊘ slashed circle | `--care-fg` outline chip (label "Avoid for now" — softer than "Avoid"; stored value `avoid`) |
| Not tried yet | ○ empty circle | `--neutral-status` dashed outline chip |

**Diet stage styling:** stages are *not* color-coded good/bad. Each stage badge uses `--surface-2` with a
numbered glyph ①–⑦ and the short name. In charts (v3) stage periods are alternating subtle bands
(`--surface-2` / transparent) with labeled vertical markers at changes.

**Chart palette (v3):** single-hue series in `--primary`; second series `--info-fg` with a dashed stroke. Never
red/green. Load the `dataviz` skill when implementing charts.

Theme: follows system `prefers-color-scheme`; override in Settings (System / Light / Dark).

### 3.2 Typography

System font stack (no web-font download — privacy rule): `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`.
All sizes in `rem` so system font scaling applies; layouts must reflow to 200% text.

| Token | Size / line-height | Weight | Use |
|---|---|---|---|
| `display` | 28 / 34 | 600 | Screen titles on hub screens ("Today") |
| `title` | 22 / 28 | 600 | Sheet and form titles |
| `heading` | 18 / 24 | 600 | Section headings, card titles |
| `body` | 16 / 24 | 400 | All body text, inputs (16 px also prevents iOS zoom-on-focus) |
| `label` | 16 / 20 | 600 | Field labels, button text |
| `meta` | 16 / 20 | 400, `--text-muted` | Timestamps, secondary info |
| `small` | 14 / 18 | 500 | **Only** chart axis ticks and count badges; never sole carrier of meaning |
| `numeral-lg` | 32 / 36 | 600, tabular | Selected scale value readout, totals |

Minimum readable text is 16 px (rule). Use tabular numerals for quantities and times.

### 3.3 Spacing, shape, elevation, motion

- Spacing scale (4-pt): `4, 8, 12, 16, 24, 32, 48`. Screen side gutter **16**. Card padding 16. Between
  stacked fields 16; between sections 24.
- Page content starts at 16 px and card content at 32 px. Options in one group have equal widths.
- Radius: 19 px for cards, buttons, and sheets (top corners), 16 px for inputs and chips, 14 px for notes, and pill for
  badges.
- Elevation: cards have a soft shadow in light mode and a thin edge in dark mode.
- Motion: 150–200 ms opacity/translate for sheets and snackbars. With `prefers-reduced-motion: reduce` → no
  translate, instant opacity. No auto-playing animation, no confetti (also for goal met).
- Layout widths: designed at 390 px; must work at **360 px** minimum; at ≥ 600 px center content at max 560 px.

### 3.4 Touch targets

- Minimum interactive size **48 × 48 px** (exceeds the 44 px rule for tired, shaky hands); ≥ 8 px between
  adjacent targets.
- Primary buttons: full width, 56 px tall. Bottom nav items: 64 px tall. Center Add button: 64 px circle.
- Chips: min 48 px tall, horizontal padding 16.
- Swipe gestures are never the only way to do anything (swipe-to-delete always has a menu equivalent).

### 3.5 Core components

Shared presentational components live in `src/ui/`. Names below are suggested component names.
Components use Tailwind classes copied from shadcn preset `bMBtakqna`. Keep the app's own focus, keyboard, and size
rules when adding a new piece. Icons come from Hugeicons' free set.

#### `AppHeader` (`ScreenHeading`, spec 015)
Sticky, at least 64 px. Title, then the light/dark button and the avatar. Sub-screens start with Back. Full-screen forms
show Cancel or Back and a centered title only. The title shows no focus ring, because it isn't a control.

#### `ProfileMenu` (`HeaderTools`, spec 015)
A sheet from the avatar: Your profile, Preferences, Care team, Your data. The avatar is a person icon; no name or photo is
stored. The light/dark button switches to the opposite of what is showing and saves it as the Theme setting.

#### `ScalePicker` (0–10)
Used for: severity, overall, energy, pain, mood, appetite, pain-during-exercise.

```
 Pain                                  6
 0 = No pain           10 = Worst imaginable
 +-----+-----+-----+-----+-----+-----+
 |  0  |  1  |  2  |  3  |  4  |  5  |
 +-----+-----+-----+-----+-----+-----+
 |  6✓ |  7  |  8  |  9  | 10  |Clear|
 +-----+-----+-----+-----+-----+-----+
 6 · Moderate–severe
```
- Two rows (0–5, 6–10 + Clear) so each cell is ≈ 56 × 52 px at 390 px (an 11-wide row would be 32 px — too small).
  At ≥ 150% text size, reflows to 4 per row.
- Anchor labels above (per scale, from spec; defaults below) and a word readout below the grid for the chosen value.
- Selected cell: `--primary` fill, `--on-primary` text, **✓ glyph**, bold — not color alone.
- No color gradient by value (a 9 is not red). Same neutral styling for "higher is better" and "higher is worse".
- Unset by default (never pre-filled, to avoid anchoring). "Clear" returns to unset.
- Semantics: `role="radiogroup"` with label; each cell `role="radio"` named e.g. "6, moderate to severe".
  Arrow keys move selection.
- Default anchor words: 0 None · 1–3 Mild · 4–6 Moderate · 7–8 Severe · 9–10 Very severe (symptom/pain);
  for positive scales (overall, energy, mood, appetite): 0 Very low · 1–3 Low · 4–6 OK · 7–8 Good · 9–10 Very good.

#### `IntensityPicker` (1–5)
Single row of five 64 × 52 cells, labels under: 1 Very easy · 2 Easy · 3 Moderate · 4 Hard · 5 Very hard.

#### `QuantityInput` + `UnitPicker`
```
 Amount
 +----+  +--------+  +----+
 | -  |  |   1    |  | +  |      Quick: [ ¼ ][ ½ ][ 1 ][ 1½ ][ 2 ]
 +----+  +--------+  +----+
 Unit
 [ cup ✓ ][ tbsp ][ oz ][ piece ][ More ▾ ]
```
- Stepper steps by ¼ for cup/serving/piece, 1 for bites/sips/tbsp/tsp/oz/fl oz, 10 for g/ml (editable).
  Center field opens numeric keypad (`inputmode="decimal"`), accepts "1/2", "1.5".
- Unit chips: the four most-used units for this food (falls back to global most-used), plus "More" → sheet with all
  11 units in two groups: *Volume* cup, tbsp, tsp, fl oz, ml · *Weight* oz, g · *Count* piece, serving, bites, sips.
- Default: last quantity+unit used for this food; else food's `defaultUnit` with quantity 1.
- Units display with their full word for screen readers ("fluid ounces").

#### `FoodSearch` + `RecentChips`
```
 +--------------------------------------+
 | 🔍 Search or add a food              |
 +--------------------------------------+
 Recent
 [ Oatmeal ][ Chicken broth ][ Applesauce ]
 [ Scrambled eggs ][ Ensure ][ + 4 more ]
 Favorites ★
 [ Vanilla pudding ][ White rice ]
```
- Before typing: **Repeat** row (see Log meal), then Recent (last 12 distinct foods, most-recent first), then
  Favorites (user-starred). Chips wrap; max 2 lines each with "+ N more" expanding.
- Tapping a chip adds the food *immediately* as an item with its last-used prep/qty/unit/brand/% eaten. One tap.
- Typing filters catalog + history (prefix and word match, diacritic-insensitive). Results list rows (56 px):
  food name, last used details in `meta`, tolerance icon. Last row always: "+ Add “<typed text>” as a new food".
- Long-press or ⋯ on a chip: Favorite/Unfavorite, View food, Hide from recents.
- Search text is never put in the URL or history state.

#### `PrepPicker`
Chips: **As is** · Raw · Boiled · Steamed · Baked · Fried · Grilled · Pureed · Other (spec 004 delta: "As is" first).
Single-select; default = last prep for this food, else the food's default, else **As is** (spec 004 Q-004-1, user
decision 2026-12-23). Preparation is still **required to save**: an older draft without one shows "—", and Save is
refused with "Choose how <food> was prepared" and focus on that item's chips. "Other" reveals a short text field ("Describe the preparation", ≤ 60 chars,
stored in `preparationOther`).

#### `PercentEatenPicker`
Chips: ¼ · ½ · ¾ · All · (none selected = not recorded). Shown inside the item row (see Log meal). Optional.

#### `StageBadge`
```
 [ ⑤ Soft foods ▸ ]          (compact, in Today header)
 [ ⑤ Soft foods · since Oct 18 (day 6) ]   (full, on Stage screen)
```
Pill, `--surface-2`, numbered glyph + short stage name. Tappable → `/progress/stage`. If no stage set:
`[ Set diet stage ▸ ]` with dashed outline. Short names: NPO · Clear liquid · Full liquid · Pureed · Soft foods ·
Low-residue · Regular.

#### `AlertCard` — two variants, deliberately different

*Stage note (informative)* — `--info-*` tokens, ⓘ icon, left rule 4 px:
```
 |ⓘ Not typical for the Full liquid stage.
 |  Raw apple is usually introduced at
 |  Soft foods. Saved as a note.     [ Details ]
```
*Care notice (red flag)* — compact, **non-modal, inline** (D17): `--care-*` tokens, ♡ "care" icon (heart with hand,
not a warning triangle), 4 px left rule **plus** 1 px outline, one short line per rule, a Dismiss ✕, never
auto-dismisses, never blocks anything:
```
 +--------------------------------------+
 |♡ Noted: bleeding. Consider        [✕]|
 |  mentioning it to your care team.    |
 |  Saved to Notes & prompts. Details ▸ |
 +--------------------------------------+
```
No call button, no `tel:` link (D10). Care-team contacts appear on the alert detail (`/alerts/:alertId`) as plain,
selectable text.

#### `EntryCard` (timeline / journal row)
```
 +--------------------------------------+
 | 🍽 Lunch · 12:40 PM              ⋯   |
 | Chicken broth 1 cup · Saltines 4 pc  |
 | ⓘ 1 note                             |
 +--------------------------------------+
```
Variants by type with icon + word (never icon only): 🍽 Meal (Breakfast/Lunch/Dinner/Snack), 💧 Drink,
〰 Symptom (shows "Bloating · 4/10 · after Lunch"), ☀ Check-in, 🚶 Exercise (v2), ⑤ Stage change.
Whole card is the tap target → detail. ⋯ menu: Edit, Log again (meals/drinks), Delete.
Icons are bundled SVG; emoji in this doc are placeholders.

#### `BottomNav` + center `AddButton`
```
 +--------+--------+--------+--------+--------+
 |  ⌂     |  ☰     |  ( + ) |  ↗     |  ⋯     |
 | Today  |Journal |  Add   |Progress|  More  |
 +--------+--------+--------+--------+--------+
```
Fixed, 64 px + safe-area inset. Labels always visible. Active tab: `--primary` icon + label + 3 px top indicator.
The center **Add** is a raised 64 px circle in `--primary`; it opens the Quick-add sheet (not a route change).
Hidden during first-run setup and inside full-screen forms (forms have their own sticky Save bar).

#### `QuickAddSheet`
```
 +--------------------------------------+
 |               ———                    |
 |  Add                                 |
 |  +----------------+----------------+ |
 |  | 🍽  Meal        | 💧  Drink      | |
 |  +----------------+----------------+ |
 |  | 〰  Symptom     | ☀  Check-in    | |
 |  +----------------+----------------+ |
 |  | 🚶  Exercise v2 |                | |
 |  +----------------+----------------+ |
 |  Repeat: [ Yesterday's breakfast ]   |
 |                                      |
 |              [ Close ]               |
 +--------------------------------------+
```
2-column grid of 88 px tiles in the thumb zone. v1: Meal, Drink, Symptom, Check-in. v2 adds Exercise in the 5th
slot. A "Repeat" chip row shows the single most likely repeat (same meal type as now, from yesterday; hidden if
none). Check-in tile shows "Done ✓" if today's check-in exists (still tappable to edit). Esc / scrim tap / swipe-down
closes. Focus moves to sheet title on open and returns to Add on close.

#### Other shared components
- `StickySaveBar`: bottom-anchored, full-width 56 px primary button ("Save meal"), optional secondary text button
  left ("Cancel"). Always enabled once minimum data exists; shows inline reason otherwise ("Add at least one food").
- `Snackbar`: bottom, above nav, ≥ 10 s, pauses while focused/hovered, `role="status"`; one action max
  ("Undo", "View").
- `SegmentedControl`: for Progress sub-sections and small option sets. Up to 4 options share one track in equal parts; more
  go in equal columns.
- `DateTimeField`: shows relative label ("Now", "Today 12:40 PM", "Yesterday 7:10 PM"); tap opens native
  date/time picker; one track "Now · 30 min · 1 h · Earlier…"
  (read out as "30 min ago" and "1 h ago").
- `YesNo`: two chips Yes / No; tapping the selected chip clears it (unanswered). No "Not sure" (D18).
- `Disclosure`: "More details ▾" — remembers state per form type.
- `EmptyState`: icon, one calm sentence, one primary action.
- `ListRow`: 56 px min, title + meta + chevron.

---

## 4. Information architecture

### 4.1 Navigation model

Five-slot bottom nav, **fixed from v1**:

| Slot | Tab | Purpose | v1 | v2 adds | v3 adds |
|---|---|---|---|---|---|
| 1 | **Today** | Today's status & timeline | Day counters, stage badge, meals/fluids tally, check-in card, unread alerts, timeline | Exercise in timeline; "Ready to confirm" goal cards; goal progress strip | — |
| 2 | **Journal** | Past entries by day, and adding to a past day | Meals, drinks, symptoms, check-ins, stage changes | Exercise | — |
| 3 | **Add** (center) | Quick-add sheet | Meal, Drink, Symptom, Check-in | Exercise | — |
| 4 | **Progress** | What I'm learning over time | Segments: **Stage · Foods** | **+ Goals** | **+ Reports** |
| 5 | **More** | Profile, care team, settings, data | Profile, care team, stage guide, units, symptoms, data, about | — | AI notes (key) |

Rationale: Progress is the growth hub. It starts with two segments in v1 and gains Goals (v2) and Reports (v3)
as additional segments — no tab is added, removed or renamed. Food tolerance (v1, user-set) and the food tolerance
report (v3) live side by side in Progress, which is where users will look for "what can I eat".

Alerts (stage notes + care prompts) have an inbox at `/alerts`, reached from the Today alerts card and from
More → Notes & prompts. No badge on tabs (calm; no nagging), except the Today card itself.

### 4.2 Route inventory

Routing rules (privacy): routes contain only static segments, opaque UUIDs, and ISO dates (`YYYY-MM-DD`). Never
food names, symptoms, values, or search text. `document.title` is generic ("HealthTracker — Log meal"), never
entry content.

| Route | Screen | Release | Spec |
|---|---|---|---|
| `/welcome` | Welcome + disclaimer (first run) | v1 | 002 |
| `/setup/surgery` | Setup 1: procedure, surgery & discharge dates | v1 | 002 |
| `/setup/ostomy` | Setup 2: ostomy | v1 | 002 |
| `/setup/stage` | Setup 3: current diet stage | v1 | 002/003 |
| `/setup/constraints` | Setup 4: allergies, intolerances, preferences | v1 | 002 |
| `/setup/care-team` | Setup 5: care team contacts | v1 | 002 |
| `/setup/done` | Setup complete + storage/backup note | v1 | 002 |
| `/today` | Today (default route after setup) | v1 (+v2 cards) | 001+ |
| *(sheet, no route)* | Quick-add sheet | v1 (+v2 tile) | 001 |
| `/log/meal/new` | Log meal (query `?type=drink` preselects Drink; `?repeat=<mealId>` prefills) | v1 | 004 |
| `/log/meal/:mealId` | Meal detail | v1 | 004 |
| `/log/meal/:mealId/edit` | Edit meal | v1 | 004 |
| `/log/reaction/new` | Log symptom (`?meal=<mealId>` preselects link) | v1 | 005 |
| `/log/reaction/:reactionId` | Symptom detail / edit | v1 | 005 |
| `/log/checkin/:date` | Daily check-in for local date | v1 | 006 |
| `/log/exercise/new` | Log exercise | v2 | 008 |
| `/log/exercise/:sessionId` | Exercise detail / edit | v2 | 008 |
| `/journal` | Journal (list of days) | v1 | 016 |
| `/journal/:date` | One day | v1 | 016 |
| `/alerts` | Notes & prompts inbox | v1 | 004/005 |
| `/alerts/:alertId` | Alert detail | v1 | 004/005 |
| `/progress` | → redirects to last-used segment (default `/progress/stage`) | v1 | — |
| `/progress/stage` | Current stage + history timeline | v1 | 003 |
| `/progress/stage/change` | Change stage (pick + confirm) | v1 | 003 |
| `/progress/stage/entry/:entryId` | Edit a stage history entry | v1 | 003 |
| `/progress/foods` | Foods list with tolerance status | v1 | 004 |
| `/progress/foods/:foodId` | Food detail (status + evidence) | v1 (+v3 breakdowns) | 004/010 |
| `/progress/foods/:foodId/edit` | Edit food (name, category, defaults, protein/fiber, typical stage) | v1 | 004 |
| `/progress/goals` | Goals list | v2 | 009 |
| `/progress/goals/new` | New goal (type → details → review) | v2 | 009 |
| `/progress/goals/:goalId` | Goal detail + progress + evidence | v2 | 009 |
| `/progress/goals/:goalId/confirm` | "Looks like you met this — confirm?" | v2 | 009 |
| `/progress/reports` | Reports index | v3 | 010 |
| `/progress/reports/tolerance` | Food tolerance table | v3 | 010 |
| `/progress/reports/trends` | Trends with stage markers | v3 | 010 |
| `/more` | More menu | v1 | — |
| `/more/profile` | Patient profile (edit) | v1 | 002 |
| `/more/care-team` | Care team (edit) | v1 | 002 |
| `/more/stages` | Diet stage guide (reference content D1) | v1 | 003 |
| `/more/symptoms` | Custom symptoms manager | v1 | 005 |
| `/more/preferences` | Units, theme, reaction linking window, day-count basis | v1 | 001/005 |
| `/more/data` | Export, import, delete all | v1 | 007 |
| `/more/ai` | AI stage notes: key entry, opt-ins, what's sent | v3 | 011 |
| `/more/about` | About, disclaimer, version, licenses | v1 | 001 |

If no profile exists on launch, any route redirects to `/welcome`. If setup was started, resume at the first
incomplete step.

---

## 5. Key flows with tap counts

Tap counts exclude typing keystrokes and count from the app's home screen (`/today`) unless stated. "Save" is
always one tap on the sticky bar.

### F1 — First-run profile setup (v1, spec 002/003)
```
/welcome --Get started--> /setup/surgery --Next/Skip--> /setup/ostomy --Next/Skip--> /setup/stage
  --Next/Skip--> /setup/constraints --Next/Skip--> /setup/care-team --Finish/Skip--> /setup/done --Go to Today--> /today
```
- Every step is skippable ("Skip for now"); progress dots "Step 2 of 5"; Back always available; each step saves
  on Next (resume-safe).
- Minimum path (skip all): **7 taps**.
- Typical path (LAR, two dates, no ostomy, Soft foods, lactose intolerance, one contact): ~**18 taps** + typing
  name/phone.
- Skipped items surface later as gentle cards on Today ("Add your surgery date to see day counts — Add") that
  can be dismissed permanently.

### F2 — Set / change diet stage (v1, spec 003)
Path: Today stage badge (1) → Stage screen → **Change stage** (2) → tap stage in list (3) → confirm sheet
(date = today, note optional) → **Save** (4). **4 taps.** Alternate: Progress tab (1) → Stage segment (default) →
Change (2) → pick (3) → Save (4).
- Any stage can be chosen in any direction. Direction (`advance|regress|change|start`) is derived silently and
  never shown with judgmental words; UI says "Moved to Pureed".
- Backdating: tap date in confirm sheet → native date picker (+1–2 taps).
- History edit: Stage screen → tap a history entry (2) → adjust start date / note → Save (4).
- Result: snackbar "Diet stage set to Pureed from today." with Undo.

### F3 — Log a meal (v1, spec 004) — target ≤ 30 s
Entry points: Add (1) → **Meal** (2) → `/log/meal/new` with time = now, meal type by time of day:
05:00–10:29 Breakfast · 10:30–14:29 Lunch · 14:30–16:59 Snack · 17:00–20:59 Dinner · 21:00–04:59 Snack.

| Scenario | Path | Taps | Est. time |
|---|---|---|---|
| Single recent food, defaults OK | Add → Meal → tap recent chip → Save | **4** | ~8 s |
| Repeat yesterday's same-type meal | Add → Repeat chip (in sheet) → Save | **3** | ~6 s |
| "Log again" from a Today/Journal card | ⋯ → Log again → Save | **3** | ~6 s |
| Three recent foods | Add → Meal → chip ×3 → Save | **6** | ~15 s |
| Recent food, change amount & % eaten | Add → Meal → chip → expand item → qty ½ → ¾ eaten → Save | **7** | ~15 s |
| New food | Add → Meal → type name → "+ Add …" → prep chip → qty quick-chip → unit chip → Save | **7** + typing | ~25 s |
| Drink | Add → Drink → recent chip (e.g. Water 8 fl oz) → Save | **4** | ~8 s |

- Multiple items: each added item appears as a collapsed row; tap row to expand its fields.
- Optional per item under "More details": brand, protein g, fiber g, counts-toward-fluids toggle, item note.
- Meal-level optional: notes; meal type and time are editable in the header.
- Stage-check note (F4) appears inline as soon as an item is added; Save remains enabled.
- After save: return to the screen you came from (usually Today); snackbar "Lunch saved." + "1 note" action if any
  stage note was created; new entry card highlighted for 2 s (no animation under reduced motion).

### F4 — Stage-check note (v1 rules; v3 AI-refined, specs 004/011)
1. Item added → rules engine checks food `earliestStage` vs current stage (and, per Q5, constraints).
2. If not typical → inline info `AlertCard` under that item: "Not typical for the Full liquid stage." + one
   sentence of context from reference data ("Raw apple is usually introduced at Soft foods.").
3. Nothing to tap. Save proceeds. **On save** each note is stored as an `Alert` (`kind=stage_note`,
   `source=rules`, linked to the meal item). Removing the item before save discards the note (no Alert).
4. Notes appear: in the meal detail, as "ⓘ 1 note" on the entry card, in `/alerts` (unread), and on Today's alerts
   card until read. Opening the meal detail or alert marks it read.
5. **v3 (AI on, key present, online):** refinement starts **after save** (ADR-0005, spec 011). In the meal detail and
   alert views, a saved rule note may show "Refining note…" (static ellipsis under reduced motion). When the response
   arrives, the saved Alert updates and the card shows the refined text with label "Refined with AI · Show basic
   note". On error/offline/timeout (8 s): "Couldn't refine — basic note kept." in `meta` style; no retry nag.
   Refinement never delays or blocks save.
6. A care-team prompt is never produced by AI.

### F5 — Log a reaction / symptom (v1, spec 005)
Path: Add (1) → **Symptom** (2) → `/log/reaction/new`:
- **When:** default "Now" (chips: Now · 30 min ago · 1 h ago · Earlier…).
- **After which meal?** (required, D18): cards for meals/drinks eaten in the linking window (default last 6 h before
  `observedAt`), newest first, multi-select, each showing time + "x h y min before" + item names; **Earlier meal…**
  opens a picker of any older meal (by day, date jump, "+ Log that meal"); or the chip **Not food-related**
  (`notFoodRelated=true`, `mealIds=[]`). There is **no "Not sure"** — "not sure" is not data. If exactly one meal in
  window it is *not* pre-selected (user decides). Save stays disabled until a meal or Not food-related is chosen.
- **What:** symptom chips in four groups (Upper GI, Lower GI, Pain & surgical site, Whole body) + custom; multi-select.
- **How strong:** `ScalePicker` 0–10.
- **Started:** onset auto-computed from the (most recent) linked meal ("About 1 h 40 min after Lunch", editable);
  hidden for Not food-related.
- Optional under More details: duration (Still going · <30 min · 30–60 min · 1–3 h · 3 h+ · custom), pain location
  (shown automatically if a pain symptom is chosen), vomiting count (shown if Vomiting chosen), notes.

| Scenario | Taps |
|---|---|
| Symptom now, linked to one recent meal, severity | Add → Symptom → meal card → symptom chip → severity → Save = **6** |
| From a meal card ("Log symptom after this") | ⋯ → Log symptom → symptom chip → severity → Save = **5** |
| Not food-related | Add → Symptom → Not food-related → chip → severity → Save = **6** |
| Older meal | Add → Symptom → Earlier meal… → day → meal → chip → severity → Save = **8** |

- Multi-select symptoms share one severity by default; "Set severity for each" toggle reveals one scale per
  symptom. Saved as one `Reaction` per symptom sharing `observedAt`, `mealIds`, `notFoodRelated` (see §11 D-4).
- After save: if red-flag criteria met → F6; else snackbar "Symptom saved."

### F6 — Red-flag care notice (v1, spec 005/006)
Triggered **after save** (never before, never blocking) by: Fever symptom or temperature ≥ 38.0 °C / 100.4 °F in
check-in; Vomiting ≥ 3 times within 24 h; any pain-group symptom severity ≥ 8 (or check-in pain ≥ 8); Bleeding
symptom (any severity); no BM and no gas for 3 consecutive check-in days (or no ostomy output and no gas on 1 day).
Thresholds are final v1 defaults (grill Q1 resolved 2026-10-24, D17), kept in one constants module.
- Presented as a **light, non-modal inline notice** (compact Care `AlertCard`, §6.6) at the top of the screen the
  user lands on after save; `role="status"`, polite live region, no focus move, no scrim. Replaces the "saved"
  snackbar for that save.
- Content: one short static line per rule ("Noted: bleeding. Consider mentioning it to your care team."), `meta`
  "Saved to Notes & prompts.", a "Details" link (alert detail with care-team contacts as plain text), Dismiss ✕
  (0 extra taps required — the user can simply carry on).
- Stored as `Alert` (`kind=red_flag`, `source=static`). Until dismissed it stays as the same compact notice at the
  top of Today; then it remains in `/alerts` history. Same trigger is not re-shown for the same entry when editing
  unless the value newly crosses the threshold.

### F7 — Daily check-in (v1, spec 006)
Path: Today "How are you today?" card (1) or Add → Check-in (2) → `/log/checkin/:date`. Single scrolling form,
all sections optional, autosaves as you go (no Save needed, but a sticky **Done** confirms and returns).
- Minimal: 5 scales + Done = **6 taps** from Today card (7 via Add).
- Full (sleep, bowel, weight, temp): ~**14 taps** + typing weight/temp.
- Sleep hours: stepper with "Same as last night" chip. Weight: numeric with last value as placeholder (not
  value). Fluids: auto-summed, "Edit" to override.
- If opened for a past date (from Journal), header shows the date; same form.

### F8 — Food detail & tolerance status (v1 spec 004; v3 adds breakdowns)
Path: Progress (1) → Foods segment (2) → food row (3) → tap status chip (4). **4 taps.** Also from a meal item
(tap food name in meal detail → food detail) or long-press a recent chip → View food.
- Status change saves immediately; snackbar "Status set to Caution." + Undo. Never set by the app.
- Evidence (v1): times eaten, last eaten, reactions the user linked to it (count + list; explicit links only, D18), stage at
  each time. Sample size always visible. v3 adds per-stage and per-preparation breakdown tables.

### F9 — Export / import (v1, spec 007)
- Export JSON (full backup): More (1) → Data (2) → **Export backup (JSON)** (3) → system share/save sheet
  (+1–2 OS taps). CSV: same with "Export spreadsheet (CSV)".
- Import: More → Data → **Restore from backup** (3) → file picker (OS) → preview screen (counts, export date,
  version) → choose mode → **Restore** (≈ 6 taps). Before replacing, the app offers "Save a backup of current data
  first" (default on).
- Delete all data: More → Data → Delete all my data → confirm sheet → type `DELETE` → **Delete permanently**.

### F10 — Exercise log (v2, spec 008)
Path: Add (1) → Exercise (2) → preset chip (default = last used, preselected) → duration chip (3) → intensity
(4) → Save (5). **5 taps**; repeat-last with defaults = **3 taps** (Add → Exercise → Save) because preset,
duration, intensity default to last session. Optional: steps, distance + unit, how it felt (text + chips
"Felt good · Tired · Sore · Short of breath"), pain during (ScalePicker), time (default now − duration).

### F11 — Goal creation (v2, spec 009)
Path: Progress (1) → Goals (2) → **New goal** (3) → type card (4) → template fields (3–6 taps) → Review sentence →
**Save goal** = **~10 taps**.
Types and template fields:
- **Habit / target:** metric (Walk minutes · Exercise minutes · Fluids · Meals per day · Protein g · Fiber g ·
  Steps) → comparator (at least / at most) → target → frequency ("every day" or "on [5] of [7] days") → start date.
- **Symptom-free streak:** symptom scope (Any symptom · a group · one symptom) → severity threshold (default 5)
  → **logged** days (default 14). Helper: "Only days you log something count. Days with nothing logged are
  skipped." (D17)
- **Food reintroduction:** food (search) → times **in a row** (default 3) → no reaction at or above (default 5) →
  each eating counts once its linking-window wait has passed. Helper: "A symptom at 5 or more that you link to a meal
  with it restarts the count at 0." (D17/D18 — explicit links only)
- **Milestone:** Reach diet stage X **or a later stage** (no "exactly" option, D17) · Weight at/above/below Y ·
  Steps ≥ N in a day.
Review shows a plain sentence: "Walk at least 20 minutes on 5 of every 7 days, starting Oct 26." Free-text goals
are not possible (rule); an optional personal note ("why this matters") is allowed.

### F12 — "Looks like you met this — confirm?" (v2, spec 009)
- Evaluator sets `pending_confirmation` → Today shows a goal card at top of timeline: "Looks like you met
  *Walk 20 min on 5 of 7 days*. Confirm?" [Review].
- Review (1) → `/progress/goals/:id/confirm` shows supporting entries (the evidence list, each tappable) →
  **Yes, mark as met** (2) or **Not yet** (2). Met → `metAt` set, `evidenceIds` captured; quiet confirmation
  "Marked as met on Oct 30." (no confetti).
- Reintroduction met → follow-up sheet: "Would you like to set Scrambled eggs' status?" with the four status
  chips and **Not now** (+1 tap). Never auto-set.
- "Not yet" returns goal to `active`; the evaluator won't re-prompt for the same evidence window.

### F13 — Reports (v3, spec 010)
- Tolerance table: Progress (1) → Reports (2) → Food tolerance (3); filter by stage / preparation (+1–2).
- Trends: Progress → Reports → Trends (3) → metric chip (4) → range chip (5).

### F14 — Settings (v1; AI key v3)
- AI key: More (1) → AI stage notes (2) → paste key (field) → **Save key** (3) → optional "Test" (4).
  Remove key: … → Remove key → confirm (4).

---

## 6. Screens — wireframes, copy, defaults, states

Wireframes are ~390 px wide (≈ 40 monospace columns of content). `[ ]` = button/chip, `( )` = radio, `▸` =
navigates, `▾` = disclosure, `⋯` = overflow menu. `═══` = sticky bottom bar. Nav shown as `[nav]`.

### 6.1 First run

#### `/welcome`
```
+----------------------------------------+
|                                        |
|            (calm illustration)         |
|                                        |
|  Welcome                               |
|  A private journal for your recovery:  |
|  meals, how you feel, and what you     |
|  learn about foods along the way.      |
|                                        |
|  ✓ Everything stays on this phone.     |
|    No account, no cloud.               |
|  ✓ It records — it doesn't give        |
|    medical advice. Follow your care    |
|    team's guidance.                    |
|  ✓ You can export your data any time.  |
|                                        |
|════════════════════════════════════════|
|  [          Get started           ]    |
|  Restore from a backup                 |
+----------------------------------------+
```
- "Restore from a backup" → import flow (F9) then straight to `/today`.

#### `/setup/surgery` (Step 1 of 5)
```
+----------------------------------------+
| ‹ Back                  Step 1 of 5 ●○○○○|
|                                        |
|  About your surgery                    |
|  This helps show how far along you     |
|  are. You can change it later.         |
|                                        |
|  Procedure                             |
|  [ LAR ][ Colectomy ][ APR ]           |
|  [ Whipple ][ Hysterectomy ][ Other ]  |
|  (Other → text field "Procedure name") |
|                                        |
|  Surgery date                          |
|  [ Select date               📅 ]      |
|                                        |
|  Hospital discharge date               |
|  [ Select date               📅 ]      |
|                                        |
|════════════════════════════════════════|
|  Skip for now        [    Next     ]   |
+----------------------------------------+
```
- Validation (inline, calm): discharge before surgery → "Discharge date is usually on or after surgery date.
  Check the dates?" — this one blocks Next until fixed or the discharge date is cleared (typo guard).
  Future surgery date → allowed with note "That's in the future — is that right?".
- Full procedure names in a `meta` line under chips when selected (e.g. "Low anterior resection").

#### `/setup/ostomy` (Step 2)
```
|  Do you have an ostomy?                |
|  ( ) No                                |
|  ( ) Colostomy                         |
|  ( ) Ileostomy                         |
|                                        |
|  (if colostomy/ileostomy:)             |
|  Is it temporary?   [ Yes ][ No ]            |
|  Planned reversal date (optional)      |
|  [ Select date               📅 ]      |
|                                        |
|  ⓘ With an ostomy, check-ins ask about |
|    ostomy output instead of bowel      |
|    movements. You can change this.     |
```
Radio rows are 56 px full-width.

#### `/setup/stage` (Step 3)
```
|  Your current diet stage               |
|  Pick the stage your care team has     |
|  you on now.                           |
|                                        |
|  ( ) ① NPO — nothing by mouth          |
|  ( ) ② Clear liquid                    |
|  ( ) ③ Full liquid                     |
|  ( ) ④ Pureed                          |
|  (•) ⑤ Soft foods                      |
|  ( ) ⑥ Low-residue / low-fiber         |
|  ( ) ⑦ Regular                         |
|  Each row: "About ▾" expands key foods |
|                                        |
|  Since  [ Today              📅 ]      |
```
Creates the first `DietStageEntry` (`direction=start`). No default selection.

#### `/setup/constraints` (Step 4)
```
|  Foods to watch                        |
|  Used for gentle notes when you log.   |
|                                        |
|  Allergies                             |
|  [ + Add ]   e.g. peanuts, shellfish   |
|  Intolerances                          |
|  [ Lactose ✕ ] [ + Add ]               |
|  Preferences                           |
|  [ Vegetarian ✕ ] [ + Add ]            |
```
"+ Add" opens a text field with suggestion chips (Lactose, Gluten, Spicy food, Caffeine, Alcohol, Peanuts,
Shellfish, Vegetarian, Vegan). Entries become removable chips.

#### `/setup/care-team` (Step 5)
```
|  Your care team                        |
|  Shown when the app suggests checking  |
|  in with them, and on exports.         |
|                                        |
|  +----------------------------------+  |
|  | Name   [ Dr. A. Rivera        ]  |  |
|  | Role   [Surgeon][Oncologist][Nurse]  |
|  |        [Dietitian][GP][Other]     |  |
|  | Phone  [ 555-0100             ]  |  |
|  +----------------------------------+  |
|  [ + Add another person ]              |
|════════════════════════════════════════|
|  Skip for now        [   Finish    ]   |
```

#### `/setup/done`
```
|  You're set up                         |
|  Day 12 since surgery · Day 7 at home  |
|  Diet stage: ⑤ Soft foods              |
|                                        |
|  A tip: your data lives only on this   |
|  phone. Export a backup now and then   |
|  from More → Your data.                |
|════════════════════════════════════════|
|  [         Go to Today            ]    |
```
On this screen the app requests persistent storage (`navigator.storage.persist()`); no dialog copy of our own
unless the browser shows one.

### 6.2 `/today`
```
+----------------------------------------+
| Today                          ☾  (👤) |
| Saturday, October 24                   |
|----------------------------------------|
| +------------------------------------+ |
| | ⑤ Soft foods                     ▸ | |
| | Day 12 since surgery · Day 7 at home |
| +------------------------------------+ |
|                                        |
| +------------------+-----------------+ |
| | 🍽 Meals today   | 💧 Fluids       | |
| |   3              |   900 ml        | |
| |   small meals    |   from 5 drinks | |
| +------------------+-----------------+ |
|                                        |
| +------------------------------------+ |
| | ☀ How are you today?    Check in ▸ | |
| +------------------------------------+ |
|                                        |
| Entries                       2 notes  |
| 12:40 PM 🍽 Lunch                    ⋯ |
|   Chicken broth 1 cup · Saltines 4 pc  |
|   ⓘ 1 note                             |
| 11:15 AM 💧 Drink                    ⋯ |
|   Water 8 fl oz                        |
|  9:50 AM 〰 Bloating · 3/10           ⋯ |
|   after Breakfast                      |
|  8:30 AM 🍽 Breakfast                ⋯ |
|   Oatmeal ¾ cup · Applesauce ½ cup     |
|                                        |
|[nav: Today• Journal (+) Progress More] |
+----------------------------------------+
```
- Header counters: "Day N since surgery" (surgery date = Day 0, see §11) · "Day N at home" (since discharge).
  Missing dates → counter omitted; one dismissible card "Add your surgery date to see day counts".
- Tally tiles: neutral counts only; no targets or progress bars in v1 (no guilt). Under "Meals" a `meta` line
  "small meals" echoes the reference tip without judging. Tap Fluids → list of today's fluid items.
- Check-in card: after completion becomes "Checked in · Overall 6 · Pain 3 [Edit]" beside the sun icon.
- "2 notes" link beside "Entries": shows only if unread notes exist. **Red-flag notices** that haven't been dismissed appear as the
  compact, dismissible Care notice (§6.6) *above* everything else — never a full card or modal.
- Timeline: today's entries, newest first. Each row ⋯ → Edit · Log again (meal/drink) · Log symptom after this
  (meal/drink) · Delete.
- **v2 additions** (inserted, nothing moved): Goal "Ready to confirm" card goes directly under the check-in card;
  a slim "Goals" strip below tallies ("2 active · Walk 3 of 5 days this week ▸"); exercise entries in the timeline;
  a third tally tile "🚶 Active minutes" (tiles wrap to 2 + 1 at narrow widths/large text).
- Empty state (no entries today): "Nothing logged yet today. Tap + when you're ready." — no mention of
  yesterday or streaks.
- Long-press nothing; all actions visible.

### 6.3 Quick-add sheet
See §3.5. Copy: title "Add". Tiles: "Meal", "Drink", "Symptom", "Check-in" (subtext "Done ✓" if done), v2 "Exercise".
Repeat chip label: "Repeat yesterday's breakfast" (meal type matches now) — tap opens `/log/meal/new?repeat=<id>`
prefilled, cursor on Save.

### 6.4 Log meal — `/log/meal/new`
```
+----------------------------------------+
| ✕ Cancel            Log meal           |
|                                        |
| [ Lunch ▾ ]          [ Now · 12:40 PM ▾]|
|                                        |
| +------------------------------------+ |
| | 🔍 Search or add a food            | |
| +------------------------------------+ |
| Repeat                                 |
| [ ↻ Yesterday's lunch: Broth, Rice ]   |
| Recent                                 |
| [ Chicken broth ][ White rice ]        |
| [ Applesauce ][ Saltines ][ +6 more ]  |
| Favorites ★                            |
| [ Vanilla pudding ][ Ensure ]          |
|                                        |
| In this meal (2)                       |
| +------------------------------------+ |
| | Chicken broth                    ✕ | |
| | Boiled · 1 cup · All eaten       ▾ | |
| +------------------------------------+ |
| | Raw apple                        ✕ | |
| | Raw · 1 piece                    ▾ | |
| |ⓘ Not typical for the Soft foods    | |
| |  stage. Raw apple is usually       | |
| |  introduced at Regular. You can    | |
| |  still save — it's kept as a note. | |
| +------------------------------------+ |
|                                        |
| Notes (optional)                       |
| [                                    ] |
|════════════════════════════════════════|
|  [        Save meal (2 items)      ]   |
+----------------------------------------+
```
- Header: meal type dropdown (Breakfast · Lunch · Dinner · Snack · Drink) defaulted by time; DateTimeField.
- The "In this meal" list stays **below** the chips so adding more foods stays one tap away; the page scrolls and
  the Save bar label shows the item count.
- Expanded item row:
```
| | Chicken broth                    ✕ | |
| | Preparation                        | |
| | [Raw][Boiled✓][Steamed][Baked]     | |
| | [Fried][Grilled][Pureed][Other]    | |
| | Amount   [-] [ 1 ] [+]  ¼ ½ 1 1½ 2 | |
| | Unit     [cup✓][fl oz][ml][More▾]  | |
| | How much did you eat?              | |
| | [ ¼ ][ ½ ][ ¾ ][ All ]             | |
| | More details ▾                     | |
| |   Brand        [ Swanson        ]  | |
| |   Protein (g)  [      ] per item   | |
| |   Fiber (g)    [      ]            | |
| |   [✓] Counts toward fluids         | |
| |   ★ Add to favorites               | |
| |                         [ Done ]   | |
```
  Protein/fiber prefill from the saved Food's per-unit values × quantity when available (shown as placeholder
  "≈ 9 g from your saved food", user can override). Never estimated from external data.
- Drink mode (`?type=drink`): title "Log drink", meal type Drink, Recent filtered to fluids, units default fl oz/ml,
  "Counts toward fluids" on.
- Repeat mode: items prefilled from source meal, time = now; banner "Copied from yesterday's lunch. Adjust if
  needed."
- **States**
  - Empty (first ever meal): Recent/Favorites hidden; helper "Type a food to start. Next time your foods will
    appear here for one-tap logging."
  - No search results: only the "+ Add “xyz” as a new food" row, plus "Check spelling or add it as new."
  - Save disabled reason: "Add at least one food" (inline above the Save button).
  - Cancel with content → sheet "Keep this as a draft?" [Keep draft] [Discard] — draft also autosaves every
    change; reopening `/log/meal/new` with a draft shows "Continue your meal from 12:38 PM?" [Continue] [Start new].
  - Storage write fails → banner (calm, `--info` style): "Couldn't save just now. Your meal is kept as a draft —
    try Save again." (No error codes; nothing logged to console with data.)
  - No current stage set → no stage notes; meta line under header "Set your diet stage to get stage notes ▸".
- Edit (`/log/meal/:id/edit`): same layout, title "Edit lunch", Save label "Save changes", ⋯ → Delete (soft, undo).
  Editing an item re-runs stage check; obsolete stage-note alerts for removed items are soft-deleted.

#### Meal detail — `/log/meal/:mealId`
```
| ‹ Back          Lunch           Edit   |
| Sat, Oct 24 · 12:40 PM · Soft foods    |
|                                        |
| Chicken broth ▸                        |
|   Boiled · 1 cup · all eaten · Swanson |
| Raw apple ▸                            |
|   Raw · 1 piece · ½ eaten              |
|  |ⓘ Not typical for the Soft foods     |
|  |  stage. (Note saved Oct 24)         |
|                                        |
| Symptoms logged after this meal        |
|   1:55 PM Bloating · 4/10 ▸            |
|   — or — None logged.                  |
|                                        |
| [ Log symptom after this ]             |
| [ Log again ]                          |
```
Food names link to food detail. Stage shown is the stage at `eatenAt`.

### 6.5 Log symptom — `/log/reaction/new`
```
+----------------------------------------+
| ✕ Cancel          Log symptom          |
|                                        |
| When                                   |
| [Now✓][30 min ago][1 h ago][Earlier…]  |
|                                        |
| After which meal?  (choose any)        |
| +------------------------------------+ |
| | ☐ Lunch · 12:40 PM · 1 h 15 min ago| |
| |   Chicken broth, Raw apple         | |
| +------------------------------------+ |
| | ☐ Drink · 11:15 AM · 2 h 40 min ago| |
| |   Water                            | |
| +------------------------------------+ |
| | ☐ Breakfast · 8:30 AM · 5 h 25 ago | |
| |   Oatmeal, Applesauce              | |
| +------------------------------------+ |
| [ Earlier meal… ]  [ Not food-related ]|
|                                        |
| What are you feeling?  (choose any)    |
| Stomach & digestion — upper            |
| [Nausea][Vomiting][Reflux/heartburn]   |
| [Early fullness][Low appetite]         |
| Bowel — lower                          |
| [Bloating✓][Gas][Cramping][Diarrhea]   |
| [Constipation][Urgency][Clustering]    |
| Pain & surgical site                   |
| [Belly pain][Incision pain][Bleeding]  |
| Whole body                             |
| [Tired][Dizzy][Sweaty/racing heart]    |
| [Fever]                                |
| Yours: [Gurgling] [ + Add symptom ]    |
|                                        |
| How strong?           (ScalePicker)    |
| 0 = Barely there   10 = Worst          |
| [0][1][2][3][4][5]                     |
| [6][7][8][9][10][Clear]                |
|                                        |
| When did it start?  (from linked meal) |
| About 1 h 15 min after Lunch  [Change] |
|                                        |
| More details ▾                         |
|   How long?  [Still going✓][<30 min]   |
|              [30–60 min][1–3 h][3 h+]  |
|   Where? [Upper belly][Lower middle]   |
|   [Lower left][Lower right][Incision]  |
|   [Stoma][Rectal/bottom][Back][Other]  |
|   How many times? (vomiting) [-][1][+] |
|   Notes [                           ]  |
|════════════════════════════════════════|
|  [          Save symptom          ]    |
+----------------------------------------+
```
- Group headings use plain words; stored codes remain `upper_gi|lower_gi|pain_site|systemic`. "Clustering" chip
  has `meta` help "(frequent small bowel movements — LARS)" in its accessible description and a ⓘ tooltip.
- "Choose any" for meals; Not food-related is mutually exclusive with meal cards (selecting one clears the other).
  No "Not sure" chip (D18).
- Meal-window empty: "No meals logged in the last 6 hours." + [Earlier meal…] [Not food-related].
- Save requires ≥ 1 symptom, a severity, and a meal link or Not food-related; reason shown inline otherwise
  ("Choose a meal or 'Not food-related'").
- Custom symptom "+ Add symptom" → field + group picker; managed in `/more/symptoms`.
- Pain location appears automatically (not inside More details) when Belly pain, Incision pain or Bleeding is
  selected (Bleeding confirmed, D17).
- Vomiting count appears automatically when Vomiting is selected (default 1).
- Spec 005 deltas (implemented 2026-10-26): "Where?" also shows for Bleeding; PainLocation chips are Upper belly ·
  Lower middle (was "Center") · Lower left · Lower right · Incision · Stoma (ostomy module only) · Rectal/bottom ·
  Back · Other, single select; no "Not sure" link option, Save disabled with the inline reason until a meal or Not
  food-related is chosen; the **Earlier meal…** picker sheet (older meals by local day, date jump, multi-select,
  "+ Log that meal") replaces "Show earlier meals"; the red-flag prompt is the light non-modal inline notice of §6.6
  at the top of Today (the form returns to Today after Save), not a sheet; "Symptom saved." snackbar otherwise.

### 6.6 Red-flag care notice (inline, after save — D17)
```
+----------------------------------------+
| Today · Oct 24                         |
| +------------------------------------+ |
| |♡ Noted: temperature 38.6 °C.    [✕]| |
| |  Consider mentioning it to your    | |
| |  care team.                        | |
| |  Saved to Notes & prompts.         | |
| |  Details ▸                         | |
| +------------------------------------+ |
| ☀ Checked in · Overall 4 · Pain 5 [Edit]|
| …rest of the screen, fully usable…     |
+----------------------------------------+
```
- Wording (static, final v1, one short line per rule): "Noted: <logged fact>. Consider mentioning it to your care
  team." — e.g. "Noted: bleeding.", "Noted: pain at 8/10.", "Noted: vomiting 3 times in 24 hours.", "Noted: no
  bowel movement or gas for 3 days." Several rules → one notice, one line each, single ✕. No "emergency", no
  diagnosis, no instructions, no exclamation marks, no AI.
- Non-modal: no scrim, no focus trap, no focus move, nothing blocked; does not auto-dismiss. ✕ ("Dismiss note") or
  Details marks the Alert read.
- Details → `/alerts/:alertId`: the message plus care team names/roles/phones as plain text; empty care team: "You
  haven't added care team contacts. You can add them in More → Care team." (text link, not a button that dials).

### 6.7 Daily check-in — `/log/checkin/:date`
```
+----------------------------------------+
| ‹ Today        Check-in · Oct 24       |
| Everything is optional. Saves as you go.|
|                                        |
| How you feel                           |
| Overall          (ScalePicker 0–10)    |
| Energy           (ScalePicker)         |
| Pain             (ScalePicker)         |
| Mood             (ScalePicker)         |
| Appetite         (ScalePicker)         |
|                                        |
| Sleep                                  |
| Hours  [-] [ 7.5 ] [+]  [Same as last] |
| Quality [Poor][Fair][Good][Very good]  |
|                                        |
| Bowel  (or "Ostomy" if enabled)        |
| Bowel movements today  [-] [ 1 ] [+]   |
| Stool type (Bristol)   [ Choose ▾ ]    |
| Passed gas?   [ Yes ][ No ]            |
|                                        |
| Body                                   |
| Weight [      ] [kg|lb]   last: 68.2 kg|
| Temperature [     ] [°C|°F]            |
|                                        |
| Fluids                                 |
| 900 ml from 5 drinks          [Edit]   |
|                                        |
| Notes                                  |
| [                                    ] |
|════════════════════════════════════════|
|  [             Done               ]    |
+----------------------------------------+
```
- Scales are full `ScalePicker`s (two-row grid each); vertically stacked. Collapsed summary per section once
  filled ("Sleep · 7.5 h · Good ✎") to shorten scrolling on revisit.
- Bristol picker: sheet listing types 1–7 with plain descriptions ("Type 4 — smooth, soft, sausage-shaped"),
  optional simple line icons; no "Not sure" option (leave unanswered).
- **Ostomy variant** (profile has ostomy): "Ostomy output" section replaces Bowel: Bag emptied [-][n][+] times ·
  Output [Watery][Thick liquid][Paste-like][Formed] · Volume (optional) [ ] ml. Plus "Passed gas?" retained.
  (§11 D-6 resolved by spec 006: existing `ostomyOutput { emptyings?, volumeMl?, consistency? }`.)
- Fluids: auto-sum of today's `isFluid` items converted to user's unit; Edit → numeric override with "Reset to
  auto (900 ml)".
- Temperature field: after entry crossing threshold, the inline red-flag notice appears when the user taps Done (not
  on each keystroke).
- Past dates allowed; future dates not.
- No "you missed yesterday" anywhere. Journal simply has no check-in that day.
- Spec 006 deltas (implemented 2026-11-03): the BM stepper starts **unset** (wireframe shows "1"; no anchoring); the
  stool-type label is "Stool type (most typical today)"; ostomy labels map to the data-model codes (Watery → `liquid`,
  Thick liquid → `thick_liquid`, Paste-like → `paste`, Formed → `formed`; "Bag emptied" → `ostomyOutput.emptyings`;
  §11 D-6 resolved this way); Fluids lists "N item(s) not counted (no volume)" under the total; Bowel and Ostomy output
  both show when both modules are on. Weight/temperature use a kg|lb / °C|°F toggle and show "Check the value" when
  out of range. A Journal day shows the same check-in card as Today ("Checked in · Overall 6", or "How did you feel?" with
  Check in), and the red-flag notice also shows there after Done (spec 016).

### 6.8 Journal — `/journal` and `/journal/:date`
Built in spec 016. Pictures: `docs/ux/016-journal-mockup.html`.
```
+----------------------------------------+
| Journal                        ☾  (o)  |
| Days                    ▦ Another day  |
| Today                    ⑤ Soft foods  |
|   2 meals · 1 drink                 ▸  |
| Yesterday       ⑤ Moved to Soft foods  |
|   2 meals · 1 drink · 1 symptom     ▸  |
|   ☼ Checked in                         |
| Thu, Oct 22                  ④ Pureed  |
|   3 meals · 4 drinks                ▸  |
| [ Show earlier days ]                  |
|[nav]                                   |
+----------------------------------------+
```
- Today is always first. Other days are listed only when they have something on them. 30 at first, then 30 more.
- `/journal/:date`: previous and next day, the stage, the day's check-in, and its entries in one list with Today's rows and
  menus. "Add to this day" and the green + both open the Add sheet titled with the day ("Add to Fri, Oct 23").
- Forms opened from a day start on it at the current clock time and return to it. If the entry was saved on another day,
  the day says so ("Saved to today."). "Log again" is always for now.
- Empty: "Your entries will appear here, grouped by day.", with Add an entry and Another day.
- Later, not built: search (never in the URL) and filter chips.

### 6.9 Notes & prompts — `/alerts`
```
| ‹ Back     Notes & prompts             |
| [Unread (2)✓][All]                     |
| Care prompts                           |
|  ♡ Oct 21 · Temperature logged 101.5 °F|
| Stage notes                            |
|  ⓘ Today 12:40 PM · Raw apple — not    |
|    typical for Soft foods          ▸   |
|  ⓘ Oct 23 · Popcorn — not typical …▸  |
| [ Mark all as read ]                   |
```
Tap → alert detail (message, source "Basic note"/"Refined with AI"/"Care prompt", stage at the time, link to the
related entry). Alerts can be marked read; not deleted individually in v1 (they're part of the record; deleting
the related entry soft-deletes its alerts).

### 6.10 Progress — Stage — `/progress/stage`
```
+----------------------------------------+
| Progress                               |
| [ Stage✓ | Foods | Goals | Reports ]   |   v1 shows Stage | Foods only
|                                        |
| Current stage                          |
| +------------------------------------+ |
| | ⑤ Soft foods                       | |
| | Since Oct 18 · 6 days              | |
| | Soft, moist, easy-to-chew foods.   | |
| | About this stage ▾                 | |
| +------------------------------------+ |
| [         Change stage            ]    |
|                                        |
| History                                |
|  ● ⑤ Soft foods     Oct 18 – now  6 d  |
|  │   "Dr. Rivera at follow-up"         |
|  ● ④ Pureed         Oct 14 – 18   4 d  |
|  ● ⑤ Soft foods     Oct 12 – 14   2 d  |
|  ● ③ Full liquid    Oct 9 – 12    3 d  |
|  ● ② Clear liquid   Oct 7 – 9     2 d  |
|                                        |
| Stage changes are set by your care     |
| team. This app just keeps the record.  |
|[nav]                                   |
+----------------------------------------+
```
- History rows tappable → `/progress/stage/entry/:id` (edit start date, note; delete with undo, which merges the
  neighbor ranges — architect to define).
- "About this stage" expands D1 content: description, key foods, purpose, and the general tips (small meals,
  protein, fluids between meals) attributed as "General guidance — follow your care team's instructions."
- Empty (no stage): EmptyState "No diet stage set yet." [Set stage].

#### `/progress/stage/change`
```
| ✕ Cancel        Change diet stage      |
| Current: ⑤ Soft foods                  |
|  ( ) ① NPO — nothing by mouth   About▾ |
|  ( ) ② Clear liquid             About▾ |
|  ( ) ③ Full liquid              About▾ |
|  ( ) ④ Pureed                   About▾ |
|  (•) ⑤ Soft foods   current            |
|  ( ) ⑥ Low-residue              About▾ |
|  ( ) ⑦ Regular                  About▾ |
```
Selecting a different stage opens a confirm sheet:
```
| Move to ④ Pureed?                      |
| Starting  [ Today, Oct 24       📅 ]   |
| Note (optional)                        |
| [ e.g. advised at clinic visit      ]  |
|  [ Cancel ]          [   Save   ]      |
```
Copy is identical for any direction. Backdating before the current entry's start → message "That's before your
current stage began (Oct 18). Edit history instead?" [Edit history].

### 6.11 Progress — Foods — `/progress/foods`
```
| Progress                               |
| [ Stage | Foods✓ | Goals | Reports ]   |
| 🔍 [ Search foods                  ]   |
| [All✓][Tolerated][Caution][Avoid for now][Not tried] |
| Sort: [Recently eaten ▾]               |
|                                        |
| Scrambled eggs           ✓ Tolerated   |
|   Eaten 9× · last Oct 23          ▸    |
| Chicken broth            ✓ Tolerated   |
|   Eaten 14× · last today          ▸    |
| Raw apple                ○ Not tried   |
|   Eaten 1× · today                ▸    |
| Milk                     ⊘ Avoid for now|
|   Eaten 3× · last Oct 15          ▸    |
| [ + Add a food ]                       |
```
Filter chips scroll horizontally if needed (one row, with visible overflow fade + they're also wrap-capable at
large text). Sort: Recently eaten · Most eaten · A–Z · Status.
Empty: "Foods you log will appear here so you can keep track of how each one sits with you."
Spec 004 deltas: the list shows foods that are user-created, eaten at least once, or have a status other than Not
tried; unused built-in (seed) foods appear only with the **"Include built-in foods"** toggle, and hidden foods only
with the **"Show hidden foods"** toggle.

#### Food detail — `/progress/foods/:foodId`
```
+----------------------------------------+
| ‹ Foods        Scrambled eggs   Edit   |
| Category: Protein · Usually introduced |
| at: ⑤ Soft foods                        |
|                                        |
| Your status                            |
| [✓ Tolerated][◐ Caution]               |
| [⊘ Avoid for now][○ Not tried yet]     |
| Updated Oct 20 · You decide this.      |
|                                        |
| What you've logged                     |
| Eaten 9 times · last Oct 23            |
| Symptoms you linked to it:             |
|   2 of 9 times                         |
|   Bloating 3/10 (Oct 16), Gas 2/10     |
|   (Oct 19)                         ▸   |
| By stage                               |
|   ④ Pureed     2× · symptoms after 1   |
|   ⑤ Soft foods 7× · symptoms after 1   |
| ── v3 adds: By preparation table,     |
|    avg severity ──                     |
|                                        |
| ⓘ These are observations from your     |
|   own entries, not medical advice.     |
|   Small numbers can be misleading —    |
|   worth discussing with your care team.|
|                                        |
| History                                |
|   Oct 23 Breakfast · ½ cup · Scrambled ▸|
|   ...                                  |
| Protein 6 g per piece (your entry)     |
+----------------------------------------+
```
- "Symptoms you linked to it" counts only reactions where the user *picked* a meal with this food (explicit links;
  nothing by timing, D18). Exact rule → spec 004/010.
- Sample size shown in every stat ("2 of 9 times"). Under n < 3: "Only 2 times logged — too few to see a pattern."
- Status tap → immediate save + Undo snackbar.
- Gentle prompt when eaten ≥ 3 times and still Not tried: `meta` line "You've logged this 3 times. Set a status
  if you'd like." (No auto-set.)
- Edit food (`/edit`): name, category, default unit, default amount, default preparation, brand, tags, protein g /
  fiber g per unit, "Counts as a drink (fluids)", **"Volume per unit (ml)"** (spec 004 delta; only when the default
  unit is piece/serving/bites/sips, so such drinks count toward fluids), "Usually introduced at" (stage or "Not set",
  used for notes; seeded foods show "From built-in guide"). Delete food only if never used; otherwise "Hide from
  recents and search".

### 6.12 More — `/more`
```
| More                                   |
| Your profile                       ▸   |
|   LAR · surgery Oct 12 · no ostomy     |
| Care team                          ▸   |
| Diet stage guide                   ▸   |
| Notes & prompts                    ▸   |
| Your symptoms list                 ▸   |
| Preferences                        ▸   |
|   Units, theme, linking window         |
| AI stage notes (v3)                ▸   |
|   Off                                  |
| Your data                          ▸   |
|   Last backup: 12 days ago             |
| About & disclaimer                 ▸   |
|[nav]                                   |
```
"Last backup" is informational text only (no badge, no notification, no warning color).

#### `/more/profile`
Same fields as setup steps 1, 2, 4 on one scrolling page, grouped by section headings, sticky Save. Changing
ostomy status shows: "Check-ins will now ask about [ostomy output / bowel movements]. Past entries stay as they
are." Reversal date reached → no automatic change; a Today card "Planned reversal date was Nov 30. Update your
profile?" [Update] [Dismiss].

#### `/more/care-team`
List of contact cards (name, role, phone text). [+ Add person]. Reorder via up/down buttons (no drag-only).
Delete with undo.

#### `/more/preferences`
```
| Units                                  |
|   Weight      [ kg ][ lb ]             |
|   Temperature [ °C ][ °F ]             |
|   Fluids      [ ml ][ fl oz ]          |
| Theme   [ System✓ ][ Light ][ Dark ]   |
| Linking symptoms to meals              |
|   Look back [ 4 h ][ 6 h✓ ][ 8 h ][ 12 h ] |
| Day counter shows                      |
|   [✓] Days since surgery               |
|   [✓] Days at home                     |
```
Unit defaults from device locale (US → lb, °F, fl oz). Changing units converts display only.

#### `/more/symptoms`
List of custom symptoms grouped; add/rename/hide. Built-in symptoms can be hidden (not deleted).

#### `/more/data` — Export / import
```
+----------------------------------------+
| ‹ More           Your data             |
| Everything is stored only on this      |
| phone. Exports are files you control.  |
|                                        |
| Back up                                |
| [  Export backup (JSON)           ]    |
|   Complete copy — use to restore.      |
| [  Export spreadsheet (CSV)       ]    |
|   For your care team or a spreadsheet. |
| Last backup: 12 days ago               |
| Exported files contain your health     |
| information in readable form. Share    |
| them only with people you trust.       |
|                                        |
| Restore                                |
| [  Restore from a backup file     ]    |
| [  Undo last restore (Oct 26, 2026) ]  |  (only while a pre-import safety copy exists)
|                                        |
| Delete                                 |
| [  Delete all my data             ]    |  (--danger text button)
+----------------------------------------+
```
- Export: generating state "Preparing your file…" (inline progress); then OS share/save. Filename:
  `healthtracker-backup-2026-10-24.json` / `healthtracker-export-2026-10-24.zip` (one zip of per-entity CSVs + README,
  spec 007).
  No health content in filename. Success snackbar "Backup ready." Failure: "Couldn't create the file. Your data
  is unchanged. Try again?" "Backup ready." follows a JSON backup only; "Last backup" ("today", "yesterday", "N days
  ago") changes only after a JSON backup was shared or saved (spec 007 AC4/AC13).
- Import preview (a sheet on `/more/data`, nothing in the URL):
```
| Restore from backup                    |
| File: healthtracker-backup-2026-10-01  |
| Exported Oct 1, 2026 · format v1       |
| Contains: 212 meals · 48 symptoms ·    |
|   19 check-ins · 6 stage entries ·     |
|   85 foods · 12 notes & prompts ·      |
|   0 exercise sessions · 0 goals        |
| Entries from Oct 1, 2025 to Oct 1, 2026|
| (warnings, when any)                   |
|                                        |
| How do you want to restore?            |
| (•) Replace everything on this phone   |
| ( ) Combine with what's here (newer    |
|     version of each entry wins)        |
| [✓] Save a backup of current data first|
|  [  Restore  ]          [ Cancel ]     |
```
  Spec 007 deltas: Combine wording replaces "Add to what's here (skip duplicates)" (ADR-0006 LWW; Q-007-1); the
  legend reads "How do you want to restore?" (copy lint bans "should"); mode and checkbox are hidden when the phone has
  no data of its own (also the `/welcome` entry: Replace only). Warnings: "N links point to entries that aren't in this
  backup. They are kept as they are.", "Stage history will be combined; N entries adjusted." (Combine), "Unsaved
  drafts will be discarded." (Replace). Combine with nothing new: "Nothing new to add." and Restore disabled.
  Damaged file: "This backup has N problems and can't be restored. Nothing was changed." + "Show details" (up to 100
  rows `table · row id · field path · rule`, no values), no Restore. "Reading the file…" while checking.
  Outcomes: "Restoring…"; "Restore cancelled. Nothing was changed." (backup-first cancelled); "Couldn't restore. Your
  data is unchanged."; "Not enough space to make a safety copy. Free some space or export a backup, then try again.
  Nothing was changed."
- Undo last restore: confirm sheet "Undo last restore?" — "Your data goes back to how it was before that restore. What
  is here now is saved first, so you can undo this too." [Undo restore]; then "Restore undone."
  Invalid/unknown file: "This file doesn't look like a HealthTracker backup. Nothing was changed."
  Newer format than app: "This backup is from a newer version of the app. Update the app, then try again."
  Success: "Restored. 212 meals, 48 symptoms, 19 check-ins." on Today; route to `/today` (or `/setup/surgery` when
  the backup has no profile — spec 002 AC2, decision 2026-11-09).
- Delete all: sheet "Delete all your data?" — "This removes every entry, your profile, settings and your AI key from
  this phone. It can't be undone. Consider exporting a backup first." (spec 007 AC38) [Export backup first] · field
  "Type DELETE to confirm" (trimmed, any case) · [Delete permanently] (`--danger`); "Deleting…". Then → `/welcome`.
  Other tabs open (checked before anything starts): "Close other HealthTracker tabs, then try again. Nothing was
  deleted."; a delete blocked after it started: "Your data will be deleted as soon as the other HealthTracker tabs are
  closed. Close them to finish." (buttons disabled; reloads to `/welcome` when done); other failure: "Couldn't delete
  your data. Try again." (final v1 review B-1)

#### `/more/ai` — AI stage notes (v3)
```
| ‹ More        AI stage notes           |
| When on, a more detailed stage note    |
| may be added after the basic note. It  |
| needs internet and your own Claude API |
| key. Your entry always saves first.    |
|                                        |
| What is sent                           |
|  • Food name and preparation           |
|  • Your current diet stage             |
|  • Your diet constraints — only if on: |
|    [ ] Include allergies/intolerances  |
| Never sent: symptoms, dates, your      |
| profile, or any other entries.         |
|                                        |
| API key                                |
| [ ••••••••••••••••            👁 ]     |
| Stored only on this phone.             |
| [ Save key ]   [ Test ]                |
|                                        |
| AI stage notes   [  Off | On  ]        |
| [ Remove key ]                         |
```
- Toggle disabled until a key is saved. Test result: "Connected." / "Couldn't connect. Check the key or your
  internet." Key shown masked after save ("sk-…4F2a"); never displayed in full again.
- Offline: banner "You're offline — basic notes will still appear."

#### `/more/about`
Version, "This app is a personal journal, not a medical device. It doesn't diagnose or recommend foods or
treatments.", open-source licenses, privacy statement (no network except optional AI notes in v3).

### 6.13 Log exercise — `/log/exercise/new` (v2)
```
+----------------------------------------+
| ✕ Cancel         Log exercise          |
| Activity                               |
| [Walk✓][PT exercises][Stretching]      |
| [Stairs][Breathing][ + Custom ]        |
|                                        |
| How long?                              |
| [5][10][15✓][20][30][45] min [Other]   |
|                                        |
| Effort        (IntensityPicker 1–5)    |
| [1][2][3✓][4][5]                       |
| Very easy … Very hard                  |
|                                        |
| When   [ Ended now · started 2:05 PM ▾]|
|                                        |
| More details ▾                         |
|   Steps     [      ]                   |
|   Distance  [      ] [km|mi]           |
|   Pain during  (ScalePicker 0–10)      |
|   How it felt [Good][Tired][Sore]      |
|               [Short of breath]        |
|   Notes [                           ]  |
|════════════════════════════════════════|
|  [         Save exercise          ]    |
+----------------------------------------+
```
Defaults = last session's activity, duration, intensity. Pain during ≥ 8 → same care prompt rule as pain (spec
to confirm). Empty first-use: no preselection, Save reason "Choose an activity".

### 6.14 Goals (v2)

#### `/progress/goals`
```
| Progress                               |
| [ Stage | Foods | Goals✓ | Reports ]   |
| +------------------------------------+ |
| | Ready to confirm                   | |
| | Walk 20 min on 5 of 7 days         | |
| | Looks like you met this. [Review]  | |
| +------------------------------------+ |
| Active                                 |
|  Fluids ≥ 1.5 L daily                  |
|   This week: 4 of 7 days  ▮▮▮▮▯▯▯  ▸   |
|  No symptom 5+ for 14 logged days      |
|   9 of 14 logged days               ▸  |
|  Reintroduce: Scrambled eggs ×3        |
|   2 of 3 in a row                   ▸  |
| Met                                    |
|  ✓ Reach Soft foods — met Oct 18    ▸  |
| Paused / Ended (collapsed)             |
| [         + New goal              ]    |
```
- Progress shown as text + segmented bar (bar decorative, text carries meaning). Neutral colors; met = ✓ + primary.
- Status display names: active → "Active", pending_confirmation → "Ready to confirm", met → "Met", paused →
  "Paused", missed → **"Ended"** (detail: "This goal's time window ended." Actions: [Try again] [Archive]). Never
  "Failed"/"Missed".
- Streak copy counts logged days only: "12 of 14 logged days without a symptom at 5+"; reset: "0 of 14 logged days —
  the count restarted on Oct 22." (fact, no blame). Unlogged days are skipped silently.
- Reintroduction copy always says "in a row": card "2 of 3 in a row" (+ "· 1 waiting (6 h window)"); reset notice on
  card/detail "A reaction after scrambled eggs reset this to 0 of 3 in a row."; confirm "You ate scrambled eggs 3
  times in a row without a symptom at 5 or more."; evidence rows "✓ 1st in a row · Oct 20 · Lunch ▸".
- Stage milestone: "Reach Soft foods or a later stage" — met if the current stage is Soft foods or any later stage in
  stage order (jumping past counts).
- Empty: "Goals can help you see progress in your own data. Set one when you're ready." [+ New goal].

#### `/progress/goals/new`
Step 1 — type:
```
| ✕ Cancel           New goal            |
| What kind of goal?                     |
| +------------------------------------+ |
| | Build a habit                      | |
| | e.g. walk 20 min on 5 of 7 days    | |
| +------------------------------------+ |
| | Symptom-free stretch               | |
| | e.g. no symptom 5+ for 14 days     | |
| +------------------------------------+ |
| | Reintroduce a food                 | |
| | e.g. eggs 3 times in a row, no     | |
| | symptoms                           | |
| +------------------------------------+ |
| | Reach a milestone                  | |
| | e.g. a diet stage or step count    | |
| +------------------------------------+ |
```
Step 2 — details (habit example):
```
| What to track                          |
| [Walk min✓][Exercise min][Fluids]      |
| [Meals/day][Protein g][Fiber g][Steps] |
| Target   [at least ▾] [ 20 ] min       |
| How often [Every day][On some days✓]   |
|   on [ 5 ] of every [ 7 ] days         |
| Starting [ Today 📅 ]  Ends [ No end ▾]|
| Why it matters (optional) [         ]  |
|════════════════════════════════════════|
| [            Review              ]     |
```
Step 3 — review: sentence + "We'll check this against what you log. When it looks met, we'll ask you to
confirm." [Save goal]. Milestone "Reach a diet stage" includes note: "Your care team decides stage changes —
this goal just tracks it."

#### `/progress/goals/:goalId/confirm`
```
| ‹ Back      Confirm goal               |
| Walk at least 20 min on 5 of 7 days    |
| Looks like you met this. Confirm?      |
|                                        |
| What we found (Oct 24 – 30)            |
|  ✓ Oct 24 Walk 25 min              ▸   |
|  ✓ Oct 25 Walk 20 min              ▸   |
|  ✓ Oct 27 Walk 30 min              ▸   |
|  ✓ Oct 28 Walk 22 min              ▸   |
|  ✓ Oct 30 Walk 20 min              ▸   |
|                                        |
|════════════════════════════════════════|
| [ Not yet ]      [ Yes, mark as met ]  |
```

### 6.15 Reports (v3)

#### `/progress/reports`
```
| [ Stage | Foods | Goals | Reports✓ ]   |
| Food tolerance                     ▸   |
|   What you logged after each food      |
| Trends                             ▸   |
|   How you've felt over time            |
| Export for your care team          ▸   |  (→ /more/data)
| ⓘ Reports show patterns in your own    |
|   entries. They're observations, not   |
|   medical advice.                      |
```

#### `/progress/reports/tolerance`
Phone-friendly "table" as stacked rows (a 6-column grid doesn't fit 390 px). "View as table" toggle switches to a
horizontally scrollable true `<table>` with sticky first column for those who prefer it / screen readers.
```
| ‹ Reports      Food tolerance          |
| Stage [All ▾]  Prep [All ▾]  Sort [▾]  |
| Showing 24 foods · last 90 days [▾]    |
|                                        |
| Chicken broth           ✓ Tolerated    |
|   14 times · symptoms after 1 (7%)     |
|   avg strength 2/10                ▸   |
| Milk                    ⊘ Avoid for now|
|   3 times · symptoms after 3 (100%)    |
|   avg strength 5/10 · few data     ▸   |
| Raw apple               ○ Not tried    |
|   1 time · symptoms after 0            |
|   too few to see a pattern         ▸   |
|                                        |
| How this is counted ▾                  |
|  "Symptoms after" = a symptom you      |
|  linked to a meal with this food.      |
|  Nothing is counted by timing alone.   |
| [ View as table ]                      |
```
- Percentages always beside "x of n". `n < 3` → "too few to see a pattern"; `3 ≤ n < 5` → "few data".
- Sort: Most eaten · Highest % symptoms after · A–Z · Status. No color-coded percentages.
- Row → food detail (with v3 breakdowns by stage & preparation).

#### `/progress/reports/trends`
```
| ‹ Reports         Trends               |
| Show [Overall✓][Pain][Energy][Mood]    |
|      [Appetite][Sleep][Weight][Fluids] |
|      [Bowel/Ostomy][Active min v2]     |
| Range [2 wk][1 mo✓][3 mo][All]         |
|                                        |
|  10┤      ③│④     │⑤                   |
|    │      ▒│▒▒▒▒▒ │                    |
|   5┤ •─•──•│─•─•──│•─•─•─•             |
|    │       │      │                    |
|   0┼───────┴──────┴──────────          |
|     Oct 1    Oct 9   Oct 14   Oct 24   |
|  │ = diet stage change (labelled)      |
|                                        |
| Summary: Overall averaged 5.8 this     |
| month (19 check-ins). Last 7 days: 6.4.|
| [ View as table ]  [ Compare ▾ ]       |
```
- One metric at a time by default; "Compare" overlays one second metric (dashed). Gaps for days without data
  (no interpolation across gaps; no "missed" marks).
- Stage markers: vertical rule + stage glyph label at top; stage periods as subtle alternating bands.
- Text summary uses neutral observations; no "improving/worsening" verdict words (use "higher/lower than").
- Accessible: chart has `role="img"` with summary label; "View as table" gives full data table.
- Empty: "Trends appear after a few check-ins. You have 1 so far."

---

## 7. Global states

| State | Behavior / copy |
|---|---|
| **Offline** | App is fully offline; no offline banner except where network matters (v3 AI): "You're offline — basic notes still work." Service worker update available → small, non-modal row on More: "An update is ready. [Restart app]" (never auto-reload while a form is open). |
| **Loading** | Local reads are fast; show skeleton rows only if > 300 ms. No spinners on save (optimistic UI with confirmed write). |
| **Save error** (IndexedDB) | Keep form, keep draft, inline banner: "Couldn't save just now. Your entry is kept as a draft — try again." After 2 failures add "If this keeps happening, export a backup from More → Your data." |
| **Storage pressure / eviction risk** | If `storage.persisted()` is false, More → Your data shows `meta` text: "Your browser may clear app data if the phone runs low on space. Regular backups keep it safe." |
| **Drafts** | All entry forms autosave a local draft on every change (debounced 500 ms), one draft per form type. Reopen prompts "Continue your [meal] from [time]?" [Continue] [Start new]. Drafts older than 7 days are discarded silently? → Open question Q-UX-7. |
| **Undo** | Delete → soft delete + snackbar "Lunch deleted. [Undo]" (≥ 10 s). Also tolerance status changes and stage changes get Undo. |
| **Confirmations** | Only for irreversible or bulk actions (delete all, import replace). Single-entry delete uses Undo, not a dialog. |
| **Empty states** | One calm sentence + one action, never guilt ("You haven't logged…" → avoid; use "Your … will appear here"). |
| **First-time hints** | Max one inline hint per screen, dismissible, remembered. No coach marks/tours. |
| **Timezone change** | Entries show local time at entry with tz; if device tz differs, `meta` shows "(3:40 PM Chicago time)". |
| **Large text (≥ 150%)** | ScalePicker 4 per row; tally tiles stack; two-column Add grid becomes one column; sticky bars remain. |

---

## 8. Accessibility specifics

- **Targets:** ≥ 48 × 48 px, ≥ 8 px spacing (§3.4). Primary actions bottom-anchored.
- **Labels:** every input has a visible label (no placeholder-only). Placeholders are examples only.
- **Focus order:** follows visual order top→bottom; sticky Save bar is last in order but reachable via a "Skip to
  Save" link at form top for keyboard/switch users. On route change, focus moves to the screen's `h1`. Sheets trap
  focus; on close, focus returns to the invoking control.
- **Screen-reader announcements (`aria-live`):**
  - Item added in meal log: polite "Chicken broth added. 2 items."
  - Stage note appears: polite "Note: not typical for the Soft foods stage. You can still save."
  - Save: polite "Lunch saved." (+ "1 note saved.")
  - Red-flag notice: non-modal `role="status"` (polite) inline region; focus stays where it was; ✕ has accessible
    name "Dismiss note".
  - Undo snackbar: `role="status"`; snackbar timer pauses while it or its button has focus; also reachable by
    keyboard (F6 region landmark).
  - AI refinement complete: polite "Note updated."
- **Non-color cues:** selected = ✓ + bold + fill; statuses = icon + word; alerts = icon + heading; chart series
  differ by stroke style; stage markers labelled with text.
- **Scales:** radiogroup semantics, value + word announced ("Pain, 6 of 10, moderate to severe, selected").
- **Charts:** text summary + data table alternative; no information only in hover tooltips (tap shows values).
- **Motion:** honor `prefers-reduced-motion`; no parallax; spinners become static "…".
- **Contrast:** WCAG 2.2 AA for text and component boundaries in both themes; focus ring 3 px `--focus` with 2 px
  offset, visible on all surfaces.
- **Text scaling:** `rem` everywhere; no fixed heights that clip text; test at 200%.
- **Input modes:** numeric fields `inputmode="decimal"`; phone `type="tel"` for entry only (display is plain text);
  dates use native pickers.
- **Language:** plain words, ≈ grade 6–8 reading level; medical terms explained once (e.g. "Clustering — frequent
  small bowel movements (LARS)").
- **One-handed:** no essential action in the top 25% except Back/Cancel and Edit (secondary). Swipe-down to close
  sheets, plus a visible Close button.
- **Dragging (WCAG 2.5.7):** no drag-only interactions (reorder via buttons).
- **Timeouts:** none on forms.
- **E2E/a11y tests:** Playwright at 390 × 844 and 360 × 740, axe checks per screen, keyboard path for F3/F5/F7.

---

## 9. UX copy guidelines

**Voice:** calm, warm, brief, factual. Like a thoughtful nurse's notebook, not a coach or an alarm.

| Do | Don't |
|---|---|
| "Lunch saved." | "Great job logging!" / "Awesome!" |
| "Nothing logged yet today. Tap + when you're ready." | "You missed breakfast!" / "Don't break your streak!" |
| "Symptoms were logged after 2 of 9 times you ate this." | "Eggs cause your bloating." / "Eggs are bad for you." |
| "Not typical for the Full liquid stage." | "You shouldn't eat this." / "Warning!" |
| "Moved to Pureed." | "Regressed to Pureed." / "Setback" |
| "This goal's time window ended." | "Goal failed." / "Missed" |
| "Only 2 times logged — too few to see a pattern." | "Inconclusive data." |
| "Noted: bleeding. Consider mentioning it to your care team." | "Call 911 now!" / "You may have an infection." |
| "Couldn't save just now. Your entry is kept as a draft." | "Error 0x80: Transaction aborted." |
| "Avoid for now" (status label) | "Bad food" / red X |

Rules:
1. **Observations, not causation.** Pattern statements always: what was logged + count + "of n" + time window.
   Words allowed: "logged after", "linked to", "on 4 of 7 days", "higher/lower than". Banned in insight copy:
   "causes", "triggers", "because of", "safe", "unsafe", "should", "recommend", "improving/worsening" (use
   direction words instead).
2. **No guilt, no gamification pressure.** No streak-loss messages, no badges, no confetti, no exclamation marks
   in health contexts. Counts are neutral.
3. **The user decides.** Status, stage, and goal completion copy uses "You decide", "Set", "Confirm".
4. **No medical advice.** Reference content (D1) is labeled "General guidance — follow your care team's
   instructions."
5. **Errors:** say what happened, that data is safe, and what to do — in that order.
6. **Brevity:** button labels are verbs + object ("Save meal", "Log symptom", "Export backup"). Max ~2 lines for
   helper text.
7. **Numbers:** always with units; user's preferred unit system; "about" for computed durations ("about 1 h 40 min").
8. **Dates:** relative when recent ("Today 12:40 PM", "Yesterday"), absolute otherwise ("Oct 18").
9. **Red-flag wording:** static, final v1 (Q1 resolved, D17), one short line per rule, pattern in §6.6; never
   generated, never personalized beyond the logged fact.
10. **Inclusive & body-neutral:** weight is just a value; no "goal weight" praise; no comments on body size.
11. **No placeholder answers for required choices (D18):** never offer "Not sure" / "Unknown" for a required
    classification (e.g. which meal a symptom followed); disable Save with a reason until a real choice is made.
    Optional questions offer no "Not sure" either; they are simply left unanswered.

---

## 10. Capture → report alignment

| Captured (where) | Used later (where) | Notes for spec/architect |
|---|---|---|
| MealItem food, prep, qty, unit, % eaten, brand (Log meal) | Food detail evidence; tolerance table by stage & prep (v3); goal metrics (meals/day, protein, fiber) | Stage at `eatenAt` derived from stage history, not stored on meal (or snapshot — architect). % eaten affects protein/fiber/fluid sums. |
| `isFluid` + volume units (Log meal/drink) | Today Fluids tile; check-in fluid total; Fluids trend; fluids goal | Count units need a volume per unit to sum (e.g. 1 piece of ice pop?). Non-volume fluid items count 0 ml + flag "not counted" (open Q). |
| Reaction `mealIds`, `notFoodRelated`, symptom, severity, onset (Log symptom) | Food detail "symptoms after"; tolerance table; symptom-free streak goals; reintroduction goals | Explicit links only (D18). Window from Preferences (suggestions only). |
| DailyHealth scales, sleep, bowel/ostomy, weight, temp, fluids (Check-in) | Trends; red-flag (temp, no BM/gas N days); habit & milestone goals | One record per local date. |
| DietStageEntry (Stage) | Stage badge; stage markers in trends; per-stage breakdowns; milestone goals; stage notes | |
| Alert (stage notes, care prompts) | Notes & prompts inbox; meal detail; export | |
| Food `tolerance` (Food detail) | Foods list, tolerance table, reintroduction follow-up | User-set only. |
| ExerciseSession (v2) | Active-minutes tile, trends, habit goals | |
| Goal + evidenceIds (v2) | Goals list, confirm screen, export | |

---

## 11. Decisions the spec-writer / architect must honor (and rule conflicts)

| # | Decision | Impact |
|---|---|---|
| D-1 | **Bottom nav fixed from v1:** Today · Journal · (+) Add · Progress · More. Progress segments: Stage, Foods (v1) → + Goals (v2) → + Reports (v3). | Scaffold (001) builds the 5-slot nav and Progress segmented shell. |
| D-2 | **Routes** per §4.2; only opaque IDs and ISO dates in URLs; generic `document.title`. | Privacy rule compliance. |
| D-3 | **Drink = Meal with `mealType=drink`**, entered via a separate "Drink" tile. | No new entity. |
| D-4 | **Multi-symptom selection** in one form saves one `Reaction` per symptom sharing `observedAt`/`mealIds`/`notFoodRelated`. Recommend adding an optional `entryGroupId` so the UI can edit them together. | Data-model addition (architect). |
| D-5 | **Bleeding** symptom added to "Pain & surgical site" group. D9 omits it but D10 requires it as a red-flag trigger. **Confirmed by the user 2026-10-24 (D17).** | Symptom reference data (`pain_site.bleeding`). |
| D-6 | **Ostomy output** needs structure: `bagEmptiedCount?`, `consistency?` (watery|thick|paste|formed), `volumeMl?`. Data model has only `ostomyOutput?`. | Spec 006 / data model. |
| D-7 | **Vomiting count** field on Reaction (`count?`, shown when Vomiting chosen) to evaluate "repeated vomiting". | Data-model addition. |
| D-8 | **Care team phones are plain selectable text, never `tel:` links**, in red-flag prompt and elsewhere, to honor "no call button". | Confirm with user (a tel link may be wanted outside the prompt). |
| D-9 | Red-flag notice shown **after save** as a light, **non-modal, dismissible inline notice** (one short line per rule, ✕ to dismiss); stays at top of Today until dismissed (`readAt`). Revised 2026-10-24 (D17; was a blocking sheet). | Spec 005/006. |
| D-10 | Stage notes shown **inline before save** but **Alert created only on save**; removed items don't create alerts; editing re-evaluates. | Spec 004. |
| D-11 | v3 AI refinement stored as a **separate Alert** (`source=ai`) linked to the same item; UI shows refined text with "Show basic note". | Spec 011 / ADR. |
| D-12 | Goal status `missed` is **displayed as "Ended"**; `pending_confirmation` as "Ready to confirm". | Display mapping only. |
| D-13 | **Day counter:** surgery date = Day 0 ("Day 12 since surgery"); discharge date = "Day N at home". | Spec 002. |
| D-14 | **Default linking window 6 h, user-adjustable 4/6/8/12 h** in Preferences (proposal for Q3). | Spec 005. |
| D-15 | Reaction linking is **required**: link ≥ 1 meal (window suggestions or "Earlier meal…") or choose **Not food-related** (`notFoodRelated=true`, `mealIds=[]`). "Not sure" removed 2026-10-24 (D18). | Spec 005, correlation (explicit links only). |
| D-16 | `percentEaten` unset by default = "not recorded"; how reports treat unset (assume 100%?) is open (Q-UX-3). | Spec 004/010. |
| D-17 | Tolerance label **"Avoid for now"** in UI (stored `avoid`). | Copy only. |
| D-18 | Destructive actions may use `--danger` (muted brick); no red anywhere for health values. | Consistent with ux rule. |
| D-19 | Meal-type defaults by time of day per F3 table. | Spec 004. |
| D-20 | Import offers **Replace** (default) or **Merge (skip duplicates by id)**, with "back up current data first" default on. | Spec 007 — merge semantics need architect. **Superseded (spec 007, ADR-0006 rev 2):** the second mode is "Combine with what's here (newer version of each entry wins)" — last-writer-wins by `updatedAt`. |
| D-21 | Touch targets **48 px** (stricter than 44 px rule). Minimum text 16 px except chart ticks/badges at 14 px (never sole carrier of meaning). | Small deviation for ticks — flag in review if unacceptable. |
| D-22 | Check-in autosaves per field; "Done" just returns. Red-flag evaluation for check-in runs on Done (or on leaving the screen). | Spec 006. |

No conflicts with `health-data-privacy.md` were introduced. The only rule-adjacent deviation is D-21 (14 px chart
ticks).

---

### 11.1 Deltas from spec 002 for the UX owner to absorb (2026-10-24)
Proposed by spec 002 or made while building it; listed here for review, not yet folded into the sections above.
1. **Future surgery date blocks** with "Surgery date can't be later than today." (replaces "allowed with note" in
   §6.1 `/setup/surgery`; data-model rule, OQ-002-2).
2. **"Tracking sections"** group in `/more/preferences` (§6.12): one switch per optional module (Bowel movements,
   Ostomy output; later modules as released), hint "Turning a section off hides it from check-ins. Entries you already
   logged stay and are still exported." (OQ-000-11).
3. **Care-team Today card** "Add your care team so their numbers are at hand." [Add] [Dismiss], one setup card at a
   time after the surgery-date card (§6.2, spec 002 AC38).
4. **"Day 0 at home"** on discharge day (OQ-002-3).
5. **`/more/profile` is full-screen** (no bottom nav) so its sticky **Save profile** bar stays visible; after Save,
   `/more` shows one snackbar: "Profile saved." plus, when ostomy changed, "Check-ins will now ask about … Past
   entries stay as they are."
6. **Draft offer on `/more/profile`:** "Continue your profile edits from <time>?" [Continue] [Discard].
7. **`/more/care-team`** uses an inline add/edit form (Save / Cancel) and text buttons Edit · Move up · Move down ·
   Delete per card; empty state "No one added yet. Add the people you may want to reach."
8. **Care-team form messages** (no UX copy existed): "Add a name (up to 80 characters).", "Choose a role.", "Add the
   role (up to 60 characters).", "Add a phone number (3–30 characters).", "Use digits, spaces and + ( ) - only.",
   "Add at least 3 digits."
9. **Temporary:** until spec 003's stage picker lands, `/setup/stage` shows "Choosing a diet stage arrives in a later
   update. You can skip this step for now." with Next disabled ("Pick a stage, or skip for now."), and `/setup/done`
   omits the "Diet stage" line (user decision 2026-10-24).
10. **"Restore from a backup"** on `/welcome` stays hidden until spec 007 contributes the import route.

## 12. Open questions

| # | Question | Owner | Proposed default |
|---|---|---|---|
| Q-UX-1 | Final red-flag thresholds and wording per trigger (= grill Q1). | User | **Resolved 2026-10-24 (D17):** proposed thresholds adopted; light inline notice, wording §6.6 |
| Q-UX-2 | Is a `tel:` link acceptable anywhere (e.g. Care team screen), or plain text everywhere? | User | Plain text everywhere (D-8) |
| Q-UX-3 | How reports/sums treat unset `percentEaten`. | Spec 004/010 | Treat unset as 100% for sums; show "amount eaten not recorded" in detail |
| Q-UX-4 | Fluid counting for non-volume units (piece, serving, bites, sips) — per-food ml-per-unit? | Spec 004 | Food stores optional `mlPerUnit`; otherwise not counted, shown "not counted toward fluids" |
| Q-UX-5 | Confirm "Bleeding" symptom and placement (D-5). | User | **Resolved 2026-10-24 (D17):** confirmed, Pain & surgical site group |
| Q-UX-6 | Should exercise "pain during ≥ 8" trigger the care prompt? | Spec 008 | Yes, same as pain rule |
| Q-UX-7 | Draft retention period. | Spec 001 | Keep until saved/discarded; prompt on reopen; no silent expiry |
| Q-UX-8 | CSV export shape: one zip of per-entity CSVs vs one flat CSV. Zip may need a dependency. | Architect | Per-entity CSVs in a zip |
| Q-UX-9 | Editing/deleting a stage-history entry: how neighbor ranges adjust. | Architect, spec 003 | Neighbors snap to keep a continuous timeline; one open entry |
| Q-UX-10 | Do stage notes consider constraints in v1 (= grill Q5)? UI supports a constraint note variant: "You listed lactose as an intolerance." | Spec 004 | Yes, as separate sentence in same note |
| Q-UX-11 | Should "Not sure"-linked symptoms count in the tolerance %? | Spec 010 | **Resolved 2026-10-24 (D18):** "Not sure" removed; only explicit links count |
| Q-UX-12 | Would the user like an HTML clickable prototype of F3/F5/F7 to test the ≤ 30 s target on their phone before build? | User | Offer after spec 004 |
