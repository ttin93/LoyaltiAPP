// Apple Wallet: podpisana datoteka .pkpass in obvestila o spremembah (APNs).
// Vklop (Vercel in .env.local): APPLE_PASS_TYPE_ID, APPLE_TEAM_ID, APPLE_PASS_CERT, APPLE_PASS_KEY,
// APPLE_WWDR_CERT in po potrebi APPLE_PASS_KEY_PASSPHRASE (PEM ali PEM v base64).
import { createHmac, timingSafeEqual } from "crypto";
import http2 from "http2";
import { PKPass } from "passkit-generator";
import { siteOrigin } from "@/lib/brand";
import { onColor } from "@/lib/color";
import { logoPng, resizePng, stripPng } from "./image";
import { readyText, type PassData } from "./pass";
import { pem } from "./pem";

const APNS = () => process.env.APPLE_PUSH_HOST || "https://api.push.apple.com";

type Config = { typeId: string; teamId: string; cert: string; key: string; wwdr: string; passphrase?: string };
export function appleConfig(): Config | null {
  const typeId = process.env.APPLE_PASS_TYPE_ID?.trim();
  const teamId = process.env.APPLE_TEAM_ID?.trim();
  const cert = pem(process.env.APPLE_PASS_CERT);
  const key = pem(process.env.APPLE_PASS_KEY);
  const wwdr = pem(process.env.APPLE_WWDR_CERT);
  return typeId && teamId && cert && key && wwdr ? { typeId, teamId, cert, key, wwdr, passphrase: process.env.APPLE_PASS_KEY_PASSPHRASE || undefined } : null;
}

/** Skrivnost kartice, s katero se telefon predstavi našemu strežniku. */
export function appleToken(customerId: string): string {
  const secret = createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY || "dev").update("loyavi-wallet-v1").digest("hex");
  return createHmac("sha256", secret).update(customerId).digest("hex").slice(0, 40);
}
export function appleTokenValid(customerId: string, header: string | null): boolean {
  const given = header?.match(/^ApplePass (.+)$/)?.[1] ?? "";
  const good = appleToken(customerId);
  return given.length === good.length && timingSafeEqual(Buffer.from(given), Buffer.from(good));
}

const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;

export function passJson(c: Pick<Config, "typeId" | "teamId">, p: PassData, message: string | null): Record<string, unknown> {
  const ink = rgb(onColor(p.color));
  return {
    formatVersion: 1,
    passTypeIdentifier: c.typeId,
    teamIdentifier: c.teamId,
    serialNumber: p.customerId,
    authenticationToken: appleToken(p.customerId),
    webServiceURL: `${siteOrigin()}/api/wallet/apple`,
    organizationName: p.name,
    description: `Kartica zvestobe lokala ${p.name}`,
    logoText: p.name,
    backgroundColor: rgb(p.color),
    foregroundColor: ink,
    labelColor: ink,
    storeCard: {
      headerFields: [{ key: "zigi", label: "ŽIGI", value: `${p.stamps}/${p.goal}` }],
      secondaryFields: [{ key: "nagrada", label: "NAGRADA", value: p.reward }],
      auxiliaryFields: p.ready.length ? [{ key: "pripravljeno", label: "ČAKA TE", value: readyText(p.ready) }] : [],
      backFields: [
        // sprememba tega polja pride na zaklenjen zaslon
        ...(message ? [{ key: "obvestilo", label: "Zadnje obvestilo", value: message, changeMessage: "%@" }] : []),
        { key: "obisk", label: "Zabeleži obisk ali prevzemi kupon", value: p.pageUrl },
        ...(p.address ? [{ key: "naslov", label: "Naslov", value: p.address }] : []),
        ...(p.hours ? [{ key: "cas", label: "Delovni čas", value: p.hours }] : []),
        ...(p.phone ? [{ key: "telefon", label: "Telefon", value: p.phone }] : []),
        { key: "loyavi", label: "Loyavi", value: "Kartico ureja Loyavi. Pomoč: info@loyavi.app" },
      ],
    },
  };
}

export async function applePass(p: PassData, message: string | null): Promise<Buffer> {
  const c = appleConfig();
  if (!c) throw new Error("Apple Wallet ni nastavljen.");
  const base = await logoPng(p, 174);
  const strip = { stamps: p.stamps, goal: p.goal, category: p.category, color: p.color };
  const [icon1, icon2, icon3, logo1, logo2, logo3, strip1, strip2, strip3] = await Promise.all([
    resizePng(base, 29), resizePng(base, 58), resizePng(base, 87),
    resizePng(base, 40, true), resizePng(base, 80, true), resizePng(base, 120, true),
    stripPng(strip, 375, 144), stripPng(strip, 750, 288), stripPng(strip, 1125, 432),
  ]);
  const pass = new PKPass(
    {
      "pass.json": Buffer.from(JSON.stringify(passJson(c, p, message))),
      "icon.png": icon1, "icon@2x.png": icon2, "icon@3x.png": icon3,
      "logo.png": logo1, "logo@2x.png": logo2, "logo@3x.png": logo3,
      "strip.png": strip1, "strip@2x.png": strip2, "strip@3x.png": strip3,
    },
    { signerCert: c.cert, signerKey: c.key, wwdr: c.wwdr, signerKeyPassphrase: c.passphrase },
  );
  return pass.getAsBuffer();
}

/** Telefonom pove, da se je kartica spremenila (prazno sporočilo). Vrne žetone, ki ne veljajo več. */
export async function applePush(tokens: string[]): Promise<string[]> {
  const c = appleConfig();
  if (!c || !tokens.length) return [];
  return new Promise((resolve) => {
    const dead: string[] = [];
    const session = http2.connect(APNS(), { cert: c.cert, key: c.key, passphrase: c.passphrase });
    let left = tokens.length;
    let closed = false;
    const finish = () => {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      session.close();
      resolve(dead);
    };
    const timer = setTimeout(() => {
      session.destroy();
      finish();
    }, 10000);
    session.on("error", (e) => {
      console.error("[apple push]", e);
      finish();
    });
    for (const token of tokens) {
      const req = session.request({ ":method": "POST", ":path": `/3/device/${token}`, "apns-topic": c.typeId });
      let status = 0;
      let text = "";
      req.setEncoding("utf8");
      req.on("response", (h) => (status = Number(h[":status"])));
      req.on("data", (d) => (text += d));
      req.on("error", () => {});
      req.on("close", () => {
        if (status === 410 || /BadDeviceToken/.test(text)) dead.push(token);
        else if (status !== 200) console.error("[apple push]", status, text.slice(0, 120));
        if (--left === 0) finish();
      });
      req.end("{}");
    }
  });
}
