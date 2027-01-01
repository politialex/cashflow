import { checkFeedbackEntry } from './check-feedback-entry.js';
import { checkConnectionMotion } from './check-connection-motion.js';
import { checkCompactFlows, checkGrossFlows } from './check-compact-flows.js';
import { checkEdgeThirds } from './check-edge-thirds.js';
import { readFile } from 'node:fs/promises';
import { checkFlowUI } from './check-flow-ui.js';
import { checkDuplicateFlows } from './check-duplicate-flows.js';
import { checkParallelTransfers } from './check-parallel-transfers.js';
import { checkAnnualBoard } from './check-annual-board.js';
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
  await checkFeedbackEntry(browser, 'http://127.0.0.1:' + port);
  await checkConnectionMotion(browser, 'http://127.0.0.1:' + port);
  await checkCompactFlows(browser, 'http://127.0.0.1:' + port);
  await checkGrossFlows(browser, 'http://127.0.0.1:' + port);
  await checkEdgeThirds(browser, 'http://127.0.0.1:' + port);
  await checkTabConflict(browser, 'http://127.0.0.1:' + port);
  await checkParallelTransfers(browser, 'http://127.0.0.1:' + port);
  await checkDuplicateFlows(browser, 'http://127.0.0.1:' + port);
  await checkFlowUI(browser, 'http://127.0.0.1:' + port);
  for (const width of [1024, 1440]) await checkAnnualBoard(browser, 'http://127.0.0.1:' + port, width);
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.clock.setFixedTime(new Date('2026-06-15T12:00:00Z'));
  await page.addInitScript(() => localStorage.setItem('cashflow-studio.theme.v1', 'light'));
  await page.goto('http://127.0.0.1:' + port);

  await page.locator('#root:not([inert])').waitFor({ state: 'attached' });
  const empty = page.locator('#board-empty .cf-shell-empty');
  await empty.waitFor();
  assert.equal(await empty.locator('strong').textContent(), 'Costruisci il tuo flusso');
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  assert.equal(await page.locator('html').getAttribute('data-mantine-color-scheme'), 'dark');
  assert.equal(await page.locator('#toggle-theme, #theme-picker').count(), 0);
  const gridStyle = () => page.locator('#board-grid').evaluate((element) => {
    const view = element.ownerDocument.defaultView;
    const glow = view.getComputedStyle(element, '::before');
    return {
      base: view.getComputedStyle(element).backgroundImage,
      glow: glow.opacity,
      mask: glow.maskImage,
    };
  });
  const plus = page.locator('#zoom-in .cf-icon-plus');
  assert.match(await plus.evaluate((element) => element.ownerDocument.defaultView.getComputedStyle(element).maskImage), /data:image\/svg\+xml/);
  await page.evaluate(() => {
    const element = globalThis.document.querySelector('.board-viewport');
    const rect = element.getBoundingClientRect();
    element.dispatchEvent(new globalThis.PointerEvent('pointermove', {
      bubbles: true, pointerId: 7, pointerType: 'touch', clientX: rect.left + 80, clientY: rect.top + 120,
    }));
  });
  await page.evaluate(() => new Promise((resolve) => {
    globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve));
  }));
  assert.equal(await page.locator('.board-viewport.has-grid-pointer').count(), 0);
  const idle = await gridStyle();
  assert.match(idle.base, /radial-gradient/);
  assert.equal(idle.glow, '0');
  await page.mouse.move(1100, 500);
  await page.locator('.board-viewport.has-grid-pointer').waitFor();
  await page.waitForFunction(() => globalThis.getComputedStyle(globalThis.document.getElementById('board-grid'), '::before').opacity === '1');
  const hover = await gridStyle();
  assert.match(hover.base, /radial-gradient/);
  assert.equal(hover.glow, '1');
  assert.match(hover.mask, /radial-gradient/);
  await page.setViewportSize({ width: 900, height: 900 });
  await page.locator('#desktop-required .cf-desktop-message').waitFor();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('header.site-header:not([inert])').waitFor();
  await empty.waitFor();

  await page.click('#add-node');
  const chooser = page.locator('#new-node-dialog');
  await chooser.waitFor();
  const originalWidth = await chooser.evaluate(el => el.offsetWidth);
  await chooser.locator('strong').first().evaluate(el => {
    el.textContent = 'Finanzierungsübersicht und langfristige Ausgabenplanung';
  });
  assert.ok(await chooser.evaluate((el, width) =>
    el.offsetWidth > width && el.scrollWidth <= el.clientWidth, originalWidth));
  assert.equal(await page.locator('#new-node-dialog [value="text"]').count(), 0);
  await page.keyboard.press('Escape');
  assert.notEqual(await page.locator('#add-text .cf-icon').evaluate(el => globalThis.getComputedStyle(el).maskImage), 'none');
  await page.click('#add-transfer + #add-text');
  await page.mouse.click(1007, 207);
  const field = page.locator('textarea.board-text');
  const gridPosition = async locator => {
    const position = await locator.evaluate(el => [parseFloat(el.style.left), parseFloat(el.style.top)]);
    for (const value of position) assert.equal(value % 20, 0);
    return position;
  };
  const initialTextPosition = await gridPosition(field);
  await page.fill('textarea.board-text', 'Proiezione');
  await page.selectOption('.text-tools [aria-label="Dimensione"]', '32');
  await page.click('.text-tools [aria-label="Corsivo"]');
  await page.click('.text-tools [aria-label="Colore"]');
  await page.click('.text-colors [aria-label="Conto"]');
  await page.click('.text-tools [aria-label="Salva"]');
  const annotation = page.locator('button.board-text');
  assert.deepEqual(await annotation.evaluate(el => [el.style.fontSize, el.style.fontStyle, el.style.color]),
    ['32px', 'italic', 'var(--bank)']);
  assert.deepEqual(await gridPosition(annotation), initialTextPosition);
  await page.click('#zoom-in');
  const box = await annotation.boundingBox();
  await page.mouse.move(box.x + 5, box.y + 5);
  await page.mouse.down();
  await page.mouse.move(box.x - 72, box.y + 68, { steps: 6 });
  await page.mouse.up();
  const movedTextPosition = await gridPosition(annotation);
  assert.notDeepEqual(movedTextPosition, initialTextPosition);
  await annotation.press('Enter');
  await field.fill('Entrate');
  await field.press('End');
  await field.press('Enter');
  await page.keyboard.insertText('Caffè e tè');
  await field.press('Control+s');
  const savedText = 'Entrate\nCaffè e tè';
  assert.equal(await annotation.textContent(), savedText);
  await page.locator('#storage-state').getByText('Salvato nel browser', { exact: true }).waitFor();
  await page.reload();
  await page.locator('#root:not([inert])').waitFor({ state: 'attached' });
  assert.equal(await annotation.textContent(), savedText);
  assert.deepEqual(await gridPosition(annotation), movedTextPosition);
  assert.equal(await annotation.evaluate(el => el.style.fontStyle), 'italic');
  await annotation.click();
  await field.fill('Bozza');
  await field.press('Escape');
  assert.equal(await annotation.textContent(), savedText);
  await annotation.click();
  await page.click('.text-tools [aria-label="Elimina"]');
  await page.locator('#add-text').press('Enter');
  await gridPosition(field);
  await field.fill('Da tastiera');
  await field.press('Control+Enter');
  assert.equal(await annotation.textContent(), 'Da tastiera');
  await annotation.click();
  await page.click('.text-tools [aria-label="Elimina"]');
  await empty.waitFor();

  const demo = page.getByRole('tab', { name: 'Demo', exact: true });
  const primary = page.getByRole('tab', { name: 'Scenario principale', exact: true });
  await primary.press('End');
  await demo.and(page.locator('[aria-selected="true"]')).waitFor();

  const card = page.locator('.board-node').first();
  await card.waitFor();
  assert.equal(await card.getAttribute('aria-selected'), null);
  assert.equal(await card.getByRole('button', { name: /^Collega da/ }).count(), 0);
  const nodeId = await card.getAttribute('data-id');
  const movedCard = page.locator('.board-node[data-id=' + JSON.stringify(nodeId) + ']');
  const before = await movedCard.evaluate((element) => element.style.left);
  await movedCard.press('ArrowRight');
  const after = await movedCard.evaluate((element) => element.style.left);
  assert.notEqual(after, before);
  assert.equal(await movedCard.evaluate((element) => element.ownerDocument.activeElement === element), true);

  if (process.env.CASHFLOW_AXE) await page.addScriptTag({ path: process.env.CASHFLOW_AXE });
  const audit = async (...selectors) => {
    if (!process.env.CASHFLOW_AXE) return;
    const violations = await page.evaluate(async (include) => {
      const result = await globalThis.axe.run({ include }, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      });
      return result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) }));
    }, selectors.map((selector) => [selector]));
    assert.deepEqual(violations, [], 'axe ' + selectors.join(', '));
    console.log('axe: ' + selectors.join(', ') + ' passed.');
  };
  await audit('#board-viewport', '#board-toolbar', '#board-header');

  await movedCard.dblclick();
  await audit('#quick-editor');
  if (await page.locator('#flow-options').count()) {
    await page.keyboard.press('Escape');
    await movedCard.press('Alt+Enter');
  }
  await page.getByText('Posizione sulla board', { exact: true }).click();
  const horizontal = page.getByRole('spinbutton', { name: 'Posizione orizzontale (px)' });
  const savePosition = page.getByRole('button', { name: 'Salva modifiche' });
  await horizontal.fill('99999');
  await savePosition.click();
  assert.equal(await horizontal.getAttribute('aria-invalid'), 'true');
  const newPosition = Number.parseInt(after, 10) + 20;
  await horizontal.fill(String(newPosition));
  await savePosition.click();
  await page.locator('#quick-editor').waitFor({ state: 'hidden' });
  assert.equal(await movedCard.evaluate((element) => element.style.left), newPosition + 'px');
  assert.equal(await movedCard.evaluate((element) => element.ownerDocument.activeElement === element), true);

  const depositEdge = page.getByRole('button', { name: /^Conto principale verso Conto deposito / });
  const depositId = await depositEdge.getAttribute('data-id');
  const depositAmount = await depositEdge.locator('.edge-label').textContent();
  await depositEdge.press('Enter');
  await page.locator('#quick-transfer-options summary').click();
  const endpoint = page.getByLabel('Cambia arrivo', { exact: true });
  assert.equal(await endpoint.locator('option').filter({ hasText: 'Conto principale' }).count(), 0);
  await endpoint.selectOption({ label: 'Contanti' });
  await page.locator('#close-quick-editor').click();
  const reconnected = page.getByRole('button', { name: /^Conto principale verso Contanti / });
  await reconnected.waitFor();
  assert.equal(await reconnected.getAttribute('data-id'), depositId);
  assert.equal(await reconnected.locator('.edge-label').textContent(), depositAmount);
  assert.equal(await reconnected.evaluate((element) => element.ownerDocument.activeElement === element), true);
  await page.keyboard.press('Control+z');
  await depositEdge.waitFor();

  await depositEdge.press('Enter');
  await page.locator('#quick-transfer-options summary').click();
  await page.locator('#quick-delete').click();
  await depositEdge.waitFor({ state: 'detached' });
  await page.locator('#board-undo').click();
  await depositEdge.waitFor();
  await page.locator('#board-redo').click();
  await depositEdge.waitFor({ state: 'detached' });
  await page.locator('#board-undo').click();
  await depositEdge.waitFor();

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
  assert.notEqual(await movedCard.evaluate((element) => element.style.left), newPosition + 'px');
  assert.notEqual(await path.getAttribute('d'), beforeDragPath);

  const viewport = page.locator('.board-viewport');
  const glow = viewport.and(page.locator('.has-grid-pointer'));
  const assertGridPointer = async (x, y) => {
    await glow.waitFor();
    const expected = await viewport.evaluate((element, point) => {
      const rect = element.getBoundingClientRect();
      return [point.x - rect.left + 'px', point.y - rect.top + 'px'];
    }, { x, y });
    await viewport.evaluate(async (element, point) => {
      const read = () => ['--mx', '--my'].map((name) => element.style.getPropertyValue(name));
      const deadline = performance.now() + 1000;
      while (read().join('|') !== point.join('|')) {
        if (performance.now() > deadline) throw new Error('grid pointer ' + read().join('|') + ' !== ' + point.join('|'));
        await new Promise((resolve) => globalThis.requestAnimationFrame(resolve));
      }
    }, expected);
    const actual = await viewport.evaluate((element) =>
      ['--mx', '--my'].map((name) => element.style.getPropertyValue(name)));
    assert.deepEqual(actual, expected);
  };
  await page.locator('#zoom-in').click();
  await page.mouse.move(1200, 540);
  await assertGridPointer(1200, 540);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(1250, 560);
  await assertGridPointer(1250, 560);
  await page.mouse.up({ button: 'middle' });
  await page.locator('#board-header').hover();
  await glow.waitFor({ state: 'detached' });

  const simulate = page.locator('#open-simulation');
  await simulate.press('Enter');
  const arrival = page.getByRole('button', { name: /^Mese di arrivo(?:$|:)/ });
  const picker = page.getByRole('dialog', { name: 'Mese di arrivo' });
  const year = picker.locator('strong');
  const currentYear = 2026;
  assert.equal(await page.locator('#canvas-sim-start').inputValue(), '2026-06');
  assert.equal(await page.locator('#canvas-sim-start-picker').count(), 1);
  assert.equal(await arrival.evaluate((element) => element === element.ownerDocument.activeElement), true);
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
  await page.locator('#canvas-sim-options summary').press('Enter');
  await page.locator('#simulation-details').press('Enter');
  assert.equal(await page.locator('#projection-length').inputValue(), '8');
  assert.equal(await page.locator('#projection-month').inputValue(), '8');
  assert.match(await page.locator('#sim-panel-summary').textContent(), /^8 mesi/);
  await page.locator('#close-simulation').press('Enter');
  await page.locator('#close-simulation').waitFor({ state: 'hidden' });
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
  await backup.waitFor({ state: 'hidden' });
  assert.equal(await movedCard.evaluate((element) => element.style.left), editedPosition);
  await page.locator('#board-undo').click();
  assert.equal(await movedCard.evaluate((element) => element.style.left), changedPosition);
  await page.locator('#board-redo').click();
  assert.equal(await movedCard.evaluate((element) => element.style.left), editedPosition);
  await page.locator('#storage-state').getByText('Salvato nel browser', { exact: true }).waitFor();
  await page.reload();
  await page.locator('#root:not([inert])').waitFor({ state: 'attached' });
  assert.equal(await movedCard.evaluate((element) => element.style.left), editedPosition);

  const account = page.locator('.board-node[data-type="bank"]');
  const accountBalance = account.locator('.node-balance');
  const forecast = await accountBalance.textContent();
  await account.press('Enter');
  await page.getByText('Saldo rilevato', { exact: true }).click();
  await page.locator('#quick-observed-date').fill('2026-06-15');
  await page.locator('#quick-observed-balance').fill('1234,56');
  const observedMovements = page.locator('#quick-observed-movements');
  const movements = '2026-06-10; -12,50; Spesa demo\n2026-06-12; +50,00; Entrata demo';
  const saveObservation = page.getByRole('button', { name: 'Salva saldo e movimenti' });
  await observedMovements.fill('2026-06-99; -12,50; Spesa demo');
  await saveObservation.click();
  assert.equal(await observedMovements.getAttribute('aria-invalid'), 'true');
  await observedMovements.fill(movements);
  await observedMovements.dispatchEvent('change');
  await page.getByText('2 movimenti pronti.', { exact: true }).waitFor();
  await saveObservation.click();
  await page.locator('#quick-editor').waitFor({ state: 'hidden' });
  await page.locator('#storage-state').getByText('Salvato nel browser', { exact: true }).waitFor();
  await page.reload();
  await page.locator('#root:not([inert])').waitFor({ state: 'attached' });
  assert.equal(await accountBalance.textContent(), forecast);
  await account.press('Enter');
  await page.getByText('Saldo rilevato', { exact: true }).click();
  assert.equal(await page.locator('#quick-observed-date').inputValue(), '2026-06-15');
  assert.equal(await page.locator('#quick-observed-balance').inputValue(), '1234,56');
  assert.equal(await observedMovements.inputValue(), movements.replace('+50,00', '50,00'));
  const forecastAtSnapshot = page.locator('#quick-reconciliation-forecast');
  await forecastAtSnapshot.waitFor();
  const datedAmount = await forecastAtSnapshot.textContent();
  assert.doesNotMatch(datedAmount, /\/[my]/);
  assert.equal(forecast, datedAmount + '/m');
  assert.match(await page.locator('#quick-reconciliation-difference').textContent(), /84,56/);
  await page.locator('#quick-observed-date').fill('2026-05-15');
  await page.locator('#quick-observed-date').dispatchEvent('change');
  await page.getByText('La data è fuori dal periodo della simulazione.', { exact: true }).waitFor();
  await page.keyboard.press('Escape');

  const monthlyBalance = page.locator('.board-node[data-type="bank"] .node-balance');
  const expense = page.locator('.board-node[data-type="expense"]');
  const income = page.locator('.board-node[data-type="source"]');
  const expenseLink = page.getByRole('button', { name: 'Conto principale verso Spese mensili', exact: true });
  const incomeLink = page.getByRole('button', { name: 'Stipendio verso Conto principale', exact: true });
  const transferLink = page.getByRole('button', { name: /^Conto principale verso Conto deposito / }).locator('.edge-label');
  await expenseLink.waitFor();
  await incomeLink.waitFor();
  assert.equal(await expenseLink.locator('.edge-label').count(), 0);
  assert.equal(await incomeLink.locator('.edge-label').count(), 0);
  const transferLabel = await transferLink.textContent();
  const balanceCents = async () => Number((await monthlyBalance.textContent()).replace(/[^\d-]/g, ''));
  const initialBalance = await balanceCents();
  await expense.press('Enter');
  await page.locator('#quick-flow').fill('-1400');
  await page.locator('#quick-flow').press('Enter');
  await page.locator('#quick-editor').waitFor({ state: 'hidden' });
  assert.equal(await balanceCents(), initialBalance - 5_000);
  await page.locator('#storage-state').getByText('Salvato nel browser', { exact: true }).waitFor();
  await page.reload();
  await page.locator('#root:not([inert])').waitFor({ state: 'attached' });
  assert.equal(await balanceCents(), initialBalance - 5_000);
  await income.press('Enter');
  await page.locator('#quick-flow').fill('2450');
  await page.locator('#quick-flow').press('Enter');
  await page.locator('#quick-editor').waitFor({ state: 'hidden' });
  assert.equal(await balanceCents(), initialBalance);
  assert.equal(await expenseLink.locator('.edge-label').count(), 0);
  assert.equal(await incomeLink.locator('.edge-label').count(), 0);
  assert.equal(await transferLink.textContent(), transferLabel);

  const depositTransfer = page.getByRole('button', { name: /^Conto principale verso Conto deposito / });
  await depositTransfer.press('Enter');
  await page.locator('#quick-transfer-options summary').click();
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
  await page.locator('#root:not([inert])').waitFor({ state: 'attached' });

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
  await page.getByRole('button', { name: 'Proiezione Simulazione' }).waitFor();
  const panelHandle = page.locator('#sim-panel-handle');
  const taller = page.getByRole('button', { name: 'Aumenta altezza del pannello' });
  const shorter = page.getByRole('button', { name: 'Riduci altezza del pannello' });
  await taller.click();
  assert.equal(await panelHandle.getAttribute('aria-valuenow'), '45');
  await shorter.press('Enter');
  assert.equal(await panelHandle.getAttribute('aria-valuenow'), '40');
  await panelHandle.press('End');
  assert.equal(await taller.getAttribute('aria-disabled'), 'true');
  await panelHandle.press('Home');
  assert.equal(await shorter.getAttribute('aria-disabled'), 'true');
  await panelHandle.press('PageUp');
  await panelHandle.press('ArrowUp');
  const labeledEdge = page.locator('.edge-group').filter({ has: page.locator('.edge-label') }).first();
  const route = await labeledEdge.locator('title').textContent();
  const visibleAmount = (await labeledEdge.locator('.edge-label').textContent()).replace(/\s+/g, ' ');
  assert.equal(await labeledEdge.and(page.getByRole('button', { name: route + ' ' + visibleAmount, exact: true })).count(), 1);
  await page.locator('#toggle-privacy').press('Enter');
  await page.locator('#toggle-privacy .cf-icon-eye-slash').waitFor();
  assert.equal(await labeledEdge.locator('.edge-label').textContent(), '••••');
  assert.equal(await labeledEdge.and(page.getByRole('button', { name: route + ' ••••', exact: true })).count(), 1);
  await page.locator('#toggle-privacy').press('Enter');
  assert.equal(await page.locator('time#projection-start').getAttribute('datetime'), '2026-06');
  assert.equal(await page.locator('#projection-start-picker').count(), 0);
  await page.locator('#projection-length').press('Enter');
  assert.equal(await page.locator('time#projection-start').getAttribute('datetime'), '2026-06');
  for (const reducedMotion of ['no-preference', 'reduce']) {
    await page.emulateMedia({ reducedMotion });
    const animated = await page.evaluate(async () => {
      const doc = globalThis.document;
      const { mountBoardCards, mountBoardEdges } = await import(new URL('public/cashflow.js', doc.baseURI).href);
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
      const article = cards.querySelector('article');
      const path = edges.querySelector('.board-edge');
      const sample = () => ({
        transform: globalThis.getComputedStyle(article).transform,
        dash: path.style.strokeDasharray || path.getAttribute('stroke-dasharray'),
        nodeAnims: article.getAnimations().length,
        edgeAnims: path.getAnimations().length,
      });
      const before = sample();
      await new Promise((resolve) => { globalThis.setTimeout(resolve, 90); });
      const after = sample();
      const anims = article.getAnimations().map((animation) => ({
        play: animation.playState,
        frames: animation.effect?.getKeyframes?.(),
      }));
      fixture.remove();
      return { before, after, anims };
    });
    if (reducedMotion === 'reduce') {
      assert.equal(animated.before.transform, 'none', reducedMotion);
      assert.equal(animated.before.dash, null, reducedMotion);
      assert.equal(animated.after.dash, null, reducedMotion);
      assert.equal(animated.before.edgeAnims, 0, reducedMotion);
      assert.ok(animated.before.nodeAnims > 0, reducedMotion);
      assert.equal(animated.anims.some((animation) => animation.frames?.some((frame) => frame.transform)), false, reducedMotion);
    } else {
      const scale = animated.anims.find((animation) => animation.frames?.some((frame) => String(frame.transform || '').includes('scale')));
      assert.ok(scale, reducedMotion);
      assert.match(String(scale.frames[0].transform), /scale\(0\.96\)/, reducedMotion);
      assert.match(String(scale.frames.at(-1).transform), /scale\(1\)/, reducedMotion);
      assert.equal(animated.before.dash, '0 1', reducedMotion);
      assert.notEqual(animated.after.dash, animated.before.dash, reducedMotion);
    }
  }
  const panelGap = async (label) => {
    await page.waitForTimeout(320);
    const gap = await page.evaluate(() => {
      const rect = globalThis.document.getElementById('simulation').getBoundingClientRect();
      return Math.round((globalThis.innerHeight - rect.bottom) * 10) / 10;
    });
    assert.ok(Math.abs(gap) <= 2, label + ' leaves the simulation panel ' + gap + 'px above the viewport');
  };
  await panelGap('open');
  const settleMotion = () => page.evaluate(() => new Promise((resolve) => {
    globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve));
  }));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await settleMotion();
  await page.locator('#close-simulation').click();
  await page.locator('#simulation').waitFor({ state: 'detached' });
  await page.locator('#open-table').click();
  await panelGap('reopen');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await settleMotion();
  await page.locator('#close-simulation').click();
  await page.waitForTimeout(40);
  await page.locator('#simulation').waitFor({ state: 'detached' });
  await page.locator('#open-table').click();
  await panelGap('reopen again');
  await page.locator('#close-simulation').click();
  await page.locator('#scenario-options').click();
  await page.locator('#scenario-copy').click();
  await page.locator('#scenario-name').fill('Variante demo');
  await page.locator('#scenario-save').click();
  await page.getByRole('tab', { name: 'Variante demo' }).and(page.locator('[aria-selected="true"]')).waitFor();
  const variantTab = page.getByRole('tab', { name: 'Variante demo' });
  await page.locator('#scenario-options').click();
  await page.locator('#scenario-delete').click();
  await variantTab.waitFor({ state: 'detached' });
  await page.locator('#board-undo').click();
  await variantTab.waitFor();
  await page.locator('#board-redo').click();
  await variantTab.waitFor({ state: 'detached' });
  await page.locator('#board-undo').click();
  await variantTab.and(page.locator('[aria-selected="true"]')).waitFor();
  await page.reload();
  await page.locator('#root:not([inert])').waitFor({ state: 'attached' });
  await page.locator('#open-table').click();
  await page.getByText('Confronto con il riferimento').click();
  assert.match(await page.locator('#scenario-comparison-caption').textContent(), /^Demo · /);
  const totals = page.locator('#scenario-comparison-rows tr').last();
  const [reference, variant, difference] = await totals.locator('td').allTextContents();
  assert.equal(reference, variant);
  assert.match(difference, /^0,00/);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(async () => {
    const store = globalThis.__cashflowStore;
    const stats = (samples) => {
      const sorted = [...samples].sort((a, b) => a - b);
      const pick = (quantile) => sorted[Math.min(sorted.length - 1, Math.floor(quantile * (sorted.length - 1)))];
      return {
        n: sorted.length,
        median: Number(pick(0.5).toFixed(2)),
        p95: Number(pick(0.95).toFixed(2)),
        max: Number(sorted.at(-1).toFixed(2)),
      };
    };
    const frames = (ms, step) => new Promise((resolve) => {
      const gaps = [];
      const work = [];
      let last = performance.now();
      const start = last;
      const tick = (now) => {
        const began = performance.now();
        step?.(now);
        work.push(performance.now() - began);
        gaps.push(now - last);
        last = now;
        if (now - start < ms) globalThis.requestAnimationFrame(tick);
        else resolve({ gaps: stats(gaps.slice(1)), work: stats(work.slice(1)) });
      };
      globalThis.requestAnimationFrame(tick);
    });
    await frames(120, () => {
      const camera = store.getCamera();
      store.setCamera({ ...camera, x: camera.x - 4, y: camera.y - 2 }, false);
    });
    store.closePanel();
    store.seedPerformanceBoard(50);
    // Paint and pan once before the trace. The first frames after 50 nodes
    // land are a cold raster; the gate measures the steady pan.
    await frames(240, () => {
      const camera = store.getCamera();
      store.setCamera({ ...camera, x: camera.x - 8, y: camera.y - 4 }, false);
    });
    return { seeded: true };
  });
  const traceEvents = [];
  const tracer = await page.context().newCDPSession(page);
  tracer.on('Tracing.dataCollected', (payload) => traceEvents.push(...payload.value));
  let traceComplete;
  const traceDone = new Promise((resolve) => { traceComplete = resolve; });
  tracer.on('Tracing.tracingComplete', () => traceComplete());
  await tracer.send('Tracing.start', {
    traceConfig: {
      recordMode: 'recordContinuously',
      includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame'],
    },
  });
  const pan = await page.evaluate(async () => {
    const store = globalThis.__cashflowStore;
    const stats = (samples) => {
      const sorted = [...samples].sort((a, b) => a - b);
      const pick = (quantile) => sorted[Math.min(sorted.length - 1, Math.floor(quantile * (sorted.length - 1)))];
      return { n: sorted.length, median: Number(pick(0.5).toFixed(2)), p95: Number(pick(0.95).toFixed(2)), max: Number(sorted.at(-1).toFixed(2)) };
    };
    const samples = [];
    const work = [];
    await new Promise((resolve) => {
      let last = performance.now();
      const start = last;
      const tick = (now) => {
        const began = performance.now();
        const camera = store.getCamera();
        store.setCamera({ ...camera, x: camera.x - 8, y: camera.y - 4 }, false);
        work.push(performance.now() - began);
        samples.push(now - last);
        last = now;
        if (now - start < 480) globalThis.requestAnimationFrame(tick);
        else resolve();
      };
      globalThis.requestAnimationFrame(tick);
    });
    return { gaps: stats(samples.slice(1)), work: stats(work.slice(1)) };
  });
  await tracer.send('Tracing.end');
  await traceDone;
  await tracer.detach();
  const rest = await page.evaluate(async () => {
    const store = globalThis.__cashflowStore;
    const stats = (samples) => {
      const sorted = [...samples].sort((a, b) => a - b);
      const pick = (quantile) => sorted[Math.min(sorted.length - 1, Math.floor(quantile * (sorted.length - 1)))];
      return { n: sorted.length, median: Number(pick(0.5).toFixed(2)), p95: Number(pick(0.95).toFixed(2)), max: Number(sorted.at(-1).toFixed(2)) };
    };
    const frames = (ms) => new Promise((resolve) => {
      const gaps = [];
      const work = [];
      let last = performance.now();
      const start = last;
      const tick = (now) => {
        work.push(0);
        gaps.push(now - last);
        last = now;
        if (now - start < ms) globalThis.requestAnimationFrame(tick);
        else resolve({ gaps: stats(gaps.slice(1)), work: stats(work.slice(1)) });
      };
      globalThis.requestAnimationFrame(tick);
    });
    store.introduceMeasuredNode();
    const create = await frames(320);
    store.nudgeMeasuredBalance();
    const roll = await frames(320);
    return { create, roll, nodes: store.getSnapshot().board.nodes.length };
  });
  const scripting = new Set(['FunctionCall', 'EvaluateScript', 'EventDispatch', 'TimerFire', 'FireAnimationFrame', 'RunMicrotasks', 'V8.Execute']);
  const rendering = new Set(['Layout', 'UpdateLayoutTree', 'RecalculateStyles', 'HitTest', 'ScheduleStyleRecalculation']);
  const painting = new Set(['Paint', 'PaintImage', 'RasterTask', 'CompositeLayers', 'UpdateLayer', 'UpdateLayerTree', 'PrePaint']);
  const begins = traceEvents.filter((event) => event.name === 'BeginFrame' && event.ph === 'I');
  const slices = traceEvents.filter((event) => event.ph === 'X' && event.dur);
  const sumDur = (names, start, end) => slices.filter((event) => names.has(event.name) && event.ts >= start && event.ts < end).reduce((total, event) => total + event.dur, 0) / 1000;
  const frameCosts = [];
  for (let index = 0; index < begins.length - 1; index += 1) {
    const start = begins[index].ts;
    const end = begins[index + 1].ts;
    const script = sumDur(scripting, start, end);
    const render = sumDur(rendering, start, end);
    const paint = sumDur(painting, start, end);
    frameCosts.push({ gap: (end - start) / 1000, total: script + render + paint });
  }
  const traceStats = (values) => {
    const sorted = [...values].sort((a, b) => a - b);
    const pick = (quantile) => sorted[Math.min(sorted.length - 1, Math.floor(quantile * (sorted.length - 1)))];
    return { n: sorted.length, p95: Number(pick(0.95).toFixed(2)), max: Number(sorted.at(-1).toFixed(2)) };
  };
  const trace = {
    frames: frameCosts.length,
    gap: traceStats(frameCosts.map((frame) => frame.gap)),
    cost: traceStats(frameCosts.map((frame) => frame.total)),
  };
  console.log('Frame times (ms) with ' + rest.nodes + ' nodes. pan rAF:', JSON.stringify(pan), 'create/roll:', JSON.stringify(rest), 'trace:', JSON.stringify(trace));
  assert.ok(trace.frames >= 10, 'trace recorded ' + trace.frames + ' frames');
  assert.ok(trace.gap.p95 <= 16.7, 'pan BeginFrame p95 ' + trace.gap.p95 + 'ms vs 16.7');
  assert.ok(trace.cost.p95 <= 16.7, 'pan script+render+paint p95 ' + trace.cost.p95 + 'ms vs 16.7');
  for (const [name, sample] of [['pan', pan], ['create', rest.create], ['roll', rest.roll]]) {
    assert.ok(sample.work.p95 <= 16.7, name + ' work p95 ' + sample.work.p95 + 'ms vs 16.7');
  }
  assert.deepEqual(errors, []);
  console.log('Chromium: scenario navigation, node movement, edge editor, grid pointer, simulation month picker, backup, projection table and motion.');
} finally {
  await browser?.close();
  server.kill();
}

