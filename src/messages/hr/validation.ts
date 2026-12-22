/** Poruke provjere polja u izradi spomena; prikazuju se uz polje koje nije spremljeno. */
export const validation = {
  tooLong: "Tekst može imati najviše {max} znakova.",
  traits: {
    item: "Svaka osobina može imati najviše {max} znakova. Odvoji ih zarezom.",
    count: "Može biti najviše {max} osobina.",
  },
  nicknames: {
    item: "Svaki nadimak može imati najviše {max} znakova. Odvoji ih zarezom.",
    count: "Može biti najviše {max} nadimaka.",
  },
  /** Na dnu obrasca, kad je ostalo spremljeno, a neka polja nisu prošla provjeru. */
  fieldsLeft: "Provjeri označena polja; ostalo je spremljeno.",
  /** Kad polje nije prošlo provjeru iz razloga koji nema vlastitu poruku. */
  field: "Provjeri ovo polje.",
} as const;
