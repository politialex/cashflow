const themes = ['dark', 'light', 'contrast'];
const colors = [
  'canvas', 'surface', 'surface-elevated', 'surface-selected', 'text', 'text-secondary',
  'interactive', 'interactive-hover', 'accent-ink', 'focus', 'border', 'border-strong',
  'connection', 'positive', 'negative', 'warning', 'attention', 'bank', 'income',
  'expense', 'deposit', 'canvas-dot',
];
const sizes = ['space-2', 'space-4', 'radius-xs', 'radius-sm', 'radius-md', 'radius-lg', 'font-sm', 'font-md'];

function requireKeys(object, keys, path) {
  if (!object || typeof object !== 'object' || Array.isArray(object)
    || Object.keys(object).length !== keys.length || !keys.every((key) => Object.hasOwn(object, key))) {
    throw new TypeError(path + ' must contain exactly: ' + keys.join(', '));
  }
}

function luminance(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map((channel) => {
    const value = Number.parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function validateDesignTokens(data) {
  requireKeys(data, ['version', 'themes', 'sizes'], 'design-tokens.json');
  if (data.version !== 1) throw new TypeError('Design token version must be 1.');
  requireKeys(data.themes, themes, 'themes');
  requireKeys(data.sizes, sizes, 'sizes');
  for (const key of sizes) {
    const value = data.sizes[key];
    const minimum = key.startsWith('font-') ? 8 : 0;
    if (!Number.isInteger(value) || value < minimum || value > 48) {
      throw new TypeError(`sizes.${key} must be an integer from ${minimum} to 48.`);
    }
  }

  for (const name of themes) {
    const theme = data.themes[name];
    requireKeys(theme, colors, 'themes.' + name);
    for (const key of colors) {
      if (typeof theme[key] !== 'string' || !/^#[0-9a-f]{6}$/i.test(theme[key])) {
        throw new TypeError(`themes.${name}.${key} must be a six-digit HEX color.`);
      }
    }
    const check = (foreground, background, minimum) => {
      const a = luminance(theme[foreground]);
      const b = luminance(theme[background]);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (ratio < minimum) {
        throw new RangeError(`${name}: ${foreground} / ${background} is ${ratio.toFixed(2)}:1 (minimum ${minimum}:1).`);
      }
    };
    for (const background of ['canvas', 'surface', 'surface-elevated']) {
      for (const role of ['text', 'text-secondary', 'positive', 'negative', 'warning']) check(role, background, 4.5);
      for (const role of ['focus', 'connection']) check(role, background, 3);
    }
    for (const background of ['interactive', 'interactive-hover']) check('accent-ink', background, 4.5);
  }
  return data;
}

export async function loadDesignTokens() {
  const response = await fetch(new URL('../design-tokens.json', import.meta.url), { cache: 'no-cache' });
  if (!response.ok) throw new Error('Design tokens HTTP ' + response.status);
  return validateDesignTokens(await response.json());
}

export function applyDesignTokens(data, target) {
  const board = target === 'board';
  const themeAttribute = board ? 'data-theme' : 'data-cf-theme';
  const prefix = board ? 'design-' : 'cf-';
  const declarations = (entries) => Object.entries(entries).map(([key, value]) => `--${prefix}${key}: ${value};`).join(' ');
  const rules = themes.map((name) => `:root[${themeAttribute}="${name}"] { ${declarations(data.themes[name])} }`);
  const pixelSizes = Object.fromEntries(sizes.map((key) => [key, data.sizes[key] + 'px']));
  rules.push(`:root { ${declarations(pixelSizes)} }`);
  const sheet = document.createElement('style');
  sheet.textContent = rules.join('\n');
  document.head.append(sheet);
}
