/**
 * Kopiranje teksta u međuspremnik s iskrenim ishodom. Ugrađeni preglednici (npr. unutar društvenih
 * mreža) često nemaju `navigator.clipboard` ili odbiju zapis; tada se vraća `false`, da sučelje
 * nikad ne tvrdi da je tekst kopiran kad nije. Međuspremnik se predaje izvana, pa je logika čista.
 */
export type ClipboardLike = { writeText(text: string): Promise<void> };

export async function copyText(clipboard: ClipboardLike | null | undefined, text: string): Promise<boolean> {
  if (!clipboard || typeof clipboard.writeText !== "function") {
    return false;
  }
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Smije li se nastaviti na sljedeći korak koji računa na kopirani tekst: odmah kad je kopiranje
 * uspjelo, a kad nije, tek na ponovljeni dodir, nakon što je posjetitelj upozoren.
 */
export function mayContinueAfterCopy(copied: boolean, alreadyWarned: boolean): boolean {
  return copied || alreadyWarned;
}
