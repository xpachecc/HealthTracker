import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { SegmentedControl } from './SegmentedControl';

function Harness() {
  const [value, setValue] = useState<'stage' | 'foods'>('stage');
  return (
    <SegmentedControl<'stage' | 'foods'>
      label="Progress section"
      options={[
        { value: 'stage', label: 'Stage' },
        { value: 'foods', label: 'Foods' },
      ]}
      value={value}
      onChange={setValue}
    />
  );
}

describe('SegmentedControl', () => {
  it('is a labelled radiogroup with one checked radio', () => {
    render(<Harness />);
    expect(screen.getByRole('radiogroup', { name: 'Progress section' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Stage/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'Foods' })).toHaveAttribute('aria-checked', 'false');
  });

  it('selects on click and moves with arrow keys (roving tab stop)', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('radio', { name: 'Foods' }));
    expect(screen.getByRole('radio', { name: /Foods/ })).toHaveAttribute('aria-checked', 'true');
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: /Stage/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: /Stage/ })).toHaveFocus();
    expect(screen.getByRole('radio', { name: 'Foods' })).toHaveAttribute('tabindex', '-1');
  });
});
