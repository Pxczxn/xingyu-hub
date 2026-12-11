import { COMMUNITY_RULES_SLUG, type GuidePage } from "@/api/guide/guide.types";

export type GuideCatalogEntry = {
  slug: string;
  title: string;
  href: string;
  description?: string;
};

export function guideHref(slug: string): string {
  return slug === COMMUNITY_RULES_SLUG ? "/rules" : `/guide/${slug}`;
}

export function guideExcerpt(body: string, max = 72): string | undefined {
  if (!body) return undefined;
  let inFence = false;
  for (const raw of body.split(/\r?\n/)) {
    if (/^ {0,3}```/.test(raw)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const text = trimmed
      .replace(/^\s*[-*+]\s+/, "")
      .replace(/^\s*\d+\.\s+/, "")
      .replace(/^\s*>\s?/, "")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .trim();
    if (!text) continue;
    return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
  }
  return undefined;
}

export function toGuideCatalog(
  pages: readonly Pick<GuidePage, "slug" | "title" | "body">[],
): GuideCatalogEntry[] {
  return pages.map((page) => ({
    slug: page.slug,
    title: page.title,
    href: guideHref(page.slug),
    description: guideExcerpt(page.body),
  }));
}

export function adjacentGuides(
  slug: string,
  catalog: readonly GuideCatalogEntry[],
): {
  previous?: GuideCatalogEntry;
  next?: GuideCatalogEntry;
} {
  const index = catalog.findIndex((entry) => entry.slug === slug);
  if (index < 0) return {};
  return {
    previous: catalog[index - 1],
    next: catalog[index + 1],
  };
}
