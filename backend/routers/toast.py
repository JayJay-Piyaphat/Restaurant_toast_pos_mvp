"""
Toast API proxy with SQLite cache.
- Past days: fetched once, saved to DB, never re-fetched
- Today: incremental — tracks last fetched hour, only pulls new hours on refresh
- Monthly/yearly: computed from daily rows, cached once period is complete
"""
import asyncio
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo
from fastapi import APIRouter, HTTPException, Query, Depends
from toast_client import toast_get, _toast_get_slow, RESTAURANTS
import cache_db

router = APIRouter(prefix="/api/toast", tags=["toast"])

OPEN_DATE = date(2026, 3, 4)  # first date with actual Toast orders


# ── Helpers ───────────────────────────────────────────────────────────────────

def _tz_offset_str(tz: ZoneInfo, dt: datetime) -> str:
    offset = dt.utcoffset()
    total_seconds = int(offset.total_seconds())
    sign = "+" if total_seconds >= 0 else "-"
    total_seconds = abs(total_seconds)
    hours, remainder = divmod(total_seconds, 3600)
    minutes = remainder // 60
    return f"{sign}{hours:02d}:{minutes:02d}"


def _iso_range(day: date, hour: int, tz: ZoneInfo):
    dt = datetime(day.year, day.month, day.day, hour, 0, 0, tzinfo=tz)
    offset = _tz_offset_str(tz, dt)
    start = f"{day.isoformat()}T{hour:02d}:00:00.000{offset}"
    end   = f"{day.isoformat()}T{hour:02d}:59:59.999{offset}"
    return start, end


def _today(restaurant_key: str) -> date:
    tz = ZoneInfo(RESTAURANTS[restaurant_key].get("timezone", "UTC"))
    return datetime.now(tz).date()


async def _get_bulk_orders(restaurant_key: str, day: date, use_cache: bool = True) -> list[dict]:
    """
    Fetch all orders for a past day using /orders/v2/ordersBulk.
    1 API call instead of 24 hourly range calls + N per-GUID calls.
    Results are cached permanently in SQLite for past days.
    """
    if use_cache:
        cached = await asyncio.to_thread(cache_db.get_cached_orders, restaurant_key, day)
        if cached is not None:
            return cached

    biz_str = day.strftime("%Y%m%d")
    orders = await _toast_get_slow("/orders/v2/ordersBulk", restaurant_key, params={"businessDate": biz_str})
    if not isinstance(orders, list):
        orders = []

    await asyncio.to_thread(cache_db.save_cached_orders, restaurant_key, day, orders)
    return orders


def _revenue_from_orders(orders: list[dict]) -> tuple[float, int]:
    """Compute (revenue, order_count) from a list of full order objects."""
    total = 0.0
    count = 0
    for order in orders:
        if order and isinstance(order, dict) and not order.get("voided") and not order.get("deleted"):
            for check in order.get("checks", []):
                if not check.get("voided"):
                    total += check.get("totalAmount", 0) or 0
            count += 1
    return round(total, 2), count


async def _fetch_hours(restaurant_key: str, day: date, from_hour: int, to_hour: int, priority: str = "fast") -> tuple[float, int]:
    """Fetch a slice of hours for one day. Returns (revenue, order_count)."""
    tz = ZoneInfo(RESTAURANTS[restaurant_key].get("timezone", "UTC"))
    _get = _toast_get_slow if priority == "slow" else toast_get

    async def fetch_hour(hour):
        start, end = _iso_range(day, hour, tz)
        chunk = await _get("/orders/v2/orders", restaurant_key, params={"startDate": start, "endDate": end})
        return chunk if isinstance(chunk, list) else []

    hour_results = await asyncio.gather(*[fetch_hour(h) for h in range(from_hour, to_hour + 1)])
    order_guids = [g for chunk in hour_results for g in chunk]

    async def fetch_order(guid):
        if not isinstance(guid, str):
            return guid
        return await _get(f"/orders/v2/orders/{guid}", restaurant_key)

    orders = await asyncio.gather(*[fetch_order(g) for g in order_guids])

    total = 0.0
    counted = 0
    for order in orders:
        if order and isinstance(order, dict) and not order.get("voided"):
            for check in order.get("checks", []):
                if not check.get("voided"):
                    total += check.get("totalAmount", 0) or 0
            counted += 1

    return round(total, 2), counted


async def _get_today(restaurant_key: str) -> dict:
    """
    Incremental fetch for today with correct partial-hour handling:

    Completed hours (0..current_hour-1): cached permanently, never re-fetched.
    Current hour (current_hour): always re-fetched and replaced — orders keep arriving.

    Example at 9:30 PM (hour=21):
      - Hours 0–20: cached as completed_revenue, never touched again
      - Hour 21: fetched fresh every call, replaces current_hour_revenue
      → total = completed_revenue + current_hour_revenue
    """
    tz = ZoneInfo(RESTAURANTS[restaurant_key].get("timezone", "UTC"))
    now = datetime.now(tz)
    today = now.date()
    current_hour = now.hour
    last_completed_hour = current_hour - 1  # hours before this one are fully done

    state = await asyncio.to_thread(cache_db.get_today_state, restaurant_key, today)

    # Fetch all of today's orders in 1 call, split by hour
    biz_str = today.strftime("%Y%m%d")
    all_orders_today = await toast_get("/orders/v2/ordersBulk", restaurant_key, params={"businessDate": biz_str})
    all_orders_today = all_orders_today if isinstance(all_orders_today, list) else []

    def _orders_in_hour_range(orders, h_from, h_to):
        # Filter by both date AND hour — Toast may return prior-day orders under today's
        # businessDate when the restaurant hasn't run End-of-Day yet.
        result = []
        for o in orders:
            iso = o.get("paidDate") or o.get("openedDate")
            if iso:
                try:
                    local_dt = datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone(tz)
                    if local_dt.date() == today and h_from <= local_dt.hour <= h_to:
                        result.append(o)
                except Exception:
                    result.append(o)
            # Orders without any timestamp: skip (can't verify date)
        return result

    if state is None:
        comp_rev, comp_orders = (0.0, 0)
        if last_completed_hour >= 0:
            completed_orders = _orders_in_hour_range(all_orders_today, 0, last_completed_hour)
            comp_rev, comp_orders = _revenue_from_orders(completed_orders)
    else:
        cached_last = state["last_completed_hour"]
        if cached_last < last_completed_hour:
            new_orders = _orders_in_hour_range(all_orders_today, cached_last + 1, last_completed_hour)
            new_rev, new_ord = _revenue_from_orders(new_orders)
            comp_rev    = round(state["completed_revenue"] + new_rev, 2)
            comp_orders = state["completed_orders"] + new_ord
        else:
            comp_rev    = state["completed_revenue"]
            comp_orders = state["completed_orders"]

    # Current hour from the same bulk result
    cur_orders_list = _orders_in_hour_range(all_orders_today, current_hour, current_hour)
    cur_rev, cur_orders = _revenue_from_orders(cur_orders_list)

    await asyncio.to_thread(
        cache_db.save_today_state,
        restaurant_key, today,
        comp_rev, comp_orders, last_completed_hour,
        cur_rev, cur_orders,
    )

    return {
        "date": today.isoformat(),
        "revenue": round(comp_rev + cur_rev, 2),
        "order_count": comp_orders + cur_orders,
        "fetched_up_to": now.strftime("%H:%M"),
    }


async def _get_past_day(restaurant_key: str, day: date, force: bool = False) -> dict:
    """
    Past day: check cache first, fetch all 24h + save if missing or forced.
    If the backfill task is already fetching this day, wait for it to finish
    then read from cache — avoids double-fetching the same day.
    """
    today = _today(restaurant_key)
    if day >= today:
        # Never store future/today dates as a completed past day
        return {"date": day.isoformat(), "revenue": 0.0, "order_count": 0}

    key = (restaurant_key, day.isoformat())

    # Import the shared in-progress set from main (may not exist in tests)
    try:
        from main import _backfill_in_progress
    except ImportError:
        _backfill_in_progress = set()

    if not force:
        cached = await asyncio.to_thread(cache_db.get_cached_day, restaurant_key, day)
        if cached:
            return {"date": cached["date"], "revenue": cached["revenue"], "order_count": cached["order_count"], "cached": True}

    # Wait if backfill is already fetching this day (avoid double-fetch)
    if key in _backfill_in_progress:
        for _ in range(60):  # wait up to 30s
            await asyncio.sleep(0.5)
            cached = await asyncio.to_thread(cache_db.get_cached_day, restaurant_key, day)
            if cached:
                return {"date": cached["date"], "revenue": cached["revenue"], "order_count": cached["order_count"], "cached": True}
            if key not in _backfill_in_progress:
                break

    # Use ordersBulk (1 call) instead of 24 hourly ranges + N per-GUID calls
    orders = await _get_bulk_orders(restaurant_key, day)
    revenue, order_count = _revenue_from_orders(orders)
    await asyncio.to_thread(cache_db.save_past_day, restaurant_key, day, revenue, order_count)
    return {"date": day.isoformat(), "revenue": revenue, "order_count": order_count}


