import assert from 'node:assert/strict';

export async function checkDuplicateFlows(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  try {
    await page.goto(url);
    await page.getByRole('tab', { name: 'Demo', exact: true }).click();
    await page.getByRole('button', { name: /^Conto principale verso Conto deposito / }).waitFor();
    const board = () => page.evaluate(() => globalThis.__cashflowStore.getSnapshot().board);
    const before = await board();
    const node = (name) => page.locator('.board-node').filter({ hasText: name });
    await node('Conto principale').press('Enter');
    assert.equal(await page.locator('#quick-duplicate').count(), 0);
    await page.locator('#quick-name').press('Escape');
    for (const [name, copy, flow] of [['Stipendio', 'Entrata extra', '+325,50'], ['Spese mensili', 'Uscita extra', '-77,50']]) {
      await node(name).press('Enter');
      const originalFlow = await page.locator('#quick-flow').inputValue();
      await page.getByRole('button', { name: 'Duplica', exact: true }).press('Enter');
      assert.equal(await page.locator('#quick-flow').inputValue(), originalFlow);
      assert.equal(await page.locator('#quick-name').inputValue(), name + ' (copia)');
      await page.getByRole('button', { name: 'Annulla', exact: true }).click();
      assert.equal(await page.locator('#quick-name').inputValue(), name);
      assert.equal((await board()).nodes.some(({ name: value }) => value === copy || value === name + ' (copia)'), false);
      await page.getByRole('button', { name: 'Duplica', exact: true }).click();
      await page.locator('#quick-name').fill(copy);
      await page.locator('#quick-flow').fill(flow);
      await page.getByRole('button', { name: 'Aggiungi copia' }).click();
      await node(copy).waitFor();
    }
    const after = await board();
    assert.deepEqual(after.nodes.slice(0, before.nodes.length), before.nodes);
    assert.deepEqual(after.transfers, before.transfers);
    assert.equal(after.nodes.find(({ name }) => name === 'Entrata extra').monthlyInCents, 32550);
    assert.equal(after.nodes.find(({ name }) => name === 'Uscita extra').monthlyOutCents, 7750);
    await page.waitForFunction(() => globalThis.document.body.textContent.includes('Salvato nel browser'));
    await page.reload();
    await node('Entrata extra').waitFor();
    await node('Uscita extra').waitFor();
    console.log('Chromium: cancel, edit and save income and expense copies without copying arrows.');
  } finally {
    await page.close();
  }
}
