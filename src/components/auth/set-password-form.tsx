"use client";

import { useActionState } from "react";
import { setPasswordAction, type SetPasswordState } from "@/app/moji-ljubimci/racun/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { PASSWORD_MIN } from "@/lib/password";
import { auth } from "@/messages/hr/auth";

const initial: SetPasswordState = { step: "password", error: null, saved: false };
const t = auth.setPassword;

/** Postavljanje ili promjena lozinke u računu; po potrebi traži kod iz e-maila. */
export function SetPasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState(setPasswordAction, initial);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="step" value={state.step} />
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      {state.saved ? (
        <p role="status" className="rounded-2xl bg-mint px-4 py-3 text-[15px] font-medium">
          {t.saved}
        </p>
      ) : null}
      {state.step === "nonce" ? (
        <>
          <p className="rounded-2xl bg-butter px-4 py-3 text-[15px] font-medium">{t.nonceSent}</p>
          <Field label={t.nonceLabel} htmlFor="nonce" hint={auth.code.spamHint}>
            <Input id="nonce" name="nonce" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7} required />
          </Field>
        </>
      ) : null}
      <Field label={t.passwordLabel} htmlFor="new-password" hint={auth.reset.passwordHint}>
        <Input id="new-password" name="password" type="password" autoComplete="new-password" minLength={PASSWORD_MIN} required />
      </Field>
      <Field label={t.repeatLabel} htmlFor="repeat-password" error={state.error}>
        <Input id="repeat-password" name="repeat" type="password" autoComplete="new-password" minLength={PASSWORD_MIN} required />
      </Field>
      <Button type="submit" variant="secondary" size="md" disabled={pending} className="self-start">
        {pending ? t.submitting : t.submit}
      </Button>
    </form>
  );
}
