/**
 * Closed-by-default mind map (v0.6.0).
 *
 * The map sits inside a <details> box. Nothing is loaded or drawn until the
 * reader opens it, because a closed box has no size (a map drawn there comes
 * out wrong) and the libraries are about 104 KB from a CDN.
 *
 * States:
 *   idle     nothing started yet
 *   loading  scripts are downloading (one attempt, reused if the box is
 *            closed and opened again meanwhile)
 *   loaded   scripts are ready; drawn on the next opening if the box was
 *            closed when they arrived
 *   drawing  the map is being drawn
 *   drawn    finished; later openings reuse the same map
 *   failed   loading timed out or failed, or drawing failed; the next
 *            opening tries again
 */

export type LazyState = 'idle' | 'loading' | 'loaded' | 'drawing' | 'drawn' | 'failed';

export const LOADING_TEXT = 'Loading the mind map...';
export const FAILED_TEXT = 'The mind map could not load. Close and open this box to try again.';
export const DEFAULT_TIMEOUT_MS = 10000;

export interface LazyHooks {
  /** Load the libraries. Rejects on failure. */
  load(): Promise<void>;
  /** Draw the map into the container. Resolves true on success. */
  draw(): Promise<boolean>;
  /** Called after a failed or timed-out load, before the next attempt. */
  cleanup?(): void;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out after ${ms} ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

export class LazyMarkmap {
  public state: LazyState = 'idle';
  /** Number of times the map has been drawn (tests assert it stays at 1). */
  public drawCount = 0;
  private attempt = 0;

  constructor(
    private readonly details: HTMLDetailsElement,
    private readonly container: HTMLElement,
    private readonly hooks: LazyHooks,
    private readonly timeoutMs: number = DEFAULT_TIMEOUT_MS
  ) {}

  /** Start listening. If the box is already open (e.g. restored by the browser), start now. */
  public bind(): void {
    this.details.addEventListener('toggle', () => this.onToggle());
    if (this.details.open) this.onToggle();
  }

  public onToggle(): void {
    if (!this.details.open) return;
    switch (this.state) {
      case 'idle':
      case 'failed':
        this.startLoad();
        break;
      case 'loaded':
        void this.draw();
        break;
      default:
        // loading: reuse the running attempt; drawing/drawn: nothing to do.
        break;
    }
  }

  private startLoad(): void {
    const attempt = ++this.attempt;
    this.state = 'loading';
    this.showMessage(LOADING_TEXT, false);

    withTimeout(this.hooks.load(), this.timeoutMs).then(
      () => {
        if (attempt !== this.attempt || this.state !== 'loading') return;
        this.state = 'loaded';
        if (this.details.open) void this.draw();
      },
      () => {
        if (attempt !== this.attempt || this.state !== 'loading') return;
        this.hooks.cleanup?.();
        this.fail();
      }
    );
  }

  private async draw(): Promise<void> {
    this.state = 'drawing';
    let ok = false;
    try {
      ok = await this.hooks.draw();
    } catch {
      ok = false;
    }
    if (ok) {
      this.state = 'drawn';
      this.drawCount += 1;
    } else {
      this.fail();
    }
  }

  private fail(): void {
    this.state = 'failed';
    this.showMessage(FAILED_TEXT, true);
  }

  private showMessage(text: string, isError: boolean): void {
    this.container.textContent = '';
    const p = document.createElement('p');
    p.className = isError ? 'ags-markmap-lazy-message ags-markmap-lazy-message--error' : 'ags-markmap-lazy-message';
    p.setAttribute('role', isError ? 'alert' : 'status');
    p.textContent = text;
    this.container.appendChild(p);
  }
}
