# IPO VALA OFFICIAL — Python Reference Engines (FastAPI)

Mirrors the TypeScript engines (`src/lib/engines/`) exactly: same fixed
weights, same curves, same thresholds, same APPLY/CONSIDER/AVOID table.
Parity is enforced by golden fixtures generated from the TypeScript code.

## Run

```bash
cd python-engine
pip install -r requirements.txt
uvicorn app:app --reload --port 8000
# Interactive docs: http://localhost:8000/docs
```

## Test

```bash
cd python-engine
python tests/test_engines.py      # standalone runner
# or
pytest tests/ -v
```

10 tests: golden parity (numbers identical to TypeScript), curve clamping,
base-rate shrinkage, undersubscription warnings, INSUFFICIENT_DATA
withholding, red-flag/AVOID escalation, verdict table, empty-data honesty.

## Endpoints

| Endpoint | Purpose |
|---|---|
| `GET /health` | Liveness + registered models |
| `GET /models` | Full weight tables (transparency) |
| `POST /predict/listing` | Listing AI — GMP/subscription/valuation/sentiment/comparables → probability, range, risk, factor table |
| `POST /score/fundamental` | Fundamental AI — 100-point score, red flags, verdict, missing-data list |
| `POST /metrics/accuracy` | Directional accuracy, precision/recall, MAE, RMSE, Brier, calibration |

## Guarantees & limits

- Pre-listing data only in Listing AI (no leakage).
- Missing inputs score 0 and are listed — never estimated.
- Small samples are labelled "NOT statistically significant".
- Research support only. Not investment advice. No guaranteed returns.
