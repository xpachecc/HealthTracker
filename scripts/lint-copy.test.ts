import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const script = resolve(__dirname, 'lint-copy.mjs');
let root = '';

function write(relativePath: string, content: string): string {
  const file = join(root, relativePath);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
  return file;
}

function run(allowlist: unknown = { entries: [] }): { code: number; output: string } {
  const allowlistFile = write('allowlist.json', JSON.stringify(allowlist));
  try {
    const stdout = execFileSync('node', [script, '--root', root, '--allowlist', allowlistFile], {
      encoding: 'utf8',
      stdio: 'pipe',
    });
    return { code: 0, output: stdout };
  } catch (error) {
    const failure = error as { status: number; stderr: string };
    return { code: failure.status, output: failure.stderr };
  }
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'lint-copy-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('lint:copy (G-AC14)', () => {
  it('passes when strings files contain no banned words', () => {
    write('src/features/meals/strings.ts', "export const saved = 'Lunch saved.';\n");
    expect(run().code).toBe(0);
  });

  it('fails on a banned word in a strings file, case-insensitively and as a whole word', () => {
    write('src/features/foods/strings.ts', "export const a = 'Dairy Causes bloating.';\nexport const b = 'Unsaved changes';\n");
    const result = run();
    expect(result.code).toBe(1);
    expect(result.output).toContain('src/features/foods/strings.ts:1:');
    expect(result.output).toContain('"Causes"');
    expect(result.output).not.toContain(':2:');
  });

  it('matches multi-word phrases', () => {
    write('src/features/reports/strings.ts', "export const a = 'Pain because   of eggs';\n");
    expect(run().code).toBe(1);
  });

  it('scans domain alert messages and correlation wording', () => {
    write('src/domain/alerts/messages.ts', "export const m = 'You should rest.';\n");
    expect(run().code).toBe(1);
    rmSync(join(root, 'src/domain/alerts/messages.ts'));
    write('src/domain/correlation/wording.ts', "export const w = 'Symptoms are improving.';\n");
    expect(run().code).toBe(1);
  });

  it('ignores files that are not copy sources', () => {
    write('src/domain/goals/evaluate.ts', "export const note = 'should not be scanned';\n");
    expect(run().code).toBe(0);
  });

  it('passes an allowlisted sentence', () => {
    const sentence = "HealthTracker is a journal. It doesn't diagnose or recommend foods.";
    write('src/features/settings/strings.ts', `export const disclaimer = "${sentence}";\n`);
    expect(run().code).toBe(1);
    expect(run({ entries: [{ text: sentence, reason: 'About disclaimer (UX §6.12)' }] }).code).toBe(0);
  });
});
