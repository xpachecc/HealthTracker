// Spec 006 D1 / T31 (AC31): `/log/checkin/:date` resolution with a fixed clock and zone.
import { screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FixedClock } from '../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import { renderWithServices } from '../../test/utils/renderWithServices';
import { CHECKIN_ROUTE, CheckInRoute, checkInPath } from './routes';

let test: TestServices;

beforeEach(async () => {
  // 2026-10-25 03:30 UTC = Oct 24, 22:30 in Chicago.
  test = await createTestServices({ clock: new FixedClock('2026-10-25T03:30:00.000Z', 'America/Chicago') });
});

afterEach(async () => {
  await test.dispose();
});

function Where() {
  return <p data-testid="path">{useLocation().pathname}</p>;
}

function renderAt(path: string) {
  return renderWithServices(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path={CHECKIN_ROUTE}
          element={
            <>
              <Where />
              <CheckInRoute>{(date) => <p>Form for {date}</p>}</CheckInRoute>
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
    test,
  );
}

describe('CheckInRoute (T31)', () => {
  it('today and past dates open as is', async () => {
    renderAt('/log/checkin/2026-10-24');
    expect(await screen.findByText('Form for 2026-10-24')).toBeInTheDocument();
  });

  it('a past date opens that date', async () => {
    renderAt(checkInPath('2025-03-01'));
    expect(await screen.findByText('Form for 2025-03-01')).toBeInTheDocument();
  });

  it.each(['2026-10-25', '2030-01-01', '2026-02-30', 'today', 'x'])(
    '%s redirects to today’s check-in and creates no row',
    async (param) => {
      renderAt(`/log/checkin/${param}`);
      expect(await screen.findByText('Form for 2026-10-24')).toBeInTheDocument();
      expect(screen.getByTestId('path')).toHaveTextContent('/log/checkin/2026-10-24');
      expect(await test.db.dailyHealth.count()).toBe(0);
    },
  );
});
