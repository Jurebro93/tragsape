/**
 * Tekstovi javnih stranica: naslovnica, cjenik i donacije.
 * Vitičaste zagrade ({price}, {amount}, {pct}, {shelter}) popunjava `fill` iz `@/lib/text`;
 * iznosi i postoci uvijek dolaze iz baze, nikad iz ovog teksta.
 */
export const marketing = {
  home: {
    hero: {
      eyebrow: "Spomen-stranica za ljubimca",
      title: "Mjesto gdje ostaje njihova priča",
      promise: "Fotografija, posveta i sjećanja obitelji i prijatelja na jednoj stranici.",
      /** Dva paketa u prvom zaslonu; cijena Memorijala dolazi s poslužitelja. */
      offer: {
        label: "Što je besplatno, a što se plaća",
        free: { name: "Besplatni spomen", price: "0 €", body: "Do 2 fotografije, posveta, knjiga sjećanja i svijeće." },
        memorial: {
          name: "Memorijal",
          priceNote: "jednokratno",
          body: "Do 50 fotografija, životna priča, vremenska crta, pisma i privatnost.",
        },
      },
      primaryCta: "Izradi besplatni spomen",
      secondaryCta: "Pogledaj primjer",
      meadowCta: "Ostavi trag na Velikoj livadi",
      meadowNote: "Najlakši početak: ime ljubimca i cvijet na livadi. Besplatno je.",
      note: "Bez računa i bez kartice. Gotovo za nekoliko minuta.",
      previewLabel: "Primjer spomena",
      previewCandle: "Zapali svijeću",
      previewQuote: "Ulica je tiša bez njega.",
      previewQuoteAuthor: "Ivana, susjeda",
    },
    species: {
      title: "Za psa, mačku, kunića, papigu i svakog drugog ljubimca",
      note: "Ljubimci na slikama su izmišljeni primjeri.",
      badge: "Primjer",
    },
    steps: {
      title: "Tri koraka",
      items: [
        { title: "Ime i datumi", body: "Dovoljni su i samo mjesec ili godina." },
        { title: "Fotografija i posveta", body: "Nekoliko rečenica o onome što pamtiš." },
        { title: "Pregled i objava", body: "Objavljuješ tek kad ti izgleda kako treba." },
      ],
      paymentNote: "Plaćanje dolazi tek nakon pregleda, i samo ako želiš više od besplatnog spomena.",
    },
    plans: {
      title: "Besplatno ili s više prostora",
      free: {
        name: "Besplatni spomen",
        price: "0 €",
        note: "Uvijek javan i zauvijek besplatan.",
        tiles: ["Do 2 fotografije", "Posveta", "Knjiga sjećanja", "Svijeće", "Mjesto na Livadi", "Kartica za dijeljenje"],
      },
      memorial: {
        name: "Memorijal",
        priceNote: "jednokratno, bez pretplate",
        note: "Za cijelu priču i odluku tko je smije vidjeti.",
        tiles: ["Do 50 fotografija", "Životna priča", "Video", "Vremenska crta", "Pisma", "Privatnost", "Obitelj kao suradnici", "QR kod"],
      },
      cta: "Usporedi u cjeniku",
      /** Više ljubimaca: popust iz postavki u bazi i obiteljska stranica. */
      more: {
        title: "Više ljubimaca",
        repeat: "Svaki sljedeći plaćeni Memorijal na istom računu ima {pct}\u00a0% popusta.",
        family: "Sve javne spomene možeš okupiti na jednoj obiteljskoj stranici, s jednom adresom.",
      },
    },
    meadow: {
      eyebrow: "Livada sjećanja",
      title: "Nisu sami na livadi",
      body: "Svaki javni spomen dobiva mjesto na zajedničkoj Livadi. Svake večeri u 21:00 je sat svijeća.",
      trace: "Ne moraš odmah izraditi spomen. Na Velikoj livadi možeš ostaviti cvijet s imenom ljubimca, besplatno.",
      cta: "Ostavi trag na livadi",
    },
    /** Poklon i geste: što može netko tko nije vlasnik spomena. Iznosi dolaze s poslužitelja. */
    others: {
      title: "Kad želiš biti uz nekoga",
    },
    gestures: {
      eyebrow: "Geste",
      title: "Znak pažnje s imenom i porukom",
      body: "Svijeću može upaliti svatko, besplatno, jednom dnevno. Gesta ostaje na spomenu 7 dana, 30 dana ili godinu dana.",
      where: "Ostavlja se na dnu spomena, uz ime i kratku poruku.",
      priceLabel: "Gesta",
      priceFrom: "od {price}",
      cta: "Pronađi spomen na Livadi",
      kinds: {
        candle: "Svijeća",
        paw: "Šapica",
        flower: "Cvijet",
        treat: "Poslastica",
        ball: "Loptica",
      },
    },
    gift: {
      eyebrow: "Poklon",
      title: "Za prijatelja koji se oprašta",
      body: "Pokloni Memorijal uz osobnu poruku. Primatelj ga ispuni kad bude spreman; poklon ne istječe.",
      priceLabel: "Memorijal na poklon",
      priceNote: "jednokratno",
      cta: "Pokloni Memorijal",
    },
    donation: {
      eyebrow: "Donacija",
      title: "Dio svakog memorijala ide azilu",
      body: "Od svakog plaćenog memorijala {amount} ide azilu za životinje.",
      shelterSet: "Trenutačno je to {shelter}.",
      shelterPending: "Azil još nije odabran; do tada se svaki iznos bilježi, a zbroj je javan.",
      cta: "Pogledaj donacije",
    },
    guide: {
      eyebrow: "Vodič i alati",
      title: "Kad ne znaš što dalje",
      body: "Članci s izvorima i mali alati: godine psa i mačke, pomoć oko posvete i riječi sućuti.",
      guideCta: "Vodič",
      toolsCta: "Alati",
    },
    closing: {
      title: "Počni s imenom",
      body: "Nacrt se sprema, pa možeš stati i vratiti se.",
      cta: "Izradi besplatni spomen",
    },
  },

  /** Stranica primjera: što je na njoj besplatno, a što dio Memorijala. */
  example: {
    /** Prekidač na vrhu primjera: isti izmišljeni ljubimac kao besplatni spomen ili kao Memorijal. */
    switch: {
      label: "Paket na ovom primjeru",
      free: "Besplatni spomen",
      paid: "Memorijal",
      freeNote: "Besplatni spomen: ime, datumi, do 2 fotografije, posveta, svijeće i knjiga sjećanja.",
      paidNote: "Što dolazi s Memorijalom, nosi oznaku „dio Memorijala”.",
    },
    title: "Što vidiš na ovom primjeru",
    /** Naslov iste kartice kad je primjer prebačen na besplatni spomen. */
    titleFree: "Što je u kojem paketu",
    freeLabel: "U besplatnom spomenu",
    free: {
      photo: "Fotografija",
      dedication: "Posveta",
      candles: "Svijeće",
      guestbook: "Knjiga sjećanja",
    },
    paidLabel: "Dio Memorijala",
    paid: {
      character: "Karakter i omiljene stvari",
      story: "Priča",
      video: "Video",
      gallery: "Galerija fotografija",
      timeline: "Vremenska crta",
      letters: "Pisma",
      theme: "Tema stranice",
    },
    gestures: "Geste ostavljaju posjetitelji i plaćaju se zasebno.",
    notShown: "U Memorijal stane i do 50 fotografija i poveznica na video. Ovaj primjer ih nema.",
    price: "Memorijal: {price}, jednokratno, bez pretplate.",
    pricingCta: "Usporedi u cjeniku",
  },

  /** Opisi slika izmišljenih ljubimaca iz primjera (alt tekst). */
  examplePhotos: {
    medo: "Zlatni retriver leži na podu s glavom na staroj cipeli",
    mrvica: "Siva mačka spava na plavom pokrivaču na kauču",
    grof: "Bijeli kunić jede peršin na tepihu u kuhinji",
    kiki: "Zeleno-žuta papiga tigrica sjedi na naslonu drvene stolice u kuhinji",
  },
  pricing: {
    metaTitle: "Cjenik",
    metaDescription:
      "Besplatni spomen i plaćeni paketi za više fotografija, priču i privatnost. Sva plaćanja su jednokratna, bez pretplate.",
    title: "Cjenik",
    intro: "Osnovni spomen je besplatan. Tko želi više prostora za priču, plaća jednom. Pretplate nema.",
    tiersTitle: "Paketi",
    oneOff: "jednokratno",
    machine: {
      title: "Cjenik i bazne cijene",
      baseNote: "Bazna cijena je cijena na dan kad je usluga stavljena u ponudu. Ističemo je uz svaku cijenu, kako traži Zakon o zaštiti potrošača.",
      current: "Važeći cjenik u CSV obliku",
      archiveTitle: "Prethodni cjenici ({count})",
      archiveNote: "Dostupni su 15 dana nakon zamjene.",
      archiveItem: "Vrijedio do {date}",
    },
    payAfterPreview: "Paket biraš i plaćaš tek nakon pregleda.",
    tiers: {
      free: {
        name: "Besplatni spomen",
        priceNote: "bez kartice",
        lead: "Sadrži:",
        features: [
          "Ime, vrsta, pasmina i datumi",
          "Do 2 fotografije",
          "Posveta do 300 znakova",
          "Knjiga sjećanja koju moderiraš",
          "Mjesto na Livadi sjećanja",
          "Kartica za dijeljenje",
        ],
        note: "Uvijek javan.",
        cta: "Izradi besplatni spomen",
      },
      memorial: {
        name: "Memorijal",
        lead: "Sve iz besplatnog spomena, i:",
        features: [
          "Do 50 fotografija",
          "Poveznica na video",
          "Životna priča, uz AI pomoćnika koji ti pomaže naći riječi i nikad ne piše u ime ljubimca",
          "Osobine i omiljene stvari",
          "Vremenska crta",
          "Pisma ljubimcu",
          "Privatnost: javno, samo s poveznicom ili privatno",
          "Obitelj kao suradnici",
          "QR kod",
          "E-mail podsjetnici: rođendan, dan udomljenja, godišnjica",
          "Teme",
        ],
        cta: "Počni izradu",
      },
      portrait: {
        name: "Memorijal + Portret",
        lead: "Sve iz Memorijala, i:",
        features: [
          "Tri umjetnička AI portreta izrađena iz fotografije; uvijek su označena kao AI, a izvorna fotografija ostaje netaknuta",
          "Spomen-list za ispis (PDF)",
        ],
        cta: "Počni izradu",
      },
    },
    gestures: {
      title: "Geste",
      body: "Svijeća, šapica, cvijet, poslastica ili loptica, s imenom i porukom. Gesta ostaje na spomenu onoliko koliko odabereš.",
      durations: {
        gesture_7d: "7 dana",
        gesture_30d: "30 dana",
        gesture_365d: "Godinu dana",
      },
      freeCandle: "Besplatno: svaki posjetitelj može jednom dnevno upaliti svijeću. Ona se samo broji.",
    },
    gift: {
      title: "Poklon",
      body: "Memorijal možeš platiti za prijatelja koji tuguje. Na e-mail dobiva tvoju osobnu poruku i poveznicu.",
      cta: "Pokloni memorijal",
    },
    repeat: {
      title: "Više ljubimaca",
      body: "Svaki sljedeći plaćeni memorijal na istom računu ima {pct}\u00a0% popusta.",
    },
    donation: {
      title: "Donacija azilu",
      body: "Od svakog plaćenog memorijala {amount} ide azilu za životinje.",
      shelterSet: "Trenutačno je to {shelter}.",
      shelterPending:
        "Azil još nije odabran; objavit ćemo ga čim bude. Do tada se svaki iznos bilježi, a zbroj je javan.",
      cta: "Pogledaj donacije",
    },
    faq: {
      title: "Česta pitanja",
      items: [
        {
          question: "Plaća li se jednom ili svaki mjesec?",
          answer: "Jednom. Sva plaćanja su jednokratna; nema pretplate ni automatske obnove.",
          link: null,
        },
        {
          question: "Što ako odustanem?",
          answer:
            "Prije plaćanja možeš odustati kad god želiš i ništa se ne naplaćuje; plaćanje dolazi tek nakon pregleda. Što vrijedi nakon kupnje, piše u uvjetima korištenja.",
          link: { label: "Uvjeti korištenja", href: "/uvjeti" },
        },
        {
          question: "Može li spomen ostati besplatan zauvijek?",
          answer: "Može. Besplatni spomen ostaje besplatan i ne moraš ga nikad nadograditi.",
          link: null,
        },
      ],
    },
  },

  donations: {
    metaTitle: "Donacije",
    metaDescription: "Javna evidencija donacija azilu za životinje: koliko je prikupljeno i koliko isplaćeno.",
    title: "Donacije",
    intro:
      "Od svakog plaćenog memorijala {amount} ide azilu za životinje. Ovdje je javna evidencija: koliko se skupilo i što je isplaćeno.",
    introNoAmount: "Ovdje je javna evidencija donacija azilu za životinje: koliko se skupilo i što je isplaćeno.",
    totalsTitle: "Stanje",
    accrued: "Prikupljeno do sada",
    paidOut: "Isplaćeno",
    shelterTitle: "Kome ide",
    shelterSet: "Donacije trenutačno idu azilu:",
    shelterPending:
      "Azil još nije odabran. Objavit ćemo ga ovdje čim bude dogovoren. Do tada se svaki iznos bilježi i čeka isplatu.",
    payoutsTitle: "Isplate",
    payoutsEmpty: "Još nema isplata. Svaka će biti objavljena ovdje, s datumom i iznosom.",
    proof: "Potvrda o uplati",
    howTitle: "Kako se računa",
    how: [
      "Donacija se bilježi kad je memorijal plaćen.",
      "Ako se kupnja vrati, stornira se i ta donacija.",
      "Isplate objavljujemo ovdje nakon što su izvršene.",
    ],
  },
} as const;
