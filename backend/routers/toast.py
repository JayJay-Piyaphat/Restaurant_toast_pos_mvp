"""
Toast API proxy with SQLite cache.
- Past days: fetched once, saved to DB, never re-fetched
- Today: incremental — tracks last fetched hour, only pulls new hours on refresh
- Monthly/yearly: computed from daily rows, cached once period is complete
"""
import asyncio
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo
from fastapi import APIRouter, HTTPException, Query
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
    for order in orders:
        if order and isinstance(order, dict):
            for check in order.get("checks", []):
                total += check.get("totalAmount", 0) or 0

    return round(total, 2), len(order_guids)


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

    if state is None:
        # First fetch today — fetch all completed hours + current hour
        comp_rev, comp_orders = (0.0, 0)
        if last_completed_hour >= 0:
            comp_rev, comp_orders = await _fetch_hours(restaurant_key, today, 0, last_completed_hour)
    else:
        cached_last = state["last_completed_hour"]
        if cached_last < last_completed_hour:
            # New completed hours since last call — fetch just those
            new_rev, new_ord = await _fetch_hours(restaurant_key, today, cached_last + 1, last_completed_hour)
            comp_rev    = round(state["completed_revenue"] + new_rev, 2)
            comp_orders = state["completed_orders"] + new_ord
        else:
            # Completed hours already cached — reuse
            comp_rev    = state["completed_revenue"]
            comp_orders = state["completed_orders"]

    # Always re-fetch the current (partial) hour
    cur_rev, cur_orders = await _fetch_hours(restaurant_key, today, current_hour, current_hour)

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


async def _get_past_day(restaurant_key: str, day: date) -> dict:
    """Past day: check cache first, fetch all 24h + save if missing."""
    cached = await asyncio.to_thread(cache_db.get_cached_day, restaurant_key, day)
    if cached:
        return {"date": cached["date"], "revenue": cached["revenue"], "order_count": cached["order_count"], "cached": True}

    revenue, order_count = await _fetch_hours(restaurant_key, day, 0, 23, priority="slow")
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

    # Split into cached vs needs-fetch
    needs_fetch = [d for d in all_days if d.isoformat() not in cached_map and d != today]
    today_in_range = today if start_date <= today <= end_date else None

    # Fetch missing past days in batches of 7
    new_results = {}
    for i in range(0, len(needs_fetch), 7):
        batch = needs_fetch[i:i+7]
        batch_data = await asyncio.gather(*[_get_past_day(restaurant_key, d) for d in batch])
        for d, data in zip(batch, batch_data):
            new_results[d.isoformat()] = data

    # Fetch today incrementally if in range
    today_data = None
    if today_in_range:
        today_data = await _get_today(restaurant_key)

    # Assemble ordered result
    days = []
    for d in all_days:
        ds = d.isoformat()
        if ds in cached_map:
            r = cached_map[ds]
            days.append({"date": r["date"], "revenue": r["revenue"], "order_count": r["order_count"], "cached": True})
        elif ds in new_results:
            days.append(new_results[ds])
        elif d == today and today_data:
            days.append(today_data)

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

    # Collect all order GUIDs for today, newest hours first
    async def fetch_hour(hour):
        start, end = _iso_range(today, hour, tz)
        chunk = await toast_get("/orders/v2/orders", restaurant, params={"startDate": start, "endDate": end})
        return chunk if isinstance(chunk, list) else []

    # Fetch hours newest-first, stop once we have enough GUIDs
    all_guids = []
    for hour in range(23, -1, -1):
        chunk = await fetch_hour(hour)
        all_guids = chunk + all_guids  # prepend so order is ascending
        if len(all_guids) >= limit * 3:  # grab extra in case some are voided
            break

    # Fetch full order details for the last `limit` GUIDs (newest)
    recent_guids = all_guids[-(limit * 2):]  # take last ones (most recent)

    async def fetch_order(guid):
        if not isinstance(guid, str):
            return guid
        return await toast_get(f"/orders/v2/orders/{guid}", restaurant)

    orders = await asyncio.gather(*[fetch_order(g) for g in recent_guids])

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
    """Fetch all full order objects for a date range. No caching — callers handle that."""
    tz = ZoneInfo(RESTAURANTS[restaurant_key].get("timezone", "UTC"))

    async def fetch_hour(day: date, hour: int):
        start, end = _iso_range(day, hour, tz)
        chunk = await _toast_get_slow("/orders/v2/orders", restaurant_key, params={"startDate": start, "endDate": end})
        return chunk if isinstance(chunk, list) else []

    # Build all (day, hour) pairs
    days = []
    d = start_date
    while d <= end_date:
        days.append(d)
        d += timedelta(days=1)

    hour_tasks = [fetch_hour(day, hour) for day in days for hour in range(24)]
    hour_results = await asyncio.gather(*hour_tasks)
    order_guids = [g for chunk in hour_results for g in chunk]

    async def fetch_order(guid):
        if not isinstance(guid, str):
            return guid
        return await _toast_get_slow(f"/orders/v2/orders/{guid}", restaurant_key)

    orders = await asyncio.gather(*[fetch_order(g) for g in order_guids])
    return [o for o in orders if o and isinstance(o, dict)]


