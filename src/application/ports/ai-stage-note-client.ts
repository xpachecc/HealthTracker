// Port only (spec 001). Implemented by infra/anthropic-client.ts in spec 011.

/**
 * The privacy allowlist sent to the AI provider (ARCH §10, ADR-0005). Spec 011 replaces this declaration with the
 * strict domain schema type (`domain/alerts/stage-check-input.ts`).
 */
export interface StageCheckInput {
  foodName: string;
  preparation: string;
  stageCode: string;
  constraints?: string[];
}

export type AiClientResult =
  | { ok: true; raw: string }
  | {
      ok: false;
      kind: 'offline' | 'timeout' | 'auth' | 'rate_limited' | 'bad_request' | 'server';
      retryAfterS?: number;
    };

export interface AiStageNoteClient {
  refine(input: StageCheckInput, opts: { model: string; signal: AbortSignal }): Promise<AiClientResult>;
  test(opts: { model: string; signal: AbortSignal }): Promise<AiClientResult>;
}
