"use client";

import { useActionState, useEffect, useRef } from "react";
import type { WithdrawState } from "@/app/pokazi-ljubimca/povuci/actions";
import { Button } from "@/components/ui/button";
import { keepValues } from "@/lib/keep-values";
import { petPhotos } from "@/messages/hr/pet-photos";

const t = petPhotos.withdraw;

/** Naslov i uputa prije povlačenja; stoje i dok se poveznica čita iz adrese. */
export function WithdrawIntro() {
  return (
    <>
      <h1 className="text-4xl font-extrabold leading-tight">{t.title}</h1>
      <p className="text-lg leading-relaxed">{t.body}</p>
    </>
  );
}

/** Gumb koji povlači fotografiju po ključu iz e-maila, i ishod na istom mjestu. */
export function WithdrawForm({
  token,
  action,
}: {
  token: string;
  action: (state: WithdrawState, formData: FormData) => Promise<WithdrawState>;
}) {
  const [state, dispatch, pending] = useActionState<WithdrawState, FormData>(action, { status: token ? "idle" : "invalid" });
  const outcome = useRef<HTMLHeadingElement>(null);

  // Gumb nestaje, pa fokus prelazi na naslov ishoda.
  useEffect(() => {
    outcome.current?.focus({ preventScroll: true });
  }, [state]);

  if (state.status === "idle" || state.status === "failed") {
    return (
      <>
        <WithdrawIntro />
        <form action={dispatch} onSubmit={keepValues(dispatch)} className="flex flex-col items-start gap-3">
          <input type="hidden" name="kljuc" value={token} />
          <Button type="submit" disabled={pending}>
            {pending ? t.pending : t.button}
          </Button>
          {state.status === "failed" && !pending ? (
            <p role="alert" className="font-medium text-danger">
              {t.failed}
            </p>
          ) : null}
        </form>
      </>
    );
  }
  const invalid = state.status === "invalid";
  return (
    <>
      <h1 ref={outcome} tabIndex={-1} className="text-4xl font-extrabold leading-tight outline-none">
        {invalid ? t.invalidTitle : t.doneTitle}
      </h1>
      <p className="text-lg leading-relaxed">{invalid ? t.invalid : state.status === "posted" ? t.donePosted : t.done}</p>
    </>
  );
}
