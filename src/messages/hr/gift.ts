/** Poklon: kupnja Memorijala za nekog drugog i preuzimanje. */
export const gift = {
  title: "Pokloni Memorijal",
  metaDescription:
    "Kad netko tko ti je drag ostane bez ljubimca, možeš mu pokloniti mjesto za sjećanje. Primatelj ga ispuni kad bude spreman.",
  intro:
    "Kad netko tko ti je drag ostane bez ljubimca, riječi često nisu dovoljne. Možeš mu pokloniti mjesto za sjećanje, a on će ga ispuniti kad bude spreman.",
  how: {
    title: "Kako to ide",
    steps: [
      "Odabereš paket i napišeš osobnu poruku.",
      "Primatelj e-mailom dobiva poklon-karticu s tvojom porukom, odmah ili na datum koji odabereš.",
      "Stranicu izrađuje sam, kad mu bude vrijeme. Poklon ne istječe.",
    ],
  },
  /** Poklon-kartica: u e-mailu primatelju, uz obrazac i na stranici poklona. */
  card: {
    label: "Poklon",
    tiers: { memorial: "Memorijal", portrait: "Memorijal + Portret" },
    what: "Spomen-stranica za ljubimca, na Tragu šape",
    to: "Za:",
    from: "Od:",
    toPlaceholder: "ime primatelja",
    fromPlaceholder: "tvoje ime",
    exampleLabel: "Ovako poklon izgleda u e-mailu.",
    previewTitle: "Ovako će izgledati",
  },
  /** Cijena odmah na stranici, prije prijave; iznosi dolaze s poslužitelja. */
  price: {
    label: "Memorijal na poklon",
    note: "jednokratno, bez pretplate",
  },
  /** Poruka koja stiže iz alata za sućut (samo u memoriji preglednika, nikad u adresi). */
  carried: {
    filled: "Poruka iz alata za sućut upisana je u polje „Osobna poruka”. Možeš je promijeniti.",
  },
  form: {
    package: "Paket",
    memorial: "Memorijal",
    memorialBody: "Do 50 fotografija, priča, karakter i omiljene stvari, privatnost po izboru.",
    portrait: "Memorijal + Portret",
    portraitBody: "Sve iz Memorijala, tri AI portreta iz fotografije i spomen-list za ispis.",
    recipientEmail: "E-mail primatelja",
    recipientName: "Ime primatelja",
    buyerName: "Tvoje ime",
    buyerNameHint: "Tako ćemo te predstaviti u e-mailu.",
    /** Samo kupcu bez računa. */
    buyerEmail: "Tvoj e-mail",
    buyerEmailHint: "Na njega stiže potvrda kupnje. Račun nije potreban.",
    message: "Osobna poruka",
    messagePlaceholder: "npr. Mislim na tebe. Kad poželiš, ovdje možeš sačuvati sjećanja.",
    sendOn: "Kada poslati?",
    sendNow: "Odmah nakon plaćanja",
    sendLater: "Na odabrani datum",
    sendDate: "Datum slanja",
    promo: "Kod za popust",
    waiver:
      "Slažem se da isporuka digitalnog sadržaja počne odmah i znam da time gubim pravo na jednostrani raskid ugovora.",
    waiverRequired: "Za nastavak je potrebna ova suglasnost.",
    submit: "Nastavi na plaćanje",
    submitting: "Otvaram plaćanje…",
    oneOff: "Jednokratno, bez pretplate.",
    notConfigured: "Plaćanje još nije uključeno, pa poklon trenutačno nije moguće kupiti.",
    invalidEmail: "Provjeri e-mail primatelja.",
    invalidBuyerEmail: "Provjeri svoj e-mail.",
    tooMany: "Previše pokušaja u kratkom vremenu. Pokušaj ponovno za sat vremena; upisano ostaje ovdje.",
    invalidDate: "Odaberi datum od danas nadalje.",
  },
  redeem: {
    title: "Poklon za tebe",
    fromBuyer: "{buyer} ti poklanja spomen-stranicu za ljubimca.",
    fromSomeone: "Netko tko misli na tebe poklanja ti spomen-stranicu za ljubimca.",
    tiers: {
      memorial: "Poklon je Memorijal: do 50 fotografija, priča, karakter i omiljene stvari, privatnost po izboru.",
      portrait:
        "Poklon je Memorijal + Portret: sve iz Memorijala, tri AI portreta iz fotografije i spomen-list za ispis.",
    },
    noRush: "Nema roka. Poklon te čeka koliko god treba.",
    signIn: {
      title: "Preuzmi poklon",
      body: "Upiši svoj e-mail da poklon vežemo uz tvoj račun. Poslat ćemo ti kod.",
    },
    accept: "Preuzmi poklon",
    accepting: "Preuzimam…",
    accepted: "Poklon je na tvom računu.",
    chooseTitle: "Za koga je spomen?",
    createNew: "Izradi novi spomen",
    applyTo: "Primijeni na ovaj spomen",
    applying: "Primjenjujem…",
    applied: "Poklon je već iskorišten za jedan spomen.",
    openMemorials: "Otvori moje ljubimce",
    takenByOther: "Ovaj poklon je već preuzet s drugog računa.",
    notFound: "Ovaj poklon ne postoji ili više ne vrijedi.",
    error: "Preuzimanje nije uspjelo. Pokušaj ponovno za trenutak.",
  },
  available: {
    title: "Imaš spreman paket",
    body: "Na tvom računu čeka {tier}. Možeš ga primijeniti na ovaj spomen bez plaćanja.",
    apply: "Primijeni i objavi",
    applying: "Objavljujem…",
  },
} as const;
