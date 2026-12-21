import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Sheet } from './Sheet';

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <Sheet open={open} title="Add" closeLabel="Close" onClose={() => setOpen(false)}>
        <button type="button">Meal</button>
        <button type="button">Drink</button>
      </Sheet>
    </>
  );
}

async function openSheet() {
  render(<Harness />);
  const invoker = screen.getByRole('button', { name: 'Open' });
  await userEvent.click(invoker);
  return invoker;
}

describe('Sheet (AC18 mechanics)', () => {
  it('opens as a modal dialog with focus on its title', async () => {
    await openSheet();
    const dialog = screen.getByRole('dialog', { name: 'Add' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('heading', { name: 'Add' })).toHaveFocus();
  });

  it.each([
    ['Esc', async () => userEvent.keyboard('{Escape}')],
    ['scrim tap', async () => userEvent.click(screen.getByTestId('sheet-scrim'))],
    ['Close button', async () => userEvent.click(screen.getByRole('button', { name: 'Close' }))],
    [
      'swipe down',
      async () => {
        const handle = screen.getByTestId('sheet-handle');
        fireEvent.touchStart(handle, { touches: [{ clientY: 100 }] });
        fireEvent.touchEnd(handle, { changedTouches: [{ clientY: 260 }] });
      },
    ],
  ])('closes via %s and returns focus to the invoker', async (_name, close) => {
    const invoker = await openSheet();
    await close();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(invoker).toHaveFocus();
  });

  it('a short swipe does not close it', async () => {
    await openSheet();
    const handle = screen.getByTestId('sheet-handle');
    fireEvent.touchStart(handle, { touches: [{ clientY: 100 }] });
    fireEvent.touchEnd(handle, { changedTouches: [{ clientY: 130 }] });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('traps focus inside the sheet', async () => {
    await openSheet();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Meal' })).toHaveFocus();
    await userEvent.tab();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Meal' })).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
  });
});
