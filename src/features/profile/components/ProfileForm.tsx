// `/more/profile` (spec 002 AC32–AC35): setup steps 1, 2 and 4 on one page, one Save through ProfileService.update.
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import { CONSTRAINT_LISTS, type ConstraintList } from '../../../domain/reference/constraint-suggestions';
import type { PatientProfile } from '../../../domain/schemas/patient-profile';
import { SaveErrorBanner } from '../../../ui/SaveErrorBanner';
import { StickySaveBar } from '../../../ui/StickySaveBar';
import { useDraft, useToday, type UseDraftResult } from '../../_shared';
import { useProfile } from '../hooks/useProfile';
import { profileStrings as s } from '../strings';
import { ConstraintListEditor } from './ConstraintListEditor';
import { OstomyFields, ostomyErrors, ostomyPatch, ostomyValuesFrom, type OstomyValues } from './OstomyFields';
import { ProfileDraftOffer } from './ProfileDraftOffer';
import { SurgeryFields, surgeryErrors, surgeryPatch, surgeryValuesFrom, type SurgeryValues } from './SurgeryFields';
import { cardClass, headingClass, sectionClass } from '../../../ui/classes';

export const PROFILE_EDIT_DRAFT = 'profile-edit';

export interface ProfileEditValues {
  surgery: SurgeryValues;
  ostomy: OstomyValues;
  constraints: Record<ConstraintList, string[]>;
}

/** Non-health router state: which field to focus when opened from a Today card. */
export interface ProfileLocationState {
  focus?: 'surgeryDate';
}

function valuesFrom(profile: PatientProfile | null): ProfileEditValues {
  return {
    surgery: surgeryValuesFrom(profile),
    ostomy: ostomyValuesFrom(profile),
    constraints: {
      allergies: profile?.allergies ?? [],
      intolerances: profile?.intolerances ?? [],
      preferences: profile?.preferences ?? [],
    },
  };
}

export function ProfileScreen() {
  const profile = useProfile();
  const draft = useDraft<ProfileEditValues>(PROFILE_EDIT_DRAFT);
  return (
    <>
      <ScreenHeading name={s.screens.profile} lead={{ parent: '/more' }} />
      {profile !== undefined && draft.loaded && <ProfileForm profile={profile} draft={draft} />}
    </>
  );
}

function ProfileForm({ profile, draft }: { profile: PatientProfile | null; draft: UseDraftResult<ProfileEditValues> }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { services } = useServices();
  const today = useToday();
  const [values, setValues] = useState(() => valuesFrom(profile));
  const [offerDraft, setOfferDraft] = useState(draft.draft !== undefined);
  const [attempted, setAttempted] = useState(false);
  const [failures, setFailures] = useState(0);

  const errorsFor = (v: ProfileEditValues) => ({
    surgery: surgeryErrors(v.surgery, today),
    ostomy: ostomyErrors(v.ostomy, surgeryPatch(v.surgery).surgeryDate, today),
  });
  const errors = attempted ? errorsFor(values) : { surgery: {}, ostomy: {} };

  const change = (next: ProfileEditValues) => {
    setValues(next);
    setOfferDraft(false);
    draft.save(next);
  };

  const save = async () => {
    setAttempted(true);
    const found = errorsFor(values);
    if (Object.keys(found.surgery).length + Object.keys(found.ostomy).length > 0) return;
    try {
      const result = await services.profile.update({
        ...surgeryPatch(values.surgery),
        ...ostomyPatch(values.ostomy),
        ...values.constraints,
      });
      await draft.discard();
      const extra = result.checkInsNowAskAbout ? ` ${s.edit.checkInsNowAskAbout[result.checkInsNowAskAbout]}` : '';
      navigate('/more', { state: { snackbar: `${s.edit.saved}${extra}` } });
    } catch {
      setFailures((n) => n + 1);
    }
  };

  const focusSurgeryDate = (location.state as ProfileLocationState | null)?.focus === 'surgeryDate';
  return (
    <div className="flex flex-col [&>.c-save-bar]:-mx-(--gutter) [&>.c-save-bar]:mt-6">
      {offerDraft && draft.draft !== undefined && draft.updatedAt !== undefined && (
        <ProfileDraftOffer
          updatedAt={draft.updatedAt}
          onContinue={() => {
            const restored = draft.draft as ProfileEditValues;
            setValues(restored);
            setOfferDraft(false);
          }}
          onDiscard={() => {
            setOfferDraft(false);
            void draft.discard();
          }}
        />
      )}
      <SaveErrorBanner failures={failures} />
      <section className={sectionClass} aria-labelledby="profile-surgery">
        <h2 id="profile-surgery" className={headingClass}>
          {s.edit.sections.surgery}
        </h2>
        <div className={`${cardClass} flex flex-col gap-4`}>
          <SurgeryFields
            values={values.surgery}
            onChange={(surgery) => change({ ...values, surgery })}
            errors={errors.surgery}
            today={today}
            focusSurgeryDate={focusSurgeryDate}
          />
        </div>
      </section>
      <section className={sectionClass} aria-labelledby="profile-ostomy">
        <h2 id="profile-ostomy" className={headingClass}>
          {s.edit.sections.ostomy}
        </h2>
        <OstomyFields
          values={values.ostomy}
          onChange={(ostomy) => change({ ...values, ostomy })}
          errors={errors.ostomy}
        />
      </section>
      <section className={sectionClass} aria-labelledby="profile-constraints">
        <h2 id="profile-constraints" className={headingClass}>
          {s.edit.sections.constraints}
        </h2>
        <div className={`${cardClass} flex flex-col gap-4`}>
          {CONSTRAINT_LISTS.map((list) => (
            <ConstraintListEditor
              key={list}
              label={s.constraints.lists[list]}
              list={values.constraints[list]}
              onChange={(entries) => change({ ...values, constraints: { ...values.constraints, [list]: entries } })}
            />
          ))}
        </div>
      </section>
      <StickySaveBar label={s.edit.save} onSave={() => void save()} />
    </div>
  );
}
