// Builds the Reaction rows of one symptom entry (spec 005 B4, AC12, AC13, AC21). Pure. Shared by every member:
// `observedAt`, `tz`, `localDate` (derived), `mealIds`, `notFoodRelated`, `onsetMinutes` (never for not food-related,
// AC18), `durationMinutes`, `notes`. Per member: `symptomCode`, `symptomGroup`, `severity`, `painLocation` (only
// `pain_site.*` codes) and `vomitCount` (only vomiting). `entryGroupId` is set only when ≥ 2 symptoms are saved together.
import { localDateOf } from '../../domain/dates/local-date';
import { VOMITING_CODE, type PainLocation, type SymptomGroup } from '../../domain/reference/symptoms';
import type { Reaction } from '../../domain/schemas/reaction';
import type { EntityInput } from '../../repositories/types';

/** One resolved symptom of the entry (custom symptoms already resolved to `custom:<id>` and their group). */
export interface MemberSymptom {
  code: string;
  group: SymptomGroup;
  severity: number;
  painLocation?: PainLocation;
  vomitCount?: number;
}

export interface SharedReactionFields {
  observedAt: string;
  tz: string;
  mealIds: readonly string[];
  notFoodRelated: boolean;
  onsetMinutes?: number;
  durationMinutes?: number;
  notes?: string;
}

export interface BuildMembersInput {
  shared: SharedReactionFields;
  symptoms: readonly MemberSymptom[];
  /** Id per member, in `symptoms` order. */
  ids: readonly string[];
  /** Used only when there are ≥ 2 symptoms. */
  entryGroupId: string;
}

export type ReactionMemberInput = EntityInput<Reaction> & Pick<Reaction, 'tz'>;

function withoutUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, field]) => field !== undefined)) as T;
}

export function buildMembers({ shared, symptoms, ids, entryGroupId }: BuildMembersInput): ReactionMemberInput[] {
  const grouped = symptoms.length >= 2;
  const notes = shared.notes?.trim();
  return symptoms.map((symptom, index) => {
    const id = ids[index];
    if (id === undefined) throw new RangeError('Missing reaction id');
    return withoutUndefined({
      id,
      observedAt: shared.observedAt,
      tz: shared.tz,
      localDate: localDateOf(shared.observedAt, shared.tz),
      mealIds: shared.notFoodRelated ? [] : [...shared.mealIds],
      notFoodRelated: shared.notFoodRelated,
      symptomCode: symptom.code,
      symptomGroup: symptom.group,
      severity: symptom.severity,
      painLocation: symptom.code.startsWith('pain_site.') ? symptom.painLocation : undefined,
      vomitCount: symptom.code === VOMITING_CODE ? symptom.vomitCount : undefined,
      entryGroupId: grouped ? entryGroupId : undefined,
      onsetMinutes: shared.notFoodRelated ? undefined : shared.onsetMinutes,
      durationMinutes: shared.durationMinutes,
      notes: notes === '' ? undefined : notes,
    });
  });
}
