import { DependencyStatus } from '../types/markmap.types';
import { Configuration } from '../config/configuration';
import log from '../utils/logger';

/** CDN addresses. Keep in step with the script tags in layouts/.../ags-markmap/load-deps.html. */
export const D3_URL = 'https://unpkg.com/d3@7/dist/d3.min.js';
export const MARKMAP_VIEW_URL = 'https://unpkg.com/markmap-view@0.15.8/dist/browser/index.js';

const DEP_ATTR = 'data-ags-markmap-dep';

const hasD3 = (): boolean => typeof (window as any).d3 !== 'undefined';
const hasMarkmapView = (): boolean =>
  Boolean((window as any).markmap?.Markmap || (window as any).Markmap || (window as any).markmapView?.Markmap);

/** Add one script tag and resolve when it has loaded, reject when it fails. */
function injectScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.setAttribute(DEP_ATTR, 'pending');
    script.addEventListener('load', () => {
      script.setAttribute(DEP_ATTR, 'loaded');
      resolve();
    });
    script.addEventListener('error', () => {
      script.remove();
      reject(new Error(`Could not load ${src}`));
    });
    document.head.appendChild(script);
  });
}

/** Remove tags this module added that never finished, so a retry starts clean. */
export function removePendingDependencyScripts(): void {
  document.querySelectorAll(`script[${DEP_ATTR}="pending"]`).forEach((s) => s.remove());
}

/**
 * Load D3 and markmap-view on demand (v0.6.0, closed-by-default map).
 *
 * Scripts added by code run in the order they arrive, not the order they were
 * added, and markmap-view needs D3 already defined. So D3 is added first, and
 * markmap-view only after D3 has loaded. Anything already on the page is
 * reused. A time limit is applied by the caller.
 */
export async function ensureDependencies(): Promise<void> {
  if (!hasD3()) {
    await injectScript(D3_URL);
    if (!hasD3()) throw new Error('D3 loaded but window.d3 is missing');
  }
  if (!hasMarkmapView()) {
    await injectScript(MARKMAP_VIEW_URL);
    if (!hasMarkmapView()) throw new Error('markmap-view loaded but its API is missing');
  }
}

export class DependencyLoader {
  private config: Configuration;

  constructor(config: Configuration) {
    this.config = config;
  }

  public async loadDependencies(): Promise<boolean> {
    log.separator('Starting dependency loading');

    // Already there (always the case after ensureDependencies()): no need to
    // wait for the first polling tick.
    if (this.checkDependencyStatus().allLoaded) {
      log.debug('All dependencies already loaded');
      return true;
    }

    return new Promise((resolve, reject) => {
      let attempts = 0;

      const checkInterval = setInterval(() => {
        attempts++;
        log.debug(`Loading attempt ${attempts}/${this.config.maxAttempts}`);

        const status = this.checkDependencyStatus();
        this.logDependencyStatus(status);

        if (status.allLoaded) {
          clearInterval(checkInterval);
          log.debug('All dependencies loaded successfully!');
          resolve(true);
        } else if (attempts >= this.config.maxAttempts) {
          clearInterval(checkInterval);
          const errorMsg = `Dependencies not loaded after ${this.config.maxAttempts} attempts. D3: ${status.d3}, Markmap: ${status.markmap}`;
          log.error(errorMsg);
          reject(new Error(errorMsg));
        }
      }, this.config.checkInterval);
    });
  }

  private checkDependencyStatus(): DependencyStatus {
    const hasD3 = typeof (window as any).d3 !== 'undefined';
    const hasMarkmap = typeof (window as any).markmap !== 'undefined' && (window as any).markmap.Markmap;
    const hasGlobalMarkmap = typeof (window as any).Markmap !== 'undefined';
    const hasMarkmapView = typeof (window as any).markmapView !== 'undefined';

    const markmapLoaded = hasMarkmap || hasGlobalMarkmap || hasMarkmapView;

    return {
      d3: hasD3,
      markmap: markmapLoaded,
      allLoaded: hasD3 && markmapLoaded
    };
  }

  private logDependencyStatus(status: DependencyStatus): void {
    log.debug(`Load status: D3=${status.d3}, Markmap=${status.markmap}`);
    log.debug(`window.markmap: ${typeof (window as any).markmap}`);
    log.debug(`window.markmapView: ${typeof (window as any).markmapView}`);

    const globals = Object.keys(window).filter((k) => k.toLowerCase().includes('mark'));
    if (globals.length > 0) {
      log.debug(`Available markmap globals: ${globals.join(', ')}`);
    }
  }

  public getMarkmapAPI(): any {
    const markmap = (window as any).markmap?.Markmap || (window as any).Markmap || (window as any).markmapView?.Markmap;

    if (!markmap) {
      throw new Error('Markmap API not available');
    }

    log.debug('Markmap API found and ready');
    return markmap;
  }
}
