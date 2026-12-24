import { POST_SURGICAL_TIP_KEYS, type StageCode } from '../../../domain/reference/diet-stages';
import { dietStageStrings as s } from '../strings';
import { labelClass } from '../../../ui/classes';

const TIP_TEXT: Record<(typeof POST_SURGICAL_TIP_KEYS)[number], string> = {
  'tip.smallMeals': s.tip.smallMeals,
  'tip.protein': s.tip.protein,
  'tip.fluidsBetween': s.tip.fluidsBetween,
};

/** The three post-surgical tips under "General guidance — follow your care team's instructions." (D1). */
export function StageTips() {
  return (
    <section className="[&_ul]:mt-2 [&_ul]:list-disc [&_ul]:ps-6" aria-label={s.tipsLabel}>
      <p className={labelClass}>{s.tipsLabel}</p>
      <ul>
        {POST_SURGICAL_TIP_KEYS.map((key) => (
          <li key={key}>{TIP_TEXT[key]}</li>
        ))}
      </ul>
    </section>
  );
}

export interface StageAboutProps {
  code: StageCode;
  /** Show the general tips after the stage content (default true; the guide lists them once at the end). */
  showTips?: boolean;
  /** Show the description (default true; the Current stage card shows it above the disclosure). */
  showDescription?: boolean;
}

/** Reference content for one stage (spec 003 §Reference content): description, key foods, purpose, tips. */
export function StageAbout({ code, showTips = true, showDescription = true }: StageAboutProps) {
  return (
    <div className="flex flex-col gap-2">
      <dl className="grid gap-1 wrap-anywhere [&_dd]:mb-2">
        {showDescription && (
          <>
            <dt className={labelClass}>{s.about.description}</dt>
            <dd>{s.stage.description[code]}</dd>
          </>
        )}
        <dt className={labelClass}>{s.about.keyFoods}</dt>
        <dd>{s.stage.keyFoods[code]}</dd>
        <dt className={labelClass}>{s.about.purpose}</dt>
        <dd>{s.stage.purpose[code]}</dd>
      </dl>
      {showTips && <StageTips />}
    </div>
  );
}
