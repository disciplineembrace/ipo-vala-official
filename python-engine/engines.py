"""
IPO VALA OFFICIAL — Python FastAPI reference engines.

This service MIRRORS the TypeScript engines in src/lib/engines/ exactly:
same fixed weights, same curves, same thresholds, same verdict table.
It exists so the AI logic can be hosted/scaled independently (e.g. on a
Python service or job runner) while staying numerically identical to the
website implementation. Parity is enforced by tests/test_engines.py using
golden fixtures generated from the TypeScript implementation.

Design rules (identical to the TS version):
 - Listing AI uses ONLY pre-listing data; confidence = weighted data
   completeness; unknown inputs shrink the probability toward the empirical
   base rate instead of inventing precision.
 - Fundamental AI is a fixed 100-point score; missing inputs score 0 and are
   listed separately (coverage shows what was assessable).
 - Nothing here is investment advice and nothing guarantees returns.
"""

from __future__ import annotations

import math
from typing import Any, Dict, List, Optional, Sequence, Tuple

MODEL_REGISTRY: Dict[str, Dict[str, Any]] = {
    "listingAI": {
        "name": "listing-ai",
        "version": "v1.0",
        "modelType": "LISTING",
        "notes": (
            "Transparent weighted score -> logistic probability of positive listing. "
            "Uses ONLY pre-listing data (GMP, subscription, valuation gap, sentiment, "
            "comparable IPOs). No leakage: inputs are frozen at IPO close."
        ),
        "weights": {"gmp": 0.3, "subscription": 0.25, "valuation": 0.2, "sentiment": 0.15, "comparables": 0.1},
    },
    "fundamentalAI": {
        "name": "fundamental-ai",
        "version": "v1.0",
        "modelType": "FUNDAMENTAL",
        "notes": (
            "Fixed 100-point due-diligence score. Missing inputs score 0 and are listed "
            "separately; coverage = share of the 100 points assessable from available data."
        ),
        "weights": {
            "business": 10, "financials": 15, "cashflow": 10, "management": 10,
            "governance": 8, "valuation": 10, "dependency": 8, "orders": 5,
            "debt": 8, "litigation": 4, "growth": 8, "ipoStructure": 4,
        },
    },
    "longTermAI": {
        "name": "long-term-ai",
        "version": "v1.0",
        "modelType": "LONG_TERM",
        "notes": (
            "Separate model (do not reuse listing weights). Tracks 30/90/180/365-day "
            "performance against the fundamental score only. Activated once >= 30 "
            "recorded outcomes exist."
        ),
        "weights": {"fundamentalScore": 0.6, "sectorTrend": 0.2, "promoterAndGovernance": 0.2},
    },
}

FUNDAMENTAL_CATEGORIES = [
    "business", "financials", "cashflow", "management", "governance", "valuation",
    "dependency", "orders", "debt", "litigation", "growth", "ipoStructure",
]

# ---------- helpers (Math.round parity: half away from zero for positives) ----------

def mround(v: float, dp: int = 0) -> float:
    factor = 10 ** dp
    return math.floor(v * factor + 0.5) / factor


def is_num(v: Any) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def curve(points: Sequence[Tuple[float, float]], x: Optional[float]) -> Optional[float]:
    """Piecewise-linear interpolation, clamped at the ends (same as TS curve())."""
    if x is None or not is_num(x):
        return None
    if x <= points[0][0]:
        return points[0][1]
    if x >= points[-1][0]:
        return points[-1][1]
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        if x0 <= x <= x1:
            return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0)
    return points[-1][1]


def logistic(z: float) -> float:
    return 1.0 / (1.0 + math.exp(-z))


def cagr(first: Optional[float], last: Optional[float], years: float) -> Optional[float]:
    if not is_num(first) or not is_num(last) or first <= 0 or years <= 0:
        return None
    return ((last / first) ** (1 / years) - 1) * 100


def grade_score(g: Optional[str], mapping: Dict[str, float]) -> Optional[float]:
    return mapping[g] if g in mapping else None


def fmt_pct(v: Optional[float], dp: int = 1) -> str:
    return f"{v:.{dp}f}%" if is_num(v) else "n/a"


# ---------- curves ----------

GMP_CURVE = [(-10, 5), (-5, 25), (0, 40), (5, 55), (10, 68), (15, 76), (25, 84), (40, 88), (60, 82), (100, 70)]
SUB_CURVE = [(0.2, 8), (1, 25), (2, 42), (5, 58), (10, 68), (30, 78), (80, 85), (200, 90), (400, 88)]
QIB_CURVE = [(0.2, 8), (1, 25), (2, 45), (5, 60), (10, 70), (30, 80), (80, 88), (150, 90)]
VALUATION_CURVE = [(-40, 88), (-20, 78), (-5, 68), (0, 58), (15, 46), (40, 30), (80, 18), (150, 8)]
COMP_CURVE = [(-15, 12), (-5, 25), (0, 42), (10, 62), (20, 76), (40, 85)]

SENTIMENT_MAP = {"RISK_ON": 72.0, "NEUTRAL": 52.0, "RISK_OFF": 28.0}


# ---------- Listing AI ----------

