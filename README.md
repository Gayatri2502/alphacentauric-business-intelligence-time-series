# Alphacentauric Business Intelligence

Time-series forecasting with market-data review, backtesting, scenarios, interactive charts, and evidence exports.

**Hosted application:** https://alphacentauric-bi.vercel.app

Forecasts are estimates, not guarantees. The hosted app processes uploads for analysis and saves projects and reports in the current browser profile. Browser data is not synchronized across devices.

## Run locally

Python 3.12 is required. No API keys are needed.

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
python -m uvicorn app:app --host 127.0.0.1 --port 8015
```

Open [http://127.0.0.1:8015](http://127.0.0.1:8015). On Windows, create the environment with `py -3.12 -m venv .venv` and activate it with `.venv\Scripts\Activate.ps1`.

The persistent local dashboard is also available with `python run.py` at [http://127.0.0.1:8000](http://127.0.0.1:8000). It stores local projects and reports under `var/`.

To run with Docker, use `docker compose up --build`; Docker must be running.

## Use the application

1. Load the sample or upload a CSV/XLS/XLSX file.
2. Select the time and value fields, units, frequency, aggregation, and market filters.
3. Choose a forecasting model and horizon.
4. Review data quality, resolve blocking issues, and acknowledge the findings.
5. Run the forecast and inspect validation results, uncertainty, scenarios, and limitations.
6. Download evidence or save work in the project library.

The hosted upload limit is 3 MiB; local mode supports up to 10 MiB. Seasonal models require sufficient history. SARIMAX also needs a numeric historical driver and future driver values.

## Sample data and license

The included retail sample derives from the [Superstore Sales Dataset](https://www.kaggle.com/datasets/rohitsahoo/sales-forecasting), whose source metadata identifies GPL-2.0. It contains historical 2015–2018 observations and is for demonstration, not current market estimates. The derived monthly data excludes customer identifiers and detailed transactions. The accompanying [DATA-LICENSE.txt](DATA-LICENSE.txt) contains the dataset license.

## Development

Run the Python tests:

```sh
python -m unittest discover -s tests -p 'test*.py'
```

Run browser tests from `tests/e2e/` after installing Playwright Chromium:

```sh
cd tests/e2e
npm ci
npx playwright install chromium
npm run test:e2e
```

## Repository layout

- `src/alphacentauric_bi/` — forecasting engine, local and hosted applications, and browser assets.
- `api/` and `app.py` — hosted API entry point.
- `run.py` — persistent local application entry point.
- `tests/unit/` — forecasting, export, and hardening tests.
- `tests/integration/` — hosted API and account tests.
- `tests/e2e/` — browser workflow, Playwright config, and its Node dependencies.
- `examples/` — example input data and configuration.
- `tools/data/` — external data import and sample-data preparation utilities.
- `tools/operations/` — backup, report smoke-test, and release-verification utilities.
- `deploy/` and `compose.yaml` — Docker configuration.
- `var/` — local runtime storage; generated reports and projects are not source files.
