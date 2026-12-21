import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ServicesProvider } from '../../../app/providers';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { useOnboardingStep } from './useOnboardingStep';

let test: TestServices;
const wrapper = ({ children }: { children: ReactNode }) => <ServicesProvider services={test}>{children}</ServicesProvider>;

beforeEach(async () => {
  test = await createTestServices();
});

afterEach(async () => {
  await test.modules.refresh();
  await test.dispose();
});

describe('useOnboardingStep', () => {
  it('is 0 before any step and follows meta.onboardingStep live', async () => {
    const { result } = renderHook(() => useOnboardingStep(), { wrapper });
    await waitFor(() => expect(result.current).toBe(0));
    await act(() => test.services.profile.saveSetupStep('surgery', {}));
    await waitFor(() => expect(result.current).toBe(1));
    await act(() => test.services.profile.saveSetupStep('ostomy', {}));
    await waitFor(() => expect(result.current).toBe(2));
  });
});
