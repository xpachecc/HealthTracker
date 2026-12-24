import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { DurationChips } from './DurationChips';
import { PainLocationChips } from './PainLocationChips';

// Spec 013 FR-6: the chosen chip has a ✓ and bold text, and looks like every other chosen chip in the app.
const noop = vi.fn();

function expectOnlySelected(name: RegExp) {
  const selected = screen.getByRole('radio', { name });
  for (const chip of screen.getAllByRole('radio')) {
    expect(chip.textContent.includes('✓')).toBe(chip === selected);
    expect(chip.classList.contains('font-semibold')).toBe(chip === selected);
    expect(chip.classList.contains('c-option-on')).toBe(chip === selected);
  }
}

it('duration', () => {
  render(<DurationChips value={{ bucket: 'from_1_to_3_h' }} onChange={noop} />);
  expectOnlySelected(/1–3 h/);
});

it('custom duration', () => {
  render(<DurationChips value={{ customMinutes: 20 }} onChange={noop} />);
  expectOnlySelected(/Custom/);
});

it('pain location', () => {
  render(<PainLocationChips value="lower_left" ostomyEnabled={false} onChange={noop} />);
  expectOnlySelected(/Lower left/);
});
