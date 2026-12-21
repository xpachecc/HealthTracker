import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DateTimeField, relativeDateTimeLabel } from './DateTimeField';

const now = new Date('2026-10-24T17:40:00.000Z'); // 12:40 PM in Chicago
const tz = 'America/Chicago';

describe('relativeDateTimeLabel', () => {
  it('labels now, today, yesterday and older dates in the entry zone', () => {
    expect(relativeDateTimeLabel(now, now, tz)).toBe('Now');
    expect(relativeDateTimeLabel(new Date('2026-10-24T15:10:00.000Z'), now, tz)).toBe('Today 10:10 AM');
    expect(relativeDateTimeLabel(new Date('2026-10-24T00:10:00.000Z'), now, tz)).toBe('Yesterday 7:10 PM');
    expect(relativeDateTimeLabel(new Date('2026-10-18T00:10:00.000Z'), now, tz)).toBe('Oct 17, 7:10 PM');
  });
});

describe('relativeDateTimeLabel across DST (review 001 #8)', () => {
  const ny = 'America/New_York';

  it('after the 23-hour spring-forward day, the previous calendar day is "Yesterday"', () => {
    // now = Mon 2026-03-09 00:30 EDT; value = Sun 2026-03-08 20:00 EDT
    expect(relativeDateTimeLabel(new Date('2026-03-09T00:00:00.000Z'), new Date('2026-03-09T04:30:00.000Z'), ny)).toBe(
      'Yesterday 8:00 PM',
    );
  });

  it('late on the 25-hour fall-back day, the previous calendar day is "Yesterday"', () => {
    // now = Sun 2026-11-01 23:30 EST; value = Sat 2026-10-31 19:00 EDT
    expect(relativeDateTimeLabel(new Date('2026-10-31T23:00:00.000Z'), new Date('2026-11-02T04:30:00.000Z'), ny)).toBe(
      'Yesterday 7:00 PM',
    );
  });

  it('two calendar days back is never "Yesterday"', () => {
    // now = Mon 2026-03-09 23:30 EDT; value = Sat 2026-03-07 23:45 EST
    expect(relativeDateTimeLabel(new Date('2026-03-08T04:45:00.000Z'), new Date('2026-03-10T03:30:00.000Z'), ny)).toBe(
      'Mar 7, 11:45 PM',
    );
  });
});

describe('DateTimeField', () => {
  it('quick chips set the time relative to now', async () => {
    const onChange = vi.fn();
    render(<DateTimeField label="When" value={now} onChange={onChange} now={now} timeZone={tz} />);
    expect(screen.getByRole('group', { name: 'When' })).toHaveTextContent('Now');
    await userEvent.click(screen.getByRole('button', { name: '30 min ago' }));
    expect(onChange).toHaveBeenLastCalledWith(new Date('2026-10-24T17:10:00.000Z'));
    await userEvent.click(screen.getByRole('button', { name: '1 h ago' }));
    expect(onChange).toHaveBeenLastCalledWith(new Date('2026-10-24T16:40:00.000Z'));
  });

  it('"Earlier…" opens a labelled native picker in the entry zone', async () => {
    const onChange = vi.fn();
    render(<DateTimeField label="When" value={now} onChange={onChange} now={now} timeZone={tz} />);
    await userEvent.click(screen.getByRole('button', { name: 'Earlier…' }));
    const input = screen.getByLabelText('Date and time');
    expect(input).toHaveValue('2026-10-24T12:40');
    fireEvent.change(input, { target: { value: '2026-10-23T08:15' } });
    expect(onChange).toHaveBeenLastCalledWith(new Date('2026-10-23T13:15:00.000Z'));
  });
});

describe('DateTimeField withTime (spec 004 AC1)', () => {
  it('shows "Now · 12:40 PM" when the value is now', () => {
    render(<DateTimeField label="Time" value={now} onChange={() => undefined} now={now} timeZone={tz} withTime />);
    expect(screen.getByText('Now · 12:40 PM')).toBeInTheDocument();
  });
});
