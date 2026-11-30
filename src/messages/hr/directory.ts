/** Imenik: veterinari po vrsti ustanove, županiji i gradu. */
export const directory = {
  title: "Imenik",
  hub: {
    title: "Imenik za vlasnike ljubimaca",
    description:
      "Veterinarske ambulante, prakse, klinike i bolnice u Hrvatskoj na jednom mjestu, s adresom, telefonom i kartom.",
    lead: "Kad ti hitno treba veterinar ili samo tražiš novog, ovdje su sve ustanove iz službenog upisnika, po županijama i gradovima.",
    vets: "Veterinari",
    vetsLead: "Ambulante, prakse, klinike, bolnice i stanice iz službenog upisnika Ministarstva.",
    crematoria: "Krematoriji i groblja za ljubimce",
    crematoriaLead: "Uskoro: popis krematorija i groblja s uslugama i cijenama iz njihovih cjenika.",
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
    countyCount: "{count} ustanova",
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
  },
  kinds: {
    ambulanta: "Ambulanta",
    praksa: "Praksa",
    stanica: "Stanica",
    klinika: "Klinika",
    bolnica: "Bolnica",
  },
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
  },
  source: {
    title: "Odakle su podaci",
    text: "Podaci su iz službenih upisnika veterinarskih organizacija Ministarstva poljoprivrede, šumarstva i ribarstva (verzija {version}), objavljenih na data.gov.hr pod Otvorenom dozvolom. Preuzeli smo ih {fetched}",
    link: "Upisnik na data.gov.hr",
    fix: "Podatak nije točan? Javi nam i ispravit ćemo ga:",
  },
  jumpLabel: "Skoči na županiju",
} as const;
