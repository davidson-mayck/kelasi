import { NextResponse } from "next/server";
import { purgeIpHashes } from "@/lib/server/contributions";
import { safeEqual } from "@/lib/server/crypto";

/** Daily (vercel.json): deletes IP hashes older than 90 days (law 29-2019). */
export async function GET(req: Request) {
  const expected = process.env.CRON_SECRET;
  const got = req.headers.get("authorization") ?? "";
  if (!expected || !safeEqual(got, `Bearer ${expected}`)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ purged: await purgeIpHashes() });
}