def compute_listing_prediction(inp: Dict[str, Any]) -> Dict[str, Any]:
    W = MODEL_REGISTRY["listingAI"]["weights"]
    factors: List[Dict[str, Any]] = []
    warnings: List[str] = []
    rationale: List[str] = []

    gmp_pct = inp.get("gmpPct")
    sub_total = inp.get("subTotal")
    sub_qib = inp.get("subQib")
    val_gap = inp.get("valuationGapPct")
    sentiment = inp.get("sentiment")
    comps_med = inp.get("comparableMedianPct")
    comps_n = inp.get("comparableCount")
    board = inp.get("board")

    # 1. GMP (0.30)
    gmp_score = curve(GMP_CURVE, gmp_pct)
    factors.append({
        "key": "gmp", "weight": W["gmp"], "score": gmp_score,
        "contribution": None if gmp_score is None else gmp_score * W["gmp"],
        "status": "DATA_UNAVAILABLE" if gmp_pct is None else "UNVERIFIED",
        "note": (
            "No GMP recorded — grey-market premium is unofficial and unverified."
            if gmp_pct is None
            else f"GMP {gmp_pct:.1f}% of issue price (unofficial grey market, unverified)."
        ),
    })

    # 2. Subscription (0.25): 60% total, 40% QIB
    total_score = curve(SUB_CURVE, sub_total)
    qib_score = curve(QIB_CURVE, inp.get("subQib"))
    sub_score: Optional[float] = None
    if total_score is not None and qib_score is not None:
        sub_score = 0.6 * total_score + 0.4 * qib_score
    elif total_score is not None:
        sub_score = total_score
    elif qib_score is not None:
        sub_score = qib_score
    factors.append({
        "key": "subscription", "weight": W["subscription"], "score": sub_score,
        "contribution": None if sub_score is None else sub_score * W["subscription"],
        "status": "DATA_UNAVAILABLE" if sub_score is None else "VERIFIED",
        "note": (
            "No subscription data."
            if sub_score is None
            else f"Total {sub_total:.2f}x, QIB {inp.get('subQib'):.2f}x (exchange data)."
            if is_num(sub_total) and is_num(inp.get("subQib"))
            else "Partial subscription data (exchange)."
        ),
    })
    if is_num(sub_total) and sub_total < 1:
        warnings.append("Total subscription below 1x — undersubscribed issues frequently list flat or negative.")

    # 3. Valuation (0.20)
    val_score = curve(VALUATION_CURVE, val_gap)
    factors.append({
        "key": "valuation", "weight": W["valuation"], "score": val_score,
        "contribution": None if val_score is None else val_score * W["valuation"],
        "status": "DATA_UNAVAILABLE" if val_score is None else "PARTIALLY_VERIFIED",
        "note": (
            "P/E or peer median P/E not verified — valuation factor not assessed."
            if val_score is None
            else f"Issue P/E is {'+' if val_gap >= 0 else ''}{val_gap:.0f}% vs peer median."
        ),
    })

    # 4. Sentiment (0.15)
    sent_score = SENTIMENT_MAP.get(sentiment) if sentiment else None
    factors.append({
        "key": "sentiment", "weight": W["sentiment"], "score": sent_score,
        "contribution": None if sent_score is None else sent_score * W["sentiment"],
        "status": "DATA_UNAVAILABLE" if sent_score is None else "PARTIALLY_VERIFIED",
        "note": (
            "No verified market snapshot for the IPO window."
            if sent_score is None
            else f"Primary-market sentiment: {sentiment} (index trend)."
        ),
    })

    # 5. Comparables (0.10) — needs >= 5 IPOs to count
    comp_score = curve(COMP_CURVE, comps_med)
    comp_reliable = comp_score is not None and (comps_n or 0) >= 5
    factors.append({
        "key": "comparables", "weight": W["comparables"],
        "score": comp_score if comp_reliable else None,
        "contribution": comp_score * W["comparables"] if (comp_reliable and comp_score is not None) else None,
        "status": (
            "VERIFIED" if comp_reliable
            else ("DATA_UNAVAILABLE" if comps_med is None else "UNVERIFIED")
        ),
        "note": (
            "No comparable listing data."
            if comp_score is None
            else (f"Only {comps_n} comparable IPOs — too few, factor excluded."
                  if not comp_reliable
                  else f"Median listing gain of {comps_n} recent comparable IPOs: {comps_med:.1f}%.")
        ),
    })

    available = [f for f in factors if f["contribution"] is not None]
    weight_used = sum(f["weight"] for f in available)
    composite = (sum(f["contribution"] for f in available) / weight_used) if weight_used > 0 else None

    confidence = int(mround(100 * sum(f["weight"] for f in factors if f["contribution"] is not None)))

    base_rate_raw = inp.get("baseRatePct")
    base_rate = min(1.0, max(0.0, base_rate_raw)) if is_num(base_rate_raw) else 0.5
    ipo_specific_weight = 0.75
    ipo_specific_available = sum(
        f["weight"] for f in factors if f["key"] in ("gmp", "subscription", "valuation") and f["contribution"] is not None
    )
    shrink_w = ipo_specific_available / ipo_specific_weight
    prob_positive = (
        base_rate if composite is None
        else min(0.98, max(0.02, shrink_w * logistic((composite - 50) / 12) + (1 - shrink_w) * base_rate))
    )

    exp_mid: Optional[float] = None
    if is_num(gmp_pct) and is_num(comps_med):
        exp_mid = 0.5 * gmp_pct + 0.5 * comps_med
    elif is_num(gmp_pct):
        exp_mid = 0.6 * gmp_pct
    elif is_num(comps_med):
        if shrink_w > 0 and composite is not None:
            exp_mid = comps_med * (0.6 + 0.8 * (composite / 100))
        else:
            exp_mid = comps_med
    width: Optional[float] = None
    if exp_mid is not None:
        if shrink_w == 0:
            width = min(40.0, max(10.0, 8 + 0.7 * abs(exp_mid)))
        else:
            width = min(40.0, max(6.0, 4 + 0.5 * abs(exp_mid)))
    exp_low = exp_mid - width if (exp_mid is not None and width is not None) else None
    exp_high = exp_mid + width if (exp_mid is not None and width is not None) else None

    risk = "MEDIUM"
    if confidence < 40 or (exp_high is not None and exp_high < 0):
        risk = "HIGH"
    elif is_num(sub_total) and sub_total < 1:
        risk = "HIGH"
    elif confidence >= 70 and (val_gap is None or val_gap <= 30):
        risk = "LOW"
    if board == "SME" and risk == "LOW":
        risk = "MEDIUM"
    if board == "SME" and risk == "MEDIUM":
        risk = "HIGH"

    if composite is not None:
        rationale.append(
            f"Composite demand score {composite:.1f}/100 from {len(available)} of 5 factors "
            "(weights renormalised over available data)."
        )
    if shrink_w < 1:
        rationale.append(
            f"IPO-specific data (GMP/subscription/valuation) covers only {shrink_w * 100:.0f}% of its model weight, "
            f"so the probability is shrunk {(100 - shrink_w * 100):.0f}% toward the empirical base rate "
            f"{base_rate * 100:.0f}% ({comps_n if comps_n is not None else 'n/a'} recent IPOs listed positive "
            f"{base_rate * 100:.0f}% of the time)."
        )
    rationale.append(f"Shrunk estimate: {prob_positive * 100:.0f}% probability of listing above issue price.")
    if exp_mid is not None:
        rationale.append(
            f"No IPO-specific data: expected return falls back to the comparable-IPO median {exp_mid:.1f}% "
            f"± a deliberately wide {width:.0f}pp band."
            if shrink_w == 0
            else f"Expected listing return anchored 50% on unofficial GMP (haircut for unreliability) and 50% on "
                 f"comparable IPO median, giving a wide {exp_low:.0f}% to {exp_high:.0f}% band."
        )
    else:
        rationale.append("Expected-return range withheld — no GMP and no comparable data to anchor it.")
    if confidence < 70:
        warnings.append(f"Only {confidence}% of model inputs available — treat this as indicative, not decision-grade.")
    if is_num(gmp_pct):
        warnings.append(
            "GMP is grey-market data: unofficial, unregulated and frequently manipulated. "
            "It is never a verified input."
        )

    return {
        "model": MODEL_REGISTRY["listingAI"]["name"],
        "version": MODEL_REGISTRY["listingAI"]["version"],
        "probPositive": prob_positive,
        "expReturnLow": exp_low,
        "expReturnHigh": exp_high,
        "expReturnMid": exp_mid,
        "riskLevel": risk,
        "confidence": confidence,
        "compositeScore": composite,
        "factors": factors,
        "rationale": rationale,
        "warnings": warnings,
    }


