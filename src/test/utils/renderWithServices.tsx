import { render, type RenderOptions } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { ServicesProvider } from '../../app/providers';
import type { AppServices } from '../../app/services';

/** RTL render inside the app's ServicesProvider (use with createTestServices()). */
export function renderWithServices(ui: ReactElement, services: AppServices, options?: Omit<RenderOptions, 'wrapper'>) {
  const wrapper = ({ children }: { children: ReactNode }) => <ServicesProvider services={services}>{children}</ServicesProvider>;
  return render(ui, { wrapper, ...options });
}
