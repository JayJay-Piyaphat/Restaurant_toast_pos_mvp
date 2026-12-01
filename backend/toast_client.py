"""
Toast API client with automatic token refresh.
Reads credentials from .env, caches token in memory, re-auths on 401 or expiry.
"""
import asyncio
import json
import time
import base64
import os
import httpx
from dotenv import load_dotenv

load_dotenv()

BASE = "https://ws.toasttab.com"

# Restaurants — add more when owner provides credentials
RESTAURANTS = {
    "orange": {
        "name": "Tuk Tuk Thai Street Food - Orange",
        "guid": "7f204744-e2d1-4202-861e-9fd7a9274f3a",
        "connected": True,
        "timezone": "America/Los_Angeles",
    },
    "santa_ana": {
        "name": "Tuk Tuk Thai Street Food - Santa Ana",
        "guid": None,
        "connected": False,
        "timezone": "America/Los_Angeles",
    },
    "irvine": {
        "name": "Tuk Tuk Thai Street Food - Irvine",
        "guid": None,
        "connected": False,
        "timezone": "America/Los_Angeles",
    },
}

_token_cache: dict = {}  # {"access_token": str, "exp": int}
_auth_lock = asyncio.Lock()      # prevents concurrent re-auth (would cause 429)
_api_semaphore = asyncio.Semaphore(4)  # all requests — total concurrency cap
_slow_semaphore = asyncio.Semaphore(2)  # historical (slow) requests only — max 2 slots, leaves 2 reserved for fast
_http_client: httpx.AsyncClient | None = None  # reused connection pool


def _get_client() -> httpx.AsyncClient:
    global _http_client
    if _http_client is None or _http_client.is_closed:
        _http_client = httpx.AsyncClient(timeout=30)
    return _http_client


def _decode_exp(token: str) -> int:
    """Extract exp from JWT payload without a library."""
    try:
        payload = token.split(".")[1]
        payload += "=" * (-len(payload) % 4)
        data = json.loads(base64.urlsafe_b64decode(payload))
        return int(data.get("exp", 0))
    except Exception:
        return 0


def _token_valid() -> bool:
    if not _token_cache.get("access_token"):
        return False
    # Consider expired 60s early to avoid edge cases
    return _token_cache["exp"] > time.time() + 60


async def _authenticate() -> str:
    client_id = os.getenv("TOAST_CLIENT_ID")
    client_secret = os.getenv("TOAST_CLIENT_SECRET")
    if not client_id or not client_secret:
        raise RuntimeError("TOAST_CLIENT_ID and TOAST_CLIENT_SECRET must be set in .env")

    client = _get_client()
    r = await client.post(
        f"{BASE}/authentication/v1/authentication/login",
        json={"clientId": client_id, "clientSecret": client_secret, "userAccessType": "TOAST_MACHINE_CLIENT"},
    )
    r.raise_for_status()
    data = r.json()

    token = data["token"]["accessToken"]
    _token_cache["access_token"] = token
    _token_cache["exp"] = _decode_exp(token)
    return token


async def get_token() -> str:
    if _token_valid():
        return _token_cache["access_token"]
    async with _auth_lock:
        # Re-check after acquiring lock — another coroutine may have already refreshed
        if _token_valid():
            return _token_cache["access_token"]
        return await _authenticate()


async def toast_get(path: str, restaurant_key: str, params: dict = None, _retry: int = 3, priority: str = "fast"):
    """
    priority="fast"  — today/transactions; acquires only _api_semaphore (all 4 slots available)
    priority="slow"  — historical/year fetches; must also acquire _slow_semaphore (capped at 2),
                       guaranteeing at least 2 slots stay free for fast requests
    """
    restaurant = RESTAURANTS.get(restaurant_key)
    if not restaurant or not restaurant["connected"]:
        return None

    guid = restaurant["guid"]

    async def _run():
        async with _api_semaphore:
            last_exc = None
            for attempt in range(_retry):
                try:
                    token = await get_token()
                    client = _get_client()
                    r = await client.get(
                        f"{BASE}{path}",
                        params=params,
                        headers={
                            "Authorization": f"Bearer {token}",
                            "Toast-Restaurant-External-ID": guid,
                            "Accept": "application/json",
                        },
                    )
                except (httpx.ConnectError, httpx.TimeoutException) as exc:
                    last_exc = exc
                    await asyncio.sleep(2 ** attempt)
                    continue

                if r.status_code == 401:
                    async with _auth_lock:
                        _token_cache.clear()
                    continue

                if r.status_code == 429:
                    retry_after = r.headers.get("Retry-After") or r.headers.get("X-Toast-RateLimit-Reset")
                    try:
                        wait = float(retry_after)
                        if wait > 1_000_000:
                            wait = max(1.0, wait - time.time())
                    except (TypeError, ValueError):
                        wait = 2 ** attempt
                    await asyncio.sleep(wait)
                    continue

                r.raise_for_status()
                return r.json()

            if last_exc:
                raise last_exc
            r.raise_for_status()
            return r.json()

    if priority == "slow":
        async with _slow_semaphore:
            return await _run()
    else:
        return await _run()

async def _toast_get_slow(path: str, restaurant_key: str, params: dict = None, _retry: int = 3):
    """Convenience wrapper — marks call as low-priority (historical fetch)."""
    return await toast_get(path, restaurant_key, params=params, _retry=_retry, priority="slow")
