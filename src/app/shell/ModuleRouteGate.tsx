import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import type { ModuleId } from '../../application/modules/types';
import { useEnabledModules } from '../providers';

/**
 * Module routes are registered once (for modules whose release flag is on) and gated here by runtime enablement, so
 * toggling a module never rebuilds the router. A disabled module's route behaves like an unknown path.
 */
export function ModuleRouteGate({ moduleId, children }: { moduleId: ModuleId; children: ReactNode }) {
  const enabled = useEnabledModules().some((module) => module.id === moduleId);
  return enabled ? <>{children}</> : <Navigate to="/today" replace />;
}
