import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmptyState } from './EmptyState';
import { ListRow } from './ListRow';

describe('EmptyState', () => {
  it('shows one sentence and an optional action', () => {
    render(<EmptyState message="Your entries will appear here, grouped by day." action={<button type="button">Log</button>} />);
    expect(screen.getByText('Your entries will appear here, grouped by day.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log' })).toBeInTheDocument();
  });
});

describe('ListRow', () => {
  it('is a link with title and meta', () => {
    render(<ListRow title="Preferences" meta="Units, theme" href="/more/preferences" />);
    const link = screen.getByRole('link', { name: /Preferences/ });
    expect(link).toHaveAttribute('href', '/more/preferences');
    expect(link).toHaveTextContent('Units, theme');
  });
});