# ---------- Red flags ----------

def detect_red_flags(inp: Dict[str, Any]) -> Dict[str, Any]:
    flags: List[Dict[str, str]] = []
    not_assessable: List[str] = []
    rev = [v for v in (inp.get("revenue") or []) if is_num(v)]
    pat = [v for v in (inp.get("pat") or []) if is_num(v)]
    cfo = [v for v in (inp.get("cfo") or []) if is_num(v)]
    rec = [v for v in (inp.get("receivables") or []) if is_num(v)]

    # 1. Poor cash flow
    if cfo and pat:
        cfo_sum = sum(cfo)
        pat_sum = sum(pat)
        if pat_sum > 0:
            ratio = cfo_sum / pat_sum
            if cfo[-1] < 0 or ratio < 0.5:
                flags.append({
                    "id": "cash-flow", "severity": "HIGH", "title": "Poor operating cash flow",
                    "evidence": f"Cumulative CFO ₹{cfo_sum:.1f} Cr vs cumulative PAT ₹{pat_sum:.1f} Cr (ratio {ratio:.2f}).",
                    "explanation": "Reported profit is not converting into cash. Companies where profit consistently outruns cash flow are a classic earnings-quality warning.",
                })
            elif ratio < 0.8:
                flags.append({
                    "id": "cash-flow", "severity": "MEDIUM", "title": "Weak cash conversion",
                    "evidence": f"CFO/PAT ratio {ratio:.2f} over the disclosed period.",
                    "explanation": "Profit is only partially backed by operating cash; check working-capital terms and receivable ageing in the RHP.",
                })
    else:
        not_assessable.append("cash-flow")

    # 2. Rising receivables
    if len(rec) >= 2 and len(rev) >= 2:
        rec_growth = (rec[-1] / max(rec[0], 0.01) - 1) * 100
        rev_growth = (rev[-1] / max(rev[0], 0.01) - 1) * 100
        rec_ratio = (rec[-1] / rev[-1]) * 100
        if rec_growth > rev_growth + 10:
            flags.append({
                "id": "receivables",
                "severity": "HIGH" if rec_ratio > 25 else "MEDIUM",
                "title": "Receivables growing faster than revenue",
                "evidence": f"Receivables grew {rec_growth:.0f}% vs revenue {rev_growth:.0f}%; receivables are {rec_ratio:.0f}% of latest revenue.",
                "explanation": "When trade receivables outrun sales, revenue quality deteriorates and can indicate channel stuffing or lenient credit terms.",
            })
    else:
        not_assessable.append("receivables")

    # 3. Sudden profit growth
    if len(pat) >= 2 and len(rev) >= 2 and rev[0] > 0 and pat[0] > 0:
        rev_growth = (rev[-1] / rev[0] - 1) * 100
        pat_growth = (pat[-1] / pat[0] - 1) * 100
        m_now = (pat[-1] / rev[-1]) * 100
        m_prev = (pat[0] / rev[0]) * 100
        if pat_growth - rev_growth > 25 and m_now - m_prev > 3:
            flags.append({
                "id": "profit-jump", "severity": "MEDIUM", "title": "Sudden margin / profit jump",
                "evidence": f"PAT grew {pat_growth:.0f}% vs revenue {rev_growth:.0f}%; net margin moved from {m_prev:.1f}% to {m_now:.1f}%.",
                "explanation": "Profit rising far faster than revenue deserves scrutiny: one-off gains, accounting changes or unsustainable pricing should be ruled out in the RHP.",
            })

    # 4. Customer concentration
    top_cust = inp.get("topCustomerPct")
    if is_num(top_cust):
        if top_cust > 50:
            flags.append({
                "id": "customer-concentration", "severity": "HIGH", "title": "Heavy customer concentration",
                "evidence": f"Single largest customer contributes {top_cust}% of revenue.",
                "explanation": "Losing this one relationship would remove more than half of revenue. Check contract tenures and renewals in the RHP risk section.",
            })
        elif top_cust > 30:
            flags.append({
                "id": "customer-concentration", "severity": "MEDIUM", "title": "Meaningful customer concentration",
                "evidence": f"Single largest customer contributes {top_cust}% of revenue.",
                "explanation": "Dependence on a dominant client raises renewal and pricing risk.",
            })
    else:
        not_assessable.append("customer-concentration")
    top3 = inp.get("top3CustomersPct")
    if is_num(top3) and top3 > 80:
        flags.append({
            "id": "customer-concentration-3", "severity": "MEDIUM", "title": "Top-3 customers dominate revenue",
            "evidence": f"Top 3 customers contribute {top3}% of revenue.",
            "explanation": "A very narrow revenue base magnifies any single customer shock.",
        })

    # 5. Related-party transactions
    rpt = inp.get("relatedPartyTxnPct")
    if is_num(rpt):
        if rpt > 10:
            flags.append({
                "id": "rpt", "severity": "HIGH", "title": "Heavy related-party transactions",
                "evidence": f"RPTs equal {rpt}% of revenue.",
                "explanation": "Large related-party sales can hide transfer-pricing distortions; check arm's-length disclosures in the RHP.",
            })
        elif rpt > 5:
            flags.append({
                "id": "rpt", "severity": "MEDIUM", "title": "Material related-party transactions",
                "evidence": f"RPTs equal {rpt}% of revenue.",
                "explanation": "Monitor whether RPTs are declining post-IPO as promised in the RHP.",
            })
    else:
        not_assessable.append("rpt")

    # 6. Auditor change / quality
    if inp.get("auditorChangedRecently") is True:
        flags.append({
            "id": "auditor-change", "severity": "MEDIUM", "title": "Auditor changed recently",
            "evidence": "Statutory auditor replaced within the last two years (per RHP).",
            "explanation": "Auditor exits or switches just before an IPO occasionally precede disagreements over accounting policies.",
        })
    if inp.get("auditorTier") == "SMALL":
        flags.append({
            "id": "auditor-quality", "severity": "LOW", "title": "Small / lesser-known audit firm",
            "evidence": "Statutory auditor is not an established mid-tier or large firm.",
            "explanation": "Audit depth for complex accounting matters may be limited.",
        })
    if inp.get("auditorTier") is None and inp.get("auditorChangedRecently") is None:
        not_assessable.append("auditor")

    # 7. Large OFS
    ofs = inp.get("ofsPct")
    if is_num(ofs):
        if ofs > 75:
            flags.append({
                "id": "ofs", "severity": "HIGH", "title": "Issue is mostly an Offer for Sale",
                "evidence": f"OFS is {ofs}% of the issue size.",
                "explanation": "Almost all money exits to selling shareholders instead of funding the business — strong cash-out signal.",
            })
        elif ofs > 50:
            flags.append({
                "id": "ofs", "severity": "MEDIUM", "title": "Majority-OfS structure",
                "evidence": f"OFS is {ofs}% of the issue size.",
                "explanation": "More than half the proceeds go to existing holders rather than the company. Check promoter stake retained post-issue.",
            })
    else:
        not_assessable.append("ofs")

    # 8. Excessive valuation
    pe, peer_pe = inp.get("pe"), inp.get("peerPe")
    if is_num(pe) and is_num(peer_pe) and peer_pe > 0:
        ratio = pe / peer_pe
        if ratio > 2:
            flags.append({
                "id": "valuation", "severity": "HIGH", "title": "Valuation far above peers",
                "evidence": f"Issue P/E {pe:.1f} is {ratio:.1f}x the peer median {peer_pe:.1f}.",
                "explanation": "Paying twice the peer group leaves little margin of safety; the price already discounts flawless execution.",
            })
        elif ratio > 1.5:
            flags.append({
                "id": "valuation", "severity": "MEDIUM", "title": "Valuation premium over peers",
                "evidence": f"Issue P/E {pe:.1f} is {ratio:.1f}x the peer median {peer_pe:.1f}.",
                "explanation": "A premium price demands above-average growth delivery from day one.",
            })
    else:
        not_assessable.append("valuation")

    # 9. Regulatory / litigation
    lit = inp.get("materialLitigation")
    if lit in ("SIGNIFICANT", "MAJOR"):
        flags.append({
            "id": "regulatory",
            "severity": "HIGH" if lit == "MAJOR" else "MEDIUM",
            "title": "Material legal / regulatory proceedings",
            "evidence": f"RHP legal chapter discloses {lit} proceedings.",
            "explanation": "Pending actions against the company or promoters can impair operations, reputation or licence conditions.",
        })
    elif lit is None:
        not_assessable.append("regulatory")

    high = sum(1 for f in flags if f["severity"] == "HIGH")
    medium = sum(1 for f in flags if f["severity"] == "MEDIUM")
    low = sum(1 for f in flags if f["severity"] == "LOW")
    return {
        "flags": flags, "highCount": high, "mediumCount": medium, "lowCount": low,
        "assessed": len(not_assessable) == 0 or len(flags) > 0,
        "note": (
            f"Not assessable from current data: {', '.join(sorted(set(not_assessable)))}. "
            "Absence of a flag here is NOT evidence of absence of risk."
            if not_assessable
            else "All nine red-flag families assessed from disclosed data."
        ),
    }


