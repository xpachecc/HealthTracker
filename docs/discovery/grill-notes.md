# Discovery — Grill Session Notes
Started: 2026-10-24 · Facilitator: grill-me-skill · Status: Complete (2026-10-24) — feeds specs 001–010

## Decisions

### D1 — Diet stages (user-provided)
A selectable control with 7 stages. Each has a description, key foods, and purpose (store as reference content, shown in-app):
1. NPO (Nothing by Mouth) — no food, liquid, or oral meds; GI rest; IV hydration.
2. Clear Liquid — water, clear broths, plain gelatin, pulp-free juice (apple, white grape), ice pops, herbal tea, electrolyte solutions.
3. Full Liquid — clear liquids + milk, yogurt drinks, smooth strained soups, refined hot cereals, ice cream, pudding, milkshakes, oral supplements (Ensure/Boost).
4. Pureed — blended cooked meats, smooth mashed potatoes, pureed veg/fruit, smooth yogurt, strained legumes.
5. Mechanical Soft / Soft Foods — ground/chopped meats with gravy, soft fish, scrambled eggs, well-cooked soft veg, canned fruit w/o skins/seeds, soft pasta, rice, bananas.
6. Low-Residue / Low-Fiber (when applicable) — <10–15 g fiber/day; refined breads/pasta, white rice, tender meats, peeled seedless cooked veg, well-cooked fruit w/o skins. Common after lower GI/colorectal surgery.
7. Regular / Advanced — balanced standard diet.

Post-surgical tips (reference content): 5–6 small meals/day; protein at every stage; fluids between meals rather than during.

