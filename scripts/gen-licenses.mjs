// Writes dist/licenses.json: name, version and licence of every production (runtime) dependency bundled in the app.
// Runs after `vite build` (see the `build` script); `/more/about` lists it.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as checker from 'license-checker-rseidelsohn';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
/** Code copied into src/ rather than installed, so the checker can't find it (ADR-0015). */
const COPIED = [{ name: 'shadcn/ui (copied styles)', version: '4.24.1', license: 'MIT' }];
const outFile = join(root, 'dist', 'licenses.json');

checker.init({ start: root, production: true, excludePrivatePackages: true }, (error, packages) => {
  if (error) {
    process.stderr.write(`gen-licenses: ${error.message}\n`);
    process.exit(1);
  }
  const list = Object.entries(packages)
    .map(([id, info]) => {
      const at = id.lastIndexOf('@');
      return {
        name: id.slice(0, at),
        version: id.slice(at + 1),
        license: Array.isArray(info.licenses) ? info.licenses.join(' OR ') : (info.licenses ?? 'UNKNOWN'),
      };
    })
    .concat(COPIED)
    .sort((a, b) => a.name.localeCompare(b.name));
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, `${JSON.stringify(list, null, 2)}\n`);
  process.stdout.write(`gen-licenses: ${list.length} packages → dist/licenses.json\n`);
});
