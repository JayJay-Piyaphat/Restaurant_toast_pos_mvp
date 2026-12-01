"""
SQLite cache for Toast revenue data.

Rules:
- Past days (before today): fetch once, save, never re-fetch from Toast
- Today: fetch incrementally — track last fetched hour, only pull new hours on refresh
- Monthly/yearly aggregates: computed from daily rows, cached once the period is complete

DB file: revenue_cache.db (gitignored, local only)
"""
import asyncio
import json
import sqlite3
from datetime import date, datetime
from zoneinfo import ZoneInfo
from pathlib import Path

import os
_db_dir = os.getenv("DB_DIR")  # set to /data on Railway (persistent volume)
DB_PATH = Path(_db_dir) / "revenue_cache.db" if _db_dir else Path(__file__).parent / "revenue_cache.db"


def _connect():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def _init_db():
    conn = _connect()
    # WAL mode allows concurrent reads while a write is in progress
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS daily_revenue (
            restaurant            TEXT NOT NULL,
            date                  TEXT NOT NULL,   -- YYYY-MM-DD
            revenue               REAL NOT NULL,   -- total = completed_revenue + current_hour_revenue
            order_count           INTEGER NOT NULL,
            fetched_at            TEXT NOT NULL,
            last_completed_hour   INTEGER DEFAULT -1,  -- last fully-done hour; -1 = full past day
            completed_revenue     REAL    DEFAULT 0,   -- sum of hours 0..last_completed_hour
            completed_orders      INTEGER DEFAULT 0,
            current_hour_revenue  REAL    DEFAULT 0,   -- current (partial) hour, replaced each refresh
            current_hour_orders   INTEGER DEFAULT 0,
            PRIMARY KEY (restaurant, date)
        );

        CREATE TABLE IF NOT EXISTS monthly_revenue (
            restaurant  TEXT NOT NULL,
            year_month  TEXT NOT NULL,   -- YYYY-MM
            revenue     REAL NOT NULL,
            order_count INTEGER NOT NULL,
            day_count   INTEGER NOT NULL,
            cached_at   TEXT NOT NULL,
            PRIMARY KEY (restaurant, year_month)
        );

        CREATE TABLE IF NOT EXISTS yearly_revenue (
            restaurant  TEXT NOT NULL,
            year        TEXT NOT NULL,   -- YYYY
            revenue     REAL NOT NULL,
            order_count INTEGER NOT NULL,
            day_count   INTEGER NOT NULL,
            cached_at   TEXT NOT NULL,
            PRIMARY KEY (restaurant, year)
        );

        CREATE TABLE IF NOT EXISTS dish_analytics (
            restaurant  TEXT NOT NULL,
            period_key  TEXT NOT NULL,   -- ISO date, "YYYY-MM", "YYYY", or "period-YYYY-MM-DD"
            data_json   TEXT NOT NULL,
            cached_at   TEXT NOT NULL,
            PRIMARY KEY (restaurant, period_key)
        );

        CREATE TABLE IF NOT EXISTS backfill_log (
            restaurant   TEXT NOT NULL,
            run_date     TEXT NOT NULL,   -- YYYY-MM-DD: calendar date this nightly run covered
            completed_at TEXT NOT NULL,   -- UTC ISO timestamp when it finished
            PRIMARY KEY (restaurant, run_date)
        );

        CREATE TABLE IF NOT EXISTS cached_orders (
            restaurant  TEXT NOT NULL,
            date        TEXT NOT NULL,   -- YYYY-MM-DD (past days only)
            orders_json TEXT NOT NULL,   -- full order objects from /orders/v2/ordersBulk
            cached_at   TEXT NOT NULL,
            PRIMARY KEY (restaurant, date)
        );
    """)
    conn.commit()
    conn.close()


_init_db()


# ── daily ──────────────────────────────────────────────────────────────────

def get_cached_day(restaurant: str, day: date):
    """Return cached daily row or None."""
    conn = _connect()
    row = conn.execute(
        "SELECT * FROM daily_revenue WHERE restaurant=? AND date=?",
        (restaurant, day.isoformat())
    ).fetchone()
    conn.close()
    return dict(row) if row else None


def save_past_day(restaurant: str, day: date, revenue: float, order_count: int):
    """Save a completed past day — last_completed_hour=-1 means never re-fetch."""
    conn = _connect()
    conn.execute(
        """INSERT OR REPLACE INTO daily_revenue
           (restaurant, date, revenue, order_count, fetched_at, last_completed_hour,
            completed_revenue, completed_orders, current_hour_revenue, current_hour_orders)
           VALUES (?,?,?,?,?,-1,?,?,0,0)""",
        (restaurant, day.isoformat(), revenue, order_count, datetime.utcnow().isoformat(), revenue, order_count)
    )
    conn.commit()
    conn.close()


def save_today_state(restaurant: str, day: date,
                     completed_revenue: float, completed_orders: int, last_completed_hour: int,
                     current_hour_revenue: float, current_hour_orders: int):
    """
    Save today's incremental state.
    completed_* = sum of fully-done hours (0..last_completed_hour). Never re-fetched.
    current_hour_* = current partial hour. Replaced on every refresh.
    """
    total_revenue = round(completed_revenue + current_hour_revenue, 2)
    total_orders  = completed_orders + current_hour_orders
    conn = _connect()
    conn.execute(
        """INSERT OR REPLACE INTO daily_revenue
           (restaurant, date, revenue, order_count, fetched_at, last_completed_hour,
            completed_revenue, completed_orders, current_hour_revenue, current_hour_orders)
           VALUES (?,?,?,?,?,?,?,?,?,?)""",
        (restaurant, day.isoformat(), total_revenue, total_orders,
         datetime.utcnow().isoformat(), last_completed_hour,
         completed_revenue, completed_orders, current_hour_revenue, current_hour_orders)
    )
    conn.commit()
    conn.close()


def get_today_state(restaurant: str, day: date):
    """Return today's incremental state or None if never fetched."""
    conn = _connect()
    row = conn.execute(
        """SELECT last_completed_hour, completed_revenue, completed_orders,
                  current_hour_revenue, current_hour_orders
           FROM daily_revenue WHERE restaurant=? AND date=? AND last_completed_hour >= 0""",
        (restaurant, day.isoformat())
    ).fetchone()
    conn.close()
    return dict(row) if row else None


