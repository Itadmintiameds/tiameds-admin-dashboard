import { NextRequest, NextResponse } from "next/server";

// Server-side bridge to the search service's Trending admin endpoints, which are blocked at the gateway and so are
// called on search-service directly. They need no key. Only the paths below can be reached.

const ALLOWED: Record<string, string[]> = {
  "trending-config": ["GET", "POST"],
  "trending-ranking": ["GET"],
  "trending-ranking/refresh": ["POST"],
};

const error = (message: string, status: number) => NextResponse.json({ error: message }, { status });

async function handle(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const path = (await context.params).path.join("/");
  if (!ALLOWED[path]?.includes(request.method)) return error("Unknown endpoint.", 404);

  const base = (process.env.SEARCH_SERVICE_URL ?? "http://localhost:8086").replace(/\/+$/, "");

  try {
    const headers: Record<string, string> = {};
    const configuredBy = request.headers.get("x-configured-by");
    if (configuredBy) headers["X-Configured-By"] = configuredBy;
    let body: string | undefined;
    if (request.method === "POST") {
      headers["Content-Type"] = "application/json";
      body = (await request.text()) || undefined;
    }

    const upstream = await fetch(`${base}/search/analytics/${path}`, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    return new NextResponse(await upstream.text(), {
      status: upstream.status,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  } catch {
    return error("Could not reach the backend.", 502);
  }
}

export { handle as GET, handle as POST };
