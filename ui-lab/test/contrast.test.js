import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(
  new URL("../src/ui/tokens.css", import.meta.url),
  "utf8",
);
function luminance(hex) {
  const rgb = hex.length === 3 ? [...hex].map((v) => v + v) : hex.match(/../g);
  const linear = rgb
    .map((v) => parseInt(v, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}
for (const [, theme, block] of css.matchAll(
  /:root\[data-cf-theme="(.*?)"\]\s*\{([^}]+)\}/g,
)) {
  test("Contrasti " + theme, () => {
    const tokens = Object.fromEntries(
      [...block.matchAll(/--cf-([\w-]+):\s*#([\da-f]+);/g)].map(
        ([, name, hex]) => [name, luminance(hex)],
      ),
    );
    function check(a, b, min) {
      const x = tokens[a],
        y = tokens[b];
      assert.ok(
        (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) >= min,
        theme + " " + a + " / " + b,
      );
    }
    for (const bg of ["surface", "surface-elevated", "canvas"]) {
      for (const role of [
        "text",
        "text-secondary",
        "positive",
        "negative",
        "warning",
        "deposit",
        "attention",
      ])
        check(role, bg, 4.5);
      for (const role of ["focus", "connection", "border-strong", "interactive"])
        check(role, bg, 3);
    }
    for (const bg of ["interactive", "interactive-hover"])
      check("accent-ink", bg, 4.5);
  });
}
