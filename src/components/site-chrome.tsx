import type { Route } from "next";
import { CONTACT_EMAIL } from "@/lib/contact";
import Link from "next/link";
import { TopicRequest } from "@/components/requests/topic-request";
import { AttributedLink } from "@/components/attributed-link";
import { CookieSettingsButton } from "@/components/cookie-notice";
import { LogoMark } from "@/components/icons";
import { NewsletterForm } from "@/components/newsletter/newsletter-form";
import { newsletter } from "@/messages/hr/newsletter";
import { common } from "@/messages/hr/common";
import { cn } from "@/lib/cn";
import { SOCIAL_PROFILES } from "@/lib/social";

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap text-plum no-underline", className)}>
      <LogoMark size={28} className="text-terracotta" />
      <span className="font-display text-xl font-extrabold tracking-tight">{common.brand}</span>
    </Link>
  );
}

const mainLinks = [
  { href: "/livada", label: common.nav.meadow },
  { href: "/vodic", label: common.nav.guide },
  { href: "/imenik", label: common.nav.directory },
  { href: "/alati", label: common.nav.tools },
  { href: "/pokazi-ljubimca", label: common.nav.petPhoto },
  { href: "/cjenik", label: common.nav.pricing },
] as const;

/** Izbornik s gumbom: u zaglavlju stranice na mobitelu i tabletu (do 1024 px sve poveznice ne stanu), na spomen-stranici uvijek. */
export function SiteMenu({ className }: { className?: string }) {
  const links = [
    { href: "/", label: common.nav.home },
    ...mainLinks,
    { href: "/moji-ljubimci", label: common.nav.myPets },
    { href: "/primjer", label: common.nav.example },
    { href: "/izradi", label: common.nav.create },
  ];
  return (
    <details className={cn("group relative", className)}>
      <summary
        aria-label={common.nav.menu}
        className="flex size-11 cursor-pointer list-none items-center justify-center rounded-full text-plum hover:bg-white/70 [&::-webkit-details-marker]:hidden"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </summary>
      <nav aria-label={common.nav.menu} className="absolute right-0 top-12 z-30 flex w-60 flex-col rounded-3xl border-2 border-line bg-white p-2 text-left shadow-lg">
        {links.map((link) => (
          <Link key={link.href} href={link.href as Route} className="flex min-h-11 items-center rounded-2xl px-3 text-[15px] font-bold text-plum no-underline hover:bg-butter">
            {link.label}
          </Link>
        ))}
      </nav>
    </details>
  );
}

/** Kratke poveznice za podnožje stranica s vlastitim podnožjem (spomen): put natrag i pravne stranice. */
export function SiteMiniLinks({ tone = "light" }: { tone?: "light" | "dark" }) {
  const links = [
    { href: "/", label: common.nav.home },
    { href: "/livada", label: common.nav.meadow },
    { href: "/vodic", label: common.nav.guide },
    { href: "/privatnost", label: common.footer.privacy },
    { href: "/kolacici", label: common.footer.cookies },
  ];
  const color = tone === "dark" ? "text-white" : "text-plum";
  return (
    <nav aria-label="Podnožje" className={cn("flex flex-wrap justify-center gap-x-4 text-[14px]", color)}>
      {links.map((link) => (
        <Link key={link.href} href={link.href as Route} className={cn("inline-flex min-h-11 items-center underline-offset-4 hover:underline", color)}>
          {link.label}
        </Link>
      ))}
      <CookieSettingsButton />
    </nav>
  );
}

