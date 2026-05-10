import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { api } from '../lib/api';
import {
  tr, RESTAURANTS, ITEMS, LAST_ORDER, VENDORS, REQUESTS,
  rname, iname, ivendor, iunit, getItem, fmtAgo,
} from '../lib/i18n';
import {
  Card, Stat, StatusPill, Btn, Field,
  SectionTitle, PageHeader, Icon, Toast,
} from '../components/ui';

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

// Service period hours — update if the restaurant changes its schedule
const SERVICE_HOURS = {
  "Breakfast":  "9:00 AM – 11:00 AM",
  "Lunch":      "11:00 AM – 3:00 PM",
  "Dinner":     "3:00 PM – 9:00 PM",
  "Late Night": "9:00 PM – close",
};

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

// Module-level caches — survive component remounts (nav tab switching)
const _periodCache   = {};
const _dishCache     = {};
const _chartCache    = {};
const _insightCache  = {};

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

// ─── OWNER DASHBOARD — 3 restaurant cards ─────────────────────────────────
export function OwnerDashboard({ lang, navigate, requests }) {
  const pending = requests.filter((r) => r.status === "pending").length;

  const [period, setPeriod] = useState("today");
  const [periodLoading, setPeriodLoading] = useState(false);
  const [, rerender] = useState(0);

  const [txns, setTxns] = useState(null);
  const [txnsLoading, setTxnsLoading] = useState(true);

  const fetchPeriod = useCallback((p, force = false) => {
    // Yesterday uses the actual date as cache key so it persists correctly after midnight
    const cacheKey = p === "yesterday" ? `yesterday-${getYesterdayStr()}` : p;
    if (!force && _periodCache[cacheKey]) return;
    setPeriodLoading(true);
    const now = new Date();
    const thisYear = now.getFullYear();
    const lastYear = thisYear - 1;
    const yStr = getYesterdayStr();
    const fetcher =
      p === "today"      ? () => api.revenue.today("orange").then(d => ({ days: [d], total: d.revenue, day_count: 1, fetched_up_to: d.fetched_up_to, order_count: d.order_count })) :
      p === "yesterday"  ? () => api.revenue.range("orange", yStr, yStr).then(d => ({ ...d, _isYesterday: true })) :
      p === "last_month" ? () => api.revenue.lastMonth("orange") :
      p === "this_year"  ? () => api.revenue.thisYear("orange").then(d => ({ ...d, _year: thisYear })) :
                           () => api.revenue.range("orange", `${lastYear}-01-01`, `${lastYear}-12-31`).then(d => ({ ...d, _year: lastYear }));
    fetcher()
      .then(d  => { _periodCache[cacheKey] = { data: d, fetchedAt: Date.now() }; })
      .catch(() => { _periodCache[cacheKey] = { data: null, fetchedAt: Date.now() }; })
      .finally(() => { setPeriodLoading(false); rerender(n => n + 1); });
  }, []);

  useEffect(() => {
    fetchPeriod("today");
    api.transactions("orange", 5)
      .then(d => setTxns(d))
      .catch(() => setTxns(null))
      .finally(() => setTxnsLoading(false));
  }, []);

  useEffect(() => { fetchPeriod(period); }, [period]);

  const periodCacheKey  = period === "yesterday" ? `yesterday-${getYesterdayStr()}` : period;
  const periodEntry     = _periodCache[periodCacheKey];
  const periodData      = periodEntry?.data;
  const periodFetchedAt = periodEntry?.fetchedAt;

  // Cross-location aggregation of pending requests
  const crossTotals = {}; // eslint-disable-line
  requests.filter((r) => r.status === "pending").forEach((r) => {
    if (!crossTotals[r.item]) crossTotals[r.item] = { qty: 0, locations: [], vendor: ivendor(r.item) };
    crossTotals[r.item].qty += r.qty;
    if (!crossTotals[r.item].locations.includes(r.rest)) crossTotals[r.item].locations.push(r.rest);
  });

  return (
    <div style={{ padding: "32px 40px 80px", maxWidth: 1280, margin: "0 auto" }}>
      <PageHeader
        title={tr(lang, "dashboard")}
        sub={tr(lang, "across_restaurants", { n: RESTAURANTS.length })}
        right={
          <div style={{ fontSize: 12, color: "var(--muted)" }}>
            {new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" })}
          </div>
        }
      />

      {/* Summary strip */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, marginBottom: 32 }}>
        <Card>
          <Stat
            label="Locations active"
            value={`${RESTAURANTS.filter(r => r.toastConnected).length} / ${RESTAURANTS.length}`}
            sub="Orange connected · 2 waiting"
          />
        </Card>
        <Card>
          <Stat
            label={tr(lang, "pending_requests")}
            value={<span style={{ color: pending > 0 ? "var(--accent)" : "var(--fg)" }}>{pending}</span>}
            sub={<button onClick={() => navigate("owner", "requests")} style={linkBtnStyle()}>{tr(lang, "view")} →</button>}
          />
        </Card>
        <Card>
          <Stat
            label="Revenue today (Orange)"
            value={periodLoading && !_periodCache["today"] ? "…" : fmt$(_periodCache["today"]?.data?.total ?? _periodCache["today"]?.data?.days?.[0]?.revenue)}
            sub={_periodCache["today"]?.data ? `${_periodCache["today"].data.order_count ?? _periodCache["today"].data.days?.[0]?.order_count ?? 0} orders` : periodLoading ? "Fetching…" : "—"}
          />
        </Card>
      </div>

      {/* ── Revenue section (merged with graph) ── */}
      <div style={{ marginBottom: 32 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <SectionTitle>Revenue — Orange</SectionTitle>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {PERIODS.map(p => (
              <button key={p.key} onClick={() => setPeriod(p.key)} style={{
                padding: "5px 14px", borderRadius: 8, border: "1px solid var(--line)",
                background: period === p.key ? "var(--fg)" : "var(--surface)",
                color: period === p.key ? "var(--bg)" : "var(--muted)",
                fontFamily: "inherit", fontSize: 12, fontWeight: 600, cursor: "pointer",
              }}>{p.label}</button>
            ))}
            <RefreshBtn loading={periodLoading} fetchedAt={periodFetchedAt} onClick={() => fetchPeriod(period, true)} />
          </div>
        </div>

        <Card>
          {periodLoading && !periodData ? (
            <div style={{ padding: "32px 0", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>
              Fetching from Toast…{(period === "this_year" || period === "past_year") ? " (first load may take 1–2 min while we fetch each month)" : ""}
            </div>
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
                <div style={{ display: "grid", gridTemplateColumns: isYesterday ? "repeat(2, 1fr)" : "repeat(3, 1fr)", gap: 16 }}>
                  <div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Avg ticket</div>
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: 20, fontWeight: 600 }}>{fmt$(avg)}</div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>per order</div>
                  </div>
                  {!isYesterday && <div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Hourly pace</div>
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: 20, fontWeight: 600 }}>{fmt$(pace)}</div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>per hour so far</div>
                  </div>}
                  <div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>{isYesterday ? "Revenue / 14h" : "Projected"}</div>
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: 20, fontWeight: 600 }}>{fmt$(isYesterday ? rev : projected)}</div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>est. end of day</div>
                  </div>
                </div>
              </div>
            );
          })() : (
            <div>
              {/* Summary row */}
              <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginBottom: 20, paddingBottom: 16, borderBottom: "1px solid var(--line)" }}>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 28, fontWeight: 600 }}>{fmt$(periodData.total)}</span>
                <span style={{ fontSize: 12, color: "var(--muted)" }}>
                  {periodData.day_count} days · {(periodData.days ?? []).reduce((s, d) => s + d.order_count, 0)} orders
                  {(() => {
                    const activeDays = (periodData.days ?? []).filter(d => d.revenue > 0);
                    return activeDays.length > 0 ? ` · avg ${fmt$(periodData.total / activeDays.length)}/trading day` : null;
                  })()}
                </span>
              </div>
              {/* Bar chart */}
              {periodData.days?.length > 0 && (() => {
                const isYearView = period === "this_year" || period === "past_year";
                const chartYear = periodData._year;
                return (
                  <div style={{ overflowX: "auto", paddingBottom: 4, marginBottom: 20 }}>
                    <div style={{ minWidth: isYearView ? 420 : Math.max(300, periodData.days.length * 18) }}>
                      <RevenueBarChart days={periodData.days} mode={isYearView ? "monthly" : "daily"} year={chartYear} />
                    </div>
                  </div>
                );
              })()}
              {/* Daily table */}
              {periodData.days && (
                <div style={{ maxHeight: 280, overflowY: "auto", borderTop: "1px solid var(--line)" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                    <thead style={{ position: "sticky", top: 0, background: "var(--surface)" }}>
                      <tr style={{ color: "var(--muted)", fontSize: 11, textTransform: "uppercase", letterSpacing: 0.05 }}>
                        <th style={{ textAlign: "left", padding: "8px 8px 8px 0", fontWeight: 600 }}>Date</th>
                        <th style={{ textAlign: "right", padding: "8px", fontWeight: 600 }}>Revenue</th>
                        <th style={{ textAlign: "right", padding: "8px 0 8px 8px", fontWeight: 600 }}>Orders</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...periodData.days].reverse().map(day => (
                        <tr key={day.date} style={{ borderTop: "1px solid var(--line)" }}>
                          <td style={{ padding: "7px 8px 7px 0", color: "var(--muted)" }}>{day.date}</td>
                          <td style={{ padding: "7px 8px", fontFamily: "var(--font-mono)", textAlign: "right", fontWeight: 500 }}>{fmt$(day.revenue)}</td>
                          <td style={{ padding: "7px 0 7px 8px", textAlign: "right", color: "var(--muted)" }}>{day.order_count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      {/* ── Per-restaurant cards ── */}
      <SectionTitle sub="Click a location to see its details">{tr(lang, "by_restaurant")}</SectionTitle>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, marginBottom: 32 }}>
        {RESTAURANTS.map((rest) => {
          const restReqs = requests.filter((r) => r.rest === rest.id && r.status === "pending");
          const waiting = !rest.toastConnected;
          return (
            <Card
              key={rest.id}
              onClick={() => navigate("owner", "restaurant", { id: rest.id })}
              role="button"
              style={{ cursor: "pointer", transition: "box-shadow 120ms", display: "flex", flexDirection: "column", gap: 16 }}
            >
              {/* Header */}
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 600 }}>Tuk Tuk Thai</div>
                  <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 2 }}>{rest.name}</div>
                </div>
                <StatusPill kind={rest.toastConnected ? "ok" : "neutral"}>
                  {rest.toastConnected ? tr(lang, "api_connected") : tr(lang, "waiting_info")}
                </StatusPill>
              </div>

              {/* Revenue / Cost */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4 }}>{tr(lang, "revenue")}</div>
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: 20, fontWeight: 500, color: waiting ? "var(--line-strong)" : "var(--fg)" }}>
                    {waiting ? "—" : rest.id === "orange" ? fmt$(_periodCache["today"]?.data?.total ?? _periodCache["today"]?.data?.days?.[0]?.revenue) : "—"}
                  </div>
                  <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>
                    {waiting ? "No data yet" : rest.id === "orange" && _periodCache["today"]?.data ? `${_periodCache["today"].data.order_count ?? _periodCache["today"].data.days?.[0]?.order_count ?? 0} orders today` : "—"}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4 }}>{tr(lang, "cost")}</div>
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: 20, fontWeight: 500, color: waiting ? "var(--line-strong)" : "var(--fg)" }}>—</div>
                  <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>Milestone 4</div>
                </div>
              </div>

              {/* Footer */}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: 12, borderTop: "1px solid var(--line)" }}>
                <div style={{ fontSize: 12, color: "var(--muted)" }}>
                  {restReqs.length > 0
                    ? <span style={{ color: "var(--accent)", fontWeight: 500 }}>{restReqs.length} pending request{restReqs.length > 1 ? "s" : ""}</span>
                    : "No pending requests"}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12, color: "var(--accent)", fontWeight: 500 }}>
                  {tr(lang, "view_location")} <Icon name="arrow_right" size={13} />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* ── Recent transactions ── */}
      <div style={{ marginBottom: 32 }}>
        <SectionTitle sub="Last 5 orders today — Orange">Recent transactions</SectionTitle>
        <Card padded={false}>
          {txnsLoading ? (
            <div style={{ padding: "24px 20px", color: "var(--muted)", fontSize: 13 }}>Loading transactions…</div>
          ) : !txns || txns.transactions.length === 0 ? (
            <div style={{ padding: "24px 20px", color: "var(--muted)", fontSize: 13 }}>No transactions today yet</div>
          ) : (
            txns.transactions.map((tx, i, arr) => (
              <div key={tx.order_number} style={{ padding: "14px 20px", borderBottom: i < arr.length - 1 ? "1px solid var(--line)" : "none", display: "flex", gap: 16, alignItems: "flex-start" }}>
                {/* Left: order # + time */}
                <div style={{ minWidth: 56 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "var(--fg)" }}>#{tx.order_number}</div>
                  <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>{tx.time}</div>
                </div>
                {/* Middle: items */}
                <div style={{ flex: 1 }}>
                  {tx.items.map((item, j) => (
                    <div key={j} style={{ fontSize: 13, color: j === 0 ? "var(--fg)" : "var(--muted)", marginBottom: 2 }}>
                      {item.qty > 1 ? <span style={{ fontWeight: 600, marginRight: 5 }}>{item.qty}×</span> : null}
                      {item.name}
                    </div>
                  ))}
                </div>
                {/* Right: total */}
                <div style={{ fontFamily: "var(--font-mono)", fontSize: 15, fontWeight: 600, whiteSpace: "nowrap" }}>
                  {fmt$(tx.total)}
                </div>
              </div>
            ))
          )}
        </Card>
      </div>

      {/* Cross-location aggregation */}
      {Object.keys(crossTotals).length > 0 && (
        <div>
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
      )}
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
  const filtered = requests
    .filter((q) => filter === "all" || q.status === filter)
    .filter((q) => restFilter === "all" || q.rest === restFilter);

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

      <div style={{ display: "flex", gap: 12, marginBottom: 20, alignItems: "center" }}>
        {/* Status filter */}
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
      </div>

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

