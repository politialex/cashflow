import assert from 'node:assert/strict';
import test from 'node:test';
import { parseDecimal, toCents } from '../src/board-geometry.js';

test('gli importi della board tornano in centesimi senza cambiare i tassi', () => {
  const euro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
  for (const cents of [0, 1, -123456, 999999999]) {
    assert.equal(toCents(euro.format(cents / 100), 'Saldo', true), cents);
  }
  for (const raw of ['1.234,56', '1234.56', '1234,56', '+1.234,56 €']) {
    assert.equal(toCents(raw, 'Saldo'), 123456);
  }
  assert.equal(parseDecimal('1.234', 'Tasso', 0, 100, 4), 1.234);
});

test('rifiuta importi ambigui o non validi senza esporli nel messaggio', () => {
  for (const raw of ['1.234', '1,234', '12.34,56', '1,234.56', '1.234,567', '••••', '10.000.000,00', '-1.234,56 €']) {
    assert.throws(() => toCents(raw, 'Saldo'), error => error instanceof RangeError && !error.message.includes(raw));
  }
});