def get_days_range(restaurant: str, start: date, end: date) -> dict:
    """Return {date_str: row} for all cached days in range."""
    conn = _connect()
    rows = conn.execute(
        "SELECT * FROM daily_revenue WHERE restaurant=? AND date>=? AND date<=? ORDER BY date",
        (restaurant, start.isoformat(), end.isoformat())
    ).fetchall()
    conn.close()
    return {r["date"]: dict(r) for r in rows}


# ── monthly ────────────────────────────────────────────────────────────────

def get_cached_month(restaurant: str, year_month: str):
    conn = _connect()
    row = conn.execute(
        "SELECT * FROM monthly_revenue WHERE restaurant=? AND year_month=?",
        (restaurant, year_month)
    ).fetchone()
    conn.close()
    return dict(row) if row else None


def save_month(restaurant: str, year_month: str, revenue: float, order_count: int, day_count: int):
    conn = _connect()
    conn.execute(
        "INSERT OR REPLACE INTO monthly_revenue VALUES (?,?,?,?,?,?)",
        (restaurant, year_month, revenue, order_count, day_count, datetime.utcnow().isoformat())
    )
    conn.commit()
    conn.close()


# ── yearly ─────────────────────────────────────────────────────────────────

def get_cached_year(restaurant: str, year: str):
    conn = _connect()
    row = conn.execute(
        "SELECT * FROM yearly_revenue WHERE restaurant=? AND year=?",
        (restaurant, year)
    ).fetchone()
    conn.close()
    return dict(row) if row else None


def save_year(restaurant: str, year: str, revenue: float, order_count: int, day_count: int):
    conn = _connect()
    conn.execute(
        "INSERT OR REPLACE INTO yearly_revenue VALUES (?,?,?,?,?,?)",
        (restaurant, year, revenue, order_count, day_count, datetime.utcnow().isoformat())
    )
    conn.commit()
    conn.close()


# ── dish analytics ─────────────────────────────────────────────────────────

def get_all_daily_revenue(restaurant: str) -> list[dict]:
    """Return all cached past-day rows for a restaurant, ordered by date."""
    conn = _connect()
    rows = conn.execute(
        "SELECT date, revenue, order_count FROM daily_revenue WHERE restaurant=? ORDER BY date",
        (restaurant,)
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_dish_analytics(restaurant: str, period_key: str):
    """Return parsed data dict or None if not cached."""
    conn = _connect()
    row = conn.execute(
        "SELECT data_json FROM dish_analytics WHERE restaurant=? AND period_key=?",
        (restaurant, period_key)
    ).fetchone()
    conn.close()
    return json.loads(row["data_json"]) if row else None


def save_dish_analytics(restaurant: str, period_key: str, data: dict):
    conn = _connect()
    conn.execute(
        "INSERT OR REPLACE INTO dish_analytics (restaurant, period_key, data_json, cached_at) VALUES (?,?,?,?)",
        (restaurant, period_key, json.dumps(data), datetime.utcnow().isoformat())
    )
    conn.commit()
    conn.close()


# ── backfill log ───────────────────────────────────────────────────────────

def get_backfill_log(restaurant: str, run_date: date) -> bool:
    """Return True if nightly backfill already ran for this date."""
    conn = _connect()
    row = conn.execute(
        "SELECT 1 FROM backfill_log WHERE restaurant=? AND run_date=?",
        (restaurant, run_date.isoformat())
    ).fetchone()
    conn.close()
    return row is not None


def mark_backfill_done(restaurant: str, run_date: date):
    """Record that nightly backfill completed for this date."""
    conn = _connect()
    conn.execute(
        "INSERT OR REPLACE INTO backfill_log (restaurant, run_date, completed_at) VALUES (?,?,?)",
        (restaurant, run_date.isoformat(), datetime.utcnow().isoformat())
    )
    conn.commit()
    conn.close()


# ── cached orders (bulk) ───────────────────────────────────────────────────

def get_cached_orders(restaurant: str, day: date) -> list | None:
    """Return cached raw order list for a past day, or None if not cached."""
    conn = _connect()
    row = conn.execute(
        "SELECT orders_json FROM cached_orders WHERE restaurant=? AND date=?",
        (restaurant, day.isoformat())
    ).fetchone()
    conn.close()
    return json.loads(row["orders_json"]) if row else None


def save_cached_orders(restaurant: str, day: date, orders: list):
    """Save raw order list for a past day. Permanent — past orders never change."""
    conn = _connect()
    conn.execute(
        "INSERT OR REPLACE INTO cached_orders (restaurant, date, orders_json, cached_at) VALUES (?,?,?,?)",
        (restaurant, day.isoformat(), json.dumps(orders), datetime.utcnow().isoformat())
    )
    conn.commit()
    conn.close()
