import argparse
import json
from pathlib import Path
from typing import Any, Dict, List, Optional

import joblib
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import IsolationForest
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import GroupShuffleSplit, StratifiedShuffleSplit
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

from app.ml.engine import ARTIFACTS_DIR, MODEL_PATH
from app.ml.features import extract_text_features


def _build_structural_matrix(texts: List[str], ratings: List[Optional[float]]) -> np.ndarray:
    rows = []
    for text, rating in zip(texts, ratings):
        f = extract_text_features(text, rating=rating)
        rows.append([
            f["word_count"],
            f["word_diversity"],
            f["repeated_phrase_frequency"],
            f["promotional_wording_frequency"],
            f["sentiment_intensity"],
            f["excessive_punctuation"],
        ])
    return np.array(rows, dtype=float)


def train_and_evaluate(
    dataset_path: Path,
    dataset_reference: str = "custom-labeled-dataset",
    save_artifact: bool = True,
) -> Dict[str, Any]:
    df = pd.read_csv(dataset_path)
    required_cols = {"review_text", "label"}
    if not required_cols.issubset(set(df.columns)):
        raise ValueError(f"Dataset must contain columns {required_cols}. Found: {list(df.columns)}")

    df = df.dropna(subset=["review_text", "label"]).copy()
    df["review_text"] = df["review_text"].astype(str)
    df["label"] = df["label"].astype(int)

    if len(df) < 20 or df["label"].nunique() < 2:
        raise ValueError("Dataset must contain at least 20 rows and both classes (0 and 1).")

    texts = df["review_text"].tolist()
    labels = df["label"].values
    ratings = df["rating"].tolist() if "rating" in df.columns else [None] * len(df)

    # Use product-separated split when product_id exists and has >= 5 unique products
    if "product_id" in df.columns and df["product_id"].nunique() >= 5:
        splitter = GroupShuffleSplit(n_splits=1, test_size=0.25, random_state=42)
        train_idx, test_idx = next(splitter.split(texts, labels, groups=df["product_id"]))
        split_strategy = "product_grouped_split"
    else:
        splitter = StratifiedShuffleSplit(n_splits=1, test_size=0.25, random_state=42)
        train_idx, test_idx = next(splitter.split(texts, labels))
        split_strategy = "stratified_split"

    X_train = [texts[i] for i in train_idx]
    y_train = labels[train_idx]
    X_test = [texts[i] for i in test_idx]
    y_test = labels[test_idx]

    candidates = {
        "tfidf_logreg": Pipeline([
            ("tfidf", TfidfVectorizer(ngram_range=(1, 2), max_features=8000, sublinear_tf=True)),
            ("clf", LogisticRegression(max_iter=1000, class_weight="balanced", random_state=42)),
        ]),
        "tfidf_calibrated_svm": Pipeline([
            ("tfidf", TfidfVectorizer(ngram_range=(1, 2), max_features=8000, sublinear_tf=True)),
            ("clf", CalibratedClassifierCV(LinearSVC(class_weight="balanced", random_state=42), cv=3)),
        ]),
    }

    best_name = None
    best_pipe = None
    best_metrics = None
    all_results = {}

    for name, pipe in candidates.items():
        pipe.fit(X_train, y_train)
        preds = pipe.predict(X_test)
        probs = pipe.predict_proba(X_test)[:, 1]

        cm = confusion_matrix(y_test, preds, labels=[0, 1])
        tn, fp, fn, tp = cm.ravel()
        fpr = float(fp / max(1, fp + tn))

        metrics = {
            "accuracy": round(float(accuracy_score(y_test, preds)), 4),
            "precision": round(float(precision_score(y_test, preds, zero_division=0)), 4),
            "recall": round(float(recall_score(y_test, preds, zero_division=0)), 4),
            "f1": round(float(f1_score(y_test, preds, zero_division=0)), 4),
            "roc_auc": round(float(roc_auc_score(y_test, probs)), 4) if len(set(y_test)) > 1 else 0.0,
            "pr_auc": round(float(average_precision_score(y_test, probs)), 4) if len(set(y_test)) > 1 else 0.0,
            "false_positive_rate": round(fpr, 4),
            "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
        }
        all_results[name] = metrics
        if best_metrics is None or metrics["f1"] > best_metrics["f1"]:
            best_name = name
            best_pipe = pipe
            best_metrics = metrics

    # Fit Isolation Forest on genuine training structural features
    genuine_train_texts = [X_train[i] for i in range(len(X_train)) if y_train[i] == 0]
    genuine_train_ratings = [ratings[train_idx[i]] for i in range(len(X_train)) if y_train[i] == 0]
    iso = None
    if len(genuine_train_texts) >= 10:
        struct_mat = _build_structural_matrix(genuine_train_texts, genuine_train_ratings)
        iso = IsolationForest(contamination=0.08, random_state=42)
        iso.fit(struct_mat)

    version_tag = f"opintria-{best_name}-v1.0"
    summary = {
        "selected_model": best_name,
        "version": version_tag,
        "split_strategy": split_strategy,
        "train_size": len(X_train),
        "test_size": len(X_test),
        "dataset_reference": dataset_reference,
        "selected_metrics": best_metrics,
        "candidate_comparison": all_results,
    }

    if save_artifact:
        ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
        joblib.dump(
            {
                "classifier": best_pipe,
                "isolation_forest": iso,
                "version": version_tag,
                "metrics": best_metrics,
                "dataset_reference": dataset_reference,
            },
            MODEL_PATH,
        )
        summary["artifact_path"] = str(MODEL_PATH)

    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train and evaluate OPINTRIA review authenticity model.")
    parser.add_argument("--dataset", required=True, help="Path to labeled CSV dataset (review_text, label, ...)")
    parser.add_argument("--reference", default="local-labeled-csv", help="Dataset reference / provenance")
    args = parser.parse_args()
    result = train_and_evaluate(Path(args.dataset), dataset_reference=args.reference)
    print(json.dumps(result, indent=2))
