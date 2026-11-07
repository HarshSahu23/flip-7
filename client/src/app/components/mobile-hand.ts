import { Directive, ElementRef, DestroyRef, afterRenderEffect, computed, inject, input, signal } from '@angular/core';

const EXPAND_DELAY_MS = 250;
const IDLE_MS = 1800;
const SPREAD_MS = 520;
const CARD_GAP = 1;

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
    '(wheel)': 'interact()',
  },
})
export class MobileHand {
  appMobileHand = input.required<number>();
  handCardWidth = input.required<number>();
  handRevision = input('');
  readonly mobile = signal(false);
  readonly expanded = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly width = signal(0);
  private viewport: HTMLElement | null = null;
  private expandTimer: ReturnType<typeof setTimeout> | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private layoutTimer: ReturnType<typeof setTimeout> | null = null;
  private arrivalFrame: number | null = null;
  private finishArrival: (() => void) | null = null;
  private readonly pointers = new Set<number>();
  private lastInteraction = 0;
  private previousScrollLeft = 0;
  private layoutMuted = false;
  private layoutKey = '';
  private knownCards = new Set<string>();
  private overflowed = false;

  readonly step = computed(() => {
    const card = this.handCardWidth();
    if (this.expanded() || this.appMobileHand() < 2 || !this.width()) return card + CARD_GAP;
    const fitted = (this.width() - card) / (this.appMobileHand() - 1);
    return Math.max(card * .8, Math.min(card + CARD_GAP, fitted));
  });

  constructor() {
    const destroy = inject(DestroyRef);
    if (typeof window !== 'undefined') {
      const query = window.matchMedia('(max-width: 767px)');
      this.mobile.set(query.matches);
      const changed = (event: MediaQueryListEvent) => { this.mobile.set(event.matches); this.reset(); };
      query.addEventListener('change', changed);
      destroy.onDestroy(() => query.removeEventListener('change', changed));
    }
    afterRenderEffect((cleanup) => {
      const count = this.appMobileHand();
      const cardWidth = this.handCardWidth();
      this.handRevision();
      this.expanded();
      this.viewport = this.host.querySelector<HTMLElement>('[data-hand-viewport]');
      const viewport = this.viewport;
      if (!viewport) { this.reset(); return; }
      const width = Math.max(0, viewport.clientWidth - 6);
      this.width.set(width);
      const layoutKey = `${count}:${cardWidth}:${width}`;
      if (this.mobile() && !this.expanded() && layoutKey !== this.layoutKey) this.guardLayoutScroll();
      this.layoutKey = layoutKey;
      const cards = Array.from(viewport.querySelectorAll<HTMLElement>('[data-hand-card]'));
      const arrivals = cards.filter(card => !this.knownCards.has(card.dataset['handCard']!));
      const overflowing = viewport.scrollWidth > viewport.clientWidth + 1;
      if (this.mobile() && this.knownCards.size && arrivals.length && (this.overflowed || overflowing)) {
        this.revealArrival(viewport, arrivals);
      }
      this.knownCards = new Set(cards.map(card => card.dataset['handCard']!));
      this.overflowed = overflowing;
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
    this.interact();
  }

  onPointerMove(event: PointerEvent): void {
    if (this.pointers.has(event.pointerId)) this.interact();
  }

  onPointerEnd(event: PointerEvent): void {
    if (this.pointers.delete(event.pointerId)) this.interact();
  }

  interact(): void {
    if (!this.mobile()) return;
    this.lastInteraction = Date.now();
    this.layoutMuted = false;
    if (this.layoutTimer !== null) clearTimeout(this.layoutTimer);
    this.layoutTimer = null;
    if (!this.expanded() && this.expandTimer === null) {
      this.expandTimer = setTimeout(() => {
        this.expandTimer = null;
        this.expanded.set(true);
        this.scheduleFold();
      }, EXPAND_DELAY_MS);
    }
    this.scheduleFold();
  }

  onScroll(event: Event): void {
    if (!this.mobile() || this.layoutMuted) return;
    const left = Math.max(0, (event.target as HTMLElement).scrollLeft);
    if (Math.abs(left - this.previousScrollLeft) < .5) return;
    this.previousScrollLeft = left;
    this.interact();
  }

  private scheduleFold(): void {
    if (this.idleTimer !== null) clearTimeout(this.idleTimer);
    this.idleTimer = null;
    if (this.pointers.size) return;
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      this.guardLayoutScroll();
      this.expanded.set(false);
    }, Math.max(0, this.lastInteraction + IDLE_MS - Date.now()));
  }

  private revealArrival(viewport: HTMLElement, cards: HTMLElement[]): void {
    this.finishArrival?.();
    if (this.arrivalFrame !== null) cancelAnimationFrame(this.arrivalFrame);
    const styles = cards.map(card => ({ card, animation: card.style.animation, opacity: card.style.opacity }));
    for (const { card } of styles) { card.style.animation = 'none'; card.style.opacity = '0'; }
    this.guardLayoutScroll();
    viewport.scrollLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
    // Flush the hidden insertion and new scroll position before starting its flight.
    viewport.getBoundingClientRect();
    this.finishArrival = () => {
      for (const { card, animation, opacity } of styles) { card.style.animation = animation; card.style.opacity = opacity; }
      this.finishArrival = null;
      this.arrivalFrame = null;
    };
    if (typeof requestAnimationFrame === 'undefined') this.finishArrival();
    else this.arrivalFrame = requestAnimationFrame(() => this.finishArrival?.());
  }

  private guardLayoutScroll(): void {
    this.layoutMuted = true;
    if (this.layoutTimer !== null) clearTimeout(this.layoutTimer);
    this.layoutTimer = setTimeout(() => {
      this.layoutMuted = false;
      this.previousScrollLeft = Math.max(0, this.viewport?.scrollLeft ?? 0);
      this.layoutTimer = null;
    }, SPREAD_MS + 30);
  }

  private reset(): void {
    for (const timer of [this.expandTimer, this.idleTimer, this.layoutTimer]) if (timer !== null) clearTimeout(timer);
    this.expandTimer = this.idleTimer = this.layoutTimer = null;
    if (this.arrivalFrame !== null) cancelAnimationFrame(this.arrivalFrame);
    this.finishArrival?.();
    this.arrivalFrame = null;
    this.pointers.clear();
    this.expanded.set(false);
    this.layoutMuted = false;
    this.previousScrollLeft = 0;
    this.layoutKey = '';
    this.knownCards.clear();
    this.overflowed = false;
  }
}
