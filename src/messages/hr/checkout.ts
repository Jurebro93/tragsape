/** Naplata: poruke pri stvaranju narudžbe, stranice nakon plaćanja i e-mail s poklonom. */
export const checkout = {
  errors: {
    notConfigured: "Kupnja trenutačno nije uključena. Pokušaj ponovno kasnije.",
    invalid: "Nešto u narudžbi nije u redu. Provjeri podatke pa pokušaj ponovno.",
    promoInvalid: "Ovaj kod ne vrijedi ili je istekao.",
    promoNotApplicable: "Ovaj kod ne vrijedi za ono što kupuješ.",
    waiverRequired: "Prije plaćanja potvrdi da pristaješ na početak isporuke odmah nakon plaćanja.",
    signInRequired: "Za ovu kupnju se prvo prijavi i potvrdi svoju e-mail adresu.",
    notAllowed: "Ovu kupnju ne možeš napraviti za taj spomen.",
    memorialHasPackage: "Ovaj spomen već ima plaćeni paket.",
    upgradeUnavailable: "Nadogradnja na Portret moguća je samo za spomen s paketom Memorijal.",
    duplicateMemorial: "Isti spomen je u narudžbi više puta. Ostavi ga samo jednom.",
    publishNeedsName: "Prije objave upiši ime ljubimca.",
    gestureUnavailable: "Na ovaj spomen trenutačno nije moguće ostaviti gestu.",
    productUnavailable: "Ovo trenutačno nije u ponudi.",
    amountTooSmall: "Iznos nakon popusta je premalen za kartično plaćanje. Javi nam se pa ćemo to riješiti.",
    failed: "Plaćanje nije pokrenuto i ništa nije naplaćeno. Pokušaj ponovno za trenutak.",
    quoteFailed: "Cijenu trenutačno ne možemo izračunati. Pokušaj ponovno za trenutak.",
    tooManyCodes: "Previše provjera koda u kratkom vremenu. Pričekaj malo pa pokušaj ponovno.",
  },

  /** Nazivi stavki na Stripeovoj stranici za plaćanje. */
  lines: {
    products: {
      memorial: "Memorijal",
      memorial_portrait: "Memorijal + Portret",
      upgrade_portrait: "Nadogradnja na Portret",
    },
    gift: "Poklon: {product}",
    gesture: "{gesture}, {duration}",
    gestureKinds: {
      svijeca: "Svijeća",
      sapica: "Šapica",
      cvijet: "Cvijet",
      poslastica: "Poslastica",
      loptica: "Loptica",
    },
    gestureDurations: {
      gesture_7d: "7 dana",
      gesture_30d: "30 dana",
      gesture_365d: "godinu dana",
    },
  },

  success: {
    metaTitle: "Hvala",
    loading: "Provjeravamo plaćanje…",
    paid: {
      title: "Plaćanje je uspjelo",
      body: "Hvala ti. Tvoja kupnja je potvrđena.",
      total: "Plaćeno: {amount}",
      openMemorial: "Otvori spomen",
      unnamedMemorial: "Spomen bez imena",
      giftNote: "Primatelj dobiva e-mail s poveznicom na poklon: odmah ili na datum koji je naveden u narudžbi.",
      gestureNote: "Tvoja gesta je sada na spomenu.",
      myPets: "Moji ljubimci",
      home: "Na početnu",
      confirmEmail:
        "Poslali smo ti e-mail za potvrdu adrese. Potvrdi je jednim klikom: tek tada ti stižu podsjetnici i poruke iz knjige sjećanja, a spomenu se možeš vratiti s bilo kojeg uređaja.",
    },
    /** Sljedeći koraci za kupca Memorijala. Mirno: ništa nije obvezno i nema roka. */
    nextSteps: {
      title: "Što sada možeš",
      intro: "Ništa od ovoga nije hitno. Sve možeš dodati kad za to dođe vrijeme.",
      story: { title: "Dodaj priču i karakter", body: "Dolazak u obitelj, nadimci, navike i sve po čemu se pamti." },
      photos: { title: "Dodaj fotografije", body: "U Memorijal ih stane do 50, uz poveznicu na video." },
      reminders: { title: "Pogledaj podsjetnike", body: "E-mail za rođendan, dan dolaska i godišnjicu. Isključuješ ih kad god želiš." },
      share: { title: "Podijeli spomen", body: "S obitelji i prijateljima, kad za to dođe vrijeme." },
      invite: { title: "Pozovi obitelj", body: "Privatni spomen vide samo oni koje pozoveš." },
      afterConfirm: "Otvara se u računu, nakon što potvrdiš adresu.",
    },
    free: {
      title: "Kod je iskorišten",
      body: "Kod je pokrio cijeli iznos, pa ništa nije naplaćeno. Sve iz narudžbe aktivno je odmah.",
    },
    pending: {
      title: "Plaćanje se obrađuje",
      body: "Čekamo potvrdu plaćanja. Obično traje nekoliko sekundi, a stranica se osvježava sama.",
      slow: "Potvrda traje dulje nego inače. Ne moraš ništa ponavljati; osvježi stranicu malo kasnije.",
    },
    notPaid: {
      title: "Ova narudžba nije naplaćena",
      body: "Plaćanje nije dovršeno ili je isteklo. Ništa nije naplaćeno.",
    },
    refunded: {
      title: "Za ovu narudžbu je vraćen novac",
      body: "Ono što je bilo uključeno u ovu narudžbu više nije aktivno.",
    },
    neutral: {
      title: "Hvala ti",
      body: "Ako je plaćanje dovršeno, tvoja kupnja bit će vidljiva za nekoliko trenutaka.",
      home: "Na početnu",
    },
  },

  cancel: {
    metaTitle: "Plaćanje nije dovršeno",
    title: "Plaćanje nije dovršeno",
    body: "Ništa nije naplaćeno i ništa se nije promijenilo. Možeš se vratiti kad god želiš.",
    home: "Na početnu",
    myPets: "Moji ljubimci",
  },

  /** Obavijest vlasniku servisa o plaćenoj narudžbi; ide samo na info@tragsape.com. */
  ownerNotice: {
    subject: "Nova plaćena narudžba: {amount}",
    heading: "Nova plaćena narudžba",
    amount: "Iznos: {amount}",
    amountWithCode: "Iznos: {amount} (kod {code}, popust {discount})",
    items: "Stavke: {items}",
    itemForMemorial: "{item} (spomen „{name}”)",
    buyer: "Kupac: {email}",
    noBuyer: "Kupac: adresa nije zabilježena",
    paidAt: "Plaćeno: {time}",
    cta: "Otvori narudžbe u adminu",
    footnote: "Ova obavijest stiže za svaku plaćenu narudžbu. Iznos je naplaćen preko Stripea.",
  },

  /**
   * Potvrda kupcu nakon plaćanja: servisna poruka o ugovoru. Bez ponude i bez tvrdnje o računu, osim da
   * ova poruka to nije.
   */
  receipt: {
    subject: "Potvrda kupnje na Tragu šape",
    heading: "Potvrda kupnje",
    intro: "Hvala ti. Tvoja kupnja je potvrđena, a ovdje su njezini podaci. Sačuvaj ovu poruku, možda ti zatreba.",
    items: "Kupljeno: {items}",
    amount: "Plaćeno: {amount}",
    amountWithCode: "Plaćeno: {amount} (kod {code}, popust {discount})",
    amountWithDiscount: "Plaćeno: {amount} (popust {discount})",
    free: "Plaćeno: {amount}. Popust je pokrio cijeli iznos, pa ništa nije naplaćeno.",
    freeWithCode: "Plaćeno: {amount}. Kod {code} pokrio je cijeli iznos, pa ništa nije naplaćeno.",
    paidAt: "Datum: {time}",
    orderId: "Oznaka narudžbe: {id}",
    giftNow: "Poklon za {recipient}: e-mail s poveznicom šalje se odmah nakon kupnje.",
    giftLater: "Poklon za {recipient}: e-mail s poveznicom šalje se {date}",
    giftCode: "Kod poklona: {code}. Ako primatelju e-mail ne stigne, proslijedi mu ovu poveznicu: {url}",
    waiver:
      "Pristanak na početak isporuke zabilježen je {time}: isporuka digitalnog sadržaja počinje odmah, čime prestaje pravo na jednostrani raskid ugovora.",
    notInvoice: "Ovo je potvrda kupnje, a ne račun.",
    openMemorial: "Otvori spomen",
    myPets: "Moji ljubimci",
    footnote: "Za pitanja o kupnji piši na info@tragsape.com i navedi oznaku narudžbe.",
  },

  /** Dojava vlasniku servisa: plaćeno, a nije primijenjeno kako je naručeno. */
  issueNotice: {
    subject: "Plaćanje traži pažnju: narudžba nije primijenjena kako treba",
    heading: "Plaćanje traži pažnju",
    reasons: {
      memorial_not_free:
        "Paket je plaćen za spomen koji već ima plaćeni paket. Na računu kupca sada čeka slobodan paket, koji se može primijeniti na drugi spomen. Ako je isto plaćeno dvaput, vrati novac u Stripeu.",
      upgrade_not_applied:
        "Nadogradnja na Portret je plaćena, ali spomen nije na paketu Memorijal, pa nije primijenjena. Vrati novac u Stripeu ili se dogovori s kupcem.",
      amount_mismatch: "Plaćeni iznos ne odgovara iznosu narudžbe, pa narudžba nije ispunjena.",
      gesture_without_memorial: "Plaćena je gesta za spomen kojeg više nema.",
      session_mismatch:
        "Plaćanje je stiglo iz druge Stripe sesije od one zapisane uz narudžbu, pa narudžba nije ispunjena.",
      paid_but_order: "Plaćanje je stiglo nakon što je narudžba zatvorena, pa nije ispunjena.",
      order_not_found: "Plaćanje navodi narudžbu koje nema u bazi.",
      session_without_order: "Plaćanje ne navodi narudžbu.",
    },
    other: "Narudžba nije primijenjena kako je naručena.",
    record: "Zapis: {error}",
    event: "Stripe događaj: {id}",
    cta: "Otvori u adminu",
    footnote: "Kad je slučaj riješen, označi ga u adminu na stranici Stanje sustava.",
  },

  /** Dojava vlasniku servisa: Stripe je naplatio, a webhook narudžbu nije ispunio. */
  unfulfilledNotice: {
    subject: "Plaćeno u Stripeu, a narudžba još čeka: {amount}",
    heading: "Plaćeno, a narudžba još čeka",
    intro:
      "Dnevna provjera našla je narudžbu koju je Stripe naplatio, a kod nas nije ispunjena. Netko je platio i još nije dobio što je kupio.",
    action:
      "Narudžbu ispunjava samo Stripeova obavijest (webhook). U Stripeu otvori Webhooks, pronađi događaj checkout.session.completed za ovu sesiju i pošalji ga ponovno.",
    order: "Oznaka narudžbe: {id}",
    session: "Stripe sesija: {id}",
    created: "Narudžba stvorena: {time}",
    cta: "Otvori narudžbu",
    footnote: "Ova obavijest stiže jednom po narudžbi.",
  },

  giftEmail: {
    subject: "Stigao ti je poklon: spomen-stranica za ljubimca",
    subjectWithBuyer: "{buyer} ti poklanja spomen-stranicu za ljubimca",
    heading: "Stigao ti je poklon",
    greeting: "Bok,",
    greetingWithName: "Bok, {name},",
    intro:
      "Netko tko misli na tebe poklanja ti spomen-stranicu na Tragu šape: mjesto za fotografije, priču i sjećanja na tvog ljubimca.",
    introWithBuyer:
      "{buyer} ti poklanja spomen-stranicu na Tragu šape: mjesto za fotografije, priču i sjećanja na tvog ljubimca.",
    tiers: {
      memorial: "Poklon uključuje paket Memorijal.",
      portrait: "Poklon uključuje paket Memorijal + Portret.",
    },
    messageLabel: "Poruka uz poklon:",
    cta: "Otvori poklon",
    noRush: "Ne moraš žuriti. Poklon te čeka i možeš ga otvoriti kad za to dođe vrijeme.",
  },
} as const;
