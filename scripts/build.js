import './check-design-tokens.js';
import { build } from 'esbuild';
import { copyFile, mkdir, rm } from 'node:fs/promises';

const stripQuery = {
  name: 'strip-query',
  setup(builder) {
    builder.onResolve({ filter: /\?/ }, (args) => {
      const path = args.path.slice(0, args.path.indexOf('?'));
      return builder.resolve(path, { resolveDir: args.resolveDir, kind: args.kind });
    });
  },
};

await build({
  entryPoints: ['src/main.jsx'],
  bundle: true,
  format: 'esm',
  outfile: 'public/cashflow.js',
  minify: true,
  legalComments: 'eof',
  jsx: 'automatic',
  plugins: [stripQuery],
});

const root = new URL('../', import.meta.url);
const output = new URL('dist/', root);
await rm(output, { recursive: true, force: true });
await mkdir(new URL('public/', output), { recursive: true });
for (const file of ['.nojekyll', 'index.html', 'design-tokens.json', 'public/design-tokens.js', 'public/styles.css', 'public/cashflow.js', 'public/board-model.js', 'public/flow-calendar.js', 'public/board-storage.js', 'public/board-session.js', 'public/anchored-popover.js', 'public/sim-panel.js', 'public/board-motion.js', 'public/simulation-month-picker.js',
  'public/noto-sans-latin.woff2', 'public/noto-sans-OFL.txt',
  'public/noto-sans-mono-latin.woff2', 'public/noto-sans-mono-OFL.txt',
]) {
  await copyFile(new URL(file, root), new URL(file, output));
}
