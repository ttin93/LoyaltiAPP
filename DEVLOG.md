# DEVLOG — kontekstni handoff (delo na večih PC-jih)

> **Zakaj obstaja:** delam na večih računalnikih. Claude seje in spomin (`~/.claude`) se NE
> prenašajo med PC-ji — ta datoteka (v repu) je edini prenosni kontekst.
>
> **NAVODILO ZA CLAUDE:** na ZAČETKU vsake seje preberi to datoteko, da veš, kje smo. PRED
> vsakim commitom dopiši nov vnos na vrh dnevnika (datum + kaj si naredil + trenutno stanje).

---

## Aplikacija
"Loyavi" — zvestobeni (loyalty) SaaS za slovenske kavarne / fast-food. Gost skenira fiskalni
račun (QR), dobi žige/točke, unovči nagrade. Lokal ima nadzorno ploščo. Topel "kartonček" dizajn.
Repo: **github.com/ttin93/LoyaltiAPP** (zaseben), branch **main**.

## Zagon
- Next.js 16 (App Router) + Tailwind v4. `npm install` → `npm run dev` → http://localhost:3000
- **Demo-mode: deluje BREZ baze** (mock podatki v `lib/demo.ts` + localStorage).
- Rute: `/` landing · `/cenik` · `/dashboard` (demo) · `/p/[code]` gost (npr. `/p/demo`)
  · `/embed/[code]` wheel widget · `/partner` (rabi Supabase).

## Kaj DELA (preverjeno, build čist, vse rute 200)
- **Gost** (`/p/[code]`): 🎡 wheel-spin pred prijavo (rigged na FREE KAVA, samo novi) →
  registracija → kuponi → kartonček (žigi) → skeniranje računa (QR: ZOI dedup + izdajatelj +
  časovno okno) → **2-step unovčenje + server-side 5-min časovnik** → success/error/poteklo.
- **Dashboard** (demo): Sistem (QR + embed koda za website), Analitika, Zgodovina, Marketing
  (SMS kampanje po segmentih), Nastavitve (per_visit⇄per_euro, urejevalnik nagrad, čas).
- **Cenik**: 3 paketi (Osnovni/Pro/Premium), mesečno/letno ×10.
- **Embed widget**: `/embed/[code]` + `public/widget.js` (lokal prilepi na svoj website → kolo).
- Design: Bricolage Grotesque + Instrument Sans; paleta espresso/krema/jantar/opeka/žajbelj.

## NI še / naslednji koraki
- ✅ **Supabase POVEZAN** (seja 3) — register/scan/dedup/točke delajo v živo; owner prijava (/partner) odklenjena.
- Pravi **znesek** za per_euro: QR NIMA cene → začasno OCR / kasneje **eBlagajna POS API**.
- **Stripe** plačila (cenik je zaenkrat samo prikaz).
- Pravi **SMS** provider (zdaj demo gumb).
- **Vercel deploy** (HTTPS → kamera dela na telefonu; localhost prek IP blokira kamero).

## Ključne odločitve / arhitektura
- **Anti-fraud:** NE zaupaj znesku iz strankine fotke. ZOI (kriptografski, unikaten) = dedup;
  davčna = izdajatelj; časovno okno. Fabrikacijo (naključen ZOI) ustavi SAMO ujemanje z
  evidenco lokala → zato je per_visit varen zdaj, per_euro rabi POS (eBlagajna) ali OCR+capi.
- **Redemption timer** je server-authoritative: `redemptions.expires_at` v bazi (v demu
  localStorage) → preživi zaprtje appa; ob ponovnem odprtju remaining = expires_at − now.
- **Konkurenca** truo.eu / tvojlajf.si: OCR natisnjenega zneska+št. računa, ignorira QR →
  trivialno ponaredljivo (cap 500 + dnevni limit kot krpa). Naš adut: ZOI + (kasneje) eBlagajna.
- **eBlagajna API** (api.eblagajna.com): `GET /invoice/{connection_id}` vrne `invoice.price`,
  `time_closed`, `additional.zoi`+`eor` → kasnejša integracija za zanesljiv znesek.

## Dnevnik (najnovejše na vrhu)

### 2026-12-16 — Kartica v Google in Apple Wallet, varnostna posodobitev Nexta, analiza konkurenta — Fable 5.2 in Opus 5.5
> **Na veji `v2`, še NI na `main`.** Koda za Wallet je pripravljena, a izklopljena: gumb se pokaže šele, ko so na Vercelu vpisani ključi.
> **VARNOST: objavi čim prej.** Produkcija teče na Next 16.2.9, ki ima znane kritične ranljivosti (izvajanje tuje kode brez prijave). Popravek je na `v2`.
- **Povod:** nov konkurent Puna Kuća (punakuca.app, Osijek, domena od 13. 12. 2026): 29 € z DDV na mesec, kartica v Google Wallet, Slovenija na seznamu držav.
  Apple Wallet obljublja v naslovu, v vprašanjih pa piše, da ga še ni. Tin: »meni bolj ta Google / Apple kartica pritegne kot pa kaj drugega«.
- **Wallet (`lib/wallet/*`, poti `app/api/wallet/*`, gumb `app/ui/WalletButtons.tsx`):** gost na strani lokala doda kartico v telefon (Android vidi Google, iPhone Apple).
  Kartica ima barvo in logotip lokala, sliko z žigi, nagrado in kupone, ki čakajo. Vsak žig, prevzem, sprememba nagrade ali barve jo osveži sam.
  Na zaklenjen zaslon gredo samo prave novice: polna kartica, darilo lastnika, ročni žig, kampanje in samodejna sporočila (zadnji dve samo gostom z dovoljenjem).
  Google dovoli največ 3 zvoneča obvestila na dan na kartico, presežek ostane na kartici brez zvonjenja. Googlu in Applu ne pošiljamo imena in e-naslova gosta.
  Brez nove tabele: vrstice `email_log` (`wallet_google`, `wallet_apple`, `wallet_msg`).
- **Preverjeno:** 44 preverb proti lažnima strežnikoma Googla in Appla (podpisi, registracija telefona, osveževanje, obvestila, odstranitev). `scripts/dev/e2e/wallet-test.mjs`.
  **Ni preverjeno** na pravem telefonu in s pravima računoma, ker ju še ni. Začasni testni lokal je skript pobrisal za sabo.
- **Čaka na Tina:** Googlov račun izdajatelja (brezplačen; do odobritve deluje samo za testne račune) in Apple Developer Program (99 USD na leto). Spremenljivke so v `.env.example`.
  Applovo značko mora prenesti sam, ker zahteva sprejem licence: shrani jo v `public/wallet/apple-sl.svg` in v `WalletButtons.tsx` nastavi `APPLE_BADGE = true`.
  Na prodajni strani Walleta ne omenjamo, dokler ne dela na pravem telefonu.
- **Posodobitve:** next in eslint-config-next 16.5.2, sharp 0.35.6, passkit-generator 3.7.1 (joi prisiljen na 17.13.9). `npm audit`: 0 ranljivosti. Build in 21 poti preverjenih.
- **`AGENTS.md`:** novi Next je vanj sam dopisoval navodila za agente. Izklopljeno v `next.config.ts` (`agentRules`, `agentUpgrade`), besedilo ostaja, odstranjeni sta samo njegovi oznaki.
- **Naslednje:** vpis gosta brez gesla (pri konkurentu zadostujeta ime in e-naslov), odločitev o ceni (predlog 29 € za prvih 20 lokalov, potem 39 €).

### 2026-11-21 — ODPRTO: čiščenje lokalov po snemanju reklame — Opus 5.5
> **Ne briši ničesar, dokler Tin ne reče, da je reklama posneta.** Lokali so trenutno v uporabi za snemanje.
- **Tinova odločitev:** po snemanju pobrišemo vse lokale razen »Kavarna Lipa«, ki ostane kot lokal za predstavitve in se označi kot demo.
  Na listi za izbris: PrTinu (`prtinu`, 502 gosta), PrMaticku, »a«, Tina butik, Gudweb, ena od dveh Lip in štirje prazni testni računi.
- **Pred izbrisom vprašaj, katera Lipa ostane:** `demo` (javna stran za prodajo, brez lastnika in nadzorne plošče, link v `marketing/PITCHI.md`)
  ali `kavarnalipa` (Tinova, nadzorna plošča s 121 gosti). Predlog: obdržimo `demo` in ga pripnemo na Tinov račun, da je ena Lipa za oboje.
- Pregled stanja: `node scripts/dev/e2e/pregled-baze.mjs` (samo branje).

### 2026-11-21 (dopoldne) — Objava popravkov in izbris testnih lokalov — Fable 5.2
> **OBJAVLJENO na `main` in loyavi.app** (Tin: »dej na domeno in da, pobriši testne lokale«). `main` = `v2`.
- **Objava:** vsi popravki iz obeh spodnjih vnosov so v živo. Na domeni preverjeno: `/racun/naslov` 200, `/api/account/email` brez prijave zavrne,
  `/api/cron/daily` brez ključa 401, izbrisani testni lokal 404.
- **Kanonični naslov:** na Vercelu je `NEXT_PUBLIC_SITE_URL` še gola domena, zato je `siteOrigin()` po prvi objavi še vračal `https://loyavi.app`.
  Zdaj jo koda sama popravi na `https://www.loyavi.app` (`lib/brand.ts`). Nastavitve na Vercelu ni treba spreminjati.
- **Izbrisano iz produkcijske baze (nepovratno):** lokala »Bistro Pod Lipo AZ« in »Test E2E Pekarna« z vsemi gosti, žigi, kuponi, ocenami in dnevnikom pošte,
  njune naložene datoteke, pet računov `delivered+az-*-4515281@resend.dev` in pet testnih povpraševanj.
- **Ostalo namenoma:** testna računa iz `docs/TESTNI-RACUN.local.md` (`delivered+demo…`, `delivered+loyaviowner…`; slednji je zdaj brez lokala in ob prijavi dobi čarovnik),
  trije stari testni gostje s kartico na lokalu `demo`, lokal »Gudweb« (ustvarjen 20. 11. s testnim računom, viden v imeniku) in Tinovi lokali. Za te Tin še ni odločil.
- **Pregled baze:** `node scripts/dev/e2e/pregled-baze.mjs` (samo branje) izpiše lokale z lastniki, račune in povpraševanja.

### 2026-11-21 (ponoči) — Popravek vseh slabosti iz preizkusa od A do Ž — Fable 5.2
> **OBJAVLJENO 2026-11-21 dopoldne** (glej vnos zgoraj). Tin je rekel »fix vse to«.
- **En žig na dan (`lib/stamp.ts` `stampedToday`, nastavitev `__v2.dailyLimit`, privzeto vklopljeno):** gost dobi pri lokalu največ en žig na dan,
  z računom ali s stojalom. Zapre dvojni žig v načinu »Oboje« in skeniranje tujih računov. Lastnik pravilo izklopi v Nastavitve → Pravila
  (takrat se spet pokaže »Premor med žigi«). Gost namesto gumba vidi »Današnji obisk je zabeležen«. Poti `scan` in `checkin` vrneta `today: true`.
  **Demo lokal `demo` (Kavarna Lipa) ima v bazi `dailyLimit: false`**, da Tin na predstavitvi lahko vpiše več kod zapored.
- **Povpraševanja (`lib/platform.ts`):** obvestilo gre na EN naslov (prej na oba v `DEFAULT_SUPERADMINS`, vsak mail dvakrat). Vrstni red: nastavitev
  v superadminu → `LEAD_NOTIFY_EMAIL` → prvi skrbnik. Nastavitev je vrstica `email_log` s `kind = 'platform_setting'` (brez nove tabele).
  Superadmin ima nov zavihek **Povpraševanja**: naslov za obvestila, gumb »Pošlji testno obvestilo« in seznam vseh leadov (prej jih ni bilo nikjer videti).
  Popravljena tudi mrtva povezava (`#`) v sporočilih lastnikom iz superadmina.
- **Menjava elektronskega naslova (`lib/emailChange.ts`, `/api/account/email`, `/racun/naslov`, `app/ui/EmailChange.tsx`):** gost v profilu, lastnik v
  Nastavitve → Račun. Na NOVI naslov gre podpisana povezava (velja 1 uro), šele potrditev zamenja naslov računa in vseh kartic (`customers.email`),
  na STARI naslov gre obvestilo. Največ 5 zahtev na dan, zaseden naslov je zavrnjen, ista povezava drugič ne velja. Geslo in seja ostaneta.
- **Dnevna sporočila:** `/api/cron/daily?venue=<id>` požene samo en lokal (s `CRON_SECRET`). Na testnem lokalu preverjeno: odjavljen gost ne dobi nič,
  gost z dovoljenjem dobi voščilo za rojstni dan in kupon za 30 dni, ponoven zagon ne pošlje drugič.
- **Naložene datoteke:** strežnik vrsto prepozna po vsebini (PNG, JPG, WEBP, PDF), ne po končnici. Smeti s končnico `.png` ali `.pdf` so zavrnjene.
- **Kanonični naslov:** `siteOrigin()` privzeto `https://www.loyavi.app` (gola domena preusmeri tja), zato kode QR, nalepke NFC, pošta in canonical ne delajo več preusmeritve.
- **Plačilo (samo preverjeno, nič spremenjeno):** žeton Polar velja, štirje produkti obstajajo s pravimi cenami (49,99 / 499,90 / 79,99 / 799,90 EUR).
  Nakupa ni mogoče preklikati, dokler je `DEMO = true` in dokler ni peskovnika Polar (`POLAR_API_BASE` + testni produkti). `VERCEL_TOKEN` v `.env.local` ne velja več.
- **Preverjeno:** tsc, eslint, `next build`, 55 novih preverb v brskalniku na localhostu (skupaj 207). Vsi skripti preizkusa so v `scripts/dev/e2e/` (navodilo v README tam).
- **Testni podatki tega preizkusa so izbrisani** (glej vnos zgoraj).

### 2026-11-21 — Preizkus od A do Ž kot pravi kupec + trije popravki — Opus 5.5
> **OBJAVLJENO 2026-11-21 dopoldne** (glej vnos zgoraj).
- **Kaj:** Tin je naročil, da kot naključen lastnik in gost preklikam celoten Loyavi. Na localhostu (baza je produkcijska) sem
  ustvaril lastnika, lokal »Bistro Pod Lipo AZ« (`bistro-pod-lipo-az-80929937`, imenik izklopljen) in tri goste ter šel skozi
  čarovnik, vse nastavitve, nalaganje slik in PDF, kartico, kolo, način beleženja, plakat, Google povezavo, samodejna sporočila,
  soglasja, kolo, žige z računom in stojalom, pravila proti zlorabam, oceno, polno kartico, prevzem kupona, profil, odjavo,
  zavrnitev pogojev (izbris praznega računa), seznam gostov, ročni žig, darilo, izvoz CSV, kampanjo z demo omejitvijo,
  povpraševanje za več lokalov, kontaktni obrazec, preusmeritve domene in dostavo pošte v Resend. 152 preverb, vse prave napake popravljene.
- **Popravki:**
  - `Settings.tsx`: po nalaganju menija (slika ali PDF) polje »Meni ali cenik« zdaj sledi novi povezavi. Prej je naslednji
    »Shrani stran lokala« naloženo datoteko povozil s staro ali prazno povezavo.
  - `dashboard/data.ts`: dnevi v grafu obiskov se štejejo po koledarju. Prej se je med 23. in 24. uro po premiku ure en dan podvojil (React: dvojni ključ `2026-10-25`), drug izgubil.
  - `VenueClient.tsx`, `WalletView.tsx`: ime kupona gre v dve vrstici namesto »Brezplačno kosilo …«.
- **Ugotovljeno, ni popravljeno (čaka Tina):** način »Oboje« da isti dan žig z računom in še s stojala; obvestila o leadih gredo
  na oba naslova v `DEFAULT_SUPERADMINS` (vsak mail dvakrat), menjave naslova ni v vmesniku; lastnik in gost ne moreta zamenjati
  elektronskega naslova; povezave v nadzorni plošči kažejo na `loyavi.app` brez www (ena preusmeritev več); strežnik ne preveri
  vsebine slike (2,5 MB smeti s končnico .png se naloži kot naslovna); `cron/daily` ni bil pognan, ker bi pisal gostom vseh lokalov.
- **Testni podatki tega preizkusa so izbrisani** (glej vnos zgoraj).

### 2026-11-20 (pozno) — Soglasja gosta in sekcija »Funkcije« na strani za lokale — Fable 5.2
> **OBJAVLJENO na `main` in loyavi.app.** Tin je pogledal predogled in rekel »dej na domeno«. Pred objavo je bil slogan na `/partnerji`
> (»Kartonček se izgubi …«) poravnan na sredino na njegovo željo; slogan na naslovnici za goste je ostal levo.
> **Posledica objave:** ponudbe (kampanje in samodejna sporočila) dobijo samo gostje z izrecnim dovoljenjem. V bazi takih gostov ob objavi
> ni bilo, zato kampanja ne doseže nikogar, dokler gostje ne gredo skozi korak s soglasji (dobijo ga ob naslednjem obisku aplikacije).
- **Noga strani (isti večer, objavljeno):** v spodnji vrstici je povezava »Izdelava: gudweb.si« (`app/ui/SiteFooter.tsx`), na Tinovo željo.
- **Povod (Tin):** sekcija s tremi številkami iz raziskav na `/partnerji` mu ni všeč (»wtf je ta sekcija«); stran naj bolj pokaže funkcije,
  ki lokalu prinesejo vrednost (ocene na Googlu, samodejna sporočila, kampanje); ob prijavi mora gost obkljukati soglasja, da je vse po pravilih.
