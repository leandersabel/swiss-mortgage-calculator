# Swiss Mortgage Affordability Calculator

A static, single-page tool that runs the Swiss mortgage question **backwards**: instead of "given this price, can I afford it?", you enter your household assets and income and it shows the **maximum property price** you could afford, how it would be financed, and how the key levers change the outcome.

No backend, no accounts, no tracking. Inputs are kept in your browser (`localStorage`) and can be exported to / imported from a text file.

## The levers
The headline lever is **Pillar 2 / Pillar 3a pension capital**:
- **Withdraw (Vorbezug)** — moves pension money into your equity, shrinking the mortgage. Raises the affordable price, but reduces retirement capital and triggers capital-withdrawal tax.
- **Pledge (Verpfändung)** — keeps the money invested and uses it as extra collateral. It satisfies the equity requirement without liquidating, but the mortgage stays larger, so affordability and interest are calculated on more.

Drag the dot on the bottom chart to see the price-vs-retirement tradeoff across the full range.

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

The maximum price is the lower of two constraints — **available equity** and **income affordability** — and the app shows which one binds.

## Files
- `index.html`, `styles.css` — page and styling
- `calc.js` — pure calculation (no DOM); `maxAffordable()` and `sensitivity()`
- `app.js` — UI wiring, reactivity, charts ([Chart.js](https://www.chartjs.org/) + dragData plugin via CDN), localStorage, export/import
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
