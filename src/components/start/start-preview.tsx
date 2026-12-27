/* eslint-disable @next/next/no-img-element -- statične slike već su pripremljene u veličini u kojoj se prikazuju (WebP) */
import { AttributedLink } from "@/components/attributed-link";
import { FREE_EXAMPLE_HREF } from "@/components/examples/free-example";
import { CameraIcon } from "@/components/icons";
import { examplePet } from "@/lib/examples";
import { fill } from "@/lib/text";
import { start } from "@/messages/hr/start";

const t = start.preview;

const frame = "relative mx-auto block w-full max-w-md pb-9 md:max-w-none md:pb-6";
const picture = "aspect-[4/3] w-full rounded-[2rem] md:aspect-[7/8] md:rounded-[2.75rem]";
const caption =
  "absolute left-3 flex max-w-[92%] flex-col items-start gap-0.5 rounded-3xl bg-white px-4 pb-3 pt-2.5 shadow-[0_18px_40px_-18px_rgba(51,36,43,0.45)] md:-left-6 lg:-left-8 lg:gap-1 lg:px-6 lg:pb-4 lg:pt-3";
const nameClass = "line-clamp-2 font-display text-2xl font-extrabold leading-tight [overflow-wrap:anywhere] lg:text-4xl";

/**
 * Slika uz pitanje „Kako se zvao tvoj ljubimac?”, na naslovnici i na početku izrade (odluka vlasnika
 * 27. 12. 2026.). Dok ime nije upisano, pokazuje primjer spomena i vodi na njega; čim se ime upiše,
 * isti okvir postaje mjesto za posjetiteljevu fotografiju. Ime ostaje u pregledniku.
 */
export function StartPreview({ name }: { name: string }) {
  const shown = name.trim();
  if (shown !== "") {
    // Ponavlja ono što je u polju, pa ga čitač zaslona preskače.
    return (
      <div aria-hidden="true" className={frame}>
        <div
          className={`${picture} flex flex-col items-center justify-center gap-2 border-4 border-dashed border-sun bg-vanilla pt-12 text-terracotta-deep md:pb-16 md:pt-0`}
        >
          <CameraIcon size={56} />
          <span className="font-bold">{t.photo}</span>
        </div>
        {/* Na mobitelu gore, odmah ispod polja, da se ime vidi dok se upisuje. */}
        <div className={`${caption} -top-3 md:bottom-0 md:top-auto`}>
          <span className={nameClass}>{shown}</span>
          <span className="mt-1 h-2.5 w-44 max-w-full rounded-full bg-line" />
          <span className="mt-1 h-2.5 w-28 max-w-full rounded-full bg-line" />
        </div>
      </div>
    );
  }
  const pet = examplePet("medo");
  return (
    <AttributedLink href={FREE_EXAMPLE_HREF} aria-label={fill(t.exampleAria, { name: pet.name })} className={`${frame} text-plum no-underline`}>
      <img
        src="/primjeri/memorijali/medo.webp"
        srcSet="/primjeri/memorijali/medo-800.webp 800w, /primjeri/memorijali/medo.webp 1200w"
        sizes="(min-width: 768px) 690px, 92vw"
        width={1200}
        height={900}
        alt=""
        fetchPriority="high"
        decoding="async"
        className={`${picture} object-cover object-[52%_60%]`}
      />
      <span className={`${caption} bottom-0`}>
        <span className={nameClass}>{pet.name}</span>
        <span className="text-[14px] leading-snug lg:text-base">„{pet.dedication}”</span>
        <span className="text-[13px] text-plum-soft underline underline-offset-4">{t.example}</span>
      </span>
    </AttributedLink>
  );
}
