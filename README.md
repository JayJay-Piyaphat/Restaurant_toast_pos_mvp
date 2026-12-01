# Restaurant Analytics & Management — MVP

A full-stack dashboard that pulls live sales data from the **Toast POS** API for a
multi-location Thai restaurant (*Tuk Tuk Thai Street Food* — Orange / Santa Ana /
Irvine, CA) and turns it into revenue tracking, dish-level analytics, and lightweight
forecasting. Built as a ~2-week MVP.

> **Status — honest snapshot.** This is a working MVP, not a finished product. The
> **Toast POS analytics pipeline is fully wired end-to-end** (API → cache → endpoints →
> UI). The operational modules (recipe/cost validation, stock requests, auth) are
> **frontend prototypes** running on `localStorage` — the backend for them is designed
> (see *Roadmap*) but not yet built. Development paused when I moved back to Thailand.
> I'd rather show exactly what's real than oversell it.

---

## What problem it solves

The owner runs several restaurants and had two recurring pains (see original
[PRD](#origin--how-the-scope-evolved)):

1. **No fast read on performance** — checking each location meant logging into Toast
   separately and reading raw reports.
2. **Cost/stock guesswork** — ingredient usage and restock requests were handled on
   paper photos and manual re-entry.

The MVP tackles **#1 first and properly**: a single bilingual (EN/TH) dashboard that
consolidates revenue and dish analytics across locations, with the data layer built to
be fast and resilient against the Toast API's strict rate limits.

---

## Highlights (the engineering worth looking at)

**Resilient Toast API client** — `backend/toast_client.py`
- OAuth2 machine-client auth → JWT (24h), refreshed 60s before expiry
- `asyncio.Lock` so concurrent callers never trigger a double auth (which causes 429s)
- **Two-tier concurrency**: `Semaphore(4)` overall + `Semaphore(2)` reserved for slow
  historical backfills, so a year-long backfill can never starve a "today" request
- 429 handling that honors `Retry-After` / `X-Toast-RateLimit-Reset`, then exponential
  backoff; reused `httpx.AsyncClient` connection pool

**Two-layer caching so the API is hit as little as possible**
- **SQLite** (`cache_db.py`) stores finalized daily revenue + dish analytics
- **Browser `localStorage`** hydrates past-day dish/insight data instantly on load
- Past months are immutable → cached forever; current-month days re-fetch only if a
  nightly finalize was missed

**Self-healing warm-cache on startup** — `main.py::_warm_cache`
- On every boot it walks every day from open-date → yesterday and fills any gap,
  re-fetching current-month days whose 2 AM finalize job was missed while the backend
  was offline. No matter how long it was down, it converges to a complete dataset.

**Analytics computed from cache, zero extra API calls** — `/analytics/smart`
- Tier-1/Tier-2 insights (trends, day-of-week patterns, 7-day forecast, fees/platform
  breakdown) read entirely from SQLite, cached per day

**Frontend** — React 19 + Vite, bilingual EN/TH, global period selector, per-period
in-memory + `localStorage` caching to keep the UI instant.

---

## Architecture

```
┌──────────────┐      ┌───────────────────────────┐      ┌──────────────┐
│  React + Vite│ ───▶ │  FastAPI backend          │ ───▶ │  Toast POS   │
│  (frontend)  │ ◀─── │  rate-limited async client│ ◀─── │  API         │
└──────────────┘      │  ┌─────────────────────┐  │      └──────────────┘
   localStorage       │  │ SQLite revenue cache│  │
   (day cache)        │  └─────────────────────┘  │
                      │  warm-cache + nightly job │
                      └───────────────────────────┘
```

| Layer        | Tech                              | Status |
|--------------|-----------------------------------|--------|
| Backend      | FastAPI (Python), httpx, APScheduler | ✅ running |
| Local cache  | SQLite (`revenue_cache.db`)       | ✅ running |
| Frontend     | React 19 + Vite, react-router     | ✅ running |
| Browser cache| localStorage (day-level data)     | ✅ running |
| Auth / DB    | Supabase (owner/worker)           | ⬜ designed, not built |
| Hosting      | Vercel (fe) + container (be)       | ⬜ Dockerfile ready |

---

## Project structure

```
mvp/
├── backend/
│   ├── main.py            FastAPI app, CORS, warm-cache + nightly backfill
│   ├── toast_client.py    Toast auth, rate limiting, connection pool
│   ├── cache_db.py        SQLite cache layer
│   ├── routers/
│   │   ├── toast.py       Toast proxy + all revenue/analytics endpoints
│   │   └── prices.py      USDA produce prices (cost-estimate helper)
│   ├── Dockerfile
│   └── requirements.txt
└── frontend/
    └── src/
        ├── App.jsx        routing, top nav, global period toolbar
        ├── lib/api.js     backend client     lib/i18n.js  EN/TH strings
        ├── components/    ui.jsx (Card, Stat, Btn, …)
        └── screens/       index.jsx (all screens)
```

## Key endpoints

| Endpoint | Purpose |
|---|---|
| `GET /toast/revenue/today` | live revenue for the current day |
| `GET /toast/revenue?start=&end=` | revenue for any date range (cached) |
| `GET /toast/analytics/top-dishes` | best sellers by period / service |
| `GET /toast/analytics/order-insights` | order-level stats (AOV, items/order…) |
| `GET /toast/analytics/revenue-by-period` | hour/day-part breakdown |
| `GET /toast/analytics/smart` | trends, DOW patterns, 7-day forecast (cache-only) |

---

## Running locally

```bash
# Backend
cd backend
python -m venv venv && venv/bin/pip install -r requirements.txt
cp .env.example .env        # add TOAST_CLIENT_ID / TOAST_CLIENT_SECRET
venv/bin/uvicorn main:app --port 8000

# Frontend
cd frontend
npm install
npm run dev                 # expects VITE_API_URL=http://localhost:8000
```

---

## Origin — how the scope evolved

The project started as a **cost-validation / stock-request** tool: define recipes,
log daily sales, compare expected vs. actual ingredient cost, and digitize paper
restock requests. During the first week it became clear the highest-leverage piece was
getting **reliable live sales data out of Toast** — everything downstream (cost
comparison, forecasting) depends on it. So the Toast integration and its caching/rate-
limit layer became the real, fully-built core, while the recipe/stock UIs remain
clickable prototypes on top of it.

## Roadmap (what I'd build next)

- Supabase Postgres + Auth to replace the `localStorage` auth/recipe/stock prototypes
  with real owner/worker accounts and persistence
- Backend routers for recipes, cost comparison, and stock-request approval
- Connect the remaining two locations (GUIDs pending from owner)
- Deploy: Vercel (frontend) + containerized backend (Dockerfile included)

## Skills demonstrated

Async Python / FastAPI · third-party API integration under strict rate limits ·
caching strategy (SQLite + browser) · resilient background jobs / self-healing data ·
React 19 SPA · i18n · pragmatic MVP scoping and honest trade-offs.
