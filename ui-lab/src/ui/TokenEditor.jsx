import { useEffect, useState } from "react";
import tokenCss from "./tokens.css?raw";

const storageKey = "cashflow.ui-lab.tokens.v1";
const themes = ["dark", "light", "contrast"];
const colors = {
  canvas: "Canvas",
  surface: "Superficie",
  "surface-elevated": "Superficie rialzata",
  "surface-selected": "Superficie selezionata",
  text: "Testo",
  "text-secondary": "Testo secondario",
  interactive: "Azione primaria",
  "interactive-hover": "Azione al passaggio",
  "accent-ink": "Testo sull’azione",
  focus: "Focus",
  border: "Bordo",
  "border-strong": "Bordo marcato",
  connection: "Collegamento",
  positive: "Positivo",
  negative: "Negativo",
  warning: "Avviso",
  attention: "Attenzione",
  bank: "Conto",
  income: "Entrata",
  expense: "Spesa",
  deposit: "Deposito",
  "canvas-dot": "Griglia",
};
const sizes = {
  "space-2": "Spazio XS",
  "space-4": "Spazio M",
  "radius-xs": "Raggio XS",
  "radius-sm": "Raggio S",
  "radius-md": "Raggio M",
  "radius-lg": "Raggio L",
  "font-sm": "Testo piccolo",
  "font-md": "Testo medio",
};

function declarations(css) {
  return Object.fromEntries([...css.matchAll(/--cf-([\w-]+):\s*([^;]+);/g)]
    .map(([, key, value]) => [key, value.trim()]));
}

const defaults = Object.fromEntries([...tokenCss.matchAll(/:root\[data-cf-theme="(.*?)"\] \{([^}]+)\}/g)]
  .map(([, theme, css]) => [theme, declarations(css)]));
const defaultSizes = declarations(tokenCss.match(/:root \{([^}]+)\}/)[1]);

function readSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    const values = Object.fromEntries(themes.map((theme) => [
      theme,
      Object.fromEntries(Object.entries(saved?.[theme] ?? {}).filter(([key, value]) =>
        Object.hasOwn(colors, key) && /^#[\da-f]{6}$/i.test(value))),
    ]));
    values.sizes = Object.fromEntries(Object.entries(saved?.sizes ?? {}).filter(([key, value]) =>
      Object.hasOwn(sizes, key) && Number.isInteger(value) && value >= 0 && value <= 48 &&
      (!key.startsWith("font-") || value >= 8)));
    return values;
  } catch {
    return {};
  }
}

function asPickerColor(value) {
  if (/^#[\da-f]{3}$/i.test(value)) {
    return "#" + [...value.slice(1)].map((digit) => digit.repeat(2)).join("");
  }
  return value;
}

