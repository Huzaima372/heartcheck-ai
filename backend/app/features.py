"""Feature definitions shared by training and the API (UCI Cleveland coding)."""

NUMERIC = ["age", "trestbps", "chol", "thalach", "oldpeak"]
BINARY = ["sex", "fbs", "exang"]
CATEGORICAL = ["cp", "slope", "thal", "restecg", "ca"]
FEATURES = NUMERIC + BINARY + CATEGORICAL  # column order used by the models
TARGET = "target"

# Human-readable schema, also sent to the frontend to build the form.
SCHEMA = {
    "age": {"label": "Age", "short": "Age", "unit": "years", "type": "number", "min": 18, "max": 100, "step": 1},
    "sex": {"label": "Sex", "short": "Sex", "type": "select", "options": [[1, "Male"], [0, "Female"]]},
    "cp": {"label": "Chest pain type", "short": "Chest pain", "type": "select", "options": [
        [1, "Typical angina"], [2, "Atypical angina"], [3, "Non-anginal pain"], [4, "Asymptomatic"]]},
    "trestbps": {"label": "Resting blood pressure", "short": "Resting BP", "unit": "mm Hg", "type": "number", "min": 80, "max": 220, "step": 1},
    "chol": {"label": "Serum cholesterol", "short": "Cholesterol", "unit": "mg/dl", "type": "number", "min": 100, "max": 600, "step": 1},
    "fbs": {"label": "Fasting blood sugar > 120 mg/dl", "short": "High fasting sugar", "type": "select", "options": [[0, "No"], [1, "Yes"]]},
    "restecg": {"label": "Resting ECG", "short": "Resting ECG", "type": "select", "options": [
        [0, "Normal"], [1, "ST-T wave abnormality"], [2, "Left ventricular hypertrophy"]]},
    "thalach": {"label": "Maximum heart rate achieved", "short": "Max heart rate", "unit": "bpm", "type": "number", "min": 60, "max": 220, "step": 1},
    "exang": {"label": "Exercise-induced angina", "short": "Exercise angina", "type": "select", "options": [[0, "No"], [1, "Yes"]]},
    "oldpeak": {"label": "ST depression (oldpeak)", "short": "ST depression", "unit": "mm", "type": "number", "min": 0, "max": 7, "step": 0.1},
    "slope": {"label": "Slope of peak exercise ST segment", "short": "ST slope", "type": "select", "options": [
        [1, "Upsloping"], [2, "Flat"], [3, "Downsloping"]]},
    "ca": {"label": "Major vessels coloured by fluoroscopy", "short": "Vessels on fluoroscopy", "type": "select", "options": [
        [0, "0"], [1, "1"], [2, "2"], [3, "3"]]},
    "thal": {"label": "Thalassemia (thallium test)", "short": "Thallium test", "type": "select", "options": [
        [3, "Normal"], [6, "Fixed defect"], [7, "Reversible defect"]]},
}

# Readable names for one-hot columns in feature-importance charts.
def pretty(name: str) -> str:
    base, _, value = name.partition("_")
    spec = SCHEMA.get(base)
    if not spec:
        return name
    if not value:
        if name in BINARY:  # coefficient refers to the value 1
            yes = dict((c, t) for c, t in spec["options"]).get(1)
            return f"{spec.get('short', spec['label'])}: {yes}"
        return spec.get("short", spec["label"])
    try:
        v = int(float(value))
    except ValueError:
        return f"{spec.get('short', spec['label'])}: {value}"
    label = spec.get("short", spec["label"])
    for code, text in spec.get("options", []):
        if code == v:
            return f"{label}: {text}"
    return f"{label}: {value}"
