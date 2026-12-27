import type { Metadata } from "next";
import { CONTACT_EMAIL } from "@/lib/contact";
import { ExampleGrid } from "@/components/examples/example-card";
import { PetArt } from "@/components/examples/pet-art";
import {
  ArrowRightIcon,
  BallIcon,
  CameraIcon,
  CandleIcon,
  FlowerIcon,
  PawIcon,
  PawTrail,
  PenIcon,
  ShareIcon,
  TreatIcon,
} from "@/components/icons";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { HomeStart } from "@/components/start/home-start";
import { ButtonLink } from "@/components/ui/button";
import { Card, Chip, Eyebrow } from "@/components/ui/card";
import { EXAMPLE_PETS } from "@/lib/examples";
import { formatEuro } from "@/lib/format";
import { fill } from "@/lib/text";
import { common } from "@/messages/hr/common";
import { marketing } from "@/messages/hr/marketing";
import { getProducts, getSettings } from "@/server/catalog";
import { NewsletterCard } from "@/components/newsletter/newsletter-form";
import { DirectoryTiles } from "@/components/directory/directory-tiles";
import { SOCIAL_PROFILES } from "@/lib/social";
import { PageBeacon } from "@/components/page-beacon";
import { env } from "@/server/env";

const t = marketing.home;

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const gestureKinds = [
  { key: "candle", label: t.gestures.kinds.candle, Icon: CandleIcon },
  { key: "paw", label: t.gestures.kinds.paw, Icon: PawIcon },
  { key: "flower", label: t.gestures.kinds.flower, Icon: FlowerIcon },
  { key: "treat", label: t.gestures.kinds.treat, Icon: TreatIcon },
  { key: "ball", label: t.gestures.kinds.ball, Icon: BallIcon },
] as const;

const stepIcons = [PenIcon, CameraIcon, ShareIcon] as const;

const sectionTitle = "font-display text-3xl font-extrabold leading-tight sm:text-4xl";

/** Cijena uz poklon i geste: iznos i bazna cijena dolaze iz baze, nikad iz teksta. */
function OtherPrice({ label, price, note, base }: { label: string; price: string; note?: string; base: string | null }) {
  return (
    <p className="flex w-full flex-col rounded-2xl bg-vanilla px-4 py-3 leading-snug">
      <span className="flex items-baseline justify-between gap-3 font-bold">
        <span>{label}</span>
        <span className="text-right">
          <span className="font-display text-xl font-extrabold">{price}</span>
          {note ? <span className="text-[13px] font-normal text-plum-soft"> {note}</span> : null}
        </span>
      </span>
      {base ? <span className="text-[13px] text-plum-soft">{fill(common.price.base, { amount: base })}</span> : null}
    </p>
  );
}

function Tiles({ items, tone }: { items: readonly string[]; tone: "butter" | "mint" }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li key={item}>
          <Chip tone={tone}>{item}</Chip>
        </li>
      ))}
    </ul>
  );
}

