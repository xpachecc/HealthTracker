// `/more/care-team` (spec 002 AC14–AC18): contact cards, add/edit inline, Move up/down buttons, delete with Undo.
import { useState } from 'react';
import { useServices } from '../../../app/providers';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import { PROFILE_LIMITS } from '../../../domain/schemas/patient-profile';
import { EmptyState } from '../../../ui/EmptyState';
import { SaveErrorBanner } from '../../../ui/SaveErrorBanner';
import { Snackbar } from '../../../ui/Snackbar';
import { useProfile } from '../hooks/useProfile';
import { profileStrings } from '../strings';
import { CareTeamCard } from './CareTeamCard';
import { CareTeamEditor } from './CareTeamEditor';
import { memberFields, memberValuesFrom, type MemberValues } from './CareTeamMemberForm';
import { buttonClass, listClass, metaClass } from '../../../ui/classes';

const s = profileStrings.careTeam;
type Editing = { mode: 'add' } | { mode: 'edit'; id: string } | undefined;

export function CareTeamList() {
  const { services } = useServices();
  const team = useProfile()?.careTeam ?? [];
  const [editing, setEditing] = useState<Editing>(undefined);
  const [removed, setRemoved] = useState<{ name: string; undo(): Promise<void> } | undefined>(undefined);
  const [failures, setFailures] = useState(0);
  const full = team.length >= PROFILE_LIMITS.careTeam;

  const run = (action: () => Promise<void>) =>
    void action().catch(() => {
      setFailures((n) => n + 1);
    });

  const save = (values: MemberValues) =>
    run(async () => {
      if (editing?.mode === 'edit') await services.profile.updateCareMember(editing.id, memberFields(values));
      else await services.profile.addCareMember(memberFields(values));
      setEditing(undefined);
    });

  const remove = (id: string, name: string) =>
    run(async () => {
      const { undo } = await services.profile.removeCareMember(id);
      setRemoved({ name, undo });
    });

  return (
    <>
      <ScreenHeading name={profileStrings.screens.careTeam} lead={{ parent: '/more' }} />
      <SaveErrorBanner failures={failures} />
      {team.length === 0 && editing === undefined && <EmptyState message={s.empty} />}
      <ul className={`${listClass} mb-4`}>
        {team.map((member, index) =>
          editing?.mode === 'edit' && editing.id === member.id ? (
            <li key={member.id}>
              <CareTeamEditor initial={memberValuesFrom(member)} onSave={save} onCancel={() => setEditing(undefined)} />
            </li>
          ) : (
            <CareTeamCard
              key={member.id}
              member={member}
              isFirst={index === 0}
              isLast={index === team.length - 1}
              onEdit={() => setEditing({ mode: 'edit', id: member.id })}
              onMove={(direction) => run(() => services.profile.moveCareMember(member.id, direction))}
              onRemove={() => remove(member.id, member.name)}
            />
          ),
        )}
      </ul>
      {editing?.mode === 'add' ? (
        <CareTeamEditor onSave={save} onCancel={() => setEditing(undefined)} />
      ) : (
        <button type="button" className={buttonClass('secondary')} disabled={full} onClick={() => setEditing({ mode: 'add' })}>
          {s.addPerson}
        </button>
      )}
      {full && <p className={metaClass}>{s.max}</p>}
      {removed && (
        <Snackbar
          key={removed.name}
          message={s.removed(removed.name)}
          actionLabel={s.undo}
          onAction={() => {
            const { undo } = removed;
            setRemoved(undefined);
            run(undo);
          }}
          onDismiss={() => setRemoved(undefined)}
        />
      )}
    </>
  );
}
