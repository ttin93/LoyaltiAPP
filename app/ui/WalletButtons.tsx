import { buttonClass } from "./Button";

/**
 * Dodajanje kartice v telefon. Google zahteva svoj gumb brez sprememb (public/wallet/google-sl.svg).
 * Apple zahteva svojo značko: ko bo v public/wallet/apple-sl.svg, nastavi APPLE_BADGE na true.
 */
const APPLE_BADGE = false;

export default function WalletButtons({ code, google, apple }: { code: string; google: boolean; apple: boolean }) {
  if (!google && !apple) return null;
  const focus = "rounded-full transition-all duration-700 ease-spring hover:-translate-y-0.5 active:scale-[0.98]";
  return (
    <section aria-label="Kartica v telefonu" className="flex flex-col items-center gap-3 rounded-3xl bg-card p-4 shadow-card">
      <p className="text-center text-sm text-mute">
        Shrani kartico ob bančne kartice. Žigi se osvežijo sami, ob nagradi dobiš obvestilo.
      </p>
      {/* navadna povezava in ne Link: strežnik preusmeri na Google ali vrne datoteko za Apple */}
      {google && (
        <a href={`/api/wallet/add/google/${code}`} className={focus}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/wallet/google-sl.svg" alt="Dodaj v Google Denarnica" width={327} height={50} className="h-12 w-auto" />
        </a>
      )}
      {apple && (
        <a href={`/api/wallet/add/apple/${code}`} className={APPLE_BADGE ? focus : buttonClass("secondary", "lg")}>
          {APPLE_BADGE ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/wallet/apple-sl.svg" alt="Dodaj v Apple Wallet" className="h-12 w-auto" />
          ) : (
            "Dodaj v Apple Wallet"
          )}
        </a>
      )}
    </section>
  );
}
