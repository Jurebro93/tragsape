"use client";

/* eslint-disable @next/next/no-img-element -- slika je već smanjena; `next/image` bi je na našem poslužitelju obrađivao ponovno */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AttributedLink } from "@/components/attributed-link";
import { CameraIcon } from "@/components/icons";
import { Button, buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { GALLERY_PAGE_SIZE, type GalleryPhoto } from "@/lib/pet-gallery";
import { plural } from "@/lib/text";
import { petGallery } from "@/messages/hr/pet-gallery";
import { petPhotos } from "@/messages/hr/pet-photos";
import { cardRatio, estimateSpans, rowSpan } from "./gallery-logic";
import { CARD, PhotoCard, Tag } from "./photo-card";

const t = petGallery.list;
const example = petPhotos.page.example;

/** S manje fotografija galerija izgleda prazno, pa na početku stoji Jacky. */
const FEW = 6;

/** Jedno mjesto u mreži: na računalu zauzima onoliko redaka koliko je kartica visoka, na mobitelu je obična stavka. */
function Cell({ spans, children }: { spans: { two: number; three: number }; children: ReactNode }) {
  const cell = useRef<HTMLLIElement>(null);
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const [outer, inner] = [cell.current, card.current];
    if (!outer || !inner) return;
    const observer = new ResizeObserver(() => outer.style.setProperty("--redci", String(rowSpan(inner.offsetHeight))));
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);
  return (
    <li
      ref={cell}
      style={{ "--dva": spans.two, "--tri": spans.three } as CSSProperties}
      className="min-w-0 pb-6 md:pb-0 md:[grid-row-end:span_var(--redci,var(--dva))] lg:[grid-row-end:span_var(--redci,var(--tri))]"
    >
      <div ref={card}>{children}</div>
    </li>
  );
}

/** Jacky, pas vlasnika stranice. Stoji izvan galerije, pa nema reakcija ni svoje stranice. */
function ExampleCard({ eager }: { eager: boolean }) {
  return (
    <article className={cn(CARD, "pb-5")}>
      <img
        src="/primjeri/pravi/jacky.webp"
        alt={example.alt}
        width={900}
        height={900}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : undefined}
        decoding="async"
        className="aspect-square w-full bg-line object-cover"
      />
      <div className="flex flex-col gap-1 px-5 pt-4">
        <h3 className="text-2xl font-extrabold leading-tight">{example.name}</h3>
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px] text-plum-soft">
          {example.details}
          <Tag>{t.first}</Tag>
        </p>
        <p className="mt-1 leading-snug">{example.sentence}</p>
      </div>
    </article>
  );
}

function InviteCard() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[28px] border-2 border-dashed border-teal bg-mint px-5 py-10 text-center">
      <CameraIcon size={40} className="text-teal" />
      <h3 className="text-2xl font-extrabold leading-tight">{t.invite.title}</h3>
      <p className="leading-snug">{t.invite.body}</p>
      <AttributedLink href="/pokazi-ljubimca/objavi" className={buttonClass("secondary", "md", "mt-1")}>
        {petPhotos.page.action}
      </AttributedLink>
    </div>
  );
}

async function fetchMore(before: number): Promise<GalleryPhoto[] | null> {
  try {
    const response = await fetch(`/api/pokazi-ljubimca/popis?prije=${before}`, { signal: AbortSignal.timeout(20_000) });
    const { photos } = (await response.json()) as { photos?: GalleryPhoto[] };
    return response.ok && Array.isArray(photos) ? photos : null;
  } catch {
    return null;
  }
}

/**
 * Fotografije od najnovije. Prvi dio stiže u HTML-u, ostale na „Prikaži još”. Dok ih je malo, prvi je Jacky; kad
 * ih je dovoljno, stoji na kraju popisa, gdje mu je po redu i mjesto. Iza svih je poziv na objavu.
 */
export function GalleryGrid({ initial }: { initial: GalleryPhoto[] }) {
  const [older, setOlder] = useState<GalleryPhoto[]>([]);
  const [end, setEnd] = useState(false);
  const [status, setStatus] = useState<"idle" | "busy" | "failed">("idle");
  const [loaded, setLoaded] = useState<{ first: number; count: number } | null>(null);
  const list = useRef<HTMLUListElement>(null);

  const known = new Set(initial.map((photo) => photo.no));
  const photos = [...initial, ...older.filter((photo) => !known.has(photo.no))];
  const few = photos.length < FEW;
  const more = initial.length >= GALLERY_PAGE_SIZE && !end;

  // Gumb se nakon učitavanja pomakne ili nestane, pa fokus prelazi na prvu novu fotografiju.
  useEffect(() => {
    if (loaded) list.current?.querySelector<HTMLElement>(`[data-foto="${loaded.first}"]`)?.focus({ preventScroll: true });
  }, [loaded]);

  async function showMore() {
    if (status === "busy") return;
    setStatus("busy");
    const next = await fetchMore(photos[photos.length - 1].no);
    if (!next) {
      setStatus("failed");
      return;
    }
    setStatus("idle");
    setEnd(next.length < GALLERY_PAGE_SIZE);
    if (next.length > 0) {
      setOlder((current) => [...current, ...next]);
      setLoaded({ first: next[0].no, count: next.length });
    }
  }

  const jacky = (
    <Cell key="jacky" spans={estimateSpans({ ratio: 1, name: example.name, sentence: example.sentence, extra: 72 })}>
      <ExampleCard eager={few} />
    </Cell>
  );
  return (
    <div className="flex flex-col items-center gap-6">
      <ul
        ref={list}
        aria-label={t.label}
        className={cn(
          "w-full self-start md:grid md:auto-rows-[8px] md:grid-flow-row-dense md:grid-cols-2 md:gap-x-6",
          photos.length === 0 ? "md:max-w-3xl" : "lg:grid-cols-3",
        )}
      >
        {few ? jacky : null}
        {photos.map((photo, index) => (
          <Cell key={photo.no} spans={estimateSpans({ ratio: cardRatio(photo), name: photo.petName, sentence: photo.sentence, extra: 174 })}>
            <PhotoCard photo={photo} eager={index === 0} />
          </Cell>
        ))}
        {few || more ? null : jacky}
        {more ? null : (
          <Cell key="poziv" spans={estimateSpans({ ratio: 1000, name: "", sentence: "", extra: 304 })}>
            <InviteCard />
          </Cell>
        )}
      </ul>
      {more ? (
        <Button variant="secondary" onClick={showMore} aria-disabled={status === "busy" || undefined} className="w-full sm:w-auto sm:px-10">
          {status === "busy" ? t.loading : t.more}
        </Button>
      ) : null}
      <p role="status" className={status === "failed" ? "font-medium text-danger" : "sr-only"}>
        {status === "failed" ? t.failed : loaded ? plural(loaded.count, t.loaded) : ""}
      </p>
    </div>
  );
}
