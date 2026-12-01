import { useState, useEffect } from 'react';
import { tr, REQUESTS, MY_REQUESTS } from './lib/i18n';
import { Toast, Icon } from './components/ui';
import {
  SiteMap, OwnerDashboard, OwnerAnalytics, OwnerRequests, OwnerRestaurantDetail,
  OwnerMenu, OwnerStock, hasRecipes,
  WorkerHome, WorkerRequest, WorkerMyRequests,
  Login, NoRestaurant,
  _buildPeriodOptions,
} from './screens/index';
import { api } from './lib/api';

function parseJwt(token) {
  try {
    return JSON.parse(atob(token.split('.')[1]));
  } catch {
    return null;
  }
}

function navLinkStyle(active) {
  return {
    height: 32, padding: "0 10px",
    background: active ? "var(--surface-2)" : "transparent",
    border: 0, borderRadius: 7,
    color: active ? "var(--fg)" : "var(--muted)",
    fontSize: 13, fontWeight: 500,
    cursor: "pointer", fontFamily: "inherit",
    display: "inline-flex", alignItems: "center", gap: 4,
  };
}

function TopNav({ lang, role, screen, navigate, isWorker, isSitemap, user, onLogout, recipesExist }) {
  return (
    <header style={{
      height: 56, background: "var(--surface)", borderBottom: "1px solid var(--line)",
      padding: "0 24px", display: "flex", alignItems: "center", justifyContent: "space-between",
      gap: 24, position: "sticky", top: 0, zIndex: 5,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
        <button onClick={() => navigate(role, "sitemap")} style={{ background: "transparent", border: 0, padding: 0, cursor: "pointer", display: "flex", alignItems: "center", gap: 8, fontFamily: "inherit", color: "var(--fg)" }}>
          <div style={{ width: 22, height: 22, borderRadius: 6, background: "var(--fg)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--bg)", fontSize: 12, fontWeight: 700 }}>m</div>
          <span style={{ fontSize: 14, fontWeight: 600, letterSpacing: "-0.01em" }}>{tr(lang, "appName")}</span>
        </button>

        <div style={{ fontSize: 11, padding: "3px 8px", borderRadius: 999, background: "var(--surface-2)", color: "var(--muted)", border: "1px solid var(--line)", textTransform: "uppercase", letterSpacing: 0.06, fontWeight: 600 }}>
          {tr(lang, "role_" + role)}
        </div>

        {!isWorker && !isSitemap && role === "owner" && (
          <nav style={{ display: "flex", gap: 4, marginLeft: 8 }}>
            {[
              { k: "dashboard", label: "Dashboard" },
              { k: "analytics", label: "Analytics" },
              { k: "requests",  label: "Requests" },
              { k: "menu",      label: "Menu" },
              ...(recipesExist ? [{ k: "stock", label: "Stock" }] : []),
            ].map((n) => (
              <button key={n.k} onClick={() => navigate("owner", n.k)} style={navLinkStyle(screen === n.k)}>
                {n.label}
              </button>
            ))}
          </nav>
        )}

        {!isSitemap && (
          <button onClick={() => navigate(role, "sitemap")} style={{ ...navLinkStyle(false), color: "var(--muted)" }}>
            <Icon name="map" size={13} /> <span style={{ marginLeft: 4 }}>{tr(lang, "sitemap")}</span>
          </button>
        )}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {!isWorker && <Icon name="bell" size={16} stroke="var(--muted)" />}
        {user && (
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 12, color: "var(--muted)", fontWeight: 500 }}>{user.name}</span>
            <button onClick={onLogout} style={{ border: "1px solid var(--line)", background: "var(--surface-2)", borderRadius: 6, padding: "3px 8px", cursor: "pointer", fontFamily: "inherit", fontSize: 11, fontWeight: 600, color: "var(--muted)" }}>
              Sign out
            </button>
          </div>
        )}
        <div style={{ width: 28, height: 28, borderRadius: 999, background: "var(--surface-2)", border: "1px solid var(--line)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--muted)" }}>
          <Icon name="user" size={14} />
        </div>
      </div>
    </header>
  );
}

