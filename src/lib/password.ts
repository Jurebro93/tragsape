/** Provjera nove lozinke; dijele je obrasci i poslužitelj. Najmanje 12 znakova, kao u Supabaseu. */

export const PASSWORD_MIN = 12;
/** bcrypt u Supabaseu čita najviše 72 bajta. */
export const PASSWORD_MAX_BYTES = 72;

export type PasswordProblem = "short" | "long" | "mismatch";

export function checkNewPassword(password: string, repeat: string): PasswordProblem | null {
  if ([...password].length < PASSWORD_MIN) return "short";
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) return "long";
  if (password !== repeat) return "mismatch";
  return null;
}

/** Greška Supabasea pri spremanju lozinke, kao ključ poruke za korisnika. */
export function passwordErrorKey(error: { code?: string; status?: number }): "weak" | "same" | "rate" | "generic" {
  if (error.code === "weak_password") return "weak";
  if (error.code === "same_password") return "same";
  if (error.status === 429) return "rate";
  return "generic";
}
