// Public surface of the diet-stages feature (only import this feature through this file).
export { StagePicker, type StagePickerProps } from './components/StagePicker';
export { useSetInitialStage, type SetInitialStage } from './hooks/useSetInitialStage';
export { useCurrentStageLabel } from './hooks/useCurrentStageLabel';
export { dietStageStrings } from './strings';
export { useStageHistory } from './hooks/useStageHistory';
export { useCurrentStage } from './hooks/useCurrentStage';
export { StageAbout, StageTips } from './components/StageAbout';
export { MoreStageGuideRow } from './components/StageGuide';
export { stageFullLabel, stageShortLabel } from './components/stage-labels';
export { dietStageRoutes } from './routes';
export { dietStageJournalSources } from './contributions';
export { StageBadgeContainer } from './components/StageBadgeContainer';
export { StageDayLabel, StageJournalRows } from './components/StageJournalRows';
