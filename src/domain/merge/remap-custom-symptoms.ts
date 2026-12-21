// Combine: custom symptoms matched by natural key (spec 007 AC31). An incoming CustomSymptom with no id match but a live
// local one with equal (`nameKey`, `group`) is not inserted; incoming reactions' `custom:<id>` codes and
// `settings.hiddenSymptomCodes` entries are rewritten to the local id. Rows changed here get `updatedAt = now`. Pure.
import { CUSTOM_SYMPTOM_PREFIX } from '../reference/symptoms';
import type { CustomSymptom } from '../schemas/custom-symptom';
import type { Reaction } from '../schemas/reaction';
import type { Settings } from '../schemas/settings';

const keyOf = (symptom: Pick<CustomSymptom, 'nameKey' | 'group'>): string => `${symptom.nameKey}\u0000${symptom.group}`;

/** Incoming custom symptom id → local id. */
export function matchCustomSymptoms(
  incoming: readonly CustomSymptom[],
  local: readonly CustomSymptom[],
): Map<string, string> {
  const localIds = new Set(local.map((symptom) => symptom.id));
  const liveByKey = new Map<string, CustomSymptom>();
  for (const symptom of local) {
    if (symptom.deletedAt === undefined && !liveByKey.has(keyOf(symptom))) liveByKey.set(keyOf(symptom), symptom);
  }
  const idMap = new Map<string, string>();
  for (const symptom of incoming) {
    if (localIds.has(symptom.id)) continue;
    const match = liveByKey.get(keyOf(symptom));
    if (match !== undefined) idMap.set(symptom.id, match.id);
  }
  return idMap;
}

/** `custom:<incoming id>` → `custom:<local id>`; any other code is returned as is. */
export function remapSymptomCode(code: string, idMap: ReadonlyMap<string, string>): string {
  if (!code.startsWith(CUSTOM_SYMPTOM_PREFIX)) return code;
  const localId = idMap.get(code.slice(CUSTOM_SYMPTOM_PREFIX.length));
  return localId === undefined ? code : `${CUSTOM_SYMPTOM_PREFIX}${localId}`;
}

export function remapReactionSymptom(reaction: Reaction, idMap: ReadonlyMap<string, string>, now: string): Reaction {
  const symptomCode = remapSymptomCode(reaction.symptomCode, idMap);
  return symptomCode === reaction.symptomCode ? reaction : { ...reaction, symptomCode, updatedAt: now };
}

/** Rewrites hidden custom codes; duplicates created by the rewrite are dropped (first kept). */
export function remapHiddenSymptoms(settings: Settings, idMap: ReadonlyMap<string, string>, now: string): Settings {
  const rewritten = settings.hiddenSymptomCodes.map((code) => remapSymptomCode(code, idMap));
  if (rewritten.every((code, index) => code === settings.hiddenSymptomCodes[index])) return settings;
  return { ...settings, hiddenSymptomCodes: [...new Set(rewritten)], updatedAt: now };
}
