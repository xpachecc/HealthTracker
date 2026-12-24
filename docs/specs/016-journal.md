# 016 — A working Journal: look back and add to any day

| Status | Approved by | Approved on | Size |
|---|---|---|---|
| Approved | User | 2026-12-24 | Medium |

Medium: it adds one screen's worth of content and changes where forms return to. Stored data does not change.

Mockup: [016-journal-mockup.html](../ux/016-journal-mockup.html) (four screens, light and dark, made-up data).

## Problem and outcome
- Problem, and who has it: the app's owner opened Journal and couldn't find how to create an entry. The tab always says
  "Your entries will appear here, grouped by day", even when there are entries. Past days can't be seen anywhere, and a
  check-in for a past day can't be reached by tapping, although the user guide says it can.
- Result we want: the owner can look back at any day, and add or correct an entry on it.
- How we'll measure it: the owner finds yesterday's entries, and adds a forgotten meal to a past day, without help.

## Scenarios
**Main success**
- Given entries on several days
- When the person opens Journal and taps Yesterday
- Then they see that day's meals, drinks, symptoms, and check-in, and can open or edit each one

**Variations**
- V1: On a past day they tap Add, then Meal. The menu and the form name that date. After Save they are back on that
  day, and the meal is listed.
- V2: They forgot a whole day. It isn't in the list, so they tap "Another day", pick the date, and add to it.
- V3: No entries at all: Journal says so, and offers Add an entry.
- V4: More than 30 days with entries: the newest 30 show first, then "Show earlier days".
- V5: Only a check-in, or only a stage change, on a day: the day is still listed.

**Failures and edge cases**
- E1: The last entry on a day is deleted -> the day leaves the list, and Undo brings both back.
- E2: An entry's date is edited -> it moves to its new day, and both days' counts change.
- E3: A half-finished meal is waiting -> the app asks "Continue your meal?" as it does today. Continuing keeps the
  draft's own date. Starting new uses the day the person came from.
- E4: Saving fails -> the existing message shows, the form stays filled in, and the date is kept.
- E5: The person changes time zone -> an entry stays on the day it was logged for.
- E6: A future date -> it can't be picked. An address with a future or invalid date shows the Journal list.
- E7: Offline -> everything works.
- E8: The list can't be read -> a message with Try again, never the "nothing here" text.

## Requirements
**Journal list**
- FR-1: Journal must list each day that has an entry, newest first. Today is always first, even without entries.
- FR-2: Each day must show its date, what was logged ("3 meals · 2 drinks · 1 symptom"), "Checked in" if there is a
  check-in, and the diet stage on that day. On a day the stage changed, the change shows instead ("Moved to Soft foods").
- FR-3: Journal must show 30 listed days at first, and 30 more each time "Show earlier days" is tapped.
- FR-4: "Another day" must open any date up to today, with or without entries.
- FR-5: The empty message must show only when there are no entries, and must come with an Add an entry button.

**One day**
- FR-6: A day must show its meals, drinks, and symptoms in one list, newest first, with the same row, details, and actions
  as Today (Edit, Log again, Log symptom after this, Delete with Undo).
- FR-7: A day must show its check-in with Edit, or a Check in button when there is none.
- FR-8: A day must have an Add button offering Meal, Drink, Symptom, and Check-in for that day.
- FR-9: A form opened from a past day must start with that date and the current clock time, with the date and time visible
  and ready to change. On today it starts as Now.
- FR-10: After Save, Done, Cancel, or Back, the person must return to the day they came from.
- FR-11: A day must have links to the previous and next day. Next is missing on today.

**Wording**
- FR-12: Nothing may comment on missed or empty days, or count days in a row.
- FR-13: While a day is open, the green + must add to that day too, and the Add menu's title must name the day ("Add to
  Fri, Oct 23"). Everywhere else, + adds to today, as now.

## Data
- Entities and fields added or changed: none.
- Indexes, schema version, and migration: none. Meals, symptoms, and check-ins are already indexed by day.
- Effect on export and import: none. Restored entries appear in Journal.

A drink is an entry of the type Drink. Several symptoms saved together count as one, as on Today.

## Privacy and medical safety
- Data that leaves the device: none.
- Page addresses contain only the date, as they do now.
- Wording that needs care: counts only. No scores, trends, or link between foods and symptoms on these screens. Care
  notices keep their existing rules.

## Quality needs
- WCAG 2.2 AA in light and dark, 48 px targets, 360 px wide, and 200% text. A day row reads as one sentence to a screen
  reader.
- With 2 years of data at 10 entries a day (7,300 entries), the first 30 days show within 1 second on the test machine.
- Scripts are at 246.6 KB of the 248 KB limit, so this may not fit. The plan must measure it first and ask before raising
  the limit.

## Acceptance criteria
- AC-1: With entries on 3 days, Journal lists those days newest first with correct counts (FR-1, FR-2)
- AC-2: With entries only before today, Today is still first and has no comment about being empty (FR-1, FR-12)
- AC-3: With 31 listed days, 30 show. "Show earlier days" adds the last one and then disappears (FR-3)
- AC-4: With no entries, the empty message and Add an entry show. With one entry, the message is gone (FR-5)
- AC-5: "Another day" opens a day without entries, and a date after today can't be chosen (FR-4, E6)
- AC-6: Tapping a past day shows its entries in time order. Each opens, and Edit, Log again, and Delete with Undo work
  (FR-6, E1)
- AC-7: From a past day, a meal, a drink, a symptom, and a check-in can each be added. Each is stored on that day, and the
  person returns to it (FR-7 to FR-10)
- AC-8: With a waiting draft, the draft's date is never changed without the person choosing Start new (E3)
- AC-9: Moving an entry to another date updates both days (E2)
- AC-10: An entry logged in one time zone stays on its day after the phone changes zone (E5)
- AC-11: Previous and next day work, and next is missing on today (FR-11)
- AC-12: Accessibility, 360 px, 200% text, and offline tests pass on both screens
- AC-13: The 7,300-entry list meets its time limit
- AC-14: On a past day, both + and "Add to this day" open an Add menu titled with that day. On other screens the title is
  "Add" and entries start as Now (FR-13)
- AC-15: From Journal, adding a meal to yesterday takes at most 3 more taps than adding one to today

## Out of scope
- Search and filters: worth adding once the list is in use. The design guide already describes them
- Calendar or month view, charts, and patterns (see 010 and 012)
- Editing several entries at once
- Login and sync (014)

## Dependencies and limits
- Builds on 004 (meals), 005 (symptoms), 006 (check-in), 003 (stages), and the header and lists of 015
- The user guide's "Past days" paragraph must be corrected in the same release

## Open questions
- For a past day, should the form start at the current clock time (assumed), or leave the time empty so it must be chosen?
  Not blocking. Starting with a time is faster, but a wrong time could be saved unnoticed.

## Change log
- 2026-12-24: First draft
- 2026-12-24: Approved by the owner, with the assumed answer to the open question (current clock time)
