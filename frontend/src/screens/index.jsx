import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { api } from '../lib/api';
import {
  tr, RESTAURANTS, ITEMS, LAST_ORDER, VENDORS, REQUESTS,
  rname, iname, ivendor, iunit, getItem, fmtAgo,
} from '../lib/i18n';
import {
  Card, Stat, StatusPill, Btn, Field,
  SectionTitle, PageHeader, Icon, Toast,
} from '../components/ui';

// ─── LOGIN SCREEN ─────────────────────────────────────────────────────────────
export function Login({ onLogin }) {
  const [email, setEmail]       = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const data = await api.auth.login(email.trim(), password);
      localStorage.setItem("auth_token", data.token);
      onLogin({ role: data.role, name: data.name, restaurants: data.restaurants });
    } catch (err) {
      setError(err.message || "Invalid email or password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg)", padding: 24 }}>
      <div style={{ width: "100%", maxWidth: 380 }}>
        <div style={{ marginBottom: 32, textAlign: "center" }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: "var(--fg)", display: "inline-flex", alignItems: "center", justifyContent: "center", color: "var(--bg)", fontSize: 18, fontWeight: 700, marginBottom: 16 }}>m</div>
          <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>Sign in</div>
          <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 4 }}>Mise — Restaurant Management</div>
        </div>

        <Card>
          <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: "var(--muted)", display: "block", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.05em" }}>Email</label>
              <input
                type="email" value={email} onChange={e => setEmail(e.target.value)}
                placeholder="you@restaurant.com" required autoFocus
                style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid var(--line)", background: "var(--surface-2)", color: "var(--fg)", fontFamily: "inherit", fontSize: 14, outline: "none" }}
              />
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: "var(--muted)", display: "block", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.05em" }}>Password</label>
              <input
                type="password" value={password} onChange={e => setPassword(e.target.value)}
                placeholder="••••••••" required
                style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid var(--line)", background: "var(--surface-2)", color: "var(--fg)", fontFamily: "inherit", fontSize: 14, outline: "none" }}
              />
            </div>

            {error && (
              <div style={{ fontSize: 13, color: "#ef4444", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 8, padding: "8px 12px" }}>
                {error}
              </div>
            )}

            <button type="submit" disabled={loading} style={{ marginTop: 4, padding: "11px", borderRadius: 8, border: 0, background: "var(--fg)", color: "var(--bg)", fontFamily: "inherit", fontSize: 14, fontWeight: 600, cursor: loading ? "not-allowed" : "pointer", opacity: loading ? 0.7 : 1 }}>
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>
        </Card>
      </div>
    </div>
  );
}

// ─── NO RESTAURANT WAITING SCREEN ─────────────────────────────────────────────
export function NoRestaurant({ name, onLogout }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg)", padding: 24 }}>
      <div style={{ width: "100%", maxWidth: 420, textAlign: "center" }}>
        <div style={{ fontSize: 40, marginBottom: 16 }}>🍽️</div>
        <div style={{ fontSize: 20, fontWeight: 700, letterSpacing: "-0.01em", marginBottom: 8 }}>Welcome, {name}</div>
        <div style={{ fontSize: 14, color: "var(--muted)", lineHeight: 1.6, marginBottom: 32 }}>
          Your account is ready but no restaurant has been connected yet.<br />
          Contact support to link your location and get started.
        </div>
        <Card>
          <div style={{ padding: "8px 0", textAlign: "left" }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--muted)", marginBottom: 12 }}>What happens next</div>
            {[
              "Share your Toast restaurant GUID with the team",
              "We'll connect your location (usually within 24h)",
              "Sign back in to see your dashboard",
            ].map((step, i) => (
              <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: i < 2 ? 10 : 0 }}>
                <div style={{ width: 20, height: 20, borderRadius: "50%", background: "var(--surface-2)", border: "1px solid var(--line)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{i + 1}</div>
                <div style={{ fontSize: 13, color: "var(--muted)", paddingTop: 2 }}>{step}</div>
              </div>
            ))}
          </div>
        </Card>
        <button onClick={onLogout} style={{ marginTop: 20, background: "transparent", border: 0, color: "var(--muted)", fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}>
          Sign out
        </button>
      </div>
    </div>
  );
}

// ─── Shared helpers ────────────────────────────────────────────────────────
function linkBtnStyle() {
  return { background: "transparent", border: 0, padding: 0, color: "var(--accent)", cursor: "pointer", fontFamily: "inherit", fontSize: 12, fontWeight: 500 };
}
function qtyBtn() {
  return { width: 36, height: 36, borderRadius: 8, border: "1px solid var(--line)", background: "var(--surface)", color: "var(--fg)", cursor: "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "center" };
}

function VendorTag({ vendor }) {
  const v = VENDORS[vendor];
  if (!v) return <span style={{ fontSize: 11, color: "var(--muted)" }}>{vendor}</span>;
  return (
    <span style={{ fontSize: 11, fontWeight: 600, padding: "2px 7px", borderRadius: 999, background: v.color + "18", color: v.color, border: "1px solid " + v.color + "40" }}>
      {vendor}
    </span>
  );
}

function NoDataBadge({ lang, connected }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "32px 20px", gap: 8, textAlign: "center" }}>
      <div style={{ fontSize: 13, fontWeight: 500, color: "var(--muted)" }}>
        {connected ? tr(lang, "no_data_yet") : tr(lang, "waiting_info")}
      </div>
      <div style={{ fontSize: 12, color: "var(--muted)", maxWidth: 260, lineHeight: 1.5 }}>
        {tr(lang, "no_data_sub")}
      </div>
    </div>
  );
}

// ─── SITE MAP ──────────────────────────────────────────────────────────────
export function SiteMap({ lang, navigate }) {
  const node = (label, sub, onClick) => (
    <button key={label} onClick={onClick} style={{ textAlign: "left", background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 10, padding: "12px 14px", cursor: onClick ? "pointer" : "default", fontFamily: "inherit", color: "var(--fg)", display: "flex", flexDirection: "column", gap: 3, minHeight: 56 }}>
      <div style={{ fontSize: 13, fontWeight: 500 }}>{label}</div>
      {sub ? <div style={{ fontSize: 11.5, color: "var(--muted)" }}>{sub}</div> : null}
    </button>
  );
  const colHead = (text) => <div style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: 0.08, textTransform: "uppercase", color: "var(--muted)", marginBottom: 8 }}>{text}</div>;

  return (
    <div style={{ padding: "32px 40px 80px", maxWidth: 1280, margin: "0 auto" }}>
      <PageHeader title={tr(lang, "sitemap_title")} sub={tr(lang, "sitemap_sub")} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 24, alignItems: "start" }}>
        <div>{colHead(tr(lang, "auth"))}<div style={{ display: "flex", flexDirection: "column", gap: 8 }}>{node(tr(lang, "login"), "/")}</div></div>
        <div>
          {colHead(tr(lang, "owner_surface"))}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {node(tr(lang, "dashboard"), "/owner", () => navigate("owner", "dashboard"))}
            {node(tr(lang, "stock_requests"), "/owner/requests", () => navigate("owner", "requests"))}
          </div>
        </div>
        <div>
          {colHead(tr(lang, "worker_surface"))}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {node(tr(lang, "home"), "/worker", () => navigate("worker", "home"))}
            {node(tr(lang, "request_stock"), "/worker/request", () => navigate("worker", "request"))}
            {node(tr(lang, "my_requests"), "/worker/requests", () => navigate("worker", "myrequests"))}
          </div>
        </div>
      </div>

      <div style={{ marginTop: 40 }}>
        <Card>
          <SectionTitle>Locations</SectionTitle>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {RESTAURANTS.map((r) => (
              <div key={r.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 13 }}>
                <div>
                  <span style={{ fontWeight: 500 }}>{r.name}</span>
                  <span style={{ color: "var(--muted)", marginLeft: 8, fontSize: 12 }}>{r.address}</span>
                </div>
                <StatusPill kind={r.toastConnected ? "ok" : "neutral"}>
                  {r.toastConnected ? tr(lang, "api_connected") : tr(lang, "waiting_info")}
                </StatusPill>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

const PERIODS = [
  { key: "today",      label: "Today" },
  { key: "yesterday",  label: "Yesterday" },
  { key: "last_month", label: "Last month" },
  { key: "this_year",  label: "This year" },
  { key: "past_year",  label: "Past year" },
];

function getYesterdayStr() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10); // YYYY-MM-DD
}


