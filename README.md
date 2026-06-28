# Swiss Mortgage Affordability Calculator

**Live: https://leandersabel.github.io/swiss-mortgage-calculator/**

Runs the Swiss mortgage question **backwards**. Instead of "can I afford this price?", enter your household assets and income to see the **maximum property price** you could afford, and how it's financed.

No backend, no accounts, no tracking. Inputs stay in your browser (`localStorage`) and export to / import from a text file.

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

## Disclaimer
Indicative only. Banks' criteria differ and change. This is not financial advice.
