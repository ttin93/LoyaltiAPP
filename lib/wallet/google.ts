// Google Wallet: kartica zvestobe prek uradnega vmesnika REST. Brez knjižnice, podpis naredi node:crypto.
// Vklop (Vercel in .env.local): GOOGLE_WALLET_ISSUER_ID, GOOGLE_WALLET_SA_EMAIL, GOOGLE_WALLET_SA_KEY.
// Razred (class) = lokal, objekt (object) = kartica enega gosta pri tem lokalu.
import { createSign } from "crypto";
import { siteOrigin } from "@/lib/brand";
import { readyText, stripUrl, type PassData, type VenuePass } from "./pass";
import { pem } from "./pem";

const API = () => (process.env.GOOGLE_WALLET_API_BASE || "https://walletobjects.googleapis.com/walletobjects/v1").replace(/\/$/, "");
const TOKEN_URL = () => process.env.GOOGLE_WALLET_TOKEN_URL || "https://oauth2.googleapis.com/token";
const LANG = "sl";

type Config = { issuer: string; email: string; key: string };
export function googleConfig(): Config | null {
  const issuer = process.env.GOOGLE_WALLET_ISSUER_ID?.trim();
  const email = process.env.GOOGLE_WALLET_SA_EMAIL?.trim();
  const key = pem(process.env.GOOGLE_WALLET_SA_KEY);
  return issuer && email && key ? { issuer, email, key } : null;
}

const b64 = (v: string | Buffer) => Buffer.from(v).toString("base64url");
function jwt(claims: Record<string, unknown>, key: string): string {
  const body = `${b64(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64(JSON.stringify(claims))}`;
  return `${body}.${createSign("RSA-SHA256").update(body).sign(key).toString("base64url")}`;
}

