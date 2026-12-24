// `/more/symptoms` (spec 005 AC16; UX §6.12): every built-in symptom by group and "Yours" (custom); hide/unhide any
// (`settings.hiddenSymptomCodes`), rename a custom symptom (its code stays), delete a custom symptom only when no
// entry — live or deleted — uses it (otherwise it stays and can be hidden). Past entries always keep their labels.
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useServices } from '../../../app/providers';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import { SYMPTOM_GROUPS } from '../../../domain/reference/symptoms';
import type { CustomSymptom } from '../../../domain/schemas/custom-symptom';
import { reactionStrings } from '../../reactions';
import { useSettings } from '../hooks/useSettings';
import { settingsStrings } from '../strings';
import { CustomSymptomRow } from './CustomSymptomRow';
import { SymptomVisibilityRow } from './SymptomVisibilityRow';
import { headingClass, listCardClass, metaClass, sectionClass } from '../../../ui/classes';

export function SymptomsManager() {
  const { repos } = useServices();
  const settings = useSettings();
  const customs = useLiveQuery(() => repos.customSymptoms.all(), [repos.customSymptoms]);
  const [message, setMessage] = useState<string | undefined>(undefined);
  if (settings === undefined || customs === undefined) return null;
  const hidden = new Set(settings.hiddenSymptomCodes);
  const copy = settingsStrings.symptoms;
  const sorted = [...customs].sort((a: CustomSymptom, b: CustomSymptom) => a.name.localeCompare(b.name));

  return (
    <>
      <ScreenHeading name={copy.title} lead={{ parent: '/more' }} />
      <p className={metaClass}>{copy.hint}</p>
      {message !== undefined && <p role="status">{message}</p>}
      {SYMPTOM_GROUPS.map((group) => (
        <section key={group.code} className={sectionClass} aria-label={reactionStrings.group[group.code]}>
          <h2 className={headingClass}>{reactionStrings.group[group.code]}</h2>
          <ul className={listCardClass}>
            {group.symptoms.map((code) => (
              <SymptomVisibilityRow
                key={code}
                code={code}
                name={reactionStrings.symptom[code]}
                hidden={hidden.has(code)}
              />
            ))}
          </ul>
        </section>
      ))}
      <section className={sectionClass} aria-label={reactionStrings.yours}>
        <h2 className={headingClass}>{reactionStrings.yours}</h2>
        {sorted.length === 0 && <p className={metaClass}>{copy.noCustom}</p>}
        <ul className={`${listCardClass} empty:hidden`}>
          {sorted.map((custom) => (
            <CustomSymptomRow
              key={custom.id}
              symptom={custom}
              hidden={hidden.has(`custom:${custom.id}`)}
              onMessage={setMessage}
            />
          ))}
        </ul>
      </section>
    </>
  );
}
