/** Slanje reakcije, komentara i prijave: odgovor je ono što je poslužitelj vratio, ili null kad veza pukne. */
export async function postJson(url: string, body: unknown): Promise<unknown> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}
