import { useEffect, type ReactNode } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import type { ProgressSegmentContribution } from '../../application/modules/types';
import { EmptyState } from '../../ui/EmptyState';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { useEnabledModules } from '../providers';
import { appStrings } from '../strings';
import { ScreenHeading } from './ScreenHeading';

export const PROGRESS_SEGMENT_KEY = 'ht.progressSegment';
const DEFAULT_SEGMENT = 'stage';

const EMPTY_COPY: Record<string, string> = {
  stage: appStrings.progress.emptyStage,
  foods: appStrings.progress.emptyFoods,
};

function readLastSegment(): string | undefined {
  try {
    return localStorage.getItem(PROGRESS_SEGMENT_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

function rememberSegment(id: string): void {
  try {
    localStorage.setItem(PROGRESS_SEGMENT_KEY, id);
  } catch {
    // UI preference only; ignore storage failures.
  }
}

function useSegments(): ProgressSegmentContribution[] {
  return useEnabledModules()
    .flatMap((module) => module.progressSegments ?? [])
    .sort((a, b) => a.order - b.order);
}

/** `/progress` → last-used segment, or `/progress/stage` by default (AC19). */
export function ProgressRedirect() {
  const segments = useSegments();
  const last = readLastSegment();
  const target = segments.find((segment) => segment.id === last) ?? segments.find((segment) => segment.id === DEFAULT_SEGMENT) ?? segments[0];
  return <Navigate to={target?.path ?? `/progress/${DEFAULT_SEGMENT}`} replace />;
}

/**
 * Progress heading + segmented control of the enabled modules' segments, around a segment's content. Used by the shell
 * below and by module screens registered at a segment path (spec 003 `/progress/stage`).
 */
export function ProgressFrame({ segmentId, children }: { segmentId: string; children: ReactNode }) {
  const navigate = useNavigate();
  const segments = useSegments();

  useEffect(() => {
    if (segments.some((candidate) => candidate.id === segmentId)) rememberSegment(segmentId);
  }, [segments, segmentId]);

  return (
    <>
      <ScreenHeading name={appStrings.screens.progress} />
      <SegmentedControl
        label={appStrings.progress.segmentsLabel}
        options={segments.map((candidate) => ({
          value: candidate.id,
          label: appStrings.progress.segments[candidate.labelKey] ?? candidate.id,
        }))}
        value={segmentId}
        onChange={(id) => {
          const next = segments.find((candidate) => candidate.id === id);
          if (next) navigate(next.path);
        }}
      />
      <div className="mt-4 flex flex-col gap-4">{children}</div>
    </>
  );
}

/** `/progress/:segment` shell with a segmented control of the enabled modules' segments. */
export function ProgressScreen() {
  const { segment } = useParams();
  const segments = useSegments();
  const current = segments.find((candidate) => candidate.id === segment);

  if (!current) return <ProgressRedirect />;

  return (
    <ProgressFrame segmentId={current.id}>
      <EmptyState message={EMPTY_COPY[current.id] ?? appStrings.placeholder.comingSoon} />
    </ProgressFrame>
  );
}