export function OwnerAnalytics({ lang, navigate }) {
  const [period, setPeriod] = useState("today");
  const [dishLoading, setDishLoading] = useState(false);
  const [insightLoading, setInsightLoading] = useState(false);
  const [chartView, setChartView] = useState("month");
  const [chartLoading, setChartLoading] = useState(false);
  const [, rerender] = useState(0);

  const fetchDishes = useCallback((p, force = false) => {
    const key = p === "yesterday" ? `yesterday-${getYesterdayStr()}` : p;
    if (!force && _dishCache[key]) return;
    setDishLoading(true);
    api.analytics.topDishes("orange", p)
      .then(d  => { _dishCache[key] = { data: d, fetchedAt: Date.now() }; })
      .catch(() => { _dishCache[key] = { data: null, fetchedAt: Date.now() }; })
      .finally(() => { setDishLoading(false); rerender(n => n + 1); });
  }, []);

  const fetchInsights = useCallback((p, force = false) => {
    const key = p === "yesterday" ? `yesterday-${getYesterdayStr()}` : p;
    if (!force && _insightCache[key]) return;
    setInsightLoading(true);
    api.analytics.orderInsights("orange", p)
      .then(d  => { _insightCache[key] = { data: d, fetchedAt: Date.now() }; })
      .catch(() => { _insightCache[key] = { data: null, fetchedAt: Date.now() }; })
      .finally(() => { setInsightLoading(false); rerender(n => n + 1); });
  }, []);

  const fetchChart = useCallback((v, force = false) => {
    if (!force && _chartCache[v]) return;
    setChartLoading(true);
    const now = new Date();
    const f =
      v === "month"      ? () => api.revenue.lastMonth("orange") :
      v === "this_year"  ? () => api.revenue.thisYear("orange").then(d => ({ ...d, _year: now.getFullYear() })) :
                           () => api.revenue.range("orange", `${now.getFullYear() - 1}-01-01`, `${now.getFullYear() - 1}-12-31`).then(d => ({ ...d, _year: now.getFullYear() - 1 }));
    f().then(d  => { _chartCache[v] = { data: d, fetchedAt: Date.now() }; })
      .catch(() => { _chartCache[v] = { data: null, fetchedAt: Date.now() }; })
      .finally(() => { setChartLoading(false); rerender(n => n + 1); });
  }, []);

  useEffect(() => { fetchDishes(period); fetchInsights(period); }, [period]);
  useEffect(() => { fetchChart(chartView); }, [chartView]);

  const analyticsCacheKey = period === "yesterday" ? `yesterday-${getYesterdayStr()}` : period;
  const data        = _dishCache[analyticsCacheKey]?.data;
  const chartData   = _chartCache[chartView]?.data;
  const insightData = _insightCache[analyticsCacheKey]?.data;
  const topDishes   = data?.top_dishes || [];
  const byService   = data?.by_service || {};

  return (
    <div style={{ padding: "32px 40px 80px", maxWidth: 1280, margin: "0 auto" }}>
      <button onClick={() => navigate("owner", "dashboard")} style={{ background: "transparent", border: 0, padding: 0, color: "var(--accent)", cursor: "pointer", fontFamily: "inherit", fontSize: 12, fontWeight: 500, marginBottom: 16, display: "inline-flex", alignItems: "center", gap: 4 }}>
        <Icon name="arrow_left" size={14} /> {tr(lang, "dashboard")}
      </button>
      <PageHeader title="Analytics" sub="Top selling dishes and revenue trends — Orange" />

      {/* ── Revenue chart ── */}
      <div style={{ marginBottom: 32 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <SectionTitle>Revenue chart</SectionTitle>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {[{ key: "month", label: "Last month" }, { key: "this_year", label: "This year" }, { key: "past_year", label: "Past year" }].map(v => (
              <button key={v.key} onClick={() => setChartView(v.key)} style={{ padding: "5px 14px", borderRadius: 8, border: "1px solid var(--line)", background: chartView === v.key ? "var(--fg)" : "var(--surface)", color: chartView === v.key ? "var(--bg)" : "var(--muted)", fontFamily: "inherit", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                {v.label}
              </button>
            ))}
            <RefreshBtn loading={chartLoading} fetchedAt={_chartCache[chartView]?.fetchedAt} onClick={() => fetchChart(chartView, true)} />
          </div>
        </div>
        <Card>
          {chartLoading && !chartData ? (
            <div style={{ padding: "32px 0", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>
              Loading… {chartView === "year" ? "(may take ~30 seconds)" : ""}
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
                <div style={{ minWidth: (chartView === "month") ? Math.max(300, (chartData.days || []).length * 18) : 420 }}>
                  <RevenueBarChart
                    days={chartData.days || []}
                    mode={chartView === "month" ? "daily" : "monthly"}
                    year={chartData._year}
                  />
                </div>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* ── Top dishes ── */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
            <SectionTitle>Top dishes</SectionTitle>
            <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
              {ANALYTICS_PERIODS.map(p => (
                <button key={p.key} onClick={() => setPeriod(p.key)} style={{ padding: "4px 10px", borderRadius: 7, border: "1px solid var(--line)", background: period === p.key ? "var(--fg)" : "var(--surface)", color: period === p.key ? "var(--bg)" : "var(--muted)", fontFamily: "inherit", fontSize: 11, fontWeight: 600, cursor: "pointer" }}>
                  {p.label}
                </button>
              ))}
              <RefreshBtn loading={dishLoading} fetchedAt={_dishCache[analyticsCacheKey]?.fetchedAt} onClick={() => fetchDishes(period, true)} />
            </div>
          </div>
          <Card padded={false}>
            {dishLoading && !data ? (
              <div style={{ padding: "32px 20px", color: "var(--muted)", fontSize: 13 }}>Fetching from Toast…</div>
            ) : topDishes.length === 0 ? (
              <div style={{ padding: "32px 20px", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>No data for this period</div>
            ) : topDishes.map((dish, i) => {
              const pct = topDishes[0].qty > 0 ? Math.round((dish.qty / topDishes[0].qty) * 100) : 0;
              return (
                <div key={dish.name} style={{ padding: "14px 20px", borderBottom: i < topDishes.length - 1 ? "1px solid var(--line)" : "none" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--muted)", width: 20, textAlign: "right" }}>#{i + 1}</span>
                      <span style={{ fontSize: 13, fontWeight: 500 }}>{dish.name}</span>
                    </div>
                    <div style={{ display: "flex", gap: 16, fontSize: 12 }}>
                      <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{dish.qty.toLocaleString()}</span>
                      <span style={{ color: "var(--muted)", fontFamily: "var(--font-mono)" }}>{fmt$(dish.revenue)}</span>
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
        <div>
          <SectionTitle style={{ marginBottom: 16 }}>By service period</SectionTitle>
          <Card padded={false}>
            {dishLoading && !data ? (
              <div style={{ padding: "32px 20px", color: "var(--muted)", fontSize: 13 }}>Fetching from Toast…</div>
            ) : Object.keys(byService).length === 0 ? (
              <div style={{ padding: "32px 20px", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>No data for this period</div>
            ) : (() => {
              // by_service = { "Dinner": [{name, qty, revenue}, ...], ... }
              // Sum dish revenues to get total per service period
              const entries = Object.entries(byService).map(([svc, dishes]) => ({
                svc,
                dishes: [...dishes].sort((a, b) => b.revenue - a.revenue),
                revenue: dishes.reduce((s, d) => s + d.revenue, 0),
                qty: dishes.reduce((s, d) => s + d.qty, 0),
              })).sort((a, b) => b.revenue - a.revenue);
              const maxRev = entries[0]?.revenue || 1;
              return entries.map((row, i) => (
                <div key={row.svc} style={{ padding: "14px 20px", borderBottom: i < entries.length - 1 ? "1px solid var(--line)" : "none" }}>
                  {/* header */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                      <span style={{ fontSize: 13, fontWeight: 500 }}>{row.svc}</span>
                      {SERVICE_HOURS[row.svc] && (
                        <span style={{ fontSize: 11, color: "var(--muted)" }}>{SERVICE_HOURS[row.svc]}</span>
                      )}
                    </div>
                    <div style={{ display: "flex", gap: 16, fontSize: 12 }}>
                      <span style={{ color: "var(--muted)" }}>{row.qty.toLocaleString()} items sold</span>
                      <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{fmt$(row.revenue)}</span>
                    </div>
                  </div>
                  {/* bar */}
                  <div style={{ height: 3, background: "var(--line)", borderRadius: 2, overflow: "hidden", marginBottom: 12 }}>
                    <div style={{ height: "100%", width: Math.round((row.revenue / maxRev) * 100) + "%", background: "var(--fg)", borderRadius: 2 }} />
                  </div>
                  {/* donut + top dishes side by side */}
                  <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
                    <DonutChart dishes={row.dishes} size={80} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      {row.dishes.slice(0, 3).map((d, rank) => {
                        const pct = Math.round((d.revenue / row.revenue) * 100);
                        return (
                          <div key={d.name} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: rank < 2 ? 6 : 0 }}>
                            <span style={{ width: 8, height: 8, borderRadius: "50%", background: DONUT_COLORS[rank], flexShrink: 0 }} />
                            <span style={{ fontSize: 12, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.name}</span>
                            <span style={{ fontSize: 11, color: "var(--muted)", flexShrink: 0 }}>{pct}%</span>
                            <span style={{ fontSize: 11, color: "var(--muted)", flexShrink: 0 }}>×{d.qty}</span>
                            <span style={{ fontSize: 11, fontFamily: "var(--font-mono)", flexShrink: 0 }}>{fmt$(d.revenue)}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ));
            })()}
          </Card>
        </div>

        {/* ── Order insights ── */}
        <div style={{ marginTop: 32 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
            <SectionTitle>Order insights</SectionTitle>
            <RefreshBtn loading={insightLoading} fetchedAt={_insightCache[analyticsCacheKey]?.fetchedAt} onClick={() => fetchInsights(period, true)} />
          </div>
          {insightLoading && !insightData ? (
            <div style={{ padding: "32px 0", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>Fetching from Toast…</div>
          ) : insightData ? (() => {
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
          })() : null}
        </div>
      </div>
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
