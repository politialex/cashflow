import assert from 'node:assert/strict';

export async function checkFeedbackEntry(browser, url) {
  for (const width of [1024, 375]) {
    const page = await browser.newPage({ viewport: { width, height: 740 } });
    page.setDefaultTimeout(5000);
    const context = page.context();
    try {
      const posted = [];
      const endpoint = 'https://cashflow-feedback.politialex.workers.dev/feedback';
      await context.route(endpoint, async route => {
        const headers = {
          'Access-Control-Allow-Origin': new URL(url).origin,
          'Access-Control-Allow-Headers': 'Content-Type, Idempotency-Key',
          'Access-Control-Allow-Methods': 'POST',
        };
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        posted.push({ data: route.request().postDataJSON(), key: route.request().headers()['idempotency-key'] });
        const ok = posted.length > 1;
        return route.fulfill({ status: ok || width === 1024 ? 201 : 503, headers, json: { confirmed: ok } });
      });
      await page.clock.install();
      await page.goto(url);
      await page.locator('#root:not([inert]) .feedback-link:visible, #desktop-required .feedback-link:visible').waitFor();
      const link = page.getByRole('button', { name: 'Invia feedback', exact: true });
      assert.equal(await link.count(), 1);
      assert.equal(await link.getAttribute('title'), 'Invia feedback');
      const box = await link.boundingBox();
      assert.ok(box.y < 40 && box.x + box.width <= width && box.x > width - 90);
      assert.ok(await link.locator('.cf-icon-message-circle').isVisible());
      assert.equal(await page.locator('meta[name=feedback-endpoint]').getAttribute('content'), endpoint);
      if (width === 1024) await checkScenarioPlus(page, width);
      const originalURL = page.url();
      const pageCount = context.pages().length;
      const activeScenario = width === 1024 ? await page.locator('#scenario-tabs [aria-selected=true]').getAttribute('id') : null;
      const feedback = page.getByRole('dialog', { name: 'Feedback', exact: true });
      const open = async () => {
        if (width === 375) await link.click();
        else await link.press('Enter');
        await feedback.getByRole('heading', { name: 'Feedback' }).waitFor();
      };
      await open();
      assert.equal(page.url(), originalURL);
      assert.equal(context.pages().length, pageCount);
      const popup = await feedback.boundingBox();
      assert.ok(popup.width <= 340 && popup.x >= 0 && popup.x + popup.width <= width + 1);
      await feedback.locator('select').selectOption('Idea');
      await feedback.locator('input').fill('Test sintetico');
      await feedback.locator('textarea').fill('Esempio');
      await page.keyboard.press('Escape');
      await feedback.waitFor({ state: 'hidden' });
      assert.ok(await link.evaluate(button => button === button.ownerDocument.activeElement));
      await open();
      assert.equal(await feedback.locator('textarea').inputValue(), 'Esempio');
      const toast = page.locator('.feedback-toast:visible').getByText('Feedback inviato', { exact: true });
      const send = feedback.getByRole('button', { name: 'Invia feedback', exact: true });
      await send.click();
      await feedback.getByRole('status').filter({ hasText: /non confermato/ }).waitFor();
      assert.ok(await feedback.isVisible());
      assert.equal(await toast.count(), 0);
      assert.equal(await feedback.locator('input').inputValue(), 'Test sintetico');
      assert.equal(await feedback.locator('textarea').inputValue(), 'Esempio');
      await send.click();
      await feedback.waitFor({ state: 'hidden' });
      await toast.waitFor();
      assert.ok(await link.evaluate(button => button === button.ownerDocument.activeElement));
      assert.equal(posted.length, 2);
      assert.ok(posted[0].key);
      for (const entry of posted) {
        assert.deepEqual(entry.data, { kind: 'Idea', title: 'Test sintetico', message: 'Esempio' });
        assert.equal(entry.key, posted[0].key);
      }
      await open();
      assert.equal(await feedback.locator('select').inputValue(), 'Bug');
      assert.equal(await feedback.locator('input').inputValue(), '');
      assert.equal(await feedback.locator('textarea').inputValue(), '');
      await feedback.locator('select').selectOption('Idea');
      await feedback.locator('input').fill('Test sintetico');
      await feedback.locator('textarea').fill('Esempio');
      await send.click();
      await feedback.waitFor({ state: 'hidden' });
      await toast.waitFor();
      assert.equal(posted.length, 3);
      assert.notEqual(posted.at(-1).key, posted[0].key);
      await page.clock.fastForward(5000);
      await toast.waitFor({ state: 'hidden' });
      if (activeScenario) assert.equal(await page.locator('#scenario-tabs [aria-selected=true]').getAttribute('id'), activeScenario);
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
