// Custom symptoms repository (spec 005 B8, DATA_MODEL §3.8). Writes only via CustomSymptomService / ReactionService.
import { CustomSymptomSchema, type CustomSymptom } from '../../domain/schemas/custom-symptom';
import type { CustomSymptomsRepository } from '../types';
import { DexieRepository, type RepositoryContext } from './base-repository';

export const CUSTOM_SYMPTOM_SCHEMA_VERSION = 1;

export class DexieCustomSymptomsRepository extends DexieRepository<CustomSymptom> implements CustomSymptomsRepository {
  constructor(ctx: RepositoryContext) {
    super(ctx, { table: 'customSymptoms', schema: CustomSymptomSchema, schemaVersion: CUSTOM_SYMPTOM_SCHEMA_VERSION });
  }

  async findByNameKey(nameKey: string): Promise<CustomSymptom | undefined> {
    return this.visible(await this.table().where('nameKey').equals(nameKey).toArray())[0];
  }
}
