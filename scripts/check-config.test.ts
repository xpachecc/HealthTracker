import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '..');

describe('tsconfig (AC3)', () => {
  const tsconfig = JSON.parse(readFileSync(resolve(root, 'tsconfig.json'), 'utf8')) as {
    compilerOptions: Record<string, unknown>;
  };

  it.each(['strict', 'noUncheckedIndexedAccess', 'noImplicitOverride'])('sets %s: true', (flag) => {
    expect(tsconfig.compilerOptions[flag]).toBe(true);
  });
});

describe('ESLint config (AC3)', () => {
  const require = createRequire(import.meta.url);
  const eslintConfig = require(resolve(root, '.eslintrc.cjs')) as { rules: Record<string, unknown> };
  const level = (rule: string): unknown => {
    const value = eslintConfig.rules[rule];
    return Array.isArray(value) ? value[0] : value;
  };

  it.each(['@typescript-eslint/no-explicit-any', 'no-console'])('sets %s to error', (rule) => {
    expect(level(rule)).toBe('error');
  });
});