def _aggregate_dishes(orders: list[dict]) -> tuple[list[dict], dict[str, list[dict]]]:
    """
    Aggregate dish selections across orders.
    Returns (top_dishes_overall, by_service_period_name).
    """
    overall: dict[str, dict] = {}          # name -> {qty, revenue}
    by_service: dict[str, dict] = {}       # period_name -> {name -> {qty, revenue}}

    for order in orders:
        service_guid = (order.get("restaurantService") or {}).get("guid", "")
        period_name = SERVICE_PERIODS.get(service_guid, "Other")

        for check in order.get("checks", []):
            for sel in check.get("selections", []):
                if sel.get("voided"):
                    continue
                name = sel.get("displayName") or "Unknown"
                qty = int(sel.get("quantity", 1))
                price = float(sel.get("price", 0) or 0)

                # overall
                if name not in overall:
                    overall[name] = {"qty": 0, "revenue": 0.0}
                overall[name]["qty"] += qty
                overall[name]["revenue"] += price * qty

                # by service period
                if period_name not in by_service:
                    by_service[period_name] = {}
                if name not in by_service[period_name]:
                    by_service[period_name][name] = {"qty": 0, "revenue": 0.0}
                by_service[period_name][name]["qty"] += qty
                by_service[period_name][name]["revenue"] += price * qty

    def _sort_top10(d: dict) -> list[dict]:
        return sorted(
            [{"name": k, "qty": v["qty"], "revenue": round(v["revenue"], 2)} for k, v in d.items()],
            key=lambda x: x["qty"],
            reverse=True,
        )[:10]

    top_dishes = _sort_top10(overall)
    by_service_sorted = {period: _sort_top10(dishes) for period, dishes in by_service.items()}
    return top_dishes, by_service_sorted