async def _get_range(restaurant_key: str, start_date: date, end_date: date) -> dict:
    """
    Fetch a range of days efficiently:
    1. Load all cached days from DB in one query
    2. Only hit Toast for days not yet cached (in batches of 7)
    3. Save new days to cache
    """
    today = _today(restaurant_key)

    # Get everything already cached
    cached_map = await asyncio.to_thread(cache_db.get_days_range, restaurant_key, start_date, end_date)

    # Build list of days
    all_days = []
    d = start_date
    while d <= end_date:
        all_days.append(d)
        d += timedelta(days=1)

    # Current-month past days: re-fetch if cached_at is from a previous calendar day.
    # (Refunds/adjustments can arrive after close — stale only within current month.)
    # Completed past months: permanent cache, never re-fetch.
    current_month_start = today.replace(day=1)

    yesterday = today - timedelta(days=1)

    def _needs_refresh(d: date) -> bool:
        ds = d.isoformat()
        if ds not in cached_map:
            return True
        row = cached_map[ds]
        if d < current_month_start:
            return False  # past month — permanent
        fetched_at = row.get("fetched_at", "")
        # Current month: only re-fetch if it was cached yesterday (day just closed)
        # or if it was cached more than 2 days ago (could have missed refunds).
        # Days cached today are already fresh.
        if fetched_at.startswith(today.isoformat()):
            return False  # already refreshed today
        if fetched_at.startswith(yesterday.isoformat()):
            return True   # just closed — pull final numbers once
        return False  # older cache is stable enough; scheduler will handle backfill

    needs_fetch = [d for d in all_days if d != today and _needs_refresh(d)]
    today_in_range = today if start_date <= today <= end_date else None

    # Fetch missing/stale past days in batches of 7
    new_results = {}
    for i in range(0, len(needs_fetch), 7):
        batch = needs_fetch[i:i+7]
        batch_data = await asyncio.gather(*[_get_past_day(restaurant_key, d, force=True) for d in batch])
        for d, data in zip(batch, batch_data):
            new_results[d.isoformat()] = data

    # Fetch today incrementally if in range
    today_data = None
    if today_in_range:
        today_data = await _get_today(restaurant_key)

    # Assemble ordered result — new_results (fresh fetches) take priority over stale cache
    days = []
    for d in all_days:
        ds = d.isoformat()
        if d == today and today_data:
            days.append(today_data)
        elif ds in new_results:
            days.append(new_results[ds])
        elif ds in cached_map:
            r = cached_map[ds]
            days.append({"date": r["date"], "revenue": r["revenue"], "order_count": r["order_count"], "cached": True})

    total = sum(d["revenue"] for d in days)
    return {
        "restaurant": restaurant_key,
        "connected": True,
        "start": start_date.isoformat(),
        "end": end_date.isoformat(),
        "days": days,
        "total": round(total, 2),
        "day_count": len(days),
    }


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.get("/restaurants")
async def list_restaurants():
    return [
        {"key": k, "name": v["name"], "connected": v["connected"], "timezone": v.get("timezone", "UTC")}
        for k, v in RESTAURANTS.items()
    ]


@router.get("/revenue/today")
async def revenue_today(restaurant: str = Query(default="orange")):
    if restaurant not in RESTAURANTS:
        raise HTTPException(404, f"Unknown restaurant: {restaurant}")
    if not RESTAURANTS[restaurant]["connected"]:
        return {"restaurant": restaurant, "connected": False, "revenue": None, "order_count": None}

    result = await _get_today(restaurant)
    return {"restaurant": restaurant, "connected": True, **result}


@router.get("/revenue/last-month")
async def revenue_last_month(restaurant: str = Query(default="orange")):
    """Each day of the previous calendar month. Caches days individually."""
    if restaurant not in RESTAURANTS:
        raise HTTPException(404, f"Unknown restaurant: {restaurant}")
    if not RESTAURANTS[restaurant]["connected"]:
        return {"restaurant": restaurant, "connected": False, "days": []}

    today = _today(restaurant)
    first_of_this = today.replace(day=1)
    last_month_end = first_of_this - timedelta(days=1)
    last_month_start = last_month_end.replace(day=1)
    ym = last_month_start.strftime("%Y-%m")

    # Check monthly cache
    cached = await asyncio.to_thread(cache_db.get_cached_month, restaurant, ym)
    if cached:
        # Still need daily breakdown — pull from daily cache
        result = await _get_range(restaurant, last_month_start, last_month_end)
        result["monthly_cached"] = True
        return result

    result = await _get_range(restaurant, last_month_start, last_month_end)

    # Cache the monthly aggregate (month is complete — it's in the past)
    await asyncio.to_thread(
        cache_db.save_month, restaurant, ym,
        result["total"], sum(d["order_count"] for d in result["days"]), result["day_count"]
    )
    return result


@router.get("/revenue/last-year")
async def revenue_last_year(restaurant: str = Query(default="orange")):
    """Last 365 days or since open date, whichever is more recent."""
    if restaurant not in RESTAURANTS:
        raise HTTPException(404, f"Unknown restaurant: {restaurant}")
    if not RESTAURANTS[restaurant]["connected"]:
        return {"restaurant": restaurant, "connected": False, "days": []}

    today = _today(restaurant)
    start = max(today - timedelta(days=364), OPEN_DATE)
    return await _get_range(restaurant, start, today)


@router.get("/revenue/since-open")
async def revenue_since_open(restaurant: str = Query(default="orange")):
    """Every day from open date to today."""
    if restaurant not in RESTAURANTS:
        raise HTTPException(404, f"Unknown restaurant: {restaurant}")
    if not RESTAURANTS[restaurant]["connected"]:
        return {"restaurant": restaurant, "connected": False, "days": []}

    today = _today(restaurant)
    return await _get_range(restaurant, OPEN_DATE, today)


@router.get("/transactions/recent")
async def recent_transactions(
    restaurant: str = Query(default="orange"),
    limit: int = Query(default=5, le=20),
):
    """
    Return the most recent N transactions for today.
    Each transaction includes order number, time, total, and items.
    """
    if restaurant not in RESTAURANTS:
        raise HTTPException(404, f"Unknown restaurant: {restaurant}")
    if not RESTAURANTS[restaurant]["connected"]:
        return {"restaurant": restaurant, "connected": False, "transactions": []}

    tz = ZoneInfo(RESTAURANTS[restaurant].get("timezone", "UTC"))
    today = datetime.now(tz).date()

    # Use ordersBulk for today — 1 call instead of 24 hourly ranges + N per-GUID calls
    biz_str = today.strftime("%Y%m%d")
    all_orders = await toast_get("/orders/v2/ordersBulk", restaurant, params={"businessDate": biz_str})
    orders = all_orders if isinstance(all_orders, list) else []

    # Parse into clean transaction objects, skip voided
    transactions = []
    for order in orders:
        if not order or not isinstance(order, dict):
            continue
        if order.get("voided"):
            continue

        paid_date = order.get("paidDate") or order.get("openedDate")
        # Convert UTC ISO to local time string
        try:
            dt_utc = datetime.fromisoformat(paid_date.replace("Z", "+00:00"))
            dt_local = dt_utc.astimezone(tz)
            time_str = dt_local.strftime("%-I:%M %p")
        except Exception:
            time_str = "—"

        items = []
        total = 0.0
        for check in order.get("checks", []):
            total += check.get("totalAmount", 0) or 0
            for sel in check.get("selections", []):
                if not sel.get("voided"):
                    items.append({
                        "name": sel.get("displayName", "?"),
                        "qty": int(sel.get("quantity", 1)),
                        "price": sel.get("price", 0),
                    })

        transactions.append({
            "order_number": order.get("displayNumber", "?"),
            "time": time_str,
            "total": round(total, 2),
            "items": items,
        })

    # Sort by order number descending (highest = most recent), return top N
    transactions.sort(key=lambda x: int(x["order_number"]) if str(x["order_number"]).isdigit() else 0, reverse=True)
    return {
        "restaurant": restaurant,
        "connected": True,
        "date": today.isoformat(),
        "transactions": transactions[:limit],
    }


@router.get("/revenue")
async def revenue_range(
    restaurant: str = Query(default="orange"),
    start: str = Query(..., description="YYYY-MM-DD"),
    end: str = Query(..., description="YYYY-MM-DD"),
):
    if restaurant not in RESTAURANTS:
        raise HTTPException(404, f"Unknown restaurant: {restaurant}")
    if not RESTAURANTS[restaurant]["connected"]:
        return {"restaurant": restaurant, "connected": False, "days": []}

    try:
        start_date = date.fromisoformat(start)
        end_date = date.fromisoformat(end)
    except ValueError:
        raise HTTPException(400, "Dates must be YYYY-MM-DD")

    start_date = max(start_date, OPEN_DATE)
    return await _get_range(restaurant, start_date, end_date)


# ── Analytics helpers ──────────────────────────────────────────────────────

SERVICE_PERIODS = {
    "906c5585-73f6-4753-a5b6-266b51ad4a66": "Dinner",
    "7f28aa12-ff4b-4935-8ef2-c3bbb39e90f1": "Late Night",
    "a29348b5-1e1e-4b2a-8921-e086603dae73": "Breakfast",
    "b914a304-32b1-42c1-8dcd-49b004d9f70d": "Lunch",
}


async def _fetch_orders_for_range(restaurant_key: str, start_date: date, end_date: date) -> list[dict]:
    """
    Fetch all full order objects for a date range.
    Uses ordersBulk (1 call per day) instead of 24 hourly ranges + N per-GUID calls per day.
    Past-day orders are cached in SQLite and never re-fetched.
    """
    today = _today(restaurant_key)
    days = []
    d = start_date
    while d <= end_date:
        days.append(d)
        d += timedelta(days=1)

    all_orders: list[dict] = []
    # Fetch each day — past days use cache, concurrent but limited by semaphore
    day_results = await asyncio.gather(*[
        _get_bulk_orders(restaurant_key, day, use_cache=(day < today))
        for day in days
    ])
    for orders in day_results:
        all_orders.extend(orders)
    return [o for o in all_orders if o and isinstance(o, dict)]


def _hour_label(h: int) -> str:
    ampm = "AM" if h < 12 else "PM"
    h12 = h % 12 or 12
    return f"{h12}:00 {ampm}"


def _merge_by_service(a: dict, b: dict) -> dict:
    """
    Merge two by_service dicts where values are lists of {name, qty, revenue}.
    Returns same format: {period_name: [{name, qty, revenue}, ...]}.
    """
    def to_dict(lst):
        return {d["name"]: {"qty": d["qty"], "revenue": d["revenue"]} for d in (lst or [])}

    def to_list(d):
        return sorted(
            [{"name": k, "qty": v["qty"], "revenue": round(v["revenue"], 2)} for k, v in d.items()],
            key=lambda x: (x["qty"], x["revenue"]), reverse=True
        )

    merged: dict = {}
    for pname in set(a) | set(b):
        da = to_dict(a.get(pname) or [])
        db = to_dict(b.get(pname) or [])
        combined: dict = dict(da)
        for name, v in db.items():
            if name in combined:
                combined[name]["qty"] += v["qty"]
                combined[name]["revenue"] = round(combined[name]["revenue"] + v["revenue"], 2)
            else:
                combined[name] = {"qty": v["qty"], "revenue": v["revenue"]}
        merged[pname] = to_list(combined)
    return merged


