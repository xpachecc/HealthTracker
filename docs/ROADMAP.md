# HealthTracker Roadmap
Updated: 2026-11-10 · Maintained by `/close-feature` · Specs: docs/specs/ · UI: docs/ux/000-app-ui.md · Architecture: docs/platform/

**Scope change (user decision 2026-11-10):** development was taking too long, so v1 is simplified to its core purpose —
collect meal data and correlate it with symptoms. Already-built, tested features stay in the app. Everything else moves
to the Future roadmap below; nothing there is scheduled. The process is also lighter: one final code review for the
remaining v1 work instead of one per feature.

Status flow: Idea → Spec'd → Designed → Planned → In progress → In review → Done

## v1 — Meals ↔ symptoms (current release)
| # | Feature | Status | Notes |
|---|---|---|---|
| 001 | Project scaffold (PWA, offline, database, app shell) | Done | AC4 (CI on GitHub) open until first push + PR |
| 002 | Patient profile setup | Done | Built before the simplification; kept |
| 003 | Diet stages + stage history | Done | Built before the simplification; kept |
| 004 | Meal log + food list + stage notes + food status | Done | Core |
| 005 | Symptoms linked to meals + light warnings | Done | Core |
| 006 | Daily check-in | Done | Built before the simplification; kept |
| 007 | Export (CSV/JSON) + backup/restore + delete all | Done | Core (data for reporting) |
| 012 | Food & symptom summary (one list: eaten N · symptoms after M) | Done | Core — the correlation view |
| 013 | New look (shadcn restyle) | Done | Live 2026-12-24. Owner's iPhone check pending |
| 014 | Move to Cloudflare, login and sync | Planned | Spec and ADR-0014 approved. Plan awaiting approval |
| 015 | UI polish: header, theme button, menu, alignment | Done | Live 2026-12-24 with 013 |
| 016 | Journal: days, one day, adding to a past day | Done | Live 2026-12-24 |

## Future roadmap (not scheduled)
| Item | Source | Notes |
|---|---|---|
| Exercise log | spec 008 (Spec'd, planned) | Ready to build when wanted |
| Goals with auto-evaluation | spec 009 (Spec'd, planned) | Depends on 008; streak/in-a-row/stage rules already decided (D17/D18) |
| Full reports: tolerance by preparation & stage, trends with stage markers | spec 010 (Spec'd, planned) | 012 is the simple v1 version |
| AI-refined stage notes (Claude API, user key) | spec 011 (Spec'd, planned) | Only network feature; needs Dexie v2 migration |
| Journal search and filters; Alerts inbox spec | master-plan gap table | The list of days is built in 016 |
| Camera: barcode scan (Open Food Facts) and AI photo suggestions | discussion 2026-10-24 | Suggestions only; user confirms every entry |
| Doctor-visit PDF summary | grill D14 | |
| Reminders / notifications | grill D15 ("none") | Revisit only if wanted |
| Multi-device sync, caregiver sharing | ARCHITECTURE §scalability | Needs ADR + encryption |
| Health-app import (native wrapper) | ARCHITECTURE §scalability | |
