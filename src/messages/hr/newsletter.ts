/** Tekstovi newslettera: obrazac, skočni prozor, potvrda, odjava i e-mail za potvrdu. */
export const newsletter = {
  eyebrow: "Vodič u tvom sandučiću",
  title: "Novi vodiči jednom mjesečno",
  lead: "Jedan e-mail mjesečno: novi članci i alati za vlasnike ljubimaca, s izvorima. Bez reklama, odjava jednim klikom. Kad potvrdiš prijavu, dobivaš kod za 30 % popusta na Memorijal.",
  popupTitle: "Želiš li nove vodiče u sandučiću?",
  email: "Tvoj e-mail",
  emailPlaceholder: "ime@primjer.hr",
  /** Točan tekst privole; sprema se uz prijavu. Mijenja li se, mijenja se i ono što se sprema. */
  consent:
    "Pristajem da mi Trag šape jednom mjesečno šalje e-mail s novim vodičima. Privolu mogu povući u svakom trenutku poveznicom za odjavu u svakom e-mailu.",
  privacyLink: "Pravila privatnosti",
  submit: "Prijavi me",
  sending: "Šaljem…",
  /** Ista poruka za svaku adresu: vrijedi i za već potvrđenu, a ne otkriva je li adresa prijavljena. */
  sent: "Hvala. Ako ova adresa još nije potvrđena, na nju stiže e-mail s gumbom; prijava vrijedi tek kad je potvrdiš. Ako je već potvrđena, nova poruka ne stiže, a kod za popust potraži u našoj ranijoj poruci.",
  invalidEmail: "Upiši ispravnu e-mail adresu.",
  consentRequired: "Za prijavu označi privolu.",
  error: "Prijava nije uspjela. Pokušaj ponovno za trenutak.",
  tooFast: "Previše pokušaja. Pokušaj ponovno malo kasnije.",
  close: "Zatvori",
  notNow: "Ne sada",
  /** Stranica /popust: kod od 30 % za potvrđenu prijavu na newsletter (oglasi, odluka vlasnika 16. 12. 2026.). */
  couponPage: {
    metaTitle: "Kod za 30 % popusta na Memorijal",
    metaDescription:
      "Ostavi e-mail i potvrdi prijavu na mjesečni vodič Traga šape: na e-mail stiže jednokratni kod za 30 % popusta na Memorijal.",
    eyebrow: "Za one koji prate Trag šape",
    // Neprelomivi razmak: na mobitelu bi „%” inače prešao u novi redak.
    title: "Kod za 30\u00a0% popusta na Memorijal",
    lead: "Ostavi e-mail i potvrdi prijavu na mjesečni vodič. Čim potvrdiš, na e-mail stiže tvoj kod.",
    points: [
      "Memorijal čuva priču o ljubimcu, do 50 fotografija i podsjetnike na rođendan i godišnjicu.",
      "Kod vrijedi za jednu kupnju, godinu dana. Plaća se jednom, bez pretplate.",
      "Jednom mjesečno stižu novi vodiči za vlasnike ljubimaca. Odjava je jednim klikom.",
    ],
    formTitle: "Pošalji mi kod",
    example: "Pogledaj primjer Memorijala",
  },
  confirm: {
    metaTitle: "Potvrda prijave na newsletter",
    title: "Potvrdi prijavu",
    body: "Pritisni gumb i potvrdi da želiš primati e-mail s novim vodičima jednom mjesečno.",
    button: "Potvrđujem prijavu",
    done: "Prijava je potvrđena. Kod za 30 % popusta na Memorijal poslali smo ti e-mailom, a prvi newsletter stiže s idućim izborom novih vodiča.",
    invalid: "Poveznica nije valjana ili je prijava već potvrđena.",
    back: "Natrag na Vodič",
  },
  unsubscribe: {
    metaTitle: "Odjava s newslettera",
    title: "Odjava s newslettera",
    body: "Pritisni gumb i više ti nećemo slati e-mail s vodičima.",
    button: "Odjavi me",
    done: "Odjava je spremljena. Više ti nećemo slati newsletter.",
    invalid: "Poveznica za odjavu nije valjana.",
  },
  coupon: {
    subject: "Hvala na prijavi: tvoj kod za {percent} % popusta",
    heading: "Hvala što pratiš Trag šape",
    confirmed: "Prijava na newsletter je potvrđena. Jednom mjesečno stižu novi vodiči i alati.",
    code: "Kao zahvalu, ovo je tvoj kod za {percent} % popusta na Memorijal, spomen s pričom, do 50 fotografija i podsjetnicima: {code}",
    howTo: "Kod upišeš pri plaćanju (poveznica „Imaš kod za popust?”). Vrijedi za jednu kupnju, do {date}.",
    button: "Napravi spomen",
    footnote: "Odjava s newslettera je u svakom e-mailu.",
  },
  email_: {
    subject: "Potvrdi prijavu na vodiče Traga šape",
    heading: "Još jedan korak",
    paragraph:
      "Netko je ovu adresu prijavio za mjesečni e-mail s novim vodičima Traga šape. Ako je to tvoja prijava, potvrdi je gumbom ispod.",
    button: "Potvrdi prijavu",
    footnote: "Ako ovo nije tvoja prijava, zanemari poruku. Bez potvrde ti nećemo slati ništa.",
  },
} as const;