def _merge_period_stats(a: dict, b: dict) -> dict:
    """Merge two period_stats dicts by summing hour-level revenue/orders and totals."""
    merged = {}
    for pname in set(a) | set(b):
        av = a.get(pname, {})
        bv = b.get(pname, {})
        hours: dict[int, dict] = {}
        for h, v in av.get("hours", {}).items():
            hours[int(h)] = {"revenue": v["revenue"], "orders": v["orders"]}
        for h, v in bv.get("hours", {}).items():
            h = int(h)
            if h in hours:
                hours[h]["revenue"] = round(hours[h]["revenue"] + v["revenue"], 2)
                hours[h]["orders"] += v["orders"]
            else:
                hours[h] = {"revenue": v["revenue"], "orders": v["orders"]}
        merged[pname] = {
            "hours": hours,
            "total_revenue": round(av.get("total_revenue", 0) + bv.get("total_revenue", 0), 2),
            "total_orders":  av.get("total_orders", 0) + bv.get("total_orders", 0),
        }
    return merged


def _finalize_period_stats(raw: dict) -> dict:
    """
    Convert hour buckets into final period_stats response shape.
    {period_name: {hours: [{label, revenue, orders}], golden_hour: label, messiest_hour: label}}
    """
    result = {}
    for pname, v in raw.items():
        hours_dict = v.get("hours", {})
        if not hours_dict:
            continue
        hours_list = sorted(
            [{"hour": int(h), "label": _hour_label(int(h)), "revenue": round(d["revenue"], 2), "orders": d["orders"]}
             for h, d in hours_dict.items()],
            key=lambda x: x["hour"]
        )
        golden = max(hours_list, key=lambda x: x["revenue"])
        messiest = max(hours_list, key=lambda x: x["orders"])
        result[pname] = {
            "hours":           [{"label": h["label"], "revenue": h["revenue"], "orders": h["orders"]} for h in hours_list],
            "golden_hour":     golden["label"],
            "golden_rev":      golden["revenue"],
            "messiest_hour":   messiest["label"],
            "messiest_orders": messiest["orders"],
            "total_revenue":   round(v.get("total_revenue", 0), 2),
            "total_orders":    v.get("total_orders", 0),
        }
    return result


def _aggregate_dishes(orders: list[dict], tz=None) -> tuple[list[dict], dict[str, list[dict]], dict]:
    """
    Aggregate dish selections across orders.
    Returns (top_dishes_overall, by_service_period_name, period_stats_raw).
    period_stats_raw includes hour-level data AND period_totals using totalAmount
    so that period revenue matches the revenue endpoint (which also uses totalAmount).
    """
    overall: dict[str, dict] = {}
    by_service: dict[str, dict] = {}
    period_stats_raw: dict[str, dict] = {}  # period_name -> {hours, total_revenue, total_orders}

    for order in orders:
        if order.get("voided"):
            continue

        service_guid = (order.get("restaurantService") or {}).get("guid", "")
        period_name = SERVICE_PERIODS.get(service_guid, "Other")
        order_hour = None

        if tz:
            iso = order.get("paidDate") or order.get("openedDate")
            if iso:
                try:
                    dt_utc = datetime.fromisoformat(iso.replace("Z", "+00:00"))
                    order_hour = dt_utc.astimezone(tz).hour
                except Exception:
                    pass

        order_revenue = sum(
            float(check.get("totalAmount", 0) or 0)
            for check in order.get("checks", [])
            if not check.get("voided")
        )

        if tz:
            stats = period_stats_raw.setdefault(period_name, {"hours": {}, "total_revenue": 0.0, "total_orders": 0})
            stats["total_revenue"] = round(stats["total_revenue"] + order_revenue, 2)
            stats["total_orders"] += 1
            if order_hour is not None:
                bucket = stats["hours"].setdefault(order_hour, {"revenue": 0.0, "orders": 0})
                bucket["revenue"] = round(bucket["revenue"] + order_revenue, 2)
                bucket["orders"] += 1

        for check in order.get("checks", []):
            if check.get("voided"):
                continue
            for sel in check.get("selections", []):
                if sel.get("voided"):
                    continue
                name = sel.get("displayName") or "Unknown"
                qty = int(sel.get("quantity", 1))
                price = float(sel.get("price", 0) or 0)

                if name not in overall:
                    overall[name] = {"qty": 0, "revenue": 0.0}
                overall[name]["qty"] += qty
                overall[name]["revenue"] += price * qty

                if period_name not in by_service:
                    by_service[period_name] = {}
                if name not in by_service[period_name]:
                    by_service[period_name][name] = {"qty": 0, "revenue": 0.0}
                by_service[period_name][name]["qty"] += qty
                by_service[period_name][name]["revenue"] += price * qty

    def _sort_all(d: dict) -> list[dict]:
        return sorted(
            [{"name": k, "qty": v["qty"], "revenue": round(v["revenue"], 2)} for k, v in d.items()],
            key=lambda x: (x["qty"], x["revenue"]),
            reverse=True,
        )

    return _sort_all(overall), {p: _sort_all(d) for p, d in by_service.items()}, period_stats_raw


# ── New endpoints ──────────────────────────────────────────────────────────

async def _get_day_dishes(restaurant_key: str, day: date) -> dict:
    """
    Fetch and cache top-dish analytics for a single past day.
    Cached under 'dishes-day-YYYY-MM-DD' — separate from the monthly 'dishes-YYYY-MM' keys.
    """
    day_key = f"dishes-day-{day.isoformat()}"
    cached = await asyncio.to_thread(cache_db.get_dish_analytics, restaurant_key, day_key)
    if cached and "period_hours" not in cached:
        cached = None  # old entry missing period_hours — re-fetch once
    if cached:
        return cached

    tz = ZoneInfo(RESTAURANTS[restaurant_key].get("timezone", "UTC"))
    # Use cached bulk orders if available — avoids re-fetching from Toast
    orders = await _get_bulk_orders(restaurant_key, day)
    top10, by_svc, period_stats_raw = _aggregate_dishes(orders, tz)
    result = {"top_dishes": top10, "by_service": by_svc, "period_stats": period_stats_raw}
    await asyncio.to_thread(cache_db.save_dish_analytics, restaurant_key, day_key, result)
    return result


async def _get_today_dishes(restaurant_key: str) -> tuple[list[dict], dict]:
    """
    Incremental top-dishes fetch for today — mirrors _get_today() for revenue.

    Completed hours (0..current_hour-1): cached permanently as 'dish-completed-YYYY-MM-DD'.
    Current hour: always re-fetched fresh and merged in — never accumulated.
    """
    tz = ZoneInfo(RESTAURANTS[restaurant_key].get("timezone", "UTC"))
    now = datetime.now(tz)
    today = now.date()
    current_hour = now.hour
    last_completed_hour = current_hour - 1

    completed_key = f"dish-completed-{today.isoformat()}"
    cached = await asyncio.to_thread(cache_db.get_dish_analytics, restaurant_key, completed_key)

    # Invalidate old cache entries missing by_service, period_stats, or total_revenue
    if cached and "by_service" not in cached:
        cached = None
    if cached and cached.get("period_stats"):
        first = next(iter(cached["period_stats"].values()), {})
        if "total_revenue" not in first:
            cached = None

    if cached and cached.get("last_completed_hour", -1) >= last_completed_hour:
        completed_dishes    = cached["dishes"]
        completed_by_svc    = cached.get("by_service", {})
        completed_stats_raw = cached.get("period_stats", {})
    else:
        if cached:
            from_hour           = cached["last_completed_hour"] + 1
            prev_dishes         = cached["dishes"]
            prev_by_svc         = cached.get("by_service", {})
            prev_stats_raw      = cached.get("period_stats", {})
        else:
            from_hour           = 0
            prev_dishes         = {}
            prev_by_svc         = {}
            prev_stats_raw      = {}

        new_dishes: dict    = {}
        new_by_svc: dict    = {}
        new_stats_raw: dict = {}

        if from_hour <= last_completed_hour:
            # Use ordersBulk for today (1 call) then filter to completed hours
            biz_str = today.strftime("%Y%m%d")
            all_today = await toast_get("/orders/v2/ordersBulk", restaurant_key, params={"businessDate": biz_str})
            all_today = all_today if isinstance(all_today, list) else []
            # Filter to orders whose local hour falls within [from_hour, last_completed_hour]
            orders = []
            for o in all_today:
                if not o or not isinstance(o, dict):
                    continue
                iso = o.get("paidDate") or o.get("openedDate")
                if iso:
                    try:
                        h = datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone(tz).hour
                        if from_hour <= h <= last_completed_hour:
                            orders.append(o)
                    except Exception:
                        orders.append(o)  # include if can't parse hour
                else:
                    orders.append(o)
            top10, new_by_svc, new_stats_raw = _aggregate_dishes(orders, tz)
            new_dishes = {d["name"]: {"qty": d["qty"], "revenue": d["revenue"]} for d in top10}

        completed_dishes = dict(prev_dishes)
        for name, vals in new_dishes.items():
            if name in completed_dishes:
                completed_dishes[name]["qty"] += vals["qty"]
                completed_dishes[name]["revenue"] = round(completed_dishes[name]["revenue"] + vals["revenue"], 2)
            else:
                completed_dishes[name] = vals

        completed_by_svc    = _merge_by_service(prev_by_svc, new_by_svc)
        completed_stats_raw = _merge_period_stats(prev_stats_raw, new_stats_raw)

        if last_completed_hour >= 0:
            await asyncio.to_thread(
                cache_db.save_dish_analytics, restaurant_key, completed_key,
                {"last_completed_hour": last_completed_hour, "dishes": completed_dishes,
                 "by_service": completed_by_svc, "period_stats": completed_stats_raw}
            )

    # Always re-fetch current hour fresh via ordersBulk filtered to current_hour
    biz_str = today.strftime("%Y%m%d")
    all_today_cur = await toast_get("/orders/v2/ordersBulk", restaurant_key, params={"businessDate": biz_str})
    all_today_cur = all_today_cur if isinstance(all_today_cur, list) else []
    cur_orders = []
    for o in all_today_cur:
        if not o or not isinstance(o, dict):
            continue
        iso = o.get("paidDate") or o.get("openedDate")
        if iso:
            try:
                h = datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone(tz).hour
                if h == current_hour:
                    cur_orders.append(o)
            except Exception:
                pass
    cur_top10, cur_by_svc, cur_stats_raw = _aggregate_dishes(cur_orders, tz)
    cur_dishes = {d["name"]: {"qty": d["qty"], "revenue": d["revenue"]} for d in cur_top10}

    merged: dict = dict(completed_dishes)
    for name, vals in cur_dishes.items():
        if name in merged:
            merged[name]["qty"] += vals["qty"]
            merged[name]["revenue"] = round(merged[name]["revenue"] + vals["revenue"], 2)
        else:
            merged[name] = dict(vals)

    full_by_svc    = _merge_by_service(completed_by_svc, cur_by_svc)
    full_stats_raw = _merge_period_stats(completed_stats_raw, cur_stats_raw)

    top_dishes_list = sorted(
        [{"name": k, "qty": v["qty"], "revenue": round(v["revenue"], 2)} for k, v in merged.items()],
        key=lambda x: (x["qty"], x["revenue"]), reverse=True
    )

    return top_dishes_list, full_by_svc, full_stats_raw


