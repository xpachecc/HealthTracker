// PLACEHOLDER (plan 002-C4, user decision 2026-10-24): stands in for the shared StagePicker until plan 003-C2
// replaces these exports. It offers no stage, so /setup/stage can only be skipped meanwhile.
import { dietStageStrings } from '../strings';

export interface StagePickerProps {
  /** Selected stage code (`npo` … `regular`), if any. */
  value: string | undefined;
  onChange(code: string): void;
  /** The current stage, marked and not selectable (stage change screen). */
  currentCode?: string;
}

export function StagePicker(props: StagePickerProps) {
  // The placeholder never selects a stage; the props define the contract 003-C2 implements.
  void props;
  return <p className="t-meta">{dietStageStrings.placeholder.pickerUnavailable}</p>;
}

/** Creates the first stage entry (`DietStageService.setInitialStage`, spec 003 AC4); `undefined` until 003-B2 lands. */
export type SetInitialStage = (code: string, since: string) => Promise<void>;
export function useSetInitialStage(): SetInitialStage | undefined {
  return undefined;
}

/** Display label of the current diet stage (e.g. "⑤ Soft foods"), or `undefined` when none; placeholder until 003. */
export function useCurrentStageLabel(): string | undefined {
  return undefined;
}
