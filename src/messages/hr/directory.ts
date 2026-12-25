/** Imenik: veterinari po vrsti ustanove, županiji i gradu. */
export const directory = {
  title: "Imenik",
  hub: {
    title: "Imenik za vlasnike ljubimaca",
    description:
      "Veterinari, krematoriji i groblja za kućne ljubimce u Hrvatskoj na jednom mjestu, s adresom, telefonom i kartom.",
    lead: "Kad ti treba veterinar, krematorij ili groblje za ljubimca, ovdje su provjereni podaci, s izvorom uz svaki.",
    vets: "Veterinari",
    vetsLead: "Ambulante, prakse, klinike, bolnice i stanice iz službenog upisnika Ministarstva.",
    crematoria: "Krematoriji i groblja za ljubimce",
    crematoriaLead: "Krematoriji, groblja za ljubimce i tko preuzima tijelo, s cijenama iz njihovih cjenika.",
    soon: "Uskoro",
  },
  vets: {
    title: "Veterinari u Hrvatskoj",
    description:
      "Sve veterinarske ambulante, prakse, klinike, bolnice i stanice u Hrvatskoj iz službenog upisnika Ministarstva, po županijama i gradovima.",
    lead: "Svih {count} veterinarskih ustanova iz službenog upisnika, s adresom, telefonom i kartom. Odaberi vrstu ili potraži svoj grad.",
    back: "Imenik",
    groupsTitle: "Po vrsti ustanove",
    searchTitle: "Potraži po gradu ili nazivu",
    searchLabel: "Grad ili naziv",
    searchPlaceholder: "npr. Split ili Morna",
    searchEmpty: "Nema ustanove s tim gradom ili nazivom.",
    searchMore: "Prikazano prvih {shown} od {count}. Upiši više slova.",
    countiesTitle: "Po županijama",
    countyCount: { one: "ustanova", few: "ustanove", other: "ustanova" },
    emergencyTitle: "Treba ti hitna pomoć?",
    emergencyText:
      "Upisnik ne navodi dežurstvo ni radno vrijeme. Noću i vikendom prvo nazovi svoju ambulantu ili najbližu kliniku; što računati, piše u našem vodiču.",
    emergencyLink: "Hitna veterinarska pomoć noću i vikendom",
  },
  groups: {
    ambulante: {
      title: "Veterinarske ambulante",
      short: "Ambulante",
      description:
        "Popis svih veterinarskih ambulanti u Hrvatskoj iz službenog upisnika Ministarstva, po županijama i gradovima, s adresom i telefonom.",
      lead: "Ambulanta je mjesto gdje veterinar pregledava i liječi životinje. Mnoge su dio veterinarskih stanica, a neke rade samo s kućnim ljubimcima.",
    },
    prakse: {
      title: "Veterinarske prakse",
      short: "Prakse",
      description:
        "Popis veterinarskih praksi u Hrvatskoj iz službenog upisnika: opće i specijalističke prakse za male i velike životinje, po županijama i gradovima.",
      lead: "Praksa je samostalna veterinarska ordinacija. Upisnik navodi radi li opća ili specijalistička praksa i s kojim životinjama.",
    },
    "klinike-i-bolnice": {
      title: "Veterinarske klinike i bolnice",
      short: "Klinike i bolnice",
      description:
        "Veterinarske klinike i bolnice u Hrvatskoj iz službenog upisnika Ministarstva, s adresom, telefonom i kartom.",
      lead: "Klinike i bolnice imaju više opreme i mogu zadržati životinju na liječenju. U njih se najčešće ide na uputnicu ili u hitnom slučaju.",
    },
    stanice: {
      title: "Veterinarske stanice",
      short: "Stanice",
      description:
        "Veterinarske stanice u Hrvatskoj iz službenog upisnika Ministarstva, s adresom i telefonom sjedišta.",
      lead: "Stanica je tvrtka koja ima jednu ili više ambulanti, često i na selu. Ovdje je sjedište; njezine ambulante su na popisu ambulanti.",
    },
    "farme-i-industrija": {
      title: "Veterinari na farmama i u industriji",
      short: "Farme i industrija",
      description:
        "Veterinarske ambulante iz službenog upisnika koje rade za farme, peradarstvo, prehrambenu industriju ili sanitaciju.",
      lead: "Ove ambulante rade za farme, peradarstvo, prehrambenu industriju ili sanitaciju. Upisnik ih vodi kao i ostale, ali s kućnim ljubimcima obično ne rade.",
    },
  },
  kinds: {
    ambulanta: "Ambulanta",
    praksa: "Praksa",
    stanica: "Stanica",
    klinika: "Klinika",
    bolnica: "Bolnica",
  },
  farmKind: "Farma ili industrija",
  entry: {
    address: "Adresa",
    phone: "Telefon",
    email: "E-mail",
    website: "Web stranica",
    map: "Otvori na karti",
    details: "Detalji",
    call: "Nazovi",
    type: "Vrsta",
    county: "Županija",
    noPhone: "Upisnik ne navodi telefon.",
    before:
      "Prije dolaska nazovi: upisnik ne navodi radno vrijeme, dežurstvo ni radi li ustanova s malim životinjama.",
    nearby: "Druge ustanove u mjestu {city}",
    allIn: "Više u županiji: {county}",
    back: "Svi veterinari",
    farmNote:
      "Ova ambulanta radi za farmu ili industriju i s kućnim ljubimcima obično ne radi. Za psa ili mačku potraži ambulantu u blizini.",
  },
  source: {
    title: "Odakle su podaci",
    text: "Podaci su iz službenih upisnika veterinarskih organizacija Ministarstva poljoprivrede, šumarstva i ribarstva (verzija {version}), objavljenih na data.gov.hr pod Otvorenom dozvolom. Preuzeli smo ih {fetched}",
    link: "Upisnik na data.gov.hr",
    fix: "Podatak nije točan? Prijavi ga gumbom ispod i ispravit ćemo ga. Možeš pisati i na",
  },
  jumpLabel: "Skoči na županiju",
  tiles: {
    title: "Imenik za vlasnike ljubimaca",
    lead: "Kad ti treba veterinar u blizini ili krematorij, ovdje su provjereni podaci s adresom, telefonom i kartom.",
    vets: "Veterinari u Hrvatskoj",
    vetsLead: "Ambulante, prakse, klinike i bolnice po gradovima. Ukupno: {count}.",
    cremation: "Krematoriji i groblja",
    cremationLead: "{count} provjerenih, s cijenama iz njihovih cjenika",
  },
  cremation: {
    title: "Krematoriji i groblja za kućne ljubimce u Hrvatskoj",
    description:
      "Svi krematoriji i groblja za kućne ljubimce u Hrvatskoj na jednom mjestu: tko dolazi po tijelo, koje usluge nude i cijene iz njihovih cjenika.",
    lead: "Kad ljubimac ugine, ovdje su svi krematoriji i groblja za ljubimce koje smo mogli potvrditi, s kontaktom, uslugama i cijenama iz njihovih cjenika.",
    farTitle: "Ne vidiš svoj grad?",
    farText:
      "Krematorija nema u svakom gradu, ali Spomengaj, Pet Memo i Pet4Ever navode da po tijelo dolaze u cijeloj Hrvatskoj, a As-eko objavljuje cijene prijevoza iz Dalmacije. Pitaj i svoju veterinarsku ambulantu: mnoge same predaju tijelo krematoriju.",
    sections: {
      krematorij: "Krematoriji",
      groblje: "Groblja za ljubimce",
      posrednik: "Organizacija kremacije",
    },
    /** Miran redak prema Livadi sjećanja, ispod popisa. */
    meadow: {
      title: "Mjesto za ime ljubimca",
      text: "Na Livadi sjećanja možeš ostaviti cvijet s imenom ljubimca. Besplatno je.",
      cta: "Otvori Livadu sjećanja",
    },
    pickup: "Preuzimanje tijela",
    services: "Usluge",
    prices: "Iz cjenika",
    priceLink: "Cijeli cjenik",
    sources: "Izvori",
    accessed: "pristupljeno {date}",
    checked: "Podatke smo provjerili {date} na stranicama tvrtki i u upisniku objekata Ministarstva poljoprivrede. Cijene se mijenjaju; prije dogovora provjeri aktualni cjenik.",
    guides: "Što učiniti i koliko stoji",
    guideLinks: [
      { slug: "uginuo-mi-je-pas-sto-sada", title: "Uginuo mi je pas: što sada" },
      { slug: "sto-uciniti-kad-ljubimac-ugine", title: "Što učiniti kad ljubimac ugine" },
      { slug: "kremiranje-psa-cijena", title: "Kremiranje psa i mačke: cijene" },
      { slug: "koliko-kosta-sve-nakon-smrti-ljubimca-pregled-troskova", title: "Koliko košta sve nakon smrti ljubimca" },
    ],
  },
} as const;
