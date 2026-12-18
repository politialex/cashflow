import assert from 'node:assert/strict';

export async function checkFeedbackEntry(browser, url) {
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
      await page.locator('#root:not([inert]) .feedback-link:visible, #desktop-required .feedback-link:visible').waitFor();
      const link = page.getByRole('button', { name: 'Invia feedback', exact: true });
      assert.equal(await link.count(), 1);
      assert.equal(await link.getAttribute('title'), 'Invia feedback');
      const box = await link.boundingBox();
      assert.ok(box.y < 40 && box.x + box.width <= width && box.x > width - 90);
      assert.ok(await link.locator('.cf-icon-message-circle').isVisible());
      assert.equal(await page.locator('meta[name=feedback-endpoint]').getAttribute('content'), '');
      if (width === 1024) await checkScenarioPlus(page, width);
      const popup = page.waitForEvent('popup', { timeout: 5000 });
      if (width === 375) await link.click();
      else await link.press('Enter');
      const form = await popup;
      form.setDefaultTimeout(4000);
      await form.locator('select').waitFor();
      assert.match(await form.locator('main').innerText(), /L’invio è disattivato/);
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
      await form.close();
      assert.ok(await link.evaluate(button => button === button.ownerDocument.activeElement));
    } finally {
      await context.close();
    }
  }
}

async function checkScenarioPlus(page, width) {
  const plus = page.getByRole('button', { name: 'Nuovo scenario', exact: true });
  const last = page.getByRole('tab', { name: 'Demo', exact: true });
  const bounds = await plus.boundingBox();
  const tab = await last.boundingBox();
  assert.ok(bounds.x >= tab.x + tab.width && bounds.x - (tab.x + tab.width) <= 16);
  assert.ok(bounds.x + bounds.width < width);
  await plus.press('Enter');
  await page.locator('#scenario-name:focus').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#scenario-create:focus').waitFor();
}
