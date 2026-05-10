import { useState, useEffect } from 'react';
import { tr, REQUESTS, MY_REQUESTS } from './lib/i18n';
import { Toast, Icon } from './components/ui';
import {
  SiteMap, OwnerDashboard, OwnerAnalytics, OwnerRequests, OwnerRestaurantDetail,
  WorkerHome, WorkerRequest, WorkerMyRequests,
} from './screens/index';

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

function TopNav({ lang, role, screen, navigate, isWorker, isSitemap }) {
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
              { k: "dashboard", label: "dashboard" },
              { k: "analytics", label: "analytics" },
              { k: "requests",  label: "stock_requests" },
            ].map((n) => (
              <button key={n.k} onClick={() => navigate("owner", n.k)} style={navLinkStyle(screen === n.k)}>
                {tr(lang, n.label)}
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
  const [route, setRoute] = useState({ role: "owner", screen: "dashboard", params: null });
  const [requests, setRequests] = useState(REQUESTS);
  const [myRequests, setMyRequests] = useState(MY_REQUESTS);
  const [toastMsg, setToastMsg] = useState(null);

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
      if (route.screen === "dashboard") return <OwnerDashboard lang={lang} navigate={navigate} requests={requests} />;
      if (route.screen === "analytics") return <OwnerAnalytics lang={lang} navigate={navigate} />;
      if (route.screen === "requests")   return <OwnerRequests        lang={lang} navigate={navigate} requests={requests} setRequests={setRequests} toast={toast} />;
      if (route.screen === "restaurant") return <OwnerRestaurantDetail lang={lang} navigate={navigate} requests={requests} setRequests={setRequests} toast={toast} params={route.params} />;
    }
    if (route.role === "worker") {
      if (route.screen === "home")       return <WorkerHome       lang={lang} navigate={navigate} myRequests={myRequests} />;
      if (route.screen === "request")    return <WorkerRequest    lang={lang} navigate={navigate} addRequest={addRequest} toast={toast} />;
      if (route.screen === "myrequests") return <WorkerMyRequests lang={lang} navigate={navigate} myRequests={myRequests} />;
    }
    return <SiteMap lang={lang} navigate={navigate} />;
  };

  return (
    <div className={"ms-app" + (isWorker ? " ms-app-mobile" : "")} style={{ minHeight: "100vh", background: "var(--bg)", color: "var(--fg)" }}>
      <TopNav lang={lang} role={route.role} screen={route.screen} navigate={navigate} isWorker={isWorker} isSitemap={isSitemap} />

      {isWorker ? (
        <div style={{ background: "var(--surface-2)", minHeight: "calc(100vh - 56px)", padding: "16px 0" }}>
          <div style={{ maxWidth: 440, margin: "0 auto", background: "var(--bg)", borderRadius: 24, border: "1px solid var(--line)", overflow: "hidden", minHeight: "calc(100vh - 88px)" }}>
            {renderScreen()}
          </div>
        </div>
      ) : renderScreen()}

      {/* Dev toolbar */}
      <div style={{ position: "fixed", bottom: 16, right: 16, zIndex: 50 }}>
        <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 10, padding: "10px 14px", display: "flex", gap: 10, alignItems: "center", boxShadow: "0 4px 16px rgba(0,0,0,0.08)" }}>
          <button onClick={() => setLang(l => l === "en" ? "th" : "en")} style={{ border: "1px solid var(--line)", background: "var(--surface-2)", borderRadius: 6, padding: "3px 8px", cursor: "pointer", fontFamily: "inherit", fontSize: 11, fontWeight: 600, color: "var(--fg)" }}>
            {lang === "en" ? "ไทย" : "EN"}
          </button>
          <button onClick={() => navigate("owner", "dashboard")} style={{ border: "1px solid var(--line)", background: route.role === "owner" ? "var(--fg)" : "var(--surface-2)", color: route.role === "owner" ? "var(--bg)" : "var(--muted)", borderRadius: 6, padding: "3px 8px", cursor: "pointer", fontFamily: "inherit", fontSize: 11, fontWeight: 600 }}>Owner</button>
          <button onClick={() => navigate("worker", "home")} style={{ border: "1px solid var(--line)", background: route.role === "worker" ? "var(--fg)" : "var(--surface-2)", color: route.role === "worker" ? "var(--bg)" : "var(--muted)", borderRadius: 6, padding: "3px 8px", cursor: "pointer", fontFamily: "inherit", fontSize: 11, fontWeight: 600 }}>Worker</button>
          <button onClick={() => setDark(d => !d)} style={{ border: "1px solid var(--line)", background: "var(--surface-2)", borderRadius: 6, padding: "3px 8px", cursor: "pointer", fontFamily: "inherit", fontSize: 11, color: "var(--fg)" }}>{dark ? "☀️" : "🌙"}</button>
        </div>
      </div>

      <Toast msg={toastMsg} onDone={() => setToastMsg(null)} />
    </div>
  );
}
