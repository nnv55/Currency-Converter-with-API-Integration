import {
  POPULAR_CURRENCIES,
  WATCHLIST_CODES,
  calculateStats,
  convertCurrency,
  formatMoney,
  formatRate,
  getCurrencyInfo,
  getInverseRate,
  parseAmount,
} from './currencyUtils.js';

const STORAGE_KEY = 'meridian_fx_history_js_v1';
const ECB_CURRENCIES = new Set([
  'AUD', 'BGN', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'EUR', 'GBP',
  'HKD', 'HUF', 'IDR', 'ILS', 'INR', 'ISK', 'JPY', 'KRW', 'MXN', 'MYR',
  'NOK', 'NZD', 'PHP', 'PLN', 'RON', 'SEK', 'SGD', 'THB', 'TRY', 'USD', 'ZAR',
]);

// Состояние приложения
const state = {
  amountText: '1000',
  fromCode: 'USD',
  toCode: 'EUR',
  days: 30,
  rates: {},
  updatedAtUtc: '',
  history: loadHistory(),
};

// Элементы DOM
const els = {
  refreshBtn: document.getElementById('refresh-btn'),
  apiStatus: document.getElementById('api-status'),
  errorBanner: document.getElementById('error-banner'),
  amountLabel: document.getElementById('amount-label'),
  amountPrefix: document.getElementById('amount-prefix'),
  amountBox: document.getElementById('amount-box'),
  amountInput: document.getElementById('amount-input'),
  amountError: document.getElementById('amount-error'),
  fromSelect: document.getElementById('from-currency'),
  toSelect: document.getElementById('to-currency'),
  swapBtn: document.getElementById('swap-btn'),
  resultSource: document.getElementById('result-source'),
  convertedValue: document.getElementById('converted-value'),
  convertedCode: document.getElementById('converted-code'),
  convertedName: document.getElementById('converted-name'),
  unitRateLine: document.getElementById('unit-rate-line'),
  copyBtn: document.getElementById('copy-btn'),
  saveBtn: document.getElementById('save-btn'),
  presetBtns: document.querySelectorAll('.preset-btn'),
  segBtns: document.querySelectorAll('.seg-btn'),
  trendPairLabel: document.getElementById('trend-pair-label'),
  trendSummary: document.getElementById('trend-summary'),
  trendSpot: document.getElementById('trend-spot'),
  trendChange: document.getElementById('trend-change'),
  trendChartWrap: document.getElementById('trend-chart-wrap'),
  trendSvg: document.getElementById('trend-svg'),
  chartDateStart: document.getElementById('chart-date-start'),
  chartDateMid: document.getElementById('chart-date-mid'),
  chartDateEnd: document.getElementById('chart-date-end'),
  trendFallback: document.getElementById('trend-fallback'),
  trendFallbackText: document.getElementById('trend-fallback-text'),
  trendStats: document.getElementById('trend-stats'),
  statMin: document.getElementById('stat-min'),
  statMax: document.getElementById('stat-max'),
  statAvg: document.getElementById('stat-avg'),
  crossSubtitle: document.getElementById('cross-subtitle'),
  crossList: document.getElementById('cross-rates-list'),
  historyEmpty: document.getElementById('history-empty'),
  historyList: document.getElementById('history-list'),
  clearHistoryBtn: document.getElementById('clear-history-btn'),
};

function loadHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function persistHistory() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.history));
  } catch {
    // Игнорируем ошибки хранилища
  }
}

function showError(message) {
  if (!message) {
    els.errorBanner.classList.add('hidden');
    els.errorBanner.textContent = '';
  } else {
    els.errorBanner.textContent = message;
    els.errorBanner.classList.remove('hidden');
  }
}

