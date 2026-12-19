# SpeakSure

SpeakSure is an English-to-Arabic translation-practice system. A learner receives an English prompt, answers by typing or speaking Arabic, and gets meaning-focused feedback. The website keeps practice history and daily sentence flashcards. A Raspberry Pi 2 can speak the English prompt, show the session state on its round LCD, and use a physical button to start and stop the Arabic recording.

## Project layout

```text
notebooks/             Model training and benchmark notebooks
raspberry-pi/          Pi client, GPIO/LCD/audio service, and install helpers
application/
  frontend/             Next.js website and API routes
  python-backend/       FastAPI three-grade model service
```

### Notebooks

- `notebooks/train_three_grade_model.ipynb` fine-tunes XLM-RoBERTa for `correct`, `partially_correct`, and `incorrect` translation grades. It expects a human-reviewed CSV with `exercise_id`, `english_source`, `reference_arabic`, `student_arabic`, and `grade` columns. Optional document grouping and ASR fields are described in the notebook.
- `notebooks/explainable_translation_checker.ipynb` is a separate three-class Arabic NLI prototype. Its `entailment`, `neutral`, and `contradiction` labels are not the product grades.
- `notebooks/benchmarks/` contains the small Arabic-count and SauLTC-completeness benchmark notebook sources. They require a prepared `source_pool.csv`; raw datasets are intentionally not included.

The three-grade notebook defines an **85% held-out accuracy target**. This repository does not claim that target has been reached. Evaluation should use a locked test split of human-reviewed learner answers, and results should be reported with macro-F1 and per-grade recall as well as accuracy. Do not treat NLI or constructed benchmark scores as end-to-end translation accuracy.

## Run the website

Requirements: Node.js 22 or newer and an accessible MongoDB database for persistent history.

```bash
cd application/frontend
cp .env.example .env.local
npm ci
npm run dev
```

Fill only the needed values in `.env.local`. The Next.js frontend also hosts the website API routes for attempts, transcription, flashcards, device polling, and model calls. Deploy it to Vercel with the project root set to `application/frontend`.

## Run the Python grader

Train the three-grade notebook and place its exported Hugging Face tokenizer and model files in `application/python-backend/model/`. Then configure a private grader key and start the service:

```bash
cd application/python-backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pip install torch
export GRADER_API_KEY='set-a-private-random-key'
export MODEL_DIR=model
uvicorn app:app --host 0.0.0.0 --port 8000
```

The service provides `GET /health` and authenticated `POST /grade`. It requires the trained checkpoint at runtime; model weights are not committed. For container deployment, use the included `Dockerfile` and configure the same grader key in the website environment.

## Raspberry Pi

See [`raspberry-pi/README.md`](raspberry-pi/README.md) for installation, wiring, and service commands. The record button is a momentary switch between physical pin 11 (BCM GPIO 17) and physical pin 6 (GND). The Pi needs a configured device URL/token, working network access, audio input/output, and the Waveshare LCD driver before the complete flow can run.

## Configuration and privacy

Never commit `.env` files, device tokens, database URLs, API keys, Wi-Fi passwords, recordings, private learner datasets, or trained weights. Start from the checked-in `.env.example` files and keep real values in a local environment or the hosting provider’s secret settings. The repository intentionally excludes both local dataset directories, generated delivery bundles, reports, and outputs. Check dataset licenses and consent before using any training material.

## System flow

1. The website supplies an English sentence and its approved Arabic reference.
2. A learner types an Arabic answer or asks the Pi to speak the prompt and record through its microphone.
3. The website transcribes audio and requests feedback through the configured model APIs; the optional FastAPI service returns the trained three-grade prediction.
4. The result is saved to practice history when persistent storage is configured. The Pi displays progress and result states on its LCD.

Cloud APIs, MongoDB, the trained grader checkpoint, reachable service URLs, and Raspberry Pi hardware are separately configured requirements. A public source repository does not include those credentials or runtime services.
