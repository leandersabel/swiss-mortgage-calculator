// Swiss mortgage affordability — inverse calculation. Pure functions, no DOM.
// All money in CHF, all rates as fractions (0.05 = 5%).

export const DEFAULT_ASSUMPTIONS = {
  imputedRate: 0.05,      // calculatory interest used for the affordability stress test
  maintenance: 0.01,      // maintenance + ancillary costs, % of property value / year
  affordability: 1 / 3,   // max share of gross income for housing costs
  minEquity: 0.20,        // minimum equity as share of price
  hardEquity: 0.10,       // minimum "hard" equity (non-Pillar-2) as share of price
  firstMortgageLimit: 0.65, // 1st mortgage cap; amount above must be amortized
  amortYears: 15,         // years to amortize the 2nd mortgage down to firstMortgageLimit
  realRate: 0.015,        // expected actual interest rate, for real monthly cost
};

// Resolve how much of each pension pot is mobilized and in which way.
// mode: 'none' | 'withdraw' | 'pledge'; amount: CHF actually used (0..balance).
function potUse(pot) {
  const amount = Math.max(0, Math.min(pot.amount ?? 0, pot.balance ?? 0));
  return {
    withdrawn: pot.mode === 'withdraw' ? amount : 0,
    pledged: pot.mode === 'pledge' ? amount : 0,
  };
}

// Equity buckets derived from inputs + lever state.
export function equity(inputs) {
  const p2 = potUse(inputs.pillar2);
  const p3 = potUse(inputs.pillar3a);
  // Pillar 3a counts as "hard" equity whether withdrawn or pledged; Pillar 2 never does.
  const hard = (inputs.cash || 0) + (inputs.securities || 0) + p3.withdrawn + p3.pledged;
  // Money that actually reduces the mortgage = liquid funds + anything withdrawn.
  const withdrawn = (inputs.cash || 0) + (inputs.securities || 0) + p3.withdrawn + p2.withdrawn;
  // Pledged money counts toward the 20% equity test but does NOT reduce the mortgage.
  const pledged = p2.pledged + p3.pledged;
  return {
    hard,
    withdrawn,
    pledged,
    pillar2Withdrawn: p2.withdrawn,
    pillar3aWithdrawn: p3.withdrawn,
    cash: inputs.cash || 0,
    securities: inputs.securities || 0,
  };
}

// Annual housing cost (the bank's affordability test) at a given price.
function annualCost(price, mortgage, a, obligations) {
  const second = Math.max(0, mortgage - a.firstMortgageLimit * price);
  const amort = second / a.amortYears;
  return mortgage * a.imputedRate + price * a.maintenance + amort + obligations;
}

// Largest price that still passes affordability, found by binary search.
// Cost rises monotonically with price (mortgage = price - withdrawn), so bisect.
function maxPriceByIncome(eq, a, income, obligations) {
  const budget = income * a.affordability;
  if (budget <= 0) return 0;
  let lo = 0, hi = 1e9;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const mortgage = Math.max(0, mid - eq.withdrawn);
    if (annualCost(mid, mortgage, a, obligations) <= budget) lo = mid; else hi = mid;
  }
  return lo;
}

// Main entry: max affordable price + full breakdown.
export function maxAffordable(inputs, a = DEFAULT_ASSUMPTIONS) {
  const eq = equity(inputs);
  const income = inputs.income || 0;
  const obligations = inputs.obligations || 0;

  // Constraint 1 — equity / LTV.
  const byTotalEquity = (eq.withdrawn + eq.pledged) / a.minEquity;
  const byHardEquity = eq.hard / a.hardEquity;
  const pEquity = Math.min(byTotalEquity, byHardEquity);

  // Constraint 2 — affordability.
  const pIncome = maxPriceByIncome(eq, a, income, obligations);

  const maxPrice = Math.min(pEquity, pIncome);
  const binding = pEquity <= pIncome ? 'equity' : 'income';

  const mortgage = Math.max(0, maxPrice - eq.withdrawn);
  const firstMortgage = Math.min(mortgage, a.firstMortgageLimit * maxPrice);
  const secondMortgage = Math.max(0, mortgage - firstMortgage);
  const annualAmortization = secondMortgage / a.amortYears;
  const annualImputed = annualCost(maxPrice, mortgage, a, obligations);
  const annualReal = mortgage * a.realRate + maxPrice * a.maintenance + annualAmortization + obligations;

  return {
    maxPrice,
    binding,
    pEquity,
    pIncome,
    equityUsed: eq.withdrawn,
    pledgedUsed: eq.pledged,
    mortgage,
    firstMortgage,
    secondMortgage,
    ltv: maxPrice > 0 ? mortgage / maxPrice : 0,
    annualAmortization,
    monthlyImputed: annualImputed / 12,
    monthlyReal: annualReal / 12,
    affordabilityRatio: income > 0 ? annualImputed / income : 0,
    retirementWithdrawn: eq.pillar2Withdrawn + eq.pillar3aWithdrawn,
    breakdown: {
      cash: eq.cash,
      securities: eq.securities,
      pillar3a: (potUse(inputs.pillar3a)).withdrawn + (potUse(inputs.pillar3a)).pledged,
      pillar2: (potUse(inputs.pillar2)).withdrawn + (potUse(inputs.pillar2)).pledged,
    },
  };
}

// Sensitivity curve: sweep the Pillar-2 amount mobilized from 0 -> full balance,
// keeping its current mode (withdraw/pledge). Returns points for the headline chart.
export function sensitivity(inputs, a = DEFAULT_ASSUMPTIONS, steps = 20) {
  const balance = inputs.pillar2?.balance || 0;
  const mode = inputs.pillar2?.mode === 'pledge' ? 'pledge' : 'withdraw';
  const points = [];
  for (let i = 0; i <= steps; i++) {
    const amount = (balance * i) / steps;
    const probe = { ...inputs, pillar2: { balance, mode, amount } };
    const r = maxAffordable(probe, a);
    points.push({
      mobilized: amount,
      mobilizedPct: balance > 0 ? amount / balance : 0,
      maxPrice: r.maxPrice,
      retirementKept: balance - (mode === 'withdraw' ? amount : 0),
    });
  }
  return points;
}