function populateCurrencySelects(codes) {
  const popularCodes = POPULAR_CURRENCIES.map((c) => c.code).filter((c) => codes.includes(c));
  const otherCodes = codes
    .filter((c) => !popularCodes.includes(c))
    .sort((a, b) => a.localeCompare(b));

  const buildOptions = (selectedCode) => {
    const fragment = document.createDocumentFragment();

    const popularGroup = document.createElement('optgroup');
    popularGroup.label = 'Популярные валюты';
    for (const code of popularCodes) {
      const info = getCurrencyInfo(code);
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = `${code} — ${info.name}`;
      if (code === selectedCode) opt.selected = true;
      popularGroup.appendChild(opt);
    }
    fragment.appendChild(popularGroup);

    const allGroup = document.createElement('optgroup');
    allGroup.label = 'Все валюты';
    for (const code of otherCodes) {
      const info = getCurrencyInfo(code);
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = `${code} — ${info.name}`;
      if (code === selectedCode) opt.selected = true;
      allGroup.appendChild(opt);
    }
    fragment.appendChild(allGroup);

    return fragment;
  };

  els.fromSelect.innerHTML = '';
  els.fromSelect.appendChild(buildOptions(state.fromCode));

  els.toSelect.innerHTML = '';
  els.toSelect.appendChild(buildOptions(state.toCode));
}

async function fetchLiveRates(base) {
  els.refreshBtn.disabled = true;
  els.refreshBtn.textContent = 'Обновление...';
  showError('');

  try {
    const response = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`);
    if (!response.ok) {
      throw new Error(`Ошибка ExchangeRate-API: HTTP ${response.status}`);
    }

    const data = await response.json();
    if (data.result !== 'success' || !data.rates) {
      throw new Error('Не удалось получить курсы валют от API.');
    }

    state.rates = data.rates;
    state.updatedAtUtc = data.time_last_update_utc || '';

    const allCodes = Object.keys(state.rates);
    populateCurrencySelects(allCodes);

    const formattedDate = state.updatedAtUtc
      ? new Date(state.updatedAtUtc).toLocaleString('ru-RU', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : 'Обновлено только что';
    els.apiStatus.textContent = `ExchangeRate-API · ${formattedDate}`;

    updateConversionUI();
    renderCrossRates();
  } catch (err) {
    showError(err instanceof Error ? err.message : 'Сетевая ошибка при загрузке курсов.');
    els.apiStatus.textContent = 'Не удалось загрузить курсы';
  } finally {
    els.refreshBtn.disabled = false;
    els.refreshBtn.textContent = 'Обновить курсы';
  }
}

async function fetchHistoricalTrend() {
  const base = state.fromCode;
  const target = state.toCode;
  const days = state.days;

  els.trendPairLabel.textContent = `${base}/${target}`;

  if (base === target) {
    renderTrendFallback(`Выберите две разные валюты, чтобы увидеть динамику ${base}.`);
    return;
  }

  if (!ECB_CURRENCIES.has(base) || !ECB_CURRENCIES.has(target)) {
    renderTrendFallback(
      `Исторический график ЕЦБ для пары ${base}/${target} не публикуется. Конвертация выше работает по всем 166 валютам.`
    );
    return;
  }

  const end = new Date();
  const start = new Date(end.getTime() - days * 86400 * 1000);
  const startStr = start.toISOString().slice(0, 10);
  const endStr = end.toISOString().slice(0, 10);

  try {
    const url = `https://api.frankfurter.dev/v1/${startStr}..${endStr}?base=${encodeURIComponent(base)}&symbols=${encodeURIComponent(target)}`;
    const response = await fetch(url);

    if (response.status === 404 || response.status === 422) {
      renderTrendFallback(
        `Исторический график ЕЦБ для пары ${base}/${target} не публикуется. Конвертация выше работает по всем 166 валютам.`
      );
      return;
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    const points = Object.entries(data.rates || {})
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, dayRates]) => ({ date, rate: dayRates[target] }))
      .filter((pt) => typeof pt.rate === 'number' && Number.isFinite(pt.rate));

    if (points.length < 2) {
      renderTrendFallback(`Недостаточно данных для графика по паре ${base}/${target}.`);
      return;
    }

    renderTrendChart(points, base, target, days);
  } catch {
    renderTrendFallback(`Не удалось загрузить исторический график для пары ${base}/${target}.`);
  }
}

