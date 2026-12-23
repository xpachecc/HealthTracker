import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BottomNav } from './BottomNav';
import { PercentEatenPicker } from './PercentEatenPicker';
import { PrepPicker } from './PrepPicker';
import { QuantityInput } from './QuantityInput';
import { ScalePicker } from './ScalePicker';
import { SegmentedControl } from './SegmentedControl';
import { UnitPicker } from './UnitPicker';

// Spec 013 FR-6: a selected option is never shown by colour alone. It also has a ✓ and bold text.
const noop = vi.fn();

function expectOnlySelected(elements: HTMLElement[], selected: HTMLElement) {
  for (const element of elements) {
    const marked = element === selected;
    expect(element.textContent.includes('✓')).toBe(marked);
    expect(element.classList.contains('font-semibold')).toBe(marked);
  }
}

describe('selected options (FR-6)', () => {
  it('scale value', () => {
    render(<ScalePicker label="Pain" polarity="symptom" value={6} onChange={noop} />);
    expectOnlySelected(screen.getAllByRole('radio'), screen.getByRole('radio', { name: '6, moderate' }));
  });

  it('segment', () => {
    const options = [
      { value: 'stage', label: 'Stage' },
      { value: 'foods', label: 'Foods' },
    ];
    render(<SegmentedControl label="Section" options={options} value="foods" onChange={noop} />);
    expectOnlySelected(screen.getAllByRole('radio'), screen.getByRole('radio', { name: /Foods/ }));
  });

  it('amount-eaten chip', () => {
    const options = [
      { value: 50, label: '½' },
      { value: 100, label: 'All' },
    ];
    render(<PercentEatenPicker label="Eaten" options={options} value={50} onChange={noop} />);
    expectOnlySelected(screen.getAllByRole('button'), screen.getByRole('button', { name: /½/ }));
  });

  it('preparation chip', () => {
    const options = [
      { value: 'raw', label: 'Raw' },
      { value: 'baked', label: 'Baked' },
    ];
    render(
      <PrepPicker
        label="Preparation"
        options={options}
        value="baked"
        onChange={noop}
        otherLabel="Other"
        otherText=""
        onOtherText={noop}
        otherMaxLength={40}
      />,
    );
    expectOnlySelected(screen.getAllByRole('button'), screen.getByRole('button', { name: /Baked/ }));
  });

  it('quick amount chip', () => {
    render(
      <QuantityInput
        label="Amount"
        value={0.5}
        step={0.25}
        parse={Number}
        onChange={noop}
        quickChips={[
          { value: 0.5, label: '½' },
          { value: 1, label: '1' },
        ]}
        decreaseLabel="Less"
        increaseLabel="More"
        quickLabel="Quick amounts"
        max={10}
      />,
    );
    expectOnlySelected(screen.getAllByRole('button'), screen.getByRole('button', { name: '½' }));
  });

  it('unit chip', () => {
    const chips = [
      { value: 'cup', label: 'cup', spoken: 'cup' },
      { value: 'floz', label: 'fl oz', spoken: 'fluid ounces' },
    ];
    render(
      <UnitPicker
        label="Unit"
        chips={chips}
        groups={[]}
        value="floz"
        onChange={noop}
        moreLabel="More"
        closeLabel="Close"
      />,
    );
    expectOnlySelected(screen.getAllByRole('button'), screen.getByRole('button', { name: /fl oz/ }));
  });

  it('current tab has the bar above it and a bold label', () => {
    render(
      <BottomNav
        label="Main"
        items={[
          { kind: 'link', id: 'today', label: 'Today', icon: 'home', href: '/today', current: true },
          { kind: 'link', id: 'more', label: 'More', icon: 'more', href: '/more', current: false },
        ]}
      />,
    );
    expect(screen.getByRole('link', { name: 'Today' })).toHaveClass('c-tab-current', 'font-bold');
    expect(screen.getByRole('link', { name: 'More' })).not.toHaveClass('c-tab-current');
    expect(screen.getByRole('link', { name: 'More' })).not.toHaveClass('font-bold');
  });
});

describe('scale colours', () => {
  it('never uses red, whatever the value', () => {
    for (let value = 0; value <= 10; value += 1) {
      const { container, unmount } = render(
        <ScalePicker label="Pain" polarity="symptom" value={value} onChange={noop} />,
      );
      expect(container.innerHTML).not.toMatch(/destructive|danger|red-/);
      unmount();
    }
  });
});