def _month_range(year: int, month: int) -> tuple[date, date]:
    """Return (first_day, last_day) for a given year/month."""
    first = date(year, month, 1)
    if month == 12:
        last = date(year, 12, 31)
    else:
        last = date(year, month + 1, 1) - timedelta(days=1)
    return first, last


async def _get_months_dishes(restaurant_key: str, months: list[tuple[date, date]], today: date | None = None) -> dict:
    """
    Fetch and aggregate dish analytics for a list of (month_start, month_end) pairs.
    Each completed month is cached permanently under key 'dishes-YYYY-MM'.
    Current month cached under 'dishes-YYYY-MM-snap-YYYY-MM-DD' (re-fetched once per day).
    Returns {"top_dishes": [...], "by_service": {...}, "period_hours": {...}}.
    """
    merged_dishes: dict[str, dict] = {}
    merged_by_svc: dict[str, dict] = {}
    merged_period_stats: dict = {}

    def _merge_top10_into(target: dict, top10: list[dict]):
        for d in top10:
            if d["name"] not in target:
                target[d["name"]] = {"qty": 0, "revenue": 0.0}
            target[d["name"]]["qty"] += d["qty"]
            target[d["name"]]["revenue"] = round(target[d["name"]]["revenue"] + d["revenue"], 2)

    def _merge_by_svc_into(target: dict, by_svc: dict):
        for svc, dishes in by_svc.items():
            if svc not in target:
                target[svc] = {}
            _merge_top10_into(target[svc], dishes)

    _today = today or date.today()
    tz = ZoneInfo(RESTAURANTS[restaurant_key].get("timezone", "UTC"))

    for month_start, month_end in months:
        month_key = f"dishes-{month_start.strftime('%Y-%m')}"
        is_current_month = month_end >= _today
        if is_current_month:
            snap_key = f"dishes-{month_start.strftime('%Y-%m')}-snap-{_today.isoformat()}"
            cached = await asyncio.to_thread(cache_db.get_dish_analytics, restaurant_key, snap_key)
        else:
            snap_key = None
            cached = await asyncio.to_thread(cache_db.get_dish_analytics, restaurant_key, month_key)

        # Treat as cache miss if period_stats is absent or missing total_revenue (added later)
        if cached and "period_stats" not in cached:
            cached = None
        if cached and cached.get("period_stats"):
            first = next(iter(cached["period_stats"].values()), {})
            if "total_revenue" not in first:
                cached = None
        if cached and "period_stats" not in cached:
            cached = None
        if cached:
            _merge_top10_into(merged_dishes, cached.get("top_dishes", []))
            _merge_by_svc_into(merged_by_svc, cached.get("by_service", {}))
            if cached.get("period_stats"):
                merged_period_stats = _merge_period_stats(merged_period_stats, cached["period_stats"])
        else:
            orders = await _fetch_orders_for_range(restaurant_key, month_start, month_end)
            top10, by_svc, period_stats_raw = _aggregate_dishes(orders, tz)
            month_data = {"top_dishes": top10, "by_service": by_svc, "period_stats": period_stats_raw}
            if is_current_month:
                await asyncio.to_thread(cache_db.save_dish_analytics, restaurant_key, snap_key, month_data)
            else:
                await asyncio.to_thread(cache_db.save_dish_analytics, restaurant_key, month_key, month_data)
            _merge_top10_into(merged_dishes, top10)
            _merge_by_svc_into(merged_by_svc, by_svc)
            if period_stats_raw:
                merged_period_stats = _merge_period_stats(merged_period_stats, period_stats_raw)

    def _sort_all(d: dict) -> list[dict]:
        return sorted(
            [{"name": k, "qty": v["qty"], "revenue": round(v["revenue"], 2)} for k, v in d.items()],
            key=lambda x: (x["qty"], x["revenue"]), reverse=True
        )

    return {
        "top_dishes":   _sort_all(merged_dishes),
        "by_service":   {svc: _sort_all(dishes) for svc, dishes in merged_by_svc.items()},
        "period_stats": _finalize_period_stats(merged_period_stats),
    }


@router.get("/analytics/top-dishes")
async def top_dishes(
    restaurant: str = Query(default="orange"),
    period: str = Query(default="today", description="today | yesterday | last_month | this_year | past_year"),
    month: str = Query(default=None, description="YYYY-MM — fetch a specific calendar month"),
    year: str = Query(default=None, description="YYYY — aggregate all months in that year"),
    business_date: str = Query(default=None, alias="date", description="YYYY-MM-DD — fetch a specific past day"),
):
    """
    Top 10 dishes by quantity.
    Priority: date > month > year > period.
    """
    if restaurant not in RESTAURANTS:
        raise HTTPException(404, f"Unknown restaurant: {restaurant}")
    if not RESTAURANTS[restaurant]["connected"]:
        return {"restaurant": restaurant, "connected": False, "top_dishes": [], "by_service": {}}

    today = _today(restaurant)

    # Specific past day (YYYY-MM-DD)
    if business_date:
        try:
            day = date.fromisoformat(business_date)
        except ValueError:
            raise HTTPException(400, "date must be YYYY-MM-DD")
        if day >= today:
            raise HTTPException(400, "date must be a past day")
        result = await _get_day_dishes(restaurant, day)
        return {"period": business_date, "restaurant": restaurant, **result, "period_stats": _finalize_period_stats(result.get("period_stats") or {})}

    # Specific calendar month (YYYY-MM)
    if month:
        try:
            yr, mo = int(month[:4]), int(month[5:7])
        except (ValueError, IndexError):
            raise HTTPException(400, "month must be YYYY-MM")
        ms, me = _month_range(yr, mo)
        me = min(me, today)
        result = await _get_months_dishes(restaurant, [(max(ms, OPEN_DATE), me)], today)
        return {"period": month, "restaurant": restaurant, **result}

    # Full year (YYYY)
    if year:
        try:
            yr = int(year)
        except ValueError:
            raise HTTPException(400, "year must be YYYY")
        months = []
        for mo in range(1, 13):
            ms, me = _month_range(yr, mo)
            if me > today or ms > today: break
            if ms >= OPEN_DATE:
                months.append((max(ms, OPEN_DATE), me))
        if not months:
            return {"period": year, "restaurant": restaurant, "top_dishes": [], "by_service": {}}
        result = await _get_months_dishes(restaurant, months, today)
        return {"period": year, "restaurant": restaurant, **result}

    if period not in ("today", "yesterday", "last_month", "this_year", "past_year"):
        raise HTTPException(400, "period must be today, yesterday, last_month, this_year, or past_year")

    today = _today(restaurant)

    if period == "today":
        top_dishes_list, by_service, period_stats_raw = await _get_today_dishes(restaurant)
        return {"period": period, "restaurant": restaurant, "top_dishes": top_dishes_list, "by_service": by_service, "period_stats": _finalize_period_stats(period_stats_raw)}

    if period == "yesterday":
        yesterday = today - timedelta(days=1)
        result = await _get_day_dishes(restaurant, yesterday)
        return {"period": period, "restaurant": restaurant, **result, "period_stats": _finalize_period_stats(result.get("period_stats") or {})}

    if period == "last_month":
        first_of_this = today.replace(day=1)
        lm_end = first_of_this - timedelta(days=1)
        lm_start = lm_end.replace(day=1)
        result = await _get_months_dishes(restaurant, [(lm_start, lm_end)], today)
        return {"period": period, "restaurant": restaurant, **result}

    # this_year or past_year — build list of complete months, fetch per-month, aggregate
    if period == "this_year":
        year = today.year
        first_of_this_month = today.replace(day=1)
        last_complete_month = (first_of_this_month - timedelta(days=1)).month
        if first_of_this_month.month == 1:
            return {"period": period, "restaurant": restaurant, "top_dishes": [], "by_service": {}}
    else:  # past_year
        year = today.year - 1
        last_complete_month = 12

    months = []
    for m in range(1, last_complete_month + 1):
        ms, me = _month_range(year, m)
        if ms >= OPEN_DATE:   # clamp to restaurant open date
            months.append((max(ms, OPEN_DATE), me))

    if not months:
        return {"period": period, "restaurant": restaurant, "top_dishes": [], "by_service": {}}

    result = await _get_months_dishes(restaurant, months, today)
    return {"period": period, "restaurant": restaurant, **result}


# ── Order insights ─────────────────────────────────────────────────────────────

def _aggregate_insights(orders: list[dict]) -> dict:
    """Aggregate payment type, order source, tips, and modifier attach rate."""
    payments: dict[str, dict] = {}   # type -> {count, amount, fees, tips}
    sources:  dict[str, dict] = {}   # source -> {count, revenue}
    tip_total = 0.0
    tip_orders = 0
    total_orders = 0
    items_total = 0
    items_with_mod = 0

    for order in orders:
        if order.get("voided"):
            continue
        total_orders += 1
        src = order.get("source") or "Unknown"
        order_rev = 0.0

        for check in order.get("checks", []):
            if check.get("voided"):
                continue
            order_rev += check.get("totalAmount", 0) or 0

            for pmt in check.get("payments", []):
                ptype = (pmt.get("type") or "OTHER").upper()
                amt   = float(pmt.get("amount", 0) or 0)
                tip   = float(pmt.get("tipAmount", 0) or 0)
                fee   = float(pmt.get("originalProcessingFee", 0) or 0)
                if ptype not in payments:
                    payments[ptype] = {"count": 0, "amount": 0.0, "fees": 0.0, "tips": 0.0}
                payments[ptype]["count"]  += 1
                payments[ptype]["amount"] += amt
                payments[ptype]["fees"]   += fee
                payments[ptype]["tips"]   += tip
                tip_total += tip
                if tip > 0:
                    tip_orders += 1

            for sel in check.get("selections", []):
                if sel.get("voided"):
                    continue
                items_total += 1
                if sel.get("modifiers"):
                    items_with_mod += 1

        if src not in sources:
            sources[src] = {"count": 0, "revenue": 0.0}
        sources[src]["count"]   += 1
        sources[src]["revenue"] += order_rev

    # Round all floats
    for v in payments.values():
        v["amount"] = round(v["amount"], 2)
        v["fees"]   = round(v["fees"], 2)
        v["tips"]   = round(v["tips"], 2)
    for v in sources.values():
        v["revenue"] = round(v["revenue"], 2)

    total_fees = round(sum(v["fees"] for v in payments.values()), 2)
    avg_tip_pct = 0.0
    if tip_orders > 0:
        # avg tip % = tip_total / (total paid - tips) — approximate using total amount
        paid_excl_tip = sum(v["amount"] for v in payments.values()) - tip_total
        avg_tip_pct = round((tip_total / paid_excl_tip * 100) if paid_excl_tip > 0 else 0, 1)

    return {
        "payments": payments,
        "sources": sources,
        "tips": {
            "total": round(tip_total, 2),
            "avg_pct": avg_tip_pct,
            "tipped_orders": tip_orders,
            "total_orders": total_orders,
            "total_fees": total_fees,
        },
        "modifiers": {
            "total_items": items_total,
            "items_with_modifier": items_with_mod,
            "attach_rate": round(items_with_mod / items_total * 100, 1) if items_total > 0 else 0.0,
        },
    }


