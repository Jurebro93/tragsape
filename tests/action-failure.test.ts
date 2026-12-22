import { redirect } from "next/navigation";
import { describe, expect, it } from "vitest";
import { catchFailure } from "@/lib/action-failure";

type State = { error: string | null; body: string };

describe("omot poslužiteljske akcije", () => {
  const form = () => {
    const data = new FormData();
    data.set("body", "Dugo pismo.");
    return data;
  };
  const keep = (_previous: State, formData: FormData): State => ({ error: "nema veze", body: String(formData.get("body")) });

  it("prekid veze pretvara u stanje s porukom i upisanim tekstom", async () => {
    const wrapped = catchFailure<State>(async () => {
      throw new TypeError("Failed to fetch");
    }, keep);
    expect(await wrapped({ error: null, body: "" }, form())).toEqual({ error: "nema veze", body: "Dugo pismo." });
  });

  it("uspješan ishod i preusmjeravanje prolaze netaknuti", async () => {
    const saved = catchFailure<State>(async () => ({ error: null, body: "spremljeno" }), keep);
    expect(await saved({ error: null, body: "" }, form())).toEqual({ error: null, body: "spremljeno" });
    const leaving = catchFailure<State>(async () => redirect("/moji-ljubimci"), keep);
    await expect(leaving({ error: null, body: "" }, form())).rejects.toMatchObject({ digest: expect.stringContaining("NEXT_REDIRECT") });
  });
});
