// Writes src/ui/icons/*.svg from Hugeicons' free set (MIT). Run `node scripts/gen-icons.mjs` after changing this list.
// Icons are files, not components, so no icon code runs in the browser (ADR-0015). Icon.tsx paints them as a mask.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as hugeicons from '@hugeicons/core-free-icons';

const ICONS = {
  home: 'Home03Icon',
  journal: 'LeftToRightListBulletIcon',
  plus: 'PlusSignIcon',
  progress: 'ChartLineData01Icon',
  more: 'MoreHorizontalIcon',
  'chevron-right': 'ArrowRight01Icon',
  'chevron-down': 'ArrowDown01Icon',
  'chevron-up': 'ArrowUp01Icon',
  close: 'Cancel01Icon',
  calendar: 'Calendar03Icon',
  info: 'InformationCircleIcon',
  care: 'FavouriteIcon',
  back: 'ArrowLeft01Icon',
  sun: 'Sun03Icon',
  moon: 'Moon02Icon',
  user: 'User03Icon',
  meal: 'Restaurant01Icon',
  fluid: 'DropletIcon',
  symptom: 'Pulse01Icon',
  search: 'Search01Icon',
  team: 'UserGroupIcon',
  data: 'DatabaseIcon',
  settings: 'PreferenceHorizontalIcon',
  book: 'BookOpen01Icon',
};
const STROKE_WIDTH = '2';

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'ui', 'icons');
/** Two decimals are finer than any screen shows at these sizes, and make the files much smaller. */
const round = (text) => text.replace(/\d+\.\d{3,}/g, (number) => String(Number(Number(number).toFixed(2))));
const kebab = (name) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

for (const [file, name] of Object.entries(ICONS)) {
  const nodes = hugeicons[name];
  if (!nodes) throw new Error(`Hugeicons has no ${name}`);
  const body = nodes
    .map(([tag, { key: _key, ...attributes }]) => {
      const text = Object.entries(attributes)
        .map(([attribute, value]) => [kebab(attribute), attribute === 'strokeWidth' ? STROKE_WIDTH : value])
        .map(([attribute, value]) => `${attribute}="${round(String(value)).replace('currentColor', '#000')}"`)
        .join(' ');
      return `<${tag} ${text}/>`;
    })
    .join('');
  writeFileSync(
    join(outDir, `${file}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none">${body}</svg>\n`,
  );
}
process.stdout.write(`gen-icons: ${Object.keys(ICONS).length} icons\n`);