async def _get_day_insights(restaurant_key: str, day: date) -> dict:
    """Fetch and cache order insights for a single past day under 'insights-day-YYYY-MM-DD'."""
    day_key = f"insights-day-{day.isoformat()}"
    cached = await asyncio.to_thread(cache_db.get_dish_analytics, restaurant_key, day_key)
    if cached:
        return cached
    orders = await _fetch_orders_for_range(restaurant_key, day, day)
    result = _aggregate_insights(orders)
    await asyncio.to_thread(cache_db.save_dish_analytics, restaurant_key, day_key, result)
    return result


async def _get_months_insights(restaurant_key: str, months: list[tuple[date, date]], today: date | None = None) -> dict:
    """Per-month cached version of order insights — mirrors _get_months_dishes."""
    merged_payments: dict[str, dict] = {}
    merged_sources:  dict[str, dict] = {}
    tip_total = 0.0; tip_orders = 0; total_orders = 0; total_fees = 0.0
    items_total = 0; items_with_mod = 0
    paid_excl_tip = 0.0

    def _merge(base: dict, extra: dict):
        for k, v in extra.items():
            if k not in base:
                base[k] = {fk: 0 for fk in v}
            for fk in v:
                base[k][fk] = round(base[k].get(fk, 0) + v[fk], 4)

    _today = today or date.today()

    for month_start, month_end in months:
        month_key = f"insights-{month_start.strftime('%Y-%m')}"
        is_current_month = month_end >= _today
        if is_current_month:
            snap_key = f"insights-{month_start.strftime('%Y-%m')}-snap-{_today.isoformat()}"
            cached = await asyncio.to_thread(cache_db.get_dish_analytics, restaurant_key, snap_key)
        else:
            snap_key = None
            cached = await asyncio.to_thread(cache_db.get_dish_analytics, restaurant_key, month_key)
        if not cached:
            orders = await _fetch_orders_for_range(restaurant_key, month_start, month_end)
            cached = _aggregate_insights(orders)
            if is_current_month:
                await asyncio.to_thread(cache_db.save_dish_analytics, restaurant_key, snap_key, cached)
            else:
                await asyncio.to_thread(cache_db.save_dish_analytics, restaurant_key, month_key, cached)

        _merge(merged_payments, cached.get("payments", {}))
        _merge(merged_sources, cached.get("sources", {}))
        t = cached.get("tips", {})
        tip_total    += t.get("total", 0)
        tip_orders   += t.get("tipped_orders", 0)
        total_orders += t.get("total_orders", 0)
        total_fees   += t.get("total_fees", 0)
        m = cached.get("modifiers", {})
        items_total    += m.get("total_items", 0)
        items_with_mod += m.get("items_with_modifier", 0)
        paid_excl_tip  += sum(v.get("amount", 0) for v in cached.get("payments", {}).values()) - t.get("total", 0)

    avg_tip_pct = round((tip_total / paid_excl_tip * 100) if paid_excl_tip > 0 else 0, 1)
    return {
        "payments": {k: {fk: round(fv, 2) for fk, fv in v.items()} for k, v in merged_payments.items()},
        "sources":  {k: {fk: round(fv, 2) if isinstance(fv, float) else fv for fk, fv in v.items()} for k, v in merged_sources.items()},
        "tips": {
            "total": round(tip_total, 2), "avg_pct": avg_tip_pct,
            "tipped_orders": tip_orders, "total_orders": total_orders, "total_fees": round(total_fees, 2),
        },
        "modifiers": {
            "total_items": items_total, "items_with_modifier": items_with_mod,
            "attach_rate": round(items_with_mod / items_total * 100, 1) if items_total > 0 else 0.0,
        },
    }


@router.get("/analytics/order-insights")
async def order_insights(
    restaurant: str = Query(default="orange"),
    period: str = Query(default="today", description="today | yesterday | last_month | this_year | past_year"),
    month: str = Query(default=None, description="YYYY-MM — fetch a specific calendar month"),
    year: str = Query(default=None, description="YYYY — aggregate all months in that year"),
    business_date: str = Query(default=None, alias="date", description="YYYY-MM-DD — fetch a specific past day"),
):
    """Payment breakdown, order source, tips, and modifier attach rate.
    Priority: date > month > year > period."""
    if restaurant not in RESTAURANTS:
        raise HTTPException(404, f"Unknown restaurant: {restaurant}")
    if not RESTAURANTS[restaurant]["connected"]:
        return {"restaurant": restaurant, "connected": False}

    today = _today(restaurant)

    if business_date:
        try:
            day = date.fromisoformat(business_date)
        except ValueError:
            raise HTTPException(400, "date must be YYYY-MM-DD")
        if day >= today:
            raise HTTPException(400, "date must be a past day")
        result = await _get_day_insights(restaurant, day)
        return {"period": business_date, "restaurant": restaurant, **result}

    if month:
        try:
            yr, mo = int(month[:4]), int(month[5:7])
        except (ValueError, IndexError):
            raise HTTPException(400, "month must be YYYY-MM")
        ms, me = _month_range(yr, mo)
        me = min(me, today)
        result = await _get_months_insights(restaurant, [(max(ms, OPEN_DATE), me)], today)
        return {"period": month, "restaurant": restaurant, **result}

    if year:
        try:
            yr = int(year)
        except ValueError:
            raise HTTPException(400, "year must be YYYY")
        months = []
        for mo in range(1, 13):
            ms, me = _month_range(yr, mo)
            if ms > today: break
            if ms >= OPEN_DATE:
                months.append((max(ms, OPEN_DATE), min(me, today)))
        if not months:
            return {"period": year, "restaurant": restaurant, "payments": {}, "sources": {}, "tips": {}, "modifiers": {}}
        result = await _get_months_insights(restaurant, months, today)
        return {"period": year, "restaurant": restaurant, **result}

    if period not in ("today", "yesterday", "last_month", "this_year", "past_year"):
        raise HTTPException(400, "period must be today, yesterday, last_month, this_year, or past_year")

    today = _today(restaurant)

    if period == "today":
        orders = await _fetch_orders_for_range(restaurant, today, today)
        result = _aggregate_insights(orders)
        return {"period": period, "restaurant": restaurant, **result}

    if period == "yesterday":
        yesterday = today - timedelta(days=1)
        result = await _get_day_insights(restaurant, yesterday)
        return {"period": period, "restaurant": restaurant, **result}

    # Build month list (same logic as top_dishes)
    if period == "last_month":
        lm = (today.replace(day=1) - timedelta(days=1))
        months = [_month_range(lm.year, lm.month)]
    elif period == "this_year":
        year = today.year
        last_complete = today.month - 1
        if last_complete == 0:
            return {"period": period, "restaurant": restaurant, "payments": {}, "sources": {}, "tips": {}, "modifiers": {}}
        months = [_month_range(year, m) for m in range(1, last_complete + 1)
                  if _month_range(year, m)[0] >= OPEN_DATE]
    else:  # past_year
        year = today.year - 1
        months = [_month_range(year, m) for m in range(1, 13)
                  if _month_range(year, m)[1] >= OPEN_DATE]

    if not months:
        return {"period": period, "restaurant": restaurant, "payments": {}, "sources": {}, "tips": {}, "modifiers": {}}

    result = await _get_months_insights(restaurant, months, today)
    return {"period": period, "restaurant": restaurant, **result}


@router.get("/analytics/revenue-by-period")
async def revenue_by_period(
    restaurant: str = Query(default="orange"),
    date_str: str = Query(default=None, alias="date", description="YYYY-MM-DD, defaults to today"),
):
    """Revenue and order count grouped by service period (Breakfast/Lunch/Dinner/Late Night) for a day."""
    if restaurant not in RESTAURANTS:
        raise HTTPException(404, f"Unknown restaurant: {restaurant}")
    if not RESTAURANTS[restaurant]["connected"]:
        return {"restaurant": restaurant, "connected": False, "by_period": []}

    today = _today(restaurant)

    if date_str is None:
        target_date = today
    else:
        try:
            target_date = date.fromisoformat(date_str)
        except ValueError:
            raise HTTPException(400, "date must be YYYY-MM-DD")

    period_key = f"period-{target_date.isoformat()}"

    # Serve from cache for past days; always fresh for today
    if target_date < today:
        cached = await asyncio.to_thread(cache_db.get_dish_analytics, restaurant, period_key)
        if cached:
            return {"date": target_date.isoformat(), "restaurant": restaurant, **cached, "cached": True}

    tz = ZoneInfo(RESTAURANTS[restaurant].get("timezone", "UTC"))
    now = datetime.now(tz)
    max_hour = now.hour if target_date == today else 23

    async def fetch_hour_day(hour: int):
        start, end = _iso_range(target_date, hour, tz)
        chunk = await _toast_get_slow("/orders/v2/orders", restaurant, params={"startDate": start, "endDate": end})
        return chunk if isinstance(chunk, list) else []

    hour_results = await asyncio.gather(*[fetch_hour_day(h) for h in range(max_hour + 1)])
    order_guids = [g for chunk in hour_results for g in chunk]

    async def fetch_order_day(guid):
        if not isinstance(guid, str):
            return guid
        return await _toast_get_slow(f"/orders/v2/orders/{guid}", restaurant)

    orders = await asyncio.gather(*[fetch_order_day(g) for g in order_guids])
    orders = [o for o in orders if o and isinstance(o, dict)]

    # Aggregate by service period
    period_stats: dict[str, dict] = {}
    for order in orders:
        if order.get("voided"):
            continue
        service_guid = (order.get("restaurantService") or {}).get("guid", "")
        period_name = SERVICE_PERIODS.get(service_guid, "Other")
        if period_name not in period_stats:
            period_stats[period_name] = {"revenue": 0.0, "order_count": 0}
        period_stats[period_name]["order_count"] += 1
        for check in order.get("checks", []):
            period_stats[period_name]["revenue"] += check.get("totalAmount", 0) or 0

    by_period = sorted(
        [
            {"period": name, "revenue": round(stats["revenue"], 2), "order_count": stats["order_count"]}
            for name, stats in period_stats.items()
        ],
        key=lambda x: x["revenue"],
        reverse=True,
    )

    result_data = {"by_period": by_period}

    if target_date < today:
        await asyncio.to_thread(cache_db.save_dish_analytics, restaurant, period_key, result_data)

    return {"date": target_date.isoformat(), "restaurant": restaurant, **result_data}


