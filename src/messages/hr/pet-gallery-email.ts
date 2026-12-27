/**
 * E-mailovi galerije ljubimaca (docs/plan/galerija-ljubimaca.md). `{url}` je poveznica na stranicu „moja”, na kojoj
 * vlasnik fotografije odlučuje o njoj; u `published` je u napomeni, jer gumb vodi na samu fotografiju.
 * Poruke koje počinju s `owner` idu na info@.
 */
export const petGalleryEmail = {
  /** Vlasniku fotografije, kad je vidljiva svima. */
  published: {
    subject: "{name} je u našoj galeriji",
    heading: "{name} je u našoj galeriji",
    body: "Hvala ti. Fotografija i tvoja rečenica sada su na našoj stranici. Svatko ih može vidjeti, reagirati i ostaviti komentar. Ako želiš, podijeli ih s obitelji i prijateljima.",
    button: "Pogledaj fotografiju",
    footnote: "Komentar koji ti smeta možeš sakriti, a fotografiju povući, na ovoj poveznici: {url}. Poveznica je samo tvoja, pa je ne dijeli.",
  },
  /** Jednom, onima koji su fotografiju poslali kad je dopuštenje vrijedilo samo za društvene mreže. */
  invite: {
    subject: "{name}: smijemo li fotografiju staviti i u galeriju?",
    heading: "Smijemo li fotografiju staviti i u galeriju?",
    body: "Na našoj stranici sada postoji galerija ljubimaca. Tvoje dopuštenje vrijedi samo za naš Facebook i Instagram i za oglas uz objavu, pa te prvo pitamo: smijemo li fotografiju, uz ime {name} i tvoju rečenicu, objaviti i u galeriji? Ondje je može vidjeti svatko, reagirati i ostaviti komentar.",
    button: "Pogledaj i odluči",
    footnote: "Ako to ne želiš, ne trebaš ništa napraviti. Bez tvojeg dopuštenja fotografija neće biti u galeriji. Ovo te pitamo samo jednom.",
  },
  /** Isto pitanje, kao dio e-maila o objavi na Facebooku ili Instagramu. */
  inviteInPosted: {
    body: "Na našoj stranici sada postoji i galerija ljubimaca. Tvoje dopuštenje za nju ne vrijedi, pa te pitamo: smijemo li fotografiju objaviti i ondje? Ako to ne želiš, ne trebaš ništa napraviti.",
    link: "Pogledaj i odluči: {url}",
  },
  ownerNew: {
    subject: "Nova fotografija u galeriji: {name}",
    heading: "Nova fotografija u galeriji: {name}",
    body: "Fotografija je vidljiva svima. Pogledaj je i sakrij ako ne pripada u galeriju, primjerice ako se na njoj vidi dijete.",
    button: "Otvori fotografije",
    footnote: "Ova obavijest stiže za svaku novu fotografiju.",
  },
  /** Umjesto `ownerNew`, kad se fotografija još ne vidi (dnevna granica ili tekst koji treba pogledati). */
  ownerWaiting: {
    subject: "Fotografija čeka pregled: {name}",
    heading: "Fotografija čeka pregled: {name}",
    body: "Fotografija se još ne vidi u galeriji. Pregledaj je i prikaži ako je sve u redu.",
    button: "Otvori fotografije",
    footnote: "Ova obavijest stiže za svaku fotografiju koja čeka.",
  },
  ownerReport: {
    subject: "Prijavljen je sadržaj u galeriji: {name}",
    heading: "Prijavljen je sadržaj u galeriji: {name}",
    body: "Netko je prijavio ovu fotografiju ili komentar uz nju. Pogledaj i odluči. Tri prijave različitih posjetitelja u istom danu sakriju sadržaj dok ne odlučiš.",
    button: "Otvori prijave",
    footnote: "Ova obavijest stiže samo za prvu prijavu.",
  },
  ownerComments: {
    subject: "Novi komentari u galeriji ljubimaca",
    heading: "Novi komentari u galeriji ljubimaca",
    body: "Netko je komentirao fotografiju u galeriji. Komentari su vidljivi odmah, pa ih povremeno pogledaj.",
    button: "Otvori fotografije",
    footnote: "Ova obavijest stiže najviše jednom dnevno.",
  },
} as const;
