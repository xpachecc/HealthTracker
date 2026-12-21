import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BottomNav, type BottomNavItem } from './BottomNav';

const items = (onAdd = vi.fn()): BottomNavItem[] => [
  { kind: 'link', id: 'today', label: 'Today', icon: 'home', href: '/today', current: true },
  { kind: 'link', id: 'journal', label: 'Journal', icon: 'journal', href: '/journal', current: false },
  { kind: 'add', id: 'add', label: 'Add', onActivate: onAdd },
  { kind: 'link', id: 'progress', label: 'Progress', icon: 'progress', href: '/progress', current: false },
  { kind: 'link', id: 'more', label: 'More', icon: 'more', href: '/more', current: false },
];

describe('BottomNav (AC17)', () => {
  it('renders the items in order with visible labels', () => {
    render(<BottomNav label="Main" items={items()} />);
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const entries = within(nav).getAllByRole('listitem').map((item) => item.textContent);
    expect(entries).toEqual(['Today', 'Journal', 'Add', 'Progress', 'More']);
  });

  it('marks only the active link with aria-current="page"', () => {
    render(<BottomNav label="Main" items={items()} />);
    expect(screen.getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page');
    for (const name of ['Journal', 'Progress', 'More']) {
      expect(screen.getByRole('link', { name })).not.toHaveAttribute('aria-current');
    }
  });

  it('the centre Add is a button, not a link', async () => {
    const onAdd = vi.fn();
    render(<BottomNav label="Main" items={items(onAdd)} />);
    expect(screen.queryByRole('link', { name: 'Add' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it('uses a custom link renderer when given', () => {
    render(
      <BottomNav
        label="Main"
        items={items()}
        renderLink={({ children, ...props }) => (
          <a {...props} data-router="yes">
            {children}
          </a>
        )}
      />,
    );
    expect(screen.getByRole('link', { name: 'Journal' })).toHaveAttribute('data-router', 'yes');
  });
});
