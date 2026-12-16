import { NextResponse } from "next/server";
import { categoryKey } from "@/lib/categories";
import { stripPng } from "@/lib/wallet/image";

// GET /api/wallet/strip/<žigi>_<cilj>_<vrsta>_<barva>.png — slika z žigi za Google Wallet.
// Vse je v naslovu (brez podatkov o gostu), zato se ista slika shrani za vedno.
export async function GET(_req: Request, ctx: { params: Promise<{ spec: string }> }) {
  const m = (await ctx.params).spec.match(/^(\d{1,2})_(\d{1,2})_([a-z-]{2,20})_([0-9a-f]{6})\.png$/);
  if (!m) return new NextResponse("Not found", { status: 404 });
  const goal = Number(m[2]);
  const stamps = Number(m[1]);
  if (goal < 2 || goal > 12 || stamps > goal) return new NextResponse("Not found", { status: 404 });
  const png = await stripPng({ stamps, goal, category: categoryKey(m[3]), color: `#${m[4]}` }, 1032, 336);
  return new NextResponse(new Uint8Array(png), { headers: { "content-type": "image/png", "cache-control": "public, max-age=31536000, immutable" } });
}
