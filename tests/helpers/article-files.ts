import { readdirSync, readFileSync } from "node:fs";
import type { ArticleSummary, Cluster } from "@/lib/content/types";

/** Stvarni članci iz `content/clanci`, u obliku popisa Vodiča, uz tekst i sirovo zaglavlje datoteke. */
export type ArticleFile = ArticleSummary & { body: string; head: string };

const folder = new URL("../../content/clanci/", import.meta.url);

function field(head: string, name: string): string {
  const raw = new RegExp(`^${name}:[ \\t]*(.+)$`, "m").exec(head)?.[1].trim() ?? "";
  return raw.startsWith('"') ? (JSON.parse(raw) as string) : raw;
}

export function readArticleFiles(): ArticleFile[] {
  return readdirSync(folder)
    .filter((name) => name.endsWith(".md"))
    .map((name) => {
      const text = readFileSync(new URL(name, folder), "utf8");
      const end = text.indexOf("\n---\n", 3);
      const head = text.slice(0, end);
      const slug = field(head, "slug");
      return {
        id: slug,
        slug,
        cluster: field(head, "cluster") as Cluster,
        title: field(head, "title"),
        excerpt: field(head, "excerpt") || null,
        publishedAt: null,
        animals: field(head, "animals").split(",").map((item) => item.trim()).filter(Boolean),
        body: text.slice(end + 5),
        head,
      };
    });
}

/** Spojeni članci: stara adresa → adresa članka u koji je spojen. */
export function mergedArticles(): Record<string, string> {
  return (JSON.parse(readFileSync(new URL("preusmjerenja.json", folder), "utf8")) as { map: Record<string, string> }).map;
}
