import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

/**
 * `deploy/hetzner/deploy.sh` u privremenoj mapi, sa zamjenama za git, npm, sudo i systemctl. Čuva
 * pravilo s vrha skripte: stara verzija radi sve dok nova nije spremna.
 */

const COMMIT = "a".repeat(40);
const OTHER = "b".repeat(40);
let root: string;

function tool(name: string, body: string): void {
  const path = join(root, "bin", name);
  writeFileSync(path, `#!/bin/bash\n${body}\n`);
  chmodSync(path, 0o755);
}

type Options = { commit?: string; force?: boolean; build?: "ok" | "fail"; lint?: "ok" | "fail"; access?: "kljuc" | "javno" | "nema" };

function deploy(options: Options = {}): { ok: boolean; output: string } {
  const failing = [options.build === "fail" ? "build" : "", options.lint === "fail" ? "lint" : ""].filter(Boolean);
  tool("npm", [...failing.map((step) => `[ "$2" = ${step} ] && exit 1`), "exit 0"].join("\n"));
  // GitHub: s dodanim ključem (kljuc), javan bez ključa (javno) ili nedostupan (nema).
  const reachable = { kljuc: "*", javno: "https://*", nema: "nigdje" }[options.access ?? "javno"];
  tool("git", [
    `echo "$* | $GIT_SSH_COMMAND | $GIT_TERMINAL_PROMPT" >> "${root}/git"`,
    `if [ "$1" = ls-remote ]; then case "$2" in ${reachable}) printf '${options.commit ?? COMMIT}\\trefs/heads/x\\n' ;; *) echo odbijeno >&2; exit 128 ;; esac; else mkdir -p "\${@: -1}"; fi`,
  ].join("\n"));
  try {
    const output = execFileSync("bash", [join(root, "deploy.sh"), ...(options.force ? ["--force"] : [])], {
      env: { ...process.env, PATH: `${join(root, "bin")}:${process.env.PATH}` },
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { ok: true, output };
  } catch (error) {
    return { ok: false, output: String((error as { stdout?: string }).stdout ?? "") };
  }
}

const envFile = () => readFileSync(join(root, "etc/env"), "utf8");
const current = () => readlinkSync(join(root, "srv/current"));

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "tragsape-deploy-"));
  for (const folder of ["bin", "etc", "srv/releases", "usr"]) mkdirSync(join(root, folder), { recursive: true });
  const script = readFileSync(new URL("../deploy/hetzner/deploy.sh", import.meta.url), "utf8")
    .replaceAll("/srv/tragsape", join(root, "srv"))
    .replaceAll("/etc/tragsape", join(root, "etc"))
    .replaceAll("/etc/systemd", join(root, "etc/systemd"))
    .replaceAll("/run/", `${root}/`)
    .replaceAll("/usr/local", join(root, "usr"))
    .replaceAll("/opt/node/bin", join(root, "bin"));
  writeFileSync(join(root, "deploy.sh"), script);
  writeFileSync(join(root, "etc/branch"), "x\n");
  // Bez novog retka na kraju: ključ se ne smije spojiti sa zadnjom postavkom.
  writeFileSync(join(root, "etc/env"), "HASH_SECRET=tajna");
  // sudo -u app -H <naredba>
  tool("sudo", 'shift 3; exec "$@"');
  for (const name of ["systemctl", "curl", "npx", "chown"]) tool(name, "exit 0");
  tool("ssh-keygen", 'while [ $# -gt 0 ]; do [ "$1" = -f ] && file="$2"; shift; done; echo "tajni $RANDOM$RANDOM" > "$file"; echo "ssh-ed25519 AAAA javni" > "$file.pub"');
  // Verzija koja upravo radi, u mapi imenovanoj po starom (samo commit).
  mkdirSync(join(root, "srv/releases", COMMIT));
  writeFileSync(join(root, "srv/releases", COMMIT, ".release"), `${COMMIT}\n`);
  symlinkSync(join(root, "srv/releases", COMMIT), join(root, "srv/current"));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("deploy.sh", () => {
  it("--force na istoj verziji ne dira onu koja radi, ni kad izgradnja padne", () => {
    const before = current();
    expect(deploy({ force: true, build: "fail" }).ok).toBe(false);
    expect(current()).toBe(before);
    expect(existsSync(join(before, ".release"))).toBe(true);
    // Neuspjela izgradnja ne ostavlja mapu iza sebe.
    expect(readdirSync(join(root, "srv/releases"))).toEqual([COMMIT]);

    expect(deploy({ force: true }).ok).toBe(true);
    expect(current()).not.toBe(before);
    expect(readFileSync(join(current(), ".release"), "utf8").trim()).toBe(COMMIT);
    expect(existsSync(before)).toBe(true);
    // Ista verzija bez --force: commit se prepoznaje iz .release, ne iz imena mape.
    const after = current();
    expect(deploy()).toEqual({ ok: true, output: "" });
    expect(current()).toBe(after);
  });

  it("ključ poslužiteljskih akcija stvara jednom, ne ispisuje ga i ne dira ostale postavke", () => {
    const first = deploy({ commit: OTHER });
    const lines = envFile().trim().split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe("HASH_SECRET=tajna");
    const key = /^NEXT_SERVER_ACTIONS_ENCRYPTION_KEY=(\S+)$/.exec(lines[1])?.[1] ?? "";
    expect(Buffer.from(key, "base64")).toHaveLength(32);
    expect(first.output).not.toContain(key);

    const saved = envFile();
    deploy({ commit: OTHER, force: true });
    expect(envFile()).toBe(saved);
  });

  describe("preuzimanje koda", () => {
    const etc = (name: string) => readFileSync(join(root, "etc", name), "utf8").trim();
    const gitCalls = () => readFileSync(join(root, "git"), "utf8").trim().split("\n");

    it("dok ključ nije dodan na GitHub, javni repozitorij preuzima se kao i prije", () => {
      expect(deploy({ commit: OTHER, access: "javno" }).ok).toBe(true);
      expect(etc("kod-pristup")).toBe("javno");
      expect(gitCalls().at(-1)).toContain("--branch x https://github.com/");
    });

    it("s dodanim ključem i provjera i klon idu ključem, uz stalni ključ GitHubova poslužitelja", () => {
      expect(deploy({ commit: OTHER, access: "kljuc" }).ok).toBe(true);
      expect(etc("kod-pristup")).toBe("kljuc");
      expect(gitCalls()).toHaveLength(2);
      for (const call of gitCalls()) {
        expect(call).toContain("git@github.com:");
        expect(call).toContain(`ssh -i ${join(root, "etc/deploy-key")} `);
        expect(call).toContain("StrictHostKeyChecking=yes");
        expect(call.endsWith("| 0")).toBe(true);
      }
      expect(etc("github-known-hosts")).toMatch(/^github\.com ssh-ed25519 \S+$/);
    });

    it("ključ nastaje jednom, čitljiv je samo vlasniku i ne ispisuje se", () => {
      const { output } = deploy({ commit: OTHER });
      const key = etc("deploy-key");
      expect(statSync(join(root, "etc/deploy-key")).mode & 0o777).toBe(0o600);
      expect(output).not.toContain(key);
      deploy({ commit: OTHER, force: true });
      expect(etc("deploy-key")).toBe(key);
    });

    it("kad se kod ne može preuzeti, stara verzija ostaje i stanje je zapisano", () => {
      const before = current();
      const result = deploy({ commit: OTHER, access: "nema" });
      expect(result.ok).toBe(false);
      expect(result.output).toContain("ključ nije dodan");
      expect(etc("kod-pristup")).toBe("nema");
      expect(current()).toBe(before);
      expect(existsSync(join(root, "srv/failed"))).toBe(false);
      // Čim ključ proradi, isti commit se izgradi.
      expect(deploy({ commit: OTHER, access: "kljuc" }).ok).toBe(true);
      expect(readFileSync(join(current(), ".release"), "utf8").trim()).toBe(OTHER);
    });
  });

  describe("dojava o neuspjelom deployu", () => {
    const SECRET = "tajna posla $HOME";
    /** Pozivi aplikaciji: argumenti naredbe i ono što je dobila na ulaz. */
    const calls = () => (existsSync(join(root, "calls")) ? readFileSync(join(root, "calls"), "utf8") : "");
    /** Zamjena za curl koja bilježi samo dojavu i vraća zadani ishod. */
    const app = (exit: number, health = 0) =>
      tool("curl", `case "$*" in *api/cron/deploy*) { printf '%s\\n' "$*"; cat; } >> "${root}/calls"; echo odgovor; echo greska >&2; exit ${exit} ;; *) exit ${health} ;; esac`);

    beforeEach(() => writeFileSync(join(root, "etc/env"), `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY=x\nCRON_SECRET='${SECRET}'\n`));

    it("izgradnja i provjere koje padnu javljaju se s commitom i korakom, a tajna nije u naredbi ni u zapisu", () => {
      app(0);
      expect(deploy({ commit: OTHER, build: "fail" }).ok).toBe(false);
      expect(calls()).toContain(`{"commit":"${OTHER}","step":"izgradnja"}`);
      expect(calls()).toContain("http://127.0.0.1:3000/api/cron/deploy");
      const [command, stdin] = calls().trim().split("\n");
      expect(command).not.toContain(SECRET);
      expect(stdin).toBe(`Authorization: Bearer ${SECRET}`);

      // Isti commit se ne gradi ponovno, pa se i ne javlja ponovno.
      expect(deploy({ commit: OTHER }).ok).toBe(true);
      expect(calls().match(/api\/cron\/deploy/g)).toHaveLength(1);

      const lint = deploy({ commit: "c".repeat(40), lint: "fail" });
      expect(calls()).toContain(`{"commit":"${"c".repeat(40)}","step":"lint"}`);
      tool("npx", "exit 1");
      const types = deploy({ commit: "d".repeat(40) });
      expect(calls()).toContain(`{"commit":"${"d".repeat(40)}","step":"tipovi"}`);
      for (const { ok, output } of [lint, types]) {
        expect(ok).toBe(false);
        expect(output).not.toContain(SECRET);
      }
      // Uspješan deploy ne javlja ništa.
      tool("npx", "exit 0");
      rmSync(join(root, "calls"));
      expect(deploy({ commit: "e".repeat(40) }).ok).toBe(true);
      expect(calls()).toBe("");
    });

    it("kad ni dojava ne uspije ili tajne nema, skripta radi i ispisuje isto kao bez nje", () => {
      const state = () => ({ current: current(), failed: readFileSync(join(root, "srv/failed"), "utf8"), releases: readdirSync(join(root, "srv/releases")) });
      const attempt = () => {
        rmSync(join(root, "srv/failed"), { force: true });
        return { result: deploy({ commit: OTHER, build: "fail" }), state: state() };
      };
      app(0);
      const reported = attempt();
      expect(reported.state).toEqual({ current: join(root, "srv/releases", COMMIT), failed: `${OTHER}\n`, releases: [COMMIT] });
      expect(reported.result.output).toMatch(/izgradnja nije uspjela, ostaje a{40}\n$/);
      app(22);
      expect(attempt()).toEqual(reported);
      const saved = envFile();
      writeFileSync(join(root, "etc/env"), saved.replace(/^CRON_SECRET=.*$/m, ""));
      rmSync(join(root, "calls"));
      expect(attempt()).toEqual(reported);
      expect(calls()).toBe("");
    });

    it("verzija koja se ne javi nakon pokretanja vraća prethodnu i javlja to", () => {
      app(0, 1);
      tool("sleep", "exit 0");
      const before = current();
      expect(deploy({ commit: OTHER }).ok).toBe(false);
      expect(current()).toBe(before);
      expect(calls()).toContain(`{"commit":"${OTHER}","step":"pokretanje"}`);
    });
  });
});
