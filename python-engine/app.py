"""
IPO VALA OFFICIAL — FastAPI reference service.

Endpoints mirror the Next.js API routes (same JSON contracts):
  GET  /health            liveness + model registry summary
  GET  /models            full weight tables (transparency)
  POST /predict/listing   Listing AI — factor-by-factor transparent prediction
  POST /score/fundamental Fundamental AI — 100-point score + red flags + verdict
  POST /metrics/accuracy  Accuracy engine — directional acc, precision/recall,
                          MAE, RMSE, Brier, calibration bins

Run:  uvicorn app:app --reload --port 8000   (from python-engine/)
Docs: http://localhost:8000/docs
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from fastapi import FastAPI
from pydantic import BaseModel, Field

from engines import (
    MODEL_REGISTRY,
    compute_accuracy,
    compute_fundamental_score,
    compute_listing_prediction,
)

app = FastAPI(
    title="IPO VALA OFFICIAL — Reference AI Engines",
    version="1.0.0",
    description=(
        "Transparent, fixed-weight IPO research engines (Listing AI + Fundamental AI). "
        "Research support only — NOT investment advice. No guaranteed returns."
    ),
)


class ListingRequest(BaseModel):
    gmpPct: Optional[float] = None
    subTotal: Optional[float] = None
    subQib: Optional[float] = None
    subRetail: Optional[float] = None
    valuationGapPct: Optional[float] = None
    sentiment: Optional[str] = Field(default=None, description="RISK_ON | NEUTRAL | RISK_OFF")
    comparableMedianPct: Optional[float] = None
    comparableCount: Optional[int] = None
    baseRatePct: Optional[float] = None
    board: Optional[str] = "MAINBOARD"


class FundamentalRequest(BaseModel):
    revenue: Optional[List[Optional[float]]] = None
    pat: Optional[List[Optional[float]]] = None
    cfo: Optional[List[Optional[float]]] = None
    receivables: Optional[List[Optional[float]]] = None
    debt: Optional[float] = None
    equity: Optional[float] = None
    ebitda: Optional[float] = None
    roe: Optional[float] = None
    pe: Optional[float] = None
    peerPe: Optional[float] = None
    topCustomerPct: Optional[float] = None
    top3CustomersPct: Optional[float] = None
    topSupplierPct: Optional[float] = None
    relatedPartyTxnPct: Optional[float] = None
    promoterHoldingPct: Optional[float] = None
    pledgePct: Optional[float] = None
    auditorChangedRecently: Optional[bool] = None
    auditorTier: Optional[str] = None
    boardIndependent: Optional[bool] = None
    orderBookToRevenue: Optional[float] = None
    orderBookTrend: Optional[str] = None
    ordersApplicable: Optional[bool] = None
    ofsPct: Optional[float] = None
    freshForGrowthPct: Optional[float] = None
    materialLitigation: Optional[str] = None
    businessQuality: Optional[str] = None
    industryTailwind: Optional[str] = None
    managementTrackRecord: Optional[str] = None
    growthVisibility: Optional[str] = None


class AccuracyRequest(BaseModel):
    rows: List[Dict[str, Any]] = Field(
        description="Each row: {probPositive, expReturnMid, actualListingGainPct, isBacktest}"
    )
    modelType: str = "LISTING"
    modelVersion: str = "v1.0"


@app.get("/health")
def health() -> Dict[str, Any]:
    return {
        "status": "ok",
        "service": "ipo-vala-reference-engines",
        "models": [
            {"name": m["name"], "version": m["version"], "modelType": m["modelType"], "active": True}
            for m in MODEL_REGISTRY.values()
        ],
        "disclaimer": "Research support only. Not investment advice. No guaranteed returns.",
    }


@app.get("/models")
def models() -> Dict[str, Any]:
    return {"registry": MODEL_REGISTRY}


@app.post("/predict/listing")
def predict_listing(req: ListingRequest) -> Dict[str, Any]:
    return {"output": compute_listing_prediction(req.model_dump())}


@app.post("/score/fundamental")
def score_fundamental(req: FundamentalRequest) -> Dict[str, Any]:
    return {"output": compute_fundamental_score(req.model_dump())}


@app.post("/metrics/accuracy")
def metrics_accuracy(req: AccuracyRequest) -> Dict[str, Any]:
    return {"metrics": compute_accuracy(req.rows, req.modelType, req.modelVersion)}
