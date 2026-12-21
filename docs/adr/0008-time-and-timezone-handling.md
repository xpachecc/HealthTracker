# ADR-0008 — Time, timezone, and local-date handling
Status: Accepted · Date: 2026-10-24 · Related: coding-standards.md, ADR-0003

## Context
"Days" drive check-ins, goals ("5 of 7 days"), trends, and "day N since surgery". Windows (reaction linking, onset)
span hours. Meals near midnight, DST changes, and travel must not move entries between days or break windows.

## Decision
- Instants are ISO 8601 UTC strings with ms; every entity stores `tz` (IANA) at entry time.
- Timed entities store a derived **`localDate`** (`YYYY-MM-DD`) computed in `domain/dates/local-date.ts` from
  (instant, tz) using `Intl`; it is indexed and is the canonical "day" of the entry; recomputed when the instant is edited.
- Date-only concepts (surgery/discharge dates, DailyHealth date, goal start/end, reversal date) are stored as
  `LocalDate` strings and never converted through UTC.
- Hour windows use instant arithmetic (DST-safe); day windows iterate `LocalDate`s.
- `Clock` is injected (`now()`, `tz()`); domain code never calls `Date.now()`.
- Library: `date-fns` v4 + `@date-fns/tz` for arithmetic/formatting; `Intl` for zone resolution.

## Consequences
- + Day membership is stable under DST and travel; queries by day are index lookups.
- + Fully testable with fixed clocks and synthetic zones.
- − A meal logged while traveling stays on its original local day (desired for a journal); display shows the entry's
  zone when it differs from the device's.
- − `localDate` is denormalized; invariant enforced by repositories and recomputed on import.

## Alternatives considered
- **Store local time only** — ambiguous at DST transitions, breaks windows.
- **Compute day from UTC at query time with current zone** — history reshuffles after travel; not indexable.
- **Temporal polyfill** — good API but large and still stabilizing; revisit when native.

## Amendments
- 2026-10-24 (rev 2) — Day counters: `calendarDaysBetween(surgeryDate, today)`; **surgery day = Day 0** (UX D-13,
  spec 002), likewise discharge day = "Day 0 at home". Past-date diet-stage starts map to the first existing instant of
  that local date in the entry zone (spec 003).
