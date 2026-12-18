import assert from 'node:assert/strict';
import { pointOnEdge } from './check-edge-thirds.js';

export async function checkConnectionMotion(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  page.setDefaultTimeout(6000);
  try {
    await page.goto(url);
    await page.getByRole('tab', { name: 'Demo', exact: true }).click();
    const node = (name) => page.locator('.board-node').filter({ hasText: name });
    const cash = node('Contanti');
    const bills = node('Spese mensili');
    const deposit = node('Conto deposito');
    const arrival = page.locator('.flow-arrival');
    const settle = () => arrival.waitFor({ state: 'detached' });
    const connect = async (from, to) => {
      await page.locator('#add-transfer').press('Enter');
      await from.press('Enter');
      await to.press('Enter');
      await arrival.waitFor({ state: 'attached' });
    };
    await cash.waitFor();
    assert.equal(await arrival.count(), 0);
    await page.evaluate(() => {
      const frames = globalThis.framesSeen = [];
      const sample = () => {
        const head = globalThis.document.querySelector('.flow-pulse path:last-child');
        if (!head && frames.length) return;
        if (head) {
          const opacity = (el) => Number(globalThis.getComputedStyle(el).opacity);
          frames.push({
            offset: parseFloat(head.getAttribute('stroke-dashoffset')),
            head: opacity(head),
            arrival: opacity(globalThis.document.querySelector('.flow-arrival')),
            receipt: opacity(globalThis.document.querySelector('.flow-receipt-flash')),
          });
        }
        globalThis.requestAnimationFrame(sample);
      };
      sample();
    });
    const original = await cash.locator('.rolling-number').textContent();
    await connect(cash, bills);
    const id = await page.locator('.edge-group:has(.flow-pulse)').getAttribute('data-id');
    const edge = page.locator('#edge-' + id);
    assert.equal(await bills.locator('.flow-arrival').count(), 1);
    assert.equal(await page.locator('.flow-receipt').count(), 1);
    assert.equal(await cash.locator('.flow-receipt .rolling-strip > span:first-child').textContent(), original);
    await settle();
    const frames = await page.evaluate(() => globalThis.framesSeen);
    const travel = frames.findIndex((f) => f.head > .2 && f.offset < 0 && f.offset > -.98);
    assert.ok(travel >= 0 && frames[travel].arrival === 0);
    assert.ok(frames.slice(travel).some((f) => f.offset < -.9 && f.arrival > .2 && f.receipt > .2));

    const start = await pointOnEdge(edge, .23);
    const box = await deposit.boundingBox();
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 10 });
    assert.equal(await page.locator('.flow-pulse, .flow-arrival, .flow-receipt').count(), 0);
    await page.mouse.up();
    await edge.locator('.flow-pulse').waitFor({ state: 'attached' });
    assert.equal(await deposit.locator('.flow-receipt').count(), 1);
    assert.equal(await cash.locator('.flow-receipt').count(), 1);
    await settle();

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await edge.press('Enter');
    await page.locator('#quick-transfer-options summary').click();
    await page.locator('#quick-transfer-from').selectOption({ label: 'Contanti' });
    await page.locator('#close-quick-editor').press('Enter');
    await page.locator('[data-flow-confirmed]').waitFor({ state: 'attached' });
    assert.equal(await page.locator('.flow-pulse, .rolling-strip, [data-flow-confirmed] .board-edge[stroke-dasharray]').count(), 0);
    assert.equal(await arrival.evaluate((el) => globalThis.getComputedStyle(el).opacity), '1');
    assert.equal(await page.locator('.flow-receipt').count(), 2);
    await settle();

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.locator('#add-transfer').press('Enter');
    await cash.press('Enter');
    await node('Conto principale').press('Enter');
    await page.locator('#quick-transfer-value').waitFor();
    assert.equal(await page.locator('.flow-receipt').count(), 0);
    await page.locator('#quick-transfer-value').press('Escape');
    await page.locator('#toggle-privacy').press('Enter');
    await connect(node('Stipendio'), cash);
    assert.equal(await page.locator('.flow-pulse').count(), 1);
    assert.equal(await page.locator('.flow-receipt, .rolling-strip').count(), 0);
    await settle();
    console.log('Chromium: directional pulse, arrival, changed balances only, drag, keyboard, reduced motion and privacy.');
  } finally {
    await page.close();
  }
}
