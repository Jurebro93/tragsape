/** Zajednički tekstovi: navigacija, podnožje, opće poruke. */
export const common = {
  brand: "Trag šape",
  tagline: "Trag koji ostaje.",
  /** Slika koja se prikazuje kad netko podijeli poveznicu na stranicu bez vlastite slike. */
  social: {
    subtitle: "Spomen-stranica za tvog ljubimca",
    alt: "Trag šape: spomen-stranica za tvog ljubimca",
  },
  /** Bazna cijena: cijena na dan kad je usluga stavljena u ponudu (ZZP čl. 7.). Ističe se uz svaku cijenu. */
  price: {
    base: "Bazna cijena: {amount}",
  },
  nav: {
    create: "Izradi spomen",
    createShort: "Izradi",
    myPets: "Moji ljubimci",
    meadow: "Livada sjećanja",
    pricing: "Cjenik",
    example: "Primjer",
    guide: "Vodič",
    directory: "Imenik",
    petPhoto: "Pokaži ljubimca",
    tools: "Alati",
    home: "Početna",
    menu: "Izbornik",
  },
  footer: {
    line: "Besplatan spomen za svakog ljubimca.",
    about: "O nama",
    donations: "Donacije",
    terms: "Uvjeti korištenja",
    privacy: "Privatnost",
    cookies: "Kolačići",
    contact: "Kontakt",
    signIn: "Prijava",
    directory: "Imenik veterinara",
    petPhoto: "Pokaži svog ljubimca",
    facebook: "Facebook",
    cookieSettings: "Postavke kolačića",
    facebookLabel: "Trag šape na Facebooku (otvara se u novoj kartici)",
  },
  actions: {
    save: "Spremi",
    saving: "Spremam…",
    saved: "Spremljeno",
    next: "Dalje",
    back: "Natrag",
    cancel: "Odustani",
    close: "Zatvori",
    delete: "Obriši",
    share: "Podijeli",
    copyLink: "Kopiraj poveznicu",
    copied: "Poveznica je kopirana",
    tryAgain: "Pokušaj ponovno",
  },
  errors: {
    generic: "Nešto nije uspjelo. Pokušaj ponovno za trenutak.",
    notFoundTitle: "Ove stranice nema",
    notFoundBody: "Možda je poveznica pogrešna ili je spomen u međuvremenu postao privatan.",
    tooFast: "Previše pokušaja u kratkom vremenu. Pričekaj malo pa pokušaj ponovno.",
    required: "Ovo polje je obavezno.",
    crashTitle: "Nešto nije uspjelo",
    crashBody: "Stranica se nije učitala kako treba. Pokušaj ponovno; ako se ponovi, javi nam se na {email}.",
    retry: "Pokušaj ponovno",
  },
  loading: "Učitavanje",
  /**
   * Izbor kolačića, kratko: svrha, tko dobiva podatke, da bez „Prihvaćam” ne dobiva ništa, da Meta
   * dobiva i e-mail i da su spomeni izuzeti. Stranice i obrasci nabrojeni su na /kolacici.
   */
  cookieNotice: {
    title: "Smijemo li kolačićima mjeriti posjete i oglase?",
    body: "Google i Meta dobivaju podatke samo ako prihvatiš, a Meta tada i šifriranu e-mail adresu koju upišeš. Nikad sa spomena.",
    more: "Više o kolačićima",
    accept: "Prihvaćam",
    deny: "Samo nužni",
  },
  exampleBadge: "Primjer spomena · izmišljeni ljubimac",
} as const;