export default function App() {
  const [lang, setLang] = useState("en");
  const [dark, setDark] = useState(false);
  const [globalPeriod, setGlobalPeriod] = useState(() => localStorage.getItem("mise_period") || "today");
  const setPeriodAndStore = (p) => { localStorage.setItem("mise_period", p); setGlobalPeriod(p); };
  const [requests, setRequests] = useState(REQUESTS);
  const [myRequests, setMyRequests] = useState(MY_REQUESTS);
  const [toastMsg, setToastMsg] = useState(null);
  const [recipesExist, setRecipesExist] = useState(() => hasRecipes());

  // Auth bypassed — always logged in as owner for now
  const [user, setUser] = useState({ name: "Owner", role: "owner", restaurants: ["orange"], email: "owner@restaurant.com" });

  const initialRole = "owner";
  const initialScreen = "dashboard";
  const [route, setRoute] = useState({ role: initialRole, screen: initialScreen, params: null });

  const logout = () => {
    localStorage.removeItem("auth_token");
    setUser(null);
  };

  const handleLogin = (userData) => {
    setUser(userData);
    setRoute({ role: userData.role === "worker" ? "worker" : "owner", screen: userData.role === "worker" ? "home" : "dashboard", params: null });
  };

  useEffect(() => {
    const handler = () => logout();
    window.addEventListener("auth:logout", handler);
    return () => window.removeEventListener("auth:logout", handler);
  }, []);

  useEffect(() => {
    let lastErr = 0;
    const handler = () => {
      const now = Date.now();
      if (now - lastErr < 5000) return; // debounce — one toast per 5s burst
      lastErr = now;
      setToastMsg("Could not reach server — check your connection.");
    };
    window.addEventListener("api:error", handler);
    return () => window.removeEventListener("api:error", handler);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.documentElement.lang = lang;
  }, [dark, lang]);

  const navigate = (role, screen, params) => setRoute({ role, screen, params: params || null });
  const toast = (msg) => setToastMsg(msg);
  const addRequest = (req) => {
    setMyRequests((rs) => [req, ...rs]);
    setRequests((rs) => [{ ...req, rest: "orange", by: "Worker - Orange", note: "", when: 0 }, ...rs]);
  };

  const isWorker  = route.role === "worker" && route.screen !== "sitemap";
  const isSitemap = route.screen === "sitemap";

  const renderScreen = () => {
    if (isSitemap) return <SiteMap lang={lang} navigate={navigate} />;
    if (route.role === "owner") {
      if (route.screen === "dashboard") return <OwnerDashboard lang={lang} navigate={navigate} requests={requests} period={globalPeriod} setPeriod={setPeriodAndStore} />;
      if (route.screen === "analytics") return <OwnerAnalytics lang={lang} navigate={navigate} unifiedPeriod={globalPeriod} setUnifiedPeriod={setPeriodAndStore} />;
      if (route.screen === "requests")   return <OwnerRequests        lang={lang} navigate={navigate} requests={requests} setRequests={setRequests} toast={toast} />;
      if (route.screen === "restaurant") return <OwnerRestaurantDetail lang={lang} navigate={navigate} requests={requests} setRequests={setRequests} toast={toast} params={route.params} />;
      if (route.screen === "menu")       return <OwnerMenu lang={lang} navigate={navigate} onRecipesChange={() => setRecipesExist(hasRecipes())} />;
      if (route.screen === "stock")      return <OwnerStock lang={lang} navigate={navigate} period={globalPeriod} setPeriod={setPeriodAndStore} />;
    }
    if (route.role === "worker") {
      if (route.screen === "home")       return <WorkerHome       lang={lang} navigate={navigate} myRequests={myRequests} />;
      if (route.screen === "request")    return <WorkerRequest    lang={lang} navigate={navigate} addRequest={addRequest} toast={toast} />;
      if (route.screen === "myrequests") return <WorkerMyRequests lang={lang} navigate={navigate} myRequests={myRequests} />;
    }
    return <SiteMap lang={lang} navigate={navigate} />;
  };

  // Auth gates disabled — add back when auth is ready

  return (
    <div className={"ms-app" + (isWorker ? " ms-app-mobile" : "")} style={{ minHeight: "100vh", background: "var(--bg)", color: "var(--fg)" }}>
      <TopNav lang={lang} role={route.role} screen={route.screen} navigate={navigate} isWorker={isWorker} isSitemap={isSitemap} user={user} onLogout={logout} recipesExist={recipesExist} />

      {isWorker ? (
        <div style={{ background: "var(--surface-2)", minHeight: "calc(100vh - 56px)", padding: "16px 0" }}>
          <div style={{ maxWidth: 440, margin: "0 auto", background: "var(--bg)", borderRadius: 24, border: "1px solid var(--line)", overflow: "hidden", minHeight: "calc(100vh - 88px)" }}>
            {renderScreen()}
          </div>
        </div>
      ) : renderScreen()}

      {/* Tweaks toolbar */}
      {route.role === "owner" && !isSitemap && (() => {
        const byYear = _buildPeriodOptions();
        const now = new Date();
        const thisYear = now.getFullYear();
        const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
        return (
          <div style={{ position: "fixed", bottom: 16, right: 16, zIndex: 50 }}>
            <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 10, padding: "10px 14px", display: "flex", gap: 10, alignItems: "center", boxShadow: "0 4px 16px rgba(0,0,0,0.08)", flexWrap: "wrap" }}>
              <span style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--muted)" }}>Period</span>
              <select
                value={globalPeriod}
                onChange={e => setPeriodAndStore(e.target.value)}
                style={{ border: "1px solid var(--line)", background: "var(--surface-2)", borderRadius: 6, padding: "3px 8px", cursor: "pointer", fontFamily: "inherit", fontSize: 11, fontWeight: 600, color: "var(--fg)" }}
              >
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                {Object.keys(byYear).sort((a, b) => b - a).map(yr => (
                  <optgroup key={yr} label={yr === String(thisYear) ? `${yr} (this year)` : yr}>
                    {byYear[yr].slice().reverse().map(mo => {
                      const val = `${yr}-${String(mo).padStart(2, "0")}`;
                      return <option key={val} value={val}>{MONTH_NAMES[mo - 1]} {yr}</option>;
                    })}
                  </optgroup>
                ))}
                {Object.keys(byYear).filter(yr => parseInt(yr) < thisYear).length > 0 && (
                  <optgroup label="Full year">
                    {Object.keys(byYear).filter(yr => parseInt(yr) < thisYear).sort((a, b) => b - a).map(yr => (
                      <option key={yr} value={yr}>{yr} (full year)</option>
                    ))}
                  </optgroup>
                )}
              </select>
              <div style={{ width: 1, height: 16, background: "var(--line)" }} />
              <button onClick={() => setLang(l => l === "en" ? "th" : "en")} style={{ border: "1px solid var(--line)", background: "var(--surface-2)", borderRadius: 6, padding: "3px 8px", cursor: "pointer", fontFamily: "inherit", fontSize: 11, fontWeight: 600, color: "var(--fg)" }}>
                {lang === "en" ? "ไทย" : "EN"}
              </button>
              <button onClick={() => navigate("owner", "dashboard")} style={{ border: "1px solid var(--line)", background: "var(--surface-2)", color: "var(--muted)", borderRadius: 6, padding: "3px 8px", cursor: "pointer", fontFamily: "inherit", fontSize: 11, fontWeight: 600 }}>Owner</button>
              <button onClick={() => navigate("worker", "home")} style={{ border: "1px solid var(--line)", background: "var(--surface-2)", color: "var(--muted)", borderRadius: 6, padding: "3px 8px", cursor: "pointer", fontFamily: "inherit", fontSize: 11, fontWeight: 600 }}>Worker</button>
              <button onClick={() => setDark(d => !d)} style={{ border: "1px solid var(--line)", background: "var(--surface-2)", borderRadius: 6, padding: "3px 8px", cursor: "pointer", fontFamily: "inherit", fontSize: 11, color: "var(--fg)" }}>{dark ? "☀️" : "🌙"}</button>
            </div>
          </div>
        );
      })()}

      {/* Worker / sitemap tweaks */}
      {(isWorker || isSitemap) && (
        <div style={{ position: "fixed", bottom: 16, right: 16, zIndex: 50 }}>
          <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 10, padding: "10px 14px", display: "flex", gap: 10, alignItems: "center", boxShadow: "0 4px 16px rgba(0,0,0,0.08)" }}>
            <button onClick={() => setLang(l => l === "en" ? "th" : "en")} style={{ border: "1px solid var(--line)", background: "var(--surface-2)", borderRadius: 6, padding: "3px 8px", cursor: "pointer", fontFamily: "inherit", fontSize: 11, fontWeight: 600, color: "var(--fg)" }}>
              {lang === "en" ? "ไทย" : "EN"}
            </button>
            <button onClick={() => navigate("owner", "dashboard")} style={{ border: "1px solid var(--line)", background: "var(--surface-2)", color: "var(--muted)", borderRadius: 6, padding: "3px 8px", cursor: "pointer", fontFamily: "inherit", fontSize: 11, fontWeight: 600 }}>Owner</button>
            <button onClick={() => navigate("worker", "home")} style={{ border: "1px solid var(--line)", background: route.role === "worker" ? "var(--fg)" : "var(--surface-2)", color: route.role === "worker" ? "var(--bg)" : "var(--muted)", borderRadius: 6, padding: "3px 8px", cursor: "pointer", fontFamily: "inherit", fontSize: 11, fontWeight: 600 }}>Worker</button>
            <button onClick={() => setDark(d => !d)} style={{ border: "1px solid var(--line)", background: "var(--surface-2)", borderRadius: 6, padding: "3px 8px", cursor: "pointer", fontFamily: "inherit", fontSize: 11, color: "var(--fg)" }}>{dark ? "☀️" : "🌙"}</button>
          </div>
        </div>
      )}

      <Toast msg={toastMsg} onDone={() => setToastMsg(null)} />
    </div>
  );
}
