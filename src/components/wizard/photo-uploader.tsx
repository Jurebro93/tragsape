"use client";

/* eslint-disable @next/next/no-img-element -- slike poslužuje vlastita ruta koja provjerava pristup */
import type { Route } from "next";
import Link from "next/link";
import { useRef, useState } from "react";
import { deletePhotoAction, setCoverAction, setPhotoCaptionAction, setPhotoOrderAction } from "@/app/izradi/actions";
import { ArrowRightIcon, CameraIcon, TrashIcon } from "@/components/icons";
import { ConfirmDelete } from "@/components/owner/confirm-delete";
import {
  groupFailures,
  inOrder,
  insertUploaded,
  movePhoto,
  runUploadQueue,
  type SendResult,
} from "@/components/owner/photo-queue";
import { idleState, type ActionState } from "@/components/owner/types";
import { buttonClass } from "@/components/ui/button";
import { PAID_PHOTO_LIMIT, photoUrl, type Photo } from "@/lib/memorial";
import { fill } from "@/lib/text";
import { wizard } from "@/messages/hr/wizard";

const MAX_EDGE = 2000;
/** Ista granica kao na poslužitelju (`MAX_UPLOAD_BYTES`): preveliko se ne šalje uzalud preko mobilne mreže. */
const MAX_BYTES = 12 * 1024 * 1024;
const text = wizard.story.photos;
/** Zahtjev nije stigao do poslužitelja (npr. prekid veze). */
const FAILED = { ok: false as const, error: wizard.story.saveError };

/**
 * Smanjuje fotografiju u pregledniku prije slanja: brže učitavanje na mobilnoj mreži.
 * Ako preglednik ne može pročitati sliku, šalje se izvornik i odlučuje poslužitelj.
 */
async function downscale(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 1_500_000 && file.type === "image/jpeg") {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (context) {
      // JPEG nema prozirnost: bez podloge bi prozirni dijelovi (izrezan ljubimac) postali crni.
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    }
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
    return blob ?? file;
  } catch {
    return file;
  }
}

const errorText: Record<string, string> = {
  limit: text.errorLimit,
  type: text.errorType,
  size: text.errorSize,
  rate: text.errorRate,
};

type Uploaded = { photo: Photo; isCover: boolean };

async function sendPhoto(memorialId: string, file: File): Promise<SendResult<Uploaded>> {
  const image = await downscale(file);
  if (image.size > MAX_BYTES) {
    return { error: "size" };
  }
  const body = new FormData();
  body.set("memorialId", memorialId);
  body.set("file", image, "fotografija.jpg");
  const response = await fetch("/api/fotografije", { method: "POST", body });
  const data = (await response.json().catch(() => ({}))) as { photo?: Photo; isCover?: boolean; error?: string };
  if (!response.ok || !data.photo) {
    return { error: data.error ?? "generic" };
  }
  return { added: { photo: data.photo, isCover: data.isCover === true } };
}

/** Na rubu ostaje dostupan tipkovnici (`aria-disabled`), da fokus ne nestane kad fotografija stigne na kraj. */
function MoveButton({ label, back = false, atEdge, onMove }: { label: string; back?: boolean; atEdge: boolean; onMove: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={atEdge}
      onClick={(event) => {
        if (atEdge) {
          return;
        }
        const button = event.currentTarget;
        onMove();
        // Fotografija je već na novom mjestu; u dugoj galeriji ono zna biti izvan zaslona.
        requestAnimationFrame(() => button.closest("li")?.scrollIntoView({ block: "nearest" }));
      }}
      className="flex size-11 shrink-0 items-center justify-center rounded-full text-plum hover:bg-butter aria-disabled:cursor-not-allowed aria-disabled:opacity-35 aria-disabled:hover:bg-transparent"
    >
      <ArrowRightIcon size={18} className={back ? "rotate-180" : undefined} />
    </button>
  );
}

