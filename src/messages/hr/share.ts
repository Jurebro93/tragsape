/** Dijeljenje spomena, Livade, traga i članka: gumb, prozor i poruke koje se šalju. */
export const share = {
  button: "Podijeli",
  title: "Podijeli",
  close: "Zatvori",
  whatsapp: "WhatsApp",
  viber: "Viber",
  facebook: "Facebook",
  messenger: "Messenger",
  instagram: "Instagram (slika)",
  email: "E-mail",
  copy: "Kopiraj poveznicu",
  copied: "Poveznica je kopirana.",
  more: "Više mogućnosti",
  instagramSaved: "Slika je spremljena. Objavi je na Instagramu (priča ili objava); poveznicu smo kopirali, pa je možeš zalijepiti uz nju.",
  instagramFailed: "Slika se nije mogla pripremiti. Pokušaj ponovno za trenutak.",
  copyFailed: "Kopiranje nije uspjelo. Poveznica: {url}",
  /** Poruke koje odlaze uz poveznicu. Ime ljubimca uvijek u nominativu. */
  texts: {
    memorial: "{name} ima svoju spomen-stranicu na Tragu šape. Na njoj možeš zapaliti svijeću ili ostaviti poruku u knjizi sjećanja.",
    trail: "{name} ima svoj cvijet na Velikoj livadi. Ako i ti pamtiš ljubimca, možeš mu ostaviti trag.",
    meadow: "Velika livada na Tragu šape: svaki cvijet je jedan ljubimac kojeg netko pamti. Možeš ostaviti trag i svom.",
    article: "{title}",
  },
  emailSubject: "Trag šape",
  publishedPrompt: "Podijeli spomen s obitelji i prijateljima",
  trailPrompt: "Podijeli cvijet",
} as const;
