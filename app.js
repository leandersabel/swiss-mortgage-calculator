import { maxAffordable, sensitivity, DEFAULT_ASSUMPTIONS } from './calc.js';

const STORE_KEY = 'swiss-mortgage-calc.v1';
const $ = (id) => document.getElementById(id);
const chf = (n) => 'CHF ' + Math.round(n || 0).toLocaleString('de-CH');
const pct = (n) => (n * 100).toFixed(1) + '%';

// Map advanced inputs (shown as %) to assumption fields (fractions).
const ADV = {
  imputedRate: 100, maintenance: 100, affordability: 100, minEquity: 100,
  hardEquity: 100, firstMortgageLimit: 100, amortYears: 1, realRate: 100,
};

function readInputs() {
  const pot = (name) => {
    const el = document.querySelector(`.pot[data-pot=${name}]`);
    const pressed = el.querySelector('.mode[aria-pressed=true]');
    return {
      balance: +el.querySelector('.bal').value || 0,
      amount: +el.querySelector('.amt').value || 0,
      mode: pressed ? pressed.dataset.mode : 'none',
    };
  };
  return {
    income: +$('income').value || 0,
    cash: +$('cash').value || 0,
    securities: +$('securities').value || 0,
    obligations: +$('obligations').value || 0,
    pillar3a: pot('pillar3a'),
    pillar2: pot('pillar2'),
  };
}

function readAssumptions() {
  const a = { ...DEFAULT_ASSUMPTIONS };
  for (const k in ADV) {
    const el = $('a-' + k);
    if (el) a[k] = (+el.value || 0) / ADV[k];
  }
  return a;
}

// ---- charts ----
let structureChart, affordChart, sensChart;
const palette = { equity: '#2e7d5b', first: '#3b6ea5', second: '#e0a44a', pledged: '#9aa3af', accent: '#d8232a' };

function buildCharts() {
  const tip = (label) => ({ callbacks: { label: (c) => `${c.dataset.label}: ${chf(c.parsed.y ?? c.parsed.x ?? c.raw)}` } });

  structureChart = new Chart($('chart-structure'), {
    type: 'bar',
    data: { labels: ['Financing'], datasets: [
      { label: 'Equity', data: [0], backgroundColor: palette.equity },
      { label: '1st mortgage', data: [0], backgroundColor: palette.first },
      { label: '2nd mortgage', data: [0], backgroundColor: palette.second },
    ]},
    options: { indexAxis: 'y', responsive: true, scales: { x: { stacked: true, ticks: { callback: (v) => chf(v) } }, y: { stacked: true } }, plugins: { tooltip: tip() } },
  });

  affordChart = new Chart($('chart-afford'), {
    type: 'bar',
    data: { labels: ['Housing cost / income'], datasets: [
      { label: 'Used', data: [0], backgroundColor: palette.first },
      { label: 'Headroom', data: [0], backgroundColor: '#e3e6eb' },
    ]},
    options: { indexAxis: 'y', responsive: true,
      scales: { x: { stacked: true, max: 1, ticks: { callback: (v) => (v * 100) + '%' } }, y: { stacked: true } },
      plugins: { tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${(c.parsed.x * 100).toFixed(1)}%` } } } },
  });

  sensChart = new Chart($('chart-sensitivity'), {
    type: 'line',
    data: { datasets: [
      { label: 'Max price', yAxisID: 'y', data: [], borderColor: palette.first, pointRadius: 0, tension: 0.15 },
      { label: 'Operating point', yAxisID: 'y', data: [], borderColor: palette.accent, backgroundColor: '#d8232a', pointRadius: 6, pointHoverRadius: 8, showLine: false },
      { label: 'Retirement kept', yAxisID: 'y', data: [], borderColor: palette.equity, borderDash: [5, 4], pointRadius: 0, tension: 0.15 },
    ]},
    options: {
      responsive: true,
      scales: {
        x: { type: 'linear', title: { display: true, text: 'Pillar 2 mobilized (CHF)' }, ticks: { callback: (v) => chf(v) } },
        y: { ticks: { callback: (v) => chf(v) } },
      },
      plugins: {
        tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${chf(c.parsed.y)} @ ${chf(c.parsed.x)} used` } },
        dragData: {
          dragX: true,
          onDrag: (e, di) => { if (di !== 1) return false; },
          onDragEnd: (e, di, ix, value) => {
            if (di !== 1) return;
            const slider = document.querySelector('.pot[data-pot=pillar2] .amt');
            slider.value = Math.max(0, Math.min(value.x, +slider.max));
            render();
          },
        },
      },
    },
  });
}

