import assert from 'node:assert/strict';

export async function checkFlowUI(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(10_000);
  try {
    await page.route('**/design-tokens.json', async (route) => {
      await page.locator('#flow-loading').waitFor();
      await route.continue();
    }, { times: 1 });
    await page.goto(url);
    await page.locator('#root:not([inert])').waitFor({ state: 'attached' });
    assert.equal(await page.locator('#flow-loading, #starting-grid').count(), 0);

    const add = page.locator('#add-node');
    await add.press('Enter');
    const transfer = page.getByRole('button', { name: /Trasferimento/ });
    await transfer.waitFor();
    await transfer.press('Escape');
    assert.equal(await add.evaluate((el) => el === el.ownerDocument.activeElement), true);
    await add.press('Enter');
    await transfer.press('Enter');
    assert.equal(await page.locator('#add-transfer').getAttribute('aria-pressed'), 'true');
    await page.locator('#add-transfer').click();

    await page.getByRole('tab', { name: 'Demo', exact: true }).click();
    await page.locator('.board-node').first().waitFor();
    await page.locator('#open-table').click();
    await page.waitForFunction(() => {
      const doc = globalThis.document;
      const dock = doc.querySelector('#board-dock').getBoundingClientRect();
      const panel = doc.querySelector('#simulation')?.getBoundingClientRect();
      return panel && panel.top - dock.bottom > 0 && panel.top - dock.bottom < 24;
    });
    await page.locator('#close-simulation').click();

    await page.reload();
    await page.locator('#root:not([inert])').waitFor({ state: 'attached' });
    const delays = await page.locator('.board-node[data-flow-intro]').evaluateAll((nodes) =>
      nodes.map((node) => [node.querySelector('.node-title').textContent, parseFloat(node.style.getPropertyValue('--flow-delay'))]));
    const values = new Map(delays);
    assert.ok(values.get('Stipendio') < values.get('Conto principale'));
    assert.ok(values.get('Conto principale') < values.get('Spese mensili'));
    assert.ok(Math.max(...values.values()) <= 380);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await page.locator('.board-node[data-flow-intro]').first().evaluate((node) =>
      node.ownerDocument.defaultView.getComputedStyle(node).animationName), 'none');
  } finally {
    await page.close();
  }
}
