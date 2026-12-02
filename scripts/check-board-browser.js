import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chromium } from 'playwright-core';

const port = '38719';
const server = spawn(process.execPath, ['server.js', 'dist'], {
  env: { ...process.env, HOST: '127.0.0.1', PORT: port },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const started = once(server.stdout, 'data', { signal: AbortSignal.timeout(10_000) });
let browser;
try {
  await Promise.race([
    started,
    once(server, 'exit').then(([code]) => { throw new Error('Cashflow server exited: ' + code); }),
  ]);
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('http://127.0.0.1:' + port);

  const demo = page.getByRole('tab', { name: 'Demo', exact: true });
  const primary = page.getByRole('tab', { name: 'Scenario principale', exact: true });
  await primary.press('End');
  await demo.and(page.locator('[aria-selected="true"]')).waitFor();

  const card = page.locator('.board-node').first();
  await card.waitFor();
  const nodeId = await card.getAttribute('data-id');
  const movedCard = page.locator('.board-node[data-id=' + JSON.stringify(nodeId) + ']');
  const before = await movedCard.evaluate((element) => element.style.left);
  await movedCard.press('ArrowRight');
  const after = await movedCard.evaluate((element) => element.style.left);
  assert.notEqual(after, before);
  assert.equal(await movedCard.evaluate((element) => element.ownerDocument.activeElement === element), true);

  const edge = page.locator('.edge-group').first();
  await edge.press('Enter');
  const editor = page.locator('#quick-editor:popover-open');
  await editor.waitFor();
  await page.keyboard.press('Escape');
  await editor.waitFor({ state: 'hidden' });
  assert.equal(await edge.evaluate((element) => element.ownerDocument.activeElement === element), true);

  await page.locator('#fit-view').click();
  const dragStart = await movedCard.boundingBox();
  assert.ok(dragStart);
  const x = dragStart.x + dragStart.width / 2;
  const y = dragStart.y + dragStart.height / 2;
  const path = edge.locator('.edge-hit');
  const beforeDragPath = await path.getAttribute('d');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 54, y, { steps: 4 });
  await page.mouse.up();
  assert.notEqual(await movedCard.evaluate((element) => element.style.left), after);
  assert.notEqual(await path.getAttribute('d'), beforeDragPath);

  await page.locator('#open-table').click();
  await page.locator('#projection-rows th').first().waitFor();
  for (const reducedMotion of ['no-preference', 'reduce']) {
    await page.emulateMedia({ reducedMotion });
    const animated = await page.evaluate(async () => {
      const doc = globalThis.document;
      const { mountBoardCards, mountBoardEdges } = await import(new URL('public/simulation-month-picker.js', doc.baseURI).href);
      const fixture = doc.createElement('div');
      fixture.style.cssText = 'position:fixed;left:-1000px;top:0';
      const cards = doc.createElement('div');
      const edges = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
      fixture.append(cards, edges);
      doc.body.append(fixture);
      const finish = () => {};
      mountBoardCards(cards)({
        cards: [{ id: 'a', name: 'A', x: 0, y: 0, entering: true }],
        connect: finish, bindCard: finish, writeAmount: finish,
      });
      mountBoardEdges(edges)({
        edges: [{ id: 'ab', name: 'A verso B', entering: true, hitPath: 'M 0 0 L 10 5',
          strokePath: 'M 0 0 L 9 4', arrowPoints: '8,3 10,5 8,5' }],
        bindEdge: finish, writeAmount: finish,
      });
      const result = [cards.querySelector('article'), edges.querySelector('.board-edge')]
        .map((element) => element.getAnimations().length > 0);
      fixture.remove();
      return result;
    });
    const expected = reducedMotion === 'no-preference';
    assert.deepEqual(animated, [expected, expected], reducedMotion);
  }
  assert.deepEqual(errors, []);
  console.log('Chromium: scenario navigation, keyboard and pointer node movement, edge geometry and editor, projection table.');
} finally {
  await browser?.close();
  server.kill();
}
