// AC1: after `vite build`, dist/ must contain index.html, manifest.webmanifest, sw.js and hashed JS/CSS assets.
// Run at the end of `npm run build`; exits 1 with a list of what is missing.
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const problems = [];

for (const file of ['index.html', 'manifest.webmanifest', 'sw.js']) {
  if (!existsSync(join(dist, file))) problems.push(`missing dist/${file}`);
}
const assets = existsSync(join(dist, 'assets')) ? readdirSync(join(dist, 'assets')) : [];
const hashed = (extension) => assets.some((name) => new RegExp(`^[\\w.-]+-[\\w-]{8,}\\.${extension}$`).test(name));
if (!hashed('js')) problems.push('no hashed JS asset in dist/assets');
if (!hashed('css')) problems.push('no hashed CSS asset in dist/assets');

if (problems.length > 0) {
  process.stderr.write(`check-dist failed:\n${problems.map((problem) => `  - ${problem}`).join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(`check-dist passed: index.html, manifest.webmanifest, sw.js, ${assets.length} hashed assets.\n`);
