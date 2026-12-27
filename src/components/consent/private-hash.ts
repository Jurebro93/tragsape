/**
 * Dio adrese iza znaka # koji nosi ime ljubimca (npr. `/izradi#ime=Medo&vrsta=pas`). Preglednik ga ne
 * šalje poslužitelju, ali ga GA4 i Meta Pixel čitaju iz adrese. Zato ga i mjerenje i obrazac uzimaju
 * kroz ovaj modul: tko god prvi stigne, dio iza # makne iz adrese i zapamti ga samo u memoriji
 * (nikad u pregledniku), pa redoslijed učitavanja komponenata nije važan.
 */

/** Praćene stranice na koje druga stranica šalje ime ljubimca iza znaka #. */
const PRIVATE_HASH_PATHS = new Map<string, (hash: string) => boolean>([
  ["/izradi", () => true],
  // Na livadi se miče samo poveznica za ostavljanje cvijeta (#trag, #trag&ime=Medo, #ime=Medo); obična sidra ostaju.
  ["/livada", (hash) => /(?:^#|&)(?:trag|ime)(?:=|&|$)/.test(hash)],
]);

let stashed: { path: string; hash: string } | null = null;

function cleanPath(pathname: string): string {
  return pathname.replace(/\/+$/, "") || "/";
}

/**
 * Nextov router pamti adresu na koju je otišao, zajedno s dijelom iza #, i pri prvoj sljedećoj promjeni
 * (npr. osvježavanju nakon brisanja nacrta) vratio bi je u preglednik. Njegov `replaceState` prati samo
 * zapise bez vlastite oznake `__NA`; aktivan je tek nakon prvog učitavanja, zato se javlja malo poslije.
 */
function tellRouter(path: string): void {
  setTimeout(() => {
    if (typeof window === "undefined" || !Object.hasOwn(window.history, "replaceState")) {
      return;
    }
    const { pathname, search, hash } = window.location;
    if (cleanPath(pathname) !== path || hash !== "") {
      return;
    }
    const state = { ...(window.history.state as Record<string, unknown> | null) };
    delete state.__NA;
    window.history.replaceState(state, "", `${pathname}${search}`);
  }, 0);
}

/** Miče privatni dio iza # iz adrese i vraća ga; null kad ga nema. */
function cutPrivateHash(): { path: string; hash: string } | null {
  const { pathname, search, hash } = window.location;
  const path = cleanPath(pathname);
  if (hash.length <= 1 || !PRIVATE_HASH_PATHS.get(path)?.(hash)) {
    return null;
  }
  window.history.replaceState(window.history.state, "", `${pathname}${search}`);
  tellRouter(path);
  return { path, hash };
}

/** Miče dio iza # iz adrese i pamti ga za obrazac. Zove se prije svakog slanja mjerenju. */
export function stashPrivateHash(): void {
  stashed = cutPrivateHash() ?? stashed;
}

/** Zadnja provjera prije slanja događaja: ime je obrazac već preuzeo, pa se ovdje samo miče iz adrese. */
export function dropPrivateHash(): void {
  cutPrivateHash();
}

/** Dio iza # namijenjen ovoj stranici, jednom; prazan niz kad ga nema. Nakon čitanja se zaboravlja. */
export function takePrivateHash(): string {
  stashPrivateHash();
  const current = stashed;
  stashed = null;
  return current && current.path === cleanPath(window.location.pathname) ? current.hash : "";
}

/** Adresa stranice za mjerenje: uvijek bez dijela iza #, a onaj s imenom prije toga se makne iz adrese. */
export function trackedPageLocation(): string {
  stashPrivateHash();
  const { origin, pathname, search } = window.location;
  return `${origin}${pathname}${search}`;
}
