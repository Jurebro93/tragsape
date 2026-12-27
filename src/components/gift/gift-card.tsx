import { GiftArt } from "@/components/gift/gift-art";
import { cn } from "@/lib/cn";
import { gift } from "@/messages/hr/gift";

const t = gift.card;

/**
 * Poklon-kartica (odluka vlasnika 27. 12. 2026.): isto što primatelj vidi u e-mailu. Prikazuje se uz
 * obrazac dok kupac piše i na stranici na kojoj se poklon otvara. Bez cijene.
 */
export function GiftCard({
  tier,
  recipient,
  buyer,
  message,
  preview = false,
  className,
}: {
  tier: "memorial" | "portrait";
  recipient?: string | null;
  buyer?: string | null;
  message?: string | null;
  /** Dok kupac još nije upisao imena, na njihovu mjestu stoji što će ondje pisati. */
  preview?: boolean;
  className?: string;
}) {
  const names = [
    { label: t.to, value: recipient?.trim() || (preview ? t.toPlaceholder : "") },
    { label: t.from, value: buyer?.trim() || (preview ? t.fromPlaceholder : "") },
  ].filter((row) => row.value !== "");
  const text = message?.trim() ?? "";
  return (
    <div className={cn("overflow-hidden rounded-[2rem] bg-butter shadow-[0_18px_40px_-22px_rgba(51,36,43,0.5)]", className)}>
      <GiftArt className="block h-auto w-full" />
      <div className="flex flex-col gap-3 bg-white px-6 pb-6 pt-5">
        <div>
          <p className="text-[15px] font-bold text-terracotta-deep">{t.label}</p>
          <p className="font-display text-3xl font-extrabold leading-tight">{t.tiers[tier]}</p>
          <p className="text-[15px] leading-snug text-plum-soft">{t.what}</p>
        </div>
        {text !== "" ? <p className="whitespace-pre-line text-lg leading-snug [overflow-wrap:anywhere]">„{text}”</p> : null}
        {names.length > 0 ? (
          <dl className="flex flex-wrap gap-x-8 gap-y-1 border-t border-line pt-3">
            {names.map((row) => (
              <div key={row.label} className="flex min-w-0 gap-1.5">
                <dt className="text-plum-soft">{row.label}</dt>
                <dd className="min-w-0 font-bold [overflow-wrap:anywhere]">{row.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
    </div>
  );
}
