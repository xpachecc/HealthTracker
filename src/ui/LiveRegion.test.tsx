import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { LiveRegionProvider, useAnnounce } from './LiveRegion';

function Announcer() {
  const announce = useAnnounce();
  return (
    <button type="button" onClick={() => announce('Lunch saved.')}>
      Save
    </button>
  );
}

describe('LiveRegion', () => {
  it('announces messages in a polite live region', async () => {
    render(
      <LiveRegionProvider>
        <Announcer />
      </LiveRegionProvider>,
    );
    const region = screen.getByTestId('live-region');
    expect(region).toHaveAttribute('aria-live', 'polite');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(region).toHaveTextContent('Lunch saved.'));
  });
});
