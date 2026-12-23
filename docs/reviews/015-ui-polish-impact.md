# Readiness and impact: 015 UI polish

Date: 2026-12-23 · Plan: `docs/plans/015-ui-polish-plan.md` · Verdict: **Ready with notes**

## Plan against spec
- All 10 acceptance criteria have a step and a test or a named manual check. Both files are approved.
- Nothing touches stored data, export, import, or the service worker. The theme button writes the existing Theme setting.
- No step is permanent.
- Note: this check was written after the code, not before it.

## Baseline before the change
Unit tests 2,050 passed. Browser tests: Chromium 176 passed; WebKit 168 passed and 8 failed, the same 8 as before 013.

## What it could break
| Change | Depends on it | Rating | Test that would catch a break |
|---|---|---|---|
| `ScreenHeading` becomes the header | Every screen | High | `router.test.tsx`, `shell.spec.ts`, `a11y.spec.ts`, `polish.spec.ts` |
| Shared option, card, and list styles | Every screen | High | `layout.spec.ts` (360 px, 200% text), `polish.spec.ts` |
| Sticky header above fields | Every form | Medium | `focus.spec.ts`, `polish.spec.ts` |
| Theme button | Theme setting | Medium | `HeaderTools.test.tsx`, `theme.spec.ts`, `polish.spec.ts` |
| Today's cards and entry list | Meals, symptoms, check-ins, notes | Medium | `TodayMeals`, `TodayCheckIn`, `StageBadge`, `AlertsInbox` tests |

## Check by hand
1. On the iPhone, from the Home Screen: the header sits below the status bar, and nothing jumps when the keyboard opens.
2. Log a meal, a symptom, and a check-in. A meal should take under 30 seconds.
3. Switch light and dark, close the app, and open it again.
