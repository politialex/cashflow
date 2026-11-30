import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { validateDesignTokens } from '../public/design-tokens.js';

const source = new URL('../design-tokens.json', import.meta.url);
const data = validateDesignTokens(JSON.parse(await readFile(source, 'utf8')));

function hexToRgb(hex) {
  return hex.slice(1).match(/../g).map((channel) => Number.parseInt(channel, 16));
}

function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(foreground, background) {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function nodePairs(theme) {
  const fill = theme['surface-elevated'];
  const pairs = [
    ['Testo su nodo', theme.text, fill, 4.5],
    ['Testo secondario su nodo', theme['text-secondary'], fill, 4.5],
    ['Importo entrata su nodo', theme.income, fill, 4.5],
    ['Importo spesa su nodo', theme.expense, fill, 4.5],
    ['Barra conti su nodo', theme.bank, fill, 3],
    ['Barra investimento su nodo', theme.attention, fill, 3],
    ['Barra entrata su nodo', theme.income, fill, 3],
    ['Barra spesa su nodo', theme.expense, fill, 3],
  ];
  for (const background of ['canvas', 'surface', 'surface-elevated']) {
    pairs.push([`Bordo marcato su ${background}`, theme['border-strong'], theme[background], 3]);
  }
  return pairs;
}

const failures = [];
const rows = [];
for (const [name, theme] of Object.entries(data.themes)) {
  for (const [label, foreground, background, minimum] of nodePairs(theme)) {
    const ratio = contrastRatio(foreground, background);
    const passed = ratio + 1e-9 >= minimum;
    if (!passed) failures.push(`${name}: ${label} is ${ratio.toFixed(2)}:1 (minimum ${minimum}:1).`);
    rows.push({ name, label, foreground, background, ratio, minimum, passed });
  }
}

if (failures.length) {
  throw new RangeError(failures.join('\n'));
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  console.log('Coppia | Tema | Primo piano | Sfondo | Rapporto | Minimo | Esito');
  console.log('---|---|---|---|---:|---:|---');
  for (const row of rows) {
    console.log([
      row.label,
      row.name,
      row.foreground,
      row.background,
      `${row.ratio.toFixed(2)}:1`,
      `${row.minimum}:1`,
      row.passed ? 'OK' : 'FAIL',
    ].join(' | '));
  }
}

console.log('Design tokens: schema, contrast and node-fill checks passed.');
