import { maxAffordable, DEFAULT_ASSUMPTIONS } from './calc.js';

const STORE_KEY = 'swiss-mortgage-calc.v1';
const $ = (id) => document.getElementById(id);
const chf = (n) => 'CHF ' + Math.round(n || 0).toLocaleString('de-CH');
const pct = (n) => (n * 100).toFixed(1) + '%';
// Money text fields carry thousands separators; strip them to read, add them to display.
const num = (v) => Number(String(v).replace(/\D/g, '')) || 0;
const group = (n) => (Number(n) || 0).toLocaleString('de-CH');

// Re-format a grouped money field in place while typing, keeping the caret on the same digit.
function groupCaret(el) {
  const digitsBefore = el.value.slice(0, el.selectionStart).replace(/\D/g, '').length;
  const digits = el.value.replace(/\D/g, '');
  el.value = digits === '' ? '' : group(digits);
  let pos = 0, seen = 0;
  while (pos < el.value.length && seen < digitsBefore) {
    if (/\d/.test(el.value[pos])) seen++;
    pos++;
  }
  el.setSelectionRange(pos, pos);
}

// Map advanced inputs (shown as %) to assumption fields (fractions).
const ADV = {
  imputedRate: 100, maintenance: 100, affordability: 100, minEquity: 100,
  hardEquity: 100, firstMortgageLimit: 100, amortYears: 1, realRate: 100,
};

function readInputs() {
  const pot = (name) => {
    const el = document.querySelector(`.pot[data-pot=${name}]`);
    const pressed = el.querySelector('.mode[aria-pressed=true]');
    const balance = num(el.querySelector('.bal').value);
    // A hidden partial-amount slider always means "use the full balance" (100%).
    const partial = !el.querySelector('.amt-row').hidden;
    return {
      balance,
      amount: partial ? (+el.querySelector('.amt').value || 0) : balance,
      mode: pressed ? pressed.dataset.mode : 'none',
    };
  };
  return {
    income: num($('income').value),
    cash: num($('cash').value),
    securities: num($('securities').value),
    obligations: num($('obligations').value),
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

// ---- chart ----
let structureChart;
// Equity is the dark petrol; both mortgage tranches stay in the light range,
// so colour alone groups "your equity | the bank's mortgage".
const palette = { equity: '#11525e', first: '#bcdade', second: '#7bb3bd' };

function buildCharts() {
  // Always-full-width stacked bar: the x-axis max is pinned to the price each render,
  // so toggling withdraw/pledge only shifts the segment boundaries — the bar never
  // resizes and the axis never rescales (and animation is off, so nothing jumps).
  structureChart = new Chart($('chart-structure'), {
    type: 'bar',
    data: { labels: ['Financing'], datasets: [
      { label: 'Equity', data: [0], backgroundColor: palette.equity },
      { label: '1st mortgage', data: [0], backgroundColor: palette.first },
      { label: '2nd mortgage', data: [0], backgroundColor: palette.second },
    ]},
    options: {
      indexAxis: 'y', responsive: true, animation: false,
      scales: { x: { stacked: true, min: 0, max: 1, display: false }, y: { stacked: true } },
      plugins: {
        // Compact legend markers/font so all three labels stay on one line on narrow phones.
        legend: { labels: { boxWidth: 12, boxHeight: 12, padding: 10, font: { size: 11 } } },
        tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${chf(c.parsed.x)}` } },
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
  $('r-monthly-imputed').textContent = `${chf(r.monthlyImputed)} · ${pct(r.affordabilityRatio)} of income`;
  $('r-monthly-real').textContent = chf(r.monthlyReal);
  $('r-amort').textContent = chf(r.annualAmortization);
  $('r-retirement').textContent = chf(r.retirementWithdrawn);

  structureChart.options.scales.x.max = r.maxPrice || 1; // pin axis to price -> bar always full width
  structureChart.data.datasets[0].data = [r.equityUsed];
  structureChart.data.datasets[1].data = [r.firstMortgage];
  structureChart.data.datasets[2].data = [r.secondMortgage];
  structureChart.update();

  save(inputs, a);
}

// ---- persistence ----
function save(inputs, a) {
  localStorage.setItem(STORE_KEY, JSON.stringify({ inputs, assumptions: a }));
}

function applyState(state) {
  if (!state) return;
  const i = state.inputs || {};
  $('income').value = group(i.income);
  $('cash').value = group(i.cash);
  $('securities').value = group(i.securities);
  $('obligations').value = group(i.obligations);
  for (const name of ['pillar2', 'pillar3a']) {
    const pot = i[name]; if (!pot) continue;
    const el = document.querySelector(`.pot[data-pot=${name}]`);
    el.querySelector('.bal').value = group(pot.balance);
    setMode(el, pot.mode || 'none');
    const amt = el.querySelector('.amt');
    amt.max = pot.balance ?? 0;
    amt.value = pot.amount ?? 0;
    // reveal the slider only if a partial (< full) amount was saved
    const used = pot.mode === 'withdraw' || pot.mode === 'pledge';
    el.querySelector('.amt-row').hidden = !(used && (pot.amount ?? 0) < (pot.balance ?? 0));
  }
  const a = state.assumptions;
  if (a) for (const k in ADV) { const el = $('a-' + k); if (el) el.value = +(a[k] * ADV[k]).toFixed(4); }
  syncAmtLabels();
}

function setMode(potEl, mode) {
  potEl.querySelectorAll('.mode').forEach((b) =>
    b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  // when the pot isn't used, hide the partial-amount control entirely
  const used = mode !== 'none';
  potEl.querySelector('.amt-toggle').hidden = !used;
  if (!used) potEl.querySelector('.amt-row').hidden = true;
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
    if (e.target.classList.contains('money')) groupCaret(e.target);
    if (e.target.classList.contains('bal')) {
      const pot = e.target.closest('.pot');
      const amt = pot.querySelector('.amt');
      amt.max = num(e.target.value);
      // keep a hidden (full-balance) slider tracking the balance; only clamp when partial
      if (pot.querySelector('.amt-row').hidden || +amt.value > +amt.max) amt.value = amt.max;
    }
    render();
  });

  document.querySelectorAll('.modes').forEach((modes) => modes.addEventListener('click', (e) => {
    const btn = e.target.closest('.mode'); if (!btn) return;
    setMode(btn.closest('.pot'), btn.dataset.mode);
    render();
  }));

  document.querySelectorAll('.amt-toggle').forEach((link) => link.addEventListener('click', (e) => {
    e.preventDefault();
    const row = link.closest('.pot').querySelector('.amt-row');
    row.hidden = !row.hidden;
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
    const bal = num(el.querySelector('.bal').value);
    const amt = el.querySelector('.amt');
    amt.max = bal;
    amt.value = bal;
  });
}
syncAmtLabels();
render();
