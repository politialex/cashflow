import { readFile } from 'node:fs/promises';
import { validateDesignTokens } from '../public/design-tokens.js';

const source = new URL('../design-tokens.json', import.meta.url);
validateDesignTokens(JSON.parse(await readFile(source, 'utf8')));
console.log('Design tokens: schema and contrast checks passed.');
