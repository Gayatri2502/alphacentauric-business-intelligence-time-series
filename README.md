# SolarIQ Intelligence Using Time Series Forecasting Models

**Forecast. Monitor. Optimize. Protect.**

SolarIQ is a workbook-backed dashboard for solar plant operations and planning. The objective is to turn generation forecasts, inverter telemetry, grid flows, and tariff assumptions into practical decisions about production, maintenance, revenue, and battery dispatch.

## What the dashboard does

- **Operations and Decision Center** show plant KPIs and link ten operational questions to their underlying charts, schedules, and evidence.
- **Generation and demand** show historical and projected energy, forecast intervals, model comparisons, and day-level validation. Generation includes a 24-hour replay baseline, 7-, 30-, and 90-day projections, and a saved six-month outlook.
- **Inverter intelligence** compares observed output with weather-conditioned expected output and shows peer energy, fault events, anomaly scores, downtime, and fitted performance trends.
- **Grid, storage, and revenue** show solar-to-demand balance, observed grid exchange, next-day advisory dispatch, curtailment, and tariff scenarios.
- **Plant, data, models, and alerts** expose the plant configuration, workbook coverage, holdout metrics, and recent fault records. Chart points can be inspected by pointer, touch, or keyboard.

## Models and methods

| Task | Methods used |
|---|---|
| Daily solar generation | Seasonal Naive, weekday-driven SARIMAX, lag-based XGBoost, Holt-Winters, and ETS-style exponential smoothing |
| Daily demand | Seasonal Naive, weekday-driven SARIMAX, and lag-based XGBoost |
| Saved six-month outlook | ARIMA for generation and Holt-Winters for demand |
| Inverter expected output | Random Forest and XGBoost regression using irradiance and module temperature |
| Inverter exceptions and trends | Isolation Forest for anomaly scores and Huber robust regression for the daily performance trend |
| Inverter failure labels | XGBoost classifier gated on adequate independent positive days. The attached workbook does not meet that gate. |
| Revenue and battery planning | Interval energy and tariff accounting, plus mixed-integer linear programming for advisory battery dispatch |

The daily model comparison uses separate 19-day interval calibration and chronological holdout blocks. The six-month outlook uses 198 historical days and a 19-day holdout. This evaluation does not establish six-month operational accuracy. Weather-driven forecasts need archived weather forecasts available at their issue time.

## Workbook

[Download the Final Solar workbook](public/downloads/final-solar-workbook.xlsx). It contains 228,096 telemetry rows across generation, demand, inverter, weather, irradiance, grid, tariff, and battery sheets for the Pune plant profile. The workbook's **Data notes** document how its inputs were generated and their intended use.

## Run locally

Serve the prebuilt static dashboard and workbook with Python.

```sh
python3 -m http.server 8000 --directory public
```

Open [SolarIQ on localhost](http://localhost:8000).

## Rebuild from source

Training runs offline. Vercel serves the built dashboard and workbook from `public/`.

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python scripts/data.py
python scripts/train.py
python scripts/build.py
```

`data/six-month-baseline.json` is the saved long-horizon evidence used by the dashboard. Rebuilding the daily model comparisons does not refit that snapshot. See `src/` for the frontend source, `scripts/` for data preparation and dispatch, and `data/module-data.json` for the inputs embedded in the built dashboard.

## Deployment

The Vercel project is **SolarIQ** (slug `solariq`). The deployment uses `public/` as its output directory and needs no server runtime or credentials. The hosted views replay the attached workbook and display previously computed forecasts and advisory schedules.
