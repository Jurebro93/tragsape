"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { copyText } from "@/lib/tools/copy";
import { adminPanel } from "@/messages/hr/admin-panel";

const t = adminPanel.system.code;

/** Javni ključ poslužitelja s gumbom za kopiranje; tekst se može i ručno označiti. */
export function CopyKey({ value }: { value: string }) {
  const [message, setMessage] = useState("");
  return (
    <div className="flex flex-col gap-2">
      <code className="select-all rounded-2xl border-2 border-line bg-vanilla px-3 py-2.5 text-sm [overflow-wrap:anywhere]">{value}</code>
      <Button
        variant="secondary"
        size="md"
        className="self-start"
        onClick={async () => setMessage((await copyText(navigator.clipboard, value)) ? t.copied : t.notCopied)}
      >
        {t.copy}
      </Button>
      <p role="status" className="text-[15px]">
        {message}
      </p>
    </div>
  );
}
