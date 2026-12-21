# Code review — 005 Reactions

Date: 2026-10-26 · Reviewer: `code-reviewer` skill · Scope: `git diff main...HEAD` on `feat/005-reactions`
(128 files, +7,874 / −141; 34 commits, phases 0 and A–E) · Intent: `docs/specs/005-reactions.md`,
`docs/plans/005-reactions-plan.md` · Criteria: `.claude/rules/*.md`

Each finding below was checked against the code, and SF-1 was also reproduced with a throwaway Vitest probe (deleted,
not committed).

User decisions respected (not findings):
- A symptom removed by a group edit is soft-deleted together with its red-flag alert (same `deletedAt`, 2026-10-26).
- Built-in symptom labels appear in lower case in the severe-pain note (`SEVERE_PAIN_SYMPTOM_NAMES`).
- The plan-gap default: the form returns to Today after save, where the notice is shown.

Files changed outside 005's own: only intended integration points. These are the module contributions, the Today
notice slot, the meal ⋯ menu and detail sections, the settings hide/unhide symptom methods, multi-id
`AlertService.markRead`, the alerts repository red-flag queries, the meals repository suggestion and earlier-meal
queries, the evidence tests, and the golden fixture. The rest are line-wrap changes in `app/modules.ts`.

## Verdict: Approve with nits

There are no blocking findings. Red flags come only from static rules: one constants module of thresholds, rule
evaluation in pure domain code, and a `RedFlagProvider` typed `id: 'static'` with a `test-d` check that no other
provider fits. They are evaluated synchronously inside the save transaction, with the 48 h recency guard and dedup per
(rule, local day). The notice is non-modal, `role="status"`, has no `tel:` link and needs Dismiss. Reactions satisfy
the 004 evidence contract (`mealIds`, `notFoodRelated`), and only explicit links count. Group edits, deletes and
restores cascade alerts with one shared `deletedAt`. The main should-fix is a gap between the spec's
"delete removes the alert" rule and per-day dedup, which can leave a logged red-flag symptom with no note.

### Check results
| Check | Result |
|---|---|
| `npm ci` | OK |
| `npm run lint` | Pass — 0 warnings; 20/20 boundary tests |
| `npm run lint:copy` | Pass — 19 files (includes `domain/alerts/messages.ts`) |
| `npm run typecheck` | Pass (includes `red-flag-provider.test-d.ts`) |
| `npm test` | Pass — 184 files, 1,446 tests |
| `npm run build` | Pass |
| Chromium E2E `--project=mobile-390 --project=mobile-360` | Pass — 138/138, including `reaction-log.spec` (tap counts), `reaction-offline.spec` (offline red-flag notice), axe on the reaction form and care notice, and the expected-fail network-guard self-test |

### Blocking
None.

### Should fix
1. **[src/application/reactions/reaction-service.ts:248-254 with :335-345] Deleting the reaction that created a
   red-flag alert removes the day's only note, even while another live reaction that day still qualifies.** Dedup
   gives one alert per (rule, local day), and that alert's `relatedId` is the *first* qualifying reaction. A later
   qualifying reaction that day creates nothing (AC30). `delete()` then soft-deletes the alerts of the deleted
   reaction (B6 "Deleting the triggering entry soft-deletes the Alert"), and nothing re-evaluates the others.
   **Failure (reproduced):**
   1. Log fever at 10:00 (alert created).
   2. Log fever again at 13:00 (dedup: no new alert; the notice re-shows the unread one).
   3. Delete the 10:00 entry, for example as a duplicate.

   Result: 0 live fever alerts, while a live fever reaction exists for that day. The Notes & prompts inbox no longer
   records the red flag. In 006 the same happens when a fever *reaction* is deleted while the day's check-in
   temperature is ≥ 38 °C, because the dedup key is shared.
   **Fix (needs a spec decision):** on delete, re-run the reaction rules for the remaining live entries of that
   `localDate` and either re-point the alert's `relatedId` to one of them or create a replacement (no notice). Or keep
   the alert while any same-day trigger remains. Add a service test.
2. **[src/test/fixtures/export/v1.json] The "kept forever" golden file was edited in place.** `testing.md` says golden
   exports are kept forever. The 005 rows were added to the existing `v1.json` (`reactions`, `customSymptoms`, a red
   flag), and an existing row changed: `settings.hiddenSymptomCodes` went from `[]` to a value. The 004 golden test
   had to filter to keep passing. Each later spec that edits this file weakens what "an older v1 file still imports"
   proves.
   **Fix:** keep `v1.json` as of 004, and add `v1-reactions.json` (or a cumulative `v1-005.json`) for the new rows.

