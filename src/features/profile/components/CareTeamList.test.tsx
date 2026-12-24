import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices();
  await test.services.profile.saveSetupStep('surgery', {});
  await test.services.profile.completeOnboarding();
});

afterEach(async () => {
  cleanup();
  vi.useRealTimers();
  await test.modules.refresh();
  await test.dispose();
});

const names = async () => ((await test.repos.profile.get())?.careTeam ?? []).map((m) => m.name);

async function addPeople(...list: string[]) {
  for (const name of list) await test.services.profile.addCareMember({ name, role: 'nurse', phone: '555-0100' });
}

async function open() {
  const view = renderApp(test, '/more/care-team');
  await screen.findByRole('heading', { level: 1, name: 'Care team' });
  return view;
}

const cardOf = (name: string) => screen.getByText(name).closest('li') as HTMLElement;

describe('/more/care-team (AC14–AC18)', () => {
  it('lists cards with name, role label and phone as plain text; no tel: link or call button', async () => {
    await test.services.profile.addCareMember({ name: 'Dr. A. Rivera', role: 'surgeon', phone: '+1 (555) 010-0199' });
    await open();
    const card = await waitFor(() => cardOf('Dr. A. Rivera'));
    expect(within(card).getByText('Surgeon')).toBeInTheDocument();
    expect(within(card).getByText('+1 (555) 010-0199').tagName).toBe('SPAN');
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    expect(screen.queryByRole('button', { name: /call/i })).toBeNull();
  });

  it('+ Add person opens the form; Save validates and appends', async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: '+ Add person' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Add a name (up to 80 characters).')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Name'), 'Sam Lee');
    await userEvent.click(screen.getByRole('radio', { name: 'Other' }));
    await userEvent.type(screen.getByLabelText('Role name'), 'Stoma nurse');
    await userEvent.type(screen.getByLabelText('Phone'), '555 0199');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect(await names()).toEqual(['Sam Lee']));
    expect(await screen.findByText('Stoma nurse')).toBeInTheDocument();
  });

  it('Edit changes a person in place', async () => {
    await addPeople('Ann', 'Ben');
    await open();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit: Ben' }));
    const name = screen.getByLabelText('Name');
    await userEvent.clear(name);
    await userEvent.type(name, 'Ben Ortiz');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect(await names()).toEqual(['Ann', 'Ben Ortiz']));
  });

  it('AC16: Move up / Move down buttons reorder and persist; edges are disabled', async () => {
    await addPeople('Ann', 'Ben', 'Cy');
    await open();
    expect(await screen.findByRole('button', { name: 'Move up: Ann' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move down: Cy' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Move up: Cy' }));
    await waitFor(async () => expect(await names()).toEqual(['Ann', 'Cy', 'Ben']));
    await userEvent.click(screen.getByRole('button', { name: 'Move down: Ann' }));
    await waitFor(async () => expect(await names()).toEqual(['Cy', 'Ann', 'Ben']));
    await waitFor(() => expect(screen.getAllByRole('listitem').map((li) => li.querySelector('[data-slot="member-name"]')?.textContent)).toEqual(['Cy', 'Ann', 'Ben']));
  });

  it('AC17: Delete shows "Removed <name>." with Undo for ≥ 10 s; Undo restores the same position', async () => {
    await addPeople('Ann', 'Ben', 'Cy');
    const before = (await test.repos.profile.get())?.careTeam;
    await open();
    await userEvent.click(await screen.findByRole('button', { name: 'Delete: Ben' }));
    await waitFor(async () => expect(await names()).toEqual(['Ann', 'Cy']));
    const snackbar = await screen.findByText('Removed Ben.');
    expect(snackbar.closest('[role="status"]')).not.toBeNull();

    // Still there after 9.5 s.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    act(() => vi.advanceTimersByTime(9_500));
    expect(screen.getByText('Removed Ben.')).toBeInTheDocument();
    vi.useRealTimers();

    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect((await test.repos.profile.get())?.careTeam).toEqual(before));
  });

  it('AC15: at 20 people, + Add person is disabled with "You can list up to 20 people."', async () => {
    await addPeople(...Array.from({ length: 20 }, (_, i) => `Person ${i + 1}`));
    await open();
    expect(await screen.findByRole('button', { name: '+ Add person' })).toBeDisabled();
    expect(screen.getByText('You can list up to 20 people.')).toBeInTheDocument();
  });

  it('shows a calm empty state', async () => {
    await open();
    expect(await screen.findByText('No one added yet. Add the people you may want to reach.')).toBeInTheDocument();
  });
});
