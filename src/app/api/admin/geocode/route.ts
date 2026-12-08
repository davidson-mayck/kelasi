import { NextResponse } from "next/server";
import { requireApi } from "@/lib/server/auth";
import { errorResponse, HttpError } from "@/lib/server/http";

/**
 * Address search on OpenStreetMap Nominatim, proxied by the server (the CSP allows no other external
 * host in the browser). Google geocoding is never used: its terms forbid storing coordinates.
 * Returns at most 5 candidates restricted to the Republic of Congo.
 */
export async function GET(req: Request) {
  try {
    await requireApi("position.edit");
    const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
    if (q.length < 3 || q.length > 200) throw new HttpError(400, "Saisissez au moins 3 caractères.");
    const base = (process.env.NOMINATIM_URL ?? "https://nominatim.openstreetmap.org").replace(/\/$/, "");
    const url = `${base}/search?format=jsonv2&limit=5&countrycodes=cg&accept-language=fr&q=${encodeURIComponent(q)}`;
    const contact = process.env.NOMINATIM_CONTACT ? ` (${process.env.NOMINATIM_CONTACT})` : "";
    const res = await fetch(url, { headers: { "User-Agent": `KELASI-backoffice/1.0${contact}` }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new HttpError(502, "OpenStreetMap ne répond pas. Réessayez ou placez le marqueur à la main.");
    const data = (await res.json()) as { display_name: string; lat: string; lon: string; type?: string; addresstype?: string }[];
    return NextResponse.json({
      results: data.slice(0, 5).map((d) => ({
        label: d.display_name,
        lat: Number(d.lat),
        lng: Number(d.lon),
        kind: d.addresstype ?? d.type ?? null,
        precision: ["road", "house", "building", "amenity", "school"].includes(d.addresstype ?? "") ? "rue" : "quartier",
      })),
    });
  } catch (e) {
    if ((e as Error).name === "TimeoutError" || (e as Error).name === "TypeError") return NextResponse.json({ error: "OpenStreetMap est injoignable. Placez le marqueur à la main." }, { status: 502 });
    return errorResponse(e);
  }
}
