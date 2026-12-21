import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { ConstraintListEditor } from './ConstraintListEditor';

function Harness({ initial = [] as string[] }) {
  const [list, setList] = useState(initial);
  return (
    <>
      <ConstraintListEditor label="Intolerances" list={list} onChange={setList} />
      <output data-testid="stored">{JSON.stringify(list)}</output>
    </>
  );
}

const stored = () => JSON.parse(screen.getByTestId('stored').textContent ?? '[]') as string[];
const openAdd = () => userEvent.click(screen.getByRole('button', { name: '+ Add — Intolerances' }));
const suggestions = () => within(screen.getByRole('group', { name: 'Suggestions for Intolerances' }));

describe('ConstraintListEditor (AC12, AC13)', () => {
  it('+ Add shows a text field and the nine suggestion chips', async () => {
    render(<Harness />);
    await openAdd();
    expect(screen.getByLabelText('Add to Intolerances')).toBeInTheDocument();
    expect(suggestions().getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Lactose',
      'Gluten',
      'Spicy food',
      'Caffeine',
      'Alcohol',
      'Peanuts',
      'Shellfish',
      'Vegetarian',
      'Vegan',
    ]);
  });

  it('a suggestion chip stores its code and shows a removable chip with the label', async () => {
    render(<Harness />);
    await openAdd();
    await userEvent.click(suggestions().getByRole('button', { name: 'Spicy food' }));
    expect(stored()).toEqual(['spicy']);
    expect(screen.getByRole('button', { name: 'Remove Spicy food' })).toBeInTheDocument();
  });

  it('free text is stored trimmed', async () => {
    render(<Harness />);
    await openAdd();
    await userEvent.type(screen.getByLabelText('Add to Intolerances'), '  Raw onion {Enter}');
    expect(stored()).toEqual(['Raw onion']);
    expect(screen.getByLabelText('Add to Intolerances')).toHaveValue('');
  });

  it('duplicates (case/diacritic-insensitive) are silently not added', async () => {
    render(<Harness initial={['lactose', 'Café']} />);
    await openAdd();
    await userEvent.click(suggestions().getByRole('button', { name: 'Lactose' }));
    await userEvent.type(screen.getByLabelText('Add to Intolerances'), 'LACTOSE{Enter}');
    await userEvent.type(screen.getByLabelText('Add to Intolerances'), 'cafe{Enter}');
    expect(stored()).toEqual(['lactose', 'Café']);
    expect(screen.queryByText("That's the maximum for this list.")).toBeNull();
  });

  it('the 51st entry shows "That\'s the maximum for this list." and is not added', async () => {
    render(<Harness initial={Array.from({ length: 50 }, (_, i) => `food ${i + 1}`)} />);
    await openAdd();
    await userEvent.type(screen.getByLabelText('Add to Intolerances'), 'food 51{Enter}');
    expect(stored()).toHaveLength(50);
    expect(screen.getByText("That's the maximum for this list.")).toHaveAttribute('role', 'status');
  });

  it('limits free text to 60 characters', async () => {
    render(<Harness />);
    await openAdd();
    expect(screen.getByLabelText('Add to Intolerances')).toHaveAttribute('maxLength', '60');
  });

  it('removing a chip removes the entry', async () => {
    render(<Harness initial={['lactose', 'Raw onion']} />);
    await userEvent.click(screen.getByRole('button', { name: 'Remove Lactose' }));
    expect(stored()).toEqual(['Raw onion']);
  });
});