- **Stran za lokale:** sekcija »Zakaj zvestoba« je odstranjena. Nova sekcija `#funkcije` s tremi vrsticami in pravimi zasloni:
  ocene na Googlu (`/screens/ocena.webp`), samodejna sporočila (`/screens/sporocilo.webp`), kampanje (`/screens/kampanja.webp`).
  Posnetke naredi `scripts/dev/screens-funkcije.mjs` (novi predstavitveni zasloni `ocena`, `soglasje`, `plosca-marketing`, `plosca-ocene`).
  V »Prednostih« sta namesto ocen in povabila zdaj kolo dobrodošlice in stran lokala. Novo vprašanje »Ali smem gostom pošiljati ponudbe?«.
- **Soglasja (`lib/consent.ts`, brez spremembe sheme):**
  - Sprejem pogojev in izbira o ponudbah sta v `app_metadata.consent` uporabnika (`terms`, `terms_at`, `marketing`, `marketing_at`), piše samo strežnik.
  - Dovoljenje za ponudbe posameznega lokala je vrstica `email_log` s `kind = 'marketing_optin'` (`ref` = različica besedila in vir), odjava je `unsubscribe`.
    Lokal sme pošiljati, če ima gost dovoljenje in ni odjave: `marketingAllowedIds()`. Prej je veljalo »vsi razen odjavljenih«.
  - Korak po prvi prijavi `/prijava/soglasje` (`app/ui/ConsentCard.tsx`): obvezno polje (15 let, pogoji, zasebnost) in ločeno neobvezno polje za ponudbe,
    obe privzeto prazni. »Ne strinjam se« odjavi; nov račun brez kartic in brez lokala se ob tem izbriše (`/api/consent`, `decline`).
  - Vrata: `/app`, `/app/lokali`, `/app/profil` in `/p/[koda]` prijavljenega gosta brez pogojev preusmerijo na korak; poti `join`, `scan`, `checkin`, `wheel` vrnejo 403.
    Velja tudi za obstoječe račune in za prijavo z Googlom, ker je preverjanje po prijavi in ne v obrazcu.
  - Profil ima stikalo »Ponudbe lokalov« (velja za vse kartice), `/odjava` ostane za posamezen lokal. Nova kartica prevzame izbiro z računa.
  - Samodejna sporočila v cronu (rojstni dan, pogrešamo te, obletnica, praznik lokala) in kampanje gredo samo gostom z dovoljenjem.
    Dobrodošlica in obvestilo o polni kartici sta del kartice in gresta vsem.
  - Nadzorna plošča: `GuestRow.marketing` pomeni »je dovolil«, obrazec kampanje pokaže »X od Y« gostov. Dnevnik pošte in superadmin vrstic soglasij ne štejeta kot pošto.
  - Pravni strani `/pogoji` in `/zasebnost` opisujeta isto (datum 20. november 2026).
- **Preverjeno:** tsc, eslint, `next build`; 13 preverb na localhostu s testnim gostom (`consent-test.mjs` v začasni mapi: preusmeritve, zavrnitev poti,
  obvezno polje, zapis v `app_metadata` in `email_log`, stikalo v profilu). Testni gost je po preizkusu vrnjen v stanje brez soglasij.
- **Ni preverjeno:** prijava z Googlom skozi korak (Google še ni nastavljen), pot `decline` z brisanjem računa, kampanja in cron z novim pravilom na pravem pošiljanju.
- **Česar koda ne reši:** upravljavec podatkov mora biti pravna oseba (podjetja še ni, pravni strani sta brez podatkov ponudnika), lokali potrebujejo
  pogodbo o obdelavi podatkov, besedila naj pregleda pravnik. »100 % po pravilih« brez tega ne drži.

### 2026-11-20 (zvečer) — OBJAVA: prenova aplikacije gosta je na `main` in loyavi.app — Fable 5.2
- **Tin je videz potrdil** (»realno zgleda top«, sam je na localhostu poskeniral tri račune do nagrade). Veja `v2` je zato šla na `main`.
- **Vzorčni lokal `demo`** (Kavarna Lipa) ima v bazi logotip, naslovno fotografijo, slogan in vzorčni Wi-Fi (`/vzorec/…`), da `/p/demo` ni prazen.
- **Shramba preverjena:** vedro `logos` je javno, brez omejitve velikosti in vrste datotek, torej sprejme tudi PDF menija.
  Samih akcij `uploadCover` in `uploadMenu` v brskalniku še nisem sprožil.
- **Testne kode računov:** `kode.mjs` v začasni mapi seje naredi veljavne kode iz davčne številke lokala (ZOI je naključen).
  To je hkrati dokaz luknje: davčna številka je javna, zato si žige lahko naredi vsak, ki pozna obliko kode.
- **Odprta odločitev (Tin še ni odgovoril):** privzeto največ en žig na gosta na dan pri istem lokalu. Danes je premor med žigi
  privzeto izklopljen (`scan_cooldown_minutes = 0`), zato lokal z načinom »oboje« da dva žiga na obisk (stojalo + račun),
  gost pa lahko poskenira tudi več tujih računov zapored.
- **Ocena zrelosti, ki sem jo dal Tinu:** dovolj za prvih nekaj lokalov, ki jih postavi osebno; ni še za oglase na hladno.
  Manjka: prvi pravi lokal kot dokaz, pravilo proti dvojnim žigom, prijava brez gesla, lasten SMTP za pozabljeno geslo,
  podatki ponudnika v pravnih straneh (ni podjetja), prenova nadzorne plošče.
- **Naslednje:** pravilo en žig na dan (po potrditvi), prijava brez gesla, takojšnji osebni demo iz imena lokala ali Instagrama.

### 2026-11-20 — Demo je na domeni; prenova aplikacije gosta (lokal v ospredju) — Fable 5.2
> **Na `main` in loyavi.app:** demo obdobje (commit `2ffcc4c`, Tin potrdil). **Samo na veji `v2`, še NI na `main`:** prenova aplikacije
> spodaj. Tin mora videz najprej potrditi (aplikacijo je do zdaj zavrnil trikrat), šele nato objava.
- **Povod:** Tin je poslal konkurenta Candour (candour.app), ki mu je »res všeč«, in povedal, da sta UI in UX naše aplikacije še slaba.
  Pri Candourju je v ospredju lokal (fotografija, logotip, seznam dejanj), pri nas je bilo vse Loyavi modro z rdečimi gumbi.
- **Novo načelo aplikacije:** lokal je v ospredju, Loyavi je okvir. Nevtralna podlaga, glavna dejanja v črnilu, barvo prinese lokal.
  Razred `.app-ui` (`app/globals.css`) v aplikaciji zamenja rdečo za črnilo; predstavitvene strani ostanejo rdeče.
- **Kartica** (`app/ui/LoyaltyCard.tsx`): žigi so odtisi štampiljke z znakom vrste lokala, prazna mesta so oštevilčena, zadnje je nagrada.
  `MiniPass` za denarnico (en trak na žig), `VenueAvatar` (logotip ali začetnici), `Stamps`.
- **Stran lokala** (`app/p/[public_code]/VenueClient.tsx`): naslovna fotografija, logotip, ime, slogan, kartica, en glavni gumb,
  kuponi kot črne vstopnice, seznam dejanj (Meni, Wi-Fi, Oceni obisk, Pot, Instagram, Splet, Telefon), opis, podpis Loyavi.
  Brez fotografije: barva lokala s 3D grafiko vrste. Wi-Fi odpre polo z geslom in gumbom za kopiranje.
- **Denarnica** (`app/ui/WalletView.tsx`) in **imenik** (`app/ui/VenueDirectory.tsx`, kartice s fotografijo) sta na novo. Kolo je v barvi lokala.
- **Nova polja lokala** (brez spremembe sheme, `lib/venueMeta.ts`): `tagline`, `coverUrl`, `wifiName`, `wifiPass`, `menuUrl`, `instagram`.
  Lastnik jih ureja v Nastavitve → »Stran lokala« (`uploadCover`, `removeCover`, `uploadMenu` v `app/actions.ts`; fotografija se
  pred nalaganjem pomanjša v brskalniku; meja strežniške akcije je 5 MB v `next.config.ts`).
- **Vzorčni lokali za predstavitvene zaslone:** `public/vzorec/` (logotipi in naslovna fotografija, generator, 0,06 $), izvor v
  `docs/design-source/app/`. Posnetki v `public/screens/` so posneti na novo, naslovnica jih že kaže.
- Popravek: `text-wrap` v `globals.css` je zdaj v sloju `base`, prej je razredu `truncate` na odstavkih preprečil krajšanje.
- **Preverjeno:** tsc, eslint, `next build`, predstavitveni zasloni, pravi podatki s testnim gostom na localhostu.
  **Ni preverjeno:** nalaganje fotografije in menija v pravo shrambo (akciji sta napisani, v brskalniku ju nisem sprožil).
- **Ob objavi:** vzorčnemu lokalu `demo` v bazi nastavi logotip in naslovno fotografijo (`/vzorec/…`), sicer ostane brez slik.
- **Naslednje po planu (Tin potrdil vrstni red):** takojšnji osebni demo iz imena lokala ali Instagrama, pridružitev brez gesla,
  kartica v Apple in Google denarnici, nato prenova nadzorne plošče.

### 2026-11-17 — DEMO OBDOBJE: vse brezplačno, en lokal na račun, obvezen podpis — Fable 5.2
> Veja **`v2`**, commit je lokalen in **še ni na `main`** (živa stran še kaže cenik). Objava: ko Tin reče »dej na domeno«.
> Tin: dokler traja demo (predvidoma mesec ali dva), je Loyavi za lokale brezplačen, s tem zbiramo bazo lokalov.
- **Stikalo:** `lib/demo.ts` (`DEMO = true`). Podrobnosti v [`docs/V2-PLAN.md`](docs/V2-PLAN.md), razdelek »Demo obdobje«.
- **Dostop in omejitve:** vsak račun lokala ima vse funkcije brez plačila in brez izteka (`lib/access.ts`, stanje `demo`).
  En račun = en lokal (`lib/plans.ts`), dve kampanji na teden na lokal (`app/actions.ts`). Prijava ostaja obvezna.
- **Več lokalov:** obrazec v nadzorni plošči (razdelek »Demo paket«, prej »Naročnina«) in `/kontakt?tema=veriga`.
  Zapis v tabelo `leads` + sporočilo superadminom (`notifyAdminLead`). **Odobritev:** `/superadmin` → lokal → paket Veriga ali Po meri.
  Kontaktni obrazec zdaj prav tako pošlje obvestilo po pošti (prej je povpraševanje obležalo v bazi).
- **Obvezen podpis Loyavi:** `app/ui/LoyaviSignature.tsx` na dnu strani gosta (`/p/[koda]`) z vabilom za lokale, noga sporočil gostom,
  noga plakata. Lokal ga ne more odstraniti, ker stran in sporočila izriše Loyavi in nastavitve za to ni.
- **Stran:** značka »Demo« v glavi, nov hero `/partnerji` (fotografija lastnice), razdelek `#demo` (`app/ui/DemoOffer.tsx`) namesto cenika,
  nova vprašanja, pas za lokale na naslovnici, `/pogoji` (4. člen), `/cenik` preusmeri na `#demo`.
- **Nove grafike (Gemini 3 Pro Image prek trega, 0,12 $):** `public/3d/{paket,nic,odklenjeno,raketa,koledar,veriga,pismo,znacka,scit}.webp`,
  `public/photos/{owner,team}.jpg`. Izvorne slike: `docs/design-source/demo/`. `scripts/dev/cut.py` ima nov argument `holes`.
- **Preverjeno:** tsc, eslint (app, lib), `next build`, posnetki namizje in telefon, na localhostu s testnim lastnikom: meja lokalov,
  demo paket, pošiljanje povpraševanja in zavrnitev drugega poskusa isti dan. Posnetka plošče v `public/screens/` sta posneta na novo.
- **Ob preizkusu je nastalo:** en zapis v `leads` (testni lastnik, »Samodejni preizkus …«) in eno obvestilo superadminom po pošti.
- **Po koncu dema:** `DEMO = false`, pred tem vsem lokalom podaljšaj `trial_ends_at` (sicer se plošče zaklenejo isti dan).

### 2026-11-17 — OBJAVA: v2 je na `main` in na loyavi.app — Fable 5.2
> Tin je potrdil objavo (»dej na domeno«). `main` je premaknjen naprej na `v2` (hiter premik, brez spojitvenega commita).
> Od zdaj je **`main` spet glavna veja**; `v2` ostane kot kopija istega stanja.
- Brez sprememb sheme in brez novih okoljskih spremenljivk, zato objava ne potrebuje dodatnih korakov na Vercelu ali v Supabase.
- Povratek na staro različico: v Vercelu izberi prejšnjo produkcijsko objavo in »Instant Rollback«, ali `git revert` na `main`.
- Obstoječi lokali iz v1 nimajo nastavitev v2: privzeto beležijo obiske z računom in niso v imeniku, dokler lastnik tega ne vklopi.
  Gostje iz v1 si morajo ustvariti nov račun z istim elektronskim naslovom, žigi se povežejo po naslovu.
- Še odprto: globlja prenova nadzorne plošče, `/superadmin` v starem videzu, čistilna migracija (Supabase žeton),
  Google prijava, lasten SMTP in dovoljeni naslovi za preusmeritev v Supabase, izbris testnih podatkov po Tinovi potrditvi.

### 2026-11-17 — seja 72, zaključek dneva (FAQ, glava, logo) — Fable 5.2
> Veja **`v2`**, živa stran je še stara. Naslednja seja: preberi [`docs/V2-PLAN.md`](docs/V2-PLAN.md).
- **Logo potrjen:** samo besedni znak »loyavi« (pisava Outfit, krepko) z rdečo piko na črki i, brez ikone ob napisu
  (`app/ui/Logo.tsx`). Ikona aplikacije: modra ploščica s črko l in rdečo piko (`scripts/dev/icons.mjs`).
- **Glava strani:** široka bela lebdeča vrstica, logo levo, povezave v sredini, rdeč gumb desno (`app/ui/SiteNav.tsx`).
- **FAQ:** dva stolpca, levo naslov in modra kartica za stik s 3D grafiko, desno harmonika v eni beli kartici
  (`app/ui/FaqBlock.tsx`, `app/ui/Faq.tsx`). Uporabljata jo `/` in `/partnerji`.
- Razvojne skripte in izvorni listi grafik so zdaj v repu: `scripts/dev/` in `docs/design-source/`.
- **Hero naslovnice:** ena višina zaslona, levo naslov in gumb, desno velik kolaž celih slik v treh stolpcih. Tin je zavrnil
  različici z odrezanimi slikami (»grdo«) in s pomanjšano vrsto slik (»premale«): slike morajo biti velike in cele.
- Tinove ocene: naslovnica »že kr hud«, logo z napisom »čist kul«. FAQ, glavo in star logo je prej ocenil kot grde.
- Treg skupaj približno 0,50 $.
- **Odprto:** globlja prenova nadzorne plošče; ocena aplikacije; merge `v2` → `main` po Tinovi potrditvi; izbris testnih
  podatkov v bazi po potrditvi; Supabase žeton, Google prijava, SMTP.

### 2026-11-17 — seja 72, tretji del (stran za lokale na ravni naslovnice) — Fable 5.2
> Veja **`v2`**. Tin je novo naslovnico potrdil (»site je zdej že kr hud«), zato isti jezik velja naprej.
- `/partnerji`: pravi posnetek nadzorne plošče v oknu brskalnika (`BrowserFrame` v `app/ui/Phone.tsx`) s telefonom ob njem,
  prednosti s 3D grafikami, načina beleženja, koraki, sredinsko poravnani naslovi sekcij, cenik s poudarjenim paketom.
- Posnetek plošče nastane iz `/predstavitev/plosca` z vzorčnimi podatki (`app/predstavitev/sampleDash.ts`, samo razvoj).
  Na strani je podpis »Primer prikaza z vzorčnimi podatki«.
- Preverjeno: `tsc`, `eslint` (0 napak), `next build`. Še odprto: globlja prenova same nadzorne plošče, merge v `main`.

