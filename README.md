# ❤️ HeartCheck AI — Heart Disease Prediction

Full-stack web app built from the Week 01 notebook: a **React** site (Vercel) where you
enter 13 clinical measurements and get a heart-disease probability from a
**scikit-learn** model served by a **FastAPI** backend (Render).

Trained on the **UCI Heart Disease (Cleveland)** dataset: 303 patients, 139 with heart disease.

See [Huzaima Aneeq’s HeartCheck AI project notes](https://huzaima.aneeqorax.site/projects/heartcheck-ai/) for a walkthrough of the inputs and how to interpret the demo. This is an educational project and should not be used for clinical decisions.

```
heartcheck-ai/
├── backend/                  FastAPI API → Render
│   ├── app/main.py           /health, /api/predict, /api/model-info, /api/schema
│   ├── app/train.py          trains both models (same steps as the notebook)
│   ├── app/features.py       feature list + form schema
│   ├── data/heart.csv        UCI Cleveland data (bundled, no download at build time)
│   ├── models/               generated .joblib pipelines + model_info.json
│   ├── requirements.txt
│   └── Dockerfile            optional container deploy
├── frontend/                 React + Vite → Vercel
│   ├── src/App.jsx           Predict, Model and About pages
│   ├── src/schema.js         form fields + sample patients
│   └── vercel.json
├── ml/
│   ├── disease_prediction.ipynb            revised notebook (with outputs)
│   └── original/                           your Week 01 notebook + report
└── render.yaml               Render Blueprint
```

## Features

- **Predict:** 13-field form grouped by Patient / Symptoms & ECG / Exercise test / Imaging,
  two sample patients from the dataset, choice of model, a risk meter (low / moderate /
  high) and both models' probabilities side by side. Recent estimates are kept in the browser.
- **Model:** test-set and 5-fold cross-validation metrics, confusion matrices, the strongest
  Logistic Regression coefficients and Random Forest feature importances.
- **About:** the pipeline, dataset credits and a clear "not a diagnosis" notice.
- API status badge that waits for a sleeping Render instance to wake up.

## Results

| Model | Test accuracy | Test ROC-AUC | 5-fold CV accuracy | 5-fold CV ROC-AUC |
|---|---|---|---|---|
| **Logistic Regression** (default) | 85.2% | 0.933 | **85.8% ± 2.2** | **0.919 ± 0.025** |
| Random Forest | 90.2% | 0.945 | 83.2% ± 2.9 | 0.906 ± 0.024 |

Random Forest wins on the single 61-patient test split, but Logistic Regression is better
and steadier under cross-validation, so the API uses it by default. Both can be selected in
the app.

### What changed from the Week 01 notebook

| Issue | Fix |
|---|---|
| Scaler fitted on all data before the split (test-set leakage) | Imputation, scaling and one-hot encoding live in a `Pipeline` fitted on training data only |
| Logistic Regression "recall" printed the accuracy | Fixed: recall is 84.4% |
| README/report precision (87.0%, 89.0%) didn't match the notebook output (90.0%, 90.3%) | Metrics are now computed and saved by `train.py` and shown live on the Model page |
| README said `oldpeak`, `exang`, `ca` correlate negatively and `thalach` positively | Reversed: `oldpeak` +0.42, `exang` +0.43, `ca` +0.46, `thalach` −0.42 |
| Winner chosen from one small split | Added 5-fold stratified cross-validation and ROC-AUC |
| `fillna(inplace=True)` / slice-assignment warnings, unused imports | Removed |

---

## 1. Put the project on GitHub

```bash
cd heartcheck-ai
git init && git add . && git commit -m "HeartCheck AI"
git branch -M main
git remote add origin https://github.com/<you>/heartcheck-ai.git
git push -u origin main
```

## 2. Deploy the backend on Render

1. <https://dashboard.render.com> → **New → Blueprint** → choose your repository.
2. Render reads `render.yaml` and creates **heartcheck-api** → **Apply**.
3. The build installs the packages and trains both models (a few seconds). The log shows
   the accuracy of each model.
4. Open `https://heartcheck-api.onrender.com/health` → `"model_loaded": true`.
   Interactive API docs: `/docs`.

<details><summary>Manual setup instead of Blueprint</summary>

New → Web Service → your repo:

- Root Directory: `backend`
- Runtime: Python 3
- Build Command: `pip install -r requirements.txt && python -m app.train`
- Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Health Check Path: `/health`
- Environment: `PYTHON_VERSION=3.11.9`, `ALLOWED_ORIGINS=*`
</details>

## 3. Deploy the frontend on Vercel

1. <https://vercel.com/new> → import the same repository.
2. **Root Directory:** `frontend` (Vite is detected automatically).
3. **Environment variable:** `VITE_API_URL` = your Render URL, e.g.
   `https://heartcheck-api.onrender.com` (no trailing slash needed).
4. **Deploy.** If you change `VITE_API_URL` later, redeploy (it's baked in at build time).

## 4. Lock down CORS (recommended)

Render → heartcheck-api → **Environment**: `ALLOWED_ORIGINS=https://your-app.vercel.app`
(and optionally `ALLOWED_ORIGIN_REGEX=https://your-app-.*\.vercel\.app` for preview deploys).

---

## Run locally

```bash
# backend
cd backend
python -m venv venv
source venv/bin/activate            # Windows: venv\Scripts\activate
pip install -r requirements.txt
python -m app.train                 # creates models/*.joblib + model_info.json
uvicorn app.main:app --reload --port 8000    # docs: http://localhost:8000/docs

# frontend (second terminal)
cd frontend
cp .env.example .env                # set VITE_API_URL=http://localhost:8000
npm install
npm run dev                         # http://localhost:5173
```

## API

| Method | Path | Description |
|---|---|---|
| GET | `/health` | `model_loaded`, `training`, `error` |
| GET | `/api/schema` | Feature list and allowed values |
| GET | `/api/model-info` | Metrics (test + CV), confusion matrices, top features, dataset info |
| POST | `/api/predict` | 13 features (+ optional `model`) → `prediction`, `probability`, `risk_level`, `all_models` |

Example:

```bash
curl -X POST https://heartcheck-api.onrender.com/api/predict \
  -H "Content-Type: application/json" \
  -d '{"age":67,"sex":1,"cp":4,"trestbps":160,"chol":286,"fbs":0,"restecg":2,
       "thalach":108,"exang":1,"oldpeak":1.5,"slope":2,"ca":3,"thal":3}'
```

Feature coding (UCI): `cp` 1 typical angina · 2 atypical · 3 non-anginal · 4 asymptomatic;
`restecg` 0 normal · 1 ST-T abnormality · 2 LV hypertrophy; `slope` 1 up · 2 flat · 3 down;
`ca` 0–3; `thal` 3 normal · 6 fixed defect · 7 reversible defect.

## Notes

- **Render free plan** sleeps after 15 minutes idle; the first request can take 30–60 s.
  The site shows "Connecting…" and retries automatically.
- Models are trained during the Render build (and again on startup if the files are
  missing), so they always match the installed scikit-learn version.
- **Educational project only.** 303 patients from one hospital in the 1980s is far too
  little data for medical use. This app does not diagnose heart disease.

## Dataset

Janosi, A., Steinbrunn, W., Pfisterer, M., & Detrano, R. (1989). *Heart Disease* [Dataset].
UCI Machine Learning Repository. <https://doi.org/10.24432/C52P4X> (CC BY 4.0)
