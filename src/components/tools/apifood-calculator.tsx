"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import { APIFOOD, APIFOOD_PRICES_ON, apifoodRecipe, dailyGrams, maxWeight, packEconomics, type ApifoodRecipe } from "@/lib/apifood";
import { formatEuro, formatPetDate } from "@/lib/format";
import { fill, plural } from "@/lib/text";
import { apifood as t } from "@/messages/hr/apifood";

const MACRO_SCALE = 30;

function Bar({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between text-[14px]">
        <span>{label}</span>
        <span className="font-bold tabular-nums">{value.toLocaleString("hr-HR")} %</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <div className="h-full rounded-full bg-terracotta" style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
      </div>
    </div>
  );
}

function tableHint(recipe: ApifoodRecipe, weight: number): string | null {
  const row = recipe.table.find((item) => weight >= item.fromKg && weight <= item.toKg);
  if (row) {
    return fill(t.tableRow, { from: row.fromKg, to: row.toKg, min: row.minG, max: row.maxG });
  }
  if (recipe.perKgAbove !== null) {
    return fill(t.tableAbove, { from: recipe.table[recipe.table.length - 1].toKg, perKg: recipe.perKgAbove.toLocaleString("hr-HR") });
  }
  return null;
}

/** Odabir recepture, masa psa, dnevna količina, trajanje i cijena pakiranja po danu. */
export function ApifoodCalculator({ initial = "vital" }: { initial?: string }) {
  const id = useId();
  const [key, setKey] = useState(apifoodRecipe(initial)?.key ?? "vital");
  const recipe = apifoodRecipe(key) ?? APIFOOD[0];
  const limit = maxWeight(recipe);
  const [weight, setWeight] = useState(recipe.key === "puppy" ? 6 : 12);
  const kg = Math.min(Math.max(weight, 1), limit);
  const grams = dailyGrams(recipe, kg);
  const hint = tableHint(recipe, kg);

  return (
    <div className="flex flex-col gap-5">
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 text-[15px] font-bold">{t.chooseLabel}</legend>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {APIFOOD.map((item) => (
            <label
              key={item.key}
              className={cn(
                "relative flex min-h-11 w-28 shrink-0 cursor-pointer flex-col items-center gap-1.5 rounded-2xl border-2 bg-white p-2 text-center text-[13px] font-semibold leading-tight",
                item.key === recipe.key ? "border-terracotta" : "border-line hover:border-plum-soft",
              )}
            >
              <input
                type="radio"
                name={`${id}-receptura`}
                value={item.key}
                checked={item.key === recipe.key}
                onChange={() => {
                  setKey(item.key);
                  setWeight((current) => Math.min(current, maxWeight(item)));
                }}
                className="sr-only"
              />
              {/* eslint-disable-next-line @next/next/no-img-element -- mala slika proizvoda iz članka */}
              <img src={item.image} alt="" width={88} height={88} className="size-[88px] rounded-xl object-cover" loading="lazy" />
              {item.name}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-5 md:grid-cols-[220px_1fr]">
        <figure className="flex flex-col gap-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- fotografija proizvoda */}
          <img src={recipe.image} alt={`Apifood ${recipe.name}, pakiranje`} width={400} height={400} className="aspect-square w-full rounded-3xl object-cover" loading="lazy" />
          <figcaption className="text-[12px] text-plum-soft">{t.photo}</figcaption>
        </figure>
        <div className="flex flex-col gap-4">
          <dl className="grid gap-2 text-[15px]">
            <div>
              <dt className="inline font-bold">{t.meat}: </dt>
              <dd className="inline">{recipe.meat}</dd>
            </div>
            <div>
              <dt className="inline font-bold">{t.forWhom}: </dt>
              <dd className="inline">{recipe.forWhom}</dd>
            </div>
          </dl>
          <div className="flex flex-col gap-2 rounded-2xl bg-white p-4">
            <p className="text-[14px] font-bold uppercase tracking-[0.06em] text-plum-soft">{t.macrosTitle}</p>
            <Bar label={t.protein} value={recipe.protein} max={MACRO_SCALE} />
            <Bar label={t.fat} value={recipe.fat} max={MACRO_SCALE} />
            <Bar label={t.fiber} value={recipe.fiber} max={MACRO_SCALE} />
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-3xl bg-white p-4 sm:p-5">
        <label htmlFor={`${id}-masa`} className="flex items-baseline justify-between gap-3 text-[15px] font-bold">
          {t.weightLabel}
          <span className="font-display text-2xl font-extrabold tabular-nums">
            {kg} {t.kg}
          </span>
        </label>
        <input
          id={`${id}-masa`}
          type="range"
          min={1}
          max={limit}
          step={1}
          value={kg}
          onChange={(event) => setWeight(Number(event.target.value))}
          className="h-11 w-full accent-terracotta"
        />
        <div className="flex flex-col gap-1 rounded-2xl bg-butter px-4 py-3">
          {grams === null ? (
            <p>{t.outside}</p>
          ) : (
            <>
              <p className="font-display text-3xl font-extrabold">
                <span className="whitespace-nowrap">{fill(t.approx, { grams })}</span> <span className="text-lg font-bold">{t.perDay}</span>
              </p>
              {hint ? <p className="text-[14px] text-plum-soft">{hint}</p> : null}
            </>
          )}
        </div>
        {grams !== null ? (
          <div className="flex flex-col gap-2">
            <p className="text-[14px] font-bold uppercase tracking-[0.06em] text-plum-soft">{t.packsTitle}</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {recipe.packs.map((pack) => {
                const economics = packEconomics(pack, grams);
                return (
                  <li key={pack.label} className="flex flex-col gap-0.5 rounded-2xl border-2 border-line px-4 py-3">
                    <span className="font-bold">
                      {pack.label} · {formatEuro(Math.round(pack.euro * 100))}
                    </span>
                    <span className="text-[15px]">
                      {fill(t.lasts, { days: plural(economics.days, t.days) })} ·{" "}
                      <strong>{fill(t.perDayCost, { euro: formatEuro(Math.round(economics.perDay * 100)) })}</strong>
                    </span>
                    <a href={pack.url} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center self-start text-[15px] font-semibold text-teal underline underline-offset-4">
                      {t.buy}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </div>
      <p className="text-[13px] leading-relaxed text-plum-soft">{fill(t.note, { date: formatPetDate(APIFOOD_PRICES_ON) ?? APIFOOD_PRICES_ON })}</p>
    </div>
  );
}
