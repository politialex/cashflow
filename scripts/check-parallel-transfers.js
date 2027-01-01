import { pointOnEdge } from './check-edge-thirds.js';
import assert from 'node:assert/strict';

import { createHash } from 'node:crypto';

export async function checkParallelTransfers(browser, url) {
  const main = Buffer.from(await (await fetch('https://politialex.github.io/cashflow/public/cashflow.js')).arrayBuffer());
  assert.equal(createHash('sha256').update(main).digest('hex'), 'daeec491b7b3d04fc0e48fb789eec64a942b71f10dc6bbdad79ec885cf943406');
  const errors = [];
  for (const bundle of [main, null]) {
    for (let i = 0; i < 5; i++) {
      console.log(bundle ? 'main 3b5b420' : 'PR 73b0c19', i);
      try { await probe(browser, url, bundle); }
      catch (error) { console.error(error); errors.push(error); break; }
    }
  }
  if (errors.length) throw errors[0];
}

async function probe(browser, url, bundle) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(7500);
  try {
    if (bundle) await page.route('**/public/cashflow.js*', route => route.fulfill({ contentType: 'application/javascript', body: bundle }));
    await page.goto(url);
    const demo = page.getByRole('tab', { name: 'Demo', exact: true });
    await demo.click();
    const origin = page.locator('.board-node').filter({ hasText: 'Conto principale' });
    const destination = page.locator('.board-node').filter({ hasText: 'Conto deposito' });
    const original = page.getByRole('button', { name: /^Conto principale verso Conto deposito / });
    const otherId = await original.getAttribute('data-id');
    await page.locator('#add-transfer').press('Enter');
    const port = await origin.locator('.port-right').boundingBox();
    const target = await destination.boundingBox();
    await page.mouse.move(port.x + port.width / 2, port.y + port.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 8 });
    await page.mouse.up();
    const second = page.getByRole('button', { name: /^Movimento 2: Conto principale verso Conto deposito / });
    const amount = page.locator('#quick-transfer-value');
    await amount.waitFor();
    assert.equal(await second.count(), 0);
    assert.equal(await amount.inputValue(), '');
    assert.equal(await amount.getAttribute('required'), '');
    await amount.press('Enter');
    assert.match(await page.locator('#quick-error').innerText(), /Inserisci un importo/);
    await amount.fill('-1');
    await amount.press('Enter');
    assert.match(await page.locator('#quick-error').innerText(), /compreso tra 0/);
    assert.equal(await second.count(), 0);
    await amount.press('Escape');
    await page.locator('#quick-editor').waitFor({ state: 'hidden' });
    await page.locator('#add-transfer').press('Enter');
    await origin.press('Enter');
    await destination.press('Enter');
    await page.locator('#quick-transfer-label').fill('Quota prova');
    await page.locator('#quick-transfer-value').fill('125,00');
    await page.locator('#quick-transfer-fee').fill('1,25');
    assert.equal(await page.locator('#quick-transfer-start').isVisible(), false);
    await page.locator('#quick-transfer-options summary').click();
    await page.locator('#quick-transfer-start').fill('2026-01-17');
    await page.getByRole('button', { name: 'Crea collegamento' }).click();
    const named = page.getByRole('button', { name: /^Quota prova: Conto principale verso Conto deposito / });
    const first = page.getByRole('button', { name: /^Movimento 1: Conto principale verso Conto deposito / });
    await named.waitFor();
    assert.notEqual(await named.getAttribute('data-id'), otherId);
    assert.notEqual(await named.locator('.edge-hit').getAttribute('d'), await first.locator('.edge-hit').getAttribute('d'));
    await page.waitForFunction(() => {
      const transfer = globalThis.__cashflowStore.getSnapshot().board.transfers.find(({ label }) => label === 'Quota prova');
      return transfer?.amountCents === 12500 && transfer.feeCents === 125 && transfer.schedule?.startDate === '2026-01-17';
    });
    await page.waitForFunction(() => globalThis.document.body.textContent.includes('Salvato nel browser'));
    const transfers = () => page.evaluate(() => globalThis.__cashflowStore.getSnapshot().board.transfers);
    const before = await transfers();
    const id = await named.getAttribute('data-id');
    const cash = page.locator('.board-node').filter({ hasText: 'Contanti' });
    const cashId = await cash.getAttribute('data-id');
    const drag = async (end, target, escape = false) => {
      const grip = page.locator('[data-endpoint="' + end + '"]');
      const box = escape || !target ? await grip.boundingBox() : null;
      const start = box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : await pointOnEdge(named, end === 'from' ? .24 : .76);
      const dest = await target?.boundingBox();
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(dest ? dest.x + 40 : 10, dest ? dest.y + 25 : 250, { steps: 5 });
      await page.locator('.is-drawing').waitFor();
      assert.equal(await cash.getAttribute('data-compatible'), 'true');
      if (escape) await page.keyboard.press('Escape');
      await page.mouse.up();
      await page.locator('.is-drawing').waitFor({ state: 'detached' });
    };
    await drag('to', origin);
    await drag('to', null);
    await drag('from', cash, true);
    assert.deepEqual(await transfers(), before);
    const moved = (end) => before.map((item) => item.id === id ? { ...item, [end]: cashId } : item);
    const balance = await cash.innerText();
    await drag('to', cash);
    assert.deepEqual(await transfers(), moved('to'));
    assert.notEqual(await cash.innerText(), balance);
    await page.locator('#board-undo').click();
    assert.deepEqual(await transfers(), before);
    await page.locator('#board-redo').click();
    assert.deepEqual(await transfers(), moved('to'));
    await page.locator('#board-undo').click();
    await named.press('Enter');
    await page.locator('#close-quick-editor').click();
    await drag('from', cash);
    assert.deepEqual(await transfers(), moved('from'));
    await page.waitForFunction(() => globalThis.document.body.textContent.includes('Salvato nel browser'));
    await page.reload();
    const rerouted = page.getByRole('button', { name: /^Quota prova: Contanti verso Conto deposito / });
    await page.locator('#open-simulation').press('Enter');
    await page.locator('#canvas-target-0-picker').press('Enter');
    const picker = page.getByRole('dialog', { name: 'Mese di arrivo' });
    await picker.getByRole('button', { name: 'Anno successivo' }).press('Enter');
    await picker.getByRole('button', { name: 'giugno', exact: true }).press('Enter');
    const projection = await cash.locator('.node-balance').textContent();
    await rerouted.press('Enter');
    assert.deepEqual(await transfers(), moved('from'));
    await page.locator('#quick-transfer-options summary').click();
    await page.getByLabel('Cambia partenza').selectOption({ label: 'Conto principale' });
    await page.locator('#close-quick-editor').press('Enter');
    assert.deepEqual(await transfers(), before);
    assert.notEqual(await cash.locator('.node-balance').textContent(), projection);
    await page.locator('#close-canvas-simulation').click();
    await page.waitForFunction(() => globalThis.document.body.textContent.includes('Salvato nel browser'));
    await page.reload();
    await named.waitFor();
    await named.press('Enter');
    assert.equal(await page.locator('#quick-transfer-label').inputValue(), 'Quota prova');
    assert.equal(await page.locator('#quick-transfer-value').inputValue(), '125,00');
    assert.equal(await page.locator('#quick-transfer-fee').inputValue(), '1,25');
    assert.equal(await page.locator('#quick-transfer-start').inputValue(), '2026-01-17');
    await page.locator('#quick-delete').click();
    await named.waitFor({ state: 'detached' });
    assert.equal(await original.getAttribute('data-id'), otherId);

    const privacy = page.locator('#toggle-privacy');
    await privacy.press('Enter');
    assert.equal(await privacy.getAttribute('aria-pressed'), 'true');
    await original.press('Enter');
    await amount.waitFor({ state: 'hidden' });
    await page.locator('#close-quick-editor').press('Enter');
    await page.locator('#add-transfer').press('Enter');
    await origin.press('Enter');
    await destination.press('Enter');
    await amount.waitFor({ state: 'visible' });
    assert.equal(await amount.getAttribute('type'), 'password');
    assert.equal(await amount.inputValue(), '');
    assert.equal(await amount.evaluate((input) => input === input.ownerDocument.activeElement), true);
    assert.equal(await origin.locator('.node-balance').textContent(), '••••');
    await page.locator('#quick-transfer-label').fill('Quota privata');
    await amount.fill('58,23');
    await amount.press('Enter');
    const privateLink = page.getByRole('button', { name: /^Quota privata: Conto principale verso Conto deposito / });
    await privateLink.waitFor();
    assert.equal(await privacy.getAttribute('aria-pressed'), 'true');
    assert.equal(await origin.locator('.node-balance').textContent(), '••••');
    assert.equal((await transfers()).find((transfer) => transfer.label === 'Quota privata')?.amountCents, 5823);
    await privateLink.press('Enter');
    await amount.waitFor({ state: 'hidden' });
    await page.locator('#close-quick-editor').press('Enter');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const beforeZero = await transfers();
    await page.evaluate(() => {
      const root = globalThis.document.querySelector('#root');
      globalThis.zeroTransferPulses = 0; globalThis.pulseIds = [];
      const observer = new globalThis.MutationObserver((changes) => {
        for (const change of changes) for (const node of change.addedNodes) {
          if (node.matches?.('.flow-pulse, .is-flow-arrival') || node.querySelector?.('.flow-pulse, .is-flow-arrival')) {
            globalThis.zeroTransferPulses++;
            const edge = node.closest?.('.edge-group');
            globalThis.pulseIds.push([edge?.id, edge?.hasAttribute('data-flow-confirmed')]);
          }
        }
      });
      observer.observe(root, { subtree: true, childList: true });
    });
    await page.locator('#add-transfer').press('Enter');
    await origin.press('Enter');
    await destination.press('Enter');
    await amount.waitFor({ state: 'visible' });
    assert.equal(await amount.getAttribute('type'), 'password');
    await page.locator('#quick-transfer-label').fill('Collegamento a zero');
    await amount.fill('0');
    await amount.press('Enter');
    const zeroLink = page.getByRole('button', { name: /^Collegamento a zero: Conto principale verso Conto deposito / });
    await zeroLink.waitFor();
    console.log('private, zero, observed IDs and reduced flag', await privateLink.getAttribute('id'), await zeroLink.getAttribute('id'), await page.evaluate(() => globalThis.pulseIds));
    assert.equal(await page.evaluate(() => globalThis.zeroTransferPulses), 0);
    assert.equal(await privacy.getAttribute('aria-pressed'), 'true');
    assert.equal((await transfers()).length, beforeZero.length + 1);
    assert.equal((await transfers()).find((transfer) => transfer.label === 'Collegamento a zero')?.amountCents, 0);
    await page.waitForFunction(() => globalThis.document.body.textContent.includes('Salvato nel browser'));
    await page.reload();
    await zeroLink.waitFor();
    assert.equal((await transfers()).find((transfer) => transfer.label === 'Collegamento a zero')?.amountCents, 0);
    assert.equal(await privacy.getAttribute('aria-pressed'), 'true');
    console.log('Chromium: parallel arrows, saved values masked, and new mandatory amount editable in privacy mode.');
  } finally {
    await page.close();
  }
}
