/**
 * Pravni tekstovi: uvjeti korištenja, pravila privatnosti i kolačići.
 *
 * SVE JE OVO NACRT. Prije lansiranja tekstove mora pregledati pravnik, a svaku uglatu
 * zagradu ([OIB], [ROK ZA ODGOVOR NA ZAHTJEV]…) treba zamijeniti provjerenim podatkom.
 * U tekstu namjerno nema brojeva članaka ni naziva zakona: dodaje ih pravnik, s izvorom.
 */

/**
 * Dok je `true`, stranice prikazuju oznaku nacrta, nose `noindex` i nisu u sitemapu.
 * Nakon pravnog pregleda postavi na `false`.
 */
export const LEGAL_DRAFT: boolean = true;

export type LegalBlock = string | { readonly list: readonly string[] };

export type LegalSection = {
  readonly heading: string;
  readonly blocks: readonly LegalBlock[];
};

export type LegalDocument = {
  readonly title: string;
  readonly description: string;
  readonly version: string;
  readonly sections: readonly LegalSection[];
  readonly related: readonly { readonly label: string; readonly href: string }[];
};

/** Dijeli tekst na običan dio i mjesta koja još treba popuniti (uglate zagrade), da se mogu istaknuti. */
export function splitPlaceholders(text: string): { text: string; placeholder: boolean }[] {
  return text
    .split(/(\[[^\]]+\])/)
    .filter((part) => part !== "")
    .map((part) => ({ text: part, placeholder: part.startsWith("[") && part.endsWith("]") }));
}

