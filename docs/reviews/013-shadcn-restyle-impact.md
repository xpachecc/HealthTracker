# Readiness and impact: 013 shadcn restyle

Date: 2026-12-23 · Plan: `docs/plans/013-shadcn-restyle-plan.md` · Verdict: **Ready with notes**

## Plan against spec
- All 10 acceptance criteria have a step and a test or a named manual check.
- The spec, plan, and ADR-0015 are approved. The spec's only open question (fonts) is not blocking.
- No phase depends on a later one. Nothing touches stored data, export, or import.
- No step is permanent. Each phase can be reverted.

## Baseline before any change
| Check | Result |
|---|---|
| Lint, copy lint, types | Pass |
| Unit tests | 1,941 passed, 14 skipped |
| Build and build checks | Pass |
| Browser tests, Chromium 390 px | 80 of 80 passed |
| Browser tests, WebKit 390 px | 72 of 80 passed, 8 failed |

This is the first recorded WebKit run in this project. The 8 failures were there **before** the restyle:
- 6 stop with "WebKit encountered an internal error" when the test turns the network off. This looks like a limit of
  the test tool with service workers, not proof of a fault in the app. Offline use must be checked on a real iPhone.
- 1 waits for a file download (`data-transfer.spec.ts`, T1). The app may be opening a share sheet instead. Not
  confirmed.
- 1 looks like a real fault: after the Quick-add sheet closes, focus does not return to Add. A likely cause is that
  Safari does not focus a button when it is tapped, so `Sheet` has nothing to return to. It is outside this restyle.

## What it could break
| Change | Depends on it | Rating | Test that would catch a break |
|---|---|---|---|
| Color and shape tokens | Every screen | High | `tokens.test.ts` (step 1.8), accessibility tests, screenshots |
| Style order (layers) | Every screen | High | Screenshots. No automated test sees a style that silently loses |
| `Sheet` | 16 files | High | `Sheet.test.tsx`, focus tests in `shell.spec.ts` |
| `SaveErrorBanner` | 13 files | High | Feature tests check its text. No test of its own |
| `Snackbar` | 11 files | High | `Snackbar.test.tsx`, Undo browser tests |
| `SegmentedControl`, `EmptyState` | 8 files each | High | Their own tests |
| `StickySaveBar` | 7 files | High | Save steps in the browser tests. No test of its own |
| `AlertCard` | 6 files | High | `RedFlagNotice.test.tsx`, `reaction-offline.spec.ts` |
| Service worker file list | Updates and offline use | Medium | `check-sw.test.ts`, `offline.spec.ts`, `update.spec.ts` |
| New packages | Build and licenses screen | Medium | Build checks, `check-size.test.ts` (step 1.9) |

## Checks to do by hand
1. Compare before and after screenshots of every screen in both themes.
2. Use the built app on an iPhone, including in Airplane Mode.
3. Update from the old build and confirm entries are still there.

## Changes that reduce the most risk
1. Compare screenshots after **every** phase, not only at the end.
2. For step 6.6, require no WebKit failures beyond the 8 listed here.
