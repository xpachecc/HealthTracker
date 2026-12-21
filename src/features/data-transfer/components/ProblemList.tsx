// "This backup has N problems…" with "Show details" (spec 007 AC18): at most 100 rows of `table · row id · field path ·
// rule` — never field values.
import type { ImportProblem } from '../../../domain/merge/validate';
import { Disclosure } from '../../../ui/Disclosure';
import { dataTransferStrings as s } from '../strings';

export function ProblemList({ problems, count }: { problems: readonly ImportProblem[]; count: number }) {
  return (
    <>
      <p role="alert">{s.restore.problems(count)}</p>
      <Disclosure summary={s.restore.showDetails}>
        <ul className="data-problem-list">
          {problems.map((problem, index) => (
            <li key={index} className="t-meta">
              {[problem.table, problem.rowId ?? '–', problem.path || '–', problem.rule].join(' · ')}
            </li>
          ))}
        </ul>
        {count > problems.length && <p className="t-meta">{s.restore.moreProblems(problems.length, count)}</p>}
      </Disclosure>
    </>
  );
}
