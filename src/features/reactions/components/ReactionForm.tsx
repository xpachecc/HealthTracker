// Reaction form (spec 005 AC1–AC21, AC34; UX §6.5). New entries save through `ReactionService.logReaction`, edits of
// a whole entry through `updateGroup`. Nothing is written before Save; the form state autosaves to its draft. After
// save the user lands on Today, or the Journal day it was opened from (spec 016): "Symptom saved." there, unless a
// red-flag notice shows.
// URLs carry ids only.
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import { ReactionLinkError } from '../../../application/reactions/reaction-service';
import { Sheet } from '../../../ui/Sheet';
import { StickySaveBar } from '../../../ui/StickySaveBar';
import { homeOf, savedElsewhere, useEntryDay, type UseDraftResult } from '../../_shared';
import { useMealSuggestions } from '../hooks/useMealSuggestions';
import type { ReactionFormState } from '../hooks/useReactionDraft';
import { reactionStrings as s } from '../strings';
import { MealLinkSection } from './MealLinkSection';
import { ReactionDraftOffer } from './ReactionDraftOffer';
import { SymptomSection } from './SymptomSection';
import { WhenChips } from './WhenChips';
import { hasContent, saveBlock, toReactionDraft } from './reaction-form-state';
import { buttonClass, fieldClass, fieldGroupClass, formClass, labelClass, metaClass, noteClass } from '../../../ui/classes';

export type ReactionFormMode = { kind: 'new' } | { kind: 'edit'; reactionId: string };

export interface ReactionFormProps {
  mode?: ReactionFormMode;
  initial: ReactionFormState;
  draft: UseDraftResult<ReactionFormState>;
  /** False when the screen already restored the draft (return from "+ Log that meal"): no Continue offer. */
  offerDraft?: boolean;
  /** Path the meal form returns to after "+ Log that meal" (this form's own route). */
  returnPath: string;
  /** Shown under the heading (e.g. deleted linked meals on an edit, AC37). */
  banner?: ReactNode;
}

/** State passed to Today or the Journal day after a save without a red-flag notice. */
export interface ReactionSavedState {
  reactionSaved: true;
}

export function ReactionForm(props: ReactionFormProps) {
  const { mode = { kind: 'new' }, initial, draft, offerDraft: offer = true, returnPath, banner } = props;
  const { services } = useServices();
  const navigate = useNavigate();
  const day = useEntryDay();
  const [form, setForm] = useState(initial);
  const [offerDraft, setOfferDraft] = useState(offer && draft.draft !== undefined);
  const [error, setError] = useState<string | undefined>(undefined);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [saving, setSaving] = useState(false);
  const meals = useMealSuggestions(form.observedAt, form.mealIds);
  const selectedMeals =
    meals === undefined
      ? []
      : [...meals.suggestions, ...meals.selectedOutside].filter((meal) => form.mealIds.includes(meal.id));

  const change = (next: ReactionFormState) => {
    setForm(next);
    setOfferDraft(false);
    setError(undefined);
    if (hasContent(next)) draft.save(next);
  };
  const leave = () => navigate(homeOf(day), { replace: true });
  const block = saveBlock(form);
  const disabledReason = block === 'symptom' ? s.form.chooseSymptom : block === 'link' ? s.form.chooseLink : undefined;

  const save = async () => {
    if (saving || block !== undefined || meals === undefined) return;
    setSaving(true);
    try {
      const entry = toReactionDraft(form, selectedMeals);
      const result =
        mode.kind === 'edit'
          ? await services.reactions.updateGroup(mode.reactionId, entry)
          : await services.reactions.logReaction(entry);
      await draft.discard();
      const state: ReactionSavedState | null = result.showNotice ? null : { reactionSaved: true };
      navigate(homeOf(day), { replace: true, state: savedElsewhere(day, result.reactions[0]?.localDate) ?? state });
    } catch (failure) {
      // The draft keeps the entry; no data is logged.
      draft.save(form);
      const afterSymptom = failure instanceof ReactionLinkError && failure.problem === 'meal_after_symptom';
      setError(afterSymptom ? s.form.mealAfterSymptom : s.form.saveError);
      setSaving(false);
    }
  };

  const cancel = () => {
    if (form !== initial && hasContent(form)) setConfirmCancel(true);
    else void draft.discard().then(leave);
  };

  return (
    <div className={formClass}>
      <ScreenHeading
        name={mode.kind === 'edit' ? s.form.titleEdit : s.form.title}
        lead={{ icon: 'close', label: s.form.cancel, onClick: cancel }}
      />
      {offerDraft && draft.draft !== undefined && draft.updatedAt !== undefined && (
        <ReactionDraftOffer
          updatedAt={draft.updatedAt}
          onContinue={() => {
            setForm(draft.draft as ReactionFormState);
            setOfferDraft(false);
          }}
          onStartNew={() => {
            setOfferDraft(false);
            void draft.discard();
          }}
        />
      )}
      {error !== undefined && (
        <div className={noteClass} role="alert">
          {error}
        </div>
      )}
      {banner}
      <WhenChips observedAt={form.observedAt} onChange={(observedAt) => change({ ...form, observedAt })} />
      {meals !== undefined && (
        <MealLinkSection
          form={form}
          meals={meals}
          change={change}
          keepDraft={() => draft.save(form)}
          returnPath={returnPath}
          day={day}
        />
      )}
      <section className="flex flex-col gap-4" aria-labelledby="reaction-feeling">
        <h2 id="reaction-feeling" className={labelClass}>
          {s.form.feelingHeading} <span className={metaClass}>{s.form.chooseAny}</span>
        </h2>
        <SymptomSection form={form} change={change} selectedMeals={selectedMeals} />
      </section>
      <label className={fieldGroupClass}>
        <span className={labelClass}>{s.form.notesLabel}</span>
        <textarea
          className={fieldClass}
          value={form.notes ?? ''}
          maxLength={2000}
          onChange={(event) => change({ ...form, notes: event.target.value })}
        />
      </label>
      <StickySaveBar
        label={mode.kind === 'edit' ? s.form.saveChanges : s.form.save}
        onSave={() => void save()}
        disabledReason={disabledReason}
      />
      {/* The sheet's own close control is "Keep draft": closing keeps the autosaved draft and leaves the form. */}
      <Sheet open={confirmCancel} title={s.form.keepDraftTitle} closeLabel={s.form.keepDraft} onClose={leave}>
        <button type="button" className={buttonClass('text')} onClick={() => void draft.discard().then(leave)}>
          {s.form.discard}
        </button>
      </Sheet>
    </div>
  );
}