export function PhotoUploader({
  memorialId,
  initialPhotos,
  initialCoverId,
  limit,
  isPaid,
  onLater,
}: {
  memorialId: string;
  initialPhotos: Photo[];
  initialCoverId: string | null;
  limit: number;
  isPaid: boolean;
  /** Dok nema nijedne fotografije nudi se „dodat ću kasnije”; poziva se kad posjetitelj to odabere. */
  onLater?: () => void;
}) {
  const [photos, setPhotos] = useState(initialPhotos.filter((photo) => photo.kind === "photo"));
  const [coverId, setCoverId] = useState<string | null>(initialCoverId ?? initialPhotos[0]?.id ?? null);
  const [progress, setProgress] = useState<{ n: number; total: number } | null>(null);
  const [failed, setFailed] = useState<{ total: number; count: number; groups: ReturnType<typeof groupFailures> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Kratka obavijest samo za čitač zaslona; ostali promjenu vide. */
  const [note, setNote] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  // Zadnje stanje za radnje koje završavaju poslije crtanja (dva učitavanja, spremanje redoslijeda).
  const latest = useRef(photos);
  const order = useRef({ saved: photos.map((photo) => photo.id), saving: false, again: false, moved: false });
  const busy = progress !== null;

  /** Jedini put do popisa: izmjena mimo `latest` nestala bi pri prvom sljedećem pomaku ili učitavanju. */
  function change(next: (current: Photo[]) => Photo[]): Photo[] {
    latest.current = next(latest.current);
    setPhotos(latest.current);
    return latest.current;
  }

  /**
   * Sprema trenutni redoslijed. Brzi uzastopni pomaci spajaju se: dok jedno spremanje traje, čeka samo zadnji.
   * Nakon učitavanja se šalju samo nove (`added`): obrazac zna biti stariji od baze, pa bi cijeli popis
   * vratio redoslijed koji je u međuvremenu promijenio suradnik ili drugi uređaj.
   */
  async function saveOrder(added?: string[]) {
    const state = order.current;
    if (state.saving) {
      state.again = true;
      return;
    }
    state.saving = true;
    let newest = added;
    do {
      state.again = false;
      const ids = latest.current.map((photo) => photo.id);
      const result = await setPhotoOrderAction(memorialId, newest ?? ids, newest !== undefined).catch(() => ({
        ok: false as const,
        error: text.errorOrder,
      }));
      // Pomak dok se ovo spremalo traži cijeli redoslijed.
      newest = undefined;
      if (result.ok) {
        state.saved = ids;
      } else if (!state.again) {
        change((current) => inOrder(current, state.saved));
        setError(result.error);
      }
    } while (state.again);
    state.saving = false;
  }

  function move(photoId: string, step: -1 | 1) {
    setError(null);
    order.current.moved = true;
    const next = change((current) => movePhoto(current, photoId, step));
    setNote(fill(text.moved, { n: next.findIndex((photo) => photo.id === photoId) + 1, total: next.length }));
    void saveOrder();
  }

  async function upload(list: FileList | null) {
    const files = Array.from(list ?? []);
    const total = files.length;
    if (total === 0) {
      return;
    }
    setError(null);
    setFailed(null);
    setProgress({ n: 1, total });
    order.current.moved = false;
    const batch = new Map<string, number>();
    const failures = await runUploadQueue<File, Uploaded>({
      items: files,
      room: () => limit - latest.current.length,
      firstAlone: latest.current.length === 0,
      send: (file) => sendPhoto(memorialId, file),
      onAdded: ({ photo, isCover }, index) => {
        batch.set(photo.id, index);
        change((current) => insertUploaded(current, photo, batch));
        if (isCover) {
          setCoverId(photo.id);
        }
      },
      onProgress: (settled) => setProgress({ n: Math.min(settled + 1, total), total }),
    });
    if (batch.size > 1) {
      // Dvije istodobne u bazu stižu bilo kojim redom; ostaje onaj kojim su odabrane. Tko je za to vrijeme
      // sam pomicao fotografije, sprema cijeli redoslijed koji vidi.
      const added = latest.current.filter((photo) => batch.has(photo.id)).map((photo) => photo.id);
      await saveOrder(order.current.moved ? undefined : added);
    }
    if (failures.length > 0) {
      setFailed({
        total,
        count: failures.length,
        groups: groupFailures(
          failures.map((failure) => ({ ...failure, error: errorText[failure.error] ?? text.errorGeneric })),
          files.map((file, index) => file.name || fill(text.alt, { n: index + 1 })),
        ),
      });
    }
    setNote(fill(text.uploaded, { n: total - failures.length, total }));
    setProgress(null);
    if (input.current) {
      input.current.value = "";
    }
  }

  async function makeCover(photoId: string) {
    const previous = coverId;
    setCoverId(photoId);
    const result = await setCoverAction(memorialId, photoId).catch(() => FAILED);
    if (!result.ok) {
      setCoverId(previous);
      setError(result.error);
    }
  }

  async function remove(photoId: string): Promise<ActionState> {
    const result = await deletePhotoAction(memorialId, photoId).catch(() => FAILED);
    if (!result.ok) {
      return { error: result.error };
    }
    change((current) => current.filter((photo) => photo.id !== photoId));
    setCoverId(result.coverId);
    setNote(text.removed);
    // Gumb koji je imao fokus nestaje s fotografijom.
    box.current?.focus({ preventScroll: true });
    return idleState;
  }

  const full = photos.length >= limit;
  // Naslovna je na spomenu uvijek na vrhu, pa redoslijed ima smisla tek kad uz nju stoje barem dvije.
  const sortable = photos.length > 2;

  return (
    <div ref={box} tabIndex={-1} className="flex flex-col gap-3 outline-none">
      <p className="text-sm text-plum-soft">{fill(isPaid ? text.hintPaid : text.hintFree, { n: limit })}</p>
      {sortable ? <p className="text-sm text-plum-soft">{text.orderHint}</p> : null}
      {photos.length > 0 ? (
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {photos.map((photo, index) => {
            const isCover = photo.id === coverId;
            const alt = fill(text.alt, { n: index + 1 });
            return (
              <li key={photo.id} className="flex flex-col gap-1.5">
                <div className="relative overflow-hidden rounded-2xl bg-mint">
                  <img
                    src={photoUrl(photo.id, "thumb")}
                    alt={alt}
                    className="aspect-square w-full object-cover"
                  />
                  {isCover ? (
                    <span className="absolute left-2 top-2 rounded-full bg-plum px-2.5 py-1 text-xs font-bold text-white">
                      {text.cover}
                    </span>
                  ) : null}
                </div>
                {isPaid ? (
                  <input
                    defaultValue={photo.caption ?? ""}
                    maxLength={200}
                    aria-label={fill(text.caption, { n: index + 1 })}
                    placeholder={text.captionPlaceholder}
                    className="min-h-11 w-full rounded-xl border-2 border-line bg-white px-3 text-sm focus:border-teal focus:outline-none"
                    onBlur={(event) => {
                      const value = event.target.value;
                      if (value !== (photo.caption ?? "")) {
                        void setPhotoCaptionAction(memorialId, photo.id, value).catch(() => FAILED).then((result) => {
                          if (!result.ok) {
                            setError(result.error);
                          } else {
                            change((current) =>
                              current.map((item) => (item.id === photo.id ? { ...item, caption: value.trim() || null } : item)),
                            );
                          }
                        });
                      }
                    }}
                  />
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-y-1.5">
                  <span className="flex">
                    {sortable ? (
                      <>
                        <MoveButton label={`${text.moveEarlier}: ${alt}`} back atEdge={index === 0} onMove={() => move(photo.id, -1)} />
                        <MoveButton
                          label={`${text.moveLater}: ${alt}`}
                          atEdge={index === photos.length - 1}
                          onMove={() => move(photo.id, 1)}
                        />
                      </>
                    ) : null}
                  </span>
                  <ConfirmDelete
                    action={() => remove(photo.id)}
                    question={text.removeQuestion}
                    label={`${text.remove}: ${alt}`}
                    icon={<TrashIcon size={18} />}
                  />
                </div>
                {isCover ? null : (
                  <button
                    type="button"
                    onClick={() => makeCover(photo.id)}
                    className="min-h-11 text-left text-sm font-semibold text-teal underline underline-offset-4"
                  >
                    {text.makeCover}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        id="photo-input"
        disabled={busy || full}
        onChange={(event) => upload(event.target.files)}
      />
      <label
        htmlFor="photo-input"
        className={buttonClass("secondary", "lg", busy || full ? "pointer-events-none opacity-60" : "cursor-pointer")}
      >
        <CameraIcon />
        {progress === null ? text.add : progress.total === 1 ? text.uploading : fill(text.uploadingMany, progress)}
      </label>
      <p className="sr-only" role="status">
        {progress && progress.total > 1 ? fill(text.uploadingMany, progress) : note}
      </p>
      {failed ? (
        <div className="flex flex-col gap-2 rounded-2xl bg-butter p-3.5 text-sm" role="alert">
          <p className="font-bold">{fill(text.notUploaded, { n: failed.count, total: failed.total })}</p>
          {failed.groups.map((group) => (
            <div key={group.error} className="flex flex-col gap-0.5">
              <p className="font-medium text-danger">{group.error}</p>
              <ul className="list-disc pl-5 [overflow-wrap:anywhere]">
                {group.names.map((name, index) => (
                  <li key={index}>{name}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
      {full ? (
        // Granica je dosegnuta: mirno objašnjenje umjesto nijemog zasivljenog gumba. Bez cijene; ona je na pregledu.
        <div className="flex flex-col gap-1 text-sm text-plum-soft" role="status">
          <p>{isPaid ? text.fullPaid : fill(text.fullFree, { max: PAID_PHOTO_LIMIT })}</p>
          {isPaid ? null : (
            <Link href={"/primjer" as Route} className="min-h-11 content-center self-start text-[15px] font-semibold">
              {text.fullFreeLink}
            </Link>
          )}
        </div>
      ) : null}
      {onLater && photos.length === 0 && !busy ? (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={onLater}
            className="min-h-11 self-start text-left text-[15px] font-bold text-teal underline underline-offset-4"
          >
            {text.later}
          </button>
          <p className="text-sm text-plum-soft">{text.laterNote}</p>
        </div>
      ) : null}
      {error ? (
        <p className="text-sm font-medium text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
