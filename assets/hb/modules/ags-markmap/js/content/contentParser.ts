import { HeadingElement, ContentElement } from '../types/markmap.types';
import log from '../utils/logger';
import { linkHeadings, LinkableItem } from './tocLinker';

export class ContentParser {
  public extractHeadings(): HeadingElement[] {
    log.debug('Starting heading extraction');

    const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6'))
      .filter((h) => this.isValidHeading(h as HTMLElement))
      .map((h) => this.createHeadingElement(h as HTMLElement))
      .filter((h) => h.text.length > 0);

    log.debug(`Found ${headings.length} valid headings`);
    return headings;
  }

  public extractContentElements(): ContentElement[] {
    log.debug('Starting content element extraction (headings + lists)');

    const container = this.getContentContainer();
    if (!container) {
      log.debug('No content container found; nothing to extract');
      return [];
    }

    const elements: ContentElement[] = [];
    let currentHeadingLevel = 1;

    // Walk direct and nested children to capture headings and lists in DOM order
    const walk = (node: Element): void => {
      const tag = node.tagName?.toLowerCase();

      if (/^h[1-6]$/.test(tag)) {
        const el = node as HTMLElement;
        if (this.isValidHeading(el)) {
          const text = this.cleanHeadingText(el.textContent || '');
          if (text.length > 0) {
            currentHeadingLevel = parseInt(tag.charAt(1));
            elements.push({ type: 'heading', level: currentHeadingLevel, text, id: el.id || undefined, element: el });
          }
        }
      } else if (tag === 'ul' || tag === 'ol') {
        const ordered = tag === 'ol';
        Array.from(node.querySelectorAll(':scope > li')).forEach((li) => {
          const { text, href } = this.extractListItemContent(li as HTMLElement);
          if (text.length > 0) {
            elements.push({
              type: 'list-item',
              level: currentHeadingLevel,
              text,
              href,
              ordered,
              element: li as HTMLElement
            });
          }
        });
      } else {
        // Recurse into generic containers (div, section, article, etc.)
        Array.from(node.children).forEach(walk);
      }
    };

    Array.from(container.children).forEach(walk);

    log.debug(`Extracted ${elements.length} content elements (headings + list items)`);
    return elements;
  }

  /**
   * Collect the hrefs of the theme's "On this Page" TOC.
   *
   * HB docs and blog layouts render it as `nav#TableOfContents` (inside
   * `.hb-docs-doc-toc` / `.hb-blog-post-toc`) with nested `ul > li > a[href="#id"]`.
   * Returns null when the page has no TOC (e.g. landing layouts).
   */
  public extractTocHrefs(): string[] | null {
    const toc = document.getElementById('TableOfContents');
    if (!toc) return null;
    const hrefs = Array.from(toc.querySelectorAll('a[href]'))
      .map((a) => a.getAttribute('href') || '')
      .filter((href) => href.length > 0);
    return hrefs.length > 0 ? hrefs : null;
  }

  /** Attach hrefs to headings from the TOC, falling back to heading ids when there is no TOC. */
  public linkFromToc<T extends LinkableItem>(items: T[]): T[] {
    const hrefs = this.extractTocHrefs();
    if (hrefs) {
      log.debug(`linkFromToc: TOC found with ${hrefs.length} links; using it for links and heading depth`);
    } else {
      log.debug('linkFromToc: no TOC on this page; linking headings by their id');
    }
    return linkHeadings(items, hrefs);
  }

  private getContentContainer(): Element | null {
    const selectors = [
      '.hb-docs-doc-content', '.hb-docs-content', '.docs-content',
      '.hb-landing-content', '.landing-content', '.page-content',
      '.content', 'main .container', 'main', 'article'
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) return el;
    }

    // Fallback: find the lowest common ancestor of all page headings,
    // excluding nav/header/footer/sidebar elements
    const headings = Array.from(
      document.querySelectorAll('h1, h2, h3, h4, h5, h6')
    ).filter((h) => !h.closest('nav, header, footer, aside, .hb-docs-sidebar, .hb-docs-toc, .navbar'));

    if (headings.length === 0) return null;

    // Walk up from the first heading until we find an ancestor that contains all headings
    let ancestor: Element | null = headings[0].parentElement;
    while (ancestor && ancestor !== document.body) {
      if (headings.every((h) => ancestor!.contains(h))) {
        log.debug(`getContentContainer: using ancestor <${ancestor.tagName.toLowerCase()}> as fallback`);
        return ancestor;
      }
      ancestor = ancestor.parentElement;
    }

    // Last resort: body (will include the whole page — headings-only fallback is safer here)
    log.warn('getContentContainer: could not find a scoped container, list items may include navigation noise');
    return document.body;
  }

  private extractListItemContent(li: HTMLElement): { text: string; href?: string } {
    const anchor = li.querySelector('a');
    if (anchor) {
      return {
        text: this.cleanHeadingText(anchor.textContent || ''),
        href: anchor.getAttribute('href') || undefined
      };
    }
    return { text: this.cleanHeadingText(li.textContent || '') };
  }

  private isValidHeading(element: HTMLElement): boolean {
    const parent = element.closest('.hb-docs-sidebar, .hb-docs-toc, nav, .navbar, .breadcrumb');
    const textContent = element.textContent?.trim();
    return !parent && Boolean(textContent && textContent.length > 0);
  }

  private createHeadingElement(element: HTMLElement): HeadingElement {
    const text = this.cleanHeadingText(element.textContent || element.innerText || '');
    const level = parseInt(element.tagName.charAt(1));
    return { level, text, id: element.id || undefined, element };
  }

  private cleanHeadingText(text: string): string {
    text = text.replace(/[§¶#↵⌘∞†‡★☆♦♠♣♥←→↑↓]/g, '');
    text = text.replace(/[\u00A0-\u00FF\u2000-\u206F\u2E00-\u2E7F]/g, ' ');
    text = text.replace(/\s+/g, ' ');
    return text.trim();
  }

  /**
   * The page's own title, for the root node. Hugo's browser title also holds
   * the section and site names ("Lesson · Course · Site"), so prefer the
   * og:title meta tag, which holds the page title alone. Without it, cut the
   * browser title at the first separator it uses.
   */
  public getPageTitle(): string {
    const ogTitle = document
      .querySelector('meta[property="og:title"]')
      ?.getAttribute('content')
      ?.trim();
    if (ogTitle) return ogTitle;

    const fullTitle = document.title.trim() || 'Page Content';
    for (const separator of [' · ', ' - ', ' | ', ' — ', ' – ']) {
      if (fullTitle.includes(separator)) return fullTitle.split(separator)[0].trim();
    }
    return fullTitle;
  }
}
