from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, date
from zoneinfo import ZoneInfo
import asyncio
import logging
import os

logger = logging.getLogger("mise")

load_dotenv()

from routers import toast, prices

# ── Shared in-progress set — prevents warm_cache + frontend from double-fetching ──
_backfill_in_progress: set[tuple] = set()  # (restaurant_key, date_isoformat)


async def _fetch_day_safe(rest_key: str, d: date, force: bool = False):
    """Fetch one past day with in-progress guard to prevent overlap."""
    from routers.toast import _get_past_day
    key = (rest_key, d.isoformat())
    if key in _backfill_in_progress:
        return
    _backfill_in_progress.add(key)
    try:
        await _get_past_day(rest_key, d, force=force)
    except Exception as e:
        logger.error("fetch_day_safe failed for %s %s: %s", rest_key, d, e)
    finally:
        _backfill_in_progress.discard(key)


async def _warm_cache():
    """
    Runs on every backend startup. Guarantees no gaps in cached data.

    For every connected restaurant, walks every day from OPEN_DATE → yesterday:

    PAST months (before current month):
      - If not cached → fetch (first time ever, or DB was wiped)
      - If cached → skip (past months never change)

    CURRENT month days (before today):
      - If not cached → fetch
      - If cached but nightly backfill log is missing for that date → re-fetch
        (means backend was offline at 2 AM and the final-numbers job never ran)
      - If cached and backfill log exists → skip (already final)

    This means: no matter how long the backend was offline, on restart it will
    fill every uncached day AND re-fetch any current-month day whose 2 AM job
    was missed while the backend was down.
    """
    from toast_client import RESTAURANTS
    from routers.toast import OPEN_DATE, _today
    import cache_db

    await asyncio.sleep(3)  # let server finish startup first

    for rest_key, rest in RESTAURANTS.items():
        if not rest.get("connected"):
            continue

        today = _today(rest_key)
        current_month_start = today.replace(day=1)
        d = OPEN_DATE

        while d < today:
            try:
                cached = await asyncio.to_thread(cache_db.get_cached_day, rest_key, d)
                if not cached:
                    # Never fetched — fill the gap
                    await _fetch_day_safe(rest_key, d)
                    await asyncio.sleep(0.3)
                elif d >= current_month_start:
                    # Current-month day: check if nightly job ran for it
                    nightly_done = await asyncio.to_thread(cache_db.get_backfill_log, rest_key, d)
                    needs_refetch = not nightly_done
                    if not needs_refetch and cached.get("revenue", 0) == 0 and cached.get("order_count", 0) == 0:
                        # Zero-revenue entry — could be a genuine closed day or a stale
                        # pre-populated row (fetched while the date was still in the future).
                        # Re-fetch to confirm; genuinely closed days will write 0 again safely.
                        needs_refetch = True
                    if needs_refetch:
                        # Nightly job was missed or row may be stale — re-fetch
                        await _fetch_day_safe(rest_key, d, force=True)
                        await asyncio.to_thread(cache_db.mark_backfill_done, rest_key, d)
                        await asyncio.sleep(0.3)
                # Past-month days: already cached and final — skip
            except Exception as e:
                logger.error("warm_cache error for %s %s: %s", rest_key, d, e)
            d += timedelta(days=1)


async def _nightly_cache():
    """
    Runs every night at 2 AM restaurant local time.
    Locks in yesterday's final numbers (post-close refunds, voids fully settled).
    Writes to backfill_log so warm_cache knows not to re-fetch on next restart.

    Uses restaurant timezone — correct even when server runs in UTC on Railway/AWS.
    If the backend is offline at 2 AM, warm_cache() handles it on next startup
    by checking the backfill_log for missing entries.
    """
    from toast_client import RESTAURANTS
    from routers.toast import _today
    import cache_db

    while True:
        # Use first connected restaurant's timezone (all locations same TZ for now)
        rest_tz = ZoneInfo("America/Los_Angeles")
        for rest in RESTAURANTS.values():
            if rest.get("connected") and rest.get("timezone"):
                rest_tz = ZoneInfo(rest["timezone"])
                break

        now = datetime.now(rest_tz)
        target = now.replace(hour=2, minute=0, second=0, microsecond=0)
        if target <= now:
            target = target + timedelta(days=1)

        await asyncio.sleep((target - now).total_seconds())

        for rest_key, rest in RESTAURANTS.items():
            if not rest.get("connected"):
                continue
            yesterday = _today(rest_key) - timedelta(days=1)
            already_done = await asyncio.to_thread(cache_db.get_backfill_log, rest_key, yesterday)
            if already_done:
                continue  # warm_cache already handled it on this restart
            await _fetch_day_safe(rest_key, yesterday, force=True)
            await asyncio.to_thread(cache_db.mark_backfill_done, rest_key, yesterday)


@asynccontextmanager
async def lifespan(app: FastAPI):
    warm_task    = asyncio.create_task(_warm_cache())
    nightly_task = asyncio.create_task(_nightly_cache())
    yield
    warm_task.cancel()
    nightly_task.cancel()
    try:
        await asyncio.gather(warm_task, nightly_task, return_exceptions=True)
    except Exception as e:
        logger.error("lifespan shutdown error: %s", e)


app = FastAPI(title="Mise API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("FRONTEND_URL", "http://localhost:5173").split(","),
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["*"],
)

app.include_router(toast.router)
app.include_router(prices.router)


@app.get("/health")
async def health():
    return {"status": "ok"}
