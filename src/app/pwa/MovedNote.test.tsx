// Plan 014, 1.3: the note on the old address.
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { MovedNote } from './MovedNote';

const show = (props: Parameters<typeof MovedNote>[0]) =>
  render(
    <MemoryRouter>
      <MovedNote {...props} />
    </MemoryRouter>,
  );

describe('the moved note', () => {
  it('shows nothing in the build for the new address', () => {
    const { container } = show({ steps: true });
    expect(container).toBeEmptyDOMElement();
  });

  it('Today: one line that leads to the steps', () => {
    show({ address: 'new.example' });
    expect(screen.getByText('This app has moved.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'How to move' })).toHaveAttribute('href', '/more');
  });

  it('More: the address, installing before restoring, and the way to the backup', () => {
    show({ address: 'new.example', steps: true });
    expect(screen.getByText('new.example')).toBeInTheDocument();
    const steps = screen.getAllByRole('listitem').map((item) => item.textContent);
    expect(steps.findIndex((step) => step?.includes('Home Screen'))).toBeLessThan(
      steps.findIndex((step) => step?.includes('Restore from a backup')),
    );
    expect(screen.getByRole('link', { name: 'Export a backup' })).toHaveAttribute('href', '/more/data');
  });
});
