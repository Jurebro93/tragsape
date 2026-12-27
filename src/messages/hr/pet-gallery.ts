/**
 * Galerija ljubimaca na /pokazi-ljubimca: popis, stranica jedne fotografije, reakcije, komentari, prijava i
 * poveznica vlasnika fotografije. Vrh galerije, obrazac i povlačenje su u `pet-photos.ts`, e-mailovi u
 * `pet-gallery-email.ts`. Dijelovi: list, offers, photo, missing, reactions, comments, report, own.
 */
export const petGallery = {
  list: {
    thanks: "Hvala svima koji su podijelili svoje ljubimce.",
    label: "Fotografije ljubimaca",
    /** Oznaka na kartici psa vlasnika stranice, koja nije iz galerije. */
    first: "Prvi na stranici",
    more: "Prikaži još",
    loading: "Učitavam…",
    loaded: { one: "nova fotografija", few: "nove fotografije", other: "novih fotografija" },
    failed: "Fotografije se nisu učitale. Pokušaj ponovno.",
    invite: {
      title: "Ovdje ima mjesta i za tvog ljubimca",
      body: "Trebaju ti samo fotografija i jedna rečenica.",
    },
  },
  /** Ispod galerije i uz fotografiju ljubimca kojeg više nema. Bez iznosa. */
  offers: {
    title: "Za ljubimca kojeg više nema",
    lead: "Uspomena može imati svoju stranicu. Biraš što ti odgovara.",
    items: [
      { href: "/izradi", title: "Besplatni spomen", body: "Stranica s fotografijom, posvetom i porukama bliskih ljudi.", action: "Izradi spomen" },
      { href: "/popust", title: "30 % popusta na Memorijal", body: "Za priču i do 50 fotografija. Kod stiže na e-mail uz prijavu na newsletter.", action: "Zatraži kod" },
      { href: "/poklon", title: "Memorijal na poklon", body: "Osoba koju odabereš e-mailom dobiva poklon-karticu s tvojom porukom.", action: "Pokloni" },
    ],
  },
  species: { pas: "Pas", macka: "Mačka", kunic: "Kunić", ptica: "Ptica", drugo: "Ljubimac" },
  photo: {
    alt: "Fotografija uz ime {name}",
    /** Oznaka uz vrstu, bez roda: stoji i uz mačku i uz pticu. */
    gone: "U sjećanju",
    since: "Na stranici od {date}",
    thanks: "Hvala na fotografiji.",
    back: "Svi ljubimci",
    comments: { one: "komentar", few: "komentara", other: "komentara" },
    comment: "Komentiraj",
    /** Uz poveznicu, bez imena: adresa za dijeljenje s galerije bi ga inače odnijela mjerenju. Ime se vidi u pregledu poveznice. */
    share: {
      living: "Pogledaj ovog ljubimca na stranici „Pokaži nam svog ljubimca”.",
      gone: "Uspomena na jednog ljubimca. Pogledaj fotografiju na Tragu šape.",
    },
    metaDescription: "Fotografija ljubimca na stranici „Pokaži nam svog ljubimca”: {name}.",
    invite: {
      title: "Objavi i svog ljubimca",
      body: "Trebaju ti samo fotografija i jedna rečenica.",
      action: "Objavi svog ljubimca",
    },
  },
  /** Poveznica na povučenu, sakrivenu ili nepostojeću fotografiju. */
  missing: {
    title: "Ove fotografije više nema",
    body: "Možda je povučena ili poveznica nije cijela.",
  },
  reactions: {
    label: "Reakcije",
    names: { srce: "Volim", sapa: "Šapa", zagrljaj: "Zagrljaj" },
    failed: "Reakcija nije spremljena. Pokušaj ponovno.",
  },
  comments: {
    title: "Komentari",
    empty: "Još nema komentara.",
    form: {
      title: "Ostavi komentar",
      name: "Tvoje ime",
      text: "Komentar",
      hint: "Vidi se odmah, uz tvoje ime. Račun nije potreban.",
      submit: "Objavi komentar",
      sending: "Šaljem…",
      done: "Komentar je objavljen.",
    },
    errors: {
      author: "Upiši ime: do 30 znakova, bez brojeva i simbola.",
      empty: "Napiši komentar.",
      long: "Komentar može imati najviše 500 znakova.",
      blocked: "Ovdje ne mogu stajati psovke, poveznice, e-mail adrese ni brojevi telefona.",
      rate: "Previše komentara u kratkom vremenu. Pokušaj ponovno malo kasnije.",
      missing: "Ove fotografije više nema na stranici, pa se ne može komentirati.",
      failed: "Komentar nije objavljen. Pokušaj ponovno za trenutak.",
    },
  },
  report: {
    button: "Prijavi",
    photoLabel: "Prijavi fotografiju",
    commentLabel: "Prijavi komentar uz ime {author}",
    photoTitle: "Prijavi fotografiju",
    commentTitle: "Prijavi komentar",
    question: "Što nije u redu?",
    reasons: {
      neprimjereno: "Neprimjeren sadržaj",
      tudja: "Fotografija je tuđa",
      dijete: "Na fotografiji je dijete",
      drugo: "Nešto drugo",
    },
    choose: "Odaberi razlog.",
    submit: "Pošalji prijavu",
    sending: "Šaljem…",
    close: "Zatvori",
    done: "Hvala. Pregledat ćemo prijavu.",
    missing: "Ovoga više nema na stranici, pa prijava nije potrebna.",
    failed: "Prijava nije poslana. Pokušaj ponovno ili nam piši na info@tragsape.com.",
  },
  /** Stranica s poveznice iz e-maila: samo za onoga tko je fotografiju poslao. */
  own: {
    metaTitle: "Tvoja fotografija",
    title: "Tvoja fotografija",
    body: "Ovdje odlučuješ o svojoj fotografiji. Poveznica je samo tvoja, pa je ne dijeli.",
    status: {
      visible: "Fotografija je na stranici „Pokaži nam svog ljubimca” i vidi je svatko.",
      none: "Fotografija se ne vidi na stranici „Pokaži nam svog ljubimca”. Ako želiš, objavi je i ondje.",
      hidden: "Fotografija se trenutačno ne vidi na stranici: još je pregledavamo ili smo je sakrili. Za pitanja nam piši na info@tragsape.com.",
    },
    open: "Otvori fotografiju",
    publish: {
      title: "Objavi u galeriji",
      button: "Objavi u galeriji",
      pending: "Objavljujem…",
      consent: "Bez ovog dopuštenja fotografiju ne možemo objaviti.",
      failed: "Fotografija nije objavljena. Pokušaj ponovno za trenutak.",
      done: "Objavljeno. Hvala na fotografiji.",
      waiting: "Hvala. Fotografiju prvo pregledamo. Ako je sve u redu, pojavit će se na stranici.",
    },
    comments: {
      title: "Komentari",
      body: "Komentar koji ti smeta možeš sakriti. Tada ga više nitko ne vidi.",
      hide: "Sakrij",
      hideLabel: "Sakrij komentar uz ime {author}",
      pending: "Skrivam…",
      done: "Komentar je sakriven.",
      failed: "Komentar nije sakriven. Pokušaj ponovno.",
    },
    withdraw: {
      title: "Predomišljaš se?",
      body: "Fotografiju možeš povući u svakom trenutku. Tada je brišemo, zajedno s komentarima.",
      action: "Povuci fotografiju",
    },
    withdrawnTitle: "Fotografija je povučena",
    withdrawn: "Kod nas je obrisana i više se ne prikazuje.",
  },
} as const;
