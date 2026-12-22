"use client";

import { useState } from "react";
import { ArrowRightIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/field";
import { fill } from "@/lib/text";
import { copyText, mayContinueAfterCopy } from "@/lib/tools/copy";
import { tools } from "@/messages/hr/tools";

const t = tools.common;

/**
 * Prijedlog teksta koji se može mijenjati i kopirati. Uz `maxLength` prikazuje brojač znakova
 * koji se osvježava dok se piše; polje ne prima više od dopuštenog.
 */
export function EditableSuggestion({
  id,
  label,
  initial,
  maxLength,
  onTextChange,
  action,
}: {
  id: string;
  label: string;
  initial: string;
  maxLength?: number;
  /** Javlja svaku izmjenu i kopiranje, da roditelj zna koji je tekst posjetitelj zadnji dirao. */
  onTextChange?: (text: string) => void;
  /**
   * Drugi gumb uz „Kopiraj” (npr. nastavak u izradu spomena); dobiva tekst kakav je sada u polju.
   * Tekst se prije toga kopira. Ako kopiranje ne uspije, prvi dodir samo označi tekst i pokaže
   * `copyFailed`; `onUse` se zove tek na ponovljeni dodir, da se tekst ne izgubi bez upozorenja.
   */
  action?: { label: string; copyFailed: string; onUse: (text: string) => void };
}) {
  const [text, setText] = useState(initial);
  const [status, setStatus] = useState<"idle" | "copied" | "failed" | "actionFailed">("idle");

  async function tryCopy(): Promise<boolean> {
    onTextChange?.(text);
    const copied = await copyText(navigator.clipboard, text);
    if (!copied) {
      // Bez dopuštenja za međuspremnik: tekst se označi, pa ga je lako kopirati ručno.
      const field = document.getElementById(id);
      if (field instanceof HTMLTextAreaElement) {
        field.focus();
        field.select();
      }
    }
    return copied;
  }

  async function copy() {
    setStatus((await tryCopy()) ? "copied" : "failed");
  }

  async function runAction() {
    if (!action) {
      return;
    }
    const warned = status === "actionFailed";
    const copied = await tryCopy();
    if (!mayContinueAfterCopy(copied, warned)) {
      setStatus("actionFailed");
      return;
    }
    action.onUse(text);
  }

  return (
    <Card className="flex flex-col gap-3">
      <label htmlFor={id} className="text-[15px] font-bold">
        {label}
      </label>
      <Textarea
        id={id}
        value={text}
        maxLength={maxLength}
        rows={4}
        aria-describedby={maxLength ? `${id}-count` : undefined}
        onChange={(event) => {
          setText(event.target.value);
          setStatus("idle");
          onTextChange?.(event.target.value);
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {maxLength ? (
          <p id={`${id}-count`} className="text-sm text-plum-soft">
            {fill(t.charCount, { count: text.length, max: maxLength })}
          </p>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="md" onClick={copy} disabled={text.trim() === ""}>
            {t.copy}
          </Button>
          {action ? (
            <Button size="md" onClick={runAction} disabled={text.trim() === ""}>
              {action.label}
              <ArrowRightIcon size={18} />
            </Button>
          ) : null}
        </div>
      </div>
      <p role="status" className="min-h-5 text-sm font-semibold text-teal-deep">
        {status === "copied"
          ? t.copied
          : status === "failed"
            ? t.copyFailed
            : status === "actionFailed"
              ? action?.copyFailed
              : ""}
      </p>
    </Card>
  );
}
