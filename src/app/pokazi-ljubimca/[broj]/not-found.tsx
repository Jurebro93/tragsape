import { PawTrail } from "@/components/icons";
import { PageShell } from "@/components/site-chrome";
import { ButtonLink } from "@/components/ui/button";
import { petGallery } from "@/messages/hr/pet-gallery";

const t = petGallery.missing;

/** Fotografija se dijeli poveznicom i može se povući, pa posjetitelj s društvene mreže odavde ide na ostale ljubimce. */
export default function PhotoNotFound() {
  return (
    <PageShell>
      <div className="flex flex-col items-start gap-5 py-8">
        <PawTrail className="h-auto w-40 text-sun" />
        <h1 className="text-4xl font-extrabold leading-tight">{t.title}</h1>
        <p className="text-lg leading-relaxed text-plum-soft">{t.body}</p>
        <div className="flex w-full flex-col gap-3 sm:flex-row">
          <ButtonLink href="/pokazi-ljubimca">{petGallery.photo.back}</ButtonLink>
          <ButtonLink href="/pokazi-ljubimca/objavi" variant="secondary">
            {petGallery.photo.invite.action}
          </ButtonLink>
        </div>
      </div>
    </PageShell>
  );
}
