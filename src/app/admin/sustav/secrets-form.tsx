"use client";

import { useActionState } from "react";
import { saveSecretsAction } from "@/app/admin/sustav/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { keepValues } from "@/lib/keep-values";

/** Polja su lozinke i prazna nakon spremanja: tajna se nikad ne prikazuje ni ne vraća u preglednik. */
export function SecretsForm() {
  const [state, action, pending] = useActionState(saveSecretsAction, { message: null, ok: false });
  return (
    <form action={action} onSubmit={keepValues(action)} className="flex flex-col gap-4" autoComplete="off">
      <Field label="Stripe Secret key" htmlFor="stripe-secret" hint="Počinje sa sk_live_ ili rk_live_ (testni: sk_test_, rk_test_)." optional>
        <Input id="stripe-secret" name="STRIPE_SECRET_KEY" type="password" autoComplete="off" spellCheck={false} />
      </Field>
      <Field label="Stripe Webhook secret" htmlFor="stripe-webhook" hint="Počinje sa whsec_. Webhook i ključ moraju biti iz istog načina (live ili test)." optional>
        <Input id="stripe-webhook" name="STRIPE_WEBHOOK_SECRET" type="password" autoComplete="off" spellCheck={false} />
      </Field>
      <Button type="submit" size="md" disabled={pending} className="self-start">
        {pending ? "Spremam…" : "Spremi ključeve"}
      </Button>
      {state.message ? (
        <p className={state.ok ? "text-[15px]" : "text-[15px] font-medium text-danger"} role="status">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
