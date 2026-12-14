import assert from 'node:assert/strict';

export async function checkParallelTransfers(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  try {
    await page.goto(url);
    const demo = page.getByRole('tab', { name: 'Demo', exact: true });
    await demo.click();
    const origin = page.locator('.board-node').filter({ hasText: 'Conto principale' });
    const destination = page.locator('.board-node').filter({ hasText: 'Conto deposito' });
    const original = page.getByRole('button', { name: /^Conto principale verso Conto deposito / });
    const otherId = await original.getAttribute('data-id');
    await page.locator('#add-transfer').press('Enter');
    await origin.press('Enter');
    await destination.press('Enter');
    const second = page.getByRole('button', { name: /^Movimento 2: Conto principale verso Conto deposito / });
    await second.waitFor();
    assert.notEqual(await second.getAttribute('data-id'), otherId);
    await second.press('Enter');
    await page.locator('#quick-transfer-label').fill('Quota prova');
    await page.locator('#quick-transfer-value').fill('125,00');
    await page.locator('#quick-transfer-start').fill('2026-01-17');
    await page.locator('#close-quick-editor').click();
    const named = page.getByRole('button', { name: /^Quota prova: Conto principale verso Conto deposito / });
    const first = page.getByRole('button', { name: /^Movimento 1: Conto principale verso Conto deposito / });
    await named.waitFor();
    assert.notEqual(await named.locator('.edge-hit').getAttribute('d'), await first.locator('.edge-hit').getAttribute('d'));
    await page.waitForFunction(() => {
      const transfer = globalThis.__cashflowStore.getSnapshot().board.transfers.find(({ label }) => label === 'Quota prova');
      return transfer?.amountCents === 12500 && transfer.schedule?.startDate === '2026-01-17';
    });
    await page.waitForFunction(() => globalThis.document.body.textContent.includes('Salvato nel browser'));
    await page.reload();
    await named.waitFor();
    await named.press('Enter');
    assert.equal(await page.locator('#quick-transfer-label').inputValue(), 'Quota prova');
    assert.equal(await page.locator('#quick-transfer-value').inputValue(), '125,00');
    assert.equal(await page.locator('#quick-transfer-start').inputValue(), '2026-01-17');
    await page.locator('#quick-delete').click();
    await named.waitFor({ state: 'detached' });
    assert.equal(await original.getAttribute('data-id'), otherId);
    console.log('Chromium: parallel arrows can be added, named, saved, reloaded and deleted independently.');
  } finally {
    await page.close();
  }
}
