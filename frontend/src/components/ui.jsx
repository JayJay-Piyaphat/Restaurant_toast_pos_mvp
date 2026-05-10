import { useEffect } from 'react';

export function Card({ children, style, className = "", padded = true, onClick, role }) {
  return (
    <div onClick={onClick} role={role} className={"ms-card " + className} style={{
      background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 12,
      padding: padded ? 20 : 0, cursor: onClick ? "pointer" : "default", ...style,
    }}>
      {children}
    </div>
  );
}

export function Stat({ label, value, sub, accent }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <div style={{ fontSize: 12, color: "var(--muted)", letterSpacing: 0.01 }}>{label}</div>
      <div style={{
        fontFamily: "var(--font-mono)", fontSize: 28, fontWeight: 500, letterSpacing: "-0.01em",
        color: accent || "var(--fg)", fontVariantNumeric: "tabular-nums",
      }}>{value}</div>
      {sub ? <div style={{ fontSize: 12, color: "var(--muted)", fontVariantNumeric: "tabular-nums" }}>{sub}</div> : null}
    </div>
  );
}

export function StatusPill({ kind, children }) {
  const map = {
    ok:       { bg: "var(--ok-bg)",     fg: "var(--ok-fg)",     dot: "var(--ok-fg)" },
    flagged:  { bg: "var(--warn-bg)",   fg: "var(--warn-fg)",   dot: "var(--warn-fg)" },
    review:   { bg: "var(--info-bg)",   fg: "var(--info-fg)",   dot: "var(--info-fg)" },
    pending:  { bg: "var(--info-bg)",   fg: "var(--info-fg)",   dot: "var(--info-fg)" },
    approved: { bg: "var(--ok-bg)",     fg: "var(--ok-fg)",     dot: "var(--ok-fg)" },
    rejected: { bg: "var(--surface-2)", fg: "var(--muted)",     dot: "var(--muted)" },
    neutral:  { bg: "var(--surface-2)", fg: "var(--muted)",     dot: "var(--muted)" },
  };
  const c = map[kind] || map.neutral;
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 8px 3px 7px",
      background: c.bg, color: c.fg, borderRadius: 999, fontSize: 11.5, fontWeight: 500,
      lineHeight: 1.2, whiteSpace: "nowrap",
    }}>
      <span style={{ width: 5, height: 5, borderRadius: 999, background: c.dot, flexShrink: 0 }} />
      {children}
    </span>
  );
}

export function CompareBars({ expected, actual, max, flagged }) {
  const expPct = Math.min(100, (expected / max) * 100);
  const actPct = Math.min(100, (actual / max) * 100);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 180 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ width: 44, fontSize: 10.5, color: "var(--muted)", textTransform: "uppercase", letterSpacing: 0.05 }}>EXP</div>
        <div style={{ flex: 1, height: 8, background: "var(--surface-2)", borderRadius: 4, overflow: "hidden" }}>
          <div style={{ width: expPct + "%", height: "100%", background: "var(--fg-3)", borderRadius: 4 }} />
        </div>
        <div style={{ width: 56, fontFamily: "var(--font-mono)", fontSize: 12, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
          {expected.toFixed(expected < 10 ? 1 : 0)}
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ width: 44, fontSize: 10.5, color: "var(--muted)", textTransform: "uppercase", letterSpacing: 0.05 }}>ACT</div>
        <div style={{ flex: 1, height: 8, background: "var(--surface-2)", borderRadius: 4, overflow: "hidden" }}>
          <div style={{ width: actPct + "%", height: "100%", background: flagged ? "var(--warn-fg)" : "var(--accent)", borderRadius: 4 }} />
        </div>
        <div style={{
          width: 56, fontFamily: "var(--font-mono)", fontSize: 12, textAlign: "right",
          color: flagged ? "var(--warn-fg)" : "var(--fg)", fontVariantNumeric: "tabular-nums",
          fontWeight: flagged ? 600 : 400,
        }}>
          {actual.toFixed(actual < 10 ? 1 : 0)}
        </div>
      </div>
    </div>
  );
}

export function Sparkline({ data, width = 120, height = 32, color = "var(--accent)" }) {
  if (!data || data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const step = width / (data.length - 1);
  const points = data.map((v, i) => `${i * step},${height - ((v - min) / range) * (height - 4) - 2}`).join(" ");
  const lastX = (data.length - 1) * step;
  const lastY = height - ((data[data.length - 1] - min) / range) * (height - 4) - 2;
  return (
    <svg width={width} height={height} style={{ display: "block" }}>
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lastX} cy={lastY} r="2.5" fill={color} />
    </svg>
  );
}

