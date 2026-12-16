import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { getGuest, membership } from "@/lib/guest";
import { venueByCode } from "@/lib/venues";
import { applePass } from "@/lib/wallet/apple";
import { googleSaveUrl } from "@/lib/wallet/google";
import { loadPass } from "@/lib/wallet/pass";
import { lastMessage, markGoogle } from "@/lib/wallet/store";
import { walletSupport } from "@/lib/wallet/sync";

export const dynamic = "force-dynamic";

// GET /api/wallet/add/google|apple/<koda lokala> — doda kartico prijavljenega gosta v telefon.
// Google: preusmeri na uradno stran za shranjevanje. Apple: vrne podpisano datoteko .pkpass.
export async function GET(req: Request, ctx: { params: Promise<{ kind: string; code: string }> }) {
  const { kind, code } = await ctx.params;
  const back = (q = "") => NextResponse.redirect(new URL(`/p/${encodeURIComponent(code)}${q}`, req.url), 303);
  const support = walletSupport();
  if (!(kind === "google" ? support.google : kind === "apple" && support.apple)) return back();

  // brez prijave, pogojev ali kartice gre gost najprej skozi običajno pot na strani lokala
  const guest = await getGuest();
  if (!guest) return NextResponse.redirect(new URL(`/prijava?next=${encodeURIComponent(`/p/${code}?join=1`)}`, req.url), 303);
  if (!guest.termsOk) return back("?join=1");

  const db = getServiceClient();
  const venue = await venueByCode(db, code);
  if (!venue) return back();
  const member = await membership(db, venue.id, guest.email);
  if (!member) return back("?join=1");

  try {
    const pass = await loadPass(db, member.id);
    if (!pass) return back();
    if (kind === "google") {
      const url = await googleSaveUrl(pass);
      await markGoogle(db, venue.id, member.id);
      return NextResponse.redirect(url, 303);
    }
    const file = await applePass(pass, await lastMessage(db, member.id));
    return new NextResponse(new Uint8Array(file), {
      headers: { "content-type": "application/vnd.apple.pkpass", "content-disposition": `attachment; filename="${venue.public_code}.pkpass"`, "cache-control": "no-store" },
    });
  } catch (e) {
    console.error("[wallet add]", kind, e);
    return back("?denarnica=napaka");
  }
}
