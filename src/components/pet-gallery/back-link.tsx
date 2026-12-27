import Link from "next/link";
import { ArrowRightIcon } from "@/components/icons";
import { petGallery } from "@/messages/hr/pet-gallery";

/** Povratak na sve ljubimce, iznad naslova. */
export function BackLink() {
  return (
    <Link href="/pokazi-ljubimca" className="inline-flex min-h-11 items-center gap-2 font-bold text-teal-deep underline-offset-4 hover:underline">
      <ArrowRightIcon size={18} className="rotate-180" />
      {petGallery.photo.back}
    </Link>
  );
}
