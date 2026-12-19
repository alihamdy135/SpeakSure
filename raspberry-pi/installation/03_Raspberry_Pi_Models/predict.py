#!/usr/bin/env python3
"""Run a SpeakSure benchmark tree using Python's standard library."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re

COUNT_PATTERN = re.compile(r"العدد المسجّل للفئة «([^»]+)» هو (\d+)\.")
WORD_PATTERN = re.compile(r"[^\W_]+")
ARABIC_MARKS = re.compile(r"[\u064b-\u065f\u0670]")


def features_for(model_type, record):
    if model_type == "arabic_count_inference":
        premise = COUNT_PATTERN.match(record["premise"])
        hypothesis = COUNT_PATTERN.fullmatch(record["hypothesis"])
        if premise is None or hypothesis is None:
            raise ValueError("Expected structured Arabic count statements used by this benchmark.")
        return [float(premise[1] == hypothesis[1]), float(premise[2] == hypothesis[2])]
    if model_type == "saultc_completeness":
        def words(text):
            return WORD_PATTERN.findall(ARABIC_MARKS.sub("", text).casefold())
        reference = Counter(words(record["reference_arabic"]))
        answer = Counter(words(record["student_arabic"]))
        common = sum((reference & answer).values())
        nr, na = sum(reference.values()), sum(answer.values())
        return [common / max(1, nr), common / max(1, na), na / max(1, nr)]
    raise ValueError("Unsupported model type: " + str(model_type))


def float32(value):
    # scikit-learn casts tree input features to float32 before comparing.
    import struct
    return struct.unpack("f", struct.pack("f", float(value)))[0]


def predict(model, record):
    values = [float32(x) for x in features_for(model["model_type"], record)]
    node = 0
    for _ in range(len(model["nodes"])):
        entry = model["nodes"][node]
        if entry["feature"] < 0:
            return entry["label"]
        feature = entry["feature"]
        node = entry["left"] if values[feature] <= entry["threshold"] else entry["right"]
    raise ValueError("Invalid cyclic tree.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path, required=True)
    parser.add_argument("--input", type=Path, required=True, help="JSON object containing the benchmark input fields")
    args = parser.parse_args()
    model = json.loads(args.model.read_text(encoding="utf-8"))
    record = json.loads(args.input.read_text(encoding="utf-8"))
    print(json.dumps({"grade": predict(model, record), "scope": model["scope"]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
