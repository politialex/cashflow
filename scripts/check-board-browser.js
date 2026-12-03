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
  await page.clock.setFixedTime(new Date('2026-06-15T12:00:00Z'));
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

  const viewport = page.locator('.board-viewport');
  const glow = viewport.and(page.locator('.has-grid-pointer'));
  const assertGridPointer = async (x, y) => {
    await glow.waitFor();
    const expected = await viewport.evaluate((element, point) => {
      const rect = element.getBoundingClientRect();
      return [point.x - rect.left + 'px', point.y - rect.top + 'px'];
    }, { x, y });
    const actual = await viewport.evaluate((element) =>
      ['--grid-pointer-x', '--grid-pointer-y'].map((name) => element.style.getPropertyValue(name)));
    assert.deepEqual(actual, expected);
  };
  await page.locator('#zoom-in').click();
  await page.mouse.move(1200, 540);
  await assertGridPointer(1200, 540);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(1250, 560);
  await assertGridPointer(1250, 560);
  await page.mouse.up({ button: 'middle' });
  await page.locator('#toggle-theme').hover();
  await glow.waitFor({ state: 'detached' });

  const simulate = page.locator('#open-simulation');
  await simulate.press('Enter');
  const arrival = page.getByRole('button', { name: /^Mese di arrivo(?:$|:)/ });
  const picker = page.getByRole('dialog', { name: 'Mese di arrivo' });
  const year = picker.locator('strong');
  const currentYear = Number((await page.locator('#canvas-sim-start').inputValue()).slice(0, 4));
  await arrival.press('Enter');
  await picker.waitFor();
  assert.equal(Number(await year.textContent()), currentYear);
  assert.equal(await picker.getByRole('button', { name: 'Anno precedente' }).isDisabled(), true);
  assert.equal(await picker.getByRole('button', { name: 'gennaio', exact: true }).isDisabled(), true);
  await page.keyboard.press('Escape');
  await picker.waitFor({ state: 'hidden' });
  assert.equal(await arrival.evaluate((element) => element === element.ownerDocument.activeElement), true);

  await arrival.press('Space');
  await picker.getByRole('button', { name: 'Anno successivo' }).press('Enter');
  assert.equal(Number(await year.textContent()), currentYear + 1);
  await picker.getByRole('button', { name: 'gennaio', exact: true }).press('Space');
  await picker.waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#canvas-target-0').inputValue(), (currentYear + 1) + '-01');
  assert.equal(await arrival.evaluate((element) => element === element.ownerDocument.activeElement), true);
  await arrival.press('Escape');
  await simulate.waitFor();

  const backupTrigger = page.locator('#open-backup');
  const backup = page.locator('#backup:popover-open');
  const backupFile = page.locator('#backup-file');
  const restore = page.locator('#restore-backup');
  const editedPosition = await movedCard.evaluate((element) => element.style.left);
  await backupTrigger.press('Enter');
  await backup.waitFor();
  const downloaded = page.waitForEvent('download');
  await page.locator('#export-backup').press('Enter');
  const snapshot = await downloaded;
  assert.equal(snapshot.suggestedFilename(), 'cashflow-studio-backup.json');
  const snapshotPath = await snapshot.path();
  await page.keyboard.press('Escape');
  await backup.waitFor({ state: 'hidden' });
  assert.equal(await backupTrigger.evaluate((element) => element === element.ownerDocument.activeElement), true);

  await movedCard.press('ArrowRight');
  const changedPosition = await movedCard.evaluate((element) => element.style.left);
  assert.notEqual(changedPosition, editedPosition);

  await backupTrigger.press('Enter');
  await backupFile.setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{'),
  });
  await page.getByText('File non valido o versione non supportata.', { exact: true }).waitFor();
  assert.equal(await restore.isDisabled(), true);
  await backupFile.setInputFiles(snapshotPath);
  await page.getByText('Backup valido.', { exact: true }).waitFor();
  await restore.press('Enter');
  await page.locator('#cancel-restore').press('Enter');
  assert.equal(await movedCard.evaluate((element) => element.style.left), changedPosition);
  await restore.press('Enter');
  await page.locator('#confirm-restore').press('Enter');
  await backup.waitFor({ state: 'hidden' });
  assert.equal(await movedCard.evaluate((element) => element.style.left), editedPosition);
  await page.reload();
  assert.equal(await movedCard.evaluate((element) => element.style.left), editedPosition);

  const depositTransfer = page.getByRole('button', { name: 'Conto principale verso Conto deposito', exact: true });
  await depositTransfer.press('Enter');
  await page.locator('#quick-transfer-start').fill('2026-07-15');
  await page.locator('#quick-transfer-end').fill('2026-06-15');
  await page.locator('#close-quick-editor').click();
  assert.equal(await page.locator('#quick-transfer-end').getAttribute('aria-invalid'), 'true');
  await page.locator('#quick-transfer-end').fill('2026-09-15');
  const exclusions = page.locator('#quick-transfer-exclusions');
  await exclusions.fill('2026-08-99');
  await page.locator('#close-quick-editor').click();
  assert.equal(await exclusions.getAttribute('aria-invalid'), 'true');
  await exclusions.fill('2026-08-15');
  const overrides = page.locator('#quick-transfer-overrides');
  await overrides.fill('2026-08-15 = 150,00');
  await page.locator('#close-quick-editor').click();
  assert.equal(await overrides.getAttribute('aria-invalid'), 'true');
  await overrides.fill('2026-07-15 = 150,00');
  await page.locator('#close-quick-editor').click();
  await page.locator('#quick-editor').waitFor({ state: 'hidden' });
  await page.locator('#storage-state').getByText('Salvato nel browser', { exact: true }).waitFor();
  await page.reload();

  await page.locator('#open-table').click();
  await page.locator('#projection-rows th').first().waitFor();
  const month = page.locator('#projection-month');
  const depositMovement = page.locator('#projection-movement-rows tr').filter({ hasText: 'Conto deposito' });
  assert.equal(await depositMovement.count(), 0);
  await month.selectOption('2');
  assert.match(await depositMovement.textContent(), /2026-07-15/);
  assert.match(await depositMovement.locator('td').last().textContent(), /150,00/);
  await month.selectOption('3');
  assert.equal(await depositMovement.count(), 0);
  await month.selectOption('4');
  assert.match(await depositMovement.textContent(), /2026-09-15/);
  assert.match(await depositMovement.locator('td').last().textContent(), /600,00/);
  await month.selectOption('5');
  assert.equal(await depositMovement.count(), 0);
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
  console.log('Chromium: scenario navigation, node movement, edge editor, grid pointer, simulation month picker, backup, projection table and motion.');
} finally {
  await browser?.close();
  server.kill();
}
