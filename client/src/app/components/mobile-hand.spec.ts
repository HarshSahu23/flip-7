import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MobileHand } from './mobile-hand';

@Component({
  imports: [MobileHand],
  template: `<section [appMobileHand]="count()" [handCardWidth]="cardWidth()" #hand="mobileHand">
    <div class="near-hand">Hand</div>
    <div data-hand-viewport (scroll)="hand.onScroll($event)">
      @for (id of cards(); track id) { <div class="hand-card" [attr.data-hand-card]="id"></div> }
    </div>
  </section>`,
})
class HandHost {
  count = signal(7);
  cardWidth = signal(42);
  cards = computed(() => Array.from({ length: this.count() }, (_, i) => `card-${i}`));
}

describe('mobile hand exploration', () => {
  let mediaChange: (event: { matches: boolean }) => void;
  let desktop = false;
  beforeEach(() => {
    vi.useFakeTimers();
    desktop = false;
    vi.stubGlobal('ResizeObserver', undefined);
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => window.setTimeout(() => callback(performance.now()), 16));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(156);
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: !desktop,
      addEventListener: (_event: string, callback: typeof mediaChange) => { mediaChange = callback; },
      removeEventListener: vi.fn(),
    })));
  });
  afterEach(() => {
    TestBed.resetTestingModule(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals();
  });

  function setup() {
    const view = TestBed.createComponent(HandHost);
    view.detectChanges();
    const hand = view.debugElement.query(By.directive(MobileHand)).injector.get(MobileHand);
    const viewport = view.nativeElement.querySelector('[data-hand-viewport]') as HTMLElement;
    const near = view.nativeElement.querySelector('.near-hand') as HTMLElement;
    Object.defineProperty(viewport, 'scrollWidth', { get: () => view.componentInstance.cardWidth() + (view.componentInstance.count() - 1) * hand.step() + 6 });
    const pointer = (type: string) => {
      const event = new Event(type, { bubbles: true });
      Object.assign(event, { pointerId: 1, pointerType: 'touch' });
      near.dispatchEvent(event); view.detectChanges();
    };
    const tap = () => { pointer('pointerdown'); pointer('pointerup'); };
    const scroll = (left: number) => {
      viewport.scrollLeft = left;
      viewport.dispatchEvent(new Event('scroll')); view.detectChanges();
    };
    return { view, hand, viewport, pointer, tap, scroll };
  }

  it('waits 600ms before expanding, then folds 2.4 seconds after the last interaction', () => {
    const { hand, tap } = setup();
    tap();
    vi.advanceTimersByTime(599); expect(hand.expanded()).toBe(false);
    vi.advanceTimersByTime(1); expect(hand.expanded()).toBe(true);
    expect(hand.step()).toBe(43);
    vi.advanceTimersByTime(1799); expect(hand.expanded()).toBe(true);
    vi.advanceTimersByTime(1); expect(hand.expanded()).toBe(false);
  });

  it('uses a one-pixel gap when fitting or expanded and never overlaps more than 20%', () => {
    const { view, hand } = setup();
    view.componentInstance.count.set(2); view.detectChanges(); expect(hand.step()).toBe(43);
    view.componentInstance.count.set(4); view.detectChanges(); expect(hand.step()).toBe(36);
    view.componentInstance.count.set(20); view.detectChanges(); expect(hand.step()).toBeCloseTo(33.6);
    expect(42 + 19 * hand.step()).toBeGreaterThan(156);
  });

  it('keeps a held hand expanded and starts the idle timeout on release', () => {
    const { hand, pointer } = setup();
    pointer('pointerdown'); vi.advanceTimersByTime(10_000); expect(hand.expanded()).toBe(true);
    pointer('pointerup'); vi.advanceTimersByTime(2399); expect(hand.expanded()).toBe(true);
    vi.advanceTimersByTime(1); expect(hand.expanded()).toBe(false);
  });

  it.each([0, 30, 100])('uses the same 2.4-second timeout for scroll position %s', (left) => {
    const { hand, tap, scroll } = setup();
    tap(); vi.advanceTimersByTime(600); scroll(60);
    vi.advanceTimersByTime(1000); scroll(left);
    vi.advanceTimersByTime(2399); expect(hand.expanded()).toBe(true);
    vi.advanceTimersByTime(1); expect(hand.expanded()).toBe(false);
  });

  it('refreshes the idle deadline on continuing momentum or another touch', () => {
    const { hand, tap, scroll } = setup();
    tap(); vi.advanceTimersByTime(600); scroll(60);
    vi.advanceTimersByTime(2000); scroll(100);
    vi.advanceTimersByTime(2000); tap();
    vi.advanceTimersByTime(2399); expect(hand.expanded()).toBe(true);
    vi.advanceTimersByTime(1); expect(hand.expanded()).toBe(false);
  });

  it('scrolls a new card into view before allowing its insert animation to play', () => {
    const { view, hand, viewport, scroll } = setup();
    vi.advanceTimersByTime(600);
    view.componentInstance.count.set(8); view.detectChanges();
    const card = viewport.querySelector<HTMLElement>('[data-hand-card="card-7"]')!;
    expect(viewport.scrollLeft).toBeCloseTo(viewport.scrollWidth - viewport.clientWidth);
    expect(card.style.opacity).toBe('0'); expect(card.style.animation).toBe('none');
    scroll(viewport.scrollLeft);
    expect(hand.expanded()).toBe(false);
    vi.advanceTimersByTime(16);
    expect(card.style.opacity).toBe(''); expect(card.style.animation).toBe('');
  });

  it('does not reopen itself from scroll clamping while folding', () => {
    const { hand, tap, scroll } = setup();
    tap(); vi.advanceTimersByTime(600); scroll(100);
    vi.advanceTimersByTime(2400); scroll(60);
    expect(hand.expanded()).toBe(false);
    vi.advanceTimersByTime(5000); expect(hand.expanded()).toBe(false);
  });

  it('cleans up pending expansion and arrival work on resize or destruction', () => {
    const { view, hand, tap, scroll } = setup();
    tap(); mediaChange({ matches: false }); vi.advanceTimersByTime(600);
    expect(hand.expanded()).toBe(false);
    tap(); scroll(60); expect(hand.expanded()).toBe(false);
    view.destroy(); expect(vi.getTimerCount()).toBe(0);
    desktop = true;
    const next = setup(); next.tap(); vi.advanceTimersByTime(600); expect(next.hand.expanded()).toBe(false);
  });
});
