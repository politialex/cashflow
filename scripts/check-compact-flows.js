import assert from 'node:assert/strict';

export async function checkCompactFlows(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(8000);
  try {
    await page.clock.setFixedTime(new Date('2026-06-15T12:00:00Z'));
    await page.goto(url);
    await page.locator('#root:not([inert])').waitFor({ state: 'attached' });
    const press = (selector) => page.locator(selector).press('Enter');
    const add = async (type) => {
      await press('#add-node');
      await press('#new-node-form button[value="' + type + '"]');
    };
    const current = () => page.evaluate(() => globalThis.__cashflowStore.getSnapshot().board);
    const cost = page.locator('.board-node[data-type="expense"]');
    const bank = page.locator('.board-node[data-type="bank"]');
    await add('bank');
    await page.locator('#quick-opening').fill('3.000,00 €');
    await press('#quick-opening');
    assert.match(await bank.locator('.node-caption').innerText(), /Saldo iniziale/);
    assert.doesNotMatch(await bank.locator('.node-balance').textContent(), /\/[my]/);
    await add('expense');
    const controls = page.locator('#quick-node-fields :is(input,select,textarea):visible');
    assert.deepEqual(await controls.evaluateAll((items) => items.map((item) => item.id)),
      ['quick-name', 'quick-type', 'quick-flow', 'quick-schedule']);
    assert.equal(await page.locator('#quick-type').inputValue(), 'expense');
    assert.deepEqual(await page.locator('#quick-schedule option').allTextContents(), ['Mensile', 'Annuale']);
    await page.locator('#quick-name').fill('Assicurazione demo');
    await page.locator('#quick-flow').fill('960');
    await page.locator('#quick-schedule').press('End');
    await press('#quick-flow');
    await press('#add-transfer');
    await bank.press('Enter');
    await cost.press('Enter');
    const balance = bank.locator('.node-balance');
    const nominal = cost.locator('.node-balance');
    assert.match(await nominal.textContent(), /960,00.*€\/y/);
    assert.match(await balance.textContent(), /2\.?920,00/);
    assert.match(await balance.textContent(), /€\/m/);
    assert.match(await bank.getAttribute('aria-description'), /Disponibilità mensile/);
    assert.match(await cost.getAttribute('aria-description'), /Importo annuale/);
    const original = await current();
    for (const [code, symbol] of [['USD', '$'], ['GBP', '£'], ['EUR', '€']]) {
      await press('#open-currency');
      await page.locator('#display-currency').selectOption(code);
      if (code !== 'EUR') await page.locator('#currency-rate').fill('1,25');
      await press('#currency-form button[type="submit"]');
      assert.ok((await balance.textContent()).endsWith(symbol + '/m'));
      assert.ok((await nominal.textContent()).endsWith(symbol + '/y'));
    }
    assert.deepEqual(await current(), original);
    await press('#toggle-privacy');
    assert.equal(await bank.getAttribute('aria-description'), 'Importo nascosto');
    assert.doesNotMatch(await balance.textContent(), /\d|\/[my]/);
    assert.doesNotMatch(await nominal.textContent(), /\d|\/[my]/);
    await press('#toggle-privacy');
    await press('#open-simulation');
    assert.equal(await page.locator('#canvas-sim-start').inputValue(), '2026-06');
    const choose = async (id, month, next = false) => {
      await press(id + '-picker');
      const picker = page.locator('.month-picker[open]');
      if (next) await picker.getByRole('button', { name: 'Anno successivo' }).press('Enter');
      await picker.getByRole('button', { name: month, exact: true }).press('Enter');
    };
    await choose('#canvas-sim-start', 'settembre', true);
    assert.equal(await page.locator('#canvas-sim-start').inputValue(), '2027-09');
    await choose('#canvas-target-0', 'settembre');
    assert.match(await balance.textContent(), /2\.?040,00/);
    assert.doesNotMatch(await balance.textContent(), /\/[my]/);
    assert.match(await bank.locator('.node-caption').innerText(), /2027-09/);
    await choose('#canvas-target-0', 'agosto', true);
    assert.match(await balance.textContent(), /2\.?040,00/);
    await choose('#canvas-target-0', 'settembre');
    assert.match(await balance.textContent(), /1\.?080,00/);
    await press('#close-canvas-simulation');
    const saved = await current();
    await press('#open-backup');
    const download = page.waitForEvent('download');
    await press('#export-backup');
    const path = await (await download).path();
    await page.keyboard.press('Escape');
    await cost.press('Enter');
    await press('#quick-delete');
    await press('#open-backup');
    await page.locator('#backup-file').setInputFiles(path);
    await page.getByText('Backup valido.', { exact: true }).waitFor();
    await press('#restore-backup');
    await page.locator('#backup:popover-open').waitFor({ state: 'hidden' });
    assert.deepEqual(await current(), saved);
    await page.locator('#storage-state').getByText('Salvato nel browser', { exact: true }).waitFor();
    await page.reload();
    await cost.press('Enter');
    assert.equal(await page.locator('#quick-schedule').inputValue(), 'annual');
    await page.keyboard.press('Escape');
    await cost.press('Alt+Enter');
    await page.locator('#quick-schedule').selectOption('once');
    await page.locator('#quick-schedule-start').fill('2029-05');
    await press('#close-quick-editor');
    assert.doesNotMatch(await nominal.textContent(), /\/[my]/);
    assert.equal(await cost.locator('.node-caption').innerText(), 'Una tantum');
    await cost.press('Enter');
    await press('#quick-name');
    assert.equal((await current()).transfers[0].schedule.startDate, '2029-05-01');
    await add('source');
    assert.equal(await page.locator('#quick-type').inputValue(), 'source');
    await press('#quick-name');
    assert.match(await page.locator('.board-node[data-type="source"] .node-balance').textContent(), /€\/m/);
    console.log('Chromium: compact flows, annual 960, simulation start, privacy, backup and one-off.');
  } finally {
    await page.close();
  }
}