export function Btn({ children, onClick, variant = "ghost", size = "md", disabled, style, fullWidth, type = "button" }) {
  const variants = {
    primary: { bg: "var(--fg)",      fg: "var(--bg)",      border: "var(--fg)" },
    accent:  { bg: "var(--accent)",  fg: "#fff",           border: "var(--accent)" },
    ghost:   { bg: "transparent",    fg: "var(--fg)",      border: "var(--line)" },
    quiet:   { bg: "transparent",    fg: "var(--fg)",      border: "transparent" },
    danger:  { bg: "transparent",    fg: "var(--warn-fg)", border: "var(--line)" },
    ok:      { bg: "transparent",    fg: "var(--ok-fg)",   border: "var(--line)" },
  };
  const sizes = {
    sm: { p: "5px 10px",  fs: 12, h: 26 },
    md: { p: "8px 14px",  fs: 13, h: 34 },
    lg: { p: "12px 18px", fs: 14, h: 44 },
  };
  const v = variants[variant];
  const s = sizes[size];
  return (
    <button type={type} onClick={onClick} disabled={disabled} style={{
      display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
      padding: s.p, height: s.h, background: v.bg, color: v.fg,
      border: "1px solid " + v.border, borderRadius: 8, fontSize: s.fs, fontWeight: 500,
      fontFamily: "inherit", cursor: disabled ? "not-allowed" : "pointer",
      opacity: disabled ? 0.5 : 1, transition: "background 120ms, transform 80ms",
      width: fullWidth ? "100%" : undefined, whiteSpace: "nowrap", ...style,
    }}
      onMouseDown={(e) => (e.currentTarget.style.transform = "translateY(0.5px)")}
      onMouseUp={(e) => (e.currentTarget.style.transform = "")}
      onMouseLeave={(e) => (e.currentTarget.style.transform = "")}
    >
      {children}
    </button>
  );
}

export function Field({ label, children, hint }) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={{ fontSize: 12, color: "var(--muted)", fontWeight: 500 }}>{label}</span>
      {children}
      {hint ? <span style={{ fontSize: 11.5, color: "var(--muted)" }}>{hint}</span> : null}
    </label>
  );
}

export function SectionTitle({ children, sub, right }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, marginBottom: 12 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600, letterSpacing: "-0.005em" }}>{children}</h2>
        {sub ? <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 4 }}>{sub}</div> : null}
      </div>
      {right}
    </div>
  );
}

export function PageHeader({ title, sub, right }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 24, marginBottom: 24 }}>
      <div style={{ maxWidth: 640 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em" }}>{title}</h1>
        {sub ? <div style={{ fontSize: 13.5, color: "var(--muted)", marginTop: 6, lineHeight: 1.5 }}>{sub}</div> : null}
      </div>
      {right}
    </div>
  );
}

export function Icon({ name, size = 16, stroke = "currentColor" }) {
  const paths = {
    home: "M3 11l9-8 9 8M5 9.5V20a1 1 0 001 1h4v-6h4v6h4a1 1 0 001-1V9.5",
    dash: "M3 13h7V3H3v10zM14 21h7V11h-7v10zM3 21h7v-6H3v6zM14 9h7V3h-7v6z",
    chart: "M3 20h18M5 16V9m4 7V5m4 11v-9m4 9v-5",
    inbox: "M3 13l2.5-7h13L21 13M3 13v6h18v-6M3 13h5l1.5 2h5L16 13h5",
    plus: "M12 5v14M5 12h14",
    minus: "M5 12h14",
    check: "M4 12l5 5 11-12",
    x: "M6 6l12 12M6 18L18 6",
    arrow_right: "M5 12h14m-6-6l6 6-6 6",
    arrow_left: "M19 12H5m6-6l-6 6 6 6",
    bell: "M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M9 21a3 3 0 006 0",
    search: "M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3",
    user: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0",
    settings: "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3h.1a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8v.1a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z",
    map: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3V6zM9 3v15M15 6v15",
    cart: "M3 4h2l2.5 12h11l2-9H6M9 20a1 1 0 100-2 1 1 0 000 2zm9 0a1 1 0 100-2 1 1 0 000 2z",
    box: "M3 7l9-4 9 4M3 7v10l9 4 9-4V7M3 7l9 4m0 0l9-4m-9 4v10",
    flag: "M4 21V4M4 4h13l-2 4 2 4H4",
    clock: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2",
    logout: "M15 17l5-5-5-5M20 12H9M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4",
    grid: "M4 4h7v7H4V4zm9 0h7v7h-7V4zM4 13h7v7H4v-7zm9 0h7v7h-7v-7z",
    list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
    moon: "M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z",
    sun: "M12 17a5 5 0 100-10 5 5 0 000 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4",
    globe: "M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18",
  };
  const d = paths[name];
  if (!d) return null;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke}
      strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <path d={d} />
    </svg>
  );
}

export function Toast({ msg, onDone }) {
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(onDone, 2400);
    return () => clearTimeout(t);
  }, [msg]);
  if (!msg) return null;
  return (
    <div style={{
      position: "fixed", bottom: 24, left: "50%", transform: "translateX(-50%)",
      background: "var(--fg)", color: "var(--bg)", padding: "10px 18px", borderRadius: 999,
      fontSize: 13, fontWeight: 500, boxShadow: "0 6px 24px rgba(0,0,0,0.15)", zIndex: 100,
      animation: "ms-toast-in 200ms ease-out",
    }}>
      {msg}
    </div>
  );
}

export function inputStyle() {
  return {
    height: 36, padding: "0 10px", border: "1px solid var(--line)", borderRadius: 8,
    background: "var(--surface)", color: "var(--fg)", fontSize: 13, outline: "none",
    width: "100%",
  };
}
