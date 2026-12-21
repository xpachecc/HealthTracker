// `ostomy` module contributions (spec 006 §Technical Design; assembled in app/modules.ts): the "Ostomy output"
// check-in section (order 40, after Bowel). With both modules on, both sections show (AC14).
import type { CheckInSectionContribution } from '../../application/modules/types';
import { ostomySection } from './components/OstomySection';

export const ostomyCheckInSections: CheckInSectionContribution[] = [
  { id: 'ostomy', order: 40, section: ostomySection },
];
