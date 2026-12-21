import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { CareTeamMemberForm, EMPTY_MEMBER, memberErrors, memberFields, roleLabel, type MemberValues } from './CareTeamMemberForm';

function Harness() {
  const [values, setValues] = useState<MemberValues>(EMPTY_MEMBER);
  return (
    <>
      <CareTeamMemberForm values={values} onChange={setValues} errors={memberErrors(values)} />
      <output data-testid="fields">{JSON.stringify(memberFields(values))}</output>
    </>
  );
}

const valid: MemberValues = { name: 'Dr. A. Rivera', role: 'surgeon', roleOther: '', phone: '555-0100' };

describe('CareTeamMemberForm (AC14)', () => {
  it('has visible labels; phone uses type="tel" and inputmode="tel"', async () => {
    render(<Harness />);
    expect(screen.getByLabelText('Name')).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Role' })).toBeInTheDocument();
    const phone = screen.getByLabelText('Phone');
    expect(phone).toHaveAttribute('type', 'tel');
    expect(phone).toHaveAttribute('inputmode', 'tel');
    expect(screen.getAllByText(/^(Name|Role|Phone)$/).length).toBeGreaterThanOrEqual(3);
  });

  it('offers the six role chips; Other reveals a role text field stored as the role', async () => {
    render(<Harness />);
    const radios = screen.getAllByRole('radio').map((radio) => radio.textContent);
    expect(radios).toEqual(['Surgeon', 'Oncologist', 'Nurse', 'Dietitian', 'GP', 'Other']);
    expect(screen.queryByLabelText('Role name')).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: 'Other' }));
    await userEvent.type(screen.getByLabelText('Role name'), 'Stoma nurse');
    expect(JSON.parse(screen.getByTestId('fields').textContent ?? '{}')).toMatchObject({ role: 'Stoma nurse' });
    await userEvent.click(screen.getByRole('radio', { name: 'Dietitian' }));
    expect(JSON.parse(screen.getByTestId('fields').textContent ?? '{}')).toMatchObject({ role: 'dietitian' });
  });

  it('shows inline messages for each field', async () => {
    render(<Harness />);
    expect(screen.getByText('Add a name (up to 80 characters).')).toBeInTheDocument();
    expect(screen.getByText('Choose a role.')).toBeInTheDocument();
    expect(screen.getByText('Add a phone number (3–30 characters).')).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('memberErrors — phone rules', () => {
  it('accepts digits, spaces and +()- with ≥ 3 digits', () => {
    expect(memberErrors(valid)).toEqual({});
    expect(memberErrors({ ...valid, phone: '+1 (555) 010-0199' })).toEqual({});
    expect(memberErrors({ ...valid, phone: '911' })).toEqual({});
  });

  it('rejects letters/other characters, fewer than 3 digits, and more than 30 chars', () => {
    expect(memberErrors({ ...valid, phone: '555-CALL' })).toEqual({ phone: 'Use digits, spaces and + ( ) - only.' });
    expect(memberErrors({ ...valid, phone: '(1) -2' })).toEqual({ phone: 'Add at least 3 digits.' });
    expect(memberErrors({ ...valid, phone: '1'.repeat(31) })).toEqual({ phone: 'Add a phone number (3–30 characters).' });
    expect(memberErrors({ ...valid, phone: '' })).toEqual({ phone: 'Add a phone number (3–30 characters).' });
  });

  it('requires a name of 1–80 and an Other role of 1–60', () => {
    expect(memberErrors({ ...valid, name: '  ' })).toEqual({ name: 'Add a name (up to 80 characters).' });
    expect(memberErrors({ ...valid, name: 'x'.repeat(81) })).toEqual({ name: 'Add a name (up to 80 characters).' });
    expect(memberErrors({ ...valid, role: 'other', roleOther: '' })).toEqual({ role: 'Add the role (up to 60 characters).' });
    expect(memberErrors({ ...valid, role: 'other', roleOther: 'x'.repeat(61) })).toEqual({ role: 'Add the role (up to 60 characters).' });
  });

  it('roleLabel resolves preset codes and keeps free text', () => {
    expect(roleLabel('gp')).toBe('GP');
    expect(roleLabel('Stoma nurse')).toBe('Stoma nurse');
  });
});