# ---------- Verdict ----------

def decide_verdict(total_score: float, coverage: float, red: Dict[str, Any]) -> str:
    if coverage < 60:
        return "INSUFFICIENT_DATA"
    if red["highCount"] >= 2:
        return "AVOID"
    if any(f["id"] == "regulatory" and f["severity"] == "HIGH" for f in red["flags"]):
        return "AVOID"
    if total_score < 50:
        return "AVOID"
    if total_score >= 70:
        return "CONSIDER" if red["highCount"] > 0 else "APPLY"
    return "CONSIDER"


def verdict_explanation(verdict: str) -> str:
    return {
        "APPLY": "Score, cash-flow quality and red-flag screens all clear the fixed thresholds. Size the position within your own risk budget — this is research support, not a guarantee.",
        "CONSIDER": "Mixed evidence: either the score sits in the middle band or a HIGH-severity red flag caps an otherwise strong profile. Read the flagged section before deciding.",
        "AVOID": "Score and/or red-flag screen breach the fixed thresholds. The burden of proof is on the company, not the investor.",
        "INSUFFICIENT_DATA": "Fewer than 60 of 100 score points could be assessed from verified data. No verdict is issued — fill the data gaps or read the RHP yourself first.",
    }[verdict]


# ---------- Fundamental AI ----------

