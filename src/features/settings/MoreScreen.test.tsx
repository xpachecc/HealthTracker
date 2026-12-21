import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createEventBus } from '../../application/events/event-bus';
import { createModuleRegistry } from '../../application/modules/module-registry';
import type { ModuleDefinition } from '../../application/modules/types';
import { moduleDefinitions } from '../../app/modules';
import { ServicesProvider } from '../../app/providers';
import type { AppServices } from '../../app/services';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import { MoreScreen } from './components/MoreScreen';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices();
});

afterEach(async () => {
  cleanup();
  await test.dispose();
});

async function withModules(extra: ModuleDefinition[]): Promise<AppServices> {
  const modules = createModuleRegistry({
    definitions: [...moduleDefinitions, ...extra],
    flags: () => false,
    bus: createEventBus(),
    loadState: async () => ({ modules: {}, profile: undefined }),
  });
  await modules.refresh();
  return { ...test, modules };
}

function renderMore(services: AppServices) {
  render(
    <ServicesProvider services={services}>
      <MemoryRouter>
        <MoreScreen />
      </MemoryRouter>
    </ServicesProvider>,
  );
  return within(screen.getByRole('navigation', { name: 'More' }))
    .getAllByRole('link')
    .map((link) => [link.getAttribute('href'), link.textContent]);
}

describe('MoreScreen (AC24)', () => {
  it('lists only rows contributed by enabled modules (001: Preferences, About; 002: Your profile, Care team; 003: Diet stage guide; 005: Your symptoms list; 007: Your data)', () => {
    expect(renderMore(test)).toEqual([
      ['/more/profile', 'Your profile'],
      ['/more/care-team', 'Care team'],
      ['/more/stages', 'Diet stage guide'],
      ['/more/symptoms', 'Your symptoms list'],
      ['/more/preferences', 'PreferencesUnits, theme, linking window'],
      ['/more/data', 'Your data'],
      ['/more/about', 'About & disclaimer'],
    ]);
  });

  it('adds rows from other enabled modules in order (005 symptoms) and omits rows of flagged-off modules', async () => {
    const services = await withModules([
      { id: 'ai-notes', required: false, releaseFlag: 'VITE_FLAG_AI_NOTES', defaultEnabled: () => true, moreRows: [{ id: 'ai', order: 70, labelKey: 'AI stage notes', path: '/more/ai' }] },
    ]);
    expect(renderMore(services).map(([href]) => href)).toEqual(['/more/profile', '/more/care-team', '/more/stages', '/more/symptoms', '/more/preferences', '/more/data', '/more/about']);
  });
});

describe('MoreScreen snackbar from router state', () => {
  it('shows a static message passed by the previous screen', () => {
    render(
      <ServicesProvider services={test}>
        <MemoryRouter initialEntries={[{ pathname: '/more', state: { snackbar: 'Profile saved.' } }]}>
          <MoreScreen />
        </MemoryRouter>
      </ServicesProvider>,
    );
    expect(screen.getByText('Profile saved.').closest('[role="status"]')).not.toBeNull();
  });
});
