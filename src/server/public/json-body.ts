import "server-only";

/**
 * Tijelo JSON zahtjeva kao zapis; sve što nije objekt (i neispravan JSON) je prazan zapis, pa padne na provjeri polja.
 * Vrsta sadržaja mora biti JSON: običan tekst bi tuđa stranica mogla poslati u ime svog posjetitelja, a za JSON
 * preglednik prvo pita nas, i ne dobije dopuštenje.
 */
export async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) {
    return {};
  }
  try {
    const body: unknown = await request.json();
    return typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