# ── New endpoints ──────────────────────────────────────────────────────────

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

    if cached and cached.get("last_completed_hour", -1) >= last_completed_hour:
        # All completed hours already cached — reuse
        completed_dishes = cached["dishes"]  # {name: {qty, revenue}}
    else:
        # Fetch any new completed hours
        if cached:
            from_hour = cached["last_completed_hour"] + 1
            prev_dishes = cached["dishes"]
        else:
            from_hour = 0
            prev_dishes = {}

        new_dishes: dict = {}
        if from_hour <= last_completed_hour:
            async def fetch_hour_c(hour: int):
                start, end = _iso_range(today, hour, tz)
                chunk = await toast_get("/orders/v2/orders", restaurant_key, params={"startDate": start, "endDate": end})
                return chunk if isinstance(chunk, list) else []

            hour_results = await asyncio.gather(*[fetch_hour_c(h) for h in range(from_hour, last_completed_hour + 1)])
            guids = [g for chunk in hour_results for g in chunk]

            async def fetch_ord_c(guid):
                return await toast_get(f"/orders/v2/orders/{guid}", restaurant_key) if isinstance(guid, str) else guid

            orders = [o for o in await asyncio.gather(*[fetch_ord_c(g) for g in guids]) if o and isinstance(o, dict)]
            top10, by_svc = _aggregate_dishes(orders)
            for d in top10:
                new_dishes[d["name"]] = {"qty": d["qty"], "revenue": d["revenue"]}

        # Merge prev + new completed hours
        completed_dishes = dict(prev_dishes)
        for name, vals in new_dishes.items():
            if name in completed_dishes:
                completed_dishes[name]["qty"] += vals["qty"]
                completed_dishes[name]["revenue"] = round(completed_dishes[name]["revenue"] + vals["revenue"], 2)
            else:
                completed_dishes[name] = vals

        if last_completed_hour >= 0:
            await asyncio.to_thread(
                cache_db.save_dish_analytics, restaurant_key, completed_key,
                {"last_completed_hour": last_completed_hour, "dishes": completed_dishes}
            )

    # Always re-fetch the current (partial) hour fresh
    async def fetch_hour_cur(hour: int):
        start, end = _iso_range(today, hour, tz)
        chunk = await toast_get("/orders/v2/orders", restaurant_key, params={"startDate": start, "endDate": end})
        return chunk if isinstance(chunk, list) else []

    cur_guids = await fetch_hour_cur(current_hour)

    async def fetch_ord_cur(guid):
        return await toast_get(f"/orders/v2/orders/{guid}", restaurant_key) if isinstance(guid, str) else guid

    cur_orders = [o for o in await asyncio.gather(*[fetch_ord_cur(g) for g in cur_guids]) if o and isinstance(o, dict)]
    cur_top10, cur_by_svc = _aggregate_dishes(cur_orders)
    cur_dishes = {d["name"]: {"qty": d["qty"], "revenue": d["revenue"]} for d in cur_top10}

    # Merge completed + current hour
    merged: dict = dict(completed_dishes)
    for name, vals in cur_dishes.items():
        if name in merged:
            merged[name]["qty"] += vals["qty"]
            merged[name]["revenue"] = round(merged[name]["revenue"] + vals["revenue"], 2)
        else:
            merged[name] = dict(vals)

    # Re-aggregate by_service using all today's orders (completed + current)
    # For service breakdown we rebuild from scratch using the merged dish totals
    # (service period info requires full order objects — we use cur_orders for current hour
    #  and store by_service in the completed cache too)
    cur_by_service = cur_by_svc

    # Build final top10 + by_service
    top_dishes_list = sorted(
        [{"name": k, "qty": v["qty"], "revenue": round(v["revenue"], 2)} for k, v in merged.items()],
        key=lambda x: x["qty"], reverse=True
    )[:10]

    return top_dishes_list, cur_by_service


def _month_range(year: int, month: int) -> tuple[date, date]:
    """Return (first_day, last_day) for a given year/month."""
    first = date(year, month, 1)
    if month == 12:
        last = date(year, 12, 31)
    else:
        last = date(year, month + 1, 1) - timedelta(days=1)
    return first, last


async def _get_months_dishes(restaurant_key: str, months: list[tuple[date, date]]) -> dict:
    """
    Fetch and aggregate dish analytics for a list of (month_start, month_end) pairs.
    Each completed month is cached permanently under key 'dishes-YYYY-MM'.
    Only months not yet cached hit Toast.
    Returns {"top_dishes": [...], "by_service": {...}}.
    """
    merged_dishes: dict[str, dict] = {}       # name -> {qty, revenue}
    merged_by_svc: dict[str, dict] = {}       # period_name -> {name -> {qty, revenue}}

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

    for month_start, month_end in months:
        month_key = f"dishes-{month_start.strftime('%Y-%m')}"
        cached = await asyncio.to_thread(cache_db.get_dish_analytics, restaurant_key, month_key)

        if cached:
            _merge_top10_into(merged_dishes, cached.get("top_dishes", []))
            _merge_by_svc_into(merged_by_svc, cached.get("by_service", {}))
        else:
            orders = await _fetch_orders_for_range(restaurant_key, month_start, month_end)
            top10, by_svc = _aggregate_dishes(orders)
            month_data = {"top_dishes": top10, "by_service": by_svc}
            await asyncio.to_thread(cache_db.save_dish_analytics, restaurant_key, month_key, month_data)
            _merge_top10_into(merged_dishes, top10)
            _merge_by_svc_into(merged_by_svc, by_svc)

    def _sort_top10(d: dict) -> list[dict]:
        return sorted(
            [{"name": k, "qty": v["qty"], "revenue": round(v["revenue"], 2)} for k, v in d.items()],
            key=lambda x: x["qty"], reverse=True
        )[:10]

    return {
        "top_dishes": _sort_top10(merged_dishes),
        "by_service":  {svc: _sort_top10(dishes) for svc, dishes in merged_by_svc.items()},
    }