Rules:
- Stage history: record when each stage was entered and when it ended (graduated or changed).
- Not restricted to order: user can jump to any stage and regress to an earlier one.
- Stage changes are advanced by the physician (the app records them; it doesn't decide them).

### D2 — Stage check on food entry
- When a logged food isn't typical for the current stage, show a gentle informative note; never block saving.
- The note is stored as an **alert** record (linked to the meal item) for the user to review later.
- **Hybrid AI**: built-in rules (catalog foods tagged with earliest typical stage) give an instant offline note;
  when online, the Claude API refines it. Sent data is limited to food name, preparation, and current stage —
  no symptoms, dates, or identity. Uses the user's own API key stored on the device.
- ⚠ Requires updating `health-data-privacy.md` (currently "no network calls") + an ADR.

### D3 — Reaction ↔ meal linking
When logging a reaction, suggest meals from the last ~6 hours; user taps likely meal(s) or "not sure".
Correlation also uses timing. *Revised (D18): "not sure" removed — the user must link ≥ 1 meal (incl. an "Earlier
meal…" picker) or mark it "Not food-related"; correlation uses explicit links only, no timing.*

### D4 — Food tolerance status
Per food: Tolerated / Caution / Avoid / Not tried yet. **User sets it**; the app shows evidence
(times eaten, reactions that followed, by stage).

### D5 — Users & devices
Single user, one phone. Local storage; file export for backup and for the doctor.

### D6 — Patient profile (first-run setup)
Captures the patient scenario and switches modules on/off:
- Surgery details: procedure type (e.g. LAR, colectomy, APR, Whipple, hysterectomy, other), **surgery date**,
  **hospital discharge date** → app shows "day N since surgery / since discharge".
- Ostomy details: none / colostomy / ileostomy / temporary (planned reversal date). Ostomy module only when applicable
  (e.g. "LAR, no ostomy" → bowel tracking instead).
- Diet constraints: allergies, intolerances (e.g. lactose), preferences — also feed the stage-check note.
- Care team contacts: names, roles, phone numbers (shown in red-flag prompt and export header).
- Profile is editable later (e.g. ostomy reversal).

### D7 — Nutrition
- Auto-count meals per day and fluid intake from logged drinks (supports "5–6 small meals" and hydration tips).
- Protein grams optional: entered manually on an item or stored on a saved food. (Fiber grams optional the same way —
  useful for the Low-Residue stage.) No nutrition database lookup in v1.

### D8 — Quantity
Units: cup, tbsp, tsp, oz, fl oz, g, ml, piece, serving, bites, sips. Optional "% eaten" (served vs eaten).

### D9 — Reaction symptoms (all four groups + custom)
- Upper GI: nausea, vomiting, reflux/heartburn, early fullness, loss of appetite.
- Lower GI: bloating, gas, cramping, diarrhea, constipation, urgency, incontinence/clustering (LARS).
- Pain & surgical site: abdominal pain, incision pain, pain location.
- Systemic: fatigue, dizziness, sweating/rapid heartbeat after eating (dumping), fever.
- User can add custom symptoms.

### D10 — Red-flag entries
Fever, repeated vomiting, severe pain (≥ 8), bleeding, no bowel movement/gas for a set number of days →
**prompt only**: fixed, reviewed, calm wording advising contact with the care team. No call button, no AI, no diagnosis.
Logged as an Alert. Thresholds defined in the spec. *Final (D17): light, dismissible inline notice after save;
thresholds adopted as v1 defaults; not a release blocker.*

### D11 — Daily check-in
- 0–10 scales: overall feeling, energy, pain, mood, appetite.
- Sleep: hours + quality.
- Bowel (BM count, Bristol type, gas passed y/n) or ostomy output if enabled.
- Body: weight, temperature; fluid total auto-summed from logged drinks (editable).

### D12 — Exercise
Manual entry with presets: walk, PT exercises, stretching, stairs, breathing exercises (+ custom).
Fields: duration, intensity 1–5, steps (optional), how it felt, pain during/after. No health-app import.

### D13 — Goals (all four types, auto-evaluated)
- Habit/target (e.g. walk ≥ 20 min on 5 of 7 days; ≥ 1.5 L fluids daily; 5 meals/day; protein ≥ 60 g).
- Symptom-free streak (no reaction ≥ severity 5 for 14 days). *Final (D17): 14 **logged** days.*
- Food reintroduction (eat food X N times with no reaction ≥ threshold). *Final (D17): N times **in a row**.*
- Milestones (reach a diet stage, weight target, steps target). *Final (D17): stage X or any later stage.*
When the evaluator sees a goal met → **ask the user to confirm** ("Looks like you met this — confirm?") showing the
supporting entries. Confirmed → Met with date. A confirmed reintroduction goal offers to set the food's status.

### D14 — Reports
- Food tolerance table: per food — times eaten, % followed by a reaction (explicitly linked, D18), avg severity,
  broken down by stage and preparation, user's status. Sample size always shown; wording = observation.
- Trends over time: daily scales, weight, fluids, bowel/ostomy, exercise minutes, with stage changes marked.
- Raw export: CSV + JSON of everything; JSON import for restore.
- Not in scope now: doctor-visit PDF summary.

### D15 — Reminders
None. No notifications in any release for now.

### D16 — Release plan
- **v1 MVP (log-first)**: scaffold, patient profile, diet stages + history, meal log with rule-based stage notes,
  reactions with meal suggestions, daily check-in, food status, JSON/CSV export + import.
- **v2**: exercise log, goals with evaluator + confirm.
- **v3**: reports (tolerance table, trends), AI-refined stage notes (hybrid, minimal data).

### D17 — Final answers (2026-10-24)
Binding user answers that close Q1 and the goal-rule questions raised by specs 005/006/009.
1. **Red flags are light and not a release blocker.** The MVP is for the user's personal use. The proposed
   thresholds are the final v1 defaults: fever ≥ 38.0 °C / 100.4 °F (check-in) or the Fever symptom; vomiting ≥ 3
   times in 24 h; pain ≥ 8 (pain-group symptom or check-in); bleeding at any severity; no BM and no gas on 3
   consecutive check-in days (bowel) or 0 ostomy emptyings and no gas on 1 day (ostomy). All values live in one
   constants module (`RED_FLAG_THRESHOLDS`) so they can be tuned later. Presentation: a brief, calm, dismissible,
   **non-modal inline notice** shown after save (no modal sheet, no blocking), one short line per rule, e.g. "Noted:
   bleeding. Consider mentioning it to your care team." Still stored as an Alert (`kind: red_flag`, `source:
   static`), never AI, no call button.
2. **Bleeding symptom confirmed** — `pain_site.bleeding` in the Pain & surgical site group (closes UX D-5 / Q-UX-5).
3. **Goal rules:**
   a. Symptom-free streaks count **only logged days**. A logged day is a local date with ≥ 1 live meal or drink,
      reaction (any symptom, severity or link state), daily check-in row, or exercise session. Days with none of
      these are skipped — they neither extend nor break the streak. Copy: "12 of 14 logged days without a symptom at
      5+".
   b. Food reintroduction = eat the food **N times in a row** with no qualifying reaction (severity ≥ threshold).
      Eatings are ordered by `eatenAt`; a qualifying reaction linked to that eating resets the run to 0 ("Not sure"
      handling superseded by D18 — explicit links only). "Not food-related" reactions and reactions linked only to
      other meals never reset. Copy says "in a row" everywhere ("2 of 3 in a row").
   c. Milestone "reach stage X" is met when the current stage's `order` ≥ X's `order` (jumping past X counts; no
      "exactly this stage" option).

### D18 — Follow-up answers (2026-10-24)
1. **Exercise-only days count as logged days** for symptom-free streaks — confirmed (closes 009 OQ-11).
2. **"Every entry should have data. 'Not sure' is not data."** — the "Not sure" reaction-link option is removed
   everywhere. *Coordinator's recorded interpretation:* a reaction must either link to ≥ 1 meal (suggested from the
   360-min window, plus an "Earlier meal…" picker for any older meal) or be explicitly marked "Not food-related"
   (an explicit classification is data); Save is disabled until one is chosen. `Reaction.linkUnsure` is replaced by
   `notFoodRelated: boolean` (`notFoodRelated ⇔ mealIds = []`; no existing field held this — it was encoded as
   `mealIds = []` + `linkUnsure = false`). Correlation (ADR-0009 rev 3, spec 010), food evidence (004) and
   reintroduction resets (009) use **only explicit meal links** — no timing-only attribution; a qualifying reaction
   resets the in-a-row run only for foods in the meals it is linked to (closes 009 OQ-9, 010 OQ-1). The 010 "count by
   timing" toggle is removed. Principle added to UX §9 and data rules: no "unknown / not sure" placeholder values for
   required choices (optional questions offer no "Not sure" either — leave them unanswered instead).
3. **Regressing below the target stage before confirming** a "reach stage" goal returns it to not met (`active`) —
   confirmed (closes 009 OQ-10).

### D19 — Login and syncing between devices (user answers, 2026-12-23)
Changes D5 ("single user, one phone, local storage"): still a single user, now on several devices. Not built, and no
spec yet.
1. **Purpose:** log and see the same entries on several devices.
2. **Who:** one account, for the user only. No public sign-up, invitations, or sharing.
3. **Online privacy:** entries are encrypted on the device before upload, so the hosting service can't read them.
4. **Sign-in:** email and password. A recovery code covers a forgotten password.
5. **Sign-in is optional:** the app keeps working without it, offline too. Signing in turns on syncing.
6. **Lock:** a privacy screen after 15 minutes away, opened with a short PIN, or Face ID / Touch ID where supported.
   It keeps out casual viewers. It does not encrypt entries stored on the device.
7. **Conflicts:** entries from all devices are kept. If the same entry changed in two places, the latest change wins.
8. **Sign out:** ask, with "Keep on this device" as the default. "Remove from this device" only once everything has
   synced.
9. **Hosting:** a managed service, chosen after comparing providers and prices.

*Assumptions, not confirmed by the user:* the lock is only offered when signed in; a forgotten PIN is reset by signing
in with the password; on first sign-in, entries already on the device are kept and uploaded; the Claude API key is
never synced; "Delete all my data" also deletes the online copy.

*Conflicts with existing rules, to settle before building:* ADR-0001 (no backend), ADR-0012 and the content security
policy (one permitted network origin), the data location section of `health-data-privacy.md`, CLAUDE.md "Data stays on
the device", and the Welcome text "Everything stays on this phone. No account, no cloud."

### D20 — Cloudflare for hosting, sign-in, and storage (user answers, 2026-12-23)
Changes D19 items 4 and 9.
1. **Service:** Cloudflare, on the user's own free account. It hosts the app, signs the user in, and stores the
   encrypted data.
2. **Sign-in:** a one-time code by email (Cloudflare Zero Trust), plus a separate encryption password typed once on
   each new device. The recovery code covers a forgotten encryption password.
3. **Location:** the database is restricted to the United States.

## Open questions (for specs)
| # | Question | Owner | Resolution |
|---|---|---|---|
| Q1 | Exact red-flag thresholds (temp °F/°C, days without BM/gas, vomiting count) and final prompt wording | User (+ care team) | **Resolved 2026-10-24 (D17)** — proposed thresholds adopted as v1 defaults; light inline notice; not a release blocker |
| Q2 | Seed food catalog: which foods ship pre-tagged with earliest stage? Start from the key-food lists in D1? | spec 004 | |
| Q3 | Reaction linking window default (6 h?) and whether user can change it | spec 005 | Resolved in spec 005 (6 h default, 4/6/8/12 h); window now drives suggestions only (D18) |
| Q4 | Where the Claude API key is stored and how the user enters/removes it; what happens on API error | ADR (v3) | Resolved — ADR-0012 |
| Q5 | Does the stage note also consider diet constraints (allergies/intolerances) in v1 rules? | spec 004 | |
