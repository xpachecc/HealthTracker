import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import { ServicesProvider } from '../providers';
import { StorageNote } from './StorageNote';

const NOTE = 'Your browser may clear app data if the phone runs low on space. Regular backups keep it safe.';
let test: TestServices;

beforeEach(async () => {
  test = await createTestServices();
});

afterEach(async () => {
  await test.dispose();
});

function renderNote(persisted: boolean) {
  const services = { ...test, storagePersist: { request: async () => persisted, persisted: async () => persisted } };
  render(
    <ServicesProvider services={services}>
      <StorageNote />
    </ServicesProvider>,
  );
}

describe('StorageNote (AC31 UI)', () => {
  it('shows the passive note when storage is not persisted', async () => {
    renderNote(false);
    expect(await screen.findByText(NOTE)).toBeInTheDocument();
  });

  it('shows nothing when storage is persisted', async () => {
    renderNote(true);
    await waitFor(() => expect(screen.queryByText(NOTE)).toBeNull());
  });

});
