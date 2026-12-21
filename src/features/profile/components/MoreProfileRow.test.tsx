import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ServicesProvider } from '../../../app/providers';
import { profileSummary } from '../../../domain/profile/summary';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { formatMonthDay, summaryLine } from './format';
import { MoreCareTeamRow, MoreProfileRow } from './MoreProfileRow';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices();
});

afterEach(async () => {
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

describe('summaryLine (AC36)', () => {
  it('formats <procedure short> · surgery <Mon D> · <ostomy>', () => {
    expect(summaryLine(profileSummary({ procedureType: 'lar', surgeryDate: '2026-10-12', ostomy: 'none' }))).toBe('LAR · surgery Oct 12 · no ostomy');
  });

  it('marks a temporary ostomy and omits unknown parts', () => {
    expect(summaryLine(profileSummary({ ostomy: 'ileostomy', ostomyTemporary: true }))).toBe('ileostomy (temporary)');
    expect(summaryLine(profileSummary({ procedureType: 'whipple', ostomy: 'colostomy' }))).toBe('Whipple · colostomy');
    expect(summaryLine(profileSummary({ surgeryDate: '2026-01-05' }))).toBe('surgery Jan 5');
    expect(summaryLine(profileSummary({}))).toBeUndefined();
  });

  it('formats LocalDates without zone shifts', () => {
    expect(formatMonthDay('2026-03-08')).toBe('Mar 8');
    expect(formatMonthDay('2026-12-31')).toBe('Dec 31');
  });
});

describe('More rows', () => {
  function renderRows() {
    render(
      <ServicesProvider services={test}>
        <MemoryRouter>
          <MoreProfileRow />
          <MoreCareTeamRow />
        </MemoryRouter>
      </ServicesProvider>,
    );
  }

  it('"Your profile" links to /more/profile with the live summary', async () => {
    await test.services.profile.saveSetupStep('surgery', { procedureType: 'lar', surgeryDate: '2026-10-12' });
    await test.services.profile.saveSetupStep('ostomy', { ostomy: 'colostomy', ostomyTemporary: true });
    renderRows();
    const link = screen.getByRole('link', { name: /Your profile/ });
    expect(link).toHaveAttribute('href', '/more/profile');
    await waitFor(() => expect(link).toHaveTextContent('LAR · surgery Oct 12 · colostomy (temporary)'));
  });

  it('"Your profile" without a summary shows the title only; "Care team" links to /more/care-team', async () => {
    renderRows();
    expect(screen.getByRole('link', { name: 'Your profile' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Care team' })).toHaveAttribute('href', '/more/care-team');
  });
});