function render() {
  syncAmtLabels();
  const inputs = readInputs();
  const a = readAssumptions();
  const r = maxAffordable(inputs, a);

  $('max-price').textContent = chf(r.maxPrice);
  $('binding').textContent = r.binding === 'equity' ? 'available equity' : 'income (affordability)';
  $('r-equity').textContent = chf(r.equityUsed);
  $('r-pledged').textContent = chf(r.pledgedUsed);
  $('r-mortgage').textContent = chf(r.mortgage);
  $('r-first').textContent = chf(r.firstMortgage);
  $('r-second').textContent = chf(r.secondMortgage);
  $('r-ltv').textContent = pct(r.ltv);
  $('r-monthly-imputed').textContent = chf(r.monthlyImputed);
  $('r-monthly-real').textContent = chf(r.monthlyReal);
  $('r-amort').textContent = chf(r.annualAmortization);
  $('r-retirement').textContent = chf(r.retirementWithdrawn);

  structureChart.data.datasets[0].data = [r.equityUsed];
  structureChart.data.datasets[1].data = [r.firstMortgage];
  structureChart.data.datasets[2].data = [r.secondMortgage];
  structureChart.update();

  const used = Math.min(1, r.affordabilityRatio);
  affordChart.data.datasets[0].data = [used];
  affordChart.data.datasets[1].data = [Math.max(0, 1 - used)];
  affordChart.update();

  const pts = sensitivity(inputs, a);
  sensChart.data.datasets[0].data = pts.map((p) => ({ x: p.mobilized, y: p.maxPrice }));
  sensChart.data.datasets[2].data = pts.map((p) => ({ x: p.mobilized, y: p.retirementKept }));
  // operating point = current Pillar 2 amount (only meaningful when withdrawing/pledging)
  sensChart.data.datasets[1].data = [{ x: inputs.pillar2.amount, y: r.maxPrice }];
  sensChart.update();

  save(inputs, a);
}

// ---- persistence ----
function save(inputs, a) {
  localStorage.setItem(STORE_KEY, JSON.stringify({ inputs, assumptions: a }));
}

function applyState(state) {
  if (!state) return;
  const i = state.inputs || {};
  $('income').value = i.income ?? '';
  $('cash').value = i.cash ?? '';
  $('securities').value = i.securities ?? '';
  $('obligations').value = i.obligations ?? '';
  for (const name of ['pillar2', 'pillar3a']) {
    const pot = i[name]; if (!pot) continue;
    const el = document.querySelector(`.pot[data-pot=${name}]`);
    el.querySelector('.bal').value = pot.balance ?? 0;
    setMode(el, pot.mode || 'none');
    const amt = el.querySelector('.amt');
    amt.max = pot.balance ?? 0;
    amt.value = pot.amount ?? 0;
  }
  const a = state.assumptions;
  if (a) for (const k in ADV) { const el = $('a-' + k); if (el) el.value = +(a[k] * ADV[k]).toFixed(4); }
  syncAmtLabels();
}

