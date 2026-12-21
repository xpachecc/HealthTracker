import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Disclosure } from './Disclosure';
import { SaveErrorBanner } from './SaveErrorBanner';
import { StickySaveBar } from './StickySaveBar';

describe('Disclosure', () => {
  it('toggles aria-expanded and the panel', async () => {
    const onToggle = vi.fn();
    render(
      <Disclosure summary="More details" onToggle={onToggle}>
        <p>Brand</p>
      </Disclosure>,
    );
    const toggle = screen.getByRole('button', { name: /More details/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('Brand')).not.toBeVisible();

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Brand')).toBeVisible();
    expect(onToggle).toHaveBeenCalledWith(true);
  });
});

describe('StickySaveBar', () => {
  it('disables Save with a visible reason until minimum data exists', () => {
    render(<StickySaveBar label="Save meal" onSave={() => undefined} disabledReason="Add at least one food" />);
    const save = screen.getByRole('button', { name: 'Save meal' });
    expect(save).toBeDisabled();
    expect(save).toHaveAccessibleDescription('Add at least one food');
  });

  it('saves and offers a secondary action', async () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    render(<StickySaveBar label="Save meal" onSave={onSave} secondary={{ label: 'Cancel', onClick: onCancel }} />);
    await userEvent.click(screen.getByRole('button', { name: 'Save meal' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('SaveErrorBanner (UX §7 copy)', () => {
  it('shows nothing before a failure, the draft message after one, and the backup hint after two', () => {
    const { rerender } = render(<SaveErrorBanner failures={0} />);
    expect(screen.queryByRole('alert')).toBeNull();
    rerender(<SaveErrorBanner failures={1} />);
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't save just now. Your entry is kept as a draft — try again.");
    expect(screen.getByRole('alert')).not.toHaveTextContent('export a backup');
    rerender(<SaveErrorBanner failures={2} />);
    expect(screen.getByRole('alert')).toHaveTextContent('If this keeps happening, export a backup from More → Your data.');
  });
});
