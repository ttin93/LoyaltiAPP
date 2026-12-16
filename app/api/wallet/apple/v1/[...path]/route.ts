import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { appleConfig, applePass, appleTokenValid } from "@/lib/wallet/apple";
import { loadPass } from "@/lib/wallet/pass";
import { applePassesOf, lastMessage, registerApple, unregisterApple, validDeviceId } from "@/lib/wallet/store";

export const dynamic = "force-dynamic";

// Spletna storitev, ki jo kliče Apple Wallet (poti določa Apple):
//   POST   devices/<naprava>/registrations/<vrsta>/<kartica>   kartica je dodana, naprava želi obvestila
//   DELETE devices/<naprava>/registrations/<vrsta>/<kartica>   kartica je odstranjena
//   GET    devices/<naprava>/registrations/<vrsta>             katere kartice ima naprava
//   GET    passes/<vrsta>/<kartica>                            sveža kartica
//   POST   log                                                 napake s telefona
type Ctx = { params: Promise<{ path: string[] }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const empty = (status: number) => new NextResponse(null, { status });

function registration(path: string[], typeId: string) {
  const [a, device, b, type, serial] = path;
  if (a !== "devices" || b !== "registrations" || type !== typeId || !validDeviceId(device ?? "")) return null;
  return { device, serial: serial ?? null };
}

export async function POST(req: Request, ctx: Ctx) {
  const c = appleConfig();
  if (!c) return empty(404);
  const { path } = await ctx.params;
  if (path.length === 1 && path[0] === "log") {
    const body = (await req.json().catch(() => ({}))) as { logs?: unknown };
    if (Array.isArray(body.logs)) console.error("[apple wallet]", JSON.stringify(body.logs).slice(0, 1000));
    return empty(200);
  }
  const r = registration(path, c.typeId);
  if (!r?.serial || !UUID.test(r.serial)) return empty(404);
  if (!appleTokenValid(r.serial, req.headers.get("authorization"))) return empty(401);
  const body = (await req.json().catch(() => ({}))) as { pushToken?: unknown };
  const token = typeof body.pushToken === "string" ? body.pushToken : "";
  if (!/^[A-Za-z0-9]{16,256}$/.test(token)) return empty(400);
  const db = getServiceClient();
  const { data: member } = await db.from("customers").select("id, venue_id").eq("id", r.serial).maybeSingle();
  if (!member) return empty(404);
  return empty((await registerApple(db, member.venue_id as string, r.serial, r.device, token)) ? 201 : 200);
}

export async function DELETE(req: Request, ctx: Ctx) {
  const c = appleConfig();
  const r = c && registration((await ctx.params).path, c.typeId);
  if (!r?.serial || !UUID.test(r.serial)) return empty(404);
  if (!appleTokenValid(r.serial, req.headers.get("authorization"))) return empty(401);
  await unregisterApple(getServiceClient(), r.serial, r.device);
  return empty(200);
}

export async function GET(req: Request, ctx: Ctx) {
  const c = appleConfig();
  if (!c) return empty(404);
  const { path } = await ctx.params;
  const db = getServiceClient();

  if (path[0] === "passes" && path.length === 3 && path[1] === c.typeId && UUID.test(path[2])) {
    if (!appleTokenValid(path[2], req.headers.get("authorization"))) return empty(401);
    const pass = await loadPass(db, path[2]);
    if (!pass) return empty(404);
    const file = await applePass(pass, await lastMessage(db, path[2]));
    return new NextResponse(new Uint8Array(file), { headers: { "content-type": "application/vnd.apple.pkpass", "last-modified": new Date().toUTCString(), "cache-control": "no-store" } });
  }

  const r = registration(path, c.typeId);
  if (!r || r.serial) return empty(404);
  const serialNumbers = await applePassesOf(db, r.device);
  // telefon vpraša samo po našem obvestilu, zato vrnemo vse njegove kartice
  return serialNumbers.length ? NextResponse.json({ serialNumbers, lastUpdated: String(Date.now()) }) : empty(204);
}