const terms = {
  title: "Uvjeti korištenja",
  description: "Uvjeti korištenja servisa Trag šape: besplatni i plaćeni spomeni, plaćanje, sadržaj i prava korisnika.",
  version: "Nacrt od 27. prosinca 2026. Stupa na snagu: [DATUM STUPANJA NA SNAGU].",
  sections: [
    {
      heading: "1. Tko stoji iza servisa",
      blocks: [
        "Trag šape je internetski servis koji vodi TECHNIKO, obrt za propagandu i usluge, vl. Nikola Kljajić, Put Drage 25, Žaborić, Šibenik, OIB: [OIB], upisan u Obrtni registar pod matičnim brojem 98667360 (dalje: „mi”).",
        "Možeš nam pisati na info@tragsape.com.",
      ],
    },
    {
      heading: "2. Što je Trag šape",
      blocks: [
        "Trag šape služi za izradu trajne spomen-stranice kućnog ljubimca kojeg više nema: s fotografijama, posvetom, pričom i knjigom sjećanja u koju obitelj i prijatelji mogu upisati poruku.",
        "Korištenjem servisa prihvaćaš ove uvjete. Ako se s njima ne slažeš, nemoj koristiti servis.",
        "Za izradu računa i kupnju moraš imati najmanje [DOBNA GRANICA] godina.",
      ],
    },
    {
      heading: "3. Račun",
      blocks: [
        "Spomen možeš početi izrađivati bez računa. Nacrt je tada vezan uz preglednik u kojem je započet.",
        "Za objavu spomena treba upisati e-mail adresu, a spomen je na stranici odmah. Poruke iz knjige sjećanja i podsjetnike šaljemo tek kad adresu potvrdiš.",
        "Prijavljuješ se jednokratnim kodom ili poveznicom koje šaljemo na tvoj e-mail, ili lozinkom ako je postaviš u svom računu.",
        "Čuvaj pristup svom e-mailu: tko može otvoriti tvoj e-mail, može se prijaviti i u tvoj račun.",
        "Radi zaštite od zlouporabe broj besplatnih spomena po računu je ograničen (trenutačno 10).",
        "Spomen možeš u svakom trenutku povući iz objave ili obrisati, a možeš obrisati i cijeli račun.",
      ],
    },
    {
      heading: "4. Besplatni spomen",
      blocks: [
        "Besplatni spomen sadrži: ime, vrstu, pasminu i datume, do 2 fotografije, posvetu do 300 znakova, knjigu sjećanja koju moderiraš, mjesto na Livadi sjećanja i karticu za dijeljenje.",
        "Besplatni spomen je uvijek javan: može ga vidjeti svatko, a mogu ga pronaći i tražilice.",
        "Besplatni spomen ostaje besplatan. Ne tražimo karticu i ne naplaćujemo ga naknadno.",
      ],
    },
    {
      heading: "5. Plaćeni paketi, geste i poklon",
      blocks: [
        "Memorijal dodaje: do 50 fotografija, poveznicu na video, životnu priču (uz AI pomoćnika), osobine i omiljene stvari, vremensku crtu, pisma ljubimcu, izbor privatnosti, suradnike iz obitelji, QR kod, e-mail podsjetnike i teme.",
        "Memorijal + Portret uz sve to sadrži tri AI portreta izrađena iz fotografije i spomen-list za ispis (PDF).",
        "Geste su virtualni znakovi pažnje (svijeća, šapica, cvijet, poslastica ili loptica) s imenom i porukom. Gesta je vidljiva na spomenu tijekom razdoblja odabranog pri kupnji: 7 dana, 30 dana ili godinu dana.",
        "Vlasnik spomena odlučuje što se na spomenu prikazuje, pa može sakriti gestu ili njezinu poruku. [PRAVILO O POVRATU NOVCA ZA SKRIVENU GESTU]",
        "Poklon: Memorijal možeš platiti za drugu osobu. Primatelj dobiva e-mail s tvojom osobnom porukom i poveznicom kojom preuzima poklon. Upisom e-mail adrese primatelja potvrđuješ da mu smijemo poslati tu poruku.",
        "Važeće cijene su na stranici Cjenik i izražene su u eurima. [NAPOMENA O PDV-U]",
        "Svaki sljedeći plaćeni Memorijal na istom računu ima popust naveden u cjeniku.",
        "Od svakog plaćenog Memorijala dio iznosa ide azilu za životinje. Evidencija je javna na stranici Donacije.",
        "[PRIJE LANSIRANJA USKLADITI: popis mogućnosti mora odgovarati onome što je u tom trenutku stvarno dostupno]",
      ],
    },
    {
      heading: "6. Plaćanje",
      blocks: [
        "Sva plaćanja su jednokratna. Nema pretplate ni automatske obnove.",
        "Plaćaš tek nakon što pregledaš spomen, i samo ako želiš više od besplatnog spomena.",
        "Kartično plaćanje obrađuje Stripe. Podatke o kartici upisuješ na njegovoj stranici; mi ih ne vidimo i ne spremamo.",
        "Plaćeni sadržaj postaje dostupan kad od Stripea zaprimimo potvrdu plaćanja, obično unutar nekoliko trenutaka.",
        "Račun za kupnju: [NAČIN IZDAVANJA I DOSTAVE RAČUNA].",
      ],
    },
    {
      heading: "7. Digitalni sadržaj i pravo na jednostrani raskid ugovora",
      blocks: [
        "Plaćeni paketi, pokloni i geste su digitalni sadržaj koji se ne isporučuje na fizičkom mediju. Isporuka počinje odmah nakon plaćanja.",
        "Potrošač koji kupuje na daljinu u pravilu može jednostrano raskinuti ugovor u roku od [ROK ZA JEDNOSTRANI RASKID], bez navođenja razloga. Kod digitalnog sadržaja to pravo prestaje ako isporuka počne uz tvoj prethodni izričit pristanak i tvoju potvrdu da znaš da ga time gubiš.",
        "Zato te prije plaćanja tražimo dvije stvari: izričit pristanak da isporuka počne odmah i potvrdu da znaš da time gubiš pravo na jednostrani raskid ugovora. Bez toga kupnju nije moguće dovršiti.",
        "Vrijeme pristanka spremamo uz narudžbu. [POTVRDA UGOVORA I PRISTANKA NA TRAJNOM MEDIJU, npr. e-mail nakon kupnje]",
        "Prije plaćanja možeš odustati u svakom trenutku: ništa se ne naplaćuje, a nacrt ostaje spremljen.",
        "[OBRAZAC I UPUTE ZA JEDNOSTRANI RASKID, ako su primjenjivi]",
      ],
    },
    {
      heading: "8. Povrat novca",
      blocks: [
        "Ako ti vratimo novac za plaćeni paket, prava iz tog paketa prestaju. Spomen se tada vraća na besplatni paket i u nacrt, kako sadržaj koji je bio privatan ne bi postao javan bez tvoje odluke. Možeš ga ponovno objaviti kao besplatni spomen.",
        "Povratom novca za gestu gesta se uklanja sa spomena.",
        "Donacija azilu vezana uz vraćenu kupnju se stornira.",
        "[UVJETI I ROKOVI POVRATA NOVCA]",
      ],
    },
    {
      heading: "9. Prigovori i reklamacije",
      blocks: [
        "Ako nešto ne radi kako je opisano ili imaš prigovor na uslugu, piši nam na info@tragsape.com ili poštom na adresu TECHNIKO, obrt za propagandu i usluge, vl. Nikola Kljajić, Put Drage 25, Žaborić, Šibenik. Navedi e-mail adresu računa i, ako ga imaš, broj narudžbe.",
        "Na pisani prigovor odgovaramo u roku od [ROK ZA ODGOVOR NA PRIGOVOR].",
        "Za nedostatke digitalnog sadržaja odgovaramo prema propisima o zaštiti potrošača. [ODGOVORNOST ZA NEDOSTATKE DIGITALNOG SADRŽAJA: formulaciju potvrditi s pravnikom]",
        "Spor možeš pokušati riješiti i izvansudski: [TIJELO ZA IZVANSUDSKO RJEŠAVANJE POTROŠAČKIH SPOROVA].",
      ],
    },
    {
      heading: "10. Tvoj sadržaj",
      blocks: [
        "Tekstovi i fotografije koje učitaš ostaju tvoji. Daješ nam neisključivo, besplatno pravo da ih pohranimo, obradimo (primjerice smanjimo fotografiju) i prikažemo prema tvojim postavkama: na spomenu, na Livadi sjećanja i na kartici za dijeljenje. To pravo traje dok sadržaj ne obrišeš.",
        "Za fotografije koje objaviš na stranici „Pokaži nam svog ljubimca” vrijedi i odjeljak 12.",
        "Objavljuj samo ono na što imaš pravo: svoje fotografije i tekstove ili one za koje imaš dopuštenje autora.",
        "Nije dopušteno objavljivati:",
        {
          list: [
            "sadržaj koji vrijeđa, prijeti, uznemirava ili potiče mržnju",
            "tuđe fotografije i tekstove bez dopuštenja",
            "osobne podatke drugih ljudi bez njihova pristanka",
            "oglase, neželjene poruke i poveznice kojima je svrha prevara",
            "prikaze okrutnosti prema životinjama",
            "sadržaj koji nema veze s ljubimcima ni sa sjećanjem na njih",
            "bilo što protivno zakonu",
          ],
        },
        "Isto vrijedi za poruke u knjizi sjećanja, poruke uz geste i komentare u galeriji ljubimaca.",
      ],
    },
    {
      heading: "11. Knjiga sjećanja",
      blocks: [
        "Poruke posjetitelja objavljuju se nakon što ih vlasnik spomena odobri, osim ako vlasnik uključi objavu bez odobrenja. Vlasnik može svaku poruku sakriti.",
        "Tko ostavlja poruku, odgovara za njezin sadržaj.",
      ],
    },
    {
      heading: "12. Galerija ljubimaca",
      blocks: [
        "Na stranici „Pokaži nam svog ljubimca” svatko može, bez računa i besplatno, objaviti fotografiju svog ljubimca s imenom i jednom rečenicom. U pravilu je vidljiva odmah nakon slanja. Neke fotografije prvo pregledamo, primjerice kad ih u jednom danu stigne puno.",
        "Objavi samo svoju fotografiju. Na njoj ne smiju biti djeca, ni ljudi koji to ne žele.",
        "Slanjem nam dopuštaš da fotografiju, ime ljubimca i tvoju rečenicu javno prikažemo na tragsape.com i da ih posjetitelji mogu komentirati i dijeliti. Na svojoj Facebook i Instagram stranici i u oglasu za tu objavu smijemo je objaviti samo ako to zasebno dopustiš. Fotografiju poslanu prije otvaranja galerije prikazujemo u njoj tek kad njezin vlasnik dopusti i to.",
        "Dopuštenje možeš povući u svakom trenutku, poveznicom iz e-maila ili porukom na info@tragsape.com. Fotografiju, reakcije i komentare tada brišemo sa svoje stranice, a objavu na društvenoj mreži uklanjamo ručno.",
        "Komentar može ostaviti svatko, bez računa. Vidljiv je odmah, uz ime koje upišeš, a za njegov sadržaj odgovara tko ga je ostavio. Vlasnik fotografije može sakriti svaki komentar uz nju.",
      ],
    },
    {
      heading: "13. Prijava i uklanjanje sadržaja",
      blocks: [
        "Svatko može prijaviti spomen, fotografiju, poruku ili gestu koji krše ove uvjete ili nečija prava: poveznicom za prijavu na stranici spomena ili e-mailom na info@tragsape.com.",
        "Fotografiju i komentar u galeriji ljubimaca možeš prijaviti gumbom „Prijavi” uz njih. Kad isti sadržaj u istom danu prijave tri različita posjetitelja, sam se sakrije dok ga ne pregledamo, osim ako smo ga taj dan već pregledali.",
        "Prijave pregledavamo u roku od [ROK ZA OBRADU PRIJAVE]. Sadržaj koji krši uvjete možemo sakriti ili ukloniti, a kod teških ili ponovljenih kršenja zatvoriti račun.",
        "Kad sakrijemo ili uklonimo sadržaj, vlasniku javljamo što smo učinili i zašto, osim ako nam to zakon brani. Ako misliš da smo pogriješili, odgovori na tu poruku i pogledat ćemo ponovno.",
        "[POSTUPAK PRIJAVE I PRIGOVORA NA ODLUKU: uskladiti s propisima o digitalnim uslugama]",
      ],
    },
    {
      heading: "14. Privatnost spomena",
      blocks: [
        "Besplatni spomen je uvijek javan.",
        "Na plaćenim paketima biraš: javno, samo s poveznicom ili privatno. Spomen „samo s poveznicom” vidi svatko tko ima poveznicu, pa je dijeli samo s onima kojima vjeruješ.",
        "Spomene „samo s poveznicom” i privatne spomene ne prikazujemo na Livadi sjećanja i ne prijavljujemo ih tražilicama.",
        "Kako obrađujemo osobne podatke, piše u Pravilima privatnosti.",
      ],
    },
    {
      heading: "15. AI pomoćnik i AI portret",
      blocks: [
        "AI pomoćnik pomaže ti pronaći riječi za priču. Nikad ne piše u ime ljubimca. Nacrt koji predloži pregledaj i uredi; za objavljeni tekst odgovaraš ti.",
        "AI portret izrađuje se iz fotografije koju odabereš. Uvijek je označen kao AI, a izvorna fotografija ostaje netaknuta.",
        "Odgovore i fotografiju šaljemo pružatelju AI usluge tek kad ti pokreneš tu funkciju, uz napomenu prije slanja.",
      ],
    },
    {
      heading: "16. Trajnost i prestanak rada servisa",
      blocks: [
        "Spomen-stranice radimo da traju i namjeravamo ih održavati dugoročno.",
        "Ne možemo obećati da će servis postojati zauvijek. Zato se obvezujemo: ako ikad odlučimo prestati s radom, javit ćemo ti e-mailom najmanje [ROK NAJAVE PRESTANKA RADA] unaprijed i u tom ti razdoblju omogućiti da preuzmeš sadržaj svojih spomena: tekstove, fotografije i poruke iz knjige sjećanja. [OBLIK IZVOZA, npr. PDF i arhiva fotografija]",
        "Isti izvoz možeš zatražiti i dok servis radi.",
      ],
    },
    {
      heading: "17. Dostupnost i odgovornost",
      blocks: [
        "Trudimo se da servis radi stalno i ispravno, ali ne možemo jamčiti rad bez prekida. Povremeno ga moramo zaustaviti radi održavanja.",
        "Za sadržaj spomena i poruka odgovaraju osobe koje su ga objavile.",
        "[OGRANIČENJE ODGOVORNOSTI: formulaciju potvrditi s pravnikom]",
        "Ništa u ovim uvjetima ne umanjuje prava koja kao potrošač imaš prema prisilnim propisima.",
      ],
    },
    {
      heading: "18. Izmjene uvjeta",
      blocks: [
        "Uvjete možemo mijenjati, primjerice kad dodamo novu mogućnost ili kad se promijene propisi. Datum zadnje izmjene piše na vrhu.",
        "O bitnim izmjenama javljamo e-mailom ili obaviješću na stranici najmanje [ROK NAJAVE IZMJENA] prije nego što počnu vrijediti.",
      ],
    },
    {
      heading: "19. Mjerodavno pravo i sporovi",
      blocks: ["Na ove uvjete primjenjuje se [MJERODAVNO PRAVO]. Za sporove je nadležan [NADLEŽNI SUD]."],
    },
    {
      heading: "20. Kontakt",
      blocks: ["TECHNIKO, obrt za propagandu i usluge, vl. Nikola Kljajić, Put Drage 25, Žaborić, Šibenik, e-mail: info@tragsape.com."],
    },
  ],
  related: [
    { label: "Pravila privatnosti", href: "/privatnost" },
    { label: "Kolačići", href: "/kolacici" },
    { label: "Cjenik", href: "/cjenik" },
    { label: "Donacije", href: "/donacije" },
  ],
} as const satisfies LegalDocument;

