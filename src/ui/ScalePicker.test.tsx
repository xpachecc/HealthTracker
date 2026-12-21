import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { ScalePicker } from './ScalePicker';

function Harness() {
  const [value, setValue] = useState<number | undefined>(undefined);
  return <ScalePicker label="Pain" polarity="symptom" value={value} onChange={setValue} anchors={{ low: '0 = No pain', high: '10 = Worst imaginable' }} />;
}

describe('ScalePicker', () => {
  it('is a labelled radiogroup of 0–10, unset by default, with a Clear button', () => {
    render(<Harness />);
    expect(screen.getByRole('radiogroup', { name: 'Pain' })).toBeInTheDocument();
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(11);
    expect(radios.every((radio) => radio.getAttribute('aria-checked') === 'false')).toBe(true);
    expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument();
    expect(screen.getByText('0 = No pain')).toBeInTheDocument();
  });

  it('selects a value with a ✓ and word readout, and Clear returns to unset', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('radio', { name: '6, moderate' }));
    const six = screen.getByRole('radio', { name: '6, moderate' });
    expect(six).toHaveAttribute('aria-checked', 'true');
    expect(six).toHaveTextContent('6✓');
    expect(screen.getByText('6 · Moderate')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getAllByRole('radio').every((radio) => radio.getAttribute('aria-checked') === 'false')).toBe(true);
  });

  it('arrow keys move the selection', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('radio', { name: '9, very severe' }));
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    expect(screen.getByRole('radio', { name: '10, very severe' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('radio', { name: '9, very severe' })).toHaveFocus();
  });

  it('uses positive-scale words', () => {
    render(<ScalePicker label="Energy" polarity="positive" value={8} onChange={() => undefined} />);
    expect(screen.getByRole('radio', { name: '8, good' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('0 = Very low')).toBeInTheDocument();
  });
});