@router.get("/analytics/top-dishes")
async def top_dishes(
    restaurant: str = Query(default="orange"),
    period: str = Query(default="today", description="today | last_month | this_year | past_year"),
):
    """
    Top 10 dishes by quantity for a given period.

    - today: incremental (completed hours cached, current hour always fresh)
    - last_month: cached per-month under 'dishes-YYYY-MM', permanent
    - this_year: cached per-month, aggregated on the fly — only new months hit Toast
    - past_year: same as this_year but for last calendar year
    """
    if restaurant not in RESTAURANTS:
        raise HTTPException(404, f"Unknown restaurant: {restaurant}")
    if not RESTAURANTS[restaurant]["connected"]:
        return {"restaurant": restaurant, "connected": False, "top_dishes": [], "by_service": {}}
    if period not in ("today", "yesterday", "last_month", "this_year", "past_year"):
        raise HTTPException(400, "period must be today, yesterday, last_month, this_year, or past_year")

    today = _today(restaurant)

    if period == "today":
        top_dishes_list, by_service = await _get_today_dishes(restaurant)
        return {"period": period, "restaurant": restaurant, "top_dishes": top_dishes_list, "by_service": by_service}

    if period == "yesterday":
        yesterday = today - timedelta(days=1)
        result = await _get_months_dishes(restaurant, [(yesterday, yesterday)])
        return {"period": period, "restaurant": restaurant, **result}

    if period == "last_month":
        first_of_this = today.replace(day=1)
        lm_end = first_of_this - timedelta(days=1)
        lm_start = lm_end.replace(day=1)
        result = await _get_months_dishes(restaurant, [(lm_start, lm_end)])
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

    result = await _get_months_dishes(restaurant, months)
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


async def _get_months_insights(restaurant_key: str, months: list[tuple[date, date]]) -> dict:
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

    for month_start, month_end in months:
        month_key = f"insights-{month_start.strftime('%Y-%m')}"
        cached = await asyncio.to_thread(cache_db.get_dish_analytics, restaurant_key, month_key)
        if not cached:
            orders = await _fetch_orders_for_range(restaurant_key, month_start, month_end)
            cached = _aggregate_insights(orders)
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
    period: str = Query(default="today", description="today | last_month | this_year | past_year"),
):
    """Payment breakdown, order source, tips, and modifier attach rate."""
    if restaurant not in RESTAURANTS:
        raise HTTPException(404, f"Unknown restaurant: {restaurant}")
    if not RESTAURANTS[restaurant]["connected"]:
        return {"restaurant": restaurant, "connected": False}
    if period not in ("today", "yesterday", "last_month", "this_year", "past_year"):
        raise HTTPException(400, "period must be today, yesterday, last_month, this_year, or past_year")

    today = _today(restaurant)

    if period == "today":
        orders = await _fetch_orders_for_range(restaurant, today, today)
        result = _aggregate_insights(orders)
        return {"period": period, "restaurant": restaurant, **result}

    if period == "yesterday":
        yesterday = today - timedelta(days=1)
        result = await _get_months_insights(restaurant, [(yesterday, yesterday)])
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

    result = await _get_months_insights(restaurant, months)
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
    year_start = today.replace(month=1, day=1)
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
