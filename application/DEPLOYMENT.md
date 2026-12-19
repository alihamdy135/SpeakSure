# Application deployment

## Next.js frontend

Set the Vercel project root directory to `application/frontend`, use the Next.js framework, and provide these server-side environment variables as required by the enabled features:

| Variable | Purpose |
|---|---|
| `MONGODB_URI` | MongoDB connection string for saved history |
| `MONGODB_DB` | Database name; defaults to `speaksure` |
| `DASHBOARD_TOKEN` | Protect dashboard and browser API operations |
| `DEVICE_TOKEN` | Authenticate Raspberry Pi device requests |
| `GROQ_API_KEY` | Speech transcription, model feedback, and flashcard generation |
| `GROQ_FEEDBACK_MODEL` | Optional feedback model override |
| `GRADER_URL` | HTTPS URL ending in `/grade` for the FastAPI grader |
| `GRADER_API_KEY` | Shared secret between the website and grader |
| `ALLOW_PROVISIONAL_GRADING` | Explicitly enables provisional grading when the trained grader is absent |
| `GRADER_MODE` | Optional benchmark route mode |

`application/frontend/.env.example` is a template. Put real values in Vercel’s encrypted environment settings or a local `.env.local`; never commit them. The website's Pi polling/upload routes need a reachable HTTPS deployment and a configured device token.

## Python grader

The grader needs the tokenizer and model checkpoint exported by `notebooks/train_three_grade_model.ipynb`. Place those files in `application/python-backend/model/`, set `MODEL_DIR` to that folder and provide `GRADER_API_KEY`. The included Dockerfile installs CPU PyTorch and launches Uvicorn. Keep the grader key identical in the website and grader environments.

## Local development

```bash
cd application/frontend
cp .env.example .env.local
npm ci
npm run dev
```

In a second terminal, if a trained checkpoint is available:

```bash
cd application/python-backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pip install torch
export GRADER_API_KEY='set-a-private-random-key'
export MODEL_DIR=model
uvicorn app:app --host 127.0.0.1 --port 8000
```

The Pi cannot reach a laptop-only grader from outside the local network. Configure a secure, reachable HTTPS grader endpoint before enabling that integration.
