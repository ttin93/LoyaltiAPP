// Vsaka sprememba žigov, kuponov ali videza lokala gre tudi na kartico v telefonu.
// Klici so varni: brez nastavljenih ključev ne naredijo nič in nikoli ne vržejo napake v glavni tok.
import type { SupabaseClient } from "@supabase/supabase-js";
import { getServiceClient } from "@/lib/supabase/server";
import { appleConfig, applePush } from "./apple";
import { googleConfig, googleUpdatePass, googleUpdateVenue } from "./google";
import { loadPass, loadVenuePass } from "./pass";
import { holderOf, holdersAt, removeRows, setLastMessage } from "./store";

export type WalletSupport = { google: boolean; apple: boolean };
export const walletSupport = (): WalletSupport => ({ google: !!googleConfig(), apple: !!appleConfig() });
const enabled = () => {
  const s = walletSupport();
  return s.google || s.apple;
};
const clip = (s: string, n = 180) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Osveži kartico enega gosta. `note` je obvestilo za zaklenjen zaslon (samo za prave novice). */
export async function syncPass(customerId: string, note?: string, db: SupabaseClient = getServiceClient()): Promise<void> {
  if (!enabled()) return;
  try {
    const holder = await holderOf(db, customerId);
    if (!holder.google && !holder.apple.length) return;
    const pass = await loadPass(db, customerId);
    if (!pass) return;
    const text = note ? clip(note.replace(/\s+/g, " ").trim()) : undefined;
    const jobs: Promise<unknown>[] = [];
    if (holder.google && googleConfig()) jobs.push(googleUpdatePass(pass, text));
    if (holder.apple.length && appleConfig()) {
      jobs.push(
        (async () => {
          if (text) await setLastMessage(db, pass.venueId, customerId, text);
          const dead = await applePush([...new Set(holder.apple.map((d) => d.token).filter(Boolean))]);
          if (dead.length) await removeRows(db, holder.apple.filter((d) => dead.includes(d.token)).map((d) => d.rowId));
        })(),
      );
    }
    for (const r of await Promise.allSettled(jobs)) if (r.status === "rejected") console.error("[wallet]", r.reason);
  } catch (e) {
    console.error("[wallet sync]", e);
  }
}

/** Več gostov naenkrat (kampanja, sprememba pravil), po osem hkrati. */
export async function syncPasses(customerIds: string[], note?: string): Promise<void> {
  if (!enabled()) return;
  const db = getServiceClient();
  const queue = [...new Set(customerIds)];
  await Promise.all(
    Array.from({ length: Math.min(8, queue.length) }, async () => {
      for (let id = queue.shift(); id; id = queue.shift()) await syncPass(id, note, db);
    }),
  );
}

/** Osveži kartico gosta, ki mu pripada kupon (aktivacija ali prevzem). */
export async function syncCoupon(couponId: string): Promise<void> {
  if (!enabled()) return;
  try {
    const db = getServiceClient();
    const { data } = await db.from("redemptions").select("customer_id").eq("id", couponId).maybeSingle();
    if (data?.customer_id) await syncPass(data.customer_id as string, undefined, db);
  } catch (e) {
    console.error("[wallet coupon]", e);
  }
}

/** Nov videz, ime, nagrada ali število žigov: osveži razred pri Googlu in vse izdane kartice lokala. */
export async function syncVenue(venueId: string): Promise<void> {
  if (!enabled()) return;
  try {
    const db = getServiceClient();
    const ids = await holdersAt(db, venueId);
    if (!ids.length) return;
    if (googleConfig()) {
      const v = await loadVenuePass(db, venueId);
      if (v) await googleUpdateVenue(v);
    }
    await syncPasses(ids);
  } catch (e) {
    console.error("[wallet venue]", e);
  }
}
