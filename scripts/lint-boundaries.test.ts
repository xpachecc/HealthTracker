// Verifies the ESLint layer boundaries (spec 001 AC5–AC8) by linting each fixture in eslint-fixtures/ as if it
// were located at its target path. The fixtures are linted inside a throwaway mirror of the src/ tree (under
// node_modules/.tmp) that contains stub import targets, so `import/no-restricted-paths` can resolve every import
// regardless of which layers already have code. The project's .eslintrc.cjs is used unchanged except that the
// boundary zones are anchored at the mirror root.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { ESLint, type Linter } from 'eslint';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const root = resolve(__dirname, '..');
const fixturesDir = join(root, 'eslint-fixtures');

const PATHS = 'import/no-restricted-paths';
const IMPORTS = 'no-restricted-imports';
const GLOBALS = 'no-restricted-globals';
const SYNTAX = 'no-restricted-syntax';

/** Files that must exist in the mirror tree so fixture imports resolve. */
const STUB_TARGETS = [
  'src/db/database.ts',
  'src/repositories/types.ts',
  'src/application/services/settings-service.ts',
  'src/infra/system-clock.ts',
  'src/features/meals/index.ts',
  'src/features/meals/components/Y.tsx',
  'src/features/foods/index.ts',
  'src/features/_shared/index.ts',
  'src/features/_shared/useDraft.ts',
  'src/app/App.tsx',
  'src/ui/EmptyState.tsx',
];

interface ForbiddenCase {
  fixture: string;
  as: string;
  rule: string;
  /** Exact number of source lines reported by `rule` (one per forbidden import/reference). */
  errors: number;
}

interface AllowedCase {
  fixture: string;
  as: string;
}

const forbidden: ForbiddenCase[] = [
  { fixture: 'domain-imports-dexie.ts', as: 'src/domain/x.ts', rule: IMPORTS, errors: 1 },
  { fixture: 'domain-imports-react.ts', as: 'src/domain/x.ts', rule: IMPORTS, errors: 1 },
  { fixture: 'domain-imports-app-layer.ts', as: 'src/domain/schemas/x.ts', rule: PATHS, errors: 7 },
  { fixture: 'domain-date-now.ts', as: 'src/domain/x.ts', rule: SYNTAX, errors: 2 },
  { fixture: 'domain-new-date.ts', as: 'src/domain/x.ts', rule: SYNTAX, errors: 1 },
  { fixture: 'domain-window-fetch.ts', as: 'src/domain/x.ts', rule: GLOBALS, errors: 3 },
  { fixture: 'feature-cross-import.ts', as: 'src/features/foods/x.ts', rule: PATHS, errors: 1 },
  { fixture: 'dexie-outside-db.ts', as: 'src/features/meals/x.ts', rule: IMPORTS, errors: 1 },
  { fixture: 'dexie-outside-db.ts', as: 'src/application/services/x.ts', rule: IMPORTS, errors: 1 },
  { fixture: 'dexie-outside-db.ts', as: 'src/repositories/types.ts', rule: IMPORTS, errors: 1 },
  { fixture: 'dexie-outside-db.ts', as: 'src/app/x.ts', rule: IMPORTS, errors: 1 },
  { fixture: 'dexie-outside-db.ts', as: 'src/ui/x.tsx', rule: IMPORTS, errors: 1 },
  { fixture: 'application-imports-db.ts', as: 'src/application/services/x.ts', rule: PATHS, errors: 1 },
  { fixture: 'application-imports-infra.ts', as: 'src/application/services/x.ts', rule: PATHS, errors: 1 },
  { fixture: 'application-imports-feature.ts', as: 'src/application/services/x.ts', rule: PATHS, errors: 1 },
  { fixture: 'ui-imports-repo.ts', as: 'src/ui/x.tsx', rule: PATHS, errors: 1 },
];

const allowed: AllowedCase[] = [
  { fixture: 'feature-index-import.ts', as: 'src/features/foods/x.ts' },
  { fixture: 'feature-shared-import.ts', as: 'src/features/foods/x.ts' },
  { fixture: 'dexie-outside-db.ts', as: 'src/db/database.ts' },
  { fixture: 'dexie-outside-db.ts', as: 'src/repositories/dexie/base-repository.ts' },
];

type RuleEntry = Linter.RuleEntry;

/** Loads the project config and anchors `import/no-restricted-paths` zones at `basePath`. */
function projectConfigAnchoredAt(basePath: string): Linter.Config {
  const require = createRequire(import.meta.url);
  const config = structuredClone(require(join(root, '.eslintrc.cjs'))) as Linter.Config;
  const entry = config.rules?.[PATHS] as RuleEntry | undefined;
  if (!Array.isArray(entry) || typeof entry[1] !== 'object' || entry[1] === null) {
    throw new Error(`${PATHS} must be configured with options in .eslintrc.cjs`);
  }
  config.rules = { ...config.rules, [PATHS]: [entry[0], { ...entry[1], basePath }] };
  return config;
}

let mirrorRoot = '';
let eslint: ESLint;

beforeAll(() => {
  const tmpBase = join(root, 'node_modules', '.tmp');
  mkdirSync(tmpBase, { recursive: true });
  mirrorRoot = mkdtempSync(join(tmpBase, 'lint-boundaries-'));
  for (const target of STUB_TARGETS) {
    const file = join(mirrorRoot, target);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, 'export const stub = true;\n');
  }
  // The import resolver needs the linted file's directory to exist on disk.
  for (const { as } of [...forbidden, ...allowed]) mkdirSync(dirname(join(mirrorRoot, as)), { recursive: true });
  eslint = new ESLint({
    cwd: mirrorRoot,
    useEslintrc: false,
    baseConfig: projectConfigAnchoredAt(mirrorRoot),
    resolvePluginsRelativeTo: root,
    ignore: false,
  });
});

afterAll(() => {
  if (mirrorRoot) rmSync(mirrorRoot, { recursive: true, force: true });
});

async function lintFixtureAs(fixture: string, as: string): Promise<Linter.LintMessage[]> {
  const code = readFileSync(join(fixturesDir, fixture), 'utf8');
  const [result] = await eslint.lintText(code, { filePath: join(mirrorRoot, as) });
  if (!result) throw new Error(`No lint result for ${fixture}`);
  return result.messages;
}

const describeMessages = (messages: Linter.LintMessage[]): string[] =>
  messages.map((m) => `${m.line}:${m.column} ${m.ruleId ?? 'fatal'} ${m.message}`);

describe('layer boundaries: forbidden imports fail lint (AC5–AC8)', () => {
  it.each(forbidden)('$fixture as $as fails with $rule', async ({ fixture, as, rule, errors }) => {
    const messages = await lintFixtureAs(fixture, as);
    const linesFromRule = new Set(messages.filter((m) => m.ruleId === rule && m.severity === 2).map((m) => m.line));
    expect(linesFromRule.size, describeMessages(messages).join('\n')).toBe(errors);
    expect(describeMessages(messages.filter((m) => m.ruleId !== rule))).toEqual([]);
  });
});

describe('layer boundaries: allowed imports pass lint (AC7, AC8)', () => {
  it.each(allowed)('$fixture as $as passes', async ({ fixture, as }) => {
    const messages = await lintFixtureAs(fixture, as);
    expect(describeMessages(messages)).toEqual([]);
  });
});
