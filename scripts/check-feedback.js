import assert from 'node:assert/strict';

export async function checkFeedback(browser, url) {
  for (const width of [1024, 375]) {
    const page = await browser.newPage({ viewport: { width, height: 740 } });
    const context = page.context();
    try {
      await context.addInitScript((deny) => {
        Object.defineProperty(navigator, 'clipboard', { value: {
          async writeText(text) {
            if (deny) throw new Error('denied');
            globalThis.copied = text;
          },
        } });
      }, width === 375);
      await page.goto(url);
      const link = page.locator('.feedback-link:visible');
      const popup = page.waitForEvent('popup', { timeout: 5000 });
      if (width === 375) await link.click();
      else await link.press('Enter');
      const form = await popup;
      form.setDefaultTimeout(4000);
      await form.locator('select').waitFor();
      assert.equal(await form.evaluate(() => Boolean(globalThis.__cashflowStore)), false);
      const requests = [];
      form.on('request', request => requests.push(request.url()));
      await form.locator('select').selectOption('Idea');
      await form.locator('input').fill('Test sintetico');
      await form.locator('textarea').fill('   ');
      await form.locator('button').press('Enter');
      assert.match(await form.getByRole('status').innerText(), /Scrivi/);
      await form.locator('textarea').fill('Esempio');
      await form.locator('button').press('Enter');
      const expected = '[Cashflow · Idea] Test sintetico\n\nEsempio';
      assert.equal(await form.locator('[readonly]').inputValue(), expected);
      assert.equal(await form.evaluate(() => globalThis.copied), undefined);
      await form.getByText('Conferma e copia').press('Enter');
      await form.getByRole('status').filter({ hasText: /copiata|manualmente/ }).waitFor();
      assert.equal(await form.evaluate(() => globalThis.copied), width === 375 ? undefined : expected);
      assert.equal(await form.locator('[name=message]').inputValue(), 'Esempio');
      await form.locator('input').fill('Modifica');
      assert.equal(await form.locator('[readonly]').count(), 0);
      assert.equal(await form.evaluate(() => globalThis.document.body.scrollWidth <= globalThis.innerWidth), true);
      assert.deepEqual(requests, []);
    } finally {
      await context.close();
    }
  }
}
