// `care_team.csv` (spec 007 §Data "CSV files"; D6): one row per care-team member of the live profile, in display order.
// Members are embedded in the profile and carry no timestamps of their own.
import type { CareTeamMember } from '../../../domain/schemas/patient-profile';
import { col, liveRows, type CsvFileDef } from './columns';

export const careTeamCsv: CsvFileDef<CareTeamMember> = {
  file: 'care_team.csv',
  columns: [
    col('id', (r) => r.id),
    col('name', (r) => r.name),
    col('role', (r) => r.role),
    col('phone', (r) => r.phone),
  ],
  rows: ({ tables }) => liveRows(tables.profile).flatMap((profile) => profile.careTeam),
};
