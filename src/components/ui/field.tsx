import type { ComponentProps, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { ChevronDownIcon } from "@/components/icons";
import { cn } from "@/lib/cn";

const control =
  "w-full rounded-2xl border-2 border-line bg-white px-4 scroll-mt-10 text-[16px] text-plum placeholder:text-plum-soft focus:border-teal focus:outline-none aria-invalid:border-danger";

/** Oznaka poruke o grešci uz polje, za `aria-describedby` samog polja. */
export function fieldErrorId(htmlFor: string): string {
  return `${htmlFor}-greska`;
}

/** Atributi polja s greškom: čitač zaslona uz polje pročita i poruku. */
export function invalidProps(htmlFor: string, error: string | null | undefined) {
  return error ? { "aria-invalid": true as const, "aria-describedby": fieldErrorId(htmlFor) } : {};
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  optional,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: ReactNode;
  error?: string | null;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-[15px] font-bold">
        {label}
        {optional ? <span className="font-normal text-plum-soft"> (neobavezno)</span> : null}
      </label>
      {children}
      {hint ? <p className="text-sm text-plum-soft">{hint}</p> : null}
      {error ? (
        <p id={fieldErrorId(htmlFor)} className="text-sm font-medium text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(control, "min-h-13", className)} {...props} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(control, "min-h-32 py-3 leading-relaxed", className)} {...props} />;
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="relative block min-w-0">
      <select className={cn(control, "min-h-13 cursor-pointer appearance-none pr-11", className)} {...props}>
        {children}
      </select>
      <ChevronDownIcon size={20} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-plum-soft" />
    </span>
  );
}
