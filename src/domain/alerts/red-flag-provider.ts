// The only producer of red-flag Alert fields (spec 005 AC33, ADR-0005, ARCH §10). Pure. `kind: 'red_flag'` is typed
// to come from the static `RedFlagRules` provider with `source: 'static'`; no AI (or any other) provider type-checks
// here (see red-flag-provider.test-d.ts). Wording comes only from `messages.ts`.
import type { AlertStatus } from '../schemas/alert';
import { renderRedFlagMessage, toStoredMessage } from './messages';
import {
  evaluateReactionRedFlags,
  type ReactionRedFlagContext,
  type RedFlagHit,
  type RedFlagMessageKey,
  type RedFlagRuleId,
} from './red-flag-rules';

/** A red-flag provider is static by type: its id is the literal `'static'`. */
export interface RedFlagProvider {
  readonly id: 'static';
  evaluateReaction(ctx: ReactionRedFlagContext): RedFlagHit[];
}

/** The static, reviewed red-flag rules (D10). */
export const RedFlagRules: RedFlagProvider = { id: 'static', evaluateReaction: evaluateReactionRedFlags };

/** Alert fields of a red flag, excluding the common entity fields the repository stamps. */
export interface RedFlagAlertFields {
  kind: 'red_flag';
  source: 'static';
  status: Extract<AlertStatus, 'unread'>;
  message: string;
  messageKey: RedFlagMessageKey;
  messageParams: Record<string, string>;
  relatedType: RedFlagHit['relatedType'];
  relatedId: string;
  ruleId: RedFlagRuleId;
  dedupKey: string;
}

/** Builds an unread red-flag Alert from a hit of the static provider; the message is rendered from `messages.ts`. */
export function redFlagAlertFields(provider: RedFlagProvider, hit: RedFlagHit): RedFlagAlertFields {
  return {
    kind: 'red_flag',
    source: provider.id,
    status: 'unread',
    message: toStoredMessage(renderRedFlagMessage(hit.messageKey, hit.params)),
    messageKey: hit.messageKey,
    messageParams: { ...hit.params },
    relatedType: hit.relatedType,
    relatedId: hit.relatedId,
    ruleId: hit.ruleId,
    dedupKey: hit.dedupKey,
  };
}
