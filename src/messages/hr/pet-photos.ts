/**
 * Stranica „Pokaži nam svog ljubimca”: obrazac, zahvala, povlačenje, pregled u adminu i e-mailovi.
 * Dijelovi: page, publish, form, sent, withdraw, errors, admin, email. Galerija i komentari su u `pet-gallery.ts`.
 */
export const petPhotos = {
  page: {
    title: "Pokaži nam svog ljubimca",
    metaDescription:
      "Fotografije ljubimaca koje su podijelili njihovi vlasnici. Pogledaj ih, ostavi komentar i objavi svog ljubimca, bez računa.",
    lead: "Objavi fotografiju i jednu rečenicu: odmah ih vidi svatko, a račun nije potreban.",
    action: "Objavi svog ljubimca",
    /** Stvaran pas, objavljen s dopuštenjem vlasnika; nije izmišljeni primjer, pa nema tu oznaku. */
    example: {
      name: "Jacky",
      details: "jack russell, 11 godina",
      sentence: "Kapa mu je malo prevelika.",
      alt: "Bijeli pas sa smeđim mrljama oko očiju i crvenom božićnom kapom, pokraj okićenog drvca",
    },
    shareImage: {
      alt: "Pokaži nam svog ljubimca: pas Jacky s crvenom božićnom kapom",
      subtitle: "Objavi fotografiju i jednu rečenicu.",
    },
  },
  /** Stranica s obrascem, /pokazi-ljubimca/objavi. */
  publish: {
    title: "Objavi svog ljubimca",
    metaDescription: "Objavi fotografiju svog ljubimca i jednu rečenicu o njemu. Odmah je vidi svatko na stranici „Pokaži nam svog ljubimca”.",
    lead: "Za ljubimce koji su s tobom i za one kojih više nema.",
    safetyTitle: "Dobro je znati",
    safety: [
      "Fotografija je u pravilu na stranici odmah nakon slanja. Svatko je može vidjeti, komentirati i podijeliti.",
      "E-mailom ti šaljemo poveznicu kojom komentar možeš sakriti, a fotografiju povući.",
      "Na Facebook i Instagram ide samo ako to posebno dopustiš. Kad je ondje objavimo, javljamo ti e-mailom.",
      "Ne objavljujemo fotografije na kojima se vide djeca, ni ljudi koji to ne žele.",
    ],
    privacy: "Pravila privatnosti",
  },
  form: {
    title: "Tko je na fotografiji?",
    photo: {
      label: "Fotografija",
      choose: "Odaberi fotografiju",
      change: "Promijeni fotografiju",
      preparing: "Pripremam fotografiju…",
      hint: "Jedna fotografija, bez djece na njoj.",
      alt: "Odabrana fotografija",
    },
    name: "Ime ljubimca",
    namePlaceholder: "npr. Medo",
    species: "Vrsta",
    living: { label: "Je li ljubimac s tobom?", da: "S nama je", ne: "Više ga nema" },
    /** Oznaka i primjer rečenice prate odgovor na pitanje iznad; `any` stoji dok odgovora nema. */
    sentence: {
      any: { label: "Što želiš reći o ljubimcu?", placeholder: "" },
      da: { label: "Po čemu je poseban?", placeholder: "npr. Krade čarape i spava na njima." },
      ne: { label: "Što najviše pamtiš?", placeholder: "npr. Svako me jutro čekao pred vratima." },
      hint: "Jedna rečenica, do 200 znakova.",
    },
    email: "Tvoj e-mail",
    emailPlaceholder: "ime@primjer.hr",
    emailHint: "Na njega stiže poveznica kojom fotografiju možeš povući. Ne prikazuje se nikome.",
    required: "(obavezno)",
    optional: "(neobavezno)",
    submit: "Objavi fotografiju",
    sending: "Šaljem… {percent} %",
    finishing: "Još trenutak…",
    sendingStatus: "Fotografija se šalje.",
    /** Točan tekst dopuštenja za tragsape.com; sprema se uz fotografiju. Mijenja li se, mijenja se i ono što se sprema. */
    consent:
      "Fotografija je moja i na njoj nema djece. Dopuštam da se odmah javno vidi na tragsape.com, s imenom ljubimca i mojom rečenicom, i da je svatko može komentirati i podijeliti. Dopuštenje mogu povući u svakom trenutku.",
    /** Zasebno i neobavezno dopuštenje za društvene mreže; i ono se sprema točno ovako. */
    social:
      "Dopuštam i da je Trag šape, s imenom ljubimca i mojom rečenicom, objavi na svojoj Facebook i Instagram stranici i u oglasu za tu objavu. I to dopuštenje mogu povući u svakom trenutku.",
    /** Točan tekst privole za newsletter; sprema se uz prijavu, koja vrijedi tek kad se potvrdi iz e-maila. */
    newsletter: "Želim i jednom mjesečno nove vodiče (odjava je u svakom e-mailu).",
  },
  sent: {
    title: "Objavljeno",
    living: "Hvala na fotografiji. Sada je na stranici i svatko je može vidjeti, komentirati i podijeliti.",
    gone: "Hvala ti na uspomeni koju dijeliš s nama. Fotografija je sada na stranici i svatko je može vidjeti, komentirati i podijeliti.",
    /** Dnevno se odmah objavi ograničen broj fotografija; ostale prvo pregledamo. */
    waitingTitle: "Hvala, fotografija je stigla",
    waiting: "Fotografiju prvo pregledamo. Ako je sve u redu, pojavit će se na stranici.",
    receipt: "Na {email} šaljemo poveznicu kojom možeš sakriti komentar ili povući fotografiju.",
    newsletter: "Za nove vodiče stiže ti još jedan e-mail, ako ih već ne primaš. Prijava vrijedi tek kad je u njemu potvrdiš.",
    open: "Otvori fotografiju",
    gallery: "Pogledaj sve ljubimce",
    again: "Objavi još jednu",
    flower: {
      title: "Ako želiš, ostavi i cvijet",
      body: "Na Livadi sjećanja svaki cvijet nosi ime ljubimca kojeg više nema. Besplatan je, a ime je već upisano.",
      action: "Ostavi cvijet",
    },
  },
  withdraw: {
    metaTitle: "Povlačenje fotografije",
    title: "Povuci fotografiju",
    body: "Time povlačiš dopuštenje. Fotografiju odmah brišemo, zajedno s komentarima. Ako je objavljena i na Facebooku ili Instagramu, brišemo i tu objavu.",
    button: "Povuci fotografiju",
    pending: "Povlačim…",
    doneTitle: "Fotografija je povučena",
    done: "Kod nas je obrisana i više se ne prikazuje.",
    donePosted: "Kod nas je obrisana i više se ne prikazuje. Objavu na društvenoj mreži brišemo ručno, pa može proći malo vremena dok ne nestane. Ako je i dalje vidiš, piši nam na info@tragsape.com.",
    invalidTitle: "Poveznica nije ispravna",
    invalid: "Možda nije cijela ili je fotografija već obrisana. Otvori poveznicu ponovno iz e-maila ili nam piši na info@tragsape.com.",
    failed: "Povlačenje nije uspjelo. Pokušaj ponovno za trenutak.",
  },
  errors: {
    photo: "Odaberi fotografiju.",
    size: "Fotografija je prevelika. Najviše 12 MB.",
    type: "Ovu datoteku ne možemo otvoriti kao fotografiju. Pokušaj s drugom (JPG, PNG ili WebP).",
    name: "Upiši ime ljubimca: do 30 znakova, bez brojeva i simbola.",
    species: "Odaberi vrstu ljubimca.",
    living: "Označi je li ljubimac s tobom.",
    sentence: "Napiši jednu rečenicu do 200 znakova, bez psovki, poveznica, e-mail adresa i brojeva telefona.",
    email: "Upiši ispravnu e-mail adresu.",
    consent: "Bez ovog dopuštenja fotografiju ne možemo objaviti.",
    rate: "Previše slanja u kratkom vremenu. Pokušaj ponovno kasnije ili sutra.",
    failed: "Slanje nije uspjelo. Pokušaj ponovno za trenutak.",
  },
  admin: {
    title: "Fotografije ljubimaca",
    intro: "Fotografije sa stranice „Pokaži nam svog ljubimca”. Na stranici se vide odmah nakon slanja, a na društvene mreže ih stavljaš ti.",
    /** Dva dijela stranice: galerija na tragsape.com i objave na Facebooku i Instagramu. */
    parts: { label: "Dio", gallery: "Na stranici", social: "Za društvene mreže" },
    gallery: {
      filters: { all: "Sve", waiting: "Čekaju tebe", hidden: "Sakrivene" },
      about: {
        all: "Najnovije su prve. Sakrij fotografiju ako se na njoj vidi dijete ili čovjek koji to ne želi, ako je tuđa ili neprimjerena.",
        waiting: "Prijavljene, sakrivene koje još nitko nije pregledao i ranije fotografije bez odluke za društvene mreže.",
        hidden: "Ove fotografije posjetitelji ne vide. Vlasniku ne ide automatska poruka, pa mu razlog javi e-mailom. Ona koja se na stranici nikad nije vidjela briše se 6 mjeseci nakon slanja, a ostale ostaju dok ih netko ne povuče.",
      },
      empty: { all: "Još nema fotografija.", waiting: "Ništa ne čeka.", hidden: "Nema sakrivenih fotografija." },
      status: { visible: "Na stranici", hidden: "Sakrivena", none: "Čeka dopuštenje vlasnika" },
      noConsent:
        "Dopuštenje vrijedi samo za društvene mreže. Na stranicu je može staviti samo vlasnik fotografije, poveznicom iz e-maila.",
      /** Datum već završava točkom. */
      invited: "Poziv je poslan {date}",
      notInvited: "Poziv još nije poslan.",
      decideSocial: "Odluči za društvene mreže",
      open: "Otvori na stranici",
      hide: "Sakrij",
      restore: "Vrati",
      /** Za fotografiju koja se na stranici još nikad nije vidjela. */
      show: "Prikaži",
      ok: "U redu je",
      keepHidden: "Ostavi sakriveno",
      unreviewed: "Još nije pregledana. Odluči smije li na stranicu.",
      reports: { one: "prijava", few: "prijave", other: "prijava" },
      reasons: { neprimjereno: "neprimjeren sadržaj", tudja: "tuđa fotografija", dijete: "dijete na fotografiji", drugo: "nešto drugo" },
      social: { yes: "Dopuštene su i društvene mreže.", no: "Društvene mreže nisu dopuštene." },
      comments: {
        count: { one: "komentar", few: "komentara", other: "komentara" },
        hidden: "Sakriven",
        ownerHidden: "Sakrio ga je vlasnik fotografije",
        delete: "Obriši",
        deleteConfirm: "Obrisati komentar? Ne može se vratiti.",
      },
    },
    reminder:
      "Ne objavljujemo fotografije na kojima se vide djeca ni ljudi koji to ne žele. Ako postoji sumnja, fotografiju odbij.",
    filters: { new: "Nove", approved: "Odobrene", posted: "Objavljene", rejected: "Odbijene", withdrawn: "Povučene" },
    about: {
      new: "Ovdje su samo fotografije čiji je vlasnik dopustio društvene mreže. Odluka vrijedi samo za njih; na stranici se ništa ne mijenja.",
      approved: "Odobrena fotografija čeka da je objaviš na Facebooku ili Instagramu i ovdje upišeš adresu objave.",
      posted: "Objavljena fotografija čuva se dok vlasnik ne povuče dopuštenje.",
      rejected: "Odbijena ne ide na društvene mreže. Ako nije ni na stranici, briše se 30 dana nakon odluke.",
      withdrawn: "Povučena fotografija je kod nas obrisana. Ako je bila objavljena, obriši objavu i ugasi oglas.",
    },
    empty: "Nema fotografija u ovom stanju.",
    living: "S nama je",
    gone: "Više ga nema",
    received: "Stigla {date}",
    photoAlt: "Fotografija uz ime {name}",
    openFull: "Otvori veću fotografiju uz ime {name} (nova kartica)",
    download: "Preuzmi punu fotografiju",
    noPhoto: "Slike više nema.",
    consent: "Dopuštenje od {date}",
    approve: "Odobri",
    reject: "Odbij",
    reopen: "Vrati u nove",
    unpost: "Vrati u odobrene",
    unpostConfirm:
      "Vrati fotografiju u odobrene samo ako nije objavljena ili je adresa pogrešna. Upisana adresa objave se briše.",
    withdraw: "Povuci na zahtjev pošiljatelja",
    post: {
      label: "Adresa objave",
      placeholder: "https://www.facebook.com/…",
      hint: "Na {email} odmah stiže e-mail s poveznicom na objavu, samo jednom.",
      hintSent: "E-mail o objavi poslan je {date} i ne šalje se ponovno.",
      submit: "Objavljeno je",
      sending: "Spremam i šaljem…",
      open: "Otvori objavu",
      date: "Objavljena {date}",
      notified: "E-mail poslan {date}",
      notNotified: "E-mail nije poslan. Prvih dana nakon objave šaljemo ga ponovno jednom dnevno.",
    },
    errors: {
      url: "Upiši adresu objave na Facebooku ili Instagramu. Počinje s https://www.facebook.com/ ili https://www.instagram.com/.",
      changed: "Fotografija je u međuvremenu promijenjena, povučena ili obrisana. Osvježi stranicu.",
      failed: "Promjena nije spremljena. Pokušaj ponovno.",
    },
  },
  email: {
    /** Umjesto `petGalleryEmail.published`, kad fotografija prvo čeka naš pregled. */
    received: {
      subject: "Primili smo fotografiju",
      heading: "Primili smo fotografiju",
      living: "Hvala ti. Fotografija je stigla, uz ime {name}.",
      gone: "Hvala ti što s nama dijeliš ovu uspomenu. Fotografija je stigla, uz ime {name}.",
      next: "Ovu fotografiju prvo pregledamo. Kad se pojavi na našoj stranici, javljamo ti e-mailom.",
      private: "Dok je ne prikažemo, vidimo je samo mi. Ako je ne objavimo, brišemo je najkasnije nakon 6 mjeseci.",
    },
    /** Kad je objavljena na Facebooku ili Instagramu; o galeriji javlja `petGalleryEmail.published`. */
    posted: {
      subject: "{name} je na našim društvenim mrežama",
      heading: "{name} je na našim društvenim mrežama",
      living: "Fotografiju i tvoju rečenicu objavili smo na Facebooku ili Instagramu. Hvala ti.",
      gone: "Fotografiju i tvoju rečenicu objavili smo na Facebooku ili Instagramu. Hvala ti što s nama dijeliš ovu uspomenu.",
      shareLiving: "Podijeli objavu s prijateljima, da je vide i oni.",
      shareGone: "Ako želiš, podijeli objavu s obitelji i prijateljima.",
      button: "Pogledaj objavu",
    },
    /** Ista napomena u oba e-maila vlasniku fotografije. */
    withdraw: "Ako se predomisliš, fotografiju možeš povući ovdje: {url}",
    /** Odobrena fotografija bez upisane adrese objave: možda je već u planu ili objavljena. */
    ownerWithdrawnApproved: {
      subject: "Povučena je odobrena fotografija",
      heading: "Povučena je odobrena fotografija",
      body: "Dopuštenje za ovu fotografiju je povučeno: {name}. Ako je u planu objava, makni je. Ako je već objavljena, obriši objavu i ugasi oglas.",
      button: "Otvori fotografije",
    },
    ownerWithdrawn: {
      subject: "Obriši objavu: povučena je fotografija",
      heading: "Povučena je već objavljena fotografija",
      body: "Povučeno je dopuštenje za fotografiju uz ime {name}. Kod nas je fotografija obrisana, a objavu treba obrisati ručno.",
      link: "Objava: {url}",
      ads: "Ako je uz objavu išao oglas, ugasi i njega.",
      footnote: "Ova obavijest stiže jednom.",
    },
  },
} as const;
