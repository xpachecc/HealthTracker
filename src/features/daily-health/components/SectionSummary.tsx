// Collapsed check-in section (spec 006 AC7, UX §6.7): "Sleep · 7.5 h · Good ✎" — one button that expands the section.
import { dailyHealthStrings as s } from '../strings';
import { flushTextButtonClass } from '../../../ui/classes';

export function SectionSummary({ heading, summary, onExpand }: { heading: string; summary: string; onExpand(): void }) {
  const text = `${heading} · ${summary}`;
  return (
    <button
      type="button"
      className={`${flushTextButtonClass} w-[calc(100%+26px)] justify-between text-start`}
      aria-expanded={false}
      aria-label={s.form.editSection(text)}
      onClick={onExpand}
    >
      {text} <span aria-hidden="true">✎</span>
    </button>
  );
}
