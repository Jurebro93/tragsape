/**
 * Prvo pitanje izrade: vrh naslovnice i prvi korak na /izradi (redizajn, odluka vlasnika 27. 12. 2026.).
 * Naslov je isti na oba mjesta, da posjetitelj nakon naslovnice prepozna gdje je.
 */
export const start = {
  home: {
    heading: "Kako se zvao tvoj ljubimac?",
    intro: "Besplatni spomen za ljubimca kojeg više nema: stranica s fotografijom, posvetom i porukama bliskih ljudi.",
    label: "Ime ljubimca",
    placeholder: "npr. Medo",
    submit: "Nastavi",
    note: "Besplatno, bez lozinke i kartice.",
    flower: "Radije ostavi samo cvijet na Livadi sjećanja",
  },
  /** Ime je već upisano na naslovnici. */
  named: { heading: "Još samo vrsta", intro: "Ime je upisano i možeš ga promijeniti. E-mail upisuješ tek pri objavi." },
  /** Ime i vrsta stižu s Livade sjećanja. */
  known: { heading: "Provjeri pa nastavi", intro: "Ime i vrsta su upisani i možeš ih promijeniti. E-mail upisuješ tek pri objavi." },
  submit: "Nastavi",
  later: "Fotografiju, pasminu i datume dodaješ poslije.",
  otherSpecies: "drugo",
  otherSpeciesLabel: "Koja vrsta?",
  preview: {
    photo: "Tvoja fotografija",
    example: "Primjer spomena",
    exampleAria: "Primjer spomena: {name}",
  },
} as const;