### 2026-11-17 — seja 72, nadaljevanje (v2: nov UI aplikacije, nova stran, nov logo) — Fable 5.2
> Veja **`v2`**, živa stran še stara. Vir resnice: [`docs/V2-PLAN.md`](docs/V2-PLAN.md).
- Tin je svetlo različico ocenil kot poceni in brez grafik ter poslal referenco (pristajalna stran za aplikacijo z
  mehkimi prelivi in telefoni). Narejeno: **28 3D grafik** (`public/3d`), **nov logo** (kartici z rdečim žigom),
  **prenovljena gostova aplikacija** (denarnica, kartica lokala, kuponi kot vstopnice, imenik, pojavna okna, namizni
  razpored), **nova naslovnica** (bento s telefonom, koraki s pravimi zasloni, kolo, kategorije, blok s kodo QR, temna noga),
  cenik s poudarjenim paketom, bele kartice s senco tudi v nadzorni plošči.
- Posnetki zaslonov za stran nastanejo iz `/predstavitev/[zaslon]` (samo razvoj). Testna računa za ogled sta v
  `docs/TESTNI-RACUN.local.md` (ni v gitu).
- Treg: skupaj približno 0,40 $ (10 fotografij, 2 lista 3D ikon, list logotipov).
- Preverjeno: `tsc`, `eslint` (0 napak), `next build`. Čaka: Tinova ocena novega videza, potem merge v `main`.
- Popravek: skrit drsnik pod trakom nagrad v denarnici.

### 2026-11-16 — seja 72 (Loyavi v2: vse na novo po vzoru Feedel, veja `v2`) — Fable 5.2
> **Stanje:** vse delo je na veji **`v2`** (ni še v `main`, živa stran je še stara). Vir resnice za v2 je
> [`docs/V2-PLAN.md`](docs/V2-PLAN.md). Razdelki nad dnevnikom (Aplikacija, Zagon, Kaj DELA) opisujejo staro različico.
- **Produkt:** en gostov račun z vsemi karticami (`/app`: Kartice, Lokali, Profil), imenik lokalov, samo žigi (točke umaknjene).
  Obisk po izbiri lokala: fiskalni račun (QR), stojalo ob blagajni (QR ali NFC, en žig na dan, `/s/[code]`) ali oboje.
  Kolo dobrodošlice (zmagovalca izbere strežnik, en poskus), kuponi na strežniku s časovnikom, povabilo k oceni
  (vsak lahko na Google, pri nižji oceni najprej zasebno sporočilo), rojstni dan v profilu.
- **Lastnik:** `/partnerji` (B2B stran + cenik Lokal 49,99 € / Veriga 79,99 €, 30 dni preizkusa brez kartice),
  `/partner` (prijava + onboarding v 3 korakih), `/dashboard` na novo: Pregled, Kartica, Gostje, Marketing
  (samodejna sporočila, enkratno sporočilo, dnevnik), Ocene, Kolo, Obiski in koda QR (plakat za tisk, povezava za NFC),
  Nastavitve, Naročnina (Polar).
- **Brez sprememb sheme** (Supabase access token je potekel): kuponi živijo v `redemptions` (`lib/coupons.ts`), nastavitve
  lokala v `venues.automations.__v2` (`lib/venueMeta.ts`), odjave od sporočil v `email_log` (`lib/unsub.ts`).
- **Maili:** nove predloge (`lib/emailTemplate.ts`), brez izmišljenih kod, kupon je vedno resničen zapis v denarnici,
  pošiljatelj »Ime lokala prek Loyavi«, povezava za odjavo (`/odjava`). Cron prepisan (lastnik po ID, pravi kuponi, odjave).
- **Dizajn:** Tin je sredi dela zamenjal smer s temne na **svetlo**: modra `#1F8BF5` + skoraj bela, rdeča `#E63F26` samo za
  glavne gumbe, pisava Anton za velike naslove, 10 fotografij (Gemini 3 Pro Image prek trega, 0,30 $). Vse barve so žetoni
  v `app/globals.css`, zato je menjava palete delo ene datoteke.
- **Preverjeno:** `tsc`, `eslint` (0 napak), `next build` (28 strani), E2E gost in lastnik v brskalniku, namizje + telefon.
- Dodatek istega dne: trak fotografij na `/partnerji`, posnetki plošče in aplikacije v `docs/predogled/` (04 do 06).
- **Naslednji koraki:** Tin pregleda predogled veje `v2` → potrditev → merge v `main`. Odprte točke so v `docs/V2-PLAN.md`
  (»Odprto po v2«). Posnetki predogleda: `docs/predogled/`.

### 2026-07-07 — seja 70 (Google login + geslo pravila; gost desktop full-screen; rojstni-dan opt-in)
- **Geslo:** gost min 6 (prej 4), lastnik-registracija min 8 + številka. Google login je ŽE v kodi (AuthForm + SpinFlow prek Supabase OAuth) — rabi le konfiguracijo → vodič [`docs/GOOGLE-LOGIN.md`](docs/GOOGLE-LOGIN.md).
- **Gost desktop** ([`GuestApp.tsx`](app/p/[public_code]/GuestApp.tsx)): kohezivna **centrirana kartica** (max-w 1120, split levo welcome+stat / desno kartica+skeniraj+kuponi+nagrade, zaobljena+shadow, naravna višina). Prvi poskus je bil full-bleed `h-dvh` → na širokem ekranu OGROMNA prazna zelena ploskev; popravljeno na centrirano+omejeno (kot Mora). Mobilno = full-width zloženo.
- **Slovnica:** `visitsLeft` je hardkodiral »do brezplačne {nagrada}« → pri nagradi »Brezplačna kava« = »do brezplačne brezplačna kava«. Popravljeno v vseh 4 jezikih na »do nagrade: {ime}« ([`lib/guestI18n.ts`](lib/guestI18n.ts) + klici brez `toLowerCase`).
- **Rojstni dan — opt-in feature** (migracija [`0025`](supabase/0025_birthday_prompt.sql): `venues.birthday_prompt_enabled` + `birthday_prompt_min_scans` privzeto 5):
  - Lastnik ga vklopi v **Nastavitve** (toggle + prag skeniranih računov + **statistika koliko gostov je vpisalo**).
  - Gost: na telefonu **bottom sheet**, na računalniku **centrirano okno**. Prikaže se šele ko doseže prag skeniranih računov. »Ne zdaj« = samodejno se ne prikaže več (localStorage), a lahko ga odpre prek gumba na kartici. **Write-once** (server 409 če že vpisan) — vpiše lahko samo enkrat.
  - `scanCount` dodan v [`/api/customer`](app/api/customer/route.ts); write-once v [`/api/guest-birthday`](app/api/guest-birthday/route.ts). Preverjeno v živo (popup desktop/mobile + API 409). `tsc` ✅.
- **Maili:** popoln seznam predlog v [`docs/EMAILI.md`](docs/EMAILI.md) (za redizajn — preview `/api/email-preview?type=…`).
- 🐞 **BUGFIX (resen, denar!) — kolo sreče je delilo kupone v neskončnost.** [`SpinFlow.tsx`](app/components/SpinFlow.tsx) `doRegister()` je VEDNO klical `grantWelcomeCoupon()`, ne glede na strežnikov `isNew`; edina zaščita je bil `welcomeClaimed` v localStorage. Exploit: počisti podatke brskalnika → zavrti kolo → prijavi se z ISTIM emailom → spet brezplačna kava, neomejeno. Popravljeno: kupon dobi samo gost z `isNew === true`, vrnjeni gre na svojo kartico. Dodatno v [`/api/register`](app/api/register/route.ts): telefonska pot je vračala `isNew: points === 0` (obstoječa stranka brez točk = "nova") → zdaj `isNew: created`. Preverjeno: 1. registracija `isNew:true`, 2. ista `isNew:false`.
- ⚠️ **ODPRTO (hardening, ne blokira pilota):** kuponi živijo SAMO v localStorage (`loyalty:<code>:coupons`) — tehnično podkovan gost si jih lahko sfabricira z urejanjem browser storagea, lastnik pa jih v dashboardu ne vidi. Naslednji korak: kuponi v bazo (server-side ledger).

### 2026-07-07 — seja 69 (email varčevanje + superadmin email tracker)
- **Varčevanje maila:** "napredek/točke" mail ([`scan/route.ts`](app/api/scan/route.ts)) se pošlje SAMO ob mejniku (1 žig do polne kartice ALI ravnokar odklenjena točkovna nagrada), NE ob vsakem skenu. Prej: ~80 mailov/dan na prometno kavarno (bi požrl Resend free 100/dan). Ostalo (welcome/coupon/win-back/ocene) nespremenjeno.
- **Superadmin email tracker** ([`superadmin/page.tsx`](app/superadmin/page.tsx) + Superadmin.tsx): nov KPI "Poslani maili" + kartica "E-pošta — poslano" (danes/7/30/skupaj z Resend limiti free 100/dan, 3.000/mes; opozorilo ob ≥90/dan) + razčlenitev po vrstah. Bere iz `email_log`. `tsc` ✅.

### 2026-07-07 — seja 68 (avtomatizacije PREVERJENE v živo + dnevnik pošiljanja)
- **E2E test avtomatizacij na produkciji (PrMaticku, samo Tin kot gost):** ročni cron → `sent: 5` (pogrešamo te ob točno 21 dneh, obletnica 365 dni, rojstni dan gosta, rojstni dan lokala, opomnik naročnine ~3 dni). **Dedup potrjen** (2. zagon `sent: 0`). Cleanup narejen. Opomba: cron na `https://www.loyavi.app/...` (apex redirecta na www → curl izgubi Authorization header na cross-host redirectu).
- **Varnostni najdbi:** (1) PrTinu je imel VKLOPLJENE avtomatizacije nad 501 fake gosti z realno izgledajočimi gmail naslovi — 12.7. bi cron začel pošiljati neznancem → **izklopljeno**; email_log je bil 0, nič ni ušlo. (2) Demo lokal (public_code `demo`) se je v bazi še imenoval "Kavarna Moka" (PDF QR!) → preimenovan v "Kavarna Lipa". (3) Testni gost imel tin.suklje@ (brez 93) → popravljen.
- **Dnevnik pošiljanja za lastnika:** Marketing → nov zavihek **Dnevnik** — vsa poslana sporočila (vrsta + prejemnik + čas). Beleženje razširjeno: [`lib/notify.ts`](lib/notify.ts) `logEmail()` za welcome/points/coupon_earned/review_thanks, kampanje v [`app/actions.ts`](app/actions.ts) (kind `campaign`); cron je že logiral. Fetch v `dashboard/page.tsx` (email_log + customers embed, FK obstaja, join preverjen v živo). `tsc` ✅.

### 2026-07-07 — seja 67 (PDF v3: knjižna slovenščina + angleška različica)
- **Jezikovni pregled PDF-ja** (user: slovnica kritična): celotno besedilo prepisano v knjižno slovenščino z **vikanjem** (prej mešano tikanje): "ocene na Googlu" (ne "Google ocene"), "QR-koda" (vezaj), "brezplačno" (ne "zastonj"), "kadar koli", "neposredni marketing", "3-krat"… Vsi overflow-i pokrpani, ★ vektorsko.
- **Angleška različica**: [`marketing/Loyavi-presentation-EN.pdf`](marketing/Loyavi-presentation-EN.pdf) — ista postavitev, naravna angleška prodajna kopija.
- Generator [`marketing/generator_pdf.py`](marketing/generator_pdf.py) zdaj parametriziran (SL/EN slovarja besedil) in **teče iz repa**: `python marketing/generator_pdf.py` zgradi oba PDF-ja. Vse strani vizualno preverjene.


### 2026-07-06 — seja 66 (PRODAJNI PAKET za prve lokale)
- **[`marketing/Loyavi-predstavitev.pdf`](marketing/Loyavi-predstavitev.pdf)** — 3-stranski brandiran PDF (reportlab, Segoe UI za šumnike, vizualno preverjen): (1) kaj je + kako deluje + kartonček vizual, (2) FOKUS: stroj za Google ocene (≤3 zasebno / 4–5 na Google) + direkten marketing + ROI primer, (3) pilotna ponudba "prvi mesec zastonj, jaz vse nastavim" + cenik Start/Grow + QR na demo (loyavi.app/p/demo). Generator: scratchpad loyavi_pdf.py (za popravke regeneriraj).
- **[`marketing/PITCHI.md`](marketing/PITCHI.md)** — copy-paste pitchi: 30-sek v živo, email (ob videu+PDF), IG DM, follow-up, 6 ugovorov z odgovori, checklist obiska, scenarij prvega dne.
- Kontekst: uporabnika je strah prodajnega koraka — paket je narejen tako, da zniža aktivacijsko energijo (vse pripravljeno, samo copy-paste / natisni).


### 2026-07-03 — seja 66 (QR editor — žive oblike/barve/logo)
- Nova knjižnica **qr-code-styling** ^1.9.2. Komponenta [`QrEditor.tsx`](app/dashboard/QrEditor.tsx) zamenja statični QrCode.tsx (zbrisan): lastnik v živo ureja **obliko pik** (zaobljeno/klasično/pike/elegantno/mehko), **barvo + ozadje** (color picker), **logo v sredini** (toggle), hitre preset-e (Klasična/Zaobljena/Brand). Vedno H korekcija; opozorilo ob nizkem kontrastu (berljivost). Izvoz: PNG + brandiran plakat (styled QR narisan v poster canvas). Vgrajeno v Sistem tab. `tsc` ✅.

### 2026-07-03 — seja 65 (unikaten public_code + custom QR)
- **public_code = `ime-8naključnih`** ([`app/actions.ts`](app/actions.ts)) — vsak lokal dobi 8 random številk (več lokalov z istim imenom OK + težje naštevljivo). Prej: samo ob trku.
- **Custom QR** ([`QrCode.tsx`](app/dashboard/QrCode.tsx)): QR v temni brand barvi (INK, zanesljivo berljiv) z **logom lokala v sredini** (H korekcija). Nov gumb **»Prenesi plakat«** = brandiran plakat za mizo (PNG): brand header + ime lokala + QR z logom + "Skeniraj za žig" + nagrada + powered by Loyavi. `tsc` ✅.


### 2026-07-03 — seja 64 (ROI dashboard + rojstni dan gosta + register varnost)
- **Varnost:** `/api/register` zdaj zahteva geslo za email (zapre prevzem računa gosta — passwordless email pot je bila napadalni vektor; SpinFlow itak vedno pošlje geslo). cron fail-closed + activate scoping sta bila že v auditu 9088ad8.
- **ROI kartica** v dashboard Pregledu ([`Dashboard.tsx`](app/dashboard/Dashboard.tsx)): "Kaj ti je Loyavi prinesel" — ocenjen dodaten prihodek (ponovni obiski = skeni − prve prijave × nastavljiv povpr. račun), ponovni obiski, unovčene nagrade, donos-na-strošek. Anti-churn.
- **Rojstni dan gosta (postopno zbiranje):** NE ob prijavi — neobvezna kartica na gostovi strani ([`GuestApp.tsx`](app/p/[public_code]/GuestApp.tsx)) "🎁 Dodaj rojstni dan → darilo" (dan+mesec, brez leta). Migracija [`0024_guest_birthday.sql`](supabase/0024_guest_birthday.sql) (`customers.birthday` MM-DD), API [`/api/guest-birthday`](app/api/guest-birthday/route.ts), `/api/customer` vrača birthday, `notifyBirthdayGuest` + cron pošlje na rojstni dan (dedup 300d). `tsc` ✅.


### 2026-07-01 — seja 63 (CEL AUDIT: varnost + branding ostanki + SEO) — Fable 5
- **VARNOST (3 popravki + 1 hardening):**
  - **KRITIČNO — prevzem gostovega računa** prek `/api/register`: passwordless veja je vračala `customerId` za obstoječ email tudi ko je imel geslo. Fix: če ima račun `pass_hash`, dostop brez gesla dovoljen SAMO ob preverjeni Supabase seji (Google OAuth) z istim emailom; sicer `needPassword`. Odstranjen `points` iz odgovora.
  - **Cron fail-closed** ([`api/cron/daily`](app/api/cron/daily/route.ts)): brez `CRON_SECRET` je ruta zdaj vedno 401 (prej publicno klicljiva → mass-mail zloraba).
  - **`/api/activate`**: reward name lookup scopan na `venue_id` (defenzivno).
  - **`esc()` hardening** ([`lib/emailTemplate.ts`](lib/emailTemplate.ts)): ubeži tudi `"`/`'`; `btn()` href skozi esc → prepreči prihodnji atribut-XSS.
  - Preverjeno OK: superadmin gating (vse akcije + stran `notFound`), owner actions (ownership scoping), Polar webhook podpis (fail-closed, replay okno, timingSafeEqual), scan dedup (unique zoi + FOR UPDATE).
