/** Browser helper for back-office JSON calls (same-origin; errors carry the French server message). */
export async function api<T = Record<string, unknown>>(url: string, body?: unknown, method = "POST"): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
    credentials: "same-origin",
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (res.status === 401 && !url.startsWith("/api/auth/")) {
    window.location.href = "/admin/connexion";
  }
  if (!res.ok) throw new Error(json.error ?? "Erreur. Réessayez.");
  return json as T;
}
