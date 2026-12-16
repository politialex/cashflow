import assert from 'node:assert/strict';

export async function pointOnEdge(edge, fraction) {
  return edge.locator('.edge-hit').evaluate((path, t) => {
    const point = path.getPointAtLength(t * path.getTotalLength()).matrixTransform(path.getScreenCTM());
    return { x: point.x, y: point.y };
  }, fraction);
}

export async function checkEdgeThirds(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(8000);
  try {
    await page.goto(url);
    await page.getByRole('tab', { name: 'Demo', exact: true }).click();
    const node = (name) => page.locator('.board-node').filter({ hasText: name });
    const cash = node('Contanti');
    const cashId = await cash.getAttribute('data-id');
    const edge = page.getByRole('button', { name: /^Conto principale verso Conto deposito / });
    const id = await edge.getAttribute('data-id');
    const transfers = () => page.evaluate(() => globalThis.__cashflowStore.getSnapshot().board.transfers);
    const before = await transfers();
    const drag = async (fraction, end, offset = 0) => {
      const start = await pointOnEdge(edge, fraction);
      const box = await cash.boundingBox();
      await page.mouse.move(start.x, start.y + offset);
      await page.mouse.down();
      await page.mouse.move(start.x + 2, start.y + offset);
      assert.equal(await page.locator('.is-drawing').count(), 0);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 });
      if (end) {
        await page.locator('.is-drawing').waitFor();
        assert.equal(await cash.getAttribute('data-compatible'), 'true');
      } else assert.equal(await page.locator('.is-drawing').count(), 0);
      await page.mouse.up();
      assert.deepEqual(await transfers(), end ? before.map((t) => t.id === id ? { ...t, [end]: cashId } : t) : before);
      if (end) await page.locator('#board-undo').click();
      assert.deepEqual(await transfers(), before);
    };
    for (const change of [0, -2, 3]) {
      for (let i = 0; i < Math.abs(change); i++) {
        await page.locator(change < 0 ? '#zoom-out' : '#zoom-in').click();
      }
      await drag(.23, 'from');
      await drag(.78, 'to', 8);
      await drag(.5, null);
    }
    const middle = await pointOnEdge(edge, .5);
    await page.mouse.click(middle.x, middle.y);
    await page.locator('.edge-grip').first().waitFor();
    await page.keyboard.press('Escape');
    // Short horizontal gap between the two accounts.
    const bank = await node('Conto principale').boundingBox();
    const deposit = await node('Conto deposito').boundingBox();
    await page.mouse.move(deposit.x + 50, deposit.y + 30);
    await page.mouse.down();
    await page.mouse.move(bank.x + bank.width + 110, bank.y + 30, { steps: 8 });
    await page.mouse.up();
    assert.ok(await edge.locator('.edge-hit').evaluate((path) => path.getTotalLength()) < 90);
    await drag(.24, 'from');
    await drag(.76, 'to');
    // Vertically aligned endpoints have no useful X-axis separation.
    const near = await node('Conto deposito').boundingBox();
    await page.mouse.move(near.x + 50, near.y + 30);
    await page.mouse.down();
    await page.mouse.move(bank.x + 50, bank.y + 260, { steps: 8 });
    await page.mouse.up();
    const start = await pointOnEdge(edge, 0);
    const tip = await pointOnEdge(edge, 1);
    assert.ok(Math.abs(start.x - tip.x) < 2 && tip.y - start.y > 100);
    await drag(.23, 'from');
    await drag(.78, 'to');
    console.log('Chromium: drag from both outer thirds, center selection, zoom and short edges.');
  } finally {
    await page.close();
  }
}
