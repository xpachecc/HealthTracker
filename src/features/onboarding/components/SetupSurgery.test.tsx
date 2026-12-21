import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

let test: TestServices;

beforeEach(async () => {
  // Default FixedClock: 2026-10-24 08:05 in America/Chicago → today = 2026-10-24.
  test = await createTestServices();
});

afterEach(async () => {
  // Unmount first: forms flush pending drafts on unmount, which must happen before the DB is deleted.
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

const setDate = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const next = () => userEvent.click(screen.getByRole('button', { name: 'Next' }));

async function open() {
  const view = renderApp(test, '/setup/surgery');
  await screen.findByRole('heading', { level: 1, name: 'About your surgery' });
  return view;
}

describe('/setup/surgery (AC3)', () => {
  it('shows the six procedure chips as a radiogroup, both date pickers, progress and actions', async () => {
    await open();
    const group = screen.getByRole('radiogroup', { name: 'Procedure' });
    expect([...group.querySelectorAll('[role="radio"]')].map((radio) => radio.textContent)).toEqual([
      'LAR',
      'Colectomy',
      'APR',
      'Whipple',
      'Hysterectomy',
      'Other',
    ]);
    expect(screen.getByLabelText('Surgery date')).toHaveAttribute('type', 'date');
    expect(screen.getByLabelText('Surgery date')).toHaveAttribute('max', '2026-10-24');
    expect(screen.getByLabelText('Hospital discharge date')).toHaveAttribute('type', 'date');
    expect(screen.getByText('Step 1 of 5')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Skip for now' })).toBeInTheDocument();
  });

  it('selecting a chip shows its full name in a meta line', async () => {
    await open();
    await userEvent.click(screen.getByRole('radio', { name: 'LAR' }));
    expect(screen.getByRole('radio', { name: 'LAR' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Low anterior resection')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'APR' }));
    expect(screen.getByText('Abdominoperineal resection')).toBeInTheDocument();
  });
});

describe('validation (AC4–AC6)', () => {
  it('AC4: Other with an empty name blocks Next and saves nothing; with a name it saves trimmed', async () => {
    const { router } = await open();
    await userEvent.click(screen.getByRole('radio', { name: 'Other' }));
    await next();
    expect(screen.getByText('Add a procedure name, or choose another option.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/setup/surgery');
    expect(await test.repos.profile.get()).toBeUndefined();

    await userEvent.type(screen.getByLabelText('Procedure name'), '  Ileocecal resection ');
    await next();
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/ostomy'));
    expect(await test.repos.profile.get()).toMatchObject({ procedureType: 'other', procedureOther: 'Ileocecal resection' });
  });

  it('AC5: discharge before surgery blocks Next until fixed or cleared', async () => {
    const { router } = await open();
    setDate('Surgery date', '2026-10-12');
    setDate('Hospital discharge date', '2026-10-10');
    await next();
    expect(screen.getByText('Discharge date is usually on or after surgery date. Check the dates?')).toBeInTheDocument();
    expect(screen.getByLabelText('Hospital discharge date')).toHaveAttribute('aria-invalid', 'true');
    expect(await test.repos.profile.get()).toBeUndefined();

    setDate('Hospital discharge date', '');
    expect(screen.queryByText('Discharge date is usually on or after surgery date. Check the dates?')).toBeNull();
    await next();
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/ostomy'));
    const saved = await test.repos.profile.get();
    expect(saved?.surgeryDate).toBe('2026-10-12');
    expect(saved).not.toHaveProperty('dischargeDate');
  });

  it('AC6: a surgery date after today (clock.tz) blocks Next', async () => {
    const { router } = await open();
    setDate('Surgery date', '2026-10-25');
    await next();
    expect(screen.getByText("Surgery date can't be later than today.")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/setup/surgery');
    expect(await test.repos.profile.get()).toBeUndefined();
  });
});

describe('saving (AC7, AC20)', () => {
  it('Next saves the entered fields, records step 1 and goes to /setup/ostomy', async () => {
    const { router } = await open();
    await userEvent.click(screen.getByRole('radio', { name: 'LAR' }));
    setDate('Surgery date', '2026-10-12');
    setDate('Hospital discharge date', '2026-10-17');
    await next();
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/ostomy'));
    expect(await test.repos.profile.get()).toMatchObject({
      procedureType: 'lar',
      surgeryDate: '2026-10-12',
      dischargeDate: '2026-10-17',
      allergies: [],
      careTeam: [],
    });
    expect(await test.repos.meta.get('onboardingStep')).toBe(1);
  });

  it('Skip for now saves no fields (creates the empty profile) and goes to /setup/ostomy', async () => {
    const { router } = await open();
    setDate('Surgery date', '2026-10-12');
    await userEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/ostomy'));
    const saved = await test.repos.profile.get();
    expect(saved).toMatchObject({ id: 'patient-profile', allergies: [], intolerances: [], preferences: [], careTeam: [] });
    expect(saved).not.toHaveProperty('surgeryDate');
    expect(await test.repos.meta.get('onboardingStep')).toBe(1);
    expect(await test.db.drafts.get('setup-surgery')).toBeUndefined();
  });

  it('restores unsaved input from the step draft', async () => {
    const first = await open();
    await userEvent.click(screen.getByRole('radio', { name: 'Whipple' }));
    setDate('Surgery date', '2026-10-12');
    await act(() => new Promise((resolve) => setTimeout(resolve, 600)));
    first.unmount();

    await open();
    expect(screen.getByRole('radio', { name: 'Whipple' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByLabelText('Surgery date')).toHaveValue('2026-10-12');
  });

  it('AC19: Back from step 2 shows step 1 prefilled with the saved values', async () => {
    const { router } = await open();
    await userEvent.click(screen.getByRole('radio', { name: 'Colectomy' }));
    setDate('Surgery date', '2026-10-12');
    await next();
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/ostomy'));

    await userEvent.click(await screen.findByRole('button', { name: /Back/ }));
    await screen.findByRole('heading', { level: 1, name: 'About your surgery' });
    expect(screen.getByRole('radio', { name: 'Colectomy' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByLabelText('Surgery date')).toHaveValue('2026-10-12');
  });
});

describe('clearing the procedure (review 002 #4)', () => {
  it('Clear removes a mistaken pick, so Next saves no procedure', async () => {
    const { router } = await open();
    await userEvent.click(screen.getByRole('radio', { name: 'APR' }));
    await userEvent.click(screen.getByRole('button', { name: 'Clear procedure' }));
    await next();
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/ostomy'));
    expect(await test.repos.profile.get()).not.toHaveProperty('procedureType');
  });
});
