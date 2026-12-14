/**
 * Tajne koje vlasnik upisuje sam (Stripe, Resend). Isti obrasci kao u `deploy/hetzner/postavke.py`,
 * koji ih na poslužitelju provjerava još jednom prije zapisa.
 */
export const SECRET_FIELDS = {
  STRIPE_SECRET_KEY: /^(sk|rk)_(live|test)_[A-Za-z0-9]+$/,
  STRIPE_WEBHOOK_SECRET: /^whsec_[A-Za-z0-9]+$/,
  RESEND_API_KEY: /^re_[A-Za-z0-9_]+$/,
} as const;

export type SecretName = keyof typeof SECRET_FIELDS;

export type SecretValidation = {
  values: Partial<Record<SecretName, string>>;
  invalid: SecretName[];
};

/** Prazna polja se preskaču (vrijednost ostaje kakva jest); neispravna se vraćaju po imenu, bez vrijednosti. */
export function validateSecrets(input: Record<string, unknown>): SecretValidation {
  const values: Partial<Record<SecretName, string>> = {};
  const invalid: SecretName[] = [];
  for (const name of Object.keys(SECRET_FIELDS) as SecretName[]) {
    const raw = input[name];
    const value = typeof raw === "string" ? raw.trim() : "";
    if (value === "") {
      continue;
    }
    if (SECRET_FIELDS[name].test(value)) {
      values[name] = value;
    } else {
      invalid.push(name);
    }
  }
  return { values, invalid };
}

/** Stripe ključ za naplatu: testni ili stvarni, bez obzira je li standardni (sk_) ili ograničeni (rk_). */
export function stripeKeyMode(key: string): "live" | "test" | null {
  const match = /^(?:sk|rk)_(live|test)_/.exec(key);
  return match ? (match[1] as "live" | "test") : null;
}
