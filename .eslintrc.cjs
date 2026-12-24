/* eslint-env node */
// ESLint (legacy config, ESLint 8). Layer boundaries per spec 001 §Technical Design, ARCH §3.1/§4.1, ADR-0002.
// Boundary behaviour is verified by scripts/lint-boundaries.test.ts using the fixtures in eslint-fixtures/.
const fs = require('node:fs');
const path = require('node:path');

const FEATURES_DIR = path.join(__dirname, 'src', 'features');
const features = fs.existsSync(FEATURES_DIR)
  ? fs
      .readdirSync(FEATURES_DIR, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort()
  : [];

const SHARED_FEATURE_DIR = '_shared';

const layer = (name) => `./src/${name}`;
const zone = (target, from, message) => ({ target: layer(target), from: from.map(layer), message });

const boundaryZones = [
  zone('domain', ['db', 'repositories', 'application', 'infra', 'features', 'app', 'ui'], 'domain/ is pure: it may not import other layers.'),
  zone('db', ['repositories', 'application', 'infra', 'features', 'app', 'ui'], 'db/ may only import domain/.'),
  zone('repositories', ['application', 'infra', 'features', 'app', 'ui'], 'repositories/ may only import domain/ and db/.'),
  zone('application', ['db', 'infra', 'features', 'app', 'ui', 'repositories/dexie'], 'application/ uses ports and repository interfaces, never db/, infra/, features/, or Dexie repositories.'),
  zone('infra', ['repositories', 'db', 'features', 'app', 'ui'], 'infra/ implements application ports; it may not import repositories/, db/, features/, app/ or ui/.'),
  zone('ui', ['repositories', 'application', 'db', 'infra', 'features', 'app'], 'ui/ is presentational: no data access or feature imports.'),
  ...features.flatMap((feature) => [
    zone(`features/${feature}`, ['db', 'infra', 'repositories/dexie'], 'features/ may not import db/, infra/ or Dexie repositories.'),
    {
      target: layer(`features/${feature}`),
      from: layer('features'),
      except: [
        `./${feature}`,
        // Any feature may import the shared feature hooks (plan 001-C5).
        ...(feature === SHARED_FEATURE_DIR ? [] : [`./${SHARED_FEATURE_DIR}`]),
        ...features
          .filter((other) => other !== feature && other !== SHARED_FEATURE_DIR)
          .map((other) => `./${other}/index.ts`),
      ],
      message: 'Import another feature only through its index.ts (src/features/_shared is open to all features).',
    },
  ]),
];

const dexieRestriction = {
  name: 'dexie',
  message: 'Only src/db/** and src/repositories/dexie/** may import Dexie.',
};

module.exports = {
  root: true,
  env: { browser: true, es2023: true, node: true },
  parser: '@typescript-eslint/parser',
  parserOptions: { ecmaVersion: 'latest', sourceType: 'module', ecmaFeatures: { jsx: true } },
  plugins: ['@typescript-eslint', 'import', 'react-hooks', 'jsx-a11y'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:react-hooks/recommended',
    'plugin:jsx-a11y/recommended',
  ],
  settings: {
    'import/resolver': { node: { extensions: ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json'] } },
  },
  ignorePatterns: [
    'node_modules/',
    'dist/',
    'dev-dist/',
    'coverage/',
    'playwright-report/',
    'test-results/',
    'eslint-fixtures/',
    'inputs/',
  ],
  rules: {
    'no-undef': 'off', // TypeScript handles undefined identifiers.
    'no-console': 'error',
    '@typescript-eslint/no-explicit-any': 'error',
    'import/no-restricted-paths': ['error', { zones: boundaryZones }],
    'no-restricted-imports': ['error', { paths: [dexieRestriction], patterns: [{ group: ['dexie/*'], message: dexieRestriction.message }] }],
  },
  overrides: [
    {
      files: ['src/db/**', 'src/repositories/dexie/**'],
      rules: { 'no-restricted-imports': 'off' },
    },
    {
      files: ['src/domain/**'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: [dexieRestriction],
            patterns: [
              {
                // gitignore syntax: restrict every bare package specifier (relative paths start with '.'),
                // then re-allow the three permitted packages.
                group: ['/[a-zA-Z0-9@_]*', '!/zod', '!/date-fns', '!/@date-fns', '/@date-fns/*', '!/@date-fns/tz'],
                message: 'domain/ may only import zod, date-fns and @date-fns/tz (plus other domain files).',
              },
            ],
          },
        ],
        'no-restricted-globals': [
          'error',
          { name: 'fetch', message: 'domain/ is pure: no network access.' },
          { name: 'window', message: 'domain/ is pure: no browser globals.' },
          { name: 'localStorage', message: 'domain/ is pure: no browser storage.' },
        ],
        'no-restricted-syntax': [
          'error',
          {
            selector: "MemberExpression[object.name='Date'][property.name='now']",
            message: 'domain/ must not read the clock: take the time from the injected Clock.',
          },
          {
            selector: "NewExpression[callee.name='Date'][arguments.length=0]",
            message: 'domain/ must not read the clock: take the time from the injected Clock.',
          },
        ],
      },
    },
    {
      // Domain unit tests may also import the test runner.
      files: ['src/domain/**/*.test.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: [dexieRestriction],
            patterns: [
              {
                group: ['/[a-zA-Z0-9@_]*', '!/zod', '!/date-fns', '!/@date-fns', '/@date-fns/*', '!/@date-fns/tz', '!/vitest'],
                message: 'domain/ tests may only import zod, date-fns, @date-fns/tz and vitest (plus domain files).',
              },
            ],
          },
        ],
      },
    },
    {
      files: ['*.cjs'],
      rules: { '@typescript-eslint/no-require-imports': 'off' },
    },
  ],
};
