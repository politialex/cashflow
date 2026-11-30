import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { validateDesignTokens } from '../public/design-tokens.js';

const source = new URL('../design-tokens.json', import.meta.url);
const data = validateDesignTokens(JSON.parse(await readFile(source, 'utf8')));

function hexToRgb(hex) {
  return hex.slice(1).match(/../g).map((channel) => Number.parseInt(channel, 16));
}

function rgbToHex(channels) {
  return '#' + channels.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('');
}

function mixSrgb(left, right, leftPercent) {
  const a = hexToRgb(left);
  const b = hexToRgb(right);
  return rgbToHex(a.map((channel, index) => channel * leftPercent + b[index] * (1 - leftPercent)));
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

const accountInk = {
  bank: 'bank',
  deposit: 'deposit',
  investment: 'attention',
  savings: 'warning',
  cash: 'warning',
};

function nodePairs(theme) {
  const pairs = [];
  const sourceFill = mixSrgb(theme.surface, theme.income, 0.88);
  const expenseFill = mixSrgb(theme.surface, theme.expense, 0.88);
  pairs.push(['Testo su entrata', theme.text, sourceFill, 4.5]);
  pairs.push(['Testo secondario su entrata', theme['text-secondary'], sourceFill, 4.5]);
  pairs.push(['Etichetta entrata', theme.income, sourceFill, 4.5]);
  pairs.push(['Testo su spesa', theme.text, expenseFill, 4.5]);
  pairs.push(['Testo secondario su spesa', theme['text-secondary'], expenseFill, 4.5]);
  pairs.push(['Etichetta spesa', theme.expense, expenseFill, 4.5]);
  for (const [type, token] of Object.entries(accountInk)) {
    const fill = mixSrgb(theme['surface-elevated'], theme[token], 0.9);
    pairs.push([`Testo su ${type}`, theme.text, fill, 4.5]);
    pairs.push([`Testo secondario su ${type}`, theme['text-secondary'], fill, 4.5]);
    pairs.push([`Tasso/accento su ${type}`, theme[token], fill, 4.5]);
    pairs.push([`Bordo tipo su ${type}`, theme[token], fill, 3]);
    pairs.push([`Saldo positivo su ${type}`, theme.positive, fill, 4.5]);
    pairs.push([`Saldo negativo su ${type}`, theme.negative, fill, 4.5]);
  }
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
