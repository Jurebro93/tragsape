"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resendConfirmationAction, type ResendState } from "@/app/spomen/actions";
import { keepValues } from "@/lib/keep-values";
import { fill } from "@/lib/text";
import { memorial as messages } from "@/messages/hr/memorial";

const t = messages.ownerBar.resend;

function message(state: ResendState): string | null {
  if (!state) {
    return null;
  }
  return state.status === "sent" ? fill(t.sent, { email: state.email }) : t[state.status];
}

/** Gumb u vlasnikovoj traci dok adresa nije potvrđena. Učestalost ograničava poslužitelj. */
export function ResendConfirmation() {
  const [state, action, pending] = useActionState<ResendState, FormData>(resendConfirmationAction, null);
  const text = message(state);
  return (
    <form action={action} onSubmit={keepValues(action)} className="flex w-full flex-col gap-1">
      <button
        type="submit"
        disabled={pending || state?.status === "sent"}
        className="min-h-11 self-start text-left font-bold text-butter underline underline-offset-4 disabled:opacity-70"
      >
        {pending ? t.sending : t.action}
      </button>
      {text ? (
        <p role="status" className="text-[15px] [overflow-wrap:anywhere]">
          {text}{" "}
          {state?.status === "existing" ? (
            <Link href="/prijava" className="font-bold text-butter">
              {t.signIn}
            </Link>
          ) : null}
        </p>
      ) : null}
    </form>
  );
}
