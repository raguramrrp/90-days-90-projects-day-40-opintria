import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.core.database import SessionLocal
from app.ml.train import train_and_evaluate
from app.models.entities import ModelVersion
from app.services.bootstrap import initialize_database


def main():
    dataset_path = ROOT / "data" / "ml_training_benchmark.csv"
    summary = train_and_evaluate(
        dataset_path=dataset_path,
        dataset_reference="data/ml_training_benchmark.csv",
        save_artifact=True,
    )

    db = SessionLocal()
    try:
        initialize_database(db)
        db.add(
            ModelVersion(
                model_name=summary["selected_model"],
                version=summary["version"],
                evaluation_metrics=summary["selected_metrics"],
                training_dataset_reference=summary["dataset_reference"],
            )
        )
        db.commit()
    finally:
        db.close()

    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
