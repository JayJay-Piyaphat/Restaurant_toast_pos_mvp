"""
Ingredient price tracking via USDA AMS API.
Requires a free API key from https://apps.ams.usda.gov/MARS/default.aspx
Set USDA_API_KEY in .env — endpoints return 503 with instructions if not set.
"""
import os
import httpx
from fastapi import APIRouter, Query, HTTPException
from dotenv import load_dotenv

load_dotenv()

router = APIRouter(prefix="/api/prices", tags=["prices"])

USDA_BASE = "https://marsapi.ams.usda.gov/services/v1.2"

# LA terminal market slug IDs
USDA_SLUGS = {
    "fruit": "HC_FV010",
    "vegetable": "HC_FV020",
    "onion_potato": "HC_FV030",
    "nut": "HC_FV040",
}

# Item → USDA commodity name + which report slug to use
PRODUCE_MAP = {
    "mango":        ("Mangoes",        "HC_FV010"),
    "cabbage":      ("Cabbage",        "HC_FV020"),
    "bean sprouts": ("Bean Sprouts",   "HC_FV020"),
    "green onion":  ("Green Onions",   "HC_FV020"),
    "garlic":       ("Garlic",         "HC_FV020"),
    "lime":         ("Limes",          "HC_FV010"),
    "eggplant":     ("Eggplant",       "HC_FV020"),
    "spinach":      ("Spinach",        "HC_FV020"),
    "broccoli":     ("Broccoli",       "HC_FV020"),
    "onion":        ("Onions",         "HC_FV030"),
    "potato":       ("Potatoes",       "HC_FV030"),
}


def _get_key():
    key = os.getenv("USDA_API_KEY")
    if not key:
        raise HTTPException(
            503,
            detail="USDA_API_KEY not set. Get a free key at https://apps.ams.usda.gov/MARS/default.aspx then add it to .env"
        )
    return key


async def _usda_get(slug_id: str, commodity: str) -> list:
    key = _get_key()
    async with httpx.AsyncClient() as client:
        r = await client.get(
            f"{USDA_BASE}/reports",
            params={"commodity": commodity, "slug_id": slug_id},
            headers={"Authorization": key},
            timeout=15,
        )
    if r.status_code == 401 or r.status_code == 403:
        raise HTTPException(401, "USDA API key invalid or expired. Check USDA_API_KEY in .env")
    if r.status_code != 200:
        raise HTTPException(502, f"USDA API returned {r.status_code}")
    return r.json().get("results", [])


@router.get("/produce")
async def produce_prices(item: str = Query(..., description="e.g. 'mango', 'garlic', 'broccoli'")):
    """Recent USDA wholesale prices for a produce item — LA terminal market."""
    entry = PRODUCE_MAP.get(item.lower())
    if not entry:
        supported = list(PRODUCE_MAP.keys())
        return {"item": item, "prices": [], "note": f"Item not mapped. Supported: {supported}"}

    commodity, slug = entry
    results = await _usda_get(slug, commodity)
    if not results:
        return {"item": item, "commodity": commodity, "prices": [], "note": "No USDA data found"}

    recent = sorted(results, key=lambda x: x.get("report_date", ""), reverse=True)[:5]
    return {
        "item": item,
        "commodity": commodity,
        "source": "USDA AMS — LA Terminal Market",
        "prices": [
            {
                "date": r.get("report_date"),
                "low": r.get("low_price"),
                "high": r.get("high_price"),
                "unit": r.get("unit_of_sale"),
            }
            for r in recent
        ],
    }


@router.get("/produce/trending")
async def produce_trending(item: str = Query(...)):
    """Up/down/flat trend vs previous report + % change."""
    entry = PRODUCE_MAP.get(item.lower())
    if not entry:
        return {"item": item, "trend": "unknown", "note": "Item not in price map"}

    commodity, slug = entry
    results = sorted(await _usda_get(slug, commodity), key=lambda x: x.get("report_date", ""), reverse=True)

    if len(results) < 2:
        return {"item": item, "trend": "unknown", "latest": None, "previous": None}

    latest_mid = ((results[0].get("low_price") or 0) + (results[0].get("high_price") or 0)) / 2
    prev_mid   = ((results[1].get("low_price") or 0) + (results[1].get("high_price") or 0)) / 2
    trend = "up" if latest_mid > prev_mid else "down" if latest_mid < prev_mid else "flat"
    change_pct = round(((latest_mid - prev_mid) / prev_mid * 100) if prev_mid else 0, 1)

    return {
        "item": item,
        "commodity": commodity,
        "trend": trend,
        "change_pct": change_pct,
        "latest":   {"date": results[0].get("report_date"), "mid": round(latest_mid, 2)},
        "previous": {"date": results[1].get("report_date"), "mid": round(prev_mid, 2)},
    }
