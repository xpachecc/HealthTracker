// Display helpers for item quantities (spec 004 §B4 display rounding: 2 decimals; ¼ ½ ¾ as fractions).
import type { QuantityUnit } from '../../../domain/reference/units';
import { mealStrings as s } from '../strings';

const FRACTIONS: Readonly<Record<number, string>> = { 0.25: '¼', 0.5: '½', 0.75: '¾' };

export function formatQuantity(quantity: number): string {
  const whole = Math.floor(quantity);
  const fraction = FRACTIONS[Math.round((quantity - whole) * 100) / 100];
  if (fraction !== undefined) return whole === 0 ? fraction : `${whole}${fraction}`;
  return String(Math.round(quantity * 100) / 100);
}

export const formatAmount = (quantity: number, unit: QuantityUnit) =>
  `${formatQuantity(quantity)} ${s.units.short[unit]}`;
