import assert from 'node:assert/strict';

// Only synthetic amounts and dates are used in this isolated browser context.
export async function checkAnnualBoard(browser, url, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
  try {
    await page.goto(url);
    await page.locator('#root:not([inert])').waitFor({ state: 'attached' });
    await page.evaluate(() => {
      const base = { monthlyInCents: 0, annualRate: 0, monthlyOutCents: 0, openingCents: 0, x: 3100, y: 2100 };
      globalThis.__cashflowStore.commit({ nodes: [
        { ...base, type: 'bank', id: 'sample-bank', name: 'Conto prova', openingCents: 90000 },
        { ...base, type: 'expense', id: 'sample-cost', name: 'Costo prova', x: 3400, monthlyOutCents: 14400,
          schedule: { startDate: '2042-03-12', frequency: 'annual' } },
      ], transfers: [] }, null, '');
    });
    const bank = page.locator('#node-sample-bank');
    const cost = page.locator('#node-sample-cost');
    const amount = bank.locator('.node-balance');
    assert.match(await amount.textContent(), /900,00/);
    await page.locator('#fit-view').click();
    await page.locator('#add-transfer').click();
    await bank.click();
    await cost.click();
    assert.match(await amount.textContent(), /888,00/);
    await cost.press('Enter');
    await page.locator('#quick-flow').fill('-240');
    await page.locator('#close-quick-editor').click();
    assert.match(await amount.textContent(), /880,00/);
    await page.locator('#storage-state').getByText('Salvato nel browser', { exact: true }).waitFor();
    await page.reload();
    await page.locator('#root:not([inert])').waitFor({ state: 'attached' });
    assert.match(await amount.textContent(), /880,00/);
    assert.equal(await page.evaluate(() => globalThis.__cashflowStore.getSnapshot().board.transfers[0].schedule.startDate), '2042-03-12');
    await page.locator('.edge-group').press('Enter');
    await page.locator('#quick-delete').click();
    assert.match(await amount.textContent(), /900,00/);
  } finally {
    await page.close();
  }
}
