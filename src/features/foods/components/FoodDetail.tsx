// `/progress/foods/:foodId` (spec 004 AC33, AC35–AC37; UX §6.11, F8): status chips set by the user only, evidence with
// sample sizes, the caveat. A deleted food shows "This food was deleted" and no status chips (B13).
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import type { Tolerance } from '../../../domain/schemas/food';
import { SaveErrorBanner } from '../../../ui/SaveErrorBanner';
import { Snackbar } from '../../../ui/Snackbar';
import { stageShortLabel } from '../../diet-stages';
import { useFoodEvidence } from '../hooks/useFoodEvidence';
import { foodStrings as s } from '../strings';
import { FoodEvidence } from './FoodEvidence';
import { ToleranceChips } from './ToleranceChips';
import { buttonClass, headingClass, metaClass } from '../../../ui/classes';

export function FoodDetail() {
  const { foodId = '' } = useParams();
  const { repos, services, env, clock } = useServices();
  const food = useLiveQuery(
    async () => (await repos.foods.get(foodId, { includeDeleted: true })) ?? null,
    [repos.foods, foodId],
  );
  const evidence = useFoodEvidence(foodId);
  const [offer, setOffer] = useState<{ message: string; undo(): Promise<void> } | undefined>(undefined);
  const [failed, setFailed] = useState(0);
  if (food === undefined) return null;
  if (food === null) {
    return (
      <>
        <ScreenHeading name={s.detail.back} />
        <p>{s.detail.notFound}</p>
      </>
    );
  }
  const deleted = food.deletedAt !== undefined;
  const day = (iso: string) =>
    new Intl.DateTimeFormat(env.locale, { timeZone: clock.tz(), month: 'short', day: 'numeric' }).format(new Date(iso));
  const facts = [
    food.category === undefined ? undefined : s.detail.category(s.category[food.category]),
    food.earliestStage === undefined ? undefined : s.detail.introducedAt(stageShortLabel(food.earliestStage)),
  ].filter((fact): fact is string => fact !== undefined);

  const setStatus = (tolerance: Tolerance) => {
    services.foods.setTolerance(food.id, tolerance).then(
      ({ undo }) => setOffer({ message: s.detail.statusSet(s.tolerance.chip[tolerance]), undo }),
      () => setFailed((n) => n + 1),
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="c-top-bar">
        <Link to="/progress/foods" className={buttonClass('text')}>
          <span aria-hidden="true">‹ </span>
          {s.detail.back}
        </Link>
        {!deleted && (
          <Link to={`/progress/foods/${food.id}/edit`} className={buttonClass('text')}>
            {s.detail.edit}
          </Link>
        )}
      </div>
      <ScreenHeading name={food.brand === undefined ? food.name : `${food.name} · ${food.brand}`} />
      {facts.length > 0 && <p className={metaClass}>{facts.join(' · ')}</p>}
      <SaveErrorBanner failures={failed} />
      {deleted ? (
        <p>{s.detail.deleted}</p>
      ) : (
        <section aria-label={s.detail.statusHeading} className="flex flex-col gap-2">
          <h2 className={headingClass}>{s.detail.statusHeading}</h2>
          <ToleranceChips value={food.tolerance} onChange={setStatus} />
          <p className={metaClass}>
            {food.toleranceUpdatedAt === undefined ? s.detail.decide : s.detail.updated(day(food.toleranceUpdatedAt))}
          </p>
        </section>
      )}
      {evidence !== undefined && (
        <FoodEvidence evidence={evidence.evidence} reactions={evidence.reactions} tolerance={food.tolerance} />
      )}
      {offer !== undefined && (
        <Snackbar
          message={offer.message}
          actionLabel={s.detail.undo}
          onAction={() => {
            const { undo } = offer;
            setOffer(undefined);
            undo().catch(() => setFailed((n) => n + 1));
          }}
          onDismiss={() => setOffer(undefined)}
        />
      )}
    </div>
  );
}
