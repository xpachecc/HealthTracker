import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEventBus } from '../../application/events/event-bus';
import { createModuleRegistry } from '../../application/modules/module-registry';
import type { ModuleDefinition } from '../../application/modules/types';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import { moduleDefinitions } from '../modules';
import { ServicesProvider } from '../providers';
import type { AppServices } from '../services';
import { BottomNavContainer } from './BottomNavContainer';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices();
});

afterEach(async () => {
  await test.dispose();
});

async function servicesWith(extra: ModuleDefinition[]): Promise<AppServices> {
  const modules = createModuleRegistry({
    // The real module tiles (004 Meal/Drink) are left out so the stub tiles are tested on their own.
    definitions: [...moduleDefinitions.map((module) => ({ ...module, addSheetTiles: undefined, addSheetRepeat: undefined })), ...extra],
    flags: () => false,
    bus: createEventBus(),
    loadState: async () => ({ modules: {}, profile: undefined }),
  });
  await modules.refresh();
  return { ...test, modules };
}

async function renderNav(services: AppServices = test) {
  render(
    <ServicesProvider services={services}>
      <MemoryRouter initialEntries={['/today']}>
        <BottomNavContainer />
      </MemoryRouter>
    </ServicesProvider>,
  );
  const add = screen.getByRole('button', { name: 'Add' });
  await userEvent.click(add);
  return add;
}

describe('Quick-add sheet (AC18)', () => {
  it('opens with the "Add" title focused', async () => {
    await renderNav();
    expect(screen.getByRole('heading', { name: 'Add' })).toHaveFocus();
  });

  it.each([
    ['Esc', () => userEvent.keyboard('{Escape}')],
    ['scrim', () => userEvent.click(screen.getByTestId('sheet-scrim'))],
    ['Close', () => userEvent.click(screen.getByRole('button', { name: 'Close' }))],
  ])('closes via %s and returns focus to Add', async (_name, close) => {
    const add = await renderNav();
    await close();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(add).toHaveFocus();
  });

  it('renders no tiles when no enabled module contributes any (001)', async () => {
    await renderNav(await servicesWith([]));
    expect(screen.getByRole('dialog').querySelectorAll('[data-slot="quick-add-tile"]')).toHaveLength(0);
  });

  it('shows the 004 Meal and Drink tiles, the 005 Symptom tile and the 006 Check-in tile', async () => {
    await renderNav();
    const tiles = [...screen.getByRole('dialog').querySelectorAll('[data-slot="quick-add-tile"]')].map((tile) => tile.textContent);
    expect(tiles).toEqual(['Meal', 'Drink', 'Symptom', 'Check-in']);
  });

  it('renders tiles from enabled modules sorted by order, and a tile opens its flow', async () => {
    const openMeal = vi.fn();
    const stub: ModuleDefinition = {
      id: 'bowel',
      required: false,
      defaultEnabled: () => true,
      addSheetTiles: [
        { id: 'symptom', order: 3, labelKey: 'Symptom', icon: 'plus', open: vi.fn() },
        { id: 'meal', order: 1, labelKey: 'Meal', icon: 'plus', open: openMeal },
      ],
    };
    const flagged: ModuleDefinition = {
      id: 'exercise',
      required: false,
      releaseFlag: 'VITE_FLAG_EXERCISE',
      defaultEnabled: () => true,
      addSheetTiles: [{ id: 'exercise', order: 5, labelKey: 'Exercise', icon: 'plus', open: vi.fn() }],
    };
    await renderNav(await servicesWith([stub, flagged]));

    const tiles = [...screen.getByRole('dialog').querySelectorAll('[data-slot="quick-add-tile"]')].map((tile) => tile.textContent);
    expect(tiles).toEqual(['Meal', 'Symptom']);
    await userEvent.click(screen.getByRole('button', { name: 'Meal' }));
    expect(openMeal).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
