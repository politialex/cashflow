import { fixture, success } from './feedback-fixture.js';
import { handle } from '../worker/index.js';
import assert from 'node:assert/strict';

export async function checkFeedback(browser, url) {
  await checkDelivery(browser, url);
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
      await form.close();
      assert.ok(await link.evaluate(button => button === button.ownerDocument.activeElement));
    } finally {
      await context.close();
    }
  }
}

async function checkDelivery(browser, url) {
  for (const fail of [false, true]) {
    const page = await browser.newPage({ viewport: { width: fail ? 375 : 1280, height: 800 } });
    const context = page.context();
    const env = { ...fixture(), ORIGIN: new URL(url).origin };
    const endpoint = 'https://feedback.example/feedback';
    let calls = 0;
    try {
      await context.addInitScript(target => {
        const observer = new globalThis.MutationObserver(() => {
          const meta = globalThis.document.querySelector('meta[name="feedback-endpoint"]');
          if (meta) {
            meta.content = target;
            observer.disconnect();
          }
        });
        observer.observe(globalThis.document, { childList: true, subtree: true });
      }, endpoint);
      await context.route(endpoint, async route => {
        const request = route.request();
        const headers = await request.allHeaders();
        assert.equal(headers.referer, undefined);
        const body = request.postData();
        if (body) assert.deepEqual(JSON.parse(body), { kind: 'Bug', title: 'Test', message: 'Sintetico' });
        const response = await handle(new Request(endpoint, {
          method: request.method(), headers: { ...headers, 'CF-Connecting-IP': '192.0.2.2' }, body,
        }), env, async () => {
          calls++;
          await new Promise(resolve => setTimeout(resolve, 100));
          return fail ? new Response(null, { status: 503 }) : success();
        });
        await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
      });
      await page.goto(url);
      await page.locator('#root:not([inert]) .feedback-link:visible, #desktop-required .feedback-link:visible').waitFor();
      const popup = page.waitForEvent('popup', { timeout: 5000 });
      await page.locator('.feedback-link:visible').click();
      const form = await popup;
      form.setDefaultTimeout(5000);
      await form.locator('input').fill('Test');
      await form.locator('textarea').fill('Sintetico');
      await form.getByText('Controlla bozza').press('Enter');
      assert.equal(calls, 0);
      await form.getByText('Conferma e invia').dblclick();
      await form.getByRole('status').filter({ hasText: fail ? /non confermato/ : /ricevuto nel Triage/ }).waitFor();
      assert.equal(await form.locator('[name=message]').inputValue(), 'Sintetico');
      assert.equal(await form.locator('input').isEnabled(), fail);
      assert.equal(calls, 1);
    } finally {
      await context.close();
    }
  }
}