const privacy = {
  title: "Pravila privatnosti",
  description: "Koje podatke Trag šape obrađuje, zašto, tko ih još vidi i koja su tvoja prava.",
  version: "Nacrt od 27. prosinca 2026. Stupa na snagu: [DATUM STUPANJA NA SNAGU].",
  sections: [
    {
      heading: "1. Tko obrađuje tvoje podatke",
      blocks: [
        "Voditelj obrade je TECHNIKO, obrt za propagandu i usluge, vl. Nikola Kljajić, Put Drage 25, Žaborić, Šibenik, OIB: [OIB]. Za sva pitanja o osobnim podacima piši na info@tragsape.com.",
        "[SLUŽBENIK ZA ZAŠTITU PODATAKA, ako je imenovan]",
      ],
    },
    {
      heading: "2. Ukratko",
      blocks: [
        {
          list: [
            "Prikupljamo samo ono što je potrebno da spomen radi.",
            "Ne prodajemo podatke i na stranici ne prikazujemo oglase.",
            "Google Analytics za broj posjeta i Meta Pixel za mjerenje naših oglasa koristimo samo uz tvoj pristanak i samo na javnim informativnim stranicama, nikad na spomenima. Ako na takvoj stranici upišeš e-mail adresu u obrazac (cvijet na Livadi sjećanja, newsletter, pitanje, kod za popust, fotografija ljubimca), Meta Pixel uz događaj šalje Meti i tu adresu, šifriranu (SHA-256), kako bi Meta mogla povezati posjet s oglasima.",
            "IP adrese ne spremamo u svoju bazu; koristimo sažetak koji se svaki dan mijenja.",
            "Podatke o kartici ne vidimo; plaćanje obrađuje Stripe.",
          ],
        },
      ],
    },
    {
      heading: "3. Koje podatke obrađujemo",
      blocks: [
        {
          list: [
            "Račun: e-mail adresa i, ako ga upišeš, ime za prikaz. Dok ne upišeš e-mail, nacrt se vodi pod privremenim računom bez e-mail adrese.",
            "Spomen: sve što upišeš i učitaš, dakle ime ljubimca, vrsta, pasmina, datumi, posveta, priča, osobine, vremenska crta, pisma, poveznica na video i fotografije. Pri učitavanju s fotografije uklanjamo metapodatke (EXIF), uključujući lokaciju.",
            "Knjiga sjećanja: ime koje posjetitelj upiše i poruka. E-mail adresa je neobavezna i nikad se ne prikazuje.",
            "Geste: ime za prikaz i poruka te e-mail adresa kupca.",
            "Besplatna svijeća: ne bilježimo tko ju je upalio, samo dnevni sažetak izračunat iz IP adrese i oznake preglednika, koji sprječava da se ista svijeća broji više puta.",
            "Narudžbe: e-mail adresa, što je kupljeno, iznos, vrijeme kupnje, vrijeme pristanka na početak isporuke i oznaka plaćanja koju dodjeljuje Stripe.",
            "Poklon: ime i e-mail adresa kupca, ime i e-mail adresa primatelja te osobna poruka.",
            "Suradnici: e-mail adresa osobe koju pozoveš da uređuje spomen s tobom.",
            "Prijave sadržaja: razlog i opis prijave te, ako je ostaviš, e-mail adresa.",
            "Podsjetnici: datumi iz spomena (rođendan, dan udomljenja, godišnjica) i tvoj izbor podsjetnika.",
            "Ponuda Memorijala: vlasniku besplatnog spomena najranije dva dana nakon objave i potvrde adrese šaljemo jedan e-mail o tome što donosi Memorijal, s jednokratnim kodom za popust. Takva poruka stiže samo jednom; bilježimo da je poslana.",
            "Newsletter: e-mail adresa, stranica s koje je prijava poslana, tekst potvrđene privole i vremena prijave, potvrde i odjave. Prijava vrijedi tek kad je potvrdiš gumbom iz e-maila. Nakon potvrde šaljemo ti jedan e-mail s jednokratnim kodom za popust; kod čuvamo uz adresu, kako bi ista adresa imala najviše jedan neiskorišten kod.",
            "Livada sjećanja: ime ljubimca, vrsta i boja cvijeta te e-mail adresa na koju šaljemo poveznicu na cvijet, tekst privole i vrijeme potvrde adrese. Cvijet je vidljiv odmah nakon slanja. Newsletter i godišnji podsjetnik, ako ih uz cvijet uključiš, vrijede tek kad adresu potvrdiš gumbom iz e-maila. Ako napišeš posvetu, prikazujemo je tek kad je pregledamo. Ako uključiš godišnji podsjetnik, jednom godišnje šaljemo poveznicu na cvijet; odjava je u svakom takvom e-mailu.",
            "Pokaži nam svog ljubimca: fotografija, ime ljubimca, vrsta, je li ljubimac s tobom ili ga više nema, tvoja rečenica, e-mail adresa te tekst i vrijeme dopuštenja. S fotografije uklanjamo metapodatke (EXIF), uključujući lokaciju. Fotografija je, s imenom ljubimca i tvojom rečenicom, u pravilu odmah nakon slanja vidljiva svima u galeriji na našoj stranici; neke prvo pregledamo, a dotad ih vidimo samo mi. Na svojoj Facebook i Instagram stranici i u oglasu za tu objavu objavljujemo je samo ako to zasebno dopustiš. E-mail adresu ne objavljujemo; na nju šaljemo poveznicu kojom možeš sakriti komentar ili povući fotografiju i, ako je objavimo na društvenoj mreži, poveznicu na objavu.",
            "Fotografije ljubimaca poslane prije otvaranja galerije: dopuštenje za njih vrijedi samo za Facebook, Instagram i oglas za tu objavu. U galeriji ih nema dok to ne dopusti vlasnik fotografije. Pitamo ga jednim e-mailom i bilježimo da je poslan; ako ne odgovori, ništa se ne mijenja.",
            "Komentari u galeriji ljubimaca: ime koje upišeš, tekst komentara i vrijeme. Uz komentar ne spremamo ni IP adresu ni njezin sažetak.",
            "Reakcije i prijave u galeriji ljubimaca: vrsta reakcije i dan, odnosno razlog i vrijeme prijave, te dnevni sažetak. Za reakciju ga računamo iz IP adrese i oznake preglednika, a za prijavu iz IP adrese. Sprječava da se reakcija ili prijava istog posjetitelja u jednom danu broji više puta.",
            "Pitanja čitatelja: tekst pitanja, e-mail adresa, stranica s koje je poslano, tekst privole i vrijeme. Pitanje ne objavljujemo. Kad o temi objavimo članak, na adresu šaljemo jedan e-mail s poveznicom; pitanje i adresu potom čuvamo samo kao zapis da je odgovoreno.",
            "Prijave netočnog podatka: opis netočnosti, stranica s koje je prijava poslana i vrijeme. Prijavu ne objavljujemo. Ako nakon prijave ostaviš e-mail adresu, na nju šaljemo jedan e-mail s kodom za popust kao zahvalu; adresu i kod čuvamo uz prijavu, kako bi ista adresa dobila isti kod i kako bismo te mogli pitati o prijavi.",
            "Zaštita od zlouporabe: umjesto IP adrese spremamo njezin sažetak izračunat uz tajni dodatak koji se mijenja svaki dan. Iz sažetka se IP adresa ne može vratiti, a isti posjetitelj sljedeći dan ima drugi sažetak.",
            "Put do kupnje: bilježimo korake izrade (započet nacrt, pregled, naplata, plaćeno) i koja je naša stranica, primjerice članak, dovela do izrade. To je vezano uz nacrt ili narudžbu, bez identifikatora posjetitelja.",
            "Tehnički zapisi: pružatelji hostinga i baze mogu u svojim sigurnosnim zapisima kratkotrajno bilježiti IP adrese zahtjeva. [ROKOVI ČUVANJA TEHNIČKIH ZAPISA KOD PRUŽATELJA]",
          ],
        },
      ],
    },
    {
      heading: "4. Zašto ih obrađujemo i na temelju čega",
      blocks: [
        {
          list: [
            "Izvršenje ugovora: vođenje računa, izrada i prikaz spomena, isporuka plaćenih paketa, gesta i poklona te slanje podsjetnika koje uključiš.",
            "Legitimni interes: zaštita od neželjenih poruka i zlouporabe, moderiranje i obrada prijava, sigurnost servisa te razumijevanje gdje ljudi u izradi zapinju, bez praćenja pojedinca.",
            "Zakonska obveza: izdavanje i čuvanje računa te odgovori nadležnim tijelima.",
            "Privola: samo ondje gdje je izričito zatražimo, primjerice za newsletter, objavu fotografije ljubimca u galeriji i, zasebno, na društvenim mrežama, Google Analytics i Meta Pixel. Možeš je povući u svakom trenutku; za newsletter poveznicom za odjavu u svakom e-mailu, za fotografiju poveznicom iz e-maila koji ti pošaljemo ili porukom na info@tragsape.com, a za Google Analytics i Pixel u „Postavkama kolačića” u podnožju.",
          ],
        },
        "[PRAVNE OSNOVE PO SVRHAMA, uključujući komentare i reakcije u galeriji ljubimaca: potvrditi s pravnikom]",
      ],
    },
    {
      heading: "5. Što je javno",
      blocks: [
        "Javni spomen može vidjeti svatko, a mogu ga pronaći i tražilice. Javni spomeni prikazuju se i na Livadi sjećanja.",
        "Poruke u knjizi sjećanja vide se uz ime koje je autor upisao, nakon odobrenja vlasnika spomena. Uz gestu se vide ime i poruka.",
        "Na Livadi sjećanja vide se ime ljubimca, vrsta, boja cvijeta, broj i datum cvijeta. E-mail adresa se nikad ne prikazuje. Ako želiš da cvijet uklonimo, javi nam se s adrese na koju je stigla poveznica na cvijet.",
        "Galerija na stranici „Pokaži nam svog ljubimca” je javna: fotografiju, ime ljubimca, rečenicu, broj reakcija i komentare može vidjeti i podijeliti svatko, a stranicu s popisom mogu pronaći i tražilice. Komentar se vidi odmah, uz ime koje upišeš. E-mail adresu onoga tko je poslao fotografiju ne prikazujemo.",
        "Ako zasebno dopustiš i društvene mreže, fotografiju s imenom ljubimca i tvojom rečenicom može vidjeti svatko i na Facebooku i Instagramu.",
        "Kad dopuštenje povučeš, fotografiju, reakcije i komentare odmah brišemo kod sebe, a objavu i oglas na društvenoj mreži uklanjamo ručno. Kopije koje su drugi već spremili ne možemo obrisati.",
        "U spomen, poruke i komentare ne upisuj osobne podatke drugih ljudi.",
        "Spomene „samo s poveznicom” i privatne spomene ne prikazujemo na Livadi sjećanja i ne prijavljujemo ih tražilicama.",
      ],
    },
    {
      heading: "6. Tko još obrađuje podatke",
      blocks: [
        "Za rad servisa koristimo pružatelje usluga koji podatke obrađuju po našim uputama:",
        {
          list: [
            "baza podataka, prijava i pohrana fotografija, u Europskoj uniji (Frankfurt)",
            "hosting aplikacije: Hetzner, u Europskoj uniji",
            "plaćanje: Stripe",
            "slanje e-mailova (prijava, obavijesti, podsjetnici, poklon, newsletter)",
            "zaštita javnih obrazaca od automatiziranih prijava, ako je uključena",
            "AI usluge za tekst i slike, samo kad pokreneš AI pomoćnika ili izradu portreta",
            "mjerenje posjeta: Google Ireland Limited (Google Analytics 4), samo uz tvoj pristanak",
            "mjerenje oglasa: Meta Platforms Ireland Ltd. (Meta Pixel), samo uz tvoj pristanak",
          ],
        },
        "[POPIS IZVRŠITELJA OBRADE S NAZIVIMA I SJEDIŠTIMA]",
        "[PRIJENOS PODATAKA IZVAN EUROPSKOG GOSPODARSKOG PROSTORA I ZAŠTITNE MJERE]",
        "Facebook i Instagram, na kojima uz tvoje zasebno dopuštenje objavljujemo fotografiju ljubimca, vodi Meta Platforms Ireland Ltd. Ono što objavimo Meta obrađuje i prema vlastitim pravilima.",
        "Podatke ne dajemo nikome drugome, osim kad nas na to obvezuje zakon.",
      ],
    },
    {
      heading: "7. AI funkcije",
      blocks: [
        "Odgovore na pitanja o ljubimcu i fotografiju koju odabereš šaljemo pružatelju AI usluge tek kad pokreneš AI pomoćnika ili izradu portreta. Prije slanja to jasno piše na zaslonu.",
        "[PRUŽATELJ AI USLUGE, ROK ČUVANJA I KORIŠTENJE PODATAKA ZA UČENJE MODELA]",
      ],
    },
    {
      heading: "8. Koliko dugo čuvamo podatke",
      blocks: [
        {
          list: [
            "Račun i spomene čuvamo dok ih ne obrišeš.",
            "E-mail adresu za newsletter čuvamo dok se ne odjaviš. Nepotvrđenu prijavu brišemo nakon [ROK BRISANJA NEPOTVRĐENIH PRIJAVA].",
            "Fotografiju u galeriji ljubimaca, s reakcijama, komentarima i prijavama, čuvamo dok dopuštenje ne povučeš; tada je odmah brišemo. Isto vrijedi za fotografiju koja je bila u galeriji pa smo je sakrili i za onu objavljenu na društvenoj mreži.",
            "Fotografiju koja nikad nije bila u galeriji ni na društvenoj mreži brišemo najkasnije 6 mjeseci nakon slanja, a ako je odbijemo, 30 dana nakon odluke.",
            "Kad povučeš fotografiju koja je bila na društvenoj mreži, ostaje zapis o dopuštenju: ime i vrsta ljubimca, je li ljubimac s tobom, tvoja e-mail adresa, tekst i vrijeme dopuštenja te adresa i vrijeme objave. Taj zapis čuvamo samo dok nam treba kao dokaz da je objava bila dopuštena. Ako ondje nije bila, do 6 mjeseci od slanja ostaju samo ime i vrsta ljubimca, je li ljubimac s tobom te tekst i vrijeme dopuštenja, bez e-mail adrese.",
            "Komentar čuvamo dok je fotografija kod nas, i kad ga njezin vlasnik sakrije. Ako želiš da svoj komentar obrišemo ranije, piši nam na info@tragsape.com i navedi uz koju je fotografiju i pod kojim imenom.",
            "Nakon brisanja podaci se uklanjaju iz servisa, a iz sigurnosnih kopija u roku od [ROK BRISANJA IZ SIGURNOSNIH KOPIJA].",
            "Nacrte započete bez e-mail adrese brišemo nakon [ROK BRISANJA NEDOVRŠENIH NACRTA].",
            "Podatke o narudžbama i račune čuvamo koliko propisi nalažu: [ZAKONSKI ROK ČUVANJA RAČUNA].",
            "Dnevne sažetke za zaštitu od zlouporabe čuvamo [ROK ČUVANJA SAŽETAKA].",
          ],
        },
      ],
    },
    {
      heading: "9. Tvoja prava",
      blocks: [
        "Imaš pravo na pristup podacima, ispravak, brisanje, ograničenje obrade, prijenos podataka i prigovor na obradu koja se temelji na legitimnom interesu.",
        "Izvoz i brisanje podataka pokrećeš u svom računu. Za sve ostalo, ili ako ti to ne uspije, piši na info@tragsape.com. Odgovaramo u roku od [ROK ZA ODGOVOR NA ZAHTJEV].",
        "Ako smatraš da podatke obrađujemo protivno propisima, možeš podnijeti pritužbu nadzornom tijelu: [NAZIV I KONTAKT NADZORNOG TIJELA].",
        "Ako je netko o tebi nešto objavio na spomenu, u poruci ili u galeriji ljubimaca, prijavi to poveznicom za prijavu na toj stranici ili na isti e-mail.",
      ],
    },
    {
      heading: "10. Djeca",
      blocks: ["Servis nije namijenjen osobama mlađima od [DOBNA GRANICA] godina."],
    },
    {
      heading: "11. Sigurnost",
      blocks: [
        {
          list: [
            "Svaki upit u bazu prolazi provjeru prava u samoj bazi, pa tuđe nacrte i privatne spomene ne mogu čitati drugi korisnici ni posjetitelji.",
            "Privatni spomen vide vlasnik i suradnici koje pozove. Naš administrator može mu pristupiti samo radi moderiranja i podrške. Privatna pisma vidi samo njihov autor.",
            "Fotografije su u privatnoj pohrani i poslužuju se tek nakon provjere pristupa.",
            "Veza sa servisom je šifrirana (HTTPS).",
          ],
        },
      ],
    },
    {
      heading: "12. Izmjene ovih pravila",
      blocks: [
        "Pravila možemo mijenjati kad se promijeni servis ili propisi. Datum zadnje izmjene piše na vrhu, a o bitnim izmjenama javljamo e-mailom ili obaviješću na stranici.",
      ],
    },
    {
      heading: "13. Kontakt",
      blocks: ["TECHNIKO, obrt za propagandu i usluge, vl. Nikola Kljajić, Put Drage 25, Žaborić, Šibenik, e-mail: info@tragsape.com."],
    },
  ],
  related: [
    { label: "Kolačići", href: "/kolacici" },
    { label: "Uvjeti korištenja", href: "/uvjeti" },
  ],
} as const satisfies LegalDocument;