function fmt$(n) {
  if (n == null) return "—";
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtAge(ts) {
  if (!ts) return null;
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1)  return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs} hour${hrs > 1 ? "s" : ""} ago`;
}

// Returns true when period's data is permanently final — never re-fetch from API.
// - yesterday / any past YYYY-MM-DD: day is closed, 2 AM nightly locked it in
// - last_month / past_year: named aliases for completed past periods
// - past month (YYYY-MM < current month): all days complete, aggregate is final
// - past year (YYYY < current year): all months complete
function _isCompletedPastDay(period) {
  if (period === "yesterday" || period === "last_month" || period === "past_year") return true;
  if (/^\d{4}-\d{2}-\d{2}$/.test(period)) {
    return period < getYesterdayStr();
  }
  if (/^\d{4}-\d{2}$/.test(period)) {
    const now = new Date();
    const cur = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    return period < cur;
  }
  if (/^\d{4}$/.test(period)) {
    return parseInt(period) < new Date().getFullYear();
  }
  return false;
}

// Module-level caches — survive component remounts (nav tab switching)
const _periodCache     = {};
const _dishCache       = {};
const _chartCache      = {};
const _insightCache    = {};
let   _smartCache      = null; // { data, fetchedAt }
// TESTING FOR NOW — cache for orders-deep keyed by period ("today" | "YYYY-MM"); delete if told to remove
const _ordersDeepCache = {}; // { [period]: { data, fetchedAt } }
// Pending-fetch sets — prevent duplicate in-flight requests for the same key across components
const _dishPending    = new Set();
const _chartPending   = new Set();
const _insightPending = new Set();

// ── Persistent day-level cache (localStorage) ────────────────────────────────
// Only past YYYY-MM-DD dates are persisted — they are static once the day ends.
// Today's data is never written here (it's live and changes throughout the day).
const _LS_DISH    = "mise_dish_";    // key: mise_dish_2026-05-01
const _LS_INSIGHT = "mise_insight_"; // key: mise_insight_2026-05-01

function _isStaticDateStr(dateStr) {
  // Returns true for any YYYY-MM-DD that is strictly before today (i.e., the day has ended)
  return /^\d{4}-\d{2}-\d{2}$/.test(dateStr) && dateStr < new Date().toISOString().slice(0, 10);
}

function _lsSaveDish(dateStr, data) {
  if (!_isStaticDateStr(dateStr)) return;
  try { localStorage.setItem(_LS_DISH + dateStr, JSON.stringify({ data, fetchedAt: Date.now() })); } catch {}
}

function _lsSaveInsight(dateStr, data) {
  if (!_isStaticDateStr(dateStr)) return;
  try { localStorage.setItem(_LS_INSIGHT + dateStr, JSON.stringify({ data, fetchedAt: Date.now() })); } catch {}
}

// On module load: hydrate in-memory caches from localStorage for all persisted past days.
// This runs once at import time — by the time any component renders, static days are already in cache.
(function _hydrateDayCaches() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (key.startsWith(_LS_DISH)) {
        const dateStr = key.slice(_LS_DISH.length);
        if (_isStaticDateStr(dateStr)) {
          const entry = JSON.parse(localStorage.getItem(key));
          if (entry) _dishCache[dateStr] = entry;
        }
      } else if (key.startsWith(_LS_INSIGHT)) {
        const dateStr = key.slice(_LS_INSIGHT.length);
        if (_isStaticDateStr(dateStr)) {
          const entry = JSON.parse(localStorage.getItem(key));
          if (entry) _insightCache[dateStr] = entry;
        }
      }
    }
  } catch {}
})();

// Tax from breakdown: total - dish_sales(pre-tax) - tips.
// Returns null (hide) when dish+tips > total — indicates marketplace tip double-counting or
// Toast tax-inclusive pricing. Don't show misleading $0 or negative value.
function _computeTax(total, dishRev, tips) {
  if (dishRev == null || tips == null || total == null) return null;
  const val = total - dishRev - tips;
  return val >= 0.01 ? val : null; // hide when near-zero or negative
}

// Shared cache-key helper — "yesterday" → "yesterday-YYYY-MM-DD" (survives midnight), others pass through
function _cacheKey(period) {
  return period === "yesterday" ? `yesterday-${getYesterdayStr()}` : period;
}

// ─── REFRESH BUTTON + TIMESTAMP ──────────────────────────────────────────
function RefreshBtn({ loading, fetchedAt, onClick }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick(n => n + 1), 30000);
    return () => clearInterval(id);
  }, []);

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      {fetchedAt && (
        <span style={{ fontSize: 11, color: "var(--muted)" }}>
          {loading ? "Updating…" : fmtAge(fetchedAt)}
        </span>
      )}
      <button
        onClick={onClick}
        disabled={loading}
        title="Refresh"
        style={{
          height: 28, width: 28, borderRadius: 7, border: "1px solid var(--line)",
          background: "var(--surface)", color: loading ? "var(--muted)" : "var(--fg)",
          cursor: loading ? "default" : "pointer", display: "flex", alignItems: "center",
          justifyContent: "center", flexShrink: 0,
        }}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
          style={{ animation: loading ? "spin 1s linear infinite" : "none" }}>
          <polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>
        </svg>
      </button>
    </div>
  );
}

// ─── DONUT CHART ─────────────────────────────────────────────────────────────
const DONUT_COLORS = ["#18181b","#52525b","#a1a1aa","#d4d4d8","#e4e4e7"];

function DonutChart({ dishes, size = 80 }) {
  const [hovered, setHovered] = useState(null);
  if (!dishes || dishes.length === 0) return null;

  const total = dishes.reduce((s, d) => s + d.revenue, 0);
  if (total === 0) return null;

  // Top 4 dishes + "Others" bucket
  const top = dishes.slice(0, 4);
  const othersRev = dishes.slice(4).reduce((s, d) => s + d.revenue, 0);
  const slices = othersRev > 0 ? [...top, { name: "Others", revenue: othersRev }] : top;

  const cx = size / 2, cy = size / 2;
  const R = size * 0.42, r = size * 0.24; // outer / inner radius
  const gap = 0.03; // radians between slices

  let angle = -Math.PI / 2; // start at 12 o'clock
  const paths = slices.map((s, i) => {
    const sweep = (s.revenue / total) * (2 * Math.PI) - gap;
    const a1 = angle + gap / 2;
    const a2 = a1 + sweep;
    const x1 = cx + R * Math.cos(a1), y1 = cy + R * Math.sin(a1);
    const x2 = cx + R * Math.cos(a2), y2 = cy + R * Math.sin(a2);
    const ix1 = cx + r * Math.cos(a2), iy1 = cy + r * Math.sin(a2);
    const ix2 = cx + r * Math.cos(a1), iy2 = cy + r * Math.sin(a1);
    const large = sweep > Math.PI ? 1 : 0;
    const d = `M${x1},${y1} A${R},${R} 0 ${large},1 ${x2},${y2} L${ix1},${iy1} A${r},${r} 0 ${large},0 ${ix2},${iy2} Z`;
    const result = { d, color: DONUT_COLORS[i % DONUT_COLORS.length], slice: s, pct: Math.round((s.revenue / total) * 100) };
    angle += sweep + gap;
    return result;
  });

  const hov = hovered != null ? paths[hovered] : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, flexShrink: 0 }}>
      <svg width={size} height={size}>
        {paths.map((p, i) => (
          <path
            key={i} d={p.d} fill={p.color}
            opacity={hovered == null || hovered === i ? 1 : 0.3}
            style={{ cursor: "default", transition: "opacity 0.15s" }}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
          />
        ))}
      </svg>
      {/* tooltip below the donut */}
      <div style={{ height: 32, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        {hov ? (
          <>
            <span style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.2 }}>{hov.pct}%</span>
            <span style={{ fontSize: 10, color: "var(--muted)", lineHeight: 1.2, maxWidth: size, textAlign: "center", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {hov.slice.name}
            </span>
          </>
        ) : null}
      </div>
    </div>
  );
}

// ─── REVENUE BAR CHART ───────────────────────────────────────────────────────
// mode="daily"   → every day label, month header at top (for last_month)
// mode="monthly" → 12 monthly bars Jan-Dec, month names on x-axis (for year views)
function RevenueBarChart({ days, mode = "daily", year, height = 100 }) {
  const [hover, setHover] = useState(null); // { item, clientX, clientY }

  if (!days || days.length === 0) return null;

  // For monthly mode, aggregate days into 12 monthly buckets
  const bars = mode === "monthly" ? (() => {
    const yr = year || (days[0]?.date.slice(0, 4));
    const months = Array.from({ length: 12 }, (_, i) => {
      const m = String(i + 1).padStart(2, "0");
      const key = `${yr}-${m}`;
      const mDays = days.filter(d => d.date.startsWith(key));
      const label = new Date(`${key}-15T12:00:00`).toLocaleString("en-US", { month: "short" });
      return {
        key,
        label,
        revenue: mDays.reduce((s, d) => s + d.revenue, 0),
        order_count: mDays.reduce((s, d) => s + d.order_count, 0),
        day_count: mDays.length,
        isEmpty: mDays.length === 0,
      };
    });
    return months;
  })() : days.map(d => ({ ...d, key: d.date, label: String(parseInt(d.date.slice(8))) }));

  const values = bars.map(b => b.revenue);
  const max = Math.max(...values, 1);
  const gap = mode === "monthly" ? 6 : 2;
  const barW = mode === "monthly" ? 28 : Math.max(3, Math.min(20, Math.floor(560 / bars.length) - gap));
  const totalW = bars.length * (barW + gap);
  const topH = mode === "daily" ? 14 : 0;  // month header only for daily
  const botH = 18;

  // Month boundary labels for daily mode
  const monthLabels = [];
  if (mode === "daily") {
    let lastMonth = null;
    days.forEach((d, i) => {
      const ym = d.date.slice(0, 7);
      if (ym !== lastMonth) {
        const label = new Date(d.date + "T12:00:00").toLocaleString("en-US", { month: "short", year: "numeric" });
        monthLabels.push({ x: i * (barW + gap), label });
        lastMonth = ym;
      }
    });
  }

  const showTooltip = (e, item) => {
    setHover({ item, clientX: e.clientX, clientY: e.clientY });
  };

  return (
    <div style={{ position: "relative" }}>
      <svg
        width="100%"
        viewBox={`0 0 ${totalW} ${topH + height + botH}`}
        style={{ display: "block", overflow: "visible" }}
        onMouseLeave={() => setHover(null)}
      >
        {/* Month header (daily mode only) */}
        {monthLabels.map(({ x, label }) => (
          <text key={label + x} x={x} y={10} fontSize={9} fontWeight="600" fill="var(--muted)"
            style={{ fontFamily: "var(--font-mono)", letterSpacing: "0.04em" }}>
            {label}
          </text>
        ))}

        {bars.map((b, i) => {
          const h = b.isEmpty ? 0 : Math.max(2, Math.round((b.revenue / max) * height));
          const x = i * (barW + gap);
          const y = topH + height - h;
          const isHovered = hover?.item?.key === b.key;
          return (
            <g key={b.key}
              onMouseEnter={e => showTooltip(e, b)}
              onMouseMove={e => showTooltip(e, b)}
              style={{ cursor: "default" }}
            >
              {/* Invisible tall hit area for easy hovering */}
              <rect x={x} y={topH} width={barW} height={height} fill="transparent" />
              {/* Actual bar */}
              {!b.isEmpty && (
                <rect x={x} y={y} width={barW} height={h} rx={1}
                  fill="var(--fg)" opacity={isHovered ? 1 : 0.75} />
              )}
              {b.isEmpty && (
                <rect x={x} y={topH + height - 2} width={barW} height={2} rx={1} fill="var(--line)" />
              )}
              {/* X-axis label — every bar */}
              <text x={x + barW / 2} y={topH + height + 13} textAnchor="middle"
                fontSize={mode === "monthly" ? 9 : 8} fill={isHovered ? "var(--fg)" : "var(--muted)"}
                fontWeight={isHovered ? "600" : "400"}
                style={{ fontFamily: "var(--font-mono)" }}>
                {b.label}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Hover tooltip */}
      {hover && (() => {
        const b = hover.item;
        const avg = b.order_count > 0 ? b.revenue / b.order_count : 0;
        const flipLeft = hover.clientX + 160 > window.innerWidth;
        return (
          <div style={{
            position: "fixed",
            left: flipLeft ? hover.clientX - 152 : hover.clientX + 12,
            top: hover.clientY - 72,
            background: "var(--surface)", border: "1px solid var(--line)",
            borderRadius: 9, padding: "10px 14px", fontSize: 12,
            zIndex: 200, pointerEvents: "none",
            boxShadow: "0 4px 20px rgba(0,0,0,0.14)", minWidth: 140,
          }}>
            <div style={{ fontWeight: 600, marginBottom: 6, color: "var(--muted)", fontSize: 11 }}>
              {mode === "monthly"
                ? new Date(`${b.key}-15T12:00:00`).toLocaleString("en-US", { month: "long", year: "numeric" })
                : b.date}
            </div>
            <div style={{ fontFamily: "var(--font-mono)", fontSize: 17, fontWeight: 700, marginBottom: 4 }}>
              {b.isEmpty ? "No data" : fmt$(b.revenue)}
            </div>
            {!b.isEmpty && <>
              <div style={{ color: "var(--muted)", marginBottom: 2 }}>{b.order_count} orders</div>
              {avg > 0 && <div style={{ color: "var(--muted)" }}>avg {fmt$(avg)}/order</div>}
              {mode === "monthly" && b.day_count > 0 && (
                <div style={{ color: "var(--muted)", marginTop: 2 }}>avg {fmt$(b.revenue / b.day_count)}/day</div>
              )}
            </>}
          </div>
        );
      })()}
    </div>
  );
}

// ─── WIDGET SYSTEM ────────────────────────────────────────────────────────────
const WIDGET_DEFS = [
  { id: "summary",      label: "Summary Strip" },
  { id: "revenue",      label: "Revenue & Chart" },
  { id: "restaurants",  label: "Restaurant Cards" },
  { id: "transactions", label: "Recent Transactions" },
  { id: "cross",        label: "Cross-location Requests" },
];

function useWidgets() {
  const [order, setOrder] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("dash_order")) || [];
      const allIds = WIDGET_DEFS.map(w => w.id);
      // Keep saved order, append any new widgets not yet in localStorage
      const merged = [...saved.filter(id => allIds.includes(id)), ...allIds.filter(id => !saved.includes(id))];
      return merged.length ? merged : allIds;
    } catch { return WIDGET_DEFS.map(w => w.id); }
  });
  const [hidden, setHidden] = useState(() => {
    try { return JSON.parse(localStorage.getItem("dash_hidden")) || []; }
    catch { return []; }
  });
  const saveOrder = (o) => { setOrder(o); localStorage.setItem("dash_order", JSON.stringify(o)); };
  const toggle = (id) => {
    const next = hidden.includes(id) ? hidden.filter(x => x !== id) : [...hidden, id];
    setHidden(next); localStorage.setItem("dash_hidden", JSON.stringify(next));
  };
  return { order, hidden, saveOrder, toggle };
}

// ─── OWNER DASHBOARD — 3 restaurant cards ─────────────────────────────────
export function OwnerDashboard({ lang, navigate, requests, period, setPeriod }) {
  const pending = requests.filter((r) => r.status === "pending").length;

  const [periodLoading, setPeriodLoading] = useState(false);
  const [, rerender] = useState(0);
  const [selectedDay, setSelectedDay] = useState(null); // "YYYY-MM-DD" or null

  const [txns, setTxns] = useState(null);
  const [txnsLoading, setTxnsLoading] = useState(true);
  // Widget state
  const [editMode, setEditMode] = useState(false);
  const { order: widgetOrder, hidden: widgetHidden, saveOrder, toggle: toggleWidget } = useWidgets();
  const [dragOver, setDragOver] = useState(null);
  const dragSrc = useRef(null);

  const onDragStart = (e, id) => { dragSrc.current = id; e.dataTransfer.effectAllowed = "move"; };
  const onDragOver  = (e, id) => { e.preventDefault(); setDragOver(id); };
  const onDrop      = (e, targetId) => {
    e.preventDefault();
    const src = dragSrc.current;
    if (!src || src === targetId) { setDragOver(null); return; }
    const next = [...widgetOrder];
    const fi = next.indexOf(src), ti = next.indexOf(targetId);
    next.splice(fi, 1); next.splice(ti, 0, src);
    saveOrder(next);
    setDragOver(null); dragSrc.current = null;
  };
  const onDragEnd   = () => { setDragOver(null); dragSrc.current = null; };

  const fetchPeriod = useCallback((p, force = false) => {
    const cacheKey = p === "yesterday" ? `yesterday-${getYesterdayStr()}` : p;
    // Past completed days are final — cached data is the source of truth, never re-fetch
    if (force && _isCompletedPastDay(p) && _periodCache[cacheKey]) return;
    if (!force && _periodCache[cacheKey]) return;
    setPeriodLoading(true);
    const now = new Date();
    const thisYear = now.getFullYear();
    const yStr = getYesterdayStr();
    let fetcher;
    if (p === "today") {
      fetcher = () => api.revenue.today("orange").then(d => ({ days: [d], total: d.revenue, day_count: 1, fetched_up_to: d.fetched_up_to, order_count: d.order_count }));
    } else if (p === "yesterday") {
      fetcher = () => api.revenue.range("orange", yStr, yStr).then(d => ({ ...d, _isYesterday: true }));
    } else if (/^\d{4}-\d{2}$/.test(p)) {
      const [yr, mo] = p.split("-").map(Number);
      const lastDay = new Date(yr, mo, 0).getDate();
      fetcher = () => api.revenue.range("orange", `${p}-01`, `${p}-${String(lastDay).padStart(2, "0")}`);
    } else if (/^\d{4}$/.test(p)) {
      const yr = parseInt(p);
      fetcher = yr === thisYear
        ? () => api.revenue.thisYear("orange").then(d => ({ ...d, _year: yr }))
        : () => api.revenue.range("orange", `${yr}-01-01`, `${yr}-12-31`).then(d => ({ ...d, _year: yr }));
    } else {
      fetcher = () => api.revenue.lastMonth("orange");
    }
    fetcher()
      .then(d  => { _periodCache[cacheKey] = { data: d, fetchedAt: Date.now() }; })
      .catch(() => { _periodCache[cacheKey] = { data: null, fetchedAt: Date.now() }; })
      .finally(() => { setPeriodLoading(false); rerender(n => n + 1); });
  }, []);

  useEffect(() => {
    api.transactions("orange", 5)
      .then(d => setTxns(d))
      .catch(() => setTxns(null))
      .finally(() => setTxnsLoading(false));
  }, []);

  // Handles initial fetch (period="today" on mount) and every period change
  useEffect(() => { fetchPeriod(period); setSelectedDay(null); }, [period]);

  // Fetch dishes+insights for a single past day (used by clickable day rows in month/year view).
  // Today is live data — never cache permanently under its date string (use _dishCache["today"] instead).
  // All other past dates are static once the day ends — fetch once, cache forever.
  const fetchDayDetail = useCallback((dateStr) => {
    const todayStr = new Date().toISOString().slice(0, 10);
    if (dateStr === todayStr) return; // today's data comes from the live "today" cache — skip
    if (_dishCache[dateStr] && _insightCache[dateStr]) return; // static: already cached
    if (!_dishCache[dateStr] && !_dishPending.has(dateStr)) {
      _dishPending.add(dateStr);
      api.analytics.topDishes("orange", { date: dateStr })
        .then(d => {
          const entry = { data: d, fetchedAt: Date.now() };
          _dishCache[dateStr] = entry;
          _lsSaveDish(dateStr, d);
          rerender(n => n + 1);
        })
        .catch(() => { _dishCache[dateStr] = { data: null, fetchedAt: Date.now() }; })
        .finally(() => _dishPending.delete(dateStr));
    }
    if (!_insightCache[dateStr] && !_insightPending.has(dateStr)) {
      _insightPending.add(dateStr);
      api.analytics.orderInsights("orange", { date: dateStr })
        .then(d => {
          const entry = { data: d, fetchedAt: Date.now() };
          _insightCache[dateStr] = entry;
          _lsSaveInsight(dateStr, d);
          rerender(n => n + 1);
        })
        .catch(() => { _insightCache[dateStr] = { data: null, fetchedAt: Date.now() }; })
        .finally(() => _insightPending.delete(dateStr));
    }
  }, []);

  // Fetch dishes + insights for breakdown strip (today, yesterday, month, year)
  useEffect(() => {
    const isYest = period === "yesterday";
    const yStr = getYesterdayStr();
    let dishKey, apiOpts;
    if (period === "today") {
      dishKey = "today"; apiOpts = { period: "today" };
    } else if (isYest) {
      dishKey = `yesterday-${yStr}`; apiOpts = { period: "yesterday" };
    } else if (/^\d{4}-\d{2}$/.test(period)) {
      dishKey = period; apiOpts = { month: period };
    } else if (/^\d{4}$/.test(period)) {
      dishKey = period; apiOpts = { year: period };
    } else {
      return;
    }
    if (!_dishCache[dishKey] && !_dishPending.has(dishKey)) {
      _dishPending.add(dishKey);
      api.analytics.topDishes("orange", apiOpts)
        .then(d => { _dishCache[dishKey] = { data: d, fetchedAt: Date.now() }; rerender(n => n + 1); })
        .catch(() => {})
        .finally(() => _dishPending.delete(dishKey));
    }
    if (!_insightCache[dishKey] && !_insightPending.has(dishKey)) {
      _insightPending.add(dishKey);
      api.analytics.orderInsights("orange", apiOpts)
        .then(d => { _insightCache[dishKey] = { data: d, fetchedAt: Date.now() }; rerender(n => n + 1); })
        .catch(() => {})
        .finally(() => _insightPending.delete(dishKey));
    }
  }, [period]);

  // When a month's revenue data loads, prefetch dish+insight for every day that has revenue
  // and isn't already cached. Past days are static — fetched once, never again.
  // Today uses the "today" cache key (live). Runs silently in background — no loading state.
  const periodCacheKey  = period === "yesterday" ? `yesterday-${getYesterdayStr()}` : period;
  const periodEntry     = _periodCache[periodCacheKey];
  const periodData      = periodEntry?.data;

  // REMOVED: per-day prefetch burst (was firing 50 calls on month switch)
  // Month-level top-dishes aggregate already has all data needed for cost calculation.
  // Per-day detail is loaded lazily via fetchDayDetail() only when owner clicks a specific day.

  const periodFetchedAt = periodEntry?.fetchedAt;

  const crossTotals = {};
  requests.filter((r) => r.status === "pending").forEach((r) => {
    if (!crossTotals[r.item]) crossTotals[r.item] = { qty: 0, locations: [], vendor: ivendor(r.item) };
    crossTotals[r.item].qty += r.qty;
    if (!crossTotals[r.item].locations.includes(r.rest)) crossTotals[r.item].locations.push(r.rest);
  });

  // ── Ingredient cost — period-aware ──────────────────────────────────────
  const _recipes  = loadRecipes();
  const _ingCosts = loadIngCosts();
  const _directCosts = loadDirectCosts();
  // Use top_dishes from the current period's dish cache (month/year/today/yesterday)
  const _periodDishes = _dishCache[periodCacheKey]?.data?.top_dishes || [];
  const _periodDishesLoaded = _dishCache[periodCacheKey] != null;
  const _costRows  = computeUsage(_periodDishes, _recipes, _ingCosts);
  // Also include direct-cost dishes when computing total (direct cost × qty sold)
  const _directCostTotal = _periodDishes.reduce((s, d) => {
    const dc = _directCosts[d.name];
    return dc != null && !(_recipes[d.name]?.length > 0) ? s + dc * d.qty : s;
  }, 0);
  const _periodCost = _costRows.reduce((s, r) => s + (r.cost ?? 0), 0) + _directCostTotal;
  const _hasCost = Object.values(_recipes).some(ings => ings.some(ing => _ingCosts[`${ing.name}__${ing.unit}`] != null))
    || Object.keys(_directCosts).length > 0;
  const _hasAnyIngredients = Object.keys(_ingCosts).length > 0 || Object.keys(_directCosts).length > 0;
  // Today-specific: dishes with no recipe (only shown when period=today)
  const _todayDishes = _dishCache["today"]?.data?.top_dishes || [];
  const _todayDishesLoaded = _dishCache["today"] != null;
  const _missingRecipes = _hasAnyIngredients && _todayDishesLoaded && period === "today"
    ? _todayDishes.filter(d => !(_recipes[d.name]?.length > 0) && _directCosts[d.name] == null).map(d => d.name)
    : [];

  const widgetContent = (id) => {
    if (id === "summary") return (
      (() => {
        const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
        const periodLabel = period === "today" ? "Today" : period === "yesterday" ? "Yesterday"
          : /^\d{4}-\d{2}$/.test(period) ? (() => { const [yr, mo] = period.split("-").map(Number); return `${MONTH_NAMES[mo-1]} ${yr}`; })()
          : /^\d{4}$/.test(period) ? period : period;

        const revValue  = periodData?.total ?? periodData?.days?.reduce((s, d) => s + d.revenue, 0) ?? null;
        const ordCount  = periodData?.order_count ?? periodData?.days?.reduce((s, d) => s + (d.order_count || 0), 0) ?? null;
        const margin    = revValue && _periodCost > 0 ? ((revValue - _periodCost) / revValue * 100) : null;

        return (
          <div style={{ marginBottom: 32 }}>
            {/* Top row: big revenue + cost side by side */}
            <div style={{ display: "grid", gridTemplateColumns: _hasCost ? "1fr 1fr" : "1fr", gap: 16, marginBottom: 16 }}>
              {/* Revenue card */}
              <Card>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--muted)" }}>
                    Revenue — {periodLabel}
                  </div>
                  {periodLoading && <span style={{ fontSize: 11, color: "var(--muted)" }}>loading…</span>}
                </div>
                <div style={{ fontFamily: "var(--font-mono)", fontSize: 36, fontWeight: 700, marginBottom: 6 }}>
                  {revValue != null ? fmt$(revValue) : "—"}
                </div>
                <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                  {ordCount != null && <span style={{ fontSize: 12, color: "var(--muted)" }}>{ordCount.toLocaleString()} orders</span>}
                  {ordCount > 0 && revValue > 0 && <span style={{ fontSize: 12, color: "var(--muted)" }}>avg {fmt$(revValue / ordCount)} / order</span>}
                </div>
              </Card>

              {/* Cost + margin card */}
              {_hasCost && (
                <Card>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--muted)" }}>
                      Est. Ingredient Cost — {periodLabel}
                    </div>
                    {!_periodDishesLoaded && <span style={{ fontSize: 11, color: "var(--muted)" }}>loading…</span>}
                  </div>
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: 36, fontWeight: 700, marginBottom: 6, color: "#dc2626" }}>
                    {_periodDishesLoaded ? fmt$(_periodCost) : "—"}
                  </div>
                  <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
                    <span style={{ fontSize: 12, color: "var(--muted)" }}>{_costRows.length} ingredients</span>
                    {margin != null && (
                      <span style={{ fontSize: 12, fontWeight: 600, color: margin >= 60 ? "#16a34a" : margin >= 40 ? "var(--fg)" : "#dc2626" }}>
                        {margin.toFixed(1)}% margin
                      </span>
                    )}
                  </div>
                </Card>
              )}
            </div>

            {/* Bottom row: pending requests + missing recipes */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <Card style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: pending > 0 ? "#fffbeb" : "var(--surface-2)", border: `1px solid ${pending > 0 ? "#fde68a" : "var(--line)"}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <span style={{ fontFamily: "var(--font-mono)", fontSize: 16, fontWeight: 700, color: pending > 0 ? "#b45309" : "var(--muted)" }}>{pending}</span>
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>Pending requests</div>
                  {pending > 0
                    ? <button onClick={() => navigate("owner", "requests")} style={{ fontSize: 12, color: "#b45309", background: "transparent", border: 0, cursor: "pointer", fontFamily: "inherit", padding: 0, fontWeight: 600 }}>Review now →</button>
                    : <div style={{ fontSize: 12, color: "var(--muted)" }}>All clear</div>}
                </div>
              </Card>

              <Card style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: _missingRecipes.length > 0 ? "#fef2f2" : "var(--surface-2)", border: `1px solid ${_missingRecipes.length > 0 ? "#fecaca" : "var(--line)"}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <span style={{ fontFamily: "var(--font-mono)", fontSize: 16, fontWeight: 700, color: _missingRecipes.length > 0 ? "#dc2626" : "var(--muted)" }}>{_missingRecipes.length}</span>
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>Dishes without recipe</div>
                  {_missingRecipes.length > 0
                    ? <button onClick={() => navigate("owner", "menu")} style={{ fontSize: 12, color: "#dc2626", background: "transparent", border: 0, cursor: "pointer", fontFamily: "inherit", padding: 0, fontWeight: 600 }}>Set up in Menu →</button>
                    : <div style={{ fontSize: 12, color: "var(--muted)" }}>{_hasAnyIngredients ? "All dishes tracked" : "Add recipes in Menu"}</div>}
                </div>
              </Card>
            </div>
          </div>
        );
      })()
    );

    if (id === "revenue") return (
      <div style={{ marginBottom: 32 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <SectionTitle>Revenue — Orange</SectionTitle>
          <RefreshBtn loading={periodLoading} fetchedAt={periodFetchedAt} onClick={() => fetchPeriod(period, true)} />
        </div>
        <Card>
          {(periodLoading || !_periodCache[periodCacheKey]) && !periodData ? (
            <div style={{ padding: "32px 0", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>Loading…</div>
          ) : !periodData ? (
            <div style={{ padding: "24px 0", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>Failed to load</div>
          ) : (period === "today" || period === "yesterday") ? (() => {
            const isYesterday = period === "yesterday";
            const d = periodData.days?.[0] ?? periodData;
            const rev = d.revenue ?? periodData.total ?? 0;
            const orders = d.order_count ?? periodData.order_count ?? 0;
            const avg = orders > 0 ? rev / orders : 0;
            const hour = d.fetched_up_to ?? periodData.fetched_up_to;
            const [hStr, mStr] = (hour || "0:00").split(":");
            const hoursElapsed = parseInt(hStr) + parseInt(mStr || 0) / 60 || 1;
            const pace = rev / hoursElapsed;
            const projected = pace * 14;
            return (
              <div>
                <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginBottom: 20, paddingBottom: 20, borderBottom: "1px solid var(--line)" }}>
                  <span style={{ fontFamily: "var(--font-mono)", fontSize: 32, fontWeight: 600 }}>{fmt$(rev)}</span>
                  <span style={{ fontSize: 12, color: "var(--muted)" }}>
                    {orders} orders{isYesterday ? ` · ${getYesterdayStr()}` : hour ? ` · as of ${hour}` : ""}
                    {isYesterday && <span style={{ marginLeft: 8, padding: "2px 6px", borderRadius: 4, background: "var(--line)", fontSize: 11 }}>Final</span>}
                  </span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
                  <div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Avg ticket</div>
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: 20, fontWeight: 600 }}>{fmt$(avg)}</div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>per order</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>{isYesterday ? "Avg / hour" : "Hourly pace"}</div>
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: 20, fontWeight: 600 }}>{fmt$(isYesterday ? rev / 14 : pace)}</div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>{isYesterday ? "over 14h business day" : "per hour so far"}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>{isYesterday ? "Final" : "Projected"}</div>
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: 20, fontWeight: 600 }}>{fmt$(isYesterday ? rev : projected)}</div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>{isYesterday ? "day complete" : "est. end of day"}</div>
                  </div>
                </div>
                {/* Revenue breakdown strip */}
                {(() => {
                  const dishKey = isYesterday ? `yesterday-${getYesterdayStr()}` : "today";
                  const insightKey = isYesterday ? `yesterday-${getYesterdayStr()}` : "today";
                  const dishData = _dishCache[dishKey]?.data;
                  const insightData = _insightCache[insightKey]?.data;
                  const dishRev = dishData?.top_dishes != null
                    ? dishData.top_dishes.reduce((s, d) => s + d.revenue, 0)
                    : null;
                  const tips = insightData?.tips?.total ?? null;
                  const tax = _computeTax(rev, dishRev, tips);
                  const dishesLoaded = dishData != null;
                  const costDishes = isYesterday
                    ? computeUsage(_dishCache[dishKey]?.data?.top_dishes || [], _recipes, _ingCosts)
                    : _costRows;
                  // cost is null only if not configured; 0 is valid (dishes not loaded yet)
                  const costValue = _hasCost && dishesLoaded
                    ? costDishes.reduce((s, r) => s + (r.cost ?? 0), 0)
                    : null;
                  const margin = costValue != null && costValue > 0 && rev > 0
                    ? ((rev - costValue) / rev) * 100 : null;
                  const missingForPeriod = _hasAnyIngredients && dishData?.top_dishes
                    ? dishData.top_dishes.filter(d => !(_recipes[d.name]?.length > 0)).map(d => d.name)
                    : [];
                  if (dishRev == null && tips == null && !_hasCost) return null;
                  return (
                    <div style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid var(--line)" }}>
                      <div style={{ display: "flex", gap: 20, flexWrap: "wrap", fontSize: 13, marginBottom: 12 }}>
                        {dishRev != null && (
                          <div>
                            <span style={{ color: "var(--muted)", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Dish sales </span>
                            <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{fmt$(dishRev)}</span>
                            <span style={{ color: "var(--muted)", fontSize: 11, marginLeft: 4 }}>pre-tax</span>
                          </div>
                        )}
                        {tips != null && (
                          <div>
                            <span style={{ color: "var(--muted)", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Tips </span>
                            <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{fmt$(tips)}</span>
                          </div>
                        )}
                        {tax != null ? (
                          <div>
                            <span style={{ color: "var(--muted)", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Tax </span>
                            <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{fmt$(tax)}</span>
                          </div>
                        ) : (dishRev != null && tips != null) ? (
                          <div style={{ color: "var(--muted)", fontSize: 11, alignSelf: "center" }} title="Tax can't be computed — marketplace orders (DoorDash/Uber Eats) may report tips outside totalAmount">Tax n/a ⓘ</div>
                        ) : null}
                      </div>
                      {_hasCost && (
                        <div style={{ display: "flex", gap: 20, flexWrap: "wrap", fontSize: 13, alignItems: "center" }}>
                          <div>
                            <span style={{ color: "var(--muted)", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Est. cost </span>
                            <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{costValue != null ? fmt$(costValue) : "—"}</span>
                          </div>
                          {margin != null && (
                            <div>
                              <span style={{ color: "var(--muted)", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Margin </span>
                              <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600, color: margin >= 60 ? "#16a34a" : margin >= 40 ? "var(--fg)" : "var(--accent)" }}>{margin.toFixed(1)}%</span>
                            </div>
                          )}
                          {missingForPeriod.length > 0 && (
                            <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "3px 10px", borderRadius: 6, background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.25)", fontSize: 11, color: "#dc2626" }}>
                              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#dc2626", display: "inline-block" }} />
                              {missingForPeriod.length} dish{missingForPeriod.length > 1 ? "es" : ""} missing recipe
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            );
          })() : (() => {
            const totalOrders = (periodData.days ?? []).reduce((s, d) => s + d.order_count, 0);
            const activeDays  = (periodData.days ?? []).filter(d => d.revenue > 0);
            const avgTicket   = totalOrders > 0 ? periodData.total / totalOrders : 0;
            const avgPerDay   = activeDays.length > 0 ? periodData.total / activeDays.length : 0;
            const dishData    = _dishCache[periodCacheKey]?.data;
            const insightData = _insightCache[periodCacheKey]?.data;
            const dishRev     = dishData?.top_dishes != null ? dishData.top_dishes.reduce((s, d) => s + d.revenue, 0) : null;
            const tips        = insightData?.tips?.total ?? null;
            const tax         = _computeTax(periodData.total, dishRev, tips);

            return (
              <div>
                {/* Overall period header */}
                <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginBottom: 16, paddingBottom: 16, borderBottom: "1px solid var(--line)" }}>
                  <span style={{ fontFamily: "var(--font-mono)", fontSize: 28, fontWeight: 600 }}>{fmt$(periodData.total)}</span>
                  <span style={{ fontSize: 12, color: "var(--muted)" }}>
                    {activeDays.length} trading days · {totalOrders} orders
                  </span>
                </div>

                {/* Stat grid — mirrors today/yesterday layout */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, marginBottom: 16 }}>
                  <div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Avg ticket</div>
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: 20, fontWeight: 600 }}>{fmt$(avgTicket)}</div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>per order</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Avg / trading day</div>
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: 20, fontWeight: 600 }}>{fmt$(avgPerDay)}</div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>{activeDays.length} days with sales</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Total</div>
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: 20, fontWeight: 600 }}>{fmt$(periodData.total)}</div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>period complete</div>
                  </div>
                </div>

                {/* Breakdown strip */}
                {(() => {
                  const periodCostRows = _hasCost && dishData?.top_dishes
                    ? computeUsage(dishData.top_dishes, _recipes, _ingCosts) : [];
                  const periodCostValue = _hasCost && dishData?.top_dishes != null
                    ? periodCostRows.reduce((s, r) => s + (r.cost ?? 0), 0) : null;
                  const periodMargin = periodCostValue != null && periodCostValue > 0 && periodData.total > 0
                    ? ((periodData.total - periodCostValue) / periodData.total) * 100 : null;
                  if (dishRev == null && tips == null && !_hasCost) return null;
                  return (
                    <div style={{ display: "flex", gap: 20, flexWrap: "wrap", fontSize: 13, marginBottom: 16, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
                      {dishRev != null && (
                        <div>
                          <span style={{ color: "var(--muted)", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Dish sales </span>
                          <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{fmt$(dishRev)}</span>
                          <span style={{ color: "var(--muted)", fontSize: 11, marginLeft: 4 }}>pre-tax</span>
                        </div>
                      )}
                      {tips != null && (
                        <div>
                          <span style={{ color: "var(--muted)", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Tips </span>
                          <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{fmt$(tips)}</span>
                        </div>
                      )}
                      {tax != null ? (
                        <div>
                          <span style={{ color: "var(--muted)", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Tax </span>
                          <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{fmt$(tax)}</span>
                        </div>
                      ) : (dishRev != null && tips != null) ? (
                        <div style={{ color: "var(--muted)", fontSize: 11, alignSelf: "center" }} title="Tax can't be computed — marketplace orders may report tips outside totalAmount">Tax n/a ⓘ</div>
                      ) : null}
                      {_hasCost && (
                        <div>
                          <span style={{ color: "var(--muted)", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Est. cost </span>
                          <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{periodCostValue != null ? fmt$(periodCostValue) : "—"}</span>
                          {periodMargin != null && (
                            <span style={{ marginLeft: 8, color: "var(--muted)", fontSize: 11 }}>
                              margin <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600, color: periodMargin >= 60 ? "#16a34a" : periodMargin >= 40 ? "var(--fg)" : "var(--accent)" }}>{periodMargin.toFixed(1)}%</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Day table — clickable. For current month: hide future days; today uses live cache. */}
                {periodData.days && (() => {
                  const todayStr = new Date().toISOString().slice(0, 10);
                  const isCurrentMonth = /^\d{4}-\d{2}$/.test(period) && period === todayStr.slice(0, 7);
                  const visibleDays = isCurrentMonth
                    ? [...periodData.days].filter(d => d.date <= todayStr)
                    : [...periodData.days];
                  return (
                    <div style={{ borderTop: "1px solid var(--line)" }}>
                      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                        <thead>
                          <tr style={{ color: "var(--muted)", fontSize: 11, textTransform: "uppercase", letterSpacing: 0.05 }}>
                            <th style={{ textAlign: "left", padding: "8px 8px 8px 0", fontWeight: 600 }}>Date</th>
                            <th style={{ textAlign: "right", padding: "8px", fontWeight: 600 }}>Revenue</th>
                            <th style={{ textAlign: "right", padding: "8px 0 8px 8px", fontWeight: 600 }}>Orders</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleDays.reverse().map(day => {
                            const isToday    = day.date === todayStr;
                            // Today: pull from live "today" cache; past days: use date-keyed cache
                            const selDish    = isToday ? _dishCache["today"]?.data : _dishCache[day.date]?.data;
                            const selInsight = isToday ? _insightCache["today"]?.data : _insightCache[day.date]?.data;
                            const isSelected = selectedDay === day.date;
                            const dayDishRev = selDish?.top_dishes != null ? selDish.top_dishes.reduce((s, d) => s + d.revenue, 0) : null;
                            const dayTips    = selInsight?.tips?.total ?? null;
                            const dayTax     = _computeTax(day.revenue, dayDishRev, dayTips);
                            const dayAvg     = day.order_count > 0 ? day.revenue / day.order_count : 0;
                            const dayCostRows = _hasCost && selDish?.top_dishes
                              ? computeUsage(selDish.top_dishes, _recipes, _ingCosts) : [];
                            const dayCostValue = _hasCost && selDish?.top_dishes != null
                              ? dayCostRows.reduce((s, r) => s + (r.cost ?? 0), 0) : null;
                            const dayMargin = dayCostValue != null && dayCostValue > 0 && day.revenue > 0
                              ? ((day.revenue - dayCostValue) / day.revenue) * 100 : null;
                            const isPending = !isToday && (_dishPending.has(day.date) && !_dishCache[day.date]);
                            return (
                              <React.Fragment key={day.date}>
                                <tr
                                  onClick={() => {
                                    const next = isSelected ? null : day.date;
                                    setSelectedDay(next);
                                    if (!next || !day.revenue) return;
                                    if (isToday) {
                                      // Today is live — fetch into "today" keys if not already loaded
                                      if (!_dishCache["today"] && !_dishPending.has("today")) {
                                        _dishPending.add("today");
                                        api.analytics.topDishes("orange", { period: "today" })
                                          .then(d => { _dishCache["today"] = { data: d, fetchedAt: Date.now() }; rerender(n => n + 1); })
                                          .catch(() => { _dishCache["today"] = { data: null, fetchedAt: Date.now() }; })
                                          .finally(() => _dishPending.delete("today"));
                                      }
                                      if (!_insightCache["today"] && !_insightPending.has("today")) {
                                        _insightPending.add("today");
                                        api.analytics.orderInsights("orange", { period: "today" })
                                          .then(d => { _insightCache["today"] = { data: d, fetchedAt: Date.now() }; rerender(n => n + 1); })
                                          .catch(() => { _insightCache["today"] = { data: null, fetchedAt: Date.now() }; })
                                          .finally(() => _insightPending.delete("today"));
                                      }
                                    } else {
                                      fetchDayDetail(next); // past days: fetch once, static cache
                                    }
                                  }}
                                  style={{ borderTop: "1px solid var(--line)", cursor: day.revenue > 0 ? "pointer" : "default", background: isSelected ? "var(--surface)" : "transparent" }}
                                >
                                  <td style={{ padding: "7px 8px 7px 0", color: isSelected ? "var(--fg)" : "var(--muted)", fontWeight: isSelected ? 600 : 400 }}>
                                    {day.date}
                                    {isToday && <span style={{ marginLeft: 6, fontSize: 10, padding: "1px 5px", borderRadius: 4, background: "var(--line)", color: "var(--muted)" }}>live</span>}
                                    {day.revenue > 0 && <span style={{ fontSize: 10, color: "var(--muted)", marginLeft: 4 }}>▾</span>}
                                  </td>
                                  <td style={{ padding: "7px 8px", fontFamily: "var(--font-mono)", textAlign: "right", fontWeight: isSelected ? 600 : 500 }}>{fmt$(day.revenue)}</td>
                                  <td style={{ padding: "7px 0 7px 8px", textAlign: "right", color: "var(--muted)" }}>{day.order_count}</td>
                                </tr>
                                {isSelected && day.revenue > 0 && (
                                  <tr style={{ background: "var(--surface)" }}>
                                    <td colSpan={3} style={{ padding: "12px 0 16px" }}>
                                      {isPending || (isToday && !_dishCache["today"] && _dishPending.has("today")) ? (
                                        <div style={{ fontSize: 12, color: "var(--muted)", padding: "4px 0" }}>Loading…</div>
                                      ) : (
                                        <div>
                                          <div style={{ display: "grid", gridTemplateColumns: _hasCost ? "repeat(4, 1fr)" : "repeat(3, 1fr)", gap: 12, marginBottom: 12 }}>
                                            <div>
                                              <div style={{ fontSize: 10, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600, marginBottom: 2 }}>Revenue</div>
                                              <div style={{ fontFamily: "var(--font-mono)", fontSize: 16, fontWeight: 600 }}>{fmt$(day.revenue)}</div>
                                              <div style={{ fontSize: 10, color: "var(--muted)" }}>{isToday ? "so far today" : "day complete"}</div>
                                            </div>
                                            <div>
                                              <div style={{ fontSize: 10, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600, marginBottom: 2 }}>Avg ticket</div>
                                              <div style={{ fontFamily: "var(--font-mono)", fontSize: 16, fontWeight: 600 }}>{fmt$(dayAvg)}</div>
                                              <div style={{ fontSize: 10, color: "var(--muted)" }}>per order</div>
                                            </div>
                                            <div>
                                              <div style={{ fontSize: 10, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600, marginBottom: 2 }}>Avg / hour</div>
                                              <div style={{ fontFamily: "var(--font-mono)", fontSize: 16, fontWeight: 600 }}>{fmt$(day.revenue / 14)}</div>
                                              <div style={{ fontSize: 10, color: "var(--muted)" }}>over 14h business day</div>
                                            </div>
                                            {_hasCost && (
                                              <div>
                                                <div style={{ fontSize: 10, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600, marginBottom: 2 }}>Est. cost</div>
                                                <div style={{ fontFamily: "var(--font-mono)", fontSize: 16, fontWeight: 600 }}>{dayCostValue != null ? fmt$(dayCostValue) : "—"}</div>
                                                {dayMargin != null && <div style={{ fontSize: 10, color: dayMargin >= 60 ? "#16a34a" : dayMargin >= 40 ? "var(--fg)" : "var(--accent)" }}>{dayMargin.toFixed(1)}% margin</div>}
                                              </div>
                                            )}
                                          </div>
                                          {(dayDishRev != null || dayTips != null) && (
                                            <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 12 }}>
                                              {dayDishRev != null && (
                                                <div>
                                                  <span style={{ color: "var(--muted)", fontSize: 10, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Dish sales </span>
                                                  <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{fmt$(dayDishRev)}</span>
                                                  <span style={{ color: "var(--muted)", fontSize: 10, marginLeft: 3 }}>pre-tax</span>
                                                </div>
                                              )}
                                              {dayTips != null && (
                                                <div>
                                                  <span style={{ color: "var(--muted)", fontSize: 10, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Tips </span>
                                                  <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{fmt$(dayTips)}</span>
                                                </div>
                                              )}
                                              {dayTax != null && (
                                                <div>
                                                  <span style={{ color: "var(--muted)", fontSize: 10, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Tax </span>
                                                  <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{fmt$(dayTax)}</span>
                                                </div>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </div>
            );
          })()}
        </Card>
      </div>
    );

    if (id === "restaurants") return (
      <div style={{ marginBottom: 32 }}>
        <SectionTitle sub="Connected locations — add Santa Ana &amp; Irvine when credentials are ready">{tr(lang, "by_restaurant")}</SectionTitle>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, marginTop: 16 }}>
          {RESTAURANTS.filter(r => r.toastConnected).map((rest) => {
            const restReqs = requests.filter((r) => r.rest === rest.id && r.status === "pending");
            const connected = rest.toastConnected;
            const revData = rest.id === "orange" ? (_periodCache["today"]?.data ?? null) : null;
            const rev = revData?.total ?? revData?.days?.[0]?.revenue ?? null;
            const orders = revData?.order_count ?? revData?.days?.[0]?.order_count ?? null;
            return (
              <Card key={rest.id} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 600 }}>{rest.name}</div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>{rest.address || "Tuk Tuk Thai Street Food"}</div>
                  </div>
                  <StatusPill kind={connected ? "ok" : "neutral"}>{connected ? "Live" : "Pending"}</StatusPill>
                </div>
                {connected ? (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div>
                      <div style={{ fontSize: 10, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 3 }}>Today's revenue</div>
                      <div style={{ fontFamily: "var(--font-mono)", fontSize: 18, fontWeight: 700 }}>{rev != null ? fmt$(rev) : "—"}</div>
                      {orders != null && <div style={{ fontSize: 11, color: "var(--muted)" }}>{orders} orders</div>}
                    </div>
                    <div>
                      <div style={{ fontSize: 10, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 3 }}>Pending requests</div>
                      <div style={{ fontFamily: "var(--font-mono)", fontSize: 18, fontWeight: 700, color: restReqs.length > 0 ? "#b45309" : "var(--fg)" }}>{restReqs.length}</div>
                      {restReqs.length > 0 && <button onClick={() => navigate("owner", "requests")} style={{ fontSize: 11, color: "#b45309", background: "transparent", border: 0, cursor: "pointer", fontFamily: "inherit", padding: 0, fontWeight: 600 }}>Review →</button>}
                    </div>
                  </div>
                ) : (
                  <div style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.5 }}>
                    Waiting for Toast credentials.<br />Add the restaurant GUID and API key to connect.
                  </div>
                )}
                <div style={{ paddingTop: 10, borderTop: "1px solid var(--line)", fontSize: 11, color: "var(--muted)", display: "flex", justifyContent: "space-between" }}>
                  <span>GUID: <span style={{ fontFamily: "var(--font-mono)" }}>{rest.toastGuid ? rest.toastGuid.slice(0, 8) + "…" : "—"}</span></span>
                  {!connected && <span style={{ color: "#b45309", fontWeight: 600 }}>Not connected</span>}
                </div>
              </Card>
            );
          })}

            {/* Add location hint — shown only when fewer than 3 locations connected */}
          {RESTAURANTS.filter(r => !r.toastConnected).length > 0 && (
            <div style={{ gridColumn: `span ${Math.min(3 - RESTAURANTS.filter(r => r.toastConnected).length, 2)}`, display: "flex", alignItems: "center", justifyContent: "center", padding: 24, border: "1px dashed var(--line)", borderRadius: 12, color: "var(--muted)", fontSize: 13, lineHeight: 1.6, textAlign: "center" }}>
              <div>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>Add more locations</div>
                <div style={{ fontSize: 12 }}>Provide a Toast Restaurant GUID + credentials in <code style={{ background: "var(--surface-2)", padding: "1px 5px", borderRadius: 4, fontSize: 11 }}>toast_client.py</code> to connect Santa Ana or Irvine.</div>
              </div>
            </div>
          )}
        </div>
      </div>
    );

    if (id === "transactions") return (
      <div style={{ marginBottom: 32 }}>
        <SectionTitle sub="Last 5 orders today — Orange">Recent transactions</SectionTitle>
        <Card padded={false}>
          {txnsLoading ? (
            <div style={{ padding: "24px 20px", color: "var(--muted)", fontSize: 13 }}>Loading transactions…</div>
          ) : !txns || txns.transactions.length === 0 ? (
            <div style={{ padding: "24px 20px", color: "var(--muted)", fontSize: 13 }}>No transactions today yet</div>
          ) : txns.transactions.map((tx, i, arr) => (
            <div key={tx.order_number} style={{ padding: "14px 20px", borderBottom: i < arr.length - 1 ? "1px solid var(--line)" : "none", display: "flex", gap: 16, alignItems: "flex-start" }}>
              <div style={{ minWidth: 56 }}>
                <div style={{ fontSize: 12, fontWeight: 700 }}>#{tx.order_number}</div>
                <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>{tx.time}</div>
              </div>
              <div style={{ flex: 1 }}>
                {tx.items.map((item, j) => (
                  <div key={j} style={{ fontSize: 13, color: j === 0 ? "var(--fg)" : "var(--muted)", marginBottom: 2 }}>
                    {item.qty > 1 ? <span style={{ fontWeight: 600, marginRight: 5 }}>{item.qty}×</span> : null}
                    {item.name}
                  </div>
                ))}
              </div>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 15, fontWeight: 600, whiteSpace: "nowrap" }}>{fmt$(tx.total)}</div>
            </div>
          ))}
        </Card>
      </div>
    );

    if (id === "cross" && Object.keys(crossTotals).length > 0) return (
      <div style={{ marginBottom: 32 }}>
        <SectionTitle sub="Combined qty needed across all locations — order once per vendor" right={<Btn size="sm" onClick={() => navigate("owner", "requests")}>{tr(lang, "view")} →</Btn>}>
          {tr(lang, "cross_total")}
        </SectionTitle>
        <Card padded={false}>
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1.2fr", padding: "10px 20px", borderBottom: "1px solid var(--line)", fontSize: 11, color: "var(--muted)", textTransform: "uppercase", letterSpacing: 0.06, fontWeight: 500 }}>
            <div>Item</div><div>Total qty</div><div>Locations</div><div>Vendor</div>
          </div>
          {Object.entries(crossTotals).map(([itemId, data], i, arr) => {
            const item = getItem(itemId);
            return (
              <div key={itemId} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1.2fr", padding: "14px 20px", alignItems: "center", fontSize: 13, borderBottom: i < arr.length - 1 ? "1px solid var(--line)" : "none" }}>
                <div style={{ fontWeight: 500 }}>{item?.name || itemId}</div>
                <div style={{ fontFamily: "var(--font-mono)", fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{data.qty} <span style={{ color: "var(--muted)", fontWeight: 400 }}>{item?.unit}</span></div>
                <div style={{ fontSize: 12, color: "var(--muted)" }}>{data.locations.map(rname).join(", ")}</div>
                <div><VendorTag vendor={data.vendor} /></div>
              </div>
            );
          })}
        </Card>
      </div>
    );

    return null;
  };

  return (
    <div style={{ padding: "32px 40px 80px", maxWidth: 1280, margin: "0 auto" }}>
      <PageHeader
        title={tr(lang, "dashboard")}
        sub="Tuk Tuk Thai Street Food — Orange"
        right={
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ fontSize: 12, color: "var(--muted)" }}>
              {new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" })}
            </div>
            <button
              onClick={() => setEditMode(e => !e)}
              style={{ padding: "5px 14px", borderRadius: 8, border: "1px solid var(--line)", background: editMode ? "var(--fg)" : "var(--surface-2)", color: editMode ? "var(--bg)" : "var(--muted)", fontFamily: "inherit", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
            >
              {editMode ? "Done" : "Customize"}
            </button>
          </div>
        }
      />

      {/* Edit mode banner */}
      {editMode && (
        <div style={{ marginBottom: 24, padding: "12px 16px", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: 10, display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 500 }}>Drag to reorder · click to show/hide</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {WIDGET_DEFS.map(w => {
              const isHidden = widgetHidden.includes(w.id);
              return (
                <button key={w.id} onClick={() => toggleWidget(w.id)} style={{ padding: "4px 12px", borderRadius: 20, border: "1px solid var(--line)", background: isHidden ? "var(--surface)" : "var(--fg)", color: isHidden ? "var(--muted)" : "var(--bg)", fontFamily: "inherit", fontSize: 12, fontWeight: 500, cursor: "pointer", textDecoration: isHidden ? "line-through" : "none" }}>
                  {w.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {widgetOrder.map(id => {
        const isHidden = widgetHidden.includes(id);
        if (!editMode && isHidden) return null;
        return (
          <div
            key={id}
            draggable={editMode}
            onDragStart={e => onDragStart(e, id)}
            onDragOver={e => onDragOver(e, id)}
            onDrop={e => onDrop(e, id)}
            onDragEnd={onDragEnd}
            style={{
              opacity: isHidden ? 0.35 : 1,
              outline: dragOver === id ? "2px dashed var(--accent)" : "2px solid transparent",
              outlineOffset: 4,
              borderRadius: 12,
              cursor: editMode ? "grab" : "default",
              transition: "opacity 0.15s",
            }}
          >
            {widgetContent(id)}
          </div>
        );
      })}
    </div>
  );
}

// ─── OWNER RESTAURANT DETAIL ───────────────────────────────────────────────
export function OwnerRestaurantDetail({ lang, navigate, requests, setRequests, toast, params }) {
  const restId = params?.id || "orange";
  const rest = RESTAURANTS.find((r) => r.id === restId) || RESTAURANTS[0];
  const restReqs = requests.filter((r) => r.rest === restId);
  const pendingReqs = restReqs.filter((r) => r.status === "pending");

  const act = (id, status) => {
    setRequests((rs) => rs.map((r) => (r.id === id ? { ...r, status } : r)));
    toast(status === "approved" ? "Approved ✓" : "Rejected");
  };

  return (
    <div style={{ padding: "32px 40px 80px", maxWidth: 1280, margin: "0 auto" }}>
      <button onClick={() => navigate("owner", "dashboard")} style={{ ...linkBtnStyle(), marginBottom: 16, display: "inline-flex", alignItems: "center", gap: 4 }}>
        <Icon name="arrow_left" size={14} /> {tr(lang, "dashboard")}
      </button>

      <PageHeader
        title={`Tuk Tuk Thai — ${rest.name}`}
        sub={rest.address}
        right={
          <StatusPill kind={rest.toastConnected ? "ok" : "neutral"}>
            {rest.toastConnected ? tr(lang, "api_connected") : tr(lang, "waiting_info")}
          </StatusPill>
        }
      />

      {/* Revenue / Cost — empty state */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, marginBottom: 32 }}>
        <Card>
          <Stat label={tr(lang, "revenue")} value="—" sub="No data yet" />
        </Card>
        <Card>
          <Stat label={tr(lang, "cost")} value="—" sub="No data yet" />
        </Card>
        <Card>
          <Stat label="Gross margin" value="—" sub="No data yet" />
        </Card>
      </div>

      {!rest.toastConnected && (
        <Card style={{ marginBottom: 32, borderColor: "var(--warn-fg)", background: "var(--warn-bg)" }}>
          <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
            <Icon name="flag" size={16} stroke="var(--warn-fg)" />
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: "var(--warn-fg)" }}>Toast API not connected</div>
              <div style={{ fontSize: 12, color: "var(--warn-fg)", marginTop: 4, lineHeight: 1.5 }}>
                Revenue and cost data will appear here once the owner provides Toast credentials for this location.
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Stock requests for this location */}
      <SectionTitle
        sub={`${pendingReqs.length} pending`}
        right={<Btn size="sm" onClick={() => navigate("owner", "requests")}>{tr(lang, "view")} all →</Btn>}
      >
        {tr(lang, "stock_requests")}
      </SectionTitle>

      <Card padded={false}>
        {restReqs.length === 0 ? (
          <div style={{ padding: 48, textAlign: "center", color: "var(--muted)", fontSize: 13 }}>{tr(lang, "no_results")}</div>
        ) : restReqs.map((q, i) => {
          const item = getItem(q.item);
          return (
            <div key={q.id} style={{ display: "grid", gridTemplateColumns: "1.5fr 0.6fr 1fr 0.7fr 0.7fr 1.2fr", padding: "16px 20px", alignItems: "center", fontSize: 13, borderBottom: i < restReqs.length - 1 ? "1px solid var(--line)" : "none" }}>
              <div>
                <div style={{ fontWeight: 500 }}>{item?.name || q.item}</div>
                {q.note ? <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2, fontStyle: "italic" }}>"{q.note}"</div> : null}
              </div>
              <div style={{ fontFamily: "var(--font-mono)", fontVariantNumeric: "tabular-nums" }}>{q.qty} <span style={{ color: "var(--muted)" }}>{item?.unit}</span></div>
              <div><VendorTag vendor={item?.vendor || "—"} /></div>
              <div style={{ color: "var(--muted)", fontSize: 12 }}>{fmtAgo(q.when, lang)}</div>
              <div><StatusPill kind={q.status}>{tr(lang, q.status)}</StatusPill></div>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                {q.status === "pending" && (
                  <><Btn size="sm" variant="ghost" onClick={() => act(q.id, "rejected")}><Icon name="x" size={13} /> {tr(lang, "reject")}</Btn><Btn size="sm" variant="primary" onClick={() => act(q.id, "approved")}><Icon name="check" size={13} /> {tr(lang, "approve")}</Btn></>
                )}
              </div>
            </div>
          );
        })}
      </Card>
    </div>
  );
}

// ─── OWNER ALL REQUESTS ────────────────────────────────────────────────────
export function OwnerRequests({ lang, navigate, requests, setRequests, toast }) {
  const [filter, setFilter] = useState("pending");
  const [restFilter, setRestFilter] = useState("all");
  const [search, setSearch] = useState("");
  const filtered = requests
    .filter((q) => filter === "all" || q.status === filter)
    .filter((q) => restFilter === "all" || q.rest === restFilter)
    .filter((q) => {
      if (!search) return true;
      const s = search.toLowerCase();
      const item = getItem(q.item);
      return (item?.name || q.item || "").toLowerCase().includes(s) ||
             (q.by || "").toLowerCase().includes(s) ||
             (q.note || "").toLowerCase().includes(s);
    });

  const act = (id, status) => {
    setRequests((rs) => rs.map((r) => (r.id === id ? { ...r, status } : r)));
    toast(status === "approved" ? "Approved ✓" : "Rejected");
  };

  return (
    <div style={{ padding: "32px 40px 80px", maxWidth: 1280, margin: "0 auto" }}>
      <button onClick={() => navigate("owner", "dashboard")} style={{ ...linkBtnStyle(), marginBottom: 16, display: "inline-flex", alignItems: "center", gap: 4 }}>
        <Icon name="arrow_left" size={14} /> {tr(lang, "dashboard")}
      </button>
      <PageHeader title={tr(lang, "stock_requests")} sub={tr(lang, "stock_requests_sub")} />

      {/* ── Summary stats row ── */}
      {(() => {
        const pending  = requests.filter(q => q.status === "pending").length;
        const approved = requests.filter(q => q.status === "approved").length;
        const rejected = requests.filter(q => q.status === "rejected").length;
        return (
          <div style={{ display: "flex", gap: 16, marginBottom: 16, flexWrap: "wrap" }}>
            {[
              { label: "Pending",  count: pending,  color: "#b45309", bg: "#fffbeb",  border: "#fde68a" },
              { label: "Approved", count: approved, color: "#16a34a", bg: "#f0fdf4",  border: "#bbf7d0" },
              { label: "Rejected", count: rejected, color: "#dc2626", bg: "#fef2f2",  border: "#fecaca" },
              { label: "Total",    count: requests.length, color: "var(--muted)", bg: "var(--surface-2)", border: "var(--line)" },
            ].map(s => (
              <div key={s.label} style={{ padding: "8px 16px", borderRadius: 8, background: s.bg, border: `1px solid ${s.border}`, display: "flex", alignItems: "baseline", gap: 8 }}>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 20, fontWeight: 700, color: s.color }}>{s.count}</span>
                <span style={{ fontSize: 12, color: s.color, fontWeight: 500 }}>{s.label}</span>
              </div>
            ))}
          </div>
        );
      })()}

      {/* ── Filters + Search ── */}
      <div style={{ display: "flex", gap: 10, marginBottom: 20, alignItems: "center", flexWrap: "wrap" }}>
        {/* Status tabs */}
        <div style={{ display: "flex", gap: 4, padding: 4, background: "var(--surface-2)", borderRadius: 10 }}>
          {["pending", "approved", "rejected", "all"].map((k) => {
            const count = k === "all" ? requests.length : requests.filter((q) => q.status === k).length;
            const active = filter === k;
            return (
              <button key={k} onClick={() => setFilter(k)} style={{ padding: "6px 14px", fontSize: 12.5, fontWeight: 500, background: active ? "var(--surface)" : "transparent", color: active ? "var(--fg)" : "var(--muted)", border: "1px solid " + (active ? "var(--line)" : "transparent"), borderRadius: 7, cursor: "pointer", fontFamily: "inherit" }}>
                {tr(lang, k)} <span style={{ marginLeft: 5, fontFamily: "var(--font-mono)", color: "var(--muted)" }}>{count}</span>
              </button>
            );
          })}
        </div>
        {/* Location filter */}
        <select value={restFilter} onChange={(e) => setRestFilter(e.target.value)} style={{ height: 34, padding: "0 12px", border: "1px solid var(--line)", borderRadius: 8, background: "var(--surface)", color: "var(--fg)", fontFamily: "inherit", fontSize: 13, outline: "none" }}>
          <option value="all">All locations</option>
          {RESTAURANTS.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        {/* Search */}
        <div style={{ position: "relative", flex: 1, minWidth: 180 }}>
          <Icon name="search" size={13} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--muted)", pointerEvents: "none" }} />
          <input
            value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search item, worker, note…"
            style={{ width: "100%", boxSizing: "border-box", height: 34, paddingLeft: 30, paddingRight: 10, border: "1px solid var(--line)", borderRadius: 8, background: "var(--surface)", color: "var(--fg)", fontFamily: "inherit", fontSize: 13, outline: "none" }}
          />
          {search && <button onClick={() => setSearch("")} style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", background: "transparent", border: 0, cursor: "pointer", color: "var(--muted)", fontSize: 14, lineHeight: 1 }}>×</button>}
        </div>
        {filtered.length !== requests.length && (
          <span style={{ fontSize: 12, color: "var(--muted)" }}>{filtered.length} result{filtered.length !== 1 ? "s" : ""}</span>
        )}
      </div>

      {/* OLD filter bar — commented out, replaced above
      <div style={{ display: "flex", gap: 12, marginBottom: 20, alignItems: "center" }}>
        <div style={{ display: "flex", gap: 4, padding: 4, background: "var(--surface-2)", borderRadius: 10 }}>
          {["pending", "approved", "rejected", "all"].map((k) => { ... })}
        </div>
        <select ...>...</select>
      </div>
      */}

      <Card padded={false}>
        {filtered.length === 0 ? (
          <div style={{ padding: 60, textAlign: "center", color: "var(--muted)", fontSize: 13 }}>{tr(lang, "no_results")}</div>
        ) : filtered.map((q, i) => {
          const item = getItem(q.item);
          return (
            <div key={q.id} style={{ display: "grid", gridTemplateColumns: "1fr 1.5fr 0.6fr 1fr 0.7fr 0.7fr 1.2fr", padding: "18px 20px", alignItems: "center", fontSize: 13, borderBottom: i < filtered.length - 1 ? "1px solid var(--line)" : "none" }}>
              <div>
                <div style={{ fontWeight: 500 }}>{rname(q.rest)}</div>
                <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 2 }}>{q.by}</div>
              </div>
              <div>
                <div style={{ fontWeight: 500 }}>{item?.name || q.item}</div>
                {q.note ? <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2, fontStyle: "italic" }}>"{q.note}"</div> : null}
              </div>
              <div style={{ fontFamily: "var(--font-mono)", fontVariantNumeric: "tabular-nums" }}>{q.qty} <span style={{ color: "var(--muted)" }}>{item?.unit}</span></div>
              <div><VendorTag vendor={item?.vendor || "—"} /></div>
              {/* OLD: muted time */}
              <div style={{ fontSize: 12, fontWeight: q.status === "pending" && q.when > 60 ? 600 : 400, color: q.status === "pending" && q.when > 60 ? "#dc2626" : "var(--muted)" }}>{fmtAgo(q.when, lang)}</div>
              <div><StatusPill kind={q.status}>{tr(lang, q.status)}</StatusPill></div>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                {q.status === "pending" && (
                  <><Btn size="sm" variant="ghost" onClick={() => act(q.id, "rejected")}><Icon name="x" size={13} /> {tr(lang, "reject")}</Btn><Btn size="sm" variant="primary" onClick={() => act(q.id, "approved")}><Icon name="check" size={13} /> {tr(lang, "approve")}</Btn></>
                )}
              </div>
            </div>
          );
        })}
      </Card>
    </div>
  );
}

// ─── WORKER HOME ──────────────────────────────────────────────────────────
export function WorkerHome({ lang, navigate, myRequests, restaurant = "orange" }) {
  const hr = new Date().getHours();
  const greeting = hr < 12 ? "good_morning" : hr < 18 ? "good_afternoon" : "good_evening";
  const openReqs = myRequests.filter((r) => r.status === "pending").length;

  return (
    <div style={{ padding: "20px 16px 100px", maxWidth: 520, margin: "0 auto" }}>
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 13, color: "var(--muted)" }}>{tr(lang, greeting)}</div>
        <h1 style={{ margin: "4px 0 0", fontSize: 22, fontWeight: 600, letterSpacing: "-0.01em" }}>Tuk Tuk Thai — {rname(restaurant)}</h1>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 16 }}>
        <Card padded={false} style={{ padding: "14px 12px" }}>
          <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4 }}>{tr(lang, "open_requests")}</div>
          <div style={{ fontFamily: "var(--font-mono)", fontSize: 22, fontWeight: 500, color: openReqs > 0 ? "var(--accent)" : "var(--fg)", fontVariantNumeric: "tabular-nums" }}>{openReqs}</div>
          <div style={{ fontSize: 10.5, color: "var(--muted)" }}>{tr(lang, "awaiting")}</div>
        </Card>
        <Card padded={false} style={{ padding: "14px 12px" }}>
          <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4 }}>Toast API</div>
          <StatusPill kind="ok">Connected</StatusPill>
          <div style={{ fontSize: 10.5, color: "var(--muted)", marginTop: 4 }}>Orange location</div>
        </Card>
      </div>

      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 11, color: "var(--muted)", textTransform: "uppercase", letterSpacing: 0.06, fontWeight: 600, marginBottom: 8 }}>{tr(lang, "quick_actions")}</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <button onClick={() => navigate("worker", "request")} style={{ background: "var(--fg)", border: 0, borderRadius: 14, padding: "20px 16px", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 12, cursor: "pointer", fontFamily: "inherit", minHeight: 96 }}>
            <Icon name="box" size={22} stroke="var(--bg)" />
            <div style={{ fontSize: 14, fontWeight: 500, color: "var(--bg)" }}>{tr(lang, "request_stock")}</div>
          </button>
          <button onClick={() => navigate("worker", "myrequests")} style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 14, padding: "20px 16px", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 12, cursor: "pointer", fontFamily: "inherit", minHeight: 96 }}>
            <Icon name="list" size={22} />
            <div style={{ fontSize: 14, fontWeight: 500 }}>{tr(lang, "my_requests")}</div>
          </button>
        </div>
      </div>

      <SectionTitle right={<button onClick={() => navigate("worker", "myrequests")} style={linkBtnStyle()}>{tr(lang, "view")} →</button>}>{tr(lang, "my_requests")}</SectionTitle>
      <Card padded={false}>
        {myRequests.length === 0
          ? <div style={{ padding: 32, textAlign: "center", color: "var(--muted)", fontSize: 13 }}>{tr(lang, "no_results")}</div>
          : myRequests.slice(0, 4).map((r, i, arr) => (
            <div key={r.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 16px", fontSize: 13, borderBottom: i < arr.length - 1 ? "1px solid var(--line)" : "none" }}>
              <div>
                <div style={{ fontWeight: 500 }}>{iname(r.item)}</div>
                <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 2 }}>{r.qty} {iunit(r.item)} · {fmtAgo(r.when, lang)}</div>
              </div>
              <StatusPill kind={r.status}>{tr(lang, r.status)}</StatusPill>
            </div>
          ))}
      </Card>
    </div>
  );
}

// ─── WORKER STOCK REQUEST ─────────────────────────────────────────────────
export function WorkerRequest({ lang, navigate, addRequest, toast, restaurant = "orange" }) {
  const lastOrder = LAST_ORDER[restaurant] || {};
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Vegetable");
  const [cart, setCart] = useState(() => {
    const init = {};
    Object.entries(lastOrder).forEach(([id, qty]) => { init[id] = qty; });
    return init;
  });
  const [note, setNote] = useState("");

  const categoryItems = useMemo(() =>
    ITEMS.filter((i) => i.category === category && (search === "" || i.name.toLowerCase().includes(search.toLowerCase()))),
    [category, search]
  );

  const setQty = (id, val) => {
    const n = Math.max(0, parseInt(val) || 0);
    setCart((c) => { const next = { ...c }; if (n === 0) delete next[id]; else next[id] = n; return next; });
  };

  const totalLines = Object.keys(cart).length;

  const submit = () => {
    Object.entries(cart).forEach(([item, qty]) => {
      addRequest({ id: "new" + Date.now() + item, item, qty, when: 0, status: "pending" });
    });
    toast(tr(lang, "send_request") + " ✓");
    setTimeout(() => navigate("worker", "home"), 600);
  };

  return (
    <div style={{ padding: "20px 16px 140px", maxWidth: 520, margin: "0 auto" }}>
      <button onClick={() => navigate("worker", "home")} style={{ ...linkBtnStyle(), marginBottom: 12, display: "inline-flex", alignItems: "center", gap: 4 }}>
        <Icon name="arrow_left" size={14} /> {tr(lang, "home")}
      </button>
      <h1 style={{ margin: 0, fontSize: 22, fontWeight: 600, letterSpacing: "-0.01em" }}>{tr(lang, "stock_request_form")}</h1>
      <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 4, marginBottom: 16, lineHeight: 1.5 }}>{tr(lang, "stock_request_sub")}</div>

      <div style={{ position: "relative", marginBottom: 12 }}>
        <div style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }}><Icon name="search" size={14} stroke="var(--muted)" /></div>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tr(lang, "search_dishes")} style={{ width: "100%", height: 38, padding: "0 12px 0 34px", border: "1px solid var(--line)", borderRadius: 8, background: "var(--surface)", color: "var(--fg)", fontFamily: "inherit", fontSize: 13, outline: "none" }} />
      </div>

      <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 4, marginBottom: 14 }}>
        {["Vegetable","Protein","Sauces","Oil/Noodle","Dried","Frozen","Drinks","Packaging","Cleaning","Office"].map((cat) => {
          const active = category === cat;
          return (
            <button key={cat} onClick={() => setCategory(cat)} style={{ flexShrink: 0, padding: "5px 12px", fontSize: 12, fontWeight: 500, background: active ? "var(--fg)" : "var(--surface)", color: active ? "var(--bg)" : "var(--muted)", border: "1px solid " + (active ? "var(--fg)" : "var(--line)"), borderRadius: 999, cursor: "pointer", fontFamily: "inherit" }}>
              {cat}
            </button>
          );
        })}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 16 }}>
        {categoryItems.map((item) => {
          const qty = cart[item.id] || 0;
          const wasLastOrder = lastOrder[item.id];
          return (
            <div key={item.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", background: qty > 0 ? "var(--accent-bg)" : "var(--surface)", border: "1px solid " + (qty > 0 ? "var(--accent)" : "var(--line)"), borderRadius: 10 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 500 }}>{item.name}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3 }}>
                  <VendorTag vendor={item.vendor} />
                  <span style={{ fontSize: 11, color: "var(--muted)" }}>{item.unit}</span>
                  {wasLastOrder ? <span style={{ fontSize: 11, color: "var(--muted)" }}>· last: {wasLastOrder}</span> : null}
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <button onClick={() => setQty(item.id, qty - 1)} style={qtyBtn()}><Icon name="minus" size={13} /></button>
                <input type="number" value={qty || ""} onChange={(e) => setQty(item.id, e.target.value)} placeholder="0" style={{ width: 44, height: 34, border: "1px solid var(--line)", borderRadius: 8, background: "var(--surface)", color: "var(--fg)", fontFamily: "var(--font-mono)", fontSize: 14, fontWeight: 600, textAlign: "center", outline: "none", fontVariantNumeric: "tabular-nums" }} />
                <button onClick={() => setQty(item.id, qty + 1)} style={qtyBtn()}><Icon name="plus" size={13} /></button>
              </div>
            </div>
          );
        })}
        {categoryItems.length === 0 && <div style={{ padding: "32px 0", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>No items in this category</div>}
      </div>

      <Field label={tr(lang, "optional_note")}>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr(lang, "note_placeholder")} rows={2} style={{ width: "100%", padding: 10, border: "1px solid var(--line)", borderRadius: 8, background: "var(--surface)", color: "var(--fg)", fontFamily: "inherit", fontSize: 13, outline: "none", resize: "none" }} />
      </Field>

      {totalLines > 0 && (
        <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, background: "var(--surface)", borderTop: "1px solid var(--line)", padding: "12px 16px", zIndex: 10, display: "flex", justifyContent: "center" }}>
          <div style={{ maxWidth: 488, width: "100%", display: "flex", gap: 10, alignItems: "center" }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, color: "var(--muted)" }}>Items selected</div>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 16, fontWeight: 600 }}>{totalLines} lines</div>
            </div>
            <Btn variant="primary" size="lg" onClick={submit}>{tr(lang, "send_request")}</Btn>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── REVENUE BAR CHART (SVG) ──────────────────────────────────────────────
// ─── OWNER ANALYTICS ─────────────────────────────────────────────────────
const ANALYTICS_PERIODS = [
  { key: "today",      label: "Today" },
  { key: "yesterday",  label: "Yesterday" },
  { key: "last_month", label: "Last month" },
  { key: "this_year",  label: "This year" },
  { key: "past_year",  label: "Past year" },
];

// Convert unified period (today | yesterday | YYYY-MM | YYYY) to API params
function _periodApiParam(up) {
  if (up === "today") return { period: "today" };
  if (up === "yesterday") return { period: "yesterday" };
  if (/^\d{4}-\d{2}$/.test(up)) return { month: up };
  if (/^\d{4}$/.test(up)) return { year: up };
  return { period: "today" };
}

// Build list of all available periods: today, yesterday, YYYY-MM months, YYYY years
// A month is included if it has started and is >= OPEN_DATE (2026-03)
export function _buildPeriodOptions() {
  const OPEN_YEAR = 2026, OPEN_MONTH = 3;
  const now = new Date();
  const thisYear = now.getFullYear();
  const thisMonth = now.getMonth() + 1; // 1-based

  // Collect months per year from OPEN_DATE up to current month
  const byYear = {};
  let y = OPEN_YEAR, m = OPEN_MONTH;
  while (y < thisYear || (y === thisYear && m <= thisMonth)) {
    if (!byYear[y]) byYear[y] = [];
    byYear[y].push(m);
    m++; if (m > 12) { m = 1; y++; }
  }
  return byYear; // { 2026: [3,4,5,...], 2025: [1..12], ... }
}

function PeriodHourDetail({ stats }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  if (!stats) return <div style={{ padding: "12px 20px 18px", background: "var(--surface-2, rgba(0,0,0,0.03))", borderTop: "1px solid var(--line)", fontSize: 12, color: "var(--muted)" }}>No hour-level data for this period.</div>;
  const BAR_H = 80;
  const maxH = stats.hours?.length ? Math.max(...stats.hours.map(h => h.revenue)) : 1;
  return (
    <div style={{ padding: "16px 20px 18px", background: "var(--surface-2, rgba(0,0,0,0.03))", borderTop: "1px solid var(--line)" }}>
      <div style={{ display: "flex", gap: 10, marginBottom: 20, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 14px", borderRadius: 8, background: "var(--fg)", color: "var(--bg)", fontSize: 12 }}>
          <span style={{ fontSize: 14 }}>★</span>
          <span><strong>{stats.golden_hour}</strong><span style={{ opacity: 0.65, marginLeft: 6 }}>{fmt$(stats.golden_rev)}</span></span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 14px", borderRadius: 8, border: "1px solid var(--line)", background: "var(--surface)", fontSize: 12 }}>
          <span style={{ fontSize: 14 }}>🔥</span>
          <span><strong>{stats.messiest_hour}</strong><span style={{ opacity: 0.65, marginLeft: 6 }}>{stats.messiest_orders} orders</span></span>
        </div>
      </div>
      {stats.hours?.length > 0 && (
        <div style={{ position: "relative" }}>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: BAR_H, marginBottom: 6 }}>
            {stats.hours.map((h, idx) => {
              const barH = maxH > 0 ? Math.max(4, Math.round((h.revenue / maxH) * BAR_H)) : 4;
              const isGolden = h.label === stats.golden_hour;
              const isHovered = hoverIdx === idx;
              return (
                <div key={h.label} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", position: "relative" }}
                  onMouseEnter={() => setHoverIdx(idx)} onMouseLeave={() => setHoverIdx(null)}>
                  {isHovered && (
                    <div style={{ position: "absolute", bottom: barH + 6, left: "50%", transform: "translateX(-50%)", background: "var(--fg)", color: "var(--bg)", borderRadius: 6, padding: "4px 8px", fontSize: 11, whiteSpace: "nowrap", zIndex: 10, pointerEvents: "none" }}>
                      {fmt$(h.revenue)} · {h.orders} orders
                    </div>
                  )}
                  <div style={{ width: "100%", height: barH + "px", borderRadius: "4px 4px 0 0", background: isGolden ? "var(--fg)" : "var(--surface)", border: isGolden ? "none" : "1px solid var(--line)", boxSizing: "border-box", opacity: isHovered ? 0.75 : 1, transition: "opacity 0.1s" }} />
                </div>
              );
            })}
          </div>
          <div style={{ height: 1, background: "var(--line)", marginBottom: 5 }} />
          <div style={{ display: "flex", gap: 6 }}>
            {stats.hours.map((h) => {
              const isGolden = h.label === stats.golden_hour;
              const short = h.label.replace(":00 ", "").toLowerCase();
              return (
                <div key={h.label} style={{ flex: 1, textAlign: "center", fontSize: 10, fontWeight: isGolden ? 700 : 400, color: isGolden ? "var(--fg)" : "var(--muted)" }}>
                  {short}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function OwnerAnalytics({ lang, navigate, unifiedPeriod, setUnifiedPeriod }) {
  const [dishLoading, setDishLoading] = useState(false);
  const [insightLoading, setInsightLoading] = useState(false);
  const [chartLoading, setChartLoading] = useState(false);
  const [smartLoading, setSmartLoading] = useState(false);
  const [ordersDeepLoading, setOrdersDeepLoading] = useState(false);
  const [selectedModifier, setSelectedModifier] = useState(null);
  const [, rerender] = useState(0);
  const [, rerenderSmart] = useState(0);
  const [, rerenderDeep] = useState(0);
  const [topN] = useState(5);
  const [analyticsTab, setAnalyticsTab] = useState("revenue"); // revenue | menu | operations | channels
  const [channelTab, setChannelTab] = useState("overview"); // overview | discounts | modifiers | items | peaks | tax



  const fetchDishes = useCallback((up, force = false) => {
    const key = _cacheKey(up);
    if (force && _isCompletedPastDay(up) && _dishCache[key]) return;
    if (!force && (_dishCache[key] || _dishPending.has(key))) return;
    _dishPending.add(key);
    setDishLoading(true);
    api.analytics.topDishes("orange", _periodApiParam(up))
      .then(d  => { _dishCache[key] = { data: d, fetchedAt: Date.now() }; })
      .catch(() => { _dishCache[key] = { data: null, fetchedAt: Date.now() }; })
      .finally(() => { _dishPending.delete(key); setDishLoading(false); rerender(n => n + 1); });
  }, []);

  const fetchInsights = useCallback((up, force = false) => {
    const key = _cacheKey(up);
    if (force && _isCompletedPastDay(up) && _insightCache[key]) return;
    if (!force && (_insightCache[key] || _insightPending.has(key))) return;
    _insightPending.add(key);
    setInsightLoading(true);
    api.analytics.orderInsights("orange", _periodApiParam(up))
      .then(d  => { _insightCache[key] = { data: d, fetchedAt: Date.now() }; })
      .catch(() => { _insightCache[key] = { data: null, fetchedAt: Date.now() }; })
      .finally(() => { _insightPending.delete(key); setInsightLoading(false); rerender(n => n + 1); });
  }, []);

  const fetchChart = useCallback((up, force = false) => {
    const key = _cacheKey(up);
    if (force && _isCompletedPastDay(up) && _chartCache[key]) return;
    if (!force && (_chartCache[key] || _chartPending.has(key))) return;
    _chartPending.add(key);
    setChartLoading(true);
    const now = new Date();
    let f;
    if (up === "today" || up === "yesterday") {
      f = () => api.revenue.lastMonth("orange");
    } else if (/^\d{4}-\d{2}$/.test(up)) {
      const [yr, mo] = up.split("-").map(Number);
      const lastDay = new Date(yr, mo, 0).getDate();
      const start = `${up}-01`, end = `${up}-${String(lastDay).padStart(2, "0")}`;
      f = () => api.revenue.range("orange", start, end);
    } else if (/^\d{4}$/.test(up)) {
      const yr = parseInt(up);
      f = yr === now.getFullYear()
        ? () => api.revenue.thisYear("orange").then(d => ({ ...d, _year: yr }))
        : () => api.revenue.range("orange", `${yr}-01-01`, `${yr}-12-31`).then(d => ({ ...d, _year: yr }));
    } else {
      f = () => api.revenue.lastMonth("orange");
    }
    f().then(d  => { _chartCache[key] = { data: d, fetchedAt: Date.now() }; })
      .catch(() => { _chartCache[key] = { data: null, fetchedAt: Date.now() }; })
      .finally(() => { _chartPending.delete(key); setChartLoading(false); rerender(n => n + 1); });
  }, []);

  const fetchSmart = useCallback((force = false) => {
    if (!force && _smartCache?.data?.data_days > 0) return;
    setSmartLoading(true);
    api.analytics.smart("orange", force)
      .then(d  => { _smartCache = { data: d, fetchedAt: Date.now() }; })
      .catch(() => { _smartCache = { data: null, fetchedAt: Date.now() }; })
      .finally(() => { setSmartLoading(false); rerenderSmart(n => n + 1); });
  }, []);

  // TESTING FOR NOW — fetch orders-deep; delete callback + useEffect if told to remove
  const fetchOrdersDeep = useCallback((up, force = false) => {
    const key = _cacheKey(up);
    if (force && _isCompletedPastDay(up) && _ordersDeepCache[key]?.data) return;
    if (!force && _ordersDeepCache[key]?.data) return;
    setOrdersDeepLoading(true);
    let opts = {};
    if (up === "today") opts = {};
    else if (up === "yesterday") opts = { businessDate: getYesterdayStr() };
    else if (/^\d{4}-\d{2}$/.test(up)) opts = { month: up };
    else if (/^\d{4}$/.test(up)) opts = { year: up };
    api.analytics.ordersDeep("orange", opts)
      .then(d  => { _ordersDeepCache[key] = { data: d, fetchedAt: Date.now() }; })
      .catch(() => { _ordersDeepCache[key] = { data: null, fetchedAt: Date.now() }; })
      .finally(() => { setOrdersDeepLoading(false); rerenderDeep(n => n + 1); });
  }, []);

  useEffect(() => {
    fetchDishes(unifiedPeriod);
    fetchInsights(unifiedPeriod);
    fetchChart(unifiedPeriod);
    fetchOrdersDeep(unifiedPeriod); // TESTING FOR NOW
    setSelectedModifier(null);      // reset modifier drill-down on period change
  }, [unifiedPeriod]);
  useEffect(() => { fetchSmart(); }, []);

  const cacheKey    = _cacheKey(unifiedPeriod);
  const data        = _dishCache[cacheKey]?.data;
  const chartData   = _chartCache[cacheKey]?.data;
  const insightData = _insightCache[cacheKey]?.data;
  const topDishes   = data?.top_dishes || [];
  const byService   = data?.by_service || {};

  return (
    <div style={{ padding: "32px 40px 80px", maxWidth: 1280, margin: "0 auto" }}>
      <button onClick={() => navigate("owner", "dashboard")} style={{ background: "transparent", border: 0, padding: 0, color: "var(--accent)", cursor: "pointer", fontFamily: "inherit", fontSize: 12, fontWeight: 500, marginBottom: 16, display: "inline-flex", alignItems: "center", gap: 4 }}>
        <Icon name="arrow_left" size={14} /> {tr(lang, "dashboard")}
      </button>
      <PageHeader title="Analytics" sub="Orange — use the period selector (bottom-right) to change time range" />

      {/* ── Period label + Refresh ── */}
      {(() => {
        const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
        const periodLabel = (up) => {
          if (up === "today") return "Today";
          if (up === "yesterday") return "Yesterday";
          if (/^\d{4}-\d{2}$/.test(up)) { const [yr, mo] = up.split("-").map(Number); return `${MONTH_NAMES[mo-1]} ${yr}`; }
          if (/^\d{4}$/.test(up)) return up;
          return up;
        };
        const todayStr = new Date().toISOString().slice(0, 10);
        const isCurrentMonth = /^\d{4}-\d{2}$/.test(unifiedPeriod) && unifiedPeriod === todayStr.slice(0, 7);
        const fetchedAt = _dishCache[cacheKey]?.fetchedAt;
        let dateRangeLabel = null;
        if (isCurrentMonth) {
          const [yr, mo] = unifiedPeriod.split("-").map(Number);
          const from = `${MONTH_NAMES[mo-1]} 1`;
          const today = new Date();
          const to = `${MONTH_NAMES[today.getMonth()]} ${today.getDate()}`;
          const fetchedTime = fetchedAt ? new Date(fetchedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : null;
          dateRangeLabel = `${from} – ${to}${fetchedTime ? ` · fetched ${fetchedTime}` : ""}`;
        }
        return (
          <div style={{ marginBottom: 20, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ fontSize: 13, color: "var(--muted)" }}>
              Showing: <strong style={{ color: "var(--fg)" }}>{periodLabel(unifiedPeriod)}</strong>
              {dateRangeLabel && <span style={{ marginLeft: 8, fontSize: 12, color: "var(--muted)", fontWeight: 400 }}>({dateRangeLabel})</span>}
            </div>
            <RefreshBtn
              loading={dishLoading || insightLoading || chartLoading || ordersDeepLoading}
              fetchedAt={_dishCache[cacheKey]?.fetchedAt}
              onClick={() => { fetchDishes(unifiedPeriod, true); fetchInsights(unifiedPeriod, true); fetchChart(unifiedPeriod, true); fetchOrdersDeep(unifiedPeriod, true); }}
            />
          </div>
        );
      })()}

      {/* ── Top-level tab bar ── */}
      {(() => {
        const TABS = [
          { k: "revenue",    label: "Revenue" },
          { k: "menu",       label: "Menu & Service" },
          { k: "operations", label: "Operations" },
          { k: "channels",   label: "Channels" },
        ];
        return (
          <div style={{ display: "flex", gap: 2, marginBottom: 28, borderBottom: "1px solid var(--line)", paddingBottom: 0 }}>
            {TABS.map(t => (
              <button key={t.k} onClick={() => setAnalyticsTab(t.k)} style={{
                padding: "8px 18px", background: "transparent", border: 0, borderBottom: analyticsTab === t.k ? "2px solid var(--fg)" : "2px solid transparent",
                marginBottom: -1, cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: analyticsTab === t.k ? 700 : 400,
                color: analyticsTab === t.k ? "var(--fg)" : "var(--muted)", transition: "color 0.15s",
              }}>{t.label}</button>
            ))}
          </div>
        );
      })()}

      {/* ══ REVENUE TAB ══════════════════════════════════════════════════════ */}
      <div style={{ display: analyticsTab === "revenue" ? "block" : "none" }}>

      {/* ── Revenue chart — only for month/year views ── */}
      {(unifiedPeriod !== "today" && unifiedPeriod !== "yesterday") && <div style={{ marginBottom: 32 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <SectionTitle>Revenue chart</SectionTitle>
          <RefreshBtn loading={chartLoading} fetchedAt={_chartCache[cacheKey]?.fetchedAt} onClick={() => fetchChart(unifiedPeriod, true)} />
        </div>
        <Card>
          {(chartLoading || !_chartCache[cacheKey]) && !chartData ? (
            <div style={{ padding: "32px 0", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>
              Loading…
            </div>
          ) : !chartData ? (
            <div style={{ padding: "24px 0", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>Failed to load</div>
          ) : (
            <div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginBottom: 20, paddingBottom: 16, borderBottom: "1px solid var(--line)" }}>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 28, fontWeight: 600 }}>{fmt$(chartData.total)}</span>
                <span style={{ fontSize: 12, color: "var(--muted)" }}>{chartData.day_count} days · {(chartData.days || []).reduce((s, d) => s + d.order_count, 0)} orders</span>
              </div>
              <div style={{ overflowX: "auto", paddingBottom: 8 }}>
                {(() => {
                  const isMonthly = /^\d{4}$/.test(unifiedPeriod);
                  return (
                    <div style={{ minWidth: !isMonthly ? Math.max(300, (chartData.days || []).length * 18) : 420 }}>
                      <RevenueBarChart
                        days={chartData.days || []}
                        mode={isMonthly ? "monthly" : "daily"}
                        year={chartData._year}
                      />
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
        </Card>
      </div>}

      </div>{/* end REVENUE TAB */}

      {/* ══ MENU & SERVICE TAB ═══════════════════════════════════════════════ */}
      <div style={{ display: analyticsTab === "menu" ? "block" : "none" }}>

      {/* ── Top dishes ── */}
      <div style={{ marginBottom: 32 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <SectionTitle>Top dishes</SectionTitle>
          <RefreshBtn loading={dishLoading} fetchedAt={_dishCache[cacheKey]?.fetchedAt} onClick={() => fetchDishes(unifiedPeriod, true)} />
        </div>
        <Card padded={false}>
          {(dishLoading || !_dishCache[cacheKey]) && !data ? (
            <div style={{ padding: "32px 20px", color: "var(--muted)", fontSize: 13 }}>Loading…</div>
          ) : topDishes.length === 0 ? (
            <div style={{ padding: "32px 20px", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>No data for this period</div>
          ) : (topN === 0 ? topDishes : topDishes.slice(0, topN)).map((dish, i, arr) => {
            const pct = topDishes[0].qty > 0 ? Math.round((dish.qty / topDishes[0].qty) * 100) : 0;
            const avgPrice = dish.qty > 0 ? dish.revenue / dish.qty : 0;
            return (
              <div key={dish.name} style={{ padding: "14px 20px", borderBottom: i < arr.length - 1 ? "1px solid var(--line)" : "none" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--muted)", width: 20, textAlign: "right" }}>#{i + 1}</span>
                    <span style={{ fontSize: 13, fontWeight: 500 }}>{dish.name}</span>
                  </div>
                  <div style={{ display: "flex", gap: 12, fontSize: 12, alignItems: "center" }}>
                    <span style={{ color: "var(--muted)" }}>×{dish.qty.toLocaleString()}</span>
                    <span style={{ color: "var(--muted)" }}>@ {fmt$(avgPrice)}</span>
                    <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{fmt$(dish.revenue)}</span>
                  </div>
                </div>
                <div style={{ height: 3, background: "var(--line)", borderRadius: 2, overflow: "hidden" }}>
                  <div style={{ height: "100%", width: pct + "%", background: "var(--fg)", borderRadius: 2 }} />
                </div>
              </div>
            );
          })}
        </Card>
      </div>

      {/* ── By service period ── */}
      {(() => {
        const PERIOD_TIMES = {
          "Breakfast":  "8:00–11:00 AM",
          "Lunch":      "11:00 AM–3:00 PM",
          "Dinner":     "3:00–9:00 PM",
          "Late Night": "9:00 PM–close",
        };
        const [expandedPeriod, setExpandedPeriod] = useState(null);
        const periodStats = data?.period_stats || {};

        return (
          <div style={{ marginBottom: 32 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <SectionTitle>By service period</SectionTitle>
            </div>
            <Card padded={false}>
              {(dishLoading || !_dishCache[cacheKey]) && !data ? (
                <div style={{ padding: "32px 20px", color: "var(--muted)", fontSize: 13 }}>Loading…</div>
              ) : Object.keys(byService).length === 0 ? (
                <div style={{ padding: "32px 20px", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>No data for this period</div>
              ) : (() => {
                const entries = Object.entries(byService).map(([svc, dishes]) => ({
                  svc,
                  dishes,
                  revenue: periodStats[svc]?.total_revenue ?? dishes.reduce((s, d) => s + d.revenue, 0),
                  orders:  periodStats[svc]?.total_orders ?? null,
                  qty: dishes.reduce((s, d) => s + d.qty, 0),
                })).sort((a, b) => b.revenue - a.revenue);
                const maxRev = entries[0]?.revenue || 1;
                return entries.map((row, i) => {
                  const isExpanded = expandedPeriod === row.svc;
                  const stats = periodStats[row.svc];
                  return (
                    <div key={row.svc} style={{ borderBottom: i < entries.length - 1 ? "1px solid var(--line)" : "none" }}>
                      {/* clickable header row */}
                      <div
                        onClick={() => setExpandedPeriod(isExpanded ? null : row.svc)}
                        style={{ padding: "14px 20px", cursor: "pointer" }}
                      >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                            <span style={{ fontSize: 13, fontWeight: 600 }}>{row.svc}</span>
                            <span style={{ fontSize: 11, color: "var(--muted)" }}>{PERIOD_TIMES[row.svc] || ""}</span>
                          </div>
                          <div style={{ display: "flex", gap: 16, fontSize: 12, alignItems: "center" }}>
                            {row.orders != null && <span style={{ color: "var(--muted)" }}>{row.orders} orders</span>}
                            <span style={{ color: "var(--muted)" }}>{row.qty.toLocaleString()} items</span>
                            <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{fmt$(row.revenue)}</span>
                            <span style={{ fontSize: 11, color: "var(--muted)" }}>{isExpanded ? "▲" : "▼"}</span>
                          </div>
                        </div>
                        <div style={{ height: 3, background: "var(--line)", borderRadius: 2, overflow: "hidden", marginBottom: isExpanded ? 0 : 12 }}>
                          <div style={{ height: "100%", width: Math.round((row.revenue / maxRev) * 100) + "%", background: "var(--fg)", borderRadius: 2 }} />
                        </div>
                        {!isExpanded && (
                          <div style={{ display: "flex", gap: 16, alignItems: "flex-start", marginTop: 12 }}>
                            {row.dishes.length >= 2 && <div style={{ flexShrink: 0, paddingTop: 4 }}><DonutChart dishes={row.dishes} size={72} /></div>}
                            <div style={{ flex: 1, minWidth: 0 }}>
                              {row.dishes.slice(0, 3).map((d, rank, arr) => {
                                const pct = Math.round((d.revenue / row.revenue) * 100);
                                const avgPrice = d.qty > 0 ? d.revenue / d.qty : 0;
                                return (
                                  <div key={d.name} style={{ display: "grid", gridTemplateColumns: "14px 1fr 36px 52px 64px 76px", alignItems: "center", gap: 6, marginBottom: rank < arr.length - 1 ? 5 : 0 }}>
                                    <span style={{ width: 7, height: 7, borderRadius: "50%", background: DONUT_COLORS[rank % DONUT_COLORS.length], justifySelf: "center" }} />
                                    <span style={{ fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.name}</span>
                                    <span style={{ fontSize: 11, color: "var(--muted)", textAlign: "right" }}>{pct}%</span>
                                    <span style={{ fontSize: 11, color: "var(--muted)", textAlign: "right" }}>×{d.qty}</span>
                                    <span style={{ fontSize: 11, color: "var(--muted)", textAlign: "right" }}>@ {fmt$(avgPrice)}</span>
                                    <span style={{ fontSize: 11, fontFamily: "var(--font-mono)", textAlign: "right", fontWeight: 500 }}>{fmt$(d.revenue)}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* expanded: golden hour + messiest + hour chart */}
                      {isExpanded && <PeriodHourDetail stats={stats} />}
                    </div>
                  );
                });
              })()}
            </Card>
          </div>
        );
      })()}

      </div>{/* end MENU TAB */}

      {/* ══ OPERATIONS TAB ═══════════════════════════════════════════════════ */}
      <div style={{ display: analyticsTab === "operations" ? "block" : "none" }}>

      {/* ── Order insights ── */}
      <div style={{ marginBottom: 32 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
            <SectionTitle>Order insights</SectionTitle>
            <RefreshBtn loading={insightLoading} fetchedAt={_insightCache[cacheKey]?.fetchedAt} onClick={() => fetchInsights(unifiedPeriod, true)} />
          </div>
          {(insightLoading || !_insightCache[cacheKey]) && !insightData ? (
            <div style={{ padding: "32px 0", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>Fetching from Toast…</div>
          ) : !insightData ? (
            <Card>
              <div style={{ padding: "28px 20px", textAlign: "center" }}>
                <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 12 }}>
                  Order insights not loaded for this period.
                </div>
                <button onClick={() => fetchInsights(unifiedPeriod, true)} style={{ padding: "7px 18px", borderRadius: 8, border: "1px solid var(--line)", background: "var(--fg)", color: "var(--bg)", fontFamily: "inherit", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                  Load now
                </button>
              </div>
            </Card>
          ) : (() => {
            // insightData is loaded
            const pmts  = insightData.payments || {};
            const srcs  = insightData.sources  || {};
            const tips  = insightData.tips     || {};
            const mods  = insightData.modifiers || {};

            const totalPmtAmt = Object.values(pmts).reduce((s, v) => s + v.amount, 0);
            const pmtEntries  = Object.entries(pmts).sort((a, b) => b[1].amount - a[1].amount);
            const srcEntries  = Object.entries(srcs).sort((a, b) => b[1].revenue - a[1].revenue);
            const totalSrcRev = srcEntries.reduce((s, [, v]) => s + v.revenue, 0);

            const InsightCard = ({ title, children }) => (
              <Card padded={false} style={{ flex: 1, minWidth: 220 }}>
                <div style={{ padding: "14px 20px 10px", borderBottom: "1px solid var(--line)", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--muted)" }}>{title}</div>
                <div style={{ padding: "12px 20px 14px" }}>{children}</div>
              </Card>
            );

            const PctBar = ({ pct, color }) => (
              <div style={{ height: 3, background: "var(--line)", borderRadius: 2, overflow: "hidden", marginTop: 4 }}>
                <div style={{ height: "100%", width: pct + "%", background: color || "var(--fg)", borderRadius: 2 }} />
              </div>
            );

            return (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>

                {/* 1. Payment breakdown */}
                <InsightCard title="Payment methods">
                  {pmtEntries.length === 0 ? <span style={{ color: "var(--muted)", fontSize: 12 }}>No data</span> : pmtEntries.map(([type, v]) => {
                    const pct = totalPmtAmt > 0 ? Math.round(v.amount / totalPmtAmt * 100) : 0;
                    return (
                      <div key={type} style={{ marginBottom: 10 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                          <span style={{ fontWeight: 500 }}>{type === "CREDIT" ? "Credit card" : type === "CASH" ? "Cash" : type}</span>
                          <span style={{ fontFamily: "var(--font-mono)" }}>{fmt$(v.amount)} <span style={{ color: "var(--muted)" }}>({pct}%)</span></span>
                        </div>
                        <PctBar pct={pct} />
                        {v.fees > 0 && <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 3 }}>Processing fees: {fmt$(v.fees)}</div>}
                      </div>
                    );
                  })}
                  {tips.total_fees > 0 && (
                    <div style={{ marginTop: 6, paddingTop: 8, borderTop: "1px solid var(--line)", fontSize: 11, color: "var(--muted)" }}>
                      Total card fees: <span style={{ fontFamily: "var(--font-mono)", color: "var(--fg)" }}>{fmt$(tips.total_fees)}</span>
                    </div>
                  )}
                </InsightCard>

                {/* 2. Order source */}
                <InsightCard title="Order source">
                  {srcEntries.length === 0 ? <span style={{ color: "var(--muted)", fontSize: 12 }}>No data</span> : srcEntries.map(([src, v]) => {
                    const pct = totalSrcRev > 0 ? Math.round(v.revenue / totalSrcRev * 100) : 0;
                    const label = src.length > 22 ? src.slice(0, 20) + "…" : src;
                    return (
                      <div key={src} style={{ marginBottom: 10 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                          <span style={{ fontWeight: 500 }}>{label}</span>
                          <span style={{ fontFamily: "var(--font-mono)" }}>{fmt$(v.revenue)} <span style={{ color: "var(--muted)" }}>({pct}%)</span></span>
                        </div>
                        <PctBar pct={pct} />
                        <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 3 }}>{v.count} orders</div>
                      </div>
                    );
                  })}
                </InsightCard>

                {/* 3. Tip rate */}
                <InsightCard title="Tips">
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: 26, fontWeight: 600, marginBottom: 4 }}>{tips.avg_pct ?? 0}%</div>
                  <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 12 }}>average tip rate</div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div>
                      <div style={{ fontSize: 11, color: "var(--muted)" }}>Total tips</div>
                      <div style={{ fontFamily: "var(--font-mono)", fontSize: 14, fontWeight: 500 }}>{fmt$(tips.total)}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: "var(--muted)" }}>Tipped orders</div>
                      <div style={{ fontFamily: "var(--font-mono)", fontSize: 14, fontWeight: 500 }}>
                        {tips.tipped_orders ?? 0} <span style={{ color: "var(--muted)", fontSize: 11 }}>/ {tips.total_orders ?? 0}</span>
                      </div>
                    </div>
                  </div>
                </InsightCard>

                {/* 4. Modifier / upsell rate */}
                <InsightCard title="Upsell rate">
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: 26, fontWeight: 600, marginBottom: 4 }}>{mods.attach_rate ?? 0}%</div>
                  <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 12 }}>of items have a modifier</div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div>
                      <div style={{ fontSize: 11, color: "var(--muted)" }}>Items w/ add-on</div>
                      <div style={{ fontFamily: "var(--font-mono)", fontSize: 14, fontWeight: 500 }}>{(mods.items_with_modifier ?? 0).toLocaleString()}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: "var(--muted)" }}>Total items</div>
                      <div style={{ fontFamily: "var(--font-mono)", fontSize: 14, fontWeight: 500 }}>{(mods.total_items ?? 0).toLocaleString()}</div>
                    </div>
                  </div>
                  <div style={{ marginTop: 10, fontSize: 11, color: "var(--muted)" }}>
                    {mods.attach_rate >= 40 ? "✓ Strong upsell performance" : mods.attach_rate >= 20 ? "Room to improve upselling" : "Low modifier attach — training opportunity"}
                  </div>
                </InsightCard>

              </div>
            );
          })()}
        </div>

      {/* ── 7-Day Forecast + Trend ── */}
      {(() => {
        const smart = _smartCache?.data;
        const forecast = smart?.forecast ?? [];
        const trend = smart?.trend_alert;
        const weeklyTotal = smart?.weekly_forecast_total;
        const bestDay = smart?.best_forecast_day;
        const maxRev = Math.max(...forecast.filter(x => x.predicted_revenue).map(x => x.predicted_revenue), 1);
        const today = new Date();
        const todayStr = `${String(today.getMonth()+1).padStart(2,"0")}-${String(today.getDate()).padStart(2,"0")}`;

        return (
          <div style={{ marginBottom: 32 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <SectionTitle sub="4-week rolling avg per weekday · excludes closed days">7-Day Revenue Forecast</SectionTitle>
              <RefreshBtn loading={smartLoading} fetchedAt={_smartCache?.fetchedAt} onClick={() => fetchSmart(true)} />
            </div>

            {/* Trend alert banner */}
            {trend?.triggered && (
              <div style={{ marginBottom: 12, padding: "10px 16px", borderRadius: 10, display: "flex", alignItems: "center", gap: 10,
                background: trend.direction === "up" ? "#f0fdf4" : "#fef2f2",
                border: `1px solid ${trend.direction === "up" ? "#bbf7d0" : "#fecaca"}`,
              }}>
                <span style={{ fontSize: 18 }}>{trend.direction === "up" ? "📈" : "⚠️"}</span>
                <div style={{ flex: 1 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: trend.direction === "up" ? "#15803d" : "#dc2626" }}>
                    {trend.message}
                  </span>
                  <span style={{ fontSize: 12, color: trend.direction === "up" ? "#16a34a" : "#dc2626", marginLeft: 10 }}>
                    Avg {fmt$(trend.last7_avg)}/day vs {fmt$(trend.prev7_avg)}/day prior
                  </span>
                </div>
                {trend.direction === "up" && (
                  <span style={{ fontSize: 11, color: "#16a34a", fontWeight: 600 }}>Keep it up!</span>
                )}
              </div>
            )}

            <Card>
              {smartLoading && !smart ? (
                <div style={{ padding: "40px 0", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>Loading forecast…</div>
              ) : forecast.length === 0 ? (
                <div style={{ padding: "32px 0", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>Not enough data yet — need at least 2 weeks of history</div>
              ) : (
                <div>
                  {/* Summary row */}
                  <div style={{ display: "flex", alignItems: "center", gap: 24, marginBottom: 20, paddingBottom: 16, borderBottom: "1px solid var(--line)" }}>
                    {weeklyTotal != null && (
                      <div>
                        <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 2 }}>Next 7 days projected</div>
                        <div style={{ fontFamily: "var(--font-mono)", fontSize: 24, fontWeight: 600 }}>{fmt$(weeklyTotal)}</div>
                      </div>
                    )}
                    {bestDay && (
                      <div style={{ paddingLeft: 24, borderLeft: "1px solid var(--line)" }}>
                        <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 2 }}>Best day this week</div>
                        <div style={{ fontSize: 14, fontWeight: 600 }}>{bestDay.day} <span style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: "#16a34a" }}>{fmt$(bestDay.predicted_revenue)}</span></div>
                      </div>
                    )}
                    {smart?.data_days != null && (
                      <div style={{ marginLeft: "auto", fontSize: 11, color: "var(--muted)" }}>{smart.data_days} days of history</div>
                    )}
                  </div>

                  {/* Bars */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 6 }}>
                    {forecast.map(f => {
                      const isClosed = f.closed;
                      const hasData = !isClosed && f.predicted_revenue != null;
                      const isBest = bestDay && f.date === bestDay.date;
                      const isFirst = f.date.slice(5) === todayStr; // tomorrow
                      const barH = hasData ? Math.max(Math.round((f.predicted_revenue / maxRev) * 80), 4) : 0;
                      return (
                        <div key={f.date} style={{ textAlign: "center" }}>
                          <div style={{ fontSize: 11, color: isBest ? "#16a34a" : "var(--muted)", marginBottom: 6, fontWeight: isBest ? 700 : 400 }}>
                            {f.day.slice(0, 3)}
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: 88, marginBottom: 6 }}>
                            {isClosed ? (
                              <div style={{ width: 28, height: 2, background: "var(--line)", borderRadius: 2, opacity: 0.4, marginBottom: 4 }} />
                            ) : (
                              <div style={{ position: "relative", width: "100%", display: "flex", justifyContent: "center" }}>
                                <div style={{ width: 32, height: barH, background: isBest ? "#16a34a" : "var(--fg)", borderRadius: "4px 4px 0 0", opacity: hasData ? (isBest ? 1 : 0.8) : 0.2 }} />
                              </div>
                            )}
                          </div>
                          <div style={{ fontFamily: "var(--font-mono)", fontSize: 11, fontWeight: 600, color: isClosed ? "var(--line)" : isBest ? "#16a34a" : "var(--fg)" }}>
                            {isClosed ? "Closed" : hasData ? fmt$(f.predicted_revenue) : "—"}
                          </div>
                          <div style={{ fontSize: 10, color: "var(--muted)", marginTop: 2 }}>{f.date.slice(5)}</div>
                          {isBest && <div style={{ fontSize: 9, color: "#16a34a", fontWeight: 700, marginTop: 1, textTransform: "uppercase", letterSpacing: "0.05em" }}>Best</div>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </Card>
          </div>
        );
      })()}

      {/* ── Day-of-Week Pattern + Staffing Signal ── */}
      {(() => {
        const smart = _smartCache?.data;
        const dow = smart?.dow_pattern ?? [];
        const openDow = dow.filter(d => !d.closed && d.avg_revenue != null);
        const maxAvg = Math.max(...openDow.map(d => d.avg_revenue), 1);
        // Use tighter bands: peak = top 20% of range, slow = bottom 35% of range
        const PEAK_THRESH = maxAvg * 0.82;
        const SLOW_THRESH = maxAvg * 0.65;

        // Staffing signals
        const staffSignal = (d) => {
          if (d.closed) return null;
          if (!d.avg_revenue) return null;
          if (d.avg_revenue >= PEAK_THRESH) return { label: "Full staff", color: "#16a34a" };
          if (d.avg_revenue <= SLOW_THRESH) return { label: "Lean", color: "#94a3b8" };
          return { label: "Normal", color: "var(--muted)" };
        };

        return (
          <div style={{ marginBottom: 32 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <SectionTitle sub="Historical avg revenue by weekday">Day-of-Week Pattern</SectionTitle>
            </div>
            <Card>
              {smartLoading && !smart ? (
                <div style={{ padding: "40px 0", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>Loading…</div>
              ) : dow.length === 0 ? (
                <div style={{ padding: "32px 0", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>Need more weeks of data</div>
              ) : (
                <div>
                  {/* Bars */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 6, marginBottom: 20 }}>
                    {dow.map(d => {
                      const isClosed = d.closed;
                      const hasData = !isClosed && d.avg_revenue != null;
                      const isPeak = hasData && d.avg_revenue >= PEAK_THRESH;
                      const isSlow = hasData && d.avg_revenue <= SLOW_THRESH;
                      const barH = hasData ? Math.max(Math.round((d.avg_revenue / maxAvg) * 80), 4) : 0;
                      const barColor = isPeak ? "#16a34a" : isSlow ? "#94a3b8" : "var(--fg)";
                      const signal = staffSignal(d);
                      return (
                        <div key={d.day} style={{ textAlign: "center" }}>
                          <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 6 }}>{d.day.slice(0, 3)}</div>
                          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: 88, marginBottom: 6 }}>
                            {isClosed ? (
                              <div style={{ width: 28, height: 2, background: "var(--line)", borderRadius: 2, opacity: 0.35 }} />
                            ) : (
                              <div style={{ width: 32, height: barH, background: barColor, borderRadius: "4px 4px 0 0", opacity: hasData ? 0.85 : 0.2 }} />
                            )}
                          </div>
                          <div style={{ fontFamily: "var(--font-mono)", fontSize: 11, fontWeight: 600, color: isClosed ? "var(--line)" : "var(--fg)" }}>
                            {isClosed ? "Closed" : hasData ? fmt$(d.avg_revenue) : "—"}
                          </div>
                          {signal && (
                            <div style={{ fontSize: 9, color: signal.color, fontWeight: 600, marginTop: 3, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                              {signal.label}
                            </div>
                          )}
                          {!isClosed && hasData && (
                            <div style={{ fontSize: 9, color: "var(--muted)", marginTop: 1 }}>n={d.sample_size}</div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Staffing summary insight */}
                  {openDow.length >= 3 && (() => {
                    const peakDays = dow.filter(d => !d.closed && d.avg_revenue >= PEAK_THRESH).map(d => d.day.slice(0, 3));
                    const leanDays = dow.filter(d => !d.closed && d.avg_revenue <= SLOW_THRESH).map(d => d.day.slice(0, 3));
                    const peakRevPct = openDow.length > 0
                      ? Math.round(openDow.filter(d => d.avg_revenue >= PEAK_THRESH).reduce((s, d) => s + d.avg_revenue, 0) / openDow.reduce((s, d) => s + d.avg_revenue, 0) * 100)
                      : 0;
                    return (
                      <div style={{ padding: "12px 16px", background: "var(--surface-2)", borderRadius: 8, display: "flex", gap: 24, flexWrap: "wrap" }}>
                        {peakDays.length > 0 && (
                          <div>
                            <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "#16a34a", marginBottom: 3 }}>Full staff needed</div>
                            <div style={{ fontSize: 13, fontWeight: 600 }}>{peakDays.join(" · ")}</div>
                            <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>{peakRevPct}% of weekly revenue</div>
                          </div>
                        )}
                        {leanDays.length > 0 && (
                          <div>
                            <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "#94a3b8", marginBottom: 3 }}>Can run lean</div>
                            <div style={{ fontSize: 13, fontWeight: 600 }}>{leanDays.join(" · ")}</div>
                            <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>Lower volume days</div>
                          </div>
                        )}
                        <div style={{ marginLeft: "auto" }}>
                          <div style={{ display: "flex", gap: 12, fontSize: 10, color: "var(--muted)", alignItems: "center" }}>
                            <span style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: "#16a34a", display: "inline-block" }} />Full staff</span>
                            <span style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: "var(--fg)", display: "inline-block", opacity: 0.85 }} />Normal</span>
                            <span style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: "#94a3b8", display: "inline-block" }} />Lean</span>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </Card>
          </div>
        );
      })()}

      {/* ── Fees & Platform Profitability ── */}
      {(() => {
        const smart = _smartCache?.data;
        const fees = smart?.processing_fees;
        const platform = smart?.platform_profit;
        // Classify sources: delivery platforms vs dine-in
        const isDelivery = (src) => ["Grubhub", "DoorDash", "Uber Eats", "Postmates", "Toast Online Ordering"].some(p => src.toLowerCase().includes(p.toLowerCase()));
        const SOURCE_COLORS = ["#18181b", "#52525b", "#a1a1aa", "#d4d4d8"];

        return (
          <div style={{ marginBottom: 32 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <SectionTitle sub={fees ? `${fees.month} data` : "Requires last-month order insights"}>Fees & Platform Revenue</SectionTitle>
              <RefreshBtn loading={smartLoading} fetchedAt={_smartCache?.fetchedAt} onClick={() => fetchSmart(true)} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              {/* Processing fees card */}
              <Card>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--muted)", marginBottom: 16 }}>Card Processing Fees</div>
                {smartLoading && !smart ? (
                  <div style={{ color: "var(--muted)", fontSize: 13 }}>Loading…</div>
                ) : !fees ? (
                  <div>
                    <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 12 }}>
                      Load last month's Order Insights to see fee data.
                    </div>
                    <button
                      onClick={() => {
                        const _now = new Date();
                        const _lm = new Date(_now.getFullYear(), _now.getMonth() - 1, 1);
                        const _lmKey = `${_lm.getFullYear()}-${String(_lm.getMonth() + 1).padStart(2, "0")}`;
                        fetchInsights(_lmKey, true);
                        fetchSmart(true);
                      }}
                      style={{ padding: "6px 14px", borderRadius: 7, border: "1px solid var(--line)", background: "var(--fg)", color: "var(--bg)", fontFamily: "inherit", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                    >
                      Load now
                    </button>
                  </div>
                ) : (
                  <div>
                    {/* Big number */}
                    <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 4 }}>
                      <span style={{ fontFamily: "var(--font-mono)", fontSize: 30, fontWeight: 700, color: "#dc2626" }}>{fmt$(fees.card_fees)}</span>
                      <span style={{ fontSize: 12, color: "var(--muted)" }}>last month</span>
                    </div>
                    {/* Annualized projection */}
                    {fees.annual_projection != null && (
                      <div style={{ marginBottom: 16, padding: "8px 12px", borderRadius: 7, background: "#fef2f2", border: "1px solid #fecaca" }}>
                        <span style={{ fontSize: 12, color: "#dc2626", fontWeight: 600 }}>~{fmt$(fees.annual_projection)}/year</span>
                        <span style={{ fontSize: 11, color: "#dc2626", marginLeft: 6 }}>projected in card fees</span>
                      </div>
                    )}
                    {/* By type */}
                    {Object.entries(fees.by_type).map(([type, amt]) => (
                      <div key={type} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, padding: "6px 0", borderTop: "1px solid var(--line)" }}>
                        <span style={{ color: "var(--muted)" }}>{type === "CREDIT" ? "Credit / debit" : type}</span>
                        <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{fmt$(amt)}</span>
                      </div>
                    ))}
                    <div style={{ marginTop: 14, padding: "10px 12px", background: "var(--surface-2)", borderRadius: 7, fontSize: 12, color: "var(--muted)", lineHeight: 1.5 }}>
                      <strong style={{ color: "var(--fg)" }}>Tip:</strong> A cash discount program (3% surcharge on cards) can offset most of this cost.
                    </div>
                  </div>
                )}
              </Card>

              {/* Revenue by source card */}
              <Card>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--muted)", marginBottom: 16 }}>Revenue by Order Source</div>
                {smartLoading && !smart ? (
                  <div style={{ color: "var(--muted)", fontSize: 13 }}>Loading…</div>
                ) : !platform ? (
                  <div style={{ fontSize: 13, color: "var(--muted)" }}>No source data — load Order Insights for last month</div>
                ) : (
                  <div>
                    {platform.sources.map((s, i) => {
                      const delivery = isDelivery(s.source);
                      return (
                        <div key={s.source} style={{ marginBottom: i < platform.sources.length - 1 ? 14 : 0 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                              <span style={{ fontSize: 12, fontWeight: 600 }}>{s.source}</span>
                              {delivery && (
                                <span style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", padding: "1px 6px", borderRadius: 10, background: "#fef3c7", color: "#b45309", border: "1px solid #fde68a" }}>3rd party</span>
                              )}
                            </div>
                            <div style={{ textAlign: "right" }}>
                              <span style={{ fontFamily: "var(--font-mono)", fontSize: 13, fontWeight: 700 }}>{fmt$(s.revenue)}</span>
                              <span style={{ fontSize: 11, color: "var(--muted)", marginLeft: 6 }}>{s.revenue_pct}%</span>
                            </div>
                          </div>
                          <div style={{ height: 5, borderRadius: 3, background: "var(--line)", overflow: "hidden" }}>
                            <div style={{ height: "100%", width: `${s.revenue_pct}%`, background: delivery ? "#f59e0b" : SOURCE_COLORS[i % SOURCE_COLORS.length], borderRadius: 3 }} />
                          </div>
                          <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 3 }}>{s.order_count} orders{delivery ? " — ~25–30% commission to platform" : ""}</div>
                        </div>
                      );
                    })}
                    {/* Delivery insight callout */}
                    {platform.sources.some(s => isDelivery(s.source)) && (
                      <div style={{ marginTop: 16, padding: "10px 12px", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 8, fontSize: 12, color: "#b45309", lineHeight: 1.5 }}>
                        <strong>3rd-party platforms take ~25–30% commission</strong> on top of card fees.
                        Shifting online orders to your own Toast Online link keeps that revenue in-house.
                      </div>
                    )}
                  </div>
                )}
              </Card>
            </div>
          </div>
        );
      })()}

      </div>{/* end OPERATIONS TAB */}

      {/* ══ CHANNELS TAB ═════════════════════════════════════════════════════ */}
      <div style={{ display: analyticsTab === "channels" ? "block" : "none" }}>

      <PageHeader title="Channel Analytics" sub="How revenue is distributed across DoorDash, Uber Eats, dine-in, and more" />

      {/* ── Channel sub-tab bar ── */}
      {(() => {
        const CTABS = [
          { k: "overview",   label: "Overview" },
          { k: "discounts",  label: "Discounts" },
          { k: "modifiers",  label: "Modifiers" },
          { k: "items",      label: "Items by Channel" },
          { k: "peaks",      label: "Peak Hours" },
          { k: "tax",        label: "Tax" },
        ];
        return (
          <div style={{ display: "flex", gap: 2, marginBottom: 28, borderBottom: "1px solid var(--line)", paddingBottom: 0 }}>
            {CTABS.map(t => (
              <button key={t.k} onClick={() => setChannelTab(t.k)} style={{
                padding: "7px 14px", background: "transparent", border: 0, borderBottom: channelTab === t.k ? "2px solid var(--fg)" : "2px solid transparent",
                marginBottom: -1, cursor: "pointer", fontFamily: "inherit", fontSize: 12, fontWeight: channelTab === t.k ? 700 : 400,
                color: channelTab === t.k ? "var(--fg)" : "var(--muted)",
              }}>{t.label}</button>
            ))}
          </div>
        );
      })()}

      {/* ── Overview: Platform breakdown + commission + avg ticket + void rate ── */}
      <div style={{ display: channelTab === "overview" ? "block" : "none" }}>
      {(() => {
        const deep = _ordersDeepCache[cacheKey]?.data;
        const platforms = deep?.platform_breakdown || [];
        const totalCommission = deep?.total_commission_est || 0;
        const PLATFORM_COLORS = { "In Store": "#18181b", "DoorDash": "#ef4444", "Uber Eats": "#000000", "Kiosk": "#6366f1", "Toast Pickup App": "#0ea5e9" };
        const isThirdParty = (p) => ["DoorDash", "Uber Eats", "Grubhub", "Postmates"].includes(p);
        const thirdPartyRevenue = platforms.filter(p => isThirdParty(p.platform)).reduce((s, p) => s + p.revenue, 0);
        const thirdPartyCommission = platforms.filter(p => isThirdParty(p.platform)).reduce((s, p) => s + (p.commission_est ?? 0), 0);

        return ordersDeepLoading && !deep ? (
          <Card><div style={{ color: "var(--muted)", fontSize: 13 }}>Loading…</div></Card>
        ) : !platforms.length ? (
          <Card><div style={{ fontSize: 13, color: "var(--muted)" }}>No channel data for this period</div></Card>
        ) : (
          <div>
            {/* Summary row */}
            {thirdPartyRevenue > 0 && (
              <div style={{ marginBottom: 20, padding: "14px 18px", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 10, display: "flex", gap: 32, alignItems: "center", flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "#b45309", marginBottom: 2 }}>3rd-party revenue</div>
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: 22, fontWeight: 700, color: "#b45309" }}>${thirdPartyRevenue.toFixed(2)}</div>
                </div>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "#dc2626", marginBottom: 2 }}>Est. commission paid (~27%)</div>
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: 22, fontWeight: 700, color: "#dc2626" }}>${thirdPartyCommission.toFixed(2)}</div>
                </div>
                <div style={{ fontSize: 12, color: "#92400e", maxWidth: 280, lineHeight: 1.5 }}>
                  Shifting these orders to your own Toast Online link would save ~${thirdPartyCommission.toFixed(0)}.
                </div>
              </div>
            )}

            {/* Platform cards */}
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(platforms.length, 3)}, 1fr)`, gap: 16, marginBottom: 24 }}>
              {platforms.map(p => (
                <Card key={p.platform}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>{p.platform}</div>
                    <div style={{ display: "flex", gap: 6 }}>
                      {isThirdParty(p.platform) && <span style={{ fontSize: 9, padding: "2px 6px", borderRadius: 8, background: "#fef3c7", color: "#b45309", border: "1px solid #fde68a", fontWeight: 700 }}>3P</span>}
                      {(p.void_rate ?? 0) > 0 && <span style={{ fontSize: 9, padding: "2px 6px", borderRadius: 8, background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca", fontWeight: 700 }}>{p.void_rate}% void</span>}
                    </div>
                  </div>
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: 26, fontWeight: 700, marginBottom: 4 }}>${p.revenue.toFixed(2)}</div>
                  <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 12 }}>{p.revenue_pct}% of revenue · {p.orders} orders</div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, paddingTop: 10, borderTop: "1px solid var(--line)" }}>
                    <div>
                      <div style={{ fontSize: 10, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Avg ticket</div>
                      <div style={{ fontFamily: "var(--font-mono)", fontSize: 14, fontWeight: 600 }}>${(p.avg_ticket ?? 0).toFixed(2)}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 10, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Tips</div>
                      <div style={{ fontFamily: "var(--font-mono)", fontSize: 14, fontWeight: 600, color: "#16a34a" }}>${p.tips.toFixed(2)}</div>
                    </div>
                    {(p.commission_est ?? 0) > 0 && (
                      <div style={{ gridColumn: "1 / -1" }}>
                        <div style={{ fontSize: 10, color: "#dc2626", textTransform: "uppercase", letterSpacing: "0.05em" }}>Est. commission</div>
                        <div style={{ fontFamily: "var(--font-mono)", fontSize: 14, fontWeight: 600, color: "#dc2626" }}>${(p.commission_est ?? 0).toFixed(2)}</div>
                      </div>
                    )}
                  </div>
                </Card>
              ))}
            </div>

            {/* Revenue bar chart */}
            <Card>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 14, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Revenue share</div>
              {platforms.map(p => (
                <div key={p.platform} style={{ marginBottom: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
                    <span style={{ fontWeight: 600 }}>{p.platform}</span>
                    <span style={{ fontFamily: "var(--font-mono)" }}>${p.revenue.toFixed(2)} <span style={{ color: "var(--muted)" }}>({p.revenue_pct}%)</span></span>
                  </div>
                  <div style={{ height: 7, borderRadius: 4, background: "var(--line)", overflow: "hidden" }}>
                    <div style={{ height: "100%", width: `${p.revenue_pct}%`, background: PLATFORM_COLORS[p.platform] || "#71717a", borderRadius: 4 }} />
                  </div>
                </div>
              ))}
            </Card>
          </div>
        );
      })()}
      </div>{/* end overview sub-tab */}

      {/* ── Discounts ── */}
      <div style={{ display: channelTab === "discounts" ? "block" : "none" }}>
      {(() => {
        const deep = _ordersDeepCache[cacheKey]?.data;
        const disc = deep?.discounts;
        return ordersDeepLoading && !deep ? (
          <Card><div style={{ color: "var(--muted)", fontSize: 13 }}>Loading…</div></Card>
        ) : !disc || !disc.items.length ? (
          <Card><div style={{ fontSize: 13, color: "var(--muted)" }}>No discounts applied in this period</div></Card>
        ) : (
          <Card>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 20 }}>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 28, fontWeight: 700, color: "#dc2626" }}>${disc.total.toFixed(2)}</span>
              <span style={{ fontSize: 12, color: "var(--muted)" }}>total discounted this period</span>
            </div>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--line)" }}>
                  {["Discount type", "Times used", "Total $"].map(h => (
                    <th key={h} style={{ textAlign: "left", fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em", paddingBottom: 8, paddingRight: 16 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {disc.items.map(d => (
                  <tr key={d.name} style={{ borderBottom: "1px solid var(--line)" }}>
                    <td style={{ padding: "10px 16px 10px 0", fontSize: 13, fontWeight: 500 }}>{d.name === "Unknown" ? "Untracked" : d.name}</td>
                    <td style={{ padding: "10px 16px 10px 0", fontFamily: "var(--font-mono)", fontSize: 13 }}>{d.count}×</td>
                    <td style={{ padding: "10px 0", fontFamily: "var(--font-mono)", fontSize: 13, fontWeight: 600, color: "#dc2626" }}>${d.total.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {disc.items.some(d => d.name === "Unknown") && (
              <div style={{ marginTop: 12, fontSize: 12, color: "var(--muted)" }}>"Untracked" = discount applied without a named type in Toast.</div>
            )}
          </Card>
        );
      })()}
      </div>{/* end discounts sub-tab */}

      {/* ── Modifiers ── */}
      <div style={{ display: channelTab === "modifiers" ? "block" : "none" }}>
      {(() => {
        const deep = _ordersDeepCache[cacheKey]?.data;
        const mods = deep?.top_modifiers || [];
        const maxCount = mods[0]?.count || 1;
        const activeMod = mods.find(m => m.name === selectedModifier);
        return ordersDeepLoading && !deep ? (
          <Card><div style={{ color: "var(--muted)", fontSize: 13 }}>Loading…</div></Card>
        ) : !mods.length ? (
          <Card><div style={{ fontSize: 13, color: "var(--muted)" }}>No modifier data for this period</div></Card>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: activeMod ? "1fr 1fr" : "1fr", gap: 16 }}>
            <Card>
              <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 12 }}>Click a modifier to see which dishes it's applied to</div>
              {mods.map(m => (
                <button key={m.name} onClick={() => setSelectedModifier(prev => prev === m.name ? null : m.name)} style={{
                  display: "flex", alignItems: "center", gap: 8, width: "100%", padding: "7px 8px", marginBottom: 4,
                  borderRadius: 7, border: "1px solid", borderColor: selectedModifier === m.name ? "var(--fg)" : "transparent",
                  background: selectedModifier === m.name ? "var(--surface-2)" : "transparent", cursor: "pointer", textAlign: "left",
                }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: selectedModifier === m.name ? 700 : 500, marginBottom: 3 }}>{m.name}</div>
                    <div style={{ height: 4, borderRadius: 2, background: "var(--line)", overflow: "hidden" }}>
                      <div style={{ height: "100%", width: `${(m.count / maxCount) * 100}%`, background: selectedModifier === m.name ? "var(--fg)" : "#71717a", borderRadius: 2 }} />
                    </div>
                  </div>
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: 13, fontWeight: 700, minWidth: 32, textAlign: "right" }}>{m.count}×</div>
                </button>
              ))}
            </Card>
            {activeMod && (
              <Card>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>{activeMod.name}</div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>Dishes this modifier was applied to</div>
                  </div>
                  <button onClick={() => setSelectedModifier(null)} style={{ background: "transparent", border: 0, cursor: "pointer", color: "var(--muted)", fontSize: 16, padding: 2 }}>✕</button>
                </div>
                {activeMod.dishes.map((d, i) => {
                  const maxD = activeMod.dishes[0]?.count || 1;
                  return (
                    <div key={d.name} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 0", borderBottom: i < activeMod.dishes.length - 1 ? "1px solid var(--line)" : "none" }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: i === 0 ? 700 : 400 }}>{d.name}</div>
                        <div style={{ height: 4, borderRadius: 2, background: "var(--line)", overflow: "hidden", marginTop: 3 }}>
                          <div style={{ height: "100%", width: `${(d.count / maxD) * 100}%`, background: "var(--fg)", borderRadius: 2 }} />
                        </div>
                      </div>
                      <div style={{ fontFamily: "var(--font-mono)", fontSize: 13, fontWeight: 700, minWidth: 32, textAlign: "right" }}>{d.count}×</div>
                    </div>
                  );
                })}
                <div style={{ marginTop: 14, fontSize: 11, color: "var(--muted)" }}>{activeMod.count} total uses across {activeMod.dishes.length} dish{activeMod.dishes.length !== 1 ? "es" : ""}</div>
              </Card>
            )}
          </div>
        );
      })()}
      </div>{/* end modifiers sub-tab */}

      {/* ── Items by Channel ── */}
      <div style={{ display: channelTab === "items" ? "block" : "none" }}>
      {(() => {
        const deep = _ordersDeepCache[cacheKey]?.data;
        const byPlatform = deep?.items_by_platform || {};
        const platformKeys = Object.keys(byPlatform);
        return ordersDeepLoading && !deep ? (
          <Card><div style={{ color: "var(--muted)", fontSize: 13 }}>Loading…</div></Card>
        ) : !platformKeys.length ? (
          <Card><div style={{ fontSize: 13, color: "var(--muted)" }}>No data for this period</div></Card>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(platformKeys.length, 3)}, 1fr)`, gap: 16 }}>
            {platformKeys.map(platform => {
              const items = byPlatform[platform];
              const maxQty = items[0]?.qty || 1;
              return (
                <Card key={platform}>
                  <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--muted)", marginBottom: 12 }}>{platform}</div>
                  {items.map((item, i) => (
                    <div key={item.name} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderBottom: i < items.length - 1 ? "1px solid var(--line)" : "none" }}>
                      <div style={{ flex: 1, fontSize: 12, fontWeight: i === 0 ? 600 : 400 }}>{item.name}</div>
                      <div style={{ fontFamily: "var(--font-mono)", fontSize: 12, fontWeight: 700 }}>{item.qty}×</div>
                      <div style={{ width: 48, height: 4, borderRadius: 2, background: "var(--line)", overflow: "hidden" }}>
                        <div style={{ height: "100%", width: `${(item.qty / maxQty) * 100}%`, background: "var(--fg)", borderRadius: 2 }} />
                      </div>
                    </div>
                  ))}
                </Card>
              );
            })}
          </div>
        );
      })()}
      </div>{/* end items sub-tab */}

      {/* ── Peak Hours ── */}
      <div style={{ display: channelTab === "peaks" ? "block" : "none" }}>
      {(() => {
        const deep = _ordersDeepCache[cacheKey]?.data;
        const peakHours = deep?.peak_hours || {};
        const platforms = Object.keys(peakHours);
        return ordersDeepLoading && !deep ? (
          <Card><div style={{ color: "var(--muted)", fontSize: 13 }}>Loading…</div></Card>
        ) : !platforms.length ? (
          <Card><div style={{ fontSize: 13, color: "var(--muted)" }}>No hour data for this period</div></Card>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {platforms.map(platform => {
              const hours = peakHours[platform];
              if (!hours.length) return null;
              const maxOrders = Math.max(...hours.map(h => h.orders));
              const peakHour = hours.reduce((a, b) => a.orders >= b.orders ? a : b);
              return (
                <Card key={platform}>
                  <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 16 }}>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>{platform}</div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>Peak: <strong style={{ color: "var(--fg)" }}>{peakHour.label}</strong> · {peakHour.orders} orders · ${peakHour.revenue.toFixed(2)}</div>
                  </div>
                  <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 72 }}>
                    {hours.map(h => {
                      const barH = maxOrders > 0 ? Math.max(4, Math.round((h.orders / maxOrders) * 72)) : 4;
                      const isPeak = h.label === peakHour.label;
                      return (
                        <div key={h.hour} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center" }} title={`${h.label}: ${h.orders} orders · $${h.revenue.toFixed(2)}`}>
                          <div style={{ width: "100%", height: barH, borderRadius: "3px 3px 0 0", background: isPeak ? "var(--fg)" : "var(--surface-2)", border: isPeak ? "none" : "1px solid var(--line)", boxSizing: "border-box" }} />
                        </div>
                      );
                    })}
                  </div>
                  <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
                    {hours.map(h => (
                      <div key={h.hour} style={{ flex: 1, textAlign: "center", fontSize: 9, color: h.label === peakHour.label ? "var(--fg)" : "var(--muted)", fontWeight: h.label === peakHour.label ? 700 : 400 }}>
                        {h.label}
                      </div>
                    ))}
                  </div>
                </Card>
              );
            })}
          </div>
        );
      })()}
      </div>{/* end peaks sub-tab */}

      {/* ── Tax ── */}
      <div style={{ display: channelTab === "tax" ? "block" : "none" }}>
      {(() => {
        const deep = _ordersDeepCache[cacheKey]?.data;
        const tax = deep?.tax;
        return ordersDeepLoading && !deep ? (
          <Card><div style={{ color: "var(--muted)", fontSize: 13 }}>Loading…</div></Card>
        ) : !tax ? (
          <Card><div style={{ fontSize: 13, color: "var(--muted)" }}>No tax data for this period</div></Card>
        ) : (
          <Card>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 20 }}>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 28, fontWeight: 700 }}>${tax.total.toFixed(2)}</span>
              <span style={{ fontSize: 12, color: "var(--muted)" }}>total tax collected</span>
            </div>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--line)" }}>
                  {["Jurisdiction", "Amount", "% of tax"].map(h => (
                    <th key={h} style={{ textAlign: "left", fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em", paddingBottom: 8, paddingRight: 16 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tax.by_jurisdiction.map(j => (
                  <tr key={j.name} style={{ borderBottom: "1px solid var(--line)" }}>
                    <td style={{ padding: "10px 16px 10px 0", fontSize: 13 }}>{j.name}</td>
                    <td style={{ padding: "10px 16px 10px 0", fontFamily: "var(--font-mono)", fontSize: 13, fontWeight: 600 }}>${j.amount.toFixed(2)}</td>
                    <td style={{ padding: "10px 0", fontSize: 12, color: "var(--muted)" }}>{tax.total > 0 ? ((j.amount / tax.total) * 100).toFixed(1) : 0}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ marginTop: 12, padding: "8px 12px", background: "var(--surface-2)", borderRadius: 7, fontSize: 12, color: "var(--muted)" }}>
              Marketplace Facilitator taxes (DoorDash/Uber Eats) are collected and remitted by the platform.
            </div>
          </Card>
        );
      })()}
      </div>{/* end tax sub-tab */}

      </div>{/* end CHANNELS TAB */}

      {/* OLD orders-deep block removed — replaced by CHANNELS TAB above */}
      {false && (() => {
        const deep = _ordersDeepCache[cacheKey]?.data;
        const platforms = deep?.platform_breakdown || [];
        const PLATFORM_COLORS = { "In Store": "#18181b", "DoorDash": "#ef4444", "Uber Eats": "#000000", "Kiosk": "#6366f1", "Toast Pickup App": "#0ea5e9" };
        const isThirdParty = (p) => ["DoorDash", "Uber Eats", "Grubhub", "Postmates"].includes(p);

        return (
          <div style={{ marginBottom: 32 }}>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>Platform Breakdown</div>
            <Card>
              {ordersDeepLoading && !deep ? (
                <div style={{ color: "var(--muted)", fontSize: 13 }}>Loading…</div>
              ) : !platforms.length ? (
                <div style={{ fontSize: 13, color: "var(--muted)" }}>No orders data for this period</div>
              ) : (
                <div>
                  <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(platforms.length, 5)}, 1fr)`, gap: 16, marginBottom: 20, paddingBottom: 20, borderBottom: "1px solid var(--line)" }}>
                    {platforms.map(p => (
                      <div key={p.platform} style={{ textAlign: "center" }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>
                          {p.platform}
                          {isThirdParty(p.platform) && <span style={{ marginLeft: 4, fontSize: 9, padding: "1px 5px", borderRadius: 8, background: "#fef3c7", color: "#b45309", border: "1px solid #fde68a" }}>3P</span>}
                        </div>
                        <div style={{ fontFamily: "var(--font-mono)", fontSize: 20, fontWeight: 700 }}>${p.revenue.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                        <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>{p.revenue_pct}% · {p.orders} orders</div>
                        <div style={{ fontSize: 11, color: "#16a34a", marginTop: 1 }}>Tips: ${p.tips.toFixed(2)}</div>
                      </div>
                    ))}
                  </div>
                  {platforms.map(p => (
                    <div key={p.platform} style={{ marginBottom: 10 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 3 }}>
                        <span style={{ fontWeight: 600 }}>{p.platform}</span>
                        <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>${p.revenue.toFixed(2)}</span>
                      </div>
                      <div style={{ height: 6, borderRadius: 3, background: "var(--line)", overflow: "hidden" }}>
                        <div style={{ height: "100%", width: `${p.revenue_pct}%`, background: PLATFORM_COLORS[p.platform] || "#71717a", borderRadius: 3, transition: "width 0.4s ease" }} />
                      </div>
                    </div>
                  ))}
                  {platforms.some(p => isThirdParty(p.platform)) && (
                    <div style={{ marginTop: 16, padding: "10px 12px", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 8, fontSize: 12, color: "#b45309", lineHeight: 1.5 }}>
                      <strong>3rd-party delivery</strong> ({platforms.filter(p => isThirdParty(p.platform)).map(p => p.platform).join(", ")}) accounts for {platforms.filter(p => isThirdParty(p.platform)).reduce((s, p) => s + p.revenue_pct, 0).toFixed(1)}% of revenue. These platforms charge ~25–30% commission per order.
                    </div>
                  )}
                </div>
              )}
            </Card>
          </div>
        );
      })()}

      {/* ── Discount Tracking ── */}
      {(() => {
        const deep = _ordersDeepCache[cacheKey]?.data;
        const disc = deep?.discounts;

        return (
          <div style={{ marginBottom: 32 }}>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>Discount Tracking</div>
            <Card>
              {ordersDeepLoading && !deep ? (
                <div style={{ color: "var(--muted)", fontSize: 13 }}>Loading…</div>
              ) : !disc || !disc.items.length ? (
                <div style={{ fontSize: 13, color: "var(--muted)" }}>No discounts applied in this period</div>
              ) : (
                <div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 20 }}>
                    <span style={{ fontFamily: "var(--font-mono)", fontSize: 28, fontWeight: 700, color: "#dc2626" }}>${disc.total.toFixed(2)}</span>
                    <span style={{ fontSize: 12, color: "var(--muted)" }}>total discounted</span>
                  </div>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ borderBottom: "1px solid var(--line)" }}>
                        {["Discount Type", "Times Used", "Total $"].map(h => (
                          <th key={h} style={{ textAlign: "left", fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em", paddingBottom: 8, paddingRight: 16 }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {disc.items.map(d => (
                        <tr key={d.name} style={{ borderBottom: "1px solid var(--line)" }}>
                          <td style={{ padding: "8px 16px 8px 0", fontSize: 13, fontWeight: 500 }}>{d.name === "Unknown" ? "Untracked discount" : d.name}</td>
                          <td style={{ padding: "8px 16px 8px 0", fontFamily: "var(--font-mono)", fontSize: 13 }}>{d.count}×</td>
                          <td style={{ padding: "8px 0", fontFamily: "var(--font-mono)", fontSize: 13, fontWeight: 600, color: "#dc2626" }}>${d.total.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {disc.items.some(d => d.name === "Unknown") && (
                    <div style={{ marginTop: 12, fontSize: 12, color: "var(--muted)" }}>"Untracked discount" = applied without selecting a named type in Toast.</div>
                  )}
                </div>
              )}
            </Card>
          </div>
        );
      })()}

      {/* ── Modifier Analytics — clickable drill-down ── */}
      {(() => {
        const deep = _ordersDeepCache[cacheKey]?.data;
        const mods = deep?.top_modifiers || [];
        const maxCount = mods[0]?.count || 1;
        const activeMod = mods.find(m => m.name === selectedModifier);

        return (
          <div style={{ marginBottom: 32 }}>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>Modifier Analytics</div>
            <div style={{ display: "grid", gridTemplateColumns: activeMod ? "1fr 1fr" : "1fr", gap: 16 }}>
              {/* Modifier list */}
              <Card>
                <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 12 }}>Click a modifier to see which dishes it's applied to</div>
                {ordersDeepLoading && !deep ? (
                  <div style={{ color: "var(--muted)", fontSize: 13 }}>Loading…</div>
                ) : !mods.length ? (
                  <div style={{ fontSize: 13, color: "var(--muted)" }}>No modifier data for this period</div>
                ) : (
                  <div>
                    {mods.map(m => (
                      <button
                        key={m.name}
                        onClick={() => setSelectedModifier(prev => prev === m.name ? null : m.name)}
                        style={{
                          display: "flex", alignItems: "center", gap: 8, width: "100%", padding: "7px 8px",
                          marginBottom: 4, borderRadius: 7, border: "1px solid",
                          borderColor: selectedModifier === m.name ? "var(--fg)" : "transparent",
                          background: selectedModifier === m.name ? "var(--surface-2)" : "transparent",
                          cursor: "pointer", textAlign: "left",
                        }}
                      >
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 13, fontWeight: selectedModifier === m.name ? 700 : 500, color: "var(--fg)", marginBottom: 3 }}>{m.name}</div>
                          <div style={{ height: 4, borderRadius: 2, background: "var(--line)", overflow: "hidden" }}>
                            <div style={{ height: "100%", width: `${(m.count / maxCount) * 100}%`, background: selectedModifier === m.name ? "var(--fg)" : "#71717a", borderRadius: 2 }} />
                          </div>
                        </div>
                        <div style={{ fontFamily: "var(--font-mono)", fontSize: 13, fontWeight: 700, minWidth: 32, textAlign: "right", color: "var(--fg)" }}>{m.count}×</div>
                      </button>
                    ))}
                  </div>
                )}
              </Card>

              {/* Drill-down panel — dishes that received the selected modifier */}
              {activeMod && (
                <Card>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "var(--fg)" }}>{activeMod.name}</div>
                      <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>Dishes this modifier was applied to</div>
                    </div>
                    <button onClick={() => setSelectedModifier(null)} style={{ background: "transparent", border: 0, cursor: "pointer", color: "var(--muted)", fontSize: 16, lineHeight: 1, padding: 2 }}>✕</button>
                  </div>
                  {activeMod.dishes.length === 0 ? (
                    <div style={{ fontSize: 13, color: "var(--muted)" }}>No dish data</div>
                  ) : (() => {
                    const maxDish = activeMod.dishes[0]?.count || 1;
                    return activeMod.dishes.map((d, i) => (
                      <div key={d.name} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 0", borderBottom: i < activeMod.dishes.length - 1 ? "1px solid var(--line)" : "none" }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 13, fontWeight: i === 0 ? 700 : 400 }}>{d.name}</div>
                          <div style={{ height: 4, borderRadius: 2, background: "var(--line)", overflow: "hidden", marginTop: 3 }}>
                            <div style={{ height: "100%", width: `${(d.count / maxDish) * 100}%`, background: "var(--fg)", borderRadius: 2 }} />
                          </div>
                        </div>
                        <div style={{ fontFamily: "var(--font-mono)", fontSize: 13, fontWeight: 700, minWidth: 32, textAlign: "right" }}>{d.count}×</div>
                      </div>
                    ));
                  })()}
                  <div style={{ marginTop: 16, fontSize: 11, color: "var(--muted)" }}>
                    {activeMod.count} total uses across {activeMod.dishes.length} dish{activeMod.dishes.length !== 1 ? "es" : ""}
                  </div>
                </Card>
              )}
            </div>
          </div>
        );
      })()}

      {/* ── Top Items by Platform ── */}
      {(() => {
        const deep = _ordersDeepCache[cacheKey]?.data;
        const byPlatform = deep?.items_by_platform || {};
        const platformKeys = Object.keys(byPlatform);

        return (
          <div style={{ marginBottom: 32 }}>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>Top Items by Platform</div>
            {ordersDeepLoading && !deep ? (
              <Card><div style={{ color: "var(--muted)", fontSize: 13 }}>Loading…</div></Card>
            ) : !platformKeys.length ? (
              <Card><div style={{ fontSize: 13, color: "var(--muted)" }}>No data for this period</div></Card>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(platformKeys.length, 3)}, 1fr)`, gap: 16 }}>
                {platformKeys.map(platform => {
                  const items = byPlatform[platform];
                  const maxQty = items[0]?.qty || 1;
                  return (
                    <Card key={platform}>
                      <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--muted)", marginBottom: 12 }}>{platform}</div>
                      {items.map((item, i) => (
                        <div key={item.name} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 0", borderBottom: i < items.length - 1 ? "1px solid var(--line)" : "none" }}>
                          <div style={{ flex: 1, fontSize: 12, fontWeight: i === 0 ? 600 : 400 }}>{item.name}</div>
                          <div style={{ fontFamily: "var(--font-mono)", fontSize: 12, fontWeight: 700 }}>{item.qty}×</div>
                          <div style={{ width: 48, height: 4, borderRadius: 2, background: "var(--line)", overflow: "hidden" }}>
                            <div style={{ height: "100%", width: `${(item.qty / maxQty) * 100}%`, background: "var(--fg)", borderRadius: 2 }} />
                          </div>
                        </div>
                      ))}
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* ── Tax Report ── */}
      {(() => {
        const deep = _ordersDeepCache[cacheKey]?.data;
        const tax = deep?.tax;

        return (
          <div style={{ marginBottom: 32 }}>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>Tax Report</div>
            <Card>
              {ordersDeepLoading && !deep ? (
                <div style={{ color: "var(--muted)", fontSize: 13 }}>Loading…</div>
              ) : !tax ? (
                <div style={{ fontSize: 13, color: "var(--muted)" }}>No tax data for this period</div>
              ) : (
                <div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 20 }}>
                    <span style={{ fontFamily: "var(--font-mono)", fontSize: 28, fontWeight: 700 }}>${tax.total.toFixed(2)}</span>
                    <span style={{ fontSize: 12, color: "var(--muted)" }}>total tax collected</span>
                  </div>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ borderBottom: "1px solid var(--line)" }}>
                        {["Jurisdiction", "Amount", "% of Tax"].map(h => (
                          <th key={h} style={{ textAlign: "left", fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em", paddingBottom: 8, paddingRight: 16 }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {tax.by_jurisdiction.map(j => (
                        <tr key={j.name} style={{ borderBottom: "1px solid var(--line)" }}>
                          <td style={{ padding: "8px 16px 8px 0", fontSize: 13 }}>{j.name}</td>
                          <td style={{ padding: "8px 16px 8px 0", fontFamily: "var(--font-mono)", fontSize: 13, fontWeight: 600 }}>${j.amount.toFixed(2)}</td>
                          <td style={{ padding: "8px 0", fontSize: 12, color: "var(--muted)" }}>{tax.total > 0 ? ((j.amount / tax.total) * 100).toFixed(1) : 0}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div style={{ marginTop: 12, padding: "8px 12px", background: "var(--surface-2)", borderRadius: 7, fontSize: 12, color: "var(--muted)" }}>
                    "Marketplace Facilitator" taxes on DoorDash/Uber Eats are collected and remitted by the platform, not the restaurant.
                  </div>
                </div>
              )}
            </Card>
          </div>
        );
      })()}
    </div>
  );
}

// ─── MENU RECIPE HELPERS ──────────────────────────────────────────────────
function loadRecipes() {
  try { return JSON.parse(localStorage.getItem("menu_recipes")) || {}; } catch { return {}; }
}
function saveRecipes(r) { localStorage.setItem("menu_recipes", JSON.stringify(r)); }
export function hasRecipes() { return Object.keys(loadRecipes()).length > 0; }

// Global ingredient pool — all ingredient names ever entered, for autocomplete
function loadIngPool() {
  try { return JSON.parse(localStorage.getItem("ing_pool")) || []; } catch { return []; }
}
function addToIngPool(name) {
  const pool = loadIngPool();
  if (!pool.includes(name)) { pool.push(name); pool.sort(); localStorage.setItem("ing_pool", JSON.stringify(pool)); }
}

// Load ingredient costs: { "rice noodles__g": 0.005, ... }
function loadIngCosts() {
  try { return JSON.parse(localStorage.getItem("ing_costs")) || {}; } catch { return {}; }
}
function saveIngCosts(c) { localStorage.setItem("ing_costs", JSON.stringify(c)); }

// Direct cost per dish (flat cost per serving, bypasses ingredient tracking)
// { "Pad Thai": 2.50, ... }
function loadDirectCosts() {
  try { return JSON.parse(localStorage.getItem("direct_costs_v1")) || {}; } catch { return {}; }
}
function saveDirectCosts(c) { localStorage.setItem("direct_costs_v1", JSON.stringify(c)); }

// Dish mode: "ingredients" (default) or "direct"
// Only non-default ("direct") entries are stored
function loadDishModes() {
  try { return JSON.parse(localStorage.getItem("dish_modes_v1")) || {}; } catch { return {}; }
}
function saveDishModes(m) { localStorage.setItem("dish_modes_v1", JSON.stringify(m)); }

// Persistent dish name list — grows as new dishes are seen from Toast data
function loadMenuDishes() {
  try { return JSON.parse(localStorage.getItem("menu_dishes")) || []; } catch { return []; }
}
function mergeMenuDishes(newNames) {
  const existing = loadMenuDishes();
  const merged = [...new Set([...existing, ...newNames])].sort();
  localStorage.setItem("menu_dishes", JSON.stringify(merged));
  return merged;
}
// Date flag: once we've fetched yesterday's static dishes for a given today-date, skip forever
function getMenuDishesAsOf() {
  return localStorage.getItem("menu_dishes_as_of") || "";
}
function markMenuDishesAsOf(todayStr) {
  localStorage.setItem("menu_dishes_as_of", todayStr);
}

const UNITS = ["g", "kg", "ml", "L", "oz", "lb", "cup", "tbsp", "tsp", "piece", "bunch"];

// ─── OWNER MENU ────────────────────────────────────────────────────────────
export function OwnerMenu({ lang, navigate, onRecipesChange }) {
  const [recipes, setRecipes] = useState(loadRecipes);
  const [ingCosts, setIngCosts] = useState(loadIngCosts);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null); // dish name
  const [newIng, setNewIng] = useState({ name: "", qty: "", unit: "g" });
  const [ingSearch, setIngSearch] = useState("");
  const [showIngSuggestions, setShowIngSuggestions] = useState(false);
  const [editingIngIdx, setEditingIngIdx] = useState(null); // null = new, number = editing existing
  const [menuDishes, setMenuDishes] = useState(loadMenuDishes);
  const [fetchingDishes, setFetchingDishes] = useState(false);
  const [savedMsg, setSavedMsg] = useState(null);
  const [menuFilter, setMenuFilter] = useState("all"); // all | has_recipe | no_recipe | missing_cost
  const [directCosts, setDirectCosts] = useState(loadDirectCosts);
  const [dishModes, setDishModes] = useState(loadDishModes); // { "Dish": "direct" } — only non-default
  const [showIngPool, setShowIngPool] = useState(false); // show full ingredient pool picker

  // On mount: merge whatever is already in _dishCache (in-memory from this session),
  // then decide what still needs fetching:
  //   - Yesterday: STATIC once the day ends — only fetch if we haven't done it today
  //   - Today: LIVE — always fetch if not already in memory this session
  useEffect(() => {
    const fromCache = [];
    Object.values(_dishCache).forEach(entry => {
      (entry?.data?.top_dishes || []).forEach(d => fromCache.push(d.name));
    });
    if (fromCache.length > 0) setMenuDishes(mergeMenuDishes(fromCache));

    const todayStr = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD
    const yStr = getYesterdayStr();
    const yKey = `yesterday-${yStr}`;
    const alreadyFetchedYesterday = getMenuDishesAsOf() === todayStr;

    const periodsToFetch = [];
    // Yesterday is static — only fetch once per calendar day
    if (!alreadyFetchedYesterday && !_dishCache[yKey] && !_dishPending.has(yKey))
      periodsToFetch.push({ key: yKey, opts: { period: "yesterday" }, isStatic: true });
    // Today is live — fetch if not in memory (resets each page refresh)
    if (!_dishCache["today"] && !_dishPending.has("today"))
      periodsToFetch.push({ key: "today", opts: { period: "today" }, isStatic: false });

    if (periodsToFetch.length === 0) return;
    setFetchingDishes(true);
    Promise.all(periodsToFetch.map(({ key, opts }) => {
      _dishPending.add(key);
      return api.analytics.topDishes("orange", opts)
        .then(d => {
          _dishCache[key] = { data: d, fetchedAt: Date.now() };
          return (d?.top_dishes || []).map(x => x.name);
        })
        .catch(() => [])
        .finally(() => _dishPending.delete(key));
    })).then(results => {
      const allNames = results.flat();
      if (allNames.length > 0) setMenuDishes(mergeMenuDishes(allNames));
      // Mark yesterday as fetched for today — won't re-fetch until tomorrow
      if (periodsToFetch.some(p => p.isStatic)) markMenuDishesAsOf(todayStr);
    }).finally(() => setFetchingDishes(false));
  }, []);

  const persistUpdate = (next) => {
    setRecipes(next); saveRecipes(next); onRecipesChange?.();
    setSavedMsg("Saved ✓");
    setTimeout(() => setSavedMsg(null), 2000);
  };

  const setDishMode = (dish, mode) => {
    const next = { ...dishModes };
    if (mode === "ingredients") {
      delete next[dish];
      // clear direct cost when switching to ingredients mode
      const dc = { ...directCosts }; delete dc[dish]; setDirectCosts(dc); saveDirectCosts(dc);
    } else {
      next[dish] = mode;
      // clear ingredient recipe when switching to direct cost mode
      const nr = { ...recipes }; delete nr[dish]; setRecipes(nr); saveRecipes(nr); onRecipesChange?.();
    }
    setDishModes(next); saveDishModes(next);
    setSavedMsg("Saved ✓"); setTimeout(() => setSavedMsg(null), 2000);
  };

  const updateDirectCost = (dish, val) => {
    const parsed = parseFloat(val);
    const next = { ...directCosts };
    if (isNaN(parsed) || val === "") delete next[dish]; else next[dish] = parsed;
    setDirectCosts(next); saveDirectCosts(next);
    setSavedMsg("Saved ✓"); setTimeout(() => setSavedMsg(null), 2000);
  };

  const selectDish = (name) => {
    setSelected(name);
    setEditingIngIdx(null);
    setNewIng({ name: "", qty: "", unit: "g" });
    setIngSearch("");
    setShowIngPool(false);
  };

  const deleteDish = (name) => {
    const next = { ...recipes };
    delete next[name];
    persistUpdate(next);
    // also clear direct cost + mode
    const dc = { ...directCosts }; delete dc[name]; setDirectCosts(dc); saveDirectCosts(dc);
    const dm = { ...dishModes }; delete dm[name]; setDishModes(dm); saveDishModes(dm);
    if (selected === name) setSelected(null);
  };

  const addIngredient = () => {
    const n = (newIng.name || ingSearch).trim();
    const q = parseFloat(newIng.qty);
    if (!n || !selected || isNaN(q) || q <= 0) return;
    addToIngPool(n);
    const finalIng = { name: n, qty: q, unit: newIng.unit };
    let next;
    if (editingIngIdx != null) {
      const updated = [...(recipes[selected] || [])];
      updated[editingIngIdx] = finalIng;
      next = { ...recipes, [selected]: updated };
    } else {
      next = { ...recipes, [selected]: [...(recipes[selected] || []), finalIng] };
    }
    persistUpdate(next);
    setNewIng({ name: "", qty: "", unit: "g" });
    setIngSearch("");
    setEditingIngIdx(null);
  };

  const deleteIngredient = (dish, idx) => {
    const next = { ...recipes, [dish]: recipes[dish].filter((_, i) => i !== idx) };
    persistUpdate(next);
    if (editingIngIdx === idx) setEditingIngIdx(null);
  };

  const startEdit = (idx) => {
    const ing = recipes[selected][idx];
    setEditingIngIdx(idx);
    setIngSearch(ing.name);
    setNewIng({ name: ing.name, qty: String(ing.qty), unit: ing.unit });
  };

  const updateCost = (ingName, unit, val) => {
    const key = `${ingName}__${unit}`;
    const parsed = parseFloat(val);
    const next = { ...ingCosts, [key]: isNaN(parsed) ? undefined : parsed };
    setIngCosts(next); saveIngCosts(next);
  };

  const ingPool = loadIngPool();
  const filteredSuggestions = ingSearch.length >= 1
    ? ingPool.filter(n => n.toLowerCase().includes(ingSearch.toLowerCase()) && n !== ingSearch)
    : [];

  const selectedIngredients = selected ? (recipes[selected] || []) : [];

  return (
    <div style={{ padding: "32px 40px 80px", maxWidth: 1280, margin: "0 auto" }}>
      <PageHeader
        title="Menu & Recipes"
        sub="Select a menu item from Toast, then add ingredients and costs"
      />

      <div style={{ marginBottom: 20, padding: "12px 16px", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: 10, fontSize: 13, color: "var(--muted)", lineHeight: 1.5 }}>
        <strong style={{ color: "var(--fg)" }}>Stored locally on this device.</strong> Dish list is built from Toast sales data (yesterday + today) and grows automatically.
        Ingredients and costs are saved in the browser — move to Supabase when ready for multi-device.
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "300px 1fr", gap: 24, alignItems: "start" }}>
        {/* Left: dish list */}
        <div>
          {/* OLD header:
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", ... }}>
            Menu items ({menuDishes.length}) · loading…
          </div>
          */}
          {/* NEW: header with recipe progress summary */}
          {(() => {
            const configured = menuDishes.filter(n => (recipes[n] || []).length > 0).length;
            const pct = menuDishes.length > 0 ? Math.round(configured / menuDishes.length * 100) : 0;
            const missingCost = menuDishes.filter(n => {
              const ings = recipes[n] || [];
              return ings.length > 0 && ings.some(ing => ingCosts[`${ing.name}__${ing.unit}`] == null);
            }).length;
            return (
              <div style={{ marginBottom: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 5 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--muted)" }}>
                    Menu items {menuDishes.length > 0 && `(${menuDishes.length})`}
                    {fetchingDishes && <span style={{ fontWeight: 400, marginLeft: 6 }}>· loading…</span>}
                  </span>
                  <span style={{ fontSize: 11, color: configured === menuDishes.length && menuDishes.length > 0 ? "#16a34a" : "var(--muted)" }}>
                    {configured}/{menuDishes.length} recipes
                  </span>
                </div>
                {menuDishes.length > 0 && (
                  <div style={{ height: 4, borderRadius: 2, background: "var(--line)", overflow: "hidden", marginBottom: 5 }}>
                    <div style={{ height: "100%", width: `${pct}%`, background: pct === 100 ? "#16a34a" : "var(--fg)", borderRadius: 2, transition: "width 0.3s" }} />
                  </div>
                )}
                {missingCost > 0 && (
                  <div style={{ fontSize: 11, color: "#b45309", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 6, padding: "4px 8px" }}>
                    ⚠ {missingCost} dish{missingCost !== 1 ? "es" : ""} missing ingredient costs — Stock costs won't calculate
                  </div>
                )}
                {savedMsg && (
                  <div style={{ fontSize: 11, color: "#16a34a", fontWeight: 600, marginTop: 4 }}>{savedMsg}</div>
                )}
              </div>
            );
          })()}
          {/* Search */}
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search dishes…"
            style={{ width: "100%", boxSizing: "border-box", marginBottom: 6, padding: "7px 10px", borderRadius: 7, border: "1px solid var(--line)", background: "var(--surface-2)", color: "var(--fg)", fontFamily: "inherit", fontSize: 12, outline: "none" }}
          />

          {/* Filter tabs */}
          {(() => {
            const counts = {
              all: menuDishes.length,
              has_recipe: menuDishes.filter(n => (recipes[n] || []).length > 0 || directCosts[n] != null).length,
              no_recipe: menuDishes.filter(n => (recipes[n] || []).length === 0 && directCosts[n] == null).length,
              missing_cost: menuDishes.filter(n => {
                if (directCosts[n] != null) return false; // direct cost = complete
                const ings = recipes[n] || [];
                return ings.length > 0 && ings.some(ing => ingCosts[`${ing.name}__${ing.unit}`] == null);
              }).length,
            };
            const tabs = [
              { k: "all",          label: "All",           color: null },
              { k: "has_recipe",   label: "✓ Recipe",      color: "#16a34a" },
              { k: "no_recipe",    label: "No recipe",     color: "var(--muted)" },
              { k: "missing_cost", label: "⚠ Cost",        color: "#b45309" },
            ];
            return (
              <div style={{ display: "flex", gap: 3, marginBottom: 8, flexWrap: "wrap" }}>
                {tabs.map(t => (
                  <button key={t.k} onClick={() => setMenuFilter(t.k)} style={{
                    padding: "4px 9px", borderRadius: 6, border: "1px solid",
                    borderColor: menuFilter === t.k ? (t.color || "var(--fg)") : "var(--line)",
                    background: menuFilter === t.k ? "var(--surface-2)" : "transparent",
                    color: menuFilter === t.k ? (t.color || "var(--fg)") : "var(--muted)",
                    fontFamily: "inherit", fontSize: 11, fontWeight: menuFilter === t.k ? 700 : 400,
                    cursor: "pointer",
                  }}>
                    {t.label} <span style={{ fontFamily: "var(--font-mono)", opacity: 0.7 }}>{counts[t.k]}</span>
                  </button>
                ))}
              </div>
            );
          })()}

          {menuDishes.length === 0 && !fetchingDishes && (
            <div style={{ fontSize: 12, color: "var(--muted)", padding: "8px 0" }}>No dish data yet — fetching…</div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 3, maxHeight: "calc(100vh - 380px)", minHeight: 300, overflowY: "auto" }}>
            {menuDishes
              .filter(n => !search || n.toLowerCase().includes(search.toLowerCase()))
              .filter(n => {
                const ings = recipes[n] || [];
                const hasDirect = directCosts[n] != null;
                if (menuFilter === "has_recipe")   return ings.length > 0 || hasDirect;
                if (menuFilter === "no_recipe")    return ings.length === 0 && !hasDirect;
                if (menuFilter === "missing_cost") return !hasDirect && ings.length > 0 && ings.some(ing => ingCosts[`${ing.name}__${ing.unit}`] == null);
                return true;
              })
              .map(name => {
                const ings = recipes[name] || [];
                const hasDirect = directCosts[name] != null;
                const hasRecipe = ings.length > 0;
                const configured = hasRecipe || hasDirect;
                const allCosts = hasDirect || (hasRecipe && ings.every(ing => ingCosts[`${ing.name}__${ing.unit}`] != null));
                const missingCost = configured && !allCosts;
                const isSelected = selected === name;
                return (
                  <div key={name} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                    <button
                      onClick={() => selectDish(name)}
                      style={{ flex: 1, textAlign: "left", padding: "7px 10px", borderRadius: 7, border: `1px solid ${isSelected ? "var(--fg)" : "var(--line)"}`, background: isSelected ? "var(--surface-2)" : "var(--surface)", color: "var(--fg)", fontFamily: "inherit", fontSize: 12, fontWeight: isSelected ? 700 : 400, cursor: "pointer", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", boxShadow: isSelected ? "inset 3px 0 0 var(--fg)" : "none", display: "flex", alignItems: "center", gap: 6 }}
                    >
                      <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
                      {configured && allCosts  && <span style={{ flexShrink: 0, fontSize: 9, fontWeight: 700, padding: "1px 5px", borderRadius: 4, background: "#f0fdf4", color: "#16a34a", border: "1px solid #bbf7d0" }}>{hasDirect ? "$✓" : "✓"}</span>}
                      {missingCost             && <span style={{ flexShrink: 0, fontSize: 9, fontWeight: 700, padding: "1px 5px", borderRadius: 4, background: "#fffbeb", color: "#b45309", border: "1px solid #fde68a" }}>$?</span>}
                      {!configured             && <span style={{ flexShrink: 0, fontSize: 9, color: "var(--muted)", opacity: 0.5 }}>—</span>}
                    </button>
                    {configured && (
                      <button onClick={() => deleteDish(name)} title="Clear recipe" style={{ flexShrink: 0, width: 24, height: 24, borderRadius: 6, border: "1px solid var(--line)", background: "transparent", color: "var(--muted)", cursor: "pointer", fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center" }}>×</button>
                    )}
                  </div>
                );
              })}
          </div>
        </div>

        {/* Right: ingredient editor */}
        <div>
          {!selected ? (
            <Card>
              <div style={{ padding: "48px 20px", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>
                Select a menu item on the left to configure its cost
              </div>
            </Card>
          ) : (() => {
            const mode = dishModes[selected] || "ingredients";
            const poolAll = loadIngPool(); // all ingredients ever entered across all dishes
            // ingredients already used in OTHER dishes (for quick-pick)
            const usedElsewhere = [...new Set(
              Object.entries(recipes)
                .filter(([dish]) => dish !== selected)
                .flatMap(([, ings]) => ings.map(i => i.name))
            )].sort();
            const poolFiltered = ingSearch
              ? poolAll.filter(n => n.toLowerCase().includes(ingSearch.toLowerCase()) && n !== ingSearch)
              : poolAll;

            return (
              <div>
                {/* Dish title + mode toggle */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                  <div style={{ fontSize: 17, fontWeight: 600 }}>{selected}</div>
                  <div style={{ display: "flex", gap: 3, padding: 3, background: "var(--surface-2)", borderRadius: 8, border: "1px solid var(--line)" }}>
                    {[
                      { k: "ingredients", label: "By Ingredients" },
                      { k: "direct",      label: "Direct Cost" },
                    ].map(m => (
                      <button key={m.k} onClick={() => setDishMode(selected, m.k)} style={{
                        padding: "5px 12px", borderRadius: 6, border: 0, fontFamily: "inherit", fontSize: 12,
                        fontWeight: mode === m.k ? 700 : 400, cursor: "pointer",
                        background: mode === m.k ? "var(--surface)" : "transparent",
                        color: mode === m.k ? "var(--fg)" : "var(--muted)",
                        boxShadow: mode === m.k ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                      }}>{m.label}</button>
                    ))}
                  </div>
                </div>

                {/* ── DIRECT COST MODE ── */}
                {mode === "direct" && (
                  <Card>
                    <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Cost per serving</div>
                    <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 14 }}>Enter the total ingredient cost to make one serving of this dish.</div>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <div style={{ position: "relative" }}>
                        <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", fontSize: 14, color: "var(--muted)" }}>$</span>
                        <input
                          type="number" min="0" step="0.01"
                          value={directCosts[selected] ?? ""}
                          onChange={e => updateDirectCost(selected, e.target.value)}
                          placeholder="0.00"
                          style={{ paddingLeft: 24, paddingRight: 12, paddingTop: 10, paddingBottom: 10, borderRadius: 8, border: "1px solid var(--line)", background: "var(--surface)", color: "var(--fg)", fontFamily: "var(--font-mono)", fontSize: 16, fontWeight: 600, outline: "none", width: 140 }}
                        />
                      </div>
                      <span style={{ fontSize: 12, color: "var(--muted)" }}>per serving</span>
                      {directCosts[selected] > 0 && (
                        <span style={{ fontSize: 11, color: "#16a34a", fontWeight: 600 }}>✓ saved</span>
                      )}
                    </div>
                  </Card>
                )}

                {/* ── BY INGREDIENTS MODE ── */}
                {mode === "ingredients" && (
                  <div>
                    {/* Ingredient list */}
                    <Card padded={false} style={{ marginBottom: 16 }}>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 80px 60px 100px 56px", padding: "8px 16px", borderBottom: "1px solid var(--line)", fontSize: 11, fontWeight: 600, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em", gap: 8 }}>
                        <div>Ingredient</div><div>Qty / dish</div><div>Unit</div><div>Cost / unit</div><div />
                      </div>
                      {selectedIngredients.length === 0 ? (
                        <div style={{ padding: "20px 16px", color: "var(--muted)", fontSize: 13 }}>No ingredients yet — add below</div>
                      ) : selectedIngredients.map((ing, idx) => {
                        const costKey = `${ing.name}__${ing.unit}`;
                        const cost = ingCosts[costKey];
                        const isEditing = editingIngIdx === idx;
                        return (
                          <div key={idx} style={{ display: "grid", gridTemplateColumns: "1fr 80px 60px 100px 56px", padding: "10px 16px", borderBottom: idx < selectedIngredients.length - 1 ? "1px solid var(--line)" : "none", alignItems: "center", gap: 8, background: isEditing ? "var(--surface-2)" : "transparent" }}>
                            <span style={{ fontSize: 13, fontWeight: 500 }}>{ing.name}</span>
                            <span style={{ fontFamily: "var(--font-mono)", fontSize: 12 }}>{ing.qty}</span>
                            <span style={{ fontSize: 12, color: "var(--muted)" }}>{ing.unit}</span>
                            <div style={{ position: "relative" }}>
                              <span style={{ position: "absolute", left: 8, top: "50%", transform: "translateY(-50%)", fontSize: 11, color: "var(--muted)" }}>$</span>
                              <input
                                type="number" min="0" step="0.001"
                                value={cost ?? ""}
                                onChange={e => updateCost(ing.name, ing.unit, e.target.value)}
                                placeholder="0.00"
                                style={{ width: "100%", boxSizing: "border-box", paddingLeft: 18, paddingRight: 4, paddingTop: 4, paddingBottom: 4, borderRadius: 6, border: "1px solid var(--line)", background: "var(--surface)", color: "var(--fg)", fontFamily: "var(--font-mono)", fontSize: 12, outline: "none" }}
                              />
                            </div>
                            <div style={{ display: "flex", gap: 4 }}>
                              <button onClick={() => startEdit(idx)} title="Edit" style={{ width: 24, height: 24, borderRadius: 5, border: "1px solid var(--line)", background: "transparent", color: "var(--muted)", cursor: "pointer", fontSize: 11, display: "flex", alignItems: "center", justifyContent: "center" }}>✎</button>
                              <button onClick={() => deleteIngredient(selected, idx)} title="Delete" style={{ width: 24, height: 24, borderRadius: 5, border: "1px solid var(--line)", background: "transparent", color: "var(--muted)", cursor: "pointer", fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center" }}>×</button>
                            </div>
                          </div>
                        );
                      })}
                    </Card>

                    {/* Add / edit ingredient form */}
                    <div style={{ background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: 10, padding: 16 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--muted)", marginBottom: 10 }}>
                        {editingIngIdx != null ? `Editing: ${recipes[selected]?.[editingIngIdx]?.name}` : "Add ingredient"}
                      </div>

                      {/* Ingredient pool quick-pick (ingredients used in other dishes) */}
                      {editingIngIdx == null && usedElsewhere.length > 0 && (
                        <div style={{ marginBottom: 10 }}>
                          <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 6 }}>
                            Used in other dishes — click to pick:
                          </div>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                            {usedElsewhere
                              .filter(n => !(recipes[selected] || []).some(i => i.name === n)) // hide already added
                              .map(n => (
                                <button key={n} onClick={() => { setIngSearch(n); setNewIng(v => ({ ...v, name: n })); }}
                                  style={{
                                    padding: "3px 10px", borderRadius: 20, border: "1px solid var(--line)",
                                    background: ingSearch === n ? "var(--fg)" : "var(--surface)",
                                    color: ingSearch === n ? "var(--bg)" : "var(--fg)",
                                    fontFamily: "inherit", fontSize: 11, cursor: "pointer",
                                  }}
                                >{n}</button>
                              ))}
                          </div>
                        </div>
                      )}

                      <div style={{ display: "flex", gap: 8, alignItems: "flex-start", flexWrap: "wrap" }}>
                        {/* Ingredient name with autocomplete */}
                        <div style={{ position: "relative", flex: 2, minWidth: 160 }}>
                          <input
                            value={ingSearch}
                            onChange={e => { setIngSearch(e.target.value); setNewIng(v => ({ ...v, name: e.target.value })); setShowIngSuggestions(true); }}
                            onFocus={() => setShowIngSuggestions(true)}
                            onBlur={() => setTimeout(() => setShowIngSuggestions(false), 150)}
                            onKeyDown={e => e.key === "Enter" && addIngredient()}
                            placeholder="Ingredient name"
                            style={{ width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 7, border: "1px solid var(--line)", background: "var(--surface)", color: "var(--fg)", fontFamily: "inherit", fontSize: 12, outline: "none" }}
                          />
                          {showIngSuggestions && poolFiltered.length > 0 && (
                            <div style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, zIndex: 10, background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 8, boxShadow: "0 4px 12px rgba(0,0,0,0.1)", maxHeight: 160, overflowY: "auto" }}>
                              {poolFiltered.map(s => (
                                <div key={s} onClick={() => { setIngSearch(s); setNewIng(v => ({ ...v, name: s })); setShowIngSuggestions(false); }}
                                  style={{ padding: "8px 12px", fontSize: 12, cursor: "pointer", borderBottom: "1px solid var(--line)" }}
                                  onMouseEnter={e => e.currentTarget.style.background = "var(--surface-2)"}
                                  onMouseLeave={e => e.currentTarget.style.background = "transparent"}
                                >{s}</div>
                              ))}
                            </div>
                          )}
                        </div>
                        <input
                          value={newIng.qty}
                          onChange={e => setNewIng(v => ({ ...v, qty: e.target.value }))}
                          onKeyDown={e => e.key === "Enter" && addIngredient()}
                          placeholder="Qty"
                          type="number" min="0"
                          style={{ width: 72, padding: "8px 10px", borderRadius: 7, border: "1px solid var(--line)", background: "var(--surface)", color: "var(--fg)", fontFamily: "inherit", fontSize: 12, outline: "none" }}
                        />
                        <select
                          value={newIng.unit}
                          onChange={e => setNewIng(v => ({ ...v, unit: e.target.value }))}
                          style={{ padding: "8px 10px", borderRadius: 7, border: "1px solid var(--line)", background: "var(--surface)", color: "var(--fg)", fontFamily: "inherit", fontSize: 12, outline: "none" }}
                        >
                          {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                        </select>
                        <button onClick={addIngredient} style={{ padding: "8px 16px", borderRadius: 7, border: 0, background: "var(--fg)", color: "var(--bg)", fontFamily: "inherit", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                          {editingIngIdx != null ? "Save" : "Add"}
                        </button>
                        {editingIngIdx != null && (
                          <button onClick={() => { setEditingIngIdx(null); setIngSearch(""); setNewIng({ name: "", qty: "", unit: "g" }); }} style={{ padding: "8px 12px", borderRadius: 7, border: "1px solid var(--line)", background: "transparent", color: "var(--muted)", fontFamily: "inherit", fontSize: 12, cursor: "pointer" }}>Cancel</button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}

// ─── INGREDIENT USAGE HELPERS ─────────────────────────────────────────────
// Compute ingredient totals from top_dishes data × recipes
function computeUsage(topDishes, recipes, ingCosts) {
  // totals: { "name__unit": { name, unit, qty, cost } }
  const totals = {};
  (topDishes || []).forEach(dish => {
    const ings = recipes[dish.name] || [];
    ings.forEach(ing => {
      const key = `${ing.name}__${ing.unit}`;
      const costPerUnit = ingCosts[key] ?? null;
      if (!totals[key]) totals[key] = { name: ing.name, unit: ing.unit, qty: 0, cost: costPerUnit != null ? 0 : null };
      totals[key].qty += ing.qty * dish.qty;
      if (costPerUnit != null) totals[key].cost = (totals[key].cost || 0) + costPerUnit * ing.qty * dish.qty;
    });
  });
  return Object.values(totals).sort((a, b) => a.name.localeCompare(b.name));
}

// ─── OWNER STOCK ───────────────────────────────────────────────────────────
export function OwnerStock({ lang, navigate, period, setPeriod }) {
  const recipes = loadRecipes();
  const ingCosts = loadIngCosts();
  const [loading, setLoading] = useState(false);
  const [, rerender] = useState(0);
  const [ingSearch, setIngSearch] = useState("");
  const [dishPage, setDishPage] = useState(0); // 0 = first page
  const DISHES_PER_PAGE = 20;

  const fetchPeriod = useCallback((p, force = false) => {
    const key = _cacheKey(p);
    if (force && _isCompletedPastDay(p) && _dishCache[key]) return;
    if (!force && _dishCache[key]) return;
    if (_dishPending.has(key)) return;
    _dishPending.add(key);
    setLoading(true);
    api.analytics.topDishes("orange", _periodApiParam(p))
      .then(d => { _dishCache[key] = { data: d, fetchedAt: Date.now() }; })
      .catch(() => { _dishCache[key] = { data: null, fetchedAt: Date.now() }; })
      .finally(() => { _dishPending.delete(key); setLoading(false); rerender(n => n + 1); });
  }, []);

  useEffect(() => { fetchPeriod(period); }, [period]);

  const recipeDishCount = Object.keys(recipes).length;
  const stockCacheKey = _cacheKey(period);
  const data = _dishCache[stockCacheKey]?.data;
  const topDishes = data?.top_dishes || [];
  const rows = computeUsage(topDishes, recipes, ingCosts);
  const totalCost = rows.reduce((s, r) => s + (r.cost ?? 0), 0);
  const hasCosts = rows.some(r => r.cost != null);

  // Cost per dish — merges ingredient-based cost AND direct cost entries
  const _directCosts = loadDirectCosts();
  const dishCosts = (() => {
    const fromIngredients = Object.entries(recipes).map(([dish, ings]) => {
      // If dish has a direct cost override, use that
      if (_directCosts[dish] != null) return { dish, cost: _directCosts[dish], hasCost: true, mode: "direct" };
      const cost = ings.reduce((s, ing) => {
        const key = `${ing.name}__${ing.unit}`;
        const c = ingCosts[key];
        return s + (c != null ? c * ing.qty : 0);
      }, 0);
      const hasCost = ings.some(ing => ingCosts[`${ing.name}__${ing.unit}`] != null);
      return { dish, cost, hasCost, mode: "ingredients" };
    });
    // Also include dishes with direct costs that have no recipe entries
    const directOnly = Object.entries(_directCosts)
      .filter(([dish]) => !recipes[dish])
      .map(([dish, cost]) => ({ dish, cost, hasCost: true, mode: "direct" }));
    return [...fromIngredients, ...directOnly].filter(d => d.hasCost).sort((a, b) => b.cost - a.cost);
  })();

  if (recipeDishCount === 0) {
    return (
      <div style={{ padding: "32px 40px 80px", maxWidth: 1280, margin: "0 auto" }}>
        <PageHeader title="Ingredient Usage" sub="Computed from sales × recipes" />
        <Card>
          <div style={{ padding: "40px 20px", textAlign: "center" }}>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>No recipes configured yet</div>
            <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 16 }}>Add ingredients to dishes in the Menu page first.</div>
            <button onClick={() => navigate("owner", "menu")} style={{ padding: "8px 20px", borderRadius: 8, border: 0, background: "var(--fg)", color: "var(--bg)", fontFamily: "inherit", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>Go to Menu →</button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div style={{ padding: "32px 40px 80px", maxWidth: 1280, margin: "0 auto" }}>
      {/* OLD: sub without period context */}
      {/* <PageHeader title="Ingredient Usage" sub="Computed from Toast sales data × your recipes — no extra fetches needed" right={...} /> */}
      {(() => {
        const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
        const periodLabel = period === "today" ? "Today" : period === "yesterday" ? "Yesterday"
          : /^\d{4}-\d{2}$/.test(period) ? (() => { const [yr, mo] = period.split("-").map(Number); return `${MONTH_NAMES[mo-1]} ${yr}`; })()
          : /^\d{4}$/.test(period) ? period : period;
        return (
          <PageHeader
            title="Ingredient Usage"
            sub={`Period: ${periodLabel} · Dish sales × recipes · no extra API call`}
            right={<RefreshBtn loading={loading} fetchedAt={_dishCache[stockCacheKey]?.fetchedAt} onClick={() => { if (!_isCompletedPastDay(period)) delete _dishCache[stockCacheKey]; fetchPeriod(period, true); }} />}
          />
        );
      })()}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24, marginBottom: 32 }}>
        {/* Usage table */}
        <div>
          {/* OLD: <SectionTitle sub="Dishes sold × ingredients per dish">Ingredient totals</SectionTitle> */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <SectionTitle sub="Dishes sold × ingredients per dish">Ingredient totals</SectionTitle>
            <span style={{ fontSize: 11, color: "var(--muted)" }}>{rows.length} ingredient{rows.length !== 1 ? "s" : ""}</span>
          </div>
          {/* Search for ingredients */}
          {rows.length > 6 && (
            <input
              value={ingSearch} onChange={e => setIngSearch(e.target.value)}
              placeholder="Filter ingredients…"
              style={{ width: "100%", boxSizing: "border-box", marginBottom: 8, padding: "6px 10px", borderRadius: 7, border: "1px solid var(--line)", background: "var(--surface-2)", color: "var(--fg)", fontFamily: "inherit", fontSize: 12, outline: "none" }}
            />
          )}
          <Card padded={false}>
            {loading && rows.length === 0 ? (
              <div style={{ padding: "32px 20px", color: "var(--muted)", fontSize: 13 }}>Loading…</div>
            ) : rows.length === 0 ? (
              <div style={{ padding: "32px 20px", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>
                {topDishes.length === 0 ? "No sales data for this period" : "No recipes matched — add ingredients to your dishes"}
              </div>
            ) : (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 80px 60px 80px", padding: "8px 16px", borderBottom: "1px solid var(--line)", fontSize: 11, fontWeight: 600, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em", gap: 8 }}>
                  <div>Ingredient</div><div>Used</div><div>Unit</div><div>Cost</div>
                </div>
                {rows.filter(r => !ingSearch || r.name.toLowerCase().includes(ingSearch.toLowerCase())).map((row, i, arr) => (
                  <div key={row.name + row.unit} style={{ display: "grid", gridTemplateColumns: "1fr 80px 60px 80px", padding: "10px 16px", borderBottom: i < arr.length - 1 ? "1px solid var(--line)" : "none", alignItems: "center", gap: 8, fontSize: 13 }}>
                    <div style={{ fontWeight: 500 }}>{row.name}</div>
                    <div style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{Math.round(row.qty * 10) / 10}</div>
                    <div style={{ color: "var(--muted)", fontSize: 12 }}>{row.unit}</div>
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: row.cost != null ? "var(--fg)" : "var(--muted)" }}>
                      {row.cost != null ? fmt$(row.cost) : "—"}
                    </div>
                  </div>
                ))}
                {hasCosts && !ingSearch && (
                  <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 16px", borderTop: "2px solid var(--line)", fontSize: 13, fontWeight: 600 }}>
                    <span>Total ingredient cost</span>
                    <span style={{ fontFamily: "var(--font-mono)" }}>{fmt$(totalCost)}</span>
                  </div>
                )}
                {ingSearch && (
                  <div style={{ padding: "6px 16px", fontSize: 11, color: "var(--muted)", borderTop: "1px solid var(--line)" }}>
                    {rows.filter(r => r.name.toLowerCase().includes(ingSearch.toLowerCase())).length} of {rows.length} shown
                  </div>
                )}
              </>
            )}
          </Card>
        </div>

        {/* Cost per dish */}
        <div>
          <SectionTitle sub="Sum of ingredient costs per serving" style={{ marginBottom: 12 }}>Cost per dish</SectionTitle>
          <Card padded={false}>
            {dishCosts.length === 0 ? (
              <div style={{ padding: "32px 20px", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>
                Add ingredient costs in the{" "}
                <button onClick={() => navigate("owner", "menu")} style={{ background: "transparent", border: 0, color: "var(--accent)", cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 600, padding: 0 }}>Menu</button>
                {" "}page to see dish costs here.
              </div>
            ) : dishCosts.map((d, i) => (
              <div key={d.dish} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 16px", borderBottom: i < dishCosts.length - 1 ? "1px solid var(--line)" : "none", fontSize: 13 }}>
                <span style={{ fontWeight: 500 }}>{d.dish}</span>
                <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{fmt$(d.cost)} <span style={{ fontSize: 11, color: "var(--muted)", fontWeight: 400 }}>/ serving</span></span>
              </div>
            ))}
          </Card>
        </div>
      </div>

      {/* Dish sales breakdown */}
      {topDishes.length > 0 && (() => {
        const totalPages = Math.ceil(topDishes.length / DISHES_PER_PAGE);
        const page = Math.min(dishPage, totalPages - 1);
        const pageDishes = topDishes.slice(page * DISHES_PER_PAGE, (page + 1) * DISHES_PER_PAGE);
        const totalRev = topDishes.reduce((s, d) => s + d.revenue, 0);
        const totalCostAll = topDishes.reduce((s, d) => {
          const cps = dishCosts.find(x => x.dish === d.name)?.cost ?? null;
          return cps != null ? s + cps * d.qty : s;
        }, 0);
        const hasCosts = topDishes.some(d => dishCosts.find(x => x.dish === d.name)?.cost != null);
        return (
          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
              <SectionTitle sub="From Toast cache — no new API call">Dish sales this period</SectionTitle>
              <span style={{ fontSize: 12, color: "var(--muted)" }}>
                {topDishes.length} dishes · page {page + 1}/{totalPages}
              </span>
            </div>
            <Card padded={false}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 60px 80px 90px 80px", padding: "8px 16px", borderBottom: "1px solid var(--line)", fontSize: 11, fontWeight: 600, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em", gap: 8 }}>
                <div>Dish</div><div>Sold</div><div>Revenue</div><div>Total Cost</div><div>Recipe</div>
              </div>
              {pageDishes.map((dish) => {
                const hasRecipe = (recipes[dish.name] || []).length > 0 || loadDirectCosts()[dish.name] != null;
                const costPerServing = dishCosts.find(d => d.dish === dish.name)?.cost ?? null;
                const totalCost = costPerServing != null ? costPerServing * dish.qty : null;
                return (
                  <div key={dish.name} style={{ display: "grid", gridTemplateColumns: "1fr 60px 80px 90px 80px", padding: "10px 16px", borderBottom: "1px solid var(--line)", alignItems: "center", gap: 8, fontSize: 13 }}>
                    <div style={{ fontWeight: 500 }}>{dish.name}</div>
                    <div style={{ fontFamily: "var(--font-mono)" }}>×{dish.qty}</div>
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: 12 }}>{fmt$(dish.revenue)}</div>
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: totalCost != null ? "var(--fg)" : "var(--muted)" }}>
                      {totalCost != null ? fmt$(totalCost) : "—"}
                    </div>
                    <div>
                      {hasRecipe
                        ? <span style={{ fontSize: 11, color: "#16a34a", fontWeight: 600 }}>✓ set</span>
                        : <button onClick={() => navigate("owner", "menu")} style={{ fontSize: 11, color: "var(--muted)", background: "transparent", border: "1px solid var(--line)", borderRadius: 5, padding: "2px 8px", cursor: "pointer", fontFamily: "inherit" }}>add →</button>}
                    </div>
                  </div>
                );
              })}
              {/* Total row (all dishes, not just page) */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 60px 80px 90px 80px", padding: "10px 16px", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, background: "var(--surface-2)", borderTop: "2px solid var(--line)" }}>
                <div>All {topDishes.length} dishes</div>
                <div />
                <div style={{ fontFamily: "var(--font-mono)", fontSize: 12 }}>{fmt$(totalRev)}</div>
                <div style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: hasCosts ? "var(--fg)" : "var(--muted)" }}>{hasCosts ? fmt$(totalCostAll) : "—"}</div>
                <div />
              </div>
            </Card>
            {/* Pagination */}
            {totalPages > 1 && (
              <div style={{ display: "flex", gap: 6, justifyContent: "center", marginTop: 12, alignItems: "center" }}>
                <button onClick={() => setDishPage(p => Math.max(0, p - 1))} disabled={page === 0}
                  style={{ padding: "5px 12px", borderRadius: 7, border: "1px solid var(--line)", background: page === 0 ? "var(--surface-2)" : "var(--surface)", color: page === 0 ? "var(--muted)" : "var(--fg)", cursor: page === 0 ? "default" : "pointer", fontFamily: "inherit", fontSize: 12 }}>← Prev</button>
                {Array.from({ length: totalPages }, (_, i) => (
                  <button key={i} onClick={() => setDishPage(i)} style={{
                    width: 30, height: 30, borderRadius: 7, border: "1px solid",
                    borderColor: page === i ? "var(--fg)" : "var(--line)",
                    background: page === i ? "var(--fg)" : "var(--surface)",
                    color: page === i ? "var(--bg)" : "var(--fg)",
                    cursor: "pointer", fontFamily: "inherit", fontSize: 12, fontWeight: page === i ? 700 : 400,
                  }}>{i + 1}</button>
                ))}
                <button onClick={() => setDishPage(p => Math.min(totalPages - 1, p + 1))} disabled={page === totalPages - 1}
                  style={{ padding: "5px 12px", borderRadius: 7, border: "1px solid var(--line)", background: page === totalPages - 1 ? "var(--surface-2)" : "var(--surface)", color: page === totalPages - 1 ? "var(--muted)" : "var(--fg)", cursor: page === totalPages - 1 ? "default" : "pointer", fontFamily: "inherit", fontSize: 12 }}>Next →</button>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}

// ─── WORKER MY REQUESTS ───────────────────────────────────────────────────
export function WorkerMyRequests({ lang, navigate, myRequests }) {
  return (
    <div style={{ padding: "20px 16px 80px", maxWidth: 520, margin: "0 auto" }}>
      <button onClick={() => navigate("worker", "home")} style={{ ...linkBtnStyle(), marginBottom: 12, display: "inline-flex", alignItems: "center", gap: 4 }}>
        <Icon name="arrow_left" size={14} /> {tr(lang, "home")}
      </button>
      <h1 style={{ margin: 0, fontSize: 22, fontWeight: 600, letterSpacing: "-0.01em", marginBottom: 20 }}>{tr(lang, "my_requests")}</h1>
      <Card padded={false}>
        {myRequests.length === 0
          ? <div style={{ padding: 40, textAlign: "center", color: "var(--muted)", fontSize: 13 }}>{tr(lang, "no_results")}</div>
          : myRequests.map((r, i) => {
            const item = getItem(r.item);
            return (
              <div key={r.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px", fontSize: 13, borderBottom: i < myRequests.length - 1 ? "1px solid var(--line)" : "none" }}>
                <div>
                  <div style={{ fontWeight: 500 }}>{item?.name || r.item}</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3 }}>
                    <span style={{ fontSize: 11.5, color: "var(--muted)", fontFamily: "var(--font-mono)", fontVariantNumeric: "tabular-nums" }}>{r.qty} {item?.unit}</span>
                    {item && <VendorTag vendor={item.vendor} />}
                    <span style={{ fontSize: 11.5, color: "var(--muted)" }}>· {fmtAgo(r.when, lang)}</span>
                  </div>
                </div>
                <StatusPill kind={r.status}>{tr(lang, r.status)}</StatusPill>
              </div>
            );
          })}
      </Card>
    </div>
  );
}
