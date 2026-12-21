// "What you've logged" (spec 004 AC35–AC37; UX §6.11): sample size in every line, explicit links only, by stage,
// no percentages, the observation caveat always visible.
import { useServices } from '../../../app/providers';
import type { FoodEvidence as Evidence } from '../../../domain/correlation/exposures';
import type { Tolerance } from '../../../domain/schemas/food';
import { stageShortLabel } from '../../diet-stages';
import type { LinkedReactionView } from '../hooks/useFoodEvidence';
import { foodStrings as s } from '../strings';

export interface FoodEvidenceProps {
  evidence: Evidence;
  reactions: ReadonlyMap<string, LinkedReactionView>;
  tolerance: Tolerance;
}

export function FoodEvidence({ evidence, reactions, tolerance }: FoodEvidenceProps) {
  const { env, clock } = useServices();
  const day = (iso: string) =>
    new Intl.DateTimeFormat(env.locale, { timeZone: clock.tz(), month: 'short', day: 'numeric' }).format(new Date(iso));
  const { n, lastEatenAt, linked, byStage } = evidence;
  const linkedViews = linked.flatMap((link) => link.reactionIds.flatMap((id) => reactions.get(id) ?? []));
  return (
    <section aria-label={s.evidence.heading} className="food-evidence">
      <h2 className="t-heading">{s.evidence.heading}</h2>
      <p>{lastEatenAt === undefined ? s.evidence.notEaten : s.evidence.eaten(n, day(lastEatenAt))}</p>
      {n > 0 && <p>{s.evidence.linked(linked.length, n)}</p>}
      {linkedViews.length > 0 && (
        <ul className="meal-entries">
          {linkedViews.map((r) => (
            <li key={r.id}>{s.evidence.linkedItem(r.symptom, r.severity, day(r.observedAt))}</li>
          ))}
        </ul>
      )}
      {byStage.length > 0 && (
        <>
          <h3 className="t-label">{s.evidence.byStage}</h3>
          <ul className="meal-entries">
            {byStage.map((row) => (
              <li key={row.stageCode}>
                {s.evidence.stageRow(
                  row.stageCode === 'none' ? s.evidence.noStage : stageShortLabel(row.stageCode),
                  row.n,
                  row.linked,
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {n < 3 && <p className="t-meta">{s.evidence.tooFew(n)}</p>}
      {n >= 3 && tolerance === 'not_tried' && <p className="t-meta">{s.evidence.setStatusPrompt(n)}</p>}
      <p className="t-meta food-caveat">
        <span aria-hidden="true">ⓘ </span>
        {s.evidence.caveat}
      </p>
    </section>
  );
}
