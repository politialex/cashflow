import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/**', 'ui-lab/assets/**', 'public/simulation-month-picker.js', 'public/cashflow.js'] },
  js.configs.recommended,
  { files: ['public/**/*.js', 'src/**/*.js'], languageOptions: { globals: globals.browser } },
  { files: ['*.js', 'scripts/*.js', 'test/*.js'], languageOptions: { globals: globals.node } },
];