export default function TokenEditor({ mode }) {
  const [values, setValues] = useState(readSaved);
  const [saveFailed, setSaveFailed] = useState(false);
  const [published, setPublished] = useState(null);
  useEffect(() => {
    let active = true;
    const url = new URL("../public/design-tokens.js", document.baseURI);
    import(/* @vite-ignore */ url.href)
      .then(async ({ applyDesignTokens, loadDesignTokens }) => {
        const data = await loadDesignTokens();
        if (active) {
          applyDesignTokens(data, "lab");
          setPublished(data);
        }
      })
      .catch(() => { /* Standalone catalog uses its bundled defaults. */ });
    return () => { active = false; };
  }, []);
  const current = values[mode] ?? {};
  const numeric = values.sizes ?? {};
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(values));
    } catch {
      setSaveFailed(true);
    }
  }, [values]);
  const colorValue = (key, theme = mode) => {
    const value = published?.themes[theme][key] ?? defaults[theme][key];
    const overrides = values[theme] ?? {};
    const reference = value.match(/^var\(--cf-([\w-]+)\)$/)?.[1];
    return asPickerColor(overrides[key] ?? (reference ? overrides[reference] ?? defaults[theme][reference] : value));
  };
  const sizeValue = (key) => numeric[key] ?? published?.sizes[key] ?? parseInt(defaultSizes[key], 10);
  const update = (group, key, value) => setValues((previous) => ({
    ...previous,
    [group]: { ...previous[group], [key]: value },
  }));

  function download() {
    const file = new Blob([JSON.stringify({
      version: 1,
      themes: Object.fromEntries(themes.map((theme) => [
        theme, Object.fromEntries(Object.keys(colors).map((key) => [key, colorValue(key, theme)])),
      ])),
      sizes: Object.fromEntries(Object.keys(sizes).map((key) => [key, sizeValue(key)])),
    }, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "cashflow-ui-tokens.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function ratio(foreground, background) {
    const luminance = (hex) => {
      const channels = hex.slice(1).match(/../g).map((channel) => parseInt(channel, 16) / 255)
        .map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    };
    const a = luminance(colorValue(foreground));
    const b = luminance(colorValue(background));
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }

  const rules = Object.entries(current).map(([key, value]) => `--cf-${key}: ${value};`);
  for (const [key, value] of Object.entries(numeric)) rules.push(`--cf-${key}: ${value}px;`);
  const contrasts = [
    ["Testo e superficie", ratio("text", "surface"), 4.5],
    ["Testo e azione", ratio("accent-ink", "interactive"), 4.5],
    ["Focus e superficie", ratio("focus", "surface"), 3],
  ];

  return (
    <details className="cf-token-editor">
      <style>{`:root[data-cf-theme="${mode}"] { ${rules.join(" ")} }`}</style>
      <summary>Modifica colori e valori</summary>
      <p>Il selettore Tema sceglie la palette da modificare. Spazi, raggi e font sono condivisi.</p>
      <p>Le modifiche restano in questo browser. Scarica il JSON per condividerle.</p>
      {saveFailed && <p role="status">Salvataggio locale non disponibile. Scarica il JSON per conservare le modifiche.</p>}
      <fieldset>
        <legend>Colori del tema</legend>
        <div className="cf-token-grid">
          {Object.entries(colors).map(([key, label]) => (
            <label key={key}>
              <span>{label}</span>
              <input type="color" aria-label={`${label} (selettore colore)`} value={colorValue(key)}
                onChange={(event) => update(mode, key, event.currentTarget.value)} />
              <input type="text" className="cf-token-hex" aria-label={`${label} (HEX)`}
                key={`${mode}-${colorValue(key)}`} defaultValue={colorValue(key)} maxLength={7}
                pattern="#?[0-9a-fA-F]{6}" spellCheck={false}
                onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
                onBlur={(event) => {
                  const input = event.currentTarget;
                  const hex = input.value.trim();
                  if (/^#?[\da-f]{6}$/i.test(hex)) update(mode, key, "#" + hex.replace("#", "").toLowerCase());
                  else input.value = colorValue(key);
                }} />
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Valori condivisi in pixel</legend>
        <div className="cf-token-grid">
          {Object.entries(sizes).map(([key, label]) => (
            <label key={key}>
              <span>{label}</span>
              <input type="number" min={key.startsWith("font-") ? 8 : 0} max="48"
                defaultValue={sizeValue(key)} key={key + sizeValue(key)}
                onBlur={(event) => {
                  const value = event.currentTarget.valueAsNumber;
                  if (event.currentTarget.validity.valid && Number.isInteger(value)) update("sizes", key, value);
                  else event.currentTarget.value = String(sizeValue(key));
                }} />
            </label>
          ))}
        </div>
      </fieldset>
      <ul>
        {contrasts.map(([label, value, minimum]) => (
          <li key={label}>{label} {value.toFixed(2)}:1 · {value >= minimum ? "OK" : `minimo ${minimum}:1`}</li>
        ))}
      </ul>
      <div className="cf-token-actions">
        <button type="button" onClick={download}>Scarica JSON</button>
        <button type="button" onClick={() => setValues((previous) => ({ ...previous, [mode]: {} }))}>Ripristina tema</button>
        <button type="button" onClick={() => setValues((previous) => ({ ...previous, sizes: {} }))}>Ripristina valori</button>
      </div>
    </details>
  );
}
