# Chargepulse Demand Compass

Build a polished, presentation-ready full-stack web application called "ChargePulse — EV Charging Intelligence". This is for a university Big Data Analytics project and must look like a real operational analytics product, not a generic admin template.

TECHNICAL STACK
- React + TypeScript, Tailwind CSS, shadcn/ui, responsive desktop-first UI.
- Use Lovable's supported Supabase backend for persistence if available.
- Create a clean API service layer so the UI does not call databases or external APIs directly.
- The trained ML model is a PySpark MLlib RandomForestRegressor saved in the user's Hadoop HDFS cluster at hdfs:///user/anvesha2425/ev_charging/models/temporal_rf_best. Do NOT claim the cloud app can directly read HDFS. Design an integration contract for a separately hosted Python FastAPI inference service on the Hadoop master node, configured with VITE_PREDICTION_API_URL or a server-side secret. Endpoint POST /predict accepts {date:"YYYY-MM-DD", hour:14..23, lag_1:number, lag_7:number, lag_14:number, rolling_mean_7:number}; the inference service derives weekday, month, day-of-month, weekend, and cyclical features from date/hour. The frontend may also send calendar metadata. Response: {prediction:number, model_name:string, model_version:string, inference_ms?:number}. Add a /health check. The backend must send requests to this API only when configured. Never fabricate real model predictions.
- If the prediction service is not configured or unreachable, show a clear "ML service not connected" state with instructions, and provide an explicitly labeled DEMO MODE using a deterministic illustrative estimate, never present demo estimates as real model output. Prefer disable prediction or demo mode toggle clearly marked.
- Persist prediction request/result history with timestamp, input parameters, prediction, model name, mode (live/demo), status if Supabase is available. Provide a graceful local in-memory fallback only if database not configured.
- Include API integration documentation in the project README or a visible "System Architecture / Integration" page.

PROJECT FACTS — use these accurately:
- EV charging dataset: 66,745 session records, 115 stations, 3 sites.
- Historical date range: 2018-04-25 through 2021-09-14.
- Selected analysis period: 2019-03-01 through 2020-02-29.
- Hourly target dataset: 3,212 observed date-hour records for hours 14:00–23:00. There are missing date-hour observations; do not imply they are zeros or complete coverage.
- Temporal feature engineering: lag_1, lag_7, lag_14, rolling_mean_7, calendar fields and cyclical encodings.
- Best preliminary model: Random Forest, 100 trees, maxDepth 8. Preliminary rolling one-step-ahead holdout metrics: R² 0.7894505925, RMSE 3.0825994575, MAE 2.2493014184. Clearly label as preliminary and not yet leakage-safe rolling-origin validation. Do not claim validated production accuracy.
- Other models: Linear Regression R² 0.5545666805, Random Forest baseline R² 0.5965599647, GBT R² 0.506. A 50-tree depth-5 variant on final holdout scored R² 0.7721551186, RMSE 3.2067102804, MAE 2.3427135586. Do not compare holdout and validation metrics as if same split.
- Feature importance for preliminary temporal RF: lag_14 0.3569108563; rolling_mean_7 0.1833496345; lag_1 0.1351899718; lag_7 0.1188648102; hour_cos 0.0753895686; is_weekend 0.0395411999; dow_sin 0.0235828202; hour_sin 0.0160806650; dow_cos 0.0149573756; day_of_month 0.0143643048; month_cos 0.0114400770; month_sin 0.0103287161.