@router.get("/analytics/smart")
async def smart_analytics(
    restaurant: str = Query(default="orange"),
    force: bool = Query(default=False),
):
    """
    Compute Tier-1 and Tier-2 analytics entirely from cached SQLite data.
    No Toast API calls — reads daily_revenue + dish_analytics tables.
    Result cached daily under 'smart-YYYY-MM-DD'.
    """
    if restaurant not in RESTAURANTS:
        raise HTTPException(404, f"Unknown restaurant: {restaurant}")
    if not RESTAURANTS[restaurant]["connected"]:
        return {"restaurant": restaurant, "connected": False}

    today = _today(restaurant)
    cache_key = f"smart-{today.isoformat()}"

    if not force:
        cached = await asyncio.to_thread(cache_db.get_dish_analytics, restaurant, cache_key)
        if cached and cached.get("data_days", 0) > 0:
            return {"restaurant": restaurant, **cached, "cached": True}

    # ── Pull all cached daily rows — auto-backfill if sparse ────────────────
    all_days = await asyncio.to_thread(cache_db.get_all_daily_revenue, restaurant)
    past_days = [r for r in all_days if r["date"] < today.isoformat() and r["revenue"] > 0]

    # If we have fewer than 7 days cached, trigger a backfill of the last 60 days
    # so the analytics have enough data on first load without manual chart interaction
    if len(past_days) < 7:
        backfill_start = max(today - timedelta(days=60), OPEN_DATE)
        await _get_range(restaurant, backfill_start, today - timedelta(days=1))
        all_days = await asyncio.to_thread(cache_db.get_all_daily_revenue, restaurant)
        past_days = [r for r in all_days if r["date"] < today.isoformat() and r["revenue"] > 0]

    DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

    # ── 1. Day-of-week pattern ───────────────────────────────────────────────
    dow_buckets: dict[int, list[float]] = {i: [] for i in range(7)}
    for r in past_days:
        d = date.fromisoformat(r["date"])
        dow_buckets[d.weekday()].append(r["revenue"])

    # A weekday is "closed" if it has ≥3 samples and avg revenue < $100
    def _is_closed(vals: list[float]) -> bool:
        return len(vals) >= 3 and (sum(vals) / len(vals)) < 100

    dow_pattern = []
    for i in range(7):
        vals = dow_buckets[i]
        avg = round(sum(vals) / len(vals), 2) if vals else None
        closed = _is_closed(vals)
        dow_pattern.append({"day": DAYS[i], "avg_revenue": avg, "sample_size": len(vals), "closed": closed})

    # ── 2. 7-day forecast (4-week rolling avg per weekday) ───────────────────
    # Use only the last 28 days of past data for the rolling window
    cutoff = (today - timedelta(days=28)).isoformat()
    recent_days = [r for r in past_days if r["date"] >= cutoff]

    recent_buckets: dict[int, list[float]] = {i: [] for i in range(7)}
    for r in recent_days:
        d = date.fromisoformat(r["date"])
        recent_buckets[d.weekday()].append(r["revenue"])

    forecast = []
    for offset in range(1, 8):
        target = today + timedelta(days=offset)
        dow = target.weekday()
        all_vals = dow_buckets[dow]
        if _is_closed(all_vals):
            forecast.append({"date": target.isoformat(), "day": DAYS[dow], "predicted_revenue": None, "sample_size": 0, "closed": True})
            continue
        vals = recent_buckets[dow] or all_vals  # fall back to all-time avg
        predicted = round(sum(vals) / len(vals), 2) if vals else None
        forecast.append({
            "date": target.isoformat(),
            "day": DAYS[dow],
            "predicted_revenue": predicted,
            "sample_size": len(vals),
            "closed": False,
        })

    # ── 3. Trend alert (exclude closed weekdays from comparison) ────────────────
    # Closed weekdays (avg < $100, ≥3 samples) are noise — Sunday stragglers skew the avg
    closed_weekdays = {i for i in range(7) if _is_closed(dow_buckets[i])}
    open_past_days = [
        r for r in past_days
        if date.fromisoformat(r["date"]).weekday() not in closed_weekdays
    ]
    sorted_days = sorted(open_past_days, key=lambda r: r["date"], reverse=True)
    last7  = sorted_days[:7]
    prev7  = sorted_days[7:14]
    last7_avg = round(sum(r["revenue"] for r in last7) / len(last7), 2) if last7 else None
    prev7_avg = round(sum(r["revenue"] for r in prev7) / len(prev7), 2) if prev7 else None

    trend_alert = None
    if last7_avg is not None and prev7_avg is not None and prev7_avg > 0:
        change_pct = round((last7_avg - prev7_avg) / prev7_avg * 100, 1)
        if change_pct <= -15:
            trend_alert = {
                "triggered": True,
                "direction": "down",
                "last7_avg": last7_avg,
                "prev7_avg": prev7_avg,
                "change_pct": change_pct,
                "message": f"Revenue down {abs(change_pct)}% vs prior week",
            }
        elif change_pct >= 15:
            trend_alert = {
                "triggered": True,
                "direction": "up",
                "last7_avg": last7_avg,
                "prev7_avg": prev7_avg,
                "change_pct": change_pct,
                "message": f"Revenue up {change_pct}% vs prior week",
            }
        else:
            trend_alert = {"triggered": False, "direction": "flat", "last7_avg": last7_avg, "prev7_avg": prev7_avg, "change_pct": change_pct}

    # ── 4 & 5. Processing fees + platform profitability (from cached insights) ─
    lm = (today.replace(day=1) - timedelta(days=1))
    lm_key = f"insights-{lm.strftime('%Y-%m')}"
    lm_insights = await asyncio.to_thread(cache_db.get_dish_analytics, restaurant, lm_key)

    processing_fees = None
    platform_profit = None

    if lm_insights:
        payments = lm_insights.get("payments", {})
        total_fees = round(sum(v.get("fees", 0) for v in payments.values()), 2)
        card_fees = round(sum(v.get("fees", 0) for k, v in payments.items() if k not in ("CASH",)), 2)
        processing_fees = {
            "month": lm.strftime("%B %Y"),
            "total_fees": total_fees,
            "card_fees": card_fees,
            "by_type": {k: round(v.get("fees", 0), 2) for k, v in payments.items() if v.get("fees", 0) > 0},
        }

        sources = lm_insights.get("sources", {})
        total_rev = sum(v.get("revenue", 0) for v in sources.values()) or 1
        platform_profit = {
            "month": lm.strftime("%B %Y"),
            "sources": [
                {
                    "source": src,
                    "revenue": round(v.get("revenue", 0), 2),
                    "order_count": v.get("count", 0),
                    "revenue_pct": round(v.get("revenue", 0) / total_rev * 100, 1),
                }
                for src, v in sorted(sources.items(), key=lambda x: x[1].get("revenue", 0), reverse=True)
            ],
        }

    # ── 6. Forecast summary ──────────────────────────────────────────────────
    open_forecast = [f for f in forecast if not f["closed"] and f["predicted_revenue"]]
    weekly_total = round(sum(f["predicted_revenue"] for f in open_forecast), 2) if open_forecast else None
    best_day = max(open_forecast, key=lambda f: f["predicted_revenue"]) if open_forecast else None

    # Annualise fees
    if processing_fees:
        processing_fees["annual_projection"] = round(processing_fees["total_fees"] * 12, 2)

    result = {
        "dow_pattern": dow_pattern,
        "forecast": forecast,
        "weekly_forecast_total": weekly_total,
        "best_forecast_day": best_day,
        "trend_alert": trend_alert,
        "processing_fees": processing_fees,
        "platform_profit": platform_profit,
        "data_days": len(past_days),
    }

    # Only cache if we actually have data — don't lock in an empty result
    if result["data_days"] > 0:
        await asyncio.to_thread(cache_db.save_dish_analytics, restaurant, cache_key, result)

    return {"restaurant": restaurant, **result}


@router.get("/revenue/this-year")
async def revenue_this_year(restaurant: str = Query(default="orange")):
    """
    Revenue from Jan 1 of the current year through the end of the last complete month.
    E.g. on May 9 2026, returns Jan–Apr 2026.
    Once the year is complete this is cached in yearly_revenue.
    """
    if restaurant not in RESTAURANTS:
        raise HTTPException(404, f"Unknown restaurant: {restaurant}")
    if not RESTAURANTS[restaurant]["connected"]:
        return {"restaurant": restaurant, "connected": False, "days": []}

    today = _today(restaurant)
    year_str = str(today.year)
    year_start = max(today.replace(month=1, day=1), OPEN_DATE)
    first_of_this_month = today.replace(day=1)
    year_end = first_of_this_month - timedelta(days=1)  # last day of previous month

    if year_end < year_start:
        # January — no complete months yet
        return {
            "restaurant": restaurant,
            "connected": True,
            "year": year_str,
            "start": year_start.isoformat(),
            "end": None,
            "days": [],
            "total": 0.0,
            "day_count": 0,
            "message": "No complete months yet this year",
        }

    result = await _get_range(restaurant, year_start, year_end)

    # Cache the yearly aggregate in yearly_revenue table
    cached_year = await asyncio.to_thread(cache_db.get_cached_year, restaurant, year_str)
    if not cached_year:
        await asyncio.to_thread(
            cache_db.save_year,
            restaurant, year_str,
            result["total"],
            sum(d["order_count"] for d in result["days"]),
            result["day_count"],
        )

    result["year"] = year_str
    return result