export default async function HomePage() {
  // Cijene i postavke dolaze iz baze kroz predmemorirane čitače, pa stranica ostaje statična.
  const [products, settings] = await Promise.all([getProducts(), getSettings()]);

  const memorialPrice = products.memorial ? formatEuro(products.memorial.unitAmountCents) : null;
  const memorialBase = products.memorial ? formatEuro(products.memorial.baseAmountCents) : null;
  const gesturePrice = products.gesture_7d ? formatEuro(products.gesture_7d.unitAmountCents) : null;
  const gestureBase = products.gesture_7d ? formatEuro(products.gesture_7d.baseAmountCents) : null;
  const donationAmount =
    settings.donationPerMemorialCents > 0 ? formatEuro(settings.donationPerMemorialCents) : null;

  return (
    <>
      <SiteHeader tone="butter" />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Organization",
            name: common.brand,
            url: env.siteUrl,
            logo: `${env.siteUrl}/brand/trag-sape-profilna.png`,
            email: CONTACT_EMAIL,
            sameAs: Object.values(SOCIAL_PROFILES),
          }).replace(/</g, "\\u003c"),
        }}
      />
      <main className="w-full flex-1">
        <section aria-labelledby="hero-title" className="rounded-b-[40px] bg-butter">
          <HomeStart />
        </section>

        <div className="mx-auto flex w-full max-w-5xl flex-col gap-16 px-5 pb-16 pt-12 sm:gap-20 sm:pt-16">
          <section aria-labelledby="paketi-title" className="flex flex-col gap-5">
            <h2 id="paketi-title" className={sectionTitle}>
              {t.plans.title}
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              <Card className="flex flex-col gap-4 sm:p-7">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-display text-2xl font-extrabold">{t.plans.free.name}</h3>
                  <span className="font-display text-3xl font-extrabold">{t.plans.free.price}</span>
                </div>
                <Tiles items={t.plans.free.tiles} tone="butter" />
                <p className="mt-auto text-[15px] text-plum-soft">{t.plans.free.note}</p>
              </Card>
              {memorialPrice ? (
                <Card className="flex flex-col gap-4 border-2 border-teal sm:p-7">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="font-display text-2xl font-extrabold">{t.plans.memorial.name}</h3>
                    <span className="flex flex-col items-end">
                      <span className="font-display text-3xl font-extrabold">{memorialPrice}</span>
                      <span className="text-[13px] text-plum-soft">{t.plans.memorial.priceNote}</span>
                      {memorialBase ? (
                        <span className="text-[13px] text-plum-soft">
                          {fill(common.price.base, { amount: memorialBase })}
                        </span>
                      ) : null}
                    </span>
                  </div>
                  <Tiles items={t.plans.memorial.tiles} tone="mint" />
                  <p className="mt-auto text-[15px] text-plum-soft">{t.plans.memorial.note}</p>
                </Card>
              ) : null}
            </div>
            <div className="flex flex-col gap-1 rounded-3xl bg-mint px-5 py-4 leading-snug">
              <h3 className="font-display text-xl font-extrabold">{t.plans.more.title}</h3>
              {memorialPrice && settings.repeatDiscountPct > 0 ? (
                <p>{fill(t.plans.more.repeat, { pct: settings.repeatDiscountPct })}</p>
              ) : null}
              <p>{t.plans.more.family}</p>
            </div>
            <ButtonLink href="/cjenik" carry variant="quiet" className="self-start">
              {t.plans.cta}
              <ArrowRightIcon size={18} />
            </ButtonLink>
          </section>

          <section aria-labelledby="drugi-title" className="flex flex-col gap-5">
            <h2 id="drugi-title" className={sectionTitle}>
              {t.others.title}
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              <Card className="flex h-full flex-col items-start gap-3 sm:p-7">
                <Eyebrow>{t.gift.eyebrow}</Eyebrow>
                <h3 className="font-display text-2xl font-extrabold leading-tight">{t.gift.title}</h3>
                <p className="leading-relaxed text-plum-soft">{t.gift.body}</p>
                {memorialPrice ? (
                  <OtherPrice label={t.gift.priceLabel} price={memorialPrice} note={t.gift.priceNote} base={memorialBase} />
                ) : null}
                <ButtonLink href="/poklon" carry variant="secondary" size="md" className="mt-auto w-full sm:w-auto">
                  {t.gift.cta}
                  <ArrowRightIcon size={18} />
                </ButtonLink>
              </Card>
              <Card className="flex h-full flex-col items-start gap-3 sm:p-7">
                <Eyebrow>{t.gestures.eyebrow}</Eyebrow>
                <h3 id="geste-title" className="font-display text-2xl font-extrabold leading-tight">
                  {t.gestures.title}
                </h3>
                <ul aria-labelledby="geste-title" className="flex flex-wrap gap-2">
                  {gestureKinds.map(({ key, label, Icon }) => (
                    <li key={key} className="flex items-center gap-1.5 rounded-full bg-butter py-1.5 pl-2 pr-3 text-sm font-bold">
                      <Icon size={18} className="text-terracotta" />
                      {label}
                    </li>
                  ))}
                </ul>
                <p className="leading-relaxed text-plum-soft">
                  {t.gestures.body} {t.gestures.where}
                </p>
                {gesturePrice ? (
                  <OtherPrice
                    label={t.gestures.priceLabel}
                    price={fill(t.gestures.priceFrom, { price: gesturePrice })}
                    base={gestureBase}
                  />
                ) : null}
                <ButtonLink href="/livada#spomeni-title" carry variant="secondary" size="md" className="mt-auto w-full sm:w-auto">
                  {t.gestures.cta}
                  <ArrowRightIcon size={18} />
                </ButtonLink>
              </Card>
            </div>
          </section>

          <section aria-labelledby="vrste-title" className="flex flex-col gap-5">
            <h2 id="vrste-title" className={sectionTitle}>
              {t.species.title}
            </h2>
            <ExampleGrid pets={EXAMPLE_PETS} />
            <p className="text-sm text-plum-soft">{t.species.note}</p>
          </section>

          <section aria-labelledby="koraci-title" className="flex flex-col gap-5">
            <h2 id="koraci-title" className={sectionTitle}>
              {t.steps.title}
            </h2>
            <ol role="list" className="grid gap-3 md:grid-cols-3">
              {t.steps.items.map((step, index) => {
                const Icon = stepIcons[index];
                return (
                  <li key={step.title}>
                    <Card className="flex h-full items-start gap-4 sm:p-6">
                      <span className="relative flex size-14 shrink-0 items-center justify-center rounded-full bg-sun text-plum">
                        <Icon size={26} />
                        <span
                          aria-hidden="true"
                          className="absolute -right-1 -top-1 flex size-6 items-center justify-center rounded-full bg-plum text-xs font-bold text-white"
                        >
                          {index + 1}
                        </span>
                      </span>
                      <span className="flex flex-col gap-1">
                        <span className="font-display text-xl font-extrabold leading-tight">{step.title}</span>
                        <span className="leading-snug text-plum-soft">{step.body}</span>
                      </span>
                    </Card>
                  </li>
                );
              })}
            </ol>
            <p className="rounded-3xl bg-mint px-5 py-4 font-semibold leading-snug">{t.steps.paymentNote}</p>
          </section>

          <section aria-labelledby="livada-title" className="grid items-center gap-6 rounded-[40px] bg-mint p-6 sm:p-10 md:grid-cols-2">
            <div className="flex min-w-0 flex-col items-start gap-3">
              <Eyebrow>{t.meadow.eyebrow}</Eyebrow>
              <h2 id="livada-title" className={sectionTitle}>
                {t.meadow.title}
              </h2>
              <p className="text-lg leading-relaxed">{t.meadow.body}</p>
              <p className="leading-relaxed">{t.meadow.trace}</p>
              <ButtonLink href="/livada#trag" carry variant="secondary" size="md">
                <FlowerIcon size={20} />
                {t.meadow.cta}
              </ButtonLink>
            </div>
            <div className="flex min-w-0 flex-col gap-4">
              <div aria-hidden="true" className="grid min-w-0 grid-cols-4 items-end gap-2 sm:gap-3">
                {EXAMPLE_PETS.map((pet, index) => (
                  <span key={pet.key} className={`flex flex-col items-center gap-2 ${index % 2 === 0 ? "" : "px-1.5 sm:px-2"}`}>
                    <CandleIcon size={22} className="text-terracotta" />
                    <span className="aspect-square w-full overflow-hidden rounded-full shadow-[0_0_0_4px_var(--color-sun)]">
                      <PetArt pet={pet.key} decorative />
                    </span>
                  </span>
                ))}
              </div>
              <p className="text-center text-sm">{t.species.note}</p>
            </div>
          </section>

          <DirectoryTiles withLead />

          <div className="grid gap-4 md:grid-cols-2">
            {donationAmount ? (
              <Card className="flex h-full flex-col items-start gap-2 sm:p-6">
                <Eyebrow>{t.donation.eyebrow}</Eyebrow>
                <h2 className="font-display text-2xl font-extrabold leading-tight">{t.donation.title}</h2>
                <p className="text-plum-soft">
                  {fill(t.donation.body, { amount: donationAmount })}{" "}
                  {settings.shelter
                    ? fill(t.donation.shelterSet, { shelter: settings.shelter.name })
                    : t.donation.shelterPending}
                </p>
                <ButtonLink href="/donacije" variant="quiet" className="mt-auto">
                  {t.donation.cta}
                  <ArrowRightIcon size={18} />
                </ButtonLink>
              </Card>
            ) : null}
            <Card className="flex h-full flex-col items-start gap-2 sm:p-6">
              <Eyebrow>{t.guide.eyebrow}</Eyebrow>
              <h2 className="font-display text-2xl font-extrabold leading-tight">{t.guide.title}</h2>
              <p className="text-plum-soft">{t.guide.body}</p>
              <span className="mt-auto flex gap-4">
                <ButtonLink href="/vodic" variant="quiet">
                  {t.guide.guideCta}
                  <ArrowRightIcon size={18} />
                </ButtonLink>
                <ButtonLink href="/alati" variant="quiet">
                  {t.guide.toolsCta}
                  <ArrowRightIcon size={18} />
                </ButtonLink>
              </span>
            </Card>
          </div>

          <NewsletterCard source="naslovnica" />

          <section
            aria-labelledby="zavrsni-title"
            className="flex flex-col items-center gap-4 rounded-[40px] bg-butter px-6 py-12 text-center"
          >
            <PawTrail className="h-auto w-40 text-terracotta" />
            <h2 id="zavrsni-title" className={sectionTitle}>
              {t.closing.title}
            </h2>
            <p className="max-w-md text-lg leading-relaxed">{t.closing.body}</p>
            <ButtonLink href="/izradi" carry className="w-full sm:w-auto">
              {t.closing.cta}
            </ButtonLink>
          </section>
        </div>
      </main>
      <SiteFooter />
      <PageBeacon page="/" />
    </>
  );
}
