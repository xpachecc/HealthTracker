// Locale-based default display units (spec 001 AC26). Display only: stored entries keep their own units.
import type { DisplayUnits } from '../schemas/settings';

const US_UNITS: DisplayUnits = { weight: 'lb', temperature: 'f', fluid: 'fl_oz', distance: 'mi' };
const METRIC_UNITS: DisplayUnits = { weight: 'kg', temperature: 'c', fluid: 'ml', distance: 'km' };

export function defaultUnitsFor(locale: string): DisplayUnits {
  return { ...(locale === 'en-US' ? US_UNITS : METRIC_UNITS) };
}
