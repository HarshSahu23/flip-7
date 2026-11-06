import { Directive, ElementRef, DestroyRef, afterRenderEffect, computed, inject, input, signal } from '@angular/core';

const TAP_IDLE_MS = 3000;
const EXPLORE_IDLE_MS = 4500;
const RETURN_IDLE_MS = 2000;
const FOLD_MS = 240;
const CARD_GAP = 6;

@Directive({
  selector: '[appMobileHand]',
  exportAs: 'mobileHand',
  host: {
    '[class.mobile-hand-expanded]': 'expanded()',
    '[style.--mobile-hand-offset]': '(step() - handCardWidth()) + "px"',
    '(pointerdown)': 'onPointerDown($event)',
    '(pointermove)': 'onPointerMove($event)',
    '(window:pointerup)': 'onPointerEnd($event)',
    '(window:pointercancel)': 'onPointerEnd($event)',
    '(focusin)': 'interact()',
    '(keydown)': 'interact()',
    '(wheel)': 'onWheel($event)',
  },
})
export class MobileHand {
  appMobileHand = input.required<number>();
  handCardWidth = input.required<number>();
  readonly mobile = signal(false);
  readonly expanded = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly width = signal(0);
  private viewport: HTMLElement | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private layoutTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly pointers = new Set<number>();
  private idleDelay = TAP_IDLE_MS;
  private previousScrollLeft = 0;
  private restoreScrollLeft: number | null = null;
  private layoutScrollLeft: number | null = null;
  private folding = false;
  private layoutKey = '';

  readonly step = computed(() => {
    const card = this.handCardWidth();
    if (this.expanded() || this.appMobileHand() < 2 || !this.width()) return card + CARD_GAP;
    const fitted = (this.width() - card) / (this.appMobileHand() - 1);
    // Once the 20% limit is reached, the row grows beyond its viewport.
    return Math.max(card * .8, Math.min(card + CARD_GAP, fitted));
  });

  constructor() {
    const destroy = inject(DestroyRef);
    if (typeof window !== 'undefined') {
      const query = window.matchMedia('(max-width: 767px)');
      this.mobile.set(query.matches);
      const changed = (event: MediaQueryListEvent) => {
        this.mobile.set(event.matches);
        this.reset();
      };
      query.addEventListener('change', changed);
      destroy.onDestroy(() => query.removeEventListener('change', changed));
    }
    afterRenderEffect((cleanup) => {
      const count = this.appMobileHand();
      const cardWidth = this.handCardWidth();
      this.expanded();
      this.viewport = this.host.querySelector<HTMLElement>('[data-hand-viewport]');
      const viewport = this.viewport;
      if (!viewport) { this.reset(); return; }
      const width = Math.max(0, viewport.clientWidth - 6);
      this.width.set(width);
      const layoutKey = `${count}:${cardWidth}:${width}`;
      if (this.mobile() && !this.expanded() && layoutKey !== this.layoutKey) this.guardLayoutScroll();
      this.layoutKey = layoutKey;
      if (this.restoreScrollLeft !== null) {
        // Keep the same leading card in view when the hand opens.
        viewport.scrollLeft = Math.min(this.restoreScrollLeft, Math.max(0, viewport.scrollWidth - viewport.clientWidth));
        this.layoutScrollLeft = viewport.scrollLeft;
        this.previousScrollLeft = viewport.scrollLeft;
        this.restoreScrollLeft = null;
      }
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => {
        const width = Math.max(0, viewport.clientWidth - 6);
        if (width === this.width()) return;
        if (this.mobile() && !this.expanded()) this.guardLayoutScroll();
        this.width.set(width);
      });
      observer.observe(viewport);
      cleanup(() => observer.disconnect());
    });
    destroy.onDestroy(() => this.reset());
  }

  onPointerDown(event: PointerEvent): void {
    if (!this.mobile()) return;
    this.pointers.add(event.pointerId);
    this.idleDelay = TAP_IDLE_MS;
    this.open();
    this.clearIdle();
  }

  onPointerMove(event: PointerEvent): void {
    if (this.mobile() && this.pointers.has(event.pointerId)) this.clearIdle();
  }

  onPointerEnd(event: PointerEvent): void {
    if (this.pointers.delete(event.pointerId)) this.schedule();
  }

  interact(): void {
    if (!this.mobile()) return;
    this.idleDelay = TAP_IDLE_MS;
    this.open();
    this.schedule();
  }

  onWheel(event: WheelEvent): void {
    if (!this.mobile()) return;
    const horizontal = event.deltaX || (event.shiftKey ? event.deltaY : 0);
    this.idleDelay = horizontal < 0 && (this.viewport?.scrollLeft ?? 0) <= 1
      ? RETURN_IDLE_MS : horizontal ? EXPLORE_IDLE_MS : TAP_IDLE_MS;
    this.open();
    this.schedule();
  }

  onScroll(event: Event): void {
    if (!this.mobile() || this.folding) return;
    const viewport = event.target as HTMLElement;
    const left = Math.max(0, viewport.scrollLeft);
    if (this.layoutScrollLeft !== null && Math.abs(left - this.layoutScrollLeft) < 1) {
      this.layoutScrollLeft = null;
      return;
    }
    this.layoutScrollLeft = null;
    if (Math.abs(left - this.previousScrollLeft) < .5) return;
    this.idleDelay = left <= 1 && left < this.previousScrollLeft ? RETURN_IDLE_MS : EXPLORE_IDLE_MS;
    this.previousScrollLeft = left;
    this.open();
    this.schedule();
  }

  private open(): void {
    this.folding = false;
    if (this.layoutTimer !== null) clearTimeout(this.layoutTimer);
    this.layoutTimer = null;
    if (this.expanded()) return;
    const left = Math.max(0, this.viewport?.scrollLeft ?? 0);
    this.restoreScrollLeft = left / this.step() * (this.handCardWidth() + CARD_GAP);
    this.expanded.set(true);
  }

  private clearIdle(): void {
    if (this.idleTimer !== null) clearTimeout(this.idleTimer);
    this.idleTimer = null;
  }

  private schedule(): void {
    this.clearIdle();
    if (this.pointers.size) return;
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      this.guardLayoutScroll();
      this.expanded.set(false);
    }, this.idleDelay);
  }

  private guardLayoutScroll(): void {
    // Folding, new cards, and resizing can clamp scrollLeft without a gesture.
    this.folding = true;
    if (this.layoutTimer !== null) clearTimeout(this.layoutTimer);
    this.layoutTimer = setTimeout(() => {
      this.folding = false;
      this.previousScrollLeft = Math.max(0, this.viewport?.scrollLeft ?? 0);
      this.layoutTimer = null;
    }, FOLD_MS + 20);
  }

  private reset(): void {
    this.clearIdle();
    if (this.layoutTimer !== null) clearTimeout(this.layoutTimer);
    this.layoutTimer = null;
    this.pointers.clear();
    this.expanded.set(false);
    this.folding = false;
    this.restoreScrollLeft = null;
    this.layoutScrollLeft = null;
    this.previousScrollLeft = 0;
    this.layoutKey = '';
  }
}
