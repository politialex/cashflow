import './check-design-tokens.js';
import { copyFile, mkdir, rm } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const output = new URL('dist/', root);
await rm(output, { recursive: true, force: true });
await mkdir(new URL('public/', output), { recursive: true });
for (const file of ['.nojekyll', 'index.html', 'design-tokens.json', 'public/design-tokens.js', 'public/styles.css', 'public/app.js', 'public/board-model.js', 'public/flow-calendar.js', 'public/board-storage.js', 'public/board-session.js', 'public/anchored-popover.js', 'public/sim-panel.js', 'public/board-motion.js', 'public/simulation-month-picker.js',
  'public/noto-sans-latin.woff2', 'public/noto-sans-OFL.txt',
  'public/noto-sans-mono-latin.woff2', 'public/noto-sans-mono-OFL.txt',
]) {
  await copyFile(new URL(file, root), new URL(file, output));
}
