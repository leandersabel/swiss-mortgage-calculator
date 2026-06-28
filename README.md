# Swiss Mortgage Affordability Calculator

Runs the Swiss mortgage question **backwards**. Instead of "can I afford this price?", enter your household assets and income to see the **maximum property price** you could afford, how it's financed, and how the key levers shift the result.

No backend, no accounts, no tracking. Inputs stay in your browser (`localStorage`) and export to / import from a text file.

## The levers
The headline lever is **Pillar 2 / Pillar 3a pension capital**:
- **Withdraw (Vorbezug)** — moves pension money into your equity, shrinking the mortgage. Raises the affordable price, but reduces retirement capital and triggers capital-withdrawal tax.
- **Pledge (Verpfändung)** — keeps the money invested as extra collateral. Satisfies the equity requirement without liquidating, but the mortgage stays larger, so affordability and interest are computed on more.

Switch a pension pot between withdraw and pledge to see the price-vs-retirement tradeoff live.

## Rules modelled (all editable under "Advanced assumptions")
| Rule | Default |
|---|---|
| Minimum equity | 20% of price |
| Minimum "hard" equity (excludes Pillar 2) | 10% of price |
| 1st mortgage limit | 65% of price |
| 2nd mortgage amortization | to 65% within 15 years |
| Imputed (stress-test) interest rate | 5% |
| Maintenance + ancillary costs | 1% of price / year |
| Max housing cost | 33.3% of gross income |

The maximum price is the lower of two constraints — **available equity** and **income affordability**; the app shows which one binds.

## Files
- `index.html`, `styles.css` — page and styling
- `calc.js` — pure calculation (no DOM); `maxAffordable()`
- `app.js` — UI wiring, reactivity, chart ([Chart.js](https://www.chartjs.org/) via CDN), localStorage, export/import
- `tests.html` — open in a browser to run the math self-tests

## Run locally
ES modules need to be served over HTTP (not `file://`):
```sh
python3 -m http.server 8000
# then open http://localhost:8000/
```

## Deploy to GitHub Pages
1. Push this repo to GitHub.
2. Settings → Pages → Source: `main` branch, `/ (root)`.
3. Open the published URL. The only external requests are the Chart.js CDN scripts.

## Disclaimer
Indicative only. Banks' criteria differ and change. This is not financial advice.
