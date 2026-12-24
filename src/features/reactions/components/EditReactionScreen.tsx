// `/log/reaction/:reactionId` (spec 005 AC34, AC37): the whole entry (all live members of the group) in the form.
// A missing or deleted entry discards its edit draft and returns to Today or its Journal day. Back from "+ Log that meal", the draft is
// restored with the new meal selected.
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import type { Reaction } from '../../../domain/schemas/reaction';
import { homeOf, useEntryDay } from '../../_shared';
import { loggedMealIdOf } from '../../meals';
import { useReactionDraft } from '../hooks/useReactionDraft';
import { ReactionDetail } from './ReactionDetail';
import { ReactionForm } from './ReactionForm';
import { orderedMembers } from './reaction-entry';
import { addMeals, formFromEntry } from './reaction-form-state';

/** The live members of the entry containing `reactionId`: `undefined` while loading, `null` when gone. */
function useEntryOnce(reactionId: string): Reaction[] | null | undefined {
  const { repos } = useServices();
  const [members, setMembers] = useState<Reaction[] | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    void (async () => {
      const reaction = await repos.reactions.get(reactionId);
      const group =
        reaction === undefined
          ? []
          : reaction.entryGroupId === undefined
            ? [reaction]
            : await repos.reactions.listGroup(reaction.entryGroupId, reaction.observedAt);
      if (active) setMembers(group.length === 0 ? null : orderedMembers(group));
    })();
    return () => {
      active = false;
    };
  }, [repos.reactions, reactionId]);
  return members;
}

export function EditReactionScreen() {
  const { reactionId = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const day = useEntryDay();
  const loggedMealId = loggedMealIdOf(location.state);
  const draft = useReactionDraft(reactionId);
  const members = useEntryOnce(reactionId);

  useEffect(() => {
    if (members === null && draft.loaded) void draft.discard().then(() => navigate(homeOf(day), { replace: true }));
  }, [members, draft, navigate, day]);

  const initial = useMemo(() => (members ? formFromEntry(members) : undefined), [members]);
  if (!draft.loaded || initial === undefined) return null;
  const restored = loggedMealId === undefined ? undefined : addMeals(draft.draft ?? initial, [loggedMealId]);
  return (
    <ReactionForm
      key={loggedMealId ?? reactionId}
      mode={{ kind: 'edit', reactionId }}
      initial={restored ?? initial}
      draft={draft}
      offerDraft={restored === undefined}
      returnPath={`/log/reaction/${reactionId}`}
      banner={<ReactionDetail mealIds={initial.mealIds} />}
    />
  );
}
