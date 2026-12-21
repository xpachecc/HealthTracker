import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dietStageStrings as s } from '../strings';
import { StagePicker } from './StagePicker';

afterEach(() => cleanup());

function Where() {
  return <p data-testid="path">{useLocation().pathname}</p>;
}

function renderPicker(props: Partial<Parameters<typeof StagePicker>[0]> = {}) {
  const onChange = vi.fn();
  render(
    <MemoryRouter initialEntries={['/progress/stage/change']}>
      <Routes>
        <Route
          path="*"
          element={
            <>
              <StagePicker value={undefined} onChange={onChange} {...props} />
              <Where />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
  return { onChange };
}

describe('StagePicker (AC2, AC8)', () => {
  it('is a radiogroup of the 7 stages in order with nothing selected initially', () => {
    renderPicker();
    const group = screen.getByRole('radiogroup', { name: 'Diet stage' });
    const radios = within(group).getAllByRole('radio');
    expect(radios.map((r) => r.closest('label')?.textContent)).toEqual([
      '① NPO',
      '② Clear liquid',
      '③ Full liquid',
      '④ Pureed',
      '⑤ Soft foods',
      '⑥ Low-residue',
      '⑦ Regular',
    ]);
    expect(radios.every((r) => !(r as HTMLInputElement).checked)).toBe(true);
  });

  it('reports the picked code and shows the controlled value', async () => {
    const { onChange } = renderPicker({ value: 'pureed' });
    expect(screen.getByRole('radio', { name: '④ Pureed' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: '② Clear liquid' }));
    expect(onChange).toHaveBeenCalledWith('clear_liquid');
  });

  it('marks the current stage "current" and makes it not selectable', async () => {
    const { onChange } = renderPicker({ currentCode: 'soft' });
    const current = screen.getByRole('radio', { name: '⑤ Soft foods current' });
    expect(current).toBeDisabled();
    await userEvent.click(current);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getAllByRole('radio').filter((r) => (r as HTMLInputElement).disabled)).toHaveLength(1);
  });

  it('"About" expands the stage content inline, with aria-expanded, without navigating', async () => {
    renderPicker();
    const about = screen.getByRole('button', { name: 'About ④ Pureed' });
    expect(about).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(s.stage.keyFoods.pureed)).not.toBeInTheDocument();
    await userEvent.click(about);
    expect(about).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(s.stage.keyFoods.pureed)).toBeVisible();
    expect(screen.getByText(s.stage.description.pureed)).toBeVisible();
    expect(screen.getByText(s.stage.purpose.pureed)).toBeVisible();
    expect(screen.getByText("General guidance — follow your care team's instructions.")).toBeVisible();
    expect(screen.getByTestId('path')).toHaveTextContent('/progress/stage/change');
    expect(screen.getByRole('radio', { name: '④ Pureed' })).not.toBeChecked();
    await userEvent.click(about);
    expect(about).toHaveAttribute('aria-expanded', 'false');
  });
});
