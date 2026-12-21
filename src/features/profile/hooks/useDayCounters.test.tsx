import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ServicesProvider } from '../../../app/providers';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { FixedClock } from '../../../test/utils/FixedClock';
import { useToday } from '../../_shared';
import { useDayCounters } from './useDayCounters';
import { useProfile } from './useProfile';

let test: TestServices;
const wrapper = ({ children }: { children: ReactNode }) => <ServicesProvider services={test}>{children}</ServicesProvider>;

beforeEach(async () => {
  // 23:59:30 on 2026-10-24 in America/Chicago.
  test = await createTestServices({ clock: new FixedClock('2026-10-25T04:59:30.000Z', 'America/Chicago') });
});

afterEach(async () => {
  await test.modules.refresh();
  await test.dispose();
});

describe('useProfile', () => {
  it('is null without a profile and follows profile writes live', async () => {
    const { result } = renderHook(() => useProfile(), { wrapper });
    await waitFor(() => expect(result.current).toBeNull());
    await act(() => test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-12' }));
    await waitFor(() => expect(result.current?.surgeryDate).toBe('2026-10-12'));
  });
});

describe('useToday (AC27, AC29)', () => {
  it('is localDateOf(clock.now(), clock.tz()) and updates on day.rolledOver', async () => {
    const { result } = renderHook(() => useToday(), { wrapper });
    expect(result.current).toBe('2026-10-24');
    test.clock.advance(60_000);
    expect(result.current).toBe('2026-10-24');
    act(() => test.events.emit({ type: 'day.rolledOver', localDate: '2026-10-25' }));
    expect(result.current).toBe('2026-10-25');
  });
});

describe('useDayCounters (AC27, AC29)', () => {
  it('recomputes after the clock passes local midnight and day.rolledOver is emitted', async () => {
    await test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-12', dischargeDate: '2026-10-17' });
    const { result } = renderHook(() => useDayCounters(), { wrapper });
    await waitFor(() => expect(result.current).toEqual({ sinceSurgery: 12, atHome: 7 }));

    test.clock.advance(60_000); // 00:00:30 on 2026-10-25
    act(() => test.events.emit({ type: 'day.rolledOver', localDate: '2026-10-25' }));

    await waitFor(() => expect(result.current).toEqual({ sinceSurgery: 13, atHome: 8 }));
  });

  it('follows settings.dayCounters and omits unknown dates', async () => {
    await test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-12' });
    const { result } = renderHook(() => useDayCounters(), { wrapper });
    await waitFor(() => expect(result.current).toEqual({ sinceSurgery: 12 }));
    await act(() => test.services.settings.update({ dayCounters: { sinceSurgery: false, atHome: true } }));
    await waitFor(() => expect(result.current).toEqual({}));
  });

  it('is empty without a profile', async () => {
    const { result } = renderHook(() => useDayCounters(), { wrapper });
    await waitFor(() => expect(result.current).toEqual({}));
  });
});
