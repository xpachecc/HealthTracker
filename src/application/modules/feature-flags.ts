// Build-time release flags (ARCH §5, ADR-0002): `import.meta.env.VITE_FLAG_<MODULE>`, '1' = on. Removed once the
// module ships.
export const RELEASE_FLAGS = [
  'VITE_FLAG_EXERCISE',
  'VITE_FLAG_GOALS',
  'VITE_FLAG_REPORTS',
  'VITE_FLAG_AI_NOTES',
] as const;
export type ReleaseFlag = (typeof RELEASE_FLAGS)[number];

export type FlagEnv = Partial<Record<string, unknown>>;
export type FlagReader = (flag: ReleaseFlag) => boolean;

/** Typed accessor over an env object (defaults to `import.meta.env`). */
export function createFlagReader(env: FlagEnv = import.meta.env): FlagReader {
  return (flag) => env[flag] === '1';
}

export const isFlagOn: FlagReader = (flag) => createFlagReader()(flag);
