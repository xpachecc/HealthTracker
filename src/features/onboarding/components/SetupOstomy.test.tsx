import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices();
  await test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-12' });
});

afterEach(async () => {
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

const ostomyRadio = (name: string) => within(screen.getByRole('group', { name: 'Do you have an ostomy?' })).getByRole('radio', { name });
const temporaryRadio = (name: string) => within(screen.getByRole('radiogroup', { name: 'Is it temporary?' })).getByRole('radio', { name });
const next = () => userEvent.click(screen.getByRole('button', { name: 'Next' }));

async function open() {
  const view = renderApp(test, '/setup/ostomy');
  await screen.findByRole('heading', { level: 1, name: 'Do you have an ostomy?' });
  return view;
}

describe('/setup/ostomy (AC8)', () => {
  it('shows No / Colostomy / Ileostomy radios, the info note and Step 2 of 5', async () => {
    await open();
    expect(ostomyRadio('No')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Colostomy' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Ileostomy' })).toBeInTheDocument();
    expect(screen.getByText(/check-ins ask about ostomy output instead of bowel movements/)).toBeInTheDocument();
    expect(screen.getByText('Step 2 of 5')).toBeInTheDocument();
  });

  it('"Is it temporary?" appears only for colostomy/ileostomy; the reversal date only when Yes', async () => {
    await open();
    expect(screen.queryByRole('radiogroup', { name: 'Is it temporary?' })).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: 'Colostomy' }));
    expect(screen.getByRole('radiogroup', { name: 'Is it temporary?' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Planned reversal date (optional)')).toBeNull();
    await userEvent.click(temporaryRadio('Yes'));
    expect(screen.getByLabelText('Planned reversal date (optional)')).toHaveAttribute('type', 'date');
    await userEvent.click(ostomyRadio('No'));
    expect(screen.queryByRole('radiogroup', { name: 'Is it temporary?' })).toBeNull();
  });

  it('saves ileostomy with temporary + reversal date and goes to /setup/stage', async () => {
    const { router } = await open();
    await userEvent.click(screen.getByRole('radio', { name: 'Ileostomy' }));
    await userEvent.click(temporaryRadio('Yes'));
    fireEvent.change(screen.getByLabelText('Planned reversal date (optional)'), { target: { value: '2027-01-15' } });
    await next();
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/stage'));
    expect(await test.repos.profile.get()).toMatchObject({ ostomy: 'ileostomy', ostomyTemporary: true, plannedReversalDate: '2027-01-15' });
    expect(await test.repos.meta.get('onboardingStep')).toBe(2);
  });

  it('"Is it temporary?" may stay unanswered (stored absent)', async () => {
    const { router } = await open();
    await userEvent.click(screen.getByRole('radio', { name: 'Colostomy' }));
    await next();
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/stage'));
    const saved = await test.repos.profile.get();
    expect(saved?.ostomy).toBe('colostomy');
    expect(saved).not.toHaveProperty('ostomyTemporary');
  });
});

describe('AC9: switching to No clears temporary and reversal on save', () => {
  it('removes ostomyTemporary and plannedReversalDate', async () => {
    await test.services.profile.saveSetupStep('ostomy', { ostomy: 'ileostomy', ostomyTemporary: true, plannedReversalDate: '2027-01-15' });
    const { router } = await open();
    expect(ostomyRadio('Ileostomy')).toBeChecked();
    await userEvent.click(ostomyRadio('No'));
    await next();
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/stage'));
    const saved = await test.repos.profile.get();
    expect(saved?.ostomy).toBe('none');
    expect(saved).not.toHaveProperty('ostomyTemporary');
    expect(saved).not.toHaveProperty('plannedReversalDate');
  });

  it('answering "No" to temporary removes the reversal date', async () => {
    await test.services.profile.saveSetupStep('ostomy', { ostomy: 'colostomy', ostomyTemporary: true, plannedReversalDate: '2027-01-15' });
    const { router } = await open();
    await userEvent.click(temporaryRadio('No'));
    await next();
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/stage'));
    const saved = await test.repos.profile.get();
    expect(saved?.ostomyTemporary).toBe(false);
    expect(saved).not.toHaveProperty('plannedReversalDate');
  });
});

describe('AC10: reversal date before surgery', () => {
  it('blocks Next with the message and saves nothing', async () => {
    const { router } = await open();
    await userEvent.click(screen.getByRole('radio', { name: 'Ileostomy' }));
    await userEvent.click(temporaryRadio('Yes'));
    fireEvent.change(screen.getByLabelText('Planned reversal date (optional)'), { target: { value: '2026-10-01' } });
    await next();
    expect(screen.getByText('Reversal date is usually after surgery date. Check the date?')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/setup/ostomy');
    expect((await test.repos.profile.get())?.ostomy).toBeUndefined();
  });
});

describe('skip and draft', () => {
  it('Skip saves nothing and goes to /setup/stage', async () => {
    const { router } = await open();
    await userEvent.click(screen.getByRole('radio', { name: 'Colostomy' }));
    await userEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/stage'));
    expect((await test.repos.profile.get())?.ostomy).toBeUndefined();
    expect(await test.repos.meta.get('onboardingStep')).toBe(2);
  });

  it('restores unsaved input from the setup-ostomy draft', async () => {
    const first = await open();
    await userEvent.click(screen.getByRole('radio', { name: 'Ileostomy' }));
    await waitFor(async () => expect((await test.db.drafts.get('setup-ostomy'))?.data).toMatchObject({ ostomy: 'ileostomy' }), {
      timeout: 2000,
    });
    first.unmount();
    await open();
    expect(screen.getByRole('radio', { name: 'Ileostomy' })).toBeChecked();
  });
});
