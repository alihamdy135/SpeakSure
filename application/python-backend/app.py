import os
import secrets
import unicodedata
from contextlib import asynccontextmanager

import torch
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field
from transformers import AutoModelForSequenceClassification, AutoTokenizer

GRADES = ["correct", "partially_correct", "incorrect"]


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.api_key = os.environ["GRADER_API_KEY"]
    if not app.state.api_key:
        raise ValueError("GRADER_API_KEY must be set.")
    path = os.environ.get("MODEL_DIR", "model")
    app.state.tokenizer = AutoTokenizer.from_pretrained(path, local_files_only=True)
    app.state.model = AutoModelForSequenceClassification.from_pretrained(path, local_files_only=True)
    config = app.state.model.config
    if list(config.id2label.values()) != GRADES:
        raise ValueError("Load the three-grade SpeakSure checkpoint exported by the notebook.")
    app.state.model.eval()
    yield


app = FastAPI(title="SpeakSure grader", lifespan=lifespan)


class GradeInput(BaseModel):
    reference: str = Field(min_length=1, max_length=2000)
    answer: str = Field(min_length=1, max_length=2000)


def normalize(text: str) -> str:
    return " ".join(unicodedata.normalize("NFC", text).split())


@app.get("/health")
def health():
    return {"status": "ready"}


@app.post("/grade")
def grade(data: GradeInput, authorization: str = Header(default="")):
    expected = f"Bearer {app.state.api_key}".encode()
    if not secrets.compare_digest(authorization.encode(), expected):
        raise HTTPException(status_code=401, detail="Invalid grader key.")
    reference, answer = normalize(data.reference), normalize(data.answer)
    if not reference or not answer:
        raise HTTPException(status_code=422, detail="Both Arabic text inputs are required.")
    model = app.state.model
    tokens = app.state.tokenizer(
        reference, answer, truncation=True, max_length=model.config.speaksure_max_length, return_tensors="pt"
    )
    with torch.inference_mode():
        probabilities = model(**tokens).logits.softmax(dim=-1)[0]
    return {"grade": model.config.id2label[int(probabilities.argmax())]}