export function SiteHeader({ tone = "vanilla" }: { tone?: "vanilla" | "butter" }) {
  return (
    <header className={cn("w-full", tone === "butter" ? "bg-butter" : "bg-vanilla")}>
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2 px-5 py-3">
        <Logo />
        <nav aria-label="Glavna navigacija" className="flex items-center gap-1 whitespace-nowrap text-sm font-bold">
          {mainLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="hidden rounded-full px-1.5 py-3 text-plum no-underline hover:bg-white/70 lg:inline-block lg:px-2.5"
            >
              {link.label}
            </Link>
          ))}
          <Link
            href="/moji-ljubimci"
            className="hidden rounded-full px-1.5 py-3 text-plum no-underline hover:bg-white/70 sm:inline-block lg:px-2.5"
          >
            {common.nav.myPets}
          </Link>
          {/* Puni natpis stane od 360 px; na užem zaslonu vidi se kraći, a čitač zaslona uvijek čita puni. */}
          <AttributedLink href="/izradi" className="rounded-full bg-plum px-4 py-3 text-white no-underline hover:bg-black">
            <span aria-hidden="true" className="min-[360px]:hidden">
              {common.nav.createShort}
            </span>
            <span className="sr-only min-[360px]:not-sr-only">{common.nav.create}</span>
          </AttributedLink>
          <SiteMenu className="lg:hidden" />
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const links = [
    { href: "/livada", label: common.nav.meadow },
    { href: "/primjer", label: common.nav.example },
    { href: "/vodic", label: common.nav.guide },
    { href: "/alati", label: common.nav.tools },
    { href: "/imenik/veterinari", label: common.footer.directory },
    { href: "/pokazi-ljubimca", label: common.footer.petPhoto },
    { href: "/cjenik", label: common.nav.pricing },
    { href: "/o-nama", label: common.footer.about },
    { href: "/donacije", label: common.footer.donations },
    { href: "/uvjeti", label: common.footer.terms },
    { href: "/privatnost", label: common.footer.privacy },
    { href: "/kolacici", label: common.footer.cookies },
    { href: "/prijava", label: common.footer.signIn },
  ];
  return (
    <footer className="mt-auto w-full bg-plum text-white">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-5 py-10">
        <div className="flex flex-col gap-2">
          <span className="inline-flex items-center gap-2">
            <LogoMark size={26} className="text-butter" />
            <span className="font-display text-xl font-extrabold">{common.brand}</span>
          </span>
          <p className="text-[15px] text-white/85">{common.footer.line}</p>
        </div>
        <TopicRequest tone="dark" collapsible />
        <section aria-labelledby="podnozje-newsletter" className="flex max-w-xl flex-col gap-3 rounded-3xl bg-white/5 p-5">
          <h2 id="podnozje-newsletter" className="font-display text-lg font-extrabold text-white">
            {newsletter.title}
          </h2>
          <p className="text-[15px] leading-relaxed text-white/80">{newsletter.lead}</p>
          <NewsletterForm source="podnozje" tone="dark" />
        </section>
        <nav aria-label="Podnožje" className="flex flex-wrap gap-x-5 gap-y-1 text-[15px]">
          {links.map((link) => (
            <Link key={link.href} href={link.href} className="inline-flex min-h-11 min-w-11 items-center text-white underline-offset-4 hover:underline">
              {link.label}
            </Link>
          ))}
          <a href={`mailto:${CONTACT_EMAIL}`} className="inline-flex min-h-11 items-center text-white underline-offset-4 hover:underline">
            {common.footer.contact}: {CONTACT_EMAIL}
          </a>
          <CookieSettingsButton />
          <a
            href={SOCIAL_PROFILES.facebook}
            target="_blank"
            rel="me noopener noreferrer"
            aria-label={common.footer.facebookLabel}
            className="inline-flex min-h-11 items-center font-semibold text-butter underline-offset-4 hover:underline"
          >
            {common.footer.facebook}
          </a>
        </nav>
      </div>
    </footer>
  );
}

/** Okvir obične stranice: zaglavlje, sadržaj, podnožje. */
export function PageShell({
  children,
  width = "narrow",
  headerTone,
}: {
  children: React.ReactNode;
  width?: "narrow" | "wide";
  headerTone?: "vanilla" | "butter";
}) {
  return (
    <>
      <SiteHeader tone={headerTone} />
      <main className={cn("mx-auto w-full flex-1 px-5 pb-16 pt-6", width === "narrow" ? "max-w-xl" : "max-w-5xl")}>
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
