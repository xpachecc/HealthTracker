# Workflow

## Where things go

| Path | Holds |
|---|---|
| `docs/specs/NNN-<slug>.md` | What to build and why. NNN is the next free number |
| `docs/plans/NNN-<slug>-plan.md` | How to build it. Same number and slug as the spec |
| `docs/ux/` | `000-app-ui.md` is the design system. Larger screen designs go in `NNN-<slug>.md` |
| `docs/adr/NNNN-<slug>.md` | Architecture decisions, also listed in `ARCHITECTURE.md` |
| `docs/reviews/NNN-<slug>-review.md`, `-impact.md` | Review and impact reports |
| `docs/platform/` | How the system works, and `RELEASES.md` |
| `docs/ROADMAP.md` | Status of every feature, deferred work, and ideas |
| `docs/USER_GUIDE.md` | Help for the person using the app |
| `inputs/` | Reference material. Read-only: never edit it, and never import from it |
| `scripts/check.sh` | The checks used by you and the commit hook |

## Git

- One branch per feature: `feat/NNN-<slug>` or `fix/<slug>`. Never commit directly
  to `main`, because a push there publishes the live app.
- Conventional commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`).
- Small commits that each leave the app building and the tests passing.

## Definition of done

1. The spec's acceptance criteria are met and checked off.
2. `bash scripts/check.sh all` passes, or you say which part couldn't run.
3. `/review-build` has no open critical finding.
4. `/check-readiness` was run if the change touches `src/db/`, `src/domain/`, or
   shared `src/ui/`.
5. The user guide and `docs/platform/` match what was built.
6. `docs/ROADMAP.md` shows the new status.