let cached: { token: string; exp: number; email: string } | null = null;
async function accessToken(c: Config): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.email === c.email && cached.exp - 60 > now) return cached.token;
  const assertion = jwt({ iss: c.email, scope: "https://www.googleapis.com/auth/wallet_object.issuer", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }, c.key);
  const r = await fetch(TOKEN_URL(), {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error(`Google žeton: ${r.status} ${(await r.text()).slice(0, 200)}`);
  const j = (await r.json()) as { access_token: string; expires_in?: number };
  cached = { token: j.access_token, exp: now + (j.expires_in ?? 3600), email: c.email };
  return j.access_token;
}

async function api(c: Config, method: "GET" | "POST" | "PATCH", path: string, body?: unknown): Promise<{ status: number; text: string }> {
  const r = await fetch(`${API()}${path}`, {
    method,
    headers: { authorization: `Bearer ${await accessToken(c)}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  return { status: r.status, text: await r.text() };
}

/** Posodobi zapis, če obstaja, sicer ga ustvari. */
async function upsert(c: Config, type: "loyaltyClass" | "loyaltyObject", id: string, body: Record<string, unknown>): Promise<void> {
  const url = `/${type}/${encodeURIComponent(id)}`;
  let r = await api(c, "PATCH", url, body);
  if (r.status === 404) {
    r = await api(c, "POST", `/${type}`, body);
    if (r.status === 409) r = await api(c, "PATCH", url, body); // sočasno ustvarjen
  }
  if (r.status >= 300) throw new Error(`Google ${type}: ${r.status} ${r.text.slice(0, 300)}`);
}

const classId = (c: Config, venueId: string) => `${c.issuer}.lokal_${venueId}`;
const objectId = (c: Config, customerId: string) => `${c.issuer}.gost_${customerId}`;
const loc = (value: string) => ({ defaultValue: { language: LANG, value } });
const image = (uri: string, description: string) => ({ sourceUri: { uri }, contentDescription: loc(description) });

export function classBody(c: Config, v: VenuePass): Record<string, unknown> {
  // naslov logotipa nosi oznako različice, da Google ob menjavi prebere novega
  const ver = Buffer.from(`${v.logoUrl ?? ""}|${v.color}|${v.category}`).toString("base64url").slice(-24);
  return {
    id: classId(c, v.venueId),
    issuerName: "Loyavi",
    programName: v.name,
    programLogo: image(`${siteOrigin()}/api/wallet/logo/${v.venueId}?v=${ver}`, `Logotip lokala ${v.name}`),
    hexBackgroundColor: v.color,
    reviewStatus: "UNDER_REVIEW",
    countryCode: "SI",
    homepageUri: { uri: v.pageUrl, description: v.name },
  };
}

export function objectBody(c: Config, p: PassData): Record<string, unknown> {
  return {
    id: objectId(c, p.customerId),
    classId: classId(c, p.venueId),
    state: "ACTIVE",
    loyaltyPoints: { label: "Žigi", balance: { string: `${p.stamps}/${p.goal}` } },
    heroImage: image(stripUrl(p), `${p.stamps} od ${p.goal} žigov`),
    textModulesData: [
      { id: "nagrada", header: "Nagrada", body: p.reward },
      ...(p.ready.length ? [{ id: "pripravljeno", header: "Čaka te", body: readyText(p.ready) }] : []),
      ...(p.hours ? [{ id: "cas", header: "Delovni čas", body: p.hours }] : []),
    ],
    // gumb na sprednji strani kartice: odpre stran lokala, kjer gost skenira račun ali prevzame kupon
    appLinkData: { webAppLinkInfo: { appTarget: { targetUri: { uri: p.pageUrl, description: "Loyavi" } } }, displayText: loc("Zabeleži obisk") },
    linksModuleData: {
      uris: [
        { id: "stran", uri: p.pageUrl, description: "Odpri kartico" },
        ...(p.address ? [{ id: "pot", uri: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.name} ${p.address}`)}`, description: "Pot do lokala" }] : []),
      ],
    },
  };
}

/** Pripravi kartico pri Googlu in vrne povezavo »Dodaj v Google Denarnico«. */
export async function googleSaveUrl(p: PassData): Promise<string> {
  const c = googleConfig();
  if (!c) throw new Error("Google Wallet ni nastavljen.");
  await upsert(c, "loyaltyClass", classId(c, p.venueId), classBody(c, p));
  await upsert(c, "loyaltyObject", objectId(c, p.customerId), objectBody(c, p));
  const token = jwt(
    { iss: c.email, aud: "google", typ: "savetowallet", iat: Math.floor(Date.now() / 1000), origins: [siteOrigin()], payload: { loyaltyObjects: [{ id: objectId(c, p.customerId), classId: classId(c, p.venueId) }] } },
    c.key,
  );
  return `https://pay.google.com/gp/v/save/${token}`;
}

export async function googleUpdateVenue(v: VenuePass): Promise<void> {
  const c = googleConfig();
  if (c) await upsert(c, "loyaltyClass", classId(c, v.venueId), classBody(c, v));
}

/** Osveži kartico. Z `note` doda sporočilo, ki pride na zaklenjen zaslon (Google dovoli največ 3 na dan). */
export async function googleUpdatePass(p: PassData, note?: string): Promise<void> {
  const c = googleConfig();
  if (!c) return;
  const id = objectId(c, p.customerId);
  await upsert(c, "loyaltyObject", id, objectBody(c, p));
  if (!note) return;
  const now = Date.now();
  const message = (type: "TEXT_AND_NOTIFY" | "TEXT") => ({
    message: {
      id: `m${now}`,
      header: p.name.slice(0, 40),
      body: note,
      messageType: type,
      displayInterval: { start: { date: new Date(now - 60000).toISOString() }, end: { date: new Date(now + 30 * 864e5).toISOString() } },
    },
  });
  const path = `/loyaltyObject/${encodeURIComponent(id)}/addMessage`;
  const r = await api(c, "POST", path, message("TEXT_AND_NOTIFY"));
  // presežena dnevna omejitev obvestil: sporočilo vseeno pusti na kartici
  if (r.status >= 300) {
    const again = await api(c, "POST", path, message("TEXT"));
    if (again.status >= 300) throw new Error(`Google sporočilo: ${r.status} ${r.text.slice(0, 200)}`);
  }
}
