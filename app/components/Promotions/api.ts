import { API_BASE_URL, REVIEWER } from "@/app/lib/config";

// Admin calls for the landing-page promotions. As for Seller Ads, the browser only talks to this Next server,
// which adds the keys: product-service's admin key in the /api/v1 proxy, search-service's in /api/admin/trending.

async function send<T>(url: string, method: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { "X-Admin-Actor": REVIEWER, "X-Configured-By": REVIEWER };
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const response = await fetch(url, {
    method,
    headers,
    cache: "no-store",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let json: { data?: unknown; message?: string; error?: string } | null = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // not JSON: fall through to the status message
  }
  if (!response.ok) throw new Error(json?.message ?? json?.error ?? `Request failed (${response.status})`);
  // The gateway wraps bodies as { status, message, data }.
  return (json && typeof json === "object" && "data" in json ? json.data : json) as T;
}

/** product-service /admin/promotions/** */
export const promo = {
  get: <T>(path: string) => send<T>(`${API_BASE_URL}/admin/promotions/${path}`, "GET"),
  post: <T>(path: string, body?: unknown) => send<T>(`${API_BASE_URL}/admin/promotions/${path}`, "POST", body),
  put: <T>(path: string, body: unknown) => send<T>(`${API_BASE_URL}/admin/promotions/${path}`, "PUT", body),
  del: <T>(path: string) => send<T>(`${API_BASE_URL}/admin/promotions/${path}`, "DELETE"),
};

/** search-service trending admin, through this app's server (the internal key never reaches the browser). */
export const trendingAdmin = {
  get: <T>(path: string) => send<T>(`/api/admin/trending/${path}`, "GET"),
  post: <T>(path: string, body?: unknown) => send<T>(`/api/admin/trending/${path}`, "POST", body),
};

export interface Page<T> {
  content: T[];
  total: number;
  page: number;
  totalPages: number;
}
