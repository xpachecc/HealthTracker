import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices();
  await test.services.profile.saveSetupStep('surgery', { procedureType: 'lar', surgeryDate: '2026-10-12', dischargeDate: '2026-10-17' });
  await test.services.profile.saveSetupStep('ostomy', { ostomy: 'ileostomy', ostomyTemporary: true, plannedReversalDate: '2027-01-15' });
  await test.services.profile.saveSetupStep('constraints', { intolerances: ['lactose'] });
  await test.services.profile.completeOnboarding();
});

afterEach(async () => {
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

const setDate = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => userEvent.click(screen.getByRole('button', { name: 'Save profile' }));
const ostomyRadio = (name: string) => within(screen.getByRole('group', { name: 'Do you have an ostomy?' })).getByRole('radio', { name });

async function open(state?: unknown) {
  const view = renderApp(test, '/more/profile');
  if (state !== undefined) await act(() => view.router.navigate('/more/profile', { state, replace: true }));
  await screen.findByRole('heading', { level: 1, name: 'Your profile' });
  await screen.findByRole('button', { name: 'Save profile' });
  return view;
}

describe('/more/profile (AC33)', () => {
  it('shows steps 1, 2 and 4 on one page with section headings, prefilled, and a sticky Save profile', async () => {
    await open();
    for (const name of ['Surgery', 'Ostomy', 'Foods to watch']) expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'LAR' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByLabelText('Surgery date')).toHaveValue('2026-10-12');
    expect(screen.getByLabelText('Hospital discharge date')).toHaveValue('2026-10-17');
    expect(ostomyRadio('Ileostomy')).toBeChecked();
    expect(screen.getByLabelText('Planned reversal date (optional)')).toHaveValue('2027-01-15');
    expect(screen.getByRole('button', { name: 'Remove Lactose' })).toBeInTheDocument();
  });

  it.each([
    ['future surgery date', () => setDate('Surgery date', '2026-10-25'), "Surgery date can't be later than today."],
    ['discharge before surgery', () => setDate('Hospital discharge date', '2026-10-01'), 'Discharge date is usually on or after surgery date. Check the dates?'],
    ['reversal before surgery', () => setDate('Planned reversal date (optional)', '2026-10-01'), 'Reversal date is usually after surgery date. Check the date?'],
  ])('validation parity: %s blocks Save and writes nothing', async (_name, act, message) => {
    const before = await test.repos.profile.get();
    const { router } = await open();
    act();
    await save();
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/more/profile');
    expect(await test.repos.profile.get()).toEqual(before);
  });

  it('validation parity: Other without a name', async () => {
    await open();
    await userEvent.click(screen.getByRole('radio', { name: 'Other' }));
    await save();
    expect(screen.getByText('Add a procedure name, or choose another option.')).toBeInTheDocument();
  });
});

describe('saving (AC32, AC34)', () => {
  it('Save writes one profile version, returns to /more and shows "Profile saved."', async () => {
    const changesBefore = (await test.db.changes.toArray()).filter((c) => c.entity === 'profile').length;
    const { router } = await open();
    setDate('Hospital discharge date', '2026-10-18');
    await save();
    await waitFor(() => expect(router.state.location.pathname).toBe('/more'));
    expect(await screen.findByText('Profile saved.')).toBeInTheDocument();
    expect((await test.repos.profile.get())?.dischargeDate).toBe('2026-10-18');
    expect((await test.db.changes.toArray()).filter((c) => c.entity === 'profile')).toHaveLength(changesBefore + 1);
  });

  it('clearing a field removes it', async () => {
    const { router } = await open();
    setDate('Hospital discharge date', '');
    await save();
    await waitFor(() => expect(router.state.location.pathname).toBe('/more'));
    expect(await test.repos.profile.get()).not.toHaveProperty('dischargeDate');
  });

  it('AC32: ileostomy → none shows the bowel-movements message and clears the module overrides', async () => {
    await test.services.settings.update({ modules: { ostomy: true, bowel: false } });
    const { router } = await open();
    await userEvent.click(ostomyRadio('No'));
    await save();
    await waitFor(() => expect(router.state.location.pathname).toBe('/more'));
    expect(
      await screen.findByText('Profile saved. Check-ins will now ask about bowel movements. Past entries stay as they are.'),
    ).toBeInTheDocument();
    expect((await test.services.settings.get()).modules).toEqual({});
    expect(await test.repos.profile.get()).not.toHaveProperty('plannedReversalDate');
  });

  it('AC32: none → colostomy shows the ostomy-output variant', async () => {
    await test.services.profile.update({ ostomy: 'none' });
    const { router } = await open();
    await userEvent.click(ostomyRadio('Colostomy'));
    await save();
    await waitFor(() => expect(router.state.location.pathname).toBe('/more'));
    expect(await screen.findByText('Profile saved. Check-ins will now ask about ostomy output. Past entries stay as they are.')).toBeInTheDocument();
  });
});

describe('draft (AC35)', () => {
  it('unsaved edits are offered when returning, and Continue restores them', async () => {
    const first = await open();
    setDate('Hospital discharge date', '2026-10-20');
    await waitFor(async () => expect(await test.db.drafts.get('profile-edit')).toBeDefined(), { timeout: 2000 });
    first.unmount();

    await open();
    expect(screen.getByText(/^Continue your profile edits from /)).toBeInTheDocument();
    expect(screen.getByLabelText('Hospital discharge date')).toHaveValue('2026-10-17');
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByLabelText('Hospital discharge date')).toHaveValue('2026-10-20');
  });

  it('Discard deletes the draft', async () => {
    await test.repos.drafts.put('profile-edit', {
      surgery: { procedureType: 'lar', procedureOther: '', surgeryDate: '2026-10-12', dischargeDate: '2026-10-20' },
      ostomy: { ostomy: 'none', plannedReversalDate: '' },
      constraints: { allergies: [], intolerances: [], preferences: [] },
    });
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Discard' }));
    await waitFor(async () => expect(await test.db.drafts.get('profile-edit')).toBeUndefined());
    expect(screen.queryByText(/^Continue your profile edits/)).toBeNull();
  });
});

describe('focus from the Today card', () => {
  it('router state { focus: "surgeryDate" } focuses the Surgery date field', async () => {
    vi.useRealTimers();
    await open({ focus: 'surgeryDate' });
    await waitFor(() => expect(screen.getByLabelText('Surgery date')).toHaveFocus());
  });
});

describe('clearing the procedure (review 002 #4)', () => {
  it('Clear removes the chosen procedure and Save removes the stored field', async () => {
    const { router } = await open();
    await userEvent.click(screen.getByRole('button', { name: 'Clear procedure' }));
    expect(screen.getByRole('radio', { name: 'LAR' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByText('Low anterior resection')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Clear procedure' })).toBeNull();
    await save();
    await waitFor(() => expect(router.state.location.pathname).toBe('/more'));
    expect(await test.repos.profile.get()).not.toHaveProperty('procedureType');
  });

  it('clearing Other also clears its name', async () => {
    await test.services.profile.update({ procedureType: 'other', procedureOther: 'Ileocecal resection' });
    const { router } = await open();
    await userEvent.click(screen.getByRole('button', { name: 'Clear procedure' }));
    expect(screen.queryByLabelText('Procedure name')).toBeNull();
    await save();
    await waitFor(() => expect(router.state.location.pathname).toBe('/more'));
    const saved = await test.repos.profile.get();
    expect(saved).not.toHaveProperty('procedureType');
    expect(saved).not.toHaveProperty('procedureOther');
  });
});
