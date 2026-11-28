import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";

for (const width of [390, 1440]) {
  test(
    "Catalogo e accessibilità a " + width + " px",
    async ({ page, baseURL }) => {
      const errors = [],
        external = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("request", (req) => {
        if (!req.url().startsWith(new URL(baseURL).origin))
          external.push(req.url());
      });
      await page.setViewportSize({ width, height: 900 });
      await page.goto("./");
      await expect(
        page.getByRole("heading", { name: "Component Playground" }),
      ).toBeVisible();
      for (const [label, theme] of [
        ["Chiaro", "light"],
        ["Alto contrasto", "contrast"],
        ["Scuro", "dark"],
      ]) {
        await page.getByRole("combobox", { name: "Tema" }).click();
        await page.getByRole("option", { name: label }).click();
        await expect(page.locator("html")).toHaveAttribute(
          "data-cf-theme",
          theme,
        );
        await page.evaluate(() => document.fonts.ready);
        const audit = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(
          audit.violations.map((v) => [
            v.id,
            v.nodes.map((n) => [n.target, n.failureSummary]),
          ]),
        ).toEqual([]);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
      }
      const card = page.getByRole("button", { name: /Stipendio/ });
      await card.focus();
      await page.keyboard.press("Space");
      await expect(card).toHaveAttribute("aria-pressed", "true");
      const values = await page.locator(".cf-money").allTextContents();
      await page.getByLabel("Nascondi importi").check();
      for (const value of values)
        expect(await page.locator("body").innerHTML()).not.toContain(value);
      await expect(page.getByLabel("Importo in EUR")).toHaveCount(0);
      await expect(
        page.getByRole("img", { name: "Importo nascosto" }),
      ).toHaveCount(values.length);
      await page.getByLabel("Riduci movimento").check();
      await expect(page.locator("html")).toHaveAttribute(
        "data-reduced-motion",
        "true",
      );
      await page.getByLabel("Riduci movimento").uncheck();
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(page.locator("html")).toHaveAttribute(
        "data-reduced-motion",
        "true",
      );
      const check = page.getByRole("checkbox", { name: "Conferma scenario" });
      await check.focus();
      await page.keyboard.press("Space");
      await expect(check).toBeChecked();
      const dialog = page.getByRole("button", { name: "Apri dialogo" });
      await page.keyboard.press("Tab");
      await dialog.focus();
      await expect(page.getByRole("tooltip")).toContainText(
        "Mostra la conferma",
      );
      await page.keyboard.press("Escape");
      await expect(page.getByRole("tooltip")).toHaveCount(0);
      await page.keyboard.press("Enter");
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(dialog).toBeFocused();
      const editor = page.getByRole("button", { name: "Editor contestuale" });
      await editor.focus();
      await page.keyboard.press("Enter");
      await expect(page.getByLabel("Etichetta")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(editor).toBeFocused();
      expect(external).toEqual([]);
      expect(errors).toEqual([]);
    },
  );
}

test("Stato scenario e importi aggiornati", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("combobox", { name: "Stato salvataggio" }).click();
  await page.getByRole("option", { name: "In corso" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "In corso" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "+ 100 €" }).click();
  await expect(page.locator(".cf-money").first()).toContainText("1.300,00");
  await page.getByLabel("Nascondi importi").check();
  await page.getByRole("button", { name: "Incrementa", exact: true }).click();
  await expect(page.locator("body")).not.toContainText("1.400,00");
  await page.getByLabel("Nascondi importi").uncheck();
  await expect(page.locator(".cf-money").first()).toContainText("1.400,00");
});
