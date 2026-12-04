export const POPULAR_CURRENCIES = [
  { code: 'USD', name: 'Доллар США', symbol: '$' },
  { code: 'EUR', name: 'Евро', symbol: '€' },
  { code: 'KGS', name: 'Кыргызский сом', symbol: 'сом' },
  { code: 'KZT', name: 'Казахстанский тенге', symbol: '₸' },
  { code: 'RUB', name: 'Российский рубль', symbol: '₽' },
  { code: 'GBP', name: 'Фунт стерлингов', symbol: '£' },
  { code: 'CNY', name: 'Китайский юань', symbol: '¥' },
  { code: 'JPY', name: 'Японская иена', symbol: '¥' },
  { code: 'TRY', name: 'Турецкая лира', symbol: '₺' },
  { code: 'CHF', name: 'Швейцарский франк', symbol: 'CHF' },
  { code: 'UZS', name: 'Узбекский сум', symbol: 'сум' },
  { code: 'AED', name: 'Дирхам ОАЭ', symbol: 'د.إ' },
];

export const WATCHLIST_CODES = ['EUR', 'KGS', 'KZT', 'RUB', 'GBP', 'CNY', 'JPY', 'TRY'];

const currencyNamesFormatter =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['ru'], { type: 'currency' })
    : null;

export function getCurrencyInfo(code) {
  const upper = String(code || 'USD').toUpperCase();
  const popular = POPULAR_CURRENCIES.find((item) => item.code === upper);
  if (popular) {
    return popular;
  }

  const fullName = currencyNamesFormatter ? currencyNamesFormatter.of(upper) : upper;
  return {
    code: upper,
    name: fullName && fullName !== upper ? fullName : `Валюта ${upper}`,
    symbol: upper,
  };
}

export function parseAmount(raw) {
  const text = String(raw || '').trim().replaceAll(' ', '').replaceAll(',', '.');
  if (!text) {
    return { valid: false, value: 0, error: 'Введите сумму для конвертации.' };
  }

  if (!/^-?\d*(\.\d*)?$/.test(text)) {
    return { valid: false, value: 0, error: 'Введите корректное число.' };
  }

  const num = Number(text);
  if (!Number.isFinite(num) || num <= 0) {
    return { valid: false, value: 0, error: 'Сумма должна быть больше 0.' };
  }

  if (num > 1_000_000_000_000) {
    return { valid: false, value: 0, error: 'Сумма превышает допустимый лимит.' };
  }

  return { valid: true, value: num, error: '' };
}

export function convertCurrency(amount, rate) {
  if (!Number.isFinite(amount) || !Number.isFinite(rate) || amount <= 0 || rate <= 0) {
    return 0;
  }
  return amount * rate;
}

export function getInverseRate(rate) {
  if (!Number.isFinite(rate) || rate <= 0) {
    return 0;
  }
  return 1 / rate;
}

export function formatMoney(value) {
  if (!Number.isFinite(value)) return '0,00';
  const abs = Math.abs(value);
  const digits = abs > 0 && abs < 1 ? 4 : 2;
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatRate(rate) {
  if (!Number.isFinite(rate) || rate <= 0) return '—';
  if (rate >= 100) return rate.toFixed(2);
  if (rate >= 1) return rate.toFixed(4);
  return rate.toFixed(6);
}

export function calculateStats(points) {
  if (!Array.isArray(points) || points.length === 0) {
    return null;
  }

  let min = Infinity;
  let max = -Infinity;
  let sum = 0;

  for (const point of points) {
    if (!Number.isFinite(point.rate)) return null;
    if (point.rate < min) min = point.rate;
    if (point.rate > max) max = point.rate;
    sum += point.rate;
  }

  const first = points[0].rate;
  const latest = points[points.length - 1].rate;
  const avg = sum / points.length;
  const changePct = first > 0 ? ((latest - first) / first) * 100 : 0;

  return { min, max, avg, latest, changePct };
}
