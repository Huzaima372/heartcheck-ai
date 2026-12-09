import { useCallback, useEffect, useState } from 'react'
import { API_URL, getHealth, getModelInfo, predict, readStore, writeStore } from './api.js'
import { DEFAULTS, FIELDS, GROUPS, SAMPLES, pct } from './schema.js'

const ROUTES = { predict: 'Predict', model: 'Model', about: 'About' }
const HISTORY_KEY = 'heartcheck.history'

function useRoute() {
  const get = () => {
    const r = window.location.hash.replace(/^#\/?/, '')
    return ROUTES[r] ? r : 'predict'
  }
  const [route, setRoute] = useState(get)
  useEffect(() => {
    const on = () => setRoute(get())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

// --------------------------------------------------------------------------- //
// API status (retries while a free Render instance wakes up)
// --------------------------------------------------------------------------- //
function useApiStatus() {
  const [status, setStatus] = useState({ state: 'connecting' })
  useEffect(() => {
    let alive = true
    let tries = 0
    async function check() {
      try {
        const h = await getHealth()
        if (!alive) return
        if (h.model_loaded) return setStatus({ state: 'online' })
        setStatus({ state: h.training ? 'training' : 'error', detail: h.error })
        if (h.training) setTimeout(check, 4000)
      } catch (e) {
        if (!alive) return
        tries += 1
        setStatus({ state: tries < 6 ? 'connecting' : 'offline', detail: e.message })
        if (tries < 6) setTimeout(check, 5000)
      }
    }
    check()
    return () => { alive = false }
  }, [])
  return status
}

function StatusBadge({ status }) {
  const text = {
    online: 'API online', connecting: 'Connecting…', training: 'Training model…', offline: 'API offline', error: 'API error',
  }[status.state]
  return <span className={`badge ${status.state}`} title={status.detail || API_URL}><i />{text}</span>
}

// --------------------------------------------------------------------------- //
// Predict page
// --------------------------------------------------------------------------- //
function Field({ f, value, onChange }) {
  return (
    <label className="field">
      <span className="field-label">{f.label}{f.unit && <em>{f.unit}</em>}</span>
      {f.type === 'select' ? (
        <select value={value} onChange={(e) => onChange(f.key, Number(e.target.value))}>
          {f.options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      ) : (
        <input type="number" inputMode="decimal" value={value} min={f.min} max={f.max} step={f.step} required
          onChange={(e) => onChange(f.key, e.target.value === '' ? '' : Number(e.target.value))} />
      )}
    </label>
  )
}

function RiskResult({ result }) {
  const p = result.probability
  return (
    <div className={`result ${result.risk_level}`}>
      <div className="result-top">
        <div>
          <div className="eyebrow">{result.model_name}</div>
          <h2>{result.label}</h2>
        </div>
        <div className="big-pct">{pct(p, 0)}</div>
      </div>
      <div className="meter" role="img" aria-label={`Estimated probability ${pct(p, 0)}`}>
        <span style={{ width: `${Math.max(p * 100, 2)}%` }} />
      </div>
      <div className="meter-scale"><span>Low</span><span>Moderate</span><span>High</span></div>
      <div className="compare">
        {Object.entries(result.all_models).map(([k, m]) => (
          <div key={k} className={k === result.model ? 'active' : ''}>
            <span>{m.name}</span><b>{pct(m.probability)}</b>
          </div>
        ))}
      </div>
      <p className="disclaimer">{result.disclaimer}</p>
    </div>
  )
}

function PredictPage({ status }) {
  const [form, setForm] = useState(() => ({ ...DEFAULTS, ...readStore('heartcheck.form', {}) }))
  const [model, setModel] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [history, setHistory] = useState(() => readStore(HISTORY_KEY, []))

  const onChange = useCallback((k, v) => setForm((f) => ({ ...f, [k]: v })), [])
  useEffect(() => writeStore('heartcheck.form', form), [form])

  async function submit(e) {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const r = await predict({ ...form, ...(model ? { model } : {}) })
      setResult(r)
      const item = { at: Date.now(), age: form.age, sex: form.sex, probability: r.probability, risk: r.risk_level, model: r.model_name }
      const next = [item, ...history].slice(0, 8)
      setHistory(next)
      writeStore(HISTORY_KEY, next)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="predict">
      <form className="card form" onSubmit={submit}>
        <div className="form-head">
          <div>
            <h1>Heart-disease risk estimate</h1>
            <p className="muted">Enter the clinical measurements below. All 13 fields are used by the model.</p>
          </div>
          <div className="presets">
            {Object.keys(SAMPLES).map((s) => (
              <button type="button" key={s} className="btn ghost sm" onClick={() => { setForm(SAMPLES[s]); setResult(null) }}>{s}</button>
            ))}
            <button type="button" className="btn ghost sm" onClick={() => { setForm(DEFAULTS); setResult(null) }}>Reset</button>
          </div>
        </div>
        {GROUPS.map((g) => (
          <fieldset key={g}>
            <legend>{g}</legend>
            <div className="grid">
              {FIELDS.filter((f) => f.group === g).map((f) => <Field key={f.key} f={f} value={form[f.key]} onChange={onChange} />)}
            </div>
          </fieldset>
        ))}
        <div className="form-foot">
          <label className="field inline">
            <span className="field-label">Model</span>
            <select value={model} onChange={(e) => setModel(e.target.value)}>
              <option value="">Best model (auto)</option>
              <option value="logistic_regression">Logistic Regression</option>
              <option value="random_forest">Random Forest</option>
            </select>
          </label>
          <button className="btn primary" disabled={loading}>
            {loading ? (status.state === 'online' ? 'Predicting…' : 'Waking up the server…') : 'Estimate risk'}
          </button>
        </div>
        {error && <div className="alert">{error}</div>}
      </form>

      <aside className="side">
        {result ? <RiskResult result={result} /> : (
          <div className="card placeholder">
            <div className="heart">♥</div>
            <h2>Your result will appear here</h2>
            <p className="muted">Fill in the form or load a sample patient, then press <b>Estimate risk</b>.</p>
          </div>
        )}
        {history.length > 0 && (
          <div className="card history">
            <div className="history-head">
              <h3>Recent estimates</h3>
              <button className="link" onClick={() => { setHistory([]); writeStore(HISTORY_KEY, []) }}>Clear</button>
            </div>
            <ul>
              {history.map((h) => (
                <li key={h.at}>
                  <span>{h.age} y, {h.sex === 1 ? 'M' : 'F'} <small>· {h.model}</small></span>
                  <b className={h.risk}>{pct(h.probability, 0)}</b>
                </li>
              ))}
            </ul>
            <p className="tiny muted">Saved in this browser only.</p>
          </div>
        )}
      </aside>
    </div>
  )
}

// --------------------------------------------------------------------------- //
// Model page
// --------------------------------------------------------------------------- //
const METRICS = [['accuracy', 'Accuracy'], ['precision', 'Precision'], ['recall', 'Recall'], ['f1', 'F1 score'], ['roc_auc', 'ROC-AUC']]

function Confusion({ cm }) {
  return (
    <div className="cm">
      <div className="cm-grid">
        <span />
        <span className="cm-h">Pred. no</span>
        <span className="cm-h">Pred. yes</span>
        <span className="cm-h side-h">Actual no</span>
        <span className="cm-cell good">{cm.tn}</span>
        <span className="cm-cell bad">{cm.fp}</span>
        <span className="cm-h side-h">Actual yes</span>
        <span className="cm-cell bad">{cm.fn}</span>
        <span className="cm-cell good">{cm.tp}</span>
      </div>
    </div>
  )
}

function Features({ items, signed }) {
  const max = Math.max(...items.map((i) => Math.abs(i.value)))
  return (
    <ul className="features">
      {items.map((i) => (
        <li key={i.feature}>
          <span className="f-label">{i.label}</span>
          <span className="f-bar">
            <span className={signed ? (i.value > 0 ? 'up' : 'down') : 'neutral'} style={{ width: `${(Math.abs(i.value) / max) * 100}%` }} />
          </span>
          <span className="f-val">{signed && i.value > 0 ? '+' : ''}{i.value.toFixed(2)}</span>
        </li>
      ))}
    </ul>
  )
}

function ModelPage() {
  const [info, setInfo] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { getModelInfo().then(setInfo).catch((e) => setError(e.message)) }, [])

  if (error) return <div className="card"><div className="alert">{error}</div></div>
  if (!info) return <div className="card loading">Loading model details…</div>

  const keys = Object.keys(info.models)
  const d = info.dataset
  return (
    <div className="model-page">
      <div className="card">
        <h1>How the model performs</h1>
        <p className="muted">
          Trained on {d.rows} patients from the {d.name} dataset ({d.positive} with heart disease, {d.negative} without).
          Scores come from a held-out test set of {d.test_size} patients and from {d.cv_folds}-fold cross-validation
          on all {d.rows}. The default model is <b>{info.models[info.best_model].name}</b>, the one with the higher
          cross-validated ROC-AUC.
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Metric</th>{keys.map((k) => <th key={k} colSpan={2}>{info.models[k].name}{k === info.best_model && <span className="pill">default</span>}</th>)}</tr>
              <tr className="sub"><th />{keys.map((k) => [<th key={k + 't'}>Test set</th>, <th key={k + 'c'}>5-fold CV</th>])}</tr>
            </thead>
            <tbody>
              {METRICS.map(([m, label]) => (
                <tr key={m}>
                  <td>{label}</td>
                  {keys.map((k) => [
                    <td key={k + 't'}>{pct(info.models[k].test[m])}</td>,
                    <td key={k + 'c'}>{pct(info.models[k].cv[m].mean)} <small>± {pct(info.models[k].cv[m].std)}</small></td>,
                  ])}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="tiny muted">
          The test set is small, so one patient moves accuracy by about 1.6 points. Cross-validation is the more reliable comparison.
        </p>
      </div>

      <div className="two">
        {keys.map((k) => (
          <div className="card" key={k}>
            <h2>{info.models[k].name}</h2>
            <h3 className="sub-h">Confusion matrix (test set)</h3>
            <Confusion cm={info.models[k].test.confusion_matrix} />
            <h3 className="sub-h">{k === 'logistic_regression' ? 'Strongest coefficients' : 'Most important features'}</h3>
            {k === 'logistic_regression' && <p className="tiny muted"><span className="dot up" /> raises risk <span className="dot down" /> lowers risk</p>}
            <Features items={info.models[k].top_features} signed={k === 'logistic_regression'} />
          </div>
        ))}
      </div>
    </div>
  )
}

// --------------------------------------------------------------------------- //
// About page
// --------------------------------------------------------------------------- //
function AboutPage() {
  return (
    <div className="card prose">
      <h1>About this project</h1>
      <p>
        HeartCheck AI predicts whether a patient is likely to have heart disease from 13 routine clinical measurements.
        It is built from a Week 1 machine-learning notebook on the UCI Heart Disease (Cleveland) dataset.
      </p>
      <h2>Pipeline</h2>
      <ol>
        <li><b>Data:</b> 303 patients, 13 features. The target is 1 when angiography showed heart disease (UCI <code>num</code> 1–4).</li>
        <li><b>Cleaning:</b> 6 missing values in <code>ca</code> and <code>thal</code> are filled with the median / most frequent value.</li>
        <li><b>Scaling &amp; encoding:</b> age, blood pressure, cholesterol, max heart rate and ST depression are Min-Max scaled; chest pain, slope, thal, ECG and vessel count are one-hot encoded.</li>
        <li><b>Models:</b> Logistic Regression and Random Forest, compared on an 80/20 split and with 5-fold cross-validation.</li>
        <li><b>Serving:</b> all preprocessing lives inside a scikit-learn pipeline, so the API applies exactly the same steps to new patients.</li>
      </ol>
      <h2>Important</h2>
      <p>
        This is an educational project. The model learned from a small, decades-old dataset from one hospital and
        <b> cannot diagnose heart disease</b>. Anyone with symptoms such as chest pain or shortness of breath should
        see a doctor.
      </p>
      <h2>Credits</h2>
      <p>
        Dataset: Janosi, Steinbrunn, Pfisterer &amp; Detrano (1989), <a href="https://archive.ics.uci.edu/dataset/45/heart+disease" target="_blank" rel="noreferrer">UCI Machine Learning Repository</a>, CC BY 4.0.
        Built with scikit-learn, FastAPI and React.
      </p>
      <p className="tiny muted">API: <code>{API_URL}</code> · <a href={`${API_URL}/docs`} target="_blank" rel="noreferrer">API docs</a></p>
    </div>
  )
}

// --------------------------------------------------------------------------- //
export default function App() {
  const route = useRoute()
  const status = useApiStatus()
  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/predict"><span className="logo">♥</span>HeartCheck <b>AI</b></a>
        <nav>
          {Object.entries(ROUTES).map(([k, label]) => (
            <a key={k} href={`#/${k}`} className={route === k ? 'active' : ''}>{label}</a>
          ))}
        </nav>
        <StatusBadge status={status} />
      </header>
      <main className="container">
        {route === 'predict' && <PredictPage status={status} />}
        {route === 'model' && <ModelPage />}
        {route === 'about' && <AboutPage />}
      </main>
      <footer className="footer">Educational project · Not a medical device · UCI Heart Disease dataset</footer>
    </div>
  )
}
