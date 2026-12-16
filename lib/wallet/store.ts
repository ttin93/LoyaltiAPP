// Kdo ima kartico v Google ali Apple Wallet. Brez nove tabele: vrstice v `email_log`.
//   wallet_google  gost je dodal kartico v Google Wallet (ena vrstica na članstvo)
//   wallet_apple   naprava, ki ima kartico v Apple Wallet (ref = "<naprava>|<žeton za obvestila>")
//   wallet_msg     zadnje obvestilo na kartici Apple (ref = besedilo)
// Te vrste niso pošta, zato so v NON_EMAIL_KINDS (lib/consent.ts).
import type { SupabaseClient } from "@supabase/supabase-js";

export const WALLET_GOOGLE = "wallet_google";
export const WALLET_APPLE = "wallet_apple";
export const WALLET_MSG = "wallet_msg";
export const WALLET_KINDS = [WALLET_GOOGLE, WALLET_APPLE, WALLET_MSG];

export type AppleDevice = { rowId: string; customerId: string; device: string; token: string };

const PAGE = 1000;
const ID = /^[A-Za-z0-9-]{1,128}$/;
export const validDeviceId = (s: string) => ID.test(s);

function toDevice(r: { id: string; customer_id: string; ref: string | null }): AppleDevice {
  const [device, token = ""] = (r.ref ?? "").split("|");
  return { rowId: r.id, customerId: r.customer_id, device, token };
}

export async function markGoogle(db: SupabaseClient, venueId: string, customerId: string): Promise<void> {
  const { data } = await db.from("email_log").select("id").eq("kind", WALLET_GOOGLE).eq("customer_id", customerId).limit(1);
  if (!data?.length) await db.from("email_log").insert({ kind: WALLET_GOOGLE, venue_id: venueId, customer_id: customerId });
}

/** Registrira napravo za kartico. Vrne true, če je nova, false, če je bila že vpisana (žeton se osveži). */
export async function registerApple(db: SupabaseClient, venueId: string, customerId: string, device: string, token: string): Promise<boolean> {
  const { data } = await db.from("email_log").select("id").eq("kind", WALLET_APPLE).eq("customer_id", customerId).like("ref", `${device}|%`).limit(1);
  if (data?.length) {
    await db.from("email_log").update({ ref: `${device}|${token}` }).eq("id", data[0].id);
    return false;
  }
  const { error } = await db.from("email_log").insert({ kind: WALLET_APPLE, venue_id: venueId, customer_id: customerId, ref: `${device}|${token}` });
  if (error) throw error;
  return true;
}

export async function unregisterApple(db: SupabaseClient, customerId: string, device: string): Promise<void> {
  await db.from("email_log").delete().eq("kind", WALLET_APPLE).eq("customer_id", customerId).like("ref", `${device}|%`);
}

/** Kartice, ki jih ima naprava (serijska številka kartice = id članstva). */
export async function applePassesOf(db: SupabaseClient, device: string): Promise<string[]> {
  const { data } = await db.from("email_log").select("customer_id").eq("kind", WALLET_APPLE).like("ref", `${device}|%`).limit(200);
  return [...new Set((data ?? []).map((r) => r.customer_id as string).filter(Boolean))];
}

export async function removeRows(db: SupabaseClient, ids: string[]): Promise<void> {
  if (ids.length) await db.from("email_log").delete().in("id", ids);
}

/** Kje ima gost kartico. */
export async function holderOf(db: SupabaseClient, customerId: string): Promise<{ google: boolean; apple: AppleDevice[] }> {
  const { data } = await db.from("email_log").select("id, kind, customer_id, ref").eq("customer_id", customerId).in("kind", [WALLET_GOOGLE, WALLET_APPLE]).limit(50);
  const rows = (data ?? []) as { id: string; kind: string; customer_id: string; ref: string | null }[];
  return { google: rows.some((r) => r.kind === WALLET_GOOGLE), apple: rows.filter((r) => r.kind === WALLET_APPLE).map(toDevice) };
}

/** Vsa članstva lokala, ki imajo kartico v telefonu. */
export async function holdersAt(db: SupabaseClient, venueId: string): Promise<string[]> {
  const out = new Set<string>();
  for (let from = 0; from < 10000; from += PAGE) {
    const { data } = await db.from("email_log").select("customer_id").eq("venue_id", venueId).in("kind", [WALLET_GOOGLE, WALLET_APPLE]).order("created_at", { ascending: true }).range(from, from + PAGE - 1);
    for (const r of data ?? []) if (r.customer_id) out.add(r.customer_id as string);
    if ((data ?? []).length < PAGE) break;
  }
  return [...out];
}

/** Zadnje obvestilo za kartico Apple: hranimo samo eno na članstvo. */
export async function setLastMessage(db: SupabaseClient, venueId: string, customerId: string, text: string): Promise<void> {
  await db.from("email_log").delete().eq("kind", WALLET_MSG).eq("customer_id", customerId);
  await db.from("email_log").insert({ kind: WALLET_MSG, venue_id: venueId, customer_id: customerId, ref: text });
}
export async function lastMessage(db: SupabaseClient, customerId: string): Promise<string | null> {
  const { data } = await db.from("email_log").select("ref").eq("kind", WALLET_MSG).eq("customer_id", customerId).order("created_at", { ascending: false }).limit(1);
  return (data?.[0]?.ref as string | undefined) ?? null;
}