const cookies = {
  title: "Kolačići",
  description: "Nužni kolačići za prijavu i nacrt, a uz tvoj pristanak Google Analytics za broj posjeta i Meta Pixel za mjerenje oglasa na javnim stranicama.",
  version: "Nacrt od 27. prosinca 2026.",
  sections: [
    {
      heading: "1. Ukratko",
      blocks: [
        "Kolačići bez kojih stranica ne može raditi (prijava i spremanje nacrta) rade uvijek.",
        "Google Analytics, kojim brojimo posjete javnim stranicama, i Meta Pixel, koji služi za mjerenje i prikazivanje oglasa na Facebooku i Instagramu, učitavaju se samo ako klikneš „Prihvaćam”. Ako klikneš „Samo nužni”, ne učitavaju se. Izbor možeš promijeniti u svakom trenutku poveznicom „Postavke kolačića” u podnožju stranice.",
        "[POTVRDITI S PRAVNIKOM: izuzeće nužnih kolačića od privole i tekst privole za Google Analytics i Meta Pixel]",
      ],
    },
    {
      heading: "2. Koje kolačiće postavljamo",
      blocks: [
        {
          list: [
            "Sesija (nazivi počinju sa „sb-”): pamti tvoju prijavu i čuva pristup tvojim spomenima. Trajanje: [TRAJANJE KOLAČIĆA SESIJE].",
            "Nacrt: dok još nema upisane e-mail adrese, isti kolačić sesije veže nacrt uz tvoj preglednik, pa ga možeš nastaviti. [NAZIV I TRAJANJE DODATNOG KOLAČIĆA NACRTA, ako postoji]",
          ],
        },
        "To su kolačići prve strane: postavlja ih samo ova stranica.",
      ],
    },
    {
      heading: "3. Lokalna pohrana",
      blocks: [
        "U pohranu tvog preglednika spremamo ove zapise. Ostaju samo u njemu i ne sadrže ime, e-mail adresu ni sadržaj spomena:",
        {
          list: [
            "„trag-sape-privola”: tvoj izbor o kolačićima.",
            "„ts-livada-moji-tragovi”: brojevi cvjetova koje iz ovog preglednika ostaviš na Livadi sjećanja, da ih na njoj možeš ponovno naći.",
            "„trag-sape-prva-24-sata”: stavke koje označiš na popisu „Prva 24 sata”.",
            "„ts-galerija-reakcije”: tvoje reakcije u galeriji ljubimaca, uz broj fotografije, da vidiš što je već označeno i možeš to poništiti.",
            "„ts-newsletter-ponuda”: da se prozor s prijavom na newsletter u istom posjetu ne pokaže ponovno. Nestaje kad zatvoriš karticu.",
            "„trag-sape-kupnja-” i oznaka narudžbe: da se ista kupnja ne izbroji dvaput. Nastaje na stranici zahvale nakon plaćanja i nestaje kad zatvoriš karticu.",
          ],
        },
        "Prva četiri zapisa ostaju dok ih ne obrišeš u postavkama preglednika.",
      ],
    },
    {
      heading: "4. Plaćanje",
      blocks: [
        "Plaćanje se obavlja na stranici Stripea. Ondje vrijede Stripeova pravila i njegovi kolačići, potrebni za sigurnu obradu plaćanja.",
      ],
    },
    {
      heading: "5. Ugrađeni video",
      blocks: [
        "Video na spomenu učitava se tek kad ga pokreneš. Do tada se s vanjskog servisa ne dohvaća ništa i on ne postavlja kolačiće. Nakon pokretanja vrijede pravila servisa na kojem je video objavljen.",
      ],
    },
    {
      heading: "6. Zaštita obrazaca",
      blocks: [
        "Na javnim obrascima može se učitati provjera vanjskog pružatelja koja razlikuje ljude od automatiziranih prijava. [KOLAČIĆI I PODACI TE PROVJERE: upisati kad se uključi]",
      ],
    },
    {
      heading: "7. Oglašavanje: Meta Pixel (samo uz pristanak)",
      blocks: [
        "Ako pristaneš, na javnim informativnim stranicama (naslovnica, cjenik, primjer, Livada sjećanja, Vodič, alati, imenik, „Pokaži nam svog ljubimca” i početna stranica izrade) učitavamo Meta Pixel tvrtke Meta Platforms Ireland Ltd. On Meti šalje da je stranica posjećena, na Livadi sjećanja da je poslan cvijet, na početnoj stranici izrade da je izrada spomena započeta, na obrascu stranice „Pokaži nam svog ljubimca” da je fotografija poslana (bez same fotografije i rečenice), a kad u obrazac upišeš e-mail adresu (cvijet na Livadi sjećanja, newsletter, pitanje, kod za popust, fotografija ljubimca), i tu adresu, šifriranu (SHA-256) u tvom pregledniku. Meta je koristi da posjet poveže s oglasima i prikaže ih ljudima kojima su korisni; ime ljubimca nikad ne šaljemo.",
        "Pixel se nikad ne učitava na stranicama spomena, poveznicama „samo s linkom”, u izradi nakon prvog koraka i uređivanju spomena, na računu, prijavi, plaćanju, na stranicama cvjetova na Livadi sjećanja ni na stranicama pojedinih fotografija u galeriji ljubimaca. Jedina iznimka je stranica zahvale nakon plaćanja: na njoj Pixel i Google Analytics primaju samo da je kupnja obavljena, s iznosom i oznakom narudžbe, bez podataka o tebi. Meti ne šaljemo imena ljubimaca ni sadržaj spomena. E-mail adresu šaljemo samo šifriranu i samo ako je upišeš u obrazac na jednoj od navedenih javnih stranica, uz pristanak na kolačiće.",
        { list: ["_fbp: Metin kolačić koji prepoznaje preglednik između posjeta. Trajanje: 90 dana.", "_fbc: postavlja se samo kad na stranicu dolaziš klikom na Metin oglas. Trajanje: 90 dana."] },
        "Meta podatke obrađuje i prema vlastitim pravilima, a dio ih može prenositi izvan Europske unije. [POTVRDITI S PRAVNIKOM: zajednička odgovornost s Metom i prijenos podataka]",
      ],
    },
    {
      heading: "8. Analitika: Google Analytics 4 (samo uz pristanak)",
      blocks: [
        "Ako pristaneš, na istim javnim informativnim stranicama kao i Meta Pixel učitavamo Google Analytics 4 tvrtke Google Ireland Limited. Njime vidimo koliko ljudi dolazi, na koje stranice i odakle te koliko je cvjetova poslano na Livadu sjećanja, koliko je izrada spomena započeto i koliko je fotografija ljubimaca poslano (bez imena ljubimca i e-mail adrese), kako bismo znali koji su tekstovi i alati korisni.",
        "Google Analytics se nikad ne učitava na stranicama spomena, poveznicama „samo s linkom”, u izradi i uređivanju spomena, na računu, prijavi, plaćanju, na stranicama cvjetova na Livadi sjećanja ni na stranicama pojedinih fotografija u galeriji ljubimaca; ako s javne stranice prijeđeš na takvu, slanje se zaustavlja. Googleu ne šaljemo e-mail adrese, imena ljubimaca ni sadržaj spomena, a Googleovi signali i personalizacija oglasa su isključeni.",
        { list: ["_ga: Googleov kolačić koji razlikuje preglednike između posjeta. Trajanje: 2 godine.", "_ga_<ID>: čuva stanje posjeta za naše mjerenje. Trajanje: 2 godine."] },
        "Google podatke obrađuje i prema vlastitim pravilima, a dio ih može prenositi izvan Europske unije. [POTVRDITI S PRAVNIKOM: uvjeti obrade s Googleom i prijenos podataka]",
        "Posjete ne mjerimo drugim alatima koji koriste kolačiće.",
      ],
    },
    {
      heading: "9. Kako obrisati kolačiće",
      blocks: [
        "Kolačiće možeš obrisati ili blokirati u postavkama preglednika. Bez kolačića sesije prijava i spremanje nacrta ne rade.",
        "Ako je nacrt započet bez e-mail adrese, upiši e-mail prije brisanja kolačića. Inače nacrtu više nećeš moći pristupiti.",
      ],
    },
    {
      heading: "10. Kontakt",
      blocks: ["Pitanja o kolačićima šalji na info@tragsape.com."],
    },
  ],
  related: [
    { label: "Pravila privatnosti", href: "/privatnost" },
    { label: "Uvjeti korištenja", href: "/uvjeti" },
  ],
} as const satisfies LegalDocument;

export const legal = {
  draftNotice: "Nacrt — čeka pravni pregled prije lansiranja.",
  relatedTitle: "Povezano",
  terms,
  privacy,
  cookies,
} as const;
