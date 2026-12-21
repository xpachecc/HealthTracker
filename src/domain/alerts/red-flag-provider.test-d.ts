// Type test (spec 005 AC33, T33; no Vitest import — domain/ may only import zod/date-fns): `kind: 'red_flag'` only comes from the static provider. Checked by `npm run
// typecheck` (tsc includes src/); every `@ts-expect-error` below fails the build if the line ever type-checks.
import { RedFlagRules, redFlagAlertFields, type RedFlagAlertFields, type RedFlagProvider } from './red-flag-provider';
import type { RedFlagHit } from './red-flag-rules';

declare const hit: RedFlagHit;

/** Compile-time exact type equality (no runtime). */
type Equals<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const assertType = <T extends true>(): T | undefined => undefined;

assertType<Equals<typeof RedFlagRules.id, 'static'>>();
assertType<Equals<RedFlagAlertFields['kind'], 'red_flag'>>();
assertType<Equals<RedFlagAlertFields['source'], 'static'>>();
assertType<Equals<ReturnType<typeof redFlagAlertFields>, RedFlagAlertFields>>();
// @ts-expect-error — the equality helper itself rejects a wider source type (guards against a vacuous check).
assertType<Equals<RedFlagAlertFields['source'], 'static' | 'ai'>>();

const aiProvider = { id: 'ai' as const, evaluateReaction: RedFlagRules.evaluateReaction };
// @ts-expect-error — an AI provider cannot produce red-flag alerts.
redFlagAlertFields(aiProvider, hit);

const rulesProvider = { id: 'rules' as const, evaluateReaction: RedFlagRules.evaluateReaction };
// @ts-expect-error — the stage-note rules provider cannot produce red-flag alerts either.
redFlagAlertFields(rulesProvider, hit);

// @ts-expect-error — a provider value with a non-static id is not a RedFlagProvider.
export const notStatic: RedFlagProvider = { id: 'ai', evaluateReaction: RedFlagRules.evaluateReaction };

const fields = redFlagAlertFields(RedFlagRules, hit);
// @ts-expect-error — red-flag alert fields cannot carry an AI source.
export const aiFields: RedFlagAlertFields = { ...fields, source: 'ai' };
// @ts-expect-error — nor the rules source.
export const rulesFields: RedFlagAlertFields = { ...fields, source: 'rules' };
// @ts-expect-error — and they are always red flags.
export const stageFields: RedFlagAlertFields = { ...fields, kind: 'stage_note' };
