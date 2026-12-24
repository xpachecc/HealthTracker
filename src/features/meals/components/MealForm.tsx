// Meal / drink form (spec 004 AC1, AC6, AC9, AC12, AC44, AC45; UX §6.4). New meals save through
// `MealService.logMeal`, edits through `updateMeal`. Nothing — not even a new Food — is written before Save; the form
// state autosaves to its draft. Search text and entry content never go into the URL.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import type { MealType } from '../../../domain/schemas/meal';
import { useAnnounce } from '../../../ui/LiveRegion';
import { Sheet } from '../../../ui/Sheet';
import { StickySaveBar } from '../../../ui/StickySaveBar';
import { homeOf, savedElsewhere, useEntryDay, type UseDraftResult } from '../../_shared';
import type { MealFormState } from '../hooks/useMealDraft';
import { mealStrings as s } from '../strings';
import { returnPathOf, type MealLoggedState } from '../meal-form-return';
import { MealDraftOffer } from './MealDraftOffer';
import { MealFormHeader } from './MealFormHeader';
import { MealItems } from './MealItems';
import { StagePromptHeader } from './StagePromptHeader';
import { failureReason, firstItemError, hasContent, isInFuture, toMealDraft, withEatenAt } from './meal-form-state';
import { buttonClass, fieldClass, fieldGroupClass, formClass, labelClass, noteClass } from '../../../ui/classes';

export type MealFormMode = { kind: 'new' } | { kind: 'edit'; mealId: string };

export interface MealFormProps {
  mode: MealFormMode;
  initial: MealFormState;
  draft: UseDraftResult<MealFormState>;
  /** Shown under the header (e.g. the Repeat banner, D6). */
  banner?: ReactNode;
  /** Move focus to Save after opening (prefilled repeat / log again, UX §6.3). */
  focusSave?: boolean;
}

/** Back to where the form was opened from (its Journal day or Today when it was the first page). */
export function useGoBack(): () => void {
  const navigate = useNavigate();
  const location = useLocation();
  const day = useEntryDay();
  return () => (location.key === 'default' ? navigate(homeOf(day), { replace: true }) : navigate(-1));
}

export function MealForm({ mode, initial, draft, banner, focusSave = false }: MealFormProps) {
  const { services, clock } = useServices();
  const announce = useAnnounce();
  const goBack = useGoBack();
  const navigate = useNavigate();
  const location = useLocation();
  const day = useEntryDay();
  // Opened by another feature to log a meal and come back (spec 005 AC4).
  const returnTo = mode.kind === 'new' ? returnPathOf(location.state) : undefined;
  const [form, setForm] = useState(initial);
  const [offerDraft, setOfferDraft] = useState(draft.draft !== undefined);
  const [attempted, setAttempted] = useState(false);
  const [failed, setFailed] = useState<string>();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [saving, setSaving] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const saveRef = useRef<HTMLButtonElement>(null);

  // Runs after the heading's own focus effect (children first), so focus ends on Save.
  useEffect(() => {
    if (focusSave) saveRef.current?.focus();
    // Only when the form opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = (next: MealFormState) => {
    setForm(next);
    setOfferDraft(false);
    if (hasContent(next)) draft.save(next);
  };
  /** Functional update for async adds (several quick chip taps never overwrite each other). */
  const update = (fn: (current: MealFormState) => MealFormState) => {
    setOfferDraft(false);
    setForm((current) => {
      const next = fn(current);
      if (hasContent(next)) draft.save(next);
      return next;
    });
  };

  const invalid = attempted ? firstItemError(form) : undefined;
  const disabledReason = form.items.length === 0
      ? s.form.addAtLeastOne
      : isInFuture(form.eatenAt, clock.now())
        ? s.form.timeInFuture
        : invalid?.error.message;
  const typeLabel = s.mealType[form.mealType];
  const title =
    mode.kind === 'edit' ? s.form.titleEdit(typeLabel) : form.drinkMode ? s.form.titleDrink : s.form.titleMeal;

  const save = async () => {
    if (saving) return;
    setAttempted(true);
    if (form.items.length === 0) return;
    if (firstItemError(form) !== undefined) {
      setFocusRequest((n) => n + 1);
      return;
    }
    setSaving(true);
    try {
      const mealDraft = toMealDraft(form);
      const result =
        mode.kind === 'new'
          ? await services.meals.logMeal(mealDraft)
          : await services.meals.updateMeal(mode.mealId, mealDraft);
      await draft.discard();
      announce(s.form.saved(typeLabel, result.alerts.length));
      // Saved on another day than the one it was opened from (Log again, a changed date): that day says so.
      const moved = mode.kind === 'new' || form.eatenAt !== initial.eatenAt;
      const elsewhere = moved ? savedElsewhere(day, result.meal.localDate) : null;
      if (returnTo !== undefined) {
        navigate(returnTo, { replace: true, state: { loggedMealId: result.meal.id, day } satisfies MealLoggedState });
      } else if (elsewhere !== null) navigate(homeOf(day), { replace: true, state: elsewhere });
      else goBack();
    } catch (error) {
      // The draft keeps the meal (AC45); no data is logged.
      draft.save(form);
      setFailed(failureReason(error));
      setSaving(false);
    }
  };

  const cancel = () => {
    if (form !== initial && hasContent(form)) setConfirmCancel(true);
    else void draft.discard().then(goBack);
  };

  return (
    <div className={formClass}>
      <ScreenHeading
        name={title}
        lead={{ icon: 'close', label: s.form.cancel, onClick: cancel }}
      />
      {offerDraft && draft.draft !== undefined && draft.updatedAt !== undefined && (
        <MealDraftOffer
          updatedAt={draft.updatedAt}
          onContinue={() => {
            setForm(draft.draft as MealFormState);
            setOfferDraft(false);
          }}
          onStartNew={() => {
            setOfferDraft(false);
            void draft.discard();
          }}
        />
      )}
      {failed !== undefined && (
        <div className={noteClass} role="alert">
          {s.form.saveError(failed)}
        </div>
      )}
      <MealFormHeader
        mealType={form.mealType}
        eatenAt={form.eatenAt}
        onMealType={(mealType: MealType) => change({ ...form, mealType, mealTypeTouched: true })}
        onEatenAt={(value) => change(withEatenAt(form, value, clock.tz()))}
      />
      <StagePromptHeader eatenAt={form.eatenAt} />
      {banner}
      <MealItems form={form} update={update} showErrors={attempted} focusRequest={focusRequest} />
      <MealNotesField value={form.notes ?? ''} onChange={(notes) => change({ ...form, notes })} />
      <StickySaveBar
        saveRef={saveRef}
        label={mode.kind === 'edit' ? s.form.saveChanges : s.form.save(form.items.length)}
        onSave={() => void save()}
        disabledReason={disabledReason}
      />
      {/* The sheet's own close control is "Keep draft": closing keeps the autosaved draft and leaves the form. */}
      <Sheet open={confirmCancel} title={s.form.keepDraftTitle} closeLabel={s.form.keepDraft} onClose={goBack}>
        <button type="button" className={buttonClass('text')} onClick={() => void draft.discard().then(goBack)}>
          {s.form.discard}
        </button>
      </Sheet>
    </div>
  );
}

function MealNotesField({ value, onChange }: { value: string; onChange(value: string): void }) {
  return (
    <label className={fieldGroupClass}>
      <span className={labelClass}>{s.form.notesLabel}</span>
      <textarea
        className={fieldClass}
        value={value}
        maxLength={2000}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
