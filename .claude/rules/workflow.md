# Workflow Rules

## Documents & locations
- Specs: `docs/specs/NNN-<slug>.md` (NNN zero-padded, incrementing)
- UX designs: `docs/ux/NNN-<slug>.md`
- Execution plans: `docs/plans/NNN-<slug>-plan.md`
- Architecture decisions: `docs/adr/NNNN-<slug>.md` (Status / Context / Decision / Consequences / Alternatives); index in
  `docs/platform/ARCHITECTURE.md`
- Reviews & impact reports: `docs/reviews/NNN-<slug>-<type>.md`
- Platform/technical docs: `docs/platform/`
- Roadmap & status: `docs/ROADMAP.md`
- User guide: `docs/USER_GUIDE.md`

## Git
- Branch per spec: `feat/NNN-<slug>`, `fix/<slug>`. Conventional commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`).
- Small commits that each leave the app building and tests green.

## Definition of done
1. Acceptance criteria in the spec are met and checked off.
2. Tests per `testing.md` pass; lint and typecheck clean.
3. `code-reviewer` run with no open blocking findings.
4. `regression-impact-analyzer` run for changes touching `db/`, `domain/`, or shared `ui/`.
5. Docs updated (user guide for user-visible changes, `docs/platform/` for technical ones).
6. Roadmap status updated.
