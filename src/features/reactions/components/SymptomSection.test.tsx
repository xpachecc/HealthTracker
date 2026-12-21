// Spec 005 D4: T11 (AC11), T13 (AC13), T17 (AC17), T20 (AC20), T21 (AC21), onset (AC18), duration (AC19), custom
// symptom add + dedupe (AC14, AC15), grouped save (AC12).
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildMealItem } from '../../../test/factories/meal';
import { FixedClock } from '../../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

const NOW = '2026-10-24T18:55:00.000Z'; // 1:55 PM Chicago
let test: TestServices;
let lunch: string;

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
  await test.services.profile.completeOnboarding();
  lunch = (
    await test.repos.meals.put({
      id: crypto.randomUUID(),
      eatenAt: '2026-10-24T17:40:00.000Z',
      mealType: 'lunch',
      items: [buildMealItem({ id: crypto.randomUUID(), foodName: 'Broth' })],
    })
  ).id;
});

afterEach(async () => {
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

async function open() {
  const view = renderApp(test, '/log/reaction/new');
  await screen.findByRole('heading', { level: 1, name: 'Log symptom' });
  await screen.findByRole('checkbox', { name: /Lunch/ });
  return view;
}
const chip = (name: string) => screen.getByRole('button', { name: new RegExp(`^(✓ )?${name}`) });
const strength = (label = 'How strong?') => screen.getByRole('radiogroup', { name: label });

describe('symptom chips (T11, AC11)', () => {
  it('groups, labels and order per the reference; "Yours" with custom symptoms; hidden ones left out', async () => {
    await test.services.customSymptoms.create('Gurgling', 'lower_gi');
    await test.services.settings.hideSymptom('lower_gi.gas');
    await open();
    await screen.findByRole('button', { name: 'Gurgling' });
    const groups = screen.getAllByRole('group').filter((g) => g.classList.contains('reaction-symptoms__group'));
    expect(
      groups.map((g) => [
        g.getAttribute('aria-label'),
        within(g)
          .getAllByRole('button')
          .map((b) => b.textContent),
      ]),
    ).toEqual([
      ['Stomach & digestion — upper', ['Nausea', 'Vomiting', 'Reflux/heartburn', 'Early fullness', 'Low appetite']],
      [
        'Bowel — lower',
        [
          'Bloating',
          'Cramping',
          'Diarrhea',
          'Constipation',
          'Urgency',
          'Clusteringfrequent small bowel movements or leakage (LARS)',
        ],
      ],
      ['Pain & surgical site', ['Belly pain', 'Incision pain', 'Bleeding']],
      ['Whole body', ['Tired', 'Dizzy', 'Sweaty/racing heartafter eating', 'Fever']],
      ['Yours', ['Gurgling', '+ Add symptom']],
    ]);
    expect(chip('Clustering')).toHaveAccessibleDescription('frequent small bowel movements or leakage (LARS)');
  });

  it('chips toggle with aria-pressed and a ✓', async () => {
    await open();
    await userEvent.click(chip('Bloating'));
    expect(chip('Bloating')).toHaveAttribute('aria-pressed', 'true');
    expect(chip('Bloating')).toHaveTextContent('✓ Bloating');
    await userEvent.click(chip('Bloating'));
    expect(chip('Bloating')).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('severity (T13, T17)', () => {
  it('T17: unset by default, anchors "0 = Barely there · 10 = Worst", value announced with its word', async () => {
    await open();
    const scale = strength();
    for (const radio of within(scale).getAllByRole('radio')) expect(radio).not.toBeChecked();
    expect(screen.getByText('0 = Barely there')).toBeInTheDocument();
    expect(screen.getByText('10 = Worst')).toBeInTheDocument();
    await userEvent.click(within(scale).getByRole('radio', { name: '4, moderate' }));
    expect(screen.getByText('4 · Moderate')).toBeInTheDocument();
  });

  it('T12/T13: Bloating + Gas share one severity, or each gets its own with "Set severity for each"', async () => {
    await open();
    await userEvent.click(chip('Bloating'));
    await userEvent.click(chip('Gas'));
    await userEvent.click(screen.getByRole('checkbox', { name: /Lunch/ }));
    await userEvent.click(screen.getByLabelText('Set severity for each'));
    await userEvent.click(within(strength('How strong? Bloating')).getByRole('radio', { name: '2, mild' }));
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByText('Choose a symptom')).toBeInTheDocument();
    await userEvent.click(within(strength('How strong? Gas')).getByRole('radio', { name: '6, moderate' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Symptom saved.');
    const saved = await test.repos.reactions.all();
    expect(saved.map((r) => [r.symptomCode, r.severity]).sort()).toEqual([
      ['lower_gi.bloating', 2],
      ['lower_gi.gas', 6],
    ]);
    expect(saved[0]?.entryGroupId).toBeDefined();
    expect(saved[1]?.entryGroupId).toBe(saved[0]?.entryGroupId);
  });
});

describe('Where? and How many times? (T20, T21)', () => {
  it('T20: Where? appears for Belly pain, Incision pain and Bleeding; no Stoma without the ostomy module', async () => {
    await open();
    expect(screen.queryByRole('radiogroup', { name: 'Where?' })).toBeNull();
    await userEvent.click(chip('Bleeding'));
    const where = screen.getByRole('radiogroup', { name: 'Where?' });
    expect(
      within(where)
        .getAllByRole('radio')
        .map((r) => r.textContent),
    ).toEqual([
      'Upper belly',
      'Lower middle',
      'Lower left',
      'Lower right',
      'Incision',
      'Rectal/bottom',
      'Back',
      'Other',
    ]);
    await userEvent.click(chip('Bleeding'));
    await userEvent.click(chip('Tired'));
    expect(screen.queryByRole('radiogroup', { name: 'Where?' })).toBeNull();
  });

  it('T20: Stoma shows with the ostomy module; single select is stored in painLocation', async () => {
    await test.services.profile.update({ ostomy: 'ileostomy' });
    await test.modules.refresh();
    await open();
    await userEvent.click(chip('Belly pain'));
    const where = screen.getByRole('radiogroup', { name: 'Where?' });
    await userEvent.click(within(where).getByRole('radio', { name: 'Stoma' }));
    await userEvent.click(within(where).getByRole('radio', { name: /Lower left/ }));
    expect(within(where).getByRole('radio', { name: /Lower left/ })).toBeChecked();
    expect(within(where).getByRole('radio', { name: /Stoma/ })).not.toBeChecked();
    await userEvent.click(within(strength()).getByRole('radio', { name: '3, mild' }));
    await userEvent.click(screen.getByRole('button', { name: 'Not food-related' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Symptom saved.');
    expect((await test.repos.reactions.all())[0]).toMatchObject({ painLocation: 'lower_left', notFoodRelated: true });
  });

  it('T21: Vomiting reveals a 1–50 stepper defaulting to 1; the count is stored on the vomiting reaction only', async () => {
    await open();
    await userEvent.click(chip('Vomiting'));
    await userEvent.click(chip('Nausea'));
    const stepper = screen.getByRole('group', { name: 'How many times?' });
    expect(within(stepper).getByText('1')).toBeInTheDocument();
    expect(within(stepper).getByRole('button', { name: 'One fewer' })).toBeDisabled();
    await userEvent.click(within(stepper).getByRole('button', { name: 'One more' }));
    expect(within(stepper).getByText('2')).toBeInTheDocument();
    await userEvent.click(within(strength()).getByRole('radio', { name: '5, moderate' }));
    await userEvent.click(screen.getByRole('button', { name: 'Not food-related' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Symptom saved.');
    const saved = await test.repos.reactions.all();
    expect(saved.map((r) => [r.symptomCode, r.vomitCount]).sort()).toEqual([
      ['upper_gi.nausea', undefined],
      ['upper_gi.vomiting', 2],
    ]);
  });
});

describe('onset and duration (AC18, AC19)', () => {
  it('onset "About 1 h 15 min after Lunch", editable; hidden for Not food-related', async () => {
    await open();
    expect(screen.queryByText('When did it start?')).toBeNull();
    await userEvent.click(screen.getByRole('checkbox', { name: /Lunch/ }));
    expect(screen.getByText('About 1 h 15 min after Lunch')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Change' }));
    const input = screen.getByLabelText('Minutes after the meal');
    await userEvent.clear(input);
    await userEvent.type(input, '50');
    expect(screen.getByText('About 50 min after Lunch')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Not food-related' }));
    expect(screen.queryByText('When did it start?')).toBeNull();
  });

  it('duration chips store the representative minutes; Custom stores typed minutes', async () => {
    await open();
    await userEvent.click(chip('Cramping'));
    await userEvent.click(within(strength()).getByRole('radio', { name: '4, moderate' }));
    await userEvent.click(screen.getByRole('checkbox', { name: /Lunch/ }));
    await userEvent.click(screen.getByRole('button', { name: 'More details' }));
    const howLong = screen.getByRole('radiogroup', { name: 'How long?' });
    expect(
      within(howLong)
        .getAllByRole('radio')
        .map((r) => r.textContent),
    ).toEqual(['Still going', '<30 min', '30–60 min', '1–3 h', '3 h+', 'Custom']);
    await userEvent.click(within(howLong).getByRole('radio', { name: '1–3 h' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Symptom saved.');
    expect((await test.repos.reactions.all())[0]).toMatchObject({
      durationMinutes: 120,
      onsetMinutes: 75,
      mealIds: [lunch],
    });
  });
});

describe('+ Add symptom (AC14, AC15)', () => {
  it('a new name becomes a "Yours" chip and is created on Save; nothing is written before', async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: '+ Add symptom' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add symptom' });
    await userEvent.type(within(sheet).getByLabelText('Name'), 'Gurgling');
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Bowel — lower' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(chip('Gurgling')).toHaveAttribute('aria-pressed', 'true');
    expect(await test.db.customSymptoms.count()).toBe(0);
    await userEvent.click(within(strength()).getByRole('radio', { name: '3, mild' }));
    await userEvent.click(screen.getByRole('button', { name: 'Not food-related' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Symptom saved.');
    const [custom] = await test.repos.customSymptoms.all();
    expect(custom).toMatchObject({ name: 'Gurgling', group: 'lower_gi' });
    expect((await test.repos.reactions.all())[0]?.symptomCode).toBe(`custom:${custom?.id}`);
  });

  it('a name equal to a built-in label or a custom symptom selects the existing one', async () => {
    await test.services.customSymptoms.create('Gurgling', 'lower_gi');
    await open();
    for (const name of ['bloating', 'GURGLING']) {
      await userEvent.click(screen.getByRole('button', { name: '+ Add symptom' }));
      const sheet = await screen.findByRole('dialog', { name: 'Add symptom' });
      await userEvent.type(within(sheet).getByLabelText('Name'), name);
      await userEvent.click(within(sheet).getByRole('button', { name: 'Add' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
    expect(chip('Bloating')).toHaveAttribute('aria-pressed', 'true');
    expect(chip('Gurgling')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('button', { name: /Gurgling/ })).toHaveLength(1);
  });
});
