/** Stranica „O nama" (tekst odobrio vlasnik 29. 12. 2026.). */
export const about = {
  metaTitle: "O nama",
  metaDescription: "Tko vodi Trag šape, kako nastaju članci u Vodiču, kako prijaviti pogrešku i od čega stranica živi.",
  title: "O nama",
  lead: "Trag šape je hrvatska stranica za ljude koji vole svoje ljubimce i za one koji su ih izgubili.",
  doTitle: "Što ovdje možeš",
  actions: [
    { label: "Izraditi besplatni spomen ili Memorijal za ljubimca kojeg više nema", href: "/izradi" },
    { label: "Ostaviti cvijet na Livadi sjećanja", href: "/livada" },
    { label: "Pokazati svog ljubimca u galeriji", href: "/pokazi-ljubimca" },
    { label: "Naći veterinara među više od 500 ustanova u imeniku", href: "/imenik/veterinari" },
    { label: "Pročitati cijene, propise i odgovore na česta pitanja u Vodiču", href: "/vodic" },
  ],
  sections: [
    {
      id: "tko",
      title: "Tko stoji iza stranice",
      text: [
        "Trag šape vodi TECHNIKO, obrt za propagandu i usluge, vl. Nikola Kljajić, Put Drage 25, Žaborić, Šibenik.",
        "Nismo veterinari ni veterinarska ambulanta.",
      ],
    },
    {
      id: "clanci",
      title: "Kako nastaju članci",
      text: [
        "Članci se temelje na izvorima koji su navedeni uz svaki tekst: cjenicima ambulanti, propisima i stranicama veterinarskih ustanova. Uz svaki izvor piše kad je otvoren.",
        "Članke o zdravlju zasad nije pregledao veterinar i to uz njih jasno piše. Ne zamjenjuju pregled. Ako je ljubimcu loše, nazovi veterinara.",
      ],
    },
    {
      id: "pogreska",
      title: "Ako nađeš pogrešku",
      text: ["Javi je gumbom u članku ili imeniku, ili na e-mail ispod. Provjerimo je i ispravimo."],
    },
    {
      id: "novac",
      title: "Od čega živimo",
      text: ["Od plaćenih Memorijala, gesta i poklona. Besplatni spomen ne košta ništa. Veterinari i krematoriji ne plaćaju mjesto u imeniku."],
    },
  ],
} as const;
