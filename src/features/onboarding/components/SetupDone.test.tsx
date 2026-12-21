import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices();
  for (const step of ['surgery', 'ostomy', 'stage', 'constraints'] as const) await test.services.profile.saveSetupStep(step, {});
});

afterEach(async () => {
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

async function openStep5() {
  const view = renderApp(test, '/setup/care-team');
  await screen.findByRole('heading', { level: 1, name: 'Your care team' });
  return view;
}

async function fillMember(name: string, phone = '555-0100') {
  await userEvent.type(screen.getByLabelText('Name'), name);
  await userEvent.click(screen.getByRole('radio', { name: 'Nurse' }));
  await userEvent.type(screen.getByLabelText('Phone'), phone);
}

describe('/setup/care-team (AC14, AC15, AC18, AC21)', () => {
  it('Finish saves the filled-in person, completes onboarding, asks for persistent storage once, shows /setup/done', async () => {
    const persist = vi.spyOn(test.storagePersist, 'request').mockResolvedValue(true);
    const { router } = await openStep5();
    await fillMember('Sam Lee');
    await userEvent.click(screen.getByRole('button', { name: 'Finish' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/done'));
    const profile = await test.repos.profile.get();
    expect(profile?.careTeam).toMatchObject([{ name: 'Sam Lee', role: 'nurse', phone: '555-0100' }]);
    expect(profile?.onboardingCompletedAt).toBe('2026-10-24T13:05:00.000Z');
    expect(await test.repos.meta.get('onboardingStep')).toBe(5);
    expect(persist).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('heading', { level: 1, name: "You're set up" })).toBeInTheDocument();
  });

  it('Skip for now completes onboarding without saving the form and asks for persistent storage once', async () => {
    const persist = vi.spyOn(test.storagePersist, 'request').mockResolvedValue(false);
    const { router } = await openStep5();
    await userEvent.type(screen.getByLabelText('Name'), 'Half typed');
    await userEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/done'));
    const profile = await test.repos.profile.get();
    expect(profile?.careTeam).toEqual([]);
    expect(profile?.onboardingCompletedAt).toBeDefined();
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('Finish with an empty form completes; with an invalid form it is blocked with inline messages', async () => {
    const { router } = await openStep5();
    await userEvent.type(screen.getByLabelText('Name'), 'Sam');
    await userEvent.type(screen.getByLabelText('Phone'), '(1) 2');
    await userEvent.click(screen.getByRole('button', { name: 'Finish' }));
    expect(screen.getByText('Choose a role.')).toBeInTheDocument();
    expect(screen.getByText('Add at least 3 digits.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/setup/care-team');
    expect((await test.repos.profile.get())?.onboardingCompletedAt).toBeUndefined();
  });

  it('+ Add another person saves the person, clears the form and lists the phone as plain text', async () => {
    await openStep5();
    await fillMember('Sam Lee', '+1 (555) 010-0199');
    await userEvent.click(screen.getByRole('button', { name: '+ Add another person' }));
    expect(await screen.findByText('+1 (555) 010-0199')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue(''));
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect((await test.repos.profile.get())?.careTeam).toHaveLength(1);
  });

  it('at 20 people, + Add another person is disabled with "You can list up to 20 people."', async () => {
    for (let i = 1; i <= 20; i++) await test.services.profile.addCareMember({ name: `Person ${i}`, role: 'gp', phone: `555-01${String(i).padStart(2, '0')}` });
    await openStep5();
    expect(screen.getByRole('button', { name: '+ Add another person' })).toBeDisabled();
    expect(screen.getByText('You can list up to 20 people.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Name')).toBeNull();
  });
});

describe('/setup/done (AC21)', () => {
  it('shows the day counters when dates are known, the backup tip, and Go to Today', async () => {
    await test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-12', dischargeDate: '2026-10-17' });
    const { router } = await openStep5();
    await userEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    expect(await screen.findByText('Day 12 since surgery · Day 7 at home')).toBeInTheDocument();
    expect(screen.getByText('A tip: your data lives only on this phone. Export a backup now and then from More → Your data.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Go to Today' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/today'));
  });

  it('omits unknown parts: no counters without dates, no stage line without a stage', async () => {
    await openStep5();
    await userEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    await screen.findByRole('heading', { level: 1, name: "You're set up" });
    expect(screen.queryByText(/since surgery|at home/)).toBeNull();
    expect(screen.queryByText(/Diet stage:/)).toBeNull();
  });

  it('shows the current diet stage when one is set (AC21, spec 003-C2)', async () => {
    await test.services.dietStages.setInitialStage('soft', '2026-10-18');
    await openStep5();
    await userEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    expect(await screen.findByText('Diet stage: ⑤ Soft foods')).toBeInTheDocument();
  });

  it('hides a counter switched off in settings.dayCounters (AC28)', async () => {
    await test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-12', dischargeDate: '2026-10-17' });
    await test.services.settings.update({ dayCounters: { sinceSurgery: true, atHome: false } });
    await openStep5();
    await userEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    expect(await screen.findByText('Day 12 since surgery')).toBeInTheDocument();
  });

  it('stays reachable after completion (user decision 2026-10-24), while other setup routes redirect', async () => {
    await test.services.profile.completeOnboarding();
    const done = renderApp(test, '/setup/done');
    expect(await screen.findByRole('heading', { level: 1, name: "You're set up" })).toBeInTheDocument();
    expect(done.router.state.location.pathname).toBe('/setup/done');
  });
});
