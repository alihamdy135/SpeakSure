# SpeakSure notebooks

- `train_three_grade_model.ipynb`: main XLM-RoBERTa training workflow for the product grades. It needs a reviewed learner-answer CSV; see the first notebook section for the schema and grouped split rules.
- `explainable_translation_checker.ipynb`: a separate Arabic NLI prototype. NLI classes are not product grades.
- `benchmarks/arabic_nli_count_model.ipynb` and `benchmarks/saultc_completeness_model.ipynb`: controlled constructed-data benchmarks for the compact decision-tree models. Each expects its own prepared `source_pool.csv`.

Data and exported model weights are not checked in. Keep any learner records or licensed source data in a private storage location. Run the notebooks in Kaggle or another environment with the required data attached and a GPU where available. The configured accuracy target is not evidence of a measured result; report only metrics from an actual locked-test run.
