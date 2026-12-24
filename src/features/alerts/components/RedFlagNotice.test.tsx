// Spec 005 D5: T27 (AC27 non-modal notice), T28 (AC28 detail contacts), T29 (AC29 read state), T30 UI part (AC30),
// T32 (AC32 several rules: one notice, ordered lines, single Dismiss).
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ReactionDraft } from '../../../application/reactions/reaction-service';
import { FixedClock } from '../../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

const NOW = '2026-10-24T18:55:00.000Z';
let test: TestServices;

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
  await test.services.profile.completeOnboarding();
});

afterEach(async () => {
  cleanup();
  await test.dispose();
});

const flagged = (symptoms: ReactionDraft['symptoms']) =>
  test.services.reactions.logReaction({ observedAt: NOW, mealIds: [], notFoodRelated: true, symptoms });

async function openToday() {
  const view = renderApp(test, '/today');
  await screen.findByRole('heading', { level: 1, name: 'Today' });
  return view;
}
const careNotice = async () => {
  await waitFor(() => expect(document.querySelector('[data-slot="care-notice"]')).not.toBeNull());
  const element = document.querySelector('[data-slot="care-notice"]');
  if (!(element instanceof HTMLElement)) throw new Error('no notice');
  return element;
};

describe('care notice on Today (T27, AC27)', () => {
  it('shows the exact static line, meta, Details and Dismiss; polite status; non-modal; no tel:', async () => {
    await flagged([{ code: 'pain_site.bleeding', severity: 2 }]);
    await openToday();
    const element = await careNotice();
    expect(element).toHaveAttribute('role', 'status');
    expect(element).toHaveAttribute('aria-live', 'polite');
    expect(within(element).getByText('Noted: bleeding. Consider mentioning it to your care team.')).toBeInTheDocument();
    expect(within(element).getByText(/Saved to Notes & prompts\./)).toBeInTheDocument();
    const [alert] = await test.repos.alerts.listUnreadRedFlags();
    expect(within(element).getByRole('link', { name: 'Details' })).toHaveAttribute('href', `/alerts/${alert?.id}`);
    expect(within(element).getByRole('button', { name: 'Dismiss note' })).toBeInTheDocument();
    // Non-modal: no dialog, focus stays on the screen heading, other controls stay operable.
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(element.contains(document.activeElement)).toBe(false);
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    expect(within(element).queryByRole('button', { name: /call/i })).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument();
    // No auto-dismiss: still there after a while.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(element).toBeInTheDocument();
  });

  it('appears after saving a red-flag symptom from the form (lands on Today)', async () => {
    await test.repos.drafts.put('form:reaction-new', {
      observedAt: NOW,
      mealIds: [],
      notFoodRelated: true,
      symptoms: [{ code: 'systemic.fever' }],
      severity: 3,
      perSymptomSeverity: false,
      vomitCount: 1,
    });
    renderApp(test, '/log/reaction/new');
    await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const element = await careNotice();
    expect(element).toHaveTextContent('Noted: fever. Consider mentioning it to your care team.');
    expect(screen.queryByText('Symptom saved.')).toBeNull();
  });
});

describe('read state (T29, T30, T32)', () => {
  it('T32: several rules → one notice, lines in rule order, a single Dismiss marks all read', async () => {
    await flagged([
      { code: 'upper_gi.vomiting', severity: 4, vomitCount: 3 },
      { code: 'systemic.fever', severity: 4 },
      { code: 'pain_site.abdominal_pain', severity: 9 },
      { code: 'pain_site.bleeding', severity: 1 },
    ]);
    await openToday();
    const element = await careNotice();
    expect([...element.querySelectorAll('[data-slot="care-message"]')].map((p) => p.textContent)).toEqual([
      'Noted: bleeding. Consider mentioning it to your care team.',
      'Noted: belly pain at 9/10. Consider mentioning it to your care team.',
      'Noted: fever. Consider mentioning it to your care team.',
      'Noted: vomiting 3 times in 24 hours. Consider mentioning it to your care team.',
    ]);
    expect(within(element).getAllByRole('button', { name: 'Dismiss note' })).toHaveLength(1);
    await userEvent.click(within(element).getByRole('button', { name: 'Dismiss note' }));
    await waitFor(() => expect(document.querySelector('[data-slot="care-notice"]')).toBeNull());
    const all = await test.repos.alerts.all();
    expect(all).toHaveLength(4);
    for (const alert of all) expect(alert).toMatchObject({ status: 'read', readAt: NOW });
  });

  it('T29: Details marks the notice read and opens the alert detail', async () => {
    await flagged([{ code: 'pain_site.bleeding', severity: 1 }]);
    const { router } = await openToday();
    const element = await careNotice();
    await userEvent.click(within(element).getByRole('link', { name: 'Details' }));
    await screen.findByRole('heading', { level: 1, name: 'Care note' });
    expect(router.state.location.pathname).toMatch(/^\/alerts\//);
    await waitFor(async () => expect(await test.repos.alerts.listUnreadRedFlags()).toEqual([]));
  });

  it('T30: a qualifying save while the alert is unread shows the notice again; once read, nothing shows', async () => {
    await flagged([{ code: 'pain_site.bleeding', severity: 1 }]);
    const again = await flagged([{ code: 'pain_site.bleeding', severity: 2 }]);
    expect(again.showNotice).toBe(true);
    await openToday();
    expect(await careNotice()).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss note' }));
    await waitFor(() => expect(document.querySelector('[data-slot="care-notice"]')).toBeNull());
    const third = await flagged([{ code: 'pain_site.bleeding', severity: 2 }]);
    expect(third.showNotice).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(document.querySelector('[data-slot="care-notice"]')).toBeNull();
  });
});

describe('red-flag alert detail (T28, AC28)', () => {
  it('shows the stored message and care-team contacts as plain text (no tel:)', async () => {
    await test.services.profile.update({
      careTeam: [{ id: crypto.randomUUID(), name: 'Dr. Rivera', role: 'surgeon', phone: '555-0100' }],
    });
    const { redFlags } = await flagged([{ code: 'pain_site.bleeding', severity: 1 }]);
    renderApp(test, `/alerts/${redFlags[0]?.id}`);
    expect(await screen.findByText('Noted: bleeding. Consider mentioning it to your care team.')).toBeInTheDocument();
    const team = await screen.findByRole('region', { name: 'Your care team' });
    expect(team).toHaveTextContent('Dr. Rivera · Surgeon · 555-0100');
    expect(within(team).queryByRole('link')).toBeNull();
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
  });

  it('with no contacts, offers the More → Care team text link', async () => {
    const { redFlags } = await flagged([{ code: 'systemic.fever', severity: 1 }]);
    renderApp(test, `/alerts/${redFlags[0]?.id}`);
    const link = await screen.findByRole('link', { name: 'More → Care team' });
    expect(link).toHaveAttribute('href', '/more/care-team');
    expect(link.parentElement).toHaveTextContent(
      "You haven't added care team contacts. You can add them in More → Care team.",
    );
  });
});