function renderTrendFallback(message) {
  els.trendChartWrap.classList.add('hidden');
  els.trendStats.classList.add('hidden');
  els.trendSummary.classList.add('hidden');
  els.trendFallbackText.textContent = message;
  els.trendFallback.classList.remove('hidden');
}

function renderTrendChart(points, base, target, days) {
  const stats = calculateStats(points);
  if (!stats) {
    renderTrendFallback('Нет данных для построения графика.');
    return;
  }

  els.trendFallback.classList.add('hidden');
  els.trendChartWrap.classList.remove('hidden');
  els.trendStats.classList.remove('hidden');
  els.trendSummary.classList.remove('hidden');

  els.trendSpot.textContent = `1 ${base} = ${formatRate(stats.latest)} ${target}`;
  const sign = stats.changePct >= 0 ? '+' : '';
  els.trendChange.textContent = `${sign}${stats.changePct.toFixed(2)}% (${days}Д)`;
  els.trendChange.className = `trend-change ${stats.changePct >= 0 ? 'up' : 'down'}`;

  els.statMin.textContent = formatRate(stats.min);
  els.statMax.textContent = formatRate(stats.max);
  els.statAvg.textContent = formatRate(stats.avg);

  const width = 640;
  const height = 200;
  const padX = 10;
  const padY = 18;
  const span = stats.max - stats.min || stats.max * 0.01 || 0.0001;

  const coords = points.map((pt, idx) => {
    const x = padX + (idx / (points.length - 1)) * (width - padX * 2);
    const y = height - padY - ((pt.rate - stats.min) / span) * (height - padY * 2);
    return { x, y };
  });

  const linePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const last = coords[coords.length - 1];
  const first = coords[0];
  const areaPath = `M ${first.x.toFixed(1)} ${height} L ${coords
    .map((c) => `${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' L ')} L ${last.x.toFixed(1)} ${height} Z`;

  els.trendSvg.innerHTML = `
    <defs>
      <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0f766e" stop-opacity="0.18" />
        <stop offset="100%" stop-color="#0f766e" stop-opacity="0.0" />
      </linearGradient>
    </defs>
    <line x1="0" y1="50" x2="${width}" y2="50" stroke="#e2e8f0" stroke-dasharray="3 3" />
    <line x1="0" y1="100" x2="${width}" y2="100" stroke="#e2e8f0" stroke-dasharray="3 3" />
    <line x1="0" y1="150" x2="${width}" y2="150" stroke="#e2e8f0" stroke-dasharray="3 3" />
    <path d="${areaPath}" fill="url(#trendGrad)" />
    <polyline fill="none" stroke="#0f766e" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${linePoints}" />
    <circle cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="4.5" fill="#0f766e" stroke="#ffffff" stroke-width="2" />
  `;

  els.chartDateStart.textContent = points[0].date;
  els.chartDateMid.textContent = points[Math.floor(points.length / 2)].date;
  els.chartDateEnd.textContent = points[points.length - 1].date;
}

function updateConversionUI() {
  const fromInfo = getCurrencyInfo(state.fromCode);
  const toInfo = getCurrencyInfo(state.toCode);
  const parsed = parseAmount(state.amountText);
  const rate = state.fromCode === state.toCode ? 1 : state.rates[state.toCode];

  els.amountLabel.textContent = `Сумма (${fromInfo.code})`;
  els.amountPrefix.textContent = fromInfo.symbol;

  els.presetBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.amount === state.amountText.trim());
  });

  if (!parsed.valid) {
    els.amountBox.classList.add('invalid');
    els.amountError.textContent = parsed.error;
    els.amountError.classList.remove('hidden');
    els.resultSource.textContent = `0,00 ${fromInfo.code} =`;
    els.convertedValue.textContent = '0,00';
    els.convertedCode.textContent = toInfo.code;
    els.convertedName.textContent = toInfo.name;
    els.copyBtn.disabled = true;
    els.saveBtn.disabled = true;
    return;
  }

  els.amountBox.classList.remove('invalid');
  els.amountError.classList.add('hidden');
  els.amountError.textContent = '';

  const hasRate = typeof rate === 'number' && Number.isFinite(rate) && rate > 0;
  const converted = hasRate ? convertCurrency(parsed.value, rate) : 0;
  const inverse = hasRate ? getInverseRate(rate) : 0;

  els.resultSource.textContent = `${formatMoney(parsed.value)} ${fromInfo.code} =`;
  els.convertedValue.textContent = hasRate ? formatMoney(converted) : '—';
  els.convertedCode.textContent = toInfo.code;
  els.convertedName.textContent = toInfo.name;
  els.unitRateLine.textContent = hasRate
    ? `1 ${fromInfo.code} = ${formatRate(rate)} ${toInfo.code} · 1 ${toInfo.code} = ${formatRate(inverse)} ${fromInfo.code}`
    : 'Загрузка обменного курса...';

  els.copyBtn.disabled = !hasRate;
  els.saveBtn.disabled = !hasRate;
}

function renderCrossRates() {
  const parsed = parseAmount(state.amountText);
  const amount = parsed.valid ? parsed.value : 1;

  els.crossSubtitle.textContent = `${formatMoney(amount)} ${state.fromCode} по основным валютам`;
  els.crossList.innerHTML = '';

  const codes = WATCHLIST_CODES.filter(
    (code) => code !== state.fromCode && typeof state.rates[code] === 'number'
  );

  for (const code of codes) {
    const info = getCurrencyInfo(code);
    const rate = state.rates[code];
    const total = convertCurrency(amount, rate);

    const row = document.createElement('button');
    row.type = 'button';
    row.className = `cross-row${code === state.toCode ? ' active' : ''}`;
    row.innerHTML = `
      <span class="cross-left">
        <span class="cross-code">${code}</span>
        <span class="cross-name">${info.name}</span>
      </span>
      <span class="cross-value">${formatMoney(total)} ${code}</span>
    `;

    row.addEventListener('click', () => {
      state.toCode = code;
      els.toSelect.value = code;
      updateConversionUI();
      renderCrossRates();
      fetchHistoricalTrend();
    });

    els.crossList.appendChild(row);
  }
}

function renderHistory() {
  els.historyList.innerHTML = '';

  if (state.history.length === 0) {
    els.historyEmpty.classList.remove('hidden');
    els.clearHistoryBtn.classList.add('hidden');
    return;
  }

  els.historyEmpty.classList.add('hidden');
  els.clearHistoryBtn.classList.remove('hidden');

  for (const item of state.history) {
    const li = document.createElement('li');
    li.className = 'history-item';

    const dateLabel = new Date(item.timestamp).toLocaleString('ru-RU', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });

    const loadBtn = document.createElement('button');
    loadBtn.type = 'button';
    loadBtn.className = 'history-load';
    loadBtn.innerHTML = `
      <div class="history-main">${formatMoney(item.amount)} ${item.fromCode} → ${formatMoney(item.result)} ${item.toCode}</div>
      <div class="history-meta">Курс ${formatRate(item.rate)} · ${dateLabel}</div>
    `;
    loadBtn.addEventListener('click', () => {
      const baseChanged = state.fromCode !== item.fromCode;
      state.amountText = String(item.amount);
      state.fromCode = item.fromCode;
      state.toCode = item.toCode;
      els.amountInput.value = state.amountText;
      els.fromSelect.value = state.fromCode;
      els.toSelect.value = state.toCode;

      if (baseChanged) {
        fetchLiveRates(state.fromCode);
      } else {
        updateConversionUI();
        renderCrossRates();
      }
      fetchHistoricalTrend();
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'history-del';
    delBtn.setAttribute('aria-label', `Удалить запись ${item.fromCode} в ${item.toCode}`);
    delBtn.textContent = '✕';
    delBtn.addEventListener('click', () => {
      state.history = state.history.filter((entry) => entry.id !== item.id);
      persistHistory();
      renderHistory();
    });

    li.appendChild(loadBtn);
    li.appendChild(delBtn);
    els.historyList.appendChild(li);
  }
}

// Обработчики событий
els.amountInput.addEventListener('input', (event) => {
  state.amountText = event.target.value;
  updateConversionUI();
  renderCrossRates();
});

els.presetBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    state.amountText = btn.dataset.amount || '1000';
    els.amountInput.value = state.amountText;
    updateConversionUI();
    renderCrossRates();
  });
});

els.fromSelect.addEventListener('change', (event) => {
  state.fromCode = event.target.value;
  fetchLiveRates(state.fromCode);
  fetchHistoricalTrend();
});

els.toSelect.addEventListener('change', (event) => {
  state.toCode = event.target.value;
  updateConversionUI();
  renderCrossRates();
  fetchHistoricalTrend();
});

els.swapBtn.addEventListener('click', () => {
  const prevFrom = state.fromCode;
  state.fromCode = state.toCode;
  state.toCode = prevFrom;
  els.fromSelect.value = state.fromCode;
  els.toSelect.value = state.toCode;
  fetchLiveRates(state.fromCode);
  fetchHistoricalTrend();
});

els.refreshBtn.addEventListener('click', () => {
  fetchLiveRates(state.fromCode);
});

els.copyBtn.addEventListener('click', async () => {
  const parsed = parseAmount(state.amountText);
  const rate = state.rates[state.toCode];
  if (!parsed.valid || typeof rate !== 'number') return;

  const text = `${formatMoney(parsed.value)} ${state.fromCode} = ${formatMoney(convertCurrency(parsed.value, rate))} ${state.toCode}`;
  try {
    await navigator.clipboard.writeText(text);
    els.copyBtn.textContent = 'Скопировано';
    setTimeout(() => {
      els.copyBtn.textContent = 'Копировать';
    }, 1500);
  } catch {
    // Доступ к буферу обмена ограничен
  }
});

els.saveBtn.addEventListener('click', () => {
  const parsed = parseAmount(state.amountText);
  const rate = state.fromCode === state.toCode ? 1 : state.rates[state.toCode];
  if (!parsed.valid || typeof rate !== 'number') return;

  const entry = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    fromCode: state.fromCode,
    toCode: state.toCode,
    amount: parsed.value,
    rate,
    result: convertCurrency(parsed.value, rate),
  };

  state.history = [entry, ...state.history].slice(0, 20);
  persistHistory();
  renderHistory();

  els.saveBtn.textContent = 'Сохранено';
  setTimeout(() => {
    els.saveBtn.textContent = 'Сохранить в историю';
  }, 1500);
});

els.clearHistoryBtn.addEventListener('click', () => {
  state.history = [];
  persistHistory();
  renderHistory();
});

els.segBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    state.days = Number(btn.dataset.days) || 30;
    els.segBtns.forEach((b) => b.classList.toggle('active', b === btn));
    fetchHistoricalTrend();
  });
});

document.querySelectorAll('.fallback-pair').forEach((btn) => {
  btn.addEventListener('click', () => {
    const nextTarget = btn.dataset.target;
    if (!nextTarget || nextTarget === state.fromCode) return;
    state.toCode = nextTarget;
    els.toSelect.value = nextTarget;
    updateConversionUI();
    renderCrossRates();
    fetchHistoricalTrend();
  });
});

// Запуск приложения
populateCurrencySelects(POPULAR_CURRENCIES.map((c) => c.code));
renderHistory();
fetchLiveRates(state.fromCode);
fetchHistoricalTrend();