# ── Menu Items ────────────────────────────────────────────────────────────────

_menu_items_cache: dict = {}  # { "orange": { "items": [...], "fetched_at": float } }
_MENU_CACHE_TTL = 3600 * 6  # 6 hours

@router.get("/menu-items")
async def get_menu_items(restaurant: str = Query(default="orange")):
    """Fetch all menu items from Toast /menus/v2. Cached for 6 hours."""
    import time
    if restaurant not in RESTAURANTS:
        raise HTTPException(404, f"Unknown restaurant: {restaurant}")
    if not RESTAURANTS[restaurant]["connected"]:
        raise HTTPException(503, f"Restaurant {restaurant} not connected")

    cached = _menu_items_cache.get(restaurant)
    if cached and time.time() - cached["fetched_at"] < _MENU_CACHE_TTL:
        return {"restaurant": restaurant, "items": cached["items"], "cached": True}

    data = await toast_get("/menus/v2", restaurant)
    if data is None:
        raise HTTPException(503, "Failed to fetch menu data from Toast")

    # Flatten: Restaurant -> menus[] -> menuGroups[] -> menuItems[]
    items = []
    for menu in (data.get("menus") or []):
        menu_name = menu.get("name", "")
        for group in (menu.get("menuGroups") or []):
            group_name = group.get("name", "")
            for item in (group.get("menuItems") or []):
                items.append({
                    "guid": item.get("guid", ""),
                    "name": item.get("name", ""),
                    "menu": menu_name,
                    "group": group_name,
                    "price": item.get("price"),
                })
            # nested groups
            for sub in (group.get("menuGroups") or []):
                for item in (sub.get("menuItems") or []):
                    items.append({
                        "guid": item.get("guid", ""),
                        "name": item.get("name", ""),
                        "menu": menu_name,
                        "group": sub.get("name", group_name),
                        "price": item.get("price"),
                    })

    # deduplicate by name (keep first occurrence)
    seen = set()
    unique = []
    for it in items:
        if it["name"] and it["name"] not in seen:
            seen.add(it["name"])
            unique.append(it)

    unique.sort(key=lambda x: x["name"])
    _menu_items_cache[restaurant] = {"items": unique, "fetched_at": time.time()}
    return {"restaurant": restaurant, "items": unique, "cached": False}


# ── TESTING: Order Deep Analytics ─────────────────────────────────────────────
# TESTING FOR NOW — delete this entire block and the /analytics/orders-deep endpoint
# if told to remove. Covers: platform breakdown, discounts, modifiers, item-per-platform, tax.

# Channel GUID → platform name (discovered by inspecting live orders)
_CHANNEL_PLATFORM_MAP = {
    "4c3a319f-2915-4e00-923a-d4488507df06": "DoorDash",
    "f8cbfe91-8cb3-4d26-a9f3-3f69b44c4a1c": "Uber Eats",
    "213984d0-6bca-4b4e-9870-7fd42bf11ea1": "Toast Pickup App",
}

def _detect_platform(order: dict) -> str:
    """Detect order platform from channelGuid or customer email fallback."""
    cg = order.get("channelGuid") or ""
    if cg in _CHANNEL_PLATFORM_MAP:
        return _CHANNEL_PLATFORM_MAP[cg]
    # Fallback: inspect customer email
    for check in order.get("checks", []):
        email = ((check.get("customer") or {}).get("email") or "").lower()
        if "doordash" in email or "dd.toast" in email:
            return "DoorDash"
        if "uber" in email:
            return "Uber Eats"
        if "grubhub" in email:
            return "Grubhub"
    src = order.get("source", "")
    if src == "API":
        return "3rd Party"
    return src or "In Store"


_COMMISSION_RATE = {
    "DoorDash": 0.27,
    "Uber Eats": 0.27,
    "Grubhub": 0.25,
    "Postmates": 0.25,
}


def _process_orders_deep(orders: list, restaurant_key: str = "orange") -> dict:
    """Aggregate ordersBulk data into platform, discount, modifier, item, tax, and peak-hour analytics."""
    tz = ZoneInfo(RESTAURANTS.get(restaurant_key, {}).get("timezone", "America/Los_Angeles"))

    platform_buckets: dict[str, dict] = {}
    discount_buckets: dict[str, dict] = {}
    modifier_counts: dict[str, int] = {}
    dishes_by_modifier: dict[str, dict[str, int]] = {}
    items_by_platform: dict[str, dict[str, int]] = {}
    hourly_by_platform: dict[str, dict[int, dict]] = {}
    tax_by_jurisdiction: dict[str, float] = {}
    tax_total = 0.0
    revenue_total = 0.0

    for order in orders:
        platform = _detect_platform(order)
        is_voided = bool(order.get("voided") or order.get("deleted"))

        if platform not in platform_buckets:
            platform_buckets[platform] = {"orders": 0, "revenue": 0.0, "tips": 0.0, "void_count": 0, "total_orders": 0}
        if platform not in items_by_platform:
            items_by_platform[platform] = {}
        if platform not in hourly_by_platform:
            hourly_by_platform[platform] = {}

        platform_buckets[platform]["total_orders"] += 1
        if is_voided:
            platform_buckets[platform]["void_count"] += 1
            continue

        # Extract local hour using same pattern as rest of codebase
        order_hour = None
        iso = order.get("paidDate") or order.get("openedDate")
        if iso:
            try:
                dt_utc = datetime.fromisoformat(iso.replace("Z", "+00:00"))
                order_hour = dt_utc.astimezone(tz).hour
            except Exception:
                pass

        if order_hour is not None:
            if order_hour not in hourly_by_platform[platform]:
                hourly_by_platform[platform][order_hour] = {"orders": 0, "revenue": 0.0}
            hourly_by_platform[platform][order_hour]["orders"] += 1

        for check in order.get("checks", []):
            if check.get("voided"):
                continue
            amt = check.get("totalAmount") or 0
            platform_buckets[platform]["revenue"] = round(platform_buckets[platform]["revenue"] + amt, 2)
            revenue_total += amt
            platform_buckets[platform]["orders"] += 1

            if order_hour is not None:
                hourly_by_platform[platform][order_hour]["revenue"] = round(
                    hourly_by_platform[platform][order_hour]["revenue"] + amt, 2
                )

            for pmt in check.get("payments", []):
                tip = pmt.get("tipAmount") or 0
                platform_buckets[platform]["tips"] = round(platform_buckets[platform]["tips"] + tip, 2)

            for disc in check.get("appliedDiscounts", []):
                disc_obj = disc.get("discount") or {}
                name = disc_obj.get("name") if isinstance(disc_obj, dict) else "Unknown"
                name = name or "Unknown"
                amt_disc = disc.get("discountAmount") or 0
                if name not in discount_buckets:
                    discount_buckets[name] = {"count": 0, "total": 0.0}
                discount_buckets[name]["count"] += 1
                discount_buckets[name]["total"] = round(discount_buckets[name]["total"] + amt_disc, 2)

            for sel in check.get("selections", []):
                if sel.get("voided"):
                    continue
                item_name = sel.get("displayName") or "Unknown"
                qty = int(sel.get("quantity") or 1)
                items_by_platform[platform][item_name] = items_by_platform[platform].get(item_name, 0) + qty

                for mod in sel.get("modifiers", []):
                    if mod.get("voided"):
                        continue
                    mod_name = mod.get("displayName") or "Unknown"
                    modifier_counts[mod_name] = modifier_counts.get(mod_name, 0) + 1
                    if mod_name not in dishes_by_modifier:
                        dishes_by_modifier[mod_name] = {}
                    dishes_by_modifier[mod_name][item_name] = dishes_by_modifier[mod_name].get(item_name, 0) + 1

                for tax in sel.get("appliedTaxes", []):
                    jur = tax.get("displayName") or tax.get("name") or "Tax"
                    tax_amt = tax.get("taxAmount") or 0
                    tax_by_jurisdiction[jur] = round(tax_by_jurisdiction.get(jur, 0) + tax_amt, 2)
                    tax_total += tax_amt

    platform_list = sorted(
        [{
            "platform": k,
            "orders": v["orders"],
            "revenue": v["revenue"],
            "tips": v["tips"],
            "revenue_pct": round(v["revenue"] / revenue_total * 100, 1) if revenue_total else 0,
            "avg_ticket": round(v["revenue"] / v["orders"], 2) if v["orders"] else 0,
            "void_count": v["void_count"],
            "void_rate": round(v["void_count"] / v["total_orders"] * 100, 1) if v["total_orders"] else 0,
            "commission_est": round(v["revenue"] * _COMMISSION_RATE.get(k, 0), 2),
        } for k, v in platform_buckets.items()],
        key=lambda x: x["revenue"], reverse=True
    )

    top_modifiers = sorted(
        [{
            "name": k, "count": v,
            "dishes": sorted(
                [{"name": dn, "count": dc} for dn, dc in dishes_by_modifier.get(k, {}).items()],
                key=lambda x: x["count"], reverse=True
            )[:8],
        } for k, v in modifier_counts.items()],
        key=lambda x: x["count"], reverse=True
    )[:20]

    discount_list = sorted(
        [{"name": k, **v} for k, v in discount_buckets.items()],
        key=lambda x: x["total"], reverse=True
    )

    items_per_platform = {
        p: sorted([{"name": item, "qty": qty} for item, qty in items.items()], key=lambda x: x["qty"], reverse=True)[:10]
        for p, items in items_by_platform.items()
    }

    def _fmt_hour(h):
        return f"{'12' if h % 12 == 0 else h % 12}{'am' if h < 12 else 'pm'}"

    peak_hours = {
        p: sorted(
            [{"hour": h, "label": _fmt_hour(h), "orders": v["orders"], "revenue": round(v["revenue"], 2)}
             for h, v in hours.items()],
            key=lambda x: x["hour"]
        )
        for p, hours in hourly_by_platform.items()
    }

    return {
        "platform_breakdown": platform_list,
        "discounts": {"items": discount_list, "total": round(sum(d["total"] for d in discount_list), 2)},
        "top_modifiers": top_modifiers,
        "items_by_platform": items_per_platform,
        "peak_hours": peak_hours,
        "tax": {
            "by_jurisdiction": [{"name": k, "amount": v} for k, v in sorted(tax_by_jurisdiction.items(), key=lambda x: x[1], reverse=True)],
            "total": round(tax_total, 2),
        },
        "revenue_total": round(revenue_total, 2),
        "order_count": sum(b["orders"] for b in platform_buckets.values()),
        "total_commission_est": round(sum(p["commission_est"] for p in platform_list), 2),
    }


