// Vsebina kartice za Google in Apple Wallet. Oba izdajatelja bereta iste podatke.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Venue } from "@/lib/types";
import { siteOrigin } from "@/lib/brand";
import { categoryKey, type CategoryKey } from "@/lib/categories";
import { openCoupons } from "@/lib/coupons";
import { stampRewardName, toVenueView } from "@/lib/venues";

export type VenuePass = {
  venueId: string;
  name: string;
  category: CategoryKey;
  color: string;
  logoUrl: string | null;
  goal: number;
  reward: string;
  pageUrl: string;
  tagline: string;
  address: string;
  hours: string;
  phone: string;
};
export type PassData = VenuePass & {
  /** Id članstva: serijska številka kartice. */
  customerId: string;
  stamps: number;
  /** Nagrade, ki jih gost lahko prevzame zdaj. */
  ready: string[];
};

export function venuePass(v: Venue, reward: string | null): VenuePass {
  const view = toVenueView(v, reward);
  return {
    venueId: v.id,
    name: view.name,
    category: categoryKey(view.category),
    color: view.color,
    logoUrl: view.logoUrl,
    goal: view.goal,
    reward: view.reward,
    pageUrl: `${siteOrigin()}/p/${view.code}`,
    tagline: view.tagline,
    address: [view.address, view.city].filter(Boolean).join(", "),
    hours: view.hours,
    phone: view.phone ?? "",
  };
}

export async function loadVenuePass(db: SupabaseClient, venueId: string): Promise<VenuePass | null> {
  const { data } = await db.from("venues").select("*").eq("id", venueId).maybeSingle();
  return data ? venuePass(data as Venue, await stampRewardName(db, venueId)) : null;
}

export async function loadPass(db: SupabaseClient, customerId: string): Promise<PassData | null> {
  const { data: c } = await db.from("customers").select("id, venue_id, stamps").eq("id", customerId).maybeSingle();
  if (!c) return null;
  const [v, coupons] = await Promise.all([loadVenuePass(db, c.venue_id as string), openCoupons(db, [customerId])]);
  if (!v) return null;
  return {
    ...v,
    customerId,
    stamps: Math.min(v.goal, Math.max(0, (c.stamps as number) ?? 0)),
    ready: coupons.filter((x) => x.status === "ready" || x.status === "active").map((x) => x.name),
  };
}

/** Naslov slike z žigi. Vse je v naslovu, zato se slika lahko trajno shrani in ne razkriva gosta. */
export function stripUrl(p: Pick<PassData, "stamps" | "goal" | "category" | "color">): string {
  return `${siteOrigin()}/api/wallet/strip/${p.stamps}_${p.goal}_${p.category}_${p.color.replace("#", "").toLowerCase()}.png`;
}

/** »Še 3 obiski do nagrade« v kratki obliki za kartico. */
export const readyText = (ready: string[]): string => ready.slice(0, 3).join(", ");