### Nits
- [src/application/reactions/reaction-service.ts:216-238] Undo of a delete restores the old alert even if, within
  the 10 s Undo window, a new alert was created for the same `dedupKey`. Example: delete a fever entry, log fever
  again the same day, then tap Undo. This leaves two live alerts for one (rule, day). Skip restoring an alert when a
  live one with its `dedupKey` exists.
- [src/domain/alerts/red-flag-rules.ts:103-116] The vomiting window ends at the *saved* entry's `observedAt`. A
  backfilled earlier entry can complete a 24 h total of ≥ 3 that no rule run ever sees. For example: log 10:00 ×1,
  then backfill 09:00 ×2, which gives a window `(…, 09:00]` total of 2. This matches the spec text. Consider also
  evaluating the window that ends at the latest vomiting entry within 24 h.
- [src/repositories/dexie/alerts-repository.ts:43-47] `findLiveByDedupKey` scans every red-flag alert, which is fine
  at the expected volume (documented). `listUnreadRedFlags` runs as a live query on Today. Both are cheap.
- [src/repositories/dexie/reactions-repository.ts:26-32] A group is found by an exact `observedAt` plus
  `entryGroupId`. This is correct while edits move every member together. A 007 merge that changes one member's
  `observedAt` would split the group silently. The 007 import should keep groups consistent, or the repository could
  look up by `entryGroupId` alone (not indexed; scan the day).
- [src/features/meals/components/MealTimelineRow.tsx:26-29] Contributed meal-menu items are buttons with
  `ui-button--secondary`. Check them for the 44 px target and that the label contains the visible text (axe runs on
  the reaction form and care notice, not on the meal ⋯ sheet).

### What's good
- **Safety:** wording appears only in `messages.ts` and follows "Noted: … Consider mentioning it to your care team."
  There are no instructions or diagnosis, and contacts are shown live on the detail only. Thresholds live in
  `RED_FLAG_THRESHOLDS` (8/10 pain, 38.0 °C or 100.4 °F, 3 vomits in 24 h). Backfills older than 48 h never prompt.
  Several rules make one notice in rule order, and Dismiss marks all of them read.
- **Data:** strict schemas with link-state refinements (no "not sure" state, D18). `localDate` is derived. Shared
  group fields are applied in one transaction. Links to meals deleted later are kept (AC37). Custom symptoms resolve
  against built-in labels and live customs by `nameKey`.
- **Transactions and events:** reads (meals, the vomiting window, dedup) happen inside the save transaction. Events
  `reaction.saved|deleted|restored` are emitted after commit, per member.
- **Extensibility:** the `mealMenuItems` and `mealDetailSections` contribution types keep meals free of imports from
  reactions.
- **Tests:** a full rule table (thresholds at the boundary, recency, ordering, dedup), group-edit cascades, window
  setting effects, and E2E tap counts plus an offline red-flag notice.

## Follow-up (2026-10-26)
Both should-fix findings are fixed, each with failing tests first and one commit each. No other nits were addressed
except the Undo-duplicate nit, which the SF-1 decision covers.

| Finding | Commit | Fix |
|---|---|---|
| SF-1 — deleting the entry that carries a day's red-flag alert removed the only note | `ebfe64f` `fix(005-review): re-home a day's red-flag alert…` | User decision 2026-10-26. When the entry leaves the day (delete, or a group edit removes the symptom) or an edit means it no longer meets the rule, the day's rule is re-checked over the other live entries, oldest first. The same Alert moves to the first one that qualifies: same `dedupKey`, `status`/`readAt` and stored message kept, no new notice. With none, a deleted or removed entry's Alert is soft-deleted with it, and an edited entry's Alert stays (AC35). Undo of a delete skips any red-flag Alert whose `dedupKey` already has a live Alert, so there are never two per rule and day (this also fixes the Undo-duplicate nit). Generic helpers `findRehomeHit` and `localDateOfRedFlagKey` in `domain/alerts/red-flag-rules.ts` are for 006's check-in rules. Spec 005 B6, AC35 and AC36 are updated. Tests: 4 service cases in `reaction-service.update.test.ts` and helper unit tests. |
| SF-2 — the golden `v1.json` was edited in place | `bcfe17d` `fix(005-review): keep golden v1.json unchanged…` | `src/test/fixtures/export/v1.json` and `golden-v1-004.test.ts` are restored to their main-branch content. The 005 rows now live in a new cumulative `v1-005.json` (the 004 file plus the 005 rows). `golden-v1-005.test.ts` checks the round trip, that the 004 rows are unchanged, and the 005 rows. SCHEMA_HISTORY and the plan notes are updated. |

Re-run after the fixes: `npm run lint` passes (0 warnings, 20/20 boundary tests), `lint:copy` passes (19 files),
`typecheck` passes, `npm test` passes (184 files, 1,453 tests), `npm run build` passes, and Chromium E2E
(`mobile-390`, `mobile-360`) passes 138/138. WebKit is not available in this environment.
