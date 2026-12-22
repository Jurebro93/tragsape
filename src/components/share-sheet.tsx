"use client";

import { useId, useRef, useState } from "react";
import { ShareIcon } from "@/components/icons";
import { cn } from "@/lib/cn";
import { fill } from "@/lib/text";
import { share as t } from "@/messages/hr/share";

/**
 * Slike za dijeljenje koje pripadaju putanji kartice. Kartica spomena (`/kartica/{slug}/story`) ima i
 * oblik 4:5 za objavu na istoj adresi (`…/objava`); obje postoje samo za javne spomene, pa se bez
 * `imagePath` (spomen „samo s poveznicom”) ne nudi nijedna.
 */
export function shareImages(imagePath: string | undefined): { story: string; post: string | null } | null {
  if (!imagePath) {
    return null;
  }
  const card = /^(\/kartica\/[^/?#]+)\/story$/.exec(imagePath);
  return { story: imagePath, post: card ? `${card[1]}/objava` : null };
}

/**
 * Dijeljenje na jednom mjestu: WhatsApp, Viber, Facebook, Messenger (mobitel), slika za priču i objavu,
 * e-mail i kopiranje poveznice. Sve su obične poveznice, bez skripti društvenih mreža, pa se ništa
 * ne učitava dok posjetitelj sam ne klikne.
 */
export function ShareSheet({
  path,
  title,
  text,
  imagePath,
  label = t.button,
  variant = "pill",
  className,
}: {
  /** Putanja na ovoj stranici; bez nje dijeli se trenutna adresa bez upita. */
  path?: string;
  title: string;
  text: string;
  /** Slika za priču (npr. /kartica/{slug}/story); bez nje nema slika. Uz karticu spomena nudi se i objava 4:5. */
  imagePath?: string;
  label?: string;
  variant?: "pill" | "primary" | "secondary";
  className?: string;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState("");
  const [mobile, setMobile] = useState(false);
  const [canNative, setCanNative] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Adresa i mogućnosti uređaja poznate su tek u pregledniku, pa se čitaju pri otvaranju. */
  function open() {
    const current = path ? new URL(path, window.location.origin) : new URL(window.location.href);
    if (!path) current.search = "";
    current.hash = "";
    setUrl(current.toString());
    setMobile(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
    setCanNative(typeof navigator.share === "function");
    setStatus(null);
    dialog.current?.showModal();
  }

  const message = `${text}\n${url}`;
  const options: Array<{ key: string; label: string; href: string; mobileOnly?: boolean }> = [
    { key: "whatsapp", label: t.whatsapp, href: `https://wa.me/?text=${encodeURIComponent(message)}` },
    { key: "viber", label: t.viber, href: `viber://forward?text=${encodeURIComponent(message)}` },
    { key: "facebook", label: t.facebook, href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}` },
    { key: "messenger", label: t.messenger, href: `fb-messenger://share/?link=${encodeURIComponent(url)}`, mobileOnly: true },
    { key: "email", label: t.email, href: `mailto:?subject=${encodeURIComponent(title || t.emailSubject)}&body=${encodeURIComponent(message)}` },
  ];

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus(t.copied);
    } catch {
      setStatus(fill(t.copyFailed, { url }));
    }
  }

  const images = shareImages(imagePath);

  /** Slika se preuzima tek na klik: na mobitelu ide u sustavni izbornik, drugdje se sprema. */
  async function shareImage(source: string, kind: "story" | "post") {
    const filename = kind === "post" ? "trag-sape-objava.png" : "trag-sape.png";
    setBusy(true);
    setStatus(null);
    try {
      const response = await fetch(source);
      if (!response.ok) throw new Error(String(response.status));
      const blob = await response.blob();
      const file = new File([blob], filename, { type: blob.type || "image/png" });
      // Na mobitelu sustavni izbornik nudi i Instagram; drugdje se slika sprema.
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.clipboard?.writeText(url).catch(() => {});
        await navigator.share({ files: [file], text: message }).catch(() => {});
      } else {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        link.click();
        URL.revokeObjectURL(link.href);
        await navigator.clipboard?.writeText(url).catch(() => {});
        setStatus(kind === "post" ? t.postSaved : t.instagramSaved);
      }
    } catch {
      setStatus(t.instagramFailed);
    } finally {
      setBusy(false);
    }
  }

  async function native() {
    try {
      await navigator.share({ title, text, url });
    } catch {
      // Zatvoren izbornik nije greška.
    }
  }

  const trigger = {
    pill: "inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-[15px] font-bold text-plum hover:bg-vanilla",
    primary: "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-terracotta px-5 text-[15px] font-bold text-white hover:bg-terracotta-deep",
    secondary: "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border-2 border-plum bg-white px-4 text-[15px] font-bold text-plum hover:bg-butter",
  }[variant];
  const option = "flex min-h-12 items-center justify-center rounded-2xl border-2 border-line bg-white px-3 text-[15px] font-bold text-plum no-underline hover:bg-butter";

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-haspopup="dialog"
        className={cn(trigger, "cursor-pointer", className)}
      >
        <ShareIcon />
        {label}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={`${id}-naslov`}
        className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-3xl bg-vanilla p-0 text-plum backdrop:bg-plum/40"
      >
        <div className="flex flex-col gap-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 id={`${id}-naslov`} className="font-display text-xl font-extrabold">
              {t.title}
            </h2>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              aria-label={t.close}
              className="-mr-2 -mt-1 min-h-11 min-w-11 shrink-0 cursor-pointer rounded-full text-2xl leading-none hover:bg-butter"
            >
              ×
            </button>
          </div>
          <p className="rounded-2xl bg-white px-4 py-3 text-[15px] leading-relaxed text-plum-soft [overflow-wrap:anywhere]">{text}</p>
          <div className="grid grid-cols-2 gap-2">
            {options
              .filter((item) => !item.mobileOnly || mobile)
              .map((item) => (
                <a key={item.key} href={item.href} target="_blank" rel="noopener noreferrer" className={option}>
                  {item.label}
                </a>
              ))}
            {images ? (
              <button
                type="button"
                onClick={() => shareImage(images.story, "story")}
                disabled={busy}
                className={cn(option, "cursor-pointer disabled:opacity-60")}
              >
                {t.instagram}
              </button>
            ) : null}
            {images?.post ? (
              <button
                type="button"
                onClick={() => shareImage(images.post as string, "post")}
                disabled={busy}
                className={cn(option, "cursor-pointer disabled:opacity-60")}
              >
                {t.post}
              </button>
            ) : null}
            <button type="button" onClick={copy} className={cn(option, "cursor-pointer")}>
              {t.copy}
            </button>
            {canNative ? (
              <button type="button" onClick={native} className={cn(option, "col-span-2 cursor-pointer")}>
                {t.more}
              </button>
            ) : null}
          </div>
          {status ? (
            <p role="status" className="rounded-2xl bg-mint px-4 py-3 text-[15px] font-medium [overflow-wrap:anywhere]">
              {status}
            </p>
          ) : null}
        </div>
      </dialog>
    </>
  );
}
