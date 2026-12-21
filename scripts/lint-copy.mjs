// Copy lint (spec 000 G-AC14, UX §9 rule 1): user-facing copy must not contain causal, advisory or judgement words.
// Scans every src/**/strings.ts plus src/domain/alerts/messages.ts and src/domain/correlation/wording.ts (files that
// don't exist yet are skipped). Matches are whole-word and case-insensitive. A match is allowed only when its line
// contains a sentence listed in the reviewed allowlist (scripts/lint-copy.allowlist.json).
//
// Usage: node scripts/lint-copy.mjs [--root <dir>] [--allowlist <file>]
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BANNED_WORDS = [
  'causes',
  'triggers',
  'because of',
  'safe',
  'unsafe',
  'should',
  'recommend',
  'improving',
  'worsening',
];

const EXTRA_FILES = ['src/domain/alerts/messages.ts', 'src/domain/correlation/wording.ts'];
const SKIP_DIRS = new Set(['node_modules', 'dist', 'coverage']);

const bannedPattern = new RegExp(
  `\\b(?:${BANNED_WORDS.map((word) => word.replace(/\s+/g, '\\s+')).join('|')})\\b`,
  'gi',
);

function findStringsFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return SKIP_DIRS.has(entry.name) ? [] : findStringsFiles(path);
    return entry.isFile() && entry.name === 'strings.ts' ? [path] : [];
  });
}

function loadAllowlist(file) {
  if (!existsSync(file)) return [];
  const parsed = JSON.parse(readFileSync(file, 'utf8'));
  if (!Array.isArray(parsed.entries)) throw new Error(`${file}: expected { "entries": [...] }`);
  return parsed.entries.map((entry) => {
    if (typeof entry.text !== 'string' || typeof entry.reason !== 'string') {
      throw new Error(`${file}: every entry needs "text" and "reason" strings`);
    }
    return entry.text.toLowerCase();
  });
}

/** Returns one finding per banned word occurrence that is not covered by the allowlist. */
export function lintCopy({ root, allowlistFile }) {
  const allowed = loadAllowlist(allowlistFile);
  const files = [
    ...findStringsFiles(join(root, 'src')),
    ...EXTRA_FILES.map((file) => join(root, file)).filter((file) => existsSync(file)),
  ];
  const findings = [];
  for (const file of files) {
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, index) => {
      for (const match of line.matchAll(bannedPattern)) {
        const lowerLine = line.toLowerCase();
        const isAllowed = allowed.some((text) => lowerLine.includes(text) && text.includes(match[0].toLowerCase()));
        if (!isAllowed) {
          findings.push({ file: relative(root, file), line: index + 1, column: (match.index ?? 0) + 1, word: match[0] });
        }
      }
    });
  }
  return { files: files.map((file) => relative(root, file)), findings };
}

function parseArgs(argv) {
  const args = { root: process.cwd(), allowlistFile: join(dirname(fileURLToPath(import.meta.url)), 'lint-copy.allowlist.json') };
  for (let i = 0; i < argv.length; i += 2) {
    const value = argv[i + 1];
    if (value === undefined) throw new Error(`Missing value for ${argv[i]}`);
    if (argv[i] === '--root') args.root = resolve(value);
    else if (argv[i] === '--allowlist') args.allowlistFile = resolve(value);
    else throw new Error(`Unknown option ${argv[i]}`);
  }
  return args;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { files, findings } = lintCopy(parseArgs(process.argv.slice(2)));
  for (const { file, line, column, word } of findings) {
    process.stderr.write(`${file}:${line}:${column} banned copy word "${word}" (UX §9 rule 1)\n`);
  }
  if (findings.length > 0) {
    process.stderr.write(`lint:copy failed: ${findings.length} banned word(s) in ${files.length} file(s) scanned.\n`);
    process.exit(1);
  }
  process.stdout.write(`lint:copy passed: ${files.length} file(s) scanned.\n`);
}
