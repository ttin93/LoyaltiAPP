import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getServiceClient } from "@/lib/supabase/server";
import { getGuest, membership } from "@/lib/guest";
import { consentPath } from "@/lib/consent";
import { hasWelcome, openCoupons } from "@/lib/coupons";
import { stampRewardName, toVenueView, venueByCode } from "@/lib/venues";
import { stampedToday } from "@/lib/stamp";
import { walletSupport } from "@/lib/wallet/sync";
import { categoryLabel } from "@/lib/categories";
import VenueClient from "./VenueClient";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ public_code: string }>; searchParams: Promise<{ join?: string; stand?: string; kupon?: string; denarnica?: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { public_code } = await params;
  const venue = await venueByCode(getServiceClient(), public_code);
  if (!venue) return { title: "Lokal ne obstaja" };
  return {
    title: `${venue.name}: kartica zvestobe`,
    description: `Zbiraj žige pri lokalu ${venue.name} (${categoryLabel(venue.venue_type).toLowerCase()}${venue.city ? `, ${venue.city}` : ""}) in prevzemi nagrado. Brezplačno z Loyavi.`,
  };
}

export default async function VenuePage({ params, searchParams }: Params) {
  const [{ public_code }, sp] = await Promise.all([params, searchParams]);
  const db = getServiceClient();
  const venue = await venueByCode(db, public_code);
  if (!venue) notFound();

  const [guest, reward] = await Promise.all([getGuest(), stampRewardName(db, venue.id)]);
  // prijavljen gost brez sprejetih pogojev jih najprej potrdi, nato se vrne sem (z istimi zastavicami)
  if (guest && !guest.termsOk) {
    const q = new URLSearchParams();
    if (sp.join === "1") q.set("join", "1");
    if (sp.stand === "1") q.set("stand", "1");
    if (sp.kupon) q.set("kupon", sp.kupon);
    const qs = q.toString();
    redirect(consentPath(`/p/${venue.public_code}${qs ? `?${qs}` : ""}`));
  }
  const view = toVenueView(venue, reward);
  const member = guest ? await membership(db, venue.id, guest.email) : null;
  const [coupons, spun, doneToday] = member
    ? await Promise.all([openCoupons(db, [member.id]), hasWelcome(db, member.id), view.dailyLimit ? stampedToday(db, venue.id, member.id) : false])
    : [[], true, false];

  // na iPhonu samo Apple, na Androidu samo Google, na računalniku oboje
  const support = walletSupport();
  const ua = (await headers()).get("user-agent") ?? "";
  const ios = /iPhone|iPad|iPod/.test(ua);
  const android = /Android/.test(ua);

  return (
    <VenueClient
      venue={view}
      signedIn={!!guest}
      member={member ? { stamps: member.stamps ?? 0 } : null}
      coupons={coupons}
      canSpin={view.wheel.enabled && !spun}
      doneToday={doneToday}
      wallet={{ google: support.google && !ios, apple: support.apple && !android }}
      walletError={sp.denarnica === "napaka"}
      flags={{ join: sp.join === "1", stand: sp.stand === "1", coupon: sp.kupon ?? null }}
    />
  );
}
