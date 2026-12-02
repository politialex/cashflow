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
  assert.deepEqual(errors, []);
  console.log('Chromium: scenario navigation, keyboard and pointer node movement, edge geometry and editor, projection table.');
} finally {
  await browser?.close();
  server.kill();
}
