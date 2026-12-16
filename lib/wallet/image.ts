// Slike za kartico v telefonu: pas z žigi in logotip. Nariše jih strežnik, brez pisav (samo oblike).
import sharp from "sharp";
import { siteOrigin } from "@/lib/brand";
import { categoryKey } from "@/lib/categories";
import { onColor, safeHex, shade } from "@/lib/color";
import { CATEGORY_PATHS, GIFT_PATHS } from "./icons";

const TILT = [-9, 6, -4, 10, -7, 5, -11, 8, -5, 9, -8, 4]; // enak zasuk odtisov kot v aplikaciji

function icon(paths: string[], cx: number, cy: number, size: number, color: string, opacity = 1): string {
  const s = size / 256;
  return `<g transform="translate(${cx - size / 2} ${cy - size / 2}) scale(${s})" fill="${color}" fill-opacity="${opacity}">${paths.map((d) => `<path d="${d}"/>`).join("")}</g>`;
}

export type StripSpec = { stamps: number; goal: number; category: string; color: string };

/** Pas z žigi v barvi lokala. Enaka pravila kot kartica v aplikaciji: do 6 mest ena vrsta, več mest dve. */
export async function stripPng(p: StripSpec, width: number, height: number): Promise<Buffer> {
  const bg = safeHex(p.color);
  const ink = onColor(bg);
  const cols = p.goal > 6 ? Math.ceil(p.goal / 2) : p.goal;
  const rows = Math.ceil(p.goal / cols);
  const padX = width * 0.05;
  const padY = height * 0.09;
  const gap = height * 0.07;
  const d = Math.min((width - 2 * padX - (cols - 1) * gap) / cols, (height - 2 * padY - (rows - 1) * gap) / rows);
  const gapX = cols > 1 ? Math.min((width - 2 * padX - cols * d) / (cols - 1), d * 0.55) : 0;
  const left = (width - (cols * d + (cols - 1) * gapX)) / 2;
  const top = (height - (rows * d + (rows - 1) * gap)) / 2;
  const mark = CATEGORY_PATHS[categoryKey(p.category)];
  const out: string[] = [];
  for (let i = 0; i < p.goal; i++) {
    const cx = left + (i % cols) * (d + gapX) + d / 2;
    const cy = top + Math.floor(i / cols) * (d + gap) + d / 2;
    const last = i === p.goal - 1;
    if (i < p.stamps) {
      out.push(
        `<g transform="rotate(${TILT[i % TILT.length]} ${cx} ${cy})"><circle cx="${cx}" cy="${cy}" r="${d / 2}" fill="${ink}"/><circle cx="${cx}" cy="${cy}" r="${d / 2 - d * 0.07}" fill="none" stroke="${bg}" stroke-opacity="0.55" stroke-width="${d * 0.02}" stroke-dasharray="${d * 0.05} ${d * 0.04}"/>${icon(last ? GIFT_PATHS : mark, cx, cy, d * 0.52, bg)}</g>`,
      );
    } else {
      out.push(
        `<circle cx="${cx}" cy="${cy}" r="${d / 2 - d * 0.02}" fill="${ink}" fill-opacity="0.08" stroke="${ink}" stroke-opacity="0.45" stroke-width="${d * 0.03}" stroke-dasharray="${d * 0.09} ${d * 0.07}"/>${last ? icon(GIFT_PATHS, cx, cy, d * 0.46, ink, 0.75) : ""}`,
      );
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="${shade(bg, 0.12)}"/></linearGradient></defs><rect width="${width}" height="${height}" fill="url(#g)"/>${out.join("")}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** Logotip beremo samo iz naše shrambe ali z naše strani. */
function logoSource(url: string | null): string | null {
  if (!url) return null;
  if (url.startsWith("/") && !url.startsWith("//")) return `${siteOrigin()}${url}`;
  const storage = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return storage && url.startsWith(`${storage.replace(/\/$/, "")}/storage/v1/object/public/`) ? url : null;
}

async function readLogo(url: string | null): Promise<Buffer | null> {
  const src = logoSource(url);
  if (!src) return null;
  try {
    const r = await fetch(src, { signal: AbortSignal.timeout(6000) });
    return r.ok ? Buffer.from(await r.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

/** Kvadratni znak lokala: naložen logotip na beli podlagi ali ikona dejavnosti na barvi lokala. */
export async function logoPng(v: { logoUrl: string | null; color: string; category: string }, size: number): Promise<Buffer> {
  const raw = await readLogo(v.logoUrl);
  if (raw) {
    try {
      return await sharp(raw).resize(size, size, { fit: "cover" }).flatten({ background: "#ffffff" }).png().toBuffer();
    } catch {
      /* pokvarjena slika: pade na ikono */
    }
  }
  const bg = safeHex(v.color);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" fill="${bg}"/>${icon(CATEGORY_PATHS[categoryKey(v.category)], size / 2, size / 2, size * 0.56, onColor(bg))}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** Iz enega kvadratnega znaka naredi vse velikosti, da logotip preberemo samo enkrat. */
export async function resizePng(src: Buffer, size: number, round = false): Promise<Buffer> {
  const img = sharp(src).resize(size, size);
  if (!round) return img.png().toBuffer();
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`);
  return img.composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
}
