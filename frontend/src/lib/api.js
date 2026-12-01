const BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

function getToken() {
  return localStorage.getItem("auth_token");
}

async function get(path) {
  const token = getToken();
  const r = await fetch(`${BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (r.status === 401) {
    localStorage.removeItem("auth_token");
    window.dispatchEvent(new Event("auth:logout"));
    throw new Error("401");
  }
  if (!r.ok) {
    window.dispatchEvent(new CustomEvent("api:error", { detail: { status: r.status, path } }));
    throw new Error(`API ${r.status}: ${path}`);
  }
  return r.json();
}

async function post(path, body) {
  const r = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.detail || `API ${r.status}`);
  }
  return r.json();
}

export const api = {
  auth: {
    login: (email, password) => post("/auth/login", { email, password }),
    me: () => get("/auth/me"),
  },
  revenue: {
    today: (restaurant = "orange") =>
      get(`/api/toast/revenue/today?restaurant=${restaurant}`),
    lastMonth: (restaurant = "orange") =>
      get(`/api/toast/revenue/last-month?restaurant=${restaurant}`),
    lastYear: (restaurant = "orange") =>
      get(`/api/toast/revenue/last-year?restaurant=${restaurant}`),
    thisYear: (restaurant = "orange") =>
      get(`/api/toast/revenue/this-year?restaurant=${restaurant}`),
    range: (restaurant, start, end) =>
      get(`/api/toast/revenue?restaurant=${restaurant}&start=${start}&end=${end}`),
  },
  menu: {
    items: (restaurant = "orange") =>
      get(`/api/toast/menu-items?restaurant=${restaurant}`),
  },
  analytics: {
    topDishes: (restaurant = "orange", { period, month, year, date } = { period: "today" }) => {
      const q = date ? `&date=${date}` : month ? `&month=${month}` : year ? `&year=${year}` : `&period=${period || "today"}`;
      return get(`/api/toast/analytics/top-dishes?restaurant=${restaurant}${q}`);
    },
    revenueByPeriod: (restaurant = "orange", date) =>
      get(`/api/toast/analytics/revenue-by-period?restaurant=${restaurant}&date=${date}`),
    orderInsights: (restaurant = "orange", { period, month, year, date } = { period: "today" }) => {
      const q = date ? `&date=${date}` : month ? `&month=${month}` : year ? `&year=${year}` : `&period=${period || "today"}`;
      return get(`/api/toast/analytics/order-insights?restaurant=${restaurant}${q}`);
    },
    smart: (restaurant = "orange", force = false) =>
      get(`/api/toast/analytics/smart?restaurant=${restaurant}${force ? "&force=true" : ""}`),
    // TESTING FOR NOW — delete if told to remove orders-deep feature
    // month = "YYYY-MM" for full month aggregate, businessDate = "YYYY-MM-DD" for single day
    ordersDeep: (restaurant = "orange", { month = null, businessDate = null } = {}) => {
      const q = month ? `&month=${month}` : businessDate ? `&business_date=${businessDate}` : "";
      return get(`/api/toast/analytics/orders-deep?restaurant=${restaurant}${q}`);
    },
  },
  transactions: (restaurant = "orange", limit = 5) =>
    get(`/api/toast/transactions/recent?restaurant=${restaurant}&limit=${limit}`),
  restaurants: () => get("/api/toast/restaurants"),
  prices: {
    produce: (item) => get(`/api/prices/produce?item=${encodeURIComponent(item)}`),
    trending: (item) => get(`/api/prices/produce/trending?item=${encodeURIComponent(item)}`),
  },
};
