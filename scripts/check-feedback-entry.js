import assert from 'node:assert/strict';

export async function checkFeedbackEntry(browser, url) {
  for (const width of [1024, 375]) {
    const page = await browser.newPage({ viewport: { width, height: 740 } });
    page.setDefaultTimeout(5000);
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
      const originalURL = page.url();
      const pageCount = context.pages().length;
      const activeScenario = width === 1024 ? await page.locator('#scenario-tabs [aria-selected=true]').getAttribute('id') : null;
      const requests = [];
      page.on('request', request => requests.push(request.url()));
      const feedback = page.getByRole('dialog', { name: 'Feedback', exact: true });
      const open = async () => {
        if (width === 375) await link.click();
        else await link.press('Enter');
        await feedback.getByRole('heading', { name: 'Feedback' }).waitFor();
      };
      await open();
      assert.equal(page.url(), originalURL);
      assert.equal(context.pages().length, pageCount);
      assert.ok(await page.locator('#board-header').count());
      const popup = await feedback.boundingBox();
      assert.ok(popup.width <= 340 && popup.x >= 0 && popup.x + popup.width <= width + 1);
      assert.match(await feedback.innerText(), /Per ora puoi copiare/);
      await feedback.locator('select').selectOption('Idea');
      await feedback.locator('input').fill('Test sintetico');
      await feedback.locator('textarea').fill('   ');
      await feedback.getByText('Controlla bozza').press('Enter');
      await feedback.getByRole('status').filter({ hasText: /Scrivi/ }).waitFor();
      await feedback.locator('textarea').fill('Esempio');
      await feedback.getByText('Controlla bozza').press('Enter');
      const expected = '[Cashflow · Idea] Test sintetico\n\nEsempio';
      assert.equal(await feedback.locator('[readonly]').inputValue(), expected);
      assert.equal(await page.evaluate(() => globalThis.copied), undefined);
      await feedback.getByText('Conferma e copia').press('Enter');
      await feedback.getByRole('status').filter({ hasText: /copiata|manualmente/ }).waitFor();
      assert.equal(await page.evaluate(() => globalThis.copied), width === 375 ? undefined : expected);
      await page.keyboard.press('Escape');
      await feedback.waitFor({ state: 'hidden' });
      assert.ok(await link.evaluate(button => button === button.ownerDocument.activeElement));
      await open();
      assert.equal(await feedback.locator('[name=message]').inputValue(), 'Esempio');
      await feedback.locator('input').fill('Modifica');
      assert.equal(await feedback.locator('[readonly]').count(), 0);
      assert.equal(await page.evaluate(() => globalThis.document.body.scrollWidth <= globalThis.innerWidth), true);
      await feedback.getByRole('button', { name: 'Chiudi feedback' }).click();
      await feedback.waitFor({ state: 'hidden' });
      if (activeScenario) assert.equal(await page.locator('#scenario-tabs [aria-selected=true]').getAttribute('id'), activeScenario);
      assert.deepEqual(requests, []);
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