def compute_fundamental_score(inp: Dict[str, Any]) -> Dict[str, Any]:
    W = MODEL_REGISTRY["fundamentalAI"]["weights"]
    categories: List[Dict[str, Any]] = []
    missing: List[str] = []
    rationale: List[str] = []

    rev = list(inp.get("revenue") or [])
    pat = list(inp.get("pat") or [])
    cfo = list(inp.get("cfo") or [])

    def push(key: str, score: Optional[float], text: str, miss: List[str]) -> None:
        max_w = W[key]
        if score is None:
            missing.extend(miss)
        categories.append({
            "key": key,
            "score": 0 if score is None else mround(score, 2),
            "max": max_w,
            "status": "DATA_UNAVAILABLE" if score is None else "PARTIALLY_VERIFIED",
            "missingInputs": miss,
            "rationale": text,
        })

    def blend(parts: List[Tuple[Optional[float], float]], max_w: float) -> Optional[float]:
        have = [(s, w) for s, w in parts if s is not None]
        if not have:
            return None
        return max_w * (sum(s * w for s, w in have) / sum(w for _, w in have))

    # 1. Business (10)
    bq = grade_score(inp.get("businessQuality"), {"A": 1, "B": 0.7, "C": 0.4, "D": 0.1})
    it = grade_score(inp.get("industryTailwind"), {"STRONG": 1, "MILD": 0.7, "FLAT": 0.45, "HEADWIND": 0.15})
    miss = []
    if bq is None: miss.append("businessQuality (RHP reading)")
    if it is None: miss.append("industryTailwind (RHP reading)")
    score = W["business"] * (0.55 * bq + 0.45 * it) if (bq is not None and it is not None) else None
    push("business", score,
         "Qualitative RHP assessment not yet recorded." if score is None
         else f"Business quality {inp.get('businessQuality')} (55%) + industry tailwind {inp.get('industryTailwind')} (45%).", miss)

    # 2. Financials (15)
    rev_cagr = cagr(rev[0] if rev else None, rev[-1] if rev else None, max(1, len(rev) - 1))
    pat_cagr = cagr(pat[0] if pat else None, pat[-1] if pat else None, max(1, len(pat) - 1))
    miss = []
    if rev_cagr is None: miss.append("revenue FY-2..FY0")
    if pat_cagr is None: miss.append("PAT FY-2..FY0")
    margin_now = (pat[-1] / rev[-1]) * 100 if rev and pat and is_num(rev[-1]) and is_num(pat[-1]) and rev[-1] else None
    margin_prev = (pat[-2] / rev[-2]) * 100 if len(rev) >= 2 and len(pat) >= 2 and is_num(rev[-2]) and is_num(pat[-2]) and rev[-2] else None
    if margin_now is not None and margin_prev is not None:
        delta = margin_now - margin_prev
        margin_score = 1.0 if delta > 1 else (0.7 if delta >= -0.5 else 0.3)
    else:
        margin_score = None
        miss.append("revenue & PAT prior-year margins")
    roe = inp.get("roe")
    roe_score = (1.0 if roe > 18 else 0.7 if roe >= 12 else 0.4 if roe >= 8 else 0.1) if is_num(roe) else None
    if roe_score is None: miss.append("ROE FY0")

    def growth_band(v: Optional[float]) -> Optional[float]:
        if v is None: return None
        return 1.0 if v > 25 else 0.8 if v > 15 else 0.55 if v > 8 else 0.3 if v > 0 else 0.05

    score = blend([
        (growth_band(rev_cagr), 0.3), (growth_band(pat_cagr), 0.25),
        (margin_score, 0.2), (roe_score, 0.25),
    ], W["financials"])
    push("financials", score,
         "Core P&L not verified from filings." if score is None
         else f"Revenue CAGR {fmt_pct(rev_cagr)}, PAT CAGR {fmt_pct(pat_cagr)}, net margin {fmt_pct(margin_now)} (prev {fmt_pct(margin_prev)}), ROE {fmt_pct(roe)}.", miss)

    # 3. Cash flow (10)
    cfo_sum = sum(v for v in cfo if is_num(v))
    pat_sum = sum(v for v in pat if is_num(v))
    have_cfo = any(is_num(v) for v in cfo)
    have_pat = any(is_num(v) for v in pat)
    miss = []
    ratio_score: Optional[float] = None
    if have_cfo and have_pat and pat_sum > 0:
        ratio = cfo_sum / pat_sum
        ratio_score = 1.0 if ratio > 1.2 else 0.7 if ratio >= 0.8 else 0.35 if ratio >= 0.5 else 0.0
    else:
        miss.append("CFO & PAT history")
    cfo_known = [v for v in cfo if is_num(v)]
    positive_years = sum(1 for v in cfo_known if v > 0)
    consistency = (
        None if not cfo_known
        else 1.0 if positive_years == len(cfo_known)
        else 0.55 if positive_years == len(cfo_known) - 1
        else 0.15
    )
    if consistency is None: miss.append("year-wise CFO signs")
    score = blend([(ratio_score, 0.6), (consistency, 0.4)], W["cashflow"])
    if cfo_known and cfo_known[-1] < 0 and score is not None:
        score = min(score, W["cashflow"] * 0.3)
    push("cashflow", score,
         "Operating cash-flow history not verified." if score is None
         else f"Cumulative CFO/PAT {(cfo_sum / pat_sum if (have_cfo and have_pat and pat_sum > 0) else 0):.2f}; CFO positive in {positive_years}/{len(cfo_known)} years.", miss)

    # 4. Management (10)
    miss = []
    exp = grade_score(inp.get("managementTrackRecord"), {"A": 1, "B": 0.7, "C": 0.4, "D": 0.1})
    if exp is None: miss.append("managementTrackRecord (RHP reading)")
    hold = inp.get("promoterHoldingPct")
    hold_score = (1.0 if hold > 70 else 0.8 if hold >= 55 else 0.6 if hold >= 45 else 0.35 if hold >= 30 else 0.1) if is_num(hold) else None
    if hold_score is None: miss.append("promoterHoldingPct")
    pledge = inp.get("pledgePct")
    pledge_score = (1.0 if pledge == 0 else 0.5 if pledge <= 5 else 0.2 if pledge <= 15 else 0.0) if is_num(pledge) else None
    if pledge_score is None: miss.append("pledgePct")
    score = blend([(exp, 0.4), (hold_score, 0.35), (pledge_score, 0.25)], W["management"])
    push("management", score,
         (f"Track record {inp.get('managementTrackRecord')}; promoter holding {fmt_pct(hold, 0)}; pledged shares {fmt_pct(pledge, 0)}."
          if (exp is not None and hold_score is not None and pledge_score is not None)
          else "Promoter data incomplete."), miss)

    # 5. Governance (8)
    miss = []
    rpt = inp.get("relatedPartyTxnPct")
    rpt_score = (1.0 if rpt < 2 else 0.7 if rpt <= 5 else 0.4 if rpt <= 10 else 0.1) if is_num(rpt) else None
    if rpt_score is None: miss.append("relatedPartyTxnPct")
    tier = inp.get("auditorTier")
    aud_score: Optional[float] = None
    if tier:
        aud_score = 1.0 if tier == "BIG" else 0.7 if tier == "MID" else 0.3
        if inp.get("auditorChangedRecently"):
            aud_score = min(aud_score, 0.4)
    else:
        miss.append("auditorTier")
    board_ind = inp.get("boardIndependent")
    board_score = None if board_ind is None else (1.0 if board_ind else 0.3)
    if board_score is None: miss.append("boardIndependent")
    score = blend([(rpt_score, 0.4), (aud_score, 0.35), (board_score, 0.25)], W["governance"])
    push("governance", score,
         (f"RPT {fmt_pct(rpt)} of revenue; auditor tier {tier}"
          + (" (changed recently)" if inp.get("auditorChangedRecently") else "")
          + f"; board independence {board_ind}."
          if (rpt_score is not None and aud_score is not None and board_score is not None)
          else "Governance disclosures incomplete."), miss)

    # 6. Valuation (10)
    miss = []
    pe, peer_pe = inp.get("pe"), inp.get("peerPe")
    pe_score: Optional[float] = None
    if is_num(pe) and is_num(peer_pe) and peer_pe > 0:
        r = pe / peer_pe
        pe_score = 1.0 if r < 0.7 else 0.8 if r < 0.9 else 0.6 if r <= 1.1 else 0.35 if r <= 1.4 else 0.1
    if pe_score is None: miss.append("pe + peerPe")
    push("valuation", None if pe_score is None else W["valuation"] * pe_score,
         (f"Issue P/E {pe:.1f} vs peer median {peer_pe:.1f} (ratio {pe / peer_pe:.2f}x)."
          if pe_score is not None else "Issue P/E or peer median not verified."), miss)

    # 7. Dependency (8)
    miss = []
    c1v = inp.get("topCustomerPct")
    c1 = (1.0 if c1v < 20 else 0.7 if c1v <= 40 else 0.4 if c1v <= 60 else 0.2 if c1v <= 80 else 0.0) if is_num(c1v) else None
    if c1 is None: miss.append("topCustomerPct")
    c3v = inp.get("top3CustomersPct")
    c3 = (1.0 if c3v < 40 else 0.7 if c3v <= 60 else 0.4 if c3v <= 80 else 0.1) if is_num(c3v) else None
    if c3 is None: miss.append("top3CustomersPct")
    s1v = inp.get("topSupplierPct")
    s1 = (1.0 if s1v < 30 else 0.6 if s1v <= 50 else 0.25) if is_num(s1v) else None
    if s1 is None: miss.append("topSupplierPct")
    score = blend([(c1, 0.4), (c3, 0.35), (s1, 0.25)], W["dependency"])
    push("dependency", score,
         (f"Top customer {fmt_pct(c1v, 0)}, top-3 {fmt_pct(c3v, 0)}, top supplier {fmt_pct(s1v, 0)}."
          if (c1 is not None and c3 is not None and s1 is not None)
          else "Concentration disclosures incomplete."), miss)

    # 8. Orders (5)
    if inp.get("ordersApplicable") is False:
        categories.append({
            "key": "orders", "score": 0, "max": W["orders"], "status": "DATA_UNAVAILABLE",
            "missingInputs": ["not applicable"],
            "rationale": "Order book not applicable to this business model — 5 points left unassigned and shown as a data gap (score stays out of 100).",
        })
        missing.append("orders: not applicable to business model")
    else:
        miss = []
        obv = inp.get("orderBookToRevenue")
        ob = (1.0 if obv > 2 else 0.75 if obv >= 1 else 0.5 if obv >= 0.5 else 0.25 if obv >= 0.2 else 0.05) if is_num(obv) else None
        if ob is None: miss.append("orderBookToRevenue")
        trend = grade_score(inp.get("orderBookTrend"), {"GROWING": 1, "FLAT": 0.5, "DECLINING": 0.1})
        if trend is None: miss.append("orderBookTrend")
        score = blend([(ob, 0.7), (trend, 0.3)], W["orders"])
        push("orders", score,
             (f"Order book {obv:.2f}x annual revenue, trend {inp.get('orderBookTrend')}."
              if (ob is not None and trend is not None)
              else "Order-book disclosures incomplete."), miss)

    # 9. Debt (8)
    miss = []
    debt, equity, ebitda = inp.get("debt"), inp.get("equity"), inp.get("ebitda")
    de: Optional[float] = None
    if is_num(debt) and is_num(equity):
        if debt <= 0:
            de = 1.0
        else:
            r = debt / max(equity, 0.01)
            de = 0.85 if r < 0.3 else 0.6 if r < 0.6 else 0.35 if r <= 1 else 0.1
    if de is None: miss.append("debt, equity")
    icr: Optional[float] = None
    if is_num(ebitda) and is_num(debt):
        if debt <= 0:
            icr = 1.0
        else:
            cov = ebitda / (debt * 0.1)
            icr = 1.0 if cov > 5 else 0.7 if cov >= 3 else 0.4 if cov >= 1.5 else 0.1
    if icr is None: miss.append("ebitda, debt (interest-coverage proxy)")
    score = blend([(de, 0.55), (icr, 0.45)], W["debt"])
    push("debt", score,
         (f"Debt/Equity {debt / max(equity, 0.01):.2f}x" + (" (net cash)" if is_num(debt) and debt <= 0 else "")
          + f"; coverage proxy {icr:.2f}." if de is not None
          else "Balance-sheet debt data not verified."), miss)

    # 10. Litigation (4)
    miss = []
    lit = grade_score(inp.get("materialLitigation"), {"NONE": 1, "MINOR": 0.6, "SIGNIFICANT": 0.2, "MAJOR": 0})
    if lit is None: miss.append("materialLitigation (RHP legal proceedings)")
    push("litigation", None if lit is None else W["litigation"] * lit,
         (f"Material litigation level: {inp.get('materialLitigation')}." if lit is not None
          else "Legal proceedings chapter not reviewed yet."), miss)

    # 11. Growth (8)
    miss = []
    gv = grade_score(inp.get("growthVisibility"), {"A": 1, "B": 0.7, "C": 0.4, "D": 0.1})
    if gv is None: miss.append("growthVisibility (RHP objects of issue)")
    rev_cagr2 = cagr(rev[0] if rev else None, rev[-1] if rev else None, max(1, len(rev) - 1))
    quant = (1.0 if rev_cagr2 > 20 else 0.7 if rev_cagr2 > 10 else 0.4 if rev_cagr2 > 0 else 0.05) if rev_cagr2 is not None else None
    if quant is None: miss.append("revenue FY-2..FY0")
    if gv is not None and quant is not None:
        score = W["growth"] * (0.6 * gv + 0.4 * quant)
    elif gv is not None:
        score = W["growth"] * (0.7 * gv + 0.3 * 0.5)
    else:
        score = None
    push("growth", score,
         "Growth visibility not assessed." if score is None
         else f"Growth visibility {inp.get('growthVisibility')} + revenue CAGR {fmt_pct(rev_cagr2)}.", miss)

    # 12. IPO structure (4)
    miss = []
    ofs = inp.get("ofsPct")
    ofs_score = (1.0 if ofs == 0 else 0.8 if ofs < 25 else 0.5 if ofs <= 50 else 0.25 if ofs <= 75 else 0.05) if is_num(ofs) else None
    if ofs_score is None: miss.append("ofsPct")
    fresh = inp.get("freshForGrowthPct")
    fresh_score = (1.0 if fresh >= 60 else 0.7 if fresh >= 30 else 0.4 if fresh > 0 else 0.1) if is_num(fresh) else None
    if fresh_score is None: miss.append("freshForGrowthPct (objects of the issue)")
    score = blend([(ofs_score, 0.6), (fresh_score, 0.4)], W["ipoStructure"])
    push("ipoStructure", score,
         (f"OFS is {fmt_pct(ofs, 0)} of issue; {fmt_pct(fresh, 0)} of fresh issue earmarked for growth."
          if (ofs_score is not None and fresh_score is not None)
          else "Issue-structure breakdown not verified."), miss)

    total_score = mround(sum(c["score"] for c in categories), 1)
    max_assessable = mround(sum(c["max"] for c in categories if c["status"] != "DATA_UNAVAILABLE"), 1)
    coverage = max_assessable
    assessed_score = mround((total_score / max_assessable) * 1000, 0) / 10 if max_assessable > 0 else None

    rationale.append(
        f"Score {total_score}/100 with {coverage} of 100 points assessable from currently verified data "
        f"(coverage {round(coverage)}%)."
    )
    if assessed_score is not None:
        rationale.append(
            f"Quality ratio on assessable points: {assessed_score}/100. Missing-data points score zero on the fixed "
            "scale and are listed separately, as designed."
        )

    red = detect_red_flags(inp)
    verdict = decide_verdict(total_score, coverage, red)
    if verdict == "INSUFFICIENT_DATA":
        rationale.append("Verdict withheld: with under 60% coverage the honest answer is manual review, not a recommendation.")

    order = {k: i for i, k in enumerate(FUNDAMENTAL_CATEGORIES)}
    categories.sort(key=lambda c: order[c["key"]])

    return {
        "model": MODEL_REGISTRY["fundamentalAI"]["name"],
        "version": MODEL_REGISTRY["fundamentalAI"]["version"],
        "totalScore": total_score,
        "maxAssessable": max_assessable,
        "coverage": coverage,
        "assessedScore": assessed_score,
        "categories": categories,
        "missingData": missing,
        "redFlags": red,
        "verdict": verdict,
        "rationale": rationale,
        "verdictExplanation": verdict_explanation(verdict),
    }


