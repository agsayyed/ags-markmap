/**
 * Pure (DOM-free) helpers that attach `href`s to headings for the auto-detect
 * path when `ags_markmap_link_from_toc: true` is set.
 *
 * Heading depth is derived from the rendered "On this Page" TOC rather than
 * from Hugo config. Hugo already filtered that TOC to exactly
 * `markup.tableOfContents.startLevel..endLevel`, so keeping only the headings
 * the TOC links to respects those levels by construction, with no extra
 * plumbing and no chance of the map and the TOC disagreeing.
 */

export interface LinkableItem {
  level: number;
  text: string;
  id?: string;
  href?: string;
  /** ContentElement discriminator; list items pass through untouched. */
  type?: string;
}

/** Return the element id a TOC anchor points at (`#foo` → `foo`), or null. */
export function idFromHref(href: string | null | undefined): string | null {
  if (!href) return null;
  const hash = href.indexOf('#');
  if (hash === -1) return null;
  const raw = href.slice(hash + 1);
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

const isListItem = (item: LinkableItem): boolean => item.type === 'list-item';

/** Fallback: link every heading that has an id to `#<id>`; others stay plain. */
function linkByHeadingIds<T extends LinkableItem>(items: T[]): T[] {
  return items.map((item) => {
    if (isListItem(item) || !item.id) return item;
    return { ...item, href: `#${item.id}` };
  });
}

/**
 * Link headings from the TOC.
 *
 * - `tocHrefs` non-empty: keep only headings whose id the TOC links to, and
 *   use the TOC's own href. Headings outside startLevel..endLevel are not in
 *   the TOC, so they drop out of the map.
 * - `tocHrefs` null/empty (landing layouts, pages without a TOC), or a TOC
 *   that matches none of the page headings: fall back to heading ids.
 *
 * List items (includeListItems) are never filtered or linked here; they keep
 * whatever href their own anchor gave them.
 */
export function linkHeadings<T extends LinkableItem>(items: T[], tocHrefs: string[] | null): T[] {
  if (!tocHrefs || tocHrefs.length === 0) {
    return linkByHeadingIds(items);
  }

  const hrefById = new Map<string, string>();
  for (const href of tocHrefs) {
    const id = idFromHref(href);
    if (id && !hrefById.has(id)) hrefById.set(id, href);
  }

  const linked: T[] = [];
  let headingsKept = 0;
  for (const item of items) {
    if (isListItem(item)) {
      linked.push(item);
      continue;
    }
    const href = item.id ? hrefById.get(item.id) : undefined;
    if (href) {
      linked.push({ ...item, href });
      headingsKept += 1;
    }
  }

  // A TOC that matches nothing is treated as no TOC, so the map still renders.
  return headingsKept > 0 ? linked : linkByHeadingIds(items);
}
