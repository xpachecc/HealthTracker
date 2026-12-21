import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderWithServices } from '../../../test/utils/renderWithServices';
import { StageDayLabel, StageJournalRows } from './StageJournalRows';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices(); // 2026-10-24T13:05Z (08:05 in America/Chicago)
  const s = test.services.dietStages;
  await s.setInitialStage('pureed', '2026-10-14');
  await s.changeStage('soft', '2026-10-18');
});

afterEach(async () => {
  cleanup();
  await test.dispose();
});

describe('StageJournalRows (AC17)', () => {
  it('first entry reads "Started", later ones "Moved to"; days without a start show nothing', async () => {
    renderWithServices(
      <>
        <section aria-label="Oct 14">
          <StageJournalRows date="2026-10-14" />
        </section>
        <section aria-label="Oct 18">
          <StageJournalRows date="2026-10-18" />
        </section>
        <section aria-label="Oct 20">
          <StageJournalRows date="2026-10-20" />
        </section>
      </>,
      test,
    );
    expect(await screen.findByText('④ Started Pureed')).toBeInTheDocument();
    expect(screen.getByText('⑤ Moved to Soft foods')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Oct 20' })).toBeEmptyDOMElement();
  });

  it('deleted entries are absent', async () => {
    const soft = await test.repos.dietStages.getOpen();
    await test.services.dietStages.deleteEntry(soft?.id ?? '');
    renderWithServices(
      <>
        <StageJournalRows date="2026-10-14" />
        <StageJournalRows date="2026-10-18" />
      </>,
      test,
    );
    expect(await screen.findByText('④ Started Pureed')).toBeInTheDocument();
    expect(screen.queryByText('⑤ Moved to Soft foods')).not.toBeInTheDocument();
  });
});

describe('StageDayLabel (AC17)', () => {
  it('shows the stage open at the end of a past day, now for today, nothing before the first entry', async () => {
    // Today: change to Regular at 07:00 local (12:00Z), before now (08:05 local).
    test.clock.set('2026-10-24T12:00:00.000Z');
    await test.services.dietStages.changeStage('regular', '2026-10-24');
    test.clock.set('2026-10-24T13:05:00.000Z');
    renderWithServices(
      <>
        <p data-testid="oct17">
          <StageDayLabel date="2026-10-17" />
        </p>
        <p data-testid="oct13">
          <StageDayLabel date="2026-10-13" />
        </p>
        <p data-testid="oct23">
          <StageDayLabel date="2026-10-23" />
        </p>
        <p data-testid="today">
          <StageDayLabel date="2026-10-24" />
        </p>
      </>,
      test,
    );
    await waitFor(() => expect(screen.getByTestId('oct17')).toHaveTextContent('④ Pureed'));
    expect(screen.getByTestId('oct23')).toHaveTextContent('⑤ Soft foods');
    expect(screen.getByTestId('today')).toHaveTextContent('⑦ Regular');
    expect(screen.getByTestId('oct13')).toBeEmptyDOMElement();
  });
});