function setMode(potEl, mode) {
  potEl.querySelectorAll('.mode').forEach((b) =>
    b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  potEl.querySelector('.amt-row').style.opacity = mode === 'none' ? 0.4 : 1;
}

function syncAmtLabels() {
  document.querySelectorAll('.pot').forEach((el) => {
    el.querySelector('.amt-val').textContent = chf(+el.querySelector('.amt').value);
  });
}

// ---- export / import ----
function exportFile() {
  const inputs = readInputs();
  const a = readAssumptions();
  const r = maxAffordable(inputs, a);
  const text =
`Swiss Mortgage Affordability — report
Generated ${new Date().toISOString().slice(0, 10)}

INPUTS
  Gross annual income      ${chf(inputs.income)}
  Cash & savings           ${chf(inputs.cash)}
  Securities               ${chf(inputs.securities)}
  Existing obligations/yr  ${chf(inputs.obligations)}
  Pillar 3a                ${chf(inputs.pillar3a.balance)} — ${inputs.pillar3a.mode} ${chf(inputs.pillar3a.amount)}
  Pillar 2                 ${chf(inputs.pillar2.balance)} — ${inputs.pillar2.mode} ${chf(inputs.pillar2.amount)}

RESULT
  Max affordable price     ${chf(r.maxPrice)}   (limited by ${r.binding})
  Equity contributed       ${chf(r.equityUsed)}
  Pledged collateral       ${chf(r.pledgedUsed)}
  Mortgage                 ${chf(r.mortgage)}  (1st ${chf(r.firstMortgage)} / 2nd ${chf(r.secondMortgage)}, LTV ${pct(r.ltv)})
  Monthly (stress test)    ${chf(r.monthlyImputed)}
  Monthly (real rate)      ${chf(r.monthlyReal)}
  Annual amortization      ${chf(r.annualAmortization)}
  Retirement withdrawn     ${chf(r.retirementWithdrawn)}

Indicative only — not financial advice.

--- DATA (re-importable) ---
${JSON.stringify({ inputs, assumptions: a })}
`;
  const blob = new Blob([text], { type: 'text/plain' });
  const a2 = document.createElement('a');
  a2.href = URL.createObjectURL(blob);
  a2.download = 'mortgage-affordability.txt';
  a2.click();
  URL.revokeObjectURL(a2.href);
}

function importFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const text = String(reader.result);
    const m = text.match(/\{[\s\S]*\}\s*$/); // trailing JSON block (or whole file if .json)
    try {
      applyState(JSON.parse(m ? m[0] : text));
      render();
    } catch { alert('Could not read that file — expected an exported report or JSON.'); }
  };
  reader.readAsText(file);
}

// ---- events ----
function wire() {
  document.addEventListener('input', (e) => {
    if (e.target.classList.contains('bal')) {
      const amt = e.target.closest('.pot').querySelector('.amt');
      amt.max = +e.target.value || 0;
      if (+amt.value > +amt.max) amt.value = amt.max;
    }
    render();
  });

  document.querySelectorAll('.modes').forEach((modes) => modes.addEventListener('click', (e) => {
    const btn = e.target.closest('.mode'); if (!btn) return;
    setMode(btn.closest('.pot'), btn.dataset.mode);
    render();
  }));

  $('toggle-adv').addEventListener('click', (e) => {
    e.preventDefault();
    $('advanced').hidden = !$('advanced').hidden;
  });
  $('export').addEventListener('click', exportFile);
  $('import-btn').addEventListener('click', () => $('import-file').click());
  $('import-file').addEventListener('change', (e) => e.target.files[0] && importFile(e.target.files[0]));
  $('reset').addEventListener('click', () => { localStorage.removeItem(STORE_KEY); location.reload(); });
}

// ---- init ----
buildCharts();
wire();
let restored = false;
const saved = localStorage.getItem(STORE_KEY);
if (saved) { try { applyState(JSON.parse(saved)); restored = true; } catch {} }
if (!restored) {
  // No saved state: default each pension pot to "withdraw the full balance".
  document.querySelectorAll('.pot').forEach((el) => {
    setMode(el, 'withdraw');
    const bal = +el.querySelector('.bal').value || 0;
    const amt = el.querySelector('.amt');
    amt.max = bal;
    amt.value = bal;
  });
}
syncAmtLabels();
render();
