# Alphacentauric Business Intelligence

Time-series forecasting with market-data review, backtesting, scenarios, interactive charts, and evidence exports.

**Hosted application:** https://alphacentauric-bi.vercel.app

Forecasts are estimates, not guarantees. The hosted app processes uploads for analysis and saves projects and reports in the current browser profile. Browser data is not synchronized across devices.

## Run locally

Python 3.12 is required. No API keys are needed.

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements/dev.txt
python -m uvicorn app:app --host 127.0.0.1 --port 8015
```

Open [http://127.0.0.1:8015](http://127.0.0.1:8015). On Windows, create the environment with `py -3.12 -m venv .venv` and activate it with `.venv\Scripts\Activate.ps1`.

The persistent local dashboard is also available with `python run.py` at [http://127.0.0.1:8000](http://127.0.0.1:8000). It stores local projects and reports under `var/`.

To run with Docker, use `docker compose -f deploy/compose.yaml up --build`; Docker must be running.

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

Install development dependencies and run the Python tests:

```sh
python -m pip install -r requirements/dev.txt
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

- `src/` — Python package, forecasting engine, applications, browser assets, and bundled sample data.
- `api/` and `app.py` — hosted API entry point.
- `run.py` — persistent local application entry point.
- `tests/unit/` — forecasting, export, and hardening tests.
- `tests/integration/` — hosted API and account tests.
- `tests/e2e/` — browser workflow, Playwright config, and its Node dependencies.
- `examples/` — test fixture data; the application’s clickable sample is in `src/data/`.
- `tools/data/` — external data import and sample-data preparation utilities.
- `tools/operations/` — backup, report smoke-test, and release-verification utilities.
- `deploy/` — Dockerfile and Compose configuration.
- `requirements/` and `requirements.txt` — grouped development/runtime pins; the root requirements file remains the Vercel/Docker dependency entry point.
- `var/` — local runtime storage; generated reports and projects are not source files.

### Why the root files remain

- `pyproject.toml` defines the Python project, supported Python version, dependencies, package data, and the `alphacentauric-bi` command.
- `requirements.txt` is the runtime dependency entry point detected by deployment/container tooling. Development-only pins and the lock constraints live in `requirements/`.
- `app.py`, `api/index.py`, and `vercel.json` are the hosted platform’s root entry point, API route, and deployment configuration. Vercel expects these paths unless its project root and routing are reconfigured.
- `deploy/Dockerfile` builds the container; `deploy/compose.yaml` runs it with persistent storage. Compose is optional if you run the Python app directly.
- `.github/workflows/` runs tests and release checks; `MANIFEST.sha256` lets `tools/operations/verify_release.py` detect missing or modified release files.
- `DATA-LICENSE.txt` carries the license for the bundled Kaggle-derived data. Keep it when redistributing that data.
- `examples/market_sample.csv` is a test fixture, not the dashboard’s sample; automated tests use it.
- `var/charts/`, `var/projects/`, and `var/reports/` are local runtime storage locations. Do not delete their contents to clean source code; they may contain user projects and reports.
