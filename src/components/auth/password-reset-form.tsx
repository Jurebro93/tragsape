"use client";

import Link from "next/link";
import { useActionState } from "react";
import { completePasswordResetAction, requestPasswordResetAction, type ResetState } from "@/app/prijava/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { keepValues } from "@/lib/keep-values";
import { PASSWORD_MIN } from "@/lib/password";
import { withNextPath } from "@/lib/site-path";
import { fill } from "@/lib/text";
import { auth } from "@/messages/hr/auth";

const initial: ResetState = { step: "email", email: "", error: null };
const t = auth.reset;

/** Zaboravljena lozinka: e-mail, zatim kod iz e-maila i nova lozinka. */
export function PasswordResetForm({ next }: { next: string }) {
  const [requested, requestAction, requesting] = useActionState(requestPasswordResetAction, initial);
  const [completed, completeAction, completing] = useActionState(completePasswordResetAction, requested);
  const state = requested.step === "code" ? { ...requested, error: completed.error } : requested;

  if (state.step === "email") {
    return (
      <form action={requestAction} onSubmit={keepValues(requestAction)} className="flex flex-col gap-4">
        <Field label={auth.signIn.emailLabel} htmlFor="email" error={state.error}>
          <Input
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            required
            defaultValue={state.email}
            placeholder={auth.signIn.emailPlaceholder}
          />
        </Field>
        <Button type="submit" disabled={requesting}>
          {requesting ? t.sending : t.send}
        </Button>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[15px]">{fill(t.sentTo, { email: state.email })}</p>
      <form action={completeAction} onSubmit={keepValues(completeAction)} className="flex flex-col gap-4">
        <input type="hidden" name="email" value={state.email} />
        <input type="hidden" name="next" value={next} />
        <input type="text" name="username" autoComplete="username" value={state.email} readOnly hidden />
        <Field label={t.codeLabel} htmlFor="code" hint={auth.code.spamHint}>
          <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7} required />
        </Field>
        <Field label={t.passwordLabel} htmlFor="password" hint={t.passwordHint}>
          <Input id="password" name="password" type="password" autoComplete="new-password" minLength={PASSWORD_MIN} required />
        </Field>
        <Field label={t.repeatLabel} htmlFor="repeat" error={state.error}>
          <Input id="repeat" name="repeat" type="password" autoComplete="new-password" minLength={PASSWORD_MIN} required />
        </Field>
        <Button type="submit" disabled={completing}>
          {completing ? t.submitting : t.submit}
        </Button>
      </form>
      <Link href={withNextPath("/prijava/nova-lozinka", next)} className="inline-flex min-h-11 items-center self-start text-[15px] font-bold text-teal underline underline-offset-4">
        {t.otherEmail}
      </Link>
    </div>
  );
}
