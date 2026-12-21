// CustomSymptomService (spec 005 B8, AC14–AC16). `nameKey = normalizeName(name)`; a name whose key equals a live custom
// symptom or a built-in symptom label is never created twice — the existing symptom's code is returned instead
// (AC15). Rename changes `name`/`nameKey` only (the code `custom:<id>` and every Reaction stay unchanged). Delete is
// refused while any Reaction — live or deleted — uses the symptom (the user can hide it instead).
import { normalizeName } from '../../domain/foods/normalize';
import { CUSTOM_SYMPTOM_PREFIX, type BuiltInSymptomCode, type SymptomGroup } from '../../domain/reference/symptoms';
import { CustomSymptomSchema, type CustomSymptom } from '../../domain/schemas/custom-symptom';
import {
  EntityNotFoundError,
  type CustomSymptomsRepository,
  type ReactionsRepository,
  type UnitOfWork,
} from '../../repositories/types';
import type { Clock } from '../ports/clock';
import type { IdGenerator } from '../ports/ids';

export interface CustomSymptomServiceDeps {
  customSymptoms: CustomSymptomsRepository;
  reactions: ReactionsRepository;
  uow: UnitOfWork;
  clock: Clock;
  ids: IdGenerator;
  /** Built-in symptom labels by code (from `features/reactions/strings.ts`, injected by the composition root). */
  builtInLabels: Readonly<Record<BuiltInSymptomCode, string>>;
}

/** Result of `create`: the symptom code to select, and the custom symptom when one exists or was created. */
export type CustomSymptomResolution =
  | { kind: 'created'; code: string; customSymptom: CustomSymptom }
  | { kind: 'existing_custom'; code: string; customSymptom: CustomSymptom }
  | { kind: 'built_in'; code: BuiltInSymptomCode };

/** The name's key equals a built-in label or another live custom symptom (rename only; create resolves instead). */
export class DuplicateSymptomNameError extends Error {
  override readonly name = 'DuplicateSymptomNameError';
  constructor(readonly existingCode: string) {
    super('A symptom with this name already exists');
  }
}

export const customSymptomCode = (id: string): string => `${CUSTOM_SYMPTOM_PREFIX}${id}`;

export class CustomSymptomService {
  constructor(private readonly deps: CustomSymptomServiceDeps) {}

  /**
   * AC14/AC15: resolves `name` to an existing built-in or live custom symptom by `nameKey`, else creates one in `group`.
   * Joins an enclosing transaction that includes `customSymptoms` (ReactionService saves both together).
   */
  async create(name: string, group: SymptomGroup): Promise<CustomSymptomResolution> {
    const { uow, ids, customSymptoms } = this.deps;
    return uow.run(['customSymptoms', 'changes'], async () => {
      const existing = await this.findExisting(normalizeName(name));
      if (existing !== undefined) return existing;
      const input = { id: ids.uuid(), name: name.trim(), nameKey: normalizeName(name), group };
      this.validate(input);
      const customSymptom = await customSymptoms.put(input);
      return { kind: 'created', code: customSymptomCode(customSymptom.id), customSymptom };
    });
  }

  /** AC16: changes `name`/`nameKey` only; a name taken by another symptom is refused (DuplicateSymptomNameError). */
  async rename(id: string, name: string): Promise<CustomSymptom> {
    const { uow, customSymptoms } = this.deps;
    return uow.run(['customSymptoms', 'changes'], async () => {
      const current = await customSymptoms.get(id);
      if (current === undefined) throw new EntityNotFoundError('customSymptoms', id);
      const nameKey = normalizeName(name);
      const existing = await this.findExisting(nameKey);
      if (existing !== undefined && existing.code !== customSymptomCode(id)) {
        throw new DuplicateSymptomNameError(existing.code);
      }
      const next = { ...current, name: name.trim(), nameKey };
      this.validate(next);
      return customSymptoms.put(next);
    });
  }

  /** AC16: soft-deletes the symptom when no Reaction (live or deleted) uses it; otherwise nothing changes. */
  async deleteIfUnused(id: string): Promise<'deleted' | 'in_use'> {
    const { uow, customSymptoms, reactions } = this.deps;
    return uow.run(['customSymptoms', 'reactions', 'changes'], async () => {
      const current = await customSymptoms.get(id);
      if (current === undefined) throw new EntityNotFoundError('customSymptoms', id);
      const code = customSymptomCode(id);
      const used = (await reactions.all({ includeDeleted: true })).some((reaction) => reaction.symptomCode === code);
      if (used) return 'in_use';
      await customSymptoms.softDelete(id);
      return 'deleted';
    });
  }

  private async findExisting(nameKey: string): Promise<CustomSymptomResolution | undefined> {
    const builtIn = (Object.entries(this.deps.builtInLabels) as [BuiltInSymptomCode, string][]).find(
      ([, label]) => normalizeName(label) === nameKey,
    );
    if (builtIn !== undefined) return { kind: 'built_in', code: builtIn[0] };
    const custom = await this.deps.customSymptoms.findByNameKey(nameKey);
    if (custom === undefined) return undefined;
    return { kind: 'existing_custom', code: customSymptomCode(custom.id), customSymptom: custom };
  }

  /** Full-row validation before writing (the repository validates again with stamped metadata). */
  private validate(input: Pick<CustomSymptom, 'id' | 'name' | 'nameKey' | 'group'>): void {
    const now = this.deps.clock.now().toISOString();
    CustomSymptomSchema.parse({ ...input, createdAt: now, updatedAt: now, tz: this.deps.clock.tz(), schemaVersion: 1 });
  }
}
