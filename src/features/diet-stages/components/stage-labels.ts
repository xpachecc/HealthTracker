// Display labels for a stage code (ADR-0013: codes stored, labels resolved here).
import type { StageCode } from '../../../domain/reference/diet-stages';
import { dietStageStrings } from '../strings';

const s = dietStageStrings.stage;

/** "⑤ Soft foods" — glyph + short name (UX §3.5). */
export const stageShortLabel = (code: StageCode): string => `${s.glyph[code]} ${s.short[code]}`;

/** "⑤ Mechanical Soft / Soft Foods" — glyph + full D1 name. */
export const stageFullLabel = (code: StageCode): string => `${s.glyph[code]} ${s.name[code]}`;
