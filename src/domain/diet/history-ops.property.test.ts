// Property test (spec 003 AC23, plan 003-A5): 1,000 seeded random sequences of set / change / edit / delete / undo
// always leave a history that satisfies the invariants; refused operations write nothing. Seeded PRNG, no dependency.
import { describe, expect, it } from 'vitest';
import { StageHistorySim, createRng, randomStageOp, type StageOp } from '../../test/generators/stage-history';
import { checkHistoryInvariants } from './history-invariants';
import { planChange, planDelete, planEdit, planInitial, planUndo, type PlanResult } from './history-ops';

const RUNS = 1000;
const OPS_PER_RUN = 25;
const ZONES = ['America/Chicago', 'America/Sao_Paulo', 'Europe/Berlin', 'Asia/Kolkata'] as const;

function plan(sim: StageHistorySim, op: StageOp): PlanResult | undefined {
  const rows = sim.rows();
  const live = sim.live();
  const base = { rows, now: sim.now, tz: sim.tz };
  switch (op.kind) {
    case 'set':
      return planInitial({
        ...base,
        code: op.code,
        date: sim.dateDaysAgo(op.daysAgo),
        notes: op.notes,
        newId: sim.newId(),
      });
    case 'change':
      return planChange({
        ...base,
        code: op.code,
        date: sim.dateDaysAgo(op.daysAgo),
        notes: op.notes,
        newId: sim.newId(),
      });
    case 'edit': {
      const target = live[Math.floor(op.pick * live.length)];
      if (target === undefined) return undefined;
      return planEdit({
        ...base,
        id: target.id,
        ...(op.daysAgo !== undefined ? { date: sim.dateDaysAgo(op.daysAgo) } : {}),
        ...(op.notes !== undefined ? { notes: op.notes } : {}),
      });
    }
    case 'delete': {
      const target = live[Math.floor(op.pick * live.length)];
      return target === undefined ? undefined : planDelete({ rows, id: target.id, now: sim.now });
    }
    case 'undo': {
      // Usually the latest capture (snackbar Undo); sometimes a stale one, which must be refused or stay valid.
      const stack = sim.undoStack;
      const captured = op.pick < 0.7 ? stack.at(-1) : stack[Math.floor(op.pick * stack.length)];
      return captured === undefined ? undefined : planUndo({ rows, captured, now: sim.now });
    }
    case 'tick':
      sim.tick(op.minutes);
      return undefined;
  }
}

describe('history planners — property (AC23)', () => {
  it(`${RUNS} seeded random sequences keep every invariant`, () => {
    const stats = { ok: 0, refused: 0 };
    for (let seed = 1; seed <= RUNS; seed++) {
      const rng = createRng(seed);
      const tz = ZONES[seed % ZONES.length] as string;
      const sim = new StageHistorySim(new Date('2026-09-01T15:00:00.000Z'), tz);
      for (let step = 0; step < OPS_PER_RUN; step++) {
        const op = randomStageOp(rng);
        const before = JSON.stringify(sim.rows());
        const result = plan(sim, op);
        if (result === undefined) continue;
        if (result.ok) {
          stats.ok += 1;
          sim.apply(result);
        } else {
          stats.refused += 1;
          // Only a stale Undo may hit the invariant guard; the other planners keep the history valid by construction.
          if (op.kind !== 'undo') expect(result.error.code, `seed ${seed} step ${step}`).not.toBe('invariant');
          expect(JSON.stringify(sim.rows()), `seed ${seed} step ${step}: refused op changed rows`).toBe(before);
        }
        const violations = checkHistoryInvariants(sim.rows(), sim.now);
        expect(violations, `seed ${seed} step ${step} ${JSON.stringify(op)}`).toEqual([]);
        // Once a stage is set there is always exactly one open entry (AC23 a); "set" never runs twice.
        if (sim.live().length > 0) expect(sim.live().filter((e) => e.endedAt === undefined)).toHaveLength(1);
      }
    }
    // The generator exercises both outcomes.
    expect(stats.ok).toBeGreaterThan(RUNS);
    expect(stats.refused).toBeGreaterThan(RUNS);
  });
});