# ---------- Accuracy ----------

def compute_accuracy(rows: List[Dict[str, Any]], model_type: str, model_version: str) -> Dict[str, Any]:
    scored = [r for r in rows if is_num(r.get("probPositive")) and is_num(r.get("actualListingGainPct"))]
    n = len(scored)
    coverage = round((n / len(rows)) * 100) if rows else 0

    actual_pos = [r["actualListingGainPct"] > 0 for r in scored]
    pred_pos = [r["probPositive"] >= 0.5 for r in scored]

    hits = tp = fp = fn = tn = 0
    brier_sum = 0.0
    for r, ap, pp in zip(scored, actual_pos, pred_pos):
        if ap == pp:
            hits += 1
        if pp and ap: tp += 1
        elif pp and not ap: fp += 1
        elif not pp and ap: fn += 1
        else: tn += 1
        brier_sum += (r["probPositive"] - (1 if ap else 0)) ** 2

    dir_acc = (hits / n) * 100 if n else None
    precision = (tp / (tp + fp)) * 100 if (tp + fp) > 0 else None
    recall = (tp / (tp + fn)) * 100 if (tp + fn) > 0 else None
    brier = brier_sum / n if n else None

    with_returns = [r for r in scored if is_num(r.get("expReturnMid"))]
    errors = [r["expReturnMid"] - r["actualListingGainPct"] for r in with_returns]
    mae = (sum(abs(e) for e in errors) / len(errors)) if errors else None
    rmse = math.sqrt(sum(e * e for e in errors) / len(errors)) if errors else None

    edges = [(0.0, 0.3, "<30%"), (0.3, 0.5, "30–50%"), (0.5, 0.7, "50–70%"), (0.7, 0.85, "70–85%"), (0.85, 1.01, ">85%")]
    calibration = []
    for lo, hi, label in edges:
        in_bin = [r for r in scored if lo <= r["probPositive"] < hi]
        if in_bin:
            calibration.append({
                "bin": label,
                "predicted": sum(r["probPositive"] for r in in_bin) / len(in_bin),
                "actual": sum(1 for r in in_bin if r["actualListingGainPct"] > 0) / len(in_bin),
                "n": len(in_bin),
            })

    if n == 0:
        note = "No outcomes recorded yet — metrics will appear as listings occur and outcomes are entered from exchange data."
    else:
        note = (
            f"Sample of {n} scored prediction{'s' if n != 1 else ''} ({coverage}% coverage). "
            + ("Sample below 30: figures are indicative only and NOT statistically significant."
               if n < 30
               else "Sample >= 30: directional metrics are meaningful but must be re-checked each quarter.")
        )

    return {
        "modelType": model_type, "modelVersion": model_version, "sampleSize": n, "coverage": coverage,
        "directionalAccuracy": dir_acc, "precision": precision, "recall": recall,
        "mae": mae, "rmse": rmse, "brier": brier, "calibration": calibration, "note": note,
    }
