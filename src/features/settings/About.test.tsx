import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { About } from './components/About';

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderAbout() {
  render(
    <MemoryRouter>
      <About />
    </MemoryRouter>,
  );
}

describe('About', () => {
  it('shows the version, disclaimer, privacy statement and generated licenses', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify([{ name: 'react', version: '18.3.1', license: 'MIT' }]))));
    renderAbout();
    expect(screen.getByText(/^Version/)).toBeInTheDocument();
    expect(screen.getByText("This app is a personal journal, not a medical device. It doesn't diagnose or recommend foods or treatments.")).toBeInTheDocument();
    expect(screen.getByText(/Everything you log stays on this phone/)).toBeInTheDocument();
    expect(await screen.findByText('react 18.3.1 — MIT')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith('/licenses.json');
  });

  it('says calmly when the license list is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))));
    renderAbout();
    expect(await screen.findByText("The license list isn't available right now.")).toBeInTheDocument();
  });
});
