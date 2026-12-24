import type { CareTeamMember } from '../../../domain/schemas/patient-profile';
import { profileStrings } from '../strings';
import { roleLabel } from './CareTeamMemberForm';
import { actionsClass, buttonClass, cardClass, labelClass, metaClass } from '../../../ui/classes';

const s = profileStrings.careTeam;

export interface CareTeamCardProps {
  member: CareTeamMember;
  isFirst: boolean;
  isLast: boolean;
  onEdit(): void;
  onMove(direction: 'up' | 'down'): void;
  onRemove(): void;
}

/** One contact: name, role, phone as plain selectable text — no `tel:` link, no call button (AC18, D-8). */
export function CareTeamCard({ member, isFirst, isLast, onEdit, onMove, onRemove }: CareTeamCardProps) {
  const button = (label: string, onClick: () => void, disabled = false) => (
    <button type="button" className={buttonClass('text')} aria-label={s.actionLabel(label, member.name)} disabled={disabled} onClick={onClick}>
      {label}
    </button>
  );
  return (
    <li className={`${cardClass} flex flex-col gap-1 select-text`}>
      <span data-slot="member-name" className={labelClass}>{member.name}</span>
      <span className={metaClass}>{roleLabel(member.role)}</span>
      <span>{member.phone}</span>
      <div className={`${actionsClass} -mb-2 ms-[-13px]`}>
        {button(s.edit, onEdit)}
        {button(s.moveUp, () => onMove('up'), isFirst)}
        {button(s.moveDown, () => onMove('down'), isLast)}
        {button(s.remove, onRemove)}
      </div>
    </li>
  );
}
