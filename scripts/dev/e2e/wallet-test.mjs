// Preizkus kartice v Google in Apple Wallet na localhostu, proti lažnima strežnikoma Googla (4010) in APNs (4011).
// Potrebuje .env.development.local s testnimi ključi. Začasni lokal in računa na koncu izbriše.
import http from "http"; import http2 from "http2"; import fs from "fs"; import path from "path"; import zlib from "zlib";
import { createVerify, createHash, createHmac } from "crypto"; import { execFileSync } from "child_process";
import { open, check, note, summary, db, env, sleep, receipt, BASE, DIR, SHOTS } from "./lib.mjs";
const K = path.join(DIR, "keys"); const OUT = path.join(DIR, "pk"); fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const stamp = String(Date.now()).slice(-7);

// ── lažni Google ────────────────────────────────────────────────────────────
const G = { classes: {}, objects: {}, messages: [], tokenCalls: 0, quota: false };
const gs = http.createServer((q, s) => {
  let b = ""; q.on("data", (d) => (b += d)).on("end", () => {
    const send = (c, o) => { s.writeHead(c, { "content-type": "application/json" }); s.end(JSON.stringify(o)); };
    if (q.url === "/token") { G.tokenCalls++; const a = new URLSearchParams(b).get("assertion").split("."); const ok = createVerify("RSA-SHA256").update(a[0] + "." + a[1]).verify(fs.readFileSync(path.join(K, "google.pub")), Buffer.from(a[2], "base64url")); return ok ? send(200, { access_token: "tok", expires_in: 3600 }) : send(401, {}); }
    if (q.headers.authorization !== "Bearer tok") return send(401, { error: "auth" });
    const m = q.url.match(/^\/v1\/(loyaltyClass|loyaltyObject)(?:\/([^/]+))?(\/addMessage)?$/); if (!m) return send(404, {});
    const store = m[1] === "loyaltyClass" ? G.classes : G.objects; const id = m[2] && decodeURIComponent(m[2]); const body = JSON.parse(b || "{}");
    if (m[3]) { if (G.quota && body.message.messageType === "TEXT_AND_NOTIFY") return send(429, { error: "QuotaExceededException" }); G.messages.push({ id, ...body.message }); return send(200, {}); }
    if (q.method === "POST") { if (store[body.id]) return send(409, {}); store[body.id] = body; return send(200, body); }
    if (!store[id]) return send(404, {}); Object.assign(store[id], body); return send(200, store[id]);
  });
}).listen(4010);
// ── lažni APNs ──────────────────────────────────────────────────────────────
const P = { pushes: [], dead: new Set() };
const ps = http2.createServer(); ps.on("stream", (st, h) => { const t = h[":path"].split("/").pop(); P.pushes.push({ token: t, topic: h["apns-topic"] }); if (P.dead.has(t)) { st.respond({ ":status": 410 }); st.end('{"reason":"Unregistered"}'); } else { st.respond({ ":status": 200 }); st.end(); } }); ps.listen(4011);
const until = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await sleep(250); } return false; };

// ── branje .pkpass (zip brez stiskanja ali z deflate) ────────────────────────
function unzip(buf) { const out = {}; let i = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])); let n = buf.readUInt16LE(i + 10), p = buf.readUInt32LE(i + 16); while (n--) { const meth = buf.readUInt16LE(p + 10), cs = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42); const name = buf.toString("utf8", p + 46, p + 46 + nl); const st = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28); const d = buf.subarray(st, st + cs); out[name] = meth ? zlib.inflateRawSync(d) : d; p += 46 + nl + el + cl; } return out; }
function verifyPass(buf, label) {
  const f = unzip(buf); const man = JSON.parse(f["manifest.json"]);
  const names = Object.keys(f).filter((n) => n !== "manifest.json" && n !== "signature");
  check(`${label}: seznam datotek se ujema z vsebino`, names.length === Object.keys(man).length && names.every((n) => man[n] === createHash("sha1").update(f[n]).digest("hex")), names.join(","));
  fs.writeFileSync(path.join(OUT, "manifest.json"), f["manifest.json"]); fs.writeFileSync(path.join(OUT, "signature"), f.signature);
  let ok = false, err = ""; try { execFileSync("openssl", ["smime", "-verify", "-binary", "-inform", "DER", "-in", path.join(OUT, "signature"), "-content", path.join(OUT, "manifest.json"), "-CAfile", path.join(K, "ca.pem"), "-purpose", "any", "-out", path.join(OUT, "x")], { stdio: "pipe" }); ok = true; } catch (e) { err = String(e.stderr || e).slice(0, 200); }
  check(`${label}: podpis PKCS#7 je veljaven`, ok, err);
  return { f, json: JSON.parse(f["pass.json"]) };
}

