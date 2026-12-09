// Form definition — matches backend/app/features.py (UCI Cleveland coding).
export const FIELDS = [
  { key: 'age', label: 'Age', unit: 'years', type: 'number', min: 18, max: 100, step: 1, group: 'Patient' },
  { key: 'sex', label: 'Sex', type: 'select', options: [[1, 'Male'], [0, 'Female']], group: 'Patient' },
  { key: 'trestbps', label: 'Resting blood pressure', unit: 'mm Hg', type: 'number', min: 80, max: 220, step: 1, group: 'Patient' },
  { key: 'chol', label: 'Serum cholesterol', unit: 'mg/dl', type: 'number', min: 100, max: 600, step: 1, group: 'Patient' },
  { key: 'fbs', label: 'Fasting blood sugar > 120 mg/dl', type: 'select', options: [[0, 'No'], [1, 'Yes']], group: 'Patient' },
  { key: 'cp', label: 'Chest pain type', type: 'select', group: 'Symptoms & ECG',
    options: [[1, 'Typical angina'], [2, 'Atypical angina'], [3, 'Non-anginal pain'], [4, 'Asymptomatic']] },
  { key: 'restecg', label: 'Resting ECG', type: 'select', group: 'Symptoms & ECG',
    options: [[0, 'Normal'], [1, 'ST-T wave abnormality'], [2, 'Left ventricular hypertrophy']] },
  { key: 'thalach', label: 'Max heart rate achieved', unit: 'bpm', type: 'number', min: 60, max: 220, step: 1, group: 'Exercise test' },
  { key: 'exang', label: 'Exercise-induced angina', type: 'select', options: [[0, 'No'], [1, 'Yes']], group: 'Exercise test' },
  { key: 'oldpeak', label: 'ST depression (oldpeak)', unit: 'mm', type: 'number', min: 0, max: 7, step: 0.1, group: 'Exercise test' },
  { key: 'slope', label: 'Slope of peak exercise ST', type: 'select', group: 'Exercise test',
    options: [[1, 'Upsloping'], [2, 'Flat'], [3, 'Downsloping']] },
  { key: 'ca', label: 'Major vessels (fluoroscopy)', type: 'select', group: 'Imaging',
    options: [[0, '0'], [1, '1'], [2, '2'], [3, '3']] },
  { key: 'thal', label: 'Thallium stress test', type: 'select', group: 'Imaging',
    options: [[3, 'Normal'], [6, 'Fixed defect'], [7, 'Reversible defect']] },
]

export const GROUPS = ['Patient', 'Symptoms & ECG', 'Exercise test', 'Imaging']

// Real patients from the dataset (rows 2 and 5), handy for a quick demo.
export const SAMPLES = {
  'Sample A': { age: 67, sex: 1, cp: 4, trestbps: 160, chol: 286, fbs: 0, restecg: 2, thalach: 108, exang: 1, oldpeak: 1.5, slope: 2, ca: 3, thal: 3 },
  'Sample B': { age: 41, sex: 0, cp: 2, trestbps: 130, chol: 204, fbs: 0, restecg: 2, thalach: 172, exang: 0, oldpeak: 1.4, slope: 1, ca: 0, thal: 3 },
}

export const DEFAULTS = { age: 54, sex: 1, cp: 3, trestbps: 130, chol: 240, fbs: 0, restecg: 0, thalach: 150, exang: 0, oldpeak: 1.0, slope: 1, ca: 0, thal: 3 }

export const pct = (x, d = 1) => `${(x * 100).toFixed(d)}%`
