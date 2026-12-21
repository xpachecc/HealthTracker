# ADR-0007 — Meal aggregate with embedded items; every item links a Food
Status: Accepted · Date: 2026-10-24 · Related: D4, D7, D8, D14, ADR-0009, DATA_MODEL §3.4–3.6

## Context
Meals have 1..n items. Correlation, tolerance evidence, and reintroduction goals all ask "meals containing food X".
Stage notes attach to individual items. Free-typed names ("Greek yogurt", "greek yoghurt") would fragment statistics.

## Decision
- **Meal is the aggregate root**; `items: MealItem[]` are embedded in the meal row (atomic save, single sync unit).
- Each `MealItem` has its own `id` (Alerts reference it via `relatedType: 'meal_item'`, `relatedParentId: mealId`).
- **Every item has a `foodId`**: `FoodService.resolveOrCreate(name, brand)` matches by normalized `nameKey` (+brand)
  or creates a Food (`tolerance: 'not_tried'`). The item also snapshots `foodName`/`brand`.
- `Meal.foodIds` (distinct item food ids) is maintained by the repository and indexed multiEntry (`*foodIds`).
- Seeded catalog foods carry `seedKey` so later app versions can update seed content without clobbering user edits.

## Consequences
- + "Meals with food X" is an index lookup; correlation keys on stable ids.
- + Renaming a food keeps history readable (snapshot) and statistics intact (id).
- − Duplicate foods can still occur (typos); a future "merge foods" tool rewrites item `foodId`s (spec + migration).
- − Item-level queries scan the meal's items in memory (≤ 30 items; negligible).

## Alternatives considered
- **Separate `mealItems` table** — finer queries but multi-table transactions, orphan risk, and harder merge.
- **Name-only items (no Food link)** — fragments statistics; tolerance status (D4) needs a Food anyway.

## Amendments
- 2026-10-24 (rev 2) — **Meals do not store a diet stage.** "Stage at meal" is derived with `stageAt(eatenAt)`, so
  stage-history corrections flow into displays, evidence and breakdowns; Alerts keep a `stageCode` snapshot of what
  was shown. Resolves spec 003 OQ-003-5.
- 2026-10-24 (rev 2) — Seed foods use **fixed UUIDs** (plus `seedKey`) so independent installs merge them by id
  (spec 004 DM-004-7). Foods gain `hiddenAt` and `mlPerUnit`; items snapshot `mlPerUnit`; preparation code `as_is`
  added; category/tag vocabularies finalized (DATA_MODEL §2).
