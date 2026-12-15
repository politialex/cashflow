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

    const layout = await page.evaluate(() => {
      const doc = globalThis.document;
      const button = doc.getElementById('open-simulation');
      const sim = button.getBoundingClientRect();
      const bounds = doc.getElementById('board-viewport').getBoundingClientRect();
      const tools = doc.getElementById('board-toolbar');
      const map = doc.getElementById('board-map-controls');
      const icon = (id) => globalThis.getComputedStyle(doc.querySelector('#' + id + ' .cf-icon')).maskImage;
      return {
        toolsOnLeft: tools.getBoundingClientRect().right < sim.left && ['add-node', 'add-transfer', 'board-undo', 'board-redo'].every((id) => tools.contains(doc.getElementById(id))),
        mapOnRight: map.getBoundingClientRect().left > sim.right && ['fit-view', 'zoom-in', 'zoom-out'].every((id) => map.contains(doc.getElementById(id))),
        simCentered: Math.abs((sim.left + sim.right) / 2 - (bounds.left + bounds.right) / 2) < 2,
        undo: icon('board-undo'), redo: icon('board-redo'), fit: icon('fit-view'),
      };
    });
    assert.equal(layout.toolsOnLeft, true);
    assert.equal(layout.mapOnRight, true);
    assert.equal(layout.simCentered, true);
    for (const icon of [layout.undo, layout.redo, layout.fit]) assert.match(icon, /data:image\/svg\+xml/);
    assert.notEqual(layout.undo, layout.redo);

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
    const flowColors = await page.evaluate(() => {
      const doc = globalThis.document;
      const resolve = (token) => {
        const node = doc.createElement('span');
        node.style.color = 'var(' + token + ')';
        doc.body.append(node);
        const color = globalThis.getComputedStyle(node).color;
        node.remove();
        return color;
      };
      return [['source', '--positive'], ['expense', '--danger'], ['bank', '--positive']].map(([type, token]) => {
        const node = doc.querySelector('.board-node[data-type="' + type + '"] .node-balance');
        return [globalThis.getComputedStyle(node).color, resolve(token)];
      });
    });
    for (const [actual, token] of flowColors) assert.equal(actual, token);

    await page.locator('#open-table').click();
    await page.waitForFunction(() => {
      const doc = globalThis.document;
      const sim = doc.querySelector('#open-simulation').getBoundingClientRect();
      const panel = doc.querySelector('#simulation')?.getBoundingClientRect();
      return panel && panel.top - sim.bottom > 0 && panel.top - sim.bottom < 24;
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

    const longName = 'Tagliando annuale programmato con ricambi e manutenzione';
    await page.evaluate((name) => {
      const store = globalThis.__cashflowStore;
      store.commit({ nodes: [{
        id: 'test-label', name, type: 'expense', x: 3100, y: 2100,
        openingCents: 0, monthlyInCents: 0, monthlyOutCents: 999999999, annualRate: 0,
      }], transfers: [] }, null, '');
      const camera = store.getCamera();
      store.setCamera({ ...camera, zoom: 1, x: globalThis.innerWidth - 90 - 3100, y: 310 - 2100 });
    }, longName);
    const testNode = page.locator('#node-test-label');
    await testNode.waitFor();
    assert.equal(await testNode.locator('.node-title').getAttribute('title'), longName);
    const textFits = await testNode.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const label = node.querySelector('.node-title').getBoundingClientRect();
      const amount = node.querySelector('.rolling-number').getBoundingClientRect();
      return label.height > 15 && amount.right < box.right && amount.bottom < box.bottom;
    });
    assert.equal(textFits, true);
    const clipped = await testNode.boundingBox();
    await page.mouse.click(clipped.x + 24, clipped.y + 25);
    const newBounds = await testNode.boundingBox();
    assert.ok(newBounds.x + newBounds.width < 1440, 'selected node is fully in view');
  } finally {
    await page.close();
  }
}