async def _fetch_orders_deep_for_month(restaurant_key: str, year: int, month: int) -> dict:
    """
    TESTING FOR NOW — Aggregate orders-deep across every day of a month.
    Each completed day is cached in dish_analytics under key 'orders-deep-YYYY-MM-DD'.
    Today is never cached (data still coming in). The full month aggregate is cached
    under 'orders-deep-YYYY-MM' once the month is complete.
    """
    tz = ZoneInfo(RESTAURANTS[restaurant_key].get("timezone", "UTC"))
    today = datetime.now(tz).date()
    first = date(year, month, 1)
    last = date(year, month + 1, 1) - timedelta(days=1) if month < 12 else date(year, 12, 31)
    last = min(last, today)

    # Return full-month cache if the month is already complete
    if last < today:
        month_key = f"orders-deep-{year:04d}-{month:02d}"
        cached = await asyncio.to_thread(cache_db.get_dish_analytics, restaurant_key, month_key)
        if cached:
            return cached

    # Aggregate day by day
    all_orders: list = []
    day = first
    while day <= last:
        biz_str = day.strftime("%Y%m%d")
        if day < today:
            # Past day — cache per-day result
            day_key = f"orders-deep-{day.isoformat()}"
            cached_day = await asyncio.to_thread(cache_db.get_dish_analytics, restaurant_key, day_key)
            if cached_day:
                # Cached as a pre-processed result; we'll re-aggregate from raw later.
                # For now store raw orders list under the day key.
                orders = cached_day.get("_raw_orders", [])
            else:
                orders = await _toast_get_slow("/orders/v2/ordersBulk", restaurant_key, params={"businessDate": biz_str}) or []
                await asyncio.to_thread(cache_db.save_dish_analytics, restaurant_key, day_key, {"_raw_orders": orders})
        else:
            # Today — always fetch live
            orders = await toast_get("/orders/v2/ordersBulk", restaurant_key, params={"businessDate": biz_str}) or []

        all_orders.extend(orders if isinstance(orders, list) else [])
        day += timedelta(days=1)

    result = _process_orders_deep(all_orders)

    # Cache complete months permanently
    if last < today:
        month_key = f"orders-deep-{year:04d}-{month:02d}"
        await asyncio.to_thread(cache_db.save_dish_analytics, restaurant_key, month_key, result)

    return result


@router.get("/analytics/orders-deep")
async def get_orders_deep(
    restaurant: str = Query("orange"),
    month: str = Query(None),         # YYYY-MM — aggregate the full month
    year: str = Query(None),          # YYYY — aggregate all months in that year
    business_date: str = Query(None), # YYYY-MM-DD — single day (default = today)
):
    """
    TESTING FOR NOW — Deep order analytics from ordersBulk.
    Priority: month > year > business_date > today.
    Delete this endpoint + helpers if told to remove.
    """
    r = RESTAURANTS.get(restaurant)
    if not r or not r["connected"]:
        raise HTTPException(404, "Restaurant not found or not connected")

    tz = ZoneInfo(r.get("timezone", "UTC"))
    today = datetime.now(tz).date()

    if month:
        try:
            yr, mon = int(month[:4]), int(month[5:7])
        except (ValueError, IndexError):
            raise HTTPException(400, "month must be YYYY-MM")
        result = await _fetch_orders_deep_for_month(restaurant, yr, mon)
        result["period"] = month
        return result

    # Aggregate all months in a year — each month is already cached individually
    if year:
        try:
            yr = int(year)
        except ValueError:
            raise HTTPException(400, "year must be YYYY")
        all_months = []
        for mo in range(1, 13):
            ms, _ = _month_range(yr, mo)
            if ms > today: break
            result_mo = await _fetch_orders_deep_for_month(restaurant, yr, mo)
            all_months.append(result_mo)

        if not all_months:
            return {"period": year, "platform_breakdown": [], "discounts": {"items": [], "total": 0},
                    "top_modifiers": [], "items_by_platform": {}, "peak_hours": {}, "tax": {"by_jurisdiction": [], "total": 0},
                    "revenue_total": 0, "order_count": 0, "total_commission_est": 0}

        # Merge all monthly results by re-aggregating their raw data via per-day cache
        # Simpler: merge the processed results numerically
        merged = _merge_deep_results(all_months)
        merged["period"] = year
        return merged

    if business_date:
        try:
            target = date.fromisoformat(business_date)
        except ValueError:
            raise HTTPException(400, "business_date must be YYYY-MM-DD")
    else:
        target = today

    biz_str = target.strftime("%Y%m%d")
    orders = await toast_get("/orders/v2/ordersBulk", restaurant, params={"businessDate": biz_str})
    if not isinstance(orders, list):
        raise HTTPException(502, "Unexpected response from Toast ordersBulk")

    result = _process_orders_deep(orders, restaurant_key=restaurant)
    result["period"] = target.isoformat()
    return result


def _merge_deep_results(results: list[dict]) -> dict:
    """Merge a list of _process_orders_deep outputs into one aggregate."""
    platform_map: dict[str, dict] = {}
    discount_map: dict[str, dict] = {}
    modifier_map: dict[str, dict] = {}
    items_platform: dict[str, dict[str, int]] = {}
    peak_map: dict[str, dict[int, dict]] = {}
    tax_map: dict[str, float] = {}
    tax_total = 0.0
    revenue_total = 0.0
    order_count = 0

    for r in results:
        revenue_total += r.get("revenue_total", 0)
        order_count += r.get("order_count", 0)

        for p in r.get("platform_breakdown", []):
            nm = p["platform"]
            if nm not in platform_map:
                platform_map[nm] = {"orders": 0, "revenue": 0.0, "tips": 0.0, "void_count": 0, "commission_est": 0.0}
            platform_map[nm]["orders"] += p["orders"]
            platform_map[nm]["revenue"] = round(platform_map[nm]["revenue"] + p["revenue"], 2)
            platform_map[nm]["tips"] = round(platform_map[nm]["tips"] + p["tips"], 2)
            platform_map[nm]["void_count"] += p.get("void_count", 0)
            platform_map[nm]["commission_est"] = round(platform_map[nm]["commission_est"] + p.get("commission_est", 0), 2)

        for d in r.get("discounts", {}).get("items", []):
            nm = d["name"]
            if nm not in discount_map:
                discount_map[nm] = {"count": 0, "total": 0.0}
            discount_map[nm]["count"] += d["count"]
            discount_map[nm]["total"] = round(discount_map[nm]["total"] + d["total"], 2)

        for m in r.get("top_modifiers", []):
            nm = m["name"]
            if nm not in modifier_map:
                modifier_map[nm] = {"count": 0, "dishes": {}}
            modifier_map[nm]["count"] += m["count"]
            for dish in m.get("dishes", []):
                modifier_map[nm]["dishes"][dish["name"]] = modifier_map[nm]["dishes"].get(dish["name"], 0) + dish["count"]

        for platform, items in r.get("items_by_platform", {}).items():
            if platform not in items_platform:
                items_platform[platform] = {}
            for item in items:
                items_platform[platform][item["name"]] = items_platform[platform].get(item["name"], 0) + item["qty"]

        for platform, hours in r.get("peak_hours", {}).items():
            if platform not in peak_map:
                peak_map[platform] = {}
            for h in hours:
                hr = h["hour"]
                if hr not in peak_map[platform]:
                    peak_map[platform][hr] = {"orders": 0, "revenue": 0.0}
                peak_map[platform][hr]["orders"] += h["orders"]
                peak_map[platform][hr]["revenue"] = round(peak_map[platform][hr]["revenue"] + h["revenue"], 2)

        for j in r.get("tax", {}).get("by_jurisdiction", []):
            tax_map[j["name"]] = round(tax_map.get(j["name"], 0) + j["amount"], 2)
            tax_total += j["amount"]

    def _fmt_hour(h):
        return f"{'12' if h % 12 == 0 else h % 12}{'am' if h < 12 else 'pm'}"

    platform_list = sorted(
        [{
            "platform": k,
            "orders": v["orders"],
            "revenue": v["revenue"],
            "tips": v["tips"],
            "revenue_pct": round(v["revenue"] / revenue_total * 100, 1) if revenue_total else 0,
            "avg_ticket": round(v["revenue"] / v["orders"], 2) if v["orders"] else 0,
            "void_count": v["void_count"],
            "void_rate": 0,  # can't recompute without total_orders across merged months
            "commission_est": v["commission_est"],
        } for k, v in platform_map.items()],
        key=lambda x: x["revenue"], reverse=True
    )
    top_modifiers = sorted(
        [{"name": k, "count": v["count"],
          "dishes": sorted([{"name": dn, "count": dc} for dn, dc in v["dishes"].items()], key=lambda x: x["count"], reverse=True)[:8]}
         for k, v in modifier_map.items()],
        key=lambda x: x["count"], reverse=True
    )[:20]

    peak_hours = {
        p: sorted([{"hour": h, "label": _fmt_hour(h), "orders": v["orders"], "revenue": round(v["revenue"], 2)}
                   for h, v in hours.items()], key=lambda x: x["hour"])
        for p, hours in peak_map.items()
    }

    return {
        "platform_breakdown": platform_list,
        "discounts": {"items": sorted([{"name": k, **v} for k, v in discount_map.items()], key=lambda x: x["total"], reverse=True), "total": round(sum(v["total"] for v in discount_map.values()), 2)},
        "top_modifiers": top_modifiers,
        "items_by_platform": {p: sorted([{"name": n, "qty": q} for n, q in items.items()], key=lambda x: x["qty"], reverse=True)[:10] for p, items in items_platform.items()},
        "peak_hours": peak_hours,
        "tax": {"by_jurisdiction": sorted([{"name": k, "amount": v} for k, v in tax_map.items()], key=lambda x: x["amount"], reverse=True), "total": round(tax_total, 2)},
        "revenue_total": round(revenue_total, 2),
        "order_count": order_count,
        "total_commission_est": round(sum(p["commission_est"] for p in platform_list), 2),
    }
