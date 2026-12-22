import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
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

function deploy(options: { commit?: string; force?: boolean; build?: "ok" | "fail" } = {}): { ok: boolean; output: string } {
  tool("npm", options.build === "fail" ? 'if [ "$2" = build ]; then exit 1; fi' : "exit 0");
  tool("git", `if [ "$1" = ls-remote ]; then printf '${options.commit ?? COMMIT}\\trefs/heads/x\\n'; else mkdir -p "\${@: -1}"; fi`);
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
  for (const name of ["systemctl", "curl", "npx"]) tool(name, "exit 0");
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
});