- **BRANDING OSTANKI počiščeni** (agent audit): MORA/Moka → Lipa (landing telefon mockup, SpinFlow fallback kupon, demo dashboard QR/embed/mail, 4× "Kavarna Moka" fallbacki, kontakt placeholder); mrtvi ceniki Espresso/Doppio + stare cene 29,99/69,99 v `lib/i18n.ts`+`lib/demo.ts` → Start/Grow/Scale 49,99/79,99; "TALY" kupon fallback → "LOYA".
- **Polar letne cene** popravljene prek API: 499,99→**499,90**, 799,99→**799,90** (točno ×10).
- **SEO/sharing:** `app/opengraph-image.tsx` (link preview za WhatsApp/FB), `robots.ts`, `sitemap.ts`, `metadataBase` + OG/Twitter meta, počiščen Next boilerplate iz `public/`.
- **ODPRTO (product odločitev, ne fixano):** `/api/confirm-redemption` nima staff-avtentikacije (2-step je na gostovem telefonu — MVP zaupa osebju, ki gleda). Za scale: staff PIN/session. Passwordless guest-i (brez gesla) so enumerabilni po emailu/telefonu — priporočilo: geslo za vse pred scale.
- `next build` ✅.

### 2026-07-01 — seja 62 (Postavitev + ROI iz Landing v2 dizajna)
- Iz handoff-a "Landing v2" prevzeta dva dizajna, zamenjala prejšnji verziji: **SetupTimeline → [`SetupSection.tsx`](app/components/SetupSection.tsx)** (animiran 4-koračni timeline: Ime&barva/Nastavi nagrado/Aktiviraj davčno/Natisni QR + "kartica v živo" preview, scroll-reveal prek IntersectionObserver, naši podatki Kavarna Lipa). **Temni ROI → svetli [`RoiCalculator.tsx`](app/components/RoiCalculator.tsx)** (gradient kartica + primerjalni stolpci "Zdaj vs Z Loyavi" + 2 rezultat kartici; Slider hoisted na modul zaradi drag remount-a; predpostavke nespremenjene, "Z Loyavi" namesto "Z Tally"). SetupTimeline.tsx zbrisan. `tsc` ✅, DOM + brez console napak.

### 2026-07-01 — seja 61 (landing konverzijski paket)
- 5 novih komponent na landingu (vse `app/components/`): **StickyCta** (lepljiva mobilna CTA ob scrollu), **RoiCalculator** (drsnika računi/dan + povp. račun → ocenjeni dodatni obiski + €; konzervativne predpostavke ~30 % vključenih, +0,6 obiska, JASNO označeno kot ocena), **ExitIntentPopup** (mouseleave-top, enkrat/sejo prek sessionStorage, samo neprijavljeni), **Testimonials** (POŠTENO: prazen `TESTIMONIALS` array za prave citate po pilotih; dokler prazen → garancijska sekcija, nič izmišljenih pričevanj/"120+ lokalov"), **SetupTimeline** ("V 5 min do prve kartice" časovnica).
- Hero: dodan "Brez kartice" znak. Pricing: "primerno za" vrstica pod paketi + fix zastarelega `p.name === "Palača"` → Scale CTA na `/kontakt` (odstranjen neuporabljen DEMO_DASH).
- `tsc` ✅, preverjeno v preview (vse sekcije v DOM, ROI računa, sticky CTA vidna). **Namerno lahko preveč** — user bo prunal po okusu.

### 2026-07-01 — seja 60 (14-dnevni trial popup na landingu)
- Nova komponenta [`app/components/TrialPopup.tsx`](app/components/TrialPopup.tsx) (dizajn iz Landing.dc.html handoff-a). Prikaže se **ob vsakem obisku** (brez localStorage), a **SAMO neprijavljenim** (auth check prek `createBrowserSupabase().auth.getUser()` kot NavAuth; prijavljen → return). 900ms zamik po auth. CTA → `/partner`, "Mogoče kasneje"/X/backdrop zaprejo. Besedilo "paketa Grow" (posodobljeno z renameom). Vključen v [`app/page.tsx`](app/page.tsx). `tsc` ✅, preverjeno v preview (overlay se pojavi neprijavljenemu).

### 2026-06-30 — seja 59 (Polar LIVE + plan ključi start/grow/scale + info@ email)
- **Polar dokončan:** 4 produkti (Start/Grow, mes+let) s 14-dnevnim trialom, API token + webhook (`https://loyavi.app/api/webhooks/polar`). Preverjeno prek Polar API: token dela, vsak produkt ima 14d trial, checkout se ustvari (HTTP 201). Env na Vercelu: `POLAR_API_TOKEN`, `POLAR_WEBHOOK_SECRET`, 4× `POLAR_PRODUCT_*`.
- **Plan ključi preimenovani** `espresso/doppio/palaca` → **`start/grow/scale`** povsod (11 datotek + DB migracija [`0023_rename_plan_keys.sql`](supabase/0023_rename_plan_keys.sql); `plan` je text brez constrainta). Env vars zdaj `POLAR_PRODUCT_START_*` / `GROW_*`. Uporabniške oznake Start/Grow/Scale nespremenjene. `tsc` ✅.
- **Email from:** `pozdrav@loyavi.app` → **`info@loyavi.app`** (RESEND_FROM).
- **Billing model potrjen (opcija A):** 14-dnevni Polar trial (kartica vnaprej) ostane; dostop "active" šele ob `subscription.active` (pravo plačilo). Webhook = vir resnice, ne token.

### 2026-06-30 — seja 58 (slike nagrad + točkovne nagrade v welcome mailu + Resend LIVE)
- **Resend LIVE:** domena `loyavi.app` (kupljena prek Vercela) verificirana v Resendu; testni mail prišel v **inbox** (ne spam). Env na Vercelu: `RESEND_API_KEY`, `RESEND_FROM=Loyavi <pozdrav@loyavi.app>`, `RESEND_REPLY_TO` (Gmail), `CRON_SECRET`. Reply-To podpora v [`lib/email.ts`](lib/email.ts) (`RESEND_REPLY_TO`).
- **Slike nagrad:** lastnik lahko naloži sliko na nagrado namesto ikone. `rewards.image_url` (že v shemi; migracija [`0022_reward_images.sql`](supabase/0022_reward_images.sql) zagotovi na živi bazi). Akciji `uploadRewardImage`/`removeRewardImage` ([`app/actions.ts`](app/actions.ts), bucket "logos", varnost: nagrada mora pripadati lokalu). Dashboard urejevalnik: thumbnail + upload (PNG/JPG/WEBP ≤2 MB) na žig- in točkovnih nagradah. Gostova kartica: če `image_url` → slika, sicer ikona.
- **Welcome mail kaže točkovne nagrade lokala:** `emailWelcome` ([`lib/emailTemplate.ts`](lib/emailTemplate.ts)) dobi `pointRewards` (ime + točke + slika) → sekcija "UNOVČI S TOČKAMI". `notifyWelcome` ([`lib/notify.ts`](lib/notify.ts)) potegne kind=points (top 5) iz baze. `tsc` ✅, preverjeno na dev (sekcija + Cappuccino/torte/120 renderira).
- **Maili so PER-LOKAL** (ne hardcodano): vse šablone vlečejo `v.name` + `v.brand_color` + `v.public_code` + nagrade lokala. Preverjeno z dvema testoma (Kavarna Lipa terakota vs Čajnica Zen zelena).
- **Brand polish:** favicon = kavna skodelica ([`public/icon.svg`](public/icon.svg), star `favicon.ico` zbrisan), header/brand logo = skodelica namesto "L" (landing/prijava/onboarding/demo). Title + manifest → Loyavi.
- **DOMENA LIVE:** `loyavi.app` (kupljena prek Vercela) **povezana na app**. ⚠️ Na Vercelu posodobi `NEXT_PUBLIC_SITE_URL=https://loyavi.app` (da maili + Polar success linki kažejo na pravo domeno).
- **HANDOFF (drug PC):** vsa koda pushana na `main`. Skrivnosti (`RESEND_API_KEY`, `CRON_SECRET`) so na **Vercelu** in v tukajšnjem `.env.local` (gitignored → se NE prenese prek git). Za lokalni dev na drugem PC-ju jih dodaj v tamkajšnji `.env.local`.
- **NASLEDNJI KORAKI:** (1) **Polar** setup ([`docs/POLAR.md`](docs/POLAR.md)) — edini neaktiven del za plačila; (2) `NEXT_PUBLIC_SITE_URL` → `https://loyavi.app` na Vercelu; (3) zarolaj Resend ključ (bil enkrat v chatu).

### 2026-06-30 — seja 57 (REBRAND Tally → Loyavi + go-live priprava)
- **Ime znamke: Tally → Loyavi.** Domena **loyavi.app** (loyavi.com je squatter za $3.499, ni konkurent — ime čisto). Rebrand v ~20 mestih: [`lib/brand.ts`](lib/brand.ts) (`BRAND`, `BRAND_EMAIL=info@loyavi.app`), email šablone, notify, superadmin wordmark, gostov mail footer, demo dashboard (`tally.app`→`loyavi.app`), docs, `.env.example`. Interni `tallyFloaty`/`tally-wheel-height` v `public/widget.js` ostali (postMessage protokol, neviden). Preverjeno: `/api/email-preview` renderira **Loyavi=✓, Tally=0** za owner_welcome/welcome/admin_purchase/campaign. `tsc` ✅.
- **Pilot trial 14 → 30 dni** za nove lokale ([`app/actions.ts`](app/actions.ts), free launch).
- **Polar sandbox podpora:** `POLAR_API_BASE` env (privzeto prod, za test `https://sandbox-api.polar.sh`) v [`lib/polar.ts`](lib/polar.ts) + docs.
- **Email-preview route** ([`app/api/email-preview/route.ts`](app/api/email-preview/route.ts)): render katerekoli od 16 šablon v brskalniku brez Resend/pošiljanja (`?type=&venue=&color=&name=`) — za screenshote v promo video.
- **Go-live vodiča:** [`docs/RESEND.md`](docs/RESEND.md) (domena + DNS SPF/DKIM/DMARC + env) in [`docs/POLAR.md`](docs/POLAR.md) (4 produkti + 14d trial + webhook). **Naslednji korak:** kupi loyavi.app → Resend domena → nato Polar.

### 2026-06-25 — seja 56 (FIX: analitika napačna pri prometnih lokalih — 1000-row cap)
- **Bug:** dashboard je KPI-je/grafe računal iz nalozenih scans (`limit(200)`, + PostgREST caplja na **1000**) → "Skeniranja", "Povp. obiski/stranko" (200/501 = **0,4** wtf), 14-dnevni graf (le zadnjih ~5 dni) so bili napačni za lokale z veliko prometa.
- **Fix:** strežniška agregacija — migracija [`0021_analytics_rpc.sql`](supabase/0021_analytics_rpc.sql) (`venue_daily_scans` + `venue_hourly_scans`); `dashboard/page.tsx` doda exact `scanCount` + `customerCount` + RPC dnevne/urne podatke; `Dashboard` `stats`/`ana` + KPI-ji (Skeniranja, Stranke, povp. obiski, dnevni/urni grafi) berejo iz štetja/agregacije, ne iz cappanih vrstic.
- Demo PrTinu: 501 strank, **1855 skenov čez 14 dni → povp. 3,7**; ocene **4,23★ / 78 % 4★+**; setup dokončan → "Za dokončat" checklist + opozorila izginejo. `next build` ✅.