async function checkTabConflict(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  context.setDefaultTimeout(8000);
  try {
    const first = await context.newPage();
    await first.goto(url);
    await first.getByRole('tab', { name: 'Demo', exact: true }).click();
    const card = (page) => page.locator('.board-node').first();
    const position = (page) => card(page).evaluate((node) => parseFloat(node.style.left));
    await card(first).waitFor();
    const second = await context.newPage();
    await second.goto(url);
    const start = await position(second);
    await card(first).press('ArrowRight');
    await first.locator('#storage-state').getByText('Salvato nel browser').waitFor();
    const saved = await position(first);
    assert.notEqual(saved, start);

    await card(second).press('ArrowLeft');
    const notice = second.locator('.conflict-notice');
    await notice.waitFor();
    assert.match(await notice.innerText(), /altra scheda/);
    await card(second).press('ArrowLeft');
    const local = await position(second);
    assert.notEqual(local, saved);
    const download = second.waitForEvent('download');
    await notice.getByRole('button', { name: 'Scarica copia' }).press('Enter');
    const backup = JSON.parse(await readFile(await (await download).path(), 'utf8'));
    const id = await card(second).getAttribute('data-id');
    assert.equal(backup.board.nodes.find((node) => node.id === id).x, local);
    await first.reload();
    assert.equal(await position(first), saved);
    const dialog = second.waitForEvent('dialog');
    await second.close({ runBeforeUnload: true });
    const warning = await dialog;
    assert.equal(warning.type(), 'beforeunload');
    await warning.dismiss();
    assert.equal(await position(second), local);
    await notice.waitFor();
  } finally {
    await context.close();
  }
}
