import { Link } from 'react-router-dom';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import { DIET_STAGES } from '../../../domain/reference/diet-stages';
import type { LinkRenderProps } from '../../../ui/BottomNav';
import { cardClass } from '../../../ui/classes';
import { ListRow } from '../../../ui/ListRow';
import { dietStageStrings as s } from '../strings';
import { StageAbout, StageTips } from './StageAbout';
import { stageFullLabel } from './stage-labels';

/** `/more/stages` — Diet stage guide (AC1): all 7 stages in order ①–⑦, then the general tips. */
export function StageGuide() {
  return (
    <>
      <ScreenHeading name={s.guide.title} lead={{ parent: '/more' }} />
      {DIET_STAGES.map((stage) => (
        <section key={stage.code} className={`${cardClass} mb-4 flex flex-col gap-2`} aria-labelledby={`stage-guide-${stage.code}`}>
          <h2 id={`stage-guide-${stage.code}`} className="text-title">
            {stageFullLabel(stage.code)}
          </h2>
          <StageAbout code={stage.code} showTips={false} />
        </section>
      ))}
      <StageTips />
    </>
  );
}

const link = ({ href, children, ...props }: LinkRenderProps) => (
  <Link to={href} {...props}>
    {children}
  </Link>
);

/** More → "Diet stage guide". */
export function MoreStageGuideRow() {
  return <ListRow icon="book" title={s.guide.moreRow} href="/more/stages" renderLink={link} />;
}
