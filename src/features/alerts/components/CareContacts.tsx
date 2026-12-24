// Care-team contacts on a red-flag alert detail (spec 005 AC28, UX §6.6): names, roles and phones as plain selectable
// text — no `tel:` link, no call button; with no contacts, a text link to More → Care team.
import { Link } from 'react-router-dom';
import { roleLabel, useProfile } from '../../profile';
import { alertStrings as s } from '../strings';
import { labelClass } from '../../../ui/classes';

export function CareContacts() {
  const profile = useProfile();
  if (profile === undefined) return null;
  const team = profile?.careTeam ?? [];
  if (team.length === 0) {
    return (
      <p>
        {s.care.noContactsLead}
        <Link to="/more/care-team">{s.care.noContactsLink}</Link>
        {s.care.noContactsEnd}
      </p>
    );
  }
  return (
    <section aria-label={s.care.contactsHeading}>
      <h2 className={labelClass}>{s.care.contactsHeading}</h2>
      <ul className="select-text">
        {team.map((member) => (
          <li key={member.id}>
            <span>{member.name}</span> · <span>{roleLabel(member.role)}</span> · <span>{member.phone}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
