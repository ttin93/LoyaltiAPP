import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { logoPng } from "@/lib/wallet/image";
import { loadVenuePass } from "@/lib/wallet/pass";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// GET /api/wallet/logo/<id lokala> — logotip kot kvadratni PNG (Google ga obreže v krog).
export async function GET(_req: Request, ctx: { params: Promise<{ venue: string }> }) {
  const { venue } = await ctx.params;
  if (!UUID.test(venue)) return new NextResponse("Not found", { status: 404 });
  const v = await loadVenuePass(getServiceClient(), venue);
  if (!v) return new NextResponse("Not found", { status: 404 });
  const png = await logoPng(v, 660);
  return new NextResponse(new Uint8Array(png), { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });
}
