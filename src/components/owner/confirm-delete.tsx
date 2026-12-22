"use client";

import { useActionState, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { owner } from "@/messages/hr/owner";
import { ResetWhenHidden } from "./reset-when-hidden";
import { idleState, type FormAction } from "./types";

type Props = {
  action: FormAction;
  question: string;
  label?: string;
  yes?: string;
  /** Uz usku stavku (fotografija) prvi gumb je ikona, a `label` ostaje njezin naziv za čitač zaslona. */
  icon?: ReactNode;
};

function Confirm({ action, question, label = owner.remove.action, yes = owner.remove.yes, icon }: Props) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(action, idleState);
  if (!open && icon) {
    return (
      <button
        type="button"
        aria-label={label}
        onClick={() => setOpen(true)}
        className="flex size-11 shrink-0 items-center justify-center rounded-full text-plum-soft hover:bg-butter hover:text-plum"
      >
        {icon}
      </button>
    );
  }
  if (!open) {
    return (
      <Button variant="quiet" className="text-danger! hover:text-danger!" onClick={() => setOpen(true)}>
        {label}
      </Button>
    );
  }
  // U uskoj stavci gumbi stoje jedan ispod drugoga, preko cijele širine.
  const narrow = icon ? "w-full px-2!" : "";
  return (
    <form action={formAction} className={`flex w-full flex-col gap-3 rounded-2xl bg-butter ${icon ? "p-2.5" : "p-3.5"}`}>
      <p className="text-[15px] font-medium [overflow-wrap:anywhere]">{question}</p>
      {state.error ? (
        <p className="text-sm font-medium text-danger" role="alert">
          {state.error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="md" disabled={pending} className={`bg-danger! hover:bg-danger! ${narrow}`}>
          {yes}
        </Button>
        <Button variant="secondary" size="md" className={narrow} autoFocus onClick={() => setOpen(false)}>
          {owner.cancel}
        </Button>
      </div>
    </form>
  );
}

/**
 * Brisanje u dva koraka: prvi dodir samo pita, drugi briše. Nakon uspjeha stranica se osvježi
 * i stavka nestane zajedno s ovim obrascem. Otvorena potvrda ne ostaje otvorena nakon odlaska
 * sa stranice.
 */
export function ConfirmDelete(props: Props) {
  return (
    <ResetWhenHidden>
      <Confirm {...props} />
    </ResetWhenHidden>
  );
}
