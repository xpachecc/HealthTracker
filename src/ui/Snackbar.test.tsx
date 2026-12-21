import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Snackbar } from './Snackbar';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Snackbar', () => {
  it('is a status region with one action', () => {
    const onAction = vi.fn();
    render(<Snackbar message="Lunch deleted." actionLabel="Undo" onAction={onAction} onDismiss={() => undefined} />);
    expect(screen.getByRole('status')).toHaveTextContent('Lunch deleted.');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('dismisses after at least 10 s, even if a shorter duration is passed', () => {
    const onDismiss = vi.fn();
    render(<Snackbar message="Saved." onDismiss={onDismiss} durationMs={3000} />);
    act(() => vi.advanceTimersByTime(9_999));
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('pauses the timer while focused and resumes with the remaining time', () => {
    const onDismiss = vi.fn();
    render(<Snackbar message="Lunch deleted." actionLabel="Undo" onAction={() => undefined} onDismiss={onDismiss} />);
    act(() => vi.advanceTimersByTime(4_000));
    fireEvent.focus(screen.getByRole('button', { name: 'Undo' }));
    act(() => vi.advanceTimersByTime(60_000));
    expect(onDismiss).not.toHaveBeenCalled();

    fireEvent.blur(screen.getByRole('button', { name: 'Undo' }));
    act(() => vi.advanceTimersByTime(5_999));
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('pauses while hovered', () => {
    const onDismiss = vi.fn();
    render(<Snackbar message="Saved." onDismiss={onDismiss} />);
    fireEvent.mouseEnter(screen.getByRole('status'));
    act(() => vi.advanceTimersByTime(30_000));
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.mouseLeave(screen.getByRole('status'));
    act(() => vi.advanceTimersByTime(10_000));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
