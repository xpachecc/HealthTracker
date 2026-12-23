# UX & Accessibility Rules

The user is recovering from surgery: often tired, possibly in pain, using one hand, sometimes in bed.

- Mobile-first, 360px minimum width; primary actions reachable by thumb (bottom of screen).
- Touch targets ≥ 44×44 px. Body text ≥ 16px. Respect system font scaling and dark mode.
- Quick logging: recent and favorite foods, "repeat yesterday's breakfast", sensible defaults, minimal typing.
- Severity and mood inputs use large sliders or tappable scales with text labels, not color alone.
- WCAG 2.2 AA contrast; every input has a visible label; full screen-reader support; no motion without reduced-motion fallback.
- Tone is calm and encouraging. No guilt language for missed logs or goals; no red "failure" states for health metrics.
- Never lose a half-entered form (autosave draft locally).
- Every destructive action has confirm or undo.
- No "Not sure" / "Unknown" placeholder options for required choices (e.g. which meal a symptom followed): disable
  Save with a visible reason until a real answer is given. Optional questions never offer "Not sure"; they can be left unanswered.
- Follow `docs/ux/000-app-ui.md`, and use the components in `src/ui/` before creating new ones.
- Cover every state: default, focus, disabled, loading, empty, error, and offline.
