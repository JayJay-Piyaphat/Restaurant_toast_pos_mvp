const BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

async function get(path) {
  const r = await fetch(`${BASE}${path}`);
  if (!r.ok) throw new Error(`API ${r.status}: ${path}`);
  return r.json();
}

export const api = {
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
  analytics: {
    topDishes: (restaurant = "orange", period = "today") =>
      get(`/api/toast/analytics/top-dishes?restaurant=${restaurant}&period=${period}`),
    revenueByPeriod: (restaurant = "orange", date) =>
      get(`/api/toast/analytics/revenue-by-period?restaurant=${restaurant}&date=${date}`),
    orderInsights: (restaurant = "orange", period = "today") =>
      get(`/api/toast/analytics/order-insights?restaurant=${restaurant}&period=${period}`),
  },
  transactions: (restaurant = "orange", limit = 5) =>
    get(`/api/toast/transactions/recent?restaurant=${restaurant}&limit=${limit}`),
  restaurants: () => get("/api/toast/restaurants"),
  prices: {
    produce: (item) => get(`/api/prices/produce?item=${encodeURIComponent(item)}`),
    trending: (item) => get(`/api/prices/produce/trending?item=${encodeURIComponent(item)}`),
  },
};
