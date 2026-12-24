import { MarkmapNode } from '../types/markmap.types';
import { Configuration } from '../config/configuration';
import log from '../utils/logger';
import { DependencyLoader } from './dependencyLoader';

export class SVGRenderer {
  private config: Configuration;
  private dependencyLoader: DependencyLoader;
  private markmapInstance: any;

  constructor(config: Configuration) {
    this.config = config;
    this.dependencyLoader = new DependencyLoader(config);
  }

  /** Draw the map. Resolves true when the SVG was drawn, false when it failed (the error is shown in the container). */
  public async render(tree: MarkmapNode): Promise<boolean> {
    try {
      await this.dependencyLoader.loadDependencies();
      const container = this.config.getContainer();

      if (!container) {
        throw new Error(`Container with ID '${this.config.containerId}' not found`);
      }

      this.showLoadingState(container);
      const markmapAPI = this.dependencyLoader.getMarkmapAPI();

      // Create SVG element
      const svg = this.createSVGElement(container);

      // Create and render markmap
      this.markmapInstance = markmapAPI.create(svg, this.config.options, tree);

      // Fit the view
      this.markmapInstance.fit();

      // Post-render: use D3 to attach click handlers to nodes with URLs.
      // markmap-view v0.15.8 has no onClick option, so we traverse the
      // d3 data-bound SVG elements directly via markmapInstance.g.
      this.attachUrlClickHandlers(tree);

      log.debug('Markmap rendered successfully');
      this.showSuccessState(container);
      return true;
    } catch (error) {
      log.error('Failed to render markmap', error);
      this.showErrorState(error as Error);
      return false;
    }
  }

  private createSVGElement(container: HTMLElement): SVGElement {
    // Clear container
    container.innerHTML = '';

    // Create SVG element
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = 'ags-markmap-svg';
    svg.style.width = '100%';
    // Height comes from the stylesheets unless the page asked for one.
    if (this.config.options.height) {
      svg.style.height = String(this.config.options.height);
    }
    // Border styling moved to CSS for theme-awareness

    container.appendChild(svg);
    return svg;
  }

  private showLoadingState(container: HTMLElement): void {
    container.innerHTML = `
      <div class="ags-markmap-loading">
        🔄 Initializing markmap...
      </div>
    `;
  }

  private showSuccessState(_container: HTMLElement): void {
    // SVG is already in the container, just log success
    log.debug('Markmap initialization complete');
  }

  private showErrorState(error: Error): void {
    const container = this.config.getContainer();
    if (container) {
      container.innerHTML = `
        <div class="ags-markmap-error">
          <strong>⚠️ Warning:</strong> ${error.message}<br>
          <small>Check network connectivity and CDN availability</small>
        </div>
      `;
    }
  }

  public destroy(): void {
    if (this.markmapInstance && this.markmapInstance.destroy) {
      this.markmapInstance.destroy();
      this.markmapInstance = null;
      log.debug('Markmap instance destroyed');
    }
  }

  /**
   * Attach click handlers to markmap nodes that have URLs.
   * Uses two strategies:
   * 1. immediate: find visible foreignObject elements, match text to tree data
   * 2. delegated: single click listener on SVG catches clicks on any node,
   *    including those created later when user expands a collapsed node.
   */
  private attachUrlClickHandlers(tree: MarkmapNode): void {
    const container = this.config.getContainer();
    const svg = container?.querySelector('svg');
    if (!svg) return;

    // Build text→URL map from the tree data (all nodes, even collapsed)
    const urlMap = new Map<string, string>();
    const walk = (node: MarkmapNode) => {
      if (node.payload?.href) {
        urlMap.set(node.content.trim(), node.payload.href);
      }
      node.children?.forEach(walk);
    };
    walk(tree);

    if (urlMap.size === 0) return;

    // Resolve a node's URL. Prefer the d3-bound node data: markmap-view 0.15.8
    // binds each `g.markmap-node` to a d3 hierarchy node whose `.data` is our
    // MarkmapNode, payload included. This keeps two nodes with the same text on
    // their own links (e.g. two "Summary" headings). Fall back to the text map
    // if the bound data is not available.
    const resolveUrl = (fo: Element): string | undefined => {
      const g = fo.closest('g') as any;
      const datum = g?.__data__;
      const payload = datum?.payload ?? datum?.data?.payload;
      if (payload && typeof payload === 'object') {
        return typeof payload.href === 'string' && payload.href ? payload.href : undefined;
      }
      return urlMap.get((fo.textContent || '').trim());
    };

    const navigate = (url: string) => {
      window.location.href = url;
    };

    // Strategy 1: attach to currently visible foreignObject elements.
    // Clickable nodes are also made keyboard-operable (WCAG 2.1.1): each gets
    // role="link", tabindex="0", an accessible name, and Enter activates it.
    const attachToVisible = () => {
      svg.querySelectorAll('foreignObject').forEach((fo) => {
        if ((fo as any).__agsUrlBound) return;
        const url = resolveUrl(fo);
        if (url) {
          (fo as any).__agsUrlBound = true;
          const g = fo.closest('g');
          if (g) {
            g.setAttribute('data-url', url);
            g.setAttribute('role', 'link');
            g.setAttribute('tabindex', '0');
            g.setAttribute('aria-label', (fo.textContent || '').trim());
            g.style.cursor = 'pointer';
            g.addEventListener('keydown', (e: Event) => {
              const key = (e as KeyboardEvent).key;
              if (key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                navigate(url);
              }
            });
          }
          (fo as unknown as HTMLElement).style.cursor = 'pointer';
          fo.addEventListener('click', (e) => {
            e.stopPropagation();
            navigate(url);
          });
        }
      });
    };

    // Strategy 2: delegated listener on SVG for nodes created later
    svg.addEventListener('click', (e) => {
      const target = e.target as Element;
      const fo = target.closest('foreignObject');
      if (fo) {
        const url = resolveUrl(fo);
        if (url) {
          e.stopPropagation();
          navigate(url);
        }
      }
    });

    // Attach to currently visible nodes
    attachToVisible();

    // Also observe for new nodes being added (when user expands collapsed branches)
    const observer = new MutationObserver(() => attachToVisible());
    observer.observe(svg, { childList: true, subtree: true });

    log.debug(`URL click handlers ready for ${urlMap.size} nodes`);
    (window as any).__agsMarkmapUrlNodeCount = urlMap.size;
  }
}
