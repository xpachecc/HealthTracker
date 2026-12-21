import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { completeOnboarding, installTapCounter, resetTaps, tapCount } from './helpers';

// Spec 006 E2E: T2 (AC2 six-tap minimal check-in), AC3 (autosave survives a reload mid-entry), T30 (AC30 past day
// from the Journal). Synthetic data only. Tap count per UX §5 F7: "Minimal: 5 scales + Done = 6 taps from Today card"
// — the card tap that opens the check-in is not counted.
test.use({ timezoneId: 'America/Chicago' });

const NOW = new Date('2026-10-25T01:30:00.000Z'); // Sat Oct 24, 8:30 PM in Chicago

async function setUp(page: Page) {
  await page.clock.setFixedTime(NOW);
  await installTapCounter(page);
  await completeOnboarding(page);
}

const scale = (page: Page, name: string, value: number) =>
  page.getByRole('radiogroup', { name }).getByRole('radio', { name: new RegExp(`^${value},`) });

test('T2: Today card → 5 scales + Done = 6 taps; the row is stored (AC1, AC2)', async ({ page }) => {
  await setUp(page);
  await page.goto('/today');
  await page.getByRole('group', { name: 'How are you today?' }).getByRole('button', { name: 'Check in' }).click();
  await expect(page.locator('main h1')).toHaveText('Check-in · Oct 24');
  await expect(page.getByText('Everything is optional. Saves as you go.')).toBeVisible();

  await resetTaps(page);
  for (const [name, value] of [
    ['Overall', 6],
    ['Energy', 5],
    ['Pain', 3],
    ['Mood', 7],
    ['Appetite', 4],
  ] as const) {
    await scale(page, name, value).click();
  }
  await page.getByRole('button', { name: 'Done' }).click();
  expect(await tapCount(page)).toBe(6);

  await expect(page.locator('main h1')).toHaveText('Today');
  const card = page.getByRole('group', { name: 'Checked in' });
  await expect(card).toContainText('Checked in · Overall 6 · Pain 3');
  // Stored: reopening shows all five values in the collapsed summary.
  await card.getByRole('button', { name: 'Edit' }).click();
  await expect(
    page.getByRole('button', { name: 'How you feel · Overall 6 · Energy 5 · Pain 3 · Mood 7 · Appetite 4, edit' }),
  ).toBeVisible();
});

test('AC3: a value set without Done survives a reload (autosave)', async ({ page }) => {
  await setUp(page);
  await page.goto('/log/checkin/2026-10-24');
  await scale(page, 'Mood', 6).click();
  await page.getByRole('textbox', { name: 'Notes' }).fill('Slept in the chair');
  // The 500 ms debounce writes without Done.
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.getByRole('button', { name: 'How you feel · Mood 6, edit' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Notes · Slept in the chair, edit' })).toBeVisible();
});

test('T30: Journal day → Add entry for this day → Check-in for that past date; Done returns there (AC30, AC33)', async ({
  page,
}) => {
  await setUp(page);
  await page.goto('/journal/2026-10-22');
  const add = page.getByRole('region', { name: 'Add entry for this day' });
  // No check-in yet: only the add entry, no marker.
  await expect(page.getByRole('button', { name: 'Check-in' })).toHaveCount(1);
  await add.getByRole('button', { name: 'Check-in' }).click();
  await expect(page).toHaveURL(/\/log\/checkin\/2026-10-22$/);
  await expect(page.locator('main h1')).toHaveText('Check-in · Oct 22');
  await scale(page, 'Overall', 5).click();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page).toHaveURL(/\/journal\/2026-10-22$/);
  // The marker now shows for that day.
  await expect(page.getByRole('button', { name: 'Check-in' })).toHaveCount(2);
});

test('AC31: a future date redirects to today’s check-in', async ({ page }) => {
  await setUp(page);
  await page.goto('/log/checkin/2026-10-25');
  await expect(page).toHaveURL(/\/log\/checkin\/2026-10-24$/);
  await expect(page.locator('main h1')).toHaveText('Check-in · Oct 24');
});