DESIGN DIRECTION
- Premium dark navy / charcoal analytics workspace with electric cyan and restrained lime accents, high contrast, elegant typography, subtle grid/technical motifs, polished charts, generous spacing, refined cards. Avoid garish gradients and excessive rounded cards.
- Left sidebar navigation with Overview, Demand Forecast, Model Performance, Data Explorer, Infrastructure, Prediction History.
- Top bar with project name, date range, cluster status indicators (label status "configured / not connected" unless actual health checks are available), and clear app environment badge.
- Dashboard overview: KPI cards (66,745 sessions, 115 stations, 3 sites, 3,212 hourly observations); actual historical hourly demand chart with explanatory label (observed sessions only, selected 14:00–23:00 hours); model metrics cards with preliminary label; model comparison chart; feature importance chart; concise dataset caveats.
- Demand Forecast page: date picker, hour selector 14–23, numeric fields for lag_1, lag_7, lag_14, rolling_mean_7, derived calendar inputs where possible, Predict button, prediction result, request status, clear indication LIVE MODEL vs DEMO. Require all lag inputs. Explain that the current model requires historical lag features and is rolling one-step-ahead, not arbitrary long-range forecasting. Add a sensible recent prediction history table.
- Model Performance: comparison table/chart with accurate metrics and explicit note that metrics came from different model evaluation runs/splits where applicable. Feature importance horizontal chart.
- Data Explorer: explain dataset schema, selected period, 66,745 raw sessions, 3,212 observed hourly rows, 88% observed date-hour coverage for 14–23 in selected period, missing slots are unknown rather than zero.
- Infrastructure: visual architecture diagram: raw EV dataset -> HDFS -> YARN -> Spark SQL/DataFrames -> feature engineering -> Spark MLlib -> FastAPI inference service -> web application. Show three cluster nodes as configured from project notes (bda-master 192.168.215.161, bda-worker 192.168.215.211, bda-worker2 192.168.215.176), but do not expose these private IPs publicly in the UI; use hostnames only. Mark live connectivity as not yet verified unless health API responds.
- Prediction History: table with time, input hour/date, prediction, source (live/demo), status; empty state if no records.

FUNCTIONAL REQUIREMENTS
- All navigation works.
- Forms validate ranges and required inputs.
- Chart tooltips and responsive layout.
- No fake "live" statuses, no fake real-time data, no hardcoded prediction output masquerading as model result.
- Include a "Demo mode" badge whenever demo fallback is used.
- Provide loading, success, unavailable, and error states.
- Add a compact "How prediction works" section explaining feature inputs and ML inference.
- Make the first screen visually impressive and presentation-ready.
- Build the actual application, not a static mockup.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/e8386341-7f22-4ba2-84c9-07b5e26ee7be).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Overview historical demand chart

The Overview chart uses the observed hour-of-day means calculated from the 3,212-row Spark hourly target table for hours 14:00–23:00. It is an aggregate profile with ten hour buckets, not a reconstructed 3,212-point daily time series. Missing date-hour slots are excluded rather than filled with zero. The underlying observed hourly table remains in HDFS at `/user/anvesha2425/ev_charging/final_hourly`.

## Live ML API configuration

The deployed server-side application reads these environment variables:

- `PREDICTION_API_URL`: HTTPS base URL of the FastAPI service (for example, the Cloudflare Tunnel URL, with no `/health` or `/predict` suffix).
- `PREDICTION_API_TOKEN`: Bearer token configured on the FastAPI host. Store this only in the hosting provider's server-side environment/secret settings. **Never put it in `.env`, a `VITE_*` variable, frontend code, or Git.**

The app checks `GET /health` without authentication and sends `POST /predict` with `Authorization: Bearer <PREDICTION_API_TOKEN>`. Live inference timeout is 45 seconds to accommodate Spark startup/first-request latency. Keep the inference service and tunnel running while the web app is being used.

For local development, set both variables in the local shell or in an untracked local secrets file. Do not commit secrets.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```



## Python / Spark backend

The backend source, reproducible `output.csv` ingestion/preprocessing script,
Spark-on-YARN HDFS read-back demo, SparkPi launcher, model-training pipeline,
coverage audit, and FastAPI inference service are documented in
[backend/README.md](backend/README.md). The raw dataset and saved HDFS model are
not committed to GitHub.
