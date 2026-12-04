import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAmount,
  convertCurrency,
  getInverseRate,
  formatMoney,
  formatRate,
  calculateStats,
  getCurrencyInfo,
} from './currencyUtils.js';

test('parseAmount validates positive amounts and catches invalid input', () => {
  assert.deepEqual(parseAmount('1000'), { valid: true, value: 1000, error: '' });
  assert.deepEqual(parseAmount('250,5'), { valid: true, value: 250.5, error: '' });
  assert.equal(parseAmount('').valid, false);
  assert.equal(parseAmount('0').valid, false);
  assert.equal(parseAmount('-12').valid, false);
  assert.equal(parseAmount('abc').valid, false);
});

test('convertCurrency and getInverseRate calculate accurately', () => {
  assert.equal(convertCurrency(100, 87.5), 8750);
  assert.equal(convertCurrency(0, 87.5), 0);
  assert.equal(getInverseRate(2), 0.5);
  assert.equal(getInverseRate(0), 0);
});

test('formatMoney and formatRate format numbers cleanly', () => {
  assert.equal(formatMoney(1234.56).replace(/\s/g, ' '), '1 234,56');
  assert.equal(formatMoney(0.25678), '0,2568');
  assert.equal(formatRate(87.43935), '87.4394');
  assert.equal(formatRate(0.924132), '0.924132');
});

test('calculateStats computes min, max, avg, latest, and changePct', () => {
  assert.equal(calculateStats([]), null);
  const stats = calculateStats([
    { date: '2026-11-01', rate: 0.9 },
    { date: '2026-11-15', rate: 0.99 },
  ]);
  assert.ok(stats);
  assert.equal(stats.min, 0.9);
  assert.equal(stats.max, 0.99);
  assert.ok(Math.abs(stats.changePct - 10) < 1e-9);
});

test('getCurrencyInfo resolves Russian names and ISO codes', () => {
  assert.equal(getCurrencyInfo('kgs').symbol, 'сом');
  assert.equal(getCurrencyInfo('USD').name, 'Доллар США');
  assert.equal(getCurrencyInfo('CAD').code, 'CAD');
});