const made = { venue: null, users: [] };
const mail = (n) => `delivered+wallet-${n}-${stamp}@resend.dev`;
let g, g2;
try {
  // začasni lokal in gost z že danimi soglasji
  const now = new Date().toISOString();
  const consent = { terms: "2026-11-20", terms_at: now, marketing: true, marketing_at: now };
  const mk = async (n, c) => { const { data, error } = await db.auth.admin.createUser({ email: mail(n), email_confirm: true, app_metadata: { consent: c } }); if (error) throw error; made.users.push(data.user.id); return data.user.id; };
  const ownerId = await mk("lastnik", null); await mk("gost", consent);
  const { data: v, error: ve } = await db.from("venues").insert({ owner_user_id: ownerId, name: "Wallet Test", brand_color: "#E63F26", public_code: `wallet-test-${stamp}`, venue_type: "kavarna", city: "Novo mesto", points_model: "per_visit", points_per_visit: 10, stamp_goal: 4, davcna_stevilka: "91245678", trial_ends_at: new Date(Date.now() + 864e5).toISOString(), wheel_config: { enabled: false, mode: "weighted", winner: 0, segments: [{ label: "A", weight: 1 }, { label: "B", weight: 1 }] }, automations: { __v2: { checkin: "both", standKey: "x", listed: false, dailyLimit: false, address: "Glavni trg 7", hours: "Vsak dan" }, guest_birthday: { enabled: true, message: "Vse najboljše.", coupon: true, couponName: "Torta" } } }).select("id, public_code").single();
  if (ve) throw ve; made.venue = v.id; const code = v.public_code;
  await db.from("rewards").insert({ venue_id: v.id, name: "Brezplačna kava", points_required: 4, sort_order: 1, kind: "stamp" });

  // 0) neprijavljen
  const anon = await fetch(`${BASE}/api/wallet/add/google/${code}`, { redirect: "manual" });
  check("neprijavljen gre na prijavo", anon.status === 303 && decodeURIComponent(anon.headers.get("location")).includes(`/prijava?next=/p/${code}?join=1`), anon.headers.get("location"));

  // 1) Android: gumb
  g = await open("w-gost", { mobile: true, email: mail("gost"), fresh: true });
  await g.page.setUserAgent("Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Mobile Safari/537.36");
  await g.go(`/p/${code}`, 3000);
  check("gost brez kartice gumba ne vidi", !(await g.page.$('a[href^="/api/wallet/add/"]')));
  const j = await g.post("/api/join", { venueCode: code }); check("pridružitev", j.ok === true, JSON.stringify(j));
  const { data: c } = await db.from("customers").select("id").eq("venue_id", v.id).eq("email", mail("gost")).single();
  await g.go(`/p/${code}`, 3000);
  let links = await g.page.$$eval('a[href^="/api/wallet/add/"]', (a) => a.map((x) => x.getAttribute("href")));
  check("Android: samo Google gumb", links.length === 1 && links[0].includes("/google/"), links.join());
  await g.shot("w1-android", true);
  await g.page.setUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1");
  await g.go(`/p/${code}`, 2500);
  links = await g.page.$$eval('a[href^="/api/wallet/add/"]', (a) => a.map((x) => x.getAttribute("href")));
  check("iPhone: samo Apple gumb", links.length === 1 && links[0].includes("/apple/"), links.join());

  const cookie = (await g.page.cookies(BASE)).map((x) => `${x.name}=${x.value}`).join("; ");
  const get = (p, o = {}) => fetch(BASE + p, { redirect: "manual", ...o, headers: { cookie, ...(o.headers || {}) } });

  // 2) Google
  const gr = await get(`/api/wallet/add/google/${code}`); const loc = gr.headers.get("location") || "";
  check("Google: preusmeritev na uradno stran", gr.status === 303 && loc.startsWith("https://pay.google.com/gp/v/save/"), loc.slice(0, 60));
  const t = loc.split("/save/")[1].split("."); const cl = JSON.parse(Buffer.from(t[1], "base64url"));
  check("Google: podpis povezave je veljaven", createVerify("RSA-SHA256").update(t[0] + "." + t[1]).verify(fs.readFileSync(path.join(K, "google.pub")), Buffer.from(t[2], "base64url")));
  const oid = cl.payload.loyaltyObjects[0].id; const O = () => G.objects[oid]; const C = G.classes[cl.payload.loyaltyObjects[0].classId];
  check("Google: povezava je krajša od 1800 znakov", loc.length < 1800, loc.length);
  check("Google: lokal in kartica sta ustvarjena", C?.programName === "Wallet Test" && C.reviewStatus === "UNDER_REVIEW" && O()?.loyaltyPoints.balance.string === "0/4", JSON.stringify(O()?.loyaltyPoints));
  check("Google: brez osebnih podatkov", !JSON.stringify({ o: O(), C }).includes("@"));
  const stripPath = new URL(O().heroImage.sourceUri.uri); const si = await fetch(BASE + stripPath.pathname); const sb = Buffer.from(await si.arrayBuffer());
  check("slika z žigi je PNG 1032×336", si.headers.get("content-type") === "image/png" && sb.readUInt32BE(16) === 1032 && sb.readUInt32BE(20) === 336, `${sb.length} B`);
  const lo = await fetch(BASE + new URL(C.programLogo.sourceUri.uri).pathname); check("logotip je javen PNG", lo.ok && lo.headers.get("content-type") === "image/png", lo.status);
  for (const bad of ["5_4_kavarna_e63f26.png", "1_99_kavarna_e63f26.png", "x.png"]) check(`neveljavna slika ${bad} → 404`, (await fetch(`${BASE}/api/wallet/strip/${bad}`)).status === 404);

  // 3) Apple
  const ar = await get(`/api/wallet/add/apple/${code}`); const ab = Buffer.from(await ar.arrayBuffer());
  check("Apple: vrsta datoteke", ar.status === 200 && ar.headers.get("content-type") === "application/vnd.apple.pkpass", `${ar.status} ${ab.length} B`);
  const p1 = verifyPass(ab, "Apple"); fs.writeFileSync(path.join(SHOTS, "strip.png"), p1.f["strip@3x.png"]);
  check("Apple: vsebina", p1.json.serialNumber === c.id && p1.json.storeCard.headerFields[0].value === "0/4" && p1.json.webServiceURL === "https://www.loyavi.app/api/wallet/apple" && !JSON.stringify(p1.json).includes("resend.dev"), p1.json.webServiceURL);
  const tok = p1.json.authenticationToken, type = p1.json.passTypeIdentifier; const A = "/api/wallet/apple/v1"; const dev = "DEV" + stamp + "abc"; const reg = `${A}/devices/${dev}/registrations/${type}`;
  const push1 = "a".repeat(64), push2 = "b".repeat(64); const jh = { "content-type": "application/json" };
  const R = (u, o) => fetch(BASE + u, o);
  check("Apple: registracija brez pravega žetona → 401", (await R(`${reg}/${c.id}`, { method: "POST", headers: { ...jh, authorization: "ApplePass napacen" }, body: JSON.stringify({ pushToken: push1 }) })).status === 401);
  check("Apple: registracija → 201", (await R(`${reg}/${c.id}`, { method: "POST", headers: { ...jh, authorization: `ApplePass ${tok}` }, body: JSON.stringify({ pushToken: push1 }) })).status === 201);
  check("Apple: ponovna registracija → 200", (await R(`${reg}/${c.id}`, { method: "POST", headers: { ...jh, authorization: `ApplePass ${tok}` }, body: JSON.stringify({ pushToken: push1 }) })).status === 200);
  const ls = await (await R(reg)).json(); check("Apple: seznam kartic naprave", ls.serialNumbers?.length === 1 && ls.serialNumbers[0] === c.id, JSON.stringify(ls));
  check("Apple: neznana naprava → 204", (await R(`${A}/devices/NEZNANA/registrations/${type}`)).status === 204);
  check("Apple: kartica brez žetona → 401", (await R(`${A}/passes/${type}/${c.id}`)).status === 401);

  // 4) žig posodobi obe kartici
  P.pushes = []; const s1 = await g.post("/api/scan", { venueCode: code, payload: receipt("91245678", 2) });
  check("žig: kartica Google kaže 1/4", s1.ok && (await until(() => O().loyaltyPoints.balance.string === "1/4")), O().loyaltyPoints.balance.string);
  check("žig: telefon Apple dobi tiho obvestilo", await until(() => P.pushes.some((x) => x.token === push1 && x.topic === type)), JSON.stringify(P.pushes));
  check("žig: brez motečega sporočila", G.messages.length === 0, G.messages.length);
  const fresh = async () => verifyPass(Buffer.from(await (await R(`${A}/passes/${type}/${c.id}`, { headers: { authorization: `ApplePass ${tok}` } })).arrayBuffer()), "Apple sveža").json;
  check("žig: sveža kartica Apple kaže 1/4", (await fresh()).storeCard.headerFields[0].value === "1/4");

  // 5) polna kartica → obvestilo na zaklenjen zaslon
  for (let i = 0; i < 3; i++) await g.post("/api/scan", { venueCode: code, payload: receipt("91245678", 3 + i) });
  check("polna kartica: sporočilo Google z obvestilom", await until(() => G.messages.some((m) => m.messageType === "TEXT_AND_NOTIFY" && m.body.includes("Kartica je polna. Čaka te: Brezplačna kava"))), JSON.stringify(G.messages.map((m) => m.body)));
  check("polna kartica: nagrada je na kartici Google", await until(() => O().textModulesData.some((x) => x.header === "Čaka te" && x.body.includes("Brezplačna kava"))), JSON.stringify(O().textModulesData));
  await until(async () => (await db.from("email_log").select("id").eq("kind", "wallet_msg").eq("customer_id", c.id)).data?.length === 1);
  const full = await fresh(); const ob = full.storeCard.backFields.find((x) => x.key === "obvestilo");
  check("polna kartica: obvestilo Apple", ob?.changeMessage === "%@" && ob.value.includes("Brezplačna kava") && full.storeCard.auxiliaryFields[0]?.value === "Brezplačna kava", JSON.stringify(ob));

  // 6) prevzem kupona odstrani nagrado s kartice
  const { data: cp } = await db.from("redemptions").select("id").eq("customer_id", c.id).eq("status", "ready").limit(1).single();
  await g.post("/api/coupons/activate", { couponId: cp.id }); await g.post("/api/coupons/confirm", { couponId: cp.id });
  check("po prevzemu nagrade ni več na kartici", await until(() => !O().textModulesData.some((x) => x.header === "Čaka te")), JSON.stringify(O().textModulesData.map((x) => x.header)));

  // 7) Googlova dnevna omejitev obvestil: sporočilo ostane na kartici
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Ljubljana" }).format(new Date()).slice(5);
  await db.from("customers").update({ birthday: today }).eq("id", c.id); G.quota = true; G.messages.length = 0;
  note("stanje pred cronom", JSON.stringify({ today, rows: (await db.from("email_log").select("kind, ref").eq("customer_id", c.id)).data, cust: (await db.from("customers").select("birthday, email").eq("id", c.id).single()).data }));
  const cr = await (await R(`/api/cron/daily?venue=${v.id}`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } })).json();
  check("rojstni dan: voščilo tudi na kartico, ob polni kvoti brez zvonjenja", cr.sent === 1 && G.messages.some((m) => m.messageType === "TEXT" && m.body.includes("Vse najboljše. Čaka te: Torta")), JSON.stringify({ cr, m: G.messages.map((m) => m.messageType + ":" + m.body) }));
  G.quota = false;

  // 8) lastnik: darilo in nova barva kartice (strežniške akcije)
  g2 = await open("w-lastnik", { email: mail("lastnik"), fresh: true }); G.messages.length = 0;
  await g2.go(`/dashboard?v=${v.id}&s=gostje`, 2000); await g2.click(mail("gost"), { sel: "button" }); await sleep(900);
  await g2.fill("Podari kupon", "Rogljiček"); await g2.click("Podari", { sel: "button", exact: true });
  check("darilo lastnika pride kot obvestilo", await until(() => G.messages.some((m) => m.body === "Wallet Test ti podarja: Rogljiček.")), JSON.stringify(G.messages.map((m) => m.body)));
  await g2.go(`/dashboard?v=${v.id}&s=kartica`, 1500); await g2.click("Barva #18B56B", { sel: "button" }); await g2.click("Shrani kartico", { sel: "button" });
  check("nova barva gre na že izdane kartice", await until(() => C.hexBackgroundColor.toUpperCase() === "#18B56B" && O().heroImage.sourceUri.uri.includes("18b56b"), 15000), `${C.hexBackgroundColor} ${O().heroImage.sourceUri.uri.slice(-30)}`);
  const log = await (async () => { await g2.go(`/dashboard?v=${v.id}&s=marketing`, 1200); await g2.click("Dnevnik", { sel: "button" }); await sleep(600); return g2.text(); })();
  check("dnevnik pošte ne kaže zapisov denarnice", !/wallet_/i.test(log) && !log.includes("Čaka te: Torta") && log.includes("Dnevnik"));

  // 9) neveljaven telefon in odstranitev
  await R(`${A}/devices/${dev}2/registrations/${type}/${c.id}`, { method: "POST", headers: { ...jh, authorization: `ApplePass ${tok}` }, body: JSON.stringify({ pushToken: push2 }) });
  P.dead.add(push2); await g.post("/api/scan", { venueCode: code, payload: receipt("91245678", 9) });
  check("neveljaven telefon se odstrani", await until(async () => !((await db.from("email_log").select("ref").eq("kind", "wallet_apple").eq("customer_id", c.id)).data ?? []).some((x) => x.ref.includes(push2))));
  check("Apple: odstranitev → 200", (await R(`${reg}/${c.id}`, { method: "DELETE", headers: { authorization: `ApplePass ${tok}` } })).status === 200);
  check("Apple: po odstranitvi je seznam prazen", (await R(reg)).status === 204);
  note("klici za Google žeton", G.tokenCalls);
} catch (e) { check("preizkus brez izjeme", false, e.stack || e); }
finally {
  if (g) await g.close(); if (g2) await g2.close();
  if (made.venue) { for (const t of ["email_log", "reviews", "point_grants", "redemptions", "scans", "customers", "rewards"]) await db.from(t).delete().eq("venue_id", made.venue); await db.from("venues").delete().eq("id", made.venue); }
  for (const id of made.users) await db.auth.admin.deleteUser(id);
  const left = made.venue ? (await db.from("venues").select("id").eq("id", made.venue)).data?.length : 0; console.log("pospravljeno, ostalo lokalov:", left);
  summary(); gs.close(); ps.close(); setTimeout(() => process.exit(0), 500);
}