### 2026-06-24 — seja 55b (demo lokal preimenovan)
- Demo ime lokala **Mora → Kavarna Lipa** (bolj prijazno/univerzalno) na landingu (mockup kartica, review popup, kampanja, „Kavarna Lipa · Ljubljana"), v demo dashboardu in onboarding placeholderju. Avatar „M"→„L", „pri Mora"→„pri Lipi". FAQ beseda „mora" (=must) ostala.

### 2026-06-24 — seja 55 (email SPROŽILCI + CRON pripeti)
- Nov [`lib/notify.ts`](lib/notify.ts) = best-effort senderji (no-op brez RESEND, nikoli ne vržejo v glavni tok), vsi prek `after()` (po odgovoru).
- **Event sprožilci:** registracija gosta → welcome (`/api/register`); sken → točke (+ kupon ob polni kartici) (`/api/scan`); ocena → hvala (`/api/review`); nov lokal → dobrodošlica lastniku (`createVenue`); Polar `subscription.active` → potrditev nakupa lastniku (webhook).
- **Cron** [`/api/cron/daily`](app/api/cron/daily/route.ts) ([`vercel.json`](vercel.json), 08:00 UTC): pogrešamo te (po N dneh iz avtomatizacij), obletnica 1 leto, rojstni dan lokala (datum), opomnik za potek naročnine/triala (~3 dni prej). Dedup prek `email_log` (migracija 0020). Gated na RESEND + `CRON_SECRET`.
- Rojstni dan GOSTA preskočen (ne zbiramo datuma rojstva — rabi polje ob registraciji).
- Preverjeno: `next build` ✅; cron endpoint vrne "email not configured" (no-op brez ključa). Maili zaživijo ob `RESEND_API_KEY` + `CRON_SECRET` na Vercelu.

### 2026-06-24 — seja 54 (EMAIL predloge implementirane — 16 šablon iz dizajna)
- Claude Design "Email Šablone" prenešen v [`lib/emailTemplate.ts`](lib/emailTemplate.ts): **email-safe HTML** (inline stili, tabele), gostov ovoj (barvna glava z lokalovim brandingom) + admin ovoj (Tally), gradniki (žigi, kupon-blok+koda, stat box, koraki, feature list, notice).
- **16 predlog**: gost-transakcijski (points / coupon_earned / coupon_redeem / welcome), gost-avtomatizacije (we_miss_you / anniversary / birthday_guest / birthday_venue), kampanje (emailCampaign / review_thanks), admin SaaS (purchase / expiring / renewal / owner_welcome / owner_update / owner_message).
- **Povezano ZDAJ**: `sendGuestCampaign` → `emailCampaign` (brand + CTA na gostovo stran), `sendOwnerCampaign` → `emailOwnerMessage` (Tally). Ostale pripravljene; wiring na sprožilce (scan/register/webhook + cron za avtomatizacije/opomnike) = naslednji korak, rabi RESEND live.
- Preverjeno v živo: vseh 16 izrisanih v iframe predogledu (žigi 10/3 v brand barvi, kupon-blok+koda, pravi gost/admin headerji), `next build` ✅. (zip: "Loyalty Card Design-handoff (3)")

### 2026-06-24 — seja 53 (CEL monetizacijski flow: backlog 1→7)
- **1 Per-lastnik billing + limit lokalov**: `bestOwnerPlan`; `createVenue` blokira čez `planMaxVenues`; gating + billing v dashboardu uporabljata LASTNIKOV paket; naročnina živi na primarnem lokalu.
- **2 14-dnevni trial + POLNI paywall**: `venues.trial_ends_at` (0017, backfill +60d za pilote); [`lib/access.ts`](lib/access.ts) `ownerAccess`; dashboard **paywall zaslon** ob izteku (plan picker → checkout) + **trial countdown banner**; nov lokal = 14d trial.
- **3 Superadmin trial**: "Na trialu" KPI + "**Podaljšaj trial X dni**" v venue modalu (`adminExtendTrial`).
- **4 Plan-change s proracijo**: če naročnina obstaja → `PATCH` Polar subscription (prorate), brez nove/dvojnega trganja.
- **5 E-pošta (Resend)**: [`lib/email.ts`](lib/email.ts) + [`lib/emailTemplate.ts`](lib/emailTemplate.ts) (branded); superadmin **"Sporočila"** tab (→ lastnikom po segmentu, `sendOwnerCampaign`); marketing "Pošlji" zdaj **dejansko pošlje** gostom (`sendGuestCampaign`); **Scale BYO Resend** key (0018 + `saveEmailSettings` + nastavitve kartica). Graceful brez ključa.
- **6 Logo upload**: Storage bucket `logos` (0019, public); `uploadLogo`/`removeLogo`; nastavitve kartica + gostova stran prikaže logo.
- **7 Per-lokal dnevnik**: `adminVenueLog` (skeni/unovčenja/ročno/ocene) v superadmin venue modalu.
- `next build` ✅ vse rute. Webhook trialing/active/revoked preverjen v živo. PrTinu počiščen (free + 60d grace).
- **Rabi tvoje (sicer prijazno "ni nastavljeno"):** Polar ključi+produkti ([`docs/POLAR.md`](docs/POLAR.md)), Resend ključ + verificirana domena (SPF/DKIM/DMARC). Paywall NE zaklene obstoječih (grace +60d).

### 2026-06-24 — seja 52b (landing cenik polish)
- Cenik privzeto na **Letno**; značka "2 meseca gratis" **pod** switchem in **samo pri letnem**.
- Letna cena = **na mesec velika** (npr. 41,66 €/mes) + majhno zraven prečrtana mesečna + letni total ("49,99/mes · 499,90 na leto") — ne polna letna cena. Mesečno doda namig "X na leto, če plačaš letno".

### 2026-06-24 — seja 52 (paketi Start/Grow/Scale + DEJANSKI gating)
- **Imena**: Espresso→**Start**, Doppio→**Grow**, Palača→**Scale** (samo labeli v `PLANS`; DB/Polar ključi ostajajo `espresso/doppio/palaca` → brez migracije).
- **`PLAN_FEATURES` + `PLAN_MAX_VENUES`** v [`lib/plans.ts`](lib/plans.ts) = en vir resnice. Start = žigi/točke/kuponi/ocene/kolo/e-pošta-na-prednastavljene-segmente/osnovna analitika/1 lokal. Grow doda: do 5 lokalov, segmenti po meri, avtomatizacije, napredna analitika + časovni filtri, embed. `free` = pilot/grandfather (vse odprto).
- **Dejanski gating v dashboardu** (kaj plačaš to dobiš): časovni filtri (Start→fiksno 30 dni), segment "Po meri" (Start→samo prednastavljeni), Avtomatizacije sub-tab (Grow), +Nov lokal (limit po paketu) — vsi z "Nadgradi na Grow" pozivom (`lockCard`). `planFeature`/`planMaxVenues` helperja.
- **Landing cenik**: nova imena + pravi split; SMS/WhatsApp/CSV = **"kmalu"** (ne kljukica — obljubljamo samo kar teče); Kolo v Start, Embed v Grow.
- Preverjeno v živo: cenik (Start/Grow/Scale, 3× kmalu, toggle). `tsc` čist.
- **Še odprto (stage):** per-venue vs per-owner billing model (vpliva na "do 5 lokalov" + hard limit v createVenue); plan-change z proracijo (Polar); super-admin e-pošta lastnikom + custom branded maili + deliverability (Resend + domena SPF/DKIM/DMARC); logo upload (Storage); 14-dnevni trial + paywall enforcement.

### 2026-06-24 — seja 51 (letni model ×10 + landing toggle + seznam funkcij)
- **Letni model**: bilo −20 %, zdaj **letno = mesečna × 10 (2 meseca gratis)** — `YEARLY_MONTHS=10` v [`lib/plans.ts`](lib/plans.ts). Posodobljeno v billingu (dashboard), superadminu (Naročnine), wording "2 meseca gratis".
- **Landing cenik**: nov client island [`app/components/Pricing.tsx`](app/components/Pricing.tsx) z **Mesečno/Letno toggle** (letno = ×10, "/leto" + /mes ekvivalent). Lokalni `PLANS` v `page.tsx` odstranjen.
- **[`docs/FEATURES.md`](docs/FEATURES.md)**: popoln seznam vseh funkcij + predlagana razdelitev po paketih — čaka odločitev za gating.
- Ugotovljeno: **logo upload NE obstaja** (logo_url vedno null, gostova stran kaže začetnico) → treba zgraditi (Supabase Storage), ni "za testirat".
- Preverjeno v živo: landing toggle (Espresso 49,99/mes → 499,90/leto · 41,66/mes). `tsc` čist.
- **Naslednje (čaka tvoj input — razdelitev paketov + Polar live):** gating + `PLAN_FEATURES`/`PLAN_LIMITS`; 14-dnevni trial (Polar) + odštevanje; polni paywall (var. 3) + superadmin trial-statistika & podaljšanje; plan-change brez dvojnega trganja; per-lokal logi; logo upload; B2B davek (Polar MoR).

### 2026-06-24 — seja 50 (BILLING prek Polar.sh — prave naročnine)
- Owner dashboard **Naročnina** tab = pravi billing: trenutni paket + status + cena, "**Naslednje plačilo: DD.MM.YYYY**" (ali "preklicano — aktivno do …"), mesečno/letno toggle (−20 %), izbira paketa → Polar checkout, "Upravljaj naročnino / Prekliči" → Polar kupčev portal. Sidebar kartica kaže pravi paket.
- Polar integracija (vzorec iz **AskHerOut**, prirejen za PONAVLJAJOČE naročnine): [`lib/polar.ts`](lib/polar.ts) (checkout, portal, svix-podpis webhooka, paket↔produkt map), `app/api/billing/checkout`, `app/api/billing/portal`, `app/api/webhooks/polar` (`subscription.*` → `venues`).
- DB: [`0016_polar_billing.sql`](supabase/0016_polar_billing.sql) — venues + `polar_customer_id, polar_subscription_id, current_period_end, cancel_at_period_end`.
- Opuščen Stripe → **Polar** (Merchant of Record: davek/računi/preklic urejeni).
- **Setup (ti)**: [`docs/POLAR.md`](docs/POLAR.md) — 4 naročninski produkti + API token + webhook + env. Koda vezana na env, dela takoj ko dodaš ključe.
- Preverjeno v živo: API rute se naložijo (webhook GET 200, checkout/portal 401 brez prijave), dashboard se prevede (redirect, ne 500). Webhook end-to-end: `subscription.active` → PrTinu espresso/active/next-charge 24.07/polar-id; `subscription.revoked` → nazaj na free (ujemanje prek `polar_subscription_id`, brez metadata). `tsc` čist. PrTinu počiščen na free.

### 2026-06-24 — seja 49 (fix: RatingChart na landingu razvlečen)
- `RatingChart` (4,8★ ocena na Googlu, hero) je imel `preserveAspectRatio="none"` → na desktopu razvlečena linija + pikice kot elipse. Fix: uniformno skaliranje (`width:100% height:auto` + viewBox 520×118), gladka Catmull-Rom krivulja, gradientno polnilo, `non-scaling-stroke`. Preverjeno v živo (razmerje 4,41, pikice okrogle 5,2×5,2).

### 2026-06-24 — seja 48 (Super Admin: NAROČNINE — statistika prihodka/plačil)
- Nova **Naročnine** sekcija v `/superadmin`: MRR (mesečni ponavljajoči prihodek), ARR, plačujoči vs brezplačni, povpr./lokal, mesečno/letno split, vezava, poskusni; prihodek po paketih (graf), razlaga letnih paketov, tabela vseh lokalov z paketom/ciklom/ceno/statusom/vezavo (klik → urejevalnik).
- Pravi paketi iz cenika: **Espresso 49,99 €/mes, Doppio 79,99 €/mes, Palača po dogovoru** (+ Brezplačni). Letni = `YEARLY_DISCOUNT` (default **−20 %**, ena konstanta v [`lib/plans.ts`](lib/plans.ts)).
- DB: migracija [`0015_subscriptions.sql`](supabase/0015_subscriptions.sql) — venues + `plan, billing_cycle, subscription_status, commitment_months, subscribed_at, custom_price_eur` (+ pgrst reload).
- Urejevalnik lokala dobi naročninska polja (paket, obračun, status, vezava, cena po meri za Palačo) + živ izračun prispevka k MRR; `adminUpdateVenue` jih shrani + ob prehodu na plačljiv paket zabeleži `subscribed_at`.
- **Pravi Stripe še NI** — pakete dodeljuješ ročno; prihodek je izračunan iz aktivnih naročnin (jasno označeno v UI). Naslednji korak za pravo plačevanje = Stripe.
- **Filtri v Naročninah** (dodano isti dan): iskanje (lokal/lastnik/koda), filter po paketu / ciklu / statusu, toggle "Samo plačujoči" + "Z vezavo", sortiranje (cena ↓↑ / ime / najnovejša naročnina / vezava) + živ podseštevek "**N lokalov · MRR prikazanih: X €**" + prazno stanje. Preverjeno v živo (paying-only → 1/4, MRR 79,99 €).
- **Filtri tudi v Lokali & Lastniki** (isti vzorec): Lokali = iskanje + paket + jezik + sort (najnovejši/najstarejši/največ strank/največ skenov 30d/ocena/ime) + toggla "Aktivni (sken v 30d)" / "Brez skenov" + števec "N od total". Lastniki = iskanje (email/lokal) + "Samo z lokalom"/"Brez lokala" + sort (največ lokalov/najnovejši/zadnja prijava/email). `tsc` čist; live klik-test preskočen (preview seja odjavljena — gesla ne vpisujem).
- Preverjeno v živo: round-trip (PrTinu → Espresso letno → MRR 39,99 € / ARR 479,88 € → nazaj na free). `tsc` čist.

### 2026-06-24 — seja 47 (SUPER ADMIN panel — platformni nadzor nad vsemi lokali)
- Nov **`/superadmin`** (gated): vidi ga samo email iz [`lib/superadmin.ts`](lib/superadmin.ts) (default `tin.suklje93@gmail.com`; dodatni prek env `SUPERADMIN_EMAILS="a@x,b@x"` brez deploya). Drugi → 404 (`notFound`).
- **Pregled**: platformni KPI (lokali, aktivni lastniki, stranke +ta teden, skeni skupaj/30d, unovčenja, povpr. ocena), 30-dnevni graf skenov (y-os + hover), Najboljši + Najnovejši lokali (klik → modal).
- **Lokali**: iskalnik (ime / email lastnika / koda) + tabela; klik → drsni modal z mini-statistiko + urejanjem VSEH nastavitev kateregakoli lokala (ime, barva, točke, žig-cilj, okno, cooldown, jezik, Google URL, davčna) prek `adminUpdateVenue` (gated). Linka na gostovo stran + kolo.
- **Lastniki**: vsi auth uporabniki — email, # lokalov + imena, ustvarjen, zadnja prijava.
- Vstop: v lastnikovem dashboardu se superadminu pokaže "⚡ Super Admin" link (`isAdmin` prop iz `dashboard/page.tsx`).
- **Brez vlog/RBAC** v tej rundi (po dogovoru "pusti to") — naslednji korak.
- Datoteke: `lib/superadmin.ts`, `app/superadmin/{page,Superadmin,actions}.tsx`, +link v `dashboard/page.tsx` & `Dashboard.tsx`, `slideInRight` keyframe.
- Preverjeno v živo: panel se izriše s pravimi podatki (4 lokali, 2 lastnika, 11 strank, 10 skenov, 3.3★); urejanje lokala se ZAPIŠE v bazo (round-trip potrjen). `tsc --noEmit` čist.
- Opomba: PrTinu ima še test nastavitve (okno 876000h, davčna 97384933) — pred pravim zagonom nazaj na ~24h + pravo davčno.

### 2026-06-23 — seja 46 (gostov flow LOKALIZIRAN — jezik dejansko menja vmesnik)
- **Problem**: jezik v Nastavitvah se je shranil (`venues.language`), a gostov vmesnik je ostal v SI — "jezik select dela ampak ne dejansko nč spremeni".
- **Rešitev**: nov prevodni sloj `lib/guestI18n.ts` — `gt(lang)` vrne objekt vseh gostovih stringov. Jeziki: **SL, EN, HR, DE**; SR/BS → HR (medsebojno razumljivo), neznano → SL.
- **Povezano skozi**: `GuestApp.tsx` (domača, success, review-popup, error, kuponi, ActivateSheet, timer), `SpinFlow.tsx` (kolo + registracija + kupon), `Scanner.tsx` (naslov + navodilo), `spin/page.tsx` (doda `language` v poizvedbo + `lang` prop). `venue.language` se prenese kot `lang` prop v vsako komponento.
- **Preverjeno v živo** (PrTinu začasno na en/hr): SpinFlow + GuestApp se v celoti izrišeta v EN in HR; po testu nazaj na `sl`. `tsc --noEmit` čist.
- **Ostane v lastnikovem jeziku** (namerno — to so njegovi podatki, ne UI): imena nagrad ("brezplačna kava"), default segmenti kolesa, server error-sporočila skena (dup/tuj/star), validacijski texti registracije, "(test)" ročni vnos v skenerju.

### 2026-06-23 — seja 45 (TZ fix, anti-fraud spoznanje, review popup)
- **TZ bug (kritičen)**: datum računa je SLO lokalni čas (CET/CEST), parser ga je bral kot UTC → svež račun videti ~2h v prihodnosti → `api/scan` zavrnil »Neveljaven datum«. Star račun je ušel. Fix: interpretiraj kot Europe/Ljubljana (Intl longOffset) + range-validacija polj. Brez tega bi tudi pravi sveži računi padli.
- **Anti-fraud spoznanje (POMEMBNO za pitch)**: app NE preverja pristnosti pri FURS — le strukturo + davčno + svežino + dedup(ZOI). Empirično dokazano: izmišljen QR s pravo davčno + svežim datumom GRE SKOZI (`ok, +50, žig`). ZOI-ja iz QR ni mogoče preveriti (QR nima zneska/št. računa). Prava rešitev = FURS verifikacija ali POS integracija. Za pilot: davčna+svežina+dedup+osebje potrdi unovčenje.
- **Ročni vnos**: dodan (debug) → na zahtevo spet odstranjen (real računi delajo, manual = fraud surface). Testira se na pravih računih.
- **Google-review = POPUP**: prej inline na success zaslonu → zdaj modal, ki se odpre ~750ms po VSAKEM skenu (po animaciji žiga/kupona). 4–5★→Google / 1–3★→zasebno, preskočljiv. Reset ocene per-sken prek effecta na `view`.
- Opomba: PrTinu davčna=97384933, okno začasno 876000h (za test starih); v produkciji nazaj na ~24h.

### 2026-06-23 — seja 44 (KRITIČNO: award_scan bug — skeniranje ni nikoli delalo)
- **Root cause**: `award_scan` (migr. 0007) je vrgel `column reference "stamps" is ambiguous` — OUT stolpec `stamps` (iz `returns table(...stamps...)`) se je zaletel s `customers.stamps` v `update ... set stamps = stamps + 1`. Posledica: vsak realen sken → 500 »Prišlo je do napake«. Latentno od seje 39 (prej zadeli parse-error ali testirali samo aktivacijo/unovčenje, ne dejanskega skena).
- **Fix** (migr. 0011): alias `customers c` + kvalificirani `c.points` / `c.stamps`. Preverjeno **end-to-end v živo**: register→scan = `+50 točk, žig 1/10, nextReward rogljiček (200)`; ponovni isti račun = »že unovčen« (dedup ok).
- Pojasnilo testne številke: uporabnik je QR-je **random generiral** (nima realnih računov firme) → ZOI del je nestandarden; dedup popravek (seja 43) to že prenese. Davčna PrTinu = 97384933, okno 24h.

### 2026-06-22 — seja 43 (bugfix: skeniranje pravih računov — variabilna dolžina ZOI)
- **Bug**: `parseFiscalQR` je zahteval točno `^\d{60}$`. ZOI (MD5→decimalno) ima lahko vodilne ničle → nekateri POS-i paddajo na 39 mest (skupaj 60), drugi NE (38 → skupaj 59). Realni račun z 59 mesti je vrgel »pričakovano 60 števk«.
- **Fix**: parsiramo **od zadaj** (fiksni rep davčna(8)+datum(12)+kontrola(1)=21, ZOI je preostanek), tolerantna dolžina 40–60, najdaljši digit-run (prenese URL-ovit QR / predpono skenerja), datum kot varovalka. Dedup ostane konsistenten: `BigInt(zoiDec)` normalizira vodilne ničle → 59 in 60-mestni isti račun dasta isti `zoiHex` (preverjeno).
- Opomba za test: za žig/točke mora biti račun iste **davčne** kot ob aktivaciji + svež (znotraj časovnega okna). Aktivacijski račun NI porabljen (lahko ga skeniraš za prvi žig).

### 2026-06-22 — seja 42 (anti-zloraba welcome nagrade + gostov password)
- **Welcome kupon NE več zastonj za vsak random mail**: zadetek kolesa je zdaj **NA ČAKANJU** (`pending:true`) in se **aktivira šele ob 1. skeniranju pravega računa** lokala (ZOI unique + davčna + okno). To ubije zlorabo (brez resničnega računa = brez kave). Pokazano na: spin coupon zaslon (»Kupon te čaka… aktivira se ob prvem skeniranju«) + gostova domača stran (kupon z oznako »ČAKA«). GuestApp ob uspešnem skenu flipne vse pending kupone → aktivne.
- **Gostov račun = email + GESLO (brez potrditvene kode)**: nov `customers.pass_hash` + RPC `guest_auth` (pgcrypto bcrypt; register ALI login v enem klicu). `/api/register` sprejme `password` → guest_auth. **Prepreči prevzem računa z znanim mailom** (za obstoječ email rabiš pravo geslo). SpinFlow register ima zdaj email+geslo polji + napake. Google pot ostane brez gesla (OAuth-trusted). Migracija 0010.
- **Preverjeno v živo**: guest_auth (nov ok / napačno geslo zavrnjeno / pravo geslo login), cel spin→register(email+geslo)→pending kupon→home »ČAKA« tok, testni gostje počiščeni.
- Odločitev (lastnik): welcome se veže na 1. skeniranje računa (ne email-verifikacija); registracija email+geslo brez kode.
- Build čist, migracija 0010 v živo (201).

### 2026-06-22 — seja 41 (feedback 3: Kolo sreče konfiguracija, zgodovina kdo/kdaj, jezik, ročni dnevnik)
- **Kolo sreče — nov dashboard zavihek + konfiguracija**: `venues.wheel_config` (jsonb), `saveWheel` action. Lastnik nastavi: vklop/izklop, način (**fixed** = vedno isti zadetek / **weighted** = naključno po utežeh %), segmente (napis + utež), zmagovalca (fixed), z živim mini-predogledom (`WheelMini`). **SpinFlow prebere config**: N segmentov, pickWinner (fixed/weighted), pristane na pravem segmentu, WON/kupon kažejo dejansko osvojeno nagrado (ne več fiksne »kave«). Če disabled → preskoči kolo, gre naravnost v registracijo. Wired v GuestApp + /embed + /p/[code]/spin. **Preverjeno v živo**: /p/prtinu/spin prikaže custom 4 segmente iz baze.
- **Zgodovina kdo/kdaj/kaj**: skeni + redemptions zdaj kažejo **email** (prej »—« ker je telefon null). Ročno dodane točke (admin) se beležijo v novo tabelo `point_grants` in se kažejo v **Podarjene** z oznako »ročno«. (Migracija 0009.)
- **Jezik gostove strani**: `venues.language` + selektor v Nastavitvah (SLO/EN/HR/SR/BS/DE). Zaenkrat shrani nastavitev; prevodi celega gostovega flowa pridejo kasneje.
- **Pregled obogaten**: hitre akcije (skok na test/kolo/kampanjo/QR/ocene) + »Za dokončat« setup-checklist (skeniranje, nagrade, Google link, kolo).
- **Registracija (odgovor na vprašanje)**: priporočilo = NE dodajati gesla+2×+email-koda za loyalty goste (preveč friction, ubije signupe). Ostaja email-only; če bo treba verificirati email → passwordless magic-link, ne gesla. Forgot-password brez gesel ni potreben. (Ni grajeno — čaka potrditev.)
- Build čist, migracija 0009 v živo (201).

### 2026-06-22 — seja 40 (feedback po testu: onboarding + dashboard razširitve, Google-ocene statistika)
- **Test login**: ustvarjen potrjen owner (`tin.suklje93@gmail.com` / `123456`) prek admin API (registracija prek UI je čakala na email-potrditev).
- **Onboarding**: korak 1 = barvni picker (`<input type=color>` + hex polje) poleg presetov; korak 2 = točke na obisk lahko **0** (samo žigi); korak 3 = **pravo urejanje nagrad** (žig-nagrada + točkovne nagrade z imeni/točkami, add/remove) → `createVenue` bere `point_rewards` JSON + točke 0.
- **Dashboard – Nastavitve**: nagrade **ločene** na "za žige" / "za točke" (`saveReward` dobi `kind`); barvni picker + hex + swatchi (ne le # koda); polji **Žigov za kartonček** (`stamp_goal`) in **Google povezava** (`google_review_url`).
- **Nov zavihek Ocene**: Google-review statistika (skupaj, povprečje★, % poslano na Google, ≤3★ zasebni feedback s komentarji, razporeditev). Migracija **0008_reviews** + `POST /api/review` + GuestApp beleži oddajo ocene (4–5★→Google `to_google`, ≤3★ komentar).
- **Analitika**: časovni filter (7/30/90/leto), več KPI (skeniranja/nove stranke/unovčene/povp. obiski/segmenti), graf po dnevih, heatmap ur dneva, top unovčene nagrade.
- **Stranke**: iskalnik + klik na vrstico → modal s statistiko (točke/žigi/obiski + zadnji skeni + ročno dodaj točke).
- **Marketing**: e-pošta fokus (brez SMS-stroška), predloge kampanj (Pogrešamo te/Nagrada/Rojstni dan/Vikend), segment + "Vsi gostje". SMS/WhatsApp odloženo (zavestno).
- **Sistem**: "Testiraj račun" (nov `testReceipt` action — veljaven za lokal + unikaten, BREZ ur/datuma, ne dodeli točk) + **ročni vnos davčne** (alt. aktivacija) + predogled gostove strani.
- **Naročnina**: nov zavihek (paketi Espresso/Doppio/Palača + placeholder upravljanje) + upgrade CTA v sidebar nad odjavo. Plačila (Stripe) odložena.
- Odloženo (rabi providerja): dejansko pošiljanje e-pošte/SMS/WhatsApp, Stripe, urejanje pravil segmentov + ročni izbor prejemnikov, QR po meri, per-screen WYSIWYG editor gostovih zaslonov.
- Build čist, migracija 0008 aplicirana v živo (201).
- **Feedback round 2 (gostova stran)**: (a) odstranjen odvečni zeleni »X te čaka · aktiviraj pri osebju« banner — unovčljive nagrade so zdaj jasno označene **v meniju** (zelen okvir + gumb »Unovči«). (b) **Lastnikova barva tematizira CEL gostov site** (GuestApp): nov `brand`+tinti (`mix`/`hexA`), speljano skozi welcome gradient, žige (StampGrid `accent`), kartico, kupone, progress, časovnik, ActivateSheet. Preverjeno v živo na PrTinu (vijolična #8E5BA6 → gradient + žigi vijolični, ne več forsiran jantar). SpinFlow je barvo že imel.

### 2026-06-20 — seja 39 (avtonomni sprint #2: hibridni model + multi-venue + real analitika + kampanje)
- **Hibridni model nagrad**: kava = ŽIGI (kartonček), rogljiček 250t + torta 350t = TOČKE. Migracija 0007
  (customers.stamps, venues.stamp_goal, rewards.kind) + award_scan v2 (žige+točke ločeno, žige resetira pri goalu).
  Wired: api/scan, api/customer, createVenue (default 3 nagrade), GuestApp (kartonček + točkovne nagrade z unovčenjem).
  Demo venue posodobljen v bazi (25 t/obisk, stamp_goal 10).
- **Več lokalov na lastnika**: odstranjen single-venue guard; `/dashboard?v=<id>` switcher v sidebar + `/partner?new=1` za nov lokal.
- **Pravi Dashboard razširjen**: Analitika (prave KPI: unovčene/podarjene/segmenti + 14-dnevni graf) +
  Marketing (composer kampanje: sporočilo + segment + prejemniki + ocena stroška SMS; segmenti iz pravih obiskov).
- **Točke/unovčenje preverjeno**: `activate_reward` atomarno (FOR UPDATE) odšteje točke — odporno na več-account.
- **Google ocena**: že po vsakem skenu (success zaslon, 4–5★→Google / 1–3★ zasebno).
- ODLOŽENO (rabi providerja): dejansko pošiljanje SMS/email kampanj; logo upload; Google OAuth.

### 2026-06-20 — seja 38b (avtonomni Tally sprint — DOKONČANO: pravi dashboard + widget + ActivateSheet)
- **ActivateSheet** (unovčenje bottom-sheet) → Tally. Guest del 100% Tally.
- **Pravi `Dashboard.tsx`** (prijavljen lokal) → Tally sidebar (Pregled/Zgodovina/Stranke/Sistem/Nastavitve) s PRAVIMI
  podatki + vse akcije ohranjene (nastavitve, urejevalnik nagrad, ročne točke, aktivacija skena, QR).
- **`public/widget.js`** → Tally launcher (»Osvoji nagrado« + zlat krog z ikono kolesa, floaty) + lepši popup okvir;
  iframe še naprej kaže `/embed` (SpinFlow Tally).
- **STANJE: cel app je Tally** — landing v2, kolo+registracija, skener, gostov dom+rezultati+sheet, prijava+onboarding wizard,
  demo+pravi dashboard, widget. Ime = Tally.
- Ostane (napredne fore, ne nujne za test): detajlni urejevalniki gostovih besedil/kolesa (»Nastavitve - urejevalniki«),
  pravi logo upload, pošiljanje SMS/email kampanj (backend), Google OAuth nastavitev.

### 2026-06-20 — seja 38 (avtonomni Tally sprint: gost + onboarding + dashboard + skener anti-fraud)
- Uporabnik: delaj avtonomno brez vprašanj, prenovi VSE v Tally (za večerni test + outreach lokalov).
- **Gostov dom** prenovljen v Tally (desktop split + telefon full-bleed) + rezultati skena (uspeh/Google-ocena/napaka/časovnik/unovčeno) + StampGrid coral.
- **Skener**: odstranjen ročni vnos QR-številke (anti-fraud — vpis/deljenje znane številke); samo kamera + demo simulacija.
- **Onboarding wizard** (`Onboarding.tsx`): 4 koraki (znamka/pravila/nagrade/objava) + živi predogled kartice; piše stamp_goal+points_per_visit+reward v createVenue.
- **DashboardDemo** (`/demo/dashboard`) prepisan v Tally: sidebar nav (Pregled/Analitika/Zgodovina/Stranke/Marketing/Sistem/Nastavitve) + KPI/grafi/donut/tabela strank/profil modal/kampanje/QR/embed. Responsive (mobilni horizontalni nav). Preverjeno: nav preklop + profil modal + brez napak.
- **ŠE**: pravi `Dashboard.tsx` (s pravimi podatki), Nastavitve-urejevalniki, vgradni widget, ActivateSheet.

### 2026-06-20 — seja 37 (NOV LANDING v2 — fokus na fičrih, Tally tema)
- Iz handoff zipa »Landing v2.dc.html« (uporabnik prenovil landing). **`app/page.tsx` prepisan** v nov dizajn:
  Tally tema (cream #FBF7F0, coral #C4623D, amber #E2A04A, Plus Jakarta), samostojen nav + footer.
- Sekcije: hero (asset + plavajoči čipi +1 žig/nova ocena/kupon poslan + kartica), trust pills, stats band (4),
  »En sken sproži tri stvari« (3 koraki), **OCENE** (temna — review engine: popup + ≤3/4-5 veji + rating graf),
  **MARKETING** (compose + telefon mock + 4 kartice), **DASHBOARD** (temna — KPI + obiski/ure + retention donut),
  **CENE** (Espresso **49,99€** / Doppio **79,99€** / Palača po dogovoru — nove cene!), FAQ (6), final CTA, footer.
- **Opustil**: trilingv. preklopnik + promo banner + widget na landingu (v2 dizajn jih nima; SLO-only).
  i18n (SiteHeader/Footer) ostane v rabi za /kontakt + pravne (te še stara topla tema — za prenovit).
- Build čist (18/18); preverjeno na / (vse sekcije, cene, brez console napak, mobilni brez overflow, nav se zloži).
- Cene se razlikujejo od lib/demo PRICING (29,99/69,99) — landing zdaj inline 49,99/79,99 po dizajnu.

### 2026-06-20 — seja 36 (osnova: NASTAVLJIV žig-cilj 4–12)
- Odločitev uporabnika: žig-cilj naj bo nastavljiv (4–12). **Brez nove migracije** — št. žigov se izpelje:
  `stampGoal = round(reward.points_required / points_per_visit)`, vsak obisk = 1 žig (vreden `points_per_visit`).
- **GuestApp**: `StampGrid` parametriziran (`count`, 5/6 stolpcev), izračun žigov + vsi prikazi (`x/stampGoal`,
  visitsLeft, pct, completion) uporabljajo `stampGoal` namesto fiksne 10. Demo scan posodobljen.
- **`createVenue`**: sprejme `stamp_goal` (4–12) + `points_per_visit` + `reward_name`; shrani points_per_visit,
  glavna nagrada `points_required = stampGoal × pointsPerVisit`. (Onboarding wizard bo pošiljal te vrednosti.)
- `/api/scan` že pravilen (cardGoal = nagrada.points_required → award_scan reset). Preverjeno: /p/demo še /10 (brez regresije).
- **NASLEDNJE**: onboarding wizard UI (4 koraki + živi predogled, Tally dizajn) → na publish kliče createVenue.
  (Gated za prijavo — test prek registracije.)

### 2026-06-20 — seja 35 (ime → TALLY + prenovljena prijava lastnika)
- **Preimenovanje: `BRAND` = "Tally"** (vsi novi dizajni ga uporabljajo; Žig je bil začasen).
  Posodobi se povsod prek `lib/brand.ts` (header, footer, pravno, kontakt, SpinFlow »powered by«).
- **`AuthForm.tsx` (prijava lastnika) prepisan** v novi Tally dizajn (iz »Lastnik - prijava + onboarding.dc.html«):
  split kartica — temni brand panel (radial gradient + amber »T« logo + »Zvestoba na fiskalni račun« + bullets)
  na desktopu, desno forma z zavihki **Prijava/Registracija**, Plus Jakarta. Registracija doda polje »Ime in priimek«.
  Google gumb (graceful »kmalu« če OAuth ni nastavljen). Ohranjena Supabase login/signup logika. Responsive.
- Preverjeno /partner: brand panel, zavihki, Jakarta, ime-polje ob registraciji, brez napak. Build čist (18/18).
- **ŠE ZA PRENOVIT** (imam dizajne v zipu): onboarding wizard (4 koraki + živi predogled, rabi backend za
  nastavljiv žig-cilj), Dashboard, Nastavitve-urejevalniki, dom gosta + desktop, vgradni widget, uspeh/napaka skena.

### 2026-06-20 — seja 34 (skener računa prenovljen v novi dizajn)
- Uporabnik: skeniranje računa je grdo. **`Scanner.tsx` prepisan** v novi dizajn (iz
  »Gost - klikabilen flow.dc.html«): temno ozadje `#1C160F`, Plus Jakarta, zlati vogalni okvirji
  250×250 (`#E2A04A`), scanline, »Poravnaj QR z dna računa…«.
- **Ročni vnos zložljiv** (prej vedno odprt grd box) → »Kamera ne dela? Vnesi kodo ročno«.
  Ob napaki kamere se odpre samodejno.
- **Demo prop**: v demo-mode skener pokaže panel »SIMULIRAJ REZULTAT« (Veljaven/Že skeniran/Tuj/Prestar);
  `handleScan` v GuestApp prepozna `DEMO_OK/DUP/FOREIGN/OLD` sentinele.
  (Opomba: `/p/demo` je lokalno/prod **pravi venue** iz baze → skener zažene kamero; demo-panel le v pravi demo-mode brez baze.)
- Build čist (18/18); v predogledu potrjeno: nova tema, zlati vogali, Jakarta, ročni fallback, brez napak.
- Še staro (za prenovit naslednje): uspeh/napaka po skenu + Google-ocena gate + dom gosta.

### 2026-06-20 — seja 33 (NOV DIZAJN gostovega flowa iz Claude Design: kolo + registracija)
- Vir: handoff zip (»Gost - nov (kolo + registracija).dc.html«). MCP connector ni bilo mogoče
  avtorizirati (API-key seja, `/design-login` ni v tem okolju) → uporabnik je prinesel zip, prebral z diska.
- **Nov vizualni sistem**: pisava **Plus Jakarta Sans** (`--font-jakarta` v layoutu), paleta
  `#E9E2D6`/`#2A241D`/zlata `#E2A04A`, beli card, gradient ozadje, popIn animacije.
- **`SpinFlow.tsx` prepisan** v ta dizajn: kolo → zadetek → registracija (**email**) → kupon.
  Ohranjena logika (register `/api/register`, Google OAuth + return, kupon v localStorage) + dodan `demo` prop.
- **Nove goste na `/p/[koda]` zdaj poganja SpinFlow** (GuestApp render veji za kolo+registracijo
  zamenjani z `<SpinFlow demo .../>`); odstranjena mrtva onboarding koda (Wheel, WHEEL_SLOTS,
  INTRO_CHIPS, spun/pendingPrize/grantPending/register/email, `?prize` carry). **Poenotenje koles (SPEC §9) ✓.**
- **OTP/koda IZPUŠČENA**: dizajn je imel »Pošlji potrditveno kodo« → 4-mestna koda. Izpustil (rabi
  email-pošiljanje + doda trenje; dogovor je email-zajem brez kode). Gumb preimenovan »Prevzemi nagrado«.
- »powered by« še vedno **Žig** (dizajn je rabil »Tally« — odprto: ali je novo ime Tally?).
- Potrjeno v predogledu /p/demo: cel flow kolo→zadetek→registracija→kupon, brez console napak. Build čist (18/18).

### 2026-06-20 — seja 32 (RED: SPEC.md = vir resnice + audit + čiščenje smeti)
- Uporabnik: projekt se zdi razpršen, ne ve kaj je v uporabi/kaj smeti. Odločitev: **NE restart**,
  ampak zakleni koncept + počisti. Dizajn dela svež v Claude designu; koncept ostane.
- **`SPEC.md`** (NOV) — edini vir resnice o konceptu (gostova pot, model, anti-fraud, cenik, FIX-list).
  Ključna odločitev: **model = lastnik izbere žigi / točke / OBOJE** (»oboje« je še TODO v kodi).
- **Pobrisana mrtva/opuščena koda** (preverjeno z grep uvozov):
  - `app/embed/[public_code]/EmbedWheel.tsx` — mrtev (embed uporablja `SpinFlow`).
  - `app/p/[public_code]/Scanner.tsx` — mrtev (povsod se uvaža `app/components/Scanner`).
  - **POS/eBlagajna opuščen**: `lib/pos/*`, `app/api/pos/route.ts`, `app/dashboard/PosConnectCard.tsx`
    + odstranjen uvoz/uporaba v `Dashboard.tsx`.
- **Tech-debt zabeležen v SPEC §9** (ne brisano): dve kolesi (SpinFlow vs Wheel), demo vs real dashboard.
- Build čist po čiščenju.

### 2026-06-20 — seja 31 (gostov DOM prenovljen: responsive + nagrade + kuponi vidni)
- Prijavljeni gostov dom (`/p/[code]`) je bil pretemeljen (samo kartonček + skeniraj). Zdaj:
  - **Responsive**: telefon = 1 stolpec, **PC = 2 stolpca** (`lg:grid`, levo napredek+skeniraj+kuponi,
    desno meni nagrad). Potrjeno: mobile=flex, desktop=grid, brez prelivanja.
  - **Kuponi** sekcija je zdaj **vedno** vidna (prej skrita če prazna) — z empty-state
    (»Nimaš še kuponov…«).
  - **Nagrade** so zdaj vidne tudi v **stamp** načinu (prej samo točke): »Nagrade v lokalu« —
    prva = kartonček nagrada s progress (žigi/10), ostale »v meniju«. V točke načinu po starem
    (progress bar + unovči).

### 2026-06-20 — seja 30 (gost registracija: telefon → EMAIL + prenovljen zaslon)
- **Registracija gosta (`/p/[code]`) preklopljena s telefona na EMAIL** (uporabnik: SMS predrag za start).
  Opomba: telefon pri nama itak NI pošiljal SMS-a (zastonj), a email je za pošiljanje kampanj zastonj → boljši za start.
  `register()` zdaj pošlje `{ email }` na `/api/register` (ta že podpira email + dedup). Validacija `/.+@.+\..+/`.
  Potrjeno end-to-end v predogledu: vnos emaila → Pridruži se → kartonček.
- **Zaslon prenovljen** v isto temo kot wheel-intro: topla kartica + žarki v ozadju + trust vrstica
  (Brez gesla · Brez aplikacije · Zastonj) + responsive (na mobilcu se kartica prilega).
- **Google login** = TODO (rabi enkratno Google Cloud OAuth nastavitev na uporabnikovi strani; dodava kasneje).
- Stanje `phone`/`setPhone` v GuestApp odstranjeno (zamenjano z `email`).

### 2026-06-20 — seja 29 (BUGFIX onboarding loop + wheel-intro hero + onboarding polja)
- **BUG (kritičen): »Ustvari lokal« te je vrglo nazaj na Onboarding.** Vzrok: `maybeSingle()`
  na `venues` po `owner_user_id` **vrže napako, če lastnik ima >1 lokal**. Med testiranjem je
  nastalo več lokalov za istega userja → `/partner`, `/dashboard` in `ownerVenue()` so vsi crashali
  → neskončna zanka. **Fix:** povsod `order(created_at).limit(1)` namesto `maybeSingle()` +
  `createVenue` zdaj preveri obstoj in ne ustvari drugega (redirect na /dashboard).
  (Opomba: testni račun ima 2 lokala — »PrMaticku« + »a«; koda zdaj vzame najstarejšega.)
- **Onboarding razširjen** (seja prej): polja owner_name/phone/venue_type/city + model nagrajevanja
  (migracija 0006). Polepšan v topli temi (3 kartice).
- **Wheel-intro zaslon `/p/[code]` prenovljen** (bil prazen na PC-ju): osrednja topla kartica +
  topli žarki v ozadju + 4 plavajoči nagradni čipi okoli (samo ≥lg) + trust vrstica
  (Brez aplikacije · En vrtljaj · Nagrada takoj). Na telefonu čipi skriti, kartica se prilega.
- **Partner auth** (seja prej): prenovljen v topli temi (split kartica + brand panel + segmentni toggle).

### 2026-06-20 — seja 28 (TRIJEZIČNOST SLO/HR/ANG + skupni header/footer + marketinška bomba)
- **Trijezičnost** z gumbi za preklop (SLO/HR/EN v headerju, shranjeno v localStorage):
  - `lib/i18n.ts` — slovar za cel landing + nav + footer + kontakt v **sl/hr/en** (marketinško okrepljena kopija).
  - `app/components/LangContext.tsx` — `LangProvider` (v layoutu) + `useLang()` / `useT()`.
  - `app/page.tsx` prepisan kot **client** komponenta, bere slovar; mock-vizuali (kartonček, mini-dashboard)
    imajo lokalni `MISC` po jeziku.
  - Privzeto SLO (SSR), zato Google indeksira SLO; HR/EN prek gumba.
- **Enak header + footer na VSEH straneh** (zahteva uporabnika):
  - `app/components/SiteHeader.tsx` (logo + nav + jezikovni preklopnik + CTA) in `SiteFooter.tsx`.
  - Landing, **/kontakt** in **pravne strani** (prek `LegalShell`) zdaj uporabljajo iste.
- **Kontakt polepšan + trijezičen**: mini kartice »kaj ti postavimo« (stran / kolo sreče / QR plakat),
  badge »14 dni brezplačno«, vsa polja iz slovarja.
- Pravna **besedila** zaenkrat ostajajo SLO (chrome je trijezičen) — TODO: prevod HR/ANG.
- Build čist (19 strani), lokalni smoke-test: preklop EN/HR zamenja kopijo, header/footer 200 na vseh, brez console napak.

### 2026-06-20 — seja 27 (rename, cene, pravne strani, kontakt, widget)
- **Srečno kolo → Kolo sreče** povsod (landing, dashboard, widget label).
- **Cene 29,99 € / 69,99 € / po dogovoru**; trial **14 dni** + **promo trak** na vrhu landinga.
- **lib/brand.ts** — ime znamke centralizirano (`BRAND="Žig"` ZAČASNO; spremeniš na enem mestu →
  posodobi se v footer/pravne/kontakt/nav). Footer prenovljen (stolpci Produkt/Podjetje/Pravno + spodnja vrstica).
- **Pravne strani** (`/pogoji`, `/zasebnost`, `/piskotki`) prek `LegalShell` (topla tema, osnutek + opomba
  za pravni pregled).
- **Kontaktni obrazec** `/kontakt` (ime, lokal, email, telefon, tip lokala, mesto, št. gostov, kje slišal,
  sporočilo) → `/api/lead` → tabela **`leads`** (migracija `0005_leads.sql`, pognana v živo, RLS samo
  service-role). Demo fallback če ni baze.
- **Vgrajen Kolo-sreče widget na landingu** (`public/widget.js` prek next/script — plavajoči gumb
  »🎡 Zavrti kolo sreče« → iframe `/embed/demo`).
- Build čist (19 strani). Push → Vercel auto-deploy.

### 2026-06-20 — seja 26 (cene + funkcije fino)
Po uporabnikovem feedbacku: **cene** Espresso 30€ / Doppio 50€ / Veriga po dogovoru (ni več 0€ tier);
**30-dnevni brezplačni preizkus** (badge + CTA "Začni 30 dni brezplačno"). **Funkcije sekcija
prenovljena** — benefit naslovi ("Mimoidoče spremeni v stalne goste" …) + oznaka funkcije (chip) +
daljši, bolj marketinški opisi + lepše kartice (barvna ikona, 3-stolpčni grid). Build čist; push → deploy.

### 2026-06-20 — seja 25 (landing + paketi prenovljeni za nov produkt)
Landing zdaj odraža **cel produkt**, ne le žige:
- **Hero reframe:** badge "Zvestoba · Google ocene · marketing"; podnaslov poudari pripelji-nazaj
  (rojstni dnevi/win-back/SMS-email) + Google ocene.
- **Nova sekcija "Funkcije"** (id `#funkcije`, v navigaciji): srečno kolo, win-back kampanje,
  rojstnodnevne nagrade, SMS+email kampanje, kuponi z veljavnostjo, analitika+profili gostov.
- **Google-ocene highlight z GRAFOM** (mesečna rast novih ocen, 3,9★→4,8★, +86 ocen).
- **Anti-fraud sekcija ODSTRANJENA** (per [[loyalty-app-strategy]] — varnost ni wedge).
- **PRICING posodobljen:** Doppio (29€) zdaj = Google ocene autopilot + win-back/rojstni avtomatizacije
  + SMS/email segmenti + profili gostov; Veriga = + eBlagajna preverjanje + API.
- **FAQ reframe:** dodani Google ocene / win-back / strošek SMS; manj anti-fraud.
- Lokalni build čist (vse rute). Push → Vercel auto-deploy.

### 2026-06-18 — seja 24 (🚀 DEPLOY V ŽIVO + baza povezana)
**App je v živo na Vercelu.** Uporabnik importal repo prek Vercel dashboarda (git integration →
auto-deploy ob vsakem `git push`). Projekt `loyalti-app`, produkcijski URL
**https://loyalti-app-blond.vercel.app**.
- Vercel CLI nameščen; **VERCEL_TOKEN** shranjen v `.env.local` (gitignored). Projekt linkan.
- **3 Supabase env vari** nastavljeni v Vercel (Production, encrypted): `NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` → `vercel deploy --prod` →
  **BAZA POVEZANA**: test register na produkciji vrne pravi UUID (potrjeno + počiščeno).
- HTTPS → **kamera/skener zdaj dela na telefonu** (prej blokiran na localhost/IP).
- `/demo`, `/demo/dashboard`, `/p/demo/spin` vse 200 v živo. Lokalni `next build` čist (14 strani).
- **Domena:** priporočeno **zigaj.si** (prosta, ~$25/leto). Kupi uporabnik → jaz povežem (Vercel
  Settings → Domains + DNS). Za zdaj `*.vercel.app`.

> **Handoff (PC #2):** `.env.local` zdaj poleg Supabase potrebuje tudi `VERCEL_TOKEN=vcp_…` (za CLI
> deploy/env). Vercel projekt že obstaja (`loyalti-app`); `vercel link --project loyalti-app`.

### 2026-06-18 — seja 23 (Nastavitve razdeljene na pod-sekcije)
Nastavitve so postale predolg seznam → **pod-navigacija** (chipi): **Osnovno** (aktivacija, gostova stran,
model nagrajevanja, nagrade, profil), **Kolo** (editor srečnega kolesa — svoja sekcija, kot želel user),
**Zasloni gostov** (zadetek / prijava / kupon / kartonček editorji). Preverjeno: preklop sekcij pokaže prave
kartice, ostale skrije. tsc čist (preostale napake le v generiranem `.next/dev/types`, se osvežijo ob buildu).

### 2026-06-18 — seja 22 (editor "Kartonček" — pregled 5. zaslona)
Dodan editor zaslona **"Kartonček"** (podnapis / besedilo skeniraj-gumba / naslov kuponov; ime-logo-žigi-
nagrade prihajajo iz Gostova-stran/Model/Nagrade editorjev). Skupaj **5 editorjev gostovih zaslonov**
(kolo, zadetek, prijava, kupon, kartonček). tsc čist; preverjeno v /demo/dashboard. Ostane pregled:
skeniranje → uspeh → Google-ocena gate → unovčenje (server timer).

### 2026-06-18 — seja 21 (editorja "Prijava" + "Kupon" — cel acquisition flow urejljiv)
Dodana editorja zaslonov **"Prijava"** (naslov/opis/Google gumb/telefon gumb/drobni tisk) in **"Kupon"**
(naslov/opis/veljavnost/navodilo/gumb). S tem ima **vseh 4 zaslonov acquisition flowa svoj editor**
(Srečno kolo → Zadetek → Prijava → Kupon) v Nastavitvah. Pregledani vsi 4 zasloni prek faithful
widgetov. tsc čist; 4 editorji preverjeni v /demo/dashboard. Naslednje: druga polovica gostove
izkušnje — kartonček zvestobe + skeniranje + unovčenje (po "Na mojo stran zvestobe").

### 2026-06-18 — seja 20 (editor zaslona "Zadetek")
Pregled gostove izkušnje 2. zaslon: dodan **editor zaslona "Zadetek"** v Nastavitvah (za "Srečno kolo"):
naslov / opis / naziv nagrade / vrednost-veljavnost / besedilo gumba + **živ predogled**. Vzorec: vsak
gostov zaslon dobi svoj editor besedil. tsc čist; preverjeno v /demo/dashboard.

### 2026-06-18 — seja 19 (editor prvega zaslona / srečnega kolesa)
Razširjen "Srečno kolo" → **editor prvega zaslona** (Nastavitve): besedila (naslov / podnapis / značka),
6 polj z izbiro **ZMAGOVALNEGA polja** (★ = na kaj kolo vedno pristane → "Vedno pristane na: X"), opomba
da se **barva/ime/logo vzamejo iz 'Gostova stran'** (en sam vir za celo gostovo izkušnjo). Začeli pregled
gostove izkušnje korak za korakom (prvi zaslon = SpinFlow); odprto vprašanje **poenotenja dveh koles**
(SpinFlow /spin vs starejše kolo v GuestApp /p/[code]). tsc čist; editor preverjen v /demo/dashboard.
Opomba: editor je zaenkrat demo-stanje — vezava na živi SpinFlow (venue shrani konfig kolesa, SpinFlow
bere) = naslednji korak pri pravem priklopu.

### 2026-06-18 — seja 18 (logo, kustomizacija, detajlna analitika, profil gosta)
- **Gostova stran:** logo upload (+ živ predogled kartice), pozdravno sporočilo, toggle "prikaži kolo" —
  več kustomizacije strani, ki jo gost vidi.
- **Analitika kampanj detajlna:** per kampanja poslano / vrnili / kupon uporabljen (+ povp. dni) / poteklo.
- **Profil gosta:** klik na stranko (Marketing) → modal: obiski/točke/poraba/povp. razmik/najraje +
  seznam vseh skeniranj + unovčenj + gumb "Pošlji osebno sporočilo". (DEMO_PROFILE)
- tsc čist; preverjeno v `/demo/dashboard` (logo/welcome/preview, detajli kampanj, profil-modal).

### 2026-06-18 — seja 17 (Marketing v3 — kuponi/kanali/analitika)
- **Kampanje: priloži kupon** (izbira nagrade + veljavnost dni) v composerju; shranjene kampanje
  hranijo tudi kupon+veljavnost (naloži/posodobi).
- **Avtomatizacije: kanal SMS/Email** per avtomatizacija (poleg dni/kupona/veljavnosti/opomnika/sporočila).
- **Google review link** nastavitev v "Gostova stran" + razlaga (gumb "Oceni na Googlu" odpre javno
  Google oceno lokala; link iz Google Business Profile → naravnost v okence za oceno).
- **Analitika: "Uspešnost kampanj"** kartica (stopnja vrnitve po kampanji, vrnitve/poslano).
- tsc čist; vse preverjeno v `/demo/dashboard`.

### 2026-06-18 — seja 16 (Marketing v2 + Google-ocene gate)
- **Google-ocene popup** nadgrajen na **5-zvezdični gate**: 4–5★ → Google ocena (pravi Google gumb),
  1–3★ → zasebno mnenje (review-gating, slabe prestrežemo). V GuestApp success ekranu. Uporabniku
  prikazan inline interaktiven mockup.
- **Avtomatizacije urejljive** ("Uredi"): dnevi sprožitve (npr. po 21 dneh / X dni pred rojstnim dnem),
  sporočilo, **priloži kupon** (izbira nagrade) + **veljavnost (dni)** + **opomnik pred potekom (dni)**.
- **Kampanje shranjene/poimenovane**: naloži (klik) / izbriši (×) / "Shrani" (novo ime = nova, isto =
  posodobi). Predloge → prave shranjene kampanje.
- tsc čist; preverjeno v `/demo/dashboard` (avtomatizacije editor + 4 shranjene kampanje + ime/Shrani).

### 2026-06-18 — seja 15 (#8 backend žigi-cikel — VSI QA taski #1–#8 končani)
`award_scan` posodobljen: dodan `p_card_goal` + vrača `(total, card_completed)`; ko skeniranje doseže
cilj kartončka, resetira točke z ostankom (carryover). `/api/scan` izračuna cilj (per_visit = najmanjša
nagrada; per_euro = 0), pošlje `p_card_goal`, prebere `card_completed`, vrne `cardCompleted` + `cardReward`.
`GuestApp` (real scan) ob `cardCompleted` podeli kupon v denarnico + completion ekran (kot demo).
Migracija `0004_card_cycle.sql` (drop+recreate, return type → tabela; pognana v živo). **Preverjeno prek
RPC:** scan1 = 15/false, scan2 = 0/true (reset z ostankom). tsc čist. → **Žigi zdaj delajo tudi v živo**,
ne le v demu. (Opomba: kuponi so še v localStorage = per-naprava; server-side coupon tabela = morebitna
kasnejša nadgradnja za multi-device.)

### 2026-06-18 — seja 14 (QA tasks #2–#7 — prenova demo dashboarda)
- **#2 Marketing v nulo:** avtomatizacije (Google ocene / win-back / rojstni dan, on/off), **nova
  kampanja** s kanalom **SMS/Email** + segmenti (število prejemnikov po kanalu) + predloge +
  **STROŠEK-ESTIMATOR** (X × 0,07 € = Y €, email zastonj) + zgodovina kampanj.
- **#3 pomoč-(?):** nova `HelpDot` komponenta + razlage na naslovih (model nagrad, QR, aktivacija,
  nagrade, kolo, obdobje, avtomatizacije).
- **#4 Zgodovina "Unovčene"** toggle zdaj dela (+ prava zgodovina unovčenj, DEMO_REDEMPTIONS).
- **#5 Analitika** izbirnik obdobja (1/7/30/Vse).
- **#6 wheel editor** (6 polj) v Nastavitvah.
- **#7 "Gostova stran"** urejanje (ime/podnapis/barva) v Nastavitvah.
- Vse v **demu** (prodajni pitch surface). tsc čist; vsi zavihki preverjeni v `/demo/dashboard`.
- Ostane **#8** (backend žigi-cikel v živo) + mirror v pravem owner Dashboardu (sledi).

### 2026-06-18 — seja 13 (QA: model nagrad razdeljen — task #1/7)
Po obsežnem QA uporabnika (cel seznam → task lista #1–#7). Najprej **#1: gostova stran ne meša več
modelov** — pokaže SAMO `venue.points_model`:
- **per_visit (žigi):** kartonček + žigi, BREZ menija točk; ob 10/10 → 🎉 animacija + kupon za nagrado
  v denarnico (stackable) + reset z ostankom točk.
- **per_euro (točke):** točke + meni nagrad (odštevanje ob unovčenju), BREZ kartončka.
- Preverjeno: `tsc` čist; `/p/demo` (per_visit) renderira kartonček "0/10 žigov" + "Še 10 obiskov do
  brezplačne kave", brez menija točk. ⚠️ **Real žigi-cikel (reset + auto-kupon ob 10/10) zaenkrat dela
  le v DEMO** — pravi `/api/scan` še akumulira točke brez reseta → rabi backend (RPC). Dodano kot task.
- Preostali QA tasks (pending): Marketing v nulo (SMS+email, cost estimator, avtomatizacije),
  pomoč-(?) povsod, Zgodovina "Unovčene" toggle, Analitika izbirnik obdobja, wheel editor, profil.

### 2026-06-17 — seja 12 (roadmap dodatki — demo-first)
Dodani 4 dodatki, **demo-first** (vidni v walkthroughu; pravo SMS/email pošiljanje ostane post-yes stikalo):
- **Google ocene autopilot — PRAVA:** na gostovem success ekranu "Kako ti je bilo?" → 😊 odpre Google
  oceno (`venue.google_review_url` ali fallback iskanje po imenu), 🙁 prestreže zasebno (review-gating).
  Dashboard Marketing: autopilot kartica (zaprošene / nove ocene / ocena ★).
- **Rojstni dnevi** — dashboard kartica (prihajajoči + avtomatska ponudba). Demo.
- **Win-back** — Marketing preset gumb (segment Neaktivni + template). Demo.
- **Analitika "Kdo pada stran"** (churn) kartica iz podatkov o obiskih. Demo.
- `Venue` tip dobil opcijski `google_review_url`. Demo podatki v `lib/demo.ts` (DEMO_REVIEW/BIRTHDAYS/CHURN).
- Preverjeno: `tsc` čist; vse 4 kartice renderirajo v `/demo/dashboard` (Analitika + Marketing).

### 2026-06-17 — seja 11 (demo walkthrough za prodajo)
Cel prodajni walkthrough, **dosegljiv BREZ prijave** (da ga lastniku odklikaš na telefonu):
- **`/demo`** — hub: uokvirja "kaj dobiš" (4 owner wins) + gumba **Pogled gosta** (`/p/demo/spin`) in
  **Pogled lastnika** (`/demo/dashboard`).
- **`/demo/dashboard`** — `DashboardDemo` brez prijave (prej `/dashboard` → `/partner` login, ker je
  Supabase vklopljen). Odpre na **Analitiki** (vrednost najprej). Dodan `initialTab` prop v DashboardDemo.
- Preverjeno: vse rute **200**, vsebina ok (hub naslov + oba gumba; dashboard 482 skeniranj / 137
  strank / top stranke). Screenshot tool timeout (znano okolje) → preverjeno prek snapshota/HTTP.
- Opomba: po menjavi rut spet trčil v zastarel `.next` (dinamične 404) → `rm .next` + čist restart rešil.
- v1 ostaja zaključen; brez novih featurjev — to je prodajno orodje. Naslednji korak = sporočilo sinu.

### 2026-06-17 — seja 10 (STRATEŠKI PREMIK)
Po ločeni Claude seji + premisleku uporabnika: **VARNOST NI wedge.** Konkurenca tudi dedupa;
pristnosti ZOI (resničen vs izmišljen) brez FURS/POS ne preveri nihče → v receipt-scan modelu
varnostne prednosti ni za nikogar. Črtamo pitch "mi preverjamo, oni ne".
- **Wedge = produkt + lokalna osebna prodaja.** Asset = ujeti redni gostje + kontakti + obiski.
- **Roadmap dodatki** (Google-ocene autopilot #1, win-back, rojstni dan, analitika) reuse-ajo isto
  bazo — **PITCH/roadmap, NE v1.** Gradi šele po prvem plačujočem "ja".
- **v1 = receipt-scan + dedup + davčna + čas + cap** (pariteta + kanček), ship + dobi prvi lokal.
- **POS/eBlagajna = post-yes opcija** (scaffold zgrajen, ostane parkiran; NI v1, NI prodajni argument).
- Pilotni pitch `docs/pilot-email-tiktak.md` **prepisan** z varnosti na IZID + zero-truda.
- **NASLEDNJI KORAK ni koda — je sporočilo sinu (TikTak, Črnomelj).** Prvi "ja" je edino, kar šteje.

### 2026-06-15 — seja 9
**"Poveži blagajno" UI + kupon-popust adapter (oboje neodvisno od ZOI-vprašanja).**
- `app/dashboard/PosConnectCard.tsx` — kartica v avtenticiranem Dashboardu (zavihek **Nastavitve**):
  3 polja (`bu_uid`, `client_id`, `client_secret`), GET stanje / POST poveži (kliče `testConnection`
  PRED shrambo) / DELETE prekliči. Varnostno sporočilo (ključ šifriran, samo strežnik, preklic
  kadarkoli, zahtevaj read-only). Vezano na varen `/api/pos` (owner-auth).
- Kupon-v-transakciji: dodan adapter stub `applyCouponDiscount` (predvideno `POST
  /orders/{id}/articles` z `discount`) — **ČAKA eBlagajna Q4**. Opomba: screen-record je **že
  preprečen** z obstoječim flowom (osebje potrdi + single-use + 5-min server iztek prek
  `confirm_redemption`); eBlagajna popust v transakciji je le nadgradnja.
- Preverjeno: `tsc --noEmit` čist; `/dashboard` → 307 na `/partner`; `/api/pos` 401 brez prijave.
  Živ connect rabi pravega ownerja (prijava na /partner) + prave eBlagajna creds.

### 2026-06-15 — seja 8
Pregledan **cel eBlagajna OpenAPI spec** (uporabnik prilepil). Ključne ugotovitve:
- **🔴 NI iskanja po ZOI.** `GET /invoice/{connection_id}` vrne `additional.zoi`+`eor`+`price`+
  `time_closed`+`cmp_data.taxnum`, a **samo po `connection_id`** — ni iskanja po ZOI/EOR ne seznama
  računov. `GET /orders` je paginated (samo `page`, ni datumskega filtra). → **"skeniraj račun →
  preveri po ZOI" ne mapira direktno na eBlagajno.** Odprto: ali GET /orders vključuje nedavne ZAPRTE
  račune sortirane po času (enumerate + match ZOI).
- **Varnost bolje kot mišljeno:** pravice so **per-credential** ("tied to this UID and your
  credentials") → eBlagajna **lahko izda omejen read-only ključ**. DELETE = **soft-delete**.
- **Kupon-v-transakciji izvedljiv:** `POST /orders/{id}/articles` ima `discount`; loyalty rule
  `rule_data{percent, apply_to:invoice}`; card balance `/customers_loyalty_status`.
- Posodobljen `docs/eblagajna-questions.md` (kaj vemo + 5 ostalih vprašanj; ZOI-resolucija = #1).
  `verifyReceipt` ostaja stub. **Strateški fork** (če ZOI-lookup ni mogoč): A) eBlagajna-native
  loyalty (gost prepoznan na blagajni — airtight, spremeni UX) vs B) scan + heuristike.

### 2026-06-15 — seja 7
**POS verifikacija — ogrodje + raziskava (pot do "ponaredek nemogoč").** Strateška odločitev: pravi
moat = preverjanje računov PRI VIRU (blagajna lokala), ne heuristike. Strict-mode (seja-6 ideja)
**opuščen na željo uporabnika** (parkiran, ne commitan).
- **Raziskava eBlagajna API** (api.eblagajna.com): OAuth2 `client_credentials` → Bearer (poteče 1h),
  dostop per `bu_uid`. `GET /invoice/{connection_id}` vrne ZOI+EOR+znesek+čas. Loyalty/popust
  endpointi (`loyalty_groups`, `rules`, card balance, popust scope `invoice`). **⚠️ KLJUČNO za varnost:
  javno NI granularnih (read-only) scope-ov** — en ključ odpre VSE endpointe BU (vključno
  `POST /invoice` fiskalizacija, `DELETE /orders`, `/users`). Zato varnostni poudarek + vprašanja.
- **Zgrajeno (provider-agnostično):** `lib/pos/` — `crypto.ts` (AES-256-GCM, ključ `POS_ENC_KEY`
  izven baze), `types.ts` (PosAdapter), `eblagajna.ts` (adapter: `getToken` dela, `verifyReceipt`
  STUB), `index.ts` (factory). Tabela **`pos_connections`** (`secret_enc` šifriran; RLS brez politik =
  samo service-role; migracija `0003_pos_connections.sql`, pognana v živo). API **`/api/pos`**
  (POST poveži / GET stanje / DELETE prekliči) z **owner-auth** (samo lastnik lokala; NIKOLI ne vrne
  secreta). Preverjeno: brez prijave 401, crypto round-trip OK (plaintext ni v zapisu).
- **ODPRTO (čaka eBlagajno):** `verifyReceipt` je stub — `GET` je po `connection_id`, ne vemo še, kako
  poiskati račun po skeniranem **ZOI**. Vprašanja: `docs/eblagajna-questions.md` (scope/read-only,
  OAuth-connect, iskanje po ZOI, kupon-v-transakciji, cena, sandbox).
- **Pilot:** TikTak Cafe **Črnomelj (SLO, NE Hrvaška)** → SLO ZOI velja. Osnutek emaila
  `docs/pilot-email-tiktak.md`; najprej preverit, ali uporabljajo eBlagajno.
- **Handoff:** `.env.local` zdaj rabi tudi `POS_ENC_KEY` (32-byte hex). Mora biti **konsistenten**, ko
  bodo realne POS povezave (sicer dešifriranje odpove); zaenkrat povezav še ni.

### 2026-06-15 — seja 6
**Prijava brez stroška na registracijo** (odločitev: SMS OTP @ ~7c/registracijo je predrag, ko je cilj
čim več prijav). Novo: **Google (pravi OAuth) + telefon BREZ kode**.
- **Odstranjen SMS OTP korak** v SpinFlow (state machine zdaj wheel→won→register→coupon). Telefon:
  vpiše številko → "Prevzemi nagrado" → naravnost kupon. Nič SMS-a, €0.
- **Google** = pravi Supabase OAuth (`signInWithOAuth`, redirect na `/p/[code]/spin?gwin=1`; ob vrnitvi
  `useEffect` vzpostavi sejo → `/api/register` po emailu → kupon). Brezplačen, neomejen. ⚠️ RABI še
  **enkraten setup**: Google Cloud OAuth Client ID/Secret + omogočiti Google provider v Supabase
  (Management API). Dokler ni: gumb pokaže "Google prijava še ni nastavljena. Uporabi telefonsko."
- **Dedupe**: `/api/register` poišče obstoječo stranko po telefonu, sicer po emailu (lowercase
  normaliziran). Migracija `supabase/0002_email_unique.sql` → `unique (venue_id, email)` (idempotentno).
- **Anti-fraud nagrade**: kupon dobrodošlice 1× na napravo (`loyalty:{code}:welcomeClaimed`) + 1× na
  identiteto (DB unique telefon/email). Pravi ščit = dedupe, ne OTP; unovči se v lokalu pred osebjem.
- **Preverjeno V ŽIVO** (preview): telefon flow → customer v Postgres (pravi UUID); dedupe telefon 2×
  → isti id; email case-insensitive → isti id. Testne stranke počiščene.
- **SMS** pustimo izključno za kasnejše marketing kampanje (plačaš samo ob pošiljanju ponudbe z ROI).

### 2026-06-15 — seja 5
**Fix: animacija vrtenja kolesa (SpinFlow) ni delovala.** Vzrok: rotacija je bila na SVG `transform`
**atributu** (`<g transform="rotate(...)">`) — CSS `transition` animira samo CSS *property-je*, NE SVG
atributov, zato je kolo preskočilo brez animacije. Popravek: rotacijo zdaj nosi **wrapper `<div>`
okoli SVG-ja** prek CSS `transform: rotate(Ndeg)` + `transition: transform 4.4s cubic-bezier(...)`
(zunanji obroč + pesto sta simetrična kroga → vrtenje neopazno; kazalec in ZAVRTI gumb sta zunaj
vrtečega diva). Mehanika preverjena: klik → div dobi `rotate(2127deg)` (5 obratov + pristanek na
"Brezplačna kava") → po 4.4s preklop na "Zadetek". Opomba: preview brskalnik globalno onemogoča CSS
prehode (tudi navaden div tam ne animira), zato vizualne animacije ni mogoče potrdit v orodju — dela
pa v pravem brskalniku.

### 2026-06-14 — seja 4
Implementiran **Spin Page** design (SpinFlow.dc.html). Nova komponenta `app/components/SpinFlow.tsx` —
5-koračni flow: 🎡 kolo (6 polj, rigged na "Brezplačna kava") → 🎉 zadetek → prijava (**Google ALI
telefon**) → **SMS OTP keypad** (4-mestna koda) → 🎟️ kupon ticket (QR + koda). Vezano na pravo
registracijo: OTP/Google → `/api/register` → customerId + kupon v localStorage → "Na mojo stran
zvestobe" (/p/[code]). Nova dedicated stran **`/p/[code]/spin`** (brendirano temno gradient ozadje).
Embed widget `/embed/[code]` zdaj uporablja SpinFlow; `EmbedWheel.tsx` odstranjen. Build čist, rute 200.
OTP in Google sta zaenkrat **mock** (pravi SMS ponudnik + Google OAuth = faza 2). Opomba: GuestApp ima
še starejše preprosto kolo pred registracijo — možno poenotiti (preusmeri na /spin).

### 2026-06-14 — seja 3
**Supabase POVEZAN v živo** (projekt ref `xlcmeaeiyapwblivqolo`, ime LoyaltyAPP). Prek Management API
(Personal Access Token shranjen v `.env.local`): pobrani API ključi → zapisani v `.env.local`,
pognana `supabase/schema.sql` (tabele/funkcije/RLS/seed), izklopljen email-confirm (autoconfirm),
demo lokal reseediran na topli design (Kavarna Moka, 15 točk, kava/rogljiček/torta). **Cel flow
PREVERJEN prek HTTP s pravim Meso Meso računom:** register → scan (+15, izdajatelj OK) → dedup
("že unovčen") → točke v Postgresu. Dodani skripti `scripts/sb-sql.mjs` (poženi poljuben SQL/migracijo
prek API; bere token iz .env.local) in `scripts/sb-autoconfirm.mjs`. Testni podatki počiščeni.

> **Priklop na drugem PC-ju:** `.env.local` je gitignored (NE gre na GitHub). Na PC #2 ustvari
> `.env.local` z `SUPABASE_ACCESS_TOKEN=sbp_...` (+ `NEXT_PUBLIC_SUPABASE_URL=https://xlcmeaeiyapwblivqolo.supabase.co`),
> nato Claude pobere ostale ključe sam (`node scripts/sb-sql.mjs` uporablja isti token). Migracije
> odslej: dopiši v `supabase/schema.sql` ali ločen .sql in poženi `node scripts/sb-sql.mjs pot.sql`.

### 2026-06-14 — seja 2
Implementiran NOV namenski **landing** (Landing.dc.html): desktop marketing stran — sticky nav z
blur, hero z nagnjeno kartico + plavajočimi chip-i (+15 točk, Kava po izbiri), "Kako deluje" 3
koraki, sekcija dashboard preview (temna), žig-story (opečnat gradient), anti-fraud 4 kartice, cene
(**Espresso 0€ / Doppio 29€ / Veriga po dogovoru**), FAQ (5), finalni CTA, footer. PRICING v
lib/demo.ts posodobljen na nove pakete; `/cenik` zdaj preusmeri na `/#cene` (cenik je sekcija
landinga). Dodane ikone (shield/home/arrowR/star2) + floaty animaciji. Build čist, `/` 200.
Opomba: preview screenshot tool je bil v tej seji nedelujoč (stran sicer renderira pravilno).

### 2026-06-13 — seja 1
Od nič zgrajen cel MVP v demo-mode: design system, gostova izkušnja (wheel, kartonček, skener,
2-step unovčenje + server timer, kuponi), demo dashboard (5 zavihkov), cenik, embed wheel widget
+ widget.js. Supabase shema + API rute pripravljene (še ne priklopljene). Build čist, vse rute 200.
Inicialni push na GitHub (main, 53 datotek). Dodan ta DEVLOG sistem.
