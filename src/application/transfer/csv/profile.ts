// `profile.csv` (spec 007 §Data "CSV files"): 0–1 row.
import type { PatientProfile } from '../../../domain/schemas/patient-profile';
import { baseColumns, code, col, list, liveRows, type CsvFileDef } from './columns';

export const profileCsv: CsvFileDef<PatientProfile> = {
  file: 'profile.csv',
  columns: [
    ...baseColumns<PatientProfile>(),
    ...code<PatientProfile>('procedure_type', 'procedure', (r) => r.procedureType),
    col('procedure_other', (r) => r.procedureOther),
    col('surgery_date', (r) => r.surgeryDate),
    col('discharge_date', (r) => r.dischargeDate),
    ...code<PatientProfile>('ostomy', 'ostomy', (r) => r.ostomy),
    col('ostomy_temporary', (r) => r.ostomyTemporary),
    col('planned_reversal_date', (r) => r.plannedReversalDate),
    list('allergies', (r) => r.allergies),
    list('intolerances', (r) => r.intolerances),
    list('preferences', (r) => r.preferences),
  ],
  rows: ({ tables }) => liveRows(tables.profile),
};
