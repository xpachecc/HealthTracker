import { cleanup, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DIET_STAGES } from '../../../domain/reference/diet-stages';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderWithServices } from '../../../test/utils/renderWithServices';
import { dietStageStrings as s } from '../strings';
import { StageGuide } from './StageGuide';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices();
});

afterEach(async () => {
  cleanup();
  await test.dispose();
});

const renderGuide = () =>
  renderWithServices(
    <MemoryRouter initialEntries={['/more/stages']}>
      <StageGuide />
    </MemoryRouter>,
    test,
  );

describe('StageGuide (AC1)', () => {
  it('lists all 7 stages in order ①–⑦ with name, description, key foods and purpose verbatim', () => {
    renderGuide();
    expect(screen.getByRole('heading', { level: 1, name: 'Diet stage guide' })).toBeInTheDocument();
    const headings = screen.getAllByRole('heading', { level: 2 });
    expect(headings.map((h) => h.textContent)).toEqual([
      '① NPO (Nothing by Mouth)',
      '② Clear Liquid',
      '③ Full Liquid',
      '④ Pureed',
      '⑤ Mechanical Soft / Soft Foods',
      '⑥ Low-Residue / Low-Fiber (when applicable)',
      '⑦ Regular / Advanced',
    ]);
    for (const stage of DIET_STAGES) {
      const section = screen.getByRole('region', { name: `${s.stage.glyph[stage.code]} ${s.stage.name[stage.code]}` });
      expect(within(section).getByText(s.stage.keyFoods[stage.code])).toBeInTheDocument();
      expect(within(section).getByText(s.stage.description[stage.code])).toBeInTheDocument();
      expect(within(section).getByText(s.stage.purpose[stage.code])).toBeInTheDocument();
    }
  });

  it('ends with the three tips under the general-guidance label, shown once', () => {
    renderGuide();
    const tips = screen.getByRole('region', { name: "General guidance — follow your care team's instructions." });
    expect(
      within(tips)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['5–6 small meals/day', 'Protein at every stage', 'Fluids between meals rather than during']);
    expect(screen.getAllByText("General guidance — follow your care team's instructions.")).toHaveLength(1);
    const regions = screen.getAllByRole('region');
    expect(regions.at(-1)).toBe(tips);
  });

  it('ships no unreviewed text (UX sample description absent)', () => {
    renderGuide();
    expect(screen.queryByText('Soft, moist, easy-to-chew foods.')).not.toBeInTheDocument();
  });

  it('sets the static screen title', () => {
    renderGuide();
    expect(document.title).toBe('HealthTracker — Diet stage guide');
  });
});
